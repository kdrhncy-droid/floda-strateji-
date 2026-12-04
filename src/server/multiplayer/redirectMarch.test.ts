import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchOnlineGameAction } from './roomActionDispatcher';
import type { RoomRecord, RoomWorldState } from './roomTypes';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';

test('authoritative multiplayer redirects only the owner and synchronizes a legal route', () => {
  const city = (id: string, ownerId: string, neighbors: string[]) => mkFaz3Territory(id, { ownerId, coreOwnerId: ownerId, neighbors });
  const world = {
    tick: 1, hour: 0, speed: 0, pausedReason: null, nations: { A: mkFaz3Nation('A'), B: mkFaz3Nation('B') },
    territories: { X: city('X', 'A', ['Y']), Y: city('Y', 'A', ['X', 'Z', 'N']), Z: city('Z', 'A', ['Y']), N: city('N', 'B', ['Y']) },
    relations: {}, wars: [], battles: [], seaArmies: [], navalFleets: [], newsEvents: [],
    movements: [{ id: 'm', ownerId: 'A', fromTerritoryId: 'X', toTerritoryId: 'Y', troops: 2000, units: { infantry: 2000, armor: 0, airDrone: 0 }, progress: 33, isAttack: false }],
  } as unknown as RoomWorldState;
  const room = { world, gameMode: 'STANDARD_2026' } as RoomRecord;
  const action = { type: 'REDIRECT_MARCH' as const, movementId: 'm', targetId: 'Z' };
  const denied = dispatchOnlineGameAction({ room, playerNationId: 'B', action });
  assert.ok(denied.error);
  assert.equal(world.movements[0].finalDestinationId, undefined);
  const blocked = dispatchOnlineGameAction({ room, playerNationId: 'A', action: { ...action, targetId: 'N' } });
  assert.ok(blocked.error);
  assert.equal(world.wars.length, 0);
  const allowed = dispatchOnlineGameAction({ room, playerNationId: 'A', action });
  assert.equal(allowed.error, undefined);
  assert.equal(allowed.delta?.movements?.[0].finalDestinationId, 'Z');
  assert.equal(world.movements[0].progress, 33);
  assert.equal(world.movements[0].troops, 2000);
});

test('multiplayer preserves naval leg while broadcasting the queued landing route', () => {
  const city = (id: string, neighbors: string[]) => mkFaz3Territory(id, { ownerId: 'A', coreOwnerId: 'A', neighbors });
  const movement = { id: 'ship', ownerId: 'A', fromTerritoryId: 'X', toTerritoryId: 'Y', troops: 2000, units: { infantry: 2000, armor: 0, airDrone: 0 }, progress: 37, isAttack: false, isNaval: true, fromCoords: [1, 2] as [number, number], toCoords: [2, 3] as [number, number], expeditionWaypoints: [[3, 4]] as [number, number][] };
  const world = { tick: 1, hour: 0, speed: 0, pausedReason: null, nations: { A: mkFaz3Nation('A') }, territories: { X: city('X', []), Y: city('Y', ['Z']), Z: city('Z', ['Y']) }, relations: {}, wars: [], battles: [], seaArmies: [], navalFleets: [], newsEvents: [], movements: [movement] } as unknown as RoomWorldState;
  const room = { world, gameMode: 'STANDARD_2026' } as RoomRecord;
  const result = dispatchOnlineGameAction({ room, playerNationId: 'A', action: { type: 'REDIRECT_MARCH', movementId: 'ship', targetId: 'Z' } });
  assert.equal(result.error, undefined);
  const updated = result.delta?.movements?.[0];
  assert.equal(updated?.progress, 37);
  assert.deepEqual(updated?.expeditionWaypoints, movement.expeditionWaypoints);
  assert.deepEqual(updated?.toCoords, movement.toCoords);
  assert.deepEqual(updated?.routeQueue, ['Z']);
});
