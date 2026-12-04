import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar } from '../types/game';
import { resolvePeaceDealDomain } from './actions/peaceQuickDealAction';
import { resolvePeaceConferenceDomain } from './actions/peaceConferenceAction';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

function fixture(junior = false) {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'P1', aggressiveExpansion: 0 }),
    A: mkFaz3Nation('A', { capitalTerritoryId: 'A1' }),
    E: mkFaz3Nation('E', { capitalTerritoryId: 'E1' }),
  };
  const territories = {
    P1: mkFaz3Territory('P1', { ownerId: 'P', coreOwnerId: 'P', isCapital: true }),
    A1: mkFaz3Territory('A1', { ownerId: 'A', coreOwnerId: 'A', isCapital: true }),
    E1: mkFaz3Territory('E1', { ownerId: 'A', coreOwnerId: 'E', occupiedFromId: 'E', occupiedById: 'A', isOccupied: true, isCapital: true }),
  };
  const war: ActiveWar = { id: 'W', name: 'Savaş', attackerId: junior ? 'A' : 'P', defenderId: 'E', attackers: ['P', 'A'], defenders: ['E'], startedTick: 0, attackerWarScore: 100, casualtiesAttacker: 0, casualtiesDefender: 0 };
  return { warId: war.id, dealType: 'ANNEX_OCCUPIED' as const, playerNationId: 'P', tick: 20, gameMode: 'EMPIRES_1440' as const, nations, territories, relations: {}, wars: [war], newsEvents: [] };
}

test('leader quick peace annexes primary enemy land occupied by an ally', () => {
  const result = resolvePeaceDealDomain(fixture());
  assert.equal(result.territories?.E1.ownerId, 'P');
  assert.equal(result.territories?.E1.isOccupied, false);
  assert.equal(result.territories?.E1.isCapital, false);
  assert.equal(result.nations?.E.isEliminated, true);
  assert.equal(result.wars?.length, 0);
  assert.match(result.toast || '', /1 eyalet ilhak edildi/);
});

test('junior partner with no eligible occupied provinces cannot trigger a fake annexation', () => {
  const result = resolvePeaceDealDomain(fixture(true));
  assert.equal(result.wars, undefined);
  assert.equal(result.territories, undefined);
  assert.match(result.toast || '', /uygun bir düşman eyaleti bulunmuyor/);
});

test('peace treaties cannot be signed by a country outside the war', () => {
  const input = fixture();
  const outsider = { ...input, playerNationId: 'X', nations: { ...input.nations, X: mkFaz3Nation('X') } };
  assert.equal(resolvePeaceDealDomain({ ...outsider, dealType: 'WHITE_PEACE' }).wars, undefined);
  assert.equal(resolvePeaceConferenceDomain({ ...outsider, request: { warId: 'W', mode: 'WHITE_PEACE' } }).wars, undefined);
});

test('a war leader cannot leave a broken war behind by signing separate peace', () => {
  const input = fixture();
  const result = resolvePeaceDealDomain({ ...input, dealType: 'SEPARATE_PEACE' });
  assert.equal(result.wars, undefined);
  assert.match(result.toast || '', /savaş lideri/i);
});

test('quick reparations transfer only gold the defeated country actually has', () => {
  for (const treasury of [0, 100, 2000, -50]) {
    const input = fixture();
    input.nations.E.treasury = treasury;
    const result = resolvePeaceDealDomain({ ...input, dealType: 'REPARATIONS' });
    const received = result.nations!.P.treasury - input.nations.P.treasury;
    const paid = treasury - result.nations!.E.treasury;
    assert.equal(received, paid);
    assert.ok(received >= 0 && received <= Math.max(0, treasury));
  }
});

test('conference tribute and reparations cannot create money from an empty treasury', () => {
  for (const treasury of [0, 100, 2000, -50]) {
    const input = fixture();
    input.nations.E.treasury = treasury;
    const result = resolvePeaceConferenceDomain({ ...input, request: { warId: 'W', mode: 'PEACE_DEMANDS', demandTribute: true, demandReparations: true } });
    assert.ok(result.nations, result.toast);
    const received = result.nations.P.treasury - input.nations.P.treasury;
    const paid = treasury - result.nations.E.treasury;
    assert.equal(received, paid);
    assert.ok(received >= 0 && received <= Math.max(0, treasury));
  }
});
