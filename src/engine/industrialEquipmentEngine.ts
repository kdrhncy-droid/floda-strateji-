import type {
  ActiveWar,
  GameModeId,
  Nation,
  Territory,
  UnitComposition,
  UnitType,
} from '../types/game';
import { computeNationFocusModifiers } from './nationalFocusEngine';

export const DEFAULT_MILITARY_FACTORY_SHARE = 35;

export type EquipmentReadinessStatus = 'SURPLUS' | 'ADEQUATE' | 'LOW' | 'CRITICAL';

export interface EquipmentLabels {
  lightLabel: string;
  heavyLabel: string;
  lightShort: string;
  heavyShort: string;
  civilianLabel: string;
  militaryLabel: string;
}

export interface NationIndustrialEquipmentProfile {
  /** 0..100 integer share allocated to Military Industry */
  militaryFactoryShare: number;
  /** 0..100 integer share allocated to Civilian Industry (100 - militaryFactoryShare) */
  civilianFactoryShare: number;
  /** Total equivalent industrial capacity units */
  totalIndustrialCapacity: number;
  /** Effective civilian industrial units */
  civilianCapacity: number;
  /** Effective military industrial units */
  militaryCapacity: number;
  /** Owned factory levels contributing to industry */
  factoryLevels: number;
  /** Owned industrial complex levels contributing to industry */
  industrialComplexLevels: number;
  /** Owned artillery foundry / armory levels giving dedicated military output */
  artilleryFoundryLevels: number;
  /** Construction queue daily progress multiplier from civilian industry (0.78x..1.22x) */
  constructionSpeedMult: number;
  /** Civilian production income multiplier (0.88x..1.10x) */
  civilianIncomeMult: number;
  /** Daily gross Light Equipment produced */
  dailyLightProduction: number;
  /** Daily gross Heavy Equipment produced */
  dailyHeavyProduction: number;
  /** Daily Light Equipment consumed by active army maintenance/war wear */
  dailyLightUpkeep: number;
  /** Daily Heavy Equipment consumed by armor/artillery/air wear */
  dailyHeavyUpkeep: number;
  /** Daily net Light Equipment change */
  netDailyLight: number;
  /** Daily net Heavy Equipment change */
  netDailyHeavy: number;
  /** Current Light Equipment stockpile */
  currentLight: number;
  /** Current Heavy Equipment stockpile */
  currentHeavy: number;
  /** Stockpile ceiling for Light Equipment */
  maxLightCap: number;
  /** Stockpile ceiling for Heavy Equipment */
  maxHeavyCap: number;
  /** Target Light Equipment reserve for active army */
  targetLightReserve: number;
  /** Target Heavy Equipment reserve for active army */
  targetHeavyReserve: number;
  /** Overall equipment readiness percentage (0..125) */
  readinessPct: number;
  /** Readiness status tier */
  status: EquipmentReadinessStatus;
  /** Combat power multiplier applied in land battles (0.76x..1.06x) */
  combatMultiplier: number;
  /** Whether nation is currently at war */
  isAtWar: boolean;
}

export interface EquipmentCost {
  light: number;
  heavy: number;
}

export function getEquipmentLabelsForMode(
  gameMode: GameModeId = 'STANDARD_2026'
): EquipmentLabels {
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return {
      lightLabel: 'Tüfek & Zırh Teçhizatı',
      heavyLabel: 'Topçu & Kuşatma Teçhizatı',
      lightShort: 'Tüfek',
      heavyShort: 'Topçu',
      civilianLabel: 'Sivil İmalat',
      militaryLabel: 'Cebehane & Tophane',
    };
  }
  if (gameMode === 'SICK_MAN_1876') {
    return {
      lightLabel: 'Piyade Tüfeği & Mühimmat',
      heavyLabel: 'Sahra Topu & Ağır Silah',
      lightShort: 'Tüfek',
      heavyShort: 'Topçu',
      civilianLabel: 'Sivil Sanayi',
      militaryLabel: 'Askerî Sanayi',
    };
  }
  return {
    lightLabel: 'Hafif Piyade Teçhizatı',
    heavyLabel: 'Ağır Zırhlı & Hava Teçhizatı',
    lightShort: 'Hafif',
    heavyShort: 'Ağır',
    civilianLabel: 'Sivil Sanayi',
    militaryLabel: 'Askerî Sanayi',
  };
}

export function clampMilitaryFactoryShare(share: number | undefined): number {
  if (typeof share !== 'number' || !Number.isFinite(share)) {
    return DEFAULT_MILITARY_FACTORY_SHARE;
  }
  return Math.max(0, Math.min(100, Math.round(share)));
}

/**
 * Civilian construction speed multiplier calibrated to 1.00x at the default
 * 35% military share, accelerating up to 1.20x at 0% military and slowing to
 * 0.78x at 100% military war mobilization.
 */
export function computeCivilianConstructionSpeedMult(
  militaryFactoryShare: number | undefined
): number {
  const share = clampMilitaryFactoryShare(militaryFactoryShare);
  if (share === DEFAULT_MILITARY_FACTORY_SHARE) return 1.0;
  if (share < DEFAULT_MILITARY_FACTORY_SHARE) {
    const ratio =
      (DEFAULT_MILITARY_FACTORY_SHARE - share) / DEFAULT_MILITARY_FACTORY_SHARE;
    return Number((1.0 + ratio * 0.2).toFixed(2));
  }
  const ratio =
    (share - DEFAULT_MILITARY_FACTORY_SHARE) /
    (100 - DEFAULT_MILITARY_FACTORY_SHARE);
  return Number((1.0 - ratio * 0.22).toFixed(2));
}

/**
 * Civilian production income multiplier calibrated to 1.00x at default 35%
 * military share (1.10x at 0% military, 0.88x at 100% military).
 */
export function computeCivilianIncomeMult(
  militaryFactoryShare: number | undefined
): number {
  const share = clampMilitaryFactoryShare(militaryFactoryShare);
  if (share === DEFAULT_MILITARY_FACTORY_SHARE) return 1.0;
  if (share < DEFAULT_MILITARY_FACTORY_SHARE) {
    const ratio =
      (DEFAULT_MILITARY_FACTORY_SHARE - share) / DEFAULT_MILITARY_FACTORY_SHARE;
    return Number((1.0 + ratio * 0.1).toFixed(3));
  }
  const ratio =
    (share - DEFAULT_MILITARY_FACTORY_SHARE) /
    (100 - DEFAULT_MILITARY_FACTORY_SHARE);
  return Number((1.0 - ratio * 0.12).toFixed(3));
}

/**
 * Computes starting baseline equipment reserves for a nation that has not yet
 * initialized equipment stockpiles (fresh campaign or legacy save hydration),
 * ensuring Turn 0 never begins in artificial equipment shortage.
 */
export function computeBaselineEquipmentStockpile(
  totalTroops: number,
  heavyTroops: number,
  industrialCapacity: number
): { light: number; heavy: number } {
  const safeTroops = Math.max(0, totalTroops);
  const safeHeavy = Math.max(0, heavyTroops);
  const light = Math.round(
    Math.max(180, safeTroops * 0.022 + industrialCapacity * 12)
  );
  const heavy = Math.round(
    Math.max(60, safeHeavy * 0.032 + safeTroops * 0.003 + industrialCapacity * 4.5)
  );
  return { light, heavy };
}

/**
 * Computes Light & Heavy equipment cost for recruiting a given land unit count.
 */
export function computeRecruitEquipmentCost(
  unitType: UnitType | 'MIXED',
  amount: number
): EquipmentCost {
  const k = Math.max(0, amount) / 1000;
  if (k <= 0) return { light: 0, heavy: 0 };

  if (unitType === 'MIXED') {
    return {
      light: Math.max(1, Math.round(k * 8)),
      heavy: Math.max(1, Math.round(k * 4)),
    };
  }

  switch (unitType) {
    case 'armor':
    case 'heavyCavalry':
      return {
        light: Math.max(1, Math.round(k * 6)),
        heavy: Math.max(1, Math.round(k * 8)),
      };
    case 'lightCavalry':
      return {
        light: Math.max(1, Math.round(k * 8)),
        heavy: Math.max(1, Math.round(k * 4)),
      };
    case 'airDrone':
    case 'siegeEngine':
    case 'airDefenseUnit':
      return {
        light: Math.max(1, Math.round(k * 4)),
        heavy: Math.max(1, Math.round(k * 12)),
      };
    case 'commando':
      return {
        light: Math.max(1, Math.round(k * 11)),
        heavy: Math.max(1, Math.round(k * 2)),
      };
    default:
      // infantry, pikeGuard, skirmisher, fieldMedic
      return {
        light: Math.max(1, Math.round(k * 10)),
        heavy: 0,
      };
  }
}

export function computeCompositionEquipmentCost(
  units: Partial<UnitComposition> | null | undefined,
  fallbackTroops = 0
): EquipmentCost {
  if (!units) {
    return computeRecruitEquipmentCost('infantry', fallbackTroops);
  }
  let light = 0;
  let heavy = 0;
  const entries = Object.entries(units) as Array<[UnitType, number | undefined]>;
  let counted = 0;
  for (let i = 0; i < entries.length; i++) {
    const [uType, cnt] = entries[i];
    if (!cnt || cnt <= 0) continue;
    counted += cnt;
    const c = computeRecruitEquipmentCost(uType, cnt);
    light += c.light;
    heavy += c.heavy;
  }
  if (counted <= 0 && fallbackTroops > 0) {
    return computeRecruitEquipmentCost('infantry', fallbackTroops);
  }
  return { light, heavy };
}

/**
 * Pure readiness & combat multiplier calculation from stockpiles vs active army demand.
 * Uninitialized nations (`equipmentLight === undefined`) gracefully return 100% / 1.0x
 * so legacy tests and saves never suffer unexpected combat regressions.
 */
export function computeNationEquipmentCombatMultiplier(
  nation: Pick<Nation, 'equipmentLight' | 'equipmentHeavy'> | null | undefined,
  totalArmyTroops?: number
): {
  readinessPct: number;
  status: EquipmentReadinessStatus;
  combatMultiplier: number;
} {
  if (
    !nation ||
    (nation.equipmentLight === undefined && nation.equipmentHeavy === undefined)
  ) {
    return { readinessPct: 100, status: 'ADEQUATE', combatMultiplier: 1.0 };
  }
  const troops = Math.max(1000, totalArmyTroops ?? 12000);
  const targetLight = Math.max(120, troops * 0.015);
  const targetHeavy = Math.max(35, troops * 0.003);
  const lightCur = Math.max(0, nation.equipmentLight ?? targetLight);
  const heavyCur = Math.max(0, nation.equipmentHeavy ?? targetHeavy);

  const lightRatio = Math.min(1.25, lightCur / targetLight);
  const heavyRatio = Math.min(1.25, heavyCur / targetHeavy);
  // Light equipment drives 72% of readiness, heavy equipment 28%
  const blended = lightRatio * 0.72 + heavyRatio * 0.28;
  const readinessPct = Math.round(blended * 100);

  if (readinessPct >= 100) {
    return { readinessPct, status: 'SURPLUS', combatMultiplier: 1.06 };
  }
  if (readinessPct >= 60) {
    return { readinessPct, status: 'ADEQUATE', combatMultiplier: 1.0 };
  }
  if (readinessPct >= 25) {
    const t = (readinessPct - 25) / 35; // 0..1
    const mult = Number((0.88 + t * 0.12).toFixed(3));
    return { readinessPct, status: 'LOW', combatMultiplier: mult };
  }
  const t = Math.max(0, readinessPct) / 25;
  const mult = Number((0.76 + t * 0.12).toFixed(3));
  return { readinessPct, status: 'CRITICAL', combatMultiplier: mult };
}

/**
 * Full Civilian / Military Industry & Equipment profile for a nation.
 * Accepts either a pregrouped `ownedTerritories` array (fast O(owned)) or the full map record.
 */
export function computeNationIndustrialEquipmentProfile(params: {
  nation: Pick<
    Nation,
    | 'id'
    | 'unlockedTechs'
    | 'economyInvestmentTier'
    | 'militaryAcademyTier'
    | 'militaryFactoryShare'
    | 'equipmentLight'
    | 'equipmentHeavy'
    | 'completedFocusIds'
  > | null | undefined;
  territories: Record<string, Territory> | Territory[];
  wars?: ActiveWar[];
  energyProductionMult?: number;
  totalTroopsOverride?: number;
  gameMode?: GameModeId;
}): NationIndustrialEquipmentProfile {
  const {
    nation,
    territories,
    wars,
    energyProductionMult = 1.0,
    totalTroopsOverride,
    gameMode = 'STANDARD_2026',
  } = params;

  const militaryFactoryShare = clampMilitaryFactoryShare(
    nation?.militaryFactoryShare
  );
  const civilianFactoryShare = 100 - militaryFactoryShare;
  const milShare = militaryFactoryShare / 100;
  const civShare = civilianFactoryShare / 100;

  if (!nation) {
    return {
      militaryFactoryShare,
      civilianFactoryShare,
      totalIndustrialCapacity: 0,
      civilianCapacity: 0,
      militaryCapacity: 0,
      factoryLevels: 0,
      industrialComplexLevels: 0,
      artilleryFoundryLevels: 0,
      constructionSpeedMult: 1,
      civilianIncomeMult: 1,
      dailyLightProduction: 0,
      dailyHeavyProduction: 0,
      dailyLightUpkeep: 0,
      dailyHeavyUpkeep: 0,
      netDailyLight: 0,
      netDailyHeavy: 0,
      currentLight: 0,
      currentHeavy: 0,
      maxLightCap: 400,
      maxHeavyCap: 150,
      targetLightReserve: 120,
      targetHeavyReserve: 35,
      readinessPct: 100,
      status: 'ADEQUATE',
      combatMultiplier: 1,
      isAtWar: false,
    };
  }

  let isAtWar = false;
  if (wars && wars.length > 0) {
    for (let i = 0; i < wars.length; i++) {
      const w = wars[i];
      if (!w) continue;
      if (
        w.attackerId === nation.id ||
        w.defenderId === nation.id ||
        w.attackers.includes(nation.id) ||
        w.defenders.includes(nation.id)
      ) {
        isAtWar = true;
        break;
      }
    }
  }

  let effectiveProvs = 0;
  let factoryLevels = 0;
  let industrialComplexLevels = 0;
  let artilleryFoundryLevels = 0;
  let scannedTroops = 0;
  let heavyTroops = 0;

  const processTerritory = (t: Territory | undefined) => {
    if (!t || t.ownerId !== nation.id) return;
    scannedTroops += t.garrison || 0;
    if (t.units) {
      heavyTroops +=
        (t.units.armor || 0) +
        (t.units.airDrone || 0) +
        (t.units.heavyCavalry || 0) +
        (t.units.siegeEngine || 0) +
        (t.units.airDefenseUnit || 0);
    }
    if (t.isOccupied || t.rebelHeld) return;
    effectiveProvs += t.isDenseSubDistrict ? 0.3 : 1;
    const b = t.buildings;
    if (!b) return;
    factoryLevels += Math.max(0, Math.floor(b.factory || 0));
    industrialComplexLevels += Math.max(0, Math.floor(b.industrialComplex || 0));
    artilleryFoundryLevels += Math.max(0, Math.floor(b.artilleryFoundry || 0));
  };

  if (Array.isArray(territories)) {
    for (let i = 0; i < territories.length; i++) {
      processTerritory(territories[i]);
    }
  } else {
    for (const id in territories) {
      processTerritory(territories[id]);
    }
  }

  const totalTroops =
    totalTroopsOverride !== undefined
      ? Math.max(totalTroopsOverride, scannedTroops)
      : scannedTroops;

  const techs = nation.unlockedTechs || [];
  let techProdMult = 1.0;
  if (techs.includes('eco_2')) techProdMult += 0.12;
  if (techs.includes('eco_5')) techProdMult += 0.18;
  if (techs.includes('eco_8')) techProdMult += 0.22;
  if (techs.includes('mil_4')) techProdMult += 0.12;
  if (techs.includes('mil_8')) techProdMult += 0.18;

  const econInv = Math.max(0, Math.floor(nation.economyInvestmentTier ?? 0));
  const milAcad = Math.max(0, Math.floor(nation.militaryAcademyTier ?? 0));

  const rawIndustrialBase =
    3.5 +
    effectiveProvs * 0.32 +
    factoryLevels * 2.0 +
    industrialComplexLevels * 4.5 +
    econInv * 0.9;

  const safeEnergyMult = Math.max(0.55, Math.min(1.15, energyProductionMult));
  const totalIndustrialCapacity = Number(
    (rawIndustrialBase * safeEnergyMult).toFixed(1)
  );
  const civilianCapacity = Number((totalIndustrialCapacity * civShare).toFixed(1));
  const dedicatedArmoryCap = artilleryFoundryLevels * 2.2 + milAcad * 0.65;
  const militaryCapacity = Number(
    (totalIndustrialCapacity * milShare + dedicatedArmoryCap * safeEnergyMult).toFixed(1)
  );

  const focusMods = computeNationFocusModifiers(nation, gameMode);

  // Civilian Industry tradeoffs: construction speed & domestic production efficiency
  const constructionSpeedMult = Number(
    (computeCivilianConstructionSpeedMult(militaryFactoryShare) * focusMods.constructionSpeedMult).toFixed(2)
  );
  const civilianIncomeMult = computeCivilianIncomeMult(militaryFactoryShare);

  // Military Industry daily output
  const effectiveMilProdMult = techProdMult * focusMods.militaryProdMult;
  const dailyLightProduction = Number(
    ((militaryCapacity * 4.4 + factoryLevels * milShare * 1.6) * effectiveMilProdMult).toFixed(1)
  );
  const dailyHeavyProduction = Number(
    (
      (militaryCapacity * 1.5 +
        artilleryFoundryLevels * 3.0 +
        industrialComplexLevels * milShare * 2.2) *
      effectiveMilProdMult
    ).toFixed(1)
  );

  // Daily active army equipment wear (soft-scaled above 150K so late-game superpowers stay playable)
  const rawTroopsK = totalTroops / 1000;
  const effectiveTroopsK =
    rawTroopsK <= 150 ? rawTroopsK : 150 + (rawTroopsK - 150) * 0.65;
  const rawHeavyK = heavyTroops / 1000;
  const effectiveHeavyK =
    rawHeavyK <= 60 ? rawHeavyK : 60 + (rawHeavyK - 60) * 0.65;
  const dailyLightUpkeep = Number(
    (effectiveTroopsK * (isAtWar ? 0.52 : 0.11)).toFixed(1)
  );
  const dailyHeavyUpkeep = Number(
    ((effectiveHeavyK * (isAtWar ? 0.4 : 0.08)) + effectiveTroopsK * (isAtWar ? 0.055 : 0.01)).toFixed(1)
  );

  const netDailyLight = Number((dailyLightProduction - dailyLightUpkeep).toFixed(1));
  const netDailyHeavy = Number((dailyHeavyProduction - dailyHeavyUpkeep).toFixed(1));

  const baseline = computeBaselineEquipmentStockpile(
    totalTroops,
    heavyTroops,
    totalIndustrialCapacity
  );
  const maxLightCap = Math.round(
    Math.max(500, totalIndustrialCapacity * 55 + totalTroops * 0.1)
  );
  const maxHeavyCap = Math.round(
    Math.max(200, totalIndustrialCapacity * 22 + heavyTroops * 0.1 + totalTroops * 0.02)
  );

  const currentLight = Math.min(
    maxLightCap,
    Math.max(0, Math.round(nation.equipmentLight ?? baseline.light))
  );
  const currentHeavy = Math.min(
    maxHeavyCap,
    Math.max(0, Math.round(nation.equipmentHeavy ?? baseline.heavy))
  );

  const targetLightReserve = Math.round(Math.max(120, totalTroops * 0.015));
  const targetHeavyReserve = Math.round(
    Math.max(35, heavyTroops * 0.025 + totalTroops * 0.0025)
  );

  const readiness = computeNationEquipmentCombatMultiplier(
    { equipmentLight: currentLight, equipmentHeavy: currentHeavy },
    totalTroops
  );

  return {
    militaryFactoryShare,
    civilianFactoryShare,
    totalIndustrialCapacity,
    civilianCapacity,
    militaryCapacity,
    factoryLevels,
    industrialComplexLevels,
    artilleryFoundryLevels,
    constructionSpeedMult,
    civilianIncomeMult,
    dailyLightProduction,
    dailyHeavyProduction,
    dailyLightUpkeep,
    dailyHeavyUpkeep,
    netDailyLight,
    netDailyHeavy,
    currentLight,
    currentHeavy,
    maxLightCap,
    maxHeavyCap,
    targetLightReserve,
    targetHeavyReserve,
    readinessPct: readiness.readinessPct,
    status: readiness.status,
    combatMultiplier: readiness.combatMultiplier,
    isAtWar,
  };
}

/**
 * Recommends a balanced Civilian/Military factory share for AI nations based on
 * active war status and current equipment reserve ratio.
 */
export function computeAiDesiredMilitaryFactoryShare(params: {
  isAtWar: boolean;
  readinessPct: number;
  currentShare?: number;
}): number {
  const { isAtWar, readinessPct, currentShare = DEFAULT_MILITARY_FACTORY_SHARE } = params;
  let target = 30;
  if (isAtWar) {
    if (readinessPct < 55) target = 80;
    else if (readinessPct < 95) target = 65;
    else target = 55;
  } else {
    if (readinessPct < 50) target = 50;
    else if (readinessPct < 90) target = 35;
    else target = 25;
  }
  // Smooth step adjustment (±15 per day) so AI transitions feel natural
  const diff = target - currentShare;
  if (Math.abs(diff) <= 15) return target;
  return clampMilitaryFactoryShare(currentShare + (diff > 0 ? 15 : -15));
}

/**
 * Applies one daily cycle of equipment production and wear to a nation,
 * optionally adjusting AI militaryFactoryShare automatically.
 */
export function advanceNationDailyEquipment(params: {
  nation: Nation;
  ownedTerritories: Territory[];
  wars: ActiveWar[];
  isHuman: boolean;
  energyProductionMult?: number;
  gameMode?: GameModeId;
}): {
  equipmentLight: number;
  equipmentHeavy: number;
  militaryFactoryShare: number;
  changed: boolean;
} {
  const { nation, ownedTerritories, wars, isHuman, energyProductionMult = 1.0, gameMode = 'STANDARD_2026' } = params;
  const profile = computeNationIndustrialEquipmentProfile({
    nation,
    territories: ownedTerritories,
    wars,
    energyProductionMult,
    gameMode,
  });

  const nextLight = Math.max(
    0,
    Math.min(profile.maxLightCap, Math.round(profile.currentLight + profile.netDailyLight))
  );
  const nextHeavy = Math.max(
    0,
    Math.min(profile.maxHeavyCap, Math.round(profile.currentHeavy + profile.netDailyHeavy))
  );
  const nextShare = isHuman
    ? profile.militaryFactoryShare
    : computeAiDesiredMilitaryFactoryShare({
        isAtWar: profile.isAtWar,
        readinessPct: profile.readinessPct,
        currentShare: profile.militaryFactoryShare,
      });

  const changed =
    nextLight !== nation.equipmentLight ||
    nextHeavy !== nation.equipmentHeavy ||
    nextShare !== nation.militaryFactoryShare;

  return {
    equipmentLight: nextLight,
    equipmentHeavy: nextHeavy,
    militaryFactoryShare: nextShare,
    changed,
  };
}
