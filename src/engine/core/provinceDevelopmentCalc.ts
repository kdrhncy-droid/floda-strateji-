import { RESOURCE_INFO } from "../../data/world2026Data";
import { Nation, Territory } from "../../types/game";
import { INVESTED_GDP_EXPONENT, INVESTED_GDP_FACTOR } from "./economyBalanceConstants";

export interface ProvinceDevelopmentBreakdown {
  developmentScore: number;
  tierLabel:
    | 'İmparatorluk Metropolü'
    | 'Kalkınmış Sanayi Şehri'
    | 'Gelişen Ticaret Sancağı'
    | 'Orta Ölçekli Eyalet'
    | 'Kırsal Bölge';
  baseResourceValue: number;
  buildingInvestmentMult: number;
  techInvestmentMult: number;
  totalInvestmentMult: number;
  effectiveResourceValue: number;
  effectiveDailyGdp: number;
  /** Yuvarlanmamış (ondalık) günlük GSYİH — ROI marjinal hesapları küçük
   *  yatırım adımlarının kaybolmaması için tam hassasiyet ister. */
  rawDailyGdp: number;
  totalBuildingLevels: number;
}

const TECH_INVESTMENT_BONUS: Record<string, number> = {
  eco_1: 0.12, eco_2: 0.22, eco_2b: 0.12, eco_3: 0.15, eco_4: 0.18,
  eco_5: 0.2, eco_5b: 0.18, eco_6: 0.22, eco_7: 0.22, eco_8: 0.22,
  eco_9: 0.24, eco_10: 0.28, eco_11: 0.25, eco_12: 0.28, adm_3b: 0.12,
  sci_1: 0.08, sci_2: 0.15, sci_4: 0.25, sci_4b: 0.16, sci_5: 0.2,
  sci_6b: 0.2, sci_7: 0.18, sci_8: 0.2, sci_9: 0.22, sci_10: 0.25, sci_12b: 0.15,
};

const techMultCache = new WeakMap<
  ReadonlyArray<string>,
  { reformsRef: ReadonlyArray<string> | undefined; reformsLen: number; mult: number }
>();

function applyDiminishingReturns(
  rawValue: number,
  threshold: number,
  marginalReturn: number = 0.5,
  hardCap: number = Number.POSITIVE_INFINITY
): number {
  if (!Number.isFinite(rawValue)) return threshold;
  if (rawValue <= threshold) return Math.min(rawValue, hardCap);
  return Math.min(
    hardCap,
    threshold + (rawValue - threshold) * Math.max(0, Math.min(1, marginalReturn))
  );
}

function getCachedTechInvestmentMult(
  ownerNation?: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'> | null
): number {
  const unlockedTechs = ownerNation?.unlockedTechs;
  const enactedReforms = ownerNation?.enactedReforms;
  if (!unlockedTechs || unlockedTechs.length === 0) {
    return enactedReforms && enactedReforms.includes('ref_free_trade_zones') ? 1.12 : 1.0;
  }
  const cached = techMultCache.get(unlockedTechs);
  const reformsLen = enactedReforms ? enactedReforms.length : 0;
  if (cached && cached.reformsRef === enactedReforms && cached.reformsLen === reformsLen) {
    return cached.mult;
  }
  let techMult = 1.0;
  const seen = new Set<string>();
  for (let i = 0; i < unlockedTechs.length; i++) {
    const id = unlockedTechs[i];
    const bonus = TECH_INVESTMENT_BONUS[id];
    if (bonus !== undefined && !seen.has(id)) {
      seen.add(id);
      techMult += bonus;
    }
  }
  if (enactedReforms && enactedReforms.includes('ref_free_trade_zones')) {
    techMult += 0.12;
  }
  const rawTechMult = techMult;
  const temperedTechMult = applyDiminishingReturns(rawTechMult, 1.55, 0.75, 2.8);
  const mult = Math.round(temperedTechMult * 100) / 100;
  techMultCache.set(unlockedTechs, { reformsRef: enactedReforms, reformsLen, mult });
  return mult;
}

/**
 * Calculates a province's Development Score (Gelişim Puanı) and Investment-Driven Resource Output.
 * Crucially, where a player invests (buildings + Economy/Science technologies) scales local resource
 * value up to 3.5x+, allowing a heavily invested Cotton, Timber, or Livestock province to outproduce
 * an uninvested Gold or Oil province.
 */
export function calculateProvinceDevelopment(
  territory: Territory,
  ownerNation?: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'> | null
): ProvinceDevelopmentBreakdown {
  const resMeta = RESOURCE_INFO[territory.resource] || RESOURCE_INFO.TAHIL;
  const baseResourceValue = resMeta?.baseValue ?? 21;
  const resGdpMult = resMeta?.gdpMultiplier ?? 1.12;

  const bld = territory.buildings || {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    shipyard: 0,
    mint: 0,
    granary: 0,
  };
  const totalBuildingLevels =
    (bld.factory || 0) +
    (bld.tradeHub || 0) +
    (bld.university || 0) +
    (bld.school || 0) +
    (bld.highSchool || 0) +
    (bld.observatory || 0) +
    (bld.capitalPalace || 0) +
    (bld.supplyDepot || 0) +
    (bld.barracks || 0) +
    (bld.armyHearth || 0) +
    (bld.fortress || 0) +
    (bld.artilleryFoundry || 0) +
    (bld.courthouse || 0) +
    (bld.roadNetwork || 0) +
    (bld.shipyard || 0) +
    (bld.mint || 0) +
    (bld.granary || 0) +
    (bld.monument || 0) +
    (bld.nationalMuseum || 0) +
    (bld.powerPlant || 0) +
    (bld.hospital || 0) +
    (bld.policeStation || 0) +
    (bld.fusionReactor || 0) +
    (bld.airDefenseComplex || 0) +
    (bld.militaryAcademy || 0) +
    (bld.industrialComplex || 0) +
    (bld.centralBankBranch || 0) +
    (bld.researchCenter || 0) +
    (bld.diplomaticEmbassy || 0);

  // Local building investment multiplier with diminishing returns above 1.8x to prevent early-game snowball
  // Gelir kısıtı (2026-12-17): inşaat kaynaklı gelir katkısı %10 azaltıldı (1 + Σ×0,9).
  const rawBuildingSum =
    (bld.factory || 0) * 0.12 +
    (bld.artilleryFoundry || 0) * 0.09 +
    (bld.tradeHub || 0) * 0.12 +
    (bld.roadNetwork || 0) * 0.07 +
    (bld.shipyard || 0) * 0.12 +
    (bld.mint || 0) * 0.11 +
    (bld.granary || 0) * 0.1 +
    (bld.supplyDepot || 0) * 0.09 +
    (bld.courthouse || 0) * 0.06 +
    (bld.university || 0) * 0.09 +
    (bld.observatory || 0) * 0.09 +
    (bld.highSchool || 0) * 0.07 +
    (bld.school || 0) * 0.05 +
    (bld.capitalPalace || 0) * 0.14 +
    (bld.nationalMuseum || 0) * 0.08 +
    (bld.monument || 0) * 0.04 +
    (bld.powerPlant || 0) * 0.05 +
    (bld.hospital || 0) * 0.04 +
    (bld.policeStation || 0) * 0.04 +
    (bld.fusionReactor || 0) * 0.08 +
    (bld.industrialComplex || 0) * 0.18 +
    (bld.centralBankBranch || 0) * 0.13 +
    (bld.researchCenter || 0) * 0.11 +
    (bld.diplomaticEmbassy || 0) * 0.06;
  const rawBuildingMult = 1 + rawBuildingSum * 0.9;

  const temperedBuildingMult = applyDiminishingReturns(rawBuildingMult, 1.8);
  const buildingInvestmentMult = Math.round(temperedBuildingMult * 100) / 100;

  // National technology & reform investment multiplier (cached per unlockedTechs/enactedReforms reference)
  const techInvestmentMult = getCachedTechInvestmentMult(ownerNation);

  const rawTotalMult = buildingInvestmentMult * techInvestmentMult;
  const temperedTotalMult = applyDiminishingReturns(rawTotalMult, 2.0, 0.42, 3.0);
  const totalInvestmentMult = Math.round(temperedTotalMult * 100) / 100;
  const unrestPenalty = Math.max(0.35, 1 - (territory.unrest || 0) * 0.006);

  const effectiveResourceValue = Math.max(
    5,
    Math.round(baseResourceValue * totalInvestmentMult * unrestPenalty)
  );

  const baseGdp = territory.baseGdp || 40;
  const rawInvested = Math.max(0, territory.economyInvested || 0);
  const coreUninvestedGdp = Math.max(8, baseGdp - rawInvested);
  // Ondalık hassasiyet: tam sayı yuvarlaması küçük yatırım adımlarını yutup
  // marjinal GSYİH'yi 0'a çeviriyordu (ROI "ölçülemez" gösteriyordu).
  const temperedInvestedGdp = Number(
    (Math.pow(rawInvested, INVESTED_GDP_EXPONENT) * INVESTED_GDP_FACTOR).toFixed(2)
  );
  const effectiveBaseGdpForProd = coreUninvestedGdp + temperedInvestedGdp;
  const rawGdpBldBonusSum =
    (bld.factory || 0) * 0.1 +
    (bld.industrialComplex || 0) * 0.18 +
    (bld.fusionReactor || 0) * 0.06 +
    (bld.artilleryFoundry || 0) * 0.06 +
    (bld.roadNetwork || 0) * 0.06 +
    (bld.highSchool || 0) * 0.05 +
    (bld.nationalMuseum || 0) * 0.04;
  // Gelir kısıtı: GSYİH bina bonusu da %10 azaltıldı (parite: rawBuildingSum).
  const rawGdpBldBonus = rawGdpBldBonusSum * 0.9;
  const temperedGdpBldBonus = applyDiminishingReturns(rawGdpBldBonus, 0.45, 0.45, 0.85);
  const rawDailyGdp = Number(
    (
      (effectiveBaseGdpForProd * resGdpMult * (1 + temperedGdpBldBonus) +
        (effectiveResourceValue - baseResourceValue) * 0.48) *
      unrestPenalty
    ).toFixed(2)
  );
  const effectiveDailyGdp = Math.max(15, Math.round(rawDailyGdp));

  // Development score (Gelişim Puanı): combines base urbanization, buildings, tech investment, and stability
  const popTerm = Math.min(
    18,
    Math.round(Math.sqrt(Math.max(10_000, territory.population || 200_000) / 120_000) * 3.2)
  );
  const gdpTerm = Math.min(38, Math.round(baseGdp * 0.21));
  const buildingTerm =
    (bld.factory || 0) * 9 +
    (bld.artilleryFoundry || 0) * 7 +
    (bld.tradeHub || 0) * 7 +
    (bld.roadNetwork || 0) * 6 +
    (bld.shipyard || 0) * 7 +
    (bld.university || 0) * 6 +
    (bld.observatory || 0) * 6 +
    (bld.highSchool || 0) * 5 +
    (bld.school || 0) * 4 +
    (bld.courthouse || 0) * 5 +
    (bld.capitalPalace || 0) * 8 +
    (bld.nationalMuseum || 0) * 8 +
    (bld.monument || 0) * 5 +
    (bld.mint || 0) * 5 +
    (bld.granary || 0) * 5 +
    (bld.supplyDepot || 0) * 5 +
    (bld.barracks || 0) * 3 +
    (bld.armyHearth || 0) * 4 +
    (bld.fortress || 0) * 3 +
    (bld.powerPlant || 0) * 6 +
    (bld.hospital || 0) * 5 +
    (bld.policeStation || 0) * 5 +
    (bld.fusionReactor || 0) * 9 +
    (bld.airDefenseComplex || 0) * 5 +
    (bld.militaryAcademy || 0) * 6 +
    (bld.industrialComplex || 0) * 12 +
    (bld.centralBankBranch || 0) * 8 +
    (bld.researchCenter || 0) * 10 +
    (bld.diplomaticEmbassy || 0) * 7;
  const techTerm = Math.round((techInvestmentMult - 1) * 28);
  const capitalBonus = territory.isCapital ? 8 : 0;
  const coreBonus =
    territory.coreOwnerId === territory.ownerId || (territory.assimilation ?? 100) >= 100
      ? 4
      : 0;
  const unrestMod =
    (territory.unrest || 0) <= 10
      ? 3
      : (territory.unrest || 0) >= 35
      ? -6
      : 0;

  const developmentScore = Math.max(
    10,
    popTerm + gdpTerm + buildingTerm + techTerm + capitalBonus + coreBonus + unrestMod
  );

  const tierLabel: ProvinceDevelopmentBreakdown['tierLabel'] =
    developmentScore >= 90
      ? 'İmparatorluk Metropolü'
      : developmentScore >= 68
      ? 'Kalkınmış Sanayi Şehri'
      : developmentScore >= 50
      ? 'Gelişen Ticaret Sancağı'
      : developmentScore >= 34
      ? 'Orta Ölçekli Eyalet'
      : 'Kırsal Bölge';

  return {
    developmentScore,
    tierLabel,
    baseResourceValue,
    buildingInvestmentMult,
    techInvestmentMult,
    totalInvestmentMult,
    effectiveResourceValue,
    effectiveDailyGdp,
    rawDailyGdp,
    totalBuildingLevels,
  };
}

