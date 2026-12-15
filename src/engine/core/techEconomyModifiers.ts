export const MAX_ECONOMY_TECH_BONUS = 0.45;

const TAX_TECH_BONUSES: Readonly<Record<string, number>> = {
  eco_1: 0.15,
  eco_3b: 0.12,
  eco_4: 0.2,
  eco_5b: 0.25,
  eco_6: 0.2,
  eco_7: 0.2,
  eco_8: 0.2,
  eco_9: 0.22,
  eco_10: 0.25,
  eco_11: 0.15,
  eco_12: 0.2,
};

const PRODUCTION_TECH_BONUSES: Readonly<Record<string, number>> = {
  eco_2: 0.25,
  eco_2b: 0.15,
  eco_6: 0.25,
  eco_7: 0.25,
  eco_8: 0.25,
  eco_9: 0.28,
  eco_10: 0.3,
  eco_11: 0.25,
  eco_12: 0.3,
  sci_2: 0.15,
  sci_4: 0.35,
  sci_4b: 0.2,
  sci_5: 0.2,
  sci_6b: 0.2,
  sci_9: 0.22,
  sci_10: 0.25,
  sci_12b: 0.15,
};

export interface EconomyTechnologyModifiers {
  /** Multiplier from the tax-related technologies only. */
  taxMultiplier: number;
  /** Multiplier from the production-related technologies only. */
  productionMultiplier: number;
  /** Uncapped additive tax bonus, exposed for balance probes and tests. */
  rawTaxBonus: number;
  /** Uncapped additive production bonus, exposed for balance probes and tests. */
  rawProductionBonus: number;
}

/**
 * Compresses a positive additive bonus toward `cap` without a discontinuity or
 * overshoot. Every additional technology remains useful, but its marginal return
 * declines as the raw bonus grows.
 */
export function softCapEconomyTechnologyBonus(
  rawBonus: number,
  cap: number = MAX_ECONOMY_TECH_BONUS
): number {
  if (!Number.isFinite(rawBonus) || rawBonus <= 0 || !Number.isFinite(cap) || cap <= 0) {
    return 0;
  }
  return (rawBonus * cap) / (rawBonus + cap);
}

function sumUniqueTechnologyBonuses(
  unlockedTechs: readonly string[],
  bonusByTech: Readonly<Record<string, number>>
): number {
  const seen = new Set<string>();
  let total = 0;
  for (const techId of unlockedTechs) {
    const bonus = bonusByTech[techId];
    if (bonus === undefined || seen.has(techId)) continue;
    seen.add(techId);
    total += bonus;
  }
  return total;
}

/**
 * Shared technology modifiers for player and AI economy calculations.
 * Ideology, resources, laws, budget allocation and other non-tech modifiers
 * deliberately remain at their respective call sites.
 */
export function calculateEconomyTechnologyModifiers(
  unlockedTechs: readonly string[] | null | undefined
): EconomyTechnologyModifiers {
  const techs = unlockedTechs || [];
  const rawTaxBonus = sumUniqueTechnologyBonuses(techs, TAX_TECH_BONUSES);
  const rawProductionBonus = sumUniqueTechnologyBonuses(techs, PRODUCTION_TECH_BONUSES);
  return {
    taxMultiplier: 1 + softCapEconomyTechnologyBonus(rawTaxBonus),
    productionMultiplier: 1 + softCapEconomyTechnologyBonus(rawProductionBonus),
    rawTaxBonus,
    rawProductionBonus,
  };
}
