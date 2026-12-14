import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { resolveWarParticipants } from './simulationEngine';
import { handleVassalAndWarDeclarationAction } from './actions/diplomacy/vassalAndWarDeclarationActions';
import { handlePactsAndTradeAction } from './actions/diplomacy/pactsAndTradeActions';
import { handleRelationsAndAccessAction } from './actions/diplomacy/relationsAndAccessActions';
import { respondToDiplomaticOfferDomain } from './actions/diplomacy/offerResponseActions';
import { resolvePeaceConferenceDomain } from './actions/peaceConferenceAction';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_NAP_TRUCE_TICKS,
  evaluateDailyAllianceExpirations,
  evaluatePactGeopoliticalAcceptance,
} from './diplomaticRealismEngine';
import {
  calculateProjectedPeaceAE,
  computeTargetDefensiveCoalition,
  DEFENSIVE_PEACE_AE_FACTOR,
  evaluateWorldCoalitionAt100AE,
  PEACE_TRUCE_TICKS,
  relationKey,
} from './core/diplomacyHelpers';
import type {
  ActiveWar,
  DiplomaticRelation,
  IncomingDiplomaticOffer,
  Nation,
} from '../types/game';
import type { DiplomaticActionContext } from './actions/diplomacy/diplomacyActionContext';

function makeRel(
  a: string,
  b: string,
  overrides: Partial<DiplomaticRelation> = {}
): DiplomaticRelation {
  const nationA = a < b ? a : b;
  const nationB = a < b ? b : a;
  return {
    nationA,
    nationB,
    score: 0,
    isAllied: false,
    allianceType: null,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasEmbargo: false,
    embargoingNationIds: [],
    hasMilitaryAccess: false,
    truceUntilTick: 0,
    ...overrides,
  };
}

function makeActionCtx(
  world: ReturnType<typeof initializeWorld2026>,
  playerId: string,
  targetId: string,
  action: DiplomaticActionContext['action'],
  overrides: Partial<DiplomaticActionContext> = {}
): DiplomaticActionContext {
  const nations: Record<string, Nation> = overrides.nations ?? {
    ...world.nations,
    [playerId]: {
      ...world.nations[playerId],
      diplomacyPoints: 100,
      treasury: 10000,
    },
  };
  const relations = overrides.relations ?? { ...world.relations };
  const key = relationKey(playerId, targetId);
  const currentRel =
    overrides.currentRel ?? relations[key] ?? makeRel(playerId, targetId);
  return {
    targetNationId: targetId,
    action,
    playerNationId: playerId,
    playerNation: nations[playerId],
    target: nations[targetId],
    key,
    currentRel,
    totalPlayerGarrison: 50000,
    tick: 100,
    gameMode: 'WW2_1934',
    nations,
    territories: world.territories,
    relations,
    wars: [],
    movements: [],
    newsEvents: [],
    ...overrides,
  };
}

test('Table-driven war participant resolution: alliance, defensive pact, vassal, and called-alliance precedence', () => {
  const world = initializeWorld2026('WW2_1934');
  // A = Germany (276), B = Italy (380), C = France (250), D = UK (826), V = Austria (040)
  const cases: Array<{
    name: string;
    setupRelations: Record<string, DiplomaticRelation>;
    vassalOverride?: { nationId: string; overlordId: string };
    calledAllyIds?: string[];
    tick?: number;
    expectedAttackers: string[];
    expectedDefenders: string[];
  }> = [
    {
      name: 'Defensive pact does NOT join offensive war, but DOES join defensive war',
      setupRelations: {
        [relationKey('276', '380')]: makeRel('276', '380', {
          isAllied: true,
          allianceType: 'DEFENSIVE',
          score: 70,
        }),
        [relationKey('250', '826')]: makeRel('250', '826', {
          isAllied: true,
          allianceType: 'DEFENSIVE',
          score: 70,
        }),
      },
      expectedAttackers: ['276'],
      expectedDefenders: ['250', '826'],
    },
    {
      name: 'Offensive pact joins attacker automatically; defender vassal joins defender automatically',
      setupRelations: {
        [relationKey('276', '380')]: makeRel('276', '380', {
          isAllied: true,
          allianceType: 'OFFENSIVE',
          score: 85,
        }),
      },
      vassalOverride: { nationId: '040', overlordId: '250' },
      expectedAttackers: ['276', '380'],
      expectedDefenders: ['250', '040'],
    },
    {
      name: 'A called ally joins a newly declared war despite an opposing truce',
      setupRelations: {
        [relationKey('276', '380')]: makeRel('276', '380', {
          isAllied: true,
          allianceType: 'OFFENSIVE',
          score: 85,
        }),
        [relationKey('380', '250')]: makeRel('380', '250', {
          truceUntilTick: 250,
        }),
      },
      calledAllyIds: ['380'],
      tick: 100,
      expectedAttackers: ['276', '380'],
      expectedDefenders: ['250'],
    },
    {
      name: 'NAP between ally B and enemy C does NOT block call-to-arms when no truce exists',
      setupRelations: {
        [relationKey('276', '380')]: makeRel('276', '380', {
          isAllied: true,
          allianceType: 'OFFENSIVE',
          score: 85,
        }),
        [relationKey('380', '250')]: makeRel('380', '250', {
          hasNonAggression: true,
          hasTradeAgreement: true,
          score: 25,
        }),
      },
      calledAllyIds: ['380'],
      tick: 100,
      expectedAttackers: ['276', '380'],
      expectedDefenders: ['250'],
    },
  ];

  for (const tc of cases) {
    const nations = { ...world.nations };
    if (tc.vassalOverride) {
      nations[tc.vassalOverride.nationId] = {
        ...nations[tc.vassalOverride.nationId],
        vassalOf: tc.vassalOverride.overlordId,
      };
    }
    const res = resolveWarParticipants(
      '276',
      '250',
      tc.setupRelations,
      nations,
      tc.calledAllyIds,
      tc.tick
    );
    assert.deepEqual(
      [...res.attackers].sort(),
      [...tc.expectedAttackers].sort(),
      `[${tc.name}] attackers mismatch`
    );
    assert.deepEqual(
      [...res.defenders].sort(),
      [...tc.expectedDefenders].sort(),
      `[${tc.name}] defenders mismatch`
    );
  }
});

test('Special Call-to-Arms + NAP rule: A allied with B attacks C while B has NAP & Trade with C', () => {
  const world = initializeWorld2026('WW2_1934');
  // A = Germany (276), B = Italy (380), C = France (250)
  const relAB = makeRel('276', '380', {
    isAllied: true,
    allianceType: 'OFFENSIVE',
    score: 80,
  });
  const relAC = makeRel('276', '250', {
    score: -50,
  });
  const relBC = makeRel('380', '250', {
    hasNonAggression: true,
    hasTradeAgreement: true,
    hasMilitaryAccess: true,
    score: 30,
  });
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('276', '380')]: relAB,
    [relationKey('276', '250')]: relAC,
    [relationKey('380', '250')]: relBC,
  };

  // Path 1: A declares war on C calling ally B -> B enters war and B-C NAP/Trade/Access are cancelled
  const warPatch = handleVassalAndWarDeclarationAction(
    makeActionCtx(world, '276', '250', 'DECLARE_WAR', {
      relations,
      currentRel: relAC,
      calledAllyIds: ['380'],
    })
  );
  assert.ok(warPatch?.wars && warPatch.wars.length === 1, 'War must be created');
  assert.ok(
    warPatch!.wars![0].attackers.includes('380'),
    'Called ally B must join A in war against C'
  );
  const bcAfterWar = warPatch!.relations![relationKey('380', '250')];
  assert.equal(bcAfterWar.hasNonAggression, false, 'B-C NAP must be cancelled when B enters war');
  assert.equal(bcAfterWar.hasTradeAgreement, false, 'B-C Trade must be cancelled when B enters war');
  assert.equal(bcAfterWar.hasMilitaryAccess, false, 'B-C Access must be cancelled when B enters war');
  assert.ok(bcAfterWar.score <= -50, 'B-C relation must drop to hostile on war entry');

  // Path 2: Player B receives Call-to-Arms from A against C while B has NAP with C -> accepting clears NAP
  const ongoingWar: ActiveWar = {
    id: 'war_a_c',
    name: 'A - C Savaşı',
    attackerId: '276',
    defenderId: '250',
    attackers: ['276'],
    defenders: ['250'],
    startedTick: 100,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const ctaOffer: IncomingDiplomaticOffer = {
    id: 'cta_1',
    fromNationId: '276',
    kind: 'CALL_TO_ARMS_OFFENSIVE',
    warId: ongoingWar.id,
    targetNationId: '250',
    createdTick: 100,
    expiresTick: 114,
    message: 'Taarruz savaşına katılın.',
  };

  const acceptPatch = respondToDiplomaticOfferDomain({
    offer: ctaOffer,
    accept: true,
    playerNationId: '380',
    tick: 100,
    gameMode: 'WW2_1934',
    nations: world.nations,
    territories: world.territories,
    relations,
    wars: [ongoingWar],
    newsEvents: [],
  });
  assert.ok(acceptPatch.wars?.[0].attackers.includes('380'), 'Accepting CTA adds B to attackers');
  assert.equal(
    acceptPatch.relations?.[relationKey('380', '250')].hasNonAggression,
    false,
    'Accepting CTA cancels B-C NAP'
  );
  assert.equal(
    acceptPatch.relations?.[relationKey('380', '250')].hasTradeAgreement,
    false,
    'Accepting CTA cancels B-C Trade Agreement'
  );

  // Path 3: When B has an active Peace Truce with C, accepting CTA is blocked with an explicit reason
  const truceRelations = {
    ...relations,
    [relationKey('380', '250')]: { ...relBC, truceUntilTick: 400 },
  };
  const truceBlockedPatch = respondToDiplomaticOfferDomain({
    offer: ctaOffer,
    accept: true,
    playerNationId: '380',
    tick: 100,
    gameMode: 'WW2_1934',
    nations: world.nations,
    territories: world.territories,
    relations: truceRelations,
    wars: [ongoingWar],
    newsEvents: [],
  });
  assert.equal(truceBlockedPatch.wars, undefined, 'Active truce must prevent joining war');
  assert.match(truceBlockedPatch.toast ?? '', /ateşkes/i);
});

test('NAP blocks direct war declaration, cancelling NAP triggers truce, and Trade Agreement is blocked during war', () => {
  const world = initializeWorld2026('WW2_1934');
  const key = relationKey('792', '300');
  const napRel = makeRel('792', '300', { hasNonAggression: true, score: -40 });
  const relations = { ...world.relations, [key]: napRel };

  // Direct war blocked by NAP
  const blockedWar = handleVassalAndWarDeclarationAction(
    makeActionCtx(world, '792', '300', 'DECLARE_WAR', {
      relations,
      currentRel: napRel,
    })
  );
  assert.equal(blockedWar?.wars, undefined);
  assert.match(blockedWar?.toast ?? '', /Saldırmazlık Paktı/i);

  // Cancelling NAP sets BROKEN_NAP_TRUCE_TICKS (90 days)
  const cancelNap = handleRelationsAndAccessAction(
    makeActionCtx(world, '792', '300', 'NON_AGGRESSION', {
      relations,
      currentRel: napRel,
      tick: 120,
    })
  );
  assert.equal(cancelNap?.relations?.[key].hasNonAggression, false);
  assert.equal(cancelNap?.relations?.[key].truceUntilTick, 120 + BROKEN_NAP_TRUCE_TICKS);

  // Trade blocked during active war
  const warWithGreece: ActiveWar = {
    id: 'w_tr_gr',
    name: 'Test War',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const blockedTrade = handlePactsAndTradeAction(
    makeActionCtx(world, '792', '300', 'TRADE', {
      wars: [warWithGreece],
    })
  );
  assert.equal(blockedTrade?.relations, undefined);
  assert.match(blockedTrade?.toast ?? '', /savaş halindeki/i);
});

test('Coalition at 100 AE respects regional reach, truces, allies, and vassals', () => {
  const world = initializeWorld2026('WW2_1934');
  const nations = {
    ...world.nations,
    '276': { ...world.nations['276'], aggressiveExpansion: 100 },
    '040': { ...world.nations['040'], vassalOf: '276' }, // Vassal defends Germany
  };
  const relations: Record<string, DiplomaticRelation> = {
    ...world.relations,
    [relationKey('276', '380')]: makeRel('276', '380', {
      isAllied: true,
      allianceType: 'DEFENSIVE',
      score: 75,
    }),
    [relationKey('276', '250')]: makeRel('276', '250', {
      truceUntilTick: 500, // France on truce cannot join coalition
    }),
  };

  const res = evaluateWorldCoalitionAt100AE({
    targetNationId: '276',
    nations,
    territories: world.territories,
    relations,
    wars: [],
    tick: 100,
    gameMode: 'WW2_1934',
    newsEvents: [],
    playerNationId: '276',
  });

  assert.equal(res.triggered, true, 'Regional coalition should trigger at 100 AE');
  const coalWar = res.wars.find((w) => w.isCoalitionWar);
  assert.ok(coalWar, 'Coalition war must be created');
  assert.ok(coalWar!.defenders.includes('040'), 'Target vassal must defend target');
  assert.ok(coalWar!.defenders.includes('380'), 'Target ally must defend target');
  assert.equal(coalWar!.attackers.includes('250'), false, 'Truce nation must not join coalition');
  assert.equal(coalWar!.attackers.includes('076'), false, 'Distant Brazil must not join regional European coalition');

  // Target defensive coalition preview lists ally & vassal
  const preview = computeTargetDefensiveCoalition({
    targetNationId: '276',
    attackerNationId: '616',
    nations,
    relations,
    territories: world.territories,
  });
  assert.ok(preview.some((e) => e.nation.id === '380' && e.reason === 'Savunma Paktı'));
  assert.ok(preview.some((e) => e.nation.id === '040' && e.reason === 'Vasal Devlet'));
});

test('Peace conference transfers territory, enforces truce, and applies 50% AE discount for defenders', () => {
  const world = initializeWorld2026('WW2_1934');
  // Austria (040) attacked Germany (276), Germany occupied all of Austria
  const territories = { ...world.territories };
  const austriaProvs = Object.values(territories)
    .filter((t) => t.ownerId === '040')
    .map((t) => t.id);
  assert.ok(austriaProvs.length >= 1);
  for (const pid of austriaProvs) {
    territories[pid] = {
      ...territories[pid],
      ownerId: '276',
      isOccupied: true,
      occupiedById: '276',
      occupiedFromId: '040',
    };
  }
  const defensiveWar: ActiveWar = {
    id: 'war_def_peace',
    name: 'Avusturya - Almanya Savaşı',
    attackerId: '040',
    defenderId: '276',
    attackers: ['040'],
    defenders: ['276'],
    startedTick: 10,
    attackerWarScore: -100,
    casualtiesAttacker: 10000,
    casualtiesDefender: 2000,
  };
  const demandedId = austriaProvs[0];
  const expectedDefAe = calculateProjectedPeaceAE({
    territories,
    demandedTerritoryIds: [demandedId],
    isFullAnnex: austriaProvs.length === 1,
    conquerorNation: { ...world.nations['276'], aggressiveExpansion: 0, unlockedTechs: [] },
    isDefensiveWar: true,
  });
  const expectedOffAe = calculateProjectedPeaceAE({
    territories,
    demandedTerritoryIds: [demandedId],
    isFullAnnex: austriaProvs.length === 1,
    conquerorNation: { ...world.nations['276'], aggressiveExpansion: 0, unlockedTechs: [] },
    isDefensiveWar: false,
  });
  assert.equal(
    expectedDefAe.adjustedGain,
    Number((expectedOffAe.rawGain * DEFENSIVE_PEACE_AE_FACTOR).toFixed(1))
  );

  const nations = {
    ...world.nations,
    '276': { ...world.nations['276'], aggressiveExpansion: 0, unlockedTechs: [] },
  };
  const peace = resolvePeaceConferenceDomain({
    request: {
      warId: defensiveWar.id,
      mode: 'PEACE_DEMANDS',
      demandedTerritoryIds: [demandedId],
    },
    playerNationId: '276',
    tick: 200,
    gameMode: 'WW2_1934',
    nations,
    territories,
    relations: world.relations,
    wars: [defensiveWar],
    newsEvents: [],
  });

  assert.equal(peace.territories?.[demandedId].ownerId, '276');
  assert.equal(peace.territories?.[demandedId].isOccupied, false);
  assert.equal(peace.wars?.length, 0, 'War must close after peace treaty');
  assert.equal(
    peace.nations?.['276'].aggressiveExpansion,
    expectedDefAe.projectedTotal,
    'Defender AE gain must match 50% defensive discount'
  );
  if (austriaProvs.length > 1) {
    assert.equal(
      peace.relations?.[relationKey('276', '040')].truceUntilTick,
      200 + PEACE_TRUCE_TICKS,
      'Peace treaty must establish standard 2-year truce'
    );
  }
});

test('Alliance capacity limits and 5-year pact expiration/auto-renewal rules work consistently', () => {
  const world = initializeWorld2026('WW2_1934');
  // Small minor Albania (008) has limited alliance quota; fill it and verify rejection
  const minor = world.nations['008'];
  const peer = world.nations['300'];
  const existingRel = makeRel('008', '380', {
    isAllied: true,
    allianceType: 'DEFENSIVE',
    allianceExpiresAtTick: 1000,
    score: 80,
  });
  const secondRel = makeRel('008', '688', {
    isAllied: true,
    allianceType: 'DEFENSIVE',
    allianceExpiresAtTick: 1000,
    score: 80,
  });
  const candidateRel = makeRel('008', '300', { score: 85 });
  const filledRelations = {
    [relationKey('008', '380')]: existingRel,
    [relationKey('008', '688')]: secondRel,
    [relationKey('008', '300')]: candidateRel,
  };
  const evalQuota = evaluatePactGeopoliticalAcceptance({
    pactKind: 'DEFENSIVE_PACT',
    actor: minor,
    peer,
    rel: candidateRel,
    nations: world.nations,
    territories: world.territories,
    relations: filledRelations,
    wars: [],
    gameMode: 'WW2_1934',
  });
  assert.equal(evalQuota.allowed, false, 'Minor at alliance cap must be blocked from adding more allies');
  assert.match(evalQuota.reason ?? '', /kontenjan/i);

  // Expiration test: cooled alliance (score 20) expires with 365-day cooling-off truce, while high-trust (score 85) auto-renews
  const expRelations: Record<string, DiplomaticRelation> = {
    [relationKey('792', '300')]: makeRel('792', '300', {
      isAllied: true,
      allianceType: 'DEFENSIVE',
      allianceExpiresAtTick: 1825,
      score: 20,
    }),
    [relationKey('826', '250')]: makeRel('826', '250', {
      isAllied: true,
      allianceType: 'DEFENSIVE',
      allianceExpiresAtTick: 1825,
      score: 85,
    }),
  };
  const expRes = evaluateDailyAllianceExpirations({
    nextTick: 1825,
    gameMode: 'WW2_1934',
    playerNationId: '792',
    nations: world.nations,
    territories: world.territories,
    relations: expRelations,
    wars: [],
  });
  assert.equal(expRes.changed, true);
  assert.equal(expRes.relations[relationKey('792', '300')].isAllied, false);
  assert.equal(expRes.relations[relationKey('792', '300')].truceUntilTick, 1825 + 365);
  assert.equal(expRes.relations[relationKey('826', '250')].isAllied, true);
  assert.equal(
    expRes.relations[relationKey('826', '250')].allianceExpiresAtTick,
    1825 + ALLIANCE_DURATION_TICKS
  );
});
