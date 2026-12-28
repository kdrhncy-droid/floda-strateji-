import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeHistoryMetricSeries,
  MAX_CAMPAIGN_HISTORY_POINTS,
  recordCampaignHistoryPoint,
  type CampaignHistoryPoint,
} from './campaignHistoryTracker';
import {
  ACHIEVEMENT_DEFINITIONS,
  evaluateCampaignAchievements,
} from './campaignAchievements';
import {
  buildUndoableArmyOrderRecord,
  canUndoArmyOrder,
  UNDO_ARMY_ORDER_MAX_PROGRESS,
  undoArmyOrderDomain,
} from './actions/undoArmyMove';
import { searchCommandEntities } from '../data/modernModFeatures';
import { SoundEngine } from '../utils/soundEngine';
import type { ArmyMovement, Nation, Territory } from '../types/game';
import type { NationEconomyBreakdown } from './simulationEngine';

function makeHistoryPoint(
  tick: number,
  overrides: Partial<CampaignHistoryPoint> = {}
): CampaignHistoryPoint {
  return {
    tick,
    dateLabel: `Gün ${tick}`,
    treasury: 1000 + tick * 10,
    monthlyIncome: 300 + tick * 2,
    gdp: 5000 + tick * 20,
    activeArmy: 25000 + tick * 100,
    territories: 12,
    population: 1_500_000,
    worldRank: 8,
    ...overrides,
  };
}

function makeTerritory(id: string, name: string, ownerId: string, garrison = 0): Territory {
  return {
    id,
    name,
    ownerId,
    isCapital: id === 't_istanbul',
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    population: 450_000,
    baseGdp: 180,
    economyInvested: 0,
    taxEfficiency: 1,
    happiness: 80,
    isCoastal: true,
    neighbors: ['t_ankara', 't_izmir'],
    centroid: [28.97, 41.01],
    buildings: {
      farm: 1,
      mine: 0,
      market: 1,
      barracks: 1,
      fort: 0,
      university: 0,
      port: 1,
      factory: 0,
      hospital: 0,
      railroad: 0,
      monument: 0,
    },
    terrain: 'PLAINS',
  } as unknown as Territory;
}

function makeNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name,
    flagCode: id,
    color: '#c83232',
    capitalTerritoryId: 't_istanbul',
    treasury: 12000,
    manpower: 40000,
    unlockedTechs: ['tech_1', 'tech_2', 'tech_3', 'tech_4', 'tech_5'],
    civilizationLegacies: { IMPERIAL_PROSPERITY: 1 },
    isEliminated: false,
    ...overrides,
  } as unknown as Nation;
}

function makeEconomy(overrides: Partial<NationEconomyBreakdown> = {}): NationEconomyBreakdown {
  return {
    territoryCount: 16,
    totalPopulation: 12_000_000,
    netDailyGold: 45,
    totalGarrison: 75000,
    nationalSupply: { activeTroops: 80000 },
    ...overrides,
  } as unknown as NationEconomyBreakdown;
}

test('campaignHistoryTracker captures baseline, respects 15-day interval, resets on rewind, and caps length', () => {
  let history: CampaignHistoryPoint[] = [];
  history = recordCampaignHistoryPoint(history, makeHistoryPoint(0, { treasury: 500 }));
  assert.equal(history.length, 1);

  // Same tick updates latest sample in place
  history = recordCampaignHistoryPoint(history, makeHistoryPoint(0, { treasury: 750 }));
  assert.equal(history.length, 1);
  assert.equal(history[0].treasury, 750);

  // Too soon (< 15 ticks): skipped
  history = recordCampaignHistoryPoint(history, makeHistoryPoint(10, { treasury: 900 }));
  assert.equal(history.length, 1);

  // >= 15 ticks: recorded
  history = recordCampaignHistoryPoint(history, makeHistoryPoint(15, { treasury: 1200 }));
  assert.equal(history.length, 2);

  // Series delta calculation
  const series = computeHistoryMetricSeries(history, 'treasury');
  assert.equal(series.min, 750);
  assert.equal(series.max, 1200);
  assert.equal(series.delta, 450);
  assert.equal(series.deltaPct, 60);

  // Rewind (tick < last.tick) restarts cleanly
  history = recordCampaignHistoryPoint(history, makeHistoryPoint(5, { treasury: 600 }));
  assert.equal(history.length, 1);
  assert.equal(history[0].tick, 5);

  // Downsampling cap at MAX_CAMPAIGN_HISTORY_POINTS
  let longHistory: CampaignHistoryPoint[] = [];
  for (let i = 0; i <= 250; i++) {
    longHistory = recordCampaignHistoryPoint(longHistory, makeHistoryPoint(i * 15));
  }
  assert.ok(longHistory.length <= MAX_CAMPAIGN_HISTORY_POINTS);
  assert.equal(longHistory[longHistory.length - 1].tick, 250 * 15);
});

test('campaignAchievements exposes 28 unique definitions and detects newly unlocked milestones', () => {
  assert.equal(ACHIEVEMENT_DEFINITIONS.length, 28);
  const uniqueIds = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.id));
  assert.equal(uniqueIds.size, 28);

  const playerNation = makeNation('TUR', 'Türkiye', {
    treasury: 18_000,
    unlockedTechs: ['t1', 't2', 't3', 't4', 't5'],
    civilizationLegacies: { IMPERIAL_PROSPERITY: 1 },
  });
  const nations = {
    TUR: playerNation,
    FRA: makeNation('FRA', 'Fransa'),
  };
  const territories = {
    t_istanbul: makeTerritory('t_istanbul', 'İstanbul', 'TUR', 40000),
  };

  const firstEval = evaluateCampaignAchievements(
    {
      playerNation,
      playerEconomy: makeEconomy({ territoryCount: 16, netDailyGold: 40 }),
      playerWorldRank: 1,
      startingProvinceCount: 10,
      territories,
      nations,
      relations: {
        FRA_TUR: { score: 60, isAllied: true, hasTradeAgreement: true } as never,
      },
      wars: [],
      navalFleets: [
        { id: 'f1', ownerId: 'TUR', ships: { heavy: 2, ranged: 1, fast: 1 } } as never,
      ],
    },
    {},
    1_700_000_000_000
  );

  assert.equal(firstEval.totalCount, 28);
  assert.ok(firstEval.unlockedCount >= 10);
  assert.ok(firstEval.newlyUnlocked.some((a) => a.id === 'ach_first_conquest'));
  assert.ok(firstEval.newlyUnlocked.some((a) => a.id === 'ach_regional_expansion'));
  assert.ok(firstEval.newlyUnlocked.some((a) => a.id === 'ach_world_hegemon'));
  assert.ok(firstEval.newlyUnlocked.some((a) => a.id === 'ach_first_ally'));
  assert.ok(firstEval.newlyUnlocked.some((a) => a.id === 'ach_first_fleet'));

  // Re-evaluating with previouslyUnlocked map yields 0 newlyUnlocked
  const prevMap: Record<string, number> = {};
  for (const ach of firstEval.newlyUnlocked) {
    prevMap[ach.id] = ach.unlockedAt ?? 1_700_000_000_000;
  }
  const secondEval = evaluateCampaignAchievements(
    {
      playerNation,
      playerEconomy: makeEconomy({ territoryCount: 16, netDailyGold: 40 }),
      playerWorldRank: 1,
      startingProvinceCount: 10,
      territories,
      nations,
      relations: {
        FRA_TUR: { score: 60, isAllied: true, hasTradeAgreement: true } as never,
      },
      wars: [],
      navalFleets: [
        { id: 'f1', ownerId: 'TUR', ships: { heavy: 2, ranged: 1, fast: 1 } } as never,
      ],
    },
    prevMap,
    1_700_000_005_000
  );
  assert.equal(secondEval.newlyUnlocked.length, 0);
  assert.equal(secondEval.unlockedCount, firstEval.unlockedCount);
});

test('undoArmyOrderDomain restores exact troops and unit composition back to origin and rejects far/naval/retreating orders', () => {
  const origin = makeTerritory('t_istanbul', 'İstanbul', 'TUR', 5000);
  origin.units = { infantry: 3000, armor: 1500, airDrone: 500 };
  const target = makeTerritory('t_ankara', 'Ankara', 'TUR', 1000);
  const territories = { t_istanbul: origin, t_ankara: target };

  const mv: ArmyMovement = {
    id: 'mv_1',
    ownerId: 'TUR',
    fromTerritoryId: 't_istanbul',
    toTerritoryId: 't_ankara',
    troops: 4000,
    units: { infantry: 2500, armor: 1000, airDrone: 500 },
    progress: 12,
    isNaval: false,
    isRetreating: false,
  } as unknown as ArmyMovement;

  const record = buildUndoableArmyOrderRecord({
    previousMovements: [],
    nextMovements: [mv],
    playerNationId: 'TUR',
    toTerritoryId: 't_ankara',
    tick: 4,
    targetName: 'Ankara',
  });
  assert.ok(record);
  assert.equal(record.troops, 4000);
  assert.equal(canUndoArmyOrder(record, [mv], 'TUR'), true);

  const undone = undoArmyOrderDomain({
    record,
    movements: [mv],
    territories,
    playerNationId: 'TUR',
  });
  assert.equal(undone.ok, true);
  assert.equal(undone.restoredTroops, 4000);
  assert.equal(undone.movements.length, 0);
  assert.equal(undone.territories.t_istanbul.garrison, 9000);
  assert.equal(undone.territories.t_istanbul.units?.infantry, 5500);
  assert.equal(undone.territories.t_istanbul.units?.armor, 2500);
  assert.equal(undone.territories.t_istanbul.units?.airDrone, 1000);

  // Reject if progress >= UNDO_ARMY_ORDER_MAX_PROGRESS
  const farMv = { ...mv, progress: UNDO_ARMY_ORDER_MAX_PROGRESS };
  assert.equal(canUndoArmyOrder(record, [farMv], 'TUR'), false);
  const tooFarRes = undoArmyOrderDomain({
    record,
    movements: [farMv],
    territories,
    playerNationId: 'TUR',
  });
  assert.equal(tooFarRes.ok, false);
  assert.equal(tooFarRes.reason, 'EXPIRED_OR_TOO_FAR');

  // Reject naval or retreating movements
  assert.equal(canUndoArmyOrder(record, [{ ...mv, isNaval: true }], 'TUR'), false);
  assert.equal(canUndoArmyOrder(record, [{ ...mv, isRetreating: true }], 'TUR'), false);
});

test('searchCommandEntities performs Turkish diacritic-insensitive matching across nations and provinces', () => {
  const nations = {
    TUR: makeNation('TUR', 'Türkiye Cumhuriyeti'),
    FRA: makeNation('FRA', 'Fransa'),
  };
  const territories = {
    t_istanbul: makeTerritory('t_istanbul', 'İstanbul', 'TUR', 15000),
    t_izmir: makeTerritory('t_izmir', 'İzmir', 'TUR', 5000),
    t_sanliurfa: makeTerritory('t_sanliurfa', 'Şanlıurfa', 'TUR', 2000),
  };

  const ist = searchCommandEntities({
    query: 'istanbul',
    territories,
    nations,
    playerNationId: 'TUR',
  });
  assert.equal(ist[0]?.kind, 'PROVINCE');
  assert.equal(ist[0]?.id, 't_istanbul');

  const tur = searchCommandEntities({
    query: 'turkiye',
    territories,
    nations,
    playerNationId: 'TUR',
  });
  assert.equal(tur[0]?.kind, 'NATION');
  assert.equal(tur[0]?.id, 'TUR');

  const urfa = searchCommandEntities({
    query: 'sanliurfa',
    territories,
    nations,
    playerNationId: 'TUR',
  });
  assert.equal(urfa[0]?.id, 't_sanliurfa');
});

test('SoundEngine synthesized SFX methods (playDeny, playTabSwitch, playAchievement) execute safely in headless Node', () => {
  const engine = new SoundEngine();
  assert.doesNotThrow(() => {
    engine.playDeny();
    engine.playTabSwitch();
    engine.playAchievement();
  });
});
