import type { ProvinceSubSeed } from '../core/provinceSeedTypes';

/**
 * Rebalanced Western Europe province layer (P1-MAP, 2026-12-28).
 * Pruned 262 over-subdivided micro-districts across France, Germany, Italy, and
 * Spain so the Big 4 drop from 515 provinces down to ~253 — keeping Russia (194),
 * USA (152), and China (144) properly represented on the global map and improving
 * touch selection & mobile FPS. All curated/scenario IDs (380_TRN, 380_OLB, etc.)
 * live in earlier seed layers and remain untouched.
 */
export const DENSE_3700_WESTERN_EUROPE_SEEDS: Record<string, ProvinceSubSeed[]> = {};
