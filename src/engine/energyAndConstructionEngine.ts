import type {
  BuildingDefinition,
  BuildingType,
  GameModeId,
  Nation,
  ResourceType,
  Territory,
} from '../types/game';
import { BUILDINGS } from '../data/world2026Data';
import { getNationInvestmentMaxTier } from './civilizationLegacyEngine';
import { computeExtendedLegacyBonuses } from './civilizationLegacyExtended';
import { computeExtendedTechAdvantageBonuses } from './techAdvantageExtended';

export const REMOVED_ENERGY_BUILDING_TYPES: ReadonlySet<BuildingType> = new Set<BuildingType>([
  'powerPlant',
  'fusionReactor',
]);

/**
 * Electricity / Energy system has been removed from gameplay.
 * All buildings have 0 energy consumption and nations always operate at 100% efficiency.
 */
export const BUILDING_ENERGY_CONSUMPTION_PER_LEVEL: Record<BuildingType, number> = {
  factory: 0,
  artilleryFoundry: 0,
  shipyard: 0,
  tradeHub: 0,
  mint: 0,
  university: 0,
  observatory: 0,
  highSchool: 0,
  capitalPalace: 0,
  hospital: 0,
  policeStation: 0,
  powerPlant: 0,
  barracks: 0,
  armyHearth: 0,
  fortress: 0,
  supplyDepot: 0,
  granary: 0,
  school: 0,
  courthouse: 0,
  roadNetwork: 0,
  monument: 0,
  nationalMuseum: 0,
  fusionReactor: 0,
  airDefenseComplex: 0,
  militaryAcademy: 0,
  industrialComplex: 0,
  centralBankBranch: 0,
  researchCenter: 0,
  diplomaticEmbassy: 0,
  weaponsFactory: 0,
  tankFactory: 0,
  oilRefinery: 0,
};

export const POWER_PLANT_RESOURCE_MULT: Partial<Record<ResourceType, number>> = {};

export const PASSIVE_FUEL_PROVINCE_ENERGY: Partial<Record<ResourceType, number>> = {};

export interface NationEnergyTechProfile {
  techMultiplier: number;
  tierLabel: string;
  tierLabel1440: string;
  nextMilestoneTechId: string | null;
}

export function computeEnergyTechProfile(
  _nation: Pick<Nation, 'unlockedTechs'> | null | undefined
): NationEnergyTechProfile {
  return {
    techMultiplier: 1,
    tierLabel: '',
    tierLabel1440: '',
    nextMilestoneTechId: null,
  };
}

export const POWER_PLANT_BASE_ENERGY_PER_LEVEL = 0;
export const FUSION_REACTOR_BASE_ENERGY_PER_LEVEL = 0;

export const FUSION_REACTOR_RESOURCE_MULT: Partial<Record<ResourceType, number>> = {};

export function computePowerPlantLevelOutput(
  _territory: Pick<Territory, 'resource'>,
  _nation: Pick<Nation, 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'> | null | undefined
): number {
  return 0;
}

export function computeFusionReactorLevelOutput(
  _territory: Pick<Territory, 'resource'>,
  _nation: Pick<Nation, 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'> | null | undefined
): number {
  return 0;
}

export interface NationEnergyProfile {
  baseEnergy: number;
  powerPlantEnergy: number;
  fusionReactorEnergy: number;
  fuelProvinceEnergy: number;
  investmentEnergy: number;
  totalProduced: number;
  totalConsumed: number;
  balance: number;
  utilizationRatio: number;
  deficitRatio: number;
  hasDeficit: boolean;
  productionMultiplier: number;
  researchMultiplier: number;
  powerPlantLevels: number;
  fusionReactorLevels: number;
  techProfile: NationEnergyTechProfile;
}

/**
 * Neutralized energy profile (electricity system removed): always returns
 * zero deficit and 1.0 production/research multipliers for full save compatibility.
 */
export function computeNationEnergyProfile(
  nation: Pick<
    Nation,
    | 'id'
    | 'unlockedTechs'
    | 'economyInvestmentTier'
    | 'logisticsInvestmentTier'
    | 'civilizationLegacies'
    | 'techAdvantages'
  > | null | undefined,
  _territories: Record<string, Territory> | Territory[]
): NationEnergyProfile {
  return {
    baseEnergy: 0,
    powerPlantEnergy: 0,
    fusionReactorEnergy: 0,
    fuelProvinceEnergy: 0,
    investmentEnergy: 0,
    totalProduced: 0,
    totalConsumed: 0,
    balance: 0,
    utilizationRatio: 0,
    deficitRatio: 0,
    hasDeficit: false,
    productionMultiplier: 1,
    researchMultiplier: 1,
    powerPlantLevels: 0,
    fusionReactorLevels: 0,
    techProfile: computeEnergyTechProfile(nation),
  };
}

export interface NationConstructionCapacity {
  activeCount: number;
  maxConcurrent: number;
  remainingSlots: number;
  isFull: boolean;
}

/** Starting concurrent construction-site cap for every nation (before tech/scale/investment bonuses). */
export const BASE_CONSTRUCTION_SITES = 20;
/** Hard ceiling for the national concurrent construction-site cap (supports 300+ province empires). */
export const MAX_CONSTRUCTION_SITES = 125;

export const CONSTRUCTION_CAPACITY_TECH_BONUSES: Record<string, number> = {
  eco_2: 1,
  adm_2: 1,
  adm_3b: 1,
  eco_5: 1,
  adm_5: 1,
  eco_8: 1,
  adm_8: 1,
  eco_11b: 1,
};

/**
 * Computes a nation's National Concurrent Construction Site Cap (Şantiye Limiti).
 * Shared identically by BOTH human players and AI so construction speed scales fairly
 * from small starting realms (20 sites) all the way up to 300+ province empires (max 125 sites).
 */
export function computeNationConstructionCapacity(
  nation: Pick<
    Nation,
    | 'id'
    | 'unlockedTechs'
    | 'logisticsInvestmentTier'
    | 'capitalInvestmentTier'
    | 'civilizationLegacies'
    | 'techAdvantages'
    | 'constructionOfficeTier'
  > | null | undefined,
  territories: Record<string, Territory> | Territory[]
): NationConstructionCapacity {
  if (!nation) {
    return { activeCount: 0, maxConcurrent: BASE_CONSTRUCTION_SITES, remainingSlots: BASE_CONSTRUCTION_SITES, isFull: false };
  }

  let effectiveProvs = 0;
  let activeCount = 0;
  if (Array.isArray(territories)) {
    for (let i = 0; i < territories.length; i++) {
      const t = territories[i];
      if (!t || t.ownerId !== nation.id || t.isOccupied || t.rebelHeld) continue;
      effectiveProvs += t.isDenseSubDistrict ? 0.25 : 1;
      if (t.constructionQueue && t.constructionQueue.length > 0) activeCount += t.constructionQueue.length;
    }
  } else {
    for (const tid in territories) {
      const t = territories[tid];
      if (!t || t.ownerId !== nation.id || t.isOccupied || t.rebelHeld) continue;
      effectiveProvs += t.isDenseSubDistrict ? 0.25 : 1;
      if (t.constructionQueue && t.constructionQueue.length > 0) activeCount += t.constructionQueue.length;
    }
  }

  const techs = nation.unlockedTechs || [];
  // Scale bonus: +1 site per 4 provinces, capped +75 — 300+ provinces reach 20 + 75 = 95 base sites before office/tech/investments (max 125).
  const scaleBonus = Math.min(75, Math.floor(effectiveProvs * 0.25));
  let techBonus = 0;
  for (const [techId, bonus] of Object.entries(CONSTRUCTION_CAPACITY_TECH_BONUSES)) {
    if (techs.includes(techId)) {
      techBonus += bonus;
    }
  }
  const invBonus =
    Math.floor(Math.max(0, nation.logisticsInvestmentTier ?? 0) / 2) +
    Math.floor(Math.max(0, nation.capitalInvestmentTier ?? 0) / 3);
  const policySitesBonus =
    computeExtendedLegacyBonuses(nation).bonusConstructionSites +
    computeExtendedTechAdvantageBonuses(nation).bonusConstructionSites;
  const officeMaxTier = getNationInvestmentMaxTier(nation, 'construction');
  const constructionOfficeBonus = Math.max(
    0,
    Math.min(officeMaxTier, Math.floor(nation.constructionOfficeTier ?? 0))
  );

  const maxConcurrent = Math.max(
    BASE_CONSTRUCTION_SITES,
    Math.min(
      MAX_CONSTRUCTION_SITES,
      BASE_CONSTRUCTION_SITES +
        scaleBonus +
        techBonus +
        invBonus +
        policySitesBonus +
        constructionOfficeBonus
    )
  );
  const remainingSlots = Math.max(0, maxConcurrent - activeCount);
  return {
    activeCount,
    maxConcurrent,
    remainingSlots,
    isFull: remainingSlots <= 0,
  };
}

/** Non-capital buildings gain +1 max upgrade level per Capital Development tier (`capitalInvestmentTier`). */
export function getEffectiveBuildingMaxLevel(
  building:
    | BuildingType
    | Pick<BuildingDefinition, 'id' | 'maxLevel' | 'requiresCapital'>,
  nation?: Pick<Nation, 'capitalInvestmentTier'> | null
): number {
  const def =
    typeof building === 'string'
      ? BUILDINGS.find((b) => b.id === building)
      : building;
  const baseMax = def?.maxLevel ?? 5;
  if (def?.requiresCapital) return baseMax;
  const capitalBonus = Math.max(0, Math.floor(nation?.capitalInvestmentTier ?? 0));
  return baseMax + capitalBonus;
}

export interface ProvinceBuildingSlotInfo {
  usedSlots: number;
  maxSlots: number;
  remainingSlots: number;
  occupiedTypes: Set<BuildingType>;
}

/**
 * Computes how many distinct building types a province can support (Şehir Bina Slotu).
 * Upgrading an existing building (e.g. Factory Lv.1 -> Lv.2) does NOT consume an extra slot;
 * only introducing a brand-new building type uses a slot, driving real city specialization.
 */
export function computeProvinceBuildingSlots(
  territory: Pick<
    Territory,
    'baseGdp' | 'population' | 'isCapital' | 'buildings' | 'constructionQueue'
  >,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): ProvinceBuildingSlotInfo {
  const occupiedTypes = new Set<BuildingType>();
  const bld = territory.buildings || ({} as Partial<Record<BuildingType, number>>);
  for (const key of Object.keys(bld) as BuildingType[]) {
    if ((bld[key] || 0) > 0) {
      occupiedTypes.add(key);
    }
  }
  for (const q of territory.constructionQueue || []) {
    if (q?.building) occupiedTypes.add(q.building);
  }

  const gdp = territory.baseGdp || 30;
  const pop = territory.population || 150;
  const techs = nation?.unlockedTechs || [];

  const gdpSlots = (gdp >= 50 ? 1 : 0) + (gdp >= 100 ? 1 : 0) + (gdp >= 160 ? 1 : 0);
  const popSlots = (pop >= 800 ? 1 : 0) + (pop >= 2500 ? 1 : 0);
  const capSlots = territory.isCapital ? 2 : 0;
  const techSlots =
    (techs.includes('adm_2') ? 1 : 0) +
    (techs.includes('eco_4') ? 1 : 0) +
    (techs.includes('adm_6') ? 1 : 0) +
    (techs.includes('eco_8') ? 1 : 0);

  const maxSlots = Math.max(6, Math.min(18, 6 + gdpSlots + popSlots + capSlots + techSlots));
  const usedSlots = occupiedTypes.size;
  return {
    usedSlots,
    maxSlots,
    remainingSlots: Math.max(0, maxSlots - usedSlots),
    occupiedTypes,
  };
}

export function canAddBuildingToProvinceSlot(
  territory: Pick<
    Territory,
    'baseGdp' | 'population' | 'isCapital' | 'buildings' | 'constructionQueue'
  >,
  building: BuildingType,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): { allowed: boolean; slots: ProvinceBuildingSlotInfo } {
  const slots = computeProvinceBuildingSlots(territory, nation);
  if (slots.occupiedTypes.has(building)) {
    return { allowed: true, slots };
  }
  return { allowed: slots.remainingSlots > 0, slots };
}

type BuildingGateFamily = 'ECO' | 'MIL' | 'SCI' | 'ADM';

const BUILDING_GATE_FAMILY: Record<BuildingType, BuildingGateFamily> = {
  factory: 'ECO',
  tradeHub: 'ECO',
  mint: 'ECO',
  granary: 'ECO',
  shipyard: 'ECO',
  roadNetwork: 'ECO',
  powerPlant: 'ECO',
  barracks: 'MIL',
  armyHearth: 'MIL',
  fortress: 'MIL',
  artilleryFoundry: 'MIL',
  supplyDepot: 'MIL',
  school: 'SCI',
  highSchool: 'SCI',
  university: 'SCI',
  observatory: 'SCI',
  courthouse: 'ADM',
  monument: 'ADM',
  nationalMuseum: 'ADM',
  capitalPalace: 'ADM',
  hospital: 'ADM',
  policeStation: 'ADM',
  fusionReactor: 'SCI',
  airDefenseComplex: 'MIL',
  militaryAcademy: 'MIL',
  industrialComplex: 'ECO',
  centralBankBranch: 'ECO',
  researchCenter: 'SCI',
  diplomaticEmbassy: 'ADM',
  weaponsFactory: 'MIL',
  tankFactory: 'MIL',
  oilRefinery: 'ECO',
};

/**
 * Returns the technology ID required to upgrade a building to `targetLevel` (1-indexed),
 * or null if no extra tier technology is needed.
 * - Lv.1 & Lv.2: early game (only the building's base requiredTechId applies)
 * - Lv.3: early-mid tech (tier 3 in the building's branch)
 * - Lv.4: mid-late tech (tier 6 in the building's branch)
 * - Lv.5: late-game tech (tier 9 in the building's branch)
 */
export function getBuildingLevelTechRequirement(
  building: BuildingType,
  targetLevel: number
): string | null {
  if (targetLevel <= 2) return null;
  const fam = BUILDING_GATE_FAMILY[building] || 'ECO';
  const prefix =
    fam === 'ECO' ? 'eco' : fam === 'MIL' ? 'mil' : fam === 'SCI' ? 'sci' : 'adm';
  if (targetLevel === 3) return `${prefix}_3`;
  if (targetLevel === 4) return `${prefix}_6`;
  if (targetLevel >= 5) return `${prefix}_9`;
  return null;
}

/**
 * Computes Hospital (Şifahane / Şehir Hastanesi) attrition & war-exhaustion mitigation
 * for a province or nation.
 */
export function computeHospitalAttritionReduction(
  territory: Pick<Territory, 'buildings'> | null | undefined,
  nationOwnedProvs?: Territory[]
): number {
  const localLvl = Math.max(0, Math.floor(territory?.buildings?.hospital || 0));
  const localReduction = Math.min(0.45, localLvl * 0.11);
  if (!nationOwnedProvs || nationOwnedProvs.length === 0) {
    return localReduction;
  }
  let totalHosp = 0;
  for (const p of nationOwnedProvs) {
    if (p && !p.isOccupied && !p.rebelHeld) {
      totalHosp += Math.max(0, Math.floor(p.buildings?.hospital || 0));
    }
  }
  const avgHosp = totalHosp / Math.max(1, nationOwnedProvs.length);
  const nationalReduction = Math.min(0.25, avgHosp * 0.08);
  return Math.min(0.55, Math.max(localReduction, nationalReduction));
}

export function computeNationHospitalWarExhaustionFactor(
  ownedProvs: Territory[]
): { buildupMult: number; dailyDecayBonus: number; totalHospitalLevels: number } {
  let totalHospitalLevels = 0;
  let validCount = 0;
  for (const t of ownedProvs) {
    if (!t || t.isOccupied || t.rebelHeld) continue;
    validCount += 1;
    totalHospitalLevels += Math.max(0, Math.floor(t.buildings?.hospital || 0));
  }
  if (validCount === 0 || totalHospitalLevels === 0) {
    return { buildupMult: 1, dailyDecayBonus: 0, totalHospitalLevels: 0 };
  }
  const avg = totalHospitalLevels / validCount;
  const buildupMult = Number(Math.max(0.7, 1 - Math.min(0.3, avg * 0.12)).toFixed(3));
  const dailyDecayBonus = Number(Math.min(0.45, avg * 0.16).toFixed(3));
  return { buildupMult, dailyDecayBonus, totalHospitalLevels };
}

export function getEnergyGridDisplayLabel(gameMode: GameModeId = 'STANDARD_2026'): string {
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return 'İmalat & Ocak Gücü';
  }
  if (gameMode === 'SICK_MAN_1876') {
    return 'Buhar & Enerji Gücü';
  }
  return 'Ulusal Enerji Şebekesi';
}
