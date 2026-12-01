import { geoArea, geoCentroid } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import worldData from 'world-atlas/countries-110m.json';
import {
  buildSeedForFeature,
  GAME_MODES,
} from '../data/world2026Data';
import { getNationTag } from '../data/nationTagRegistry';
import {
  DiplomaticRelation,
  GameModeId,
  Nation,
  ResourceType,
  TerrainType,
  Territory,
} from '../types/game';
import {
  COUNTRY_PROVINCE_SEEDS,
  getNormalizedProvinceShares,
  sanitizeGeoGeometry,
  subdivideCountryGeometry,
} from './polygonSubdivider';
import { determineProvinceTerrain } from './core/terrainAndRulerHelpers';
import { transformBundleTo1440Scenario } from './scenario1440Builder';
import { transformBundleTo1934Scenario } from './scenario1934Builder';
import { ensureAllNationsHaveRulers } from './dynastyAndSuccessionEngine';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import type { GeoCountryFeature, InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import {
  deconflictNeighborColors,
  rgbColorDistance,
} from './core/nationColorUtils';
import { normalizeInitialScenarioDiplomacy } from './diplomaticRealismEngine';
import { assignHistoricalReligionsAndIdeologies } from '../data/religionAndCultureData';

export type { GeoCountryFeature, InitialWorldBundle };
export { relationKey, deconflictNeighborColors, rgbColorDistance };

const STRAIT_SHORE_ID_SET = new Set<string>(
  STRATEGIC_STRAITS.flatMap((s) => s.shoreIds)
);

/** Backward-compatible coastal check that also handles legacy saves lacking Territory.isCoastal. */
export function isTerritoryCoastal(
  territory: Pick<Territory, 'id' | 'isCoastal' | 'resource'> | null | undefined
): boolean {
  if (!territory) return false;
  if (typeof territory.isCoastal === 'boolean') {
    return territory.isCoastal;
  }
  return STRAIT_SHORE_ID_SET.has(territory.id) || territory.resource === 'TICARET_BOGAZI';
}

function diversifyProvinceResource(
  provId: string,
  baseResource: ResourceType,
  terrain: TerrainType,
  isCapital: boolean,
  lon: number,
  lat: number,
  isCuratedSubSeed: boolean
): ResourceType {
  // Keep explicitly curated sub-province resources for Türkiye/Balkans or special hubs
  if (
    isCuratedSubSeed &&
    (baseResource === 'KERESTE' ||
      baseResource === 'SIGIR' ||
      baseResource === 'PAMUK' ||
      baseResource === 'ALTIN' ||
      baseResource === 'TICARET_BOGAZI' ||
      baseResource === 'FINANS_MERKEZI' ||
      baseResource === 'YARI_ILETKEN' ||
      baseResource === 'PETROL')
  ) {
    return baseResource;
  }

  let hash = 0;
  for (let i = 0; i < provId.length; i++) {
    hash = (hash * 31 + provId.charCodeAt(i)) >>> 0;
  }

  if (terrain === 'ORMAN') {
    const forestPool: ResourceType[] = ['KERESTE', 'KERESTE', 'SIGIR', 'PAMUK'];
    return forestPool[hash % forestPool.length];
  }
  if (terrain === 'DAGLIK') {
    const mountainPool: ResourceType[] = [
      'DEMIR_CELIK',
      'ALTIN',
      'SIGIR',
      'DEMIR_CELIK',
      'NADIR_TOPRAK',
    ];
    return mountainPool[hash % mountainPool.length];
  }
  if (terrain === 'COL') {
    const desertPool: ResourceType[] = [
      'PETROL',
      'PETROL',
      'DOGALGAZ',
      'ALTIN',
      'PAMUK',
    ];
    return desertPool[hash % desertPool.length];
  }
  if (terrain === 'METROPOL' || isCapital) {
    if (
      baseResource === 'FINANS_MERKEZI' ||
      baseResource === 'TICARET_BOGAZI' ||
      baseResource === 'YARI_ILETKEN' ||
      baseResource === 'PETROL'
    ) {
      return baseResource;
    }
  }

  // OVA (Plains): mix of Grain, Cotton (warmer latitudes), Livestock, and Timber
  const isWarmBelt = Math.abs(lat) < 40 || (lon > 25 && lon < 95 && lat < 44);
  const plainsPool: ResourceType[] = isWarmBelt
    ? ['PAMUK', 'TAHIL', 'SIGIR', 'PAMUK', 'KERESTE', 'ALTIN']
    : ['TAHIL', 'SIGIR', 'KERESTE', 'TAHIL', 'DEMIR_CELIK', 'SIGIR'];
  return plainsPool[hash % plainsPool.length];
}

interface RingBBox {
  ring: [number, number][];
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

function extractOuterRingBBoxes(geometry: Geometry | null | undefined): RingBBox[] {
  if (!geometry) return [];
  const rawOuterRings: number[][][] =
    geometry.type === 'Polygon'
      ? geometry.coordinates[0]
        ? [geometry.coordinates[0]]
        : []
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates.map((p) => p[0]).filter((r): r is number[][] => Boolean(r))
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

function pointToSegmentDistSq(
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

function ringsTouchAtBoundary(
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
      if (pointToSegmentDistSq(p[0], p[1], a[0], a[1], b[0], b[1]) <= thresholdDegSq) {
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
      if (pointToSegmentDistSq(p[0], p[1], a[0], a[1], b[0], b[1]) <= thresholdDegSq) {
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

/**
 * Classifies provinces touching open sea/coastline (edges not shared with any adjacent land polygon)
 * so only true coastal cities can build coastal harbors & shipyards.
 */
const INLAND_VORONOI_OVERRIDES = new Set<string>([
  '792',     // Ankara
  '792_KNY', // Konya
  '792_ERZ', // Erzurum
  '643',     // Moskova
  '643_SMO', // Smolensk
  '643_GOJ', // Nijni Novgorod
  '643_KZN', // Kazan
  '643_KUF', // Samara
  '643_SVX', // Yekaterinburg
  '643_OMS', // Omsk
  '643_OVB', // Novosibirsk
  '643_KJA', // Krasnoyarsk
  '643_IKT', // İrkutsk
  '840_DET', // Detroit
  '840_MSP', // Minneapolis
  '840_DAL', // Dallas
  '840_DEN', // Denver
  '840_PHX', // Phoenix
  '156_WUH', // Vuhan
  '156_CKG', // Çongçing
  '156_HRB', // Harbin
  '156_KMG', // Kunming
  '156_LHW', // Lanzhou
  '356_JAI', // Jaipur
  '356_LKO', // Luknov
  '124_YWG', // Winnipeg
  '124_YYC', // Calgary
  '250',     // Paris
  '276',     // Berlin
  '724',     // Madrid / Toledo
  '724_ZAZ', // Zaragoza
  '724_VLL', // Valladolid
  '380_MIL', // Milano
  '616_POZ', // Poznań
  '804_HRK', // Harkiv
]);

/**
 * Returns true if [lon, lat] lies inside a landlocked inland sea or lake
 * (Caspian Sea, Aral/Balkhash, East African Rift Lakes, North American Great Lakes,
 * Lake Baikal, Lake Titicaca) with no open-ocean naval access.
 */
export function isEnclosedInlandWater(lon: number, lat: number): boolean {
  // Caspian Sea (Hazar Denizi)
  if (lon >= 46.0 && lon <= 55.5 && lat >= 36.0 && lat <= 47.8) return true;
  // Aral Sea & Lake Balkhash
  if (lon >= 57.5 && lon <= 79.8 && lat >= 43.0 && lat <= 47.6) return true;
  // East African Rift Lakes (Victoria, Tanganyika, Malawi)
  if (lon >= 28.5 && lon <= 36.2 && lat >= -15.2 && lat <= 1.5) return true;
  // North American Great Lakes
  if (lon >= -92.5 && lon <= -75.5 && lat >= 41.2 && lat <= 49.2) return true;
  // Lake Baikal
  if (lon >= 103.5 && lon <= 110.2 && lat >= 51.3 && lat <= 56.0) return true;
  // Lake Titicaca
  if (lon >= -70.5 && lon <= -68.2 && lat >= -16.8 && lat <= -14.8) return true;
  return false;
}

export interface CoastalGeographyResult {
  coastalIds: Set<string>;
  portAnchors: Map<string, [number, number]>;
}

export function computeCoastalGeography(
  features: GeoCountryFeature[],
  territories: Record<string, Territory>
): CoastalGeographyResult {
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

  const isPointInEntry = (
    lon: number,
    lat: number,
    entry: (typeof entries)[number]
  ): boolean => {
    if (
      lon < entry.minLon ||
      lon > entry.maxLon ||
      lat < entry.minLat ||
      lat > entry.maxLat
    ) {
      return false;
    }
    for (const b of entry.boxes) {
      if (
        lon < b.minLon ||
        lon > b.maxLon ||
        lat < b.minLat ||
        lat > b.maxLat
      ) {
        continue;
      }
      if (pointInOuterRing(lon, lat, b.ring)) return true;
    }
    return false;
  };

  const isPointInAnyLand = (
    lon: number,
    lat: number,
    candidates: (typeof entries)[number][]
  ): boolean => {
    for (const c of candidates) {
      if (isPointInEntry(lon, lat, c)) return true;
    }
    return false;
  };

  const isOpenOceanPoint = (
    lon: number,
    lat: number,
    candidates: (typeof entries)[number][]
  ): boolean => {
    if (lon < -179.5 || lon > 179.5 || lat < -72 || lat > 82) return false;
    if (isEnclosedInlandWater(lon, lat)) return false;
    return !isPointInAnyLand(lon, lat, candidates);
  };

  const findRadialOpenWaterAnchor = (
    originLon: number,
    originLat: number,
    candidates: (typeof entries)[number][]
  ): [number, number] | null => {
    const radii = [0.24, 0.36, 0.52, 0.74, 1.05, 1.4, 1.85, 2.35, 2.85];
    const angleCount = 24;
    for (const r of radii) {
      for (let aIdx = 0; aIdx < angleCount; aIdx++) {
        const ang = (aIdx / angleCount) * Math.PI * 2;
        const px = originLon + Math.cos(ang) * r;
        const py = originLat + Math.sin(ang) * r;
        if (isOpenOceanPoint(px, py, candidates)) {
          return [Number(px.toFixed(3)), Number(py.toFixed(3))];
        }
      }
    }
    return null;
  };

  const coastalIds = new Set<string>();
  const portAnchors = new Map<string, [number, number]>();
  const seaGapThresholdDeg = 0.24;
  const seaGapSq = seaGapThresholdDeg * seaGapThresholdDeg;
  const edgeBboxPad = 0.3;
  const probeBboxPad = 3.0;

  // Narrow-gulf historical ports where 110m simplified coastlines pinch across the bay (e.g. Gulf of Finland)
  const narrowBayPortIds = new Set<string>(['643_LED']);

  // Preferred coastal hugging distances (deg): close to the port city's shore yet strictly on water
  const shoreProbeDists = [0.24, 0.34, 0.16, 0.48, 0.68];

  for (let i = 0; i < entries.length; i++) {
    const eA = entries[i];
    if (INLAND_VORONOI_OVERRIDES.has(eA.id)) {
      continue;
    }

    const terr = territories[eA.id];
    const [cLon, cLat] = terr?.centroid || [
      (eA.minLon + eA.maxLon) * 0.5,
      (eA.minLat + eA.maxLat) * 0.5,
    ];

    const nearbyForProbe = entries.filter(
      (eB) =>
        !(
          eB.maxLon < eA.minLon - probeBboxPad ||
          eB.minLon > eA.maxLon + probeBboxPad ||
          eB.maxLat < eA.minLat - probeBboxPad ||
          eB.minLat > eA.maxLat + probeBboxPad
        )
    );
    const nearbyNeighbors = nearbyForProbe.filter(
      (eB) =>
        eB.id !== eA.id &&
        !(
          eB.maxLon < eA.minLon - edgeBboxPad ||
          eB.minLon > eA.maxLon + edgeBboxPad ||
          eB.maxLat < eA.minLat - edgeBboxPad ||
          eB.minLat > eA.maxLat + edgeBboxPad
        )
    );

    const isForcedStrait =
      STRAIT_SHORE_ID_SET.has(eA.id) || narrowBayPortIds.has(eA.id);

    let exposedCoastScore = 0;
    let bestAnchor: [number, number] | null = null;
    let bestAnchorScore = Infinity;

    for (const bA of eA.boxes) {
      const ringA = bA.ring;
      const lenA = ringA.length;
      for (let k = 0; k < lenA; k++) {
        const p1 = ringA[k];
        const p2 = ringA[(k + 1) % lenA];
        const segDx = p2[0] - p1[0];
        const segDy = p2[1] - p1[1];
        if (Math.abs(segDx) > 30) continue;
        const segLenSq = segDx * segDx + segDy * segDy;
        if (segLenSq < 0.0025) continue; // skip tiny <0.05° vertex jitters

        const mx = (p1[0] + p2[0]) * 0.5;
        const my = (p1[1] + p2[1]) * 0.5;

        let touchesAnyLand = false;
        for (const nb of nearbyNeighbors) {
          for (const bB of nb.boxes) {
            if (
              mx < bB.minLon - edgeBboxPad ||
              mx > bB.maxLon + edgeBboxPad ||
              my < bB.minLat - edgeBboxPad ||
              my > bB.maxLat + edgeBboxPad
            ) {
              continue;
            }
            const ringB = bB.ring;
            const lenB = ringB.length;
            for (let m = 0; m < lenB; m++) {
              const a = ringB[m];
              const b = ringB[(m + 1) % lenB];
              if (pointToSegmentDistSq(mx, my, a[0], a[1], b[0], b[1]) <= seaGapSq) {
                touchesAnyLand = true;
                break;
              }
            }
            if (touchesAnyLand) break;
          }
          if (touchesAnyLand) break;
        }

        if (touchesAnyLand) continue;

        const segLen = Math.sqrt(segLenSq);
        const nx = -segDy / segLen;
        const ny = segDx / segLen;

        // Determine which perpendicular side points outward away from polygon A
        const plusInA = isPointInEntry(mx + nx * 0.05, my + ny * 0.05, eA);
        const minusInA = isPointInEntry(mx - nx * 0.05, my - ny * 0.05, eA);
        let outX = nx;
        let outY = ny;
        if (plusInA && !minusInA) {
          outX = -nx;
          outY = -ny;
        } else if (plusInA && minusInA) {
          continue;
        }

        // Verify the outward side actually hits open ocean water (NOT another country / enclave / Caspian / inland lake!)
        let waterPt: [number, number] | null = null;
        for (const dist of shoreProbeDists) {
          const px = mx + outX * dist;
          const py = my + outY * dist;
          if (isOpenOceanPoint(px, py, nearbyForProbe)) {
            waterPt = [Number(px.toFixed(3)), Number(py.toFixed(3))];
            break;
          }
        }

        if (!waterPt) continue;

        exposedCoastScore += segLen;
        // Prefer the open-water shore anchor closest to the province's city centroid
        const distToCity = Math.hypot(waterPt[0] - cLon, waterPt[1] - cLat);
        const segBonus = Math.min(0.6, segLen * 0.35);
        const score = distToCity - segBonus;
        if (score < bestAnchorScore) {
          bestAnchorScore = score;
          bestAnchor = waterPt;
        }
      }
    }

    if (isForcedStrait || nearbyNeighbors.length === 0 || exposedCoastScore >= 0.25) {
      if (!bestAnchor) {
        bestAnchor = findRadialOpenWaterAnchor(cLon, cLat, nearbyForProbe);
      }
      if (bestAnchor || isForcedStrait || nearbyNeighbors.length === 0) {
        coastalIds.add(eA.id);
        if (bestAnchor) {
          portAnchors.set(eA.id, bestAnchor);
        }
      }
    }
  }

  return { coastalIds, portAnchors };
}

export function computeCoastalTerritoryIds(
  features: GeoCountryFeature[],
  territories: Record<string, Territory>
): Set<string> {
  return computeCoastalGeography(features, territories).coastalIds;
}

function pointInOuterRing(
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
function resolveProvinceCentroid(
  provFeature: GeoCountryFeature,
  seedLon: number,
  seedLat: number
): [number, number] {
  const geometry = provFeature.geometry;
  if (geometry.type === 'Polygon') {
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
      centroid: c,
      area: geoArea(subFeat),
      dist: Math.hypot(c[0] - seedLon, c[1] - seedLat),
      contains: pointInOuterRing(seedLon, seedLat, polyCoords[0]),
    });
  });

  if (candidates.length === 0) return [seedLon, seedLat];

  const containing = candidates.filter((c) => c.contains);
  if (containing.length > 0) {
    // Mainland = largest polygon containing the seed (ignores tiny islets).
    containing.sort((a, b) => b.area - a.area);
    return containing[0].centroid;
  }

  const maxArea = Math.max(...candidates.map((c) => c.area));
  const mainland = candidates.filter((c) => c.area >= maxArea * 0.05);
  const pool = mainland.length > 0 ? mainland : candidates;
  pool.sort((a, b) => a.dist - b.dist);
  return pool[0].centroid;
}

function isPointInGeometry(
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
function findGuaranteedInteriorPoint(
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

export function initializeWorld2026(modeId: GameModeId): InitialWorldBundle {
  const mode = GAME_MODES.find((m) => m.id === modeId) || GAME_MODES[0];

  type WorldAtlasTopology = Parameters<typeof feature>[0] & {
    objects: {
      countries: Parameters<typeof feature>[1] & {
        geometries?: Parameters<typeof neighbors>[0];
      };
    };
  };
  const topology = worldData as unknown as WorldAtlasTopology;
  const geoCollection = feature(
    topology,
    topology.objects.countries
  ) as unknown as FeatureCollection<Geometry, { name: string }>;

  const rawGeometries = topology.objects.countries.geometries || [];
  const topoNeighbors: number[][] = neighbors(rawGeometries);

  const countryFeatures: GeoCountryFeature[] = [];
  const indexMap: number[] = [];

  geoCollection.features.forEach((feat, rawIdx) => {
    const rawName = feat.properties?.name || '';
    if (rawName === 'Antarctica' || String(feat.id) === '010') {
      return;
    }
    const idStr = String(feat.id || `90${rawIdx}`).padStart(3, '0');
    countryFeatures.push({
      type: 'Feature',
      id: idStr,
      properties: { name: rawName },
      geometry: sanitizeGeoGeometry(feat.geometry),
    });
    indexMap.push(rawIdx);
  });

  const rawIdxToCountryId: Record<number, string> = {};
  countryFeatures.forEach((cf, idx) => {
    rawIdxToCountryId[indexMap[idx]] = cf.id;
  });

  const nations: Record<string, Nation> = {};
  const territories: Record<string, Territory> = {};
  const provinceFeatures: GeoCountryFeature[] = [];
  const countryToProvinces: Record<string, string[]> = {};

  countryFeatures.forEach((cf, idx) => {
    const seed = buildSeedForFeature(cf.id, cf.properties.name, idx);
    const isSuperPower = seed.baseGdp >= 500;
    const isMajorPower = seed.baseGdp >= 180;
    const isRegionalPower = seed.baseGdp >= 75;
    const totalCountryGarrison = Math.round(
      seed.garrison * (modeId === 'SANDBOX_EMPIRE' ? 1.5 : 1)
    );
    const startingUnlockedTechs = isSuperPower
      ? ['eco_1', 'sci_1']
      : isMajorPower || isRegionalPower
      ? ['eco_1']
      : [];
    const startingCapBonus = isSuperPower
      ? 16
      : isMajorPower
      ? 8
      : isRegionalPower
      ? 0
      : -6;

    nations[cf.id] = {
      id: cf.id,
      tag: seed.tag || getNationTag(cf.id, '2026'),
      name: seed.name,
      flagCode: seed.flagCode,
      color: seed.color,
      capitalTerritoryId: cf.id,
      ideology: seed.ideology,
      treasury: Math.round(
        seed.treasury *
          mode.startingGoldMultiplier *
          (modeId === 'SANDBOX_EMPIRE' ? 1 : 0.72)
      ),
      manpower: Math.round(
        seed.manpower * (modeId === 'SANDBOX_EMPIRE' ? 2.0 : 0.58)
      ),
      stability: 78,
      inflation: 4.2,
      researchPoints:
        modeId === 'SANDBOX_EMPIRE' ? 400 : isSuperPower ? 24 : isMajorPower ? 18 : 10,
      legacyPoints:
        modeId === 'SANDBOX_EMPIRE' ? 180 : isSuperPower ? 58 : isMajorPower ? 38 : 24,
      civilizationLegacies: isSuperPower
        ? { EFFICIENT_INFRASTRUCTURE: 2, INNOVATION_HUBS: 1 }
        : isMajorPower
        ? { EFFICIENT_INFRASTRUCTURE: 1 }
        : {},
      economyInvestmentTier: isSuperPower ? 2 : isMajorPower ? 1 : 0,
      researchInvestmentTier: isSuperPower ? 2 : isMajorPower ? 1 : 0,
      researchProgressByTech: {},
      techAdvantagePoints: 0,
      techAdvantages: {},
      startingResearchCapBonus: startingCapBonus,
      taxRate: 25,
      budget: {
        military: 30,
        economy: 30,
        research: 20,
        welfare: 20,
      },
      aggressiveExpansion: mode.startingTension,
      unlockedTechs: startingUnlockedTechs,
      modernizedArmyTier: 0,
      enactedReforms: [],
      recruitedGeneralIds:
        cf.id === '792'
          ? ['cmd_mete', 'cmd_selim']
          : [],
      activeGeneralId: cf.id === '792' ? 'cmd_mete' : null,
      clanInfluence: modeId === 'SANDBOX_EMPIRE' ? 350 : isMajorPower ? 140 : 90,
      bannerCalledLordIds: [],
      formedEmpireId: null,
      vassalOf: null,
      warExhaustion: 0,
      isEliminated: false,
    };

    const subSeeds = COUNTRY_PROVINCE_SEEDS[cf.id];
    if (subSeeds && subSeeds.length > 1) {
      const pieces = subdivideCountryGeometry(cf.geometry, subSeeds);
      // Normalize shares to 1.00 so adding districts never changes the
      // country's total population, GDP or starting army.
      const normalizedShares = getNormalizedProvinceShares(subSeeds);
      countryToProvinces[cf.id] = [];

      pieces.forEach((piece, pieceIndex) => {
        const isCapitalProvince = Boolean(piece.seed.isCapital);
        const provId = isCapitalProvince
          ? cf.id
          : `${cf.id}_${piece.seed.suffixId}`;
        countryToProvinces[cf.id].push(provId);

        const provFeature: GeoCountryFeature = {
          type: 'Feature',
          id: provId,
          properties: { name: piece.seed.name },
          geometry: piece.geometry,
        };
        provinceFeatures.push(provFeature);

        const share = normalizedShares[pieceIndex] ?? 1 / pieces.length;
        // Spawn starting national army ONLY in the capital province; all other cities start at 0 garrison
        const provGarrison = isCapitalProvince ? totalCountryGarrison : 0;
        const armorCount = isCapitalProvince
          ? Math.round(provGarrison * (isMajorPower ? 0.22 : 0.15))
          : 0;
        const airDroneCount = isCapitalProvince
          ? Math.round(provGarrison * (isMajorPower ? 0.1 : 0.05))
          : 0;
        const infantryCount = isCapitalProvince
          ? Math.max(300, provGarrison - armorCount - airDroneCount)
          : 0;

        const computedCentroid = resolveProvinceCentroid(
          provFeature,
          piece.seed.lon,
          piece.seed.lat
        );
        let validCentroid: [number, number] =
          Number.isFinite(computedCentroid[0]) &&
          Number.isFinite(computedCentroid[1])
            ? computedCentroid
            : [piece.seed.lon, piece.seed.lat];
        // Guarantee the label anchor sits strictly on land (never in a bay/ocean).
        if (!isPointInGeometry(provFeature.geometry, validCentroid[0], validCentroid[1])) {
          if (isPointInGeometry(provFeature.geometry, piece.seed.lon, piece.seed.lat)) {
            validCentroid = [piece.seed.lon, piece.seed.lat];
          } else {
            validCentroid = findGuaranteedInteriorPoint(
              provFeature.geometry,
              piece.seed.lon,
              piece.seed.lat
            );
          }
        }

        const provGdp = Math.max(
          piece.seed.isDenseSubDistrict ? 1 : 2,
          Math.round(seed.baseGdp * share * 1.15)
        );
        const terrain = determineProvinceTerrain(
          provId,
          piece.seed.name,
          validCentroid[0],
          validCentroid[1],
          piece.seed.isCapital,
          provGdp
        );

        const resolvedResource = diversifyProvinceResource(
          provId,
          piece.seed.resource || seed.resource,
          terrain,
          isCapitalProvince,
          validCentroid[0],
          validCentroid[1],
          piece.seed.resource !== undefined
        );

        // Tier-3 districts are rural admin units: they hold no starting factories,
        // barracks or depots, so expanding province density preserves macro balance.
        const isDistrictProvince = Boolean(piece.seed.isDistrict) && !isCapitalProvince;
        const isDenseSubDistrict =
          Boolean(piece.seed.isDenseSubDistrict) && !isCapitalProvince;

        territories[provId] = {
          id: provId,
          name: piece.seed.name,
          ownerId: cf.id,
          coreOwnerId: cf.id,
          isCapital: isCapitalProvince,
          isDistrict: isDistrictProvince,
          ...(isDenseSubDistrict ? { isDenseSubDistrict: true } : {}),
          terrain,
          fiefLordId: null,
          castleWallHp: isDistrictProvince ? 45 : 100,
          population: Math.max(1, Math.round(seed.population * share)),
          baseGdp: provGdp,
          resource: resolvedResource,
          buildings: {
            factory: isDistrictProvince ? 0 : isCapitalProvince && isMajorPower ? 2 : 1,
            barracks: isDistrictProvince ? 0 : isCapitalProvince ? 2 : 1,
            fortress: isDistrictProvince ? 0 : 1,
            university:
              !isDistrictProvince && isCapitalProvince && isMajorPower ? 1 : 0,
            tradeHub: isDistrictProvince ? 0 : isCapitalProvince ? 1 : 0,
            supplyDepot: isDistrictProvince ? 0 : 1,
            shipyard: 0,
            mint: 0,
            granary: 0,
            armyHearth: 0,
            capitalPalace: isCapitalProvince && isMajorPower ? 1 : 0,
            nationalMuseum: isCapitalProvince && isSuperPower ? 1 : 0,
            monument: isCapitalProvince ? 1 : 0,
          },
          garrison: infantryCount + armorCount + airDroneCount,
          units: {
            infantry: infantryCount,
            armor: armorCount,
            airDrone: airDroneCount,
          },
          unrest: 3,
          isOccupied: false,
          centroid: validCentroid,
          neighbors: [],
        };
      });
    } else {
      // Single-province country
      countryToProvinces[cf.id] = [cf.id];
      provinceFeatures.push(cf);

      let validCentroid: [number, number] = geoCentroid(cf) as [number, number];
      if (
        !Number.isFinite(validCentroid[0]) ||
        !Number.isFinite(validCentroid[1]) ||
        !isPointInGeometry(cf.geometry, validCentroid[0], validCentroid[1])
      ) {
        if (cf.geometry.type === 'MultiPolygon' && cf.geometry.coordinates.length > 0) {
          let bestArea = -1;
          let bestC: [number, number] | null = null;
          for (const polyCoords of cf.geometry.coordinates) {
            if (!polyCoords[0]) continue;
            const subFeat: GeoCountryFeature = {
              type: 'Feature',
              id: cf.id,
              properties: cf.properties,
              geometry: { type: 'Polygon', coordinates: polyCoords },
            };
            const area = geoArea(subFeat);
            const c = geoCentroid(subFeat) as [number, number];
            if (area > bestArea && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
              bestArea = area;
              bestC = c;
            }
          }
          if (bestC) validCentroid = bestC;
        }
      }
      if (!Number.isFinite(validCentroid[0]) || !Number.isFinite(validCentroid[1])) {
        validCentroid = [0, 0];
      }
      const armorCount = Math.round(
        totalCountryGarrison * (isMajorPower ? 0.22 : 0.15)
      );
      const airDroneCount = Math.round(
        totalCountryGarrison * (isMajorPower ? 0.1 : 0.05)
      );
      const infantryCount = Math.max(
        1000,
        totalCountryGarrison - armorCount - airDroneCount
      );

      const terrain = determineProvinceTerrain(
        cf.id,
        seed.name,
        validCentroid[0],
        validCentroid[1],
        true,
        seed.baseGdp
      );

      const resolvedResource = diversifyProvinceResource(
        cf.id,
        seed.resource,
        terrain,
        true,
        validCentroid[0],
        validCentroid[1],
        false
      );

      territories[cf.id] = {
        id: cf.id,
        name: seed.name,
        ownerId: cf.id,
        coreOwnerId: cf.id,
        isCapital: true,
        isDistrict: false,
        terrain,
        fiefLordId: null,
        castleWallHp: 100,
        population: seed.population,
        baseGdp: seed.baseGdp,
        resource: resolvedResource,
        buildings: {
          factory: isMajorPower ? 2 : 1,
          barracks: isMajorPower ? 2 : 1,
          fortress: 1,
          university: isMajorPower ? 1 : 0,
          tradeHub: isMajorPower ? 1 : 0,
          supplyDepot: 1,
          shipyard: 0,
          mint: 0,
          granary: 0,
          armyHearth: 0,
          capitalPalace: isMajorPower ? 1 : 0,
          nationalMuseum: isSuperPower ? 1 : 0,
          monument: isMajorPower ? 1 : 0,
        },
        garrison: infantryCount + armorCount + airDroneCount,
        units: {
          infantry: infantryCount,
          armor: armorCount,
          airDrone: airDroneCount,
        },
        unrest: 4,
        isOccupied: false,
        centroid: validCentroid,
        neighbors: [],
      };
    }
  });

  // 0B. Inject missing strategic world islands omitted by 110m TopoJSON (Aegean Islands, Balearics, Malta, Singapore, Bahrain, Gibraltar)
  const makeIslandRing = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    tilt = 0
  ): [number, number][] => {
    const pts: [number, number][] = [];
    const steps = 10;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    for (let i = 0; i < steps; i++) {
      // d3-geo spherical exterior ring winding (clockwise in lon/lat for < hemisphere polygons)
      const a = -(i * Math.PI * 2) / steps;
      const wobble = 1 + 0.08 * Math.sin(i * 3) + 0.05 * Math.cos(i * 2);
      const lx = Math.cos(a) * rx * wobble;
      const ly = Math.sin(a) * ry * wobble;
      pts.push([
        Number((cx + lx * cosT - ly * sinT).toFixed(4)),
        Number((cy + lx * sinT + ly * cosT).toFixed(4)),
      ]);
    }
    pts.push([...pts[0]]);
    return pts;
  };

  interface StrategicIslandSpec {
    id: string;
    ownerId: string;
    name: string;
    lon: number;
    lat: number;
    rx: number;
    ry: number;
    tilt?: number;
    population: number;
    baseGdp: number;
    resource: ResourceType;
    seaNeighbors: string[];
    newNation?: {
      name: string;
      tag: string;
      flagCode: string;
      color: string;
      ideology: Nation['ideology'];
      treasury: number;
      manpower: number;
      garrison: number;
    };
  }

  const STRATEGIC_WORLD_ISLANDS: StrategicIslandSpec[] = [
    {
      id: '300_RHO',
      ownerId: '300',
      name: 'Rodos',
      lon: 27.95,
      lat: 35.92,
      rx: 0.36,
      ry: 0.24,
      tilt: 0.35,
      population: 145,
      baseGdp: 12,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['792_MUG', '300_CRT', '300_CYC', '300_CHI'],
    },
    {
      id: '300_LES',
      ownerId: '300',
      name: 'Midilli',
      lon: 25.55,
      lat: 39.22,
      rx: 0.34,
      ry: 0.21,
      tilt: -0.2,
      population: 115,
      baseGdp: 9,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['792_GLB', '792_IZM', '300_CHI', '300_AXD', '300_KVA'],
    },
    {
      id: '300_CHI',
      ownerId: '300',
      name: 'Sakız',
      lon: 25.72,
      lat: 38.18,
      rx: 0.28,
      ry: 0.22,
      tilt: 0.15,
      population: 95,
      baseGdp: 9,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['792_IZM', '300_LES', '300_CYC', '300', '300_RHO'],
    },
    {
      id: '300_CYC',
      ownerId: '300',
      name: 'Kiklad Adaları',
      lon: 25.0,
      lat: 36.9,
      rx: 0.38,
      ry: 0.25,
      tilt: -0.3,
      population: 125,
      baseGdp: 11,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['300', '300_CRT', '300_CHI', '300_RHO'],
    },
    {
      id: '724_PMI',
      ownerId: '724',
      name: 'Palma',
      lon: 3.0,
      lat: 39.6,
      rx: 0.48,
      ry: 0.28,
      tilt: 0.25,
      population: 980,
      baseGdp: 18,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['724_BCN', '724_VLC', '012', '380_CAG'],
    },
    {
      id: '470',
      ownerId: '470',
      name: 'Malta',
      lon: 14.42,
      lat: 35.88,
      rx: 0.32,
      ry: 0.21,
      tilt: -0.25,
      population: 540,
      baseGdp: 24,
      resource: 'FINANS_MERKEZI',
      seaNeighbors: ['380_PMO', '380_CTA', '788', '434'],
      newNation: {
        name: 'Malta',
        tag: 'MLT',
        flagCode: 'MT',
        color: '#D64550',
        ideology: 'DEMOCRACY',
        treasury: 1450,
        manpower: 16000,
        garrison: 8000,
      },
    },
    {
      id: '702',
      ownerId: '702',
      name: 'Singapur',
      lon: 103.85,
      lat: 0.92,
      rx: 0.3,
      ry: 0.2,
      tilt: 0.1,
      population: 5900,
      baseGdp: 115,
      resource: 'FINANS_MERKEZI',
      seaNeighbors: ['458_JHB', '458', '360'],
      newNation: {
        name: 'Singapur',
        tag: 'SGP',
        flagCode: 'SG',
        color: '#E03E52',
        ideology: 'TECHNO_CORPORATISM',
        treasury: 3600,
        manpower: 45000,
        garrison: 24000,
      },
    },
    {
      id: '048',
      ownerId: '048',
      name: 'Bahreyn',
      lon: 50.57,
      lat: 26.11,
      rx: 0.24,
      ry: 0.2,
      tilt: 0.05,
      population: 1500,
      baseGdp: 36,
      resource: 'PETROL',
      seaNeighbors: ['682_DMM', '634', '364'],
      newNation: {
        name: 'Bahreyn',
        tag: 'BHR',
        flagCode: 'BH',
        color: '#C93B4B',
        ideology: 'MONARCHY',
        treasury: 1900,
        manpower: 18000,
        garrison: 10000,
      },
    },
    {
      id: '292',
      ownerId: '826',
      name: 'Cebelitarık',
      lon: -5.35,
      lat: 35.8,
      rx: 0.24,
      ry: 0.17,
      tilt: 0,
      population: 38,
      baseGdp: 14,
      resource: 'TICARET_BOGAZI',
      seaNeighbors: ['724_AGP', '504', '504_FEZ'],
    },
  ];

  const injectedIslandMaritimeLinks: [string, string][] = [];
  for (const isl of STRATEGIC_WORLD_ISLANDS) {
    if (territories[isl.id]) continue;
    const ownerExists = Boolean(nations[isl.ownerId]);
    if (!ownerExists && isl.newNation) {
      nations[isl.ownerId] = {
        id: isl.ownerId,
        tag: isl.newNation.tag,
        name: isl.newNation.name,
        flagCode: isl.newNation.flagCode,
        color: isl.newNation.color,
        ideology: isl.newNation.ideology,
        capitalTerritoryId: isl.id,
        treasury: isl.newNation.treasury,
        manpower: isl.newNation.manpower,
        stability: 80,
        inflation: 2.0,
        warExhaustion: 0,
        taxRate: 25,
        budget: { military: 30, economy: 30, research: 20, welfare: 20 },
        researchPoints: 24,
        researchProgressByTech: {},
        techAdvantagePoints: 0,
        techAdvantages: {},
        unlockedTechs: ['eco_1', 'mil_1'],
        modernizedArmyTier: 0,
        enactedReforms: [],
        activeGeneralId: null,
        recruitedGeneralIds: [],
        clanInfluence: 90,
        bannerCalledLordIds: [],
        formedEmpireId: null,
        aiPersonality: 'MERCHANT',
        aggressiveExpansion: 0,
        isEliminated: false,
        vassalOf: null,
        legacyPoints: 24,
        civilizationLegacies: {},
        economyInvestmentTier: 0,
        researchInvestmentTier: 0,
        militaryAcademyTier: 0,
        logisticsInvestmentTier: 0,
        capitalInvestmentTier: 0,
        justicePalaceTier: 0,
        startingResearchCapBonus: 0,
      };
    }

    const ring = makeIslandRing(isl.lon, isl.lat, isl.rx, isl.ry, isl.tilt || 0);
    const feat: GeoCountryFeature = {
      type: 'Feature',
      id: isl.id,
      properties: { name: isl.name },
      geometry: sanitizeGeoGeometry({
        type: 'Polygon',
        coordinates: [ring],
      }),
    };
    provinceFeatures.push(feat);
    if (!countryToProvinces[isl.ownerId]) {
      countryToProvinces[isl.ownerId] = [];
    }
    countryToProvinces[isl.ownerId].push(isl.id);

    const isCap = Boolean(isl.newNation);
    const garrison = isl.newNation ? isl.newNation.garrison : 0;
    const armorCount = Math.round(garrison * 0.15);
    const airCount = Math.round(garrison * 0.05);
    const infCount = Math.max(0, garrison - armorCount - airCount);

    territories[isl.id] = {
      id: isl.id,
      name: isl.name,
      ownerId: isl.ownerId,
      coreOwnerId: isl.ownerId,
      isCapital: isCap,
      isDistrict: false,
      isCoastal: true,
      terrain: 'OVA',
      fiefLordId: null,
      castleWallHp: 100,
      population: isl.population,
      baseGdp: isl.baseGdp,
      resource: isl.resource,
      buildings: {
        factory: isCap ? 2 : 1,
        barracks: 1,
        fortress: 1,
        university: isCap ? 1 : 0,
        tradeHub: 1,
        supplyDepot: 1,
        shipyard: 1,
        mint: 0,
        granary: 0,
        armyHearth: 0,
        capitalPalace: isCap ? 1 : 0,
        nationalMuseum: 0,
        monument: isCap ? 1 : 0,
      },
      garrison,
      units: {
        infantry: infCount,
        armor: armorCount,
        airDrone: airCount,
      },
      unrest: 2,
      isOccupied: false,
      centroid: [isl.lon, isl.lat],
      neighbors: [],
    };
    for (const nb of isl.seaNeighbors) {
      injectedIslandMaritimeLinks.push([isl.id, nb]);
    }
  }

  const linkProvinces = (idA: string, idB: string) => {
    if (!idA || !idB || idA === idB) return;
    if (!territories[idA] || !territories[idB]) return;
    if (!territories[idA].neighbors.includes(idB)) {
      territories[idA].neighbors.push(idB);
    }
    if (!territories[idB].neighbors.includes(idA)) {
      territories[idB].neighbors.push(idA);
    }
  };

  // 1. Link ALL physically touching sister & cross-border province polygons
  const linkedCountryPairs = buildPolygonAdjacencyNeighbors(
    provinceFeatures,
    territories,
    linkProvinces
  );

  // 1B. Mark geometric open-sea coastlines & verified shoreline portAnchors so only true ocean-coastal
  // provinces can construct harbors/shipyards and fleets anchor strictly on open water right beside the coast
  const coastalGeo = computeCoastalGeography(provinceFeatures, territories);
  Object.keys(territories).forEach((tId) => {
    const isOpenCoast = coastalGeo.coastalIds.has(tId);
    territories[tId].isCoastal = isOpenCoast;
    territories[tId].portAnchor = isOpenCoast
      ? coastalGeo.portAnchors.get(tId)
      : undefined;
    if (!isOpenCoast && territories[tId].buildings?.shipyard) {
      territories[tId].buildings = {
        ...territories[tId].buildings,
        shipyard: 0,
      };
    }
  });

  // 2. Ensure internal sister-province connectivity if a country has island/detached sub-provinces
  Object.values(countryToProvinces).forEach((provList) => {
    if (provList.length <= 1) return;
    const provSet = new Set(provList);
    const visited = new Set<string>([provList[0]]);
    const queue = [provList[0]];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of territories[cur]?.neighbors || []) {
        if (provSet.has(nb) && !visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    while (visited.size < provList.length) {
      let bestA = '';
      let bestB = '';
      let bestDistSq = Infinity;
      for (const pA of provList) {
        if (visited.has(pA)) continue;
        const cA = territories[pA].centroid;
        for (const pB of visited) {
          const cB = territories[pB].centroid;
          const distSq = (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestA = pA;
            bestB = pB;
          }
        }
      }
      if (!bestA || !bestB) break;
      linkProvinces(bestA, bestB);
      visited.add(bestA);
      const q2 = [bestA];
      while (q2.length > 0) {
        const cur = q2.shift()!;
        for (const nb of territories[cur]?.neighbors || []) {
          if (provSet.has(nb) && !visited.has(nb)) {
            visited.add(nb);
            q2.push(nb);
          }
        }
      }
    }
  });

  // 3. Fallback for any TopoJSON country pair whose boundaries lacked shared points at 110m scale
  countryFeatures.forEach((cf, idx) => {
    const rawIdx = indexMap[idx];
    const neighborCountryIds = (topoNeighbors[rawIdx] || [])
      .map((nRaw) => rawIdxToCountryId[nRaw])
      .filter((id): id is string => Boolean(id && id !== cf.id));

    const provsA = countryToProvinces[cf.id] || [cf.id];
    neighborCountryIds.forEach((otherCountryId) => {
      if (linkedCountryPairs.has(relationKey(cf.id, otherCountryId))) return;
      const provsB = countryToProvinces[otherCountryId] || [otherCountryId];
      let bestPair: { a: string; b: string; distSq: number } | null = null;
      for (const pA of provsA) {
        const cA = territories[pA].centroid;
        for (const pB of provsB) {
          const cB = territories[pB].centroid;
          const distSq = (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2;
          if (!bestPair || distSq < bestPair.distSq) {
            bestPair = { a: pA, b: pB, distSq };
          }
        }
      }
      if (bestPair) {
        linkProvinces(bestPair.a, bestPair.b);
      }
    });
  });

  // 4. Explicit Strategic World Straits + Injected Island Sea Corridors + Maritime fallback
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => linkProvinces(a, b));
  });
  injectedIslandMaritimeLinks.forEach(([a, b]) => linkProvinces(a, b));
  for (const isl of STRATEGIC_WORLD_ISLANDS) {
    if (territories[isl.id]) {
      territories[isl.id].isCoastal = true;
    }
  }

  const allProvIds = Object.keys(territories);
  allProvIds.forEach((pId) => {
    if (territories[pId].neighbors.length < 2) {
      const cA = territories[pId].centroid;
      allProvIds
        .filter((otherId) => otherId !== pId)
        .map((otherId) => {
          const cB = territories[otherId].centroid;
          return {
            otherId,
            distSq: (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2,
          };
        })
        .sort((a, b) => a.distSq - b.distSq)
        .slice(0, 3)
        .forEach((item) => linkProvinces(pId, item.otherId));
    }
  });


  // Initialize key diplomatic relations
  const relations: Record<string, DiplomaticRelation> = {};
  const setPresetRelation = (
    a: string,
    b: string,
    partial: Partial<DiplomaticRelation>
  ) => {
    if (!nations[a] || !nations[b]) return;
    const key = relationKey(a, b);
    const nationA = a < b ? a : b;
    const nationB = a < b ? b : a;
    const embargoingNationIds =
      partial.embargoingNationIds ??
      (partial.hasEmbargo ? [nationA] : []);
    relations[key] = {
      nationA,
      nationB,
      score: partial.score ?? 0,
      isAllied: partial.isAllied ?? false,
      allianceType:
        partial.allianceType ?? (partial.isAllied ? 'DEFENSIVE' : null),
      hasNonAggression: partial.hasNonAggression ?? false,
      hasTradeAgreement: partial.hasTradeAgreement ?? false,
      hasEmbargo: embargoingNationIds.length > 0,
      embargoingNationIds,
      hasMilitaryAccess: partial.hasMilitaryAccess ?? false,
      truceUntilTick: 0,
    };
  };

  setPresetRelation('792', '031', {
    score: 90,
    isAllied: true,
    allianceType: 'OFFENSIVE',
    hasTradeAgreement: true,
    hasMilitaryAccess: true,
  });
  setPresetRelation('840', '826', {
    score: 85,
    isAllied: true,
    allianceType: 'DEFENSIVE',
    hasTradeAgreement: true,
  });
  setPresetRelation('276', '250', {
    score: 80,
    isAllied: true,
    allianceType: 'DEFENSIVE',
    hasTradeAgreement: true,
  });
  setPresetRelation('643', '156', {
    score: 70,
    hasNonAggression: true,
    hasTradeAgreement: true,
  });

  deconflictNeighborColors(nations, territories);

  const baseBundle: InitialWorldBundle = {
    features: provinceFeatures,
    nations,
    territories,
    relations,
  };

  if (modeId === 'EMPIRES_1440') {
    const bundle1440 = transformBundleTo1440Scenario(baseBundle);
    const nations1440 = ensureAllNationsHaveRulers(
      bundle1440.nations,
      'EMPIRES_1440',
      0,
      1440
    );
    assignHistoricalReligionsAndIdeologies(
      'EMPIRES_1440',
      nations1440,
      bundle1440.territories
    );
    assignStartingCoastalShipyards(nations1440, bundle1440.territories);
    return {
      ...bundle1440,
      nations: nations1440,
      relations: normalizeInitialScenarioDiplomacy({
        nations: nations1440,
        territories: bundle1440.territories,
        relations: bundle1440.relations,
      }),
    };
  }

  if (modeId === 'WW2_1934') {
    const bundle1934 = transformBundleTo1934Scenario(baseBundle);
    const nations1934 = ensureAllNationsHaveRulers(
      bundle1934.nations,
      'WW2_1934',
      0,
      1934
    );
    assignHistoricalReligionsAndIdeologies(
      'WW2_1934',
      nations1934,
      bundle1934.territories
    );
    assignStartingCoastalShipyards(nations1934, bundle1934.territories);
    return {
      ...bundle1934,
      nations: nations1934,
      relations: normalizeInitialScenarioDiplomacy({
        nations: nations1934,
        territories: bundle1934.territories,
        relations: bundle1934.relations,
      }),
    };
  }

  const nations2026 = ensureAllNationsHaveRulers(
    baseBundle.nations,
    modeId,
    0,
    2026
  );
  assignHistoricalReligionsAndIdeologies(
    'STANDARD_2026',
    nations2026,
    baseBundle.territories
  );
  assignStartingCoastalShipyards(nations2026, baseBundle.territories);
  return {
    ...baseBundle,
    nations: nations2026,
    relations: normalizeInitialScenarioDiplomacy({
      nations: nations2026,
      territories: baseBundle.territories,
      relations: baseBundle.relations,
    }),
  };
}

/**
 * Ensures every coastal nation starts with 1 Level-1 Shipyard (Liman / Tersane) on its primary
 * coastal home port (matching generateStartingNavalFleets priority) so standing navies can dock,
 * repair, and construct additional ships right from campaign start.
 */
export function assignStartingCoastalShipyards(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>
): void {
  const coastalByNation = new Map<string, Territory[]>();
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId || !isTerritoryCoastal(t)) continue;
    const list = coastalByNation.get(t.ownerId) || [];
    list.push(t);
    coastalByNation.set(t.ownerId, list);
  }

  for (const [nationId, coastalList] of coastalByNation.entries()) {
    const nation = nations[nationId];
    if (!nation || nation.isEliminated || coastalList.length === 0) continue;
    if (coastalList.some((t) => (t.buildings?.shipyard || 0) >= 1)) continue;

    coastalList.sort(
      (a, b) =>
        Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital)) ||
        Number(!b.isDistrict) - Number(!a.isDistrict) ||
        (b.population || 0) - (a.population || 0)
    );
    const homePort = coastalList[0];
    homePort.buildings = {
      ...homePort.buildings,
      shipyard: 1,
    };
  }
}


