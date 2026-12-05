import { COMMANDERS } from '../../data/world2026Data';
import { HISTORICAL_AI_LORDS_1683 } from '../../data/historicalRulers1683';
import { Nation, TerrainType, Territory } from '../../types/game';
import { getNationRulerName as resolveCoreNationRulerName } from './terrainAndRulerHelpers';

// ==========================================
// 1. GEOGRAPHY & PROVINCE TERRAIN METADATA
// ==========================================

export interface TerrainMetadata {
  id: TerrainType;
  name: string;
  color: string;
  defenseBonusPct: number;
  armorAttackBonusPct: number;
  summary: string;
}

export const TERRAIN_INFO: Record<TerrainType, TerrainMetadata> = {
  OVA: {
    id: 'OVA',
    name: 'Geniş Ova & Bozkır',
    color: '#4ADE80',
    defenseBonusPct: 0,
    armorAttackBonusPct: 18,
    summary: 'Zırhlı / Süvari Taarruzu +%18 · Yüksek Tarım & Nüfus',
  },
  DAGLIK: {
    id: 'DAGLIK',
    name: 'Sarp Dağlık Geçit',
    color: '#78716C',
    defenseBonusPct: 30,
    armorAttackBonusPct: -10,
    summary: 'Savunma +%30 · Kuşatması Zor Doğal Tahkimat',
  },
  ORMAN: {
    id: 'ORMAN',
    name: 'Sık Ormanlık Havza',
    color: '#15803D',
    defenseBonusPct: 16,
    armorAttackBonusPct: -5,
    summary: 'Piyade Savunması +%16 · Pusu Avantajı',
  },
  COL: {
    id: 'COL',
    name: 'Kurak Çöl & Plato',
    color: '#FBBF24',
    defenseBonusPct: 8,
    armorAttackBonusPct: 10,
    summary: 'Savunma +%8 · Açık Manevra +%10',
  },
  METROPOL: {
    id: 'METROPOL',
    name: 'Büyük Metropol & Liman',
    color: '#38BDF8',
    defenseBonusPct: 22,
    armorAttackBonusPct: 0,
    summary: 'Şehir Savunması +%22 · Yüksek Ticaret & Vergi',
  },
};

export function determineProvinceTerrain(
  id: string,
  name: string,
  lon: number,
  lat: number,
  isCapital?: boolean,
  baseGdp?: number
): TerrainType {
  const lower = name.toLowerCase();
  if (
    lower.includes('istanbul') ||
    lower.includes('tokyo') ||
    lower.includes('new york') ||
    lower.includes('londra') ||
    lower.includes('paris') ||
    lower.includes('şanghay') ||
    (isCapital && (baseGdp || 0) >= 180)
  ) {
    return 'METROPOL';
  }

  if (
    lower.includes('erzurum') ||
    lower.includes('trabzon') ||
    lower.includes('kafkas') ||
    lower.includes('tibet') ||
    lower.includes('isviçre') ||
    lower.includes('afgan') ||
    lower.includes('iran') ||
    lower.includes('and') ||
    lower.includes('alp')
  ) {
    return 'DAGLIK';
  }

  if (
    (lat >= 14 && lat <= 33 && lon >= -15 && lon <= 58) ||
    (lat <= -18 && lat >= -30 && lon >= 115 && lon <= 145)
  ) {
    return 'COL';
  }

  if (
    (lat >= 52 && lon >= 10) ||
    (lat >= -12 && lat <= 8 && (lon <= -45 || (lon >= 10 && lon <= 30)))
  ) {
    return 'ORMAN';
  }

  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 100;
  }
  if (hash < 28) return 'DAGLIK';
  if (hash < 54) return 'ORMAN';
  return 'OVA';
}

// ==========================================
// 2. HISTORICAL RULERS & REALM NOTABLE LORDS
// ==========================================

export function getNationRulerName(
  nationId: string,
  gameMode: string = 'EMPIRES_1440'
): string {
  return resolveCoreNationRulerName(nationId, gameMode);
}

const HISTORICAL_AI_LORDS: Record<string, string[]> = {
  '792': ['Çandarlı Halil Paşa', 'Zağanos Paşa', 'Turahan Bey'],
  '300': [
    'Megas Doux Loukas Notaras',
    'Giovanni Giustiniani',
    'Konstantinos Paleologos',
  ],
  '818': ['Emir Seyfeddin İnal (Atabey)', 'Emir Canbulat', 'Emir Hoşkadem'],
  '031': ['Uzun Hasan Bey', 'Pir Budak', 'Hasan Ali'],
  '348': ['János Hunyadi (Naib & Komutan)', 'Mihály Szilágyi', 'Pál Kinizsi'],
  '364': ['Uluğ Bey (Semerkant)', 'Abdüllatif Mirza', 'Babür Mirza'],
  '643': ['Knez Dmitri Şemyaka', 'Daniil Holmski', 'İvan Vasilyeviç'],
  '902': ['Mahmudek Han', 'Seyid Ahmed Han', 'Kasım Han'],
  '903': ['İbak Han', 'Mahmud Hoca', 'Mar Han'],
  '804': ['Nur Devlet Giray', 'Mengli Giray', 'Şirin Beyi Eminek'],
  '380': ['Amiral Luigi Loredan', 'Komutan Alvise Diedo', 'Francesco Sforza'],
  '276': [
    'Albrecht von Brandenburg',
    'Friedrich von Sachsen',
    'Kont Ulrich von Cilli',
  ],
  '616': ['Zbigniew Oleśnicki', 'Jan Tarnowski', 'Piotr Odrowąż'],
  '440': ['Jonas Goštautas', 'Mykolas Kęsgaila', 'Radvila Astikas'],
  '250': ['Arthur de Richemont', 'Jean de Dunois', 'Kont Jean Bureau'],
  '826': [
    'Richard Plantagenet (York)',
    'Edmund Beaufort (Somerset)',
    'John Talbot',
  ],
  '905': ['William Douglas', 'Alexander Livingston', 'Lord James Hamilton'],
  '724': ['Don Álvaro de Luna', 'İnfante Enrique', 'Rodrigo Manrique'],
  '620': ['Prens Denizci Henrique', 'Dük Pedro de Coimbra'],
  '012': ['Emir Abdülhak el-Merînî', 'Abu Faris Abdülaziz'],
  '752': ['Karl Knutsson Bonde', 'Sten Sture'],
  '356': ['Behlül Han Lûdî', 'Mahmud Şah Şarkî'],
  '904': ['Mallikarjuna Raya', 'Alauddin II. Bahmani'],
  '156': ['General Yu Qian', 'Mareşal Zhang Fu', 'Amiral Wang Jinghong'],
  '392': ['Hosokawa Katsumoto', 'Yamana Sōzen'],
};

const HISTORICAL_AI_LORDS_1512: Record<string, string[]> = {
  '792': ['Hadım Sinan Paşa', 'Pîrî Mehmed Paşa', 'Bıyıklı Mehmed Paşa'],
  '364': ['Ustaclu Muhammed Han', 'Div Sultan Rumlu', 'Çuha Sultan'],
  '818': ['Emir Tomanbay', 'Hayır Bey (Halep)', 'Canbirdi Gazâlî'],
  '004': ['Hümayun Mirza', 'Bayram Han', 'Kasım Bey'],
  '643': ['Knez Mihail Glinski', 'Daniil Şçenya', 'İvan Obolenski'],
  '724': ['Gonzalo Fernández de Córdoba', 'Fadrique Álvarez de Toledo', 'Hernán Cortés'],
  '620': ['Afonso de Albuquerque', 'Francisco de Almeida', 'Duarte Pacheco'],
  '250': ['Gaston de Foix', 'Şövalye Bayard', 'Jacques de La Palice'],
  '276': ['Georg von Frundsberg', 'Götz von Berlichingen', 'Franz von Sickingen'],
};

const HISTORICAL_AI_LORDS_1876: Record<string, string[]> = {
  '792': ['Gazi Osman Paşa', 'Gazi Ahmed Muhtar Paşa', 'Midhat Paşa'],
  '643': ['Mihail Skobelev', 'İosif Gurko', 'Mihail Loris-Melikov'],
  '276': ['Otto von Bismarck', 'Helmuth von Moltke', 'Albrecht von Roon'],
  '040': ['Kont Gyula Andrássy', 'Arşidük Albrecht', 'Eduard Taaffe'],
  '826': ['Benjamin Disraeli', 'Garnet Wolseley', 'Frederick Roberts'],
  '250': ['Léon Gambetta', 'Patrice de MacMahon', 'Jules Ferry'],
  '380': ['Agostino Depretis', 'Enrico Cialdini', 'Francesco Crispi'],
  '840': ['William Tecumseh Sherman', 'Philip Sheridan', 'Hamilton Fish'],
  '392': ['Ōkubo Toshimichi', 'Saigō Takamori', 'Yamagata Aritomo'],
  '156': ['Li Hongzhang', 'Zuo Zongtang', 'Zeng Guoquan'],
};

/**
 * Returns the notable Pashas / Commanders serving a realm for the Diplomacy / Realm overview screen.
 */
export function getNationNotableLords(
  nation: Nation,
  ownedTerritories: Territory[],
  gameMode: string = 'EMPIRES_1440'
): string[] {
  if (nation.recruitedGeneralIds && nation.recruitedGeneralIds.length > 0) {
    return nation.recruitedGeneralIds
      .map((id) => COMMANDERS.find((c) => c.id === id)?.name)
      .filter((name): name is string => Boolean(name));
  }

  if (gameMode === 'EMPIRES_1440' && HISTORICAL_AI_LORDS[nation.id]) {
    return HISTORICAL_AI_LORDS[nation.id];
  }
  if (gameMode === 'EMPIRES_1512') {
    if (HISTORICAL_AI_LORDS_1512[nation.id]) return HISTORICAL_AI_LORDS_1512[nation.id];
    if (HISTORICAL_AI_LORDS[nation.id]) return HISTORICAL_AI_LORDS[nation.id];
  }
  if (gameMode === 'EMPIRES_1683') {
    if (HISTORICAL_AI_LORDS_1683[nation.id]) return HISTORICAL_AI_LORDS_1683[nation.id];
    if (HISTORICAL_AI_LORDS[nation.id]) return HISTORICAL_AI_LORDS[nation.id];
  }
  if (gameMode === 'SICK_MAN_1876' && HISTORICAL_AI_LORDS_1876[nation.id]) {
    return HISTORICAL_AI_LORDS_1876[nation.id];
  }

  const titleSuffix =
    gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683'
      ? 'Sancakbeyi'
      : 'Valisi';
  return ownedTerritories.slice(0, 3).map((t) => {
    const cleanProv = t.name.replace(/★|&.*$|\(.*\)/g, '').trim();
    return `${cleanProv} ${titleSuffix}`;
  });
}
