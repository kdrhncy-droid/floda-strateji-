import assert from 'node:assert/strict';
import test from 'node:test';
import type { DiplomaticRelation, Nation, Territory } from '../types/game';
import {
  advanceNationDailyStrategicStockpiles,
  applyResourceRefund,
  computeNationStrategicStockpileProfile,
  computeProportionalRefund,
  deductResourcesAtomic,
  getNationResourceSnapshot,
  normalizeResourceBundle,
  validateAtomicResourceCost,
} from './strategicEquipmentEconomy';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#c0392b',
    capitalTerritoryId: 'tr_ist',
    treasury: 5000,
    manpower: 50000,
    stability: 75,
    inflation: 2.0,
    warExhaustion: 0,
    taxRate: 30,
    ideology: 'REPUBLIC',
    unlockedTechs: [],
    enactedReforms: [],
    budget: { military: 50, infrastructure: 50, research: 50 },
    isEliminated: false,
    ...overrides,
  } as Nation;
}

function makeBuildings(overrides: Partial<Territory['buildings']> = {}): Territory['buildings'] {
  return {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    shipyard: 0,
    industrialComplex: 0,
    artilleryFoundry: 0,
    powerPlant: 0,
    ...overrides,
  };
}

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'tr_ist',
    name: 'İstanbul',
    ownerId: 'TR',
    coreOwnerId: 'TR',
    isCapital: true,
    isOccupied: false,
    isCoastal: true,
    population: 1200000,
    baseGdp: 180,
    garrison: 12000,
    units: { infantry: 10000, armor: 2000, airDrone: 0 },
    unrest: 0,
    assimilation: 100,
    terrain: 'OVA',
    resource: 'DEMIR_CELIK',
    neighbors: [],
    buildings: makeBuildings({
      factory: 2,
      industrialComplex: 1,
      artilleryFoundry: 1,
      shipyard: 2,
      powerPlant: 1,
    }),
    ...overrides,
  } as Territory;
}

test('Turn 0 baseline strategic stockpiles initialize cleanly without NaN or negative values', () => {
  const nation = makeNation({
    equipmentLight: undefined,
    oilStockpile: undefined,
    tankPartsStockpile: undefined,
    navalPartsStockpile: undefined,
  });
  const territories = [
    makeTerritory({ id: 'tr_ist', isCoastal: true, resource: 'DEMIR_CELIK' }),
    makeTerritory({ id: 'tr_bat', isCoastal: false, isCapital: false, resource: 'PETROL', buildings: makeBuildings({ shipyard: 0 }) }),
  ];

  const profile = computeNationStrategicStockpileProfile({
    nation,
    territories,
    gameMode: 'WW2_1939',
  });

  assert.ok(Number.isFinite(profile.weapons) && profile.weapons > 0);
  assert.ok(Number.isFinite(profile.oil) && profile.oil > 0);
  assert.ok(Number.isFinite(profile.tankParts) && profile.tankParts > 0);
  assert.ok(Number.isFinite(profile.navalParts) && profile.navalParts > 0);
  assert.ok(profile.dailyOilProduction > 0);
  assert.ok(profile.dailyTankPartsProduction > 0);
  assert.ok(profile.dailyNavalPartsProduction > 0);
  assert.equal(profile.oilProvinceCount, 1);
  assert.equal(profile.steelProvinceCount, 1);
  assert.equal(profile.shipyardLevels, 2);
});

test('daily strategic stockpile production responds to oil provinces, shipyards, factories, and trade', () => {
  const nation = makeNation({
    oilStockpile: 50,
    tankPartsStockpile: 50,
    navalPartsStockpile: 50,
  });
  const basicTerr = [
    makeTerritory({
      id: 'tr_1',
      isCoastal: false,
      resource: 'TAHIL',
      buildings: makeBuildings({ factory: 1, shipyard: 0 }),
    }),
  ];
  const richTerr = [
    makeTerritory({
      id: 'tr_1',
      isCoastal: true,
      resource: 'PETROL',
      buildings: makeBuildings({ factory: 3, industrialComplex: 2, artilleryFoundry: 1, shipyard: 3, powerPlant: 2 }),
    }),
    makeTerritory({
      id: 'tr_2',
      isCapital: false,
      isCoastal: false,
      resource: 'DEMIR_CELIK',
      buildings: makeBuildings({ factory: 2 }),
    }),
  ];
  const relations: Record<string, DiplomaticRelation> = {
    'TR_DE': {
      nationA: 'TR',
      nationB: 'DE',
      score: 40,
      isAllied: false,
      truceUntilTick: 0,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasNonAggression: false,
      hasMilitaryAccess: false,
    },
  };

  const basicStep = advanceNationDailyStrategicStockpiles({
    nation,
    ownedTerritories: basicTerr,
    wars: [],
    gameMode: 'WW2_1939',
  });
  const richStep = advanceNationDailyStrategicStockpiles({
    nation,
    ownedTerritories: richTerr,
    relations,
    wars: [],
    gameMode: 'WW2_1939',
  });

  assert.equal(richStep.changed, true);
  assert.ok(richStep.oilStockpile > basicStep.oilStockpile);
  assert.ok(richStep.tankPartsStockpile > basicStep.tankPartsStockpile);
  assert.ok(richStep.navalPartsStockpile > basicStep.navalPartsStockpile);
});

test('atomic validation and deduction block cleanly with zero state mutation when any resource is missing', () => {
  const nation = makeNation({
    treasury: 1000,
    manpower: 5000,
    equipmentLight: 100,
    oilStockpile: 20, // Insufficient for tank cost
    tankPartsStockpile: 50,
    navalPartsStockpile: 50,
  });
  const territories = { tr_ist: makeTerritory() };

  const failed = deductResourcesAtomic({
    nation,
    cost: { gold: 200, manpower: 1000, oil: 35, tankParts: 15 },
    territories,
    gameMode: 'WW2_1939',
  });

  assert.equal(failed.ok, false);
  assert.equal(failed.nextNation, undefined);
  assert.equal(failed.missing.oil, 15);
  assert.ok(failed.errorMessage?.includes('Petrol'));
  // Original nation untouched
  assert.equal(nation.treasury, 1000);
  assert.equal(nation.manpower, 5000);
  assert.equal(nation.oilStockpile, 20);
  assert.equal(nation.tankPartsStockpile, 50);

  const succeeded = deductResourcesAtomic({
    nation,
    cost: { gold: 200, manpower: 1000, oil: 15, tankParts: 15 },
    territories,
    gameMode: 'WW2_1939',
  });

  assert.equal(succeeded.ok, true);
  assert.ok(succeeded.nextNation);
  assert.equal(succeeded.nextNation.treasury, 800);
  assert.equal(succeeded.nextNation.manpower, 4000);
  assert.equal(succeeded.nextNation.oilStockpile, 5);
  assert.equal(succeeded.nextNation.tankPartsStockpile, 35);
  assert.equal(succeeded.nextNation.equipmentLight, 100);
  assert.equal(succeeded.nextNation.navalPartsStockpile, 50);
});

test('proportional refund handles 0%, partial, >=100%, and NaN/negative inputs safely', () => {
  const paid = {
    gold: 400,
    manpower: 1000,
    weapons: 20,
    oil: 40,
    tankParts: 16,
    navalParts: 0,
  };

  const full = computeProportionalRefund(paid, 0, 10);
  assert.equal(full.gold, 400);
  assert.equal(full.manpower, 1000);
  assert.equal(full.oil, 40);

  const half = computeProportionalRefund(paid, 5, 10);
  // 1 - 0.5 * 0.75 = 0.625
  assert.equal(half.gold, 250);
  assert.equal(half.manpower, 625);
  assert.equal(half.oil, 25);

  const done = computeProportionalRefund(paid, 10, 10);
  assert.equal(done.gold, 0);
  assert.equal(done.manpower, 0);

  const over = computeProportionalRefund(paid, 25, 10);
  assert.equal(over.gold, 0);

  const nanSafe = computeProportionalRefund(
    { gold: Number.NaN, manpower: -50, weapons: Number.POSITIVE_INFINITY, oil: 10 },
    Number.NaN,
    0
  );
  assert.equal(nanSafe.gold, 0);
  assert.equal(nanSafe.manpower, 0);
  assert.equal(nanSafe.weapons, 0);
  assert.equal(nanSafe.oil, 10);

  const nation = makeNation({
    treasury: 100,
    manpower: 500,
    equipmentLight: 10,
    oilStockpile: 20,
    tankPartsStockpile: 10,
    navalPartsStockpile: 10,
  });
  const refunded = applyResourceRefund({
    nation,
    refund: full,
    territories: { tr_ist: makeTerritory() },
    gameMode: 'WW2_1939',
  });
  assert.equal(refunded.treasury, 500);
  assert.equal(refunded.manpower, 1500);
  assert.equal(refunded.oilStockpile, 60);
  assert.equal(refunded.tankPartsStockpile, 26);

  // Snapshot never contains negative or NaN values
  const dirtyNation = makeNation({
    treasury: Number.NaN,
    manpower: -200,
    equipmentLight: -10,
    oilStockpile: Number.NaN,
  });
  const snap = getNationResourceSnapshot({
    nation: dirtyNation,
    territories: [makeTerritory()],
    gameMode: 'WW2_1939',
  });
  assert.equal(snap.gold, 0);
  assert.equal(snap.manpower, 0);
  assert.ok(snap.weapons >= 0 && Number.isFinite(snap.weapons));
  assert.ok(snap.oil >= 0 && Number.isFinite(snap.oil));

  assert.deepEqual(normalizeResourceBundle(null), {
    gold: 0,
    manpower: 0,
    weapons: 0,
    oil: 0,
    tankParts: 0,
    navalParts: 0,
  });
  assert.equal(validateAtomicResourceCost({ gold: 0 }, { gold: 0 }).ok, true);
});

test('hydrateNationStrategyFields sanitizes legacy and corrupt strategic stockpiles', () => {
  const cleanLegacy = hydrateNationStrategyFields({}, 'EMPIRES_1440');
  assert.equal(cleanLegacy.oilStockpile, undefined);
  assert.equal(cleanLegacy.tankPartsStockpile, undefined);
  assert.equal(cleanLegacy.navalPartsStockpile, undefined);
  assert.equal(cleanLegacy.unitTemplates, undefined);

  const clamped = hydrateNationStrategyFields(
    {
      oilStockpile: -45,
      tankPartsStockpile: 123.7,
      navalPartsStockpile: Number.NaN,
    },
    'WW2_1939'
  );
  assert.equal(clamped.oilStockpile, 0);
  assert.equal(clamped.tankPartsStockpile, 124);
  assert.equal(clamped.navalPartsStockpile, undefined);
});
