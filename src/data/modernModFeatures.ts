import type { ActiveWar, Nation, Territory } from '../types/game';
import type { NationEconomyBreakdown } from '../engine/simulationEngine';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';

export type ModernAccentId = 'champagne' | 'platinum' | 'emerald' | 'crimson';
export type ModernHudSurfaceMode = 'matte' | 'tactical';

export interface ModernModPrefs {
  accentId: ModernAccentId;
  surfaceMode: ModernHudSurfaceMode;
  showOutliner: boolean;
  /** Removes Teçhizat (Equipment) tab & clutter inside Modern Mod for faster grand-strategy pacing. */
  streamlinedMilitary: boolean;
}

export interface ModernAccentPreset {
  id: ModernAccentId;
  label: string;
  accent: string;
  accentBright: string;
  accentBorder: string;
  swatch: string;
}

export const MODERN_ACCENT_PRESETS: ReadonlyArray<ModernAccentPreset> = [
  {
    id: 'champagne',
    label: 'Şampanya Altın',
    accent: '#d8b97a',
    accentBright: '#efe2c2',
    accentBorder: 'rgba(216, 185, 122, 0.44)',
    swatch: '#d8b97a',
  },
  {
    id: 'platinum',
    label: 'Buzul Platin',
    accent: '#cbd5e1',
    accentBright: '#f8fafc',
    accentBorder: 'rgba(203, 213, 225, 0.42)',
    swatch: '#cbd5e1',
  },
  {
    id: 'emerald',
    label: 'Zümrüt Taktik',
    accent: '#34d399',
    accentBright: '#a7f3d0',
    accentBorder: 'rgba(52, 211, 153, 0.42)',
    swatch: '#34d399',
  },
  {
    id: 'crimson',
    label: 'Kızıl İmparatorluk',
    accent: '#f87171',
    accentBright: '#fecaca',
    accentBorder: 'rgba(248, 113, 113, 0.44)',
    swatch: '#f87171',
  },
];

export const DEFAULT_MODERN_MOD_PREFS: ModernModPrefs = {
  accentId: 'champagne',
  surfaceMode: 'matte',
  showOutliner: true,
  streamlinedMilitary: true,
};

const MODERN_PREFS_STORAGE_KEY = 'floda_modern_mod_prefs_v1';
export const MODERN_PREFS_CHANGE_EVENT = 'floda:modern-prefs-change';

export function getModernAccentPreset(id: ModernAccentId): ModernAccentPreset {
  return MODERN_ACCENT_PRESETS.find((p) => p.id === id) ?? MODERN_ACCENT_PRESETS[0];
}

export function loadModernModPrefs(): ModernModPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_MODERN_MOD_PREFS };
  try {
    const raw = window.localStorage.getItem(MODERN_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MODERN_MOD_PREFS };
    const parsed = JSON.parse(raw) as Partial<ModernModPrefs>;
    const accentValid = MODERN_ACCENT_PRESETS.some((p) => p.id === parsed.accentId);
    return {
      accentId: accentValid && parsed.accentId ? parsed.accentId : DEFAULT_MODERN_MOD_PREFS.accentId,
      surfaceMode: parsed.surfaceMode === 'tactical' ? 'tactical' : 'matte',
      showOutliner: typeof parsed.showOutliner === 'boolean' ? parsed.showOutliner : true,
      streamlinedMilitary:
        typeof parsed.streamlinedMilitary === 'boolean' ? parsed.streamlinedMilitary : true,
    };
  } catch {
    return { ...DEFAULT_MODERN_MOD_PREFS };
  }
}

export function saveModernModPrefs(partial: Partial<ModernModPrefs>): ModernModPrefs {
  const next: ModernModPrefs = { ...loadModernModPrefs(), ...partial };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MODERN_PREFS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(MODERN_PREFS_CHANGE_EVENT));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }
  return next;
}

/* ============================================================================
   Addictive Imperial Milestones & Golden Age Mission System (Modern Mod Only)
   ============================================================================ */

export interface EmpireMilestoneReward {
  gold?: number;
  manpower?: number;
  legacyPoints?: number;
}

export interface EvaluatedEmpireMilestone {
  id: string;
  tier: 1 | 2 | 3;
  category: 'ECONOMY' | 'CONQUEST' | 'MILITARY' | 'SCIENCE' | 'PRESTIGE';
  title: string;
  description: string;
  currentValue: number;
  targetValue: number;
  progressPct: number;
  unitSuffix: string;
  reward: EmpireMilestoneReward;
  rewardLabel: string;
  isCompleted: boolean;
  isClaimed: boolean;
  canClaim: boolean;
}

export interface EvaluateMilestonesInput {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  startingProvinceCount: number;
  wars: ActiveWar[];
  claimedIds: ReadonlySet<string>;
}

const formatRewardSummary = (reward: EmpireMilestoneReward): string => {
  const parts: string[] = [];
  if (reward.gold) parts.push(`+${reward.gold.toLocaleString('tr-TR')} Altın`);
  if (reward.manpower) parts.push(`+${Math.round(reward.manpower / 1000)}B İnsan Gücü`);
  if (reward.legacyPoints) parts.push(`+${reward.legacyPoints} Miras`);
  return parts.join(' · ');
};

export function evaluateEmpireMilestones(
  input: EvaluateMilestonesInput
): EvaluatedEmpireMilestone[] {
  const {
    playerNation,
    playerEconomy,
    playerWorldRank,
    startingProvinceCount,
    claimedIds,
  } = input;

  const baseProvinces = Math.max(1, startingProvinceCount);
  const gainedProvinces = Math.max(0, playerEconomy.territoryCount - baseProvinces);
  const netGold = Math.round(playerEconomy.netDailyGold);
  const treasury = Math.floor(playerNation.treasury);
  const activeArmyK = Math.round((playerEconomy.nationalSupply?.activeTroops ?? playerEconomy.totalGarrison) / 1000);
  const unlockedTechCount = playerNation.unlockedTechs?.length ?? 0;

  const rawDefs: Array<{
    id: string;
    tier: 1 | 2 | 3;
    category: EvaluatedEmpireMilestone['category'];
    title: string;
    description: string;
    currentValue: number;
    targetValue: number;
    unitSuffix: string;
    reward: EmpireMilestoneReward;
    customCompleted?: boolean;
  }> = [
    {
      id: 'ms_treasury_first',
      tier: 1,
      category: 'ECONOMY',
      title: 'Dolu Hazine',
      description: 'Devlet hazinesinde en az 1.000 Altın biriktir.',
      currentValue: Math.min(treasury, 1000),
      targetValue: 1000,
      unitSuffix: ' A',
      reward: { gold: 750, legacyPoints: 10 },
    },
    {
      id: 'ms_income_rise',
      tier: 1,
      category: 'ECONOMY',
      title: 'Ticaret Şahlanışı',
      description: 'Günlük net geliri +500 Altın seviyesine çıkar.',
      currentValue: Math.max(0, Math.min(netGold, 500)),
      targetValue: 500,
      unitSuffix: ' A/g',
      reward: { gold: 1800, legacyPoints: 15 },
    },
    {
      id: 'ms_first_conquest',
      tier: 1,
      category: 'CONQUEST',
      title: 'İlk Sınır Genişlemesi',
      description: 'Başlangıca göre +3 yeni eyalet fethet.',
      currentValue: Math.min(gainedProvinces, 3),
      targetValue: 3,
      unitSuffix: ' eyalet',
      reward: { gold: 1500, manpower: 8000, legacyPoints: 18 },
    },
    {
      id: 'ms_standing_army',
      tier: 1,
      category: 'MILITARY',
      title: 'Nizami Büyük Ordu',
      description: 'Toplam 60B aktif askeri silah altına al.',
      currentValue: Math.min(activeArmyK, 60),
      targetValue: 60,
      unitSuffix: 'B asker',
      reward: { manpower: 12000, legacyPoints: 20 },
    },
    {
      id: 'ms_tech_vanguard',
      tier: 2,
      category: 'SCIENCE',
      title: 'Bilim Öncüsü',
      description: 'Toplam 6 farklı teknolojiyi araştır.',
      currentValue: Math.min(unlockedTechCount, 6),
      targetValue: 6,
      unitSuffix: ' tek',
      reward: { gold: 2200, legacyPoints: 30 },
    },
    {
      id: 'ms_great_expansion',
      tier: 2,
      category: 'CONQUEST',
      title: 'Büyük Fetih Dalgası',
      description: 'Başlangıca göre +12 yeni eyalet kontrol et.',
      currentValue: Math.min(gainedProvinces, 12),
      targetValue: 12,
      unitSuffix: ' eyalet',
      reward: { gold: 4500, manpower: 20000, legacyPoints: 40 },
    },
    {
      id: 'ms_golden_treasury',
      tier: 2,
      category: 'ECONOMY',
      title: 'Altın Çağ Hazinesi',
      description: 'Hazine rezervini 15.000 Altın üzerine taşı.',
      currentValue: Math.min(treasury, 15000),
      targetValue: 15000,
      unitSuffix: ' A',
      reward: { gold: 3500, legacyPoints: 45 },
    },
    {
      id: 'ms_world_hegemon',
      tier: 3,
      category: 'PRESTIGE',
      title: 'Cihan Hâkimiyeti',
      description: 'Dünya güç sıralamasında 1. sıraya yüksel.',
      currentValue: playerWorldRank <= 1 ? 1 : 0,
      targetValue: 1,
      unitSuffix: ' #1',
      customCompleted: playerWorldRank <= 1,
      reward: { gold: 8000, manpower: 30000, legacyPoints: 80 },
    },
  ];

  return rawDefs.map((def) => {
    const isCompleted =
      typeof def.customCompleted === 'boolean'
        ? def.customCompleted
        : def.currentValue >= def.targetValue;
    const isClaimed = claimedIds.has(def.id);
    const progressPct = isCompleted
      ? 100
      : Math.max(0, Math.min(99, Math.round((def.currentValue / Math.max(1, def.targetValue)) * 100)));

    return {
      id: def.id,
      tier: def.tier,
      category: def.category,
      title: def.title,
      description: def.description,
      currentValue: def.currentValue,
      targetValue: def.targetValue,
      progressPct,
      unitSuffix: def.unitSuffix,
      reward: def.reward,
      rewardLabel: formatRewardSummary(def.reward),
      isCompleted,
      isClaimed,
      canClaim: isCompleted && !isClaimed,
    };
  });
}

/* ============================================================================
   Turkish-Aware Fuzzy Quick Command Search (Provinces & Nations)
   ============================================================================ */

export interface QuickSearchResult {
  kind: 'PROVINCE' | 'NATION';
  id: string;
  title: string;
  subtitle: string;
  score: number;
  coords?: [number, number];
  ownerColor?: string;
  isPlayerOwned?: boolean;
}

const foldTurkish = (value: string): string =>
  value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();

export function searchCommandEntities(params: {
  query: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  limit?: number;
}): QuickSearchResult[] {
  const { query, territories, nations, playerNationId, limit = 12 } = params;
  const q = foldTurkish(query);
  const results: QuickSearchResult[] = [];

  for (const nation of Object.values(nations)) {
    if (!nation || nation.isEliminated) continue;
    const title = cleanNationName(nation.name);
    const folded = foldTurkish(title);
    let score = 0;
    if (!q) {
      score = nation.id === playerNationId ? 100 : 40;
    } else if (folded === q) {
      score = 120;
    } else if (folded.startsWith(q)) {
      score = 95;
    } else if (folded.includes(q)) {
      score = 70;
    } else {
      continue;
    }
    const cap = territories[nation.capitalTerritoryId];
    results.push({
      kind: 'NATION',
      id: nation.id,
      title,
      subtitle: nation.id === playerNationId ? 'Senin Devletin' : 'Devlet · Diplomasiyi aç',
      score: score + (nation.id === playerNationId ? 5 : 0),
      coords: cap?.centroid,
      ownerColor: nation.color,
      isPlayerOwned: nation.id === playerNationId,
    });
  }

  for (const territory of Object.values(territories)) {
    if (!territory) continue;
    const title = cleanProvinceName(territory.name);
    const folded = foldTurkish(title);
    let score = 0;
    if (!q) {
      if (territory.ownerId !== playerNationId) continue;
      score =
        (territory.isCapital ? 90 : 30) +
        Math.min(40, Math.round(((territory.baseGdp || 0) + (territory.economyInvested || 0)) / 50));
    } else if (folded === q) {
      score = 115;
    } else if (folded.startsWith(q)) {
      score = 90;
    } else if (folded.includes(q)) {
      score = 65;
    } else {
      continue;
    }
    const owner = nations[territory.ownerId];
    const ownerName = owner ? cleanNationName(owner.name) : 'Tarafsız';
    results.push({
      kind: 'PROVINCE',
      id: territory.id,
      title,
      subtitle: `${ownerName}${territory.isCapital ? ' · Başkent' : ''} · Nüfus ${Math.round(territory.population || 0).toLocaleString('tr-TR')}`,
      score: score + (territory.ownerId === playerNationId ? 12 : 0),
      coords: territory.centroid,
      ownerColor: owner?.color,
      isPlayerOwned: territory.ownerId === playerNationId,
    });
  }

  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'tr'))
    .slice(0, limit);
}

/* ============================================================================
   Modern One-Click Grand-Strategy Budget Presets
   ============================================================================ */

export interface BudgetPresetDef {
  id: 'GROWTH' | 'BALANCED' | 'WAR_ECONOMY';
  label: string;
  taxRate: number;
  summary: string;
}

export const MODERN_BUDGET_PRESETS: ReadonlyArray<BudgetPresetDef> = [
  {
    id: 'GROWTH',
    label: 'Kalkınma',
    taxRate: 18,
    summary: 'Düşük vergi (%18) · Hızlı büyüme & huzur',
  },
  {
    id: 'BALANCED',
    label: 'Dengeli',
    taxRate: 28,
    summary: 'Standart vergi (%28) · İstikrarlı bütçe',
  },
  {
    id: 'WAR_ECONOMY',
    label: 'Savaş Ekonomisi',
    taxRate: 40,
    summary: 'Yüksek vergi (%40) · Maksimum cephe geliri',
  },
];
