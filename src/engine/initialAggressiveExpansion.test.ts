import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import type { GameModeId } from '../types/game';

for (const mode of ['EMPIRES_1440', 'EMPIRES_1512', 'SICK_MAN_1876', 'WW2_1934', 'STANDARD_2026', 'GLOBAL_COALITION_CRISIS', 'ECONOMIC_HEGEMONY', 'SANDBOX_EMPIRE'] as GameModeId[]) {
  test(`${mode} starts without unearned aggressive expansion`, () => {
    const world = initializeWorld2026(mode);
    for (const nation of Object.values(world.nations)) {
      assert.equal(nation.aggressiveExpansion, 0, `${nation.id} starts with unexplained AE`);
    }
  });
}
