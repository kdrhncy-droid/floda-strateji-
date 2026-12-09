import { geoEquirectangular, type GeoProjection } from 'd3-geo';
import { getBaseProjectionScale } from './spatialIndex';
import type { MapCameraTransform } from './worldAtlasViewport';

/**
 * Single source of truth for the flat rectangular world map projection.
 * Uses cylindrical equirectangular mapping so:
 * - The world has crisp flat horizontal/vertical boundaries (no curved dark void corners).
 * - Horizontal longitude wraps seamlessly with exact period `2 * Math.PI * baseScale`,
 *   letting players pan east past Russia/Pacific straight into Alaska & the Americas.
 */
export function createWorldMapProjection(
  width: number,
  height: number
): GeoProjection {
  const baseScale = getBaseProjectionScale(width, height);
  return geoEquirectangular()
    .scale(baseScale)
    .translate([width / 2, height / 2]);
}

/** Exact horizontal wrap period in unscaled world pixels for `createWorldMapProjection`. */
export function getWorldPeriodX(width: number, height: number): number {
  return 2 * Math.PI * getBaseProjectionScale(width, height);
}

/** Exact vertical world height (`-90°..+90°`) in unscaled world pixels. */
export function getWorldSpanY(width: number, height: number): number {
  return Math.PI * getBaseProjectionScale(width, height);
}

/**
 * Wraps any world-space `mapX` into the canonical `[width/2 - period/2, width/2 + period/2)` interval.
 * Guarantees clicks and hit-tests on horizontally wrapped copies (e.g., Americas to the right of Russia)
 * always map cleanly to the exact province polygon.
 */
export function wrapWorldX(
  mapX: number,
  width: number,
  height: number
): number {
  const period = getWorldPeriodX(width, height);
  const centerX = width / 2;
  const rel = mapX - centerX;
  const wrapped = ((((rel + period / 2) % period) + period) % period) - period / 2;
  return centerX + wrapped;
}

/**
 * Normalizes camera `transform.x` modulo `worldPeriodX * k` so infinite horizontal panning
 * stays numerically bounded while keeping the visual frame identical across the ±180° seam.
 */
export function wrapCameraTransformX(
  x: number,
  k: number,
  width: number,
  height: number
): number {
  const periodScreen = getWorldPeriodX(width, height) * k;
  if (!Number.isFinite(periodScreen) || periodScreen <= 1) return x;
  const anchorX = width / 2 - (width / 2) * k;
  const rel = x - anchorX;
  const wrapped =
    ((((rel + periodScreen / 2) % periodScreen) + periodScreen) % periodScreen) -
    periodScreen / 2;
  return anchorX + wrapped;
}

/**
 * Returns the horizontal world-space X shifts (`-period`, `0`, `+period`) whose projected
 * map copy overlaps `[0, viewportWidth]`. Away from the dateline at zoomed views this returns `[0]`.
 */
export function getVisibleWorldWrapOffsets(
  transform: MapCameraTransform,
  viewportWidth: number,
  worldWidth: number,
  worldHeight: number,
  extraPadPx = 0
): number[] {
  const period = getWorldPeriodX(worldWidth, worldHeight);
  const halfPeriod = period / 2;
  const centerX = worldWidth / 2;
  const offsets: number[] = [];

  for (const mult of [-1, 0, 1]) {
    const shift = mult * period;
    const minScreenX = (centerX - halfPeriod + shift) * transform.k + transform.x;
    const maxScreenX = (centerX + halfPeriod + shift) * transform.k + transform.x;
    if (maxScreenX >= -extraPadPx && minScreenX <= viewportWidth + extraPadPx) {
      offsets.push(shift);
    }
  }
  return offsets.length > 0 ? offsets : [0];
}
