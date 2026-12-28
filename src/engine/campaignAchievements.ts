import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import type { NationEconomyBreakdown } from './simulationEngine';
import { computeNationTotalEconomyFast } from './core/economySourcesSummary';

export type AchievementCategory =
  | 'CONQUEST'
  | 'ECONOMY'
  | 'MILITARY'
  | 'DIPLOMACY'
  | 'SCIENCE_LEGACY';

export interface AchievementDefinition {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  targetValue: number;
  unitLabel: string;
}

export interface EvaluatedAchievement extends AchievementDefinition {
  currentValue: number;
  progressPct: number;
  isUnlocked: boolean;
  unlockedAt?: number;
}

export interface EvaluateAchievementsInput {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  startingProvinceCount: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
}

export interface AchievementEvaluationResult {
  achievements: EvaluatedAchievement[];
  newlyUnlocked: EvaluatedAchievement[];
  unlockedCount: number;
  totalCount: number;
}

export const ACHIEVEMENT_DEFINITIONS: ReadonlyArray<AchievementDefinition> = [
  // CONQUEST (6)
  {
    id: 'ach_first_conquest',
    category: 'CONQUEST',
    title: 'İlk Sınır Taşı',
    description: 'Başlangıç eyalet sayını en az +1 yeni eyaletle büyüt.',
    targetValue: 1,
    unitLabel: 'eyalet',
  },
  {
    id: 'ach_regional_expansion',
    category: 'CONQUEST',
    title: 'Bölgesel Hâkimiyet',
    description: 'Başlangıca göre +5 yeni eyalet fethet.',
    targetValue: 5,
    unitLabel: 'eyalet',
  },
  {
    id: 'ach_continental_surge',
    category: 'CONQUEST',
    title: 'Kıta Gücü',
    description: 'Başlangıca göre +15 yeni eyalet kontrol et.',
    targetValue: 15,
    unitLabel: 'eyalet',
  },
  {
    id: 'ach_imperial_will',
    category: 'CONQUEST',
    title: 'İmparatorluk İradesi',
    description: 'Başlangıca göre +35 yeni eyalet fethet.',
    targetValue: 35,
    unitLabel: 'eyalet',
  },
  {
    id: 'ach_grand_realm',
    category: 'CONQUEST',
    title: 'Uçsuz Bucaksız Diyar',
    description: 'Toplam 60 veya daha fazla eyalete hükmet.',
    targetValue: 60,
    unitLabel: 'eyalet',
  },
  {
    id: 'ach_world_hegemon',
    category: 'CONQUEST',
    title: 'Cihan Hükümdarı',
    description: 'Dünya güç sıralamasında 1. sıraya yüksel.',
    targetValue: 1,
    unitLabel: '#1',
  },

  // ECONOMY (6)
  {
    id: 'ach_full_coffers',
    category: 'ECONOMY',
    title: 'Dolu Hazine',
    description: 'Devlet hazinesinde 2.000 Altın biriktir.',
    targetValue: 2000,
    unitLabel: 'Altın',
  },
  {
    id: 'ach_age_of_prosperity',
    category: 'ECONOMY',
    title: 'Refah Çağı',
    description: 'Devlet hazinesini 15.000 Altın üzerine çıkar.',
    targetValue: 15000,
    unitLabel: 'Altın',
  },
  {
    id: 'ach_golden_empire',
    category: 'ECONOMY',
    title: 'Altın İmparatorluk',
    description: 'Hazine rezervini 50.000 Altın seviyesine taşı.',
    targetValue: 50000,
    unitLabel: 'Altın',
  },
  {
    id: 'ach_positive_surplus',
    category: 'ECONOMY',
    title: 'Artı Bütçe',
    description: 'Aylık net geliri +1.500 Altın üzerine çıkar.',
    targetValue: 1500,
    unitLabel: 'Altın/ay',
  },
  {
    id: 'ach_trade_colossus',
    category: 'ECONOMY',
    title: 'Ticaret Devi',
    description: 'Aylık net geliri +6.000 Altın seviyesine ulaştır.',
    targetValue: 6000,
    unitLabel: 'Altın/ay',
  },
  {
    id: 'ach_industrial_titan',
    category: 'ECONOMY',
    title: 'Ekonomi Devi',
    description: 'Toplam GSYİH (ekonomi gücü) değerini 2.500 üzerine taşı.',
    targetValue: 2500,
    unitLabel: 'GSYİH',
  },

  // MILITARY (6)
  {
    id: 'ach_call_to_arms',
    category: 'MILITARY',
    title: 'Silah Altına',
    description: 'Toplam 30.000 aktif askeri düzenli orduda tut.',
    targetValue: 30000,
    unitLabel: 'asker',
  },
  {
    id: 'ach_grand_army',
    category: 'MILITARY',
    title: 'Nizami Büyük Ordu',
    description: 'Toplam 100.000 aktif askere ulaş.',
    targetValue: 100000,
    unitLabel: 'asker',
  },
  {
    id: 'ach_iron_legion',
    category: 'MILITARY',
    title: 'Demir Lejyon',
    description: '250.000 kişilik dev bir kara ordusu kur.',
    targetValue: 250000,
    unitLabel: 'asker',
  },
  {
    id: 'ach_first_fleet',
    category: 'MILITARY',
    title: 'Denizlere Açılış',
    description: 'En az 1 aktif donanma filosu bulundur.',
    targetValue: 1,
    unitLabel: 'filo',
  },
  {
    id: 'ach_grand_armada',
    category: 'MILITARY',
    title: 'Büyük Armada',
    description: 'Donanmanda toplam 12 veya daha fazla savaş gemisine ulaş.',
    targetValue: 12,
    unitLabel: 'gemi',
  },
  {
    id: 'ach_frontline_tested',
    category: 'MILITARY',
    title: 'Ateş Hattında',
    description: 'Aktif bir savaş yürüt ve devletini cephede sına.',
    targetValue: 1,
    unitLabel: 'savaş',
  },

  // DIPLOMACY (5)
  {
    id: 'ach_first_ally',
    category: 'DIPLOMACY',
    title: 'Güvenilir Müttefik',
    description: 'En az 1 devletle resmî ittifak kur.',
    targetValue: 1,
    unitLabel: 'ittifak',
  },
  {
    id: 'ach_grand_coalition',
    category: 'DIPLOMACY',
    title: 'Büyük Pakt',
    description: 'Aynı anda 3 farklı devletle ittifak içinde ol.',
    targetValue: 3,
    unitLabel: 'ittifak',
  },
  {
    id: 'ach_trade_network',
    category: 'DIPLOMACY',
    title: 'İpek Yolu Ağı',
    description: 'En az 3 devletle aktif ticaret anlaşması imzala.',
    targetValue: 3,
    unitLabel: 'pakt',
  },
  {
    id: 'ach_suzerain',
    category: 'DIPLOMACY',
    title: 'Haraçgüzar Efendi',
    description: 'En az 1 vasal devleti himayen altına al.',
    targetValue: 1,
    unitLabel: 'vasal',
  },
  {
    id: 'ach_master_diplomat',
    category: 'DIPLOMACY',
    title: 'Usta Diplomat',
    description: 'En az 5 devletle +40 veya üzeri dostane ilişki kur.',
    targetValue: 5,
    unitLabel: 'dost',
  },

  // SCIENCE & LEGACY (5)
  {
    id: 'ach_first_discovery',
    category: 'SCIENCE_LEGACY',
    title: 'İlk Buluş',
    description: 'İlk teknolojini araştırarak aç.',
    targetValue: 1,
    unitLabel: 'teknoloji',
  },
  {
    id: 'ach_science_pioneer',
    category: 'SCIENCE_LEGACY',
    title: 'Bilim Öncüsü',
    description: 'Toplam 5 farklı teknolojiyi tamamla.',
    targetValue: 5,
    unitLabel: 'teknoloji',
  },
  {
    id: 'ach_age_of_enlightenment',
    category: 'SCIENCE_LEGACY',
    title: 'Aydınlanma Çağı',
    description: 'Toplam 15 teknolojiye ulaşarak çağ atla.',
    targetValue: 15,
    unitLabel: 'teknoloji',
  },
  {
    id: 'ach_legacy_spark',
    category: 'SCIENCE_LEGACY',
    title: 'Tarihe Mühür',
    description: 'İlk Medeniyet Mirasını aç.',
    targetValue: 1,
    unitLabel: 'miras',
  },
  {
    id: 'ach_immortal_legacy',
    category: 'SCIENCE_LEGACY',
    title: 'Ölümsüz Medeniyet',
    description: 'Toplam 4 Medeniyet Mirasını birden aç.',
    targetValue: 4,
    unitLabel: 'miras',
  },
];

function countNationRelations(
  playerNationId: string,
  relations: Record<string, DiplomaticRelation>
): { allies: number; tradePacts: number; friendly: number } {
  let allies = 0;
  let tradePacts = 0;
  let friendly = 0;

  for (const [key, rel] of Object.entries(relations)) {
    if (!rel) continue;
    const parts = key.split('_');
    if (parts[0] !== playerNationId && parts[1] !== playerNationId) continue;
    if (rel.isAllied || Boolean(rel.allianceType)) allies++;
    if (rel.hasTradeAgreement) tradePacts++;
    if ((rel.score ?? 0) >= 40) friendly++;
  }
  return { allies, tradePacts, friendly };
}

/**
 * Pure achievement evaluation against current campaign state and previously unlocked record.
 */
export function evaluateCampaignAchievements(
  input: EvaluateAchievementsInput,
  previouslyUnlocked: Readonly<Record<string, number>> = {},
  nowMs = Date.now()
): AchievementEvaluationResult {
  const {
    playerNation,
    playerEconomy,
    playerWorldRank,
    startingProvinceCount,
    nations,
    relations,
    wars,
    navalFleets,
  } = input;

  const baseProvinces = Math.max(1, startingProvinceCount);
  const ownedProvinces = Math.max(0, playerEconomy.territoryCount);
  const gainedProvinces = Math.max(0, ownedProvinces - baseProvinces);
  const treasury = Math.max(0, Math.floor(playerNation.treasury || 0));
  const monthlyIncome = Math.round((playerEconomy.netDailyGold || 0) * 30);
  const ownedTerritories = Object.values(input.territories).filter(
    (t) => t && t.ownerId === playerNation.id
  );
  const totalGdp = Math.round(
    computeNationTotalEconomyFast(playerNation, ownedTerritories)
  );
  const activeArmy = Math.max(
    0,
    Math.round(playerEconomy.nationalSupply?.activeTroops ?? playerEconomy.totalGarrison ?? 0)
  );
  const countFleetShips = (f: NavalFleet): number =>
    Math.max(0, f.ships?.heavy || 0) +
    Math.max(0, f.ships?.ranged || 0) +
    Math.max(0, f.ships?.fast || 0);
  const playerFleets = navalFleets.filter(
    (f) => f && f.ownerId === playerNation.id && countFleetShips(f) > 0
  );
  const totalShips = playerFleets.reduce((sum, f) => sum + countFleetShips(f), 0);
  const activePlayerWars = wars.filter(
    (w) =>
      w.attackerId === playerNation.id ||
      w.defenderId === playerNation.id ||
      w.attackers.includes(playerNation.id) ||
      w.defenders.includes(playerNation.id)
  ).length;

  const relCounts = countNationRelations(playerNation.id, relations);
  const vassalCount = Object.values(nations).filter(
    (n) => n && !n.isEliminated && n.vassalOf === playerNation.id
  ).length;
  const techCount = playerNation.unlockedTechs?.length ?? 0;
  const legacyCount = Object.values(playerNation.civilizationLegacies ?? {}).filter(
    (lv) => (lv ?? 0) > 0
  ).length;

  const metricById: Record<string, number> = {
    ach_first_conquest: gainedProvinces,
    ach_regional_expansion: gainedProvinces,
    ach_continental_surge: gainedProvinces,
    ach_imperial_will: gainedProvinces,
    ach_grand_realm: ownedProvinces,
    ach_world_hegemon: playerWorldRank <= 1 ? 1 : 0,

    ach_full_coffers: treasury,
    ach_age_of_prosperity: treasury,
    ach_golden_empire: treasury,
    ach_positive_surplus: Math.max(0, monthlyIncome),
    ach_trade_colossus: Math.max(0, monthlyIncome),
    ach_industrial_titan: totalGdp,

    ach_call_to_arms: activeArmy,
    ach_grand_army: activeArmy,
    ach_iron_legion: activeArmy,
    ach_first_fleet: playerFleets.length,
    ach_grand_armada: totalShips,
    ach_frontline_tested: activePlayerWars,

    ach_first_ally: relCounts.allies,
    ach_grand_coalition: relCounts.allies,
    ach_trade_network: relCounts.tradePacts,
    ach_suzerain: vassalCount,
    ach_master_diplomat: relCounts.friendly,

    ach_first_discovery: techCount,
    ach_science_pioneer: techCount,
    ach_age_of_enlightenment: techCount,
    ach_legacy_spark: legacyCount,
    ach_immortal_legacy: legacyCount,
  };

  const achievements: EvaluatedAchievement[] = [];
  const newlyUnlocked: EvaluatedAchievement[] = [];
  let unlockedCount = 0;

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    const rawVal = metricById[def.id] ?? 0;
    const prevTimestamp = previouslyUnlocked[def.id];
    const metNow = rawVal >= def.targetValue;
    const isUnlocked = Boolean(prevTimestamp) || metNow;
    const unlockedAt = prevTimestamp ?? (metNow ? nowMs : undefined);
    const currentValue = isUnlocked ? def.targetValue : Math.max(0, Math.min(rawVal, def.targetValue));
    const progressPct = isUnlocked
      ? 100
      : Math.max(0, Math.min(99, Math.round((currentValue / Math.max(1, def.targetValue)) * 100)));

    const item: EvaluatedAchievement = {
      ...def,
      currentValue,
      progressPct,
      isUnlocked,
      unlockedAt,
    };
    achievements.push(item);
    if (isUnlocked) unlockedCount++;
    if (metNow && !prevTimestamp) {
      newlyUnlocked.push(item);
    }
  }

  return {
    achievements,
    newlyUnlocked,
    unlockedCount,
    totalCount: ACHIEVEMENT_DEFINITIONS.length,
  };
}
