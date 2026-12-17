import { RESOURCE_INFO } from "../../data/world2026Data";
import { Nation, ResourceType, Territory } from "../../types/game";
import { computeCivilizationLegacyModifiers } from "../civilizationLegacyEngine";
import {
  BUILDING_INCOME_SCALE,
  CENTRAL_BANK_TAX_FRAC,
  CENTRAL_BANK_TRADE_WEIGHT,
  dampenStackedIncomeMultiplier,
  DOMESTIC_TRADE_COEFF,
  INVESTED_GDP_EXPONENT,
  INVESTED_GDP_FACTOR,
  MINT_TAX_FRAC,
  PALACE_TAX_FRAC,
  PRODUCTION_INCOME_COEFF,
  ROAD_NETWORK_TRADE_WEIGHT,
  SHIPYARD_INCOME_WEIGHT,
  TAX_INCOME_COEFF,
  TRADE_HUB_INCOME_WEIGHT,
} from "./economyBalanceConstants";
import { calculateProvinceDevelopment } from "./provinceDevelopmentCalc";
import { getTerritoryAssimilationEfficiency } from "./riseAndAssimilationHelpers";

export interface NationEconomyResourceSource {
  resource: ResourceType;
  label: string;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  provinceCount: number;
  economyContribution: number;
  totalValue: number;
  sharePct: number;
}

export interface NationEconomyInvestmentLine {
  buildingId: string;
  id: string;
  label: string;
  totalLevels: number;
  estimatedEconomyValue: number;
  boostSummary: string;
}

export interface NationEconomySourcesSummary {
  nationId: string;
  totalEconomy: number;
  provinceCount: number;
  avgInvestmentMult: number;
  resourceSources: NationEconomyResourceSource[];
  investments: NationEconomyInvestmentLine[];
  currentEconomyValue: number;
  territoryCount: number;
  avgTechMult: number;
  resourceBreakdown: NationEconomyResourceSource[];
  investmentBreakdown: NationEconomyInvestmentLine[];
}

export interface EconomySummaryCoeffs {
  taxIncomeCoeff: number;
  productionIncomeCoeff: number;
  domesticTradeCoeff: number;
  investedGdpExponent: number;
  investedGdpFactor: number;
  buildingIncomeScale: number;
  tradeHubWeight: number;
  shipyardWeight: number;
  roadNetworkWeight: number;
  mintTaxFrac: number;
  palaceTaxFrac: number;
  centralBankTaxFrac: number;
  centralBankTradeWeight: number;
}

export const DEFAULT_ECONOMY_SUMMARY_COEFFS: EconomySummaryCoeffs = {
  taxIncomeCoeff: TAX_INCOME_COEFF,
  productionIncomeCoeff: PRODUCTION_INCOME_COEFF,
  domesticTradeCoeff: DOMESTIC_TRADE_COEFF,
  investedGdpExponent: INVESTED_GDP_EXPONENT,
  investedGdpFactor: INVESTED_GDP_FACTOR,
  buildingIncomeScale: BUILDING_INCOME_SCALE,
  tradeHubWeight: TRADE_HUB_INCOME_WEIGHT,
  shipyardWeight: SHIPYARD_INCOME_WEIGHT,
  roadNetworkWeight: ROAD_NETWORK_TRADE_WEIGHT,
  mintTaxFrac: MINT_TAX_FRAC,
  palaceTaxFrac: PALACE_TAX_FRAC,
  centralBankTaxFrac: CENTRAL_BANK_TAX_FRAC,
  centralBankTradeWeight: CENTRAL_BANK_TRADE_WEIGHT,
};

function resolveSummaryCoeffs(
  overrides?: Partial<EconomySummaryCoeffs>
): EconomySummaryCoeffs {
  if (!overrides) return DEFAULT_ECONOMY_SUMMARY_COEFFS;
  return { ...DEFAULT_ECONOMY_SUMMARY_COEFFS, ...overrides };
}

function computeNationalEconomyScaling(
  nation: Nation,
  owned: readonly Territory[],
  coeffs: EconomySummaryCoeffs
) {
  let effectiveProvs = 0;
  for (let i = 0; i < owned.length; i++) {
    const t = owned[i];
    if (t && t.ownerId === nation.id) {
      effectiveProvs += t.isDenseSubDistrict ? 0.15 : 1;
    }
  }
  const effectiveEmpireProvs = Math.max(1, effectiveProvs);
  // Gentle administrative scaling so 150-province colonial empires don't artificially dwarf industrial heartlands
  const macroAdminScale =
    effectiveEmpireProvs <= 22
      ? 1.0
      : Math.max(0.46, Math.pow(22 / effectiveEmpireProvs, 0.36));

  const legMods = computeCivilizationLegacyModifiers(nation);
  const coeffSum = Math.max(
    0.01,
    coeffs.taxIncomeCoeff +
      coeffs.productionIncomeCoeff +
      coeffs.domesticTradeCoeff
  );
  const taxShare = coeffs.taxIncomeCoeff / coeffSum;
  const prodShare = coeffs.productionIncomeCoeff / coeffSum;
  const tradeShare = coeffs.domesticTradeCoeff / coeffSum;

  const rawNationalEconMult =
    taxShare * legMods.taxMult +
    prodShare * legMods.productionMult +
    tradeShare * legMods.tradeMult;
  const nationalEconMult = dampenStackedIncomeMultiplier(
    rawNationalEconMult,
    1.65,
    0.42,
    2.55
  );

  return {
    macroAdminScale,
    legMods,
    taxShare,
    prodShare,
    tradeShare,
    nationalEconMult,
    combinedMult: macroAdminScale * nationalEconMult,
  };
}

export function computeNationEconomySummary(
  nation: Nation,
  territories: Record<string, Territory>,
  coeffOverrides?: Partial<EconomySummaryCoeffs>
): NationEconomySourcesSummary {
  const coeffs = resolveSummaryCoeffs(coeffOverrides);
  const owned: Territory[] = [];
  for (const tid in territories) {
    const t = territories[tid];
    if (t && t.ownerId === nation.id) owned.push(t);
  }

  let currentEconomyValue = 0;
  let techMultSum = 0;
  let invMultSum = 0;
  const byResource = new Map<
    ResourceType,
    { provinceCount: number; totalValue: number }
  >();

  let factoryLvl = 0;
  let factoryContrib = 0;
  let investedProvCount = 0;
  let economyInvestContrib = 0;
  let tradeHubLvl = 0;
  let shipyardLvl = 0;
  let roadNetworkLvl = 0;
  let tradeContrib = 0;
  let mintLvl = 0;
  let granaryLvl = 0;
  let centralBankLvl = 0;
  let mintGranaryContrib = 0;
  let eduAndPalaceLvl = 0;
  let eduContrib = 0;

  const { legMods, taxShare, prodShare, tradeShare, combinedMult } =
    computeNationalEconomyScaling(nation, owned, coeffs);

  for (const t of owned) {
    const dev = calculateProvinceDevelopment(t, nation);
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    const subWeight = t.isDenseSubDistrict ? 0.45 : 1.0;
    const weightedGdp = Math.max(
      8,
      Math.round(dev.effectiveDailyGdp * assimEff * subWeight * combinedMult)
    );
    currentEconomyValue += weightedGdp;
    techMultSum += dev.techInvestmentMult;
    invMultSum += dev.totalInvestmentMult;

    const prev = byResource.get(t.resource) || {
      provinceCount: 0,
      totalValue: 0,
    };
    byResource.set(t.resource, {
      provinceCount: prev.provinceCount + 1,
      totalValue: prev.totalValue + weightedGdp,
    });

    const b = t.buildings || {
      factory: 0,
      tradeHub: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
      school: 0,
      highSchool: 0,
      university: 0,
      capitalPalace: 0,
      monument: 0,
      nationalMuseum: 0,
    };

    const resMeta = RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL;
    const resGdpMult = resMeta?.gdpMultiplier ?? 1.12;
    const unrestPenalty = Math.max(0.35, 1 - (t.unrest || 0) * 0.006);
    const provinceScale = assimEff * subWeight * combinedMult * unrestPenalty;

    const rawInvested = Math.max(0, t.economyInvested || 0);
    const temperedInvested =
      rawInvested > 0
        ? Math.pow(rawInvested, coeffs.investedGdpExponent) *
          coeffs.investedGdpFactor
        : 0;
    const coreUninvestedGdp = Math.max(8, (t.baseGdp || 40) - rawInvested);
    const effectiveBaseGdpForProd = coreUninvestedGdp + temperedInvested;

    if (rawInvested > 0) {
      investedProvCount += 1;
      economyInvestContrib += temperedInvested * resGdpMult * provinceScale;
    }

    const fL = b.factory || 0;
    const indL = b.industrialComplex || 0;
    const artL = b.artilleryFoundry || 0;
    const fusL = b.fusionReactor || 0;
    const industryLevels = fL + indL + artL + fusL;

    const thL = b.tradeHub || 0;
    const syL = b.shipyard || 0;
    const rnL = b.roadNetwork || 0;

    const mL = b.mint || 0;
    const gL = b.granary || 0;
    const cbL = b.centralBankBranch || 0;

    const uniL = b.university || 0;
    const obsL = b.observatory || 0;
    const resCenterL = b.researchCenter || 0;
    const hsL = b.highSchool || 0;
    const schL = b.school || 0;
    const palL = b.capitalPalace || 0;
    const musL = b.nationalMuseum || 0;
    const monL = b.monument || 0;
    const embL = b.diplomaticEmbassy || 0;
    const eL =
      uniL + obsL + resCenterL + hsL + schL + palL + musL + monL + embL;

    factoryLvl += industryLevels;
    tradeHubLvl += thL;
    shipyardLvl += syL;
    roadNetworkLvl += rnL;
    mintLvl += mL;
    granaryLvl += gL;
    centralBankLvl += cbL;
    eduAndPalaceLvl += eL;

    const bScale = coeffs.buildingIncomeScale;
    const resOutputUnit = dev.baseResourceValue * 0.48;

    if (industryLevels > 0) {
      const gdpBonusPart =
        (fL * 0.1 + indL * 0.18 + artL * 0.06 + fusL * 0.06) *
        bScale *
        effectiveBaseGdpForProd *
        resGdpMult;
      const resPart =
        (fL * 0.12 + indL * 0.18 + artL * 0.09 + fusL * 0.08) *
        bScale *
        resOutputUnit;
      factoryContrib +=
        (gdpBonusPart + resPart) *
        provinceScale *
        (0.625 + prodShare * legMods.productionMult);
    }

    if (thL + syL + rnL > 0) {
      const tradeResPart =
        (thL * 0.12 + syL * 0.12 + rnL * 0.07) * bScale * resOutputUnit +
        rnL * 0.06 * bScale * effectiveBaseGdpForProd * resGdpMult;
      const domesticTradePart =
        dev.effectiveDailyGdp *
        (thL * coeffs.tradeHubWeight +
          syL * coeffs.shipyardWeight +
          rnL * coeffs.roadNetworkWeight) *
        tradeShare *
        legMods.tradeMult;
      tradeContrib += (tradeResPart + domesticTradePart) * provinceScale;
    }

    if (mL + gL + cbL > 0) {
      const fiscalResPart =
        (mL * 0.11 + gL * 0.1 + cbL * 0.13) * bScale * resOutputUnit;
      const taxBoostPart =
        dev.effectiveDailyGdp *
        (mL * coeffs.mintTaxFrac + cbL * coeffs.centralBankTaxFrac) *
        taxShare *
        legMods.taxMult;
      const bankTradePart =
        dev.effectiveDailyGdp *
        (cbL * coeffs.centralBankTradeWeight) *
        tradeShare *
        legMods.tradeMult;
      mintGranaryContrib +=
        (fiscalResPart + taxBoostPart + bankTradePart) * provinceScale;
    }

    if (eL > 0) {
      const eduResPart =
        (uniL * 0.09 +
          obsL * 0.09 +
          resCenterL * 0.11 +
          hsL * 0.07 +
          schL * 0.05 +
          palL * 0.14 +
          musL * 0.08 +
          monL * 0.04 +
          embL * 0.06) *
        bScale *
        resOutputUnit;
      const eduGdpPart =
        (hsL * 0.05 + musL * 0.04) *
        bScale *
        effectiveBaseGdpForProd *
        resGdpMult;
      const palaceTaxPart =
        dev.effectiveDailyGdp *
        (palL * coeffs.palaceTaxFrac) *
        taxShare *
        legMods.taxMult;
      eduContrib += (eduResPart + eduGdpPart + palaceTaxPart) * provinceScale;
    }
  }

  const denom = Math.max(1, currentEconomyValue);
  const resourceSources: NationEconomyResourceSource[] = Array.from(
    byResource.entries()
  )
    .map(([resource, agg]) => {
      const meta = RESOURCE_INFO[resource] || RESOURCE_INFO.TAHIL;
      const roundedVal = Math.round(agg.totalValue);
      return {
        resource,
        label: meta.name,
        name: meta.name,
        shortName: meta.shortName,
        icon: meta.icon,
        color: meta.color,
        provinceCount: agg.provinceCount,
        economyContribution: roundedVal,
        totalValue: roundedVal,
        sharePct: Math.max(1, Math.round((agg.totalValue / denom) * 100)),
      };
    })
    .sort((a, b) => b.totalValue - a.totalValue);

  const investments: NationEconomyInvestmentLine[] = [];
  if (factoryLvl > 0) {
    const perLevelGdpPct = Math.round(10 * coeffs.buildingIncomeScale);
    investments.push({
      buildingId: "factory",
      id: "factory",
      label: "Sanayi & İmalathane Yatırımı",
      totalLevels: factoryLvl,
      estimatedEconomyValue: Math.max(1, Math.round(factoryContrib)),
      boostSummary: `Sv.${factoryLvl} · +%${perLevelGdpPct}/sv GSYİH`,
    });
  }
  if (investedProvCount > 0) {
    investments.push({
      buildingId: "economy_investment",
      id: "economy_investment",
      label: "Eyalet Ekonomi Yatırımı",
      totalLevels: investedProvCount,
      estimatedEconomyValue: Math.max(1, Math.round(economyInvestContrib)),
      boostSummary: `${investedProvCount} eyalet · ×${coeffs.investedGdpFactor.toFixed(2)} GSYİH`,
    });
  }
  const totalTradeLevels = tradeHubLvl + shipyardLvl + roadNetworkLvl;
  if (totalTradeLevels > 0) {
    const roadSuffix = roadNetworkLvl > 0 ? ` · Sv.${roadNetworkLvl} Yol` : "";
    investments.push({
      buildingId: "trade",
      id: "trade",
      label: "Ticaret & Tersane Ağı",
      totalLevels: totalTradeLevels,
      estimatedEconomyValue: Math.max(1, Math.round(tradeContrib)),
      boostSummary: `Sv.${tradeHubLvl} Ticaret · Sv.${shipyardLvl} Tersane${roadSuffix}`,
    });
  }
  const totalFiscalLevels = mintLvl + granaryLvl + centralBankLvl;
  if (totalFiscalLevels > 0) {
    const bankSuffix = centralBankLvl > 0 ? ` · Sv.${centralBankLvl} MB` : "";
    investments.push({
      buildingId: "mint_granary",
      id: "mint_granary",
      label: "Darphane & Tarım Ambarları",
      totalLevels: totalFiscalLevels,
      estimatedEconomyValue: Math.max(1, Math.round(mintGranaryContrib)),
      boostSummary: `Sv.${mintLvl} Darphane · Sv.${granaryLvl} Ambar${bankSuffix}`,
    });
  }
  if (eduAndPalaceLvl > 0) {
    investments.push({
      buildingId: "edu_palace",
      id: "edu_palace",
      label: "Medrese, Üniversite & Saray",
      totalLevels: eduAndPalaceLvl,
      estimatedEconomyValue: Math.max(1, Math.round(eduContrib)),
      boostSummary: `Sv.${eduAndPalaceLvl} bilim & yönetim`,
    });
  }

  const totalRounded = Math.round(currentEconomyValue);
  return {
    nationId: nation.id,
    totalEconomy: totalRounded,
    provinceCount: owned.length,
    avgInvestmentMult:
      owned.length > 0
        ? Number((invMultSum / owned.length).toFixed(2))
        : 1.0,
    resourceSources,
    investments,
    currentEconomyValue: totalRounded,
    territoryCount: owned.length,
    avgTechMult:
      owned.length > 0
        ? Number((techMultSum / owned.length).toFixed(2))
        : 1.0,
    resourceBreakdown: resourceSources,
    investmentBreakdown: investments,
  };
}

/**
 * Fast exact totalEconomy calculation for world rankings — skips resource/investment UI arrays & sorts.
 */
export function computeNationTotalEconomyFast(
  nation: Nation,
  owned: readonly Territory[],
  coeffOverrides?: Partial<EconomySummaryCoeffs>
): number {
  const coeffs = resolveSummaryCoeffs(coeffOverrides);
  const { combinedMult } = computeNationalEconomyScaling(nation, owned, coeffs);

  let currentEconomyValue = 0;
  for (let i = 0; i < owned.length; i++) {
    const t = owned[i];
    if (!t || t.ownerId !== nation.id) continue;
    const dev = calculateProvinceDevelopment(t, nation);
    const assimEff = getTerritoryAssimilationEfficiency(t, nation.id);
    const subWeight = t.isDenseSubDistrict ? 0.45 : 1.0;
    currentEconomyValue += Math.max(
      8,
      Math.round(dev.effectiveDailyGdp * assimEff * subWeight * combinedMult)
    );
  }
  return Math.round(currentEconomyValue);
}
