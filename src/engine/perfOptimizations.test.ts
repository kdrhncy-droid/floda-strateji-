import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  computeNationEconomySummary,
  computeNationTotalEconomyFast,
} from './core/economySourcesSummary';
import { computeWorldPowerRankings } from './worldRankings';
import { computeSmartCoreLoopAlerts } from './gameplayFeelAndAlerts';
import {
  canQuickPassFormableCheck,
  evaluateCivilizationFormation,
  listFormableCivilizationsFor,
} from './actions/formableCivilizations';

test('computeNationTotalEconomyFast matches computeNationEconomySummary bit-for-bit across WW2_1934', () => {
  const world = initializeWorld2026('WW2_1934');
  const ownedByNation = new Map<string, typeof world.territories[string][]>();
  for (const tid in world.territories) {
    const t = world.territories[tid];
    let list = ownedByNation.get(t.ownerId);
    if (!list) {
      list = [];
      ownedByNation.set(t.ownerId, list);
    }
    list.push(t);
  }

  for (const nation of Object.values(world.nations)) {
    const full = computeNationEconomySummary(nation, world.territories).totalEconomy;
    const fast = computeNationTotalEconomyFast(nation, ownedByNation.get(nation.id) ?? []);
    assert.equal(fast, full, `totalEconomy mismatch for ${nation.id}`);
  }
});

test('canQuickPassFormableCheck has zero false negatives vs evaluateCivilizationFormation', () => {
  const world = initializeWorld2026('WW2_1934');
  const ownedCountByNation = new Map<string, number>();
  for (const tid in world.territories) {
    const t = world.territories[tid];
    if (!t.isOccupied) {
      ownedCountByNation.set(t.ownerId, (ownedCountByNation.get(t.ownerId) ?? 0) + 1);
    }
  }

  for (const nation of Object.values(world.nations)) {
    const eligible = listFormableCivilizationsFor(nation.id, 'WW2_1934');
    for (const civ of eligible) {
      const quickPass = canQuickPassFormableCheck({
        civ,
        nation,
        territories: world.territories,
        ownedProvinceCount: ownedCountByNation.get(nation.id) ?? 0,
        isAtPeace: true,
      });
      const fullEval = evaluateCivilizationFormation({
        civ,
        nation,
        nations: world.nations,
        territories: world.territories,
        wars: [],
        gameMode: 'WW2_1934',
      });
      if (fullEval.ok) {
        assert.equal(quickPass, true, `False negative for ${nation.id} -> ${civ.id}`);
      }
    }
  }
});

test('computeSmartCoreLoopAlerts with precomputedRankings matches inline calculation', () => {
  const world = initializeWorld2026('WW2_1934');
  const playerId = '276';
  const playerNation = world.nations[playerId];
  assert.ok(playerNation, 'Germany (276) should exist in WW2_1934');

  const rankings = computeWorldPowerRankings(
    world.nations,
    world.territories,
    [],
    'WW2_1934'
  );
  const inlineRes = computeSmartCoreLoopAlerts({
    playerNation,
    playerNationId: playerId,
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    tick: 10,
    dismissedIds: {},
    gameMode: 'WW2_1934',
  });
  const precompRes = computeSmartCoreLoopAlerts({
    playerNation,
    playerNationId: playerId,
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    tick: 10,
    dismissedIds: {},
    gameMode: 'WW2_1934',
    precomputedRankings: rankings,
  });

  assert.deepEqual(precompRes, inlineRes);
});
