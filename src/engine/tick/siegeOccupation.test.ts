import test from 'node:test';
import assert from 'node:assert/strict';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import { createTickContext } from './tickContext';
import { runCombatAndSiegeTickPhase } from './combatAndSiegeTickPhase';
import { computeSiegeStep, getSiegeOccupationNeighbors } from './combat/siegeProgressionPhase';
import type { ActiveWar, Territory } from '../../types/game';

const empty = { infantry: 0, armor: 0, airDrone: 0 };
function province(id: string, overrides: Partial<Territory> = {}) {
  const t = mkFaz3Territory(id, { ownerId: 'DEF', coreOwnerId: 'DEF', garrison: 0, units: empty, ...overrides });
  return { ...t, buildings: { ...t.buildings, fortress: overrides.buildings?.fortress ?? 0 } };
}

test('siege expansion is one hop and excludes forts, capital, armies, occupied and active fights', () => {
  const t = province('target', { neighbors: ['safe', 'safe', 'fort', 'capital', 'troops', 'stationed', 'occupied', 'rebel', 'other', 'battle', 'siege'] });
  const territories: Record<string, Territory> = {
    target: t,
    safe: province('safe', { neighbors: ['second'] }),
    second: province('second'),
    fort: province('fort', { buildings: { ...t.buildings, fortress: 1 } }),
    capital: province('capital'),
    troops: province('troops', { garrison: 1 }),
    stationed: province('stationed', { stationedArmies: [{ ownerId: 'DEF', troops: 1 }] as Territory['stationedArmies'] }),
    occupied: province('occupied', { isOccupied: true }),
    rebel: province('rebel', { rebelHeld: true }),
    other: province('other', { ownerId: 'NEUTRAL' }),
    battle: province('battle'),
    siege: province('siege', { siege: { attackerId: 'ATT' } as Territory['siege'] }),
  };
  assert.deepEqual(getSiegeOccupationNeighbors(t, territories, [{ territoryId: 'battle' }] as never, 'capital').map((v) => v.id), ['safe']);
});

test('siege progress scales consistently with time and is 35% slower', () => {
  assert.equal(computeSiegeStep(20, 24), 13);
  assert.equal(computeSiegeStep(20, 4) * 6, 13);
});

test('completed siege occupies only eligible neighbors, keeps army intact and counts toward war score', () => {
  const target = province('target', { neighbors: ['safe', 'fort', 'cap'], siege: { territoryId: 'target', attackerId: 'ATT', defenderId: 'DEF', attackerTroops: 1000, attackerUnits: { infantry: 1000, armor: 0, airDrone: 0 }, progress: 99, wallIntegrity: 50, startedTick: 0 } });
  const territories = { target, safe: province('safe'), fort: province('fort', { buildings: { ...target.buildings, fortress: 1 } }), cap: province('cap', { isCapital: true }), home: province('home', { ownerId: 'ATT', coreOwnerId: 'ATT' }) };
  const war: ActiveWar = { id: 'w', name: 'war', attackerId: 'ATT', defenderId: 'DEF', attackers: ['ATT'], defenders: ['DEF'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
  const ctx = createTickContext({ tick: 1, hour: 1, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'ATT', nations: { ATT: mkFaz3Nation('ATT', { capitalTerritoryId: 'home' }), DEF: mkFaz3Nation('DEF', { capitalTerritoryId: 'cap' }) }, territories, relations: {}, wars: [war], battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
  runCombatAndSiegeTickPhase(ctx);
  assert.equal(ctx.nextTerritories.target.ownerId, 'ATT');
  assert.equal(ctx.nextTerritories.target.garrison, 1000);
  assert.equal(ctx.nextTerritories.safe.ownerId, 'ATT');
  assert.equal(ctx.nextTerritories.safe.isOccupied, true);
  assert.equal(ctx.nextTerritories.safe.occupiedFromId, 'DEF');
  assert.equal(ctx.nextTerritories.safe.garrison, 0);
  assert.equal(ctx.nextTerritories.cap.ownerId, 'DEF');
  assert.equal(ctx.nextTerritories.fort.ownerId, 'DEF');
  assert.ok(ctx.nextWars[0].attackerWarScore > 0);
  assert.ok(ctx.toasts.some((s) => s.includes('savunmasız komşu')));
});

test('an empty siege is lifted instead of capturing a province or starting a battle', () => {
  for (const garrison of [0, 500]) {
    const target = province('target', { garrison, siege: { territoryId: 'target', attackerId: 'ATT', defenderId: 'DEF', attackerTroops: 0, attackerUnits: empty, progress: 99, wallIntegrity: 50, startedTick: 0 } });
    const territories = { target, cap: province('cap', { isCapital: true }), home: province('home', { ownerId: 'ATT', coreOwnerId: 'ATT' }) };
    const war: ActiveWar = { id: 'w', name: 'war', attackerId: 'ATT', defenderId: 'DEF', attackers: ['ATT'], defenders: ['DEF'], startedTick: 0, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
    const ctx = createTickContext({ tick: 1, hour: 1, hoursStep: 4, speed: 1, gameMode: 'EMPIRES_1440', playerNationId: 'ATT', nations: { ATT: mkFaz3Nation('ATT', { capitalTerritoryId: 'home' }), DEF: mkFaz3Nation('DEF', { capitalTerritoryId: 'cap' }) }, territories, relations: {}, wars: [war], battles: [], movements: [], newsEvents: [], settings: DEFAULT_GAME_SETTINGS });
    runCombatAndSiegeTickPhase(ctx);
    assert.equal(ctx.nextTerritories.target.ownerId, 'DEF');
    assert.equal(ctx.nextTerritories.target.siege, null);
    assert.equal(ctx.nextTerritories.target.garrison, garrison);
    assert.equal(ctx.nextBattles.length, 0);
    assert.equal(ctx.nextWars[0].attackerWarScore, 0);
  }
});
