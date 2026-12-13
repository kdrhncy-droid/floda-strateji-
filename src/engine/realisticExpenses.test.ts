import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nation, Territory } from '../types/game';
import {
  BUILDING_MAINTENANCE_GOLD_PER_LEVEL,
  FREE_GOVERNED_PROVINCES,
  PROVINCE_GOVERNANCE_GOLD_PER_DAY,
  calculateInfrastructureUpkeep,
  calculateNationEconomy,
  computeAdminCostMult,
} from './simulationEngine';
import { computeGameTick } from './tickEngine';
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
  assert.equal(calculateInfrastructureUpkeep([dense], 1).governanceGold, 0);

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
  assert.ok(
    plainTreasury - builtTreasury >= extraBill * 0.65,
    `extra weekly infra bill ≈ ${extraBill} (net of building income), observed delta ${plainTreasury - builtTreasury}`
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
