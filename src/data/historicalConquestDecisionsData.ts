import { FormableEmpireDefinition } from '../types/game';

/**
 * Tarihî Fetih Fermanları & Görev Ağacı (Historical Conquest Decisions)
 * Players can enact these landmark imperial decrees upon permanently controlling key historical cities,
 * earning permanent tax/military/research/assimilation bonuses, imperial ruler titles, prestige, and optional capital relocation.
 */
export const HISTORICAL_CONQUEST_DECISIONS: FormableEmpireDefinition[] = [
  {
    id: 'dec_kostantiniyye_kayser',
    category: 'CONQUEST_DECISION',
    name: 'Feth-i Mübîn: Payitaht Kostantiniyye & Kayser-i Rûm',
    regionLabel: 'Boğazlar & Doğu Roma Mirası',
    capitalTerritoryId: '792_IST',
    capitalName: 'Kostantiniyye (İstanbul)',
    keepIdentity: true,
    newFlagCode: 'TUR',
    newColor: '#DC2626',
    requiredProvinces: 8,
    requiredTerritoryIds: ['792_IST', '792_EDR'],
    requiredTerritoryNames: ['Kostantiniyye (İstanbul)', 'Edirne'],
    requiredStability: 55,
    goldCost: 600,
    imperialTitleReward: 'Kayser-i Rûm & Sultanü’l-Berreyn ve’l-Bahreyn',
    prestigeReward: 65,
    description:
      'Cihanın göz bebeği Kostantiniyye’yi ve Trakya kapısını fethederek payitahtı Boğaz’a taşıyın ve Kayser-i Rûm unvanını ilan edin.',
    bonusSummary:
      'Payitaht: Kostantiniyye · Unvan: Kayser-i Rûm | Kalıcı: +%8 Ordu · +%6 Vergi · +%10 Asimilasyon | +1.500G · +20.000 İG · +65 Prestij',
    treasuryReward: 1500,
    manpowerReward: 20000,
    stabilityReward: 10,
    permanentTaxBonusPct: 6,
    permanentMilitaryBonusPct: 8,
    permanentAssimilationBonusPct: 10,
  },
  {
    id: 'dec_haremeyn_hilafet',
    category: 'CONQUEST_DECISION',
    name: 'Hâdimü’l-Haremeyn & Mukaddes Emanetler Fermanı',
    regionLabel: 'Mısır, Şam & Hicaz',
    keepIdentity: true,
    newFlagCode: 'TUR',
    newColor: '#15803D',
    requiredProvinces: 18,
    requiredTerritoryIds: ['818', '760_DMS', '682_MEK'],
    requiredTerritoryNames: ['Kahire', 'Şam', 'Mekke & Hicaz'],
    requiredStability: 60,
    goldCost: 900,
    imperialTitleReward: 'Hâdimü’l-Haremeyni’ş-Şerîfeyn',
    prestigeReward: 80,
    description:
      'Şam, Kahire ve Hicaz’ı sancak altına alarak Doğu Akdeniz baharat yollarını ve mukaddes beldelerin hâmiliğini üstlenin.',
    bonusSummary:
      'Unvan: Hâdimü’l-Haremeyn | Kalıcı: +%8 Vergi · +%15 Asimilasyon | +2.200G · +28.000 İG · +12 İstikrar · +80 Prestij',
    treasuryReward: 2200,
    manpowerReward: 28000,
    stabilityReward: 12,
    permanentTaxBonusPct: 8,
    permanentAssimilationBonusPct: 15,
  },
  {
    id: 'dec_kizilelma_viyana',
    category: 'CONQUEST_DECISION',
    name: 'Kızılelma Fermanı: Tuna & Orta Avrupa Hâkimiyeti',
    regionLabel: 'Tuna Havzası & Orta Avrupa',
    keepIdentity: true,
    newFlagCode: 'TUR',
    newColor: '#B91C1C',
    requiredProvinces: 25,
    requiredTerritoryIds: ['688', '348', '040'],
    requiredTerritoryNames: ['Belgrad', 'Budin (Budapeşte)', 'Viyana'],
    requiredStability: 60,
    goldCost: 1100,
    imperialTitleReward: 'Kızılelma Fatihi',
    prestigeReward: 90,
    description:
      'Belgrad’dan Budin’e, oradan Viyana kapılarına uzanan Tuna savunma hattını fethederek Orta Avrupa’da mutlak üstünlük kurun.',
    bonusSummary:
      'Unvan: Kızılelma Fatihi | Kalıcı: +%10 Ordu · +%8 Araştırma | +2.600G · +32.000 İG · +90 Prestij',
    treasuryReward: 2600,
    manpowerReward: 32000,
    stabilityReward: 12,
    permanentMilitaryBonusPct: 10,
    permanentResearchBonusPct: 8,
  },
  {
    id: 'dec_ebedi_sehir_roma',
    category: 'CONQUEST_DECISION',
    name: 'Ebedî Şehir Roma & Batı Kayserliği Fermanı',
    regionLabel: 'İtalya Yarımadası',
    capitalTerritoryId: '380',
    capitalName: 'Roma',
    keepIdentity: true,
    newFlagCode: 'ROM',
    newColor: '#991B1B',
    requiredProvinces: 16,
    requiredTerritoryIds: ['380', '380_NAP', '380_VEN'],
    requiredTerritoryNames: ['Roma', 'Napoli', 'Venedik'],
    requiredStability: 60,
    goldCost: 1000,
    imperialTitleReward: 'Imperator Augustus',
    prestigeReward: 85,
    description:
      'Roma, Napoli ve Venedik’i fethederek İtalya yarımadasında kadim Sezarların mirasını ve Rönesans ticaretini himaye altına alın.',
    bonusSummary:
      'Unvan: Imperator Augustus | Kalıcı: +%8 Vergi · +%10 Araştırma | +2.400G · +26.000 İG · +85 Prestij',
    treasuryReward: 2400,
    manpowerReward: 26000,
    stabilityReward: 10,
    permanentTaxBonusPct: 8,
    permanentResearchBonusPct: 10,
  },
  {
    id: 'dec_mare_nostrum',
    category: 'CONQUEST_DECISION',
    name: 'Mare Nostrum: Akdeniz’in Mutlak Hâkimiyeti',
    regionLabel: 'Akdeniz Havzası',
    keepIdentity: true,
    newFlagCode: 'ROM',
    newColor: '#7F1D1D',
    requiredProvinces: 35,
    requiredTerritoryIds: ['792_IST', '380', '818', '788', '724_BCN'],
    requiredTerritoryNames: ['Kostantiniyye', 'Roma', 'Kahire', 'Tunus', 'Barselona'],
    requiredStability: 65,
    goldCost: 1500,
    imperialTitleReward: 'Mare Nostrum Hâkimi',
    prestigeReward: 120,
    description:
      'Doğu ve Batı Akdeniz’in beş büyük liman ve payitahtını tek bayrak altında birleştirerek Akdeniz’i bir iç denize dönüştürün.',
    bonusSummary:
      'Unvan: Mare Nostrum Hâkimi | Kalıcı: +%12 Vergi · +%10 Ordu · +%8 Araştırma | +3.800G · +45.000 İG · +120 Prestij',
    treasuryReward: 3800,
    manpowerReward: 45000,
    stabilityReward: 15,
    permanentTaxBonusPct: 12,
    permanentMilitaryBonusPct: 10,
    permanentResearchBonusPct: 8,
  },
  {
    id: 'dec_ipek_yolu_maveraunnehir',
    category: 'CONQUEST_DECISION',
    name: 'İpek Yolu & Mâverâünnehir Hâkimiyeti Fermanı',
    regionLabel: 'İran, Horasan & Türkistan',
    keepIdentity: true,
    newFlagCode: 'TIM',
    newColor: '#0284C7',
    requiredProvinces: 20,
    requiredTerritoryIds: ['364_TBZ', '364_ISF', '860_SMK', '860'],
    requiredTerritoryNames: ['Tebriz', 'İsfahan', 'Semerkand', 'Taşkent'],
    requiredStability: 58,
    goldCost: 950,
    imperialTitleReward: 'Sahibkıran & İpek Yolu Hakanı',
    prestigeReward: 85,
    description:
      'Tebriz ve İsfahan’dan Semerkand’a uzanan tarihi İpek Yolu kervan merkezlerini ve rasathanelerini tek çatı altında toplayın.',
    bonusSummary:
      'Unvan: Sahibkıran | Kalıcı: +%10 Vergi · +%10 Araştırma | +2.500G · +30.000 İG · +85 Prestij',
    treasuryReward: 2500,
    manpowerReward: 30000,
    stabilityReward: 10,
    permanentTaxBonusPct: 10,
    permanentResearchBonusPct: 10,
  },
];

export function getHistoricalConquestDecisionsForNation(
  nationId: string
): FormableEmpireDefinition[] {
  return HISTORICAL_CONQUEST_DECISIONS.filter(
    (d) => !d.allowedNationIds || d.allowedNationIds.includes(nationId)
  );
}
