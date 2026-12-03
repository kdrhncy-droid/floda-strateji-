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
export const WORLD_ATLAS_MAX_ZOOM = 2.8;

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
  weatherMonth: number;
  mapLabelDensity: MapLabelDensityOption;
  mapLabelScale: MapLabelScaleOption;
  timelapseMode: boolean;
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
  const pad = 24;
  const aMinX = Math.floor(minX - pad);
  const aMaxX = Math.ceil(maxX + pad);
  const aMinY = Math.floor(minY - pad);
  const aMaxY = Math.ceil(maxY + pad);
  const worldW = Math.max(1, aMaxX - aMinX);
  const worldH = Math.max(1, aMaxY - aMinY);

  const desiredScale = Math.min(2.5, Math.max(1.85, dpr * 1.45));
  const safeScale = Math.max(
    0.5,
    Math.min(
      desiredScale,
      maxCanvasDim / worldW,
      maxCanvasDim / worldH
    )
  );
  // Quantize to 2 decimals so minor DPR noise never invalidates the atlas
  const atlasScale = Math.round(safeScale * 100) / 100;
  const pixelW = Math.max(1, Math.round(worldW * atlasScale));
  const pixelH = Math.max(1, Math.round(worldH * atlasScale));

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
    prev.multiSelectedTerritoryIds === next.multiSelectedTerritoryIds &&
    prev.highlightTerritoryIds === next.highlightTerritoryIds &&
    prev.armyOrderSourceId === next.armyOrderSourceId &&
    prev.fogOfWarEnabled === next.fogOfWarEnabled &&
    prev.borderThickness === next.borderThickness &&
    prev.seasonalSnowEnabled === next.seasonalSnowEnabled &&
    prev.borderGlowEnabled === next.borderGlowEnabled &&
    prev.weatherMonth === next.weatherMonth &&
    prev.mapLabelDensity === next.mapLabelDensity &&
    prev.mapLabelScale === next.mapLabelScale &&
    prev.timelapseMode === next.timelapseMode
  );
}
