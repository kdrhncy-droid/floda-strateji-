import { GameModeId } from '../types/game';

export type ScenarioEraBucket = '1440' | '1934' | '2026';

export interface ScenarioConfig {
  id: GameModeId;
  eraBucket: ScenarioEraBucket;
  startYear: number;
  title: string;
  rankingsTitle: string;
  campaignBadge: string;
}

export const SCENARIO_CONFIGS: Record<GameModeId, ScenarioConfig> = {
  EMPIRES_1440: {
    id: 'EMPIRES_1440',
    eraBucket: '1440',
    startYear: 1440,
    title: '1440: İmparatorluklar Çağı',
    rankingsTitle: '1440 Devlet Güç Sıralaması',
    campaignBadge: '1440: İmparatorluklar Çağı',
  },
  WW2_1934: {
    id: 'WW2_1934',
    eraBucket: '1934',
    startYear: 1934,
    title: '1934: Fırtına Öncesi Sessizlik',
    rankingsTitle: '1934 Küresel Güç Sıralaması',
    campaignBadge: '1934: Fırtına Öncesi Sessizlik',
  },
  STANDARD_2026: {
    id: 'STANDARD_2026',
    eraBucket: '2026',
    startYear: 2026,
    title: 'Modern Dünya (2026)',
    rankingsTitle: '2026 Küresel Güç Sıralaması',
    campaignBadge: '2026: Modern Dünya',
  },
  GLOBAL_COALITION_CRISIS: {
    id: 'GLOBAL_COALITION_CRISIS',
    eraBucket: '2026',
    startYear: 2026,
    title: 'Küresel Koalisyon Savaşı',
    rankingsTitle: '2026 Küresel Güç Sıralaması',
    campaignBadge: '2026: Küresel Koalisyon',
  },
  ECONOMIC_HEGEMONY: {
    id: 'ECONOMIC_HEGEMONY',
    eraBucket: '2026',
    startYear: 2026,
    title: 'Ekonomik Süper Güç',
    rankingsTitle: '2026 Küresel Güç Sıralaması',
    campaignBadge: '2026: Ekonomik Süper Güç',
  },
  SANDBOX_EMPIRE: {
    id: 'SANDBOX_EMPIRE',
    eraBucket: '2026',
    startYear: 2026,
    title: 'Sandbox İmparatorluk',
    rankingsTitle: '2026 Küresel Güç Sıralaması',
    campaignBadge: '2026: Sandbox İmparatorluk',
  },
};

export function getScenarioConfig(gameMode?: GameModeId): ScenarioConfig {
  if (!gameMode) return SCENARIO_CONFIGS.EMPIRES_1440;
  return SCENARIO_CONFIGS[gameMode] ?? SCENARIO_CONFIGS.STANDARD_2026;
}

export function getScenarioStartYear(gameMode?: GameModeId): number {
  return getScenarioConfig(gameMode).startYear;
}

export function getScenarioEraBucket(gameMode?: GameModeId): ScenarioEraBucket {
  return getScenarioConfig(gameMode).eraBucket;
}

export function getScenarioRankingsTitle(gameMode?: GameModeId): string {
  return getScenarioConfig(gameMode).rankingsTitle;
}

export function getScenarioCampaignLabel(gameMode?: GameModeId): string {
  return getScenarioConfig(gameMode).campaignBadge;
}
