import type { GameModeId, Nation, Territory } from '../types/game';

export const HISTORICAL_FACTORY_MONTHLY_OUTPUT: ReadonlyArray<number> = [
  0,
  10,
  20,
  35,
  50,
  70,
];

function refineryMonthlyForLevel(level: number): number {
  const safeLvl = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  if (safeLvl < HISTORICAL_FACTORY_MONTHLY_OUTPUT.length) {
    return HISTORICAL_FACTORY_MONTHLY_OUTPUT[safeLvl];
  }
  return 70 + (safeLvl - 5) * 20;
}

export type OilEraTier =
  | 'PRE_OIL'
  | 'PIONEER_1876'
  | 'WW1_1914'
  | 'INTERWAR_1934'
  | 'WW2_1939'
  | 'COLD_WAR_1950'
  | 'MODERN_2026';

/** Real-world 3-letter province suffixes from polygonSubdivider.ts grouped by commercial discovery era. */
const OIL_SUFFIXES_1876 = new Set(['BAK', 'GNJ', 'HOU', 'DAL']);
const OIL_SUFFIXES_1914 = new Set([
  ...OIL_SUFFIXES_1876,
  'CND', 'AWZ', 'BGW', 'BSR', 'EBL', 'KIK', 'GDL', 'MES', 'ASW', 'ASF', 'KUF', 'KRW', 'SCO', 'KCH', 'CTG',
]);
const OIL_SUFFIXES_1934 = new Set([...OIL_SUFFIXES_1914, 'MAR']);
const OIL_SUFFIXES_1939 = new Set([...OIL_SUFFIXES_1934, 'DMM']); // Saudi Dammam No. 7 struck oil March 1938
const OIL_SUFFIXES_1950 = new Set([...OIL_SUFFIXES_1939, 'RUH', 'HOF', 'AHM', 'YYC', 'KZN', 'URC', 'USH']);

/** Real-world bare 3-digit base province IDs with commercial production active in each era. */
const OIL_BASE_IDS_1876 = new Set(['031']); // Azerbaijan (Baku)
const OIL_BASE_IDS_1914 = new Set([...OIL_BASE_IDS_1876, '368']); // Iraq (Mesopotamia nascent)
const OIL_BASE_IDS_1934 = new Set([...OIL_BASE_IDS_1914, '048']); // Bahrain (1932)
const OIL_BASE_IDS_1939 = new Set([...OIL_BASE_IDS_1934]);
const OIL_BASE_IDS_1950 = new Set([...OIL_BASE_IDS_1939, '414', '634']); // Kuwait & Qatar (1946–1949)

const ACTIVE_SUFFIXES_BY_TIER: Record<OilEraTier, Set<string>> = {
  PRE_OIL: new Set(),
  PIONEER_1876: OIL_SUFFIXES_1876,
  WW1_1914: OIL_SUFFIXES_1914,
  INTERWAR_1934: OIL_SUFFIXES_1934,
  WW2_1939: OIL_SUFFIXES_1939,
  COLD_WAR_1950: OIL_SUFFIXES_1950,
  MODERN_2026: new Set(),
};

const ACTIVE_BASE_IDS_BY_TIER: Record<OilEraTier, Set<string>> = {
  PRE_OIL: new Set(),
  PIONEER_1876: OIL_BASE_IDS_1876,
  WW1_1914: OIL_BASE_IDS_1914,
  INTERWAR_1934: OIL_BASE_IDS_1934,
  WW2_1939: OIL_BASE_IDS_1939,
  COLD_WAR_1950: OIL_BASE_IDS_1950,
  MODERN_2026: new Set(),
};

const REAL_ISO_PROVINCE_RE = /^\d{3}(?:_|$)/;

/**
 * Historical starting refinery levels per nation ISO code and era tier.
 * Countries NOT listed start with 0 oilRefinery buildings.
 * Note: Turkey ('792') has 0 in 1440–1950 (Batman refinery opened 1955) and modest [1] in 1991/2026.
 */
const HISTORICAL_REFINERY_LEVELS: Record<OilEraTier, Record<string, readonly number[]>> = {
  PRE_OIL: {},
  PIONEER_1876: {
    '840': [2],    // ABD (Standard Oil)
    '643': [1],    // Rus İmparatorluğu (Bakü)
    '031': [1],    // Azerbaycan (bağımsız ise)
    '642': [1],    // Romanya (Ploiești)
  },
  WW1_1914: {
    '840': [2, 2], // ABD
    '643': [2, 1], // Rusya
    '031': [1],    // Azerbaycan
    '642': [1],    // Romanya
    '484': [1],    // Meksika (Tampico)
    '364': [1],    // İran (Abadan, 1912)
    '360': [1],    // Hollanda Doğu Hint Adaları
  },
  INTERWAR_1934: {
    '840': [3, 2, 1], // ABD
    '643': [3, 2],    // SSCB (Bakü / Grozni)
    '862': [2, 1],    // Venezuela
    '364': [2, 1],    // İran (Abadan)
    '368': [2],       // Irak (Kerkük)
    '642': [2],       // Romanya (Ploiești)
    '484': [2],       // Meksika
    '360': [2],       // Endonezya
    '031': [2],       // Azerbaycan (bağımsız ise)
    '170': [1],       // Kolombiya
    '604': [1],       // Peru
    '818': [1],       // Mısır (Süveyş)
    '276': [1],       // Almanya (Leuna sentetik yakıt)
  },
  WW2_1939: {
    '840': [3, 2, 1], // ABD
    '643': [3, 2],    // SSCB
    '862': [2, 1],    // Venezuela
    '364': [2, 1],    // İran
    '368': [2],       // Irak
    '642': [2],       // Romanya
    '484': [2],       // Meksika
    '360': [2],       // Endonezya
    '682': [1],       // Suudi Arabistan (1938 ticari keşif)
    '031': [2],       // Azerbaycan
    '170': [1],       // Kolombiya
    '604': [1],       // Peru
    '818': [1],       // Mısır
    '276': [1],       // Almanya (sentetik kömür-petrol)
  },
  COLD_WAR_1950: {
    '840': [3, 3, 2], // ABD
    '643': [3, 2, 1], // SSCB
    '862': [2, 2],    // Venezuela
    '682': [2, 1],    // Suudi Arabistan
    '364': [2, 1],    // İran
    '368': [2],       // Irak
    '642': [2],       // Romanya
    '484': [2],       // Meksika
    '360': [2],       // Endonezya
    '124': [2],       // Kanada (Leduc 1947)
    '031': [2],       // Azerbaycan
    '156': [1],       // Çin
    '032': [1],       // Arjantin
    '170': [1],       // Kolombiya
    '604': [1],       // Peru
    '818': [1],       // Mısır
    '276': [1],       // Almanya
  },
  MODERN_2026: {
    '840': [4, 3, 2], // ABD
    '643': [4, 3, 2], // Rusya
    '682': [4, 3, 2], // Suudi Arabistan
    '364': [3, 2],    // İran
    '368': [3, 2],    // Irak
    '862': [3, 2],    // Venezuela
    '124': [3, 2],    // Kanada
    '156': [3, 2],    // Çin (büyük rafineri kapasitesi)
    '076': [2, 2],    // Brezilya
    '566': [2, 1],    // Nijerya
    '012': [2, 1],    // Cezayir
    '434': [2, 1],    // Libya
    '578': [2, 2],    // Norveç
    '398': [2, 1],    // Kazakistan
    '031': [2, 1],    // Azerbaycan
    '484': [2, 1],    // Meksika
    '360': [2, 1],    // Endonezya
    '826': [2],       // Birleşik Krallık (Kuzey Denizi)
    '642': [2],       // Romanya
    '458': [2],       // Malezya
    '024': [2],       // Angola
    '818': [1],       // Mısır
    '170': [1],       // Kolombiya
    '032': [1],       // Arjantin
    '604': [1],       // Peru
    '276': [1],       // Almanya (ithal ham petrol rafinajı)
    '250': [1],       // Fransa (rafinaj)
    '380': [1],       // İtalya (rafinaj)
    '392': [1],       // Japonya (rafinaj)
    '792': [1],       // Türkiye (Tüpraş / Batman & İzmir rafinaj kapasitesi)
  },
};

const STRATEGIC_IMPORTER_IDS = new Set(['826', '250', '380', '392', '276', '792']);

export function getOilEraTier(gameMode?: GameModeId | string): OilEraTier {
  switch (gameMode) {
    case 'EMPIRES_1440':
    case 'EMPIRES_1512':
    case 'EMPIRES_1683':
    case 'VICTORIA_1836':
      return 'PRE_OIL';
    case 'SICK_MAN_1876':
      return 'PIONEER_1876';
    case 'GREAT_WAR_1914':
      return 'WW1_1914';
    case 'WW2_1934':
      return 'INTERWAR_1934';
    case 'WW2_1939':
      return 'WW2_1939';
    case 'COLD_WAR_1950':
      return 'COLD_WAR_1950';
    case 'POST_SOVIET_1991':
    case 'STANDARD_2026':
    default:
      return 'MODERN_2026';
  }
}

/**
 * Returns whether a province's PETROL/DOGALGAZ deposit is commercially active in `gameMode`.
 * - Pre-oil eras (1440–1836) always return false.
 * - Modern era (1991/2026) activates all PETROL/DOGALGAZ provinces.
 * - Real-world ISO provinces (`^\d{3}(_|$)`) in 1876–1950 are STRICTLY allowlisted by
 *   commercial discovery decade so unhistorical dense sub-districts, Sudan, Palestine,
 *   Saudi Riyadh pre-1950, North Sea, Libya, Algeria, Nigeria, and Brazil return false.
 * - Synthetic/test provinces (non-ISO IDs) return true from 1876+.
 */
export function isOilProvinceActiveInEra(
  territory: Pick<Territory, 'id' | 'resource'>,
  gameMode?: GameModeId | string
): boolean {
  if (territory.resource !== 'PETROL' && territory.resource !== 'DOGALGAZ') {
    return false;
  }
  const tier = getOilEraTier(gameMode);
  if (tier === 'PRE_OIL') return false;
  if (tier === 'MODERN_2026') return true;
  const id = (territory.id || '').toUpperCase();
  if (!REAL_ISO_PROVINCE_RE.test(id)) return true;

  if (!id.includes('_')) {
    return ACTIVE_BASE_IDS_BY_TIER[tier].has(id);
  }
  const parts = id.split('_');
  const activeSuffixes = ACTIVE_SUFFIXES_BY_TIER[tier];
  for (let i = 1; i < parts.length; i++) {
    if (activeSuffixes.has(parts[i])) return true;
  }
  return false;
}

/**
 * Selects the exact territories and levels where a nation should receive historical starting
 * oilRefinery buildings at scenario creation. Non-oil countries (such as Turkey in 1440–1950)
 * receive an empty list and produce 0/ay domestically until they build/conquer oil assets.
 */
export function getHistoricalStartingRefineryTargets(params: {
  nationId: string;
  ownedProvinces: Territory[];
  gameMode?: GameModeId | string;
}): Array<{ province: Territory; level: number }> {
  const { nationId, ownedProvinces, gameMode } = params;
  if (!nationId || ownedProvinces.length === 0) return [];
  const tier = getOilEraTier(gameMode);
  if (tier === 'PRE_OIL') return [];

  const desiredLevels = HISTORICAL_REFINERY_LEVELS[tier][nationId];
  if (!desiredLevels || desiredLevels.length === 0) return [];

  const activeOilProvs = ownedProvinces.filter((t) =>
    isOilProvinceActiveInEra(t, gameMode)
  );
  const nonOilProvs = ownedProvinces.filter(
    (t) => !isOilProvinceActiveInEra(t, gameMode)
  );
  const candidates = [...activeOilProvs, ...nonOilProvs];
  const targets: Array<{ province: Territory; level: number }> = [];

  for (let i = 0; i < desiredLevels.length; i++) {
    const prov = candidates[Math.min(i, candidates.length - 1)];
    if (!prov) break;
    targets.push({ province: prov, level: desiredLevels[i] });
  }
  return targets;
}

export interface HistoricalMonthlyOilBreakdown {
  oilMonthly: number;
  factoryOilMonthly: number;
  activeOilProvinceCount: number;
  provinceOilMonthly: number;
  eraTier: OilEraTier;
}

/**
 * Single authoritative formula for a nation's domestic monthly oil production.
 * Zero fake base trickle (+2), zero generic non-oil trade bonus, zero Math.max(1, ...) floor.
 */
export function computeHistoricalMonthlyOilProduction(params: {
  nationId: string;
  territories: Record<string, Territory> | Territory[];
  gameMode?: GameModeId | string;
  energyProductionMult?: number;
}): HistoricalMonthlyOilBreakdown {
  const tier = getOilEraTier(params.gameMode);
  if (!params.nationId || tier === 'PRE_OIL') {
    return {
      oilMonthly: 0,
      factoryOilMonthly: 0,
      activeOilProvinceCount: 0,
      provinceOilMonthly: 0,
      eraTier: tier,
    };
  }

  let factoryOilMonthly = 0;
  let activeOilProvinceCount = 0;

  const visit = (t: Territory | undefined) => {
    if (!t || t.ownerId !== params.nationId || t.isOccupied || t.rebelHeld) return;
    const rLvl = t.buildings?.oilRefinery ?? 0;
    if (Number.isFinite(rLvl) && rLvl > 0) {
      factoryOilMonthly += refineryMonthlyForLevel(rLvl);
    }
    if (isOilProvinceActiveInEra(t, params.gameMode)) {
      activeOilProvinceCount += t.isDenseSubDistrict ? 0.3 : 1;
    }
  };

  if (Array.isArray(params.territories)) {
    for (let i = 0; i < params.territories.length; i++) visit(params.territories[i]);
  } else {
    for (const tid in params.territories) visit(params.territories[tid]);
  }

  const provinceOilMonthly = activeOilProvinceCount * 4;
  const rawMult = params.energyProductionMult ?? 1;
  const safeMult = Number.isFinite(rawMult) ? Math.max(0.55, Math.min(1.15, rawMult)) : 1;
  const oilMonthly = Math.max(0, Math.round((factoryOilMonthly + provinceOilMonthly) * safeMult));

  return {
    oilMonthly,
    factoryOilMonthly,
    activeOilProvinceCount,
    provinceOilMonthly,
    eraTier: tier,
  };
}

/**
 * Computes historically realistic starting oil reserves at scenario start.
 * Oil producers start around 65% capacity; non-oil nations hold modest strategic import reserves
 * (never inflated production). Pre-oil eras start at 0.
 */
export function computeHistoricalStartingOilStockpile(params: {
  nation: Pick<Nation, 'id'>;
  ownedProvinces: Territory[];
  maxOilCapacity: number;
  gameMode?: GameModeId | string;
}): number {
  const tier = getOilEraTier(params.gameMode);
  const safeCap = Math.max(0, Math.round(params.maxOilCapacity));
  if (tier === 'PRE_OIL' || safeCap <= 0) return 0;

  const prod = computeHistoricalMonthlyOilProduction({
    nationId: params.nation.id,
    territories: params.ownedProvinces,
    gameMode: params.gameMode,
  });

  if (prod.oilMonthly > 0) {
    const ratio = tier === 'PIONEER_1876' ? 0.45 : 0.65;
    return Math.min(safeCap, Math.round(safeCap * ratio));
  }
  if (tier === 'PIONEER_1876') {
    return Math.min(safeCap, Math.round(safeCap * 0.1));
  }
  if (tier === 'MODERN_2026') {
    return Math.min(safeCap, Math.round(safeCap * 0.35));
  }
  const importRatio = STRATEGIC_IMPORTER_IDS.has(params.nation.id) ? 0.3 : 0.2;
  return Math.min(safeCap, Math.round(safeCap * importRatio));
}
