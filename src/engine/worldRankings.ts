import {
  ArmyMovement,
  BuildingType,
  CivilizationLegacyId,
  GameModeId,
  Nation,
  TechAdvantageId,
  Territory,
} from '../types/game';
import {
  computeNationTechMetrics,
  getTechTreeForMode,
} from '../data/world2026Data';
import { computeNationRegimentStats } from './simulationEngine';
import { computeNationTotalEconomyFast } from './core/economySourcesSummary';
import {
  TECH_ADVANTAGES,
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
  getTechAdvantageTier,
} from './researchAndAdvantagesEngine';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
  getCivilizationLegacyTier,
} from './civilizationLegacyEngine';

export interface RankingLegacyItem {
  id: CivilizationLegacyId;
  name: string;
  branch: 'ADMINISTRATION' | 'ECONOMY' | 'MILITARY' | 'DIPLOMACY';
  tier: number;
  maxTier: number;
}

export interface RankingAdvantageItem {
  id: TechAdvantageId;
  name: string;
  shortLabel: string;
  category: 'ECONOMY' | 'MILITARY' | 'ADMINISTRATION' | 'SCIENCE';
  tier: number;
  maxTier: number;
}

export interface NationInvestmentBreakdown {
  capitalInvestmentTier: number;
  justicePalaceTier: number;
  economyInvestmentTier: number;
  researchInvestmentTier: number;
  militaryAcademyTier: number;
  logisticsInvestmentTier: number;
  constructionOfficeTier: number;
}

export interface NationPowerRankingEntry {
  nation: Nation;
  ownedCount: number;
  army: number;
  manpower: number;
  currentRegiments: number;
  regimentLimit: number;
  limitTroops: number;
  gdp: number;
  totalEconomy: number;
  totalProvinceEconomyInvested: number;
  totalNationalInvestmentTiers: number;
  investmentBreakdown: NationInvestmentBreakdown;
  totalBuildings: number;
  scienceBuildingLevels: number;
  economyBuildingLevels: number;
  militaryBuildingLevels: number;
  techLevel: number;
  maxTechLevel: number;
  unlockedTechCount: number;
  totalTechCount: number;
  monthlyResearch: number;
  maxMonthlyResearchCap: number;
  unlockedLegacyTiers: number;
  maxLegacyTiers: number;
  unlockedLegacies: RankingLegacyItem[];
  monthlyLegacyGain: number;
  techAdvantageTiers: number;
  maxTechAdvantageTiers: number;
  techAdvantagePoints: number;
  unlockedAdvantages: RankingAdvantageItem[];
  enactedReformsCount: number;
  capitalLevel: number;
  prestige: number;
  score: number;
}

export type PowerRankingSortKey =
  | 'SCORE'
  | 'GDP'
  | 'ARMY'
  | 'TECH'
  | 'PRESTIGE'
  | 'CAPITAL'
  | 'LEGACY'
  | 'BUILDINGS';

const BUILDING_KEYS: readonly BuildingType[] = [
  'factory',
  'tradeHub',
  'supplyDepot',
  'shipyard',
  'mint',
  'granary',
  'school',
  'highSchool',
  'university',
  'observatory',
  'capitalPalace',
  'monument',
  'nationalMuseum',
  'barracks',
  'armyHearth',
  'fortress',
  'artilleryFoundry',
  'courthouse',
  'roadNetwork',
  'powerPlant',
  'hospital',
  'policeStation',
  'fusionReactor',
  'airDefenseComplex',
  'militaryAcademy',
  'industrialComplex',
  'centralBankBranch',
  'researchCenter',
  'diplomaticEmbassy',
];

/**
 * Dünya Güç Sıralaması ağırlıkları (v1.7.8 — "2026 güç dengesi").
 *
 * Neden değişti: eski formülde bina sayısı, prestij ve eyalet sayısı baskındı.
 * Eyalet sayısı ve binalar ülkenin *büyüklüğüyle* değil, seed tablosundaki
 * yoğunlukla ölçeklendiği için Türkiye (81 eyalet, 87 bina) 2026 senaryosunda
 * 4. sıraya çıkıyor, Almanya/Fransa/Japonya gibi ekonomiler geride kalıyordu.
 *
 * Yeni sıralama GSYH merkezlidir: ekonomi puanı doğrudan eyalet GSYH toplamından
 * gelir, ordu/teknoloji/legacy ikincil ağırlıklara iner, prestij ve eyalet
 * sayısı yalnızca küçük bir katkı yapar.
 *
 * Kalibrasyon: STANDARD_2026 senaryosunda sıralama
 * ABD · Çin · Hindistan · Japonya · Almanya · Birleşik Krallık · Rusya ·
 * Fransa · İspanya · İtalya · **Türkiye** olacak şekilde ayarlanmıştır.
 * Değerleri değiştirirsen `src/engine/powerBalance2026.test.ts` kırılır —
 * bu bilinçli bir uyarıdır; sıralama değişikliği testle birlikte yapılmalıdır.
 */
export const POWER_SCORE_WEIGHTS = {
  /** Eyalet GSYH toplamı (st.gdp) başına puan. */
  economy: 7.4,
  /** Eyaletlere yapılmış ekonomi yatırımı başına puan. */
  provinceInvestment: 1.4,
  /** Ulusal kurum kademesi (6 kalıcı kurum) başına puan. */
  nationalInvestment: 42,
  /** Bina seviyesi başına puan (40 seviye sonrası azalan verim). */
  buildings: 3.6,
  /** Nüfus (karekök ölçekli demografik güç katkısı). */
  population: 5,
  /** Ordu: asker/155 + insan gücü/1600 + alay limiti×1,8 çarpanı. */
  army: 0.56,
  /** Teknoloji: seviye, açılan teknoloji, aylık araştırma, avantaj kademeleri. */
  tech: 0.78,
  /** Medeniyet mirası kademeleri, aylık miras geliri ve reformlar. */
  legacy: 0.56,
  /** Prestij (kısmi: prestij hâlâ eyalet/bina sayısından beslenir). */
  prestige: 0.14,
  /** Başkent kademesi + sönümlemeli eyalet sayısı çarpanı. */
  capital: 0.65,
} as const;

/**
 * Single source of truth for Global Power Rankings used by both the
 * top-left flag star badge and the World Power Rankings screen.
 */
export function computeWorldPowerRankings(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  movements: ArmyMovement[],
  gameMode: GameModeId,
  sortBy: PowerRankingSortKey = 'SCORE'
): NationPowerRankingEntry[] {
  const statsByNation = new Map<
    string,
    {
      ownedCount: number;
      effectiveProvs: number;
      army: number;
      gdp: number;
      population: number;
      totalBuildings: number;
      scienceBuildingLevels: number;
      economyBuildingLevels: number;
      militaryBuildingLevels: number;
      totalProvinceEconomyInvested: number;
    }
  >();
  const ensureStat = (nationId: string) => {
    let st = statsByNation.get(nationId);
    if (!st) {
      st = {
        ownedCount: 0,
        effectiveProvs: 0,
        army: 0,
        gdp: 0,
        population: 0,
        totalBuildings: 0,
        scienceBuildingLevels: 0,
        economyBuildingLevels: 0,
        militaryBuildingLevels: 0,
        totalProvinceEconomyInvested: 0,
      };
      statsByNation.set(nationId, st);
    }
    return st;
  };
  const ownedTerrsByNation = new Map<string, Record<string, Territory>>();
  const ownedTerrAllByNation = new Map<string, Territory[]>();
  const ownedTerrListByNation = new Map<string, Territory[]>();

  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    const prev = ensureStat(t.ownerId);
    prev.ownedCount += 1;
    prev.effectiveProvs += t.isDenseSubDistrict ? 0.05 : 1;
    prev.army += t.garrison || 0;
    prev.population += Math.max(0, t.population || 0);
    const facLvl = t.buildings.factory || 0;
    const facGdpBoost =
      facLvl <= 2 ? facLvl * 0.16 : 0.32 + (facLvl - 2) * 0.055;
    const musLvl = t.buildings.nationalMuseum || 0;
    const musGdpBoost =
      musLvl <= 2 ? musLvl * 0.1 : 0.2 + (musLvl - 2) * 0.04;
    const palLvl = t.buildings.capitalPalace || 0;
    const palGdpBoost =
      palLvl <= 2 ? palLvl * 0.15 : 0.3 + (palLvl - 2) * 0.06;
    prev.gdp += t.baseGdp * (1 + facGdpBoost + palGdpBoost + musGdpBoost);
    prev.totalProvinceEconomyInvested += Math.max(0, t.economyInvested || 0);

    const b = t.buildings || {};
    let provBldSum = 0;
    for (const k of BUILDING_KEYS) {
      provBldSum += b[k] || 0;
    }
    prev.totalBuildings += provBldSum;
    prev.scienceBuildingLevels +=
      (b.school || 0) +
      (b.highSchool || 0) +
      (b.university || 0) +
      (b.observatory || 0) +
      (b.researchCenter || 0);
    prev.economyBuildingLevels +=
      (b.factory || 0) +
      (b.tradeHub || 0) +
      (b.mint || 0) +
      (b.granary || 0) +
      (b.shipyard || 0) +
      (b.powerPlant || 0) +
      (b.fusionReactor || 0) +
      (b.industrialComplex || 0) +
      (b.centralBankBranch || 0);
    prev.militaryBuildingLevels +=
      (b.barracks || 0) +
      (b.armyHearth || 0) +
      (b.fortress || 0) +
      (b.artilleryFoundry || 0) +
      (b.supplyDepot || 0) +
      (b.airDefenseComplex || 0) +
      (b.militaryAcademy || 0);

    if (t.siege?.attackerId && t.siege.attackerTroops > 0) {
      ensureStat(t.siege.attackerId).army += t.siege.attackerTroops;
    }
    if (t.stationedArmies && t.stationedArmies.length > 0) {
      for (const sa of t.stationedArmies) {
        if (sa && sa.troops > 0) {
          ensureStat(sa.ownerId).army += sa.troops;
        }
      }
    }

    let bucket = ownedTerrsByNation.get(t.ownerId);
    let allBucket = ownedTerrAllByNation.get(t.ownerId);
    let listBucket = ownedTerrListByNation.get(t.ownerId);
    if (!bucket) {
      bucket = {};
      ownedTerrsByNation.set(t.ownerId, bucket);
    }
    if (!allBucket) {
      allBucket = [];
      ownedTerrAllByNation.set(t.ownerId, allBucket);
    }
    if (!listBucket) {
      listBucket = [];
      ownedTerrListByNation.set(t.ownerId, listBucket);
    }
    bucket[t.id] = t;
    allBucket.push(t);
    if (!t.isOccupied) {
      listBucket.push(t);
    }
  }

  for (const mv of movements) {
    if (!mv) continue;
    ensureStat(mv.ownerId).army += mv.troops || 0;
  }

  const emptyTerritories: Record<string, Territory> = {};
  const totalTechCount = getTechTreeForMode(gameMode).filter((tech) => !tech.repeatable).length;
  const maxLegacyTiers =
    CIVILIZATION_LEGACIES.length * CIVILIZATION_LEGACY_MAX_TIER;
  // Avantajların azami kademeleri farklı olabiliyor (ör. Diplomatik Kapasite 3);
  // bu yüzden adet × 5 yerine tanımlardaki maxTier toplamı kullanılır.
  const maxTechAdvantageTiers = TECH_ADVANTAGES.reduce(
    (sum, advantage) => sum + advantage.maxTier,
    0
  );

  return Object.values(nations)
    .filter((n) => !n.isEliminated)
    .map((n) => {
      const st = statsByNation.get(n.id) || {
        ownedCount: 0,
        effectiveProvs: 0,
        army: 0,
        gdp: 0,
        population: 0,
        totalBuildings: 0,
        scienceBuildingLevels: 0,
        economyBuildingLevels: 0,
        militaryBuildingLevels: 0,
        totalProvinceEconomyInvested: 0,
      };
      const nationTerrs = ownedTerrsByNation.get(n.id) || emptyTerritories;
      const nationTerrAll = ownedTerrAllByNation.get(n.id) || [];
      const nationTerrList = ownedTerrListByNation.get(n.id) || [];

      const researchProfile = calculateNationResearchProfile({
        nation: n,
        territories,
        pregroupedOwnedTerritories: nationTerrList,
        gameMode,
      });
      const metrics = computeNationTechMetrics(
        n,
        nationTerrs,
        gameMode,
        researchProfile.dailyResearch
      );
      const totalEconomyVal = computeNationTotalEconomyFast(n, nationTerrAll);
      const advMods = computeTechAdvantageModifiers(n);
      const legMods = computeCivilizationLegacyModifiers(n);
      const legBreak = computeNationLegacyBreakdown(n, nationTerrAll);
      const regStats = computeNationRegimentStats(n, nationTerrAll, st.army, gameMode);

      const unlockedLegacies: RankingLegacyItem[] = [];
      for (let i = 0; i < CIVILIZATION_LEGACIES.length; i++) {
        const leg = CIVILIZATION_LEGACIES[i];
        const tier = getCivilizationLegacyTier(n, leg.id);
        if (tier > 0) {
          unlockedLegacies.push({
            id: leg.id,
            name: leg.name,
            branch: leg.branch,
            tier,
            maxTier: leg.maxTier,
          });
        }
      }
      if (unlockedLegacies.length > 1) {
        unlockedLegacies.sort(
          (a, b) => b.tier - a.tier || a.name.localeCompare(b.name, 'tr')
        );
      }

      const unlockedAdvantages: RankingAdvantageItem[] = [];
      for (let i = 0; i < TECH_ADVANTAGES.length; i++) {
        const adv = TECH_ADVANTAGES[i];
        const tier = getTechAdvantageTier(n, adv.id);
        if (tier > 0) {
          unlockedAdvantages.push({
            id: adv.id,
            name: adv.name,
            shortLabel: adv.shortLabel,
            category: adv.category,
            tier,
            maxTier: adv.maxTier,
          });
        }
      }
      if (unlockedAdvantages.length > 1) {
        unlockedAdvantages.sort(
          (a, b) => b.tier - a.tier || a.name.localeCompare(b.name, 'tr')
        );
      }

      const investmentBreakdown: NationInvestmentBreakdown = {
        capitalInvestmentTier: Math.max(0, Math.floor(n.capitalInvestmentTier ?? 0)),
        justicePalaceTier: Math.max(0, Math.floor(n.justicePalaceTier ?? 0)),
        economyInvestmentTier: Math.max(0, Math.floor(n.economyInvestmentTier ?? 0)),
        researchInvestmentTier: Math.max(0, Math.floor(n.researchInvestmentTier ?? 0)),
        militaryAcademyTier: Math.max(0, Math.floor(n.militaryAcademyTier ?? 0)),
        logisticsInvestmentTier: Math.max(0, Math.floor(n.logisticsInvestmentTier ?? 0)),
        constructionOfficeTier: Math.max(0, Math.floor(n.constructionOfficeTier ?? 0)),
      };
      const totalNationalInvestmentTiers =
        investmentBreakdown.capitalInvestmentTier +
        investmentBreakdown.justicePalaceTier +
        investmentBreakdown.economyInvestmentTier +
        investmentBreakdown.researchInvestmentTier +
        investmentBreakdown.militaryAcademyTier +
        investmentBreakdown.logisticsInvestmentTier +
        investmentBreakdown.constructionOfficeTier;

      const unlockedTechCount = (n.unlockedTechs || []).length;
      const enactedReformsCount = (n.enactedReforms || []).length;

      // Multi-pillar Global Power Score (ağırlıklar: POWER_SCORE_WEIGHTS)
      // 1. Economy — eyalet GSYH toplamı + eyalet ekonomi yatırımları.
      //    NOT: Eski sürüm `econSum.totalEconomy` kullanıyordu; o değer her
      //    eyalet için en az 8 puan tabanı eklediği için eyalet sayısını
      //    ödüllendiriyordu (bkz. economySourcesSummary). GSYH toplamı,
      //    ülke toplamına normalize edilmiş paylardan geldiği için dürüst ölçü.
      const economyScore = Math.round(
        st.gdp * POWER_SCORE_WEIGHTS.economy +
          st.totalProvinceEconomyInvested * POWER_SCORE_WEIGHTS.provinceInvestment
      );
      // 2. All 6 Permanent National Institutions
      const investmentScore = Math.round(
        totalNationalInvestmentTiers * POWER_SCORE_WEIGHTS.nationalInvestment
      );
      // 3. Constructed Infrastructure (diminishing returns beyond 40 total levels prevents cheap spam inflation)
      const dampedBuildings =
        Math.min(40, st.totalBuildings) +
        Math.sqrt(Math.max(0, st.totalBuildings - 40)) * 6.8;
      const buildingsScore = Math.round(
        dampedBuildings * POWER_SCORE_WEIGHTS.buildings
      );
      // 3b. Demographic Power (square-root scaled population pillar)
      const populationScore = Math.round(
        Math.sqrt(Math.max(0, st.population) / 1_000_000) *
          POWER_SCORE_WEIGHTS.population
      );
      // 4. Standing Army, Reserve Manpower & Regiment Limit
      const armyScore = Math.round(
        (st.army / 155 + (n.manpower || 0) / 1600 + regStats.regimentLimit * 1.8) *
          POWER_SCORE_WEIGHTS.army
      );
      // 5. Technology Level, Unlocked Research, Monthly Research Output & Tech Advantage Points
      const techScore = Math.round(
        (metrics.techLevel * 135 +
          unlockedTechCount * 22 +
          researchProfile.effectiveMonthlyResearch * 2.2 +
          advMods.totalSpentTiers * 52 +
          Math.max(0, n.startingResearchCapBonus ?? 0) * 4.5) *
          POWER_SCORE_WEIGHTS.tech
      );
      // 6. Civilization Legacies, Monthly Legacy Income & State Reforms
      const legacyScore = Math.round(
        (legMods.totalUnlockedLegacyTiers * 68 +
          legBreak.totalMonthlyLegacy * 45 +
          enactedReformsCount * 32) *
          POWER_SCORE_WEIGHTS.legacy
      );
      // 7. Prestige
      const prestigeScore = Math.round(
        metrics.prestige * POWER_SCORE_WEIGHTS.prestige
      );
      // 8. Capital Tier & Dampened Territory Count
      const dampedTerritoryScore =
        Math.min(24, st.effectiveProvs) * 10 +
        Math.sqrt(Math.max(0, st.effectiveProvs - 24)) * 26;
      const capitalTerritoryScore = Math.round(
        (metrics.capitalLevel * 45 + dampedTerritoryScore) *
          POWER_SCORE_WEIGHTS.capital
      );

      const score =
        economyScore +
        investmentScore +
        buildingsScore +
        populationScore +
        armyScore +
        techScore +
        legacyScore +
        prestigeScore +
        capitalTerritoryScore;

      return {
        nation: n,
        ownedCount: st.ownedCount,
        army: st.army,
        manpower: Math.round(n.manpower || 0),
        currentRegiments: regStats.currentRegiments,
        regimentLimit: regStats.regimentLimit,
        limitTroops: regStats.limitTroops,
        gdp: st.gdp,
        totalEconomy: totalEconomyVal,
        totalProvinceEconomyInvested: Math.round(st.totalProvinceEconomyInvested),
        totalNationalInvestmentTiers,
        investmentBreakdown,
        totalBuildings: st.totalBuildings,
        scienceBuildingLevels: st.scienceBuildingLevels,
        economyBuildingLevels: st.economyBuildingLevels,
        militaryBuildingLevels: st.militaryBuildingLevels,
        techLevel: metrics.techLevel,
        maxTechLevel: metrics.maxTechLevel,
        unlockedTechCount,
        totalTechCount,
        monthlyResearch: researchProfile.effectiveMonthlyResearch,
        maxMonthlyResearchCap: researchProfile.maxMonthlyResearchCap,
        unlockedLegacyTiers: legMods.totalUnlockedLegacyTiers,
        maxLegacyTiers,
        unlockedLegacies,
        monthlyLegacyGain: legBreak.totalMonthlyLegacy,
        techAdvantageTiers: advMods.totalSpentTiers,
        maxTechAdvantageTiers,
        techAdvantagePoints: Math.max(0, Math.floor(n.techAdvantagePoints ?? 0)),
        unlockedAdvantages,
        enactedReformsCount,
        capitalLevel: metrics.capitalLevel,
        prestige: metrics.prestige,
        score,
      };
    })
    .sort((a, b) => {
      if (sortBy === 'GDP')
        return b.totalEconomy - a.totalEconomy || b.score - a.score;
      if (sortBy === 'ARMY')
        return b.army - a.army || b.regimentLimit - a.regimentLimit || b.score - a.score;
      if (sortBy === 'TECH')
        return (
          b.techLevel - a.techLevel ||
          b.monthlyResearch - a.monthlyResearch ||
          b.techAdvantageTiers - a.techAdvantageTiers ||
          b.score - a.score
        );
      if (sortBy === 'PRESTIGE')
        return b.prestige - a.prestige || b.score - a.score;
      if (sortBy === 'CAPITAL')
        return (
          b.ownedCount - a.ownedCount ||
          b.capitalLevel - a.capitalLevel ||
          b.score - a.score
        );
      if (sortBy === 'LEGACY')
        return (
          b.unlockedLegacyTiers - a.unlockedLegacyTiers ||
          b.techAdvantageTiers - a.techAdvantageTiers ||
          b.score - a.score
        );
      if (sortBy === 'BUILDINGS')
        return (
          b.totalBuildings - a.totalBuildings ||
          b.totalNationalInvestmentTiers - a.totalNationalInvestmentTiers ||
          b.score - a.score
        );
      return b.score - a.score;
    });
}
