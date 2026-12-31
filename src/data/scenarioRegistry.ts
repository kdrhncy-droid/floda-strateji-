import { GameModeId } from '../types/game';

export type ScenarioEraBucket =
  | '1440'
  | '1512'
  | '1683'
  | '1836'
  | '1876'
  | '1914'
  | '1934'
  | '1939'
  | '1950'
  | '1991'
  | '2026';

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
  EMPIRES_1683: {
    id: 'EMPIRES_1683',
    eraBucket: '1683',
    startYear: 1683,
    title: '1683: Viyana & Kutsal İttifak',
    rankingsTitle: '1683 Cihan Devletleri Güç Sıralaması',
    campaignBadge: '1683: II. Viyana Kuşatması',
  },
  VICTORIA_1836: {
    id: 'VICTORIA_1836',
    eraBucket: '1836',
    startYear: 1836,
    title: '1836: Viktorya & Tanzimat Çağı',
    rankingsTitle: '1836 Büyük Güçler Sıralaması',
    campaignBadge: '1836: Viktorya & Tanzimat',
  },
  SICK_MAN_1876: {
    id: 'SICK_MAN_1876',
    eraBucket: '1876',
    startYear: 1876,
    title: '1876: Osmanlı’nın Hasta Adamı Yılları',
    rankingsTitle: '1876 Büyük Güçler Sıralaması',
    campaignBadge: '1876: Osmanlı’nın Hasta Adamı Yılları',
  },
  GREAT_WAR_1914: {
    id: 'GREAT_WAR_1914',
    eraBucket: '1914',
    startYear: 1914,
    title: '1914: Büyük Savaşın Eşiğinde',
    rankingsTitle: '1914 I. Dünya Savaşı Güç Sıralaması',
    campaignBadge: '1914: Büyük Savaş',
  },
  WW2_1934: {
    id: 'WW2_1934',
    eraBucket: '1934',
    startYear: 1934,
    title: '1934: Fırtına Öncesi Sessizlik',
    rankingsTitle: '1934 Küresel Güç Sıralaması',
    campaignBadge: '1934: Fırtına Öncesi Sessizlik',
  },
  WW2_1939: {
    id: 'WW2_1939',
    eraBucket: '1939',
    startYear: 1939,
    title: '1939: II. Dünya Savaşı Şafağı',
    rankingsTitle: '1939 Küresel Güç Sıralaması',
    campaignBadge: '1939: II. Dünya Savaşı',
  },
  COLD_WAR_1950: {
    id: 'COLD_WAR_1950',
    eraBucket: '1950',
    startYear: 1950,
    title: '1950: Soğuk Savaş & Demir Perde',
    rankingsTitle: '1950 Soğuk Savaş Güç Sıralaması',
    campaignBadge: '1950: Soğuk Savaş',
  },
  POST_SOVIET_1991: {
    id: 'POST_SOVIET_1991',
    eraBucket: '1991',
    startYear: 1991,
    title: '1991: Yeni Dünya Düzeni',
    rankingsTitle: '1991 Küresel Güç Sıralaması',
    campaignBadge: '1991: Yeni Dünya Düzeni',
  },
  STANDARD_2026: {
    id: 'STANDARD_2026',
    eraBucket: '2026',
    startYear: 2026,
    title: 'Modern Dünya (2026)',
    rankingsTitle: '2026 Küresel Güç Sıralaması',
    campaignBadge: '2026: Modern Dünya',
  },
};

export function isEarlyEmpireMode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  );
}

export function is1876Mode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'GREAT_WAR_1914'
  );
}

export function isOttomanHeritageMode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683' ||
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'GREAT_WAR_1914'
  );
}

export function isHistoricalScenarioMode(gameMode?: GameModeId | string): boolean {
  return (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683' ||
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'GREAT_WAR_1914' ||
    gameMode === 'WW2_1934' ||
    gameMode === 'WW2_1939' ||
    gameMode === 'COLD_WAR_1950' ||
    gameMode === 'POST_SOVIET_1991'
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
