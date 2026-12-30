import type { Territory } from '../../types/game';

/**
 * Pure anti-snowball & Player/AI economic parity rules.
 * Keeps Day-1 scenario openings solvent while preventing unbounded
 * mega-empire linear income scaling, free blitzkrieg overextension,
 * unpenalized treasury hoarding, and AI wartime/inflation exemptions.
 */

export const MEGA_EMPIRE_SCALE_KNEE = 135;
export const MEGA_EMPIRE_SCALE_EXPONENT = 0.45;
export const MEGA_EMPIRE_SCALE_FLOOR = 0.06;

export const RECENT_CONQUEST_ASSIMILATION_THRESHOLD = 45;
export const OVEREXTENSION_SURCHARGE_MIN_PROVINCES = 6;
export const OVEREXTENSION_SURCHARGE_RATIO_THRESHOLD = 0.2;

export const INFLATION_PENALTY_CAP = 0.65;
export const INFLATION_PENALTY_DIVISOR = 120;
export const INFLATION_MIN = 0.5;
export const INFLATION_MAX = 65;

/**
 * Computes per-province economy scaling:
 * - Up to 75 effective provinces: exact baseline curve (`1.38 / provs^0.7`, floor `0.13`)
 *   so Day-1 colonial & major powers keep calibrated starting budgets.
 * - Above 75 effective provinces: smooth administrative dilution down to `0.06`
 *   so 150–400+ province conquest blobs face genuine diminishing returns instead
 *   of 100% linear income snowballing.
 */
export function computeMegaEmpireEconomyScale(
  effectiveEmpireProvs: number,
  baseNumerator: number = 1.38,
  baseExponent: number = 0.7,
  baseFloor: number = 0.13
): number {
  const safeProvs = Math.max(1, Number.isFinite(effectiveEmpireProvs) ? effectiveEmpireProvs : 1);
  if (safeProvs <= 2) return 1.0;

  const standardScale = Math.max(
    baseFloor,
    baseNumerator / Math.pow(safeProvs, baseExponent)
  );
  if (safeProvs <= MEGA_EMPIRE_SCALE_KNEE) {
    return standardScale;
  }

  const tapered =
    standardScale *
    Math.pow(MEGA_EMPIRE_SCALE_KNEE / safeProvs, MEGA_EMPIRE_SCALE_EXPONENT);
  return Math.max(MEGA_EMPIRE_SCALE_FLOOR, Number(tapered.toFixed(4)));
}

/**
 * Progressive overextension surcharge for rapid mass-conquest blobs.
 * Targets freshly annexed territories (< 45% assimilation, sub-district weighted)
 * so Day-1 settled colonial empires keep their calibrated budgets while blitzkrieg
 * conquerors holding > 6 effective newly-annexed provinces AND > 20% of their
 * empire in raw conquest pay a steep administrative surcharge until assimilated.
 */
export function computeProgressiveOverextensionSurcharge(
  recentConquestEffectiveCount: number,
  effectiveProvinces: number,
  adminCostMult: number,
  goldPerProvince: number
): number {
  const count = Math.max(0, recentConquestEffectiveCount || 0);
  if (count <= OVEREXTENSION_SURCHARGE_MIN_PROVINCES) return 0;

  const safeEffProvs = Math.max(1, effectiveProvinces);
  const conquestRatio = count / safeEffProvs;
  if (conquestRatio <= OVEREXTENSION_SURCHARGE_RATIO_THRESHOLD) return 0;

  const excessRatio = conquestRatio - OVEREXTENSION_SURCHARGE_RATIO_THRESHOLD;
  const excessProvinces = count - OVEREXTENSION_SURCHARGE_MIN_PROVINCES;
  const intensity = Math.min(1.8, excessRatio * 2.4);
  return excessProvinces * goldPerProvince * Math.max(0, adminCostMult) * intensity;
}

/**
 * Shared inflation tax penalty applied identically to Player daily income and
 * AI weekly income (capped at 65% loss).
 */
export function computeInflationPenalty(
  incomeAfterTribute: number,
  inflation: number
): number {
  const safeIncome = Math.max(0, Number.isFinite(incomeAfterTribute) ? incomeAfterTribute : 0);
  const safeInflation = Math.max(0, Number.isFinite(inflation) ? inflation : 0);
  if (safeIncome <= 0 || safeInflation <= 0) return 0;
  return Math.round(
    safeIncome * Math.min(INFLATION_PENALTY_CAP, safeInflation / INFLATION_PENALTY_DIVISOR)
  );
}

/**
 * Dynamic treasury hoarding threshold scaled to empire size:
 * - Small states feel monetary overheating sooner (~20k)
 * - Mid-sized states match the classic ~40k mark around 40 provinces
 * - Sprawling empires cap at 85k so idle gold mountains still trigger inflation
 */
export function computeTreasuryHoardingThreshold(effectiveProvinces: number): number {
  const safeProvs = Math.max(1, Number.isFinite(effectiveProvinces) ? effectiveProvinces : 1);
  return Math.round(Math.max(18_000, Math.min(85_000, 18_000 + safeProvs * 550)));
}

export interface DailyInflationDriftInput {
  treasury: number;
  netDailyGold: number;
  taxRate: number;
  effectiveProvinces: number;
  inflationRelief: number;
  hasCentralBankReform: boolean;
  activeWarCount: number;
  warExhaustion: number;
}

/**
 * Computes daily inflation delta (signed) shared by Player (×1 daily) and AI (×7 weekly).
 * Normal gameplay below the hoarding threshold behaves identically to baseline,
 * while massive idle treasuries (> 1.35× threshold with positive net income) retain
 * a mild structural inflationary drift even under maxed monetary buildings.
 */
export function computeDailyInflationDrift(input: DailyInflationDriftInput): number {
  const treasury = Math.max(0, input.treasury || 0);
  const netDailyGold = Number.isFinite(input.netDailyGold) ? input.netDailyGold : 0;
  const taxRate = input.taxRate || 25;
  const warExhaustion = Math.max(0, Math.min(100, input.warExhaustion || 0));
  const activeWarCount = Math.max(0, input.activeWarCount || 0);

  const taxPressure =
    taxRate > 38 ? 0.03 + Math.max(0, taxRate - 45) * 0.002 : 0;
  const warPressure =
    activeWarCount > 0 && warExhaustion > 35
      ? Math.min(0.035, ((warExhaustion - 35) / 65) * 0.035)
      : 0;

  const totalRelief =
    Math.max(0, input.inflationRelief || 0) +
    (input.hasCentralBankReform ? 0.025 : 0);

  const threshold = computeTreasuryHoardingThreshold(input.effectiveProvinces);
  let rawHoarding = 0;
  if (netDailyGold > 0 && treasury > threshold) {
    const excessRatio = (treasury - threshold) / threshold;
    rawHoarding = Math.min(0.14, 0.035 + excessRatio * 0.032);
  }

  const baseDelta = taxPressure + warPressure + rawHoarding - totalRelief;

  // When sitting on a massive surplus (> 1.35× empire threshold) while still profiting,
  // monetary institutions dampen inflation rather than completely erasing overheating.
  if (netDailyGold > 0 && treasury > threshold * 1.35) {
    const structuralFloor = Math.min(0.055, rawHoarding * 0.35);
    return Number(Math.max(baseDelta, structuralFloor).toFixed(4));
  }

  return Number(baseDelta.toFixed(4));
}

export function clampInflation(value: number): number {
  return Math.max(INFLATION_MIN, Math.min(INFLATION_MAX, Number(value.toFixed(2))));
}

/**
 * Estimates AI daily inflation relief from buildings, monetary techs, and legacy
 * bonuses to maintain full parity with `calculateNationEconomy`.
 */
export function computeAiInflationRelief(
  ownedTerrs: readonly Territory[],
  unlockedTechs: readonly string[],
  legacyInflationReliefBonus: number = 0
): number {
  let tradeHubLevels = 0;
  let mintLevels = 0;
  let centralBankBranchLevels = 0;

  for (let i = 0; i < ownedTerrs.length; i++) {
    const b = ownedTerrs[i]?.buildings;
    if (!b) continue;
    tradeHubLevels += b.tradeHub || 0;
    mintLevels += b.mint || 0;
    centralBankBranchLevels += b.centralBankBranch || 0;
  }

  let techRelief = 0;
  if (unlockedTechs.includes('eco_3b')) techRelief += 0.02;
  if (unlockedTechs.includes('eco_5b')) techRelief += 0.025;
  if (unlockedTechs.includes('eco_6b')) techRelief += 0.025;
  if (unlockedTechs.includes('eco_8b')) techRelief += 0.03;
  if (unlockedTechs.includes('eco_10b')) techRelief += 0.04;
  if (unlockedTechs.includes('eco_12b')) techRelief += 0.05;

  return Number(
    (
      Math.min(0.1, tradeHubLevels * 0.015) +
      Math.min(0.09, mintLevels * 0.012) +
      Math.min(0.11, centralBankBranchLevels * 0.025) +
      techRelief +
      Math.max(0, legacyInflationReliefBonus || 0)
    ).toFixed(3)
  );
}

/**
 * Shared war exhaustion & multi-front domestic economy drag (Player ↔ AI parity).
 */
export function computeSharedWarEconomyDrag(
  warExhaustion: number,
  activeWarCount: number
): number {
  const safeWe = Math.max(0, Math.min(100, warExhaustion || 0));
  const safeWars = Math.max(0, activeWarCount || 0);
  if (safeWe <= 0 && safeWars <= 1) return 1.0;
  return Math.max(
    0.42,
    1 - (safeWe / 100) * 0.4 - Math.max(0, safeWars - 1) * 0.065
  );
}

/**
 * Shared wartime military upkeep multiplier (Player ↔ AI parity).
 */
export function computeSharedWarUpkeepMult(
  warExhaustion: number,
  activeWarCount: number,
  supplySurchargeMult: number = 1.0
): number {
  const safeWe = Math.max(0, Math.min(100, warExhaustion || 0));
  const safeWars = Math.max(0, activeWarCount || 0);
  const safeSupply = Math.max(0.5, Number.isFinite(supplySurchargeMult) ? supplySurchargeMult : 1.0);
  return (1 + safeWars * 0.25 + (safeWe / 100) * 0.65) * safeSupply;
}
