import { Nation, ReformDefinition, TechDefinition, Territory } from "../../types/game";
import { TECH_TREE } from "./techTree2026Data";
import { TECH_TREE_1934 } from "./techTree1934Data";
import { TECH_TREE_1440 } from "./techTree1440Data";

export interface NationTechMetrics {
  techLevel: number;
  maxTechLevel: number;
  monthlyTechGrowth: number;
  capitalLevel: number;
  prestige: number;
  schoolCount: number;
  highSchoolCount: number;
  universityCount: number;
  capitalPalaceLevel: number;
  eraLabel: string;
}

export function computeNationTechMetrics(
  nation: Pick<
    Nation,
    | 'id'
    | 'unlockedTechs'
    | 'enactedReforms'
    | 'researchPoints'
    | 'stability'
    | 'treasury'
    | 'formedEmpireId'
    | 'capitalTerritoryId'
    | 'capitalInvestmentTier'
  >,
  territories: Record<
    string,
    {
      ownerId: string;
      isCapital?: boolean;
      isOccupied?: boolean;
      buildings?: Partial<Record<keyof Territory['buildings'], number>>;
    }
  >,
  gameMode: string = 'EMPIRES_1440',
  dailyResearch: number = 4.5
): NationTechMetrics {
  const is1440 = gameMode === 'EMPIRES_1440';
  const is1934 = gameMode === 'WW2_1934';
  const unlocked = nation.unlockedTechs || [];
  const reforms = nation.enactedReforms || [];

  let ownedCount = 0;
  let schoolCount = 0;
  let highSchoolCount = 0;
  let universityCount = 0;
  let observatoryCount = 0;
  let totalBuildingLevels = 0;
  let capitalBuildingLevels = 0;
  let capitalPalaceLevel = 0;

  for (const [tId, t] of Object.entries(territories)) {
    if (!t || t.ownerId !== nation.id || t.isOccupied) continue;
    ownedCount++;
    const b = t.buildings || {};
    const sLvl = b.school || 0;
    const hLvl = b.highSchool || 0;
    const uLvl = b.university || 0;
    const oLvl = b.observatory || 0;
    const pLvl = b.capitalPalace || 0;
    schoolCount += sLvl;
    highSchoolCount += hLvl;
    universityCount += uLvl + oLvl;
    observatoryCount += oLvl;

    const mLvl = b.monument || 0;
    const nmLvl = b.nationalMuseum || 0;

    const sumLvl =
      (b.factory || 0) +
      (b.barracks || 0) +
      (b.fortress || 0) +
      uLvl +
      oLvl +
      (b.artilleryFoundry || 0) +
      (b.courthouse || 0) +
      (b.roadNetwork || 0) +
      (b.tradeHub || 0) +
      (b.supplyDepot || 0) +
      (b.shipyard || 0) +
      (b.mint || 0) +
      (b.granary || 0) +
      sLvl +
      hLvl +
      mLvl +
      nmLvl +
      pLvl;
    totalBuildingLevels += sumLvl;

    if (t.isCapital || tId === nation.capitalTerritoryId) {
      capitalBuildingLevels = Math.max(capitalBuildingLevels, sumLvl);
      capitalPalaceLevel = Math.max(capitalPalaceLevel, pLvl);
    }
  }

  const capitalLevel = Math.min(
    10,
    Math.max(
      1,
      1 +
        capitalPalaceLevel +
        Math.floor((nation.capitalInvestmentTier ?? 0) / 2) +
        Math.min(4, Math.floor(capitalBuildingLevels / 4)) +
        (unlocked.includes('adm_1') ? 1 : 0) +
        (unlocked.includes('adm_6') ? 1 : 0)
    )
  );

  const eduLevelBonus =
    schoolCount * 0.08 + highSchoolCount * 0.14 + universityCount * 0.22;
  const eduCapBonus =
    schoolCount * 0.25 + highSchoolCount * 0.45 + universityCount * 0.75;

  const sciCapBonus =
    (unlocked.includes('sci_1') ? 0.8 : 0) +
    (unlocked.includes('sci_2') ? 1.0 : 0) +
    (unlocked.includes('sci_3') ? 1.2 : 0) +
    (unlocked.includes('sci_4') ? 1.5 : 0) +
    (unlocked.includes('sci_5') ? 2.0 : 0) +
    (unlocked.includes('sci_6') ? 3.0 : 0) +
    (unlocked.includes('sci_7') ? 3.5 : 0) +
    (unlocked.includes('sci_8') ? 4.0 : 0) +
    (unlocked.includes('sci_9') ? 4.5 : 0) +
    (unlocked.includes('sci_10') ? 6.0 : 0);

  const baseMax = is1440 ? 4.4 : is1934 ? 9.6 : 13.5;
  const maxTechLevel = Number(
    Math.min(
      is1440 ? 36.0 : is1934 ? 32.0 : 44.0,
      baseMax +
        capitalLevel * (is1440 ? 0.85 : is1934 ? 0.95 : 1.15) +
        eduCapBonus +
        sciCapBonus
    ).toFixed(1)
  );

  const baseTech = is1440 ? 1.1 : is1934 ? 4.8 : 6.6;
  const perTechGain = is1440 ? 0.28 : is1934 ? 0.30 : 0.36;
  const rawTechLevel =
    baseTech +
    unlocked.length * perTechGain +
    reforms.length * 0.18 +
    Math.min(is1440 ? 3.2 : is1934 ? 4.4 : 5.5, eduLevelBonus) +
    Math.min(0.45, (nation.researchPoints || 0) / 1800);

  const techLevel = Number(Math.min(maxTechLevel, rawTechLevel).toFixed(2));
  const monthlyTechGrowth = Number(
    Math.max(0.08, dailyResearch * (is1440 ? 0.032 : is1934 ? 0.038 : 0.045)).toFixed(2)
  );

  const dampedOwnedPrestige =
    Math.min(25, ownedCount) * 8 + Math.round(Math.sqrt(Math.max(0, ownedCount - 25)) * 24);
  const dampedBldPrestige =
    Math.min(120, totalBuildingLevels) * 5 +
    Math.round(Math.sqrt(Math.max(0, totalBuildingLevels - 120)) * 22);

  const prestige = Math.round(
    80 +
      unlocked.length * 22 +
      reforms.length * 35 +
      capitalLevel * 32 +
      capitalPalaceLevel * 28 +
      (nation.formedEmpireId ? 240 : 0) +
      dampedOwnedPrestige +
      dampedBldPrestige +
      (nation.stability || 70) * 1.1
  );

  const hasNuclearTech = unlocked.includes('mil_10');
  const eraLabel = is1440
    ? hasNuclearTech || techLevel >= 18
      ? '2026 Nükleer & Uzay Süper Gücü'
      : techLevel >= 14
        ? 'Soğuk Savaş & Balistik Füze Çağı'
        : techLevel >= 10.5
          ? 'Mekanize & Hava Gücü Çağı (1940)'
          : techLevel >= 7.5
            ? 'Sanayi & Demiryolu Çağı (1850)'
            : techLevel >= 4.5
              ? 'Barut & Kalyon İmparatorluğu'
              : techLevel >= 2.5
                ? 'Rönesans & Topçu Çağı'
                : 'Erken Barut & Beylik Çağı (1440)'
    : is1934
      ? hasNuclearTech || techLevel >= 22
        ? 'Atom Çağı & Küresel Süper Güç (1945+)'
        : techLevel >= 15
          ? 'Jet, Radar & Ağır Zırhlı Çağı (1943)'
          : techLevel >= 11
            ? 'Yıldırım Harbi & Topyekûn Savaş (1940)'
            : techLevel >= 8.2
              ? 'Motorize & Hava Doktrini (1937)'
              : 'İki Savaş Arası Silahlanma (1934)'
      : hasNuclearTech || techLevel >= 24
        ? '2026 Nükleer & Kuantum Süper Gücü'
        : techLevel >= 16
          ? 'Kuantum & Uzay Medeniyeti'
          : techLevel >= 11.5
            ? 'Otonom Sürü & Yapay Zekâ Çağı'
            : techLevel >= 8.5
              ? 'Endüstri 5.0 & Dijital Çağ'
              : 'Modern Küresel Çağ (2026)';

  return {
    techLevel,
    maxTechLevel,
    monthlyTechGrowth,
    capitalLevel,
    prestige,
    schoolCount,
    highSchoolCount,
    universityCount,
    capitalPalaceLevel,
    eraLabel,
  };
}

export interface ArmyGenerationMetadata {
  tier: number; // 0..4
  generationLabel: string;
  eraTitle: string;
  infantryName: string;
  infantryShort: string;
  infantryClassLabel: string;
  armorName: string;
  armorShort: string;
  armorClassLabel: string;
  airArtilleryName: string;
  airArtilleryShort: string;
  airArtilleryClassLabel: string;
  combatBonusPct: number; // Bonus granted once existing armies are modernized to this tier
}

export const ARMY_GENERATIONS_1440: ArmyGenerationMetadata[] = [
  {
    tier: 0,
    generationLabel: 'Nesil I',
    eraTitle: 'Beylik & Erken Dönem Ordusu',
    infantryName: 'Azap Piyadesi & Yayalar (Okçu)',
    infantryShort: 'Piyade / Okçu',
    infantryClassLabel: 'Piyade & Okçu',
    armorName: 'Akıncı & Atlı Okçu Bölüğü',
    armorShort: 'Atlı Okçu',
    armorClassLabel: 'Atlı Okçu & Hafif Süvari',
    airArtilleryName: 'Kuşatma Mancınığı',
    airArtilleryShort: 'Mancınık',
    airArtilleryClassLabel: 'Kuşatma Topçusu',
    combatBonusPct: 0,
  },
  {
    tier: 1,
    generationLabel: 'Nesil II',
    eraTitle: 'Kapıkulu & Tımar Nizâmı',
    infantryName: 'Yeniçeri Piyadesi & Kemankeş Okçu',
    infantryShort: 'Yeniçeri / Okçu',
    infantryClassLabel: 'Ağır Piyade & Okçu',
    armorName: 'Tımarlı Sipahi (Ağır Süvari)',
    armorShort: 'Sipahi Süvari',
    armorClassLabel: 'Ağır Süvari',
    airArtilleryName: 'Darbzen Sahra Topu',
    airArtilleryShort: 'Darbzen Top',
    airArtilleryClassLabel: 'Topçu',
    combatBonusPct: 12,
  },
  {
    tier: 2,
    generationLabel: 'Nesil III',
    eraTitle: 'Barutlu Tüfek & Tabur Cengi',
    infantryName: 'Tüfekli Yeniçeri (Misketçi Piyade)',
    infantryShort: 'Tüfekli Piyade',
    infantryClassLabel: 'Barutlu Piyade',
    armorName: 'Zırhlı Cebeli Sipahi',
    armorShort: 'Zırhlı Süvari',
    armorClassLabel: 'Zırhlı Süvari',
    airArtilleryName: 'Kolunburna Topçu Bataryası',
    airArtilleryShort: 'Kolunburna Top',
    airArtilleryClassLabel: 'Topçu',
    combatBonusPct: 24,
  },
  {
    tier: 3,
    generationLabel: 'Nesil IV',
    eraTitle: 'Şahi Kuşatma İmparatorluğu',
    infantryName: 'Seçkin Solak & Sekban Piyadesi',
    infantryShort: 'Seçkin Piyade',
    infantryClassLabel: 'Nizami Piyade',
    armorName: 'Ağır Kapıkulu Süvari Alayı',
    armorShort: 'Kapıkulu Süvari',
    armorClassLabel: 'Ağır Süvari',
    airArtilleryName: 'Şahi Kuşatma Topu',
    airArtilleryShort: 'Şahi Topu',
    airArtilleryClassLabel: 'Ağır Kuşatma Topçusu',
    combatBonusPct: 38,
  },
  {
    tier: 4,
    generationLabel: 'Nesil V',
    eraTitle: 'Nizâm-ı Cedîd Modern Ordusu',
    infantryName: 'Nizâm-ı Cedîd Süngülü Piyade',
    infantryShort: 'Nizami Piyade',
    infantryClassLabel: 'Modern Piyade',
    armorName: 'Mızraklı Hassa Süvari Alayı',
    armorShort: 'Hassa Süvari',
    armorClassLabel: 'Mızraklı Süvari',
    airArtilleryName: 'Seri Ateşli Sahra Topçusu',
    airArtilleryShort: 'Sahra Topu',
    airArtilleryClassLabel: 'Seri Topçu',
    combatBonusPct: 55,
  },
  {
    tier: 5,
    generationLabel: 'Nesil VI',
    eraTitle: 'Sanayi & Demiryolu Ordusu (1850)',
    infantryName: 'Mavzerli Nizamiye Piyade Tümeni',
    infantryShort: 'Mavzer Piyade',
    infantryClassLabel: 'Endüstri Piyadesi',
    armorName: 'Zırhlı Keşif & Süvari Tugayı',
    armorShort: 'Zırhlı Süvari',
    armorClassLabel: 'Endüstri Süvarisi',
    airArtilleryName: 'Yivli Çelik Ağır Obüs Bataryası',
    airArtilleryShort: 'Çelik Obüs',
    airArtilleryClassLabel: 'Ağır Topçu',
    combatBonusPct: 72,
  },
  {
    tier: 6,
    generationLabel: 'Nesil VII',
    eraTitle: 'Mekanize Tank & Hava Kuvvetleri (1940)',
    infantryName: 'Mekanize Taarruz Piyadesi',
    infantryShort: 'Mekanize',
    infantryClassLabel: 'Mekanize Piyade',
    armorName: 'Ağır Ana Muharebe Tank Tümeni',
    armorShort: 'Tank Tümeni',
    armorClassLabel: 'Zırhlı Tank',
    airArtilleryName: 'Savaş Uçağı & Roket Topçu Filosu',
    airArtilleryShort: 'Hava & Roket',
    airArtilleryClassLabel: 'Hava & Roket',
    combatBonusPct: 92,
  },
  {
    tier: 7,
    generationLabel: 'Nesil VIII',
    eraTitle: '2026 Stratejik Nükleer & SİHA Ordusu',
    infantryName: '2026 Otonom Zırhlı Komando',
    infantryShort: 'Elit Komando',
    infantryClassLabel: '2026 Elit Piyade',
    armorName: '2026 Aktif Korumalı Modern Tank',
    armorShort: 'Modern Tank',
    armorClassLabel: '2026 Zırhlı',
    airArtilleryName: '2026 Nükleer Füze & SİHA Kuvveti',
    airArtilleryShort: 'Nükleer/SİHA',
    airArtilleryClassLabel: 'Stratejik Füze & SİHA',
    combatBonusPct: 115,
  },
];

export const ARMY_GENERATIONS_2026: ArmyGenerationMetadata[] = [
  {
    tier: 0,
    generationLabel: 'Nesil I',
    eraTitle: 'Standart Konvansiyonel Ordu',
    infantryName: 'Motorize Piyade Tümeni',
    infantryShort: 'Piyade',
    infantryClassLabel: 'Motorize Piyade',
    armorName: 'Zırhlı Tank Tugayı',
    armorShort: 'Zırhlı Tank',
    armorClassLabel: 'Zırhlı / Tank',
    airArtilleryName: 'Obüs & Taktik İHA Bataryası',
    airArtilleryShort: 'Topçu / İHA',
    airArtilleryClassLabel: 'Topçu & Hava Destek',
    combatBonusPct: 0,
  },
  {
    tier: 1,
    generationLabel: 'Nesil II',
    eraTitle: 'Ağ Merkezli Müşterek Ordu',
    infantryName: 'Ağ Merkezli Mekanize Piyade',
    infantryShort: 'Mekanize Piyade',
    infantryClassLabel: 'Mekanize Piyade',
    armorName: 'Reaktif Zırhlı Tank Tugayı',
    armorShort: 'Reaktif Tank',
    armorClassLabel: 'Zırhlı / Tank',
    airArtilleryName: 'Taarruzi SİHA & Kundağı Top',
    airArtilleryShort: 'SİHA / Obüs',
    airArtilleryClassLabel: 'Topçu & SİHA',
    combatBonusPct: 12,
  },
  {
    tier: 2,
    generationLabel: 'Nesil III',
    eraTitle: 'Otonom Sürü & Komando Doktrini',
    infantryName: 'Seçkin Komando Piyade Tugayı',
    infantryShort: 'Komando Piyade',
    infantryClassLabel: 'Komando Piyade',
    armorName: 'Ana Muharebe Tankı (AMT)',
    armorShort: 'Modern Tank',
    armorClassLabel: 'Ana Muharebe Tankı',
    airArtilleryName: 'Otonom Sürü SİHA & Roket',
    airArtilleryShort: 'Sürü SİHA',
    airArtilleryClassLabel: 'Hava & Roket Topçusu',
    combatBonusPct: 24,
  },
  {
    tier: 3,
    generationLabel: 'Nesil IV',
    eraTitle: 'Hipersonik & Dijital Kolordu',
    infantryName: 'Dijital Muharip Piyade Tümeni',
    infantryShort: 'Dijital Piyade',
    infantryClassLabel: 'Dijital Piyade',
    armorName: 'Aktif Korumalı Ağır Tank',
    armorShort: 'AKT Tank',
    armorClassLabel: 'Aktif Korumalı Tank',
    airArtilleryName: 'Hipersonik Füze & SİHA Filosu',
    airArtilleryShort: 'Hipersonik',
    airArtilleryClassLabel: 'Hipersonik Topçu',
    combatBonusPct: 38,
  },
  {
    tier: 4,
    generationLabel: 'Nesil V',
    eraTitle: 'Gök Kubbe & Gelecek Ordusu',
    infantryName: 'Zırhlı Dış İskelet Piyadesi',
    infantryShort: 'Elit Piyade',
    infantryClassLabel: 'Elit Piyade',
    armorName: 'Otonom Zırhlı Tank Tümeni',
    armorShort: 'Otonom Tank',
    armorClassLabel: 'Otonom Zırhlı',
    airArtilleryName: 'Gök Kubbe Hava & Topçu Filosu',
    airArtilleryShort: 'Gök Kubbe',
    airArtilleryClassLabel: 'Stratejik Hava & Topçu',
    combatBonusPct: 55,
  },
  {
    tier: 5,
    generationLabel: 'Nesil VI',
    eraTitle: 'Seyir Füzesi & Ağ Harbi Ordusu',
    infantryName: 'Sibernetik Taarruz Tümeni',
    infantryShort: 'Sibernetik',
    infantryClassLabel: 'İleri Komando',
    armorName: 'Elektromanyetik Zırhlı Tugay',
    armorShort: 'EM Zırhlı',
    armorClassLabel: 'İleri Zırhlı',
    airArtilleryName: 'Kıtalararası Seyir Füze Bataryası',
    airArtilleryShort: 'Seyir Füzesi',
    airArtilleryClassLabel: 'Stratejik Füze',
    combatBonusPct: 72,
  },
  {
    tier: 6,
    generationLabel: 'Nesil VII',
    eraTitle: '6. Nesil Hayalet Hava & Uzay Ordusu',
    infantryName: 'Yörünge İndirme Özel Kuvveti',
    infantryShort: 'Özel Kuvvet',
    infantryClassLabel: 'Yörünge Piyadesi',
    armorName: 'Otonom Hayalet Tank Kolordusu',
    armorShort: 'Hayalet Tank',
    armorClassLabel: 'Hayalet Zırhlı',
    airArtilleryName: '6. Nesil Hayalet Filo & Balistik',
    airArtilleryShort: '6. Nesil Hava',
    airArtilleryClassLabel: 'Hava & Balistik',
    combatBonusPct: 92,
  },
  {
    tier: 7,
    generationLabel: 'Nesil VIII',
    eraTitle: '2026 Stratejik Nükleer Süper Güç Ordusu',
    infantryName: 'Kuantum Komuta Elit Kolordusu',
    infantryShort: 'Kuantum Elit',
    infantryClassLabel: '2026 Elit Piyade',
    armorName: 'Stratejik Zırhlı Ana Kolordu',
    armorShort: 'Stratejik Tank',
    armorClassLabel: '2026 Zırhlı',
    airArtilleryName: '2026 Nükleer Füze & SİHA Kuvveti',
    airArtilleryShort: 'Nükleer Füze',
    airArtilleryClassLabel: 'Stratejik Nükleer',
    combatBonusPct: 115,
  },
];

export const ARMY_GENERATIONS_1934: ArmyGenerationMetadata[] = [
  {
    tier: 0,
    generationLabel: 'Nesil I',
    eraTitle: '1934 Düzenli Piyade Ordusu',
    infantryName: 'Mavzerli Piyade Tümeni',
    infantryShort: 'Piyade',
    infantryClassLabel: '1934 Piyade',
    armorName: 'Hafif Süvari Tankı Bölüğü',
    armorShort: 'Hafif Tank',
    armorClassLabel: 'Hafif Zırhlı',
    airArtilleryName: 'Sahra Topçusu & Çift Kanatlı Avcı',
    airArtilleryShort: 'Sahra Topu',
    airArtilleryClassLabel: 'Topçu & Çift Kanat',
    combatBonusPct: 0,
  },
  {
    tier: 1,
    generationLabel: 'Nesil II',
    eraTitle: '1936 Motorize & Telsizli Ordu',
    infantryName: 'Motorize Piyade Alayı',
    infantryShort: 'Motorize Piyade',
    infantryClassLabel: 'Motorize Piyade',
    armorName: 'Erken Kruvazör Tank Tugayı',
    armorShort: 'Kruvazör Tank',
    armorClassLabel: 'Zırhlı Tugay',
    airArtilleryName: 'Ağır Obüs & Tek Kanatlı Avcı Filosu',
    airArtilleryShort: 'Obüs / Avcı',
    airArtilleryClassLabel: 'Topçu & Avcı Filosu',
    combatBonusPct: 12,
  },
  {
    tier: 2,
    generationLabel: 'Nesil III',
    eraTitle: '1939 Yıldırım Harbi (Blitzkrieg)',
    infantryName: 'Hücum & Mekanize Piyade Tümeni',
    infantryShort: 'Hücum Piyadesi',
    infantryClassLabel: 'Mekanize Piyade',
    armorName: 'Orta Zırhlı Panzer / Tank Tümeni',
    armorShort: 'Orta Tank',
    armorClassLabel: 'Panzer / Zırhlı',
    airArtilleryName: 'Pike Bombardıman & Sahra Topçusu',
    airArtilleryShort: 'Pike Uçağı / Top',
    airArtilleryClassLabel: 'Pike Hava & Topçu',
    combatBonusPct: 30,
  },
  {
    tier: 3,
    generationLabel: 'Nesil IV',
    eraTitle: '1941 Eğik Zırh & Müşterek Cephe',
    infantryName: 'Yarı Paletli Zırhlı Piyade',
    infantryShort: 'Zırhlı Piyade',
    infantryClassLabel: 'Zırhlı Piyade',
    armorName: 'Eğik Zırhlı Orta Tank Kolordusu',
    armorShort: 'Eğik Zırhlı Tank',
    armorClassLabel: 'Zırhlı Kolordu',
    airArtilleryName: 'Taktik Bombardıman & Katyuşa Bataryası',
    airArtilleryShort: 'Roket / Hava',
    airArtilleryClassLabel: 'Roket Topçu & Hava',
    combatBonusPct: 50,
  },
  {
    tier: 4,
    generationLabel: 'Nesil V',
    eraTitle: '1943 Ağır Zırhlı & Radar Doktrini',
    infantryName: 'Seçkin Hava İndirme & Muhafız Tümeni',
    infantryShort: 'Muhafız Tümeni',
    infantryClassLabel: 'Muhafız Piyade',
    armorName: 'Ağır Tank Alayı (Tiger / IS Sınıfı)',
    armorShort: 'Ağır Tank',
    armorClassLabel: 'Ağır Zırhlı',
    airArtilleryName: 'Radarlı Avcı-Önleme & Kundağı Motorlu Top',
    airArtilleryShort: 'Kundağı Top / Avcı',
    airArtilleryClassLabel: 'Hava Hakimiyeti',
    combatBonusPct: 72,
  },
  {
    tier: 5,
    generationLabel: 'Nesil VI',
    eraTitle: '1944 Jet Avcı & Topyekûn Taarruz',
    infantryName: 'Tam Mekanize Taarruz Kolordusu',
    infantryShort: 'Mekanize Kolordu',
    infantryClassLabel: 'Mekanize Kolordu',
    armorName: 'Uzun Namlulu Ana Muharebe Öncüsü',
    armorShort: 'İleri Ağır Tank',
    armorClassLabel: 'Ana Zırhlı',
    airArtilleryName: 'Turbojet Avcı & Stratejik Bombardıman',
    airArtilleryShort: 'Jet / Bombardıman',
    airArtilleryClassLabel: 'Jet Hava Kuvveti',
    combatBonusPct: 88,
  },
  {
    tier: 6,
    generationLabel: 'Nesil VII',
    eraTitle: '1945 Süper Kale & Balistik Roket',
    infantryName: 'Kızılötesi Donanımlı Seçkin Piyade',
    infantryShort: 'Gece Hücum',
    infantryClassLabel: 'Elit Piyade',
    armorName: 'Stabilize Toplu Modern Öncü Tank',
    armorShort: 'Modern Öncü Tank',
    armorClassLabel: 'Modern Zırhlı',
    airArtilleryName: 'V-2 Balistik Roket & Süper Kale Filosu',
    airArtilleryShort: 'Balistik Roket',
    airArtilleryClassLabel: 'Balistik & Stratejik Hava',
    combatBonusPct: 102,
  },
  {
    tier: 7,
    generationLabel: 'Nesil VIII',
    eraTitle: 'Atom Çağı & Süper Güç Ordusu',
    infantryName: 'Atom Çağı Stratejik Kolordusu',
    infantryShort: 'Stratejik Kolordu',
    infantryClassLabel: 'Süper Güç Piyadesi',
    armorName: 'Ana Muharebe Zırhlı Ordusu',
    armorShort: 'Ana Muharebe Tankı',
    armorClassLabel: 'Süper Güç Zırhlısı',
    airArtilleryName: 'Atom Bombardıman & Süpersonik Jet Filosu',
    airArtilleryShort: 'Atom Hava Gücü',
    airArtilleryClassLabel: 'Stratejik Atom Gücü',
    combatBonusPct: 115,
  },
];

export function getTechTreeForMode(gameMode?: string): TechDefinition[] {
  if (gameMode === 'EMPIRES_1440') return TECH_TREE_1440;
  if (gameMode === 'WW2_1934') return TECH_TREE_1934;
  return TECH_TREE;
}

export function getNationUnlockedMilTier(nation?: Pick<Nation, 'unlockedTechs'> | null): number {
  if (!nation?.unlockedTechs) return 0;
  if (nation.unlockedTechs.includes('mil_10')) return 7;
  if (nation.unlockedTechs.includes('mil_8')) return 6;
  if (nation.unlockedTechs.includes('mil_7')) return 5;
  if (nation.unlockedTechs.includes('mil_4')) return 4;
  if (nation.unlockedTechs.includes('mil_3')) return 3;
  if (nation.unlockedTechs.includes('mil_2')) return 2;
  if (nation.unlockedTechs.includes('mil_1')) return 1;
  return 0;
}

export function getNationModernizedTier(
  nation?: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'> | null
): number {
  if (!nation) return 0;
  const unlocked = getNationUnlockedMilTier(nation);
  return Math.min(unlocked, Math.max(0, nation.modernizedArmyTier ?? 0));
}

export function getArmyGenerationInfo(
  gameMode?: string,
  tier: number = 0
): ArmyGenerationMetadata {
  const list =
    gameMode === 'EMPIRES_1440'
      ? ARMY_GENERATIONS_1440
      : gameMode === 'WW2_1934'
      ? ARMY_GENERATIONS_1934
      : ARMY_GENERATIONS_2026;
  const clamped = Math.max(0, Math.min(list.length - 1, tier));
  return list[clamped];
}

export function calculateArmyModernizationCost(
  nation: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'>,
  totalTroops: number
): number {
  const unlocked = getNationUnlockedMilTier(nation);
  const current = getNationModernizedTier(nation);
  const tierDiff = Math.max(1, unlocked - current);
  // Scales smoothly with standing army size and number of tech generations jumped
  const baseCost = 320 * tierDiff;
  const perThousandCost = Math.round((totalTroops / 1000) * 3.8 * tierDiff);
  return Math.min(4800, Math.max(350, baseCost + perThousandCost));
}

export const REFORMS_1440: ReformDefinition[] = [
  {
    id: 'ref_central_bank',
    name: 'Sikke Tashihi & Darphane-i Âmire Nizâmı',
    category: 'Maliye',
    costGold: 1150,
    costResearch: 120,
    description: 'Her oyun günü enflasyon değişimini 0,025 puan azaltır.',
    effectLabel: 'Günlük enflasyon değişimi −0,025 puan',
  },
  {
    id: 'ref_professional_army',
    name: 'Kapıkulu & Tımar Kanunnâmesi',
    category: 'Askeriye',
    costGold: 1450,
    costResearch: 140,
    description: 'Sefer ve ulufe düzenini ıslah ederek orduların vuruş gücünü artırır, bakım yükünü azaltır.',
    effectLabel: '+%15 Ordu Gücü & -%10 Ordu Bakımı',
  },
  {
    id: 'ref_free_trade_zones',
    name: 'Kervansaray & Serbest İskele İmtiyazları',
    category: 'Ticaret',
    costGold: 1250,
    costResearch: 130,
    description: 'Vergi gelirini ve yurt içi pazar ticaretini artırır.',
    effectLabel: '+%20 Vergi Geliri · +%20 İç Pazar Ticareti',
  },
  {
    id: 'ref_national_defense_industry',
    name: 'Tophane & Tersane-i Âmire Hamlesi',
    category: 'Savunma',
    costGold: 1650,
    costResearch: 160,
    description: 'Yerli savunma sanayii asker toplama maliyetini azaltır.',
    effectLabel: '-%20 Asker Toplama Maliyeti',
  },
  {
    id: 'ref_welfare_state',
    name: 'Külliye, İmarethane ve Medrese Vakıfları',
    category: 'Toplum',
    costGold: 1200,
    costResearch: 125,
    description: 'Yürürlüğe girdiğinde ulusal istikrarı 12 puan artırır ve günlük araştırmaya 5 puan ekler.',
    effectLabel: '+12 Ulusal İstikrar & +5 Araştırma/Gün',
  },
  {
    id: 'ref_imperial_diplomacy',
    name: 'Ahidnâme & Cihan Sulhu Diplomasisi',
    category: 'Diplomasi',
    costGold: 1100,
    costResearch: 115,
    description: 'Yürürlüğe girdiğinde agresif genişlemeyi 15 puan azaltır ve diğer ülkelerle ilişkiyi en çok 15 puan artırır.',
    effectLabel: 'Bir kez −15 AE · Diğer ülkelerle +15 ilişki',
  },
];

export const REFORMS_1934: ReformDefinition[] = [
  {
    id: 'ref_central_bank',
    name: 'Millî Merkez Bankası & Kambiyo Denetimi',
    category: 'Maliye',
    costGold: 1150,
    costResearch: 120,
    description: 'Büyük Buhran sonrası kur ve para istikrarı sağlayarak her gün enflasyon değişimini 0,025 puan azaltır.',
    effectLabel: 'Günlük enflasyon değişimi −0,025 puan',
  },
  {
    id: 'ref_professional_army',
    name: 'Harp Akademileri & Genelkurmay Doktrini',
    category: 'Askeriye',
    costGold: 1450,
    costResearch: 140,
    description: 'Modern kurmay subay eğitimi ve motorize talim orduların vuruş gücünü artırır, bakım yükünü azaltır.',
    effectLabel: '+%15 Ordu Gücü & -%10 Ordu Bakımı',
  },
  {
    id: 'ref_free_trade_zones',
    name: 'Devlet Demiryolları & Liman Tekelleri',
    category: 'Ticaret',
    costGold: 1250,
    costResearch: 130,
    description: 'Ulusal demiryolu ve liman şebekesi vergi gelirini ve yurt içi pazar ticaretini artırır.',
    effectLabel: '+%20 Vergi Geliri · +%20 İç Pazar Ticareti',
  },
  {
    id: 'ref_national_defense_industry',
    name: 'Askerî Fabrikalar & Topyekûn Silahlanma Kanunu',
    category: 'Savunma',
    costGold: 1650,
    costResearch: 160,
    description: 'Yerli mühimmat, uçak ve zırhlı araç fabrikaları asker toplama maliyetini azaltır.',
    effectLabel: '-%20 Asker Toplama Maliyeti',
  },
  {
    id: 'ref_welfare_state',
    name: 'Halkevleri, Enstitüler ve Sosyal Seferberlik',
    category: 'Toplum',
    costGold: 1200,
    costResearch: 125,
    description: 'Yürürlüğe girdiğinde ulusal istikrarı 12 puan artırır ve günlük araştırmaya 5 puan ekler.',
    effectLabel: '+12 Ulusal İstikrar & +5 Araştırma/Gün',
  },
  {
    id: 'ref_imperial_diplomacy',
    name: 'Bölgesel Saldırmazlık & Garantörlük Paktı',
    category: 'Diplomasi',
    costGold: 1100,
    costResearch: 115,
    description: 'Yürürlüğe girdiğinde agresif genişlemeyi 15 puan azaltır ve diğer ülkelerle ilişkiyi en çok 15 puan artırır.',
    effectLabel: 'Bir kez −15 AE · Diğer ülkelerle +15 ilişki',
  },
];

export function getReformsForMode(gameMode?: string): ReformDefinition[] {
  if (gameMode === 'EMPIRES_1440') return REFORMS_1440;
  if (gameMode === 'WW2_1934') return REFORMS_1934;
  return REFORMS;
}

export const REFORMS: ReformDefinition[] = [
  {
    id: 'ref_central_bank',
    name: 'Bağımsız Para Politikası Kurulu',
    category: 'Ekonomi',
    costGold: 1150,
    costResearch: 120,
    description: 'Her oyun günü enflasyon değişimini 0,025 puan azaltır.',
    effectLabel: 'Günlük enflasyon değişimi −0,025 puan',
  },
  {
    id: 'ref_professional_army',
    name: 'Profesyonel Özel Kuvvetler Doktrini',
    category: 'Askeriye',
    costGold: 1450,
    costResearch: 140,
    description: 'Orduların muharebe etkinliğini artırır ve bakım giderlerini optimize eder.',
    effectLabel: '+%15 Ordu Gücü & -%10 Ordu Bakımı',
  },
  {
    id: 'ref_free_trade_zones',
    name: 'Özel Ekonomik Serbest Bölgeler',
    category: 'Ticaret',
    costGold: 1250,
    costResearch: 130,
    description: 'Vergi gelirini ve yurt içi pazar ticaretini artırır.',
    effectLabel: '+%20 Vergi Geliri · +%20 İç Pazar Ticareti',
  },
  {
    id: 'ref_national_defense_industry',
    name: 'Milli Savunma Sanayii Hamlesi',
    category: 'Savunma',
    costGold: 1650,
    costResearch: 160,
    description: 'Asker toplama maliyetini %20 azaltır.',
    effectLabel: '-%20 Asker Toplama Maliyeti',
  },
  {
    id: 'ref_welfare_state',
    name: 'Sosyal Refah ve Eğitim Reformu',
    category: 'Toplum',
    costGold: 1200,
    costResearch: 125,
    description: 'Yürürlüğe girdiğinde ulusal istikrarı 12 puan artırır ve günlük araştırmaya 5 puan ekler.',
    effectLabel: '+12 Ulusal İstikrar & +5 Araştırma/Gün',
  },
  {
    id: 'ref_imperial_diplomacy',
    name: 'Küresel Barış ve Arabuluculuk Misyonu',
    category: 'Diplomasi',
    costGold: 1100,
    costResearch: 115,
    description: 'Yürürlüğe girdiğinde agresif genişlemeyi 15 puan azaltır ve diğer ülkelerle ilişkiyi en çok 15 puan artırır.',
    effectLabel: 'Bir kez −15 AE · Diğer ülkelerle +15 ilişki',
  },
];
