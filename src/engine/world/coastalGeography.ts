import type { Nation, Territory } from '../../types/game';
import type { GeoCountryFeature } from '../core/worldTypes';
import { STRATEGIC_STRAITS } from '../straitsAndTradeEngine';
import {
  RingBBox,
  extractOuterRingBBoxes,
  pointInOuterRing,
  pointToSegmentDistSq,
} from './worldGeometryHelpers';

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
  return (
    STRAIT_SHORE_ID_SET.has(territory.id) ||
    territory.resource === 'TICARET_BOGAZI'
  );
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

const COAST_SCAN_MIN_EDGE_LEN_SQ = 0.0025; // 0.05°: ignore tiny vertex jitters
const COAST_SCAN_HI_RES_SHORT_RATIO = 0.5;
const COAST_SCAN_HI_RES_MIN_SHORT_EDGES = 4;
const COAST_SCAN_RUN_MAX_LEN_SQ = 1; // 1.0° chord cap
const COAST_SCAN_RUN_MAX_TURN_COS = Math.cos((60 * Math.PI) / 180);

/**
 * Groups consecutive sub-0.05° edges of a high-resolution ring (refined Natural Earth 10m
 * coastlines introduced in v1.7.0) into straight-ish chords so the exposed-coast scoring below
 * stays resolution-independent: a 0.7° coast drawn with twenty 0.03° edges scores like the
 * single long edge the 110m coastline used to contribute. Edges that are already long enough
 * are kept as they are. Coarse 110m rings (few short edges) return `null` and are scanned
 * edge-by-edge exactly as before.
 */
export function groupCoastScanEdges(ring: [number, number][]): [number, number][][] | null {
  const len = ring.length;
  if (len < 6) return null;
  const closed = ring[0][0] === ring[len - 1][0] && ring[0][1] === ring[len - 1][1];
  const segCount = closed ? len - 1 : len;
  let shortCount = 0;
  for (let k = 0; k < segCount; k++) {
    const p1 = ring[k];
    const p2 = ring[(k + 1) % len];
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    if (dx * dx + dy * dy < COAST_SCAN_MIN_EDGE_LEN_SQ) shortCount++;
  }
  if (
    shortCount < COAST_SCAN_HI_RES_MIN_SHORT_EDGES ||
    shortCount / segCount < COAST_SCAN_HI_RES_SHORT_RATIO
  ) {
    return null;
  }

  const edges: [number, number][][] = [];
  let runStart = -1;
  const flushRun = (endIdx: number) => {
    if (runStart >= 0) {
      edges.push([ring[runStart], ring[endIdx % len]]);
      runStart = -1;
    }
  };
  for (let k = 0; k < segCount; k++) {
    const p1 = ring[k];
    const p2 = ring[(k + 1) % len];
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const lenSq = dx * dx + dy * dy;
    if (runStart < 0) {
      runStart = k;
      continue;
    }
    const runDx = p2[0] - ring[runStart][0];
    const runDy = p2[1] - ring[runStart][1];
    const runLenSq = runDx * runDx + runDy * runDy;
    if (runLenSq > COAST_SCAN_RUN_MAX_LEN_SQ) {
      flushRun(k);
      runStart = k;
      continue;
    }
    // Compare the new edge with the direction of the run built so far (without this edge):
    // a sharp corner (coast meeting a land border) closes the run.
    const prevDx = p1[0] - ring[runStart][0];
    const prevDy = p1[1] - ring[runStart][1];
    const prevLen = Math.sqrt(prevDx * prevDx + prevDy * prevDy);
    const segLen = Math.sqrt(lenSq);
    if (
      prevLen > 0 &&
      segLen > 0 &&
      (dx * prevDx + dy * prevDy) / (segLen * prevLen) < COAST_SCAN_RUN_MAX_TURN_COS
    ) {
      flushRun(k);
      runStart = k;
    }
  }
  flushRun(segCount);
  return edges;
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

  // Historical ports obscured by simplified coastlines: Gulf of Finland and
  // Matadi, reached through the Congo estuary (the nearby offshore anchor is water-checked).
  const narrowBayPortIds = new Set<string>(['643_LED', '180_MAT3']);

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
      const groupedEdges = groupCoastScanEdges(ringA);
      const edgeCount = groupedEdges ? groupedEdges.length : lenA;
      for (let k = 0; k < edgeCount; k++) {
        const p1 = groupedEdges ? groupedEdges[k][0] : ringA[k];
        const p2 = groupedEdges ? groupedEdges[k][1] : ringA[(k + 1) % lenA];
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
              if (
                pointToSegmentDistSq(mx, my, a[0], a[1], b[0], b[1]) <= seaGapSq
              ) {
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

    if (
      isForcedStrait ||
      nearbyNeighbors.length === 0 ||
      exposedCoastScore >= 0.25
    ) {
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
