import { geoGraticule10, GeoProjection, geoPath } from 'd3-geo';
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
        const safeArea = Number.isFinite(polyArea) && polyArea > 0 ? polyArea : w * h * 0.6;
        featureWorldBounds[feat.id] = {
          width: w,
          height: h,
          area: safeArea,
        };
        bulkItems.push({
          minX: bounds[0][0],
          minY: bounds[0][1],
          maxX: bounds[1][0],
          maxY: bounds[1][1],
          id: feat.id,
          feature: feat,
          area: safeArea,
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
      const safeArea = Number.isFinite(polyArea) && polyArea > 0 ? polyArea : w * h * 0.6;
      featureWorldBounds[feat.id] = {
        width: w,
        height: h,
        area: safeArea,
      };
      bulkItems.push({
        minX: bounds[0][0],
        minY: bounds[0][1],
        maxX: bounds[1][0],
        maxY: bounds[1][1],
        id: feat.id,
        feature: feat,
        area: safeArea,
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

let hitTestCtxSingleton: CanvasRenderingContext2D | null | undefined;

function getHitTestCanvasCtx(): CanvasRenderingContext2D | null {
  if (hitTestCtxSingleton !== undefined) return hitTestCtxSingleton;
  if (typeof document === 'undefined') {
    hitTestCtxSingleton = null;
    return null;
  }
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  hitTestCtxSingleton = ctx;
  return ctx;
}

function pointInProjectedRing(
  ring: number[][],
  projection: GeoProjection,
  mapX: number,
  mapY: number
): boolean {
  const n = ring.length;
  if (n < 3) return false;
  let inside = false;
  let prev = projection([ring[n - 1][0], ring[n - 1][1]]);
  for (let i = 0; i < n; i++) {
    const cur = projection([ring[i][0], ring[i][1]]);
    if (cur && prev) {
      const xi = cur[0];
      const yi = cur[1];
      const xj = prev[0];
      const yj = prev[1];
      if (
        Math.abs(xi - xj) < 250 &&
        yi > mapY !== yj > mapY &&
        mapX < ((xj - xi) * (mapY - yi)) / (yj - yi) + xi
      ) {
        inside = !inside;
      }
    }
    prev = cur;
  }
  return inside;
}

function pointInProjectedFeature(
  feat: GeoCountryFeature,
  projection: GeoProjection,
  mapX: number,
  mapY: number
): boolean {
  const geom = feat.geometry;
  if (!geom) return false;
  if (geom.type === 'Polygon') {
    const rings = geom.coordinates;
    if (!rings.length || !pointInProjectedRing(rings[0], projection, mapX, mapY)) {
      return false;
    }
    for (let h = 1; h < rings.length; h++) {
      if (pointInProjectedRing(rings[h], projection, mapX, mapY)) return false;
    }
    return true;
  }
  if (geom.type === 'MultiPolygon') {
    for (let p = 0; p < geom.coordinates.length; p++) {
      const rings = geom.coordinates[p];
      if (!rings.length || !pointInProjectedRing(rings[0], projection, mapX, mapY)) {
        continue;
      }
      let inHole = false;
      for (let h = 1; h < rings.length; h++) {
        if (pointInProjectedRing(rings[h], projection, mapX, mapY)) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
  }
  return false;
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
    zoomK,
    allowProximityFallback = true,
  } = params;

  if (!isProjectedPointInsideSphere(projection, mapX, mapY)) {
    return null;
  }

  // 1. O(log N) RBush spatial query for candidate polygons whose bbox contains [mapX, mapY].
  //    Smallest polygon wins first — matching painter's order for enclaves & islands.
  const eps = 0.5 / Math.max(1, zoomK);
  const candidates = sortFeaturesForPainting(
    cache.spatialTree.search({
      minX: mapX - eps,
      minY: mapY - eps,
      maxX: mapX + eps,
      maxY: mapY + eps,
    })
  ).reverse();

  // Exact 2D pixel-identical hit-test against the exact Path2D drawn on the canvas
  // (falls back to exact 2D projected planar ray-cast in headless/Node environments).
  const hitCtx = getHitTestCanvasCtx();
  for (const item of candidates) {
    const path2d = cache.paths[item.id];
    if (hitCtx && path2d) {
      if (hitCtx.isPointInPath(path2d, mapX, mapY, 'evenodd')) {
        return item.id;
      }
    } else if (pointInProjectedFeature(item.feature, projection, mapX, mapY)) {
      return item.id;
    }
  }

  if (!allowProximityFallback) {
    return null;
  }

  // 2. Tight tap-forgiveness fallback ONLY for tiny islands/micro-provinces when clicking
  //    just outside a coastline in water (never steals clicks from neighboring land polygons).
  const searchRadius = 14 / Math.max(0.75, zoomK);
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
    // Measure distance to the polygon's bbox first, then refine with centroid so elongated
    // coastal regions don't lose to a neighboring island with a slightly closer centroid.
    const clampedX = Math.max(item.minX, Math.min(item.maxX, mapX));
    const clampedY = Math.max(item.minY, Math.min(item.maxY, mapY));
    const edgeDist = Math.hypot(clampedX - mapX, clampedY - mapY);
    const pt = projection(t.centroid);
    const centDist = pt ? Math.hypot(pt[0] - mapX, pt[1] - mapY) : edgeDist;
    const score = edgeDist * 0.7 + centDist * 0.3;
    if (edgeDist <= searchRadius && score < bestDist) {
      bestDist = score;
      bestId = item.id;
    }
  });

  return bestId;
}
