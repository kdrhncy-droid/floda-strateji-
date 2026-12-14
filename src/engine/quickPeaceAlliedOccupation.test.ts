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

test('peace does not eliminate an enemy whose other province is occupied in another war', async () => {
  const { calculateWarPeaceBudget } = await import('./actions/peaceBudgetCalculator');
  const input = fixture();
  const third = mkFaz3Nation('O', { capitalTerritoryId: 'O1' });
  const nations = { ...input.nations, O: third };
  const territories = { ...input.territories,
    O1: mkFaz3Territory('O1', { ownerId: 'O', coreOwnerId: 'O' }),
    E2: mkFaz3Territory('E2', { ownerId: 'O', coreOwnerId: 'E', occupiedFromId: 'E', occupiedById: 'O', isOccupied: true }),
  };
  const otherWar: ActiveWar = { id: 'W2', name: 'Other war', attackerId: 'O', defenderId: 'E', attackers: ['O'], defenders: ['E'], startedTick: 0, attackerWarScore: 80, casualtiesAttacker: 0, casualtiesDefender: 0 };
  const wars = [...input.wars, otherWar];
  const budget = calculateWarPeaceBudget(input.wars[0], 'P', territories, 'E', { nations, gameMode: 'EMPIRES_1440' });
  assert.equal(budget.enemyTotalProvinceCount, 2);
  assert.equal(budget.warBalanceScore, 50);
  assert.equal(budget.canFullAnnexUnconditionally, false);
  assert.ok(!budget.claimableEnemyProvinces.some((t) => t.id === 'E2'));
  const conference = resolvePeaceConferenceDomain({ ...input, nations, territories, wars, request: { warId: 'W', mode: 'PEACE_DEMANDS', demandedTerritoryIds: ['E1'] } });
  assert.ok(conference.nations, conference.toast);
  assert.equal(conference.nations.E.isEliminated, false);
  assert.equal(conference.territories?.E2.ownerId, 'O');
  assert.ok(conference.wars?.some((w) => w.id === 'W2'));
  const quick = resolvePeaceDealDomain({ ...input, nations, territories, wars });
  assert.ok(quick.nations, quick.toast);
  assert.equal(quick.nations.E.isEliminated, false);
  assert.equal(quick.territories?.E2.isOccupied, true);
  assert.ok(quick.wars?.some((w) => w.id === 'W2'));
});

test('peace truces last three years and protect every opposing participant without shortening existing truces', async () => {
  const { PEACE_TRUCE_TICKS, getOrCreateRelation, relationKey } = await import('./core/diplomacyHelpers');
  const input = fixture();
  const key = relationKey('P', 'E');
  const relations = { [key]: { ...getOrCreateRelation({}, 'P', 'E'), truceUntilTick: input.tick + PEACE_TRUCE_TICKS + 20 } };
  for (const result of [
    resolvePeaceDealDomain({ ...input, relations, dealType: 'WHITE_PEACE' }),
    resolvePeaceConferenceDomain({ ...input, relations, request: { warId: 'W', mode: 'WHITE_PEACE' } }),
  ]) {
    assert.equal(result.relations?.[key].truceUntilTick, input.tick + PEACE_TRUCE_TICKS + 20);
    assert.equal(result.relations?.[relationKey('A', 'E')].truceUntilTick, input.tick + PEACE_TRUCE_TICKS);
  }
});

test('defensive peace halves aggressive expansion consistently for quick and conference annexations', () => {
  const input = fixture();
  const defensiveWar = { ...input.wars[0], attackerId: 'E', defenderId: 'P', attackers: ['E'], defenders: ['P', 'A'], attackerWarScore: -100 };
  const offensiveWar = input.wars[0];
  const play = (war: ActiveWar, conference: boolean) => conference
    ? resolvePeaceConferenceDomain({ ...input, wars: [war], request: { warId: 'W', mode: 'PEACE_DEMANDS', demandedTerritoryIds: ['E1'] } })
    : resolvePeaceDealDomain({ ...input, wars: [war] });
  for (const conference of [false, true]) {
    const attack = play(offensiveWar, conference);
    const defense = play(defensiveWar, conference);
    assert.ok(attack.nations, attack.toast);
    assert.ok(defense.nations, defense.toast);
    assert.ok(attack.nations.P.aggressiveExpansion > 0);
    assert.equal(defense.nations.P.aggressiveExpansion, Number((attack.nations.P.aggressiveExpansion * 0.5).toFixed(1)));
  }
});

test('a new war declaration calls coalition allies despite an opposing truce, but mid-war re-entry remains blocked', async () => {
  const { getOrCreateRelation, relationKey, PEACE_TRUCE_TICKS } = await import('./core/diplomacyHelpers');
  const { resolveWarParticipants } = await import('./simulationEngine');
  const { callAllyToWarDomain } = await import('./actions/warActions');
  const input = fixture();
  const pk = relationKey('P', 'A');
  const ae = relationKey('A', 'E');
  const relations = {
    [pk]: { ...getOrCreateRelation({}, 'P', 'A'), isAllied: true, allianceType: 'OFFENSIVE' as const },
    [ae]: { ...getOrCreateRelation({}, 'A', 'E'), hasNonAggression: true, truceUntilTick: input.tick + PEACE_TRUCE_TICKS },
  };
  const called = resolveWarParticipants('P', 'E', relations, input.nations, ['A'], input.tick);
  assert.deepEqual(called.attackers, ['P', 'A']);
  assert.deepEqual(called.offensiveAlliesCalled, ['A']);
  const { clearOpposingWarPacts } = await import('./core/warPactCleanup');
  const cleaned = clearOpposingWarPacts(relations, called.attackers, called.defenders);
  assert.equal(cleaned[ae].truceUntilTick, 0, 'the war must clear the opposing truce');
  assert.equal(cleaned[ae].hasNonAggression, false, 'the war must clear the opposing non-aggression pact');
  const war = { ...input.wars[0], attackers: ['P'] };
  const result = callAllyToWarDomain({ warId: 'W', allyNationId: 'A', playerNationId: 'P', tick: input.tick, gameMode: input.gameMode, nations: input.nations, relations, wars: [war], newsEvents: [] });
  assert.equal(result.wars, undefined);
  assert.match(result.toast || '', /ateşkes/);
});

test('defensive-pact ally joins when the player is attacked despite its truce and NAP with the aggressor', async () => {
  const { getOrCreateRelation, relationKey } = await import('./core/diplomacyHelpers');
  const { resolveWarParticipants } = await import('./simulationEngine');
  const { clearOpposingWarPacts } = await import('./core/warPactCleanup');
  const input = fixture();
  const pactKey = relationKey('P', 'A');
  const enemyPactKey = relationKey('A', 'E');
  const relations = {
    [pactKey]: { ...getOrCreateRelation({}, 'P', 'A'), isAllied: true, allianceType: 'DEFENSIVE' as const },
    [enemyPactKey]: { ...getOrCreateRelation({}, 'A', 'E'), hasNonAggression: true, truceUntilTick: input.tick + 50 },
  };
  const resolution = resolveWarParticipants('E', 'P', relations, input.nations, undefined, input.tick);
  assert.deepEqual(resolution.defenders, ['P', 'A']);
  const afterWar = clearOpposingWarPacts(relations, resolution.attackers, resolution.defenders);
  assert.equal(afterWar[enemyPactKey].hasNonAggression, false);
  assert.equal(afterWar[enemyPactKey].truceUntilTick, 0);
});

test('forced land orders cannot bypass an active peace truce', async () => {
  const { getOrCreateRelation, relationKey } = await import('./core/diplomacyHelpers');
  const { executeArmyMoveDomain, executeBatchArmyMoveDomain } = await import('./actions/armyMovementActions');
  const input = fixture();
  const key = relationKey('P', 'E');
  const territories = { ...input.territories,
    P1: { ...input.territories.P1, garrison: 5000, neighbors: ['E1'] },
    E1: { ...input.territories.E1, ownerId: 'E', isOccupied: false, neighbors: ['P1'] },
  };
  const params = { territories, nations: input.nations, relations: { [key]: { ...getOrCreateRelation({}, 'P', 'E'), truceUntilTick: 200 } }, wars: [], movements: [], playerNationId: 'P', moveRatio: 1, tick: 20, gameMode: input.gameMode, newsEvents: [], speed: 0 as const, forceDeclareWar: true };
  const single = executeArmyMoveDomain({ ...params, fromId: 'P1', toId: 'E1' });
  const batch = executeBatchArmyMoveDomain({ ...params, sourceIds: ['P1'], toId: 'E1' });
  assert.match(single.toastMessage || '', /ateşkes/i);
  assert.match(batch.toastMessage || '', /ateşkes/i);
  assert.equal(single.wars, undefined);
  assert.equal(batch.wars, undefined);
});
