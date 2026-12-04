import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWorldCoalitionAt100AE, getOrCreateRelation, relationKey } from './diplomacyHelpers';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { ActiveWar } from '../../types/game';

test('regional coalition respects distance, truces, vassals, alliances and existing wars', () => {
  const ids = ['T', 'NEAR', 'TRUCE', 'VASSAL', 'ALLY', 'COBELLIGERENT', 'ENEMY', 'FAR'];
  const nations = Object.fromEntries(ids.map(id => [id, mkFaz3Nation(id, {
    aggressiveExpansion: id === 'T' ? 100 : 0,
    ...(id === 'VASSAL' ? { vassalOf: 'NEAR' } : {}),
  })]));
  const territories = Object.fromEntries(ids.map(id => [id, mkFaz3Territory(id, {
    ownerId: id, coreOwnerId: id,
    neighbors: id === 'T' ? ids.filter(x => x !== 'T' && x !== 'FAR') : id === 'FAR' ? [] : ['T'],
  })]));
  const relations = Object.fromEntries(['TRUCE', 'ALLY'].map(id => {
    const key = relationKey('T', id);
    return [key, { ...getOrCreateRelation({}, 'T', id), ...(id === 'TRUCE' ? { truceUntilTick: 20 } : { isAllied: true }) }];
  }));
  const war: ActiveWar = { id: 'existing', name: 'Existing', attackerId: 'T', defenderId: 'ENEMY', attackers: ['T', 'COBELLIGERENT'], defenders: ['ENEMY'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
  const evaluate = (tick: number) => evaluateWorldCoalitionAt100AE({ targetNationId: 'T', nations, territories, relations, wars: [war], tick, gameMode: 'EMPIRES_1440', newsEvents: [], playerNationId: 'T' });
  const result = evaluate(10);
  assert.equal(result.triggered, true);
  assert.deepEqual(result.coalitionMembers, ['NEAR']);
  assert.equal(result.relations[relationKey('T', 'TRUCE')].truceUntilTick, 20);
  assert.ok(result.wars.find(w => w.isCoalitionWar)?.defenders.includes('ALLY'));
  assert.ok(evaluate(20).coalitionMembers.includes('TRUCE'));
});
