import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, ArmyMovement } from '../types/game';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { redirectMarchingArmy } from './actions/redirectMarchingArmy';
import { redirectAiSiegeRelief } from './ai/redirectSiegeRelief';
import { repairAiMarchRoutes } from './ai/repairMarchRoutes';

const nations = { A: mkFaz3Nation('A'), B: mkFaz3Nation('B'), N: mkFaz3Nation('N') };
const city = (id: string, ownerId: string, neighbors: string[]) => mkFaz3Territory(id, { ownerId, coreOwnerId: ownerId, neighbors });
const territories = { X: city('X', 'A', ['Y']), Y: city('Y', 'A', ['X', 'Z', 'E', 'N']), Z: city('Z', 'A', ['Y']), E: city('E', 'B', ['Y']), N: city('N', 'N', ['Y']) };
const war: ActiveWar = { id: 'w', name: 'war', attackerId: 'B', defenderId: 'A', attackers: ['B'], defenders: ['A'], attackerWarScore: 0, startedTick: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
const movement: ArmyMovement = { id: 'm', ownerId: 'A', fromTerritoryId: 'X', toTerritoryId: 'Y', troops: 4000, units: { infantry: 3000, armor: 1000, airDrone: 0 }, progress: 45, isAttack: false, routeQueue: ['Z'], finalDestinationId: 'Z', donorNationId: 'A' };
const base = { movement, ownerId: 'A', territories, nations, relations: {}, wars: [war], navalFleets: [] };
test('redirect preserves leg, progress, army and legal enemy target', () => {
  const m = redirectMarchingArmy({ ...base, targetId: 'E' }).movement!;
  assert.equal(m.progress, 45); assert.equal(m.toTerritoryId, 'Y'); assert.deepEqual(m.units, movement.units); assert.equal(m.troops, movement.troops); assert.equal(m.donorNationId, 'A'); assert.deepEqual(m.routeQueue, ['E']);
  assert.equal(redirectMarchingArmy({ ...base, targetId: 'N' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, ownerId: 'B', targetId: 'E' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...movement, isRetreating: true }, targetId: 'E' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...movement, isNaval: true, toCoords: [2, 3] }, targetId: 'E' }).movement, undefined);
  assert.deepEqual(redirectMarchingArmy({ ...base, targetId: 'Y' }).movement?.routeQueue, []);
});
test('AI redirects sufficient nearby marching army to homeland siege, never human or retreat', () => {
  const siege = { territoryId: 'Z', attackerId: 'B', defenderId: 'A', attackerTroops: 3000, attackerUnits: { infantry: 3000, armor: 0, airDrone: 0 }, progress: 30, wallIntegrity: 80, startedTick: 1 };
  const t = { ...territories, Z: { ...territories.Z, siege } };
  const m = { ...movement, finalDestinationId: 'X', routeQueue: ['X'] };
  const args = { movements: [m], territories: t, nations, relations: {}, wars: [war], navalFleets: [], humanNationIds: ['B'] };
  const result = redirectAiSiegeRelief(args);
  assert.equal(result[0].finalDestinationId, 'Z'); assert.equal(result[0].progress, 45); assert.equal(result[0].troops, 4000);
  assert.equal(redirectAiSiegeRelief({ ...args, humanNationIds: ['A'] })[0], m);
  assert.equal(redirectAiSiegeRelief({ ...args, movements: [{ ...m, isRetreating: true }] })[0].finalDestinationId, 'X');
});

test('neutral access is required for transit and enemy provinces cannot be crossed', () => {
  const t = { ...territories, N: city('N', 'N', ['Y', 'F']), F: city('F', 'A', ['N']) };
  assert.equal(redirectMarchingArmy({ ...base, territories: t, targetId: 'F' }).movement, undefined);
  const rel = { nationA: 'A', nationB: 'N', score: 0, isAllied: false, hasNonAggression: false, hasTradeAgreement: false, hasEmbargo: false, hasMilitaryAccess: true, truceUntilTick: 0 };
  const permitted = redirectMarchingArmy({ ...base, territories: t, relations: { A_N: rel }, targetId: 'F' });
  assert.deepEqual(permitted.movement?.routeQueue, ['N', 'F']);
  const hostileT = { ...t, N: { ...t.N, ownerId: 'B' } };
  assert.equal(redirectMarchingArmy({ ...base, territories: hostileT, targetId: 'F' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...movement, toTerritoryId: 'E', isAttack: true }, targetId: 'Z' }).movement, undefined);
});

test('reversal preserves the exact position, army identity and legal return path', () => {
  const reversed = redirectMarchingArmy({ ...base, targetId: 'X' }).movement!;
  assert.equal(reversed.fromTerritoryId, 'Y');
  assert.equal(reversed.toTerritoryId, 'X');
  assert.equal(reversed.progress, 55);
  assert.equal(reversed.finalDestinationId, 'X');
  assert.deepEqual(reversed.routeQueue, []);
  assert.equal(reversed.id, movement.id);
  assert.equal(reversed.troops, movement.troops);
  assert.deepEqual(reversed.units, movement.units);
  const t = { ...territories, E: city('E', 'B', ['X']), X: city('X', 'A', ['Y', 'E']) };
  const attack = { ...movement, toTerritoryId: 'E', progress: 30, isAttack: true };
  const escape = redirectMarchingArmy({ ...base, movement: attack, territories: t, targetId: 'X' }).movement!;
  assert.equal(escape.progress, 70); assert.equal(escape.toTerritoryId, 'X'); assert.equal(escape.isAttack, false);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...attack, fromCoords: [0, 0] }, territories: t, targetId: 'X' }).movement, undefined);
});

test('AI can turn an attacking army around to defend a nearby besieged city', () => {
  const siege = { territoryId: 'Z', attackerId: 'B', defenderId: 'A', attackerTroops: 3000, attackerUnits: { infantry: 3000, armor: 0, airDrone: 0 }, progress: 30, wallIntegrity: 80, startedTick: 1 };
  const t = { ...territories, X: city('X', 'A', ['Y', 'Z', 'E']), E: city('E', 'B', ['X']), Z: { ...city('Z', 'A', ['X']), siege } };
  const attack = { ...movement, toTerritoryId: 'E', progress: 30, isAttack: true, finalDestinationId: 'E', routeQueue: [] };
  const result = redirectAiSiegeRelief({ movements: [attack], territories: t, nations, relations: {}, wars: [war], navalFleets: [], humanNationIds: ['B'] });
  assert.equal(result[0].toTerritoryId, 'X');
  assert.equal(result[0].progress, 70);
  assert.deepEqual(result[0].routeQueue, ['Z']);
  assert.equal(result[0].finalDestinationId, 'Z');
});


test('naval crossing queues a land route after landing without changing the current sea leg', () => {
  const crossing = { ...movement, isNaval: true, fromCoords: [1, 1] as [number, number], toCoords: [2, 2] as [number, number], expeditionWaypoints: [[3, 3]] as [number, number][] };
  const result = redirectMarchingArmy({ ...base, movement: crossing, targetId: 'Z' }).movement!;
  assert.equal(result.progress, crossing.progress);
  assert.equal(result.toTerritoryId, crossing.toTerritoryId);
  assert.deepEqual(result.toCoords, crossing.toCoords);
  assert.deepEqual(result.expeditionWaypoints, crossing.expeditionWaypoints);
  assert.deepEqual(result.routeQueue, ['Z']);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...crossing, isRetreating: true }, targetId: 'Z' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...crossing, expeditionWaypoints: undefined }, targetId: 'Z' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: crossing, targetId: 'N' }).movement, undefined);
  assert.equal(redirectMarchingArmy({ ...base, movement: { ...crossing, toTerritoryId: 'E' }, targetId: 'Z' }).movement, undefined);
});


test('AI repairs blocked queued transit without changing objectives, humans, or retreats', () => {
  const t = { ...territories, Y: city('Y', 'A', ['X', 'N', 'D']), N: city('N', 'N', ['Y', 'Z']), D: city('D', 'A', ['Y', 'Z']), Z: city('Z', 'A', ['N', 'D']) };
  const blocked = { ...movement, routeQueue: ['N', 'Z'], finalDestinationId: 'Z' };
  const args = { movements: [blocked], territories: t, nations, relations: {}, wars: [war], navalFleets: [], humanNationIds: ['B'] };
  const repaired = repairAiMarchRoutes(args)[0];
  assert.deepEqual(repaired.routeQueue, ['D', 'Z']);
  assert.equal(repaired.finalDestinationId, 'Z');
  assert.equal(repaired.progress, blocked.progress);
  assert.deepEqual(repaired.units, blocked.units);
  assert.equal(repairAiMarchRoutes({ ...args, humanNationIds: ['A'] })[0], blocked);
  const retreat = { ...blocked, isRetreating: true };
  assert.equal(repairAiMarchRoutes({ ...args, movements: [retreat] })[0], retreat);
  const noAlternative = { ...t, Y: city('Y', 'A', ['X', 'N']) };
  assert.equal(repairAiMarchRoutes({ ...args, territories: noAlternative })[0], blocked);
});
