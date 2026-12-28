import {
  MapLabelDensityOption,
  MapLabelScaleOption,
} from '../engine/gameSettings';
import {
  ActiveBattle,
  MapMode,
  Territory,
} from '../types/game';
import {
  BASE_CANVAS_OVERSCAN_PX,
  BaseCanvasCacheDeps,
  sameStringArray,
  WorldAtlasCacheDeps,
} from './worldAtlasViewport';

/**
 * Maximum camera translation (CSS px from baked buffer origin) that can still
 * be served cleanly from the 180px overscan buffer without exposing edges.
 */
export const OVERSCAN_PAN_SAFE_MARGIN_PX = Math.max(
  64,
  BASE_CANVAS_OVERSCAN_PX - 24
);

export function isBorderStyleAtlasCompatible(
  prev: Pick<
    WorldAtlasCacheDeps,
    'dimsKey' | 'atlasScale' | 'mapMode' | 'playerNationId' | 'fogOfWarEnabled'
  > | null,
  next: Pick<
    WorldAtlasCacheDeps,
    'dimsKey' | 'atlasScale' | 'mapMode' | 'playerNationId' | 'fogOfWarEnabled'
  >
): boolean {
  if (!prev) return false;
  return (
    prev.dimsKey === next.dimsKey &&
    prev.atlasScale === next.atlasScale &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled
  );
}

/**
 * Returns true if the existing high-zoom `baseCanvas` (rendered with 180px overscan padding)
 * still covers the panned viewport cleanly without rebuilding polygons.
 * Note: Zoom (`k`), visual hash, selection, or mode changes invalidate reuse immediately.
 */
export function canReuseBaseCanvasWithOverscanPan(
  prev: BaseCanvasCacheDeps | null,
  next: BaseCanvasCacheDeps,
  useAtlasForSettled: boolean,
  safeMarginPx = OVERSCAN_PAN_SAFE_MARGIN_PX
): boolean {
  if (useAtlasForSettled || !prev || next.mapMode === 'ECONOMIC') return false;
  if (
    prev.dimsKey !== next.dimsKey ||
    Math.abs(prev.k - next.k) > 1e-6 ||
    prev.visualHash !== next.visualHash ||
    prev.mapMode !== next.mapMode ||
    prev.playerNationId !== next.playerNationId ||
    prev.selectedTerritoryId !== next.selectedTerritoryId ||
    !sameStringArray(prev.multiSelectedTerritoryIds, next.multiSelectedTerritoryIds) ||
    !sameStringArray(prev.highlightTerritoryIds, next.highlightTerritoryIds) ||
    prev.armyOrderSourceId !== next.armyOrderSourceId ||
    prev.fogOfWarEnabled !== next.fogOfWarEnabled ||
    prev.borderThickness !== next.borderThickness ||
    prev.seasonalSnowEnabled !== next.seasonalSnowEnabled ||
    prev.borderGlowEnabled !== next.borderGlowEnabled ||
    (prev.oceanSunGlintEnabled ?? true) !== (next.oceanSunGlintEnabled ?? true) ||
    prev.weatherMonth !== next.weatherMonth ||
    prev.internalBorderMinZoom !== next.internalBorderMinZoom
  ) {
    return false;
  }
  return (
    Math.abs(next.x - prev.x) <= safeMarginPx &&
    Math.abs(next.y - prev.y) <= safeMarginPx
  );
}

export function isBaseCanvasEligibleForDirtyPatch(
  prev: BaseCanvasCacheDeps | null,
  next: BaseCanvasCacheDeps,
  useAtlasForSettled: boolean
): boolean {
  if (useAtlasForSettled || !prev || next.mapMode === 'ECONOMIC') return false;
  return (
    prev.dimsKey === next.dimsKey &&
    Math.abs(prev.k - next.k) <= 1e-6 &&
    Math.abs(prev.x - next.x) <= OVERSCAN_PAN_SAFE_MARGIN_PX &&
    Math.abs(prev.y - next.y) <= OVERSCAN_PAN_SAFE_MARGIN_PX &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    (prev.oceanSunGlintEnabled ?? true) === (next.oceanSunGlintEnabled ?? true) &&
    prev.weatherMonth === next.weatherMonth &&
    prev.internalBorderMinZoom === next.internalBorderMinZoom
  );
}

export function isWorldAtlasEligibleForDirtyPatch(
  prev: WorldAtlasCacheDeps | null,
  next: WorldAtlasCacheDeps
): boolean {
  if (!prev || next.mapMode === 'ECONOMIC') return false;
  return (
    prev.dimsKey === next.dimsKey &&
    prev.atlasScale === next.atlasScale &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    (prev.oceanSunGlintEnabled ?? true) === (next.oceanSunGlintEnabled ?? true) &&
    prev.weatherMonth === next.weatherMonth &&
    prev.mapLabelDensity === next.mapLabelDensity &&
    prev.mapLabelScale === next.mapLabelScale &&
    prev.timelapseMode === next.timelapseMode &&
    prev.internalBorderMinZoom === next.internalBorderMinZoom
  );
}

export interface StaticLabelsCacheDeps {
  dimsKey: string;
  k: number;
  x: number;
  y: number;
  staticLabelsHash: number;
  ownershipRev: number;
  mapMode: MapMode;
  mapLabelDensity: MapLabelDensityOption;
  mapLabelScale: MapLabelScaleOption;
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId: string | null;
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  timelapseMode: boolean;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  useAtlasForSettled: boolean;
  needsAtlasOverlayLabels: boolean;
}

export function canReuseLabelsBufferWithOverscanPan(
  prev: StaticLabelsCacheDeps | null,
  next: StaticLabelsCacheDeps,
  hasActivePulses: boolean,
  safeMarginPx = OVERSCAN_PAN_SAFE_MARGIN_PX
): boolean {
  if (!prev || hasActivePulses) return false;
  if (
    prev.dimsKey !== next.dimsKey ||
    Math.abs(prev.k - next.k) > 1e-6 ||
    prev.staticLabelsHash !== next.staticLabelsHash ||
    prev.ownershipRev !== next.ownershipRev ||
    prev.mapMode !== next.mapMode ||
    prev.mapLabelDensity !== next.mapLabelDensity ||
    prev.mapLabelScale !== next.mapLabelScale ||
    prev.playerNationId !== next.playerNationId ||
    prev.selectedTerritoryId !== next.selectedTerritoryId ||
    prev.selectedArmyStackId !== next.selectedArmyStackId ||
    prev.armyOrderSourceId !== next.armyOrderSourceId ||
    prev.fogOfWarEnabled !== next.fogOfWarEnabled ||
    prev.timelapseMode !== next.timelapseMode ||
    prev.showConstructionBadgesOnMap !== next.showConstructionBadgesOnMap ||
    prev.showRecruitmentBadgesOnMap !== next.showRecruitmentBadgesOnMap ||
    prev.useAtlasForSettled !== next.useAtlasForSettled ||
    prev.needsAtlasOverlayLabels !== next.needsAtlasOverlayLabels
  ) {
    return false;
  }
  return (
    Math.abs(next.x - prev.x) <= safeMarginPx &&
    Math.abs(next.y - prev.y) <= safeMarginPx
  );
}

let lastStaticLabelsMemo: {
  territories: Record<string, Territory>;
  battles: ActiveBattle[];
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId: string | null;
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  hash: number;
} | null = null;

/**
 * Computes a deterministic hash of only the state that actually renders into
 * `labelsCanvas` (garrisons, army stacks, sieges, active battles, construction/recruit queues,
 * selection highlights). Unrelated daily ticks (treasury, inflation, AI diplomacy) yield
 * the exact same hash so `labelsCanvas` is skipped cleanly.
 */
const LABEL_HASH_STR_IDS = new Map<string, number>();
let nextLabelHashStrId = 1;
function internLabelHashStr(s: string): number {
  let id = LABEL_HASH_STR_IDS.get(s);
  if (id === undefined) {
    id = nextLabelHashStrId++;
    LABEL_HASH_STR_IDS.set(s, id);
  }
  return id;
}

export function computeStaticLabelsVisualHash(params: {
  territories: Record<string, Territory>;
  battles: ActiveBattle[];
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId: string | null;
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
}): number {
  const {
    territories,
    battles,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    selectedArmyStackId,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    showConstructionBadgesOnMap,
    showRecruitmentBadgesOnMap,
  } = params;

  if (
    lastStaticLabelsMemo &&
    lastStaticLabelsMemo.territories === territories &&
    lastStaticLabelsMemo.battles === battles &&
    lastStaticLabelsMemo.mapMode === mapMode &&
    lastStaticLabelsMemo.playerNationId === playerNationId &&
    lastStaticLabelsMemo.selectedTerritoryId === selectedTerritoryId &&
    lastStaticLabelsMemo.selectedArmyStackId === selectedArmyStackId &&
    lastStaticLabelsMemo.armyOrderSourceId === armyOrderSourceId &&
    lastStaticLabelsMemo.fogOfWarEnabled === fogOfWarEnabled &&
    (!fogOfWarEnabled || lastStaticLabelsMemo.visibleTerritoryIds === visibleTerritoryIds) &&
    lastStaticLabelsMemo.showConstructionBadgesOnMap === showConstructionBadgesOnMap &&
    lastStaticLabelsMemo.showRecruitmentBadgesOnMap === showRecruitmentBadgesOnMap
  ) {
    return lastStaticLabelsMemo.hash;
  }

  let h = 2166136261;
  const mixInt = (v: number) => {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
  };
  const mixStr = (s: string) => {
    mixInt(internLabelHashStr(s));
  };

  mixStr(mapMode);
  mixStr(playerNationId);
  mixStr(selectedTerritoryId || '');
  mixStr(selectedArmyStackId || '');
  mixStr(armyOrderSourceId || '');
  mixInt(fogOfWarEnabled ? 1 : 0);
  mixInt(showConstructionBadgesOnMap ? 1 : 0);
  mixInt(showRecruitmentBadgesOnMap ? 1 : 0);

  const isEconomic = mapMode === 'ECONOMIC';
  const isEconomicEfficiency = mapMode === 'ECONOMIC_EFFICIENCY';
  const isPopulationDensity = mapMode === 'POPULATION_DENSITY';
  const isResources = mapMode === 'RESOURCES';

  for (const id in territories) {
    const t = territories[id];
    mixInt(internLabelHashStr(t.ownerId));
    mixInt((t.garrison + 0.5) | 0);
    mixInt((t.rebelHeld ? 1 : 0) | (t.isOccupied ? 2 : 0));
    mixInt(t.unsuppliedDays ? (t.unsuppliedDays > 30 ? 30 : t.unsuppliedDays) : 0);
    if (fogOfWarEnabled) {
      mixInt(visibleTerritoryIds.has(id) ? 1 : 0);
    }
    const ownArmies = t.ownArmies;
    const ownCount = ownArmies ? ownArmies.length : 0;
    mixInt(ownCount);
    if (ownCount > 0 && ownArmies) {
      for (let i = 0; i < ownCount; i++) {
        const s = ownArmies[i];
        mixInt(internLabelHashStr(s.id));
        mixInt((s.troops + 0.5) | 0);
      }
    }
    const statArmies = t.stationedArmies;
    const statCount = statArmies ? statArmies.length : 0;
    mixInt(statCount);
    if (statCount > 0 && statArmies) {
      for (let i = 0; i < statCount; i++) {
        const s = statArmies[i];
        mixInt(internLabelHashStr(s.ownerId));
        mixInt((s.troops + 0.5) | 0);
      }
    }
    if (t.siege) {
      mixInt((t.siege.progress + 0.5) | 0);
      mixInt((t.siege.attackerTroops + 0.5) | 0);
    }
    if (showConstructionBadgesOnMap) {
      const cqArr = t.constructionQueue;
      const cq = cqArr ? cqArr.length : 0;
      mixInt(cq);
      if (cq > 0 && cqArr) {
        mixInt((cqArr[0].progressDays + 0.5) | 0);
      }
    }
    if (showRecruitmentBadgesOnMap) {
      const rqArr = t.recruitmentQueue;
      const rq = rqArr ? rqArr.length : 0;
      mixInt(rq);
      if (rq > 0 && rqArr) {
        mixInt((rqArr[0].progressDays + 0.5) | 0);
      }
    }
    if (isEconomic || isEconomicEfficiency) {
      mixInt(Math.round(t.baseGdp * 10));
      mixInt(Math.round((t.economyInvested ?? 0) * 10));
      mixInt(Math.round((t.populationGrowthInvested ?? 0) * 10));
      mixInt(Math.round((t.taxEfficiencyInvested ?? 0) * 10));
      mixInt(Math.round(t.population));
      if (isEconomicEfficiency) {
        mixInt(Math.round(t.unrest ?? 0));
        mixInt(Math.round(t.assimilation ?? 100));
      }
    } else if (isPopulationDensity) {
      mixInt(Math.round(t.population));
    } else if (isResources) {
      mixInt(internLabelHashStr(t.resource));
    }
  }

  mixInt(battles.length);
  for (let i = 0; i < battles.length; i++) {
    const b = battles[i];
    mixStr(b.id);
    mixStr(b.territoryId);
    mixInt(Math.round(b.attackerTroops));
    mixInt(Math.round(b.defenderTroops));
    mixInt(b.round | 0);
  }

  const hash = h >>> 0;
  lastStaticLabelsMemo = {
    territories,
    battles,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    selectedArmyStackId,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    showConstructionBadgesOnMap,
    showRecruitmentBadgesOnMap,
    hash,
  };
  return hash;
}
