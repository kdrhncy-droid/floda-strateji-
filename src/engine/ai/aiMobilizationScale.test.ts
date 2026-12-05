import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Territory } from '../../types/game';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import {
  computeAiPeacetimeMaxQueues,
  computeAiWartimeMobilizationLimits,
  computeAiWartimePerFrontBatch,
  selectAiWartimeLevyTargets,
} from './aiMobilizationScale';
import { evaluateWartimeAiOperations } from './aiWartimeOperations';

test('computeAiWartimeMobilizationLimits scales realistically across empire tiers and economy', () => {
  // Small state (1-7 provinces): capped at 1 even with huge wealth
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 5,
      activeTrainingProvCount: 0,
      treasury: 50000,
      manpower: 100000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'CHAOS',
    }),
    { maxConcurrentTraining: 1, maxLevyFronts: 1 }
  );

  // Mid power (8-15 provinces): up to 2
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 12,
      activeTrainingProvCount: 0,
      treasury: 5000,
      manpower: 20000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'NORMAL',
    }),
    { maxConcurrentTraining: 2, maxLevyFronts: 2 }
  );

  // Great power (16-29 provinces): up to 3 when economy supports it
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 22,
      activeTrainingProvCount: 0,
      treasury: 10000,
      manpower: 30000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'NORMAL',
    }),
    { maxConcurrentTraining: 3, maxLevyFronts: 3 }
  );

  // Superpower (30+ provinces): 4 on NORMAL, 5 on AGGRESSIVE / CHAOS
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 34,
      activeTrainingProvCount: 0,
      treasury: 20000,
      manpower: 60000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'NORMAL',
    }),
    { maxConcurrentTraining: 4, maxLevyFronts: 4 }
  );
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 34,
      activeTrainingProvCount: 0,
      treasury: 20000,
      manpower: 60000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'AGGRESSIVE',
    }),
    { maxConcurrentTraining: 5, maxLevyFronts: 5 }
  );

  // Broke superpower cannot over-split into 4-5 queues without gold/manpower
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 34,
      activeTrainingProvCount: 0,
      treasury: 900,
      manpower: 6000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'AGGRESSIVE',
    }),
    { maxConcurrentTraining: 5, maxLevyFronts: 1 }
  );

  // Respects already active training queues
  assert.deepEqual(
    computeAiWartimeMobilizationLimits({
      provinceCount: 34,
      activeTrainingProvCount: 3,
      treasury: 20000,
      manpower: 60000,
      minUnitGoldCost: 400,
      aiAggressiveness: 'NORMAL',
    }),
    { maxConcurrentTraining: 4, maxLevyFronts: 1 }
  );
});

test('computeAiPeacetimeMaxQueues scales by both empire size and treasury', () => {
  assert.equal(computeAiPeacetimeMaxQueues(4, 25000), 1);
  assert.equal(computeAiPeacetimeMaxQueues(10, 5000), 2);
  assert.equal(computeAiPeacetimeMaxQueues(20, 12000), 3);
  assert.equal(computeAiPeacetimeMaxQueues(32, 18000), 4);
  assert.equal(computeAiPeacetimeMaxQueues(32, 3000), 1);
});

test('selectAiWartimeLevyTargets picks distinct threatened, frontline, and interior hub cities', () => {
  const mk = (id: string, extra: Partial<Territory> = {}) =>
    mkFaz3Territory(id, { ownerId: 'AI', coreOwnerId: 'AI', garrison: 4000, ...extra });
  const t1 = mk('THREAT_1', { baseGdp: 10 });
  const t2 = mk('THREAT_2', { baseGdp: 10 });
  const f1 = mk('FRONT_1', { garrison: 2000 });
  const cap = mk('CAP', { isCapital: true, baseGdp: 30, population: 1200 });
  const hub = mk('HUB', { baseGdp: 25, population: 900 });

  const picked = selectAiWartimeLevyTargets({
    maxLevyFronts: 4,
    unbesiegedThreatened: [t1, t2],
    unbesiegedFrontline: [t1, t2, f1],
    ownedProvs: [t1, t2, f1, cap, hub],
    capitalTerritoryId: 'CAP',
    isEligibleForQueue: () => true,
    getProvinceThreatScore: (p) => (p.id === 'THREAT_1' ? 5000 : 2000),
    isCoastal: () => false,
  });

  assert.deepEqual(
    picked.map((p) => p.id),
    ['THREAT_1', 'THREAT_2', 'FRONT_1', 'CAP']
  );
  assert.ok(computeAiWartimePerFrontBatch(4000, 4, 20000) >= 2000);
});

test('wealthy 32-province wartime AI opens parallel multi-province queues and pays full gold and manpower', () => {
  const territories: Record<string, Territory> = {};
  for (let i = 0; i < 32; i++) {
    const id = `AI_${i}`;
    const neighbors = [];
    if (i > 0) neighbors.push(`AI_${i - 1}`);
    if (i < 31) neighbors.push(`AI_${i + 1}`);
    if (i < 4) neighbors.push('ENM_0');
    territories[id] = mkFaz3Territory(id, {
      ownerId: 'AI',
      coreOwnerId: 'AI',
      isCapital: i === 15,
      garrison: 2500,
      baseGdp: 12 + (i % 5),
      population: 500 + i * 20,
      neighbors,
    });
  }
  territories.ENM_0 = mkFaz3Territory('ENM_0', {
    ownerId: 'P',
    coreOwnerId: 'P',
    isCapital: true,
    garrison: 18000,
    neighbors: ['AI_0', 'AI_1', 'AI_2', 'AI_3'],
  });

  const startTreasury = 30000;
  const startManpower = 120000;
  const nations = {
    AI: mkFaz3Nation('AI', {
      treasury: startTreasury,
      manpower: startManpower,
      capitalTerritoryId: 'AI_15',
    }),
    P: mkFaz3Nation('P', {
      treasury: 10000,
      manpower: 50000,
      capitalTerritoryId: 'ENM_0',
    }),
  };
  const war: ActiveWar = {
    id: 'W_SUPER',
    name: 'Great War',
    attackerId: 'P',
    defenderId: 'AI',
    attackers: ['P'],
    defenders: ['AI'],
    attackerWarScore: 0,
    startedTick: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const result = evaluateWartimeAiOperations({
    nextTick: 12,
    playerNationId: 'P',
    nations,
    territories,
    relations: {},
    wars: [war],
    movements: [],
    aiAggressiveness: 'AGGRESSIVE',
  });

  assert.ok(result);
  const queuedProvs = Object.values(result.updatedTerritories).filter(
    (t) => t.ownerId === 'AI' && (t.recruitmentQueue?.length || 0) > 0
  );
  assert.equal(queuedProvs.length, 5, 'aggressive 32-province wealthy AI should open 5 concurrent queues');

  const totalQueuedTroops = queuedProvs.reduce(
    (sum, t) => sum + (t.recruitmentQueue?.[0]?.troops || 0),
    0
  );
  const totalQueuedGold = queuedProvs.reduce(
    (sum, t) => sum + (t.recruitmentQueue?.[0]?.goldCost || 0),
    0
  );
  assert.ok(totalQueuedTroops >= 5000);
  assert.equal(result.updatedNations.AI.manpower, startManpower - totalQueuedTroops);
  assert.equal(result.updatedNations.AI.treasury, startTreasury - totalQueuedGold);
});
