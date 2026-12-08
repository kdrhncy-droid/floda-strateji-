import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBattleAndSiegeTroops,
  computeNationActiveTroops,
} from './nationalSupplyEngine';
import { calculateNationEconomy } from './simulationEngine';
import { buildNationDiplomacySummary } from './nationDiplomacySummary';
import {
  ActiveBattle,
  ArmyMovement,
  Nation,
  SeaArmy,
  Territory,
} from '../types/game';

function makeNation(id: string, name = id): Nation {
  return {
    id,
    name,
    color: '#c89d54',
    treasury: 1000,
    manpower: 25000,
    stability: 80,
    aggressiveExpansion: 0,
    warExhaustion: 0,
    inflation: 0,
    diplomaticPoints: 50,
    legacyPoints: 20,
    legacyUnlocked: [],
    ideology: 'MONARCHY',
    research: {},
    unlockedTechs: [],
    activeResearch: null,
    activeResearchProgress: 0,
    capitalTerritoryId: `${id}_cap`,
    governmentTier: 1,
    taxRate: 0.2,
    militarySpending: 1,
    isPlayer: id === 'tur',
    isEliminated: false,
  } as unknown as Nation;
}

function makeTerritory(
  id: string,
  ownerId: string,
  garrison: number,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    population: 120,
    economy: 20,
    garrison,
    unrest: 0,
    isCoastal: false,
    isCapital: id.endsWith('_cap'),
    neighbors: [],
    buildings: {
      factory: 0,
      barracks: 0,
      armyHearth: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    ...overrides,
  } as unknown as Territory;
}

test('computeNationActiveTroops & calculateNationEconomy include marching, sea, stationed, battle, foreign relief, and uncontested siege troops without double-counting', () => {
  const tur = makeNation('tur', 'Osmanlı');
  const aly = makeNation('aly', 'Müttefik');
  const enm = makeNation('enm', 'Düşman');
  const nations = { tur, aly, enm };

  const territories: Record<string, Territory> = {
    tur_cap: makeTerritory('tur_cap', 'tur', 10000, { neighbors: ['aly_cap', 'enm_front', 'enm_siege'] }),
    aly_cap: makeTerritory('aly_cap', 'aly', 3000, {
      neighbors: ['tur_cap'],
      // Ally city under attack with Turkish relief army
    }),
    enm_cap: makeTerritory('enm_cap', 'enm', 9000, { neighbors: ['enm_front', 'enm_siege'] }),
    enm_front: makeTerritory('enm_front', 'enm', 4000, {
      neighbors: ['tur_cap', 'enm_cap'],
      // Turkish army currently attacking this province in `battles`
    }),
    enm_siege: makeTerritory('enm_siege', 'enm', 0, {
      neighbors: ['tur_cap', 'enm_cap'],
      siege: {
        territoryId: 'enm_siege',
        fromTerritoryId: 'tur_cap',
        attackerId: 'tur',
        defenderId: 'enm',
        attackerTroops: 3500,
        progress: 40,
        wallIntegrity: 80,
        startedTick: 1,
      },
    }),
    // Stale siege on enm_front while battle already tracks attackerTroops -> must NOT double-count!
    enm_contested_siege: makeTerritory('enm_contested_siege', 'enm', 2500, {
      neighbors: ['enm_cap'],
      stationedArmies: [{ id: 'st1', ownerId: 'tur', troops: 1500 } as never],
      siege: {
        territoryId: 'enm_contested_siege',
        fromTerritoryId: 'tur_cap',
        attackerId: 'tur',
        defenderId: 'enm',
        attackerTroops: 2200,
        progress: 10,
        wallIntegrity: 90,
        startedTick: 2,
      },
    }),
  };

  const movements: ArmyMovement[] = [
    {
      id: 'mv1',
      ownerId: 'tur',
      fromTerritoryId: 'tur_cap',
      toTerritoryId: 'enm_front',
      troops: 4500,
      progress: 0.4,
    } as unknown as ArmyMovement,
  ];

  const seaArmies: SeaArmy[] = [
    {
      id: 'sea1',
      ownerId: 'tur',
      troops: 2000,
      units: { infantry: 2000, armor: 0, airDrone: 0 },
    } as unknown as SeaArmy,
  ];

  const battles: ActiveBattle[] = [
    {
      id: 'btl1',
      territoryId: 'enm_front',
      attackerId: 'tur',
      defenderId: 'enm',
      attackerTroops: 6000,
      attackerUnits: { infantry: 6000, armor: 0, airDrone: 0 },
      defenderTroops: 4000,
      defenderUnits: { infantry: 4000, armor: 0, airDrone: 0 },
      round: 2,
    },
    {
      id: 'btl2',
      territoryId: 'enm_contested_siege',
      attackerId: 'tur',
      defenderId: 'enm',
      attackerTroops: 2200,
      attackerUnits: { infantry: 2200, armor: 0, airDrone: 0 },
      defenderTroops: 2500,
      defenderUnits: { infantry: 2500, armor: 0, airDrone: 0 },
      round: 1,
    },
    {
      id: 'btl3',
      territoryId: 'aly_cap',
      attackerId: 'enm',
      defenderId: 'aly',
      attackerTroops: 5000,
      attackerUnits: { infantry: 5000, armor: 0, airDrone: 0 },
      defenderTroops: 5000, // 3000 local ally garrison + 2000 Turkish relief (40%)
      defenderInitialTroops: 5000,
      defenderReliefOwnerId: 'tur',
      defenderReliefInitialTroops: 2000,
      defenderUnits: { infantry: 5000, armor: 0, airDrone: 0 },
      round: 1,
    },
  ];

  // Expected Turkish active troops:
  // - tur_cap garrison: 10,000
  // - stationed on enm_contested_siege: 1,500
  // - movement mv1: 4,500
  // - sea army sea1: 2,000
  // - battle btl1 attacker: 6,000
  // - battle btl2 attacker (deduplicated from enm_contested_siege.siege): 2,200
  // - battle btl3 foreign relief share (2000/5000 * 5000): 2,000
  // - uncontested siege on enm_siege: 3,500
  // Total = 31,700
  const expectedBattleAndSiege = 6000 + 2200 + 2000 + 3500;
  assert.equal(
    computeBattleAndSiegeTroops('tur', territories, battles),
    expectedBattleAndSiege
  );

  const activeTroops = computeNationActiveTroops({
    nationId: 'tur',
    territories,
    movements,
    seaArmies,
    battles,
  });
  assert.equal(activeTroops, 31700);

  const econ = calculateNationEconomy(
    tur,
    territories,
    nations,
    {},
    movements,
    [],
    'EMPIRES_1440',
    seaArmies,
    { tick: 10, isPlayer: true, battles }
  );
  assert.equal(econ.totalGarrison, 31700);
  assert.equal(econ.nationalSupply?.activeTroops, 31700);

  const summary = buildNationDiplomacySummary({
    targetNationId: 'tur',
    nations,
    territories,
    relations: {},
    wars: [],
    movements,
    battles,
    seaArmies,
    tick: 10,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(summary?.totalArmy, 31700);
});
