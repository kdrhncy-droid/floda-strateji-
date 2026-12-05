import { TerrainType } from '../../types/game';
import { HISTORICAL_LEADERS_1934 } from '../../data/historicalLeaders1934';
import {
  HISTORICAL_RULERS_1512,
  HISTORICAL_RULERS_1876,
} from '../../data/historicalRulers1512And1876';
import { HISTORICAL_RULERS_1683 } from '../../data/historicalRulers1683';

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

export function getNationRulerName(
  nationId: string,
  gameMode: string = 'EMPIRES_1440'
): string {
  if (gameMode === 'EMPIRES_1512') {
    const preset1512 = HISTORICAL_RULERS_1512[nationId]?.[0];
    if (preset1512) return `${preset1512.title} ${preset1512.name}`.trim();
    return 'Hükümdar';
  }
  if (gameMode === 'EMPIRES_1683') {
    const preset1683 = HISTORICAL_RULERS_1683[nationId]?.[0];
    if (preset1683) return `${preset1683.title} ${preset1683.name}`.trim();
    return 'Hükümdar';
  }
  if (gameMode === 'SICK_MAN_1876') {
    const preset1876 = HISTORICAL_RULERS_1876[nationId]?.[0];
    if (preset1876) return `${preset1876.title} ${preset1876.name}`.trim();
    return 'Devlet Başkanı';
  }
  if (gameMode === 'WW2_1934') {
    const preset1934 = HISTORICAL_LEADERS_1934[nationId]?.[0];
    if (preset1934) return `${preset1934.title} ${preset1934.name}`.trim();
    return 'Devlet Başkanı';
  }
  if (gameMode === 'EMPIRES_1440') {
    switch (nationId) {
      case '792':
        return 'Sultan II. Murad Han';
      case '300':
        return 'İmparator VIII. İoannis Paleologos';
      case '818':
        return 'Sultan Seyfeddin Çakmak';
      case '031':
        return 'Cihan Şah (Karakoyunlu)';
      case '682':
        return 'Emir Seyfeddin (Necid & Hürmüz)';
      case '348':
        return 'Kral I. Ulászló & János Hunyadi';
      case '364':
        return 'Sultan Şahruh Mirza';
      case '860':
        return 'Ebu’l-Hayr Han (Özbek & Çağatay)';
      case '643':
        return 'Büyük Knez II. Vasili (Moskova)';
      case '902':
        return 'Uluğ Muhammed Han (Büyük Orda & Kazan)';
      case '903':
        return 'Hacı Muhammed Han (Sibir)';
      case '804':
        return 'Hacı I. Giray Han (Kırım)';
      case '380':
        return 'Dük Francesco Foscari (Venedik)';
      case '276':
        return 'İmparator III. Friedrich (Habsburg)';
      case '040':
        return 'Arşidük III. Friedrich (Avusturya)';
      case '616':
        return 'Kral III. Władysław (Lehistan)';
      case '440':
        return 'Büyük Dük IV. Kazimir (Litvanya)';
      case '428':
        return 'Üstat Konrad von Erlichshausen (Töton)';
      case '250':
        return 'Kral VII. Charles (Valois)';
      case '826':
        return 'Kral VI. Henry (Lancaster)';
      case '905':
        return 'Kral II. James (Stuart)';
      case '724':
        return 'Kral II. Juan (Kastilya & Aragon)';
      case '620':
        return 'Kral V. Afonso (Portekiz)';
      case '012':
        return 'Sultan Ebu Said Osman (Mağrip)';
      case '752':
        return 'Kral Bavyeralı Christopher (Kalmar)';
      case '356':
        return 'Sultan Alaaddin Alem Şah (Delhi)';
      case '904':
        return 'İmparator II. Deva Raya (Vijayanagara)';
      case '050':
        return 'Sultan Nasiruddin Mahmud (Bengal)';
      case '156':
        return 'İmparator Zhengtong (Büyük Ming)';
      case '392':
        return 'Şogun Ashikaga Yoshinori';
      case '410':
        return 'Kral Büyük Sejong (Joseon)';
      case '076':
        return 'Sapa İnka Pachacuti';
      default:
        return 'Hükümdar';
    }
  }
  return 'Başkomutan';
}
