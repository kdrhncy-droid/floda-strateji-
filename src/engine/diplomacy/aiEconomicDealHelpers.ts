import type {
  AiNegotiationResponsePayload,
  ResourceDiscountContract,
} from '../../types/aiDiplomacy';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  ResourceType,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { cleanNationName } from '../../utils/formatters';
import { prependNews } from '../actions/diplomacyActionHelpers';
import { getOrCreateRelation, relationKey } from '../core/diplomacyHelpers';
import {
  COMMODITY_BASE_CATALOG,
  computeLiveCommodityMarket,
  estimateProvinceFairGoldPrice,
} from '../economy/liveCommodityMarketEngine';

export function buildNationExportedResourcesSnapshot(
  nationId: string,
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  nations: Record<string, Nation>
): Array<{
  resource: string;
  label: string;
  liveMarketPrice: number;
  provinceCount: number;
}> {
  const quotes = computeLiveCommodityMarket(territories, wars, nations);
  const counts: Record<string, number> = {};
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === nationId && t.resource) {
      counts[t.resource] = (counts[t.resource] || 0) + 1;
    }
  }

  return Object.entries(counts)
    .map(([res, count]) => {
      const q = quotes[res as ResourceType];
      return {
        resource: res,
        label: q?.label || res,
        liveMarketPrice: q?.livePrice || 80,
        provinceCount: count,
      };
    })
    .sort((a, b) => b.provinceCount - a.provinceCount)
    .slice(0, 6);
}

export function applyResourceDiscountDealDecision(params: {
  decision: AiNegotiationResponsePayload;
  player: Nation;
  speaker: Nation;
  tick: number;
  gameMode: GameModeId;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  nations: Record<string, Nation>;
  newsEvents: WorldNewsEvent[];
}): {
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  appliedEffects: string[];
  toastMessage: string;
  soundCue: 'treaty' | 'click';
  resourceDiscountContract: ResourceDiscountContract;
} {
  const {
    decision,
    player,
    speaker,
    tick,
    gameMode,
    territories,
    relations,
    wars,
    nations,
    newsEvents,
  } = params;

  const cleanPlayer = cleanNationName(player.name);
  const cleanSpeaker = cleanNationName(speaker.name);
  const quotes = computeLiveCommodityMarket(territories, wars, nations);

  // Pick agreed resource or speaker's top produced strategic resource
  const rawRes = (decision.agreedResource || '').toUpperCase() as ResourceType;
  const speakerExports = buildNationExportedResourcesSnapshot(
    speaker.id,
    territories,
    wars,
    nations
  );
  const fallbackRes =
    (speakerExports[0]?.resource as ResourceType | undefined) || 'PETROL';
  const targetResource: ResourceType =
    COMMODITY_BASE_CATALOG[rawRes] ? rawRes : fallbackRes;

  const quote = quotes[targetResource] || quotes.PETROL;
  const marketPrice = quote.livePrice;
  const agreedUnitPrice = Math.max(
    20,
    Math.min(
      Math.round(marketPrice * 0.9),
      decision.agreedUnitPrice && decision.agreedUnitPrice > 0
        ? decision.agreedUnitPrice
        : Math.round(marketPrice * 0.6)
    )
  );
  const discountPct = Math.max(
    10,
    Math.round(((marketPrice - agreedUnitPrice) / marketPrice) * 100)
  );

  const rKey = relationKey(player.id, speaker.id);
  const curRel = getOrCreateRelation(relations, player.id, speaker.id);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: {
      ...curRel,
      hasTradeAgreement: true,
      hasEmbargo: false,
      score: Math.min(200, curRel.score + 18),
    },
  };

  const contract: ResourceDiscountContract = {
    id: `deal_${speaker.id}_${targetResource}_${tick}`,
    supplierNationId: speaker.id,
    supplierNationName: cleanSpeaker,
    buyerNationId: player.id,
    resource: targetResource,
    resourceLabel: quote.label,
    baseMarketPrice: marketPrice,
    agreedUnitPrice,
    discountPct,
    createdTick: tick,
  };

  const appliedEffects = [
    `${cleanSpeaker} ile İndirimli ${quote.label} Tedarik Antlaşması imzalandı!`,
    `Küresel Piyasa: ${marketPrice}$ → Anlaşmalı Birim Fiyat: ${agreedUnitPrice}$ (-%${discountPct} İndirim)`,
    'İkili Serbest Ticaret açıldı ve günlük ithalat giderleriniz düştü (+18 İlişki)',
  ];

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${cleanPlayer} ve ${cleanSpeaker} Arasında İndirimli ${quote.label} Antlaşması`,
    `${cleanPlayer}, ${cleanSpeaker} yönetimiyle piyasa fiyatı ${marketPrice}$ olan ${quote.label} kaynağını birim başına ${agreedUnitPrice}$ üzerinden tedarik etmek için özel enerji/emtia paktı imzaladı.`,
    'PEACE'
  );

  return {
    relations: nextRelations,
    newsEvents: nextNews,
    appliedEffects,
    toastMessage: `${cleanSpeaker} ile ${agreedUnitPrice}$ birim fiyattan (-%${discountPct}) ${quote.label} anlaşması imzalandı!`,
    soundCue: 'treaty',
    resourceDiscountContract: contract,
  };
}

export function applyProvinceTransferDecision(params: {
  mode: 'SELL_TO_PLAYER' | 'BUY_FROM_PLAYER';
  decision: AiNegotiationResponsePayload;
  player: Nation;
  speaker: Nation;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
}): {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  appliedEffects: string[];
  toastMessage: string;
  soundCue: 'treaty' | 'click';
} {
  const {
    mode,
    decision,
    player,
    speaker,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    newsEvents,
  } = params;

  const cleanPlayer = cleanNationName(player.name);
  const cleanSpeaker = cleanNationName(speaker.name);
  const seller = mode === 'SELL_TO_PLAYER' ? speaker : player;
  const buyer = mode === 'SELL_TO_PLAYER' ? player : speaker;

  const sellerCapitalId = seller.capitalTerritoryId;
  const sellerCandidates = Object.values(territories).filter(
    (t) =>
      t &&
      t.ownerId === seller.id &&
      t.id !== sellerCapitalId &&
      !t.isCapital &&
      !t.isOccupied
  );

  const targetProv =
    sellerCandidates.find((t) => t.id === decision.transferredProvinceId) ||
    sellerCandidates.find(
      (t) =>
        decision.transferredProvinceId &&
        t.name
          .toLocaleLowerCase('tr-TR')
          .includes(decision.transferredProvinceId.toLocaleLowerCase('tr-TR'))
    ) ||
    sellerCandidates[0];

  if (!targetProv) {
    return {
      nations,
      territories,
      relations,
      newsEvents,
      appliedEffects: [
        `${cleanNationName(seller.name)} başkent dışındaki devredilebilir bir eyalete sahip olmadığı için satış gerçekleşmedi.`,
      ],
      toastMessage: 'Devredilebilir başkent dışı eyalet bulunamadı.',
      soundCue: 'click',
    };
  }

  const fairGold = estimateProvinceFairGoldPrice(targetProv);
  const agreedGold = Math.max(
    300,
    decision.transferredGoldAmount && decision.transferredGoldAmount > 0
      ? decision.transferredGoldAmount
      : fairGold
  );

  const buyerTreasury = buyer.treasury || 0;
  if (buyerTreasury < agreedGold) {
    return {
      nations,
      territories,
      relations,
      newsEvents,
      appliedEffects: [
        `${cleanNationName(buyer.name)} hazinesi (${Math.round(buyerTreasury)} Altın), eyalet bedeli olan ${agreedGold} Altın için yetersiz kaldı!`,
      ],
      toastMessage: `Eyalet devri için hazinede en az ${agreedGold} Altın bulunmalıdır!`,
      soundCue: 'click',
    };
  }

  const nextNations: Record<string, Nation> = {
    ...nations,
    [buyer.id]: {
      ...buyer,
      treasury: Math.max(0, buyerTreasury - agreedGold),
    },
    [seller.id]: {
      ...seller,
      treasury: (seller.treasury || 0) + agreedGold,
    },
  };

  const nextTerritories: Record<string, Territory> = {
    ...territories,
    [targetProv.id]: {
      ...targetProv,
      ownerId: buyer.id,
      isOccupied: false,
      occupiedById: undefined,
    },
  };

  const rKey = relationKey(player.id, speaker.id);
  const curRel = getOrCreateRelation(relations, player.id, speaker.id);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: {
      ...curRel,
      score: Math.min(200, curRel.score + 15),
    },
  };

  const appliedEffects =
    mode === 'SELL_TO_PLAYER'
      ? [
          `${targetProv.name} eyaleti ${agreedGold.toLocaleString('tr-TR')} Altın karşılığında ${cleanSpeaker} devletinden SATIN ALINDI!`,
          `${targetProv.name} doğrudan ${cleanPlayer} topraklarına katıldı (-${agreedGold.toLocaleString('tr-TR')} Altın)`,
        ]
      : [
          `${targetProv.name} eyaleti ${agreedGold.toLocaleString('tr-TR')} Altın karşılığında ${cleanSpeaker} devletine SATILDI!`,
          `Hazineye +${agreedGold.toLocaleString('tr-TR')} Altın nakit girişi sağlandı`,
        ];

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `Tarihî Toprak Satışı: ${targetProv.name} El Değiştirdi!`,
    `${cleanNationName(seller.name)}, ${targetProv.name} eyaletini ${agreedGold.toLocaleString('tr-TR')} Altın bedelle ${cleanNationName(buyer.name)} yönetimine devretti.`,
    'PEACE'
  );

  return {
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    newsEvents: nextNews,
    appliedEffects,
    toastMessage:
      mode === 'SELL_TO_PLAYER'
        ? `${targetProv.name} eyaleti ${agreedGold.toLocaleString('tr-TR')} Altın karşılığında satın alındı!`
        : `${targetProv.name} eyaleti ${agreedGold.toLocaleString('tr-TR')} Altın karşılığında ${cleanSpeaker} devletine satıldı!`,
    soundCue: 'treaty',
  };
}

export function applyEconomicAidDecision(params: {
  mode: 'SEND_TO_PLAYER' | 'RECEIVE_FROM_PLAYER';
  decision: AiNegotiationResponsePayload;
  player: Nation;
  speaker: Nation;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
}): {
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  appliedEffects: string[];
  toastMessage: string;
  soundCue: 'treaty' | 'click';
} {
  const {
    mode,
    decision,
    player,
    speaker,
    tick,
    gameMode,
    nations,
    relations,
    newsEvents,
  } = params;

  const cleanSpeaker = cleanNationName(speaker.name);
  const donor = mode === 'SEND_TO_PLAYER' ? speaker : player;
  const recipient = mode === 'SEND_TO_PLAYER' ? player : speaker;

  const donorTreasury = donor.treasury || 0;
  const requestedGold =
    decision.economicAidGoldAmount && decision.economicAidGoldAmount > 0
      ? decision.economicAidGoldAmount
      : Math.max(200, Math.min(2000, Math.round(donorTreasury * 0.22)));

  const transferGold = Math.max(
    100,
    Math.min(Math.round(donorTreasury * 0.65), requestedGold)
  );

  if (donorTreasury < 150 || transferGold <= 0) {
    return {
      nations,
      relations,
      newsEvents,
      appliedEffects: [
        `${cleanNationName(donor.name)} hazinesi (${Math.round(donorTreasury)} Altın) ekonomik destek transferi için yetersiz kaldı.`,
      ],
      toastMessage: 'Hazine bakiyesi ekonomik destek için yetersiz.',
      soundCue: 'click',
    };
  }

  const nextNations: Record<string, Nation> = {
    ...nations,
    [donor.id]: {
      ...donor,
      treasury: Math.max(0, donorTreasury - transferGold),
    },
    [recipient.id]: {
      ...recipient,
      treasury: (recipient.treasury || 0) + transferGold,
    },
  };

  const rKey = relationKey(player.id, speaker.id);
  const curRel = getOrCreateRelation(relations, player.id, speaker.id);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: {
      ...curRel,
      hasTradeAgreement: true,
      score: Math.min(200, curRel.score + 20),
    },
  };

  const appliedEffects =
    mode === 'SEND_TO_PLAYER'
      ? [
          `${cleanSpeaker} hazinenize +${transferGold.toLocaleString('tr-TR')} Altın Ekonomik Destek gönderdi!`,
          'Karşılıklı stratejik taahhüt ve ticaret bağı güçlendi (+20 İlişki)',
        ]
      : [
          `${cleanSpeaker} devletine ${transferGold.toLocaleString('tr-TR')} Altın Ekonomik Destek gönderildi (-${transferGold.toLocaleString('tr-TR')} Altın)`,
          `${cleanSpeaker} ile stratejik nüfuz ve ittifak zemini güçlendi (+20 İlişki)`,
        ];

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${cleanNationName(donor.name)} → ${cleanNationName(recipient.name)} Ekonomik Destek Paketi`,
    `${cleanNationName(donor.name)}, yapılan diplomatik müzakereler sonucunda ${cleanNationName(recipient.name)} hazinesine ${transferGold.toLocaleString('tr-TR')} Altın mali destek sağladı.`,
    'PEACE'
  );

  return {
    nations: nextNations,
    relations: nextRelations,
    newsEvents: nextNews,
    appliedEffects,
    toastMessage:
      mode === 'SEND_TO_PLAYER'
        ? `${cleanSpeaker} hazinenize +${transferGold.toLocaleString('tr-TR')} Altın ekonomik destek gönderdi!`
        : `${cleanSpeaker} yönetimine ${transferGold.toLocaleString('tr-TR')} Altın ekonomik destek sağlandı!`,
    soundCue: 'treaty',
  };
}

