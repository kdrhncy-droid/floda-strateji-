import type { Nation, Territory } from '../types/game';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';

export const PROVINCE_POP_GROWTH_INVEST_DAILY_BONUS = 0.00012; // +0.36% / month base
export const PROVINCE_TAX_EFF_INVEST_BONUS_FRACTION = 0.08; // +8% local tax efficiency per level

export function computeProvinceMaxPopGrowthInvestment(
  territory: Pick<Territory, 'population' | 'isCapital'>
): number {
  const pop = Math.max(20, territory.population || 150);
  const popTier = Math.round(4 + Math.sqrt(pop) * 0.42);
  const capBonus = territory.isCapital ? 5 : 0;
  return Math.max(6, Math.min(25, popTier + capBonus));
}

export function computeInvestInProvincePopGrowthCost(
  territory: Territory,
  nation: Nation
): {
  goldCost: number;
  legacyCost: number;
  dailyGrowthBonus: number;
  monthlyGrowthBonusPct: number;
  maxLevel: number;
  currentLevel: number;
} {
  const maxLevel = computeProvinceMaxPopGrowthInvestment(territory);
  const currentLevel = Math.max(
    0,
    Math.min(maxLevel, Math.floor(territory.populationGrowthInvested ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const rawGold =
    180 + currentLevel * 65 + Math.floor(currentLevel * currentLevel * 8);
  const goldCost = Math.max(
    120,
    Math.round(rawGold * legMods.investEconomyCostMult)
  );
  const legacyCost = Math.max(2, Math.min(18, 2 + Math.floor(currentLevel * 0.6)));
  const dailyGrowthBonus = PROVINCE_POP_GROWTH_INVEST_DAILY_BONUS;
  const monthlyGrowthBonusPct = Number((dailyGrowthBonus * 30 * 100).toFixed(2));
  return {
    goldCost,
    legacyCost,
    dailyGrowthBonus,
    monthlyGrowthBonusPct,
    maxLevel,
    currentLevel,
  };
}

export function computeProvinceMaxTaxEfficiencyInvestment(
  territory: Pick<Territory, 'population' | 'isCapital' | 'baseGdp'>
): number {
  const pop = Math.max(20, territory.population || 150);
  const popTier = Math.round(4 + Math.sqrt(pop) * 0.4);
  const gdpBonus = (territory.baseGdp || 25) >= 60 ? 2 : 0;
  const capBonus = territory.isCapital ? 5 : 0;
  return Math.max(6, Math.min(25, popTier + gdpBonus + capBonus));
}

export function computeInvestInProvinceTaxEfficiencyCost(
  territory: Territory,
  nation: Nation
): {
  goldCost: number;
  legacyCost: number;
  taxBonusFraction: number;
  taxBonusPct: number;
  maxLevel: number;
  currentLevel: number;
} {
  const maxLevel = computeProvinceMaxTaxEfficiencyInvestment(territory);
  const currentLevel = Math.max(
    0,
    Math.min(maxLevel, Math.floor(territory.taxEfficiencyInvested ?? 0))
  );
  const legMods = computeCivilizationLegacyModifiers(nation);
  const rawGold =
    220 + currentLevel * 85 + Math.floor(currentLevel * currentLevel * 10);
  const goldCost = Math.max(
    150,
    Math.round(rawGold * legMods.investEconomyCostMult)
  );
  const legacyCost = Math.max(2, Math.min(20, 2 + Math.floor(currentLevel * 0.7)));
  const taxBonusFraction = PROVINCE_TAX_EFF_INVEST_BONUS_FRACTION;
  const taxBonusPct = Math.round(taxBonusFraction * 100);
  return {
    goldCost,
    legacyCost,
    taxBonusFraction,
    taxBonusPct,
    maxLevel,
    currentLevel,
  };
}
