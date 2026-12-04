import test from 'node:test';
import assert from 'node:assert/strict';
import { armyPlateTone } from './armyPlateStyle';

test('player, ally, enemy and neutral armies have distinct relation accents', () => {
  const colors = (['player', 'ally', 'enemy', 'neutral'] as const).map((side) => armyPlateTone(side).accent);
  assert.equal(new Set(colors).size, 4);
});
