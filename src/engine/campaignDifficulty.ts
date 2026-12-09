import {
  CampaignDifficulty,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import { getTechTreeForMode } from '../data/techAndArmyTiers';

export interface CampaignDifficultyProfile {
  id: CampaignDifficulty;
  label: string;
  shortLabel: string;
  tagline: string;
  playerStartingTreasuryMult: number;
  playerEarlyIncomeMult: number;
  playerStartingBonusTechs: number;
  playerResearchCapDelta: number;
  aiStartingTreasuryMult: number;
  aiEarlyIncomeMult: number;
  aiEarlyManpowerMult: number;
  aiResearchSpeedMult: number;
  aiResearchCapDelta: number;
  aiStartingBonusTechs: number;
  /** Multiplier applied to Aggressive Expansion earned from wars and annexations */
  aggressiveExpansionMult: number;
  /** AE threshold at which neighbors and great powers mobilize coalitions & embargoes */
  coalitionAeThreshold: number;
  /** Extra peace resistance added to AI war willingness so cheap surrenders require real leverage */
  peaceResistanceBonus: number;
  effectsSummary: string[];
}

export const CAMPAIGN_DIFFICULTY_ORDER: CampaignDifficulty[] = [
  'EASY',
  'NORMAL',
  'REALISTIC',
  'HARD',
  'LEGENDARY',
];

export const CAMPAIGN_DIFFICULTY_PROFILES: Record<
  CampaignDifficulty,
  CampaignDifficultyProfile
> = {
  EASY: {
    id: 'EASY',
    label: 'Kolay',
    shortLabel: 'Kolay',
    tagline: 'Rahat ekonomi, erken bilim üstünlüğü ve dengeli rakipler',
    playerStartingTreasuryMult: 1.45,
    playerEarlyIncomeMult: 1.22,
    playerStartingBonusTechs: 2,
    playerResearchCapDelta: 28,
    aiStartingTreasuryMult: 0.85,
    aiEarlyIncomeMult: 0.84,
    aiEarlyManpowerMult: 0.85,
    aiResearchSpeedMult: 0.82,
    aiResearchCapDelta: -15,
    aiStartingBonusTechs: 0,
    aggressiveExpansionMult: 0.8,
    coalitionAeThreshold: 100,
    peaceResistanceBonus: -8,
    effectsSummary: [
      'Oyuncu başlangıç hazinesi +%45 ve erken oyun geliri +%22',
      'Oyuncu +2 başlangıç teknolojisi ve +28 maks. aylık araştırma tavanı',
      'AI erken oyun geliri -%16, insan gücü -%15 ve araştırma hızı -%18',
      'Başlangıç Dünya Güç Sıralaması oyuncunun lehine şekillenir',
    ],
  },
  NORMAL: {
    id: 'NORMAL',
    label: 'Normal',
    shortLabel: 'Normal',
    tagline: 'Tarihsel denge ve tüm devletler için eşit simülasyon kuralları',
    playerStartingTreasuryMult: 1.0,
    playerEarlyIncomeMult: 1.0,
    playerStartingBonusTechs: 0,
    playerResearchCapDelta: 0,
    aiStartingTreasuryMult: 1.0,
    aiEarlyIncomeMult: 1.0,
    aiEarlyManpowerMult: 1.0,
    aiResearchSpeedMult: 1.0,
    aiResearchCapDelta: 0,
    aiStartingBonusTechs: 0,
    aggressiveExpansionMult: 1.0,
    coalitionAeThreshold: 100,
    peaceResistanceBonus: 0,
    effectsSummary: [
      'Oyuncu başlangıç hazinesi ve gelirleri standart tarihsel değerde',
      'Teknoloji seviyesi ve aylık araştırma tavanı güç kademesine göre dengeli',
      'AI gelir, insan gücü ve araştırma hızı %100 eşit kurallarla işler',
      'Dünya Güç Sıralaması gerçek senaryo dengelerini yansıtır',
    ],
  },
  REALISTIC: {
    id: 'REALISTIC',
    label: 'Gerçekçi',
    shortLabel: 'Gerçekçi',
    tagline: 'Gerçek devlet yönetimi: her işgal ve tehdit ciddi diplomatik sonuç doğurur',
    playerStartingTreasuryMult: 0.94,
    playerEarlyIncomeMult: 0.96,
    playerStartingBonusTechs: 0,
    playerResearchCapDelta: 0,
    aiStartingTreasuryMult: 1.08,
    aiEarlyIncomeMult: 1.08,
    aiEarlyManpowerMult: 1.12,
    aiResearchSpeedMult: 1.08,
    aiResearchCapDelta: 10,
    aiStartingBonusTechs: 0,
    aggressiveExpansionMult: 1.6,
    coalitionAeThreshold: 65,
    peaceResistanceBonus: 14,
    effectsSummary: [
      'Sebepsiz saldırı ve işgaller +%60 daha fazla Agresif Genişleme üretir',
      'Komşular ve büyük güçler 65 AE eşiğinde ambargo, savunma paktı ve koalisyon kurar',
      'YZ gerçek bir ülke gibi sınır savunmasını güçlendirir ve kolay barış kabul etmez',
      'Her askeri ve diplomatik hamle uzun vadeli sonuçlar doğurur',
    ],
  },
  HARD: {
    id: 'HARD',
    label: 'Zor',
    shortLabel: 'Zor',
    tagline: 'Kısıtlı başlangıç hazinesi, hızlı gelişen ve güçlü AI rakipler',
    playerStartingTreasuryMult: 0.8,
    playerEarlyIncomeMult: 0.9,
    playerStartingBonusTechs: 0,
    playerResearchCapDelta: -16,
    aiStartingTreasuryMult: 1.2,
    aiEarlyIncomeMult: 1.22,
    aiEarlyManpowerMult: 1.22,
    aiResearchSpeedMult: 1.22,
    aiResearchCapDelta: 20,
    aiStartingBonusTechs: 1,
    aggressiveExpansionMult: 1.2,
    coalitionAeThreshold: 90,
    peaceResistanceBonus: 8,
    effectsSummary: [
      'Oyuncu başlangıç hazinesi -%20 ve erken oyun geliri -%10',
      'Oyuncu başlangıç araştırma tavanı -16; güçlü AI devletler +1 teknoloji ile başlar',
      'AI erken oyun geliri +%22, insan gücü +%22 ve araştırma hızı +%22',
      'Dünya Güç Sıralamasında büyük AI imparatorlukları daha önde başlar',
    ],
  },
  LEGENDARY: {
    id: 'LEGENDARY',
    label: 'Efsanevi',
    shortLabel: 'Efsanevi',
    tagline: 'Sert hayatta kalma sınavı, yüksek AI temposu ve dar erken oyun alanı',
    playerStartingTreasuryMult: 0.65,
    playerEarlyIncomeMult: 0.82,
    playerStartingBonusTechs: -1,
    playerResearchCapDelta: -28,
    aiStartingTreasuryMult: 1.35,
    aiEarlyIncomeMult: 1.32,
    aiEarlyManpowerMult: 1.28,
    aiResearchSpeedMult: 1.35,
    aiResearchCapDelta: 35,
    aiStartingBonusTechs: 2,
    aggressiveExpansionMult: 1.35,
    coalitionAeThreshold: 80,
    peaceResistanceBonus: 16,
    effectsSummary: [
      'Oyuncu başlangıç hazinesi -%35 ve erken oyun geliri -%18',
      'Oyuncu araştırma tavanı -28 ve -1 başlangıç teknolojisi; AI güçler +2 teknoloji alır',
      'AI erken oyun geliri +%32, insan gücü +%28 ve araştırma hızı +%35',
      'Başlangıç Dünya Güç Sıralamasında en zorlu küresel rekabet ortamı oluşur',
    ],
  },
};

export function normalizeCampaignDifficulty(
  value?: unknown
): CampaignDifficulty {
  if (
    value === 'EASY' ||
    value === 'NORMAL' ||
    value === 'REALISTIC' ||
    value === 'HARD' ||
    value === 'LEGENDARY'
  ) {
    return value;
  }
  return 'NORMAL';
}

export function getCampaignDifficultyProfile(
  difficulty?: CampaignDifficulty
): CampaignDifficultyProfile {
  return CAMPAIGN_DIFFICULTY_PROFILES[normalizeCampaignDifficulty(difficulty)];
}

/**
 * Computes the active early-game multiplier for economy / manpower / research.
 * Full strength applies for the first 10 campaign years, then smoothly tapers to
 * 45% of its offset by year 22 so early-game difficulty shapes the campaign without
 * destabilizing late-game simulation math.
 */
export function getEarlyGameDifficultyMultiplier(
  baseMultiplier: number,
  tick: number = 0
): number {
  if (Math.abs(baseMultiplier - 1) < 0.0001) return 1.0;
  const yearsElapsed = Math.max(0, tick) / 365;
  if (yearsElapsed <= 10) return baseMultiplier;
  const fadeProgress = Math.min(1, (yearsElapsed - 10) / 12);
  const offset = baseMultiplier - 1;
  const residualOffset = offset * (1 - fadeProgress * 0.55);
  return Number((1 + residualOffset).toFixed(3));
}

const STARTER_TECH_ORDER = [
  'eco_1',
  'adm_1',
  'sci_1',
  'mil_1',
  'eco_1b',
  'sci_1b',
  'adm_1b',
  'mil_1b',
];

function grantTierOneTechs(
  currentTechs: string[],
  count: number,
  validIds: Set<string>
): string[] {
  if (count <= 0) return [...currentTechs];
  const next = [...currentTechs];
  let added = 0;
  for (const id of STARTER_TECH_ORDER) {
    if (added >= count) break;
    if (validIds.has(id) && !next.includes(id)) {
      next.push(id);
      added++;
    }
  }
  return next;
}

/**
 * Applies the selected campaign difficulty to a newly generated world before day 1.
 * Adjusts player & AI starting treasuries, starting technologies, manpower, and
 * starting research cap baselines so World Power Rankings reflect the chosen difficulty.
 */
export function applyCampaignDifficultyToWorld(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
  gameMode: GameModeId;
  difficulty: CampaignDifficulty;
}): {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
} {
  const { nations, territories, playerNationId, gameMode, difficulty } = params;
  const profile = getCampaignDifficultyProfile(difficulty);
  if (profile.id === 'NORMAL') {
    return { nations, territories };
  }

  const validTechIds = new Set(getTechTreeForMode(gameMode).map((t) => t.id));
  const provCountByNation: Record<string, number> = {};
  Object.values(territories).forEach((t) => {
    if (t && !t.isOccupied) {
      provCountByNation[t.ownerId] = (provCountByNation[t.ownerId] || 0) + 1;
    }
  });

  const nextNations: Record<string, Nation> = {};
  for (const [id, nation] of Object.entries(nations)) {
    if (!nation || nation.isEliminated) {
      nextNations[id] = nation;
      continue;
    }

    const isPlayer = id === playerNationId;
    const provCount = provCountByNation[id] || 0;

    if (isPlayer) {
      let nextTechs = [...(nation.unlockedTechs || [])];
      if (profile.playerStartingBonusTechs > 0) {
        nextTechs = grantTierOneTechs(
          nextTechs,
          profile.playerStartingBonusTechs,
          validTechIds
        );
      } else if (profile.playerStartingBonusTechs < 0 && nextTechs.length > 0) {
        const trimCount = Math.min(
          nextTechs.length,
          Math.abs(profile.playerStartingBonusTechs)
        );
        nextTechs = nextTechs.slice(0, nextTechs.length - trimCount);
      }

      nextNations[id] = {
        ...nation,
        treasury: Math.max(
          250,
          Math.round(nation.treasury * profile.playerStartingTreasuryMult)
        ),
        unlockedTechs: nextTechs,
      };
    } else {
      let nextTechs = [...(nation.unlockedTechs || [])];
      if (profile.aiStartingBonusTechs > 0) {
        // Major & regional AI powers get full bonus; small states get at most 1
        const bonusForAi =
          provCount >= 4
            ? profile.aiStartingBonusTechs
            : Math.min(1, profile.aiStartingBonusTechs);
        nextTechs = grantTierOneTechs(nextTechs, bonusForAi, validTechIds);
      }

      const manpowerFactor =
        profile.aiEarlyManpowerMult >= 1
          ? 1 + (profile.aiEarlyManpowerMult - 1) * 0.55
          : 1 - (1 - profile.aiEarlyManpowerMult) * 0.55;

      nextNations[id] = {
        ...nation,
        treasury: Math.max(
          200,
          Math.round(nation.treasury * profile.aiStartingTreasuryMult)
        ),
        manpower: Math.max(
          8_000,
          Math.round(nation.manpower * manpowerFactor)
        ),
        unlockedTechs: nextTechs,
      };
    }
  }

  return {
    nations: nextNations,
    territories,
  };
}
