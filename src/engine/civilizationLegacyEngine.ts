import {
  BuildingType,
  CivilizationLegacyDefinition,
  CivilizationLegacyId,
  Nation,
  ResourceType,
  Territory,
} from '../types/game';
import { computeCourtAdvisorsModifiers } from './courtAdvisorsEngine';
import { EXTENDED_CIVILIZATION_LEGACIES, computeExtendedLegacyBonuses } from './civilizationLegacyExtended';
import { computeExtendedTechAdvantageBonuses } from './techAdvantageExtended';

export const CIVILIZATION_LEGACY_MAX_TIER = 5;

export const CIVILIZATION_LEGACIES: CivilizationLegacyDefinition[] = [
  // 1. İDARİ MİRAS (ADMINISTRATION — 4 × 5 = 20 Kademe)
  {
    id: 'EFFICIENT_INFRASTRUCTURE',
    branch: 'ADMINISTRATION',
    name: 'Verimli Altyapı & İmar',
    description:
      'Devlet mühendislik teşkilatını kurumsallaştırarak tüm eyaletlerdeki bina inşaat süresini hızlandırır ve altın maliyetini düşürür.',
    maxTier: 5,
    tierCosts: [165, 490, 1300, 2000, 2500],
    tierSummaries: [
      'İnşaat Süresi -%8 · İnşaat Maliyeti -%5',
      'İnşaat Süresi -%16 · İnşaat Maliyeti -%10',
      'İnşaat Süresi -%24 · İnşaat Maliyeti -%15',
      'İnşaat Süresi -%32 · İnşaat Maliyeti -%20',
      'İnşaat Süresi -%40 · İnşaat Maliyeti -%25',
    ],
  },
  {
    id: 'EFFICIENT_TAXATION',
    branch: 'ADMINISTRATION',
    name: 'Merkezî Vergi & Maliye',
    description:
      'Nüfus ve tahrir kayıtlarını modernize ederek vergi verimini artırır ve eyalet ekonomisine yatırım maliyetini azaltır.',
    maxTier: 5,
    tierCosts: [150, 450, 1200, 2000, 2500],
    tierSummaries: [
      'Vergi Verimi +%4 · Ekonomi Yatırımı -%6',
      'Vergi Verimi +%8 · Ekonomi Yatırımı -%12',
      'Vergi Verimi +%13 · Ekonomi Yatırımı -%18',
      'Vergi Verimi +%18 · Ekonomi Yatırımı -%24',
      'Vergi Verimi +%24 · Ekonomi Yatırımı -%30',
    ],
  },
  {
    id: 'UNIFIED_BUREAUCRACY',
    branch: 'ADMINISTRATION',
    name: 'Merkezî İdare & Hukuk Nizamı',
    description:
      'Eyalet kadılıklarını ve bürokrasiyi tek çatı altında toplayarak asimilasyonu hızlandırır ve fethedilen bölgelerdeki huzursuzluğu dizginler.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Asimilasyon +%10 · Huzursuzluk Artışı -%8',
      'Asimilasyon +%20 · Huzursuzluk Artışı -%16',
      'Asimilasyon +%32 · Huzursuzluk Artışı -%25',
      'Asimilasyon +%44 · Huzursuzluk Artışı -%32',
      'Asimilasyon +%58 · Huzursuzluk Artışı -%40',
    ],
  },
  {
    id: 'IMPERIAL_PROSPERITY',
    branch: 'ADMINISTRATION',
    name: 'Bayındır Kentler & Devlet Prestiji',
    description:
      'Saray teşrifatı ve şehircilik imtiyazlarıyla aylık Miras gelirine ölçülü katkı sağlar ve ülke genelinde istikrarın toparlanmasını destekler.',
    maxTier: 5,
    tierCosts: [185, 560, 1425, 2000, 2500],
    tierSummaries: [
      'Aylık Miras +%2 · Günlük İstikrar +0.03',
      'Aylık Miras +%4 · Günlük İstikrar +0.06',
      'Aylık Miras +%7 · Günlük İstikrar +0.10',
      'Aylık Miras +%10 · Günlük İstikrar +0.15',
      'Aylık Miras +%14 · Günlük İstikrar +0.20',
    ],
  },

  // 2. EKONOMİK MİRAS (ECONOMY — 4 × 5 = 20 Kademe)
  {
    id: 'INNOVATION_HUBS',
    branch: 'ECONOMY',
    name: 'İnovasyon & Akademi Merkezleri',
    description:
      'Başkent ve büyük şehirlerde araştırma kürsüleri kurarak aylık araştırma üretimini ve bilim üst sınırını kalıcı olarak yükseltir.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Aylık Bilim +4 · Hız +%4 · Tavan +8',
      'Aylık Bilim +9 · Hız +%8 · Tavan +16',
      'Aylık Bilim +15 · Hız +%13 · Tavan +26',
      'Aylık Bilim +22 · Hız +%18 · Tavan +38',
      'Aylık Bilim +30 · Hız +%24 · Tavan +52',
    ],
  },
  {
    id: 'MERCHANT_COUNCIL',
    branch: 'ECONOMY',
    name: 'Ticaret Meclisi & Loncalar',
    description:
      'Üretim ve dış ticaret şebekelerini destekleyerek sanayi üretimini ve ticaret gelirlerini güçlendirir.',
    maxTier: 5,
    tierCosts: [165, 490, 1300, 2000, 2500],
    tierSummaries: [
      'Üretim & Ticaret Verimi +%4',
      'Üretim & Ticaret Verimi +%8',
      'Üretim & Ticaret Verimi +%13',
      'Üretim & Ticaret Verimi +%18',
      'Üretim & Ticaret Verimi +%24',
    ],
  },
  {
    id: 'AGRICULTURAL_REVOLUTION',
    branch: 'ECONOMY',
    name: 'Tarımsal Devrim & Bereket',
    description:
      'Modern sulama kanalları ve ıslah edilmiş tahıl ambarlarıyla eyalet nüfus artışını ve kırsal vergi tabanını büyütür.',
    maxTier: 5,
    tierCosts: [150, 450, 1200, 2000, 2500],
    tierSummaries: [
      'Nüfus Artışı +%12 · Vergi Verimi +%2',
      'Nüfus Artışı +%25 · Vergi Verimi +%4',
      'Nüfus Artışı +%40 · Vergi Verimi +%6',
      'Nüfus Artışı +%56 · Vergi Verimi +%9',
      'Nüfus Artışı +%75 · Vergi Verimi +%12',
    ],
  },
  {
    id: 'ECONOMIC_BOOM',
    branch: 'ECONOMY',
    name: 'Sınai Atılım & Hazine İhracatı',
    description:
      'Sermaye piyasalarını ve ihracat tezgâhlarını teşvik ederek üretimi artırır ve kronik enflasyonu düşürür.',
    maxTier: 5,
    tierCosts: [200, 600, 1500, 2000, 2500],
    tierSummaries: [
      'Üretim & Ticaret +%3 · Enflasyon Düşüşü +0.015',
      'Üretim & Ticaret +%6 · Enflasyon Düşüşü +0.030',
      'Üretim & Ticaret +%10 · Enflasyon Düşüşü +0.050',
      'Üretim & Ticaret +%15 · Enflasyon Düşüşü +0.075',
      'Üretim & Ticaret +%20 · Enflasyon Düşüşü +0.100',
    ],
  },

  // 3. ASKERÎ MİRAS (MILITARY — 4 × 5 = 20 Kademe)
  {
    id: 'CENTRALIZED_COMMAND',
    branch: 'MILITARY',
    name: 'Merkezî Komuta & Lojistik',
    description:
      'Seferberlik ve ikmal hatlarını düzenleyerek insan gücü yenilenmesini hızlandırır ve ordu bakım giderini düşürür.',
    maxTier: 5,
    tierCosts: [165, 490, 1300, 2000, 2500],
    tierSummaries: [
      'İnsan Gücü +%6 · Ordu Bakımı -%4',
      'İnsan Gücü +%12 · Ordu Bakımı -%8',
      'İnsan Gücü +%18 · Ordu Bakımı -%12',
      'İnsan Gücü +%24 · Ordu Bakımı -%16',
      'İnsan Gücü +%30 · Ordu Bakımı -%20',
    ],
  },
  {
    id: 'IMPERIAL_DOCTRINE',
    branch: 'MILITARY',
    name: 'İmparatorluk Sefer Doktrini',
    description:
      'Subay kadrosunu ve kuşatma doktrinini geliştirerek meydan muharebesi disiplinini ve kuşatma hızını artırır.',
    maxTier: 5,
    tierCosts: [185, 560, 1425, 2000, 2500],
    tierSummaries: [
      'Disiplin +%3 · Kuşatma Hızı +%7',
      'Disiplin +%6 · Kuşatma Hızı +%14',
      'Disiplin +%10 · Kuşatma Hızı +%22',
      'Disiplin +%14 · Kuşatma Hızı +%30',
      'Disiplin +%18 · Kuşatma Hızı +%40',
    ],
  },
  {
    id: 'VETERAN_GENERALS',
    branch: 'MILITARY',
    name: 'Kıdemli Generaller & Kurmay',
    description:
      'Harbiye erkânı ve tecrübeli serdarlarla orduların doğrudan taarruz vuruş gücünü ve savunma direncini yükseltir.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Ordu Taarruzu +%3 · Savunma +%2',
      'Ordu Taarruzu +%6 · Savunma +%5',
      'Ordu Taarruzu +%10 · Savunma +%8',
      'Ordu Taarruzu +%14 · Savunma +%11',
      'Ordu Taarruzu +%18 · Savunma +%15',
    ],
  },
  {
    id: 'ARMY_TRADITION',
    branch: 'MILITARY',
    name: 'Ordu Geleneği & Askerî Hâkimiyet',
    description:
      'Nesilden nesile aktarılan kışla geleneğiyle toplam insan gücü kapasitesini genişletir ve alay eğitim maliyetini düşürür.',
    maxTier: 5,
    tierCosts: [200, 600, 1500, 2000, 2500],
    tierSummaries: [
      'İnsan Gücü Tavanı +%6 · Asker Basımı -%5',
      'İnsan Gücü Tavanı +%13 · Asker Basımı -%10',
      'İnsan Gücü Tavanı +%22 · Asker Basımı -%15',
      'İnsan Gücü Tavanı +%31 · Asker Basımı -%20',
      'İnsan Gücü Tavanı +%42 · Asker Basımı -%25',
    ],
  },

  // 4. DİPLOMATİK MİRAS (DIPLOMACY — 4 × 5 = 20 Kademe)
  {
    id: 'CONQUEST_CLAIMS',
    branch: 'DIPLOMACY',
    name: 'Fetih Hukuku & Hak İddiası',
    description:
      'Barış konferanslarında eyaletlerin savaş skoru bedelini düşürür ve fetihlerden kaynaklanan agresif genişlemeyi azaltır.',
    maxTier: 5,
    tierCosts: [200, 600, 1500, 2000, 2500],
    tierSummaries: [
      'Barış Eyalet Puanı -%6 · Agresif Genişleme -%5',
      'Barış Eyalet Puanı -%12 · Agresif Genişleme -%10',
      'Barış Eyalet Puanı -%18 · Agresif Genişleme -%15',
      'Barış Eyalet Puanı -%24 · Agresif Genişleme -%20',
      'Barış Eyalet Puanı -%30 · Agresif Genişleme -%25',
    ],
  },
  {
    id: 'DIPLOMATIC_CORPS',
    branch: 'DIPLOMACY',
    name: 'Hariciye & Elçilik Teşkilatı',
    description:
      'Kalıcı elçilikler kurarak günlük diplomasi puanı üretimini, ittifak kapasitesini ve diplomatik teklif kabul şansını artırır.',
    maxTier: 5,
    tierCosts: [150, 450, 1200, 2000, 2500],
    tierSummaries: [
      'Günlük Diplomasi +0.25 · Kabul +%3',
      'Günlük Diplomasi +0.50 · İttifak +1 · Kabul +%6',
      'Günlük Diplomasi +0.85 · Ticaret +1 · Kabul +%10',
      'Günlük Diplomasi +1.25 · İttifak +2 · Kabul +%14',
      'Günlük Diplomasi +1.70 · Ticaret +2 · Kabul +%18',
    ],
  },
  {
    id: 'ALLIANCE_HEGEMONY',
    branch: 'DIPLOMACY',
    name: 'İttifak & Haraç Sistemi',
    description:
      'Büyük güçler nezdinde ittifak ağını ve ticari ayrıcalık kotalarını genişleterek diplomatik nüfuzu pekiştirir.',
    maxTier: 5,
    tierCosts: [185, 560, 1425, 2000, 2500],
    tierSummaries: [
      'Ticaret Kotası +1 · Kabul +%2',
      'İttifak +1 · Ticaret +1 · Kabul +%4',
      'İttifak +2 · Ticaret +2 · Kabul +%6',
      'İttifak +3 · Ticaret +3 · Kabul +%9',
      'İttifak +4 · Ticaret +4 · Kabul +%12',
    ],
  },
  {
    id: 'DIPLOMATIC_DETENTE',
    branch: 'DIPLOMACY',
    name: 'Devletler Hukuku & Yumuşama',
    description:
      'Uluslararası meşruiyet zemini kurarak agresif genişleme izini hızla siler ve aylık Medeniyet Mirasını besler.',
    maxTier: 5,
    tierCosts: [175, 525, 1350, 2000, 2500],
    tierSummaries: [
      'Agresiflik Sönümü +%12 · Miras +%2',
      'Agresiflik Sönümü +%25 · Miras +%4',
      'Agresiflik Sönümü +%40 · Miras +%6',
      'Agresiflik Sönümü +%58 · Miras +%8',
      'Agresiflik Sönümü +%78 · Miras +%10',
    ],
  },
  ...EXTENDED_CIVILIZATION_LEGACIES,
];

/** Buildings whose primary role is generating Civilization Legacy Points cost 0 Legacy to construct */
export const LEGACY_GENERATOR_BUILDINGS = new Set<BuildingType>([
  'monument',
  'nationalMuseum',
  'capitalPalace',
]);

/**
 * Computes the Legacy Point cost required to upgrade a building from `currentLvl` to `currentLvl + 1`.
 * - Legacy-generating buildings (`monument`, `nationalMuseum`, `capitalPalace`) always cost 0 Legacy (built with Gold to earn Legacy).
 * - Level 1 (`currentLvl === 0`) basic infrastructure costs 0 Legacy so nations can lay basic foundations.
 * - Higher tiers (`Lv.2 -> Lv.5`) require increasing Civilization Legacy Points (`5 -> 12 -> 22 -> 34`),
 *   preventing 1-year gold-spam industrialization without cultural/administrative Legacy capacity.
 */
export function computeBuildingLegacyCost(
  building: BuildingType,
  currentLvl: number
): number {
  if (LEGACY_GENERATOR_BUILDINGS.has(building)) return 0;
  if (currentLvl <= 0) return 0;
  const tierCosts = [0, 5, 9, 14, 20];
  const base = tierCosts[Math.min(currentLvl, tierCosts.length - 1)] ?? 20;
  if (
    building === 'factory' ||
    building === 'university' ||
    building === 'mint' ||
    building === 'tradeHub'
  ) {
    return base;
  }
  return Math.max(2, Math.round(base * 0.7));
}

export function getNationLegacyPoints(
  nation: Pick<Nation, 'legacyPoints'> | null | undefined
): number {
  if (!nation) return 0;
  if (typeof nation.legacyPoints === 'number' && Number.isFinite(nation.legacyPoints)) {
    return Math.max(0, Number(nation.legacyPoints.toFixed(2)));
  }
  return 24;
}

export function getCivilizationLegacyTier(
  nation: Pick<Nation, 'civilizationLegacies'> | null | undefined,
  legacyId: CivilizationLegacyId
): number {
  const raw = nation?.civilizationLegacies?.[legacyId] ?? 0;
  return Math.max(0, Math.min(CIVILIZATION_LEGACY_MAX_TIER, Math.floor(raw)));
}

export interface NationLegacyBreakdown {
  baseMonthly: number;
  buildingsMonthly: number;
  rawBuildingMonthly: number;
  resourcesMonthly: number;
  advantageMonthly: number;
  totalMonthlyLegacy: number;
  monthlyLegacyGain: number;
  dailyLegacyGain: number;
  monumentLevels: number;
  museumLevels: number;
  palaceLevels: number;
}

const LEGACY_PRECIOUS_RESOURCES: Partial<Record<ResourceType, number>> = {
  ALTIN: 0.45,
  FINANS_MERKEZI: 0.55,
  PAMUK: 0.3,
  NADIR_TOPRAK: 0.4,
  TICARET_BOGAZI: 0.5,
  IPEK_BAHARAT: 0.35,
  MERMER_TAS: 0.3,
};

export function computeNationLegacyBreakdown(
  nation: Nation | null | undefined,
  territories: Record<string, Territory> | Territory[]
): NationLegacyBreakdown {
  if (!nation || nation.isEliminated) {
    return {
      baseMonthly: 0,
      buildingsMonthly: 0,
      rawBuildingMonthly: 0,
      resourcesMonthly: 0,
      advantageMonthly: 0,
      totalMonthlyLegacy: 0,
      monthlyLegacyGain: 0,
      dailyLegacyGain: 0,
      monumentLevels: 0,
      museumLevels: 0,
      palaceLevels: 0,
    };
  }

  // Sovereignty & ideology base (Monarchy/Authoritarian/Democratic traditions)
  const baseMonthly =
    nation.ideology === 'MONARCHY'
      ? 1.35
      : nation.ideology === 'DEMOCRACY'
      ? 1.25
      : 1.15;

  let monumentLevels = 0;
  let museumLevels = 0;
  let palaceLevels = 0;
  let academicLevels = 0;
  const seenResources = new Set<ResourceType>();
  let resourcesMonthly = 0;

  const list = Array.isArray(territories)
    ? territories
    : Object.values(territories);
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t || t.ownerId !== nation.id || t.isOccupied) continue;
    const b = t.buildings || {};
    monumentLevels += b.monument || 0;
    museumLevels += b.nationalMuseum || 0;
    palaceLevels += b.capitalPalace || 0;
    academicLevels += (b.university || 0) + (b.observatory || 0) + (b.researchCenter || 0) * 3 + (b.diplomaticEmbassy || 0) * 3.4;

    const resBonus = LEGACY_PRECIOUS_RESOURCES[t.resource];
    if (resBonus && !seenResources.has(t.resource)) {
      seenResources.add(t.resource);
      resourcesMonthly += resBonus;
    }
  }

  // Legacy building generation + Permanent Capital Investment (+0.6/mo per tier):
  // Monument: +0.45/mo, National Museum: +1.95/mo, Royal/Capital Palace: +2.15/mo, University/Observatory: +0.25/mo
  const capitalInvMax = getNationInvestmentMaxTier(nation, 'capital');
  const capitalInvTier = Math.max(
    0,
    Math.min(capitalInvMax, Math.floor(nation.capitalInvestmentTier ?? 0))
  );
  // Preserve early progress; only output above 15/month from buildings has diminishing returns.
  // Capital investment is not a building and keeps its original contribution.
  const rawBuildingMonthly = Number((
    monumentLevels * 0.45 + museumLevels * 1.95 +
    palaceLevels * 2.15 + academicLevels * 0.25
  ).toFixed(2));
  const buildingsMonthly = Number((
    Math.min(15, rawBuildingMonthly) +
    Math.max(0, rawBuildingMonthly - 15) * 0.25 + capitalInvTier * 0.6
  ).toFixed(2));

  const dipAdv = nation.techAdvantages?.DIPLOMATIC_REPUTATION ?? 0;
  const capAdv = nation.techAdvantages?.RESEARCH_CAP ?? 0;
  const courtMods = computeCourtAdvisorsModifiers(nation);
  const extAdv = computeExtendedTechAdvantageBonuses(nation);
  const advantageMonthly = Number(
    (dipAdv * 0.35 + capAdv * 0.25 + courtMods.monthlyLegacyBonus + extAdv.monthlyLegacyBonus).toFixed(2)
  );

  const prosperityTier = getCivilizationLegacyTier(nation, 'IMPERIAL_PROSPERITY');
  const detenteTier = getCivilizationLegacyTier(nation, 'DIPLOMATIC_DETENTE');
  const prosperityMultMap = [1, 1.02, 1.04, 1.07, 1.1, 1.14];
  const detenteMultMap = [1, 1.02, 1.04, 1.06, 1.08, 1.1];
  const legacyGainMult =
    (prosperityMultMap[prosperityTier] ?? 1) *
    (detenteMultMap[detenteTier] ?? 1) *
    computeExtendedLegacyBonuses(nation).extraLegacyGainMult;

  const stabilityFactor = Math.max(0.65, 0.8 + (nation.stability || 70) / 350);
  const totalMonthlyLegacy = Number(
    (
      (baseMonthly + buildingsMonthly + resourcesMonthly + advantageMonthly) *
      stabilityFactor *
      legacyGainMult
    ).toFixed(2)
  );
  const dailyLegacyGain = Number((totalMonthlyLegacy / 30).toFixed(4));

  return {
    baseMonthly: Number(baseMonthly.toFixed(2)),
    buildingsMonthly,
    rawBuildingMonthly,
    resourcesMonthly: Number(resourcesMonthly.toFixed(2)),
    advantageMonthly,
    totalMonthlyLegacy,
    monthlyLegacyGain: totalMonthlyLegacy,
    dailyLegacyGain,
    monumentLevels,
    museumLevels,
    palaceLevels,
  };
}

export interface CivilizationLegacyModifiers {
  buildCostMult: number;
  buildDurationMult: number;
  taxEfficiencyBonusPct: number;
  taxMult: number;
  investEconomyCostMult: number;
  assimilationSpeedMult: number;
  unrestDriftMult: number;
  legacyGainMult: number;
  stabilityRecoveryBonus: number;
  monthlyResearchBonus: number;
  researchSpeedMult: number;
  researchCapBonus: number;
  productionTradeBonusPct: number;
  productionMult: number;
  tradeMult: number;
  popGrowthMult: number;
  inflationReliefBonus: number;
  manpowerRecoveryMult: number;
  manpowerCapMult: number;
  recruitCostMult: number;
  armyUpkeepMult: number;
  combatDisciplineDelta: number;
  disciplineDelta: number;
  combatAttackDelta: number;
  combatDefenseDelta: number;
  siegeSpeedMult: number;
  peaceWarScoreCostMult: number;
  aeGainMult: number;
  aeDecayMult: number;
  dailyDiplomacyBonus: number;
  diplomaticAcceptanceBonus: number;
  bonusAlliances: number;
  bonusTradePacts: number;
  buildingMaintenanceMult: number;
  totalUnlockedTiers: number;
  totalUnlockedLegacyTiers: number;
}

export function computeCivilizationLegacyModifiers(
  nation:
    | Pick<
        Nation,
        | 'civilizationLegacies'
        | 'economyInvestmentTier'
        | 'researchInvestmentTier'
        | 'militaryAcademyTier'
        | 'logisticsInvestmentTier'
        | 'capitalInvestmentTier'
        | 'justicePalaceTier'
        | 'techAdvantages'
        | 'advisors'
        | 'battleTacticId'
      >
    | null
    | undefined
): CivilizationLegacyModifiers {
  const courtMods = computeCourtAdvisorsModifiers(nation);
  const extLeg = computeExtendedLegacyBonuses(nation);
  const infra = getCivilizationLegacyTier(nation, 'EFFICIENT_INFRASTRUCTURE');
  const tax = getCivilizationLegacyTier(nation, 'EFFICIENT_TAXATION');
  const bureau = getCivilizationLegacyTier(nation, 'UNIFIED_BUREAUCRACY');
  const prosp = getCivilizationLegacyTier(nation, 'IMPERIAL_PROSPERITY');

  const inno = getCivilizationLegacyTier(nation, 'INNOVATION_HUBS');
  const merch = getCivilizationLegacyTier(nation, 'MERCHANT_COUNCIL');
  const agri = getCivilizationLegacyTier(nation, 'AGRICULTURAL_REVOLUTION');
  const boom = getCivilizationLegacyTier(nation, 'ECONOMIC_BOOM');

  const cmd = getCivilizationLegacyTier(nation, 'CENTRALIZED_COMMAND');
  const imp = getCivilizationLegacyTier(nation, 'IMPERIAL_DOCTRINE');
  const vet = getCivilizationLegacyTier(nation, 'VETERAN_GENERALS');
  const trad = getCivilizationLegacyTier(nation, 'ARMY_TRADITION');

  const conq = getCivilizationLegacyTier(nation, 'CONQUEST_CLAIMS');
  const dip = getCivilizationLegacyTier(nation, 'DIPLOMATIC_CORPS');
  const heg = getCivilizationLegacyTier(nation, 'ALLIANCE_HEGEMONY');
  const det = getCivilizationLegacyTier(nation, 'DIPLOMATIC_DETENTE');

  const econInvTier = Math.max(
    0,
    Math.min(
      getNationInvestmentMaxTier(nation, 'economy'),
      Math.floor(nation?.economyInvestmentTier ?? 0)
    )
  );
  const resInvTier = Math.max(
    0,
    Math.min(
      getNationInvestmentMaxTier(nation, 'research'),
      Math.floor(nation?.researchInvestmentTier ?? 0)
    )
  );
  const milAcademyTier = Math.max(
    0,
    Math.min(
      getNationInvestmentMaxTier(nation, 'military'),
      Math.floor(nation?.militaryAcademyTier ?? 0)
    )
  );
  const logisticsTier = Math.max(
    0,
    Math.min(
      getNationInvestmentMaxTier(nation, 'logistics'),
      Math.floor(nation?.logisticsInvestmentTier ?? 0)
    )
  );
  const capitalInvTier = Math.max(
    0,
    Math.min(
      getNationInvestmentMaxTier(nation, 'capital'),
      Math.floor(nation?.capitalInvestmentTier ?? 0)
    )
  );

  const taxMap = [0, 4, 8, 13, 18, 24];
  const agriTaxMap = [0, 2, 4, 6, 9, 12];
  const bureauAssimMap = [1, 1.1, 1.2, 1.32, 1.44, 1.58];
  const bureauUnrestMap = [1, 0.92, 0.84, 0.75, 0.68, 0.6];
  const prospLegacyMap = [1, 1.02, 1.04, 1.07, 1.1, 1.14];
  const prospStabMap = [0, 0.03, 0.06, 0.1, 0.15, 0.2];

  const innoMonthlyMap = [0, 4, 9, 15, 22, 30];
  const innoSpeedMap = [1, 1.04, 1.08, 1.13, 1.18, 1.24];
  const innoCapMap = [0, 8, 16, 26, 38, 52];
  const merchMap = [0, 4, 8, 13, 18, 24];
  const boomProdMap = [0, 3, 6, 10, 15, 20];
  const boomInfMap = [0, 0.015, 0.03, 0.05, 0.075, 0.1];
  const agriPopMap = [1, 1.12, 1.25, 1.4, 1.56, 1.75];

  const impDiscMap = [0, 0.03, 0.06, 0.1, 0.14, 0.18];
  const impSiegeMap = [1, 1.07, 1.14, 1.22, 1.3, 1.4];
  const vetAtkMap = [0, 0.03, 0.06, 0.1, 0.14, 0.18];
  const vetDefMap = [0, 0.02, 0.05, 0.08, 0.11, 0.15];
  const tradCapMap = [1, 1.06, 1.13, 1.22, 1.31, 1.42];
  const tradCostMap = [1, 0.95, 0.9, 0.85, 0.8, 0.75];

  const dipDailyMap = [0, 0.25, 0.5, 0.85, 1.25, 1.7];
  const dipAcceptMap = [0, 3, 6, 10, 14, 18];
  const hegAllianceMap = [0, 0, 1, 2, 3, 4];
  const hegTradeMap = [0, 1, 1, 2, 3, 4];
  const hegAcceptMap = [0, 2, 4, 6, 9, 12];
  const detAeDecayMap = [1, 1.12, 1.25, 1.4, 1.58, 1.78];
  const detLegacyMap = [1, 1.02, 1.04, 1.06, 1.08, 1.1];

  const taxBonusPct = Number(
    (
      (taxMap[tax] ?? 0) +
      (agriTaxMap[agri] ?? 0) +
      econInvTier * 1.2 +
      capitalInvTier * 0.8 +
      courtMods.taxEfficiencyPct
    ).toFixed(2)
  );
  const prodTradePct = Number(
    (
      (merchMap[merch] ?? 0) +
      (boomProdMap[boom] ?? 0) +
      econInvTier * 1.0 +
      capitalInvTier * 0.8 +
      courtMods.productionIncomePct +
      extLeg.extraProductionPct
    ).toFixed(2)
  );
  const discDelta = Number((impDiscMap[imp] ?? 0).toFixed(4));
  const combatAttackDelta = Number(
    (
      milAcademyTier * 0.03 +
      (vetAtkMap[vet] ?? 0) +
      courtMods.armyAttackPct / 100 +
      extLeg.extraCombatAttackDelta
    ).toFixed(4)
  );
  const combatDefenseDelta = Number(
    (
      milAcademyTier * 0.03 +
      (vetDefMap[vet] ?? 0) +
      courtMods.armyDefensePct / 100 +
      extLeg.extraCombatDefenseDelta
    ).toFixed(4)
  );
  const siegeMult = Number((impSiegeMap[imp] ?? 1).toFixed(3));
  const manpowerRecMult = Number(
    (
      1 +
      cmd * 0.06 +
      logisticsTier * 0.04 +
      courtMods.manpowerRecoveryPct / 100
    ).toFixed(3)
  );
  const armyUpkeepMult = Number(
    Math.max(
      0.5,
      1 -
        cmd * 0.04 -
        logisticsTier * 0.025 -
        courtMods.armyUpkeepDiscountPct / 100
    ).toFixed(3)
  );
  const totalTiers =
    infra + tax + bureau + prosp +
    inno + merch + agri + boom +
    cmd + imp + vet + trad +
    conq + dip + heg + det +
    extLeg.extendedTierSum;

  return {
    buildCostMult: Number(
      Math.max(
        0.55,
        1 - infra * 0.05 - courtMods.constructionCostDiscountPct / 100
      ).toFixed(3)
    ),
    buildDurationMult: Number(
      Math.max(
        0.48,
        1 - infra * 0.08 - extLeg.buildDurationExtraDiscount - courtMods.constructionSpeedDiscountPct / 100
      ).toFixed(3)
    ),
    taxEfficiencyBonusPct: taxBonusPct,
    taxMult: Number((1 + taxBonusPct / 100).toFixed(4)),
    investEconomyCostMult: Number(
      Math.max(
        0.7,
        1 - tax * 0.06 - courtMods.economyInvestDiscountPct / 100
      ).toFixed(3)
    ),
    assimilationSpeedMult: Number(
      (
        (bureauAssimMap[bureau] ?? 1) +
        courtMods.assimilationSpeedPct / 100
      ).toFixed(3)
    ),
    unrestDriftMult: Number(((bureauUnrestMap[bureau] ?? 1) * extLeg.extraUnrestDriftMult).toFixed(3)),
    legacyGainMult: Number(
      ((prospLegacyMap[prosp] ?? 1) * (detLegacyMap[det] ?? 1) * extLeg.extraLegacyGainMult).toFixed(3)
    ),
    stabilityRecoveryBonus: prospStabMap[prosp] ?? 0,
    monthlyResearchBonus: Number(
      (
        (innoMonthlyMap[inno] ?? 0) +
        resInvTier * 3.5 +
        courtMods.monthlyResearchBonus
      ).toFixed(2)
    ),
    researchSpeedMult: Number(
      ((innoSpeedMap[inno] ?? 1) + extLeg.extraResearchSpeedDelta + courtMods.researchSpeedPct / 100).toFixed(3)
    ),
    researchCapBonus:
      (innoCapMap[inno] ?? 0) + resInvTier * 6 + capitalInvTier * 5,
    productionTradeBonusPct: prodTradePct,
    productionMult: Number((1 + prodTradePct / 100).toFixed(4)),
    tradeMult: Number((1 + prodTradePct / 100).toFixed(4)),
    popGrowthMult: agriPopMap[agri] ?? 1,
    inflationReliefBonus: boomInfMap[boom] ?? 0,
    manpowerRecoveryMult: manpowerRecMult,
    manpowerCapMult: tradCapMap[trad] ?? 1,
    recruitCostMult: tradCostMap[trad] ?? 1,
    armyUpkeepMult,
    combatDisciplineDelta: discDelta,
    disciplineDelta: discDelta,
    combatAttackDelta,
    combatDefenseDelta,
    siegeSpeedMult: siegeMult,
    peaceWarScoreCostMult: Number((1 - conq * 0.06).toFixed(3)),
    aeGainMult: Number((1 - conq * 0.05).toFixed(3)),
    aeDecayMult: detAeDecayMap[det] ?? 1,
    dailyDiplomacyBonus: Number(((dipDailyMap[dip] ?? 0) + extLeg.extraDailyDiplomacyBonus).toFixed(2)),
    diplomaticAcceptanceBonus:
      (dipAcceptMap[dip] ?? 0) + (hegAcceptMap[heg] ?? 0),
    bonusAlliances: hegAllianceMap[heg] ?? 0,
    bonusTradePacts: hegTradeMap[heg] ?? 0,
    buildingMaintenanceMult: extLeg.buildingMaintenanceMult,
    totalUnlockedTiers: totalTiers,
    totalUnlockedLegacyTiers: totalTiers,
  };
}

export function unlockCivilizationLegacyTier(
  nation: Nation,
  legacyId: CivilizationLegacyId
):
  | { ok: true; nation: Nation; nextTier: number; spentLegacy: number }
  | { ok: false; error: string } {
  const def = CIVILIZATION_LEGACIES.find((l) => l.id === legacyId);
  if (!def) {
    return { ok: false, error: 'Geçersiz medeniyet mirası seçimi.' };
  }
  const currentTier = getCivilizationLegacyTier(nation, legacyId);
  if (currentTier >= def.maxTier) {
    return {
      ok: false,
      error: `${def.name} zaten azami kademeye (${def.maxTier}/${def.maxTier}) ulaştı.`,
    };
  }
  const cost = def.tierCosts[currentTier];
  const available = getNationLegacyPoints(nation);
  if (available < cost) {
    return {
      ok: false,
      error: `Yetersiz Miras Puanı! (${cost} Miras gerekli, mevcut: ${available.toFixed(1)})`,
    };
  }
  const nextTier = currentTier + 1;
  return {
    ok: true,
    nextTier,
    spentLegacy: cost,
    nation: {
      ...nation,
      legacyPoints: Number((available - cost).toFixed(2)),
      civilizationLegacies: {
        ...(nation.civilizationLegacies || {}),
        [legacyId]: nextTier,
      },
    },
  };
}

export interface AffordableCivilizationLegacyItem {
  id: CivilizationLegacyId;
  name: string;
  branch: CivilizationLegacyDefinition['branch'];
  currentTier: number;
  nextTier: number;
  cost: number;
  summary: string;
}

/**
 * Returns all Civilization Legacy tiers that the nation can currently unlock
 * with its available `legacyPoints`, sorted by lowest cost first.
 */
export function getAffordableCivilizationLegacies(
  nation:
    | Pick<Nation, 'legacyPoints' | 'civilizationLegacies' | 'isEliminated'>
    | null
    | undefined
): AffordableCivilizationLegacyItem[] {
  if (!nation || nation.isEliminated) return [];
  const available = getNationLegacyPoints(nation);
  const items: AffordableCivilizationLegacyItem[] = [];
  for (const def of CIVILIZATION_LEGACIES) {
    const currentTier = getCivilizationLegacyTier(nation, def.id);
    if (currentTier >= def.maxTier) continue;
    const cost = def.tierCosts[currentTier];
    if (typeof cost === 'number' && available >= cost) {
      items.push({
        id: def.id,
        name: def.name,
        branch: def.branch,
        currentTier,
        nextTier: currentTier + 1,
        cost,
        summary: def.tierSummaries[currentTier] || def.description,
      });
    }
  }
  items.sort((a, b) => a.cost - b.cost || a.currentTier - b.currentTier);
  return items;
}

/**
 * AoH3 Province Economy Investment ("Invest in Economy"):
 * Max investable economy in a province scales with population and urban/capital status,
 * preventing tiny rural villages from being infinitely pumped with gold.
 */
export function computeProvinceMaxEconomyInvestment(
  territory: Pick<Territory, 'population' | 'isCapital' | 'baseGdp'>
): number {
  const pop = Math.max(20, territory.population || 150);
  const popCap = Math.round(12 + Math.sqrt(pop) * 1.45);
  const capBonus = territory.isCapital ? 18 : 0;
  return Math.max(16, Math.min(90, popCap + capBonus));
}

export function computeInvestInProvinceEconomyCost(
  territory: Territory,
  nation: Nation
): { goldCost: number; legacyCost: number; gainGdp: number; maxCap: number; currentInvested: number } {
  const maxCap = computeProvinceMaxEconomyInvestment(territory);
  const currentInvested = Math.max(0, territory.economyInvested ?? 0);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const stepIndex = Math.floor(currentInvested / 2);
  const utilRatio = currentInvested / Math.max(1, maxCap);
  const wealthSurcharge = Math.max(0, Math.floor((territory.baseGdp || 40) - 55) * 4);
  const saturationSurcharge = utilRatio > 0.5 ? Math.round((utilRatio - 0.5) * 280) : 0;
  const rawGold =
    360 +
    stepIndex * 140 +
    Math.floor(stepIndex * stepIndex * 16) +
    wealthSurcharge +
    saturationSurcharge;
  const goldCost = Math.max(
    260,
    Math.round(rawGold * legMods.investEconomyCostMult)
  );
  const legacyCost = Math.max(3, Math.min(24, 3 + Math.floor(stepIndex * 0.95)));
  const gainGdp = territory.isCapital ? 2 : 1;
  return { goldCost, legacyCost, gainGdp, maxCap, currentInvested };
}

export const PROVINCE_MANPOWER_INVEST_DAILY_GAIN = 18; // +540 / month base
export const PROVINCE_MANPOWER_INVEST_CAP_GAIN = 3_000;

/**
 * Province Manpower Investment:
 * Players can invest gold directly in their cities to raise monthly manpower recovery and max manpower pool.
 */
export function computeProvinceMaxManpowerInvestment(
  territory: Pick<Territory, 'population' | 'isCapital'>
): number {
  const pop = Math.max(20, territory.population || 150);
  const popTier = Math.round(4 + Math.sqrt(pop) * 0.42);
  const capBonus = territory.isCapital ? 5 : 0;
  return Math.max(6, Math.min(25, popTier + capBonus));
}

export function computeInvestInProvinceManpowerCost(
  territory: Territory,
  nation: Nation
): {
  goldCost: number;
  dailyManpowerGain: number;
  monthlyManpowerGain: number;
  capGain: number;
  maxLevel: number;
  currentLevel: number;
} {
  const maxLevel = computeProvinceMaxManpowerInvestment(territory);
  const currentLevel = Math.max(
    0,
    Math.min(maxLevel, Math.floor(territory.manpowerInvested ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const rawGold = 150 + currentLevel * 55 + Math.floor(currentLevel * currentLevel * 6);
  const goldCost = Math.max(
    100,
    Math.round(rawGold * legMods.investEconomyCostMult)
  );
  const dailyManpowerGain = PROVINCE_MANPOWER_INVEST_DAILY_GAIN;
  return {
    goldCost,
    dailyManpowerGain,
    monthlyManpowerGain: dailyManpowerGain * 30,
    capGain: PROVINCE_MANPOWER_INVEST_CAP_GAIN,
    maxLevel,
    currentLevel,
  };
}

export const MAX_NATIONAL_INVESTMENT_TIER = 10;

export type NationalInvestmentKind =
  | 'capital'
  | 'military'
  | 'logistics'
  | 'justice'
  | 'economy'
  | 'research';

/**
 * Computes the dynamic maximum tier for a permanent national investment.
 * Base cap is 10; unlocking the corresponding Technology Advantage (+2 per tier, up to 5 tiers)
 * raises the maximum cap up to 20 for Capital, Military Academy, Logistics, and Justice Palace.
 */
export function getNationInvestmentMaxTier(
  nation: Pick<Nation, 'techAdvantages'> | null | undefined,
  kind: NationalInvestmentKind
): number {
  const adv = nation?.techAdvantages;
  let advTier = 0;
  if (kind === 'capital') advTier = adv?.MAX_CAPITAL_LEVEL ?? 0;
  else if (kind === 'military') advTier = adv?.MAX_MILITARY_ACADEMY_LEVEL ?? 0;
  else if (kind === 'logistics') advTier = adv?.MAX_LOGISTICS_LEVEL ?? 0;
  else if (kind === 'justice') advTier = adv?.MAX_JUSTICE_PALACE_LEVEL ?? 0;
  const clampedAdv = Math.max(
    0,
    Math.min(5, Math.floor(Number.isFinite(advTier) ? advTier : 0))
  );
  return MAX_NATIONAL_INVESTMENT_TIER + clampedAdv * 2;
}

/**
 * Steep progressive cost formula for national investments:
 * Every level becomes substantially more expensive so permanent national institutions
 * require genuine long-term fiscal commitment instead of cheap spamming.
 */
function computeSteepInvestmentCost(
  baseGold: number,
  stepGold: number,
  baseLegacy: number,
  currentTier: number,
  discountMult = 1
): { goldCost: number; legacyCost: number } {
  const expGold =
    baseGold * Math.pow(1.38, currentTier) + currentTier * stepGold;
  const goldCost = Math.round(expGold * discountMult);
  const legacyCost = Math.max(
    6,
    Math.round(baseLegacy * 0.75 + currentTier * 4 + Math.floor(currentTier * currentTier * 0.4))
  );
  return { goldCost, legacyCost };
}

export function computeNationalTaxInfrastructureCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'economy');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.economyInvestmentTier ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1650,
    480,
    24,
    currentTier,
    legMods.investEconomyCostMult
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export function computeResearchAcademyInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'research');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.researchInvestmentTier ?? 0))
  );
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1250,
    340,
    20,
    currentTier
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export function computeMilitaryAcademyInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'military');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.militaryAcademyTier ?? 0))
  );
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1350,
    380,
    20,
    currentTier
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export function computeLogisticsInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'logistics');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.logisticsInvestmentTier ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1100,
    310,
    18,
    currentTier,
    legMods.investEconomyCostMult
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export function computeCapitalInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'capital');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.capitalInvestmentTier ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1400,
    400,
    22,
    currentTier,
    legMods.investEconomyCostMult
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export function computeJusticePalaceInvestmentCost(nation: Nation): {
  currentTier: number;
  maxTier: number;
  goldCost: number;
  legacyCost: number;
} {
  const maxTier = getNationInvestmentMaxTier(nation, 'justice');
  const currentTier = Math.max(
    0,
    Math.min(maxTier, Math.floor(nation.justicePalaceTier ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const { goldCost, legacyCost } = computeSteepInvestmentCost(
    1250,
    360,
    20,
    currentTier,
    legMods.investEconomyCostMult
  );
  return {
    currentTier,
    maxTier,
    goldCost,
    legacyCost,
  };
}

export interface NationCrimeProfile {
  crimeRatePct: number; // 0 .. 48%
  crimeEconomyPenaltyPct: number; // 0 .. 40.8% reduction on tax & production
  economyMultiplier: number; // 0.59 .. 1.0
  justicePalaceTier: number;
  justiceReductionPct: number;
  courthouseReductionPct: number;
  baseCrimeDriversPct: number;
}

/**
 * Computes a nation's domestic Crime Rate (Suç Oranı) and resulting economic penalty.
 * Higher unrest, low stability, war exhaustion, and large unpoliced territories raise crime;
 * upgrading Adalet Sarayı (Palace of Justice) and building provincial courthouses reduces crime
 * and protects national tax & production output.
 */
export function computeNationCrimeProfile(
  nation: Nation | null | undefined,
  territories: Record<string, Territory> | Territory[]
): NationCrimeProfile {
  if (!nation || nation.isEliminated) {
    return {
      crimeRatePct: 0,
      crimeEconomyPenaltyPct: 0,
      economyMultiplier: 1,
      justicePalaceTier: 0,
      justiceReductionPct: 0,
      courthouseReductionPct: 0,
      baseCrimeDriversPct: 0,
    };
  }

  let ownedCount = 0;
  let unrestSum = 0;
  let courthouseSum = 0;
  let policeStationSum = 0;
  let unassimilatedCount = 0;

  if (Array.isArray(territories)) {
    for (let i = 0; i < territories.length; i++) {
      const t = territories[i];
      if (!t || t.ownerId !== nation.id || t.isOccupied) continue;
      ownedCount++;
      unrestSum += Math.max(0, Math.min(100, t.unrest || 0));
      courthouseSum += t.buildings?.courthouse || 0;
      policeStationSum += t.buildings?.policeStation || 0;
      if ((t.assimilation ?? 100) < 95 && t.coreOwnerId !== nation.id) {
        unassimilatedCount++;
      }
    }
  } else {
    for (const k in territories) {
      const t = territories[k];
      if (!t || t.ownerId !== nation.id || t.isOccupied) continue;
      ownedCount++;
      unrestSum += Math.max(0, Math.min(100, t.unrest || 0));
      courthouseSum += t.buildings?.courthouse || 0;
      policeStationSum += t.buildings?.policeStation || 0;
      if ((t.assimilation ?? 100) < 95 && t.coreOwnerId !== nation.id) {
        unassimilatedCount++;
      }
    }
  }

  const avgUnrest = ownedCount > 0 ? unrestSum / ownedCount : 0;
  const avgCourthouse = ownedCount > 0 ? courthouseSum / ownedCount : 0;
  const avgPoliceStation = ownedCount > 0 ? policeStationSum / ownedCount : 0;
  const unassimilatedRatio =
    ownedCount > 0 ? unassimilatedCount / ownedCount : 0;

  const stability = Math.max(0, Math.min(100, nation.stability ?? 70));
  const warExhaustion = Math.max(0, Math.min(100, nation.warExhaustion ?? 0));

  const sprawlCrime = Math.min(14, ownedCount * 0.34);
  const unrestCrime = avgUnrest * 0.28;
  const stabilityCrime = Math.max(0, 75 - stability) * 0.24;
  const warCrime = warExhaustion * 0.14;
  const frontierCrime = unassimilatedRatio * 6.5;

  const baseCrimeDriversPct = Number(
    (
      6.5 +
      sprawlCrime +
      unrestCrime +
      stabilityCrime +
      warCrime +
      frontierCrime
    ).toFixed(1)
  );

  const maxJustice = getNationInvestmentMaxTier(nation, 'justice');
  const justicePalaceTier = Math.max(
    0,
    Math.min(maxJustice, Math.floor(nation.justicePalaceTier ?? 0))
  );
  const justiceReductionPct = Number((justicePalaceTier * 2.8).toFixed(1));
  const courthouseReductionPct = Number(
    Math.min(18, avgCourthouse * 2.5 + avgPoliceStation * 4.2).toFixed(1)
  );
  const highStabilityRelief = Math.max(0, stability - 80) * 0.15;

  const crimeRatePct = Number(
    Math.max(
      0,
      Math.min(
        48,
        baseCrimeDriversPct -
          justiceReductionPct -
          courthouseReductionPct -
          highStabilityRelief
      )
    ).toFixed(1)
  );

  const crimeEconomyPenaltyPct = Number((crimeRatePct * 0.85).toFixed(1));
  const economyMultiplier = Number(
    Math.max(0.55, 1 - crimeEconomyPenaltyPct / 100).toFixed(4)
  );

  return {
    crimeRatePct,
    crimeEconomyPenaltyPct,
    economyMultiplier,
    justicePalaceTier,
    justiceReductionPct,
    courthouseReductionPct,
    baseCrimeDriversPct,
  };
}

/**
 * Weekly AI permanent national investment pass:
 * Allows AI countries with surplus treasury and Civilization Legacy Points to upgrade
 * Capital, Justice Palace, Economy, Research, Military Academy, and Logistics so that
 * players inspecting foreign countries see living, competing state investments.
 */
export function applyAiNationalInvestments(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  playerNationId: string,
  pregroupedOwnedTerritories?: Record<string, Territory[]>
): boolean {
  let anyChanged = false;
  let ownedByOwner = pregroupedOwnedTerritories;

  for (const nId in nations) {
    const nation = nations[nId];
    if (!nation || nation.isEliminated || nation.id === playerNationId) continue;
    const availableLegacy = getNationLegacyPoints(nation);
    if (nation.treasury < 1500 || availableLegacy < 20) continue;

    if (!ownedByOwner) {
      ownedByOwner = {};
      for (const tId in territories) {
        const t = territories[tId];
        if (!t || t.isOccupied) continue;
        let list = ownedByOwner[t.ownerId];
        if (!list) {
          list = [];
          ownedByOwner[t.ownerId] = list;
        }
        list.push(t);
      }
    }

    const crime = computeNationCrimeProfile(nation, ownedByOwner[nation.id] || []);
    const personality = nation.aiPersonality || 'DEFENDER';
    const costMult = computeCivilizationLegacyModifiers(nation).investEconomyCostMult;

    type Candidate = {
      kind: NationalInvestmentKind;
      field:
        | 'capitalInvestmentTier'
        | 'justicePalaceTier'
        | 'economyInvestmentTier'
        | 'researchInvestmentTier'
        | 'militaryAcademyTier'
        | 'logisticsInvestmentTier';
      cost: {
        currentTier: number;
        maxTier: number;
        goldCost: number;
        legacyCost: number;
      };
      priority: number;
    };

    const makeCost = (
      kind: NationalInvestmentKind,
      rawTier: number | undefined
    ) => {
      const maxTier = getNationInvestmentMaxTier(nation, kind);
      const currentTier = Math.max(0, Math.min(maxTier, Math.floor(rawTier ?? 0)));
      const [baseGold, stepGold, baseLegacy, mult] =
        kind === 'justice'
          ? [1200, 340, 19, costMult]
          : kind === 'capital'
          ? [1400, 410, 22, costMult]
          : kind === 'economy'
          ? [1650, 480, 24, costMult]
          : kind === 'military'
          ? [1350, 380, 20, 1]
          : kind === 'logistics'
          ? [1100, 310, 18, costMult]
          : [1250, 340, 20, 1];
      const { goldCost, legacyCost } = computeSteepInvestmentCost(
        baseGold,
        stepGold,
        baseLegacy,
        currentTier,
        mult
      );
      return { currentTier, maxTier, goldCost, legacyCost };
    };

    const candidates: Candidate[] = [
      {
        kind: 'justice',
        field: 'justicePalaceTier',
        cost: makeCost('justice', nation.justicePalaceTier),
        priority:
          crime.crimeRatePct >= 14
            ? 110 + crime.crimeRatePct
            : crime.crimeRatePct >= 8
            ? 75
            : 30,
      },
      {
        kind: 'capital',
        field: 'capitalInvestmentTier',
        cost: makeCost('capital', nation.capitalInvestmentTier),
        priority: personality === 'MERCHANT' ? 92 : 78,
      },
      {
        kind: 'economy',
        field: 'economyInvestmentTier',
        cost: makeCost('economy', nation.economyInvestmentTier),
        priority: personality === 'MERCHANT' ? 96 : 74,
      },
      {
        kind: 'military',
        field: 'militaryAcademyTier',
        cost: makeCost('military', nation.militaryAcademyTier),
        priority:
          personality === 'CONQUEROR' || personality === 'REVANCHIST' ? 95 : 64,
      },
      {
        kind: 'logistics',
        field: 'logisticsInvestmentTier',
        cost: makeCost('logistics', nation.logisticsInvestmentTier),
        priority:
          personality === 'CONQUEROR' || personality === 'DEFENDER' ? 80 : 62,
      },
      {
        kind: 'research',
        field: 'researchInvestmentTier',
        cost: makeCost('research', nation.researchInvestmentTier),
        priority: personality === 'MERCHANT' ? 84 : 66,
      },
    ];

    // Prefer balanced growth: lower tiers receive a diversity boost
    let best: Candidate | null = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      if (c.cost.currentTier >= c.cost.maxTier) continue;
      // Keep a treasury buffer so AI never bankrupts itself for wars/recruitment
      if (nation.treasury < c.cost.goldCost * 1.35) continue;
      if (availableLegacy < c.cost.legacyCost) continue;
      const score = c.priority - c.cost.currentTier * 9;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (!best) continue;
    const nextTier = best.cost.currentTier + 1;
    nations[nation.id] = {
      ...nation,
      treasury: Math.round(nation.treasury - best.cost.goldCost),
      legacyPoints: Number((availableLegacy - best.cost.legacyCost).toFixed(2)),
      [best.field]: nextTier,
      stability:
        best.kind === 'justice'
          ? Math.min(100, Number(((nation.stability ?? 70) + 1.5).toFixed(1)))
          : nation.stability,
    };
    anyChanged = true;
  }

  return anyChanged;
}
