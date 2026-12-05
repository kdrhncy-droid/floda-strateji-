import test from 'node:test';
import assert from 'node:assert/strict';
import { withPlayerNationColor } from './core/playerNationColor';
import { mkFaz3Nation } from '../testHelpers/mockWorldFactories';
import { hydrateSavedPayload } from '../services/saveManager';
import type { SaveGamePayload } from '../services/saveManager';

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

test('old formed Ottoman saves gain the new flag and default color without losing a custom color', () => {
  const base = mkFaz3Nation('792', { color: '#183222', flagCode: 'OSM' });
  const load = (nation: typeof base) => hydrateSavedPayload({ nations: { '792': nation }, territories: {}, relations: {}, wars: [], battles: [], movements: [], playerNationId: '792', gameMode: 'EMPIRES_1440', tick: 0 } as unknown as SaveGamePayload, { '792': base }, {}).nations['792'];
  const formed = { ...base, formedCivilizationId: 'civ_ottoman_empire', color: '#065F46', flagCode: 'OSM' };
  const updated = load(formed);
  assert.equal(updated.flagCode, 'OS3');
  assert.equal(updated.color, '#A5000D');
  const custom = load({ ...formed, color: '#ABCDEF', defaultMapColor: '#065F46' });
  assert.equal(custom.flagCode, 'OS3');
  assert.equal(custom.color, '#ABCDEF');
  assert.equal(withPlayerNationColor(custom, null).color, '#A5000D');
  const starting = load(base);
  assert.equal(starting.flagCode, 'OSM');
  assert.equal(starting.color, '#183222');
});
