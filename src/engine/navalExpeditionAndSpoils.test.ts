import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { executeArmyMoveDomain } from './actions/armyMovementActions';
import { createTickContext } from './tick/tickContext';
import { runMovementTickPhase } from './tick/movementTickPhase';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { captureAnnexedPortFleets } from './annexedNavalSpoils';
import { computeOffshorePortAnchor } from './navalFleetEngine';
import type { NavalFleet } from '../types/game';

test('Belgian army travels via open water waypoints and lands at Matadi', () => {
  const world = initializeWorld2026('WW2_1934');
  const origin = '056_BRG3', destination = '180_MAT3';
  const territories = { ...world.territories, [origin]: { ...world.territories[origin], garrison: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } } };
  const patch = executeArmyMoveDomain({ fromId: origin, toId: destination, territories, nations: world.nations, relations: {}, wars: [], movements: [], playerNationId: '056', moveRatio: 1, tick: 1, gameMode: 'WW2_1934', newsEvents: [], speed: 1 });
  assert.ok(patch.movements?.[0]?.expeditionWaypoints, patch.toastMessage);
  let movements = patch.movements!;
  let terrs = patch.territories!;
  let seaArmies: NonNullable<Parameters<typeof createTickContext>[0]['seaArmies']> = [];
  for (let i = 0; i < 300 && movements.length; i++) {
    const ctx = createTickContext({ tick: i + 1, speed: 1, gameMode: 'WW2_1934', playerNationId: '056', nations: world.nations, territories: terrs, relations: {}, wars: [], battles: [], movements, seaArmies, newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runMovementTickPhase(ctx);
    movements = ctx.nextMovements; terrs = ctx.nextTerritories; seaArmies = ctx.nextSeaArmies;
  }
  assert.equal(movements.length, 0, 'arrives');
  assert.equal(seaArmies.length, 0, 'not incorrectly left at sea');
  assert.ok(terrs[destination].garrison >= world.territories[destination].garrison + 6000);
});

test('only an eliminated nation’s ships idle at an annexed home port are half captured', () => {
  const world = initializeWorld2026('WW2_1934');
  const port = world.territories['056_BRG3'];
  const beforeTerritories = { [port.id]: port };
  const fleet: NavalFleet = { id: 'docked', ownerId: '056', name: 'Fleet', homePortTerritoryId: port.id, coords: computeOffshorePortAnchor(port, beforeTerritories), eraTier: 0, ships: { heavy: 3, ranged: 3, fast: 3 }, morale: 100, hpPct: 100 };
  const open = { ...fleet, id: 'open', coords: [fleet.coords[0] + 10, fleet.coords[1]] as [number, number] };
  const sailing = { ...fleet, id: 'sailing', movingToCoords: [0, 0] as [number, number] };
  const afterNations = { ...world.nations, '056': { ...world.nations['056'], isEliminated: true } };
  const afterTerritories = { [port.id]: { ...port, ownerId: '276', isOccupied: false } };
  const input = { beforeNations: world.nations, afterNations, beforeTerritories, afterTerritories, fleets: [fleet, open, sailing] };
  const out = captureAnnexedPortFleets(input);
  assert.equal(out[0].ownerId, '276');
  assert.equal(out[0].ships.heavy + out[0].ships.ranged + out[0].ships.fast, 4);
  assert.deepEqual(out.slice(1), [open, sailing]);
  assert.strictEqual(captureAnnexedPortFleets({ ...input, afterNations: world.nations }), input.fleets);
  assert.strictEqual(captureAnnexedPortFleets({ ...input, afterTerritories: { [port.id]: { ...afterTerritories[port.id], isOccupied: true } } }), input.fleets);
});

test('hostile sea control inflicts heavy blockade casualties while closed straits halt expeditions at sea instead of deleting armies', () => {
  const world = initializeWorld2026('WW2_1934');
  const origin = '056_BRG3', destination = '180_MAT3';
  const territories = { ...world.territories, [origin]: { ...world.territories[origin], garrison: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } } };
  const patch = executeArmyMoveDomain({ fromId: origin, toId: destination, territories, nations: world.nations, relations: {}, wars: [], movements: [], playerNationId: '056', moveRatio: 1, tick: 1, gameMode: 'WW2_1934', newsEvents: [], speed: 1 });
  const mv = patch.movements![0];
  assert.ok(mv.expeditionWaypoints?.length);
  const hostile: NavalFleet = { id: 'enemy', ownerId: '250', name: 'Düşman filosu', homePortTerritoryId: '250', coords: mv.expeditionWaypoints[0], eraTier: 0, ships: { heavy: 5, ranged: 5, fast: 5 }, morale: 100, hpPct: 100 };
  const war = { id: 'w', name: 'w', attackerId: '056', defenderId: '250', attackers: ['056'], defenders: ['250'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
  const blockadeCtx = createTickContext({ tick: 1, speed: 1, gameMode: 'WW2_1934', playerNationId: '056', nations: world.nations, territories: patch.territories!, relations: {}, wars: [war], battles: [], movements: [{ ...mv, progress: 99 }], navalFleets: [hostile], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
  runMovementTickPhase(blockadeCtx);
  assert.equal(blockadeCtx.nextMovements.length, 1);
  assert.ok(blockadeCtx.nextMovements[0].troops < 6000 && blockadeCtx.nextMovements[0].troops > 0);
  assert.equal(blockadeCtx.nextMovements[0].blockadeHitApplied, true);
  assert.match(blockadeCtx.blockadeDamageNotice?.message || '', /ağır hasar/i);

  const closedNations = {
    ...world.nations,
    '826': { ...world.nations['826'], straitPolicies: { ...(world.nations['826']?.straitPolicies || {}), strait_english_channel: 'CLOSED' as const } },
  };
  const straitMv = { ...mv, toCoords: [2.2, 51.05] as [number, number], expeditionWaypoints: [[0.8, 51.0] as [number, number]], progress: 99 };
  const straitCtx = createTickContext({ tick: 1, speed: 1, gameMode: 'WW2_1934', playerNationId: '056', nations: closedNations, territories: patch.territories!, relations: {}, wars: [], battles: [], movements: [straitMv], navalFleets: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
  runMovementTickPhase(straitCtx);
  assert.equal(straitCtx.nextMovements.length, 0);
  assert.equal(straitCtx.nextSeaArmies[0].troops, 6000);
  assert.match(straitCtx.toasts.join(' '), /kapattı|denizde bekliyor|geçiş/i);
});

test('Belgian army can sail to a friendly port and continue inland to Kikwit', () => {
  const world = initializeWorld2026('WW2_1934');
  const origin = '056_BRG3', destination = '180_KKW';
  const territories = { ...world.territories, [origin]: { ...world.territories[origin], garrison: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } } };
  const patch = executeArmyMoveDomain({ fromId: origin, toId: destination, territories, nations: world.nations, relations: {}, wars: [], movements: [], playerNationId: '056', moveRatio: 1, tick: 1, gameMode: 'WW2_1934', newsEvents: [], speed: 1 });
  assert.ok(patch.movements?.[0]?.expeditionWaypoints, patch.toastMessage);
  assert.ok(patch.movements[0].routeQueue?.includes(destination));
  let movements = patch.movements!;
  let terrs = patch.territories!;
  for (let i = 0; i < 500 && movements.length; i++) {
    const ctx = createTickContext({ tick: i + 1, speed: 1, gameMode: 'WW2_1934', playerNationId: '056', nations: world.nations, territories: terrs, relations: {}, wars: [], battles: [], movements, newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runMovementTickPhase(ctx); movements = ctx.nextMovements; terrs = ctx.nextTerritories;
  }
  assert.equal(movements.length, 0);
  assert.ok(terrs[destination].garrison >= world.territories[destination].garrison + 5500, JSON.stringify({original: world.territories[destination].garrison, current: terrs[destination].garrison, route: patch.movements![0].routeQueue, landing: patch.movements![0].toTerritoryId}));
});

test('a redirected expedition keeps its sea waypoints and continues inland after landing', async () => {
  const { redirectMarchingArmy } = await import('./actions/redirectMarchingArmy');
  const world = initializeWorld2026('WW2_1934');
  const origin = '056_BRG3', port = '180_MAT3', destination = '180_KKW';
  const territories = { ...world.territories, [origin]: { ...world.territories[origin], garrison: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } } };
  const patch = executeArmyMoveDomain({ fromId: origin, toId: port, territories, nations: world.nations, relations: {}, wars: [], movements: [], playerNationId: '056', moveRatio: 1, tick: 1, gameMode: 'WW2_1934', newsEvents: [], speed: 1 });
  const original = patch.movements![0];
  const redirected = redirectMarchingArmy({ movement: original, ownerId: '056', targetId: destination, territories: patch.territories!, nations: world.nations, relations: {}, wars: [], navalFleets: [] });
  assert.ok(redirected.movement, redirected.error);
  assert.deepEqual(redirected.movement.expeditionWaypoints, original.expeditionWaypoints);
  assert.equal(redirected.movement.progress, original.progress);
  let movements = [redirected.movement];
  let terrs = patch.territories!;
  for (let i = 0; i < 500 && movements.length; i++) {
    const ctx = createTickContext({ tick: i + 1, speed: 1, gameMode: 'WW2_1934', playerNationId: '056', nations: world.nations, territories: terrs, relations: {}, wars: [], battles: [], movements, newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runMovementTickPhase(ctx);
    movements = ctx.nextMovements; terrs = ctx.nextTerritories;
    assert.equal(ctx.nextSeaArmies.length, 0);
  }
  assert.equal(movements.length, 0);
  assert.ok(terrs[destination].garrison >= world.territories[destination].garrison + 5500);
});
