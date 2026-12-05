import test from 'node:test';
import assert from 'node:assert/strict';
import { repairOrphanedOccupations } from './core/orphanedOccupation';
import { hydrateSavedPayload, type SaveGamePayload } from '../services/saveManager';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import type { ActiveWar } from '../types/game';

const nations = { '276': mkFaz3Nation('276'), '040': mkFaz3Nation('040', { isEliminated: true }), O: mkFaz3Nation('O') };
const eisenstadt = mkFaz3Territory('040_EIS', { name: 'Eisenstadt', ownerId: '276', coreOwnerId: '040', occupiedFromId: '040', occupiedById: '276', isOccupied: true, garrison: 3000, assimilation: 25 });
const territories = { '040_EIS': eisenstadt };

test('old peaceful save repairs explicit occupation of eliminated nation without changing army or assimilation', () => {
  const result = repairOrphanedOccupations({ nations, territories, wars: [] });
  assert.deepEqual(result.repairedIds, ['040_EIS']);
  assert.equal(result.territories['040_EIS'].isOccupied, false);
  assert.equal(result.territories['040_EIS'].ownerId, '276');
  assert.equal(result.territories['040_EIS'].garrison, 3000);
  assert.equal(result.territories['040_EIS'].assimilation, 25);
  assert.equal(territories['040_EIS'].isOccupied, true, 'input is not mutated');
  const payload = { nations, territories, relations: {}, wars: [], battles: [], movements: [], playerNationId: '276', gameMode: 'WW2_1934', tick: 0 } as unknown as SaveGamePayload;
  assert.equal(hydrateSavedPayload(payload, nations, territories).territories['040_EIS'].isOccupied, false);
});

test('does not guess sovereignty or interfere with war, live owners, or sieges', () => {
  const active: ActiveWar = { id: 'w', name: 'w', attackerId: '276', defenderId: 'O', attackers: ['276'], defenders: ['O'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
  assert.equal(repairOrphanedOccupations({ nations, territories, wars: [active] }).repairedIds.length, 0);
  assert.equal(repairOrphanedOccupations({ nations: { ...nations, '040': { ...nations['040'], isEliminated: false } }, territories, wars: [] }).repairedIds.length, 0);
  assert.equal(repairOrphanedOccupations({ nations, territories: { '040_EIS': { ...eisenstadt, occupiedFromId: undefined } }, wars: [] }).repairedIds.length, 0);
  assert.equal(repairOrphanedOccupations({ nations, territories: { '040_EIS': { ...eisenstadt, occupiedById: 'O' } }, wars: [] }).repairedIds.length, 0);
});

test('repair makes Eisenstadt count for German formation without waiving the gold requirement', async () => {
  const { initializeWorld2026 } = await import('./worldBuilder');
  const { FORMABLE_CIVILIZATIONS } = await import('../data/formableCivilizationsData');
  const { evaluateCivilizationFormation, resolveFormableHighlightTerritoryIds } = await import('./actions/formableCivilizations');
  const world = initializeWorld2026('WW2_1934');
  const civ = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_german_empire')!;
  const terrs = { ...world.territories };
  for (const id of resolveFormableHighlightTerritoryIds(civ, terrs)) terrs[id] = { ...terrs[id], ownerId: '276', isOccupied: false };
  terrs['040_EIS'] = { ...terrs['040_EIS'], ownerId: '276', isOccupied: true, occupiedFromId: '040', occupiedById: '276' };
  const countries = { ...world.nations, '040': { ...world.nations['040'], isEliminated: true }, '276': { ...world.nations['276'], stability: 100, treasury: 0, vassalOf: undefined } };
  const fixed = repairOrphanedOccupations({ territories: terrs, nations: countries, wars: [] }).territories;
  const result = evaluateCivilizationFormation({ civ, nation: countries['276'], nations: countries, territories: fixed, wars: [] });
  assert.equal(result.cityStatuses.find((c) => c.id === '040_EIS')?.owned, true);
  assert.equal(result.progress.citiesOwned, result.progress.citiesRequired);
  assert.equal(result.progress.hasGold, false);
  assert.equal(result.ok, false);
});
