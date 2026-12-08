import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveEmbargoActionState } from './embargoActionHelpers';
import { DiplomaticRelation } from '../../../types/game';

function makeRelation(
  overrides: Partial<DiplomaticRelation> = {}
): DiplomaticRelation {
  return {
    nationA: 'fra',
    nationB: 'tur',
    score: 10,
    isAllied: false,
    hasTradeAgreement: false,
    hasNonAggression: false,
    hasMilitaryAccess: false,
    hasEmbargo: false,
    embargoingNationIds: [],
    truceUntilTick: 0,
    ...overrides,
  };
}

test('deriveEmbargoActionState returns apply state for eligible Top-15 player', () => {
  const state = deriveEmbargoActionState({
    playerRel: makeRelation(),
    playerNationId: 'tur',
    targetNationId: 'fra',
    playerWorldRank: 8,
  });

  assert.equal(state.isOutgoingEmbargoActive, false);
  assert.equal(state.isIncomingEmbargoActive, false);
  assert.equal(state.isRankEligible, true);
  assert.equal(state.dpCost, 15);
  assert.equal(state.label, 'Ambargo Uygula');
  assert.equal(state.subLabel, '15 DP · -20');
});

test('deriveEmbargoActionState returns lift state when player is actively embargoing target', () => {
  const state = deriveEmbargoActionState({
    playerRel: makeRelation({
      hasEmbargo: true,
      embargoingNationIds: ['tur'],
    }),
    playerNationId: 'tur',
    targetNationId: 'fra',
    playerWorldRank: 20,
  });

  assert.equal(state.isOutgoingEmbargoActive, true);
  assert.equal(state.dpCost, 0);
  assert.equal(state.label, 'Ambargo Kaldır');
  assert.equal(state.subLabel, 'Aktif · 0 DP');
});

test('deriveEmbargoActionState surfaces Top-15 rank hint for non-Top-15 player without hiding button', () => {
  const state = deriveEmbargoActionState({
    playerRel: makeRelation(),
    playerNationId: 'tur',
    targetNationId: 'fra',
    playerWorldRank: 24,
  });

  assert.equal(state.isOutgoingEmbargoActive, false);
  assert.equal(state.isRankEligible, false);
  assert.equal(state.label, 'Ambargo Uygula');
  assert.equal(state.subLabel, 'İlk 15 (#24)');
  assert.match(state.tooltip, /İlk 15/);
});

test('deriveEmbargoActionState distinguishes incoming target embargo from outgoing player embargo', () => {
  const state = deriveEmbargoActionState({
    playerRel: makeRelation({
      hasEmbargo: true,
      embargoingNationIds: ['fra'],
    }),
    playerNationId: 'tur',
    targetNationId: 'fra',
    playerWorldRank: 5,
  });

  assert.equal(state.isOutgoingEmbargoActive, false);
  assert.equal(state.isIncomingEmbargoActive, true);
  assert.equal(state.label, 'Ambargo Uygula');
  assert.match(state.tooltip, /Karşı ticaret ambargosu/);
});
