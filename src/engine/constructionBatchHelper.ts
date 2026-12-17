import { BuildingType, Nation, Territory } from '../types/game';
import { BUILDINGS } from '../data/world2026Data';
import { isTerritoryCoastal } from './worldBuilder';
import { compareConstructionBatchPriority } from './constructionBatchPriority';
import { computeBuildingUpgradeCost } from './actions/development/buildingUpgradeActions';
import {
  getSpecialtyTerritoryEligibility,
  SpecialtyProductionOption,
} from './actions/provinceDevelopmentActions';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
} from './energyAndConstructionEngine';

import {
  computeBuildingLegacyCost,
  getNationLegacyPoints,
} from './civilizationLegacyEngine';

/** Press-and-hold duration (ms) on a construction card to build in all affordable cities. */
export const HOLD_BUILD_DURATION_MS = 1350;

export interface AffordableBatchBuildPlan {
  eligibleCount: number;
  affordableCount: number;
  affordableTerritoryIds: string[];
  totalGoldCost: number;
  totalLegacyCost: number;
  firstCityCost: number;
  remainingConstructionSlots: number;
}

/**
 * Pure planner that mirrors `batchUpgradeBuildingDomain` and `investSpecialtyProductionDomain`
 * affordability, province slots, level tech gates, and national concurrent construction capacity
 * (highest baseGDP first).
 */
export function computeAffordableBatchPlan(params: {
  kind: 'BUILDING' | 'SPECIALTY';
  buildingType?: BuildingType;
  specialtyOption?: SpecialtyProductionOption;
  playerNation: Nation;
  ownedTerritories: Territory[];
}): AffordableBatchBuildPlan {
  const { kind, buildingType, specialtyOption, playerNation, ownedTerritories } = params;

  const sortedOwned = [...ownedTerritories]
    .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
    .sort(compareConstructionBatchPriority);

  const constructionCap = computeNationConstructionCapacity(playerNation, sortedOwned);
  let remainingSites = constructionCap.remainingSlots;
  let remainingGold = Math.max(0, playerNation.treasury || 0);
  let remainingLegacy = Math.max(0, getNationLegacyPoints(playerNation));
  const affordableTerritoryIds: string[] = [];
  let totalGoldCost = 0;
  let totalLegacyCost = 0;
  let eligibleCount = 0;
  let firstCityCost = 0;

  if (kind === 'BUILDING' && buildingType) {
    const def = BUILDINGS.find((b) => b.id === buildingType);
    if (!def) {
      return {
        eligibleCount: 0,
        affordableCount: 0,
        affordableTerritoryIds: [],
        totalGoldCost: 0,
        totalLegacyCost: 0,
        firstCityCost: 0,
        remainingConstructionSlots: remainingSites,
      };
    }

    if (def.requiredTechId && !(playerNation.unlockedTechs || []).includes(def.requiredTechId)) {
      return {
        eligibleCount: 0,
        affordableCount: 0,
        affordableTerritoryIds: [],
        totalGoldCost: 0,
        totalLegacyCost: 0,
        firstCityCost: 0,
        remainingConstructionSlots: remainingSites,
      };
    }

    for (const t of sortedOwned) {
      if (def.requiresCapital && !t.isCapital && t.id !== playerNation.capitalTerritoryId) {
        continue;
      }
      if (def.requiresCoastal && !isTerritoryCoastal(t)) {
        continue;
      }
      const currentLvl = t.buildings?.[buildingType] || 0;
      const effectiveMax = getEffectiveBuildingMaxLevel(def, playerNation);
      if (currentLvl >= effectiveMax) continue;
      if ((t.constructionQueue || []).some((q) => q.building === buildingType)) continue;
      const reqLvlTech = getBuildingLevelTechRequirement(buildingType, currentLvl + 1);
      if (reqLvlTech && !(playerNation.unlockedTechs || []).includes(reqLvlTech)) continue;
      if (!canAddBuildingToProvinceSlot(t, buildingType, playerNation).allowed) continue;

      eligibleCount += 1;
      const cost = computeBuildingUpgradeCost(def.baseCost, currentLvl, playerNation);
      const legCost = computeBuildingLegacyCost(buildingType, currentLvl);
      if (firstCityCost === 0 || cost < firstCityCost) {
        firstCityCost = cost;
      }

      if (remainingSites > 0 && remainingGold >= cost && remainingLegacy >= legCost) {
        remainingSites -= 1;
        remainingGold -= cost;
        remainingLegacy -= legCost;
        totalGoldCost += cost;
        totalLegacyCost += legCost;
        affordableTerritoryIds.push(t.id);
      }
    }
  } else if (kind === 'SPECIALTY' && specialtyOption) {
    for (const t of sortedOwned) {
      if (t.resource !== specialtyOption.resource) continue;
      const elig = getSpecialtyTerritoryEligibility(t, specialtyOption, playerNation);
      if (!elig.eligible) continue;
      const nextLvl = Math.min(elig.maxLvl, elig.currentLvl + 1);
      const reqLvlTech = getBuildingLevelTechRequirement(specialtyOption.buildingBoost, nextLvl);
      if (reqLvlTech && !(playerNation.unlockedTechs || []).includes(reqLvlTech)) continue;
      if (!canAddBuildingToProvinceSlot(t, specialtyOption.buildingBoost, playerNation).allowed) continue;

      eligibleCount += 1;
      const cost = specialtyOption.costGold;
      if (firstCityCost === 0 || cost < firstCityCost) {
        firstCityCost = cost;
      }

      if (remainingSites > 0 && remainingGold >= cost) {
        remainingSites -= 1;
        remainingGold -= cost;
        totalGoldCost += cost;
        affordableTerritoryIds.push(t.id);
      }
    }
  }

  return {
    eligibleCount,
    affordableCount: affordableTerritoryIds.length,
    affordableTerritoryIds,
    totalGoldCost,
    totalLegacyCost,
    firstCityCost,
    remainingConstructionSlots: constructionCap.remainingSlots,
  };
}
