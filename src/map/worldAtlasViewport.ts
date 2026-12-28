import {
  BorderThicknessOption,
  MapLabelDensityOption,
  MapLabelScaleOption,
} from '../engine/gameSettings';
import { MapMode } from '../types/game';

/**
 * Maximum camera zoom (`transform.k`) at which the pre-rendered World-Space Atlas
 * (`worldAtlasCanvasRef`) serves pan & zoom frames via a single `<0.2ms` `ctx.drawImage`.
 * Above this zoom, crisp viewport-local `baseCanvas` + `labelsCanvas` take over while
 * active drags still blit via pixel offsets until release / 80ms settle.
 */
export const WORLD_ATLAS_MAX_ZOOM = 1.35;

/** Idle settle delay (ms) after pointer/wheel motion stops before high-zoom buffers re-render. */
export const MAP_INTERACTION_SETTLE_MS = 80;

export interface MapCameraTransform {
  k: number;
  x: number;
  y: number;
}

export interface WorldAtlasMetrics {
  minX: number;
  minY: number;
  worldW: number;
  worldH: number;
  atlasScale: number;
  pixelW: number;
  pixelH: number;
  atlasTransform: MapCameraTransform;
}

export interface WorldAtlasCacheDeps {
  dimsKey: string;
  atlasScale: number;
  visualHash: number;
  ownershipRev: number;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  borderThickness: BorderThicknessOption;
  seasonalSnowEnabled: boolean;
  borderGlowEnabled: boolean;
  oceanSunGlintEnabled?: boolean;
  weatherMonth: number;
  mapLabelDensity: MapLabelDensityOption;
  mapLabelScale: MapLabelScaleOption;
  timelapseMode: boolean;
  internalBorderMinZoom?: number;
}

export function shouldUseWorldAtlas(
  transformK: number,
  mapMode: MapMode
): boolean {
  return transformK <= WORLD_ATLAS_MAX_ZOOM && mapMode !== 'ECONOMIC';
}

/**
 * Computes World-Space offscreen atlas dimensions & transform for a projected globe bounding box.
 * Targets ~2x world resolution clamped within `maxCanvasDim` so mobile/desktop GPU limits are respected.
 */
export function computeWorldAtlasMetrics(params: {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  dpr: number;
  maxCanvasDim?: number;
}): WorldAtlasMetrics {
  const { minX, maxX, minY, maxY, dpr, maxCanvasDim = 3840 } = params;
  const padY = 16;
  const aMinX = minX;
  const aMaxX = maxX;
  const aMinY = Math.floor(minY - padY);
  const aMaxY = Math.ceil(maxY + padY);
  const worldW = Math.max(1, aMaxX - aMinX);
  const worldH = Math.max(1, aMaxY - aMinY);

  const desiredScale = Math.min(2.9, Math.max(2.0, dpr * 1.6));
  const safeScale = Math.max(
    0.5,
    Math.min(
      desiredScale,
      maxCanvasDim / worldW,
      maxCanvasDim / worldH
    )
  );
  // Quantize downward to 2 decimals so minor DPR noise never invalidates the atlas
  // and resulting pixel dimensions never exceed maxCanvasDim.
  const atlasScale = Math.max(0.5, Math.floor(safeScale * 100) / 100);
  const pixelW = Math.max(1, Math.min(maxCanvasDim, Math.round(worldW * atlasScale)));
  const pixelH = Math.max(1, Math.min(maxCanvasDim, Math.round(worldH * atlasScale)));

  return {
    minX: aMinX,
    minY: aMinY,
    worldW,
    worldH,
    atlasScale,
    pixelW,
    pixelH,
    atlasTransform: {
      k: atlasScale,
      x: -aMinX * atlasScale,
      y: -aMinY * atlasScale,
    },
  };
}

/**
 * Computes exact destination rectangle (in CSS screen pixels) for blitting the World-Space Atlas
 * onto the main viewport canvas at any camera transform `{ k, x, y }`.
 */
export function computeWorldAtlasBlitRect(
  metrics: Pick<WorldAtlasMetrics, 'minX' | 'minY' | 'worldW' | 'worldH'>,
  transform: MapCameraTransform
): { destX: number; destY: number; destW: number; destH: number } {
  return {
    destX: metrics.minX * transform.k + transform.x,
    destY: metrics.minY * transform.k + transform.y,
    destW: metrics.worldW * transform.k,
    destH: metrics.worldH * transform.k,
  };
}

export const BASE_CANVAS_OVERSCAN_PX = 180;

/**
 * Computes exact CSS-pixel offset & scaled size to shift an existing viewport-space
 * `baseCanvas` / `labelsCanvas` (rendered at `cachedTransform`) into `liveTransform`
 * during active drag/pinch/wheel gestures without re-rendering polygons or labels.
 */
export function computeCachedCanvasOffsetRect(
  cachedTransform: MapCameraTransform,
  liveTransform: MapCameraTransform,
  viewportWidth: number,
  viewportHeight: number
): {
  offsetX: number;
  offsetY: number;
  scaledW: number;
  scaledH: number;
  scaleRatio: number;
} {
  const safeCachedK = Math.max(0.0001, cachedTransform.k);
  const scaleRatio = liveTransform.k / safeCachedK;
  return {
    offsetX: liveTransform.x - cachedTransform.x * scaleRatio,
    offsetY: liveTransform.y - cachedTransform.y * scaleRatio,
    scaledW: viewportWidth * scaleRatio,
    scaledH: viewportHeight * scaleRatio,
    scaleRatio,
  };
}

/**
 * Computes exact CSS-pixel destination rect for an overscan-padded `baseCanvas`
 * (`viewport + 2 * overscanPx` on both axes) during active pan/zoom-out so left/right
 * edges stay seamlessly covered without exposing the lower-resolution World Atlas.
 */
export function computeOverscanCanvasOffsetRect(
  cachedTransform: MapCameraTransform,
  liveTransform: MapCameraTransform,
  viewportWidth: number,
  viewportHeight: number,
  overscanPx: number
): {
  offsetX: number;
  offsetY: number;
  scaledW: number;
  scaledH: number;
  scaleRatio: number;
} {
  const base = computeCachedCanvasOffsetRect(
    cachedTransform,
    liveTransform,
    viewportWidth + overscanPx * 2,
    viewportHeight + overscanPx * 2
  );
  return {
    offsetX: base.offsetX - overscanPx * base.scaleRatio,
    offsetY: base.offsetY - overscanPx * base.scaleRatio,
    scaledW: base.scaledW,
    scaledH: base.scaledH,
    scaleRatio: base.scaleRatio,
  };
}

/**
 * Value-based string array comparator so fresh empty arrays (`[]`) or identical
 * selection/highlight lists never invalidate cached World Atlas or Base canvases.
 */
export function sameStringArray(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined
): boolean {
  if (a === b) return true;
  const lenA = a?.length ?? 0;
  const lenB = b?.length ?? 0;
  if (lenA !== lenB) return false;
  if (lenA === 0) return true;
  for (let i = 0; i < lenA; i++) {
    if (a![i] !== b![i]) return false;
  }
  return true;
}

/**
 * Determines whether the offscreen `labelsCanvas` (city labels, army plates, sieges,
 * production badges, resource badges) has nothing to draw at the current zoom/mode.
 * Skipping it when zoomed out eliminates per-tick full-canvas clears and 1,341-province scans at 1x speed.
 */
export function shouldSkipStaticLabelsBuffer(params: {
  transformK: number;
  capitalNameMinZoom: number;
  playerArmyMinZoom: number;
  mapMode: MapMode;
  selectedTerritoryId: string | null;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
}): boolean {
  if (params.selectedTerritoryId) return false;
  if (params.showConstructionBadgesOnMap || params.showRecruitmentBadgesOnMap) {
    return false;
  }
  if (params.mapMode === 'ECONOMIC' || params.mapMode === 'RESOURCES') {
    return false;
  }
  if (
    (params.mapMode === 'ECONOMIC_EFFICIENCY' ||
      params.mapMode === 'POPULATION_DENSITY') &&
    params.transformK >= 1.35
  ) {
    return false;
  }
  return (
    params.transformK < params.capitalNameMinZoom &&
    params.transformK < params.playerArmyMinZoom
  );
}

/**
 * Pure cache-reuse comparator for `worldAtlasCanvasRef`.
 * Critically NEVER checks `transform.x`, `transform.y`, or `transform.k` — panning and zooming
 * in world/regional view must NEVER rebuild the World Atlas!
 */
export function canReuseWorldAtlasCache(
  prev: WorldAtlasCacheDeps | null,
  next: WorldAtlasCacheDeps
): boolean {
  if (!prev) return false;
  return (
    prev.dimsKey === next.dimsKey &&
    prev.atlasScale === next.atlasScale &&
    prev.visualHash === next.visualHash &&
    prev.ownershipRev === next.ownershipRev &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.selectedTerritoryId === next.selectedTerritoryId &&
    sameStringArray(prev.multiSelectedTerritoryIds, next.multiSelectedTerritoryIds) &&
    sameStringArray(prev.highlightTerritoryIds, next.highlightTerritoryIds) &&
    prev.armyOrderSourceId === next.armyOrderSourceId &&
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

export interface BaseCanvasCacheDeps {
  dimsKey: string;
  k: number;
  x: number;
  y: number;
  visualHash: number;
  mapMode: MapMode;
  playerNationId: string;
  selectedTerritoryId: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  borderThickness: BorderThicknessOption;
  seasonalSnowEnabled: boolean;
  borderGlowEnabled: boolean;
  oceanSunGlintEnabled?: boolean;
  weatherMonth: number;
  internalBorderMinZoom?: number;
}

export function isBackgroundTickAtlasChangeOnly(
  prev: WorldAtlasCacheDeps | null,
  next: WorldAtlasCacheDeps,
  speed: number
): boolean {
  if (!prev || speed <= 0) return false;
  return (
    prev.dimsKey === next.dimsKey &&
    prev.atlasScale === next.atlasScale &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.selectedTerritoryId === next.selectedTerritoryId &&
    sameStringArray(prev.multiSelectedTerritoryIds, next.multiSelectedTerritoryIds) &&
    sameStringArray(prev.highlightTerritoryIds, next.highlightTerritoryIds) &&
    prev.armyOrderSourceId === next.armyOrderSourceId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    (prev.oceanSunGlintEnabled ?? true) === (next.oceanSunGlintEnabled ?? true) &&
    prev.timelapseMode === next.timelapseMode &&
    prev.internalBorderMinZoom === next.internalBorderMinZoom
  );
}

export function canReuseBaseCanvasCache(
  prev: BaseCanvasCacheDeps | null,
  next: BaseCanvasCacheDeps,
  useAtlasForSettled: boolean
): boolean {
  if (useAtlasForSettled || !prev || next.mapMode === 'ECONOMIC') return false;
  return (
    prev.dimsKey === next.dimsKey &&
    prev.k === next.k &&
    prev.x === next.x &&
    prev.y === next.y &&
    prev.visualHash === next.visualHash &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.selectedTerritoryId === next.selectedTerritoryId &&
    sameStringArray(prev.multiSelectedTerritoryIds, next.multiSelectedTerritoryIds) &&
    sameStringArray(prev.highlightTerritoryIds, next.highlightTerritoryIds) &&
    prev.armyOrderSourceId === next.armyOrderSourceId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    (prev.oceanSunGlintEnabled ?? true) === (next.oceanSunGlintEnabled ?? true) &&
    prev.weatherMonth === next.weatherMonth &&
    prev.internalBorderMinZoom === next.internalBorderMinZoom
  );
}

export function isBackgroundTickBaseChangeOnly(
  prev: BaseCanvasCacheDeps | null,
  next: BaseCanvasCacheDeps,
  useAtlasForSettled: boolean,
  speed: number
): boolean {
  if (useAtlasForSettled || !prev || speed <= 0 || next.mapMode === 'ECONOMIC') {
    return false;
  }
  return (
    prev.dimsKey === next.dimsKey &&
    prev.k === next.k &&
    prev.x === next.x &&
    prev.y === next.y &&
    prev.mapMode === next.mapMode &&
    prev.playerNationId === next.playerNationId &&
    prev.selectedTerritoryId === next.selectedTerritoryId &&
    sameStringArray(prev.multiSelectedTerritoryIds, next.multiSelectedTerritoryIds) &&
    sameStringArray(prev.highlightTerritoryIds, next.highlightTerritoryIds) &&
    prev.armyOrderSourceId === next.armyOrderSourceId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    (prev.oceanSunGlintEnabled ?? true) === (next.oceanSunGlintEnabled ?? true) &&
    prev.weatherMonth === next.weatherMonth &&
    prev.internalBorderMinZoom === next.internalBorderMinZoom
  );
}

export function isOnlySelectedLabelZoomedOut(params: {
  selectedTerritoryId: string | null;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  mapMode: MapMode;
  transformK: number;
  capitalNameMinZoom: number;
  playerArmyMinZoom: number;
}): boolean {
  return (
    Boolean(params.selectedTerritoryId) &&
    !params.showConstructionBadgesOnMap &&
    !params.showRecruitmentBadgesOnMap &&
    params.mapMode !== 'ECONOMIC' &&
    params.mapMode !== 'RESOURCES' &&
    params.transformK < params.capitalNameMinZoom &&
    params.transformK < params.playerArmyMinZoom
  );
}

export function blitSettledMapLayer(params: {
  ctx: CanvasRenderingContext2D;
  frameTransform: MapCameraTransform;
  isInteracting: boolean;
  isMobileViewport: boolean;
  speed: number;
  mapMode: MapMode;
  dimsKey: string;
  width: number;
  height: number;
  pixelW: number;
  pixelH: number;
  dpr: number;
  baseOverscan: number;
  basePixelW: number;
  basePixelH: number;
  baseCanvas: HTMLCanvasElement;
  baseDeps: BaseCanvasCacheDeps | null;
  atlasCanvas: HTMLCanvasElement | null;
  atlasMetrics: WorldAtlasMetrics | null;
  atlasMapMode?: MapMode;
}): boolean {
  const {
    ctx,
    frameTransform,
    isInteracting,
    isMobileViewport,
    speed,
    mapMode,
    dimsKey,
    width,
    height,
    pixelW,
    pixelH,
    dpr,
    baseOverscan,
    basePixelW,
    basePixelH,
    baseCanvas,
    baseDeps,
    atlasCanvas,
    atlasMetrics,
    atlasMapMode,
  } = params;

  const drawAtlas = (quality: ImageSmoothingQuality) => {
    if (!atlasCanvas || !atlasMetrics) return;
    const blit = computeWorldAtlasBlitRect(atlasMetrics, frameTransform);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = quality;
    const tileW = blit.destW;
    for (const mult of [-1, 0, 1]) {
      const rawLeft = blit.destX + mult * tileW;
      const rawRight = blit.destX + (mult + 1) * tileW;
      if (rawRight < -2 || rawLeft > width + 2) continue;
      const snapLeft = Math.floor(rawLeft);
      const snapRight = Math.ceil(rawRight);
      ctx.drawImage(
        atlasCanvas,
        0,
        0,
        atlasMetrics.pixelW,
        atlasMetrics.pixelH,
        snapLeft,
        blit.destY,
        Math.max(1, snapRight - snapLeft),
        blit.destH
      );
    }
  };

  if (atlasCanvas && atlasMetrics && shouldUseWorldAtlas(frameTransform.k, mapMode)) {
    drawAtlas(isInteracting || speed >= 4 ? 'medium' : 'high');
    return true;
  }

  const canOffsetBase = baseDeps !== null && baseDeps.dimsKey === dimsKey;
  if (isInteracting && atlasCanvas && atlasMetrics && atlasMapMode === mapMode) {
    drawAtlas(isMobileViewport ? 'medium' : 'high');
  }

  if (canOffsetBase && baseDeps) {
    if (
      baseDeps.k === frameTransform.k &&
      baseDeps.x === frameTransform.x &&
      baseDeps.y === frameTransform.y
    ) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(
        baseCanvas,
        Math.round(baseOverscan * dpr),
        Math.round(baseOverscan * dpr),
        pixelW,
        pixelH,
        0,
        0,
        pixelW,
        pixelH
      );
      ctx.restore();
    } else {
      const rect = computeOverscanCanvasOffsetRect(
        { k: baseDeps.k, x: baseDeps.x, y: baseDeps.y },
        frameTransform,
        width,
        height,
        baseOverscan
      );
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = isInteracting ? 'medium' : 'high';
      ctx.drawImage(
        baseCanvas,
        0,
        0,
        basePixelW,
        basePixelH,
        rect.offsetX,
        rect.offsetY,
        rect.scaledW,
        rect.scaledH
      );
    }
  } else if (atlasCanvas && atlasMetrics) {
    drawAtlas(isInteracting || speed >= 4 ? 'medium' : 'high');
  }
  return false;
}
