import {
  BuildingType,
  GameModeId,
  Nation,
  TechDefinition,
  UnitType,
} from '../types/game';
import {
  BUILDINGS,
  getArmyGenerationInfo,
  getNationModernizedTier,
} from '../data/world2026Data';
import {
  getLandUnitStats,
  getLandUnitsUnlockedByTech,
} from '../data/landUnitCatalog';
import { calculateRecruitGoldCost } from './actions/recruitmentActions';
import {
  NAVAL_SHIP_CATALOG,
  getNationModernizedNavalTier,
} from './navalFleetEngine';

export interface TechUnlockedBuildingCard {
  id: BuildingType;
  name: string;
  baseCost: number;
  baseBuildDays: number;
  effectSummary: string;
  requiresCapital: boolean;
}

export interface TechUnlockedLandUnitCard {
  id: UnitType;
  name: string;
  shortName: string;
  roleLabel: string;
  counterBadge: string;
  specialtySummary: string;
  attack: number;
  defense: number;
  speed: number;
  siegeBonusPct: number;
  goldCostPer1k: number;
  dailyUpkeepPer1k: number;
  comparison: {
    baselineName: string;
    atkDelta: number;
    defDelta: number;
    spdDelta: number;
    goldDelta: number;
  };
}

export interface TechArmyTierUnitComparison {
  unitType: 'infantry' | 'armor' | 'airDrone';
  currentName: string;
  nextName: string;
  currentAtk: number;
  nextAtk: number;
  atkDelta: number;
  currentDef: number;
  nextDef: number;
  defDelta: number;
  currentSpd: number;
  nextSpd: number;
  spdDelta: number;
  goldCostPer1k: number;
  dailyUpkeepPer1k: number;
}

export interface TechArmyGenerationComparison {
  currentTier: number;
  targetTier: number;
  currentGenLabel: string;
  targetGenLabel: string;
  targetEraTitle: string;
  currentCombatBonusPct: number;
  targetCombatBonusPct: number;
  combatBonusDeltaPct: number;
  unitComparisons: TechArmyTierUnitComparison[];
}

export interface TechUnlockedWarshipCard {
  id: string;
  shipClass: 'heavy' | 'ranged' | 'fast';
  name: string;
  roleLabel: string;
  attack: number;
  defense: number;
  hullHp: number;
  goldCost: number;
  dailyUpkeepGold: number;
  buildDays: number;
  comparison: {
    baselineName: string;
    atkDelta: number;
    defDelta: number;
    hullDelta: number;
    goldDelta: number;
  } | null;
}

export interface TechUnlockPreview {
  unlockedBuildings: TechUnlockedBuildingCard[];
  unlockedLandUnits: TechUnlockedLandUnitCard[];
  armyGenerationUpgrade: TechArmyGenerationComparison | null;
  unlockedWarships: TechUnlockedWarshipCard[];
  systemicBonuses: string[];
}

const TECH_TO_ARMY_TIER: Record<string, number> = {
  mil_1: 1,
  mil_2: 2,
  mil_3: 3,
  mil_4: 4,
  mil_7: 5,
  mil_8: 6,
  mil_10: 7,
};

function resolveBuildingEraName(
  b: (typeof BUILDINGS)[number],
  gameMode: GameModeId
): string {
  if (gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') return b.eraName1512 || b.eraName1440 || b.name;
  if (gameMode === 'EMPIRES_1440' && b.eraName1440) return b.eraName1440;
  if (gameMode === 'SICK_MAN_1876') return b.eraName1876 || b.eraName1934 || b.name;
  if (gameMode === 'WW2_1934' && b.eraName1934) return b.eraName1934;
  return b.name;
}

/**
 * Pure domain resolver computing every concrete item unlocked by a technology
 * (buildings, specialized land units, army generation upgrades, warships)
 * together with live numerical deltas against the player's currently active army/navy.
 */
export function buildTechUnlockPreview(
  tech: TechDefinition,
  playerNation: Nation | undefined,
  gameMode: GameModeId = 'EMPIRES_1440'
): TechUnlockPreview {
  const currentArmyTier = getNationModernizedTier(playerNation);

  // 1. Concrete Buildings unlocked by this tech
  const unlockedBuildings: TechUnlockedBuildingCard[] = BUILDINGS.filter(
    (b) => b.requiredTechId === tech.id
  ).map((b) => ({
    id: b.id,
    name: resolveBuildingEraName(b, gameMode),
    baseCost: b.baseCost,
    baseBuildDays: Math.max(110, b.baseBuildDays ?? 145),
    effectSummary: b.effectSummary,
    requiresCapital: Boolean(b.requiresCapital),
  }));

  // 2. Concrete Army Generation Tier upgrade (if this tech unlocks a new generation)
  const targetTier = TECH_TO_ARMY_TIER[tech.id];
  const effectivePreviewTier =
    typeof targetTier === 'number'
      ? Math.max(targetTier, currentArmyTier)
      : currentArmyTier;

  // Research unlocks the tier; the separate modernization action must still be performed.
  const previewNation = {
    ...playerNation,
    enactedReforms: playerNation?.enactedReforms || [],
    warExhaustion: playerNation?.warExhaustion || 0,
    unlockedTechs: Array.from(new Set([...(playerNation?.unlockedTechs || []), tech.id])),
    modernizedArmyTier: effectivePreviewTier,
  };

  let armyGenerationUpgrade: TechArmyGenerationComparison | null = null;
  if (typeof targetTier === 'number') {
    const curGen = getArmyGenerationInfo(gameMode, currentArmyTier);
    const nextGen = getArmyGenerationInfo(gameMode, effectivePreviewTier);
    const coreTypes: Array<'infantry' | 'armor' | 'airDrone'> = [
      'infantry',
      'armor',
      'airDrone',
    ];
    const unitComparisons: TechArmyTierUnitComparison[] = coreTypes.map(
      (uType) => {
        const curStats = getLandUnitStats(uType, currentArmyTier, gameMode);
        const nextStats = getLandUnitStats(uType, effectivePreviewTier, gameMode);
        return {
          unitType: uType,
          currentName: curStats.shortName,
          nextName: nextStats.name,
          currentAtk: curStats.attack,
          nextAtk: nextStats.attack,
          atkDelta: nextStats.attack - curStats.attack,
          currentDef: curStats.defense,
          nextDef: nextStats.defense,
          defDelta: nextStats.defense - curStats.defense,
          currentSpd: curStats.speed,
          nextSpd: nextStats.speed,
          spdDelta: Number((nextStats.speed - curStats.speed).toFixed(1)),
          goldCostPer1k: calculateRecruitGoldCost(uType, 1000, previewNation),
          dailyUpkeepPer1k: nextStats.dailyUpkeepPer1k,
        };
      }
    );

    armyGenerationUpgrade = {
      currentTier: currentArmyTier,
      targetTier: effectivePreviewTier,
      currentGenLabel: curGen.generationLabel,
      targetGenLabel: nextGen.generationLabel,
      targetEraTitle: nextGen.eraTitle,
      currentCombatBonusPct: curGen.combatBonusPct,
      targetCombatBonusPct: nextGen.combatBonusPct,
      combatBonusDeltaPct: nextGen.combatBonusPct - curGen.combatBonusPct,
      unitComparisons,
    };
  }

  // 3. Concrete Specialized Land Units unlocked by this tech (compared vs player's current core unit of the same archetype)
  const unlockedLandUnits: TechUnlockedLandUnitCard[] =
    getLandUnitsUnlockedByTech(tech.id).map((def) => {
      const unitStats = getLandUnitStats(def.id, effectivePreviewTier, gameMode);
      const baselineStats = getLandUnitStats(
        def.archetype,
        currentArmyTier,
        gameMode
      );
      const unitGold = calculateRecruitGoldCost(def.id, 1000, previewNation);
      const baselineGold = calculateRecruitGoldCost(
        def.archetype,
        1000,
        playerNation
      );
      return {
        id: def.id,
        name: unitStats.name,
        shortName: unitStats.shortName,
        roleLabel: unitStats.roleLabel,
        counterBadge: unitStats.counterBadge,
        specialtySummary: unitStats.specialtySummary,
        attack: unitStats.attack,
        defense: unitStats.defense,
        speed: unitStats.speed,
        siegeBonusPct: unitStats.siegeBonusPct,
        goldCostPer1k: unitGold,
        dailyUpkeepPer1k: unitStats.dailyUpkeepPer1k,
        comparison: {
          baselineName: baselineStats.shortName,
          atkDelta: unitStats.attack - baselineStats.attack,
          defDelta: unitStats.defense - baselineStats.defense,
          spdDelta: Number((unitStats.speed - baselineStats.speed).toFixed(1)),
          goldDelta: unitGold - baselineGold,
        },
      };
    });

  // 4. Concrete Warships unlocked by this tech (compared vs player's current naval era ship of same class)
  const currentNavalEra = getNationModernizedNavalTier(playerNation, gameMode);
  const unlockedWarships: TechUnlockedWarshipCard[] = NAVAL_SHIP_CATALOG.filter(
    (ship) => ship.requiredTechId === tech.id
  ).map((ship) => {
    const baselineShip = NAVAL_SHIP_CATALOG.find(
      (s) => s.eraTier === currentNavalEra && s.shipClass === ship.shipClass
    );
    return {
      id: ship.id,
      shipClass: ship.shipClass,
      name: ship.name,
      roleLabel: ship.roleLabel,
      attack: ship.attack,
      defense: ship.defense,
      hullHp: ship.hullHp,
      goldCost: ship.goldCost,
      dailyUpkeepGold: ship.dailyUpkeepGold,
      buildDays: ship.buildDays,
      comparison:
        baselineShip && baselineShip.id !== ship.id
          ? {
              baselineName: baselineShip.shortName,
              atkDelta: ship.attack - baselineShip.attack,
              defDelta: ship.defense - baselineShip.defense,
              hullDelta: ship.hullHp - baselineShip.hullHp,
              goldDelta: ship.goldCost - baselineShip.goldCost,
            }
          : null,
    };
  });

  // 5. Systemic bonus chips parsed from effectLabel
  const systemicBonuses = tech.effectLabel
    .split(/·|•/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    unlockedBuildings,
    unlockedLandUnits,
    armyGenerationUpgrade,
    unlockedWarships,
    systemicBonuses,
  };
}
