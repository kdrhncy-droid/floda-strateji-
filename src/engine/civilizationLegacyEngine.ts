import {
  BuildingType,
  CivilizationLegacyDefinition,
  CivilizationLegacyId,
  Nation,
  ResourceType,
  Territory,
} from '../types/game';

export const CIVILIZATION_LEGACY_MAX_TIER = 3;

export const CIVILIZATION_LEGACIES: CivilizationLegacyDefinition[] = [
  {
    id: 'EFFICIENT_INFRASTRUCTURE',
    branch: 'ADMINISTRATION',
    name: 'Verimli Altyapı & İmar',
    description:
      'Devlet mühendislik teşkilatını kurumsallaştırarak tüm eyaletlerdeki bina inşaat süresini hızlandırır ve altın maliyetini düşürür.',
    maxTier: 3,
    tierCosts: [24, 52, 90],
    tierSummaries: [
      'İnşaat Süresi -%8 · İnşaat Maliyeti -%5',
      'İnşaat Süresi -%16 · İnşaat Maliyeti -%10',
      'İnşaat Süresi -%24 · İnşaat Maliyeti -%15',
    ],
  },
  {
    id: 'EFFICIENT_TAXATION',
    branch: 'ADMINISTRATION',
    name: 'Merkezî Vergi & Maliye',
    description:
      'Nüfus ve tahrir kayıtlarını modernize ederek vergi verimini artırır ve eyalet ekonomisine yatırım maliyetini azaltır.',
    maxTier: 3,
    tierCosts: [22, 48, 85],
    tierSummaries: [
      'Vergi Verimi +%4 · Ekonomi Yatırımı -%6',
      'Vergi Verimi +%8 · Ekonomi Yatırımı -%12',
      'Vergi Verimi +%13 · Ekonomi Yatırımı -%18',
    ],
  },
  {
    id: 'INNOVATION_HUBS',
    branch: 'ECONOMY',
    name: 'İnovasyon & Akademi Merkezleri',
    description:
      'Başkent ve büyük şehirlerde araştırma kürsüleri kurarak aylık araştırma üretimini ve bilim üst sınırını kalıcı olarak yükseltir.',
    maxTier: 3,
    tierCosts: [25, 55, 95],
    tierSummaries: [
      'Aylık Bilim +4 · Araştırma Hızı +%4 · Tavan +8',
      'Aylık Bilim +9 · Araştırma Hızı +%8 · Tavan +16',
      'Aylık Bilim +15 · Araştırma Hızı +%13 · Tavan +26',
    ],
  },
  {
    id: 'MERCHANT_COUNCIL',
    branch: 'ECONOMY',
    name: 'Ticaret Meclisi & Loncalar',
    description:
      'Üretim ve dış ticaret şebekelerini destekleyerek sanayi üretimini ve ticaret gelirlerini güçlendirir.',
    maxTier: 3,
    tierCosts: [24, 50, 88],
    tierSummaries: [
      'Üretim & Ticaret Verimi +%4',
      'Üretim & Ticaret Verimi +%8',
      'Üretim & Ticaret Verimi +%13',
    ],
  },
  {
    id: 'CENTRALIZED_COMMAND',
    branch: 'MILITARY',
    name: 'Merkezî Komuta & Lojistik',
    description:
      'Seferberlik ve ikmal hatlarını düzenleyerek insan gücü yenilenmesini hızlandırır ve ordu bakım giderini düşürür.',
    maxTier: 3,
    tierCosts: [24, 52, 90],
    tierSummaries: [
      'İnsan Gücü +%6 · Ordu Bakımı -%4',
      'İnsan Gücü +%12 · Ordu Bakımı -%8',
      'İnsan Gücü +%18 · Ordu Bakımı -%12',
    ],
  },
  {
    id: 'IMPERIAL_DOCTRINE',
    branch: 'MILITARY',
    name: 'İmparatorluk Sefer Doktrini',
    description:
      'Subay kadrosunu ve kuşatma doktrinini geliştirerek meydan muharebesi disiplinini ve kuşatma hızını artırır.',
    maxTier: 3,
    tierCosts: [26, 56, 96],
    tierSummaries: [
      'Disiplin +%3 · Kuşatma Hızı +%7',
      'Disiplin +%6 · Kuşatma Hızı +%14',
      'Disiplin +%10 · Kuşatma Hızı +%22',
    ],
  },
  {
    id: 'CONQUEST_CLAIMS',
    branch: 'DIPLOMACY',
    name: 'Fetih Hukuku & Hak İddiası',
    description:
      'Barış konferanslarında eyaletlerin savaş skoru bedelini düşürür ve fetihlerden kaynaklanan agresif genişlemeyi azaltır.',
    maxTier: 3,
    tierCosts: [28, 60, 100],
    tierSummaries: [
      'Barış Eyalet Puanı -%6 · Agresif Genişleme -%5',
      'Barış Eyalet Puanı -%12 · Agresif Genişleme -%10',
      'Barış Eyalet Puanı -%18 · Agresif Genişleme -%15',
    ],
  },
  {
    id: 'DIPLOMATIC_CORPS',
    branch: 'DIPLOMACY',
    name: 'Hariciye & Elçilik Teşkilatı',
    description:
      'Kalıcı elçilikler kurarak günlük diplomasi puanı üretimini ve diplomatik teklif kabul şansını artırır.',
    maxTier: 3,
    tierCosts: [20, 45, 80],
    tierSummaries: [
      'Günlük Diplomasi +0.25 · Kabul +%3',
      'Günlük Diplomasi +0.50 · Kabul +%6',
      'Günlük Diplomasi +0.85 · Kabul +%10',
    ],
  },
];

/** Buildings whose primary role is generating Civilization Legacy Points cost 0 Legacy to construct */
export const LEGACY_GENERATOR_BUILDINGS = new Set<BuildingType>([
  'monument',
  'nationalMuseum',
  'capitalPalace',
]);

/**
 * Computes the Legacy Point cost required to upgrade a building from `currentLvl` to `currentLvl + 1`.
 * - Legacy-generating buildings (`monument`, `nationalMuseum`, `capitalPalace`) always cost 0 Legacy (built with Gold to earn Legacy).
 * - Level 1 (`currentLvl === 0`) basic infrastructure costs 0 Legacy so nations can lay basic foundations.
 * - Higher tiers (`Lv.2 -> Lv.5`) require increasing Civilization Legacy Points (`5 -> 12 -> 22 -> 34`),
 *   preventing 1-year gold-spam industrialization without cultural/administrative Legacy capacity.
 */
export function computeBuildingLegacyCost(
  building: BuildingType,
  currentLvl: number
): number {
  if (LEGACY_GENERATOR_BUILDINGS.has(building)) return 0;
  if (currentLvl <= 0) return 0;
  const tierCosts = [0, 5, 12, 22, 34];
  const base = tierCosts[Math.min(currentLvl, tierCosts.length - 1)] ?? 34;
  if (
    building === 'factory' ||
    building === 'university' ||
    building === 'mint' ||
    building === 'tradeHub'
  ) {
    return base;
  }
  return Math.max(3, Math.round(base * 0.75));
}

export function getNationLegacyPoints(
  nation: Pick<Nation, 'legacyPoints'> | null | undefined
): number {
  if (!nation) return 0;
  if (typeof nation.legacyPoints === 'number' && Number.isFinite(nation.legacyPoints)) {
    return Math.max(0, Number(nation.legacyPoints.toFixed(2)));
  }
  return 24;
}

export function getCivilizationLegacyTier(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined,
  legacyId: CivilizationLegacyId
): number {
  const raw = nation?.civilizationLegacies?.[legacyId] ?? 0;
  return Math.max(0, Math.min(CIVILIZATION_LEGACY_MAX_TIER, Math.floor(raw)));
}

export interface NationLegacyBreakdown {
  baseMonthly: number;
  buildingsMonthly: number;
  resourcesMonthly: number;
  advantageMonthly: number;
  totalMonthlyLegacy: number;
  monthlyLegacyGain: number;
  dailyLegacyGain: number;
  monumentLevels: number;
  museumLevels: number;
  palaceLevels: number;
}

const LEGACY_PRECIOUS_RESOURCES: Partial<Record<ResourceType, number>> = {
  ALTIN: 0.45,
  FINANS_MERKEZI: 0.55,
  PAMUK: 0.3,
  NADIR_TOPRAK: 0.4,
  TICARET_BOGAZI: 0.5,
};

export function computeNationLegacyBreakdown(
  nation: Nation | null | undefined,
  territories: Record<string, Territory>
): NationLegacyBreakdown {
  if (!nation || nation.isEliminated) {
    return {
      baseMonthly: 0,
      buildingsMonthly: 0,
      resourcesMonthly: 0,
      advantageMonthly: 0,
      totalMonthlyLegacy: 0,
      monthlyLegacyGain: 0,
      dailyLegacyGain: 0,
      monumentLevels: 0,
      museumLevels: 0,
      palaceLevels: 0,
    };
  }

  // Sovereignty & ideology base (Monarchy/Authoritarian/Democratic traditions)
  const baseMonthly =
    nation.ideology === 'MONARCHY'
      ? 1.5
      : nation.ideology === 'DEMOCRACY'
      ? 1.35
      : 1.25;

  let monumentLevels = 0;
  let museumLevels = 0;
  let palaceLevels = 0;
  let academicLevels = 0;
  const seenResources = new Set<ResourceType>();
  let resourcesMonthly = 0;

  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== nation.id || t.isOccupied) continue;
    const b = t.buildings || {};
    monumentLevels += b.monument || 0;
    museumLevels += b.nationalMuseum || 0;
    palaceLevels += b.capitalPalace || 0;
    academicLevels += (b.university || 0) + (b.observatory || 0);

    const resBonus = LEGACY_PRECIOUS_RESOURCES[t.resource];
    if (resBonus && !seenResources.has(t.resource)) {
      seenResources.add(t.resource);
      resourcesMonthly += resBonus;
    }
  }

  // AoH3-inspired Legacy building generation:
  // Monument: +0.35/mo, National Museum: +1.65/mo, Royal/Capital Palace: +1.85/mo, University/Observatory: +0.20/mo
  const buildingsMonthly = Number(
    (
      monumentLevels * 0.35 +
      museumLevels * 1.65 +
      palaceLevels * 1.85 +
      academicLevels * 0.2
    ).toFixed(2)
  );

  const dipAdv = nation.techAdvantages?.DIPLOMATIC_REPUTATION ?? 0;
  const capAdv = nation.techAdvantages?.RESEARCH_CAP ?? 0;
  const advantageMonthly = Number((dipAdv * 0.35 + capAdv * 0.25).toFixed(2));

  const stabilityFactor = Math.max(0.65, 0.8 + (nation.stability || 70) / 350);
  const totalMonthlyLegacy = Number(
    (
      (baseMonthly + buildingsMonthly + resourcesMonthly + advantageMonthly) *
      stabilityFactor
    ).toFixed(2)
  );
  const dailyLegacyGain = Number((totalMonthlyLegacy / 30).toFixed(4));

  return {
    baseMonthly: Number(baseMonthly.toFixed(2)),
    buildingsMonthly,
    resourcesMonthly: Number(resourcesMonthly.toFixed(2)),
    advantageMonthly,
    totalMonthlyLegacy,
    monthlyLegacyGain: totalMonthlyLegacy,
    dailyLegacyGain,
    monumentLevels,
    museumLevels,
    palaceLevels,
  };
}

export interface CivilizationLegacyModifiers {
  buildCostMult: number;
  buildDurationMult: number;
  taxEfficiencyBonusPct: number;
  taxMult: number;
  investEconomyCostMult: number;
  monthlyResearchBonus: number;
  researchSpeedMult: number;
  researchCapBonus: number;
  productionTradeBonusPct: number;
  productionMult: number;
  tradeMult: number;
  manpowerRecoveryMult: number;
  armyUpkeepMult: number;
  combatDisciplineDelta: number;
  disciplineDelta: number;
  siegeSpeedMult: number;
  peaceWarScoreCostMult: number;
  aeGainMult: number;
  dailyDiplomacyBonus: number;
  diplomaticAcceptanceBonus: number;
  totalUnlockedTiers: number;
  totalUnlockedLegacyTiers: number;
}

export function computeCivilizationLegacyModifiers(
  nation:
    | Pick<
        Nation,
        | 'civilizationLegacies'
        | 'economyInvestmentTier'
        | 'researchInvestmentTier'
      >
    | null
    | undefined
): CivilizationLegacyModifiers {
  const infra = getCivilizationLegacyTier(nation, 'EFFICIENT_INFRASTRUCTURE');
  const tax = getCivilizationLegacyTier(nation, 'EFFICIENT_TAXATION');
  const inno = getCivilizationLegacyTier(nation, 'INNOVATION_HUBS');
  const merch = getCivilizationLegacyTier(nation, 'MERCHANT_COUNCIL');
  const cmd = getCivilizationLegacyTier(nation, 'CENTRALIZED_COMMAND');
  const imp = getCivilizationLegacyTier(nation, 'IMPERIAL_DOCTRINE');
  const conq = getCivilizationLegacyTier(nation, 'CONQUEST_CLAIMS');
  const dip = getCivilizationLegacyTier(nation, 'DIPLOMATIC_CORPS');

  const econInvTier = Math.max(
    0,
    Math.min(10, Math.floor(nation?.economyInvestmentTier ?? 0))
  );
  const resInvTier = Math.max(
    0,
    Math.min(10, Math.floor(nation?.researchInvestmentTier ?? 0))
  );

  const taxMap = [0, 4, 8, 13];
  const innoMonthlyMap = [0, 4, 9, 15];
  const innoSpeedMap = [1, 1.04, 1.08, 1.13];
  const innoCapMap = [0, 8, 16, 26];
  const merchMap = [0, 4, 8, 13];
  const impDiscMap = [0, 0.03, 0.06, 0.1];
  const impSiegeMap = [1, 1.07, 1.14, 1.22];
  const dipDailyMap = [0, 0.25, 0.5, 0.85];
  const dipAcceptMap = [0, 3, 6, 10];

  const taxBonusPct = (taxMap[tax] ?? 0) + econInvTier * 2.5;
  const prodTradePct = (merchMap[merch] ?? 0) + econInvTier * 2;
  const discDelta = impDiscMap[imp] ?? 0;
  const totalTiers = infra + tax + inno + merch + cmd + imp + conq + dip;

  return {
    buildCostMult: Number((1 - infra * 0.05).toFixed(3)),
    buildDurationMult: Number((1 - infra * 0.08).toFixed(3)),
    taxEfficiencyBonusPct: taxBonusPct,
    taxMult: Number((1 + taxBonusPct / 100).toFixed(4)),
    investEconomyCostMult: Number((1 - tax * 0.06).toFixed(3)),
    monthlyResearchBonus: (innoMonthlyMap[inno] ?? 0) + resInvTier * 3.5,
    researchSpeedMult: innoSpeedMap[inno] ?? 1,
    researchCapBonus: (innoCapMap[inno] ?? 0) + resInvTier * 6,
    productionTradeBonusPct: prodTradePct,
    productionMult: Number((1 + prodTradePct / 100).toFixed(4)),
    tradeMult: Number((1 + prodTradePct / 100).toFixed(4)),
    manpowerRecoveryMult: Number((1 + cmd * 0.06).toFixed(3)),
    armyUpkeepMult: Number((1 - cmd * 0.04).toFixed(3)),
    combatDisciplineDelta: discDelta,
    disciplineDelta: discDelta,
    siegeSpeedMult: impSiegeMap[imp] ?? 1,
    peaceWarScoreCostMult: Number((1 - conq * 0.06).toFixed(3)),
    aeGainMult: Number((1 - conq * 0.05).toFixed(3)),
    dailyDiplomacyBonus: dipDailyMap[dip] ?? 0,
    diplomaticAcceptanceBonus: dipAcceptMap[dip] ?? 0,
    totalUnlockedTiers: totalTiers,
    totalUnlockedLegacyTiers: totalTiers,
  };
}

export function unlockCivilizationLegacyTier(
  nation: Nation,
  legacyId: CivilizationLegacyId
):
  | { ok: true; nation: Nation; nextTier: number; spentLegacy: number }
  | { ok: false; error: string } {
  const def = CIVILIZATION_LEGACIES.find((l) => l.id === legacyId);
  if (!def) {
    return { ok: false, error: 'Geçersiz medeniyet mirası seçimi.' };
  }
  const currentTier = getCivilizationLegacyTier(nation, legacyId);
  if (currentTier >= def.maxTier) {
    return {
      ok: false,
      error: `${def.name} zaten azami kademeye (3/3) ulaştı.`,
    };
  }
  const cost = def.tierCosts[currentTier];
  const available = getNationLegacyPoints(nation);
  if (available < cost) {
    return {
      ok: false,
      error: `Yetersiz Miras Puanı! (${cost} Miras gerekli, mevcut: ${available.toFixed(1)})`,
    };
  }
  const nextTier = currentTier + 1;
  return {
    ok: true,
    nextTier,
    spentLegacy: cost,
    nation: {
      ...nation,
      legacyPoints: Number((available - cost).toFixed(2)),
      civilizationLegacies: {
        ...(nation.civilizationLegacies || {}),
        [legacyId]: nextTier,
      },
    },
  };
}

/**
 * AoH3 Province Economy Investment ("Invest in Economy"):
 * Max investable economy in a province scales with population and urban/capital status,
 * preventing tiny rural villages from being infinitely pumped with gold.
 */
export function computeProvinceMaxEconomyInvestment(
  territory: Pick<Territory, 'population' | 'isCapital' | 'baseGdp'>
): number {
  const pop = Math.max(20, territory.population || 150);
  const popCap = Math.round(12 + Math.sqrt(pop) * 1.45);
  const capBonus = territory.isCapital ? 18 : 0;
  return Math.max(16, Math.min(90, popCap + capBonus));
}

export function computeInvestInProvinceEconomyCost(
  territory: Territory,
  nation: Nation
): { goldCost: number; legacyCost: number; gainGdp: number; maxCap: number; currentInvested: number } {
  const maxCap = computeProvinceMaxEconomyInvestment(territory);
  const currentInvested = Math.max(0, territory.economyInvested ?? 0);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const stepIndex = Math.floor(currentInvested / 5);
  const rawGold = 210 + stepIndex * 75;
  const goldCost = Math.max(
    120,
    Math.round(rawGold * legMods.investEconomyCostMult)
  );
  const legacyCost = Math.max(2, 3 + Math.floor(stepIndex * 1.2));
  const gainGdp = territory.isCapital ? 6 : 5;
  return { goldCost, legacyCost, gainGdp, maxCap, currentInvested };
}

export const MAX_NATIONAL_INVESTMENT_TIER = 10;

export function computeNationalTaxInfrastructureCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const currentTier = Math.max(
    0,
    Math.min(MAX_NATIONAL_INVESTMENT_TIER, Math.floor(nation.economyInvestmentTier ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const goldCost = Math.round(
    (360 + currentTier * 165) * legMods.investEconomyCostMult
  );
  const legacyCost = 8 + currentTier * 4;
  return {
    currentTier,
    maxTier: MAX_NATIONAL_INVESTMENT_TIER,
    goldCost,
    legacyCost,
  };
}

export function computeResearchAcademyInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const currentTier = Math.max(
    0,
    Math.min(MAX_NATIONAL_INVESTMENT_TIER, Math.floor(nation.researchInvestmentTier ?? 0))
  );
  const goldCost = Math.round(380 + currentTier * 175);
  const legacyCost = 9 + currentTier * 4;
  return {
    currentTier,
    maxTier: MAX_NATIONAL_INVESTMENT_TIER,
    goldCost,
    legacyCost,
  };
}
