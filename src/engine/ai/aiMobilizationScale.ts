import type { Territory } from '../../types/game';
import type { AiAggressivenessLevel } from '../gameSettings';

export interface AiWartimeMobilizationParams {
  provinceCount: number;
  activeTrainingProvCount: number;
  treasury: number;
  manpower: number;
  minUnitGoldCost: number;
  aiAggressiveness: AiAggressivenessLevel;
}

export interface AiWartimeMobilizationLimits {
  /** Maximum concurrent provinces allowed to have an active recruitment queue during war. */
  maxConcurrentTraining: number;
  /** How many new provinces may start training in this AI decision cycle. */
  maxLevyFronts: number;
}

/**
 * Scales AI parallel wartime mobilization capacity by empire size, real treasury,
 * manpower reserves, and aggressiveness:
 * - Small states (1-7 provs): 1 province
 * - Mid powers (8-15 provs): up to 2 provinces
 * - Great powers (16-29 provs): up to 3 provinces
 * - Superpowers (30+ provs): up to 4 provinces (5 on AGGRESSIVE / CHAOS)
 */
export function computeAiWartimeMobilizationLimits(
  params: AiWartimeMobilizationParams
): AiWartimeMobilizationLimits {
  const {
    provinceCount,
    activeTrainingProvCount,
    treasury,
    manpower,
    minUnitGoldCost,
    aiAggressiveness,
  } = params;

  const isHighAggro =
    aiAggressiveness === 'REALISTIC' ||
    aiAggressiveness === 'AGGRESSIVE' ||
    aiAggressiveness === 'CHAOS';

  let maxConcurrentTraining = 1;
  if (provinceCount >= 30) {
    maxConcurrentTraining = isHighAggro ? 5 : 4;
  } else if (provinceCount >= 16) {
    maxConcurrentTraining = 3;
  } else if (provinceCount >= 8) {
    maxConcurrentTraining = 2;
  }

  const remainingQueueSlots = Math.max(
    0,
    maxConcurrentTraining - activeTrainingProvCount
  );
  if (remainingQueueSlots <= 0) {
    return { maxConcurrentTraining, maxLevyFronts: 0 };
  }

  const safeUnitCost = Math.max(100, minUnitGoldCost);
  let affordableFronts = 1;
  if (
    maxConcurrentTraining >= 5 &&
    treasury >= safeUnitCost * 10 &&
    manpower >= 25000
  ) {
    affordableFronts = 5;
  } else if (
    maxConcurrentTraining >= 4 &&
    treasury >= safeUnitCost * 8 &&
    manpower >= 20000
  ) {
    affordableFronts = 4;
  } else if (
    maxConcurrentTraining >= 3 &&
    treasury >= safeUnitCost * 6 &&
    manpower >= 15000
  ) {
    affordableFronts = 3;
  } else if (
    maxConcurrentTraining >= 2 &&
    treasury >= safeUnitCost * 4 &&
    manpower >= 10000
  ) {
    affordableFronts = 2;
  }

  return {
    maxConcurrentTraining,
    maxLevyFronts: Math.min(remainingQueueSlots, affordableFronts),
  };
}

/**
 * Computes per-city batch target when mobilizing across multiple fronts in parallel.
 * Uses sqrt scaling so opening 3-5 fronts increases empire-wide output realistically
 * without letting each individual city exceed fair manpower/gold constraints.
 */
export function computeAiWartimePerFrontBatch(
  baseLevyCap: number,
  targetCount: number,
  availableMp: number
): number {
  const count = Math.max(1, targetCount);
  const perFrontCap = Math.max(1000, Math.round(baseLevyCap / Math.sqrt(count)));
  return Math.min(availableMp, perFrontCap);
}

export interface SelectAiWartimeLevyTargetsParams {
  maxLevyFronts: number;
  unbesiegedThreatened: Territory[];
  unbesiegedFrontline: Territory[];
  ownedProvs: Territory[];
  capitalTerritoryId?: string;
  isEligibleForQueue: (p: Territory) => boolean;
  getProvinceThreatScore: (p: Territory) => number;
  isCoastal: (p: Territory) => boolean;
}

/**
 * Selects up to `maxLevyFronts` distinct provinces for parallel wartime mobilization:
 * 1. Primary threatened or frontline spearhead city (fallback: capital / coastal / eligible)
 * 2. Additional threatened border cities below 30k garrison
 * 3. Weakest eligible frontline cities below 30k garrison
 * 4. Safe interior / capital / coastal mobilization hubs for large empires
 */
export function selectAiWartimeLevyTargets(
  params: SelectAiWartimeLevyTargetsParams
): Territory[] {
  const {
    maxLevyFronts,
    unbesiegedThreatened,
    unbesiegedFrontline,
    ownedProvs,
    capitalTerritoryId,
    isEligibleForQueue,
    getProvinceThreatScore,
    isCoastal,
  } = params;

  if (maxLevyFronts <= 0) return [];

  const levyTargets: Territory[] = [];
  const chosenIds = new Set<string>();
  const addTarget = (p: Territory | undefined) => {
    if (!p || chosenIds.has(p.id) || levyTargets.length >= maxLevyFronts) return;
    chosenIds.add(p.id);
    levyTargets.push(p);
  };

  const fallbackAllyLevyTarget =
    ownedProvs.find(
      (p) =>
        isEligibleForQueue(p) &&
        (p.isCapital || p.id === capitalTerritoryId)
    ) ||
    ownedProvs.find((p) => isEligibleForQueue(p) && isCoastal(p)) ||
    ownedProvs.find(isEligibleForQueue);

  const primaryTarget =
    unbesiegedThreatened[0] &&
    getProvinceThreatScore(unbesiegedThreatened[0]) > 3000
      ? unbesiegedThreatened[0]
      : [...unbesiegedFrontline].sort((a, b) => {
          const occBonusA = a.isOccupied ? 4500 : 0;
          const occBonusB = b.isOccupied ? 4500 : 0;
          return b.garrison + occBonusB - (a.garrison + occBonusA);
        })[0] || fallbackAllyLevyTarget;

  addTarget(primaryTarget);
  if (levyTargets.length >= maxLevyFronts) return levyTargets;

  // 2. Additional threatened provinces
  for (const p of unbesiegedThreatened) {
    if (levyTargets.length >= maxLevyFronts) break;
    if (p.garrison < 30000) addTarget(p);
  }

  // 3. Additional frontline provinces (reinforce weaker border cities first)
  if (levyTargets.length < maxLevyFronts) {
    const weakerFronts = [...unbesiegedFrontline]
      .filter((p) => !chosenIds.has(p.id) && p.garrison < 30000)
      .sort((a, b) => a.garrison - b.garrison);
    for (const p of weakerFronts) {
      if (levyTargets.length >= maxLevyFronts) break;
      addTarget(p);
    }
  }

  // 4. Interior mobilization hubs (capital, high-population/high-dev or coastal recruitment centers)
  if (levyTargets.length < maxLevyFronts) {
    const interiorHubs = ownedProvs
      .filter(
        (p) =>
          !chosenIds.has(p.id) &&
          isEligibleForQueue(p) &&
          p.garrison < 30000
      )
      .sort((a, b) => {
        const capA = a.isCapital || a.id === capitalTerritoryId ? 1 : 0;
        const capB = b.isCapital || b.id === capitalTerritoryId ? 1 : 0;
        if (capA !== capB) return capB - capA;
        const scoreA =
          (a.buildings?.barracks || 0) * 18 +
          (a.baseGdp || 0) * 1.5 +
          (a.population || 0) / 100;
        const scoreB =
          (b.buildings?.barracks || 0) * 18 +
          (b.baseGdp || 0) * 1.5 +
          (b.population || 0) / 100;
        return scoreB - scoreA;
      });
    for (const p of interiorHubs) {
      if (levyTargets.length >= maxLevyFronts) break;
      addTarget(p);
    }
  }

  return levyTargets;
}

/**
 * Scales AI peacetime concurrent recruitment queues by empire size and treasury
 * so superpowers can maintain standing forces without letting tiny states spam queues.
 */
export function computeAiPeacetimeMaxQueues(
  provinceCount: number,
  treasury: number
): number {
  let sizeCap = 1;
  if (provinceCount >= 30) {
    sizeCap = 4;
  } else if (provinceCount >= 16) {
    sizeCap = 3;
  } else if (provinceCount >= 8) {
    sizeCap = 2;
  }

  let wealthCap = 1;
  if (treasury >= 15000) {
    wealthCap = 4;
  } else if (treasury >= 9000) {
    wealthCap = 3;
  } else if (treasury >= 4200) {
    wealthCap = 2;
  }

  return Math.min(sizeCap, wealthCap);
}
