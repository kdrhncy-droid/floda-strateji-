import {
  getGraphicsMaxDpr,
  type GraphicsQualityOption,
} from '../engine/gameSettings';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  ArmyMovement,
  NavalFleet,
  SeaArmy,
  Territory,
} from '../types/game';
import {
  buildPlayerTheaterContext,
  type PlayerTheaterContext,
} from './localTheaterVisibility';

export const PULSE_LABEL_REFRESH_INTERVAL_MS = 125;

export interface WartimeFrameCache {
  theaterContext: PlayerTheaterContext;
  besiegedTerritories: Territory[];
}

/**
 * Caps canvas devicePixelRatio on mobile viewports so 2x/3x Retina phones
 * do not overheat rasterizing 4x–9x pixel areas across 3 offscreen map buffers.
 */
export function computeEffectiveMapDpr(
  rawDevicePixelRatio: number,
  graphicsQuality: GraphicsQualityOption,
  isMobileViewport: boolean
): number {
  const safeDpr = Number.isFinite(rawDevicePixelRatio) && rawDevicePixelRatio > 0
    ? rawDevicePixelRatio
    : 1;
  const qualityCap = getGraphicsMaxDpr(graphicsQuality);
  if (!isMobileViewport) {
    return Math.min(safeDpr, qualityCap);
  }
  const mobileCap = graphicsQuality === 'LOW' ? 1.0 : 1.5;
  return Math.min(safeDpr, qualityCap, mobileCap);
}

/**
 * Computes minimum milliseconds between composite animation frames.
 * Prevents 120Hz/144Hz thermal runaway during active wars while keeping
 * marches, sieges, and battles visually smooth on mobile & desktop.
 */
export function computeMapAnimationFrameIntervalMs(params: {
  speed: number;
  isMobileViewport: boolean;
  graphicsQuality: GraphicsQualityOption;
  hasSmoothMarch: boolean;
  stillPulsing: boolean;
  hasActiveCombatVfx: boolean;
  hasActiveSnowfall: boolean;
}): number {
  const {
    speed,
    isMobileViewport,
    graphicsQuality,
    hasSmoothMarch,
    stillPulsing,
    hasActiveCombatVfx,
  } = params;

  const needsActiveWarAnim = hasSmoothMarch || stillPulsing || hasActiveCombatVfx;

  if (isMobileViewport) {
    if (speed >= 5 || graphicsQuality === 'LOW') return 55;
    if (speed >= 3) return 42;
    return needsActiveWarAnim ? 33 : 110;
  }

  if (speed >= 5) return 50;
  if (speed >= 4) return 32;
  if (graphicsQuality === 'LOW') return needsActiveWarAnim ? 33 : 95;
  return needsActiveWarAnim ? 16 : 75;
}

/**
 * Precomputes per-state wartime lookup structures ONCE per React render cycle
 * rather than re-scanning all 3,000+ territories 6x inside every RAF frame.
 */
export function collectWartimeFrameCache(params: {
  territories: Record<string, Territory>;
  playerNationId: string;
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  navalFleets: NavalFleet[];
  seaArmies: SeaArmy[];
  navalBattles: ActiveNavalBattle[];
}): WartimeFrameCache {
  const {
    territories,
    playerNationId,
    movements,
    battles,
    navalFleets,
    seaArmies,
    navalBattles,
  } = params;

  const theaterContext = buildPlayerTheaterContext({
    territories,
    playerNationId,
    movements,
    battles,
    navalFleets,
    seaArmies,
    navalBattles,
  });

  const besiegedTerritories: Territory[] = [];
  for (const t of Object.values(territories)) {
    if (t?.siege) {
      besiegedTerritories.push(t);
    }
  }

  return {
    theaterContext,
    besiegedTerritories,
  };
}
