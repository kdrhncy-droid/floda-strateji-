import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Territory } from '../types/game';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { evaluateWartimeAiOperations } from './ai/aiWartimeOperations';
import { evaluateAiBorderOffensiveOrBuildup } from './ai/aiDomesticAndEconomy';
import { buildEnemyPeaceDictateOffer, applyEnemyPeaceDictateDomain } from './ai/aiPeaceSettlements';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { PEACE_TRUCE_TICKS, relationKey } from './core/diplomacyHelpers';

const nations = { AI: mkFaz3Nation('AI', { treasury: 0, manpower: 0, capitalTerritoryId: 'CAP' }), P: mkFaz3Nation('P', { treasury: 1000, manpower: 0, capitalTerritoryId: 'ENM' }) };
const war: ActiveWar = { id: 'W', name: 'Defense', attackerId: 'P', defenderId: 'AI', attackers: ['P'], defenders: ['AI'], attackerWarScore: 0, startedTick: 0, casualtiesAttacker: 0, casualtiesDefender: 0 };
const p = (id: string, ownerId: string, garrison: number, neighbors: string[], extra: Partial<Territory> = {}) => mkFaz3Territory(id, { ownerId, coreOwnerId: ownerId, garrison, neighbors, ...extra });
const siege = { territoryId: 'HOME', attackerId: 'P', defenderId: 'AI', attackerTroops: 3000, attackerUnits: { infantry: 3000, armor: 0, airDrone: 0 }, progress: 55, wallIntegrity: 80, startedTick: 1 };
const setup = (): Record<string, Territory> => ({
  CAP: p('CAP', 'AI', 0, ['HOME'], { isCapital: true }),
  HOME: p('HOME', 'AI', 300, ['CAP', 'NEAR', 'ENM'], { siege }),
  NEAR: p('NEAR', 'AI', 4200, ['HOME', 'ENM']),
  FAR: p('FAR', 'AI', 12000, []),
  ENM: p('ENM', 'P', 0, ['HOME', 'NEAR'], { isCapital: true }),
});
const run = (territories: Record<string, Territory>, movements: Parameters<typeof evaluateWartimeAiOperations>[0]['movements'] = []) => evaluateWartimeAiOperations({ nextTick: 10, playerNationId: 'P', nations, territories, relations: {}, wars: [war], movements, aiAggressiveness: 'AGGRESSIVE' });

test('AI uses a reachable relief army instead of attacking, without duplicating soldiers', () => {
  const territories = setup();
  const result = run(territories)!;
  const mv = result.newMovements.find(m => m.ownerId === 'AI');
  assert.ok(mv);
  assert.equal(mv.fromTerritoryId, 'NEAR', 'unreachable stronger army must not block a reachable donor');
  assert.equal(mv.finalDestinationId, 'HOME');
  assert.equal(mv.isAttack, false);
  assert.equal(result.updatedTerritories.NEAR.garrison + mv.troops, territories.NEAR.garrison);
  assert.equal(result.updatedTerritories.NEAR.units.infantry + mv.units.infantry, territories.NEAR.units.infantry);
  const arrival = computeGameTick({ tick: 10, hour: 1, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'P', nations: result.updatedNations, territories: result.updatedTerritories, relations: {}, wars: [war], battles: [], movements: [{ ...mv, progress: 99 }], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: DEFAULT_GAME_SETTINGS });
  assert.ok(arrival.battles.some(b => b.territoryId === 'HOME'), 'arriving relief must actually engage the besieger');
  assert.equal(result.newMovements.some(m => m.ownerId === 'AI' && m.isAttack), false);
  const strategic = evaluateAiBorderOffensiveOrBuildup({ actorId: 'AI', actorNation: nations.AI, playerNationId: 'P', ownedProvinces: Object.values(territories).filter(t => t.ownerId === 'AI'), activeTerrs: territories, nations, relations: {}, wars: [war], nextTick: 10, actorPersonality: 'CONQUEROR', actorInAnyWar: true });
  assert.equal(strategic, null, 'independent strategic AI must not send attacks while homeland is under siege');
  const again = run(result.updatedTerritories, result.newMovements);
  assert.equal(again?.newMovements.filter(m => m.ownerId === 'AI').length ?? 0, 0, 'incoming relief prevents repeated dispatch');
});

test('AI reserves the strategic destination of a multi-hop march instead of issuing duplicate attacks', () => {
  const territories = {
    CAP: p('CAP', 'AI', 0, ['FRONT'], { isCapital: true }),
    FRONT: p('FRONT', 'AI', 15000, ['CAP', 'ENM']),
    ENM: p('ENM', 'P', 0, ['FRONT'], { isCapital: true }),
  };
  const inbound = {
    id: 'ai_march_toward_istanbul', ownerId: 'AI', fromTerritoryId: 'CAP',
    toTerritoryId: 'FRONT', finalDestinationId: 'ENM', routeQueue: ['ENM'],
    troops: 5000, units: { infantry: 5000, armor: 0, airDrone: 0 }, progress: 40, isAttack: false,
  };
  const result = evaluateWartimeAiOperations({
    nextTick: 11, playerNationId: 'P', nations, territories, relations: {}, wars: [war],
    movements: [inbound], aiAggressiveness: 'AGGRESSIVE',
  });
  assert.equal(result?.newMovements.some(m => m.ownerId === 'AI' &&
    (m.toTerritoryId === 'ENM' || m.finalDestinationId === 'ENM')), false,
  'do not send a second force to a distant enemy objective already being approached');
});

test('AI does not send a tiny suicide force and never consumes special stacks', () => {
  const territories = setup();
  territories.NEAR = p('NEAR', 'AI', 800, ['HOME', 'ENM']);
  let result = run(territories);
  assert.equal(result?.newMovements.filter(m => m.ownerId === 'AI').length ?? 0, 0);
  territories.NEAR = p('NEAR', 'AI', 4200, ['HOME', 'ENM'], { ownArmies: [{ id: 'named', name: 'Muhafız', troops: 4200, units: { infantry: 4200, armor: 0, airDrone: 0 } }] });
  result = run(territories);
  assert.equal(result?.newMovements.filter(m => m.ownerId === 'AI').length ?? 0, 0);
});

test('AI safely gathers scattered small rear stacks and preserves special and border troops', () => {
  const territories = { CAP: p('CAP', 'AI', 0, []), A: p('A', 'AI', 700, ['B']), B: p('B', 'AI', 800, ['A', 'C']), C: p('C', 'AI', 200, ['B']), ENM: p('ENM', 'P', 0, [], { isCapital: true }) };
  const result = run(territories)!;
  const mv = result.newMovements.find(m => m.ownerId === 'AI');
  assert.ok(mv);
  assert.equal(mv.fromTerritoryId, 'A');
  assert.equal(mv.toTerritoryId, 'B');
  assert.equal(mv.troops, 700);
  assert.equal(result.updatedTerritories.A.garrison, 0);
  assert.equal(result.updatedTerritories.A.garrison + mv.troops, 700);
  const arrival = computeGameTick({ tick: 10, hour: 1, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'P', nations: result.updatedNations, territories: result.updatedTerritories, relations: {}, wars: [war], battles: [], movements: [{ ...mv, progress: 99 }], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: DEFAULT_GAME_SETTINGS });
  assert.equal(arrival.territories.B.garrison, 1500);
  assert.ok(!arrival.territories.B.ownArmies || arrival.territories.B.ownArmies.length === 1, 'arrived small stack should merge');
});

test('-100 battle score triggers a no-land peace dictate and accepting closes only that war', () => {
  const territories = { HOME: p('HOME', 'P', 3000, ['ENM'], { isCapital: true }), ENM: p('ENM', 'AI', 3000, ['HOME'], { isCapital: true }) };
  const nations2 = { P: { ...nations.P, capitalTerritoryId: 'HOME' }, AI: { ...nations.AI, capitalTerritoryId: 'ENM' } };
  const losingWar = { ...war, attackerId: 'AI', defenderId: 'P', attackers: ['AI'], defenders: ['P'], attackerWarScore: 100 };
  const request = { war: losingWar, winnerNationId: 'AI', playerNationId: 'P', nextTick: 20, nations: nations2, territories };
  assert.equal(buildEnemyPeaceDictateOffer({ ...request, war: { ...losingWar, attackerWarScore: 99 } }), null);
  const offer = buildEnemyPeaceDictateOffer(request)!;
  assert.deepEqual(offer.annexedTerritoryIds, []);
  assert.equal(offer.vassalizePlayer, false);
  assert.equal(offer.goldReparations, 250);
  const tick = computeGameTick({ tick: 19, hour: 22, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'P', nations: nations2, territories, relations: {}, wars: [losingWar], battles: [], movements: [], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: DEFAULT_GAME_SETTINGS });
  assert.ok(tick.triggeredEnemyPeaceDictate, 'daily tick must show the defeat treaty');
  const result = applyEnemyPeaceDictateDomain({ offer, playerNationId: 'P', tick: 20, gameMode: 'STANDARD_2026', nations: nations2, territories, relations: {}, wars: [losingWar], movements: [], battles: [], newsEvents: [] });
  assert.equal(result.wars.length, 0);
  assert.equal(result.territories.HOME.ownerId, 'P');
  assert.equal(result.nations.P.isEliminated, false);
  assert.equal(result.nations.P.treasury, 750);
  assert.equal(
    result.relations[relationKey('P', 'AI')].truceUntilTick,
    20 + PEACE_TRUCE_TICKS,
  );
});

test('non-territorial defeat leaves third-party occupations and other wars intact', () => {
  const nations3 = { ...nations, AI: { ...nations.AI, capitalTerritoryId: 'ENM' }, P: { ...nations.P, capitalTerritoryId: 'HOME' }, THIRD: mkFaz3Nation('THIRD', { capitalTerritoryId: 'TH' }) };
  const territories = { HOME: p('HOME', 'P', 3000, [], { isCapital: true }), ENM: p('ENM', 'AI', 3000, [], { isCapital: true }), TH: p('TH', 'THIRD', 1000, [], { isCapital: true }), LOST: p('LOST', 'THIRD', 1000, [], { coreOwnerId: 'P', isOccupied: true, occupiedFromId: 'P', occupiedById: 'THIRD' }) };
  const losingWar = { ...war, attackerId: 'AI', defenderId: 'P', attackers: ['AI'], defenders: ['P'], attackerWarScore: 100 };
  const otherWar = { ...losingWar, id: 'W2', attackerId: 'THIRD', attackers: ['THIRD'], attackerWarScore: 30 };
  const offer = buildEnemyPeaceDictateOffer({ war: losingWar, winnerNationId: 'AI', playerNationId: 'P', nextTick: 20, nations: nations3, territories })!;
  const result = applyEnemyPeaceDictateDomain({ offer, playerNationId: 'P', tick: 20, gameMode: 'STANDARD_2026', nations: nations3, territories, relations: {}, wars: [losingWar, otherWar], movements: [], battles: [], newsEvents: [] });
  assert.deepEqual(result.wars.map(w => w.id), ['W2']);
  assert.equal(result.territories.LOST.ownerId, 'THIRD');
  assert.equal(result.territories.LOST.isOccupied, true);
  assert.equal(result.nations.P.isEliminated, false);
});

test('multiple modest reserves can combine to relieve a siege', () => {
  const territories = setup();
  territories.NEAR = p('NEAR', 'AI', 1500, ['HOME']);
  territories.HOME = { ...territories.HOME, neighbors: [...territories.HOME.neighbors, 'SECOND'] };
  territories.SECOND = p('SECOND', 'AI', 1500, ['HOME']);
  const first = run(territories)!;
  const firstMv = first.newMovements.find(m => m.ownerId === 'AI')!;
  assert.ok(firstMv);
  assert.equal(firstMv.finalDestinationId, 'HOME');
  const second = run(first.updatedTerritories, first.newMovements)!;
  const secondMv = second.newMovements.find(m => m.ownerId === 'AI')!;
  assert.ok(secondMv);
  assert.notEqual(secondMv.fromTerritoryId, firstMv.fromTerritoryId);
  assert.equal(secondMv.finalDestinationId, 'HOME');
  assert.ok(firstMv.troops + secondMv.troops + territories.HOME.garrison >= 2400);
  const arrival = computeGameTick({ tick: 10, hour: 1, hoursStep: 4, speed: 1, gameMode: 'STANDARD_2026', playerNationId: 'P', nations: first.updatedNations, territories: first.updatedTerritories, relations: {}, wars: [war], battles: [], movements: [{ ...firstMv, progress: 99 }], seaArmies: [], newsEvents: [], diplomaticEnvoys: [], settings: DEFAULT_GAME_SETTINGS });
  assert.ok(arrival.battles.some(b => b.territoryId === 'HOME'));
  const afterBattleStarted = evaluateWartimeAiOperations({ nextTick: 11, playerNationId: 'P', nations: arrival.nations, territories: arrival.territories, relations: arrival.relations, wars: arrival.wars, battles: arrival.battles, movements: arrival.movements, aiAggressiveness: 'AGGRESSIVE' });
  assert.ok(afterBattleStarted?.newMovements.some(m => m.ownerId === 'AI' && m.finalDestinationId === 'HOME'), 'remaining reserve should reinforce the active relief battle');
});

test('small rear gathering does not merge into named armies or strip frontier garrisons', () => {
  const named = { id: 'guard', name: 'Özel', troops: 800, units: { infantry: 800, armor: 0, airDrone: 0 } };
  const territories = { CAP: p('CAP', 'AI', 0, []), A: p('A', 'AI', 700, ['B']), B: p('B', 'AI', 800, ['A'], { ownArmies: [named] }), FRONT: p('FRONT', 'AI', 200, ['ENM']), ENM: p('ENM', 'P', 0, ['FRONT'], { isCapital: true }) };
  const result = run(territories);
  assert.equal(result?.newMovements.some(m => m.ownerId === 'AI' && m.id.startsWith('ai_gather_')) ?? false, false);
  assert.equal(result?.updatedTerritories.FRONT.garrison ?? 200, 200);
  assert.equal(result?.updatedTerritories.B.ownArmies?.[0].name ?? 'Özel', 'Özel');
});

test('player ahead on occupied territory can never be forced into enemy peace dictate even at -100 battle score', () => {
  const territories = {
    HOME: p('HOME', 'P', 3000, ['ENM_1'], { isCapital: true }),
    ENM_1: p('ENM_1', 'P', 2500, ['HOME', 'ENM_2'], { coreOwnerId: 'AI', isOccupied: true, occupiedFromId: 'AI', occupiedById: 'P' }),
    ENM_2: p('ENM_2', 'AI', 3000, ['ENM_1'], { isCapital: true }),
  };
  const nations2 = { P: { ...nations.P, capitalTerritoryId: 'HOME' }, AI: { ...nations.AI, capitalTerritoryId: 'ENM_2' } };
  const staleScoreWar = { ...war, attackerId: 'P', defenderId: 'AI', attackers: ['P'], defenders: ['AI'], attackerWarScore: -100 };
  const offer = buildEnemyPeaceDictateOffer({ war: staleScoreWar, winnerNationId: 'AI', playerNationId: 'P', nextTick: 20, nations: nations2, territories });
  assert.equal(offer, null, 'enemy must not force defeat dictate while player holds occupied enemy territory');
});

