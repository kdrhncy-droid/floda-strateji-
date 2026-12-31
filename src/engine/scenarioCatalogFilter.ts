import type { GameModeId } from '../types/game';

export interface ScenarioSearchableMode {
  id: GameModeId;
  name: string;
  subtitle: string;
  description: string;
}

export type ScenarioEraFilterId =
  | 'ALL'
  | 'MEDIEVAL_EARLY'
  | 'INDUSTRIAL_WAR'
  | 'WORLD_WARS'
  | 'MODERN';

export interface ScenarioPreviewMeta {
  year: number;
  yearLabel: string;
  eraFilter: Exclude<ScenarioEraFilterId, 'ALL'>;
  eraTag: string;
  featuredPowers: string[];
  keywords: string[];
}

export const SCENARIO_ERA_FILTERS: ReadonlyArray<{
  id: ScenarioEraFilterId;
  label: string;
}> = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'MEDIEVAL_EARLY', label: '1440–1683' },
  { id: 'INDUSTRIAL_WAR', label: '1836–1914' },
  { id: 'WORLD_WARS', label: '1934–1950' },
  { id: 'MODERN', label: '1991–2026' },
];

export const SCENARIO_PREVIEW_META: Record<GameModeId, ScenarioPreviewMeta> = {
  EMPIRES_1440: {
    year: 1440,
    yearLabel: '1440',
    eraFilter: 'MEDIEVAL_EARLY',
    eraTag: 'Geç Orta Çağ',
    featuredPowers: ['Osmanlı', 'Memlük', 'Timur', 'Fransa', 'Ming'],
    keywords: ['orta çağ', 'fetih', 'bizans', 'varna', 'ii murad', 'osmanlı', 'imparatorluk'],
  },
  EMPIRES_1512: {
    year: 1512,
    yearLabel: '1512',
    eraFilter: 'MEDIEVAL_EARLY',
    eraTag: 'Keşifler & Yükseliş',
    featuredPowers: ['Osmanlı', 'Safevi', 'İspanya', 'Avusturya', 'Ming'],
    keywords: ['yavuz', 'safevi', 'çaldıran', 'rönesans', 'keşifler', 'osmanlı', 'imparatorluk'],
  },
  EMPIRES_1683: {
    year: 1683,
    yearLabel: '1683',
    eraFilter: 'MEDIEVAL_EARLY',
    eraTag: 'Barok İmparatorluklar',
    featuredPowers: ['Osmanlı', 'Habsburg', 'Fransa', 'Rusya', 'Çing'],
    keywords: ['viyana', 'kuşatma', 'habsburg', 'barok', 'osmanlı', 'kutsal ittifak'],
  },
  VICTORIA_1836: {
    year: 1836,
    yearLabel: '1836',
    eraFilter: 'INDUSTRIAL_WAR',
    eraTag: 'Viktorya & Tanzimat',
    featuredPowers: ['Osmanlı', 'Britanya', 'Prusya', 'Avusturya', 'Rusya'],
    keywords: ['viktorya', 'tanzimat', 'ii mahmud', 'prusya', 'kavalalı', 'sanayi', '1836'],
  },
  SICK_MAN_1876: {
    year: 1876,
    yearLabel: '1876',
    eraFilter: 'INDUSTRIAL_WAR',
    eraTag: 'Sanayi & Emperyalizm',
    featuredPowers: ['Osmanlı', 'Britanya', 'Almanya', 'Rusya', 'ABD'],
    keywords: ['abdülhamid', 'meşrutiyet', 'sanayi', 'buhar', 'demiryolu', 'osmanlı', '93 harbi'],
  },
  GREAT_WAR_1914: {
    year: 1914,
    yearLabel: '1914',
    eraFilter: 'INDUSTRIAL_WAR',
    eraTag: 'I. Dünya Savaşı',
    featuredPowers: ['Osmanlı', 'Almanya', 'Britanya', 'Fransa', 'Rusya'],
    keywords: ['ww1', 'i dünya savaşı', 'büyük savaş', 'itilaf', 'ittifak', 'çanakkale', '1914'],
  },
  WW2_1934: {
    year: 1934,
    yearLabel: '1934',
    eraFilter: 'WORLD_WARS',
    eraTag: 'İki Savaş Arası',
    featuredPowers: ['Türkiye', 'Almanya', 'SSCB', 'Britanya', 'ABD'],
    keywords: ['atatürk', 'ww2', 'ii dünya savaşı', 'tank', 'mihver', 'müttefik', 'cumhuriyet'],
  },
  WW2_1939: {
    year: 1939,
    yearLabel: '1939',
    eraFilter: 'WORLD_WARS',
    eraTag: 'II. Dünya Savaşı',
    featuredPowers: ['Almanya', 'SSCB', 'Britanya', 'Türkiye', 'ABD'],
    keywords: ['1939', 'ww2', 'ii dünya savaşı', 'inönü', 'mihver', 'müttefik', 'panzer', 'blitz'],
  },
  COLD_WAR_1950: {
    year: 1950,
    yearLabel: '1950',
    eraFilter: 'WORLD_WARS',
    eraTag: 'Soğuk Savaş',
    featuredPowers: ['ABD', 'SSCB', 'Türkiye', 'Çin', 'Britanya'],
    keywords: ['1950', 'soğuk savaş', 'nato', 'varşova', 'demir perde', 'sscb', 'kore', 'truman'],
  },
  POST_SOVIET_1991: {
    year: 1991,
    yearLabel: '1991',
    eraFilter: 'MODERN',
    eraTag: 'Yeni Dünya Düzeni',
    featuredPowers: ['ABD', 'Rusya', 'Türkiye', 'Almanya', 'Çin'],
    keywords: ['1991', 'sovyet', 'özal', 'azerbaycan', 'türkistan', 'almanya', 'yeni dünya'],
  },
  STANDARD_2026: {
    year: 2026,
    yearLabel: '2026',
    eraFilter: 'MODERN',
    eraTag: 'Modern Jeopolitik',
    featuredPowers: ['Türkiye', 'ABD', 'Çin', 'AB', 'Rusya'],
    keywords: ['modern', 'günümüz', 'nato', '2026', 'türkiye', 'teknoloji', 'çağdaş'],
  },
};

export function normalizeTurkishSearchText(input: string): string {
  return input
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/\s+/g, ' ');
}

export function getScenarioPreviewMeta(modeId: GameModeId): ScenarioPreviewMeta {
  return SCENARIO_PREVIEW_META[modeId] || SCENARIO_PREVIEW_META.STANDARD_2026;
}

export function filterScenarioModes<T extends ScenarioSearchableMode>(
  modes: readonly T[],
  query: string,
  eraFilter: ScenarioEraFilterId = 'ALL'
): T[] {
  const normQuery = normalizeTurkishSearchText(query);
  return modes.filter((mode) => {
    const meta = getScenarioPreviewMeta(mode.id);
    if (eraFilter !== 'ALL' && meta.eraFilter !== eraFilter) {
      return false;
    }
    if (!normQuery) return true;
    const haystack = normalizeTurkishSearchText(
      [
        mode.name,
        mode.subtitle,
        mode.description,
        meta.yearLabel,
        meta.eraTag,
        ...meta.featuredPowers,
        ...meta.keywords,
      ].join(' ')
    );
    return haystack.includes(normQuery);
  });
}
