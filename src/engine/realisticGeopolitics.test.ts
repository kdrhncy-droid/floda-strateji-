import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRealisticWarDeclarationFallout,
  getRealisticGeopoliticsModifiers,
} from './realisticGeopolitics';
import {
  CAMPAIGN_DIFFICULTY_ORDER,
  getCampaignDifficultyProfile,
  normalizeCampaignDifficulty,
} from './campaignDifficulty';
import { AI_AGGRESSIVENESS_OPTIONS } from './gameSettings';
import { relationKey } from './worldBuilder';
import type { DiplomaticRelation, Nation, Territory } from '../types/game';

test('REALISTIC option exists in both CampaignDifficulty and AI Aggressiveness', () => {
  assert.ok(CAMPAIGN_DIFFICULTY_ORDER.includes('REALISTIC'));
  assert.equal(normalizeCampaignDifficulty('REALISTIC'), 'REALISTIC');
  assert.equal(getCampaignDifficultyProfile('REALISTIC').label, 'Gerçekçi');
  assert.ok(AI_AGGRESSIVENESS_OPTIONS.some((o) => o.value === 'REALISTIC' && o.label === 'Gerçekçi'));
});

test('Realistic geopolitics raises AE multiplier and lowers coalition/embargo thresholds', () => {
  const normal = getRealisticGeopoliticsModifiers('NORMAL', 'NORMAL');
  const realisticDiff = getRealisticGeopoliticsModifiers('REALISTIC', 'NORMAL');
  const realisticBoth = getRealisticGeopoliticsModifiers('REALISTIC', 'REALISTIC');

  assert.equal(normal.isRealistic, false);
  assert.equal(realisticDiff.isRealistic, true);
  assert.ok(realisticDiff.aeGainMultiplier >= 1.5);
  assert.ok(realisticBoth.aeGainMultiplier > realisticDiff.aeGainMultiplier);
  assert.ok(realisticDiff.coalitionAeThreshold < normal.coalitionAeThreshold);
  assert.ok(realisticDiff.embargoAeThreshold < normal.embargoAeThreshold);
});

test('applyRealisticWarDeclarationFallout penalizes neighbors, cancels trade, and locks improve relations', () => {
  const mkNation = (id: string, name: string) =>
    ({ id, name, isEliminated: false } as unknown as Nation);
  const mkTerr = (id: string, ownerId: string, neighbors: string[]) =>
    ({ id, ownerId, neighbors } as unknown as Territory);

  const nations = {
    TUR: mkNation('TUR', 'Türkiye'),
    GRC: mkNation('GRC', 'Yunanistan'),
    BGR: mkNation('BGR', 'Bulgaristan'),
  };
  const territories = {
    t1: mkTerr('t1', 'TUR', ['t2', 't3']),
    t2: mkTerr('t2', 'GRC', ['t1']),
    t3: mkTerr('t3', 'BGR', ['t1']),
  };
  const rKey = relationKey('TUR', 'BGR');
  const relations: Record<string, DiplomaticRelation> = {
    [rKey]: {
      nationA: 'BGR',
      nationB: 'TUR',
      score: 0,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  const mods = getRealisticGeopoliticsModifiers('REALISTIC', 'REALISTIC');
  const res = applyRealisticWarDeclarationFallout({
    attackerId: 'TUR',
    defenderId: 'GRC',
    nations,
    territories,
    relations,
    tick: 100,
    mods,
  });

  assert.equal(res.alarmedNationNames.length, 1);
  assert.equal(res.cancelledTradeCount, 1);
  assert.equal(res.relations[rKey].hasTradeAgreement, false);
  assert.ok(res.relations[rKey].score <= -18);
  assert.ok((res.relations[rKey].improveLockedUntilTick ?? 0) >= 190);
});

test('REALISTIC tactical AI avoids suicidal 0.68x attacks that CHAOS allows', async () => {
  const { evaluateWartimeAiOperations } = await import('./ai/aiWartimeOperations');

  const mkNation = (id: string) =>
    ({
      id,
      name: id,
      isEliminated: false,
      treasury: 1000,
      manpower: 20000,
      stability: 70,
      inflation: 2,
      aggressiveExpansion: 0,
      prestige: 20,
      diplomacyPoints: 50,
      unlockedTechs: [],
      religion: 'ISLAM_SUNNI',
      primaryCulture: 'TURKIC_OGHUZ',
      ideology: 'MONARCHY',
      capitalTerritoryId: id === 'AI' ? 'A1' : 'E1',
    }) as unknown as Nation;

  const mkTerr = (id: string, ownerId: string, garrison: number, neighbors: string[]) =>
    ({
      id,
      name: id,
      ownerId,
      coreOwnerId: ownerId,
      garrison,
      neighbors,
      terrain: 'OVA',
      population: 500000,
      baseGdp: 50,
      buildings: {},
      assimilation: 100,
      unrest: 0,
      isCapital: id.endsWith('1'),
      isOccupied: false,
      units: { infantry: garrison, armor: 0, airDrone: 0 },
    }) as unknown as Territory;

  const nations = { AI: mkNation('AI'), ENEMY: mkNation('ENEMY'), P: mkNation('P') };
  // AI dispatchable from capital A1 (10,000 * 0.52 = 5,200) vs ENEMY 5,500 -> ratio ~0.945x
  // Under CHAOS (0.68x), 5,200 >= 5,500*0.68 (3,740) -> attacks.
  // Under REALISTIC (1.04x), 5,200 < 5,500*1.04 (5,720) -> holds instead of suiciding!
  const territories = {
    A1: mkTerr('A1', 'AI', 10000, ['E1']),
    E1: mkTerr('E1', 'ENEMY', 5500, ['A1']),
  };
  const wars = [
    {
      id: 'w1',
      name: 'Test War',
      attackerId: 'AI',
      defenderId: 'ENEMY',
      attackers: ['AI'],
      defenders: ['ENEMY'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const realisticRes = evaluateWartimeAiOperations({
    nextTick: 10,
    playerNationId: 'P',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'REALISTIC',
    campaignDifficulty: 'REALISTIC',
  });
  const chaosRes = evaluateWartimeAiOperations({
    nextTick: 10,
    playerNationId: 'P',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'CHAOS',
    campaignDifficulty: 'NORMAL',
  });

  assert.equal(realisticRes?.newMovements.length ?? 0, 0, 'REALISTIC AI must not attack at 0.87x disadvantage');
  assert.ok((chaosRes?.newMovements.length ?? 0) > 0, 'CHAOS AI remains ultra-aggressive');
});

test('Realistic 65 AE threshold triggers coalitions & resistance blocks cheap White Peace', async () => {
  const { evaluateWorldCoalitionAt100AE } = await import('./core/diplomacyHelpers');
  const { resolvePeaceDealDomain } = await import('./actions/peaceQuickDealAction');

  const mkNation = (id: string, ae = 0) =>
    ({
      id,
      name: id,
      isEliminated: false,
      treasury: 1000,
      manpower: 20000,
      stability: 70,
      inflation: 2,
      aggressiveExpansion: ae,
      prestige: 20,
      diplomacyPoints: 50,
      unlockedTechs: [],
      capitalTerritoryId: `${id}_1`,
    }) as unknown as Nation;

  const mkTerr = (id: string, ownerId: string, neighbors: string[]) =>
    ({
      id,
      name: id,
      ownerId,
      coreOwnerId: ownerId,
      garrison: 5000,
      neighbors,
      terrain: 'OVA',
      population: 500000,
      baseGdp: 50,
      buildings: {},
      assimilation: 100,
      unrest: 0,
      isCapital: true,
      isOccupied: false,
    }) as unknown as Territory;

  const nations = { P: mkNation('P', 68), NB: mkNation('NB', 0) };
  const territories = {
    P_1: mkTerr('P_1', 'P', ['NB_1']),
    NB_1: mkTerr('NB_1', 'NB', ['P_1']),
  };

  const coalNormal = evaluateWorldCoalitionAt100AE({
    targetNationId: 'P',
    nations,
    territories,
    relations: {},
    wars: [],
    tick: 50,
    gameMode: 'STANDARD_2026',
    newsEvents: [],
    playerNationId: 'P',
    coalitionAeThreshold: 100,
  });
  const coalRealistic = evaluateWorldCoalitionAt100AE({
    targetNationId: 'P',
    nations,
    territories,
    relations: {},
    wars: [],
    tick: 50,
    gameMode: 'STANDARD_2026',
    newsEvents: [],
    playerNationId: 'P',
    coalitionAeThreshold: 65,
  });

  assert.equal(coalNormal.triggered, false);
  assert.equal(coalRealistic.triggered, true);

  const war = {
    id: 'w_peace',
    name: 'Test',
    attackerId: 'P',
    defenderId: 'NB',
    attackers: ['P'],
    defenders: ['NB'],
    startedTick: 1,
    attackerWarScore: 30,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const peaceBlockedRealistic = resolvePeaceDealDomain({
    warId: 'w_peace',
    dealType: 'WHITE_PEACE',
    playerNationId: 'P',
    tick: 40,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    relations: {},
    wars: [war],
    newsEvents: [],
    campaignDifficulty: 'REALISTIC',
    aiAggressiveness: 'NORMAL',
  });
  const peaceAllowedNormal = resolvePeaceDealDomain({
    warId: 'w_peace',
    dealType: 'WHITE_PEACE',
    playerNationId: 'P',
    tick: 40,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    relations: {},
    wars: [war],
    newsEvents: [],
    campaignDifficulty: 'NORMAL',
    aiAggressiveness: 'NORMAL',
  });

  assert.equal(peaceBlockedRealistic.wars, undefined, 'Realistic peaceResistanceBonus blocks +30 white peace');
  assert.equal(peaceAllowedNormal.wars?.length, 0, 'Normal mode allows +30 white peace');
});

test('AI offensive war declaration in Realistic difficulty applies AE and neighbor fallout', async () => {
  const { evaluateAiOffensiveWarDeclaration } = await import('./ai/aiPeaceAndDiplomacy');

  const mkNation = (id: string) =>
    ({
      id,
      name: id,
      isEliminated: false,
      treasury: 2000,
      manpower: 40000,
      stability: 80,
      inflation: 2,
      aggressiveExpansion: 0,
      prestige: 20,
      diplomacyPoints: 50,
      unlockedTechs: [],
      capitalTerritoryId: `${id}_1`,
    }) as unknown as Nation;

  const mkTerr = (id: string, ownerId: string, garrison: number, neighbors: string[]) =>
    ({
      id,
      name: id,
      ownerId,
      coreOwnerId: ownerId,
      garrison,
      neighbors,
      terrain: 'OVA',
      population: 500000,
      baseGdp: 50,
      buildings: {},
      assimilation: 100,
      unrest: 0,
      isCapital: true,
      isOccupied: false,
    }) as unknown as Territory;

  const nations = {
    AI: mkNation('AI'),
    TGT: mkNation('TGT'),
    OBS: mkNation('OBS'),
    P: mkNation('P'),
  };
  const territories = {
    AI_1: mkTerr('AI_1', 'AI', 12000, ['TGT_1', 'OBS_1']),
    TGT_1: mkTerr('TGT_1', 'TGT', 2000, ['AI_1']),
    OBS_1: mkTerr('OBS_1', 'OBS', 4000, ['AI_1']),
    P_1: mkTerr('P_1', 'P', 5000, []),
  };
  const obsKey = relationKey('AI', 'OBS');
  const relations: Record<string, DiplomaticRelation> = {
    [obsKey]: {
      nationA: 'AI',
      nationB: 'OBS',
      score: 0,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  const res = evaluateAiOffensiveWarDeclaration({
    actorId: 'AI',
    actorNation: nations.AI,
    playerNationId: 'P',
    ownedProvinces: [territories.AI_1],
    activeTerrs: territories,
    nations,
    relations,
    wars: [],
    movements: [],
    nextTick: 50,
    aiAggressiveness: 'NORMAL',
    campaignDifficulty: 'REALISTIC',
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: false,
  });

  assert.ok(res?.newWar, 'AI should declare offensive war against weak neighbor');
  assert.ok((res?.updatedNations?.AI?.aggressiveExpansion ?? 0) >= 10, 'AI attacker must gain Realistic AE on war declaration');
  assert.ok((res?.updatedRelations?.[obsKey]?.score ?? 10) < 0, 'Neighboring observer must lose trust in Realistic mode');
  assert.equal(res?.updatedRelations?.[obsKey]?.hasTradeAgreement, false, 'Alarmed observer cancels trade agreement');
});
