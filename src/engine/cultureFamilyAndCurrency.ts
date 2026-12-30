import { CULTURES, resolveTerritoryCulture } from '../data/religionAndCultureData';
import type { CultureId, GameModeId, Nation, Territory } from '../types/game';

export type CultureFamilyId =
  | 'TURKIC_ALTAIC'
  | 'MEDITERRANEAN_LATIN'
  | 'SEMITIC_IRANIC'
  | 'NORTHERN_EUROPEAN'
  | 'EAST_ASIAN'
  | 'AMERICAS_INDIGENOUS';

export interface CultureFamilyDefinition {
  id: CultureFamilyId;
  name: string;
  color: string;
  description: string;
  members: CultureId[];
}

export const CULTURE_FAMILIES: readonly CultureFamilyDefinition[] = [
  {
    id: 'TURKIC_ALTAIC',
    name: 'Türk & Altay Ailesi',
    color: '#ef4444',
    description: 'Oğuz, Anadolu ve Avrasya bozkır devlet geleneklerini kapsar.',
    members: ['TURKIC_OGHUZ', 'MONGOL_STEPPE'],
  },
  {
    id: 'MEDITERRANEAN_LATIN',
    name: 'Akdeniz & Latin Ailesi',
    color: '#f59e0b',
    description: 'Latin, Romen ve Doğu Akdeniz denizci kültür havzası.',
    members: ['ROMANCE_LATIN', 'GREEK_BYZANTINE'],
  },
  {
    id: 'SEMITIC_IRANIC',
    name: 'Ortadoğu & İranî Aile',
    color: '#10b981',
    description: 'Mezopotamya, Levant, Mağrip ve İran yüksek kültür coğrafyası.',
    members: ['ARABIC_LEVANT', 'PERSIAN_IRANIC'],
  },
  {
    id: 'NORTHERN_EUROPEAN',
    name: 'Cermen & Slav Ailesi',
    color: '#3b82f6',
    description: 'Orta, Kuzey ve Doğu Avrupa sanayi ve imparatorluk gelenekleri.',
    members: ['GERMANIC_CENTRAL', 'SLAVIC_EAST_SOUTH'],
  },
  {
    id: 'EAST_ASIAN',
    name: 'Doğu Asya Ailesi',
    color: '#ec4899',
    description: 'Çin imparatorluk geleneği ve Pasifik ada kültürleri.',
    members: ['SINIC_HAN', 'JAPANESE_YAMATO'],
  },
  {
    id: 'AMERICAS_INDIGENOUS',
    name: 'Amerika Yerli Ailesi',
    color: '#84cc16',
    description: 'Mezoamerika ve And uygarlık mirası.',
    members: ['AMERINDIAN'],
  },
];

export interface CultureFamilyStatRow {
  id: CultureFamilyId;
  name: string;
  color: string;
  description: string;
  memberCultureIds: CultureId[];
  population: number;
  provinceCount: number;
  nationCount: number;
  worldSharePct: number;
}

export interface CultureDetailStatRow {
  id: CultureId;
  name: string;
  familyId: CultureFamilyId;
  familyName: string;
  color: string;
  population: number;
  provinceCount: number;
  nationCount: number;
  worldSharePct: number;
}

export interface CultureFamilyReport {
  totalWorldPopulation: number;
  totalProvinces: number;
  families: CultureFamilyStatRow[];
  cultures: CultureDetailStatRow[];
}

export function getCultureFamilyForCulture(cultureId: CultureId): CultureFamilyDefinition {
  return (
    CULTURE_FAMILIES.find((fam) => fam.members.includes(cultureId)) ||
    CULTURE_FAMILIES[0]
  );
}

function resolveSafeCulture(terr: Territory, owner?: Nation): CultureId {
  if (terr.culture && CULTURES[terr.culture]) return terr.culture;
  const oId = terr.ownerId;
  const lon = terr.centroid?.[0] ?? 0;
  const lat = terr.centroid?.[1] ?? 0;
  // Refine geographic regions not listed explicitly in resolveTerritoryCulture
  if (oId === '826' || oId === '372' || oId === '752' || oId === '208' || oId === '578' || oId === '246') {
    return 'GERMANIC_CENTRAL';
  }
  if (oId === '410' || oId === '408' || oId === '704' || oId === '764' || oId === '104' || oId === '116') {
    return 'SINIC_HAN';
  }
  if (oId === '356' || oId === '904' || oId === '050' || oId === '586') {
    return 'PERSIAN_IRANIC';
  }
  if (oId === '360' || oId === '458' || oId === '608') {
    return 'JAPANESE_YAMATO';
  }
  const resolved = resolveTerritoryCulture(terr, owner);
  if (resolved && CULTURES[resolved] && !(resolved === 'TURKIC_OGHUZ' && !terr.culture && !owner?.primaryCulture && oId !== '792' && oId !== '031')) {
    return resolved;
  }
  if (lon >= -12 && lon <= 18 && lat >= 47 && lat <= 72) return 'GERMANIC_CENTRAL';
  if (lon >= -12 && lon <= 20 && lat >= 35 && lat < 47) return 'ROMANCE_LATIN';
  if (lon > 18 && lon <= 60 && lat >= 45 && lat <= 72) return 'SLAVIC_EAST_SOUTH';
  if (lon > 60 && lon <= 125 && lat >= 42 && lat <= 72) return 'MONGOL_STEPPE';
  if (lon > 95 && lon <= 145 && lat >= 10 && lat < 45) return 'SINIC_HAN';
  if (lon >= -20 && lon <= 55 && lat >= -35 && lat < 35) return 'ARABIC_LEVANT';
  if (lon <= -25) return 'AMERINDIAN';
  return resolved && CULTURES[resolved] ? resolved : 'ROMANCE_LATIN';
}

/**
 * Aggregates world provinces and living nations into both Culture Families and individual Cultures.
 */
export function computeCultureFamilyReport(
  territories: Record<string, Territory>,
  nations: Record<string, Nation>
): CultureFamilyReport {
  const culturePop = new Map<CultureId, number>();
  const cultureProvs = new Map<CultureId, number>();
  const cultureNations = new Map<CultureId, Set<string>>();
  const nationCulturePop = new Map<string, Map<CultureId, number>>();

  let totalWorldPopulation = 0;
  let totalProvinces = 0;

  for (const terr of Object.values(territories)) {
    if (!terr) continue;
    const owner = nations[terr.ownerId];
    const cid = resolveSafeCulture(terr, owner);
    const pop = Math.max(0, terr.population || 0);
    totalWorldPopulation += pop;
    totalProvinces += 1;
    culturePop.set(cid, (culturePop.get(cid) || 0) + pop);
    cultureProvs.set(cid, (cultureProvs.get(cid) || 0) + 1);
    if (terr.ownerId) {
      let byCulture = nationCulturePop.get(terr.ownerId);
      if (!byCulture) {
        byCulture = new Map<CultureId, number>();
        nationCulturePop.set(terr.ownerId, byCulture);
      }
      byCulture.set(cid, (byCulture.get(cid) || 0) + Math.max(1, pop));
    }
  }

  for (const nation of Object.values(nations)) {
    if (!nation || nation.isEliminated) continue;
    let cid: CultureId | undefined =
      nation.primaryCulture && CULTURES[nation.primaryCulture]
        ? nation.primaryCulture
        : undefined;
    if (!cid) {
      const byCulture = nationCulturePop.get(nation.id);
      if (byCulture) {
        let bestPop = -1;
        for (const [candidate, p] of byCulture.entries()) {
          if (p > bestPop) {
            bestPop = p;
            cid = candidate;
          }
        }
      }
    }
    const finalCid: CultureId = cid || 'ROMANCE_LATIN';
    const set = cultureNations.get(finalCid) || new Set<string>();
    set.add(nation.id);
    cultureNations.set(finalCid, set);
  }

  const safePop = Math.max(1, totalWorldPopulation);

  const cultures: CultureDetailStatRow[] = (Object.keys(CULTURES) as CultureId[])
    .map((cid) => {
      const meta = CULTURES[cid];
      const fam = getCultureFamilyForCulture(cid);
      const pop = culturePop.get(cid) || 0;
      const provCount = cultureProvs.get(cid) || 0;
      const nationCount = cultureNations.get(cid)?.size || 0;
      return {
        id: cid,
        name: meta.name,
        familyId: fam.id,
        familyName: fam.name,
        color: meta.color,
        population: Math.round(pop),
        provinceCount: provCount,
        nationCount,
        worldSharePct: Number(((pop / safePop) * 100).toFixed(1)),
      };
    })
    .filter((c) => c.provinceCount > 0 || c.nationCount > 0)
    .sort((a, b) => b.population - a.population);

  const families: CultureFamilyStatRow[] = CULTURE_FAMILIES.map((fam) => {
    let pop = 0;
    let provs = 0;
    const nationSet = new Set<string>();
    for (const cid of fam.members) {
      pop += culturePop.get(cid) || 0;
      provs += cultureProvs.get(cid) || 0;
      const ns = cultureNations.get(cid);
      if (ns) ns.forEach((id) => nationSet.add(id));
    }
    return {
      id: fam.id,
      name: fam.name,
      color: fam.color,
      description: fam.description,
      memberCultureIds: fam.members,
      population: Math.round(pop),
      provinceCount: provs,
      nationCount: nationSet.size,
      worldSharePct: Number(((pop / safePop) * 100).toFixed(1)),
    };
  })
    .filter((f) => f.provinceCount > 0 || f.nationCount > 0)
    .sort((a, b) => b.population - a.population);

  return {
    totalWorldPopulation: Math.round(totalWorldPopulation),
    totalProvinces,
    families,
    cultures,
  };
}

export interface NationCurrencyInfo {
  name: string;
  symbol: string;
  code: string;
  eraNote: string;
}

export interface NationCurrencyReport {
  currency: NationCurrencyInfo;
  strengthIndex: number; // 0..100
  statusLabel: 'Çok Güçlü' | 'İstikrarlı' | 'Enflasyon Baskısı' | 'Zayıf';
  inflationPct: number;
  creditScore: number;
}

const EUROZONE_2026_IDS = new Set([
  '250', '276', '380', '724', '620', '528', '056', '040', '300', '246', '372', '191',
]);

/**
 * Resolves an authentic historical or modern currency name + symbol for any nation & scenario.
 */
export function resolveNationCurrency(
  nationId: string,
  gameMode: GameModeId
): NationCurrencyInfo {
  const isMedieval =
    gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683';
  const isLateEmpire = gameMode === 'SICK_MAN_1876';
  const isModern2026 = gameMode === 'STANDARD_2026';

  if (nationId === '792') {
    if (isMedieval) {
      return { name: 'Osmanlı Akçesi', symbol: 'Aq', code: 'AKÇ', eraNote: 'Gümüş Darphane Sikkesi' };
    }
    if (isLateEmpire) {
      return { name: 'Osmanlı Lirası', symbol: '₤O', code: 'OTL', eraNote: 'Mecidiye Altın Standardı' };
    }
    return { name: 'Türk Lirası', symbol: '₺', code: 'TRY', eraNote: 'Cumhuriyet Merkez Bankası' };
  }

  if (isModern2026 && EUROZONE_2026_IDS.has(nationId)) {
    return { name: 'Euro', symbol: '€', code: 'EUR', eraNote: 'Avrupa Ortak Para Birimi' };
  }

  switch (nationId) {
    case '826':
      return { name: 'İngiliz Sterlini', symbol: '£', code: 'GBP', eraNote: isMedieval ? 'Kraliyet Gümüş Poundu' : 'Londra Rezerv Parası' };
    case '840':
      return { name: 'ABD Doları', symbol: '$', code: 'USD', eraNote: 'Küresel Rezerv Para Birimi' };
    case '643':
      return { name: 'Rus Rublesi', symbol: '₽', code: 'RUB', eraNote: isMedieval ? 'Knezlik Gümüş Rublesi' : 'Merkez Rezerv Parası' };
    case '276':
      return isMedieval
        ? { name: 'İmparatorluk Taleri', symbol: 'Th', code: 'TLR', eraNote: 'Cermen Gümüş Sikkesi' }
        : { name: 'Alman Markı', symbol: 'ℳ', code: 'DEM', eraNote: 'Sanayi Altın Markı' };
    case '250':
      return isMedieval
        ? { name: 'Fransız Livresi', symbol: '₶', code: 'LIV', eraNote: 'Kraliyet Hazinesi Sikkesi' }
        : { name: 'Fransız Frangı', symbol: '₣', code: 'FRF', eraNote: 'Latin Para Birliği' };
    case '380':
      return isMedieval
        ? { name: 'Venedik Dukası', symbol: 'Ð', code: 'DUC', eraNote: 'Akdeniz Altın Ticaret Sikkesi' }
        : { name: 'İtalyan Lireti', symbol: '₤', code: 'ITL', eraNote: 'Ulusal Para Birimi' };
    case '724':
      return isMedieval
        ? { name: 'İspanyol Reali', symbol: 'R', code: 'ESP', eraNote: 'Kraliyet Gümüş Sikkesi' }
        : { name: 'İspanyol Pesetası', symbol: '₧', code: 'ESP', eraNote: 'Ulusal Para Birimi' };
    case '156':
      return isMedieval || isLateEmpire
        ? { name: 'Gümüş Tael', symbol: '兩', code: 'TAE', eraNote: 'İmparatorluk Gümüş Külçesi' }
        : { name: 'Çin Yuanı', symbol: '¥', code: 'CNY', eraNote: 'Renminbi Merkez Bankası' };
    case '392':
      return isMedieval
        ? { name: 'Altın Koban', symbol: '両', code: 'KOB', eraNote: 'Şogunluk Altın Sikkesi' }
        : { name: 'Japon Yeni', symbol: '¥', code: 'JPY', eraNote: 'Pasifik Rezerv Parası' };
    case '040':
      return { name: 'Avusturya Florini', symbol: 'ƒ', code: 'FLR', eraNote: 'Habsburg Darphanesi' };
    case '364':
      return { name: isMedieval ? 'Safevi Tümeni' : 'İran Riyali', symbol: '﷼', code: 'IRR', eraNote: 'Şahlık Hazinesi' };
    case '818':
      return { name: isMedieval ? 'Memlük Dinarı' : 'Mısır Lirası', symbol: 'E£', code: 'EGP', eraNote: 'Nil Ticaret Parası' };
    case '300':
      return { name: isMedieval ? 'Bizans Hyperpyronu' : 'Yunan Drahmisi', symbol: '₯', code: 'GRD', eraNote: 'Ege Ticaret Sikkesi' };
    case '616':
      return { name: 'Polonya Zlotisi', symbol: 'zł', code: 'PLN', eraNote: 'Kraliyet Hazinesi' };
    case '356':
      return { name: 'Hint Rupisi', symbol: '₹', code: 'INR', eraNote: 'Alt Kıta Ticaret Parası' };
    case '076':
      return { name: 'Brezilya Reali', symbol: 'R$', code: 'BRL', eraNote: 'Güney Amerika Parası' };
    default:
      return isMedieval
        ? { name: 'Altın Duka', symbol: '◈', code: 'GLD', eraNote: 'Tarihî Sikke Standardı' }
        : { name: 'Ulusal Para', symbol: '¤', code: 'NAT', eraNote: 'Merkez Bankası Rezervi' };
  }
}

export function computeNationCurrencyReport(
  nation: Pick<Nation, 'id' | 'inflation' | 'stability' | 'treasury' | 'creditScore'>,
  gameMode: GameModeId
): NationCurrencyReport {
  const currency = resolveNationCurrency(nation.id, gameMode);
  const inflationPct = Math.max(0, Number((nation.inflation || 0).toFixed(1)));
  const stability = Math.max(0, Math.min(100, nation.stability ?? 70));
  const creditScore = Math.max(10, Math.min(100, nation.creditScore ?? 70));
  const treasuryBonus = nation.treasury >= 5000 ? 8 : nation.treasury >= 1500 ? 4 : -6;

  const rawStrength =
    55 +
    (stability - 50) * 0.42 +
    (creditScore - 60) * 0.35 -
    inflationPct * 1.45 +
    treasuryBonus;

  const strengthIndex = Math.max(8, Math.min(100, Math.round(rawStrength)));

  const statusLabel: NationCurrencyReport['statusLabel'] =
    strengthIndex >= 78
      ? 'Çok Güçlü'
      : strengthIndex >= 56
      ? 'İstikrarlı'
      : strengthIndex >= 36
      ? 'Enflasyon Baskısı'
      : 'Zayıf';

  return {
    currency,
    strengthIndex,
    statusLabel,
    inflationPct,
    creditScore,
  };
}
