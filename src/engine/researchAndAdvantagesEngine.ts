import {
  AiPersonality,
  CampaignDifficulty,
  GameModeId,
  Nation,
  TechAdvantageDefinition,
  TechAdvantageId,
  TechBranch,
  TechDefinition,
  Territory,
} from '../types/game';
import { IDEOLOGIES } from '../data/world2026Data';
import { getScenarioStartYear } from '../data/scenarioRegistry';
import { getRulerModifiers } from './dynastyAndSuccessionEngine';
import {
  computeCompletedRiseEraBonuses,
  getTerritoryAssimilationEfficiency,
} from './core/riseAndAssimilationHelpers';
import {
  getCampaignDifficultyProfile,
  getEarlyGameDifficultyMultiplier,
} from './campaignDifficulty';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { DIPLOMATIC_CAPACITY_ADVANTAGE } from './techAdvantageDiplomaticCapacity';
import { AI_EXTENDED_ADVANTAGE_WEIGHTS, computeExtendedTechAdvantageBonuses, EXTENDED_TECH_ADVANTAGES } from './techAdvantageExtended';
import { computeAdvancedBuildingsResearchContrib } from './core/techBuildingsCalc';

export const TECH_ADVANTAGE_MAX_TIER = 5;

import { getTechPrerequisiteIds, areTechPrerequisitesMet } from './techPrerequisiteUtils';
export { getTechPrerequisiteIds, areTechPrerequisitesMet } from './techPrerequisiteUtils';
/** One regular point per tech, plus one at each five-tech milestone.
 * Counts previously unlocked technologies but never grants retroactive rewards on load.
 */
export function getTechCompletionAdvantageReward(unlockedCountAfterCompletion: number): number {
  const count = Math.floor(unlockedCountAfterCompletion);
  return 1 + (count > 0 && count % 5 === 0 ? 1 : 0);
}

export const TECH_ADVANTAGES: TechAdvantageDefinition[] = [
  {
    id: 'TAX_PRODUCTION',
    name: 'Vergi ve Üretim Verimi',
    shortLabel: 'Vergi & Üretim',
    category: 'ECONOMY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+%4 Vergi ve Üretim Geliri',
    description:
      'Maliye teşkilatını ve lonca/sanayi üretim hatlarını modernize ederek tüm kalıcı eyaletlerden gelen vergi ve üretim gelirini kalıcı olarak artırır.',
    iconKey: 'coins',
  },
  {
    id: 'ARMY_DISCIPLINE',
    name: 'Ordu Disiplini ve Moral',
    shortLabel: 'Ordu Disiplini',
    category: 'MILITARY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+%3.5 Muharebe Gücü ve Disiplin',
    description:
      'Sürekli talim ve subay doktrini ile tüm kara ordularının taarruz ve savunma muharebe gücünü kalıcı olarak yükseltir.',
    iconKey: 'sword',
  },
  {
    id: 'SIEGE_SPEED',
    name: 'Kuşatma Mühendisliği',
    shortLabel: 'Kuşatma Hızı',
    category: 'MILITARY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+%8 Kuşatma Hızı',
    description:
      'Lağımcı ocakları ve topçu batarya lojistiği sayesinde düşman kale ve şehirlerinin kuşatma ilerlemesini hızlandırır.',
    iconKey: 'castle',
  },
  {
    id: 'CONSTRUCTION_EFFICIENCY',
    name: 'İmar ve İnşaat Verimi',
    shortLabel: 'İnşaat İndirimi',
    category: 'ECONOMY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '-%5 İnşaat Maliyeti ve Süresi',
    description:
      'Merkezi mimarlık teşkilatı ve tedarik zinciriyle eyalet binalarının hem altın maliyetini hem de yapım süresini azaltır.',
    iconKey: 'hammer',
  },
  {
    id: 'MANPOWER_GROWTH',
    name: 'Seferberlik ve İnsan Gücü',
    shortLabel: 'İnsan Gücü',
    category: 'MILITARY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+%6 İnsan Gücü Artışı ve Tavanı',
    description:
      'Nüfus sayımı ve yedek askerlik sistemi ile günlük insan gücü yenilenmesini ve toplam seferberlik tavanını genişletir.',
    iconKey: 'users',
  },
  {
    id: 'ASSIMILATION_SPEED',
    name: 'İdari Asimilasyon',
    shortLabel: 'Asimilasyon Hızı',
    category: 'ADMINISTRATION',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+%12 Asimilasyon Hızı',
    description:
      'Yeni fethedilen eyaletlerin merkez yönetime bağlanma ve tam verimli çekirdek toprağa dönüşme hızını artırır.',
    iconKey: 'flag',
  },
  {
    id: 'DIPLOMATIC_REPUTATION',
    name: 'Diplomatik İtibar',
    shortLabel: 'Diplomatik İtibar',
    category: 'ADMINISTRATION',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+0.35 Günlük DP · +%12 AE Azalması',
    description:
      'Elçilik ağını güçlendirerek günlük diplomasi puanı üretimini, agresif genişleme (AE) sönümlemesini ve diplomatik etkiyi artırır.',
    iconKey: 'diplomacy',
  },
  {
    id: 'RESEARCH_CAP',
    name: 'Akademi Kapasitesi',
    shortLabel: 'Araştırma Tavanı',
    category: 'SCIENCE',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+18 Maks. Aylık Araştırma Tavanı',
    description:
      'Bilim kurulları ve imparatorluk akademileri kurarak ülkenin ulaşabileceği maksimum aylık araştırma tavanını kalıcı olarak yükseltir.',
    iconKey: 'flask',
  },
  {
    id: 'MAX_CAPITAL_LEVEL',
    name: 'Azami Başkent Seviyesi',
    shortLabel: 'Maks. Başkent',
    category: 'ADMINISTRATION',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+2 Maks. Başkent Yatırım Seviyesi',
    description:
      'İmparatorluk şehircilik tüzüğünü genişleterek Başkent Gelişimi kalıcı yatırımının üst sınırını (10 -> 20) kalıcı olarak yükseltir.',
    iconKey: 'crown',
  },
  {
    id: 'MAX_MILITARY_ACADEMY_LEVEL',
    name: 'Azami Askerî Akademi Seviyesi',
    shortLabel: 'Maks. Askerî Akademi',
    category: 'MILITARY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+2 Maks. Askerî Akademi Seviyesi',
    description:
      'Harbiye kurmay okulunun kapasitesini büyüterek Askerî Akademi yatırımının ulaşabileceği azami kademeyi (10 -> 20) kalıcı olarak yükseltir.',
    iconKey: 'sword',
  },
  {
    id: 'MAX_LOGISTICS_LEVEL',
    name: 'Azami Lojistik Seviyesi',
    shortLabel: 'Maks. Lojistik',
    category: 'ECONOMY',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+2 Maks. Lojistik Seviyesi',
    description:
      'İkmal, demiryolu ve menzil ağlarını modernize ederek Lojistik ve Seferberlik yatırımının üst sınırını (10 -> 20) kalıcı olarak yükseltir.',
    iconKey: 'truck',
  },
  {
    id: 'MAX_JUSTICE_PALACE_LEVEL',
    name: 'Azami Adalet Sarayı Seviyesi',
    shortLabel: 'Maks. Adalet Sarayı',
    category: 'ADMINISTRATION',
    maxTier: TECH_ADVANTAGE_MAX_TIER,
    perTierSummary: '+2 Maks. Adalet Sarayı Seviyesi',
    description:
      'Yüksek yargı teşkilatını ve adliye ağını genişleterek Adalet Sarayı yatırımının üst sınırını (10 -> 20) yükseltir ve suç oranıyla mücadelede üstünlük sağlar.',
    iconKey: 'scale',
  },
  DIPLOMATIC_CAPACITY_ADVANTAGE, ...EXTENDED_TECH_ADVANTAGES,
];

export interface TechAdvantageModifiers {
  taxProductionMult: number; // e.g., 1.0 .. 1.20
  combatDisciplineDelta: number; // e.g., 0.0 .. 0.175
  siegeSpeedMult: number; // e.g., 1.0 .. 1.40
  buildCostMult: number; // e.g., 1.0 .. 0.75
  buildDurationMult: number; // e.g., 1.0 .. 0.75
  manpowerGrowthMult: number; // e.g., 1.0 .. 1.30
  manpowerCapMult: number; // e.g., 1.0 .. 1.30
  assimilationSpeedMult: number; // e.g., 1.0 .. 1.60
  dailyDiplomacyPointsBonus: number; // e.g., 0.0 .. 1.75
  diplomaticRelationAcceptanceBonus: number; // e.g., 0 .. 20
  aeDecayMult: number; // e.g., 1.0 .. 1.60
  researchCapBonus: number; // e.g., 0 .. 90
  maxCapitalLevelBonus: number; // e.g., 0 .. 10 (+2 per tier)
  maxMilitaryAcademyLevelBonus: number; // e.g., 0 .. 10 (+2 per tier)
  maxLogisticsLevelBonus: number; // e.g., 0 .. 10 (+2 per tier)
  maxJusticePalaceLevelBonus: number; // e.g., 0 .. 10 (+2 per tier)
  maxConstructionOfficeLevelBonus: number; // e.g., 0 .. 10 (+2 per tier)
  /** Diplomatik Kapasite kademesi kadar ek ittifak hakkı */
  bonusAlliances: number;
  /** Diplomatik Kapasite kademesi kadar ek saldırmazlık hakkı */
  bonusNonAggression: number;
  researchSpeedMult: number;
  totalSpentTiers: number;
}

export function getTechAdvantageTier(
  nation: Pick<Nation, 'techAdvantages'> | null | undefined,
  id: TechAdvantageId
): number {
  const raw = nation?.techAdvantages?.[id] ?? 0;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(TECH_ADVANTAGE_MAX_TIER, Math.floor(raw)));
}

export function computeTechAdvantageModifiers(
  nation: Pick<Nation, 'techAdvantages'> | null | undefined
): TechAdvantageModifiers {
  const taxTier = getTechAdvantageTier(nation, 'TAX_PRODUCTION');
  const discTier = getTechAdvantageTier(nation, 'ARMY_DISCIPLINE');
  const siegeTier = getTechAdvantageTier(nation, 'SIEGE_SPEED');
  const buildTier = getTechAdvantageTier(nation, 'CONSTRUCTION_EFFICIENCY');
  const mpTier = getTechAdvantageTier(nation, 'MANPOWER_GROWTH');
  const assimTier = getTechAdvantageTier(nation, 'ASSIMILATION_SPEED');
  const dipTier = getTechAdvantageTier(nation, 'DIPLOMATIC_REPUTATION');
  const capTier = getTechAdvantageTier(nation, 'RESEARCH_CAP');
  const maxCapLvlTier = getTechAdvantageTier(nation, 'MAX_CAPITAL_LEVEL');
  const maxMilLvlTier = getTechAdvantageTier(nation, 'MAX_MILITARY_ACADEMY_LEVEL');
  const maxLogLvlTier = getTechAdvantageTier(nation, 'MAX_LOGISTICS_LEVEL');
  const maxJustLvlTier = getTechAdvantageTier(nation, 'MAX_JUSTICE_PALACE_LEVEL');
  const dipCapacityTier = getTechAdvantageTier(nation, 'DIPLOMATIC_CAPACITY');
  const extAdv = computeExtendedTechAdvantageBonuses(nation);

  return {
    taxProductionMult: Number((1 + taxTier * 0.04).toFixed(3)),
    combatDisciplineDelta: Number((discTier * 0.035).toFixed(3)),
    siegeSpeedMult: Number((1 + siegeTier * 0.08).toFixed(3)),
    buildCostMult: Number((1 - buildTier * 0.05).toFixed(3)),
    buildDurationMult: Number((1 - buildTier * 0.05).toFixed(3)),
    manpowerGrowthMult: Number((1 + mpTier * 0.06).toFixed(3)),
    manpowerCapMult: Number((1 + mpTier * 0.06).toFixed(3)),
    assimilationSpeedMult: Number((1 + assimTier * 0.12).toFixed(3)),
    dailyDiplomacyPointsBonus: Number((dipTier * 0.35).toFixed(2)),
    diplomaticRelationAcceptanceBonus: dipTier * 4,
    aeDecayMult: Number((1 + dipTier * 0.12).toFixed(3)),
    researchCapBonus: capTier * 18,
    maxCapitalLevelBonus: maxCapLvlTier * 2,
    maxMilitaryAcademyLevelBonus: maxMilLvlTier * 2,
    maxLogisticsLevelBonus: maxLogLvlTier * 2,
    maxJusticePalaceLevelBonus: maxJustLvlTier * 2,
    maxConstructionOfficeLevelBonus: extAdv.maxConstructionOfficeLevelBonus,
    bonusAlliances: dipCapacityTier,
    bonusNonAggression: dipCapacityTier,
    researchSpeedMult: extAdv.researchSpeedMult,
    totalSpentTiers:
      taxTier + discTier + siegeTier + buildTier + mpTier + assimTier + dipTier +
      capTier + maxCapLvlTier + maxMilLvlTier + maxLogLvlTier + maxJustLvlTier +
      dipCapacityTier + extAdv.extendedSpentTiers,
  };
}

export function spendTechAdvantagePoint(
  nation: Nation,
  advantageId: TechAdvantageId
): { ok: true; nation: Nation; nextTier: number } | { ok: false; error: string } {
  const availablePoints = Math.max(0, Math.floor(nation.techAdvantagePoints ?? 0));
  if (availablePoints < 1) {
    return {
      ok: false,
      error: 'Harcanabilir Teknoloji Avantaj Puanı bulunmuyor. Yeni bir teknoloji tamamlayın.',
    };
  }
  const def = TECH_ADVANTAGES.find((a) => a.id === advantageId);
  const maxTier = def?.maxTier ?? TECH_ADVANTAGE_MAX_TIER;
  const currentTier = getTechAdvantageTier(nation, advantageId);
  if (currentTier >= maxTier) {
    return { ok: false, error: `Bu teknoloji avantajı zaten azami kademeye (${maxTier}/${maxTier}) ulaştı.` };
  }
  const nextTier = currentTier + 1;
  return {
    ok: true,
    nextTier,
    nation: {
      ...nation,
      techAdvantagePoints: availablePoints - 1,
      techAdvantages: {
        ...(nation.techAdvantages || {}),
        [advantageId]: nextTier,
      },
    },
  };
}

const AI_PERSONALITY_ADVANTAGE_WEIGHTS: Record<
  AiPersonality,
  Record<TechAdvantageId, number>
> = {
  CONQUEROR: {
    ARMY_DISCIPLINE: 100,
    SIEGE_SPEED: 88,
    MANPOWER_GROWTH: 82,
    ASSIMILATION_SPEED: 74,
    RESEARCH_CAP: 60,
    TAX_PRODUCTION: 55,
    CONSTRUCTION_EFFICIENCY: 46,
    DIPLOMATIC_REPUTATION: 38,
    MAX_MILITARY_ACADEMY_LEVEL: 64,
    MAX_LOGISTICS_LEVEL: 52,
    MAX_CAPITAL_LEVEL: 44,
    MAX_JUSTICE_PALACE_LEVEL: 42,
    DIPLOMATIC_CAPACITY: 28, ...AI_EXTENDED_ADVANTAGE_WEIGHTS.CONQUEROR,
  },
  MERCHANT: {
    TAX_PRODUCTION: 100,
    CONSTRUCTION_EFFICIENCY: 90,
    RESEARCH_CAP: 86,
    DIPLOMATIC_REPUTATION: 78,
    MANPOWER_GROWTH: 56,
    ARMY_DISCIPLINE: 52,
    ASSIMILATION_SPEED: 48,
    SIEGE_SPEED: 38,
    MAX_CAPITAL_LEVEL: 66,
    MAX_JUSTICE_PALACE_LEVEL: 62,
    MAX_LOGISTICS_LEVEL: 50,
    MAX_MILITARY_ACADEMY_LEVEL: 40,
    DIPLOMATIC_CAPACITY: 74, ...AI_EXTENDED_ADVANTAGE_WEIGHTS.MERCHANT,
  },
  DEFENDER: {
    ARMY_DISCIPLINE: 92,
    CONSTRUCTION_EFFICIENCY: 86,
    MANPOWER_GROWTH: 84,
    DIPLOMATIC_REPUTATION: 80,
    TAX_PRODUCTION: 74,
    RESEARCH_CAP: 70,
    ASSIMILATION_SPEED: 52,
    SIEGE_SPEED: 44,
    MAX_JUSTICE_PALACE_LEVEL: 60,
    MAX_CAPITAL_LEVEL: 56,
    MAX_LOGISTICS_LEVEL: 54,
    MAX_MILITARY_ACADEMY_LEVEL: 52,
    DIPLOMATIC_CAPACITY: 80, ...AI_EXTENDED_ADVANTAGE_WEIGHTS.DEFENDER,
  },
  REVANCHIST: {
    ARMY_DISCIPLINE: 98,
    MANPOWER_GROWTH: 92,
    SIEGE_SPEED: 86,
    ASSIMILATION_SPEED: 76,
    TAX_PRODUCTION: 64,
    RESEARCH_CAP: 58,
    CONSTRUCTION_EFFICIENCY: 48,
    DIPLOMATIC_REPUTATION: 40,
    MAX_MILITARY_ACADEMY_LEVEL: 66,
    MAX_LOGISTICS_LEVEL: 58,
    MAX_JUSTICE_PALACE_LEVEL: 44,
    MAX_CAPITAL_LEVEL: 42,
    DIPLOMATIC_CAPACITY: 36, ...AI_EXTENDED_ADVANTAGE_WEIGHTS.REVANCHIST,
  },
};

export function pickAiTechAdvantageUpgrade(
  nation: Nation,
  options?: { isResearchCapped?: boolean; prioritizeOilCap?: boolean }
): TechAdvantageId | null {
  if ((nation.techAdvantagePoints ?? 0) < 1) return null;
  const personality: AiPersonality = nation.aiPersonality || 'DEFENDER';
  const weights =
    AI_PERSONALITY_ADVANTAGE_WEIGHTS[personality] ||
    AI_PERSONALITY_ADVANTAGE_WEIGHTS.DEFENDER;

  let bestId: TechAdvantageId | null = null;
  let bestScore = -Infinity;

  for (const def of TECH_ADVANTAGES) {
    const tier = getTechAdvantageTier(nation, def.id);
    if (tier >= def.maxTier) continue;
    let score = weights[def.id] ?? 50;
    // Slight diversification penalty per existing tier so AI builds a balanced doctrine
    score -= tier * 13;
    if (def.id === 'RESEARCH_CAP' && options?.isResearchCapped) {
      score += 38;
    }
    if (def.id === 'OIL_STORAGE_LOGISTICS' && options?.prioritizeOilCap) {
      score += 48;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = def.id;
    }
  }

  return bestId;
}

export function applyAiTechAdvantageSpending(
  nation: Nation,
  options?: { isResearchCapped?: boolean; prioritizeOilCap?: boolean }
): { nation: Nation; spentIds: TechAdvantageId[] } {
  let current = nation;
  const spentIds: TechAdvantageId[] = [];
  let guard = 0;
  while ((current.techAdvantagePoints ?? 0) >= 1 && guard < 12) {
    guard++;
    const pick = pickAiTechAdvantageUpgrade(current, options);
    if (!pick) break;
    const res = spendTechAdvantagePoint(current, pick);
    if (!res.ok) break;
    current = res.nation;
    spentIds.push(pick);
  }
  return { nation: current, spentIds };
}

// ============================================================================
// AHEAD-OF-TIME PENALTY & INVESTMENT-BASED MONTHLY RESEARCH ENGINE
// ============================================================================

const EXPECTED_TIER_YEARS_1440: Record<number, number> = { 1: 1440, 2: 1460, 3: 1495, 4: 1540, 5: 1600, 6: 1670, 7: 1745, 8: 1815, 9: 1875, 10: 1930, 11: 1975, 12: 2010 };
const EXPECTED_TIER_YEARS_1683: Record<number, number> = { 1: 1683, 2: 1692, 3: 1705, 4: 1722, 5: 1745, 6: 1772, 7: 1805, 8: 1840, 9: 1876, 10: 1920, 11: 1968, 12: 2010 };
const EXPECTED_TIER_YEARS_1934: Record<number, number> = { 1: 1934, 2: 1935, 3: 1937, 4: 1938, 5: 1939, 6: 1940, 7: 1941, 8: 1942, 9: 1943, 10: 1944, 11: 1946, 12: 1948 };
const EXPECTED_TIER_YEARS_2026: Record<number, number> = { 1: 2026, 2: 2028, 3: 2031, 4: 2035, 5: 2040, 6: 2046, 7: 2053, 8: 2061, 9: 2070, 10: 2080, 11: 2091, 12: 2103 };
const EXPECTED_TIER_YEARS_1876: Record<number, number> = { 1: 1876, 2: 1880, 3: 1885, 4: 1891, 5: 1897, 6: 1903, 7: 1909, 8: 1914, 9: 1918, 10: 1924, 11: 1930, 12: 1936 };

export interface AheadOfTimePenaltyInfo {
  currentYear: number;
  expectedYear: number;
  yearsAhead: number;
  penaltyPct: number;
  costMultiplier: number;
  baseCost: number;
  effectiveCost: number;
}

/* ───────────────────────── v1.7.0 Uzun Araştırma & Tek-Dal Önlemi ───────────────────────── */

/**
 * "Uzun Araştırma": every technology costs this much more than its tree base cost. Applied once, in
 * `computeTechResearchCost`, which all research paths (player daily research, AI weekly research, AI
 * direct purchase, auto-research, UI estimates) go through.
 */
export const TECH_RESEARCH_LENGTHEN_MULT = 1.35;

/** A branch may run this many tiers ahead of every other branch before the single-branch surcharge kicks in. */
export const SINGLE_BRANCH_FREE_LEAD_TIERS = 2;
export const SINGLE_BRANCH_SURCHARGE_PER_TIER = 0.4;
export const SINGLE_BRANCH_SURCHARGE_MAX = 2.6;
/** AI never picks a technology that leads the other branches by this many tiers (it self-balances instead). */
export const AI_SINGLE_BRANCH_MAX_LEAD_TIERS = 3;

export interface SingleBranchSurchargeInfo {
  /** 1.0 when balanced; up to SINGLE_BRANCH_SURCHARGE_MAX for a deep single-branch rush */
  multiplier: number;
  /** tiers this tech's branch is ahead of the best-developed *other* branch */
  lead: number;
  /** highest tier already unlocked in each of the other branches */
  otherBranchMaxTiers: Partial<Record<TechBranch, number>>;
}

/**
 * "Tek-Dal Ordu Teknolojisi Önlemi": racing one branch (e.g. mil_1 → mil_8 while economy/administration/
 * science stay at tier 1) is penalised. The surcharge grows with every tier the branch leads the best
 * other branch by. Balanced research is never penalised (multiplier 1).
 */
export function computeSingleBranchSurcharge(params: {
  tech: Pick<TechDefinition, 'branch' | 'tier'>;
  unlockedTechs: ReadonlyArray<string>;
  /** Full tree so unlocked ids can be mapped to tiers; when omitted only the tech itself is considered. */
  techTree?: ReadonlyArray<Pick<TechDefinition, 'id' | 'branch' | 'tier'>>;
}): SingleBranchSurchargeInfo {
  const { tech, unlockedTechs, techTree } = params;
  const unlocked = new Set(unlockedTechs || []);
  const otherBranchMaxTiers: Partial<Record<TechBranch, number>> = {};
  if (techTree) {
    for (const t of techTree) {
      if (t.branch === tech.branch || !unlocked.has(t.id)) continue;
      const prev = otherBranchMaxTiers[t.branch] ?? 0;
      if (t.tier > prev) otherBranchMaxTiers[t.branch] = t.tier;
    }
  }
  const bestOther = Math.max(0, ...Object.values(otherBranchMaxTiers));
  const lead = Math.max(0, tech.tier - bestOther);
  const multiplier =
    lead <= SINGLE_BRANCH_FREE_LEAD_TIERS
      ? 1
      : Math.min(
          SINGLE_BRANCH_SURCHARGE_MAX,
          Number(
            (1 + (lead - SINGLE_BRANCH_FREE_LEAD_TIERS) * SINGLE_BRANCH_SURCHARGE_PER_TIER).toFixed(2)
          )
        );
  return { multiplier, lead, otherBranchMaxTiers };
}

export interface TechResearchCostInfo extends AheadOfTimePenaltyInfo {
  /** `baseCost` after the Uzun Araştırma lengthening, before era / branch multipliers */
  lengthenedBaseCost: number;
  lengthenPct: number;
  singleBranchMultiplier: number;
  singleBranchLead: number;
  /** final cost = round(tech.cost × lengthen × AoT × singleBranch) */
  finalCost: number;
}

/**
 * Single source of truth for what a technology costs right now for a given nation: tree cost ×
 * Uzun Araştırma lengthening × ahead-of-time era penalty × tek-dal (single-branch) surcharge.
 */
export function computeTechResearchCost(params: {
  tech: Pick<TechDefinition, 'branch' | 'tier' | 'cost' | 'repeatable'>;
  tick: number;
  gameMode: GameModeId;
  unlockedTechs: ReadonlyArray<string>;
  techTree?: ReadonlyArray<Pick<TechDefinition, 'id' | 'branch' | 'tier'>>;
}): TechResearchCostInfo {
  const { tech, tick, gameMode, unlockedTechs, techTree } = params;
  const lengthenedBaseCost = Math.round(tech.cost * TECH_RESEARCH_LENGTHEN_MULT);
  const aot = calculateAheadOfTimePenalty({ tech: { tier: tech.tier, cost: lengthenedBaseCost }, tick, gameMode });
  const branch = computeSingleBranchSurcharge({ tech, unlockedTechs, techTree });
  const eraCostMultiplier = tech.repeatable ? 1 : aot.costMultiplier;
  const finalCost = Math.round(lengthenedBaseCost * eraCostMultiplier * branch.multiplier);
  return {
    ...aot,
    ...(tech.repeatable
      ? { yearsAhead: 0, penaltyPct: 0, costMultiplier: 1 }
      : {}),
    baseCost: tech.cost,
    lengthenedBaseCost,
    lengthenPct: Math.round((TECH_RESEARCH_LENGTHEN_MULT - 1) * 100),
    singleBranchMultiplier: branch.multiplier,
    singleBranchLead: branch.lead,
    effectiveCost: finalCost,
    finalCost,
  };
}

/** True when an AI should refuse this technology because it would deepen a single-branch rush. */
export function isTechTooFarAheadForAi(params: {
  tech: Pick<TechDefinition, 'branch' | 'tier'>;
  unlockedTechs: ReadonlyArray<string>;
  techTree: ReadonlyArray<Pick<TechDefinition, 'id' | 'branch' | 'tier'>>;
}): boolean {
  const { lead } = computeSingleBranchSurcharge(params);
  return lead > AI_SINGLE_BRANCH_MAX_LEAD_TIERS;
}

export function calculateAheadOfTimePenalty(params: {
  tech: Pick<TechDefinition, 'tier' | 'cost'>;
  tick: number;
  gameMode: GameModeId;
}): AheadOfTimePenaltyInfo {
  const { tech, tick, gameMode } = params;
  const is1440 = gameMode === 'EMPIRES_1440';
  const is1512 = gameMode === 'EMPIRES_1512';
  const is1683 = gameMode === 'EMPIRES_1683';
  const isEarlyEmpire = is1440 || is1512 || is1683;
  const is1876 = gameMode === 'SICK_MAN_1876';
  const is1934 = gameMode === 'WW2_1934';
  const startYear = gameMode ? getScenarioStartYear(gameMode) : 2026;
  const currentYear = startYear + Math.max(0, tick) / 365;
  const is1836 = gameMode === 'VICTORIA_1836';
  const is1914 = gameMode === 'GREAT_WAR_1914';
  const is1939 = gameMode === 'WW2_1939';
  const is1950 = gameMode === 'COLD_WAR_1950';
  const is1991 = gameMode === 'POST_SOVIET_1991';
  const yearTable = is1683
    ? EXPECTED_TIER_YEARS_1683
    : isEarlyEmpire
    ? EXPECTED_TIER_YEARS_1440
    : is1876
    ? EXPECTED_TIER_YEARS_1876
    : is1934
    ? EXPECTED_TIER_YEARS_1934
    : is1836 || is1914 || is1939 || is1950 || is1991
    ? null
    : EXPECTED_TIER_YEARS_2026;
  const expectedYear =
    yearTable?.[tech.tier] ??
    (isEarlyEmpire
      ? startYear + (tech.tier - 1) * 52
      : is1836
      ? 1836 + (tech.tier - 1) * 8
      : is1876
      ? 1876 + (tech.tier - 1) * 5.5
      : is1914
      ? 1914 + (tech.tier - 1) * 3.0
      : is1934 || is1939
      ? startYear + (tech.tier - 1) * 1.4
      : is1950
      ? 1950 + (tech.tier - 1) * 4.5
      : is1991
      ? 1991 + (tech.tier - 1) * 3.5
      : 2026 + (tech.tier - 1) * 7);

  const rawAhead = expectedYear - currentYear;
  const graceYears = isEarlyEmpire ? 4 : is1836 || is1876 ? 2 : 1;
  const effectiveAhead = Math.max(0, rawAhead - graceYears);
  const perYearRate = isEarlyEmpire ? 0.032 : is1836 || is1876 ? 0.075 : 0.12;
  const maxPenalty = isEarlyEmpire ? 3.8 : 3.2;

  const penaltyRatio =
    effectiveAhead > 0 ? Math.min(maxPenalty, effectiveAhead * perYearRate) : 0;
  const penaltyPct = Math.round(penaltyRatio * 100);
  const costMultiplier = Number((1 + penaltyRatio).toFixed(3));
  const effectiveCost = Math.round(tech.cost * costMultiplier);

  return {
    currentYear: Math.floor(currentYear),
    expectedYear,
    yearsAhead: Math.max(0, Math.round(rawAhead)),
    penaltyPct,
    costMultiplier,
    baseCost: tech.cost,
    effectiveCost,
  };
}

export interface NationResearchProfile {
  budgetContribution: number;
  buildingsContribution: number;
  developmentAndStabilityContribution: number;
  resourceAndReformContribution: number;
  tallVsWideMultiplier: number;
  unassimilatedCount: number;
  ownedProvinceCount: number;
  avgProvinceDevelopment: number;
  capitalLevel: number;
  monthlyResearchGain: number;
  maxMonthlyResearchCap: number;
  effectiveMonthlyResearch: number;
  dailyResearch: number;
  isCapped: boolean;
  capBreakdown: {
    baseCap: number;
    capitalLevelBonus: number;
    reformsAndTechBonus: number;
    advantageBonus: number;
    startingTierBonus: number;
    difficultyBonus: number;
  };
}

export function calculateNationResearchProfile(params: {
  nation: Nation;
  territories: Record<string, Territory>;
  pregroupedOwnedTerritories?: Territory[];
  gameMode?: GameModeId;
  tick?: number;
  campaignDifficulty?: CampaignDifficulty;
  isPlayer?: boolean;
}): NationResearchProfile {
  const {
    nation,
    territories,
    pregroupedOwnedTerritories,
    gameMode = 'EMPIRES_1440',
    tick = 0,
    campaignDifficulty = 'NORMAL',
    isPlayer = true,
  } = params;

  const ownedTerritories =
    pregroupedOwnedTerritories ??
    Object.values(territories).filter(
      (t) => t && t.ownerId === nation.id && !t.isOccupied
    );
  const ownedCount = ownedTerritories.length;

  let rawBuildingOutput = 0;
  let devScoreSum = 0;
  let unassimilatedCount = 0;
  let resourceResearchFlat = 0;
  const claimedResources = new Set<string>();

  for (const t of ownedTerritories) {
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    if (assimEff < 1.0) {
      unassimilatedCount++;
    }
    const bld = t.buildings || {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    };

    const advBldRes = computeAdvancedBuildingsResearchContrib(bld, assimEff);
    rawBuildingOutput +=
      ((bld.university || 0) * 26 + (bld.observatory || 0) * 30 + (bld.highSchool || 0) * 16 +
        (bld.school || 0) * 10 + (bld.nationalMuseum || 0) * 12 + (bld.monument || 0) * 2 +
        (bld.capitalPalace || 0) * 8) * assimEff + advBldRes.rawOutput;

    const totalBldLevels =
      (bld.factory || 0) + (bld.tradeHub || 0) + (bld.university || 0) + (bld.observatory || 0) +
      (bld.highSchool || 0) + (bld.school || 0) + (bld.mint || 0) + (bld.granary || 0) +
      (bld.roadNetwork || 0) + (bld.monument || 0) + (bld.nationalMuseum || 0) +
      (bld.capitalPalace || 0) + advBldRes.devLevels;
    devScoreSum += ((t.baseGdp || 20) * 0.42 + totalBldLevels * 8.5) * assimEff;

    if (!claimedResources.has(t.resource)) {
      claimedResources.add(t.resource);
      if (t.resource === 'YARI_ILETKEN') resourceResearchFlat += 14;
      else if (t.resource === 'NADIR_TOPRAK') resourceResearchFlat += 9;
    }
  }

  const avgProvinceDevelopment =
    ownedCount > 0 ? devScoreSum / ownedCount : 0;

  // Capital development level (1..10) drives the research cap naturally
  const capitalTerr =
    territories[nation.capitalTerritoryId] ||
    ownedTerritories.find((t) => t.isCapital) ||
    ownedTerritories[0];
  const capBld = capitalTerr?.buildings;
  const capitalBldSum = capBld
    ? (capBld.capitalPalace || 0) * 2 +
      (capBld.nationalMuseum || 0) +
      (capBld.university || 0) +
      (capBld.observatory || 0) +
      (capBld.factory || 0) +
      (capBld.tradeHub || 0) +
      (capBld.school || 0) +
      (capBld.highSchool || 0)
    : 0;
  const capitalLevel = Math.max(
    1,
    Math.min(
      10,
      1 +
        Math.floor(capitalBldSum / 2) +
        Math.floor((capitalTerr?.baseGdp || 0) / 140) +
        Math.floor((nation.capitalInvestmentTier ?? 0) / 2)
    )
  );

  // 1. Research budget investment contribution (scaled with average economic development)
  const researchBudget = Math.max(
    0,
    Math.min(100, nation.budget?.research ?? 15)
  );
  const devEconomyFactor =
    0.85 + Math.min(0.45, avgProvinceDevelopment / 160);
  const budgetContribution =
    (12 + (researchBudget / 100) * 66) * devEconomyFactor;

  // 2. Science buildings contribution (measured diminishing returns so upgrading academies
  //    remains rewarding without finishing the entire tech tree prematurely)
  const buildingsContribution =
    (rawBuildingOutput * 0.62) / (1 + rawBuildingOutput / 210);

  // 3. Stability & average province development contribution (rewards tall play & domestic order)
  const stability = Math.max(0, Math.min(100, nation.stability ?? 70));
  const stabilityContrib = (stability - 50) * 0.28;
  const developmentContrib = Math.min(28, avgProvinceDevelopment * 0.22);
  const developmentAndStabilityContribution = Math.max(
    -12,
    developmentContrib + stabilityContrib
  );

  // 4. Resources & national reforms
  const enactedReforms = nation.enactedReforms || [];
  const resourceAndReformContribution =
    resourceResearchFlat +
    (enactedReforms.includes('ref_welfare_state') ? 16 : 0);

  // 5. Tall vs Wide efficiency multiplier:
  // Compact, fully assimilated, well-developed states gain a gentle Tall edge (up to 1.08x).
  // Overextended empires with many unassimilated provinces incur a gentle inefficiency penalty (down to 0.70x).
  const unassimilatedRatio =
    ownedCount > 0 ? unassimilatedCount / ownedCount : 0;
  let tallVsWideMultiplier = 1.0;
  if (ownedCount > 0 && ownedCount <= 8 && unassimilatedCount === 0) {
    tallVsWideMultiplier += Math.min(
      0.08,
      Math.max(0, (avgProvinceDevelopment - 25) / 450)
    );
  }
  const overextensionPenalty =
    unassimilatedRatio * 0.22 +
    Math.min(0.12, Math.max(0, ownedCount - 14) * 0.004);
  tallVsWideMultiplier = Math.max(
    0.7,
    Number((tallVsWideMultiplier - overextensionPenalty).toFixed(3))
  );

  // 6. Technology, ideology, ruler, rise-era & AI difficulty multipliers
  const unlockedTechs = nation.unlockedTechs || [];
  const ideology = IDEOLOGIES[nation.ideology] || IDEOLOGIES.MONARCHY;
  const rulerMods = getRulerModifiers(nation);
  const riseBonuses = computeCompletedRiseEraBonuses(nation);

  let rawResearchMult =
    1 +
    ideology.researchBonus / 100 +
    rulerMods.researchMultDelta +
    riseBonuses.researchPct / 100;

  if (unlockedTechs.includes('sci_1')) rawResearchMult += 0.14;
  if (unlockedTechs.includes('sci_2b')) rawResearchMult += 0.18;
  if (unlockedTechs.includes('sci_3')) rawResearchMult += 0.16;
  if (unlockedTechs.includes('sci_5')) rawResearchMult += 0.18;
  if (unlockedTechs.includes('sci_5b')) rawResearchMult += 0.24;
  if (unlockedTechs.includes('sci_6')) rawResearchMult += 0.18;
  if (unlockedTechs.includes('sci_6b')) rawResearchMult += 0.16;
  if (unlockedTechs.includes('sci_7')) rawResearchMult += 0.18;
  if (unlockedTechs.includes('sci_8')) rawResearchMult += 0.2;
  if (unlockedTechs.includes('sci_9')) rawResearchMult += 0.2;
  if (unlockedTechs.includes('sci_10')) rawResearchMult += 0.22;
  if (unlockedTechs.includes('sci_10b')) rawResearchMult += 0.14;
  if (unlockedTechs.includes('sci_11')) rawResearchMult += 0.18;
  if (unlockedTechs.includes('sci_12')) rawResearchMult += 0.2;
  if (unlockedTechs.includes('sci_12b')) rawResearchMult += 0.14;

  // Dampen stacked research multipliers above 1.45x so science upgrades don't trivialize tech pacing
  const researchMult =
    rawResearchMult <= 1.45
      ? rawResearchMult
      : Math.min(2.35, 1.45 + (rawResearchMult - 1.45) * 0.42);

  const diffProfile = getCampaignDifficultyProfile(campaignDifficulty);
  const difficultyResearchMult = isPlayer
    ? 1.0
    : getEarlyGameDifficultyMultiplier(diffProfile.aiResearchSpeedMult, tick);
  const legMods = computeCivilizationLegacyModifiers(nation);

  const rawBase = Math.max(
    14,
    budgetContribution +
      buildingsContribution +
      developmentAndStabilityContribution +
      resourceAndReformContribution +
      legMods.monthlyResearchBonus * 0.8
  );
  const advMods = computeTechAdvantageModifiers(nation);
  const monthlyResearchGain = Number(
    Math.max(
      14,
      rawBase *
        researchMult *
        legMods.researchSpeedMult *
        advMods.researchSpeedMult *
        tallVsWideMultiplier *
        difficultyResearchMult
    ).toFixed(1)
  );

  // 7. Controlled Maximum Monthly Research Cap (prevents runaway tech snowballing on upgrades)
  const unlockedSciCount = unlockedTechs.filter((id) =>
    id.startsWith('sci_')
  ).length;

  const baseCap =
    gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512'
      ? 72
      : gameMode === 'EMPIRES_1683'
      ? 78
      : gameMode === 'SICK_MAN_1876'
      ? 84
      : 92;
  const capitalLevelBonus = capitalLevel * 9;
  // Tavan kısıtı (2026-12-17): bilim binaları aylık araştırma TAVANI vermiyor —
  // hız/çıktı (rawBuildingOutput) vermeye devam ediyorlar. Tavanda yalnız
  // reform + açık bilim teknolojisi sayısı + avantaj + miras + başkent payı var.
  const reformsAndTechBonus = Number(
    (
      (enactedReforms.includes('ref_welfare_state') ? 18 : 0) +
      Math.min(66, unlockedSciCount * 7.5)
    ).toFixed(1)
  );
  const advantageBonus = advMods.researchCapBonus + legMods.researchCapBonus;
  const startingTierBonus = nation.startingResearchCapBonus ?? 0;
  const difficultyBonus = isPlayer
    ? diffProfile.playerResearchCapDelta
    : diffProfile.aiResearchCapDelta;

  const maxMonthlyResearchCap = Number(
    Math.max(
      60,
      Math.min(
        320,
        baseCap +
          capitalLevelBonus +
          reformsAndTechBonus +
          advantageBonus +
          startingTierBonus +
          difficultyBonus
      )
    ).toFixed(1)
  );

  const effectiveMonthlyResearch = Number(
    Math.min(monthlyResearchGain, maxMonthlyResearchCap).toFixed(1)
  );
  const dailyResearch = Number((effectiveMonthlyResearch / 30).toFixed(2));
  const isCapped = monthlyResearchGain > maxMonthlyResearchCap + 0.05;

  return {
    budgetContribution: Number(budgetContribution.toFixed(1)),
    buildingsContribution: Number(buildingsContribution.toFixed(1)),
    developmentAndStabilityContribution: Number(
      developmentAndStabilityContribution.toFixed(1)
    ),
    resourceAndReformContribution: Number(
      resourceAndReformContribution.toFixed(1)
    ),
    tallVsWideMultiplier,
    unassimilatedCount,
    ownedProvinceCount: ownedCount,
    avgProvinceDevelopment: Number(avgProvinceDevelopment.toFixed(1)),
    capitalLevel,
    monthlyResearchGain,
    maxMonthlyResearchCap,
    effectiveMonthlyResearch,
    dailyResearch,
    isCapped,
    capBreakdown: {
      baseCap,
      capitalLevelBonus,
      reformsAndTechBonus,
      advantageBonus,
      startingTierBonus,
      difficultyBonus,
    },
  };
}

export function estimateResearchCompletion(
  remainingCost: number,
  effectiveMonthlyResearch: number
): { months: number; days: number } {
  const safeRemaining = Math.max(0, remainingCost);
  const safeMonthly = Math.max(1, effectiveMonthlyResearch);
  const months = Number((safeRemaining / safeMonthly).toFixed(1));
  const days = Math.max(1, Math.ceil((safeRemaining / safeMonthly) * 30));
  return { months, days };
}

/**
 * Walks prerequisites backwards from `targetTechId` (cycle-safe) and returns
 * the ordered list of NOT-YET-UNLOCKED technologies ending with `targetTechId`.
 * Returns [] if `targetTechId` does not exist or is already unlocked.
 */
export function computeTechPrerequisiteChain(
  targetTechId: string,
  techTree: ReadonlyArray<TechDefinition>,
  unlockedTechs: ReadonlyArray<string>
): TechDefinition[] {
  const byId = new Map<string, TechDefinition>();
  for (const t of techTree) {
    byId.set(t.id, t);
  }
  const unlockedSet = new Set(unlockedTechs || []);
  const target = byId.get(targetTechId);
  if (!target || unlockedSet.has(targetTechId)) {
    return [];
  }

  const chain: TechDefinition[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (tech: TechDefinition): void => {
    if (visited.has(tech.id) || unlockedSet.has(tech.id)) return;
    if (visiting.has(tech.id)) return;
    visiting.add(tech.id);
    for (const prerequisiteId of getTechPrerequisiteIds(tech)) {
      const prerequisite = byId.get(prerequisiteId);
      if (prerequisite) visit(prerequisite);
    }
    visiting.delete(tech.id);
    visited.add(tech.id);
    chain.push(tech);
  };
  visit(target);

  return chain;
}

export function estimateTechRouteSummary(params: {
  chain: ReadonlyArray<TechDefinition>;
  activeResearch?: Nation['activeResearch'];
  researchProgressByTech?: Record<string, number>;
  tick: number;
  gameMode: GameModeId;
  effectiveMonthlyResearch: number;
}): {
  totalCost: number;
  remainingRp: number;
  estDays: number;
  estMonths: number;
} {
  const {
    chain,
    activeResearch,
    researchProgressByTech,
    tick,
    gameMode,
    effectiveMonthlyResearch,
  } = params;

  let totalCost = 0;
  let remainingRp = 0;

  for (const tech of chain) {
    const isActive = activeResearch?.techId === tech.id;
    const aot = calculateAheadOfTimePenalty({ tech, tick, gameMode });
    const techTotalCost = isActive
      ? activeResearch?.totalCost ?? aot.effectiveCost
      : aot.effectiveCost;
    const savedProg = Math.max(
      0,
      Number(researchProgressByTech?.[tech.id] ?? 0)
    );
    const currProg = isActive ? activeResearch?.progress ?? 0 : savedProg;

    totalCost += techTotalCost;
    remainingRp += Math.max(0, techTotalCost - currProg);
  }

  const est = estimateResearchCompletion(remainingRp, effectiveMonthlyResearch);
  return {
    totalCost: Math.round(totalCost),
    remainingRp: Math.round(remainingRp),
    estDays: est.days,
    estMonths: est.months,
  };
}
