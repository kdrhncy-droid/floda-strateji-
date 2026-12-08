import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAiStrategicDecisionDomain,
  buildAiNegotiationPayload,
  detectMentionedThirdPartyNation,
  detectThirdPartyWarIntervention,
  generateAiBackchannelTalks,
} from './aiStrategicBrainEngine';
import {
  mkFaz3Nation,
  mkFaz3Territory,
} from '../../testHelpers/mockWorldFactories';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../../types/game';

const nations: Record<string, Nation> = {
  '792': mkFaz3Nation('792', {
    name: 'Türkiye',
    treasury: 1800,
    aggressiveExpansion: 10,
  }),
  '276': mkFaz3Nation('276', { name: 'Almanya', treasury: 2500 }),
  '643': mkFaz3Nation('643', { name: 'Rusya', treasury: 3200 }),
  '760': mkFaz3Nation('760', { name: 'Suriye', treasury: 500 }),
  '840': mkFaz3Nation('840', {
    name: 'Amerika Birleşik Devletleri',
    treasury: 6000,
  }),
};

const territories: Record<string, Territory> = {
  '792': mkFaz3Territory('792', { ownerId: '792', garrison: 14000 }),
  '276': mkFaz3Territory('276', { ownerId: '276', garrison: 18000 }),
  '643': mkFaz3Territory('643', { ownerId: '643', garrison: 26000 }),
  '760': mkFaz3Territory('760', { ownerId: '760', garrison: 4000 }),
  '840': mkFaz3Territory('840', { ownerId: '840', garrison: 42000 }),
};

const relations: Record<string, DiplomaticRelation> = {
  '276_792': {
    nationA: '276',
    nationB: '792',
    score: -25,
    isAllied: false,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasMilitaryAccess: false,
    hasEmbargo: false,
    truceUntilTick: 0,
  },
  '643_792': {
    nationA: '643',
    nationB: '792',
    score: 10,
    isAllied: false,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasMilitaryAccess: false,
    hasEmbargo: false,
    truceUntilTick: 0,
  },
  '792_840': {
    nationA: '792',
    nationB: '840',
    score: 20,
    isAllied: false,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasMilitaryAccess: false,
    hasEmbargo: false,
    truceUntilTick: 0,
  },
};

test('builds negotiation payload checking formable empire non-conflict between Turkey and Germany', () => {
  const talks = generateAiBackchannelTalks({
    tick: 30,
    gameMode: 'STANDARD_2026',
    playerNationId: '792',
    speakerNationId: '276',
    nations,
    territories,
    relations,
    wars: [],
  });
  assert.ok(talks.length > 0);

  const payload = buildAiNegotiationPayload({
    playerMessage:
      'Sen eski Alman İmparatorluğunu kurmana yardımcı olacağım, sen de bana Osmanlı için yardımcı ol.',
    interactionMode: 'DIRECT_DIPLOMACY',
    playerNationId: '792',
    speakerNationId: '276',
    recentChatHistory: [],
    recentBackchannelTalks: talks,
    tick: 30,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    relations,
    wars: [],
  });

  assert.ok(payload !== null);
  assert.ok(
    payload.playerNation.historicalEmpireGoal?.empireName.includes('Osmanlı')
  );
  assert.ok(Boolean(payload.speakerNation.historicalEmpireGoal?.empireName));
  assert.equal(
    payload.speakerNation.historicalEmpireGoal?.conflictsWithPlayerEmpireGoal,
    false
  );
});

test('signs imperial alliance purely by geopolitical interest even when relation score is negative', () => {
  const applied = applyAiStrategicDecisionDomain({
    playerNationId: '792',
    speakerNationId: '276',
    decision: {
      leaderReply:
        'Osmanlı ve Alman İmparatorluğu hedeflerimiz birbiriyle çakışmıyor. Çıkarlarımız ortak, paktı imzalıyorum!',
      logicalReasoning:
        'İlişki puanımız -25 olsa da toprak hedeflerimiz çakışmıyor ve karşılıklı imparatorluk paktı Almanya çıkarınadır.',
      decisionAction: 'SIGN_IMPERIAL_ALLIANCE',
    },
    tick: 20,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });

  const updatedRel = applied.relations['276_792'];
  assert.equal(updatedRel.isAllied, true);
  assert.equal(updatedRel.allianceType, 'OFFENSIVE');
  assert.equal(updatedRel.hasNonAggression, true);
  assert.ok(
    applied.appliedEffects.some((s: string) =>
      s.includes('İmparatorluk Paylaşım Paktı')
    )
  );
});

test('detects Russia third-party war intervention when Turkey invades Syria', () => {
  const syriaWar: ActiveWar = {
    id: 'war_tur_syr',
    name: 'Türkiye-Suriye Savaşı',
    attackerId: '792',
    defenderId: '760',
    attackers: ['792'],
    defenders: ['760'],
    startedTick: 25,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const notice = detectThirdPartyWarIntervention({
    playerNationId: '792',
    defenderNationId: '760',
    warId: syriaWar.id,
    tick: 25,
    nations,
    territories,
    relations,
    wars: [syriaWar],
  });

  assert.ok(notice !== null);
  assert.equal(notice.interveningNationId, '643');
  assert.equal(notice.defenderNationId, '760');
  assert.ok(notice.initialMessage.includes('Suriye'));
});

test('detects mentioned third-party nation (USA) and applies heavy sanctions when Russia leaks joint-attack plot', () => {
  const mentionedUsa = detectMentionedThirdPartyNation({
    playerMessage: 'Beraber Amerika’ya saldırma fikrine ne dersin?',
    playerNationId: '792',
    speakerNationId: '643',
    nations,
  });
  assert.equal(mentionedUsa?.id, '840');

  const applied = applyAiStrategicDecisionDomain({
    playerNationId: '792',
    speakerNationId: '643',
    decision: {
      leaderReply:
        'ABD ile doğrudan savaşmak Rusya için intihar olur. Bu tehlikeli planını Washington’a bildirdim!',
      logicalReasoning:
        'ABD askeri ve ekonomik olarak çok güçlü; Türkiye’nin teklifini Washington’a sızdırarak kendimizi güvenceye alıyoruz.',
      decisionAction: 'LEAK_PLOT_AND_SANCTION',
      targetNationId: '840',
    },
    tick: 30,
    gameMode: 'STANDARD_2026',
    nations,
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });

  assert.ok(Boolean(applied.sanctionLeakAlert));
  assert.equal(applied.sanctionLeakAlert?.sanctioningNationId, '840');
  assert.ok(applied.nations['792'].treasury < nations['792'].treasury);
  assert.ok(applied.relations['792_840'].score < relations['792_840'].score);
  assert.equal(applied.relations['792_840'].hasEmbargo, true);
});

test('computes war-driven commodity price shocks, Top-15 embargo rules, discounted oil deals, and province buying for gold', async () => {
  const {
    checkNationEmbargoCapability,
    computeLiveCommodityMarket,
  } = await import('../economy/liveCommodityMarketEngine');

  const oilTerritories: Record<string, Territory> = {
    ...territories,
    '364_cap': mkFaz3Territory('364_cap', {
      ownerId: '643',
      isCapital: true,
      resource: 'PETROL',
    }),
    '643_prov2': mkFaz3Territory('643_prov2', {
      name: 'Batum Sancağı',
      ownerId: '643',
      isCapital: false,
      resource: 'PETROL',
      baseGdp: 30,
    }),
  };

  const peaceQuotes = computeLiveCommodityMarket(oilTerritories, [], nations);
  assert.equal(peaceQuotes.PETROL.livePrice, 100);

  const russiaWar: ActiveWar = {
    id: 'war_oil_shock',
    name: 'Enerji Cephesi Savaşı',
    attackerId: '643',
    defenderId: '840',
    attackers: ['643'],
    defenders: ['840'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const warQuotes = computeLiveCommodityMarket(
    oilTerritories,
    [russiaWar],
    nations
  );
  assert.ok(
    warQuotes.PETROL.livePrice > peaceQuotes.PETROL.livePrice,
    'Oil price should surge when oil-producing nation is at war'
  );

  // Top-15 embargo check
  const mockRankings = Array.from({ length: 18 }, (_, idx) => ({
    nationId: `N_${idx + 1}`,
    rank: idx + 1,
    totalScore: 1000 - idx * 20,
    economyScore: 400,
    militaryScore: 400,
    territoryScore: 200,
    totalGdp: 100,
    totalArmy: 10000,
    territoryCount: 3,
    totalPopulation: 1000000,
  }));
  assert.equal(checkNationEmbargoCapability('N_2', mockRankings).allowed, true);
  assert.equal(
    checkNationEmbargoCapability('N_2', mockRankings).severityPct,
    100
  );
  assert.equal(
    checkNationEmbargoCapability('N_12', mockRankings).allowed,
    true
  );
  assert.equal(
    checkNationEmbargoCapability('N_16', mockRankings).allowed,
    false
  );

  // Discounted oil contract (100$ -> 55$)
  const discountApplied = applyAiStrategicDecisionDomain({
    playerNationId: '792',
    speakerNationId: '643',
    decision: {
      leaderReply: 'Petrolü size 55 dolar birim fiyattan satmayı kabul ediyoruz.',
      logicalReasoning: 'Uzun vadeli ihracat ve nakit akışı çıkarımıza.',
      decisionAction: 'SIGN_RESOURCE_DISCOUNT_DEAL',
      agreedResource: 'PETROL',
      agreedUnitPrice: 55,
    },
    tick: 40,
    gameMode: 'STANDARD_2026',
    nations,
    territories: oilTerritories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.ok(Boolean(discountApplied.resourceDiscountContract));
  assert.equal(discountApplied.resourceDiscountContract?.agreedUnitPrice, 55);

  // Province purchase for gold
  const provSaleApplied = applyAiStrategicDecisionDomain({
    playerNationId: '792',
    speakerNationId: '643',
    decision: {
      leaderReply: 'Batum Sancağını 900 Altın karşılığında size devrediyoruz.',
      logicalReasoning: 'Hazine nakit ihtiyacı.',
      decisionAction: 'SELL_PROVINCE_TO_PLAYER',
      transferredProvinceId: '643_prov2',
      transferredGoldAmount: 900,
    },
    tick: 42,
    gameMode: 'STANDARD_2026',
    nations,
    territories: oilTerritories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.equal(provSaleApplied.territories['643_prov2'].ownerId, '792');
  assert.equal(provSaleApplied.nations['792'].treasury, 1800 - 900);
  assert.equal(provSaleApplied.nations['643'].treasury, 3200 + 900);

  // Economic aid transfer from foreign power to player
  const aidApplied = applyAiStrategicDecisionDomain({
    playerNationId: '792',
    speakerNationId: '643',
    decision: {
      leaderReply:
        'Bölgesel işbirliğimiz karşılığında hazinenize 450 Altın ekonomik destek aktarıyoruz.',
      logicalReasoning: 'Stratejik müttefikimizin güçlenmesi çıkarımızadır.',
      decisionAction: 'SEND_ECONOMIC_AID_TO_PLAYER',
      economicAidGoldAmount: 450,
    },
    tick: 45,
    gameMode: 'STANDARD_2026',
    nations,
    territories: oilTerritories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.equal(aidApplied.nations['792'].treasury, 1800 + 450);
  assert.equal(aidApplied.nations['643'].treasury, 3200 - 450);
});


