import type { BuildingType, GameModeId, Nation, Territory } from '../types/game';
import { isTerritoryCoastal } from './world/coastalGeography';
import {
  getHistoricalStartingRefineryTargets,
  HISTORICAL_FACTORY_MONTHLY_OUTPUT,
} from './historicalOilEconomy';

export type MilitaryFactoryBuildingType =
  | 'weaponsFactory'
  | 'tankFactory'
  | 'shipyard'
  | 'oilRefinery';

export const MILITARY_FACTORY_BUILDINGS: ReadonlyArray<MilitaryFactoryBuildingType> = [
  'weaponsFactory',
  'tankFactory',
  'shipyard',
  'oilRefinery',
] as const;

export const FACTORY_LEVEL_MONTHLY_OUTPUT: ReadonlyArray<number> =
  HISTORICAL_FACTORY_MONTHLY_OUTPUT;

/**
 * Returns exact monthly equipment/resource production for a single factory at `level`.
 * Lv.1: +10/ay, Lv.2: +20/ay, Lv.3: +35/ay, Lv.4: +50/ay, Lv.5: +70/ay.
 */
export function getFactoryMonthlyOutputForLevel(level: number): number {
  const safeLvl = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  if (safeLvl < FACTORY_LEVEL_MONTHLY_OUTPUT.length) {
    return FACTORY_LEVEL_MONTHLY_OUTPUT[safeLvl];
  }
  return 70 + (safeLvl - 5) * 20;
}

/**
 * Returns the marginal monthly production gain (+X/ay) from upgrading a factory by +1 level.
 */
export function getFactoryNextLevelMonthlyDelta(currentLevel: number): number {
  const safeLvl = Number.isFinite(currentLevel) ? Math.max(0, Math.floor(currentLevel)) : 0;
  return (
    getFactoryMonthlyOutputForLevel(safeLvl + 1) -
    getFactoryMonthlyOutputForLevel(safeLvl)
  );
}

export interface NationFactoryProductionSummary {
  weaponsMonthly: number;
  tankPartsMonthly: number;
  navalPartsMonthly: number;
  oilMonthly: number;
  factoryCounts: {
    weaponsFactory: number;
    tankFactory: number;
    shipyard: number;
    oilRefinery: number;
  };
  factoryLevels: {
    weaponsFactory: number;
    tankFactory: number;
    shipyard: number;
    oilRefinery: number;
  };
}

/**
 * Computes real-time monthly production from EVERY owned, non-occupied, non-rebel province.
 * Zero caching — capturing an enemy province immediately transfers its factory output.
 */
export function computeNationFactoryProduction(
  nationId: string,
  territories: Record<string, Territory> | Territory[]
): NationFactoryProductionSummary {
  const summary: NationFactoryProductionSummary = {
    weaponsMonthly: 0,
    tankPartsMonthly: 0,
    navalPartsMonthly: 0,
    oilMonthly: 0,
    factoryCounts: { weaponsFactory: 0, tankFactory: 0, shipyard: 0, oilRefinery: 0 },
    factoryLevels: { weaponsFactory: 0, tankFactory: 0, shipyard: 0, oilRefinery: 0 },
  };
  if (!nationId) return summary;

  const visit = (t: Territory | undefined) => {
    if (!t || t.ownerId !== nationId || t.isOccupied || t.rebelHeld || !t.buildings) return;
    const wf = Math.max(0, Math.floor(t.buildings.weaponsFactory || 0));
    const tf = Math.max(0, Math.floor(t.buildings.tankFactory || 0));
    const sy = Math.max(0, Math.floor(t.buildings.shipyard || 0));
    const orf = Math.max(0, Math.floor(t.buildings.oilRefinery || 0));

    if (wf > 0) {
      summary.factoryCounts.weaponsFactory += 1;
      summary.factoryLevels.weaponsFactory += wf;
      summary.weaponsMonthly += getFactoryMonthlyOutputForLevel(wf);
    }
    if (tf > 0) {
      summary.factoryCounts.tankFactory += 1;
      summary.factoryLevels.tankFactory += tf;
      summary.tankPartsMonthly += getFactoryMonthlyOutputForLevel(tf);
    }
    if (sy > 0) {
      summary.factoryCounts.shipyard += 1;
      summary.factoryLevels.shipyard += sy;
      summary.navalPartsMonthly += getFactoryMonthlyOutputForLevel(sy);
    }
    if (orf > 0) {
      summary.factoryCounts.oilRefinery += 1;
      summary.factoryLevels.oilRefinery += orf;
      summary.oilMonthly += getFactoryMonthlyOutputForLevel(orf);
    }
  };

  if (Array.isArray(territories)) {
    for (let i = 0; i < territories.length; i++) visit(territories[i]);
  } else {
    for (const tid in territories) visit(territories[tid]);
  }
  return summary;
}

export function isMilitaryFactoryBuilding(
  building: BuildingType
): building is MilitaryFactoryBuildingType {
  return (
    building === 'weaponsFactory' ||
    building === 'tankFactory' ||
    building === 'shipyard' ||
    building === 'oilRefinery'
  );
}

/**
 * Safely seeds balanced starting equipment & resource factories per country
 * at scenario start OR when loading an older save that predates these factories.
 * Completely idempotent: skips any nation that already owns at least one of the 3 new factories.
 */
export function assignStartingMilitaryFactories(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  gameMode: GameModeId | string = 'STANDARD_2026'
): void {
  const byOwner = new Map<string, Territory[]>();
  for (const tid in territories) {
    const t = territories[tid];
    if (!t || !t.ownerId || t.ownerId === 'UNCLAIMED' || t.isOccupied || t.rebelHeld) {
      continue;
    }
    const list = byOwner.get(t.ownerId) || [];
    list.push(t);
    byOwner.set(t.ownerId, list);
  }

  for (const [nationId, owned] of byOwner.entries()) {
    const nation = nations[nationId];
    if (!nation || nation.isEliminated || owned.length === 0) continue;

    const alreadySeeded = owned.some(
      (t) =>
        (t.buildings?.weaponsFactory || 0) > 0 ||
        (t.buildings?.tankFactory || 0) > 0 ||
        (t.buildings?.oilRefinery || 0) > 0
    );
    if (alreadySeeded) continue;

    owned.sort(
      (a, b) =>
        Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital)) ||
        (b.baseGdp || 0) - (a.baseGdp || 0) ||
        (b.population || 0) - (a.population || 0)
    );

    const pick = (idx: number) => owned[Math.min(idx, owned.length - 1)];
    const addLvl = (t: Territory, key: MilitaryFactoryBuildingType, lvl: number) => {
      if (key === 'shipyard' && !isTerritoryCoastal(t)) return;
      const cur = t.buildings?.[key] || 0;
      if (cur >= lvl) return;
      t.buildings = {
        ...t.buildings,
        [key]: lvl,
      };
    };

    const provCount = owned.length;
    const steelPref = owned.find((t) => t.resource === 'DEMIR_CELIK' || t.resource === 'BAKIR');

    if (provCount <= 3) {
      addLvl(pick(0), 'weaponsFactory', 1);
      addLvl(steelPref || pick(0), 'tankFactory', 1);
    } else if (provCount <= 12) {
      addLvl(pick(0), 'weaponsFactory', 1);
      addLvl(steelPref || pick(1), 'tankFactory', 1);
      if (provCount >= 8) {
        addLvl(pick(2), 'weaponsFactory', 1);
      }
    } else {
      addLvl(pick(0), 'weaponsFactory', 2);
      addLvl(pick(1), 'weaponsFactory', 1);
      addLvl(steelPref || pick(1), 'tankFactory', 2);
      if (provCount >= 24) {
        addLvl(pick(3), 'tankFactory', 1);
      }
    }

    // Seed oil refineries strictly by real-world historical producer/refiner & scenario era.
    const refineryTargets = getHistoricalStartingRefineryTargets({
      nationId,
      ownedProvinces: owned,
      gameMode,
    });
    for (let i = 0; i < refineryTargets.length; i++) {
      addLvl(refineryTargets[i].province, 'oilRefinery', refineryTargets[i].level);
    }
  }
}

/**
 * Picks which military factory AI should prioritize constructing when monthly output is low.
 */
export function getAiPriorityMilitaryFactory(params: {
  nationId: string;
  ownedTerritories: Territory[];
  hasCoastal: boolean;
}): MilitaryFactoryBuildingType | null {
  const prod = computeNationFactoryProduction(params.nationId, params.ownedTerritories);
  const candidates: Array<{ bld: MilitaryFactoryBuildingType; monthly: number }> = [
    { bld: 'weaponsFactory', monthly: prod.weaponsMonthly },
    { bld: 'oilRefinery', monthly: prod.oilMonthly },
    { bld: 'tankFactory', monthly: prod.tankPartsMonthly },
  ];
  if (params.hasCoastal) {
    candidates.push({ bld: 'shipyard', monthly: prod.navalPartsMonthly });
  }
  candidates.sort((a, b) => a.monthly - b.monthly);
  return candidates[0]?.monthly < 45 ? candidates[0].bld : null;
}
