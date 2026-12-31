import type { AiPersonality, Nation, TechAdvantageDefinition, TechAdvantageId } from '../types/game';

export type ExtendedTechAdvantageId =
  | 'ENERGY_GRID_MASTERY'
  | 'ARMY_LOGISTICS_UPKEEP'
  | 'CONSTRUCTION_CAPACITY'
  | 'RESEARCH_ACCELERATION'
  | 'MAX_CONSTRUCTION_OFFICE_LEVEL'
  | 'OIL_STORAGE_LOGISTICS';

/**
 * 5 additional Civilization Advantages (Economy, Military, Administration, Science)
 * expanding the Tech Advantage Points system to 18 strategic upgrades.
 */
export const EXTENDED_TECH_ADVANTAGES: TechAdvantageDefinition[] = [
  {
    id: 'ENERGY_GRID_MASTERY',
    name: 'Bayındırlık & Bina Bakım Verimi',
    shortLabel: 'Bina Bakımı',
    category: 'ECONOMY',
    maxTier: 5,
    perTierSummary: '-%5 Bina Bakımı',
    description:
      'Şehir altyapı ve kamu binalarının işletme verimliliğini artırarak tüm ülkedeki günlük bina bakım giderlerini kalıcı olarak düşürür.',
    iconKey: 'hammer',
  },
  {
    id: 'ARMY_LOGISTICS_UPKEEP',
    name: 'Ordu İkmal & Bakım İndirimi',
    shortLabel: 'Ordu Bakımı',
    category: 'MILITARY',
    maxTier: 5,
    perTierSummary: '-%5 Ordu Bakımı · -%4 Asker Basımı',
    description:
      'Silah tedarik zincirini ve kışla ikmalini standartlaştırarak ayaktaki orduların günlük bakım giderini ve yeni birlik eğitim maliyetini azaltır.',
    iconKey: 'truck',
  },
  {
    id: 'CONSTRUCTION_CAPACITY',
    name: 'Ulusal Şantiye Kapasitesi',
    shortLabel: 'Şantiye Kapasitesi',
    category: 'ADMINISTRATION',
    maxTier: 5,
    perTierSummary: '+1 Eşzamanlı Şantiye · -%4 Yönetişim',
    description:
      'Devlet bayındırlık kurullarını genişleterek aynı anda yürütülebilecek eşzamanlı inşaat şantiyesi sınırını artırır ve eyalet yönetişim giderini düşürür.',
    iconKey: 'hammer',
  },
  {
    id: 'MAX_CONSTRUCTION_OFFICE_LEVEL',
    name: 'Azami Şantiye Teşkilatı Seviyesi',
    shortLabel: 'Maks. Şantiye',
    category: 'ADMINISTRATION',
    maxTier: 5,
    perTierSummary: '+2 Maks. Şantiye Teşkilatı Seviyesi',
    description:
      'Konseydeki Şantiye Teşkilatı kalıcı yatırımının ulaşabileceği azami kademeyi (10 -> 20) kalıcı olarak yükseltir ve her kademede eşzamanlı şantiye kazandırır.',
    iconKey: 'hammer',
  },
  {
    id: 'RESEARCH_ACCELERATION',
    name: 'Bilimsel Atılım & Miras Hızı',
    shortLabel: 'Bilim Hızı',
    category: 'SCIENCE',
    maxTier: 5,
    perTierSummary: '+%5 Araştırma Hızı · +0.40 Aylık Miras',
    description:
      'Ulusal laboratuvarları ve akademi burslarını destekleyerek teknoloji araştırma hızını hızlandırır ve aylık Medeniyet Mirasına kalıcı katkı sağlar.',
    iconKey: 'sparkles',
  },
  {
    id: 'OIL_STORAGE_LOGISTICS',
    name: 'Petrol Depolama ve Lojistiği',
    shortLabel: 'Petrol Deposu',
    category: 'ECONOMY',
    maxTier: 5,
    perTierSummary: '+%15..85 Petrol Kapasitesi · +40 Depo/Kademe',
    description:
      'Ulusal akaryakıt tanklarını, boru hatlarını ve lojistik depoları modernize ederek maksimum petrol saklama kapasitesini kalıcı olarak artırır.',
    iconKey: 'truck',
  },
];

export interface ExtendedTechAdvantageBonuses {
  energyOutputMult: number;
  buildingMaintenanceMult: number;
  armyUpkeepMult: number;
  recruitCostMult: number;
  bonusConstructionSites: number;
  maxConstructionOfficeLevelBonus: number;
  adminGovernanceMult: number;
  researchSpeedMult: number;
  monthlyLegacyBonus: number;
  oilCapacityFlatBonus: number;
  oilCapacityPctBonus: number;
  extendedSpentTiers: number;
}

function readAdvTier(
  nation: Pick<Nation, 'techAdvantages'> | null | undefined,
  id: TechAdvantageId,
  maxTier: number
): number {
  const raw = nation?.techAdvantages?.[id] ?? 0;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(maxTier, Math.floor(raw)));
}

export function computeExtendedTechAdvantageBonuses(
  nation: Pick<Nation, 'techAdvantages'> | null | undefined
): ExtendedTechAdvantageBonuses {
  const energyTier = readAdvTier(nation, 'ENERGY_GRID_MASTERY', 5);
  const upkeepTier = readAdvTier(nation, 'ARMY_LOGISTICS_UPKEEP', 5);
  const sitesTier = readAdvTier(nation, 'CONSTRUCTION_CAPACITY', 5);
  const officeMaxTier = readAdvTier(nation, 'MAX_CONSTRUCTION_OFFICE_LEVEL', 5);
  const researchTier = readAdvTier(nation, 'RESEARCH_ACCELERATION', 5);
  const oilTier = readAdvTier(nation, 'OIL_STORAGE_LOGISTICS', 5);
  const oilPctMap = [0, 0.15, 0.3, 0.45, 0.65, 0.85];

  return {
    energyOutputMult: Number((1 + energyTier * 0.08).toFixed(3)),
    buildingMaintenanceMult: Number(Math.max(0.7, 1 - energyTier * 0.05).toFixed(3)),
    armyUpkeepMult: Number(Math.max(0.7, 1 - upkeepTier * 0.05).toFixed(3)),
    recruitCostMult: Number(Math.max(0.75, 1 - upkeepTier * 0.04).toFixed(3)),
    bonusConstructionSites: sitesTier,
    maxConstructionOfficeLevelBonus: officeMaxTier * 2,
    adminGovernanceMult: Number(Math.max(0.84, 1 - sitesTier * 0.04).toFixed(3)),
    researchSpeedMult: Number((1 + researchTier * 0.05).toFixed(3)),
    monthlyLegacyBonus: Number((researchTier * 0.4).toFixed(2)),
    oilCapacityFlatBonus: oilTier * 40,
    oilCapacityPctBonus: oilPctMap[oilTier] ?? 0,
    extendedSpentTiers: energyTier + upkeepTier + sitesTier + officeMaxTier + researchTier + oilTier,
  };
}

export const AI_EXTENDED_ADVANTAGE_WEIGHTS: Record<
  AiPersonality,
  Record<ExtendedTechAdvantageId, number>
> = {
  CONQUEROR: {
    ARMY_LOGISTICS_UPKEEP: 92,
    ENERGY_GRID_MASTERY: 62,
    CONSTRUCTION_CAPACITY: 58,
    MAX_CONSTRUCTION_OFFICE_LEVEL: 48,
    RESEARCH_ACCELERATION: 66,
    OIL_STORAGE_LOGISTICS: 72,
  },
  MERCHANT: {
    ENERGY_GRID_MASTERY: 86,
    CONSTRUCTION_CAPACITY: 84,
    MAX_CONSTRUCTION_OFFICE_LEVEL: 64,
    RESEARCH_ACCELERATION: 82,
    ARMY_LOGISTICS_UPKEEP: 56,
    OIL_STORAGE_LOGISTICS: 76,
  },
  DEFENDER: {
    ENERGY_GRID_MASTERY: 82,
    ARMY_LOGISTICS_UPKEEP: 80,
    CONSTRUCTION_CAPACITY: 74,
    MAX_CONSTRUCTION_OFFICE_LEVEL: 56,
    RESEARCH_ACCELERATION: 72,
    OIL_STORAGE_LOGISTICS: 66,
  },
  REVANCHIST: {
    ARMY_LOGISTICS_UPKEEP: 94,
    RESEARCH_ACCELERATION: 68,
    ENERGY_GRID_MASTERY: 60,
    CONSTRUCTION_CAPACITY: 56,
    MAX_CONSTRUCTION_OFFICE_LEVEL: 46,
    OIL_STORAGE_LOGISTICS: 70,
  },
};
