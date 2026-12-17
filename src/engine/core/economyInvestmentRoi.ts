import type { Nation, Territory } from '../../types/game';
import { calculateProvinceDevelopment } from './provinceDevelopmentCalc';
import { getTerritoryAssimilationEfficiency } from './riseAndAssimilationHelpers';
import {
  computeCivilizationLegacyModifiers,
  computeInvestInProvinceEconomyCost,
} from '../civilizationLegacyEngine';
import {
  computeEmpireEconomyScale,
  DOMESTIC_TRADE_COEFF,
  PRODUCTION_INCOME_COEFF,
  TAX_INCOME_COEFF,
} from './economyBalanceConstants';

export interface ProvinceEconomyInvestmentRoi {
  goldCost: number;
  legacyCost: number;
  gainGdp: number;
  maxCap: number;
  currentInvested: number;
  remainingCap: number;
  utilizationPct: number;
  estimatedDailyGoldGain: number;
  /** Approximate Gold-only payback; legacyCost is deliberately excluded and must be disclosed in UI. */
  paybackDays: number;
  empireScaleFactor: number;
}

/**
 * Pure ROI & anti-snowball estimator for AoH3-style Province Economy Investment.
 * Factors in:
 * - Diminishing marginal GDP return: Math.pow(invested, 0.85) * 0.72
 * - Progressive empire scale factor (large empires yield less marginal tax/prod per city)
 * - Rising quadratic + wealth + saturation cost curve
 */
export function estimateProvinceEconomyInvestmentRoi(
  territory: Territory,
  nation: Nation,
  territoriesOrOwnedCount?: Record<string, Territory> | number
): ProvinceEconomyInvestmentRoi {
  const costInfo = computeInvestInProvinceEconomyCost(territory, nation);
  const { goldCost, legacyCost, gainGdp, maxCap, currentInvested } = costInfo;
  const remainingCap = Math.max(0, maxCap - currentInvested);
  const utilizationPct = Math.min(
    100,
    Math.round((currentInvested / Math.max(1, maxCap)) * 100)
  );

  let effectiveProvs = 1;
  if (typeof territoriesOrOwnedCount === 'number') {
    effectiveProvs = Math.max(1, territoriesOrOwnedCount);
  } else if (territoriesOrOwnedCount) {
    let sum = 0;
    for (const t of Object.values(territoriesOrOwnedCount)) {
      if (!t || t.ownerId !== nation.id || t.isOccupied || t.rebelHeld) continue;
      sum += t.isDenseSubDistrict ? 0.12 : 1;
    }
    effectiveProvs = Math.max(1, sum);
  }

  const empireScaleFactor = computeEmpireEconomyScale(effectiveProvs);

  const nextInvested = Math.min(maxCap, currentInvested + gainGdp);
  const actualDelta = Math.max(1, nextInvested - currentInvested);
  const projectedTerritory: Territory = {
    ...territory,
    baseGdp: (territory.baseGdp || 20) + actualDelta,
    economyInvested: nextInvested,
  };
  // Ondalık (yuvarlanmamış) GSYİH kullanılır: tam sayı yuvarlaması küçük yatırım
  // adımlarını sıfıra yuvarlayıp ROI'yi "ölçülemez (0)" gösterebiliyordu.
  const currentDailyGdp = calculateProvinceDevelopment(territory, nation).rawDailyGdp;
  const projectedDailyGdp = calculateProvinceDevelopment(projectedTerritory, nation).rawDailyGdp;
  const marginalDailyGdp = Math.max(0, projectedDailyGdp - currentDailyGdp);
  const assimilationEfficiency = getTerritoryAssimilationEfficiency(territory, nation.id);
  const bld = territory.buildings || {};
  const legMods = computeCivilizationLegacyModifiers(nation);
  const taxRateFactor = (nation.taxRate || 25) / 25;
  const mintTaxFrac =
    // Gelir kısıtı: simulationEngine.ts mintTaxBoost ile parite (0,13 / 0,11).
    (bld.mint || 0) * 0.13 +
    (bld.capitalPalace || 0) * 0.11 +
    (bld.centralBankBranch || 0) * 0.1;

  // Use the same rounded per-province GDP calculation as the economy tick. The monetary
  // conversion remains an estimate because national rounding, blockades and event modifiers
  // can shift the exact daily treasury change. Miras is intentionally not converted to Gold.
  const estimatedIncomeWeight =
    TAX_INCOME_COEFF * taxRateFactor * legMods.taxMult * (1 + mintTaxFrac) +
    PRODUCTION_INCOME_COEFF * legMods.productionMult +
    DOMESTIC_TRADE_COEFF * legMods.tradeMult;
  const rawDailyGain =
    marginalDailyGdp * assimilationEfficiency * empireScaleFactor * estimatedIncomeWeight;
  const estimatedDailyGoldGain =
    remainingCap <= 0 ? 0 : Number(Math.max(0, rawDailyGain).toFixed(2));
  const paybackDays =
    remainingCap <= 0 || estimatedDailyGoldGain <= 0
      ? 0
      : Math.max(1, Math.round(goldCost / estimatedDailyGoldGain));

  return {
    goldCost,
    legacyCost,
    gainGdp,
    maxCap,
    currentInvested,
    remainingCap,
    utilizationPct,
    estimatedDailyGoldGain,
    paybackDays,
    empireScaleFactor: Number(empireScaleFactor.toFixed(3)),
  };
}
