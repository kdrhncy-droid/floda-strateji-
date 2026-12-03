import test from 'node:test';
import assert from 'node:assert/strict';
import type { DiplomaticRelation, GameModeId } from '../../types/game';
import { softenStartingRelations } from './scenarioRegistry';
import { initializeWorld2026 } from '../worldBuilder';

const relation = (score: number): DiplomaticRelation => ({
  nationA: 'A', nationB: 'B', score, isAllied: true,
  allianceType: 'DEFENSIVE', hasNonAggression: true,
  hasTradeAgreement: true, hasEmbargo: false,
  hasMilitaryAccess: true, truceUntilTick: 20,
});

test('starting hostility is reduced by 50 points without changing other relations or treaties', () => {
  const input = Object.fromEntries([-100, -70, -50, -20, 0, 30].map((n) => [String(n), relation(n)]));
  const result = softenStartingRelations(input);
  for (const [original, expected] of [[-100, -50], [-70, -20], [-50, 0], [-20, 0], [0, 0], [30, 30]]) {
    assert.equal(result[String(original)].score, expected);
  }
  for (const key of Object.keys(input)) {
    assert.deepEqual({ ...result[key], score: input[key].score }, input[key]);
  }
  assert.equal(input['-70'].score, -70, 'source data is not mutated');
});

test('all scenarios initialize with softened negative relations', () => {
  const modes: GameModeId[] = ['EMPIRES_1440', 'EMPIRES_1512', 'SICK_MAN_1876', 'WW2_1934', 'STANDARD_2026', 'GLOBAL_COALITION_CRISIS', 'ECONOMIC_HEGEMONY', 'SANDBOX_EMPIRE'];
  for (const mode of modes) {
    const world = initializeWorld2026(mode);
    for (const nation of Object.values(world.nations)) {
      assert.equal(nation.vassalOf, null, `${mode}: ${nation.id} starts as a vassal`);
    }
    for (const relation of Object.values(world.relations)) {
      assert.equal(relation.isAllied, false, `${mode}: initial alliance`);
      assert.ok(!relation.allianceType, `${mode}: initial alliance type`);
      assert.ok(relation.score >= -50, `${mode}: ${relation.nationA}/${relation.nationB} starts below -50`);
    }
  }
  const world = initializeWorld2026('EMPIRES_1440');
  assert.equal(world.relations['300_792']?.score, -20);
});
