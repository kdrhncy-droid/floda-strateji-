import test from 'node:test';
import assert from 'node:assert/strict';
import { withPlayerNationColor } from './core/playerNationColor';
import { mkFaz3Nation } from '../testHelpers/mockWorldFactories';
import { hydrateSavedPayload } from './saveManager';
import type { SaveGamePayload } from './saveManager';

test('nation color is validated, restored to identity default and survives save hydration', () => {
  const base = mkFaz3Nation('A', { color: '#123456' });
  const chosen = withPlayerNationColor(base, '#abcdef');
  assert.equal(chosen.color, '#ABCDEF');
  assert.equal(chosen.defaultMapColor, '#123456');
  assert.strictEqual(withPlayerNationColor(chosen, 'red'), chosen);
  const twice = withPlayerNationColor(chosen, '#777777');
  const payload = { nations: { A: twice }, territories: {}, relations: {}, wars: [], battles: [], movements: [], playerNationId: 'A', gameMode: 'EMPIRES_1440', tick: 0 } as unknown as SaveGamePayload;
  const loaded = hydrateSavedPayload(payload, { A: base }, {});
  assert.equal(loaded.nations.A.color, '#777777');
  assert.equal(withPlayerNationColor(loaded.nations.A, null).color, '#123456');
});
