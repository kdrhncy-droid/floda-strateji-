import test from 'node:test';
import assert from 'node:assert/strict';
import { armyPlateTone } from './armyCounterRenderer';

test('player, ally, enemy and neutral armies have distinct relation accents', () => {
  const colors = (['player', 'ally', 'enemy', 'neutral'] as const).map((side) => armyPlateTone(side).accent);
  assert.equal(new Set(colors).size, 4);
});

test('national backgrounds preserve dark colors and darken bright colors for white text', async () => {
  const { armyPlateBackground } = await import('./armyCounterRenderer');
  assert.equal(armyPlateBackground('#252A2E'), '#252a2e');
  assert.equal(armyPlateBackground('#ffffff'), '#6e6e6e');
  assert.equal(armyPlateBackground('#ff0000'), '#6e0000');
  assert.equal(armyPlateBackground('#abc'), '#5c656e');
  assert.equal(armyPlateBackground('invalid'), '#26313b');
});
