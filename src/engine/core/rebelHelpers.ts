import type { Nation, Territory, UnitComposition } from '../../types/game';

/**
 * v1.7.0 — Ülkesiz / Barışsız İsyan Sistemi
 *
 * Insurgents are NOT a nation: a rebel-held province keeps its legal `ownerId`, is flagged `rebelHeld`
 * and its garrison becomes the rebel militia. No old state is resurrected, no war object is created,
 * no truce is cleared and no Peace Conference can be held with rebels. The sovereign simply marches an
 * army in: the arrival starts a suppression siege (`siege.defenderId === REBEL_DEFENDER_ID`) and the
 * province returns to normal once the siege completes. Rebels may spread to neighbouring high-unrest,
 * non-core provinces of the same sovereign and slowly grow while they hold a province.
 */
export const REBEL_DEFENDER_ID = 'rebels';
export const REBEL_DISPLAY_NAME = 'İsyancılar';
/** Political-map colour of insurgent-held provinces (AoH3-style slate grey). */
export const REBEL_TERRITORY_COLOR = '#6F6F6F';
/** Rebel militia fights with 72% of the sovereign's army quality (irregulars: no artillery doctrine, poor discipline). */
export const REBEL_COMBAT_QUALITY_MULT = 0.72;
/** Unrest a province needs (non-core, not occupied) to rise up. */
export const REBELLION_UNREST_THRESHOLD = 85;
/** A local garrison of this size crushes the uprising on the spot. */
export const REBELLION_CRUSH_GARRISON = 15000;
/** Rebel-held province with neighbours at/above this unrest can spread the uprising. */
export const REBEL_SPREAD_UNREST_THRESHOLD = 62;
/** Weekly rebel militia growth while a province is held (up to the territory's cap). */
export const REBEL_WEEKLY_GROWTH = 0.04;
/** Unrest left behind once the sovereign retakes a rebel-held province. */
export const REBEL_RECAPTURE_UNREST = 45;

/**
 * Display-only stand-in so battle / siege UI can render the insurgent side. Never stored in `nations`.
 */
export const REBEL_UI_NATION: Nation = {
  id: REBEL_DEFENDER_ID,
  name: REBEL_DISPLAY_NAME,
  flagCode: 'REB',
  color: REBEL_TERRITORY_COLOR,
  capitalTerritoryId: '',
  ideology: 'MONARCHY',
  treasury: 0,
  manpower: 0,
  stability: 50,
  inflation: 0,
  researchPoints: 0,
  taxRate: 0,
  budget: { military: 0, economy: 0, research: 0, welfare: 0 },
  aggressiveExpansion: 0,
  unlockedTechs: [],
  enactedReforms: [],
  recruitedGeneralIds: [],
  activeGeneralId: null,
  isEliminated: true,
};

export function isRebelHeld(t: Territory | undefined | null): boolean {
  return Boolean(t && t.rebelHeld);
}

/** Starting / cap strength of an insurgent militia based on the province population and former garrison. */
export function computeRebelMilitiaSize(t: Territory): { initial: number; cap: number } {
  const popBased = (t.population || 600_000) * 0.008;
  const initial = Math.max(4500, Math.min(10000, Math.round(popBased)));
  const cap = Math.max(10000, Math.min(30000, Math.round(Math.max(initial * 2.2, popBased * 2.4))));
  return { initial, cap };
}

export function rebelMilitiaUnits(troops: number): UnitComposition {
  const infantry = Math.round(troops * 0.8);
  return { infantry, armor: troops - infantry, airDrone: 0 };
}

/** Marks a province as insurgent-held (legal owner unchanged). */
export function applyRebelTakeover(t: Territory, tick: number): Territory {
  const { initial } = computeRebelMilitiaSize(t);
  return {
    ...t,
    rebelHeld: true,
    rebelHeldSinceTick: tick,
    isCapital: false,
    fiefLordId: undefined,
    constructionQueue: [],
    recruitmentQueue: [],
    navalBuildQueue: [],
    missionary: null,
    isAssimilating: false,
    stationedArmies: undefined,
    ownArmies: undefined,
    isOccupied: false,
    occupiedById: undefined,
    occupiedFromId: undefined,
    siege: null,
    garrison: initial,
    units: rebelMilitiaUnits(initial),
    unrest: 60,
  };
}
