import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  ResourceType,
  Territory,
} from '../../types/game';
import {
  AiTradableProvinceInfo,
  ResourceDiscountContract,
} from '../../types/aiDiplomacy';
import {
  computeWorldPowerRankings,
  NationPowerRankingEntry,
} from '../worldRankings';

export const TOP_EMBARGO_RANK_LIMIT = 15;

export interface CommodityMarketQuote {
  resource: ResourceType;
  label: string;
  category: 'ENERJI' | 'GIDA' | 'SANAYI_MADEN' | 'TEKNOLOJI_FINANS';
  basePrice: number;
  livePrice: number;
  changePct: number;
  totalProducingProvinces: number;
  warZoneProvinces: number;
  warAffectedNations: string[];
  warShockReason: string;
}

export interface NationCommodityLineItem {
  resource: ResourceType;
  label: string;
  producedUnits: number;
  consumedUnits: number;
  netUnits: number; // + surplus (export), - deficit (import)
  liveMarketPrice: number;
  effectiveImportPrice: number;
  activeDiscountSupplier?: string;
  dailyExportIncome: number;
  dailyImportCost: number;
  dailyDiscountSavings: number;
}

export interface ActiveEmbargoImpactEntry {
  embargoingNationId: string;
  embargoingNationName: string;
  embargoingRank: number;
  tierLabel: string;
  severityPct: number; // 45% to 100%
  importSurchargePct: number;
  dailyTradeDrainGold: number;
}

export interface NationCommodityMarketSummary {
  quotes: Record<ResourceType, CommodityMarketQuote>;
  lineItems: NationCommodityLineItem[];
  totalDailyExportRevenue: number;
  totalDailyImportCost: number;
  totalDailyDiscountSavings: number;
  embargoBlackMarketSurchargeGold: number;
  netDailyCommodityBalance: number;
  activeEmbargoesOnNation: ActiveEmbargoImpactEntry[];
  hasStrategicFuelShortage: boolean;
  hasStrategicFoodShortage: boolean;
}

export const COMMODITY_BASE_CATALOG: Record<
  ResourceType,
  {
    label: string;
    basePrice: number;
    category: 'ENERJI' | 'GIDA' | 'SANAYI_MADEN' | 'TEKNOLOJI_FINANS';
    isCoreStrategic: boolean;
  }
> = {
  PETROL: {
    label: 'Ham Petrol',
    basePrice: 100,
    category: 'ENERJI',
    isCoreStrategic: true,
  },
  DOGALGAZ: {
    label: 'Doğalgaz',
    basePrice: 85,
    category: 'ENERJI',
    isCoreStrategic: true,
  },
  DEMIR_CELIK: {
    label: 'Demir & Çelik',
    basePrice: 80,
    category: 'SANAYI_MADEN',
    isCoreStrategic: true,
  },
  TAHIL: {
    label: 'Tahıl & Buğday',
    basePrice: 45,
    category: 'GIDA',
    isCoreStrategic: true,
  },
  YARI_ILETKEN: {
    label: 'Yarı İletken & Çip',
    basePrice: 150,
    category: 'TEKNOLOJI_FINANS',
    isCoreStrategic: true,
  },
  ALTIN: {
    label: 'Altın & Kıymetli Maden',
    basePrice: 130,
    category: 'SANAYI_MADEN',
    isCoreStrategic: true,
  },
  NADIR_TOPRAK: {
    label: 'Nadir Toprak Elementi',
    basePrice: 140,
    category: 'TEKNOLOJI_FINANS',
    isCoreStrategic: false,
  },
  KOMUR: {
    label: 'Taş Kömürü',
    basePrice: 60,
    category: 'ENERJI',
    isCoreStrategic: false,
  },
  BAKIR: {
    label: 'Bakır & Alaşım',
    basePrice: 75,
    category: 'SANAYI_MADEN',
    isCoreStrategic: false,
  },
  TICARET_BOGAZI: {
    label: 'Ticaret Boğazı Geçişi',
    basePrice: 115,
    category: 'TEKNOLOJI_FINANS',
    isCoreStrategic: false,
  },
  FINANS_MERKEZI: {
    label: 'Finans & Bankacılık',
    basePrice: 120,
    category: 'TEKNOLOJI_FINANS',
    isCoreStrategic: false,
  },
  KERESTE: {
    label: 'Kereste & Orman',
    basePrice: 40,
    category: 'SANAYI_MADEN',
    isCoreStrategic: false,
  },
  SIGIR: {
    label: 'Hayvancılık & Et',
    basePrice: 48,
    category: 'GIDA',
    isCoreStrategic: false,
  },
  PAMUK: {
    label: 'Pamuk & Tekstil',
    basePrice: 52,
    category: 'SANAYI_MADEN',
    isCoreStrategic: false,
  },
  IPEK_BAHARAT: {
    label: 'İpek & Baharat',
    basePrice: 95,
    category: 'TEKNOLOJI_FINANS',
    isCoreStrategic: false,
  },
  ZEYTIN_MEYVE: {
    label: 'Zeytin & Meyve',
    basePrice: 46,
    category: 'GIDA',
    isCoreStrategic: false,
  },
  BALIK_DENIZ: {
    label: 'Deniz Ürünleri',
    basePrice: 42,
    category: 'GIDA',
    isCoreStrategic: false,
  },
  MERMER_TAS: {
    label: 'Mermer & Yapı Taşı',
    basePrice: 55,
    category: 'SANAYI_MADEN',
    isCoreStrategic: false,
  },
};

export function checkNationEmbargoCapability(
  nationId: string,
  rankings: Array<
    | NationPowerRankingEntry
    | { nation?: { id: string }; nationId?: string; rank?: number }
  >
): {
  allowed: boolean;
  rank: number;
  tierLabel: string;
  severityPct: number;
  importSurchargePct: number;
  reason?: string;
} {
  const idx = rankings.findIndex((r) => {
    const id =
      'nation' in r && r.nation ? r.nation.id : 'nationId' in r ? r.nationId : '';
    return id === nationId;
  });
  const matched = idx >= 0 ? rankings[idx] : undefined;
  const rank =
    matched && 'rank' in matched && typeof matched.rank === 'number'
      ? matched.rank
      : idx >= 0
      ? idx + 1
      : 999;

  if (rank > TOP_EMBARGO_RANK_LIMIT) {
    return {
      allowed: false,
      rank,
      tierLabel: 'Yetersiz Küresel Güç',
      severityPct: 0,
      importSurchargePct: 0,
      reason: `Ambargo yalnızca Küresel Güç Sıralamasında İlk ${TOP_EMBARGO_RANK_LIMIT} içinde yer alan devletler tarafından uygulanabilir (Mevcut Sıralama: #${rank}).`,
    };
  }

  if (rank <= 3) {
    return {
      allowed: true,
      rank,
      tierLabel: 'Süper Güç Ambargosu (#1-#3)',
      severityPct: 100,
      importSurchargePct: 60,
    };
  }

  if (rank <= 8) {
    return {
      allowed: true,
      rank,
      tierLabel: 'Büyük Güç Ambargosu (#4-#8)',
      severityPct: 75,
      importSurchargePct: 42,
    };
  }

  return {
    allowed: true,
    rank,
    tierLabel: 'Bölgesel Güç Ambargosu (#9-#15)',
    severityPct: 45,
    importSurchargePct: 25,
  };
}

export function computeLiveCommodityMarket(
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  nations: Record<string, Nation>
): Record<ResourceType, CommodityMarketQuote> {
  const nationsAtWar = new Set<string>();
  for (const war of wars) {
    nationsAtWar.add(war.attackerId);
    nationsAtWar.add(war.defenderId);
    for (const a of war.attackers || []) nationsAtWar.add(a);
    for (const d of war.defenders || []) nationsAtWar.add(d);
  }

  const allResources = Object.keys(COMMODITY_BASE_CATALOG) as ResourceType[];
  const result = {} as Record<ResourceType, CommodityMarketQuote>;

  for (const res of allResources) {
    const meta = COMMODITY_BASE_CATALOG[res];
    let totalProducingProvinces = 0;
    let warZoneProvinces = 0;
    const affectedNationNames = new Set<string>();

    for (const terr of Object.values(territories)) {
      if (!terr.ownerId || terr.resource !== res) continue;
      totalProducingProvinces += 1;
      const ownerInWar = nationsAtWar.has(terr.ownerId);
      if (terr.isOccupied || ownerInWar) {
        warZoneProvinces += terr.isOccupied ? 2 : 1;
        const ownerName = nations[terr.ownerId]?.name;
        if (ownerName) affectedNationNames.add(ownerName);
      }
    }

    const ratio =
      totalProducingProvinces > 0
        ? Math.min(1.2, warZoneProvinces / totalProducingProvinces)
        : 0;
    // Strategic energy/food/tech commodities react more sharply to war supply shocks
    const sensitivity =
      res === 'PETROL' || res === 'DOGALGAZ'
        ? 0.85
        : res === 'TAHIL' || res === 'YARI_ILETKEN' || res === 'NADIR_TOPRAK'
        ? 0.72
        : 0.55;

    const rawBoostPct = Math.round(ratio * sensitivity * 100);
    const changePct = Math.min(90, Math.max(0, rawBoostPct));
    const livePrice = Math.max(
      10,
      Math.round(meta.basePrice * (1 + changePct / 100))
    );

    const affectedList = Array.from(affectedNationNames).slice(0, 3);
    const warShockReason =
      changePct > 0 && affectedList.length > 0
        ? `${affectedList.join(', ')} cephesindeki savaşlar arzı daralttı (+%${changePct})`
        : 'Küresel üretim ve tedarik zinciri dengeli';

    result[res] = {
      resource: res,
      label: meta.label,
      category: meta.category,
      basePrice: meta.basePrice,
      livePrice,
      changePct,
      totalProducingProvinces,
      warZoneProvinces,
      warAffectedNations: affectedList,
      warShockReason,
    };
  }

  return result;
}

export function computeNationCommodityBalance(
  nationId: string,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  relations: Record<string, DiplomaticRelation>,
  wars: ActiveWar[],
  discountContracts: ResourceDiscountContract[] = []
): NationCommodityMarketSummary {
  const quotes = computeLiveCommodityMarket(territories, wars, nations);
  const rankings = computeWorldPowerRankings(
    nations,
    territories,
    [],
    'STANDARD_2026'
  );
  const ownedProvinces = Object.values(territories).filter(
    (t) => t.ownerId === nationId
  );

  // Determine active embargoes imposed ON this nation by Top-15 powers
  const activeEmbargoesOnNation: ActiveEmbargoImpactEntry[] = [];
  for (const [otherId, otherNation] of Object.entries(nations)) {
    if (otherId === nationId || otherNation.isEliminated) continue;
    const relKey = [nationId, otherId].sort().join('_');
    const rel = relations[relKey];
    if (!rel) continue;
    const isEmbargoedByOther =
      (Array.isArray(rel.embargoingNationIds) &&
        rel.embargoingNationIds.includes(otherId)) ||
      (rel.hasEmbargo &&
        (!rel.embargoingNationIds || rel.embargoingNationIds.length === 0));
    if (isEmbargoedByOther) {
      const cap = checkNationEmbargoCapability(otherId, rankings);
      if (cap.allowed) {
        activeEmbargoesOnNation.push({
          embargoingNationId: otherId,
          embargoingNationName: otherNation.name,
          embargoingRank: cap.rank,
          tierLabel: cap.tierLabel,
          severityPct: cap.severityPct,
          importSurchargePct: cap.importSurchargePct,
          dailyTradeDrainGold: Math.round((cap.severityPct / 100) * 28),
        });
      }
    }
  }

  const totalEmbargoSurchargePct = Math.min(
    115,
    activeEmbargoesOnNation.reduce((acc, e) => acc + e.importSurchargePct, 0)
  );

  // Count domestic production per resource
  const producedByResource: Record<string, number> = {};
  let totalPop = 0;
  let totalArmy = 0;
  let totalFactories = 0;

  for (const prov of ownedProvinces) {
    totalPop += prov.population || 0;
    totalArmy += prov.garrison || 0;
    totalFactories +=
      (prov.buildings?.factory || 0) + (prov.buildings?.industrialComplex || 0) * 2;
    const res = prov.resource;
    if (res) {
      const buildingMult =
        1 +
        (prov.buildings?.factory || 0) * 0.35 +
        (prov.buildings?.tradeHub || 0) * 0.25;
      producedByResource[res] =
        (producedByResource[res] || 0) + Number((1.2 * buildingMult).toFixed(1));
    }
  }

  const provCount = Math.max(1, ownedProvinces.length);
  const coreResources: ResourceType[] = [
    'PETROL',
    'DOGALGAZ',
    'TAHIL',
    'DEMIR_CELIK',
    'YARI_ILETKEN',
    'ALTIN',
  ];

  const demandByResource: Record<ResourceType, number> = {
    PETROL: Number((provCount * 0.45 + totalArmy / 45000 + totalFactories * 0.4).toFixed(1)),
    DOGALGAZ: Number((provCount * 0.38 + totalFactories * 0.35).toFixed(1)),
    TAHIL: Number((provCount * 0.5 + totalPop / 4200000 + totalArmy / 60000).toFixed(1)),
    DEMIR_CELIK: Number((provCount * 0.35 + totalFactories * 0.45 + totalArmy / 55000).toFixed(1)),
    YARI_ILETKEN: Number((provCount * 0.22 + totalFactories * 0.3).toFixed(1)),
    ALTIN: Number((provCount * 0.18).toFixed(1)),
    NADIR_TOPRAK: 0,
    KOMUR: 0,
    BAKIR: 0,
    TICARET_BOGAZI: 0,
    FINANS_MERKEZI: 0,
    KERESTE: 0,
    SIGIR: 0,
    PAMUK: 0,
    IPEK_BAHARAT: 0,
    ZEYTIN_MEYVE: 0,
    BALIK_DENIZ: 0,
    MERMER_TAS: 0,
  };

  const lineItems: NationCommodityLineItem[] = [];
  let totalDailyExportRevenue = 0;
  let totalDailyImportCost = 0;
  let totalDailyDiscountSavings = 0;
  let embargoBlackMarketSurchargeGold = 0;

  for (const res of coreResources) {
    const quote = quotes[res];
    const producedUnits = Number((producedByResource[res] || 0).toFixed(1));
    const consumedUnits = Number((demandByResource[res] || 0.5).toFixed(1));
    const netUnits = Number((producedUnits - consumedUnits).toFixed(1));

    // Check active bilateral discount contract for this resource
    const activeContract = discountContracts.find((c) => {
      if (c.buyerNationId !== nationId || c.resource !== res) return false;
      const relKey = [nationId, c.supplierNationId].sort().join('_');
      const rel = relations[relKey];
      if (rel?.hasEmbargo) return false;
      return true;
    });

    const baseImportPrice = activeContract
      ? Math.min(quote.livePrice, activeContract.agreedUnitPrice)
      : quote.livePrice;

    const effectiveImportPrice = Math.round(
      baseImportPrice * (1 + totalEmbargoSurchargePct / 100)
    );

    let dailyExportIncome = 0;
    let dailyImportCost = 0;
    let dailyDiscountSavings = 0;

    if (netUnits > 0) {
      // Exporting surplus to global market (scaled for balanced daily game economy)
      const exportPenaltyMult = Math.max(0.35, 1 - totalEmbargoSurchargePct / 180);
      dailyExportIncome = Math.round(
        netUnits * (quote.livePrice * 0.12) * exportPenaltyMult
      );
      totalDailyExportRevenue += dailyExportIncome;
    } else if (netUnits < 0) {
      const deficitUnits = Math.abs(netUnits);
      const marketCost = Math.round(deficitUnits * (quote.livePrice * 0.11));
      const discountedBaseCost = Math.round(
        deficitUnits * (baseImportPrice * 0.11)
      );
      const surchargeCost = Math.round(
        discountedBaseCost * (totalEmbargoSurchargePct / 100)
      );
      dailyImportCost = discountedBaseCost + surchargeCost;
      dailyDiscountSavings = Math.max(0, marketCost - discountedBaseCost);
      embargoBlackMarketSurchargeGold += surchargeCost;
      totalDailyImportCost += dailyImportCost;
      totalDailyDiscountSavings += dailyDiscountSavings;
    }

    lineItems.push({
      resource: res,
      label: quote.label,
      producedUnits,
      consumedUnits,
      netUnits,
      liveMarketPrice: quote.livePrice,
      effectiveImportPrice,
      activeDiscountSupplier: activeContract?.supplierNationName,
      dailyExportIncome,
      dailyImportCost,
      dailyDiscountSavings,
    });
  }

  const embargoDirectDrain = activeEmbargoesOnNation.reduce(
    (acc, e) => acc + e.dailyTradeDrainGold,
    0
  );
  embargoBlackMarketSurchargeGold += embargoDirectDrain;

  const nationTreasury = nations[nationId]?.treasury ?? 0;
  const fuelItem = lineItems.find((i) => i.resource === 'PETROL');
  const foodItem = lineItems.find((i) => i.resource === 'TAHIL');

  const hasStrategicFuelShortage = Boolean(
    fuelItem &&
      fuelItem.netUnits < -1.2 &&
      (nationTreasury < 120 || totalEmbargoSurchargePct >= 60)
  );
  const hasStrategicFoodShortage = Boolean(
    foodItem &&
      foodItem.netUnits < -1.2 &&
      (nationTreasury < 100 || totalEmbargoSurchargePct >= 60)
  );

  return {
    quotes,
    lineItems,
    totalDailyExportRevenue,
    totalDailyImportCost: totalDailyImportCost + embargoDirectDrain,
    totalDailyDiscountSavings,
    embargoBlackMarketSurchargeGold,
    netDailyCommodityBalance:
      totalDailyExportRevenue - (totalDailyImportCost + embargoDirectDrain),
    activeEmbargoesOnNation,
    hasStrategicFuelShortage,
    hasStrategicFoodShortage,
  };
}

export function estimateProvinceFairGoldPrice(territory: Territory): number {
  const baseGdpVal = (territory.baseGdp || 20) * 28;
  const popVal = Math.round((territory.population || 500000) / 35000);
  const resMeta = COMMODITY_BASE_CATALOG[territory.resource];
  const resBonus = resMeta ? resMeta.basePrice * 6 : 300;
  const buildingCount = Object.values(territory.buildings || {}).reduce(
    (acc, v) => acc + (typeof v === 'number' ? v : 0),
    0
  );
  const rawPrice = baseGdpVal + popVal + resBonus + buildingCount * 220;
  return Math.max(650, Math.min(18000, Math.round(rawPrice / 50) * 50));
}

export function listNationTradableProvinces(
  ownerNationId: string,
  counterpartyNationId: string,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  neighborLookup?: Record<string, string[]>
): AiTradableProvinceInfo[] {
  const capitalId = nations[ownerNationId]?.capitalTerritoryId;
  const counterpartyProvs = new Set(
    Object.values(territories)
      .filter((t) => t.ownerId === counterpartyNationId)
      .map((t) => t.id)
  );

  const ownedNonCapital = Object.values(territories).filter(
    (t) =>
      t.ownerId === ownerNationId &&
      t.id !== capitalId &&
      !t.isCapital &&
      !t.isOccupied
  );

  const items: AiTradableProvinceInfo[] = ownedNonCapital.map((t) => {
    const neighbors = neighborLookup?.[t.id] || [];
    const isBorderWithCounterparty = neighbors.some((nId) =>
      counterpartyProvs.has(nId)
    );
    return {
      id: t.id,
      name: t.name,
      resource: COMMODITY_BASE_CATALOG[t.resource]?.label || t.resource,
      gdp: t.baseGdp || 15,
      population: t.population || 400000,
      estimatedGoldPrice: estimateProvinceFairGoldPrice(t),
      isBorderWithCounterparty,
    };
  });

  // Sort border provinces first, then by estimated gold price ascending
  items.sort((a, b) => {
    if (a.isBorderWithCounterparty !== b.isBorderWithCounterparty) {
      return a.isBorderWithCounterparty ? -1 : 1;
    }
    return a.estimatedGoldPrice - b.estimatedGoldPrice;
  });

  return items.slice(0, 12);
}
