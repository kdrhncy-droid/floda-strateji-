import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nation, Territory } from '../types/game';
import {
  BUILDING_MAINTENANCE_GOLD_PER_LEVEL,
  DENSE_DISTRICT_GOVERNANCE_FACTOR,
  FREE_GOVERNED_PROVINCES,
  PROVINCE_GOVERNANCE_GOLD_PER_DAY,
  calculateInfrastructureUpkeep,
  calculateNationEconomy,
  calculateOverextensionUpkeep,
  computeAdminCostMult,
} from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { computeAiWeeklyEconomyNet } from './ai/aiEconomyBalance';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

const NO_BLD = { factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0 };

function mkProv(i: number, ownerId: string, buildings: Record<string, number> = {}): Territory {
  return mkFaz3Territory(`P${i}`, {
    ownerId,
    coreOwnerId: ownerId,
    garrison: 1500,
    units: { infantry: 1500, armor: 0, airDrone: 0 },
    buildings: { ...NO_BLD, ...buildings },
    centroid: [30 + i * 0.01, 39],
    neighbors: [],
  });
}

test('Gerçekçi Giderler: every building level pays daily maintenance and provinces beyond the free allowance pay governance', () => {
  const provs = [
    mkProv(1, 'A', { fortress: 2, roadNetwork: 1, university: 1, barracks: 1 }),
    mkProv(2, 'A', { factory: 1, tradeHub: 1 }),
    mkProv(3, 'A'),
  ];
  const infra = calculateInfrastructureUpkeep(provs, 1);
  const expectedBuildings =
    2 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.fortress +
    1 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.roadNetwork +
    1 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.university +
    1 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.barracks +
    1 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.factory +
    1 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.tradeHub;
  assert.equal(infra.totalBuildingLevels, 7);
  assert.equal(infra.effectiveProvinces, 3);
  assert.equal(infra.buildingMaintenanceGold, Number(expectedBuildings.toFixed(1)));
  assert.equal(infra.governanceGold, 0, `first ${FREE_GOVERNED_PROVINCES} provinces are governed directly`);
  assert.equal(infra.totalGold, Math.round(expectedBuildings));

  // Dense sub-districts cost a quarter and count a quarter toward the allowance
  const many = Array.from({ length: FREE_GOVERNED_PROVINCES + 8 }, (_, i) => mkProv(i, 'A'));
  const manyInfra = calculateInfrastructureUpkeep(many, 1);
  assert.equal(manyInfra.governanceGold, 8 * PROVINCE_GOVERNANCE_GOLD_PER_DAY);
  const dense = mkFaz3Territory('D1', {
    ownerId: 'A', garrison: 0, buildings: { ...NO_BLD }, isDenseSubDistrict: true,
  });
  const denseInfra = calculateInfrastructureUpkeep([dense], 1);
  assert.equal(denseInfra.effectiveProvinces, DENSE_DISTRICT_GOVERNANCE_FACTOR);
  assert.equal(denseInfra.governanceGold, 0);

  // Courthouse + capital palace + adm_10/11 lower the whole bill (administration pays off)
  const base = calculateInfrastructureUpkeep(many, 1).totalGold;
  const cheap = calculateInfrastructureUpkeep(many, 0.45).totalGold;
  assert.ok(cheap < base);
  const noAdmin = computeAdminCostMult({ courthouseDiscountSum: 0, capitalPalaceLevels: 0, nation: undefined });
  const withAdmin = computeAdminCostMult({
    courthouseDiscountSum: 0.6,
    capitalPalaceLevels: 3,
    nation: { unlockedTechs: ['adm_10', 'adm_11'] } as unknown as Nation,
  });
  assert.equal(noAdmin, 1);
  assert.ok(withAdmin < 0.5, `courthouse + palace + adm techs must cut the bill (got ${withAdmin})`);
});

test('overextension upkeep scales with effective provinces and matches player/AI expense paths', () => {
  assert.equal(calculateOverextensionUpkeep(4, 12, 1), 18);
  assert.equal(calculateOverextensionUpkeep(4, 24, 1), 9);
  assert.equal(calculateOverextensionUpkeep(4, 60, 1), 5);
  assert.equal(calculateOverextensionUpkeep(4, 60, 0.8), 4);
  assert.equal(calculateOverextensionUpkeep(0, 60, 1), 0);

  const nation = mkFaz3Nation('A', { name: 'Krallık', capitalTerritoryId: 'P0' });
  const provinces = Array.from({ length: 60 }, (_, i) =>
    mkFaz3Territory(`P${i}`, {
      ownerId: 'A',
      coreOwnerId: i < 4 ? 'B' : 'A',
      assimilation: i < 4 ? 52 : 100,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      buildings: { ...NO_BLD },
    })
  );
  const territories = Object.fromEntries(provinces.map((province) => [province.id, province]));
  const adminCostMult = computeAdminCostMult({
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    nation,
  });
  const infrastructure = calculateInfrastructureUpkeep(provinces, adminCostMult);
  const expectedDailyOverextension = calculateOverextensionUpkeep(
    4,
    infrastructure.effectiveProvinces,
    adminCostMult
  );
  const playerEconomy = calculateNationEconomy(
    nation,
    territories,
    { A: nation },
    {},
    [],
    [],
    'WW2_1934'
  );
  assert.equal(playerEconomy.overextensionUpkeep, expectedDailyOverextension);

  const aiEconomy = computeAiWeeklyEconomyNet({
    nation,
    ownedTerrs: provinces,
    totalAiGarrison: 0,
    weeklyStraitTolls: 0,
    activeWarCount: 0,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods: computeTechAdvantageModifiers(nation),
    legMods: computeCivilizationLegacyModifiers(nation),
    aiDiffIncomeMult: 1,
    gameMode: 'WW2_1934',
  });
  assert.equal(aiEconomy.weeklyMilitaryUpkeep, expectedDailyOverextension * 7);
});

test('Gerçekçi Giderler: the itemised infrastructure bill is part of the nation economy and its net budget', () => {
  const nation = mkFaz3Nation('A', { name: 'Krallık', capitalTerritoryId: 'P1' });
  const plain: Record<string, Territory> = {
    P1: mkProv(1, 'A'),
    P2: mkProv(2, 'A'),
  };
  const built: Record<string, Territory> = {
    P1: mkProv(1, 'A', { fortress: 2, university: 2, tradeHub: 1, roadNetwork: 2 }),
    P2: mkProv(2, 'A', { factory: 2, barracks: 1 }),
  };
  const plainEcon = calculateNationEconomy(nation, plain, { A: nation }, {}, [], [], 'EMPIRES_1440');
  const builtEcon = calculateNationEconomy(nation, built, { A: nation }, {}, [], [], 'EMPIRES_1440');

  assert.equal(plainEcon.infrastructureUpkeep, 0, 'two directly-governed provinces without buildings pay no infrastructure bill');
  assert.ok(builtEcon.buildingMaintenanceUpkeep > 0);
  assert.equal(builtEcon.governanceUpkeep, 0);
  assert.ok(builtEcon.infrastructureUpkeep >= 8, `10 building levels must cost a visible amount (got ${builtEcon.infrastructureUpkeep})`);
  assert.equal(
    builtEcon.netDailyGold,
    builtEcon.taxIncome + builtEcon.productionIncome + builtEcon.tradeIncome +
      builtEcon.vassalIncome - builtEcon.vassalTributeOut -
      builtEcon.militaryUpkeep - builtEcon.infrastructureUpkeep - builtEcon.inflationPenalty,
    'net budget subtracts the infrastructure bill exactly once'
  );
  // Buildings also earn, so compare the expense side only: the built realm pays strictly more upkeep
  const plainExpense = plainEcon.militaryUpkeep + plainEcon.infrastructureUpkeep + plainEcon.inflationPenalty;
  const builtExpense = builtEcon.militaryUpkeep + builtEcon.infrastructureUpkeep + builtEcon.inflationPenalty;
  assert.ok(builtExpense > plainExpense + 8, `built realm must pay more (plain ${plainExpense} → built ${builtExpense})`);

  // Rebel-held provinces are not administered (and not billed)
  const revolt = calculateNationEconomy(
    nation,
    { ...built, P2: { ...built.P2, rebelHeld: true, rebelHeldSinceTick: 1, garrison: 6000 } },
    { A: nation },
    {},
    [],
    [],
    'EMPIRES_1440'
  );
  assert.ok(revolt.infrastructureUpkeep < builtEcon.infrastructureUpkeep);

  // Expansion beyond the free allowance bills governance per province
  const big: Record<string, Territory> = {};
  for (let i = 0; i < FREE_GOVERNED_PROVINCES + 10; i++) big[`P${i}`] = mkProv(i, 'A');
  const bigEcon = calculateNationEconomy(nation, big, { A: nation }, {}, [], [], 'EMPIRES_1440');
  assert.equal(bigEcon.governanceUpkeep, 10 * PROVINCE_GOVERNANCE_GOLD_PER_DAY);
  assert.equal(bigEcon.infrastructureUpkeep, Math.round(10 * PROVINCE_GOVERNANCE_GOLD_PER_DAY));
});

test('Hazine: zero balance can go negative when a player has a daily operating deficit', () => {
  const nation = mkFaz3Nation('A', { name: 'Krallık', capitalTerritoryId: 'P1', treasury: 0, taxRate: 0 });
  const troops = 100_000;
  const territory = mkProv(1, 'A');
  territory.garrison = troops;
  territory.units = { infantry: troops, armor: 0, airDrone: 0 };
  const out = computeGameTick({
    tick: 6,
    hour: 8,
    hoursStep: 24,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'A',
    nations: { A: nation },
    territories: { P1: territory },
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
  });
  assert.ok(out.nations.A.treasury < 0, `daily expenses should debit below zero (got ${out.nations.A.treasury})`);
});

test('Gerçekçi Giderler: AI empires pay the same weekly infrastructure bill from their treasury', () => {
  const mkWorld = (withBuildings: boolean) => {
    const nation = mkFaz3Nation('BYZ', { name: 'Bizans', capitalTerritoryId: 'B0', treasury: 5000, manpower: 40000 });
    const territories: Record<string, Territory> = { B0: mkProv(0, 'BYZ') };
    for (let i = 1; i <= FREE_GOVERNED_PROVINCES + 6; i++) {
      territories[`B${i}`] = mkProv(i, 'BYZ', withBuildings ? { fortress: 2, university: 1, tradeHub: 1, roadNetwork: 1 } : {});
    }
    return { nation, territories };
  };
  const plain = mkWorld(false);
  const built = mkWorld(true);
  const runWeek = (w: { nation: Nation; territories: Record<string, Territory> }) =>
    computeGameTick({
      // BYZ is assigned to weekly bucket 6; nextTick 13 runs that bucket.
      tick: 12,
      hour: 8,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'PLR',
      nations: { PLR: mkFaz3Nation('PLR', { capitalTerritoryId: 'PL' }), BYZ: w.nation },
      territories: { PL: mkProv(99, 'PLR'), ...w.territories },
      relations: {},
      wars: [],
      battles: [],
      movements: [],
      seaArmies: [],
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
    }).nations.BYZ.treasury;
  const plainTreasury = runWeek(plain);
  const builtTreasury = runWeek(built);
  assert.ok(
    builtTreasury < plainTreasury,
    `an AI empire with 5×18 building levels must end the week poorer than the same realm without buildings (${plainTreasury} vs ${builtTreasury})`
  );
  const plainWeeklyBill = calculateInfrastructureUpkeep(Object.values(plain.territories), 1).totalGold * 7;
  const builtWeeklyBill = calculateInfrastructureUpkeep(Object.values(built.territories), 1).totalGold * 7;
  const extraBill = builtWeeklyBill - plainWeeklyBill;
  const aiWeeklyInfrastructureBill = (world: { nation: Nation; territories: Record<string, Territory> }) =>
    computeAiWeeklyEconomyNet({
      nation: world.nation,
      ownedTerrs: Object.values(world.territories),
      totalAiGarrison: Object.values(world.territories).reduce((sum, province) => sum + province.garrison, 0),
      weeklyStraitTolls: 0,
      activeWarCount: 0,
      vassalCount: 0,
      courthouseDiscountSum: 0,
      capitalPalaceLevels: 0,
      crimeEconomyMultiplier: 1,
      advMods: computeTechAdvantageModifiers(world.nation),
      legMods: computeCivilizationLegacyModifiers(world.nation),
      aiDiffIncomeMult: 1,
      gameMode: 'EMPIRES_1440',
    }).weeklyInfrastructureUpkeep;
  assert.equal(
    aiWeeklyInfrastructureBill(built) - aiWeeklyInfrastructureBill(plain),
    extraBill,
    'AI weekly economy must deduct the same infrastructure bill as the shared upkeep calculator'
  );
});

test('Progressive upkeep: Lv.3+ buildings incur higher marginal daily maintenance than Lv.1-2', () => {
  const lv2 = calculateInfrastructureUpkeep([mkProv(1, 'A', { factory: 2 })], 1).buildingMaintenanceGold;
  const lv3 = calculateInfrastructureUpkeep([mkProv(1, 'A', { factory: 3 })], 1).buildingMaintenanceGold;
  const lv5 = calculateInfrastructureUpkeep([mkProv(1, 'A', { factory: 5 })], 1).buildingMaintenanceGold;
  assert.equal(lv2, Number((2 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.factory).toFixed(1)));
  assert.ok(
    lv3 - lv2 > BUILDING_MAINTENANCE_GOLD_PER_LEVEL.factory * 1.4,
    `Lv.3 marginal upkeep (${(lv3 - lv2).toFixed(2)}) must exceed Lv.1-2 linear rate`
  );
  assert.ok(
    lv5 > 7 * BUILDING_MAINTENANCE_GOLD_PER_LEVEL.factory,
    `Lv.5 upkeep (${lv5}) must scale progressively above 5x linear`
  );
});
