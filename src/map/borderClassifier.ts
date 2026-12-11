import { GeoProjection } from 'd3-geo';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { Territory } from '../types/game';

export interface ProvinceBorderPaths {
  internal?: Path2D;
  international?: Path2D;
  /** Exact international border segments grouped by foreign ownerId for accurate war frontlines */
  internationalByOwner?: Map<string, Path2D>;
  coastline?: Path2D;
  playerFrontier?: Path2D;
}

export type ClassifiedBorderMap = Map<string, ProvinceBorderPaths>;

/**
 * Fast point-in-ring raycasting in projected 2D map space.
 */
function pointInProjectedRing(
  px: number,
  py: number,
  ring: [number, number][]
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface ProjectedFeatureRings {
  id: string;
  rings: [number, number][][];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function projectFeatureRings(
  features: GeoCountryFeature[],
  projection: GeoProjection
): Map<string, ProjectedFeatureRings> {
  const out = new Map<string, ProjectedFeatureRings>();

  for (const feat of features) {
    const geom = feat.geometry;
    if (!geom) continue;
    const rawPolys: number[][][][] =
      geom.type === 'Polygon'
        ? [geom.coordinates as number[][][]]
        : geom.type === 'MultiPolygon'
        ? (geom.coordinates as number[][][][])
        : [];

    const rings: [number, number][][] = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const poly of rawPolys) {
      const outer = poly[0];
      if (!outer || outer.length < 3) continue;
      const projRing: [number, number][] = [];
      let lastX = NaN;
      let lastY = NaN;
      for (const coord of outer) {
        const pt = projection([coord[0], coord[1]]);
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
        // Drop only true identical/sub-thousandth-pixel duplicates so adjacent
        // subdivided rings always share identical border vertices.
        if (
          Number.isFinite(lastX) &&
          Math.hypot(pt[0] - lastX, pt[1] - lastY) < 0.005
        ) {
          continue;
        }
        projRing.push([pt[0], pt[1]]);
        lastX = pt[0];
        lastY = pt[1];
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
      if (projRing.length >= 3) {
        rings.push(projRing);
      }
    }

    if (rings.length > 0) {
      out.set(feat.id, { id: feat.id, rings, minX, minY, maxX, maxY });
    }
  }

  return out;
}

function pointInProjectedFeature(
  px: number,
  py: number,
  pf: ProjectedFeatureRings
): boolean {
  if (px < pf.minX || px > pf.maxX || py < pf.minY || py > pf.maxY) {
    return false;
  }
  for (const ring of pf.rings) {
    if (pointInProjectedRing(px, py, ring)) return true;
  }
  return false;
}

function distSqPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

function isPointNearProjectedFeatureEdge(
  px: number,
  py: number,
  pf: ProjectedFeatureRings,
  maxDist: number
): boolean {
  if (
    px < pf.minX - maxDist ||
    px > pf.maxX + maxDist ||
    py < pf.minY - maxDist ||
    py > pf.maxY + maxDist
  ) {
    return false;
  }
  const maxDistSq = maxDist * maxDist;
  for (const ring of pf.rings) {
    const len = ring.length;
    for (let i = 0; i < len; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % len];
      if (distSqPointToSegment(px, py, a[0], a[1], b[0], b[1]) <= maxDistSq) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Classifies each province's edge segments into per-province Path2D buckets so the renderer
 * can leverage RBush viewport culling and draw ONLY on-screen borders at 60 FPS even at 28x zoom!
 */
export function buildClassifiedBorderPaths(params: {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  projection: GeoProjection;
  playerNationId: string;
}): ClassifiedBorderMap {
  const { features, territories, projection, playerNationId } = params;
  const borderMap: ClassifiedBorderMap = new Map();
  const projectedMap = projectFeatureRings(features, projection);
  const projectedList = Array.from(projectedMap.values());

  // Probes are evaluated in projected (pre-zoom) units. Keeping them ultra-tight
  // (0.06–0.22 px) catches 100% of shared TopoJSON/Voronoi land borders while never
  // jumping across narrow sea straits (Gibraltar, Øresund, Puget Sound, Aqaba).
  const probeDistances = [0.06, 0.22];
  // Deeper probes ONLY against verified land neighbors (terr.neighbors) to catch
  // high-latitude projection chord bows & Voronoi T-junction micro-gaps (e.g. Russia/Siberia).
  const landNeighborProbeDistances = [0.45, 0.95, 1.65];
  const bboxPad = 1.8;

  // Pre-compute candidate neighbour lists once (bbox pre-filter, O(n^2) but only
  // during cache builds) so the per-segment loop stays lean.
  const candidateCache = new Map<string, ProjectedFeatureRings[]>();

  const getCandidates = (pf: ProjectedFeatureRings): ProjectedFeatureRings[] => {
    const cached = candidateCache.get(pf.id);
    if (cached) return cached;
    const out: ProjectedFeatureRings[] = [];
    for (const other of projectedList) {
      if (other.id === pf.id) continue;
      if (
        other.maxX < pf.minX - bboxPad ||
        other.minX > pf.maxX + bboxPad ||
        other.maxY < pf.minY - bboxPad ||
        other.minY > pf.maxY + bboxPad
      ) {
        continue;
      }
      out.push(other);
    }
    candidateCache.set(pf.id, out);
    return out;
  };

  for (const pf of projectedList) {
    const id = pf.id;
    const terr = territories[id];
    if (!terr) continue;

    const candidates = getCandidates(pf);
    const neighborIdSet = new Set(terr.neighbors || []);
    const landNeighborCandidates = candidates.filter((c) => neighborIdSet.has(c.id));
    const ownerId = terr.ownerId;
    const isPlayerOwned = ownerId === playerNationId;

    let internal: Path2D | undefined;
    let international: Path2D | undefined;
    let internationalByOwner: Map<string, Path2D> | undefined;
    let coastline: Path2D | undefined;
    let playerFrontier: Path2D | undefined;

    /** Last point written per bucket, so consecutive segments form one smooth polyline. */
    let internalEnd: [number, number] | null = null;
    let intlEnd: [number, number] | null = null;
    const intlByOwnerEnd = new Map<string, [number, number]>();
    let coastEnd: [number, number] | null = null;
    let frontierEnd: [number, number] | null = null;

    const samePoint = (
      a: [number, number] | null,
      b: [number, number]
    ) => Boolean(a) && Math.abs(a![0] - b[0]) < 1e-6 && Math.abs(a![1] - b[1]) < 1e-6;

    const appendInternal = (a: [number, number], b: [number, number]) => {
      if (!internal) internal = new Path2D();
      if (!samePoint(internalEnd, a)) internal.moveTo(a[0], a[1]);
      internal.lineTo(b[0], b[1]);
      internalEnd = b;
    };
    const appendInternational = (
      a: [number, number],
      b: [number, number],
      foreignOwnerId: string
    ) => {
      if (!international) international = new Path2D();
      if (!samePoint(intlEnd, a)) international.moveTo(a[0], a[1]);
      international.lineTo(b[0], b[1]);
      intlEnd = b;
      if (!internationalByOwner) internationalByOwner = new Map();
      let ownerPath = internationalByOwner.get(foreignOwnerId);
      if (!ownerPath) {
        ownerPath = new Path2D();
        internationalByOwner.set(foreignOwnerId, ownerPath);
      }
      if (!samePoint(intlByOwnerEnd.get(foreignOwnerId) ?? null, a)) {
        ownerPath.moveTo(a[0], a[1]);
      }
      ownerPath.lineTo(b[0], b[1]);
      intlByOwnerEnd.set(foreignOwnerId, b);
      if (isPlayerOwned) {
        if (!playerFrontier) playerFrontier = new Path2D();
        if (!samePoint(frontierEnd, a)) playerFrontier.moveTo(a[0], a[1]);
        playerFrontier.lineTo(b[0], b[1]);
        frontierEnd = b;
      }
    };
    const appendCoastline = (a: [number, number], b: [number, number]) => {
      if (!coastline) coastline = new Path2D();
      if (!samePoint(coastEnd, a)) coastline.moveTo(a[0], a[1]);
      coastline.lineTo(b[0], b[1]);
      coastEnd = b;
    };

    for (const ring of pf.rings) {
      // Rings are separate subpaths — never join the last point of one ring to the next.
      internalEnd = null;
      intlEnd = null;
      intlByOwnerEnd.clear();
      coastEnd = null;
      frontierEnd = null;

      const len = ring.length;
      for (let i = 0; i < len; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % len];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const segLen = Math.hypot(dx, dy);
        if (segLen < 0.02 || segLen > 600) continue;

        const mx = (a[0] + b[0]) * 0.5;
        const my = (a[1] + b[1]) * 0.5;
        const ux = -dy / segLen;
        const uy = dx / segLen;

        // Probe both normals with ultra-tight inner offsets so narrow coastal slivers
        // and sharp corners still resolve their true outward direction reliably.
        const plusInside =
          pointInProjectedFeature(mx + ux * 0.025, my + uy * 0.025, pf) ||
          pointInProjectedFeature(mx + ux * 0.12, my + uy * 0.12, pf);
        const minusInside =
          pointInProjectedFeature(mx - ux * 0.025, my - uy * 0.025, pf) ||
          pointInProjectedFeature(mx - ux * 0.12, my - uy * 0.12, pf);

        let otherOwnerId: string | null = null;
        const resolvedOutUx = plusInside !== minusInside ? (plusInside ? -ux : ux) : null;
        const resolvedOutUy = plusInside !== minusInside ? (plusInside ? -uy : uy) : null;

        if (resolvedOutUx !== null && resolvedOutUy !== null) {
          for (const dist of probeDistances) {
            const px = mx + resolvedOutUx * dist;
            const py = my + resolvedOutUy * dist;
            for (const cand of candidates) {
              if (pointInProjectedFeature(px, py, cand)) {
                otherOwnerId = territories[cand.id]?.ownerId ?? null;
                break;
              }
            }
            if (otherOwnerId !== null) break;
          }
        } else {
          // Ultra-thin sliver (<0.05 px wide): check both sides against candidate neighbors.
          for (const dist of probeDistances) {
            for (const sign of [1, -1]) {
              const px = mx + ux * sign * dist;
              const py = my + uy * sign * dist;
              for (const cand of candidates) {
                if (pointInProjectedFeature(px, py, cand)) {
                  const foundOwner = territories[cand.id]?.ownerId ?? null;
                  if (foundOwner && foundOwner !== ownerId) {
                    otherOwnerId = foundOwner;
                    break;
                  }
                  if (otherOwnerId === null && foundOwner) {
                    otherOwnerId = foundOwner;
                  }
                }
              }
              if (otherOwnerId !== null && otherOwnerId !== ownerId) break;
            }
            if (otherOwnerId !== null && otherOwnerId !== ownerId) break;
          }
        }

        // Fallback 1: polygons that barely overlap at the midpoint.
        if (otherOwnerId === null) {
          for (const cand of candidates) {
            if (pointInProjectedFeature(mx, my, cand)) {
              otherOwnerId = territories[cand.id]?.ownerId ?? null;
              break;
            }
          }
        }

        // Fallback 2 (Russia/Siberia & high-latitude Voronoi seam guard):
        // Check ONLY verified land neighbors (terr.neighbors) at quarter/midpoint/three-quarter
        // samples and tight segment proximity so curved projection chords or T-junction gaps
        // between two landlocked/adjacent provinces never misclassify as black ocean coastlines.
        if (otherOwnerId === null && landNeighborCandidates.length > 0) {
          const sampleTs = segLen > 4 ? [0.5, 0.25, 0.75] : [0.5];
          const dirs: Array<[number, number]> =
            resolvedOutUx !== null && resolvedOutUy !== null
              ? [[resolvedOutUx, resolvedOutUy]]
              : [
                  [ux, uy],
                  [-ux, -uy],
                ];

          for (const dist of landNeighborProbeDistances) {
            for (const tFrac of sampleTs) {
              const sx = a[0] + dx * tFrac;
              const sy = a[1] + dy * tFrac;
              for (const [dirX, dirY] of dirs) {
                const px = sx + dirX * dist;
                const py = sy + dirY * dist;
                for (const cand of landNeighborCandidates) {
                  if (pointInProjectedFeature(px, py, cand)) {
                    otherOwnerId = territories[cand.id]?.ownerId ?? null;
                    break;
                  }
                }
                if (otherOwnerId !== null) break;
              }
              if (otherOwnerId !== null) break;
            }
            if (otherOwnerId !== null) break;
          }

          // Tight edge-to-edge proximity check against verified land neighbors (1.35 px)
          if (otherOwnerId === null) {
            const q1x = a[0] + dx * 0.28;
            const q1y = a[1] + dy * 0.28;
            const q3x = a[0] + dx * 0.72;
            const q3y = a[1] + dy * 0.72;
            for (const cand of landNeighborCandidates) {
              const nearMid = isPointNearProjectedFeatureEdge(mx, my, cand, 1.35);
              if (
                nearMid &&
                (isPointNearProjectedFeatureEdge(q1x, q1y, cand, 1.5) ||
                  isPointNearProjectedFeatureEdge(q3x, q3y, cand, 1.5))
              ) {
                otherOwnerId = territories[cand.id]?.ownerId ?? null;
                break;
              }
            }
          }
        }

        if (otherOwnerId === ownerId) {
          // Internal district/sancak edge. Both sides draw it (identical style),
          // which keeps the polyline continuous instead of alternating segments.
          appendInternal(a, b);
        } else if (otherOwnerId !== null) {
          appendInternational(a, b, otherOwnerId);
        } else {
          appendCoastline(a, b);
        }
      }
    }

    borderMap.set(id, {
      internal,
      international,
      internationalByOwner,
      coastline,
      playerFrontier,
    });
  }

  return borderMap;
}
