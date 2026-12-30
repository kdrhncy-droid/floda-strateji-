import { RESOURCE_INFO } from '../../data/world2026Data';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  WorldNewsEvent,
  ResourceType,
  Territory,
} from '../../types/game';
import type {
  TradeConcession,
  TradeConcessionDirection,
} from '../../types/economy';
import { relationKey, isAtWar, isNationEmbargoed } from '../core/diplomacyHelpers';
import { cleanNationName } from '../../utils/formatters';
import {
  computeGlobalProductMarket,
  getAllTradeConcessions,
  type GlobalProductMarketEntry,
} from './globalProductMarket';

export {
  computeGlobalProductMarket,
  computeNavalBlockadeTradeReport,
  computeTradeCountryRankings,
  estimateConcessionDailyTransferGold,
  getAllTradeConcessions,
  type GlobalProductMarketEntry,
  type NavalBlockadeTradeReport,
  type ProductPieSlice,
  type ProductProducerShare,
  type TradeCountrySummary,
} from './globalProductMarket';

export const CONCESSION_DURATIONS = [5, 10] as const;
export type ConcessionDurationYears = (typeof CONCESSION_DURATIONS)[number];
export type ConcessionValuationTier = 'GENEROUS' | 'FAIR' | 'LOW';

export interface TradeConcessionEvaluation {
  direction: TradeConcessionDirection;
  resource: ResourceType;
  grantorNationId: string;
  holderNationId: string;
  durationYears: ConcessionDurationYears;
  dailyTransferGold: number;
  monthlyTransferGold: number;
  totalContractValue: number;
  fairUpfrontGold: number;
  offeredUpfrontGold: number;
  /** Positive = net financial profit for the player over the full contract duration */
  playerNetBalanceGold: number;
  playerUpfrontDelta: number;
  playerMonthlyDelta: number;
  valuationTier: ConcessionValuationTier;
  valuationLabel: 'Cömert' | 'Adil' | 'Düşük';
  acceptChancePct: number;
  willAccept: boolean;
  reason: string;
  blockedReason: string | null;
}

/** Evaluates a 5- or 10-year product concession offer (buying or selling) with valuation & acceptance odds. */
export function evaluateTradeConcessionOffer(input: {
  direction: TradeConcessionDirection;
  resource: ResourceType;
  playerNation: Nation;
  targetNation: Nation;
  durationYears: ConcessionDurationYears;
  offerMultiplier: number; // 0.75..1.35 around fairUpfrontGold
  market: GlobalProductMarketEntry[];
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  nations: Record<string, Nation>;
}): TradeConcessionEvaluation {
  const {
    direction,
    resource,
    playerNation,
    targetNation,
    durationYears,
    market,
    relations,
    wars,
    nations,
  } = input;

  const grantorNationId =
    direction === 'BUY_CONCESSION' ? targetNation.id : playerNation.id;
  const holderNationId =
    direction === 'BUY_CONCESSION' ? playerNation.id : targetNation.id;

  const resEntry = market.find((m) => m.resource === resource);
  const producerRow = resEntry?.producers.find((p) => p.nationId === grantorNationId);
  const dailyTransferGold = producerRow?.estimatedDailyTransferGold ?? 0;
  const monthlyTransferGold = Math.round(dailyTransferGold * 30);
  const totalDays = durationYears * 365;
  const totalContractValue = Math.round(dailyTransferGold * totalDays);

  // Discounted upfront present value: 5y = 44% of total value, 10y = 36% of total value
  const pvFactor = durationYears === 10 ? 0.36 : 0.44;
  const fairUpfrontGold = Math.max(
    125,
    Math.round((totalContractValue * pvFactor) / 25) * 25
  );
  const clampedMult = Math.max(0.75, Math.min(1.35, input.offerMultiplier || 1));
  const offeredUpfrontGold = Math.max(
    100,
    Math.round((fairUpfrontGold * clampedMult) / 25) * 25
  );

  // When BUYING, higher offer is generous to target; when SELLING, lower asking price is generous to buyer!
  const targetGenerosityRatio =
    direction === 'BUY_CONCESSION'
      ? offeredUpfrontGold / Math.max(1, fairUpfrontGold)
      : fairUpfrontGold / Math.max(1, offeredUpfrontGold);

  const valuationTier: ConcessionValuationTier =
    targetGenerosityRatio >= 1.1
      ? 'GENEROUS'
      : targetGenerosityRatio >= 0.94
      ? 'FAIR'
      : 'LOW';
  const valuationLabel: 'Cömert' | 'Adil' | 'Düşük' =
    valuationTier === 'GENEROUS'
      ? 'Cömert'
      : valuationTier === 'FAIR'
      ? 'Adil'
      : 'Düşük';

  const playerUpfrontDelta =
    direction === 'BUY_CONCESSION' ? -offeredUpfrontGold : offeredUpfrontGold;
  const playerMonthlyDelta =
    direction === 'BUY_CONCESSION' ? monthlyTransferGold : -monthlyTransferGold;
  const playerNetBalanceGold =
    direction === 'BUY_CONCESSION'
      ? totalContractValue - offeredUpfrontGold
      : offeredUpfrontGold - totalContractValue;

  const rel = relations[relationKey(playerNation.id, targetNation.id)];
  const relScore = rel?.score ?? 0;
  const existing = getAllTradeConcessions(nations).find(
    (c) => c.grantorNationId === grantorNationId && c.resource === resource
  );

  let blockedReason: string | null = null;
  if (playerNation.id === targetNation.id) {
    blockedReason = 'Kendi devletinizle imtiyaz anlaşması yapılamaz.';
  } else if (isAtWar(wars, playerNation.id, targetNation.id)) {
    blockedReason = 'Savaş halindeki bir devletle ticari imtiyaz imzalanamaz.';
  } else if (rel && (rel.hasEmbargo || isNationEmbargoed(rel, playerNation.id))) {
    blockedReason = 'Ambargo yürürlükteyken imtiyaz teklifi yapılamaz.';
  } else if (dailyTransferGold <= 0) {
    blockedReason =
      direction === 'BUY_CONCESSION'
        ? `${cleanNationName(targetNation.name)} bu ürünü üretmiyor.`
        : 'Devletiniz bu ürünü üretmediği için imtiyaz veremez.';
  } else if (existing) {
    blockedReason = 'Bu ürün için zaten aktif bir imtiyaz sözleşmesi yürürlükte.';
  } else if (direction === 'BUY_CONCESSION' && playerNation.treasury < offeredUpfrontGold) {
    blockedReason = `Yetersiz hazine (${offeredUpfrontGold.toLocaleString('tr-TR')} A gerekli).`;
  } else if (direction === 'SELL_CONCESSION' && targetNation.treasury < offeredUpfrontGold) {
    blockedReason = `${cleanNationName(targetNation.name)} hazinesi bu peşin bedeli karşılamıyor.`;
  }

  let rawScore = 52;
  rawScore += Math.round(relScore * 0.45);
  if (rel?.hasTradeAgreement) rawScore += 14;
  if (rel?.isAllied) rawScore += 16;
  rawScore += Math.round((targetGenerosityRatio - 1) * 140);
  if (durationYears === 10 && direction === 'BUY_CONCESSION') rawScore -= 6;

  const acceptChancePct = blockedReason
    ? 0
    : Math.max(5, Math.min(98, Math.round(rawScore)));
  const willAccept = !blockedReason && acceptChancePct >= 55;

  const reason = blockedReason
    ? blockedReason
    : willAccept
    ? `${cleanNationName(targetNation.name)} bu ${valuationLabel.toLowerCase()} teklifi kabul etmeye hazır.`
    : relScore < 0
    ? `İlişkiler soğuk (${Math.round(relScore)}). Teklifi daha cömert yapın veya ilişkileri geliştirin.`
    : 'Teklif tutarı karşı taraf için yeterince cazip değil; bedeli güncelleyin.';

  return {
    direction,
    resource,
    grantorNationId,
    holderNationId,
    durationYears,
    dailyTransferGold,
    monthlyTransferGold,
    totalContractValue,
    fairUpfrontGold,
    offeredUpfrontGold,
    playerNetBalanceGold,
    playerUpfrontDelta,
    playerMonthlyDelta,
    valuationTier,
    valuationLabel,
    acceptChancePct,
    willAccept,
    reason,
    blockedReason,
  };
}

/** Executes a 5- or 10-year trade concession offer and updates both nations + news feed. */
export function executeTradeConcessionOfferDomain(input: {
  direction: TradeConcessionDirection;
  resource: ResourceType;
  targetNationId: string;
  durationYears: ConcessionDurationYears;
  offerMultiplier: number;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  currentTick: number;
  dateStr: string;
}): {
  accepted: boolean;
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  newsEvents?: WorldNewsEvent[];
  toast: string;
  soundCue: 'treaty' | 'error';
} {
  const playerNation = input.nations[input.playerNationId];
  const targetNation = input.nations[input.targetNationId];
  if (!playerNation || !targetNation || targetNation.isEliminated) {
    return {
      accepted: false,
      toast: 'Hedef devlet bulunamadı.',
      soundCue: 'error',
    };
  }

  const market = computeGlobalProductMarket(input.territories, input.nations, input.wars);
  const evalRes = evaluateTradeConcessionOffer({
    direction: input.direction,
    resource: input.resource,
    playerNation,
    targetNation,
    durationYears: input.durationYears,
    offerMultiplier: input.offerMultiplier,
    market,
    relations: input.relations,
    wars: input.wars,
    nations: input.nations,
  });

  if (evalRes.blockedReason || !evalRes.willAccept) {
    return {
      accepted: false,
      toast: evalRes.reason,
      soundCue: 'error',
    };
  }

  const concession: TradeConcession = {
    id: `conc_${input.currentTick}_${evalRes.grantorNationId}_${evalRes.holderNationId}_${input.resource}`,
    resource: input.resource,
    grantorNationId: evalRes.grantorNationId,
    holderNationId: evalRes.holderNationId,
    durationYears: input.durationYears,
    startedTick: input.currentTick,
    expiresTick: input.currentTick + input.durationYears * 365,
    upfrontGold: evalRes.offeredUpfrontGold,
    dailyTransferGold: evalRes.dailyTransferGold,
  };

  const grantor = input.nations[evalRes.grantorNationId];
  const holder = input.nations[evalRes.holderNationId];
  const updatedGrantor: Nation = {
    ...grantor,
    treasury: grantor.treasury + evalRes.offeredUpfrontGold,
    tradeConcessions: [...(grantor.tradeConcessions || []), concession],
  };
  const updatedHolder: Nation = {
    ...holder,
    treasury: Math.max(0, holder.treasury - evalRes.offeredUpfrontGold),
  };

  const nextNations: Record<string, Nation> = {
    ...input.nations,
    [updatedGrantor.id]: updatedGrantor,
    [updatedHolder.id]: updatedHolder,
  };

  const relKey = relationKey(playerNation.id, targetNation.id);
  const curRel = input.relations[relKey];
  const relBonus = evalRes.valuationTier === 'GENEROUS' ? 10 : 5;
  const nextRelations: Record<string, DiplomaticRelation> = curRel
    ? {
        ...input.relations,
        [relKey]: {
          ...curRel,
          score: Math.min(100, (curRel.score || 0) + relBonus),
        },
      }
    : input.relations;

  const resName = RESOURCE_INFO[input.resource]?.name || input.resource;
  const targetClean = cleanNationName(targetNation.name);
  const playerClean = cleanNationName(playerNation.name);
  const toast =
    input.direction === 'BUY_CONCESSION'
      ? `${targetClean} ile ${input.durationYears} yıllık ${resName} imtiyazı imzalandı (-${evalRes.offeredUpfrontGold.toLocaleString('tr-TR')} A, +${evalRes.monthlyTransferGold.toLocaleString('tr-TR')} A/ay).`
      : `${targetClean} devletine ${input.durationYears} yıllık ${resName} imtiyazı verildi (+${evalRes.offeredUpfrontGold.toLocaleString('tr-TR')} A peşin, -${evalRes.monthlyTransferGold.toLocaleString('tr-TR')} A/ay).`;

  const newsItem: WorldNewsEvent = {
    id: `news_${concession.id}`,
    tick: input.currentTick,
    dateStr: input.dateStr,
    type: 'ECONOMY',
    title: `${input.durationYears} Yıllık ${resName} İmtiyazı`,
    description:
      input.direction === 'BUY_CONCESSION'
        ? `${playerClean}, ${targetClean} ile ${evalRes.offeredUpfrontGold.toLocaleString('tr-TR')} Altın peşin karşılığında ${input.durationYears} yıllık ${resName} imtiyaz sözleşmesi imzaladı.`
        : `${playerClean}, ${evalRes.offeredUpfrontGold.toLocaleString('tr-TR')} Altın peşin karşılığında ${resName} üretim gelirini ${input.durationYears} yıllığına ${targetClean} devletine devretti.`,
  };

  return {
    accepted: true,
    nations: nextNations,
    relations: nextRelations,
    newsEvents: [newsItem, ...input.newsEvents].slice(0, 60),
    toast,
    soundCue: 'treaty',
  };
}

/** Terminates an active trade concession early with a modest diplomatic penalty. */
export function cancelTradeConcessionDomain(input: {
  concessionId: string;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
}): {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  toast: string;
  soundCue: 'treaty' | 'error';
} {
  const all = getAllTradeConcessions(input.nations);
  const found = all.find(
    (c) =>
      c.id === input.concessionId &&
      (c.grantorNationId === input.playerNationId || c.holderNationId === input.playerNationId)
  );
  if (!found) {
    return { toast: 'Aktif imtiyaz sözleşmesi bulunamadı.', soundCue: 'error' };
  }

  const grantor = input.nations[found.grantorNationId];
  if (!grantor) {
    return { toast: 'İmtiyaz sahibi devlet bulunamadı.', soundCue: 'error' };
  }

  const peerId =
    found.grantorNationId === input.playerNationId
      ? found.holderNationId
      : found.grantorNationId;
  const peerName = cleanNationName(input.nations[peerId]?.name || peerId);
  const resName = RESOURCE_INFO[found.resource]?.name || found.resource;

  const nextGrantor: Nation = {
    ...grantor,
    tradeConcessions: (grantor.tradeConcessions || []).filter((c) => c.id !== found.id),
  };

  const relKey = relationKey(input.playerNationId, peerId);
  const curRel = input.relations[relKey];
  const nextRelations: Record<string, DiplomaticRelation> = curRel
    ? {
        ...input.relations,
        [relKey]: {
          ...curRel,
          score: Math.max(-100, (curRel.score || 0) - 12),
        },
      }
    : input.relations;

  return {
    nations: { ...input.nations, [nextGrantor.id]: nextGrantor },
    relations: nextRelations,
    toast: `${peerName} ile ${resName} imtiyaz sözleşmesi feshedildi (-12 İlişki).`,
    soundCue: 'treaty',
  };
}

/** Computes fraction (0..1) of a nation's coastal/shipyard ports currently under naval blockade. */
export function computeOwnedPortBlockadeRatio(
  ownedTerritories: Territory[],
  navalBlockadedSet: Set<string>
): number {
  if (navalBlockadedSet.size === 0 || ownedTerritories.length === 0) return 0;
  let coastal = 0;
  let blockaded = 0;
  for (let i = 0; i < ownedTerritories.length; i++) {
    const ot = ownedTerritories[i];
    if (ot && (ot.isCoastal || (ot.buildings?.shipyard || 0) > 0)) {
      coastal++;
      if (navalBlockadedSet.has(ot.id)) blockaded++;
    }
  }
  return coastal > 0 ? blockaded / coastal : 0;
}

/**
 * Computes daily concession revenue & outflow for a nation.
 * Suspends transfers when parties are at war and reduces maritime concession
 * inflow up to 50% when enemy naval fleets blockade ports.
 */
export function computeNationConcessionCashflow(
  nationId: string,
  nations: Record<string, Nation>,
  wars: ActiveWar[],
  blockadeRatio: number = 0
): { concessionIncome: number; concessionOutflow: number } {
  let concessionIncome = 0;
  let concessionOutflow = 0;
  const clampedBlockade = Math.max(0, Math.min(1, blockadeRatio || 0));
  const maritimeEfficiency = 1 - clampedBlockade * 0.5;

  for (const n of Object.values(nations)) {
    if (!n || n.isEliminated || !n.tradeConcessions?.length) continue;
    for (const c of n.tradeConcessions) {
      if (!c || c.dailyTransferGold <= 0) continue;
      if (c.grantorNationId !== nationId && c.holderNationId !== nationId) continue;
      const otherId = c.grantorNationId === nationId ? c.holderNationId : c.grantorNationId;
      const other = nations[otherId];
      if (!other || other.isEliminated) continue;
      if (isAtWar(wars, c.grantorNationId, c.holderNationId)) continue;

      if (c.holderNationId === nationId) {
        concessionIncome += Math.round(c.dailyTransferGold * maritimeEfficiency);
      } else if (c.grantorNationId === nationId) {
        concessionOutflow += Math.round(c.dailyTransferGold);
      }
    }
  }

  return { concessionIncome, concessionOutflow };
}

/** Daily tick cleanup: removes expired, eliminated, or war-broken concessions (zero-alloc fast path). */
export function pruneExpiredAndWarTradeConcessions(
  nations: Record<string, Nation>,
  wars: ActiveWar[],
  nextTick: number,
  playerNationId: string
): {
  changedNations: Array<{ nationId: string; nextConcessions: TradeConcession[] }>;
  playerToasts: string[];
} {
  const changedNations: Array<{ nationId: string; nextConcessions: TradeConcession[] }> = [];
  const playerToasts: string[] = [];

  for (const n of Object.values(nations)) {
    if (!n || !n.tradeConcessions || n.tradeConcessions.length === 0) continue;
    const kept: TradeConcession[] = [];
    let dirty = false;

    for (const c of n.tradeConcessions) {
      const holder = nations[c.holderNationId];
      const expired = nextTick >= c.expiresTick;
      const brokenByWar = isAtWar(wars, c.grantorNationId, c.holderNationId);
      const invalidParty = n.isEliminated || !holder || holder.isEliminated;

      if (expired || brokenByWar || invalidParty) {
        dirty = true;
        if (
          c.grantorNationId === playerNationId ||
          c.holderNationId === playerNationId
        ) {
          const peerId =
            c.grantorNationId === playerNationId ? c.holderNationId : c.grantorNationId;
          const peerName = cleanNationName(nations[peerId]?.name || peerId);
          const resName = RESOURCE_INFO[c.resource]?.name || c.resource;
          playerToasts.push(
            brokenByWar
              ? `Savaş nedeniyle ${peerName} ile ${resName} imtiyazı iptal edildi.`
              : `${peerName} ile ${c.durationYears} yıllık ${resName} imtiyaz sözleşmesi sona erdi.`
          );
        }
      } else {
        kept.push(c);
      }
    }

    if (dirty) {
      changedNations.push({ nationId: n.id, nextConcessions: kept });
    }
  }

  return { changedNations, playerToasts };
}
