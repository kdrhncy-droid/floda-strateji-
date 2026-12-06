import type { CivilizationLegacyDefinition, CivilizationLegacyId, Nation } from '../types/game';

/**
 * 4 additional Civilization Legacies (1 per branch, expanding 16 -> 20 legacies / 100 tiers):
 * - ADMINISTRATION: ENERGY_SOVEREIGNTY (Enerji şebekesi + ulusal şantiye kapasitesi)
 * - ECONOMY: INDUSTRIAL_SYNERGY (Bina bakım indirimi + üretim/bilim hızı)
 * - MILITARY: ELITE_CORPS_TRADITION (Zayiat azaltma + taarruz/savunma gücü)
 * - DIPLOMACY: CULTURAL_SOFT_POWER (Miras artışı + günlük diplomasi + huzursuzluk azaltma)
 */
export const EXTENDED_CIVILIZATION_LEGACIES: CivilizationLegacyDefinition[] = [
  {
    id: 'ENERGY_SOVEREIGNTY',
    branch: 'ADMINISTRATION',
    name: 'Enerji Egemenliği & Şebeke İdaresi',
    description:
      'Ulusal enerji santrallerini ve şantiye mühendisliğini merkezî planlamayla koordine ederek enerji şebekesi çıktısını ve eşzamanlı inşaat kapasitesini büyütür.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Enerji Üretimi +%6 · İnşaat Süresi -%3',
      'Enerji Üretimi +%13 · Eşzamanlı Şantiye +1',
      'Enerji Üretimi +%21 · Eşzamanlı Şantiye +1 · İnşaat Süresi -%6',
      'Enerji Üretimi +%30 · Eşzamanlı Şantiye +2',
      'Enerji Üretimi +%40 · Eşzamanlı Şantiye +2 · İnşaat Süresi -%10',
    ],
  },
  {
    id: 'INDUSTRIAL_SYNERGY',
    branch: 'ECONOMY',
    name: 'Sanayi Sinerjisi & Verimli Bakım',
    description:
      'Fabrika, santral ve araştırma enstitülerinin tedarik zincirini bütünleştirerek bina bakım giderlerini düşürür ve sanayi-bilim verimini yükseltir.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Bina Bakımı -%6 · Üretim & Bilim +%3',
      'Bina Bakımı -%12 · Üretim & Bilim +%6',
      'Bina Bakımı -%18 · Üretim & Bilim +%10',
      'Bina Bakımı -%25 · Üretim & Bilim +%14',
      'Bina Bakımı -%32 · Üretim & Bilim +%19',
    ],
  },
  {
    id: 'ELITE_CORPS_TRADITION',
    branch: 'MILITARY',
    name: 'Seçkin Birlikler & Savunma Doktrini',
    description:
      'Harp akademileri ve komando/hava savunma birliklerinin muharebe kültürünü kurumsallaştırarak savaş zayiatlarını azaltır ve savunma direncini güçlendirir.',
    maxTier: 5,
    tierCosts: [185, 560, 1425, 2000, 2500],
    tierSummaries: [
      'Muharebe Zayiatı -%4 · Savunma +%2 · Taarruz +%2',
      'Muharebe Zayiatı -%8 · Savunma +%5 · Taarruz +%4',
      'Muharebe Zayiatı -%12 · Savunma +%8 · Taarruz +%7',
      'Muharebe Zayiatı -%16 · Savunma +%11 · Taarruz +%10',
      'Muharebe Zayiatı -%20 · Savunma +%14 · Taarruz +%13',
    ],
  },
  {
    id: 'CULTURAL_SOFT_POWER',
    branch: 'DIPLOMACY',
    name: 'Kültürel Nüfuz & Medeniyet Çekimi',
    description:
      'Kültür enstitüleri, dışişleri akademisi ve diplomasi geleneğiyle aylık Medeniyet Mirasını büyütür, günlük diplomasi puanı ekler ve iç huzursuzluğu yatıştırır.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Aylık Miras +%4 · Günlük DP +0.20 · Huzursuzluk -%6',
      'Aylık Miras +%8 · Günlük DP +0.42 · Huzursuzluk -%11',
      'Aylık Miras +%13 · Günlük DP +0.68 · Huzursuzluk -%16',
      'Aylık Miras +%18 · Günlük DP +0.94 · Huzursuzluk -%22',
      'Aylık Miras +%24 · Günlük DP +1.25 · Huzursuzluk -%28',
    ],
  },
];

export interface ExtendedLegacyBonuses {
  energyOutputMult: number;
  bonusConstructionSites: number;
  buildDurationExtraDiscount: number;
  buildingMaintenanceMult: number;
  extraProductionPct: number;
  extraResearchSpeedDelta: number;
  casualtyReduction: number;
  extraCombatAttackDelta: number;
  extraCombatDefenseDelta: number;
  extraLegacyGainMult: number;
  extraDailyDiplomacyBonus: number;
  extraUnrestDriftMult: number;
  extendedTierSum: number;
}

function readTier(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined,
  id: CivilizationLegacyId
): number {
  const raw = nation?.civilizationLegacies?.[id] ?? 0;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(5, Math.floor(raw)));
}

export function computeExtendedLegacyBonuses(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined
): ExtendedLegacyBonuses {
  const energy = readTier(nation, 'ENERGY_SOVEREIGNTY');
  const synergy = readTier(nation, 'INDUSTRIAL_SYNERGY');
  const elite = readTier(nation, 'ELITE_CORPS_TRADITION');
  const soft = readTier(nation, 'CULTURAL_SOFT_POWER');

  const energyMultMap = [1, 1.06, 1.13, 1.21, 1.3, 1.4];
  const sitesMap = [0, 0, 1, 1, 2, 2];
  const buildSpeedExtraMap = [0, 0.03, 0.03, 0.06, 0.06, 0.1];

  const maintMultMap = [1, 0.94, 0.88, 0.82, 0.75, 0.68];
  const synProdMap = [0, 3, 6, 10, 14, 19];
  const synResMap = [0, 0.03, 0.06, 0.1, 0.14, 0.19];

  const casRedMap = [0, 0.04, 0.08, 0.12, 0.16, 0.2];
  const eliteAtkMap = [0, 0.02, 0.04, 0.07, 0.1, 0.13];
  const eliteDefMap = [0, 0.02, 0.05, 0.08, 0.11, 0.14];

  const softLegacyMap = [1, 1.04, 1.08, 1.13, 1.18, 1.24];
  const softDpMap = [0, 0.2, 0.42, 0.68, 0.94, 1.25];
  const softUnrestMap = [1, 0.94, 0.89, 0.84, 0.78, 0.72];

  return {
    energyOutputMult: energyMultMap[energy] ?? 1,
    bonusConstructionSites: sitesMap[energy] ?? 0,
    buildDurationExtraDiscount: buildSpeedExtraMap[energy] ?? 0,
    buildingMaintenanceMult: maintMultMap[synergy] ?? 1,
    extraProductionPct: synProdMap[synergy] ?? 0,
    extraResearchSpeedDelta: synResMap[synergy] ?? 0,
    casualtyReduction: casRedMap[elite] ?? 0,
    extraCombatAttackDelta: eliteAtkMap[elite] ?? 0,
    extraCombatDefenseDelta: eliteDefMap[elite] ?? 0,
    extraLegacyGainMult: softLegacyMap[soft] ?? 1,
    extraDailyDiplomacyBonus: softDpMap[soft] ?? 0,
    extraUnrestDriftMult: softUnrestMap[soft] ?? 1,
    extendedTierSum: energy + synergy + elite + soft,
  };
}
