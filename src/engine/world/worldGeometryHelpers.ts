import { geoArea, geoCentroid } from 'd3-geo';
import type { Geometry } from 'geojson';
import type { Territory } from '../../types/game';
import type { GeoCountryFeature } from '../core/worldTypes';
import { relationKey } from '../core/diplomacyHelpers';
import { computePolygonPoleOfInaccessibility } from './polylabel';

export interface RingBBox {
  ring: [number, number][];
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

export function extractOuterRingBBoxes(
  geometry: Geometry | null | undefined
): RingBBox[] {
  if (!geometry) return [];
  const rawOuterRings: number[][][] =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
        ? [geometry.coordinates[0]]
        : []
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
          .map((p) => p[0])
          .filter((r): r is number[][] => Boolean(r))
      : [];

  const out: RingBBox[] = [];
  for (const raw of rawOuterRings) {
    if (raw.length < 3) continue;
    const ring: [number, number][] = [];
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    const limit =
      raw.length > 3 &&
      raw[0][0] === raw[raw.length - 1][0] &&
      raw[0][1] === raw[raw.length - 1][1]
        ? raw.length - 1
        : raw.length;
    for (let i = 0; i < limit; i++) {
      const lon = raw[i][0];
      const lat = raw[i][1];
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      ring.push([lon, lat]);
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    if (ring.length >= 3) {
      out.push({ ring, minLon, maxLon, minLat, maxLat });
    }
  }
  return out;
}

export function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dx) > 30) return Infinity;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ddx = px - projX;
  const ddy = py - projY;
  return ddx * ddx + ddy * ddy;
}

export function ringsTouchAtBoundary(
  boxA: RingBBox,
  boxB: RingBBox,
  thresholdDegSq: number
): boolean {
  const ringA = boxA.ring;
  const ringB = boxB.ring;
  const lenA = ringA.length;
  const lenB = ringB.length;

  for (let i = 0; i < lenA; i++) {
    const p = ringA[i];
    if (
      p[0] < boxB.minLon - 0.1 ||
      p[0] > boxB.maxLon + 0.1 ||
      p[1] < boxB.minLat - 0.1 ||
      p[1] > boxB.maxLat + 0.1
    ) {
      continue;
    }
    for (let j = 0; j < lenB; j++) {
      const a = ringB[j];
      const b = ringB[(j + 1) % lenB];
      if (
        pointToSegmentDistSq(p[0], p[1], a[0], a[1], b[0], b[1]) <=
        thresholdDegSq
      ) {
        return true;
      }
    }
  }

  for (let i = 0; i < lenB; i++) {
    const p = ringB[i];
    if (
      p[0] < boxA.minLon - 0.1 ||
      p[0] > boxA.maxLon + 0.1 ||
      p[1] < boxA.minLat - 0.1 ||
      p[1] > boxA.maxLat + 0.1
    ) {
      continue;
    }
    for (let j = 0; j < lenA; j++) {
      const a = ringA[j];
      const b = ringA[(j + 1) % lenA];
      if (
        pointToSegmentDistSq(p[0], p[1], a[0], a[1], b[0], b[1]) <=
        thresholdDegSq
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Links every pair of province polygons whose boundaries physically touch or share an edge
 * (tolerance 0.055° ≈ 6 km), preventing artificial centroid-slice detours across newly added cities.
 */
export function buildPolygonAdjacencyNeighbors(
  features: GeoCountryFeature[],
  territories: Record<string, Territory>,
  linkFn: (idA: string, idB: string) => void
): Set<string> {
  const thresholdDeg = 0.055;
  const thresholdSq = thresholdDeg * thresholdDeg;
  const pad = 0.08;

  const entries: {
    id: string;
    boxes: RingBBox[];
    minLon: number;
    maxLon: number;
    minLat: number;
    maxLat: number;
  }[] = [];

  for (const feat of features) {
    if (!territories[feat.id]) continue;
    const boxes = extractOuterRingBBoxes(feat.geometry);
    if (boxes.length === 0) continue;
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const b of boxes) {
      if (b.minLon < minLon) minLon = b.minLon;
      if (b.maxLon > maxLon) maxLon = b.maxLon;
      if (b.minLat < minLat) minLat = b.minLat;
      if (b.maxLat > maxLat) maxLat = b.maxLat;
    }
    entries.push({ id: feat.id, boxes, minLon, maxLon, minLat, maxLat });
  }

  const linkedCountryPairs = new Set<string>();
  const CELL_DEG = 5;
  const bucketMap = new Map<string, number[]>();
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const gx0 = Math.floor((e.minLon - pad) / CELL_DEG);
    const gx1 = Math.floor((e.maxLon + pad) / CELL_DEG);
    const gy0 = Math.floor((e.minLat - pad) / CELL_DEG);
    const gy1 = Math.floor((e.maxLat + pad) / CELL_DEG);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const key = `${gx}_${gy}`;
        let list = bucketMap.get(key);
        if (!list) {
          list = [];
          bucketMap.set(key, list);
        }
        list.push(i);
      }
    }
  }

  const testedPair = new Set<number>();
  const nEntries = entries.length;

  for (let i = 0; i < nEntries; i++) {
    const eA = entries[i];
    const gx0 = Math.floor((eA.minLon - pad) / CELL_DEG);
    const gx1 = Math.floor((eA.maxLon + pad) / CELL_DEG);
    const gy0 = Math.floor((eA.minLat - pad) / CELL_DEG);
    const gy1 = Math.floor((eA.maxLat + pad) / CELL_DEG);

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const bucket = bucketMap.get(`${gx}_${gy}`);
        if (!bucket) continue;
        for (let bi = 0; bi < bucket.length; bi++) {
          const j = bucket[bi];
          if (j <= i) continue;
          const pairId = i * nEntries + j;
          if (testedPair.has(pairId)) continue;
          testedPair.add(pairId);

          const eB = entries[j];
          if (
            eB.maxLon < eA.minLon - pad ||
            eB.minLon > eA.maxLon + pad ||
            eB.maxLat < eA.minLat - pad ||
            eB.minLat > eA.maxLat + pad
          ) {
            continue;
          }

          let touches = false;
          for (const bA of eA.boxes) {
            for (const bB of eB.boxes) {
              if (
                bB.maxLon < bA.minLon - pad ||
                bB.minLon > bA.maxLon + pad ||
                bB.maxLat < bA.minLat - pad ||
                bB.minLat > bA.maxLat + pad
              ) {
                continue;
              }
              if (ringsTouchAtBoundary(bA, bB, thresholdSq)) {
                touches = true;
                break;
              }
            }
            if (touches) break;
          }

          if (touches) {
            linkFn(eA.id, eB.id);
            const cA = eA.id.split('_')[0];
            const cB = eB.id.split('_')[0];
            if (cA !== cB) {
              linkedCountryPairs.add(relationKey(cA, cB));
            }
          }
        }
      }
    }
  }

  return linkedCountryPairs;
}

export function pointInOuterRing(
  lon: number,
  lat: number,
  ring: number[][]
): boolean {
  const n = ring.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Locks a multi-polygon province's label anchor (centroid) to the polygon that
 * actually contains its seed — i.e. the nearest mainland polygon — so a
 * district name can never drift into the ocean or onto a far-away island.
 */
export function resolveProvinceCentroid(
  provFeature: GeoCountryFeature,
  seedLon: number,
  seedLat: number
): [number, number] {
  const geometry = provFeature.geometry;
  if (geometry.type === 'Polygon') {
    const pole = computePolygonPoleOfInaccessibility(geometry.coordinates);
    if (pole && Number.isFinite(pole.point[0]) && Number.isFinite(pole.point[1]) && pole.radius > 0) {
      return pole.point;
    }
    const c = geoCentroid(provFeature) as [number, number];
    return Number.isFinite(c[0]) && Number.isFinite(c[1])
      ? c
      : [seedLon, seedLat];
  }
  if (geometry.type !== 'MultiPolygon') {
    return [seedLon, seedLat];
  }

  const polys = geometry.coordinates;
  const candidates: {
    polyCoords: number[][][];
    centroid: [number, number];
    area: number;
    dist: number;
    contains: boolean;
  }[] = [];

  polys.forEach((polyCoords) => {
    if (!polyCoords[0]) return;
    const subFeat: GeoCountryFeature = {
      type: 'Feature',
      id: provFeature.id,
      properties: provFeature.properties,
      geometry: { type: 'Polygon', coordinates: polyCoords },
    };
    const c = geoCentroid(subFeat) as [number, number];
    if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) return;
    candidates.push({
      polyCoords,
      centroid: c,
      area: geoArea(subFeat),
      dist: Math.hypot(c[0] - seedLon, c[1] - seedLat),
      contains: pointInOuterRing(seedLon, seedLat, polyCoords[0]),
    });
  });

  if (candidates.length === 0) return [seedLon, seedLat];

  let chosen = candidates[0];
  const containing = candidates.filter((c) => c.contains);
  if (containing.length > 0) {
    // Mainland = largest polygon containing the seed (ignores tiny islets).
    containing.sort((a, b) => b.area - a.area);
    chosen = containing[0];
  } else {
    const maxArea = Math.max(...candidates.map((c) => c.area));
    const mainland = candidates.filter((c) => c.area >= maxArea * 0.05);
    const pool = mainland.length > 0 ? mainland : candidates;
    pool.sort((a, b) => a.dist - b.dist);
    chosen = pool[0];
  }

  const pole = computePolygonPoleOfInaccessibility(chosen.polyCoords);
  if (pole && Number.isFinite(pole.point[0]) && Number.isFinite(pole.point[1]) && pole.radius > 0) {
    return pole.point;
  }
  return chosen.centroid;
}

export function isPointInGeometry(
  geometry: Geometry,
  lon: number,
  lat: number
): boolean {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates[0]
      ? pointInOuterRing(lon, lat, geometry.coordinates[0])
      : false;
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some(
      (poly) => poly[0] && pointInOuterRing(lon, lat, poly[0])
    );
  }
  return false;
}

/**
 * Scanline interior-point finder: guarantees a strictly interior land coordinate
 * even for concave / crescent coastal Voronoi cells where both `geoCentroid` and
 * the original seed lie across a narrow bay.
 */
export function findGuaranteedInteriorPoint(
  geometry: Geometry,
  fallbackLon: number,
  fallbackLat: number
): [number, number] {
  const rings: number[][][] =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
        ? [geometry.coordinates[0]]
        : []
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
          .map((poly) => poly[0])
          .filter((r): r is number[][] => Boolean(r && r.length >= 4))
      : [];

  if (rings.length === 0) return [fallbackLon, fallbackLat];

  let bestRing = rings[0];
  let bestBBoxArea = -1;
  for (const r of rings) {
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const pt of r) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
    const a = (maxX - minX) * (maxY - minY);
    if (a > bestBBoxArea) {
      bestBBoxArea = a;
      bestRing = r;
    }
  }

  let minLat = Infinity,
    maxLat = -Infinity;
  for (const pt of bestRing) {
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  }

  for (const frac of [0.5, 0.42, 0.58, 0.33, 0.67, 0.25, 0.75]) {
    const scanLat = minLat + (maxLat - minLat) * frac;
    const xs: number[] = [];
    for (let i = 0, j = bestRing.length - 1; i < bestRing.length; j = i++) {
      const [xi, yi] = bestRing[i];
      const [xj, yj] = bestRing[j];
      if ((yi > scanLat) !== (yj > scanLat)) {
        xs.push(((xj - xi) * (scanLat - yi)) / (yj - yi) + xi);
      }
    }
    xs.sort((a, b) => a - b);
    let bestMidLon: number | null = null;
    let bestSpan = -1;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const span = xs[k + 1] - xs[k];
      const mid = (xs[k] + xs[k + 1]) * 0.5;
      if (span > bestSpan && pointInOuterRing(mid, scanLat, bestRing)) {
        bestSpan = span;
        bestMidLon = mid;
      }
    }
    if (bestMidLon !== null) {
      return [bestMidLon, scanLat];
    }
  }

  return [bestRing[0][0], bestRing[0][1]];
}
