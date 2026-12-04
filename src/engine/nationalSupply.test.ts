import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCapitalSupplyConnectivity,
  computeNationalSupplyCapacity,
  computeProvinceSupplyContribution,
} from './nationalSupplyEngine';
import { calculateNationEconomy } from './simulationEngine';
import { computeAiWeeklyEconomyNet } from './ai/aiEconomyBalance';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { evaluateWeeklySupplyAndSeasonAttrition, getGameSeason } from './seasonSupplyAndAiProfile';
import { ActiveBattle, ActiveWar, Nation, Territory } from '../types/game';

function mkNation(id: string, capitalTerritoryId: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name: id === 'OTT' ? 'Osmanlı İmparatorluğu' : 'Komşu Krallık',
    color: '#c89d54',
    flagCode: 'TR',
    capitalTerritoryId,
    treasury: 10000,
    manpower: 150000,
    stability: 80,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    ideology: 'MONARCHY',
    taxRate: 'NORMAL',
    budgetMilitary: 50,
    budgetResearch: 50,
    budgetAdmin: 50,
    budget: { taxRate: 15, military: 50, research: 50, infrastructure: 50 },
    techPoints: 0,
    unlockedTechs: [],
    techResearchProgress: {},
    enactedReforms: [],
    isEliminated: false,
    diplomacyPoints: 5,
    maxDiplomacyPoints: 8,
    inflation: 0,
    logisticsInvestmentTier: 0,
    ...overrides,
  } as unknown as Nation;
}

function mkTerritory(
  id: string,
  ownerId: string,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: false,
    isCoastal: false,
    terrain: 'OVA',
    resource: 'ALTIN',
    population: 400,
    baseGdp: 100,
    garrison: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 },
    fortLevel: 0,
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    centroid: [29.0, 41.0],
    neighbors: [],
    unrest: 0,
    assimilation: 100,
    ...overrides,
  } as Territory;
}

test('land army base upkeep is reduced another 10% for both player and AI', () => {
  const nation = mkNation('OTT', 'IST');
  const capital = mkTerritory('IST', 'OTT', { isCapital: true, resource: 'TAHIL', garrison: 10000 });
  const territories = { IST: capital };
  const supply = computeNationalSupplyCapacity({ nation, nations: { OTT: nation }, territories, totalActiveTroops: 10000 });
  const expected = 10 * 3.015 * 0.9 * 1.25 * supply.upkeepSurchargeMult;
  const player = calculateNationEconomy(nation, territories, { OTT: nation }, {}, []);
  assert.equal(player.militaryUpkeep, Math.round(expected));
  const ai = computeAiWeeklyEconomyNet({
    nation, ownedTerrs: [capital], totalAiGarrison: 10000, weeklyStraitTolls: 0,
    activeWarCount: 0, vassalCount: 0, courthouseDiscountSum: 0, capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1, advMods: computeTechAdvantageModifiers(nation),
    legMods: computeCivilizationLegacyModifiers(nation), aiDiffIncomeMult: 1, nationalSupplyProfile: supply,
  });
  assert.equal(ai.weeklyMilitaryUpkeep, Math.round(expected * 7));
});

test('national supply capacity grows by 25% while overage remains costly', () => {
  const nation = mkNation('OTT', 'IST');
  const capital = mkTerritory('IST', 'OTT', { isCapital: true });
  const contribution = computeProvinceSupplyContribution(capital, { isCapitalRoot: true });
  const profile = computeNationalSupplyCapacity({ nation, nations: { OTT: nation }, territories: { IST: capital }, totalActiveTroops: 50_000 });
  const expected = Math.round(((12_000 + contribution.rawTotal) * 1.25) / 500) * 500;
  assert.equal(profile.totalCapacity, expected);
  assert.ok(profile.overageTroops > 0);
  assert.ok(profile.upkeepSurchargeMult > 1);
  assert.ok(profile.overCapacityCombatMultiplier < 1);
});

test('National supply aggregates Capital + connected cities, granary, supply depot, food resources, and logistics investment', () => {
  const ottBase = mkNation('OTT', 'IST', { logisticsInvestmentTier: 0 });
  const ottLog = mkNation('OTT', 'IST', { logisticsInvestmentTier: 2 });

  const ist = mkTerritory('IST', 'OTT', {
    isCapital: true,
    isCoastal: true,
    population: 900,
    resource: 'BALIK_DENIZ',
    garrison: 15_000,
    neighbors: ['EDR'],
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 1,
      shipyard: 0,
      mint: 0,
      granary: 1,
    },
  });
  const edr = mkTerritory('EDR', 'OTT', {
    population: 600,
    resource: 'TAHIL',
    garrison: 10_000,
    neighbors: ['IST', 'ANK'],
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 2,
    },
  });
  const ank = mkTerritory('ANK', 'OTT', {
    population: 500,
    resource: 'SIGIR',
    garrison: 5_000,
    neighbors: ['EDR'],
  });

  const territories = { IST: ist, EDR: edr, ANK: ank };
  const nations = { OTT: ottBase };

  const edrContrib = computeProvinceSupplyContribution(edr);
  assert.equal(edrContrib.granary, 4_800, '2 levels of granary contribute 4,800');
  assert.equal(edrContrib.foodResource, 1_650, 'Grain contributes 1,650');

  const baseProfile = computeNationalSupplyCapacity({
    nation: ottBase,
    territories,
    nations,
  });
  const boostedProfile = computeNationalSupplyCapacity({
    nation: ottLog,
    territories,
    nations: { OTT: ottLog },
  });

  assert.equal(baseProfile.connectedProvinceCount, 3);
  assert.equal(baseProfile.status, 'HEALTHY');
  assert.ok(baseProfile.breakdown.granaries > 0);
  assert.ok(baseProfile.breakdown.supplyDepots >= 7_500); // 2000 + 5500 capital hub bonus
  assert.ok(baseProfile.breakdown.foodResources >= 4_150);
  assert.ok(
    boostedProfile.totalCapacity > baseProfile.totalCapacity + 10_000,
    'Logistics investment tier expands Capital supply capacity via flat + percentage bonus'
  );
});

test('Two-way severance: cut-off homeland cities and blockaded ports immediately reduce National Supply Capacity (120B -> lower)', () => {
  const ott = mkNation('OTT', 'IST');
  const hun = mkNation('HUN', 'BUD');

  const ist = mkTerritory('IST', 'OTT', {
    isCapital: true,
    isCoastal: false, // landlocked scenario first to test land corridor cut
    population: 1200,
    garrison: 20_000,
    neighbors: ['BUR'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 3, shipyard: 0, mint: 0, granary: 3,
    },
  });
  const bur = mkTerritory('BUR', 'OTT', {
    population: 800,
    resource: 'TAHIL',
    garrison: 5_000,
    neighbors: ['IST', 'KON', 'ANK'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 2, shipyard: 0, mint: 0, granary: 2,
    },
  });
  const kon = mkTerritory('KON', 'OTT', {
    population: 900,
    resource: 'TAHIL',
    garrison: 10_000,
    neighbors: ['BUR', 'ANK'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 4, shipyard: 0, mint: 0, granary: 4,
    },
  });
  const ank = mkTerritory('ANK', 'OTT', {
    population: 900,
    resource: 'SIGIR',
    garrison: 10_000,
    neighbors: ['BUR', 'KON'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 3, shipyard: 0, mint: 0, granary: 3,
    },
  });

  const intact = computeNationalSupplyCapacity({
    nation: ott,
    territories: { IST: ist, BUR: bur, KON: kon, ANK: ank },
    nations: { OTT: ott, HUN: hun },
  });
  assert.equal(intact.connectedProvinceCount, 4);
  assert.equal(intact.disconnectedProvinceCount, 0);

  // Enemy occupies the land bridge BUR -> KON & ANK are cut off from Capital!
  const burOccupied: Territory = { ...bur, isOccupied: true, occupiedById: 'HUN' };
  const severed = computeNationalSupplyCapacity({
    nation: ott,
    territories: { IST: ist, BUR: burOccupied, KON: kon, ANK: ank },
    nations: { OTT: ott, HUN: hun },
  });

  assert.equal(severed.connectedProvinceCount, 1, 'Only IST remains connected to Capital');
  assert.equal(severed.disconnectedProvinceCount, 3, 'BUR (occupied), KON, and ANK cannot supply Capital');
  assert.ok(
    severed.totalCapacity < intact.totalCapacity * 0.55,
    `National capacity must drop sharply when regions are severed (${intact.totalCapacity} -> ${severed.totalCapacity})`
  );
  assert.ok(severed.severedPotentialCapacity > 20_000);

  // Coastal sea-lane connectivity: if Capital has an unblockaded port and KON has a port, they reconnect via sea
  const istPort = { ...ist, isCoastal: true };
  const konPort = { ...kon, isCoastal: true };
  const seaLinked = computeCapitalSupplyConnectivity({
    nationId: 'OTT',
    territories: { IST: istPort, BUR: burOccupied, KON: konPort, ANK: ank },
    nations: { OTT: ott, HUN: hun },
  });
  assert.equal(seaLinked.capitalHasSeaAccess, true);
  assert.ok(seaLinked.connectedProvinceIds.has('KON'), 'Friendly port reconnects Anatolia via sea lane');
  assert.ok(seaLinked.connectedProvinceIds.has('ANK'), 'Hinterland connected to friendly port supplies Capital');
});

test('Stacking 100,000 troops in ONE siege/city within National Supply Capacity causes ZERO penalty, ZERO warning, ZERO pause', () => {
  // Build enough connected cities to reach >= 105,000 National Supply Capacity
  const ott = mkNation('OTT', 'C0', { logisticsInvestmentTier: 4 });
  const territories: Record<string, Territory> = {};
  for (let i = 0; i < 6; i++) {
    const id = `C${i}`;
    territories[id] = mkTerritory(id, 'OTT', {
      isCapital: i === 0,
      population: 1200,
      resource: 'TAHIL',
      garrison: i === 1 ? 80_000 : i === 0 ? 10_000 : 2_500,
      units: {
        infantry: i === 1 ? 80_000 : i === 0 ? 10_000 : 2_500,
        armor: 0,
        airDrone: 0,
      },
      neighbors: [i > 0 ? `C${i - 1}` : 'C1', i < 5 ? `C${i + 1}` : 'C4'],
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
        supplyDepot: 2, shipyard: 0, mint: 0, granary: 2,
      },
    });
  }

  const profile = computeNationalSupplyCapacity({
    nation: ott,
    territories,
    nations: { OTT: ott },
  });
  assert.ok(
    profile.totalCapacity >= 105_000,
    `Expected pool >= 105k, got ${profile.totalCapacity}`
  );

  // March another 20,000 into C1 -> 100,000 troops stacked in ONE city!
  const out = computeGameTick({
    tick: 120,
    hour: 18,
    hoursStep: 6,
    speed: 2,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'OTT',
    nations: { OTT: ott },
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [
      {
        id: 'mv_stack',
        ownerId: 'OTT',
        fromTerritoryId: 'C0',
        toTerritoryId: 'C1',
        troops: 20_000,
        units: { infantry: 20_000, armor: 0, airDrone: 0 },
        progress: 99,
        isAttack: false,
      },
    ],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.equal(out.territories.C1.garrison, 100_000);
  assert.equal(Boolean(out.shouldPause), false, 'Never pauses when stacking 100k in one city');
  assert.equal(out.supplyOverflowAlert, undefined, 'Zero warning popup emitted');

  const econ = calculateNationEconomy(ott, out.territories, out.nations, {}, []);
  assert.equal(econ.nationalSupply?.status, 'HEALTHY');
  assert.equal(econ.nationalSupply?.upkeepSurchargeMult, 1.0);
  assert.equal(econ.nationalSupply?.upkeepSurchargePct, 0);

  const weekly = evaluateWeeklySupplyAndSeasonAttrition({
    territories: out.territories,
    nations: out.nations,
    season: getGameSeason(126, 'EMPIRES_1440'),
    playerNationId: 'OTT',
    wars: [],
    tick: 126,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(weekly.playerTotalLoss, 0, 'Zero attrition on 100k stack within national supply pool');
  assert.equal(weekly.updatedTerritories.C1.garrison, 100_000);
});

test('Over-capacity (>100%) applies proportional gold upkeep surcharge & battle morale/combat drag identically to Player and AI without pausing', () => {
  const player = mkNation('OTT', 'IST', { treasury: 10000 });
  const ai = mkNation('VEN', 'VNC', { treasury: 10000 });

  // Healthy baseline vs Over-capacity (~135% utilization -> +35% upkeep surcharge)
  const mkSymmetricProvs = (ownerId: string, garrisonSize: number) => {
    const cap = mkTerritory(`${ownerId}_CAP`, ownerId, {
      isCapital: true,
      population: 600,
      garrison: garrisonSize,
      units: { infantry: garrisonSize, armor: 0, airDrone: 0 },
      neighbors: [`${ownerId}_B`, 'CONTESTED'],
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
        supplyDepot: 2, shipyard: 0, mint: 0, granary: 2,
      },
    });
    const sub = mkTerritory(`${ownerId}_B`, ownerId, {
      population: 600,
      resource: 'TAHIL',
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      neighbors: [`${ownerId}_CAP`],
      buildings: {
        factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
        supplyDepot: 2, shipyard: 0, mint: 0, granary: 2,
      },
    });
    return { cap, sub };
  };

  // First inspect capacity of this 2-city core
  const sample = mkSymmetricProvs('OTT', 10_000);
  const baseSupply = computeNationalSupplyCapacity({
    nation: player,
    territories: { OTT_CAP: sample.cap, OTT_B: sample.sub },
    nations: { OTT: player },
  });
  const cap = baseSupply.totalCapacity;
  const overTroops = Math.round(cap * 1.35);

  const pSet = mkSymmetricProvs('OTT', overTroops);
  const aSet = mkSymmetricProvs('VEN', overTroops);
  const healthySet = mkSymmetricProvs('OTT', Math.round(cap * 0.5));

  // Player economy: over-capacity has ~+35% higher per-troop upkeep rate than healthy
  const playerHealthySupply = computeNationalSupplyCapacity({
    nation: player,
    territories: { OTT_CAP: healthySet.cap, OTT_B: healthySet.sub },
    nations: { OTT: player },
  });
  const playerOverSupply = computeNationalSupplyCapacity({
    nation: player,
    territories: { OTT_CAP: pSet.cap, OTT_B: pSet.sub },
    nations: { OTT: player },
  });
  assert.equal(playerHealthySupply.status, 'HEALTHY');
  assert.equal(playerOverSupply.status, 'CRITICAL');
  assert.ok(
    playerOverSupply.upkeepSurchargePct >= 30 && playerOverSupply.upkeepSurchargePct <= 40,
    `Expected ~35% surcharge, got +${playerOverSupply.upkeepSurchargePct}%`
  );

  // Verify Player vs AI upkeep parity in computeAiWeeklyEconomyNet & calculateNationEconomy
  const pEcon = calculateNationEconomy(
    player,
    { OTT_CAP: pSet.cap, OTT_B: pSet.sub },
    { OTT: player },
    {},
    []
  );
  const aiSupply = computeNationalSupplyCapacity({
    nation: ai,
    territories: { VEN_CAP: aSet.cap, VEN_B: aSet.sub },
    nations: { VEN: ai },
  });
  assert.equal(aiSupply.upkeepSurchargeMult, playerOverSupply.upkeepSurchargeMult);

  const advMods = computeTechAdvantageModifiers(ai);
  const legMods = computeCivilizationLegacyModifiers(ai);
  const aiWeeklyBase = computeAiWeeklyEconomyNet({
    nation: ai,
    ownedTerrs: [aSet.cap, aSet.sub],
    totalAiGarrison: overTroops,
    weeklyStraitTolls: 0,
    activeWarCount: 0,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
    nationalSupplyProfile: { ...aiSupply, upkeepSurchargeMult: 1.0 },
  });
  const aiWeeklyOver = computeAiWeeklyEconomyNet({
    nation: ai,
    ownedTerrs: [aSet.cap, aSet.sub],
    totalAiGarrison: overTroops,
    weeklyStraitTolls: 0,
    activeWarCount: 0,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
    nationalSupplyProfile: aiSupply,
  });
  assert.ok(
    Math.abs(
      aiWeeklyOver.weeklyMilitaryUpkeep / Math.max(1, aiWeeklyBase.weeklyMilitaryUpkeep) -
        aiSupply.upkeepSurchargeMult
    ) < 0.03,
    'AI military upkeep scales proportionally with over-capacity surcharge'
  );
  assert.ok(
    Math.abs(pEcon.militaryUpkeep * 7 - aiWeeklyOver.weeklyMilitaryUpkeep) < 25,
    `Player (${pEcon.militaryUpkeep * 7}) and AI (${aiWeeklyOver.weeklyMilitaryUpkeep}) pay matching weekly upkeep for identical over-capacity armies`
  );

  // Verify battle morale ceiling & never auto-pauses during over-capacity combat
  const war: ActiveWar = {
    id: 'w1',
    name: 'Osmanlı-Venedik Savaşı',
    attackerId: 'OTT',
    defenderId: 'VEN',
    attackers: ['OTT'],
    defenders: ['VEN'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const battle: ActiveBattle = {
    id: 'btl1',
    territoryId: 'VEN_CAP',
    attackerId: 'OTT',
    defenderId: 'VEN',
    attackerTroops: 15_000,
    defenderTroops: 15_000,
    attackerUnits: { infantry: 15_000, armor: 0, airDrone: 0 },
    defenderUnits: { infantry: 15_000, armor: 0, airDrone: 0 },
    attackerInitialTroops: 15_000,
    defenderInitialTroops: 15_000,
    attackerMorale: 100,
    defenderMorale: 100,
    round: 0,
    fromTerritoryId: 'OTT_CAP',
  };

  const tickOut = computeGameTick({
    tick: 100,
    hour: 6,
    hoursStep: 6,
    speed: 2,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'OTT',
    nations: { OTT: player, VEN: ai },
    territories: {
      OTT_CAP: { ...pSet.cap, neighbors: ['OTT_B', 'VEN_CAP'] },
      OTT_B: pSet.sub,
      VEN_CAP: { ...aSet.cap, neighbors: ['VEN_B', 'OTT_CAP'] },
      VEN_B: aSet.sub,
    },
    relations: {},
    wars: [war],
    battles: [battle],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.equal(Boolean(tickOut.shouldPause), false, 'Over-capacity never pauses game');
  assert.equal(tickOut.supplyOverflowAlert, undefined);
  assert.ok(tickOut.battles.length === 1);
  assert.ok(
    tickOut.battles[0].attackerMorale! <= playerOverSupply.overCapacityMoraleCap,
    `Over-capacity caps attacker morale to <= ${playerOverSupply.overCapacityMoraleCap}`
  );
  assert.ok(
    tickOut.battles[0].defenderMorale! <= aiSupply.overCapacityMoraleCap,
    `Over-capacity caps AI defender morale identically to <= ${aiSupply.overCapacityMoraleCap}`
  );
});

test('Encircled frontline army loses morale/combat power while well-supplied rear/other-front armies stay full morale', () => {
  const ott = mkNation('OTT', 'IST', { logisticsInvestmentTier: 4 });
  const hun = mkNation('HUN', 'BUD');

  const ist = mkTerritory('IST', 'OTT', {
    isCapital: true,
    population: 1200,
    resource: 'TAHIL',
    garrison: 20_000,
    neighbors: ['FRONT_SUPPLIED', 'GAP'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 4, shipyard: 0, mint: 0, granary: 4,
    },
  });
  const frontSupplied = mkTerritory('FRONT_SUPPLIED', 'OTT', {
    population: 800,
    resource: 'TAHIL',
    garrison: 12_000,
    unsuppliedDays: 0,
    neighbors: ['IST', 'BUD'],
    buildings: {
      factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0,
      supplyDepot: 4, shipyard: 0, mint: 0, granary: 4,
    },
  });
  const gapEnemy = mkTerritory('GAP', 'HUN', {
    population: 500,
    garrison: 5_000,
    neighbors: ['IST', 'POCKET'],
  });
  const pocket = mkTerritory('POCKET', 'OTT', {
    population: 500,
    garrison: 12_000,
    unsuppliedDays: 7, // 2 days past graceDays -> STARVING encircled pocket!
    neighbors: ['GAP', 'BUD'],
  });
  const bud = mkTerritory('BUD', 'HUN', {
    isCapital: true,
    population: 1200,
    garrison: 12_000,
    neighbors: ['FRONT_SUPPLIED', 'POCKET'],
  });

  const war: ActiveWar = {
    id: 'w_enc',
    name: 'Osmanlı-Macaristan Savaşı',
    attackerId: 'OTT',
    defenderId: 'HUN',
    attackers: ['OTT'],
    defenders: ['HUN'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // A modest attacker keeps both battles active long enough to compare supply effects.
  const out = computeGameTick({
    tick: 100,
    hour: 6,
    hoursStep: 1,
    speed: 4,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'OTT',
    nations: { OTT: ott, HUN: hun },
    territories: {
      IST: ist,
      FRONT_SUPPLIED: frontSupplied,
      GAP: gapEnemy,
      POCKET: pocket,
      BUD: bud,
    },
    relations: {},
    wars: [war],
    battles: [
      {
        id: 'btl_pocket',
        territoryId: 'POCKET',
        attackerId: 'HUN',
        defenderId: 'OTT',
        attackerTroops: 8_000,
        defenderTroops: 10_000,
        attackerUnits: { infantry: 8_000, armor: 0, airDrone: 0 },
        defenderUnits: { infantry: 10_000, armor: 0, airDrone: 0 },
        attackerInitialTroops: 8_000,
        defenderInitialTroops: 10_000,
        attackerMorale: 100,
        defenderMorale: 100,
        round: 0,
        fromTerritoryId: 'GAP',
      },
      {
        id: 'btl_supplied',
        territoryId: 'FRONT_SUPPLIED',
        attackerId: 'HUN',
        defenderId: 'OTT',
        attackerTroops: 8_000,
        defenderTroops: 10_000,
        attackerUnits: { infantry: 8_000, armor: 0, airDrone: 0 },
        defenderUnits: { infantry: 10_000, armor: 0, airDrone: 0 },
        attackerInitialTroops: 8_000,
        defenderInitialTroops: 10_000,
        attackerMorale: 100,
        defenderMorale: 100,
        round: 0,
        fromTerritoryId: 'BUD',
      },
    ],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  const bPocket = out.battles.find((b) => b.id === 'btl_pocket');
  const bSupplied = out.battles.find((b) => b.id === 'btl_supplied');
  assert.ok(bPocket && bSupplied, 'Both battles remain active after 1 sub-day round');
  assert.ok(
    bPocket.defenderMorale! <= 60,
    `Encircled pocket army morale collapses (${bPocket.defenderMorale})`
  );
  assert.ok(
    bSupplied.defenderMorale! > 80,
    `Connected supplied army retains high morale (${bSupplied.defenderMorale})`
  );
  assert.ok(
    bPocket.defenderTroops < bSupplied.defenderTroops,
    `Encircled pocket suffers heavier casualties (${bPocket.defenderTroops} vs ${bSupplied.defenderTroops})`
  );
});
