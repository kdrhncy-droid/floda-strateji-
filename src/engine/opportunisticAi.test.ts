import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';
import { getOrCreateRelation, relationKey } from './core/diplomacyHelpers';
import {
  OPPORTUNISTIC_LOW_STABILITY,
  OPPORTUNISTIC_MIN_MULT,
  OPPORTUNISTIC_WAR_EXHAUSTION,
  computeOpportunisticWeaknessMultiplier,
  evaluateAiOffensiveWarDeclaration,
} from './ai/aiPeaceAndDiplomacy';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

/**
 * World: BYZ (target) owns B1/B2 (the shared frontier) and K (its capital far away).
 *        ATA (aggressive neighbour) owns A1 (a big stack on the frontier) and A2.
 *        K1 is an independent neighbour of BYZ, used as a war partner when BYZ must be "distracted".
 */
const BYZ = 'BYZ';
const ATA = 'ATA';
const K1 = 'K1';

function mkNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return mkFaz3Nation(id, {
    name,
    stability: 60,
    manpower: 30000,
    warExhaustion: 0,
    treasury: 5000,
    ...overrides,
  });
}

function mkProv(id: string, ownerId: string, garrison: number, neighbors: string[] = []): Territory {
  return mkFaz3Territory(id, {
    ownerId,
    coreOwnerId: ownerId,
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    neighbors,
  });
}

function mkWar(id: string, attackerId: string, defenderId: string): ActiveWar {
  return {
    id,
    name: `War ${id}`,
    attackerId,
    defenderId,
    attackers: [attackerId],
    defenders: [defenderId],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
}

function buildWorld() {
  const activeTerrs: Record<string, Territory> = {
    A1: mkProv('A1', ATA, 12000, ['B1']),
    A2: mkProv('A2', ATA, 1000, ['A1']),
    // Healthy BYZ: 12k on each frontier province — parity with ATA's 12k stack, so no ratio advantage.
    B1: mkProv('B1', BYZ, 12000, ['A1', 'B2']),
    B2: mkProv('B2', BYZ, 12000, ['B1', 'K']),
    K: mkProv('K', BYZ, 1500, ['B2', 'K1p']),
    K1p: mkProv('K1p', K1, 1500, ['K']),
  };
  const nations: Record<string, Nation> = {
    [BYZ]: mkNation(BYZ, 'Bizans'),
    [ATA]: mkNation(ATA, 'Attila'),
    [K1]: mkNation(K1, 'Komşu'),
  };
  return { activeTerrs, nations };
}

function evaluate(
  world: ReturnType<typeof buildWorld>,
  opts: { wars?: ActiveWar[]; targetOverrides?: Partial<Nation> } = {}
) {
  const nations = opts.targetOverrides
    ? { ...world.nations, [BYZ]: mkNation(BYZ, 'Bizans', opts.targetOverrides) }
    : world.nations;
  return evaluateAiOffensiveWarDeclaration({
    actorId: ATA,
    actorNation: nations[ATA],
    playerNationId: 'PLR',
    humanNationIds: ['PLR'],
    ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs,
    nations,
    relations: {},
    wars: opts.wars ?? [],
    movements: [],
    nextTick: 100,
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: false,
    worldSeed: 7,
    warJustifications: [],
  });
}

const calm = { targetActiveWarCount: 0, targetRebelProvinceCount: 0, targetSiegedProvinceCount: 0 };

test('Fırsatçı YZ: a healthy, peaceful target gives the neutral 1.0 multiplier and no reasons', () => {
  const { multiplier, reasons } = computeOpportunisticWeaknessMultiplier({
    targetNation: mkNation(BYZ, 'Bizans'),
    ...calm,
  });
  assert.equal(multiplier, 1);
  assert.deepEqual(reasons, []);
});

test('Fırsatçı YZ: wars, rebellions, sieges, low stability, war exhaustion and empty manpower each make a target cheaper to attack', () => {
  const cases: Array<[string, Parameters<typeof computeOpportunisticWeaknessMultiplier>[0]]> = [
    ['aktif savaş', { targetNation: mkNation(BYZ, 'Bizans'), ...calm, targetActiveWarCount: 2 }],
    ['isyancı', { targetNation: mkNation(BYZ, 'Bizans'), ...calm, targetRebelProvinceCount: 3 }],
    ['kuşatma', { targetNation: mkNation(BYZ, 'Bizans'), ...calm, targetSiegedProvinceCount: 2 }],
    [
      'istikrarsızlık',
      {
        targetNation: mkNation(BYZ, 'Bizans', { stability: OPPORTUNISTIC_LOW_STABILITY - 20 }),
        ...calm,
      },
    ],
    [
      'savaş yorgunluğu',
      {
        targetNation: mkNation(BYZ, 'Bizans', { warExhaustion: OPPORTUNISTIC_WAR_EXHAUSTION + 30 }),
        ...calm,
      },
    ],
    ['insan gücü', { targetNation: mkNation(BYZ, 'Bizans'), ...calm, targetManpowerRatio: 0.1 }],
  ];
  for (const [needle, input] of cases) {
    const r = computeOpportunisticWeaknessMultiplier(input);
    assert.ok(r.multiplier < 1, `${needle}: expected discount, got ${r.multiplier}`);
    assert.ok(r.multiplier >= OPPORTUNISTIC_MIN_MULT, `${needle}: never below the floor`);
    assert.ok(r.reasons.some((x) => x.includes(needle)), `${needle}: reason names the cause (${r.reasons})`);
  }
  // Mild weakness is a mild discount; several weaknesses stack.
  const mild = computeOpportunisticWeaknessMultiplier({
    targetNation: mkNation(BYZ, 'Bizans'),
    ...calm,
    targetActiveWarCount: 1,
  });
  const stacked = computeOpportunisticWeaknessMultiplier({
    targetNation: mkNation(BYZ, 'Bizans', { stability: 20, warExhaustion: 80 }),
    targetActiveWarCount: 3,
    targetRebelProvinceCount: 4,
    targetSiegedProvinceCount: 3,
  });
  assert.ok(mild.multiplier > 0.8, 'one war is only a mild discount');
  assert.ok(stacked.multiplier < mild.multiplier, 'stacking weaknesses compounds');
});

test('Fırsatçı YZ: the multiplier is clamped to [floor, 1] even for a collapsing target', () => {
  const r = computeOpportunisticWeaknessMultiplier({
    targetNation: mkNation(BYZ, 'Bizans', { stability: 0, warExhaustion: 100 }),
    targetActiveWarCount: 20,
    targetRebelProvinceCount: 40,
    targetSiegedProvinceCount: 40,
    targetManpowerRatio: 0,
  });
  assert.ok(r.multiplier >= OPPORTUNISTIC_MIN_MULT);
  assert.ok(r.multiplier <= 1);
});

test('Fırsatçı YZ: a healthy neighbour at troop parity is NOT attacked under NORMAL aggressiveness', () => {
  const res = evaluate(buildWorld());
  assert.ok(!res || (!res.newWar && !res.startWarJustification), 'no war on a healthy target');
  // A merely-mild weakness (one war, no domestic trouble) is not enough at parity either.
  const resMild = evaluate(buildWorld(), { wars: [mkWar('w1', K1, BYZ)] });
  assert.ok(!resMild || (!resMild.newWar && !resMild.startWarJustification), 'mild weakness alone is not enough');
});

test('Fırsatçı YZ: a neighbour wracked by war exhaustion and rebellion is attacked even without coalition superiority', () => {
  // Slightly inferior frontier (11k vs 12k): well inside the old 1.35/1.15 thresholds when healthy,
  // yet only the weak & exhausted variant gets attacked.
  const world = buildWorld();
  world.activeTerrs.B1 = mkProv('B1', BYZ, 11000, ['A1', 'B2']);
  world.activeTerrs.B2 = mkProv('B2', BYZ, 11000, ['B1', 'K']);
  const healthy = evaluate(world);
  assert.ok(!healthy || (!healthy.newWar && !healthy.startWarJustification), 'healthy near-parity target is left alone');
  world.activeTerrs.K.rebelHeld = true;
  world.activeTerrs.K.rebelHeldSinceTick = 50;
  const res = evaluate(world, {
    targetOverrides: { warExhaustion: 75, stability: 30 },
    wars: [mkWar('w1', K1, BYZ)],
  });
  assert.ok(res, 'the opportunist strikes');
  assert.ok(res?.newWar, 'AI-vs-AI opportunistic war is declared directly');
  assert.equal(res?.newWar?.attackerId, ATA);
  assert.equal(res?.newWar?.defenderId, BYZ);
  assert.match(res?.newsItem?.description ?? '', /Fırsatçı saldırı/);
  assert.match(res?.newsItem?.description ?? '', /savaş yorgunluğu/);
});

test('Fırsatçı YZ: the human player is only ever threatened (justification), never declared on instantly', () => {
  const world = buildWorld();
  const res = evaluateAiOffensiveWarDeclaration({
    actorId: ATA,
    actorNation: world.nations[ATA],
    playerNationId: BYZ,
    humanNationIds: [BYZ],
    ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs,
    nations: {
      ...world.nations,
      [BYZ]: mkNation(BYZ, 'Bizans', { warExhaustion: 90, stability: 10 }),
    },
    relations: { [relationKey(ATA, BYZ)]: { ...getOrCreateRelation({}, ATA, BYZ), score: -31 } },
    wars: [mkWar('w1', K1, BYZ), mkWar('w2', 'PLR', BYZ)],
    movements: [],
    nextTick: 100,
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: false,
    worldSeed: 7,
    warJustifications: [],
  });
  assert.ok(!res?.newWar, 'no instant war on the human');
  assert.ok(res?.startWarJustification, 'a WarJustification is prepared instead');
  assert.equal(res?.startWarJustification?.targetNationId, BYZ);
  assert.match(res?.playerAlert ?? '', /SAVAŞ TEHDİDİ/);
  assert.match(res?.newsItem?.description ?? '', /Bizi zayıf gördüler/);
});

test('AI cannot start a human-targeted justification at -30 but can at -31', () => {
  const world = buildWorld();
  const setup = {
    actorId: ATA, actorNation: world.nations[ATA], playerNationId: BYZ,
    humanNationIds: [BYZ], ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs,
    nations: { ...world.nations, [BYZ]: mkNation(BYZ, 'Bizans', { warExhaustion: 90, stability: 10 }) },
    wars: [mkWar('w1', K1, BYZ), mkWar('w2', 'PLR', BYZ)], movements: [], nextTick: 100,
    aiAggressiveness: 'NORMAL' as const, actorPersonality: 'CONQUEROR' as const,
    actorInAnyWar: false, worldSeed: 7, warJustifications: [],
  };
  const relation = getOrCreateRelation({}, ATA, BYZ);
  const attempt = (score: number) => evaluateAiOffensiveWarDeclaration({ ...setup, relations: { [relationKey(ATA, BYZ)]: { ...relation, score } } });
  assert.ok(!attempt(-30)?.startWarJustification);
  assert.ok(attempt(-31)?.startWarJustification);
});

test('Fırsatçı YZ: allies, NAP partners and truce-bound neighbours are never opportunist targets', () => {
  const world = buildWorld();
  world.activeTerrs.K.rebelHeld = true;
  const base = {
    actorId: ATA,
    actorNation: world.nations[ATA],
    playerNationId: 'PLR',
    humanNationIds: ['PLR'],
    ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs,
    nations: { ...world.nations, [BYZ]: mkNation(BYZ, 'Bizans', { warExhaustion: 90, stability: 10 }) },
    wars: [] as ActiveWar[],
    movements: [],
    nextTick: 100,
    aiAggressiveness: 'NORMAL' as const,
    actorPersonality: 'CONQUEROR' as const,
    actorInAnyWar: false,
    worldSeed: 7,
    warJustifications: [],
  };
  const rel = (extra: Partial<DiplomaticRelation>) => ({
    [relationKey(ATA, BYZ)]: {
      ...getOrCreateRelation({}, ATA, BYZ),
      score: 60,
      ...extra,
    },
  });
  const ally = evaluateAiOffensiveWarDeclaration({ ...base, relations: rel({ isAllied: true, allianceType: 'DEFENSIVE' }) });
  assert.ok(!ally?.newWar && !ally?.startWarJustification, 'allies are protected');
  const truce = evaluateAiOffensiveWarDeclaration({ ...base, relations: rel({ truceUntilTick: 9999 }) });
  assert.ok(!truce?.newWar && !truce?.startWarJustification, 'truce is honoured');
  const nap = evaluateAiOffensiveWarDeclaration({ ...base, relations: rel({ hasNonAggression: true }) });
  assert.ok(!nap?.newWar && !nap?.startWarJustification, 'NAP is honoured');
});

test('AI border incidents report real relation damage and rare paid insults without bypassing cooldown', async () => {
  const { evaluateAiDiplomacyAndOffers } = await import('./ai/aiPeaceAndDiplomacy');
  const world = buildWorld();
  const actor = { ...world.nations[ATA], diplomacyPoints: 30 };
  const nations = { ...world.nations, [ATA]: actor };
  const params = {
    actorId: ATA, actorNation: actor, playerNationId: BYZ,
    ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs, nations, relations: {}, wars: [], movements: [],
    nextTick: 100, stepIndex: 1, gameMode: 'EMPIRES_1440' as const,
    actorPersonality: 'CONQUEROR' as const, hasActiveIncomingOffer: true,
  };
  let insult: ReturnType<typeof evaluateAiDiplomacyAndOffers> | undefined;
  let friction: ReturnType<typeof evaluateAiDiplomacyAndOffers> | undefined;
  let insultSeed = 0;
  for (let seed = 0; seed < 3000 && (!insult || !friction); seed++) {
    const res = evaluateAiDiplomacyAndOffers({ ...params, worldSeed: seed });
    if (res.diploNewsItem?.diplomaticIncident?.kind === 'INSULT') { insult = res; insultSeed = seed; }
    if (res.diploNewsItem?.diplomaticIncident?.kind === 'RELATION_DAMAGE') friction = res;
  }
  assert.ok(insult && friction, 'both real incident types must be possible');
  assert.equal(insult.updatedNation?.diplomacyPoints, 20);
  assert.equal(insult.updatedRelations?.[relationKey(ATA, BYZ)].score, -30);
  assert.equal(insult.diploNewsItem?.diplomaticIncident?.relationDelta, -30);
  assert.equal(friction.updatedRelations?.[relationKey(ATA, BYZ)].score, -1);
  assert.equal(friction.diploNewsItem?.diplomaticIncident?.relationDelta, -1);
  const cooldown = evaluateAiDiplomacyAndOffers({
    ...params, worldSeed: insultSeed,
    actorNation: { ...actor, lastInsultTickByNation: { [BYZ]: 99 } },
  });
  assert.notEqual(cooldown.diploNewsItem?.diplomaticIncident?.kind, 'INSULT');
});

test('Coalition exception against human targets starts only at 100 AE', () => {
  const world = buildWorld();
  const relation = { ...getOrCreateRelation({}, ATA, BYZ), score: -31 };
  const attempt = (ae: number) => evaluateAiOffensiveWarDeclaration({
    actorId: ATA, actorNation: world.nations[ATA], playerNationId: BYZ,
    humanNationIds: [BYZ], ownedProvinces: [world.activeTerrs.A1, world.activeTerrs.A2],
    activeTerrs: world.activeTerrs,
    nations: { ...world.nations, [BYZ]: mkNation(BYZ, 'Bizans', { aggressiveExpansion: ae, warExhaustion: 90, stability: 10 }) },
    relations: { [relationKey(ATA, BYZ)]: relation },
    wars: [mkWar('w1', K1, BYZ), mkWar('w2', 'PLR', BYZ)], movements: [], nextTick: 100,
    aiAggressiveness: 'NORMAL', actorPersonality: 'CONQUEROR', actorInAnyWar: false,
    worldSeed: 7, warJustifications: [],
  });
  for (const ae of [55, 99.9]) {
    const result = attempt(ae);
    assert.ok(result?.startWarJustification, `${ae} AE must use normal warning`);
    assert.ok(!result?.newWar, `${ae} AE must not bypass preparation`);
  }
  const result = attempt(100);
  assert.ok(result?.newWar, '100 AE allows coalition intervention');
  assert.ok(!result?.startWarJustification);
});
