import { BuildingType, Nation, Territory } from '../types/game';
import { BUILDINGS } from '../data/world2026Data';
import { isTerritoryCoastal } from './worldBuilder';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import {
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  getNationLegacyPoints,
} from './civilizationLegacyEngine';
import {
  getSpecialtyTerritoryEligibility,
  SpecialtyProductionOption,
} from './actions/provinceDevelopmentActions';

/** Press-and-hold duration (ms) on a construction card to build in all affordable cities. */
export const HOLD_BUILD_DURATION_MS = 1350;

export interface AffordableBatchBuildPlan {
  eligibleCount: number;
  affordableCount: number;
  affordableTerritoryIds: string[];
  totalGoldCost: number;
  totalLegacyCost: number;
  firstCityCost: number;
}

function computeBuildingBuildCostMult(nation: Nation): number {
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  let m = advMods.buildCostMult * legMods.buildCostMult;
  const techs = nation.unlockedTechs || [];
  if (techs.includes('eco_2b')) m *= 0.88;
  if (techs.includes('adm_1b')) m *= 0.9;
  if (techs.includes('sci_4b')) m *= 0.85;
  if (techs.includes('sci_6b')) m *= 0.9;
  if (techs.includes('sci_11b')) m *= 0.88;
  return m;
}

/**
 * Pure planner that mirrors `batchUpgradeBuildingDomain` and `investSpecialtyProductionDomain`
 * affordability & eligibility order (highest baseGDP first) so press-and-hold UI shows exact
 * affordable city count and gold cost before executing.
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
    .sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0));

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
      };
    }

    const costMult = computeBuildingBuildCostMult(playerNation);

    for (const t of sortedOwned) {
      if (def.requiresCapital && !t.isCapital && t.id !== playerNation.capitalTerritoryId) {
        continue;
      }
      if (def.requiresCoastal && !isTerritoryCoastal(t)) {
        continue;
      }
      const currentLvl = t.buildings?.[buildingType] || 0;
      if (currentLvl >= def.maxLevel) continue;
      if ((t.constructionQueue || []).some((q) => q.building === buildingType)) continue;

      eligibleCount += 1;
      const cost = Math.max(
        80,
        Math.round(def.baseCost * Math.pow(1.35, currentLvl) * costMult)
      );
      const legCost = computeBuildingLegacyCost(buildingType, currentLvl);
      if (firstCityCost === 0 || cost < firstCityCost) {
        firstCityCost = cost;
      }

      if (remainingGold >= cost && remainingLegacy >= legCost) {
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
      const elig = getSpecialtyTerritoryEligibility(t, specialtyOption);
      if (!elig.eligible) continue;

      eligibleCount += 1;
      const cost = specialtyOption.costGold;
      if (firstCityCost === 0 || cost < firstCityCost) {
        firstCityCost = cost;
      }

      if (remainingGold >= cost) {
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
  };
}
