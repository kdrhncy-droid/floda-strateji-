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

/**
 * Energy consumption per building level for industrial, scientific, and advanced facilities.
 * Basic civic/military foundations consume 0 energy so early gameplay never deadlocks.
 */
export const BUILDING_ENERGY_CONSUMPTION_PER_LEVEL: Record<BuildingType, number> = {
  factory: 2.5,
  artilleryFoundry: 2.5,
  shipyard: 2.0,
  tradeHub: 1.5,
  mint: 1.5,
  university: 2.0,
  observatory: 2.0,
  highSchool: 1.0,
  capitalPalace: 2.0,
  hospital: 1.0,
  policeStation: 1.0,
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
  airDefenseComplex: 1.5,
  militaryAcademy: 1.5,
  industrialComplex: 4.0,
  centralBankBranch: 1.5,
  researchCenter: 3.0,
  diplomaticEmbassy: 1.0,
};

const ENERGY_CONSUMING_BUILDINGS: readonly [BuildingType, number][] = (
  Object.entries(BUILDING_ENERGY_CONSUMPTION_PER_LEVEL) as [BuildingType, number][]
).filter(([, rate]) => rate > 0);

/**
 * Resource efficiency multipliers when a Power Plant is constructed in an energy-rich province.
 * Owning and developing Petrol, Doğalgaz, Kömür, or Nadir Toprak provinces yields far stronger grid output.
 */
export const POWER_PLANT_RESOURCE_MULT: Partial<Record<ResourceType, number>> = {
  PETROL: 1.5,
  DOGALGAZ: 1.45,
  KOMUR: 1.35,
  NADIR_TOPRAK: 1.25,
};

/** Passive raw fuel energy contribution per owned, non-occupied energy province. */
export const PASSIVE_FUEL_PROVINCE_ENERGY: Partial<Record<ResourceType, number>> = {
  PETROL: 3.5,
  DOGALGAZ: 3.0,
  KOMUR: 2.0,
};

export interface NationEnergyTechProfile {
  techMultiplier: number;
  tierLabel: string;
  tierLabel1440: string;
  nextMilestoneTechId: string | null;
}

/**
 * Computes technology-driven Power Plant efficiency multiplier and era-appropriate grid tier label.
 * Progresses from basic thermal/water power → hydro/industrial grid → nuclear/advanced grid.
 */
export function computeEnergyTechProfile(
  nation: Pick<Nation, 'unlockedTechs'> | null | undefined
): NationEnergyTechProfile {
  const techs = nation?.unlockedTechs || [];
  let mult = 1.0;
  if (techs.includes('eco_2')) mult += 0.15;
  if (techs.includes('sci_3')) mult += 0.15;
  if (techs.includes('eco_5')) mult += 0.2;
  if (techs.includes('sci_6')) mult += 0.25;
  if (techs.includes('eco_9')) mult += 0.3;
  if (techs.includes('sci_9')) mult += 0.35;

  const isNuclear = techs.includes('sci_9') || techs.includes('eco_9');
  const isAdvanced = techs.includes('sci_6') || techs.includes('eco_5');
  const isImproved = techs.includes('sci_3') || techs.includes('eco_2');

  const tierLabel = isNuclear
    ? 'Nükleer & İleri Şebeke'
    : isAdvanced
    ? 'Baraj & Yüksek Gerilim Şebekesi'
    : isImproved
    ? 'Sanayi & Termik Şebeke'
    : 'Temel Enerji Şebekesi';

  const tierLabel1440 = isNuclear
    ? 'İmparatorluk İmalat Şebekesi'
    : isAdvanced
    ? 'Büyük Su Çarkı & Döküm Sistemi'
    : isImproved
    ? 'Gelişmiş Değirmen & Ocaklar'
    : 'Temel Değirmen & Ocak Gücü';

  const milestones = ['eco_2', 'sci_3', 'eco_5', 'sci_6', 'eco_9', 'sci_9'];
  const nextMilestoneTechId = milestones.find((id) => !techs.includes(id)) ?? null;

  return {
    techMultiplier: Number(mult.toFixed(2)),
    tierLabel,
    tierLabel1440,
    nextMilestoneTechId,
  };
}

export const POWER_PLANT_BASE_ENERGY_PER_LEVEL = 12;
export const FUSION_REACTOR_BASE_ENERGY_PER_LEVEL = 26;

export const FUSION_REACTOR_RESOURCE_MULT: Partial<Record<ResourceType, number>> = {
  YARI_ILETKEN: 1.2,
  NADIR_TOPRAK: 1.2,
  PETROL: 1.15,
  DOGALGAZ: 1.15,
};

export function computePowerPlantLevelOutput(
  territory: Pick<Territory, 'resource'>,
  nation: Pick<Nation, 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'> | null | undefined
): number {
  const techMult = computeEnergyTechProfile(nation).techMultiplier;
  const resMult = POWER_PLANT_RESOURCE_MULT[territory.resource] ?? 1.0;
  const legMult = computeExtendedLegacyBonuses(nation).energyOutputMult;
  const advMult = computeExtendedTechAdvantageBonuses(nation).energyOutputMult;
  return Number(
    (POWER_PLANT_BASE_ENERGY_PER_LEVEL * techMult * resMult * legMult * advMult).toFixed(1)
  );
}

export function computeFusionReactorLevelOutput(
  territory: Pick<Territory, 'resource'>,
  nation: Pick<Nation, 'unlockedTechs' | 'civilizationLegacies' | 'techAdvantages'> | null | undefined
): number {
  const techMult = computeEnergyTechProfile(nation).techMultiplier;
  const resMult = FUSION_REACTOR_RESOURCE_MULT[territory.resource] ?? 1.0;
  const legMult = computeExtendedLegacyBonuses(nation).energyOutputMult;
  const advMult = computeExtendedTechAdvantageBonuses(nation).energyOutputMult;
  return Number(
    (FUSION_REACTOR_BASE_ENERGY_PER_LEVEL * techMult * resMult * legMult * advMult).toFixed(1)
  );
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
  /** Multiplier applied to production income (1.0 when sufficient, down to 0.58 in severe blackout). */
  productionMultiplier: number;
  /** Multiplier applied to daily research when energy grid is overloaded (1.0 down to 0.70). */
  researchMultiplier: number;
  powerPlantLevels: number;
  fusionReactorLevels: number;
  techProfile: NationEnergyTechProfile;
}

/**
 * Computes a nation's National Energy Grid balance (produced vs consumed energy).
 * Starting nations always have enough base domestic energy so Turn 0 never begins in blackout;
 * expanding factories, shipyards, universities, hospitals, and foundries requires building Power Plants
 * and researching energy technologies.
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
  territories: Record<string, Territory> | Territory[]
): NationEnergyProfile {
  const techProfile = computeEnergyTechProfile(nation);
  if (!nation) {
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
      techProfile,
    };
  }

  const list = Array.isArray(territories)
    ? territories
    : Object.values(territories);

  const energyPolicyMult =
    computeExtendedLegacyBonuses(nation).energyOutputMult *
    computeExtendedTechAdvantageBonuses(nation).energyOutputMult;

  let effectiveProvs = 0;
  let powerPlantLevels = 0;
  let powerPlantEnergy = 0;
  let fusionReactorLevels = 0;
  let fusionReactorEnergy = 0;
  let fuelProvinceEnergy = 0;
  let totalConsumed = 0;

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t || t.ownerId !== nation.id || t.isOccupied || t.rebelHeld) continue;
    effectiveProvs += t.isDenseSubDistrict ? 0.35 : 1;

    const passiveFuel = PASSIVE_FUEL_PROVINCE_ENERGY[t.resource] ?? 0;
    fuelProvinceEnergy += passiveFuel;

    const bld = t.buildings;
    if (!bld) continue;

    const ppLvl = Math.max(0, Math.floor(bld.powerPlant || 0));
    if (ppLvl > 0) {
      powerPlantLevels += ppLvl;
      const resMult = POWER_PLANT_RESOURCE_MULT[t.resource] ?? 1.0;
      powerPlantEnergy +=
        ppLvl * POWER_PLANT_BASE_ENERGY_PER_LEVEL * techProfile.techMultiplier * resMult * energyPolicyMult;
    }

    const frLvl = Math.max(0, Math.floor(bld.fusionReactor || 0));
    if (frLvl > 0) {
      fusionReactorLevels += frLvl;
      const resMult = FUSION_REACTOR_RESOURCE_MULT[t.resource] ?? 1.0;
      fusionReactorEnergy +=
        frLvl * FUSION_REACTOR_BASE_ENERGY_PER_LEVEL * techProfile.techMultiplier * resMult * energyPolicyMult;
    }

    for (let j = 0; j < ENERGY_CONSUMING_BUILDINGS.length; j++) {
      const [key, rate] = ENERGY_CONSUMING_BUILDINGS[j];
      const lvl = Math.max(0, Math.floor(bld[key] || 0));
      if (lvl > 0) totalConsumed += lvl * rate;
    }
  }

  // Baseline civic grid keeps Turn-0 starting worlds out of artificial blackout;
  // industrial expansion quickly requires dedicated Power Plants & energy techs.
  const baseEnergy = Number(((18 + effectiveProvs * 3.0) * energyPolicyMult).toFixed(1));
  const investmentEnergy = Number(
    (
      Math.max(0, Math.floor(nation.economyInvestmentTier ?? 0)) * 3 +
      Math.max(0, Math.floor(nation.logisticsInvestmentTier ?? 0)) * 2.5
    ).toFixed(1)
  );
  const roundedPlantEnergy = Number(powerPlantEnergy.toFixed(1));
  const roundedFusionEnergy = Number(fusionReactorEnergy.toFixed(1));
  const roundedFuelEnergy = Number(fuelProvinceEnergy.toFixed(1));
  const totalProduced = Number(
    (
      baseEnergy +
      roundedPlantEnergy +
      roundedFusionEnergy +
      roundedFuelEnergy +
      investmentEnergy
    ).toFixed(1)
  );
  const roundedConsumed = Number(totalConsumed.toFixed(1));
  const balance = Number((totalProduced - roundedConsumed).toFixed(1));
  const utilizationRatio =
    totalProduced > 0 ? Number((roundedConsumed / totalProduced).toFixed(3)) : 0;

  const hasDeficit = roundedConsumed > totalProduced && roundedConsumed > 0;
  const deficitRatio = hasDeficit
    ? Math.min(1, (roundedConsumed - totalProduced) / Math.max(1, roundedConsumed))
    : 0;
  const productionMultiplier = hasDeficit
    ? Number(Math.max(0.58, 1 - deficitRatio * 0.65).toFixed(3))
    : 1;
  const researchMultiplier = hasDeficit
    ? Number(Math.max(0.7, 1 - deficitRatio * 0.45).toFixed(3))
    : 1;

  return {
    baseEnergy,
    powerPlantEnergy: roundedPlantEnergy,
    fusionReactorEnergy: roundedFusionEnergy,
    fuelProvinceEnergy: roundedFuelEnergy,
    investmentEnergy,
    totalProduced,
    totalConsumed: roundedConsumed,
    balance,
    utilizationRatio,
    deficitRatio: Number(deficitRatio.toFixed(3)),
    hasDeficit,
    productionMultiplier,
    researchMultiplier,
    powerPlantLevels,
    fusionReactorLevels,
    techProfile,
  };
}

export interface NationConstructionCapacity {
  activeCount: number;
  maxConcurrent: number;
  remainingSlots: number;
  isFull: boolean;
}

export const CONSTRUCTION_CAPACITY_TECH_BONUSES: Record<string, number> = {
  eco_2: 1,
  adm_2: 1,
  adm_3b: 1,
  eco_5: 1,
  adm_5: 1,
  eco_8: 2,
  adm_8: 2,
  eco_11b: 1,
};

/**
 * Computes a nation's National Concurrent Construction Site Cap (Şantiye Limiti).
 * Shared identically by BOTH human players and AI so construction speed is fair and early-game
 * 80-province spam is replaced by strategic prioritization.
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
    return { activeCount: 0, maxConcurrent: 5, remainingSlots: 5, isFull: false };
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
  const scaleBonus = Math.min(7, Math.floor(effectiveProvs / 5));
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
    5,
    Math.min(50, 5 + scaleBonus + techBonus + invBonus + policySitesBonus + constructionOfficeBonus)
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

  const maxSlots = Math.max(5, Math.min(15, 5 + gdpSlots + popSlots + capSlots + techSlots));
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
