import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  BROKEN_NAP_TRUCE_TICKS,
  EXPIRED_ALLIANCE_TRUCE_TICKS,
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
  evaluateDailyAllianceExpirations,
  evaluatePactGeopoliticalAcceptance,
} from './diplomaticRealismEngine';
import { executeDiplomaticActionDomain } from './diplomacyAndWarActions';
import { getOrCreateRelation, relationKey } from './core/diplomacyHelpers';
import { DiplomaticRelation, Nation, Territory } from '../types/game';

function mkTestProvince(
  id: string,
  ownerId: string,
  centroid: [number, number],
  isCoastal = false,
  neighbors: string[] = []
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    garrison: 2000,
    population: 120,
    baseGdp: 50,
    resource: 'GRAIN',
    terrain: 'OVA',
    isCoastal,
    isCapital: true,
    unrest: 5,
    buildings: {
      tradeHub: 0,
      fortress: 0,
      supplyDepot: 0,
    },
    centroid,
    neighbors,
  } as unknown as Territory;
}

function mkTestNation(
  id: string,
  ideology: Nation['ideology'] = 'DEMOCRACY',
  extra: Partial<Nation> = {}
): Nation {
  return {
    id,
    name: `Devlet_${id}`,
    color: '#caa15a',
    treasury: 3000,
    manpower: 10000,
    stability: 75,
    aggressiveExpansion: 0,
    warExhaustion: 0,
    diplomacyPoints: 100,
    ideology,
    unlockedTechs: [],
    isEliminated: false,
    capitalTerritoryId: `${id}_1`,
    ...extra,
  } as unknown as Nation;
}

test('v1.5.0: Day-0 scenario diplomacy normalizes all nations within alliance/trade quotas and sets 5-year timers', () => {
  for (const mode of ['EMPIRES_1440', 'WW2_1934', 'STANDARD_2026'] as const) {
    const world = initializeWorld2026(mode);
    for (const nation of Object.values(world.nations)) {
      if (!nation || nation.isEliminated) continue;
      const quotas = computeNationDiplomaticQuotas(nation, world.territories);
      const counts = countActiveDiplomaticPacts(
        nation.id,
        world.nations,
        world.relations
      );
      assert.ok(
        counts.activeAlliances <= quotas.maxAlliances,
        `${mode} nation ${nation.id} (${nation.name}) exceeded alliance quota: ${counts.activeAlliances} > ${quotas.maxAlliances}`
      );
      assert.ok(
        counts.activeTradePacts <= quotas.maxTradePacts,
        `${mode} nation ${nation.id} (${nation.name}) exceeded trade quota: ${counts.activeTradePacts} > ${quotas.maxTradePacts}`
      );
    }

    for (const rel of Object.values(world.relations)) {
      if (rel.isAllied || rel.allianceType) {
        assert.equal(
          rel.allianceExpiresAtTick,
          ALLIANCE_DURATION_TICKS,
          `${mode} starting alliance ${rel.nationA}-${rel.nationB} must have 5-year (1825-day) expiration`
        );
      }
    }
  }
});

test('v1.5.0: Alliance & trade quotas scale by power tier and expand further via Legacies or Techs', () => {
  const territories: Record<string, Territory> = {
    A_1: mkTestProvince('A_1', 'A', [29, 41], true, ['B_1', 'C_1']),
    B_1: mkTestProvince('B_1', 'B', [30, 41], true, ['A_1']),
    C_1: mkTestProvince('C_1', 'C', [28, 41], true, ['A_1']),
  };
  const nations: Record<string, Nation> = {
    A: mkTestNation('A', 'DEMOCRACY'),
    B: mkTestNation('B', 'DEMOCRACY'),
    C: mkTestNation('C', 'DEMOCRACY'),
  };

  // v1.7.13: temel ittifak hakkı 1-2. Küçük devlet 1, bölgesel güç 2.
  const baseQuotaA = computeNationDiplomaticQuotas(nations.A, territories);
  assert.equal(baseQuotaA.maxAlliances, 1);
  assert.equal(baseQuotaA.maxNonAggression, 2);
  assert.equal(baseQuotaA.maxTradePacts, 3);

  const bigTerrs: Record<string, Territory> = { ...territories };
  for (let i = 2; i <= 25; i++) {
    bigTerrs[`A_${i}`] = mkTestProvince(`A_${i}`, 'A', [29 + i * 0.1, 41]);
  }
  const bigQuotaA = computeNationDiplomaticQuotas(nations.A, bigTerrs);
  assert.equal(
    bigQuotaA.maxAlliances,
    1,
    'A 25-province regional power keeps the base maxAlliances = 1; capacity must be earned'
  );

  // Diplomatik Kapasite avantajı: her kademe +1 ittifak ve +1 saldırmazlık
  const capacityQuota = computeNationDiplomaticQuotas(
    { ...nations.A, techAdvantages: { DIPLOMATIC_CAPACITY: 3 } },
    territories
  );
  assert.equal(
    capacityQuota.maxAlliances,
    baseQuotaA.maxAlliances + 3,
    'Diplomatik Kapasite 3. kademe +3 ittifak hakkı vermeli'
  );
  assert.equal(
    capacityQuota.maxNonAggression,
    baseQuotaA.maxNonAggression + 3,
    'Diplomatik Kapasite 3. kademe +3 saldırmazlık hakkı vermeli'
  );

  // Miras + idari teknoloji de kapasiteyi büyütür ama sert tavan 8'dir
  const techAndLegacyQuota = computeNationDiplomaticQuotas(
    {
      ...nations.A,
      unlockedTechs: ['adm_4', 'adm_8', 'adm_10'],
      civilizationLegacies: { DIPLOMATIC_CORPS: 4, ALLIANCE_HEGEMONY: 5 },
      techAdvantages: { DIPLOMATIC_CAPACITY: 3 },
    },
    bigTerrs
  );
  assert.ok(
    techAndLegacyQuota.maxAlliances > bigQuotaA.maxAlliances,
    `Legacies + Techs must expand maxAlliances (got ${techAndLegacyQuota.maxAlliances})`
  );
  assert.ok(
    techAndLegacyQuota.maxAlliances <= 8,
    `Alliance quota must stay capped at 8 (got ${techAndLegacyQuota.maxAlliances})`
  );

  const relAB: DiplomaticRelation = {
    nationA: 'A',
    nationB: 'B',
    score: 50,
    isAllied: false,
    allianceType: null,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasEmbargo: false,
    hasMilitaryAccess: false,
    truceUntilTick: 0,
  };
  const relAC: DiplomaticRelation = {
    ...relAB,
    nationB: 'C',
  };

  // Sign first alliance A-B -> succeeds with 5-year expiry
  const firstPatch = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'A',
    totalPlayerGarrison: 2000,
    tick: 10,
    gameMode: 'WW2_1934',
    nations,
    territories,
    relations: { [relationKey('A', 'B')]: relAB, [relationKey('A', 'C')]: relAC },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  const activeRels = firstPatch.relations!;
  assert.equal(activeRels[relationKey('A', 'B')].isAllied, true);
  assert.equal(
    activeRels[relationKey('A', 'B')].allianceExpiresAtTick,
    10 + ALLIANCE_DURATION_TICKS
  );

  // Attempting second alliance A-C as 1-province state -> blocked by quota!
  const blockedSecond = executeDiplomaticActionDomain({
    targetNationId: 'C',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'A',
    totalPlayerGarrison: 2000,
    tick: 11,
    gameMode: 'WW2_1934',
    nations: firstPatch.nations || nations,
    territories,
    relations: activeRels,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(blockedSecond.relations, undefined);
  assert.match(blockedSecond.toast || '', /kontenjan/i);

  // Unlocking DIPLOMATIC_CORPS tier 2 expands A's quota to 2 -> A-C now succeeds!
  const upgradedNations = {
    ...(firstPatch.nations || nations),
    A: {
      ...(firstPatch.nations?.A || nations.A),
      civilizationLegacies: { DIPLOMATIC_CORPS: 2 },
    },
  };
  const allowedSecond = executeDiplomaticActionDomain({
    targetNationId: 'C',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'A',
    totalPlayerGarrison: 2000,
    tick: 12,
    gameMode: 'WW2_1934',
    nations: upgradedNations,
    territories,
    relations: activeRels,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(allowedSecond.relations?.[relationKey('A', 'C')]?.isAllied, true);
});

test('v1.5.0: Intercontinental distance and harsh ideological opposition block unrealistic alliances unless united by a common war', () => {
  const territories: Record<string, Territory> = {
    EUR_1: mkTestProvince('EUR_1', 'EUR', [13, 52], false, ['SOC_1']),
    SOC_1: mkTestProvince('SOC_1', 'SOC', [37, 55], false, ['EUR_1']),
    SAM_1: mkTestProvince('SAM_1', 'SAM', [-68, -16], false, []), // Landlocked South America (>90° away)
  };
  const nations: Record<string, Nation> = {
    EUR: mkTestNation('EUR', 'AUTHORITARIAN'),
    SOC: mkTestNation('SOC', 'SOCIALIST'),
    SAM: mkTestNation('SAM', 'AUTHORITARIAN'),
  };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('EUR', 'SAM')]: {
      nationA: 'EUR',
      nationB: 'SAM',
      score: 80,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
    [relationKey('EUR', 'SOC')]: {
      nationA: 'EUR',
      nationB: 'SOC',
      score: 30,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  // 1. Intercontinental minor/landlocked alliance is hard-blocked even at +80 relation
  const intercontinentalEval = evaluatePactGeopoliticalAcceptance({
    pactKind: 'DEFENSIVE_PACT',
    actor: nations.EUR,
    peer: nations.SAM,
    rel: getOrCreateRelation(relations, 'EUR', 'SAM'),
    nations,
    territories,
    relations,
    wars: [],
    gameMode: 'WW2_1934',
  });
  assert.equal(intercontinentalEval.allowed, false);
  assert.equal(intercontinentalEval.proximity.tier, 'INTERCONTINENTAL');

  // 2. Neighboring Authoritarian vs Socialist at +30 score fails due to -28 ideological clash (+30 + 12 - 28 = +14 < +25)
  const ideoBlocked = evaluatePactGeopoliticalAcceptance({
    pactKind: 'DEFENSIVE_PACT',
    actor: nations.EUR,
    peer: nations.SOC,
    rel: getOrCreateRelation(relations, 'EUR', 'SOC'),
    nations,
    territories,
    relations,
    wars: [],
    gameMode: 'WW2_1934',
  });
  assert.equal(ideoBlocked.allowed, false);
  assert.equal(ideoBlocked.ideology.delta, -28);

  // 3. Fighting a common war enemy grants +30 shared-front bonus, allowing pragmatic wartime coalition
  const commonEnemyWar = [
    {
      id: 'w1',
      name: 'Ortak Cephe',
      attackerId: 'ENEMY',
      defenderId: 'EUR',
      attackers: ['ENEMY'],
      defenders: ['EUR', 'SOC'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];
  const wartimeAllowed = evaluatePactGeopoliticalAcceptance({
    pactKind: 'DEFENSIVE_PACT',
    actor: nations.EUR,
    peer: nations.SOC,
    rel: getOrCreateRelation(relations, 'EUR', 'SOC'),
    nations,
    territories,
    relations,
    wars: commonEnemyWar,
    gameMode: 'WW2_1934',
  });
  assert.equal(wartimeAllowed.allowed, true);
});

test('v1.5.0: 5-year alliances renew at high trust, expire into 1y truce when cooled, and enforce broken-pact truces', () => {
  const nations: Record<string, Nation> = {
    A: mkTestNation('A', 'DEMOCRACY', { unlockedTechs: ['adm_4'] }),
    B: mkTestNation('B', 'DEMOCRACY'),
    C: mkTestNation('C', 'DEMOCRACY'),
  };
  const territories: Record<string, Territory> = {
    A_1: mkTestProvince('A_1', 'A', [29, 41], true, ['B_1', 'C_1']),
    A_2: mkTestProvince('A_2', 'A', [29.5, 41], true, ['A_1']),
    A_3: mkTestProvince('A_3', 'A', [30, 41], true, ['A_2']),
    A_4: mkTestProvince('A_4', 'A', [30.5, 41], true, ['A_3']),
    A_5: mkTestProvince('A_5', 'A', [31, 41], true, ['A_4']),
    B_1: mkTestProvince('B_1', 'B', [28, 41], true, ['A_1']),
    C_1: mkTestProvince('C_1', 'C', [27, 41], true, ['A_1']),
  };

  const relABKey = relationKey('A', 'B');
  const relACKey = relationKey('A', 'C');
  const relations: Record<string, DiplomaticRelation> = {
    [relABKey]: {
      nationA: 'A',
      nationB: 'B',
      score: 65, // High trust -> auto-renews at tick 1825
      isAllied: true,
      allianceType: 'DEFENSIVE',
      allianceExpiresAtTick: 1825,
      hasNonAggression: true,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: true,
      truceUntilTick: 0,
    },
    [relACKey]: {
      nationA: 'A',
      nationB: 'C',
      score: 20, // Cooled -> expires into 1-year truce at tick 1825
      isAllied: true,
      allianceType: 'DEFENSIVE',
      allianceExpiresAtTick: 1825,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: true,
      truceUntilTick: 0,
    },
  };

  const expRes = evaluateDailyAllianceExpirations({
    nextTick: 1825,
    gameMode: 'WW2_1934',
    playerNationId: 'A',
    nations,
    territories,
    relations,
    wars: [],
  });
  assert.equal(expRes.changed, true);
  assert.equal(expRes.relations[relABKey].isAllied, true);
  assert.equal(
    expRes.relations[relABKey].allianceExpiresAtTick,
    1825 + ALLIANCE_DURATION_TICKS
  );
  assert.equal(expRes.relations[relACKey].isAllied, false);
  assert.equal(
    expRes.relations[relACKey].truceUntilTick,
    1825 + EXPIRED_ALLIANCE_TRUCE_TICKS
  );

  // Manual RENEW_ALLIANCE extends timer by +1825 days from current tick
  const renewPatch = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'RENEW_ALLIANCE',
    playerNationId: 'A',
    totalPlayerGarrison: 10000,
    tick: 2000,
    gameMode: 'WW2_1934',
    nations,
    territories,
    relations: expRes.relations,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(
    renewPatch.relations?.[relABKey]?.allianceExpiresAtTick,
    2000 + ALLIANCE_DURATION_TICKS
  );

  // Unilaterally breaking Defensive Pact imposes 180-day truce; cancelling NAP imposes 90-day truce
  const breakAlliancePatch = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'A',
    totalPlayerGarrison: 10000,
    tick: 2010,
    gameMode: 'WW2_1934',
    nations,
    territories,
    relations: renewPatch.relations!,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(breakAlliancePatch.relations?.[relABKey]?.isAllied, false);
  assert.equal(
    breakAlliancePatch.relations?.[relABKey]?.truceUntilTick,
    2010 + BROKEN_ALLIANCE_TRUCE_TICKS
  );

  const breakNapPatch = executeDiplomaticActionDomain({
    targetNationId: 'B',
    action: 'NON_AGGRESSION',
    playerNationId: 'A',
    totalPlayerGarrison: 10000,
    tick: 2250,
    gameMode: 'WW2_1934',
    nations,
    territories,
    relations: breakAlliancePatch.relations!,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(breakNapPatch.relations?.[relABKey]?.hasNonAggression, false);
  assert.equal(
    breakNapPatch.relations?.[relABKey]?.truceUntilTick,
    2250 + BROKEN_NAP_TRUCE_TICKS
  );
});
