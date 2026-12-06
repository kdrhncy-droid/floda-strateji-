import {
  CoreUnitType,
  GameModeId,
  Nation,
  UnitType,
} from '../types/game';
import { getArmyGenerationInfo } from './tech/armyTiersAndReforms';

export type LandUnitLine = 'FRONTLINE' | 'FLANK' | 'SUPPORT';

export interface LandUnitEraLabels {
  name: string;
  shortName: string;
  roleLabel: string;
}

export interface LandUnitDefinition {
  id: UnitType;
  archetype: CoreUnitType;
  line: LandUnitLine;
  /** Optional military tech required to recruit this specialized unit */
  requiredTechId?: string;
  baseGoldPer1k: number;
  /** Approximate daily gold upkeep per 1,000 troops */
  dailyUpkeepPer1k: number;
  /** Training duration multiplier per 1,000 troops */
  trainingMult: number;
  baseAttack: number;
  attackPerTier: number;
  baseDefense: number;
  defensePerTier: number;
  baseSpeed: number;
  speedPerTier: number;
  /** Bonus siege wall/fortress power percentage */
  siegeBonusPct: number;
  /** Tactical specialty description shown in Military Drawer & Tech Tree */
  specialtySummary: string;
  counterBadge: string;
  era1440: LandUnitEraLabels;
  era1876?: LandUnitEraLabels;
  era1934: LandUnitEraLabels;
  era2026: LandUnitEraLabels;
}

export const ALL_LAND_UNIT_TYPES: readonly UnitType[] = [
  'infantry',
  'pikeGuard',
  'skirmisher',
  'armor',
  'lightCavalry',
  'heavyCavalry',
  'airDrone',
  'siegeEngine',
  'fieldMedic',
  'commando',
  'airDefenseUnit',
] as const;

export const LAND_UNIT_LINE_LABELS: Record<
  LandUnitLine,
  { title: string; subtitle: string }
> = {
  FRONTLINE: {
    title: '1. Hat · Piyade & Cephe',
    subtitle: 'Hattı tutan ana piyade, zırh kırıcı muhafız ve arazi keşif birimleri',
  },
  FLANK: {
    title: 'Kanat · Süvari & Zırhlı',
    subtitle: 'Yüksek hız, ani kanat baskını ve ağır yarma şok tümenleri',
  },
  SUPPORT: {
    title: '2. Hat · Topçu, Kuşatma & Destek',
    subtitle: 'Ateş desteği, kale yıkımı ve muharebe kayıp azaltıcı destek kolorduları',
  },
};

export const LAND_UNIT_CATALOG: ReadonlyArray<LandUnitDefinition> = [
  // --- LINE 1: FRONTLINE (3 Units) ---
  {
    id: 'infantry',
    archetype: 'infantry',
    line: 'FRONTLINE',
    baseGoldPer1k: 70,
    dailyUpkeepPer1k: 0.95,
    trainingMult: 2.2,
    baseAttack: 14,
    attackPerTier: 5,
    baseDefense: 16,
    defensePerTier: 5,
    baseSpeed: 4.5,
    speedPerTier: 0.4,
    siegeBonusPct: 0,
    specialtySummary: 'Dengeli maliyet ve dayanıklılıkla ana cephe hattını tutar.',
    counterBadge: 'Dengeli Ana Hat',
    era1440: {
      name: 'Nizami Piyade & Yeniçeri',
      shortName: 'Piyade',
      roleLabel: 'Hat Piyadesi',
    },
    era1876: {
      name: 'Asâkir-i Nizâmiye Piyade Alayı',
      shortName: 'Nizâmiye',
      roleLabel: '1876 Hat Piyadesi',
    },
    era1934: {
      name: 'Mavzerli Piyade Tümeni',
      shortName: 'Piyade',
      roleLabel: 'Hat Piyadesi',
    },
    era2026: {
      name: 'Motorize Piyade Tümeni',
      shortName: 'Piyade',
      roleLabel: 'Hat Piyadesi',
    },
  },
  {
    id: 'pikeGuard',
    archetype: 'infantry',
    line: 'FRONTLINE',
    baseGoldPer1k: 80,
    dailyUpkeepPer1k: 1.05,
    trainingMult: 2.4,
    baseAttack: 11,
    attackPerTier: 4,
    baseDefense: 22,
    defensePerTier: 6,
    baseSpeed: 4.1,
    speedPerTier: 0.3,
    siegeBonusPct: 0,
    specialtySummary: 'Yüksek savunma; düşman süvari ve zırhlı taarruzlarına +%35 direnç.',
    counterBadge: 'Zırh/Süvari Karşıtı',
    era1440: {
      name: 'Mızraklı & Kalkanlı Muhafız',
      shortName: 'Mızraklı',
      roleLabel: 'Ağır Savunma Piyadesi',
    },
    era1876: {
      name: 'Süngülü Nizâmiye & İstihkâm Muhafızı',
      shortName: 'Süngülü Tabya',
      roleLabel: 'Savunma Piyadesi',
    },
    era1934: {
      name: 'Tanksavar & İstihkâm Piyadesi',
      shortName: 'Tanksavar',
      roleLabel: 'Tanksavar Piyade',
    },
    era2026: {
      name: 'Zırhsavar & Füze Piyadesi',
      shortName: 'Zırhsavar',
      roleLabel: 'Anti-Tank Piyade',
    },
  },
  {
    id: 'skirmisher',
    archetype: 'infantry',
    line: 'FRONTLINE',
    baseGoldPer1k: 85,
    dailyUpkeepPer1k: 1.0,
    trainingMult: 2.3,
    baseAttack: 17,
    attackPerTier: 5,
    baseDefense: 11,
    defensePerTier: 3,
    baseSpeed: 6.2,
    speedPerTier: 0.5,
    siegeBonusPct: 5,
    specialtySummary: 'Dağ, orman ve engebeli arazilerde +%25 muharebe üstünlüğü.',
    counterBadge: 'Dağ/Orman Uzmanı',
    era1440: {
      name: 'Kemankeş Okçu & Avcı Bölüğü',
      shortName: 'Okçu / Avcı',
      roleLabel: 'Hafif Menzilli Piyade',
    },
    era1876: {
      name: 'Şeşhaneli Avcı & Zeybek Nişancısı',
      shortName: 'Nişancı Avcı',
      roleLabel: 'Dağ & Orman Piyadesi',
    },
    era1934: {
      name: 'Keskin Nişancı & Dağ Komandosu',
      shortName: 'Dağ Komando',
      roleLabel: 'Hafif Komando',
    },
    era2026: {
      name: 'Özel Kuvvet & İHA Keşif Timi',
      shortName: 'Özel Kuvvet',
      roleLabel: 'Özel Harekat',
    },
  },

  // --- LINE 2: FLANK / CAVALRY & ARMOR (3 Units) ---
  {
    id: 'armor',
    archetype: 'armor',
    line: 'FLANK',
    baseGoldPer1k: 100,
    dailyUpkeepPer1k: 1.45,
    trainingMult: 3.0,
    baseAttack: 20,
    attackPerTier: 6,
    baseDefense: 12,
    defensePerTier: 4,
    baseSpeed: 7.8,
    speedPerTier: 0.6,
    siegeBonusPct: 10,
    specialtySummary: 'Yüksek hız ve güçlü kanat yarma kabiliyetiyle düşman düzenini bozar.',
    counterBadge: 'Kanat Yarma',
    era1440: {
      name: 'Tımarlı Sipahi Süvari Alayı',
      shortName: 'Sipahi',
      roleLabel: 'Orta Süvari',
    },
    era1876: {
      name: 'Hassa Mızraklı Süvari Tugayı',
      shortName: 'Mızraklı Süvari',
      roleLabel: 'Orta Süvari',
    },
    era1934: {
      name: 'Orta Zırhlı Tank Tugayı',
      shortName: 'Orta Tank',
      roleLabel: 'Zırhlı Tugay',
    },
    era2026: {
      name: 'Ana Muharebe Tank Tugayı',
      shortName: 'Zırhlı Tank',
      roleLabel: 'Ana Muharebe Tankı',
    },
  },
  {
    id: 'lightCavalry',
    archetype: 'armor',
    line: 'FLANK',
    requiredTechId: 'mil_1',
    baseGoldPer1k: 90,
    dailyUpkeepPer1k: 1.2,
    trainingMult: 2.6,
    baseAttack: 18,
    attackPerTier: 5,
    baseDefense: 9,
    defensePerTier: 3,
    baseSpeed: 9.6,
    speedPerTier: 0.7,
    siegeBonusPct: 0,
    specialtySummary: 'En hızlı kara birimi; seri takip ve düşman topçusuna ani baskın.',
    counterBadge: 'Yüksek Hız · Baskın',
    era1440: {
      name: 'Hafif Akıncı Süvarisi',
      shortName: 'Akıncı',
      roleLabel: 'Hafif Akın Süvarisi',
    },
    era1876: {
      name: 'Hamidiye Hafif Süvari & Keşif Alayı',
      shortName: 'Hafif Süvari',
      roleLabel: 'Hızlı Keşif Süvarisi',
    },
    era1934: {
      name: 'Zırhlı Keşif & Motosiklet Alayı',
      shortName: 'Keşif Zırhlı',
      roleLabel: 'Hafif Keşif Zırhlısı',
    },
    era2026: {
      name: 'Tekerlekli Zırhlı Muharebe Aracı',
      shortName: 'Tekerlekli ZMA',
      roleLabel: 'Hızlı Zırhlı Keşif',
    },
  },
  {
    id: 'heavyCavalry',
    archetype: 'armor',
    line: 'FLANK',
    requiredTechId: 'mil_2',
    baseGoldPer1k: 145,
    dailyUpkeepPer1k: 1.85,
    trainingMult: 3.4,
    baseAttack: 27,
    attackPerTier: 7,
    baseDefense: 19,
    defensePerTier: 5,
    baseSpeed: 6.0,
    speedPerTier: 0.5,
    siegeBonusPct: 15,
    specialtySummary: 'Açık ovada yıkıcı şok saldırısı ve ağır zırhlı dayanıklılık.',
    counterBadge: 'Ağır Şok Taarruz',
    era1440: {
      name: 'Ağır Zırhlı Kapıkulu Süvarisi',
      shortName: 'Ağır Süvari',
      roleLabel: 'Ağır Şok Süvarisi',
    },
    era1876: {
      name: 'Hassa Zırhlı Dragun & Zırhlı Tren',
      shortName: 'Zırhlı Dragun',
      roleLabel: 'Ağır Şok Süvarisi',
    },
    era1934: {
      name: 'Ağır Yarma Tank Taburu',
      shortName: 'Ağır Tank',
      roleLabel: 'Ağır Zırhlı Tank',
    },
    era2026: {
      name: 'Aktif Korumalı Ağır Zırhlı Kolordu',
      shortName: 'Ağır Zırhlı',
      roleLabel: 'Ağır Yarma Zırhlısı',
    },
  },

  // --- LINE 3: SUPPORT / ARTILLERY, SIEGE & LOGISTICS (3 Units) ---
  {
    id: 'airDrone',
    archetype: 'airDrone',
    line: 'SUPPORT',
    baseGoldPer1k: 170,
    dailyUpkeepPer1k: 2.05,
    trainingMult: 3.6,
    baseAttack: 24,
    attackPerTier: 7,
    baseDefense: 8,
    defensePerTier: 3,
    baseSpeed: 3.8,
    speedPerTier: 0.7,
    siegeBonusPct: 30,
    specialtySummary: 'Arka hattan yoğun ateş desteği ve kale kuşatma üstünlüğü sağlar.',
    counterBadge: 'Ateş Desteği',
    era1440: {
      name: 'Sahra Topçu Bataryası',
      shortName: 'Sahra Topçusu',
      roleLabel: 'Sahra Topçusu',
    },
    era1876: {
      name: 'Krupp Çelik Sahra Topçu Bataryası',
      shortName: 'Krupp Topu',
      roleLabel: '1876 Sahra Topçusu',
    },
    era1934: {
      name: 'Obüs & Taktik Hava Filosu',
      shortName: 'Obüs / Hava',
      roleLabel: 'Topçu & Hava Destek',
    },
    era2026: {
      name: 'SİHA & Taktik Hava Destek Filosu',
      shortName: 'SİHA / Obüs',
      roleLabel: 'Hava & Topçu Destek',
    },
  },
  {
    id: 'siegeEngine',
    archetype: 'airDrone',
    line: 'SUPPORT',
    requiredTechId: 'mil_2',
    baseGoldPer1k: 190,
    dailyUpkeepPer1k: 2.25,
    trainingMult: 4.0,
    baseAttack: 28,
    attackPerTier: 8,
    baseDefense: 6,
    defensePerTier: 2,
    baseSpeed: 3.0,
    speedPerTier: 0.4,
    siegeBonusPct: 55,
    specialtySummary: 'Tahkimatlı şehir ve kalelere +%55 kuşatma ve sur yıkım gücü.',
    counterBadge: 'Kale Yıkıcı (+%55)',
    era1440: {
      name: 'Şahi Kuşatma Topu & Lağımcı',
      shortName: 'Şahi Kuşatma',
      roleLabel: 'Ağır Kuşatma Topçusu',
    },
    era1876: {
      name: 'Krupp Ağır Çelik Kuşatma Havanı',
      shortName: 'Çelik Havan',
      roleLabel: 'Ağır Kuşatma Topçusu',
    },
    era1934: {
      name: 'Ağır Kuşatma Obüsü & İstihkâm',
      shortName: 'Kuşatma Obüsü',
      roleLabel: 'Ağır Kuşatma Bataryası',
    },
    era2026: {
      name: 'Sığınak Delici & Roket Bataryası',
      shortName: 'Roket Bataryası',
      roleLabel: 'Stratejik Kuşatma Roketi',
    },
  },
  {
    id: 'fieldMedic',
    archetype: 'infantry',
    line: 'SUPPORT',
    requiredTechId: 'mil_1',
    baseGoldPer1k: 100,
    dailyUpkeepPer1k: 1.15,
    trainingMult: 2.8,
    baseAttack: 8,
    attackPerTier: 2,
    baseDefense: 18,
    defensePerTier: 5,
    baseSpeed: 5.4,
    speedPerTier: 0.4,
    siegeBonusPct: 10,
    specialtySummary: 'Ordunun muharebe kayıplarını %18’e kadar azaltır ve direnci korur.',
    counterBadge: 'Kayıp Azaltıcı (-%18)',
    era1440: {
      name: 'Menzil İstihkâm & Cerrah Bölüğü',
      shortName: 'İstihkâm/Cerrah',
      roleLabel: 'İkmal & Sıhhiye Destek',
    },
    era1876: {
      name: 'Hilâl-i Ahmer Sıhhiye & Telgraf Alayı',
      shortName: 'Sıhhiye/Telgraf',
      roleLabel: 'Sıhhiye & İkmal Desteği',
    },
    era1934: {
      name: 'Sıhhiye & Lojistik Destek Alayı',
      shortName: 'Sıhhiye/İkmal',
      roleLabel: 'Sıhhiye & İstihkâm',
    },
    era2026: {
      name: 'Elektronik Harp & Lojistik Destek',
      shortName: 'E-Harp/Lojistik',
      roleLabel: 'Saha Destek & E-Harp',
    },
  },
  {
    id: 'commando',
    archetype: 'infantry',
    line: 'FRONTLINE',
    requiredTechId: 'mil_3',
    baseGoldPer1k: 112,
    dailyUpkeepPer1k: 1.55,
    trainingMult: 3.1,
    baseAttack: 17,
    attackPerTier: 5,
    baseDefense: 13,
    defensePerTier: 4,
    baseSpeed: 6.4,
    speedPerTier: 0.6,
    siegeBonusPct: 30,
    specialtySummary: 'Dağlık, orman ve metropolde +%45 sızma taarruzu, yüksek yürüyüş hızı.',
    counterBadge: 'Arazi & Taarruz +%45',
    era1440: {
      name: 'Serdengeçti & Deliler Kıtası',
      shortName: 'Serdengeçti',
      roleLabel: 'Seçkin Sızma & Baskın',
    },
    era1876: {
      name: 'Şişhaneli Avcı & Hücum Taburu',
      shortName: 'Hücum Taburu',
      roleLabel: 'Seçkin Hücum Piyadesi',
    },
    era1934: {
      name: 'Paraşütçü & Hücum Komando Tugayı',
      shortName: 'Hücum Komando',
      roleLabel: 'Hava İndirme & Sızma',
    },
    era2026: {
      name: 'Özel Kuvvetler & Komando Tugayı',
      shortName: 'Özel Kuvvetler',
      roleLabel: 'Asimetrik Sızma & Baskın',
    },
  },
  {
    id: 'airDefenseUnit',
    archetype: 'airDrone',
    line: 'SUPPORT',
    requiredTechId: 'mil_4',
    baseGoldPer1k: 130,
    dailyUpkeepPer1k: 1.8,
    trainingMult: 3.3,
    baseAttack: 15,
    attackPerTier: 4,
    baseDefense: 21,
    defensePerTier: 6,
    baseSpeed: 4.8,
    speedPerTier: 0.45,
    siegeBonusPct: 20,
    specialtySummary: 'Savunmada +%52 ateş gücü ve hava/topçu saldırılarına karşı zayiat kalkanı (-%22).',
    counterBadge: 'Savunma +%52 · Kalkan',
    era1440: {
      name: 'Humbaracı & Karşı Batarya Ocağı',
      shortName: 'Humbaracı',
      roleLabel: 'Karşı Ateş & Savunma',
    },
    era1876: {
      name: 'Krupp Kale & Karşı Topçu Bataryası',
      shortName: 'Karşı Batarya',
      roleLabel: 'Ağır Savunma Topçusu',
    },
    era1934: {
      name: 'Uçaksavar & Tanksavar Alayı',
      shortName: 'Uçaksavar Alayı',
      roleLabel: 'Hava & Zırh Savunması',
    },
    era2026: {
      name: 'Hava Savunma & Füze Tugayı',
      shortName: 'Hava Savunma',
      roleLabel: 'SİHA & Füze Savunma Kalkanı',
    },
  },
];

export const LAND_UNIT_BY_ID: Record<UnitType, LandUnitDefinition> =
  LAND_UNIT_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<UnitType, LandUnitDefinition>
  );

export interface ResolvedLandUnitStats {
  id: UnitType;
  archetype: CoreUnitType;
  line: LandUnitLine;
  name: string;
  shortName: string;
  roleLabel: string;
  attack: number;
  defense: number;
  speed: number;
  siegeBonusPct: number;
  baseGoldPer1k: number;
  dailyUpkeepPer1k: number;
  specialtySummary: string;
  counterBadge: string;
  requiredTechId?: string;
}

export function isLandUnitUnlocked(
  unitType: UnitType,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): boolean {
  const def = LAND_UNIT_BY_ID[unitType];
  if (!def?.requiredTechId) return true;
  return Boolean(nation?.unlockedTechs?.includes(def.requiredTechId));
}

export function getLandUnitsUnlockedByTech(techId: string): LandUnitDefinition[] {
  return LAND_UNIT_CATALOG.filter((u) => u.requiredTechId === techId);
}

/**
 * Resolves era-authentic display names and combat statistics for any of the 9 land unit classes
 * at a given army generation tier (0..7) and campaign mode (1440 / 1934 / 2026).
 */
export function getLandUnitStats(
  unitType: UnitType,
  tier: number = 0,
  gameMode: GameModeId = 'EMPIRES_1440'
): ResolvedLandUnitStats {
  const def = LAND_UNIT_BY_ID[unitType] || LAND_UNIT_BY_ID.infantry;
  const safeTier = Math.max(0, Math.min(7, Math.floor(tier || 0)));

  // For the 3 core unit classes, keep the rich generation-by-generation names from ARMY_GENERATIONS_*
  let name: string;
  let shortName: string;
  let roleLabel: string;

  if (unitType === 'infantry' || unitType === 'armor' || unitType === 'airDrone') {
    const gen = getArmyGenerationInfo(gameMode, safeTier);
    if (unitType === 'infantry') {
      name = gen.infantryName;
      shortName = gen.infantryShort;
      roleLabel = gen.infantryClassLabel;
    } else if (unitType === 'armor') {
      name = gen.armorName;
      shortName = gen.armorShort;
      roleLabel = gen.armorClassLabel;
    } else {
      name = gen.airArtilleryName;
      shortName = gen.airArtilleryShort;
      roleLabel = gen.airArtilleryClassLabel;
    }
  } else {
    const eraLabels =
      gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683'
        ? def.era1440
        : gameMode === 'SICK_MAN_1876'
        ? def.era1876 || def.era1934
        : gameMode === 'WW2_1934'
        ? def.era1934
        : def.era2026;
    name = eraLabels.name;
    shortName = eraLabels.shortName;
    roleLabel = eraLabels.roleLabel;
  }

  return {
    id: def.id,
    archetype: def.archetype,
    line: def.line,
    name,
    shortName,
    roleLabel,
    attack: def.baseAttack + safeTier * def.attackPerTier,
    defense: def.baseDefense + safeTier * def.defensePerTier,
    speed: Number((def.baseSpeed + safeTier * def.speedPerTier).toFixed(1)),
    siegeBonusPct: def.siegeBonusPct,
    baseGoldPer1k: def.baseGoldPer1k,
    dailyUpkeepPer1k: def.dailyUpkeepPer1k,
    specialtySummary: def.specialtySummary,
    counterBadge: def.counterBadge,
    requiredTechId: def.requiredTechId,
  };
}
