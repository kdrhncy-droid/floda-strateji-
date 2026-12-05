import { geoContains, geoGraticule10, GeoProjection, geoPath } from 'd3-geo';
import RBush from 'rbush';
import { Territory } from '../types/game';
import { GeoCountryFeature } from '../engine/worldBuilder';

export interface SpatialFeatureItem {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  id: string;
  feature: GeoCountryFeature;
  /** screen-space bbox area — used for deterministic painter's order & smallest-polygon hit-testing */
  area?: number;
}

/** Deterministic painter's order: big polygons first, so enclaves / overlapping small provinces (e.g.
 *  Gibraltar `292` inside the coarse Cádiz polygon, injected islands) are always drawn ON TOP and
 *  can always be clicked. */
export function sortFeaturesForPainting(items: SpatialFeatureItem[]): SpatialFeatureItem[] {
  return items
    .map((item) => ({
      item,
      area: item.area ?? Math.abs((item.maxX - item.minX) * (item.maxY - item.minY)),
    }))
    .sort((a, b) => b.area - a.area)
    .map((x) => x.item);
}

export interface MapGeometryCache {
  dimsKey: string;
  paths: Record<string, Path2D>;
  landUnionPath?: Path2D | null;
  spherePath: Path2D | null;
  graticulePath: Path2D | null;
  spatialTree: RBush<SpatialFeatureItem>;
  featureWorldBounds?: Record<string, { width: number; height: number; area?: number }>;
}

function buildLandUnionPath2D(paths: Record<string, Path2D>): Path2D | null {
  if (typeof Path2D === 'undefined') return null;
  const union = new Path2D();
  let count = 0;
  for (const key in paths) {
    const p = paths[key];
    if (p && typeof union.addPath === 'function') {
      union.addPath(p);
      count++;
    }
  }
  return count > 0 ? union : null;
}

export function getBaseProjectionScale(width: number, height: number): number {
  return Math.max(150, Math.min(width / 4.2, height / 2.35));
}

/**
 * Builds a high-density 1°-sampled SVG path of the projected Earth boundary
 * (`lon = ±180°, lat = ±90°`). Unlike `geoPath({ type: 'Sphere' })`—which uses
 * coarse ~10° chords that cut slightly inside convex antimeridian curves—this
 * traces the exact curved Natural Earth globe silhouette without secant gaps.
 */
export function buildSmoothSphereSvgPath(projection: GeoProjection): string {
  const cmds: string[] = [];
  const pushPt = (lon: number, lat: number) => {
    const pt = projection([lon, lat]);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) return;
    const prefix = cmds.length === 0 ? 'M' : 'L';
    cmds.push(`${prefix}${pt[0].toFixed(2)},${pt[1].toFixed(2)}`);
  };

  for (let lat = -90; lat <= 90; lat += 1) {
    pushPt(-180, lat);
  }
  for (let lon = -176; lon <= 176; lon += 4) {
    pushPt(lon, 90);
  }
  for (let lat = 90; lat >= -90; lat -= 1) {
    pushPt(180, lat);
  }
  for (let lon = 176; lon >= -176; lon -= 4) {
    pushPt(lon, -90);
  }

  if (cmds.length === 0) return '';
  cmds.push('Z');
  return cmds.join('');
}

export function buildSmoothSpherePath2D(
  projection: GeoProjection
): Path2D | null {
  if (typeof Path2D === 'undefined') return null;
  const d = buildSmoothSphereSvgPath(projection);
  return d ? new Path2D(d) : null;
}

export function isProjectedPointInsideSphere(
  projection: GeoProjection,
  mapX: number,
  mapY: number
): boolean {
  const topPt = projection([0, 90]);
  const botPt = projection([0, -90]);
  if (topPt && botPt) {
    const minY = Math.min(topPt[1], botPt[1]);
    const maxY = Math.max(topPt[1], botPt[1]);
    if (mapY < minY - 0.5 || mapY > maxY + 0.5) return false;
  }
  const inv = projection.invert?.([mapX, mapY]);
  if (!inv || !Number.isFinite(inv[0]) || !Number.isFinite(inv[1])) {
    return false;
  }
  if (Math.abs(inv[1]) > 90.05) return false;
  const edgeW = projection([-180, inv[1]]);
  const edgeE = projection([180, inv[1]]);
  if (edgeW && edgeE) {
    if (mapX < edgeW[0] - 0.5 || mapX > edgeE[0] + 0.5) return false;
  }
  return Math.abs(inv[0]) <= 180.05;
}

let prewarmedGeometryCache: MapGeometryCache | null = null;

export function getPrewarmedMapGeometryCache(
  dimsKey: string
): MapGeometryCache | null {
  if (prewarmedGeometryCache && prewarmedGeometryCache.dimsKey === dimsKey) {
    return prewarmedGeometryCache;
  }
  return null;
}

export function clearPrewarmedMapGeometryCache(): void {
  prewarmedGeometryCache = null;
}

export async function prewarmMapGeometryCacheChunked(params: {
  dimsKey: string;
  features: GeoCountryFeature[];
  projection: GeoProjection;
  chunkSize: number;
  onProgress?: (fraction: number) => void;
  isCancelled?: () => boolean;
  yieldFrame: () => Promise<void>;
}): Promise<MapGeometryCache | null> {
  const {
    dimsKey,
    features,
    projection,
    chunkSize,
    onProgress,
    isCancelled,
    yieldFrame,
  } = params;

  if (prewarmedGeometryCache && prewarmedGeometryCache.dimsKey === dimsKey) {
    onProgress?.(1);
    return prewarmedGeometryCache;
  }

  const svgPathGen = geoPath(projection);
  const paths: Record<string, Path2D> = {};
  const featureWorldBounds: Record<string, { width: number; height: number; area?: number }> = {};
  const spatialTree = new RBush<SpatialFeatureItem>();
  const bulkItems: SpatialFeatureItem[] = [];
  const hasPath2D = typeof Path2D !== 'undefined';
  const safeChunk = Math.max(12, Math.round(chunkSize));
  const total = Math.max(1, features.length);

  for (let i = 0; i < features.length; i += safeChunk) {
    if (isCancelled?.()) return null;
    const end = Math.min(features.length, i + safeChunk);
    for (let j = i; j < end; j++) {
      const feat = features[j];
      if (!feat) continue;
      const dStr = svgPathGen(feat);
      if (!dStr) continue;
      if (hasPath2D) {
        paths[feat.id] = new Path2D(dStr);
      }

      const bounds = svgPathGen.bounds(feat);
      if (
        bounds &&
        Number.isFinite(bounds[0][0]) &&
        Number.isFinite(bounds[0][1]) &&
        Number.isFinite(bounds[1][0]) &&
        Number.isFinite(bounds[1][1])
      ) {
        const w = Math.abs(bounds[1][0] - bounds[0][0]);
        const h = Math.abs(bounds[1][1] - bounds[0][1]);
        const polyArea = svgPathGen.area(feat);
        featureWorldBounds[feat.id] = {
          width: w,
          height: h,
          area: Number.isFinite(polyArea) && polyArea > 0 ? polyArea : w * h * 0.6,
        };
        bulkItems.push({
          minX: bounds[0][0],
          minY: bounds[0][1],
          maxX: bounds[1][0],
          maxY: bounds[1][1],
          id: feat.id,
          feature: feat,
          area: w * h,
        });
      }
    }
    onProgress?.(Math.min(0.95, end / total));
    await yieldFrame();
  }

  if (isCancelled?.()) return null;
  spatialTree.load(bulkItems);

  const sphereStr =
    buildSmoothSphereSvgPath(projection) || svgPathGen({ type: 'Sphere' });
  const gratStr = svgPathGen(geoGraticule10());

  const built: MapGeometryCache = {
    dimsKey,
    paths,
    landUnionPath: hasPath2D ? buildLandUnionPath2D(paths) : null,
    spherePath: hasPath2D && sphereStr ? new Path2D(sphereStr) : null,
    graticulePath: hasPath2D && gratStr ? new Path2D(gratStr) : null,
    spatialTree,
    featureWorldBounds,
  };

  prewarmedGeometryCache = built;
  onProgress?.(1);
  return built;
}

export function buildMapGeometryCache(
  dimsKey: string,
  features: GeoCountryFeature[],
  projection: GeoProjection
): MapGeometryCache {
  if (prewarmedGeometryCache && prewarmedGeometryCache.dimsKey === dimsKey) {
    return prewarmedGeometryCache;
  }

  const svgPathGen = geoPath(projection);
  const paths: Record<string, Path2D> = {};
  const featureWorldBounds: Record<string, { width: number; height: number; area?: number }> = {};
  const spatialTree = new RBush<SpatialFeatureItem>();
  const bulkItems: SpatialFeatureItem[] = [];

  features.forEach((feat) => {
    const dStr = svgPathGen(feat);
    if (!dStr) return;
    paths[feat.id] = new Path2D(dStr);

    const bounds = svgPathGen.bounds(feat);
    if (
      bounds &&
      Number.isFinite(bounds[0][0]) &&
      Number.isFinite(bounds[0][1]) &&
      Number.isFinite(bounds[1][0]) &&
      Number.isFinite(bounds[1][1])
    ) {
      const w = Math.abs(bounds[1][0] - bounds[0][0]);
      const h = Math.abs(bounds[1][1] - bounds[0][1]);
      const polyArea = svgPathGen.area(feat);
      featureWorldBounds[feat.id] = {
        width: w,
        height: h,
        area: Number.isFinite(polyArea) && polyArea > 0 ? polyArea : w * h * 0.6,
      };
      bulkItems.push({
        minX: bounds[0][0],
        minY: bounds[0][1],
        maxX: bounds[1][0],
        maxY: bounds[1][1],
        id: feat.id,
        feature: feat,
        area: w * h,
      });
    }
  });

  spatialTree.load(bulkItems);

  const sphereStr =
    buildSmoothSphereSvgPath(projection) || svgPathGen({ type: 'Sphere' });
  const gratStr = svgPathGen(geoGraticule10());

  const built: MapGeometryCache = {
    dimsKey,
    paths,
    landUnionPath: buildLandUnionPath2D(paths),
    spherePath: sphereStr ? new Path2D(sphereStr) : null,
    graticulePath: gratStr ? new Path2D(gratStr) : null,
    spatialTree,
    featureWorldBounds,
  };
  prewarmedGeometryCache = built;
  return built;
}

export function queryVisibleFeatures(
  cache: MapGeometryCache,
  width: number,
  height: number,
  transform: { k: number; x: number; y: number }
): GeoCountryFeature[] {
  const pad = 40 / transform.k;
  const viewMinX = -transform.x / transform.k - pad;
  const viewMinY = -transform.y / transform.k - pad;
  const viewMaxX = (width - transform.x) / transform.k + pad;
  const viewMaxY = (height - transform.y) / transform.k + pad;

  return sortFeaturesForPainting(
    cache.spatialTree.search({
      minX: viewMinX,
      minY: viewMinY,
      maxX: viewMaxX,
      maxY: viewMaxY,
    })
  ).map((item) => item.feature);
}

export function hitTestTerritoryAtPoint(params: {
  cache: MapGeometryCache;
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  projection: GeoProjection;
  mapX: number;
  mapY: number;
  coords: [number, number];
  zoomK: number;
  allowProximityFallback?: boolean;
}): string | null {
  const {
    cache,
    territories,
    projection,
    mapX,
    mapY,
    coords,
    zoomK,
    allowProximityFallback = true,
  } = params;

  if (!isProjectedPointInsideSphere(projection, mapX, mapY)) {
    return null;
  }

  // 1. O(log N) RBush spatial query for candidate polygons containing [mapX, mapY].
  //    When several polygons contain the point (a small province nested in a coarse neighbour, e.g.
  //    Gibraltar inside Cádiz) the SMALLEST polygon wins — same rule the painter uses for stacking.
  const candidates = sortFeaturesForPainting(
    cache.spatialTree.search({
      minX: mapX - 2,
      minY: mapY - 2,
      maxX: mapX + 2,
      maxY: mapY + 2,
    })
  ).reverse();

  for (const item of candidates) {
    if (geoContains(item.feature, coords)) {
      return item.id;
    }
  }

  if (!allowProximityFallback) {
    return null;
  }

  // 2. Fallback: nearest island/small-province centroid within tap radius using RBush box
  const searchRadius = 38 / zoomK;
  const nearby = cache.spatialTree.search({
    minX: mapX - searchRadius,
    minY: mapY - searchRadius,
    maxX: mapX + searchRadius,
    maxY: mapY + searchRadius,
  });

  let bestId: string | null = null;
  let bestDist = searchRadius;

  nearby.forEach((item) => {
    const t = territories[item.id];
    if (!t) return;
    const pt = projection(t.centroid);
    if (!pt) return;
    const d = Math.hypot(pt[0] - mapX, pt[1] - mapY);
    if (d < bestDist) {
      bestDist = d;
      bestId = item.id;
    }
  });

  return bestId;
}
