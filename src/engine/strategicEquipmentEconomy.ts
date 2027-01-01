import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  ResourceBundle,
  Territory,
} from '../types/game';
import { UNIT_RESOURCE_LABELS } from '../data/unitEquipmentCatalog';
import {
  clampMilitaryFactoryShare,
  computeBaselineEquipmentStockpile,
  computeNationIndustrialEquipmentProfile,
} from './industrialEquipmentEngine';
import { computeNationFactoryProduction } from './militaryFactoryEconomy';
import { computeOilCapacityBreakdown } from './oilEconomyAndTrade';
import {
  computeHistoricalMonthlyOilProduction,
  computeHistoricalStartingOilStockpile,
  isOilProvinceActiveInEra,
} from './historicalOilEconomy';

export type StrategicResourceKey = keyof ResourceBundle;

export const RESOURCE_KEYS: ReadonlyArray<StrategicResourceKey> = [
  'gold', 'manpower', 'weapons', 'oil', 'tankParts', 'navalParts',
] as const;

export interface StrategicStockpileProfile {
  /** Weapons (Silah Teçhizatı — synced with nation.equipmentLight) */
  weapons: number;
  maxWeaponsCap: number;
  dailyWeaponsProduction: number;
  monthlyWeaponsProduction: number;
  weaponsFactoryMonthly: number;
  weaponsFactoryDailyBonus: number;
  netDailyWeapons: number;
  /** Oil (Petrol) */
  oil: number;
  maxOilCap: number;
  dailyOilProduction: number;
  monthlyOilProduction: number;
  /** Tank Parts (Tank Parçası) */
  tankParts: number;
  maxTankPartsCap: number;
  dailyTankPartsProduction: number;
  monthlyTankPartsProduction: number;
  /** Naval Parts (Deniz Parçası) */
  navalParts: number;
  maxNavalPartsCap: number;
  dailyNavalPartsProduction: number;
  monthlyNavalPartsProduction: number;
  /** Live counts of built military factories across owned provinces */
  factoryCounts: {
    weaponsFactory: number;
    tankFactory: number;
    shipyard: number;
    oilRefinery: number;
  };
  /** Counts of relevant domestic resource provinces & buildings */
  oilProvinceCount: number;
  steelProvinceCount: number;
  timberProvinceCount: number;
  coastalProvinceCount: number;
  shipyardLevels: number;
  tradePartnerCount: number;
}

export interface ResourceValidationResult {
  ok: boolean;
  missing: Partial<Record<StrategicResourceKey, number>>;
  missingLabels: string[];
  errorMessage?: string;
}

export interface AtomicDeductionResult {
  ok: boolean;
  nextNation?: Nation;
  deducted: ResourceBundle;
  missing: Partial<Record<StrategicResourceKey, number>>;
  missingLabels: string[];
  errorMessage?: string;
}

function safeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.round(value));
}

export function createEmptyResourceBundle(): ResourceBundle {
  return { gold: 0, manpower: 0, weapons: 0, oil: 0, tankParts: 0, navalParts: 0 };
}

export function normalizeResourceBundle(raw?: Partial<ResourceBundle> | null): ResourceBundle {
  return {
    gold: safeNonNegativeInt(raw?.gold, 0),
    manpower: safeNonNegativeInt(raw?.manpower, 0),
    weapons: safeNonNegativeInt(raw?.weapons, 0),
    oil: safeNonNegativeInt(raw?.oil, 0),
    tankParts: safeNonNegativeInt(raw?.tankParts, 0),
    navalParts: safeNonNegativeInt(raw?.navalParts, 0),
  };
}

function getEraEconomyScale(gameMode?: GameModeId | string) {
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') {
    return { oilBase: 25, tankPartsBase: 20, navalPartsBase: 45 };
  }
  if (gameMode === 'VICTORIA_1836' || gameMode === 'SICK_MAN_1876' || gameMode === 'GREAT_WAR_1914') {
    return { oilBase: 55, tankPartsBase: 45, navalPartsBase: 65 };
  }
  if (gameMode === 'WW2_1934' || gameMode === 'WW2_1939') {
    return { oilBase: 90, tankPartsBase: 75, navalPartsBase: 80 };
  }
  return { oilBase: 120, tankPartsBase: 100, navalPartsBase: 95 };
}

/**
 * Computes healthy Turn 0 / legacy-save baseline strategic stockpiles so countries
 * never start artificially deadlocked on oil, tank parts, or naval parts.
 */
export function computeBaselineStrategicStockpiles(params: {
  effectiveProvs: number;
  oilProvinceCount: number;
  steelProvinceCount: number;
  shipyardLevels: number;
  coastalProvinceCount: number;
  industrialCapacity: number;
  gameMode?: GameModeId | string;
}): { oil: number; tankParts: number; navalParts: number } {
  const era = getEraEconomyScale(params.gameMode);
  const provScale = Math.max(1, params.effectiveProvs);
  const oil = Math.round(
    era.oilBase +
      params.oilProvinceCount * 45 +
      params.industrialCapacity * 5.5 +
      provScale * 4
  );
  const tankParts = Math.round(
    era.tankPartsBase +
      params.steelProvinceCount * 28 +
      params.industrialCapacity * 6.5 +
      provScale * 3.5
  );
  const navalParts = Math.round(
    era.navalPartsBase +
      params.shipyardLevels * 40 +
      params.coastalProvinceCount * 16 +
      params.industrialCapacity * 4.2
  );
  return { oil, tankParts, navalParts };
}

/**
 * Computes daily strategic equipment & fuel production tied directly into the country's
 * existing provinces, resources, buildings, trade agreements, and militaryFactoryShare.
 * Requires zero extra factory micromanagement UI.
 */
export function computeNationStrategicStockpileProfile(params: {
  nation: Pick<
    Nation,
    | 'id'
    | 'unlockedTechs'
    | 'economyInvestmentTier'
    | 'militaryAcademyTier'
    | 'militaryFactoryShare'
    | 'equipmentLight'
    | 'equipmentHeavy'
    | 'oilStockpile'
    | 'tankPartsStockpile'
    | 'navalPartsStockpile'
    | 'equipmentDoctrine'
    | 'completedFocusIds'
  > | null | undefined;
  territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  energyProductionMult?: number;
  gameMode?: GameModeId | string;
}): StrategicStockpileProfile {
  const {
    nation,
    territories,
    relations,
    wars,
    energyProductionMult = 1.0,
    gameMode = 'STANDARD_2026',
  } = params;

  if (!nation) {
    return {
      weapons: 0, maxWeaponsCap: 500, dailyWeaponsProduction: 0, monthlyWeaponsProduction: 0,
      weaponsFactoryMonthly: 0, weaponsFactoryDailyBonus: 0, netDailyWeapons: 0,
      oil: 0, maxOilCap: 400, dailyOilProduction: 0, monthlyOilProduction: 0,
      tankParts: 0, maxTankPartsCap: 400, dailyTankPartsProduction: 0, monthlyTankPartsProduction: 0,
      navalParts: 0, maxNavalPartsCap: 400, dailyNavalPartsProduction: 0, monthlyNavalPartsProduction: 0,
      factoryCounts: { weaponsFactory: 0, tankFactory: 0, shipyard: 0, oilRefinery: 0 },
      oilProvinceCount: 0, steelProvinceCount: 0, timberProvinceCount: 0,
      coastalProvinceCount: 0, shipyardLevels: 0, tradePartnerCount: 0,
    };
  }

  const equipProfile = computeNationIndustrialEquipmentProfile({
    nation,
    territories,
    wars,
    energyProductionMult,
    gameMode: gameMode as GameModeId,
  });

  let effectiveProvs = 0;
  let oilProvinceCount = 0;
  let steelProvinceCount = 0;
  let timberProvinceCount = 0;
  let coastalProvinceCount = 0;
  let shipyardLevels = 0;
  let powerPlantLevels = 0;
  let totalTroops = 0;
  let heavyTroops = 0;

  const visit = (t: Territory | undefined) => {
    if (!t || t.ownerId !== nation.id) return;
    totalTroops += t.garrison || 0;
    if (t.units) {
      heavyTroops += (t.units.armor || 0) + (t.units.airDrone || 0);
    }
    if (t.isOccupied || t.rebelHeld) return;
    const weight = t.isDenseSubDistrict ? 0.3 : 1;
    effectiveProvs += weight;
    if (isOilProvinceActiveInEra(t, gameMode)) {
      oilProvinceCount += weight;
    } else if (t.resource === 'DEMIR_CELIK' || t.resource === 'BAKIR') {
      steelProvinceCount += weight;
    } else if (t.resource === 'KERESTE') {
      timberProvinceCount += weight;
    }
    if (t.isCoastal) coastalProvinceCount += 1;
    if (t.buildings) {
      shipyardLevels += safeNonNegativeInt(t.buildings.shipyard, 0);
      powerPlantLevels += safeNonNegativeInt(t.buildings.powerPlant, 0);
    }
  };

  if (Array.isArray(territories)) {
    for (let i = 0; i < territories.length; i++) visit(territories[i]);
  } else {
    for (const tid in territories) visit(territories[tid]);
  }

  let tradePartnerCount = 0;
  if (relations) {
    for (const rel of Object.values(relations)) {
      if (
        rel &&
        rel.hasTradeAgreement &&
        !rel.hasEmbargo &&
        (rel.nationA === nation.id || rel.nationB === nation.id)
      ) {
        tradePartnerCount += 1;
      }
    }
  }

  const techs = nation.unlockedTechs || [];
  let techProdMult = 1.0;
  if (techs.includes('eco_2')) techProdMult += 0.12;
  if (techs.includes('eco_5')) techProdMult += 0.16;
  if (techs.includes('mil_4')) techProdMult += 0.1;
  if (techs.includes('mil_8')) techProdMult += 0.15;

  const factoryProd = computeNationFactoryProduction(nation.id, territories);
  const safeEnergyMult = Math.max(0.55, Math.min(1.15, energyProductionMult));
  void powerPlantLevels;
  void clampMilitaryFactoryShare;

  // Built factories are the PRIMARY source of monthly output (Lv.1 +10, Lv.2 +20, Lv.3 +35/ay).
  // A tiny base/resource trickle keeps countries from ever hard-deadlocking if they lose a factory.
  const monthlyWeaponsProduction = Math.max(
    0,
    Math.round(
      factoryProd.weaponsMonthly +
        2 +
        Math.min(12, Math.round(equipProfile.factoryLevels * 0.8 + steelProvinceCount * 1.2))
    )
  );
  const weaponsFactoryDailyBonus = Number((factoryProd.weaponsMonthly / 30).toFixed(4));

  const monthlyOilProduction = computeHistoricalMonthlyOilProduction({
    nationId: nation.id, territories, gameMode, energyProductionMult: safeEnergyMult,
  }).oilMonthly;
  const dailyOilProduction = Number((monthlyOilProduction / 30).toFixed(4));

  const monthlyTankPartsProduction = Math.max(
    1,
    Math.round(
      (factoryProd.tankPartsMonthly +
        2 +
        steelProvinceCount * 2 +
        Math.min(8, Math.round(equipProfile.artilleryFoundryLevels * 1.5))) *
        Math.min(1.35, techProdMult) *
        safeEnergyMult
    )
  );
  const dailyTankPartsProduction = Number((monthlyTankPartsProduction / 30).toFixed(4));

  const navalTechMult =
    (techs.includes('mil_3b') ? 1.1 : 1.0) *
    (techs.includes('mil_7b') ? 1.12 : 1.0);
  const monthlyNavalPartsProduction = Math.max(
    coastalProvinceCount > 0 ? 1 : 0,
    Math.round(
      (factoryProd.navalPartsMonthly +
        (coastalProvinceCount > 0 ? 1 : 0) +
        Math.min(6, Math.round(timberProvinceCount * 0.8))) *
        navalTechMult *
        safeEnergyMult
    )
  );
  const dailyNavalPartsProduction = Number((monthlyNavalPartsProduction / 30).toFixed(4));

  const baselineLegacy = computeBaselineEquipmentStockpile(
    totalTroops, heavyTroops, equipProfile.totalIndustrialCapacity
  );
  const baselineStrat = computeBaselineStrategicStockpiles({
    effectiveProvs, oilProvinceCount, steelProvinceCount, shipyardLevels,
    coastalProvinceCount, industrialCapacity: equipProfile.totalIndustrialCapacity, gameMode,
  });

  const maxOilCap = computeOilCapacityBreakdown({ nation, territories, gameMode }).maxOilCapacity;
  const maxTankPartsCap = Math.round(
    Math.max(700, 380 + factoryProd.tankPartsMonthly * 12 + steelProvinceCount * 150 + equipProfile.totalIndustrialCapacity * 32)
  );
  const maxNavalPartsCap = Math.round(
    Math.max(700, 360 + factoryProd.navalPartsMonthly * 12 + shipyardLevels * 180 + coastalProvinceCount * 80)
  );
  const maxWeaponsCap = Math.max(equipProfile.maxLightCap, 800 + factoryProd.weaponsMonthly * 14);

  const ownedListForOil = (Array.isArray(territories) ? territories : Object.values(territories))
    .filter((t) => t && t.ownerId === nation.id && !t.isOccupied && !t.rebelHeld);
  const weapons = safeNonNegativeInt(nation.equipmentLight, baselineLegacy.light);
  const seededOil = computeHistoricalStartingOilStockpile({
    nation, ownedProvinces: ownedListForOil, maxOilCapacity: maxOilCap, gameMode,
  });
  const oil = Math.min(maxOilCap, safeNonNegativeInt(nation.oilStockpile, seededOil));
  const tankParts = Math.min(maxTankPartsCap, safeNonNegativeInt(nation.tankPartsStockpile, baselineStrat.tankParts));
  const navalParts = Math.min(maxNavalPartsCap, safeNonNegativeInt(nation.navalPartsStockpile, baselineStrat.navalParts));

  return {
    weapons: Math.min(maxWeaponsCap, weapons),
    maxWeaponsCap,
    dailyWeaponsProduction: Number((equipProfile.dailyLightProduction + weaponsFactoryDailyBonus).toFixed(2)),
    monthlyWeaponsProduction,
    weaponsFactoryMonthly: factoryProd.weaponsMonthly,
    weaponsFactoryDailyBonus,
    netDailyWeapons: Number((equipProfile.netDailyLight + weaponsFactoryDailyBonus).toFixed(2)),
    oil,
    maxOilCap,
    dailyOilProduction,
    monthlyOilProduction,
    tankParts,
    maxTankPartsCap,
    dailyTankPartsProduction,
    monthlyTankPartsProduction,
    navalParts,
    maxNavalPartsCap,
    dailyNavalPartsProduction,
    monthlyNavalPartsProduction,
    factoryCounts: factoryProd.factoryCounts,
    oilProvinceCount,
    steelProvinceCount,
    timberProvinceCount,
    coastalProvinceCount,
    shipyardLevels,
    tradePartnerCount,
  };
}

/**
 * Returns a clean, non-negative, NaN-free snapshot of all 6 recruitable resources.
 */
export function getNationResourceSnapshot(params: {
  nation: Nation;
  territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId | string;
}): ResourceBundle {
  // tradePartnerCount (relations) only affects dailyOilProduction, never current balances or caps
  const profile = computeNationStrategicStockpileProfile({
    nation: params.nation,
    territories: params.territories,
    wars: params.wars,
    gameMode: params.gameMode,
  });
  return {
    gold: safeNonNegativeInt(params.nation.treasury, 0),
    manpower: safeNonNegativeInt(params.nation.manpower, 0),
    weapons: safeNonNegativeInt(profile.weapons, 0),
    oil: safeNonNegativeInt(profile.oil, 0),
    tankParts: safeNonNegativeInt(profile.tankParts, 0),
    navalParts: safeNonNegativeInt(profile.navalParts, 0),
  };
}

/**
 * Strictly validates that available resources cover every required component of cost.
 * Never mutates state and never allows NaN or negative values.
 */
export function validateAtomicResourceCost(
  available: Partial<ResourceBundle>,
  cost: Partial<ResourceBundle>
): ResourceValidationResult {
  const avail = normalizeResourceBundle(available);
  const req = normalizeResourceBundle(cost);
  const missing: Partial<Record<StrategicResourceKey, number>> = {};
  const missingLabels: string[] = [];

  for (const key of RESOURCE_KEYS) {
    const need = req[key];
    if (need <= 0) continue;
    if (avail[key] < need) {
      const deficit = need - avail[key];
      missing[key] = deficit;
      missingLabels.push(
        `${UNIT_RESOURCE_LABELS[key]} (${deficit.toLocaleString('tr-TR')} eksik)`
      );
    }
  }

  if (missingLabels.length > 0) {
    return {
      ok: false,
      missing,
      missingLabels,
      errorMessage: `Yetersiz kaynak: ${missingLabels.join(', ')}.`,
    };
  }
  return { ok: true, missing: {}, missingLabels: [] };
}

/**
 * Atomically validates and deducts a full ResourceBundle from a nation.
 * If ANY resource is insufficient, returns ok: false with ZERO state changes.
 */
export function deductResourcesAtomic(params: {
  nation: Nation;
  cost: Partial<ResourceBundle>;
  territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId | string;
  precomputedAvailable?: ResourceBundle;
}): AtomicDeductionResult {
  const req = normalizeResourceBundle(params.cost);
  const available =
    params.precomputedAvailable ??
    getNationResourceSnapshot({
      nation: params.nation,
      territories: params.territories,
      relations: params.relations,
      wars: params.wars,
      gameMode: params.gameMode,
    });

  const validation = validateAtomicResourceCost(available, req);
  if (!validation.ok) {
    return {
      ok: false,
      deducted: createEmptyResourceBundle(),
      missing: validation.missing,
      missingLabels: validation.missingLabels,
      errorMessage: validation.errorMessage,
    };
  }

  const nextNation: Nation = {
    ...params.nation,
    treasury: Math.max(0, available.gold - req.gold),
    manpower: Math.max(0, available.manpower - req.manpower),
    equipmentLight: Math.max(0, available.weapons - req.weapons),
    oilStockpile: Math.max(0, available.oil - req.oil),
    tankPartsStockpile: Math.max(0, available.tankParts - req.tankParts),
    navalPartsStockpile: Math.max(0, available.navalParts - req.navalParts),
  };

  return {
    ok: true,
    nextNation,
    deducted: req,
    missing: {},
    missingLabels: [],
  };
}

/**
 * Computes safe proportional refund when canceling a queued unit or ship order.
 * - 0 progress -> 100% refund
 * - Partial progress -> proportional unspent share (min 25% salvage before completion)
 * - Finished (>= 1) -> 0% refund
 */
export function computeProportionalRefund(
  paid: Partial<ResourceBundle> | undefined,
  progressDays: number,
  totalDays: number
): ResourceBundle {
  const cleanPaid = normalizeResourceBundle(paid);
  const safeTotal = Number.isFinite(totalDays) && totalDays > 0 ? totalDays : 1;
  const safeProgress = Number.isFinite(progressDays) ? Math.max(0, progressDays) : 0;
  const ratio = safeProgress / safeTotal;

  if (ratio >= 1) return createEmptyResourceBundle();
  const refundFactor =
    ratio <= 0 ? 1.0 : Math.max(0.25, Math.min(1.0, 1 - ratio * 0.75));

  return {
    gold: Math.max(0, Math.round(cleanPaid.gold * refundFactor)),
    manpower: Math.max(0, Math.round(cleanPaid.manpower * refundFactor)),
    weapons: Math.max(0, Math.round(cleanPaid.weapons * refundFactor)),
    oil: Math.max(0, Math.round(cleanPaid.oil * refundFactor)),
    tankParts: Math.max(0, Math.round(cleanPaid.tankParts * refundFactor)),
    navalParts: Math.max(0, Math.round(cleanPaid.navalParts * refundFactor)),
  };
}

/**
 * Safely adds refunded resources back to a nation, respecting stockpile caps and preventing NaN/negatives.
 */
export function applyResourceRefund(params: {
  nation: Nation;
  refund: Partial<ResourceBundle>;
  territories: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId | string;
}): Nation {
  const cleanRefund = normalizeResourceBundle(params.refund);
  const profile = computeNationStrategicStockpileProfile(params);

  return {
    ...params.nation,
    treasury: Math.max(0, safeNonNegativeInt(params.nation.treasury, 0) + cleanRefund.gold),
    manpower: Math.max(0, safeNonNegativeInt(params.nation.manpower, 0) + cleanRefund.manpower),
    equipmentLight: Math.min(
      profile.maxWeaponsCap,
      Math.max(0, profile.weapons + cleanRefund.weapons)
    ),
    oilStockpile: Math.min(
      profile.maxOilCap,
      Math.max(0, profile.oil + cleanRefund.oil)
    ),
    tankPartsStockpile: Math.min(
      profile.maxTankPartsCap,
      Math.max(0, profile.tankParts + cleanRefund.tankParts)
    ),
    navalPartsStockpile: Math.min(
      profile.maxNavalPartsCap,
      Math.max(0, profile.navalParts + cleanRefund.navalParts)
    ),
  };
}

/**
 * Advances one daily strategic stockpile accumulation cycle (Oil, Tank Parts, Naval Parts).
 * Weapons (`equipmentLight`) continues to be advanced by `advanceNationDailyEquipment`.
 */
export function advanceNationDailyStrategicStockpiles(params: {
  nation: Nation;
  ownedTerritories: Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  energyProductionMult?: number;
  gameMode?: GameModeId | string;
}): {
  oilStockpile: number;
  tankPartsStockpile: number;
  navalPartsStockpile: number;
  weaponsFactoryDailyBonus: number;
  maxWeaponsCap: number;
  changed: boolean;
} {
  const profile = computeNationStrategicStockpileProfile({
    nation: params.nation,
    territories: params.ownedTerritories,
    relations: params.relations,
    wars: params.wars,
    energyProductionMult: params.energyProductionMult,
    gameMode: params.gameMode,
  });

  // Use 2-decimal precision so monthly/30 increments never vanish under daily integer rounding.
  const baseOil =
    typeof params.nation.oilStockpile === 'number' && Number.isFinite(params.nation.oilStockpile)
      ? Math.max(0, params.nation.oilStockpile)
      : profile.oil;
  const baseTank =
    typeof params.nation.tankPartsStockpile === 'number' &&
    Number.isFinite(params.nation.tankPartsStockpile)
      ? Math.max(0, params.nation.tankPartsStockpile)
      : profile.tankParts;
  const baseNaval =
    typeof params.nation.navalPartsStockpile === 'number' &&
    Number.isFinite(params.nation.navalPartsStockpile)
      ? Math.max(0, params.nation.navalPartsStockpile)
      : profile.navalParts;

  const nextOil = Math.min(
    profile.maxOilCap,
    Math.max(0, Number((baseOil + profile.dailyOilProduction).toFixed(4)))
  );
  const nextTankParts = Math.min(
    profile.maxTankPartsCap,
    Math.max(0, Number((baseTank + profile.dailyTankPartsProduction).toFixed(4)))
  );
  const nextNavalParts = Math.min(
    profile.maxNavalPartsCap,
    Math.max(0, Number((baseNaval + profile.dailyNavalPartsProduction).toFixed(4)))
  );

  const changed =
    nextOil !== params.nation.oilStockpile ||
    nextTankParts !== params.nation.tankPartsStockpile ||
    nextNavalParts !== params.nation.navalPartsStockpile ||
    profile.weaponsFactoryDailyBonus > 0;

  return {
    oilStockpile: nextOil,
    tankPartsStockpile: nextTankParts,
    navalPartsStockpile: nextNavalParts,
    weaponsFactoryDailyBonus: profile.weaponsFactoryDailyBonus,
    maxWeaponsCap: profile.maxWeaponsCap,
    changed,
  };
}
