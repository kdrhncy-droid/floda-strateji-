import { GameModeId } from '../types/game';

export type ScenarioEraBucket = '1440' | '1512' | '1876' | '1934' | '2026';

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
  EMPIRES_1512: {
    id: 'EMPIRES_1512',
    eraBucket: '1512',
    startYear: 1512,
    title: '1512: Yavuz Selim & Cihan İhtişamı',
    rankingsTitle: '1512 Cihan Devletleri Güç Sıralaması',
    campaignBadge: '1512: Yavuz Sultan Selim Çağı',
  },
  SICK_MAN_1876: {
    id: 'SICK_MAN_1876',
    eraBucket: '1876',
    startYear: 1876,
    title: '1876: Osmanlı’nın Hasta Adamı Yılları',
    rankingsTitle: '1876 Büyük Güçler Sıralaması',
    campaignBadge: '1876: Osmanlı’nın Hasta Adamı Yılları',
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

export function isEarlyEmpireMode(gameMode?: GameModeId | string): boolean {
  return gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512';
}

export function is1876Mode(gameMode?: GameModeId | string): boolean {
  return gameMode === 'SICK_MAN_1876';
}

export function isOttomanHeritageMode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'SICK_MAN_1876'
  );
}

export function isHistoricalScenarioMode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'WW2_1934'
  );
}

export function getScenarioConfig(gameMode?: GameModeId | string): ScenarioConfig {
  if (!gameMode) return SCENARIO_CONFIGS.EMPIRES_1440;
  return (
    SCENARIO_CONFIGS[gameMode as GameModeId] ?? SCENARIO_CONFIGS.STANDARD_2026
  );
}

export function getScenarioStartYear(gameMode?: GameModeId | string): number {
  return getScenarioConfig(gameMode).startYear;
}

export function getScenarioEraBucket(
  gameMode?: GameModeId | string
): ScenarioEraBucket {
  return getScenarioConfig(gameMode).eraBucket;
}

export function getScenarioRankingsTitle(gameMode?: GameModeId | string): string {
  return getScenarioConfig(gameMode).rankingsTitle;
}

export function getScenarioCampaignLabel(gameMode?: GameModeId | string): string {
  return getScenarioConfig(gameMode).campaignBadge;
}
