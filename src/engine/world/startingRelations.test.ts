import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, DiplomaticRelation, GameModeId } from '../../types/game';
import { softenStartingRelations } from './scenarioRegistry';
import { initializeWorld2026 } from '../worldBuilder';

import { evaluateAiDiplomacyAndOffers } from '../ai/aiPeaceAndDiplomacy';
import { getOrCreateRelation, relationKey } from '../core/diplomacyHelpers';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';

const relation = (score: number): DiplomaticRelation => ({
  nationA: 'A', nationB: 'B', score, isAllied: true,
  allianceType: 'DEFENSIVE', hasNonAggression: true,
  hasTradeAgreement: true, hasEmbargo: false,
  hasMilitaryAccess: true, truceUntilTick: 20,
});

test('starting hostility is reduced by 50 points without changing other relations or treaties', () => {
  const input = Object.fromEntries([-100, -70, -50, -20, 0, 30].map((n) => [String(n), relation(n)]));
  const result = softenStartingRelations(input);
  for (const [original, expected] of [[-100, -50], [-70, -20], [-50, 0], [-20, 0], [0, 0], [30, 30]]) {
    assert.equal(result[String(original)].score, expected);
  }
  for (const key of Object.keys(input)) {
    assert.deepEqual({ ...result[key], score: input[key].score }, input[key]);
  }
  assert.equal(input['-70'].score, -70, 'source data is not mutated');
});

test('non-1934 scenarios start unallied without vassals and all scenarios keep softened negative relations', () => {
  const non1934Modes: GameModeId[] = ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683', 'SICK_MAN_1876', 'STANDARD_2026'];
  for (const mode of non1934Modes) {
    const world = initializeWorld2026(mode);
    for (const nation of Object.values(world.nations)) {
      assert.equal(nation.vassalOf, null, `${mode}: ${nation.id} starts as a vassal`);
    }
    for (const rel of Object.values(world.relations)) {
      assert.equal(rel.isAllied, false, `${mode}: initial alliance`);
      assert.ok(!rel.allianceType, `${mode}: initial alliance type`);
      assert.ok(rel.score >= -50, `${mode}: ${rel.nationA}/${rel.nationB} starts below -50`);
    }
  }
  const world = initializeWorld2026('EMPIRES_1440');
  assert.equal(world.relations['300_792']?.score, -20);
});

test('WW2_1934 preserves historical starting vassals and curated defensive alliances while stripping anachronisms', () => {
  const world = initializeWorld2026('WW2_1934');
  for (const rel of Object.values(world.relations)) {
    assert.ok(rel.score >= -50, `WW2_1934: ${rel.nationA}/${rel.nationB} score below -50`);
  }

  // Historical 1934 protectorates/vassals preserved
  assert.equal(world.nations['356']?.vassalOf, '826', 'British India Raj starts as UK vassal');
  assert.equal(world.nations['818']?.vassalOf, '826', 'Egypt starts as UK vassal');
  assert.equal(world.nations['934']?.vassalOf, '392', 'Manchukuo starts as Japan vassal');
  assert.equal(world.nations['008']?.vassalOf, '380', 'Albania starts as Italy vassal');
  assert.equal(world.nations['496']?.vassalOf, '643', 'Mongolia starts as USSR vassal');
  assert.equal(world.nations['608']?.vassalOf, '840', 'Philippines starts as USA vassal');

  // Authentic 1934 defensive pacts preserved
  assert.equal(world.relations[relationKey('276', '380')]?.allianceType, 'DEFENSIVE', 'Germany-Italy starting pact');
  assert.equal(world.relations[relationKey('250', '826')]?.allianceType, 'DEFENSIVE', 'France-UK starting pact');
  assert.equal(world.relations[relationKey('250', '616')]?.allianceType, 'DEFENSIVE', 'France-Poland starting pact');
  assert.equal(world.relations[relationKey('203', '642')]?.allianceType, 'DEFENSIVE', 'Little Entente starting pact');

  // Future focus-driven alliances are NOT pre-allied at Day 0
  assert.equal(world.relations[relationKey('276', '392')]?.isAllied, false, 'Germany-Japan Anti-Comintern waits for focus');
  assert.equal(world.relations[relationKey('616', '826')]?.isAllied, false, 'UK-Poland 1939 Guarantee waits for focus');
});

test('AI Year-1 peacetime alliance brake blocks peacetime pacts before day 365 while allowing shared-war emergencies and post-Year-1 pacts', () => {
  const nations = {
    PLR: mkFaz3Nation('PLR', { capitalTerritoryId: 'p1', ideology: 'DEMOCRACY' }),
    ACT: mkFaz3Nation('ACT', { capitalTerritoryId: 'a1', ideology: 'DEMOCRACY' }),
    PER: mkFaz3Nation('PER', { capitalTerritoryId: 'b1', ideology: 'DEMOCRACY' }),
    THR: mkFaz3Nation('THR', { capitalTerritoryId: 't1', ideology: 'AUTHORITARIAN', aggressiveExpansion: 45 }),
  };
  const territories = {
    p1: mkFaz3Territory('p1', { ownerId: 'PLR', neighbors: [], garrison: 2000 }),
    a1: mkFaz3Territory('a1', { ownerId: 'ACT', neighbors: ['b1', 't1'], garrison: 4000 }),
    b1: mkFaz3Territory('b1', { ownerId: 'PER', neighbors: ['a1', 't1'], garrison: 4000 }),
    t1: mkFaz3Territory('t1', { ownerId: 'THR', neighbors: ['a1', 'b1'], garrison: 8000 }),
  };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('ACT', 'PER')]: {
      ...getOrCreateRelation({}, 'ACT', 'PER'),
      score: 65,
      hasTradeAgreement: true,
      hasNonAggression: true,
    },
    [relationKey('ACT', 'THR')]: {
      ...getOrCreateRelation({}, 'ACT', 'THR'),
      score: -40,
    },
    [relationKey('PER', 'THR')]: {
      ...getOrCreateRelation({}, 'PER', 'THR'),
      score: -40,
    },
  };

  // Peacetime Year 1 (tick 120 < 365): defensive pact must be blocked
  const yearOnePeace = evaluateAiDiplomacyAndOffers({
    actorId: 'ACT',
    actorNation: nations.ACT,
    playerNationId: 'PLR',
    ownedProvinces: [territories.a1],
    activeTerrs: territories,
    nations,
    relations,
    wars: [],
    movements: [],
    nextTick: 120,
    stepIndex: 0,
    gameMode: 'WW2_1934',
    actorPersonality: 'DEFENDER',
    hasActiveIncomingOffer: true,
  });
  const actPerPeace = yearOnePeace.updatedRelations?.[relationKey('ACT', 'PER')];
  assert.ok(!actPerPeace?.isAllied, 'Year-1 peacetime AI alliance brake must prevent new peacetime alliances');

  // Wartime Year 1 (common war enemy THR): emergency alliance allowed
  const sharedWars: ActiveWar[] = [
    {
      id: 'w_act',
      name: 'W1',
      attackerId: 'THR',
      defenderId: 'ACT',
      attackers: ['THR'],
      defenders: ['ACT'],
      startedTick: 50,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
    {
      id: 'w_per',
      name: 'W2',
      attackerId: 'THR',
      defenderId: 'PER',
      attackers: ['THR'],
      defenders: ['PER'],
      startedTick: 55,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];
  const yearOneWar = evaluateAiDiplomacyAndOffers({
    actorId: 'ACT',
    actorNation: nations.ACT,
    playerNationId: 'PLR',
    ownedProvinces: [territories.a1],
    activeTerrs: territories,
    nations,
    relations,
    wars: sharedWars,
    movements: [],
    nextTick: 120,
    stepIndex: 0,
    gameMode: 'WW2_1934',
    actorPersonality: 'DEFENDER',
    hasActiveIncomingOffer: true,
  });
  assert.equal(yearOneWar.updatedRelations?.[relationKey('ACT', 'PER')]?.isAllied, true);
  assert.equal(yearOneWar.updatedRelations?.[relationKey('ACT', 'PER')]?.allianceType, 'DEFENSIVE');

  // Post-Year-1 peacetime (tick 380 >= 365): high-compatibility alliance allowed
  const postYearOne = evaluateAiDiplomacyAndOffers({
    actorId: 'ACT',
    actorNation: nations.ACT,
    playerNationId: 'PLR',
    ownedProvinces: [territories.a1],
    activeTerrs: territories,
    nations,
    relations,
    wars: [],
    movements: [],
    nextTick: 380,
    stepIndex: 0,
    gameMode: 'WW2_1934',
    actorPersonality: 'DEFENDER',
    hasActiveIncomingOffer: true,
  });
  assert.equal(postYearOne.updatedRelations?.[relationKey('ACT', 'PER')]?.isAllied, true);
});

