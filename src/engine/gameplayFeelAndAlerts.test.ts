import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  buildPeaceConquestSummary,
  classifyCoalitionRiskTier,
  computeSmartCoreLoopAlerts,
  evaluateRivalCoalitionAssessment,
} from './gameplayFeelAndAlerts';
import type { ActiveWar } from '../types/game';

test('classifyCoalitionRiskTier maps AE thresholds accurately', () => {
  assert.equal(classifyCoalitionRiskTier(10), 'SAFE');
  assert.equal(classifyCoalitionRiskTier(35), 'WATCH');
  assert.equal(classifyCoalitionRiskTier(58), 'WARNING');
  assert.equal(classifyCoalitionRiskTier(82), 'CRITICAL');
});

test('buildPeaceConquestSummary calculates annexed provinces, rank delta, and assimilation hint', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const beforeTerr = structuredClone(world.territories);
  const afterTerr = structuredClone(world.territories);
  const beforeNations = structuredClone(world.nations);
  const afterNations = structuredClone(world.nations);

  const playerId = '792';
  const enemyProv = Object.values(afterTerr).find((t) => t.ownerId !== playerId);
  assert.ok(enemyProv);
  const enemyId = enemyProv.ownerId;
  enemyProv.ownerId = playerId;
  enemyProv.coreOwnerId = enemyId;
  afterNations[playerId].aggressiveExpansion = 22;

  const war: ActiveWar = {
    id: 'war-test-1',
    name: 'Test Savaşı',
    attackerId: playerId,
    defenderId: enemyId,
    attackers: [playerId],
    defenders: [enemyId],
    startedTick: 1,
    attackerWarScore: 48,
    casualtiesAttacker: 1200,
    casualtiesDefender: 3500,
  };

  const summary = buildPeaceConquestSummary({
    request: {
      warId: war.id,
      mode: 'PEACE_DEMANDS',
      demandedTerritoryIds: [enemyProv.id],
      demandReparations: true,
    },
    war,
    playerNationId: playerId,
    tick: 120,
    gameMode: 'EMPIRES_1440',
    beforeNations,
    afterNations,
    beforeTerritories: beforeTerr,
    afterTerritories: afterTerr,
    afterRelations: world.relations,
  });

  assert.ok(summary);
  assert.equal(summary.provincesGained, 1);
  assert.equal(summary.provincesLost, 0);
  assert.equal(summary.hasUnassimilatedGains, true);
  assert.equal(summary.reparationsDemanded, true);
  assert.match(summary.nextSuggestedGoal, /asimilasyon/i);
});

test('computeSmartCoreLoopAlerts prioritizes ready peace and coalition risk and caps at 2 alerts', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const playerId = '792';
  const player = world.nations[playerId];
  player.activeResearch = null;
  player.treasury = 1200;
  player.aggressiveExpansion = 78;

  // Ensure at least one rival has negative relation
  const rivalId = Object.keys(world.nations).find(
    (id) => id !== playerId && !world.nations[id].isEliminated
  )!;
  const relKey = playerId < rivalId ? `${playerId}_${rivalId}` : `${rivalId}_${playerId}`;
  world.relations[relKey] = {
    nationA: playerId < rivalId ? playerId : rivalId,
    nationB: playerId < rivalId ? rivalId : playerId,
    score: -55,
    isAllied: false,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasMilitaryAccess: false,
    hasEmbargo: false,
    truceUntilTick: 0,
  };

  // Occupy half of the rival's provinces so territory warBalanceScore >= 25% (even if attackerWarScore is battle-inflated to 99)
  const rivalProvs = Object.values(world.territories).filter(
    (t) => t.ownerId === rivalId && !t.isOccupied
  );
  const halfCount = Math.max(1, Math.ceil(rivalProvs.length / 2));
  for (let i = 0; i < halfCount; i++) {
    rivalProvs[i].ownerId = playerId;
    rivalProvs[i].isOccupied = true;
    rivalProvs[i].occupiedFromId = rivalId;
  }

  const war: ActiveWar = {
    id: 'war-ready-1',
    name: 'Barışa Hazır Savaş',
    attackerId: playerId,
    defenderId: rivalId,
    attackers: [playerId],
    defenders: [rivalId],
    startedTick: 5,
    attackerWarScore: 99,
    casualtiesAttacker: 400,
    casualtiesDefender: 1500,
  };

  const alerts = computeSmartCoreLoopAlerts({
    playerNation: player,
    playerNationId: playerId,
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [war],
    gameMode: 'EMPIRES_1440',
    tick: 50,
    dismissedIds: {},
  });

  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].kind, 'PEACE_READY');
  assert.ok(
    !alerts[0].title.includes('+%99') || rivalProvs.length <= 1,
    `PEACE_READY must reflect territory warBalanceScore rather than battle-inflated +99%: ${alerts[0].title}`
  );
  assert.equal(alerts[1].kind, 'COALITION_THREAT');

  const assessment = evaluateRivalCoalitionAssessment({
    playerNationId: playerId,
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(assessment.riskTier, 'CRITICAL');
  assert.ok(assessment.hostileRivals.length >= 1);
});
