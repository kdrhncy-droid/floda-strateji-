/**
 * Shared economic pacing and anti-snowball constants used by player economy,
 * AI weekly parity, and province ROI estimation so all screens and ticks stay
 * aligned to a single realistic grand-strategy budget scale.
 */
import {
  computeMegaEmpireEconomyScale,
  computeProgressiveOverextensionSurcharge,
  MEGA_EMPIRE_SCALE_FLOOR,
} from './snowballBalance';

export { MEGA_EMPIRE_SCALE_FLOOR };

export const TAX_INCOME_COEFF = 0.22;
export const PRODUCTION_INCOME_COEFF = 0.18;
export const DOMESTIC_TRADE_COEFF = 0.08;

export const STRAIT_TOLL_SCALE_LARGE = 0.24;
export const STRAIT_TOLL_SCALE_SMALL = 0.36;
export const CARAVAN_TRADE_SCALE_LARGE = 0.24;
export const CARAVAN_TRADE_SCALE_SMALL = 0.36;

export const EMPIRE_SCALE_NUMERATOR = 1.38;
export const EMPIRE_SCALE_EXPONENT = 0.7;
export const EMPIRE_SCALE_FLOOR = 0.13;

export const INVESTED_GDP_EXPONENT = 0.78;
// Gelir kısıtı (2026-12-17): ekonomi yatırımının GSYİH katkısı 0,56 → 0,51 (~%9).
export const INVESTED_GDP_FACTOR = 0.51;

// Gelir kısıtı (2026-12-17): inşaat kaynaklı gelir/GSYİH katkısı %10 azaltıldı (×0,9).
export const BUILDING_INCOME_SCALE = 0.9;

// Gelir kısıtı (2026-12-17): ticaret/tersane/vergi inşaat ağırlıkları (simulationEngine & summary paritesi).
export const TRADE_HUB_INCOME_WEIGHT = 0.17;
export const SHIPYARD_INCOME_WEIGHT = 0.18;
export const ROAD_NETWORK_TRADE_WEIGHT = 0.08;
export const MINT_TAX_FRAC = 0.13;
export const PALACE_TAX_FRAC = 0.11;
export const CENTRAL_BANK_TAX_FRAC = 0.2;
export const CENTRAL_BANK_TRADE_WEIGHT = 0.14;

/**
 * Diminishing-return province economy investment contribution to daily GDP
 * (`Math.pow(rawInvested, INVESTED_GDP_EXPONENT) * INVESTED_GDP_FACTOR`).
 */
export function computeTemperedInvestedGdp(rawInvested: number): number {
  const safe = Math.max(0, rawInvested || 0);
  if (safe <= 0) return 0;
  return Number(
    (Math.pow(safe, INVESTED_GDP_EXPONENT) * INVESTED_GDP_FACTOR).toFixed(2)
  );
}

export function computeEmpireEconomyScale(effectiveEmpireProvs: number): number {
  return computeMegaEmpireEconomyScale(
    effectiveEmpireProvs,
    EMPIRE_SCALE_NUMERATOR,
    EMPIRE_SCALE_EXPONENT,
    EMPIRE_SCALE_FLOOR
  );
}

/**
 * Smoothly dampens stacked multiplicative bonuses above `softThreshold` so
 * combining techs, legacies, focuses, and trade buildings remains rewarding
 * without causing runaway early-campaign snowballing.
 */
export function dampenStackedIncomeMultiplier(
  rawMult: number,
  softThreshold: number = 1.65,
  marginalRate: number = 0.42,
  hardCap: number = 2.55
): number {
  if (!Number.isFinite(rawMult) || rawMult <= 0) return 0;
  if (rawMult <= softThreshold) return Math.min(rawMult, hardCap);
  return Math.min(
    hardCap,
    softThreshold + (rawMult - softThreshold) * Math.max(0, Math.min(1, marginalRate))
  );
}

// Yapısal denge (2026-12-17): aşırı assimilasyon gideri/province 1.8 → 1.5.
// Sömürge ağırlıklı devletlerin (Portekiz açılışı, Fransa/Britanya gider yükü)
// sabit giderlerini hafifletir; iskân politikası (adliye indirimi) aynen çalışır.
export const OVEREXTENSION_GOLD_PER_PROVINCE = 1.5;

/**
 * Daily cost of unassimilated territory. Large empires receive a floor-capped
 * discount so colonial administration remains a cost without bankrupting
 * large empires on Day 1.
 */
export function calculateOverextensionUpkeep(
  unassimilatedProvinceCount: number,
  effectiveProvinces: number,
  adminCostMult: number,
  recentConquestEffectiveCount: number = 0
): number {
  const provinceCount = Math.max(0, unassimilatedProvinceCount);
  if (provinceCount === 0) return 0;
  const sizeMultiplier = Math.max(
    0.12,
    Math.min(1, 12 / Math.max(12, effectiveProvinces))
  );
  const baseUpkeep =
    provinceCount * OVEREXTENSION_GOLD_PER_PROVINCE * adminCostMult * sizeMultiplier;
  const progressiveSurcharge = computeProgressiveOverextensionSurcharge(
    recentConquestEffectiveCount,
    effectiveProvinces,
    adminCostMult,
    OVEREXTENSION_GOLD_PER_PROVINCE
  );
  return Math.round(baseUpkeep + progressiveSurcharge);
}
