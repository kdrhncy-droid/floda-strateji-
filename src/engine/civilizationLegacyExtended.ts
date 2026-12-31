import type {
  CivilizationLegacyDefinition,
  CivilizationLegacyId,
  Nation,
} from '../types/game';

/**
 * 8 extended Civilization Legacies (2 per branch, expanding base 16 -> 24 legacies / 120 tiers):
 * - ADMINISTRATION: ENERGY_SOVEREIGNTY, GOVERNORATE_CHARTERS
 * - ECONOMY: INDUSTRIAL_SYNERGY, MARITIME_CHARTERS
 * - MILITARY: ELITE_CORPS_TRADITION, FORTRESS_ENGINEERING
 * - DIPLOMACY: CULTURAL_SOFT_POWER, CHANCERY_NETWORK
 */
export const EXTENDED_CIVILIZATION_LEGACIES: CivilizationLegacyDefinition[] = [
  {
    id: 'ENERGY_SOVEREIGNTY',
    branch: 'ADMINISTRATION',
    name: 'Bayındırlık & Şantiye İdaresi',
    description:
      'Ulusal bayındırlık teşkilatını ve şantiye mühendisliğini merkezî planlamayla koordine ederek inşaat hızını ve eşzamanlı şantiye kapasitesini büyütür.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'İnşaat Süresi -%3',
      'Eşzamanlı Şantiye +1',
      'Eşzamanlı Şantiye +1 · İnşaat Süresi -%6',
      'Eşzamanlı Şantiye +2',
      'Eşzamanlı Şantiye +2 · İnşaat Süresi -%10',
    ],
  },
  {
    id: 'GOVERNORATE_CHARTERS',
    branch: 'ADMINISTRATION',
    name: 'Eyalet Beratları & Valilik Nizâmı',
    description:
      'Yeni fethedilen bölgelere yerel valilik beratları vererek asimilasyonu hızlandırır ve istikrarı güçlendirir; ancak taşra yönetimine bırakılan pay merkezî vergi verimini bir miktar azaltır.',
    maxTier: 5,
    tierCosts: [165, 495, 1300, 2000, 2500],
    tierSummaries: [
      'Asimilasyon +%8 · Huzursuzluk -%5 · Vergi -%1',
      'Asimilasyon +%16 · Huzursuzluk -%10 · İstikrar +0.04 · Vergi -%2',
      'Asimilasyon +%24 · Huzursuzluk -%15 · İstikrar +0.07 · Vergi -%3',
      'Asimilasyon +%32 · Huzursuzluk -%20 · İstikrar +0.10 · Vergi -%4',
      'Asimilasyon +%42 · Huzursuzluk -%26 · İstikrar +0.14 · Vergi -%5',
    ],
  },
  {
    id: 'INDUSTRIAL_SYNERGY',
    branch: 'ECONOMY',
    name: 'Sanayi Sinerjisi & Verimli Bakım',
    description:
      'Fabrika ve araştırma enstitülerinin tedarik zincirini bütünleştirerek bina bakım giderlerini düşürür ve sanayi-bilim verimini yükseltir.',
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
    id: 'MARITIME_CHARTERS',
    branch: 'ECONOMY',
    name: 'Deniz Ticareti & Gümrük Beratları',
    description:
      'Liman gümrüklerini ve deniz ticaret şirketlerini teşvik ederek vergi ile ticaret gelirini artırır; gelişen gümrük teşkilatı bina bakım giderini hafifçe yükseltir.',
    maxTier: 5,
    tierCosts: [180, 540, 1375, 2000, 2500],
    tierSummaries: [
      'Vergi & Ticaret +%3 · Yatırım -%3 · Bina Bakımı +%2',
      'Vergi & Ticaret +%6 · Yatırım -%6 · Bina Bakımı +%3',
      'Vergi & Ticaret +%10 · Yatırım -%9 · Bina Bakımı +%5',
      'Vergi & Ticaret +%14 · Yatırım -%12 · Bina Bakımı +%6',
      'Vergi & Ticaret +%18 · Yatırım -%15 · Bina Bakımı +%8',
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
    id: 'FORTRESS_ENGINEERING',
    branch: 'MILITARY',
    name: 'İstihkâm Mühendisliği & Tahkimat',
    description:
      'Sınır tabyalarını, kuşatma istihkâmını ve savunma mevzilerini modernize eder; ağır teçhizat standartları asker eğitim maliyetini sınırlı ölçüde artırır.',
    maxTier: 5,
    tierCosts: [170, 510, 1325, 2000, 2500],
    tierSummaries: [
      'Savunma +%3 · Disiplin +%2 · Kuşatma +%4 · Eğitim +%2',
      'Savunma +%6 · Disiplin +%4 · Kuşatma +%9 · Eğitim +%4',
      'Savunma +%10 · Disiplin +%6 · Kuşatma +%14 · Eğitim +%5',
      'Savunma +%13 · Disiplin +%8 · Kuşatma +%18 · Eğitim +%7',
      'Savunma +%17 · Disiplin +%11 · Kuşatma +%24 · Eğitim +%8',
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
  {
    id: 'CHANCERY_NETWORK',
    branch: 'DIPLOMACY',
    name: 'Sefaret Ağı & Diplomatik Arşiv',
    description:
      'Yabancı başkentlerde daimi elçilik arşivleri kurarak ittifak kabulünü, agresif genişleme sönümünü ve günlük diplomasi puanını artırır; elçilik bütçesi bina bakımına hafif yük bindirir.',
    maxTier: 5,
    tierCosts: [165, 495, 1300, 2000, 2500],
    tierSummaries: [
      'Günlük DP +0.20 · Kabul +%2 · AE Sönümü +%8 · Bakım +%1',
      'Günlük DP +0.40 · Kabul +%5 · AE Sönümü +%16 · Bakım +%2',
      'Günlük DP +0.65 · Kabul +%8 · AE Sönümü +%25 · Bakım +%3',
      'Günlük DP +0.90 · Kabul +%11 · AE Sönümü +%34 · Bakım +%4',
      'Günlük DP +1.20 · Kabul +%14 · AE Sönümü +%44 · Bakım +%5',
    ],
  },
  {
    id: 'STRATEGIC_OIL_RESERVES',
    branch: 'ECONOMY',
    name: 'Stratejik Petrol Rezervleri',
    description:
      'Stratejik yer altı akaryakıt depolarını ve devlet rezerv ağını genişleterek maksimum petrol kapasitesini büyük ölçüde yükseltir.',
    maxTier: 5,
    tierCosts: [170, 510, 1320, 2000, 2500],
    tierSummaries: [
      'Petrol Kapasitesi +%15 · +50 Depo',
      'Petrol Kapasitesi +%30 · +100 Depo',
      'Petrol Kapasitesi +%50 · +150 Depo',
      'Petrol Kapasitesi +%70 · +200 Depo',
      'Petrol Kapasitesi +%95 · +250 Depo',
    ],
  },
];

export interface ExtendedLegacyBonuses {
  energyOutputMult: number;
  bonusConstructionSites: number;
  buildDurationExtraDiscount: number;
  buildingMaintenanceMult: number;
  extraProductionPct: number;
  extraTaxDeltaPct: number;
  extraEconomyInvestDiscount: number;
  extraResearchSpeedDelta: number;
  casualtyReduction: number;
  extraCombatAttackDelta: number;
  extraCombatDefenseDelta: number;
  extraDisciplineDelta: number;
  extraSiegeSpeedDelta: number;
  extraRecruitCostDelta: number;
  extraLegacyGainMult: number;
  extraDailyDiplomacyBonus: number;
  extraDiplomaticAcceptance: number;
  extraAeDecayDelta: number;
  extraAssimilationDelta: number;
  extraStabilityRecovery: number;
  extraUnrestDriftMult: number;
  oilCapacityFlatBonus: number;
  oilCapacityPctBonus: number;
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
  const gov = readTier(nation, 'GOVERNORATE_CHARTERS');
  const synergy = readTier(nation, 'INDUSTRIAL_SYNERGY');
  const maritime = readTier(nation, 'MARITIME_CHARTERS');
  const elite = readTier(nation, 'ELITE_CORPS_TRADITION');
  const fortress = readTier(nation, 'FORTRESS_ENGINEERING');
  const soft = readTier(nation, 'CULTURAL_SOFT_POWER');
  const chancery = readTier(nation, 'CHANCERY_NETWORK');
  const oilReserves = readTier(nation, 'STRATEGIC_OIL_RESERVES');

  const energyMultMap = [1, 1.06, 1.13, 1.21, 1.3, 1.4];
  const sitesMap = [0, 0, 1, 1, 2, 2];
  const buildSpeedExtraMap = [0, 0.03, 0.03, 0.06, 0.06, 0.1];

  const govAssimMap = [0, 0.08, 0.16, 0.24, 0.32, 0.42];
  const govUnrestMultMap = [1, 0.95, 0.9, 0.85, 0.8, 0.74];
  const govStabMap = [0, 0.02, 0.04, 0.07, 0.1, 0.14];
  const govTaxPenaltyMap = [0, -1, -2, -3, -4, -5];

  const maintMultMap = [1, 0.94, 0.88, 0.82, 0.75, 0.68];
  const synProdMap = [0, 3, 6, 10, 14, 19];
  const synResMap = [0, 0.03, 0.06, 0.1, 0.14, 0.19];

  const marTaxProdMap = [0, 3, 6, 10, 14, 18];
  const marInvestDiscMap = [0, 0.03, 0.06, 0.09, 0.12, 0.15];
  const marMaintDeltaMap = [0, 0.02, 0.03, 0.05, 0.06, 0.08];

  const casRedMap = [0, 0.04, 0.08, 0.12, 0.16, 0.2];
  const eliteAtkMap = [0, 0.02, 0.04, 0.07, 0.1, 0.13];
  const eliteDefMap = [0, 0.02, 0.05, 0.08, 0.11, 0.14];

  const fortDefMap = [0, 0.03, 0.06, 0.1, 0.13, 0.17];
  const fortDiscMap = [0, 0.02, 0.04, 0.06, 0.08, 0.11];
  const fortSiegeMap = [0, 0.04, 0.09, 0.14, 0.18, 0.24];
  const fortRecruitTradeoffMap = [0, 0.02, 0.04, 0.05, 0.07, 0.08];

  const softLegacyMap = [1, 1.04, 1.08, 1.13, 1.18, 1.24];
  const softDpMap = [0, 0.2, 0.42, 0.68, 0.94, 1.25];
  const softUnrestMap = [1, 0.94, 0.89, 0.84, 0.78, 0.72];

  const chanDpMap = [0, 0.2, 0.4, 0.65, 0.9, 1.2];
  const chanAcceptMap = [0, 2, 5, 8, 11, 14];
  const chanAeDecayMap = [0, 0.08, 0.16, 0.25, 0.34, 0.44];
  const chanMaintDeltaMap = [0, 0.01, 0.02, 0.03, 0.04, 0.05];

  const baseMaint = maintMultMap[synergy] ?? 1;
  const buildingMaintenanceMult = Number(
    Math.max(
      0.55,
      baseMaint + (marMaintDeltaMap[maritime] ?? 0) + (chanMaintDeltaMap[chancery] ?? 0)
    ).toFixed(3)
  );

  return {
    energyOutputMult: energyMultMap[energy] ?? 1,
    bonusConstructionSites: sitesMap[energy] ?? 0,
    buildDurationExtraDiscount: buildSpeedExtraMap[energy] ?? 0,
    buildingMaintenanceMult,
    extraProductionPct: (synProdMap[synergy] ?? 0) + (marTaxProdMap[maritime] ?? 0),
    extraTaxDeltaPct: (marTaxProdMap[maritime] ?? 0) + (govTaxPenaltyMap[gov] ?? 0),
    extraEconomyInvestDiscount: marInvestDiscMap[maritime] ?? 0,
    extraResearchSpeedDelta: synResMap[synergy] ?? 0,
    casualtyReduction: casRedMap[elite] ?? 0,
    extraCombatAttackDelta: eliteAtkMap[elite] ?? 0,
    extraCombatDefenseDelta: Number(((eliteDefMap[elite] ?? 0) + (fortDefMap[fortress] ?? 0)).toFixed(4)),
    extraDisciplineDelta: fortDiscMap[fortress] ?? 0,
    extraSiegeSpeedDelta: fortSiegeMap[fortress] ?? 0,
    extraRecruitCostDelta: fortRecruitTradeoffMap[fortress] ?? 0,
    extraLegacyGainMult: softLegacyMap[soft] ?? 1,
    extraDailyDiplomacyBonus: Number(((softDpMap[soft] ?? 0) + (chanDpMap[chancery] ?? 0)).toFixed(2)),
    extraDiplomaticAcceptance: chanAcceptMap[chancery] ?? 0,
    extraAeDecayDelta: chanAeDecayMap[chancery] ?? 0,
    extraAssimilationDelta: govAssimMap[gov] ?? 0,
    extraStabilityRecovery: govStabMap[gov] ?? 0,
    extraUnrestDriftMult: Number(((softUnrestMap[soft] ?? 1) * (govUnrestMultMap[gov] ?? 1)).toFixed(3)),
    oilCapacityFlatBonus: oilReserves * 50,
    oilCapacityPctBonus: [0, 0.15, 0.3, 0.5, 0.7, 0.95][oilReserves] ?? 0,
    extendedTierSum:
      energy + gov + synergy + maritime + elite + fortress + soft + chancery + oilReserves,
  };
}
