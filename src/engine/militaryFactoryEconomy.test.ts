import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { Nation, Territory } from '../types/game';
import {
  assignStartingMilitaryFactories,
  computeNationFactoryProduction,
  getAiPriorityMilitaryFactory,
  getFactoryMonthlyOutputForLevel,
  getFactoryNextLevelMonthlyDelta,
} from './militaryFactoryEconomy';
import {
  advanceNationDailyStrategicStockpiles,
  computeNationStrategicStockpileProfile,
} from './strategicEquipmentEconomy';
import { upgradeBuildingDomain } from './actions/development/buildingUpgradeActions';
import {
  UNIT_VISUAL_ENTRIES,
  getDefaultUnitVisualId,
  getUnitVisualsByCategory,
  resolveUnitVisualId,
} from '../data/unitVisualMeta';
import { getDefaultTemplatesForNation } from './unitTemplates';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#c0392b',
    treasury: 5000,
    manpower: 50000,
    equipmentLight: 100,
    oilStockpile: 100,
    tankPartsStockpile: 100,
    navalPartsStockpile: 100,
    unlockedTechs: [],
    ...overrides,
  } as Nation;
}

function makeTerritory(id: string, ownerId: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: id,
    ownerId,
    garrison: 2000,
    population: 100000,
    baseGdp: 20,
    stability: 0.85,
    isCapital: false,
    isCoastal: false,
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      weaponsFactory: 0,
      tankFactory: 0,
      shipyard: 0,
      oilRefinery: 0,
    },
    ...overrides,
  } as Territory;
}

test('monthly factory output curve scales cleanly across levels 0-5', () => {
  assert.equal(getFactoryMonthlyOutputForLevel(0), 0);
  assert.equal(getFactoryMonthlyOutputForLevel(1), 10);
  assert.equal(getFactoryMonthlyOutputForLevel(2), 20);
  assert.equal(getFactoryMonthlyOutputForLevel(3), 35);
  assert.equal(getFactoryMonthlyOutputForLevel(4), 50);
  assert.equal(getFactoryMonthlyOutputForLevel(5), 70);

  assert.equal(getFactoryNextLevelMonthlyDelta(0), 10);
  assert.equal(getFactoryNextLevelMonthlyDelta(1), 10);
  assert.equal(getFactoryNextLevelMonthlyDelta(2), 15);
  assert.equal(getFactoryNextLevelMonthlyDelta(3), 15);
  assert.equal(getFactoryNextLevelMonthlyDelta(4), 20);
});

test('assignStartingMilitaryFactories scales by country size and seeds oil refineries historically', () => {
  const nations = {
    SM: makeNation({ id: 'SM', name: 'Küçük Devlet' }),
    '840': makeNation({ id: '840', name: 'ABD' }),
  };
  const territories: Record<string, Territory> = {
    sm_1: makeTerritory('sm_1', 'SM', { isCapital: true }),
    sm_2: makeTerritory('sm_2', 'SM'),
  };
  for (let i = 0; i < 16; i++) {
    territories[`us_${i}`] = makeTerritory(`us_${i}`, '840', {
      isCapital: i === 0,
      resource: i === 1 ? 'PETROL' : i === 2 ? 'DEMIR_CELIK' : undefined,
    });
  }

  assignStartingMilitaryFactories(nations, territories, 'STANDARD_2026');

  const smProd = computeNationFactoryProduction('SM', territories);
  const usProd = computeNationFactoryProduction('840', territories);

  assert.ok(smProd.weaponsMonthly >= 10);
  assert.ok(smProd.tankPartsMonthly >= 10);
  assert.equal(smProd.oilMonthly, 0);
  assert.ok(usProd.weaponsMonthly > smProd.weaponsMonthly);
  assert.ok(usProd.tankPartsMonthly > smProd.tankPartsMonthly);
  assert.ok(usProd.oilMonthly > smProd.oilMonthly);

  // Idempotency: calling again on loaded save must not double-seed
  const snapshot = JSON.stringify(usProd);
  assignStartingMilitaryFactories(nations, territories, 'STANDARD_2026');
  assert.equal(JSON.stringify(computeNationFactoryProduction('840', territories)), snapshot);
});

test('capturing an enemy province immediately transfers factory monthly output', () => {
  const territories: Record<string, Territory> = {
    p1: makeTerritory('p1', 'TR', {
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0,
        weaponsFactory: 2, oilRefinery: 1,
      },
    }),
    p2: makeTerritory('p2', 'EN', {
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0,
        tankFactory: 3, shipyard: 2,
      },
      isCoastal: true,
    }),
  };

  assert.equal(computeNationFactoryProduction('TR', territories).tankPartsMonthly, 0);
  assert.equal(computeNationFactoryProduction('EN', territories).tankPartsMonthly, 35);
  assert.equal(computeNationFactoryProduction('EN', territories).navalPartsMonthly, 20);

  // Province p2 captured by TR
  territories.p2.ownerId = 'TR';

  assert.equal(computeNationFactoryProduction('TR', territories).tankPartsMonthly, 35);
  assert.equal(computeNationFactoryProduction('TR', territories).navalPartsMonthly, 20);
  assert.equal(computeNationFactoryProduction('EN', territories).tankPartsMonthly, 0);
  assert.equal(computeNationFactoryProduction('EN', territories).navalPartsMonthly, 0);
});

test('30 daily ticks accurately accumulate factory monthly output without rounding loss', () => {
  const nation = makeNation({
    equipmentLight: 100,
    oilStockpile: 100,
    tankPartsStockpile: 100,
    navalPartsStockpile: 100,
  });
  const owned = [
    makeTerritory('p1', 'TR', {
      isCoastal: true,
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0,
        weaponsFactory: 1,
        tankFactory: 1,
        shipyard: 1,
        oilRefinery: 1,
      },
    }),
  ];

  const baseProd = computeNationStrategicStockpileProfile({
    nation,
    territories: owned,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(baseProd.weaponsFactoryMonthly, 10);
  assert.equal(baseProd.monthlyOilProduction, 10);
  assert.ok(baseProd.monthlyTankPartsProduction >= 12);
  assert.ok(baseProd.monthlyNavalPartsProduction >= 11);

  let curNation = { ...nation };
  let totalWeaponsBonus = 0;
  for (let day = 0; day < 30; day++) {
    const res = advanceNationDailyStrategicStockpiles({
      nation: curNation,
      ownedTerritories: owned,
      wars: [],
      gameMode: 'STANDARD_2026',
    });
    curNation = {
      ...curNation,
      oilStockpile: res.oilStockpile,
      tankPartsStockpile: res.tankPartsStockpile,
      navalPartsStockpile: res.navalPartsStockpile,
    };
    totalWeaponsBonus += res.weaponsFactoryDailyBonus;
  }

  assert.equal(Math.round(totalWeaponsBonus), 10);
  assert.equal(Math.round((curNation.oilStockpile || 0) - 100), baseProd.monthlyOilProduction);
  assert.equal(Math.round((curNation.tankPartsStockpile || 0) - 100), baseProd.monthlyTankPartsProduction);
  assert.equal(Math.round((curNation.navalPartsStockpile || 0) - 100), baseProd.monthlyNavalPartsProduction);
});

test('upgradeBuildingDomain deducts Gold for factories and blocks shipyard inland', () => {
  const nation = makeNation({ treasury: 3000, capitalTerritoryId: 'inland' });
  const inland = makeTerritory('inland', 'TR', { isCoastal: false, isCapital: true });
  const coastal = makeTerritory('coastal', 'TR', { isCoastal: true });

  const nations = { TR: nation };
  const territories = { inland, coastal };

  // Build weaponsFactory on inland -> succeeds & deducts gold
  const wPatch = upgradeBuildingDomain({
    territoryId: 'inland',
    building: 'weaponsFactory',
    territories,
    nations,
    playerNationId: 'TR',
    gameMode: 'STANDARD_2026',
  });
  const t1 = wPatch.territories || territories;
  const n1 = wPatch.nations || nations;
  assert.ok(n1.TR.treasury < nations.TR.treasury);
  assert.ok((t1.inland.constructionQueue || []).length === 1);

  // Build tankFactory & oilRefinery -> both succeed & deduct gold
  const tPatch = upgradeBuildingDomain({
    territoryId: 'inland',
    building: 'tankFactory',
    territories: t1,
    nations: n1,
    playerNationId: 'TR',
    gameMode: 'STANDARD_2026',
  });
  const t2 = tPatch.territories || t1;
  const n2 = tPatch.nations || n1;
  assert.ok(n2.TR.treasury < n1.TR.treasury);

  const oPatch = upgradeBuildingDomain({
    territoryId: 'inland',
    building: 'oilRefinery',
    territories: t2,
    nations: n2,
    playerNationId: 'TR',
    gameMode: 'STANDARD_2026',
  });
  const t3 = oPatch.territories || t2;
  const n3 = oPatch.nations || n2;
  assert.ok(n3.TR.treasury < n2.TR.treasury);

  // Shipyard on inland -> strictly blocked (no gold deducted, queue unchanged)
  const blockedShipyard = upgradeBuildingDomain({
    territoryId: 'inland',
    building: 'shipyard',
    territories: t3,
    nations: n3,
    playerNationId: 'TR',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(blockedShipyard.nations, undefined);
  assert.equal(blockedShipyard.territories, undefined);
  assert.ok(blockedShipyard.toastMessage && blockedShipyard.toastMessage.includes('kıyı'));

  // Shipyard on coastal -> succeeds & deducts gold
  const okShipyard = upgradeBuildingDomain({
    territoryId: 'coastal',
    building: 'shipyard',
    territories: t3,
    nations: n3,
    playerNationId: 'TR',
    gameMode: 'STANDARD_2026',
  });
  assert.ok((okShipyard.nations?.TR.treasury ?? n3.TR.treasury) < n3.TR.treasury);
  assert.equal((okShipyard.territories?.coastal.constructionQueue || []).length, 1);
});

test('getAiPriorityMilitaryFactory picks lowest output factory and respects coastal flag', () => {
  const landlocked = [
    makeTerritory('l1', 'TR', {
      isCoastal: false,
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0,
        weaponsFactory: 2, oilRefinery: 2,
      },
    }),
  ];
  assert.equal(
    getAiPriorityMilitaryFactory({ nationId: 'TR', ownedTerritories: landlocked, hasCoastal: false }),
    'tankFactory'
  );

  const coastal = [
    makeTerritory('c1', 'TR', {
      isCoastal: true,
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0,
        weaponsFactory: 2, tankFactory: 2, oilRefinery: 2, shipyard: 0,
      },
    }),
  ];
  assert.equal(
    getAiPriorityMilitaryFactory({ nationId: 'TR', ownedTerritories: coastal, hasCoastal: true }),
    'shipyard'
  );
});

test('oil-painting unit visual registry has 10-15 unique assets per category and all files exist', () => {
  const inf = getUnitVisualsByCategory('infantry');
  const tnk = getUnitVisualsByCategory('tank');
  const nav = getUnitVisualsByCategory('naval');

  assert.ok(inf.length >= 10 && inf.length <= 15, `Infantry count ${inf.length}`);
  assert.ok(tnk.length >= 10 && tnk.length <= 15, `Tank count ${tnk.length}`);
  assert.ok(nav.length >= 10 && nav.length <= 15, `Naval count ${nav.length}`);

  const ids = new Set(UNIT_VISUAL_ENTRIES.map((v) => v.id));
  assert.equal(ids.size, UNIT_VISUAL_ENTRIES.length, 'Duplicate visual IDs detected');

  for (const entry of UNIT_VISUAL_ENTRIES) {
    assert.ok(entry.label.trim().length > 2, `Missing label for ${entry.id}`);
    const fullPath = path.join(process.cwd(), 'src', 'assets', 'images', entry.fileName);
    assert.ok(fs.existsSync(fullPath), `Missing image asset on disk: ${entry.fileName}`);
  }

  // Era-matched defaults & legacy iconKey fallback resolution
  for (const mode of ['EMPIRES_1440', 'SICK_MAN_1876', 'WW2_1939', 'STANDARD_2026']) {
    const defaults = getDefaultTemplatesForNation(makeNation(), mode);
    for (const tpl of defaults) {
      assert.ok(ids.has(tpl.iconKey || ''), `Default template ${tpl.id} has invalid visual ID: ${tpl.iconKey}`);
    }
    assert.ok(ids.has(getDefaultUnitVisualId('infantry', mode)));
    assert.ok(ids.has(resolveUnitVisualId('tank_interwar', 'tank', mode)));
  }
});
