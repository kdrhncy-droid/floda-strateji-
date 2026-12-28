import { GeoProjection } from 'd3-geo';
import { getBorderThicknessMultiplier } from '../engine/gameSettings';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import { renderOceanAndPolygons } from './mapPolygonRenderer';
import {
  MapGeometryCache,
  sortFeaturesForPainting,
  SpatialFeatureItem,
} from './spatialIndex';
import { isHoi4HybridMapActive } from './hoi4CartographyMode';
import { getActiveMapColorTheme } from './terrainCartographyRenderer';
import { MapCameraTransform } from './worldAtlasViewport';

export const MAX_DIRTY_PATCH_TERRITORIES = 12;

export interface WorldDirtyRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ProvincePatchSignature {
  hash: number;
  ownerId: string;
}

export type TerritoryPatchSnapshots = Record<string, ProvincePatchSignature>;

export interface DirtyTerritoryPatchPlan {
  dirtyIds: string[];
  needsFullRebuild: boolean;
}

const featureBoxCache = new WeakMap<
  MapGeometryCache,
  Map<string, WorldDirtyRect>
>();

function getFeatureWorldBoxes(
  cache: MapGeometryCache
): Map<string, WorldDirtyRect> {
  const cached = featureBoxCache.get(cache);
  if (cached) return cached;
  const map = new Map<string, WorldDirtyRect>();
  const items = cache.spatialTree.all();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    map.set(it.id, {
      minX: it.minX,
      minY: it.minY,
      maxX: it.maxX,
      maxY: it.maxY,
    });
  }
  featureBoxCache.set(cache, map);
  return map;
}

function buildWarEnemySetForPatch(
  wars: ActiveWar[] = [],
  playerNationId: string
): Set<string> {
  const enemies = new Set<string>();
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i];
    if (w.attackers.includes(playerNationId)) {
      for (const d of w.defenders) enemies.add(d);
    } else if (w.defenders.includes(playerNationId)) {
      for (const a of w.attackers) enemies.add(a);
    }
  }
  return enemies;
}

function buildWarScopeSignatureForOwner(
  wars: ActiveWar[] = [],
  ownerId: string,
  mapMode: MapMode,
  playerNationId: string
): number {
  if (mapMode !== 'WARS' && mapMode !== 'DIPLOMATIC' && mapMode !== 'POLITICAL') {
    return 0;
  }
  let code = 0;
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i];
    const inAtt = w.attackers.includes(ownerId);
    const inDef = w.defenders.includes(ownerId);
    if (!inAtt && !inDef) continue;
    code |= 1;
    const playerInAtt = w.attackers.includes(playerNationId);
    const playerInDef = w.defenders.includes(playerNationId);
    if ((inAtt && playerInDef) || (inDef && playerInAtt)) {
      code |= 2;
    }
  }
  return code;
}

/**
 * Captures compact per-province visual signatures (FNV-1a 32-bit int + ownerId)
 * so changes affecting <= 12 provinces trigger localized dirty-rect patching
 * instead of redrawing all 1,341+ provinces.
 */
export function buildTerritoryPatchSnapshots(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
}): TerritoryPatchSnapshots {
  const {
    territories,
    nations,
    wars = [],
    mapMode,
    playerNationId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    highlightTerritoryIds,
    fogOfWarEnabled,
    visibleTerritoryIds,
  } = params;

  const colorTheme = `${getActiveMapColorTheme()}${isHoi4HybridMapActive() ? '|HOI4' : ''}`;
  const multiSet =
    multiSelectedTerritoryIds && multiSelectedTerritoryIds.length > 0
      ? new Set(multiSelectedTerritoryIds)
      : null;
  const hiSet =
    highlightTerritoryIds && highlightTerritoryIds.length > 0
      ? new Set(highlightTerritoryIds)
      : null;
  const warEnemies = buildWarEnemySetForPatch(wars, playerNationId);

  const out: TerritoryPatchSnapshots = {};
  for (const id in territories) {
    const t = territories[id];
    const owner = nations[t.ownerId];
    let h = 2166136261;
    const mixInt = (v: number) => {
      h ^= v | 0;
      h = Math.imul(h, 16777619);
    };
    const mixStr = (s: string) => {
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      mixInt(0xff);
    };

    mixStr(colorTheme);
    mixStr(t.ownerId);
    mixStr(owner?.color || '');
    mixInt(t.isOccupied ? 1 : 0);
    if (t.isOccupied && t.occupiedById) {
      mixStr(t.occupiedById);
      mixStr(nations[t.occupiedById]?.color || '');
    }
    mixInt(t.rebelHeld ? 1 : 0);
    mixInt(t.isUnexplored ? 1 : 0);
    mixInt(t.isUnclaimed ? 1 : 0);
    if (t.colonizationProgress) {
      mixStr(t.colonizationProgress.nationId);
    }
    mixInt(!fogOfWarEnabled || visibleTerritoryIds.has(id) ? 1 : 0);
    mixInt(selectedTerritoryId === id ? 1 : 0);
    mixInt(multiSet?.has(id) ? 1 : 0);
    mixInt(hiSet?.has(id) ? 1 : 0);
    mixInt(t.ownerId !== playerNationId && warEnemies.has(t.ownerId) ? 1 : 0);
    mixInt(buildWarScopeSignatureForOwner(wars, t.ownerId, mapMode, playerNationId));

    if (mapMode === 'MILITARY') {
      mixInt(Math.round(t.garrison / 100));
      mixInt(Math.round(t.unrest));
    } else if (mapMode === 'RELIGION') {
      mixStr(t.religion || '');
    } else if (mapMode === 'CULTURE') {
      mixStr(t.culture || '');
    } else if (mapMode === 'ASSIMILATION') {
      mixInt(Math.round(t.assimilation ?? 100));
      mixInt(t.isAssimilating ? 1 : 0);
    } else if (mapMode === 'RESOURCES') {
      mixStr(t.resource);
    }

    out[id] = {
      hash: h >>> 0,
      ownerId: t.ownerId,
    };
  }
  return out;
}

/**
 * Diffs two territory signature snapshots and returns localized dirty province IDs,
 * flagging `needsFullRebuild = true` whenever > `maxDirtyCount` provinces change
 * or any map topology key changes.
 */
export function collectDirtyTerritoryPatchPlan(params: {
  prevSnapshots: TerritoryPatchSnapshots | null;
  nextSnapshots: TerritoryPatchSnapshots;
  territories: Record<string, Territory>;
  expandNeighborsOnOwnerChange?: boolean;
  maxDirtyCount?: number;
}): DirtyTerritoryPatchPlan {
  const {
    prevSnapshots,
    nextSnapshots,
    territories,
    expandNeighborsOnOwnerChange = true,
    maxDirtyCount = MAX_DIRTY_PATCH_TERRITORIES,
  } = params;

  if (!prevSnapshots) {
    return { dirtyIds: [], needsFullRebuild: true };
  }

  const changedSet = new Set<string>();
  const ownerChangedIds: string[] = [];

  for (const id in nextSnapshots) {
    const prev = prevSnapshots[id];
    const next = nextSnapshots[id];
    if (!prev) {
      return { dirtyIds: [], needsFullRebuild: true };
    }
    if (prev.hash !== next.hash) {
      changedSet.add(id);
      if (prev.ownerId !== next.ownerId) {
        ownerChangedIds.push(id);
      }
      if (changedSet.size > maxDirtyCount) {
        return { dirtyIds: [], needsFullRebuild: true };
      }
    }
  }

  for (const id in prevSnapshots) {
    if (!(id in nextSnapshots)) {
      return { dirtyIds: [], needsFullRebuild: true };
    }
  }

  if (expandNeighborsOnOwnerChange && ownerChangedIds.length > 0) {
    for (let i = 0; i < ownerChangedIds.length; i++) {
      const t = territories[ownerChangedIds[i]];
      if (!t?.neighbors) continue;
      for (let j = 0; j < t.neighbors.length; j++) {
        changedSet.add(t.neighbors[j]);
        if (changedSet.size > maxDirtyCount) {
          return { dirtyIds: [], needsFullRebuild: true };
        }
      }
    }
  }

  return {
    dirtyIds: Array.from(changedSet),
    needsFullRebuild: false,
  };
}

/**
 * Clusters changed province world-space bounding boxes into minimal disjoint
 * dirty rectangles so distant updates (e.g., Lisbon + Tokyo) patch in two tiny
 * rects rather than spanning the whole continent in between.
 */
export function computeWorldDirtyRects(params: {
  territoryIds: string[];
  cache: MapGeometryCache;
  padWorldPx?: number;
  mergeGapWorldPx?: number;
}): WorldDirtyRect[] {
  const {
    territoryIds,
    cache,
    padWorldPx = 8,
    mergeGapWorldPx = 18,
  } = params;
  if (territoryIds.length === 0) return [];

  const boxMap = getFeatureWorldBoxes(cache);
  const rects: WorldDirtyRect[] = [];

  for (let i = 0; i < territoryIds.length; i++) {
    const b = boxMap.get(territoryIds[i]);
    if (!b) continue;
    rects.push({
      minX: b.minX - padWorldPx,
      minY: b.minY - padWorldPx,
      maxX: b.maxX + padWorldPx,
      maxY: b.maxY + padWorldPx,
    });
  }
  if (rects.length <= 1) return rects;

  let merged = true;
  while (merged && rects.length > 1) {
    merged = false;
    outer: for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const overlaps =
          a.minX <= b.maxX + mergeGapWorldPx &&
          a.maxX + mergeGapWorldPx >= b.minX &&
          a.minY <= b.maxY + mergeGapWorldPx &&
          a.maxY + mergeGapWorldPx >= b.minY;
        if (overlaps) {
          rects[i] = {
            minX: Math.min(a.minX, b.minX),
            minY: Math.min(a.minY, b.minY),
            maxX: Math.max(a.maxX, b.maxX),
            maxY: Math.max(a.maxY, b.maxY),
          };
          rects.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }

  return rects;
}

/**
 * Re-renders ONLY the intersected spatial clusters inside strict pixel clips on
 * either the Tier-1 World Atlas or Tier-2 High-Zoom `baseCanvas`.
 */
export function executeDirtyRectCanvasPatches(params: {
  ctx: CanvasRenderingContext2D;
  logicalWidth: number;
  logicalHeight: number;
  transforms: MapCameraTransform[];
  dprScale: number;
  dirtyRects: WorldDirtyRect[];
  cache: MapGeometryCache;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  projection: GeoProjection;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  classifiedBorders: ClassifiedBorderMap | null;
  borderThickness: 'THIN' | 'NORMAL' | 'BOLD';
  seasonalSnowEnabled: boolean;
  borderGlowEnabled: boolean;
  oceanSunGlintEnabled?: boolean;
  tick: number;
  gameMode?: GameModeId;
  lodZoomK?: number;
  internalBorderMinZoom?: number;
}): number {
  const {
    ctx,
    logicalWidth,
    logicalHeight,
    transforms,
    dprScale,
    dirtyRects,
    cache,
    territories,
    nations,
    relations,
    wars,
    movements,
    projection,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    highlightTerritoryIds,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    classifiedBorders,
    borderThickness,
    seasonalSnowEnabled,
    borderGlowEnabled,
    oceanSunGlintEnabled = true,
    tick,
    gameMode,
    lodZoomK,
    internalBorderMinZoom,
  } = params;

  if (dirtyRects.length === 0 || transforms.length === 0) return 0;

  let patchedRects = 0;
  const borderMult = getBorderThicknessMultiplier(borderThickness);

  for (let rIdx = 0; rIdx < dirtyRects.length; rIdx++) {
    const r = dirtyRects[rIdx];
    const queryMargin = 14 / Math.max(1, transforms[0].k);
    const hitItems: SpatialFeatureItem[] = cache.spatialTree.search({
      minX: r.minX - queryMargin,
      minY: r.minY - queryMargin,
      maxX: r.maxX + queryMargin,
      maxY: r.maxY + queryMargin,
    });
    const sortedFeatures: GeoCountryFeature[] =
      sortFeaturesForPainting(hitItems).map((it) => it.feature);

    for (let tIdx = 0; tIdx < transforms.length; tIdx++) {
      const tr = transforms[tIdx];
      const padScreen = 4;
      const sx0 = Math.max(0, Math.floor(r.minX * tr.k + tr.x - padScreen));
      const sy0 = Math.max(0, Math.floor(r.minY * tr.k + tr.y - padScreen));
      const sx1 = Math.min(
        logicalWidth,
        Math.ceil(r.maxX * tr.k + tr.x + padScreen)
      );
      const sy1 = Math.min(
        logicalHeight,
        Math.ceil(r.maxY * tr.k + tr.y + padScreen)
      );
      const sw = sx1 - sx0;
      const sh = sy1 - sy0;
      if (sw <= 0 || sh <= 0) continue;

      ctx.save();
      ctx.setTransform(dprScale, 0, 0, dprScale, 0, 0);
      ctx.beginPath();
      ctx.rect(sx0, sy0, sw, sh);
      ctx.clip();
      ctx.fillStyle = '#0c151e';
      ctx.fillRect(sx0, sy0, sw, sh);

      renderOceanAndPolygons({
        ctx,
        width: logicalWidth,
        height: logicalHeight,
        transform: tr,
        cache,
        visibleFeatures: sortedFeatures,
        territories,
        nations,
        relations,
        wars,
        movements,
        projection,
        mapMode,
        playerNationId,
        selectedTerritoryId,
        multiSelectedTerritoryIds,
        highlightTerritoryIds,
        armyOrderSourceId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        classifiedBorders,
        borderThicknessMultiplier: borderMult,
        seasonalSnowEnabled,
        borderGlowEnabled,
        oceanSunGlintEnabled,
        tick,
        gameMode,
        lodZoomK,
        internalBorderMinZoom,
        skipBackdropFill: tIdx > 0,
      });

      ctx.restore();
      patchedRects += 1;
    }
  }

  return patchedRects;
}
