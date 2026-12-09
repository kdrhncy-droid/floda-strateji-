/**
 * Detached-fragment guard for province subdivision.
 *
 * High-resolution coastlines (10m Natural Earth patches for Türkiye/Yunanistan and the 50m coastal
 * countries) expose a subdivision artefact: a Voronoi bisector that runs almost parallel to a detailed
 * shoreline can peel off a fragment of land far below one screen pixel. Those fragments turn a clean
 * province into a `MultiPolygon` with an invisible detached "island" (and a stray clickable sliver).
 *
 * The guard keeps the largest part unconditionally, so single-island provinces (Malta, Singapore,
 * atolls, Maldives ellipse) are never emptied, and drops only fragments smaller than ~1 km².
 */

/** GeoJSON-style ring: `[lon, lat]` positions. */
export type LonLatRing = number[][];

/** ~1 km² in square degrees: at 38° latitude one degree² is roughly 8.800 km². */
export const MIN_DETACHED_SLIVER_AREA_DEG2 = 1e-4;

/** Shoelace area of a lon/lat ring in square degrees (absolute value). */
export function ringAreaDeg2(ring: LonLatRing): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

/** Drops sub-kilometre detached parts while always keeping the largest one. */
export function dropTinyDetachedSlivers(rings: LonLatRing[]): LonLatRing[] {
  if (rings.length <= 1) return rings;
  let largestIdx = 0;
  let largestArea = -1;
  const areas = rings.map((ring, i) => {
    const area = ringAreaDeg2(ring);
    if (area > largestArea) {
      largestArea = area;
      largestIdx = i;
    }
    return area;
  });
  return rings.filter(
    (_ring, i) => i === largestIdx || areas[i] >= MIN_DETACHED_SLIVER_AREA_DEG2
  );
}

function quantizeCoordKey(pt: number[]): string {
  return `${Math.round(pt[0] * 1e5)},${Math.round(pt[1] * 1e5)}`;
}

function deterministicEdgeWave(k0: string, k1: string): { h1: number; h2: number } {
  const s = `${k0}|${k1}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u1 = ((h >>> 0) % 1000) / 500 - 1;
  const u2 = (((h >>> 10) ^ (h >>> 3)) % 1000) / 500 - 1;
  return {
    h1: Math.abs(u1) < 0.22 ? (u1 >= 0 ? 0.32 : -0.32) : u1,
    h2: u2,
  };
}

/**
 * Replaces ruler-straight internal Voronoi segments shared by two sister cities of the same country
 * with symmetric, watertight organic watershed curves (`[A, M1, M2, M3, B]` and `[B, M3, M2, M1, A]`).
 * Outer national borders and coastlines are untouched because they have no reverse sister edge.
 */
export function organicizeCountrySubdivisionRings(
  cellRingsList: LonLatRing[][]
): LonLatRing[][] {
  if (cellRingsList.length <= 1) return cellRingsList;

  const directedEdgeSet = new Set<string>();
  const undirectedMinAdj = new Map<string, number>();
  const undirectedMaxCos = new Map<string, number>();

  for (let c = 0; c < cellRingsList.length; c++) {
    const rings = cellRingsList[c];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const m =
        ring.length > 1 &&
        Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 1e-7 &&
        Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 1e-7
          ? ring.length - 1
          : ring.length;
      if (m < 3) continue;
      for (let i = 0; i < m; i++) {
        const prev = ring[(i - 1 + m) % m];
        const a = ring[i];
        const b = ring[(i + 1) % m];
        const next = ring[(i + 2) % m];
        const ka = quantizeCoordKey(a);
        const kb = quantizeCoordKey(b);
        if (ka === kb) continue;
        directedEdgeSet.add(`${ka}>${kb}`);

        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 1e-7) continue;

        const prevLen = Math.hypot(a[0] - prev[0], a[1] - prev[1]);
        const nextLen = Math.hypot(next[0] - b[0], next[1] - b[1]);
        const minAdj = Math.min(prevLen, nextLen);
        const cosA = prevLen > 1e-7 ? ((prev[0] - a[0]) * dx + (prev[1] - a[1]) * dy) / (prevLen * len) : 1;
        const cosB = nextLen > 1e-7 ? ((next[0] - b[0]) * -dx + (next[1] - b[1]) * -dy) / (nextLen * len) : 1;
        const worstCos = Math.max(cosA, cosB);

        const uKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const curAdj = undirectedMinAdj.get(uKey);
        if (curAdj === undefined || minAdj < curAdj) {
          undirectedMinAdj.set(uKey, minAdj);
        }
        const curCos = undirectedMaxCos.get(uKey);
        if (curCos === undefined || worstCos > curCos) {
          undirectedMaxCos.set(uKey, worstCos);
        }
      }
    }
  }

  return cellRingsList.map((rings) =>
    rings.map((ring) => {
      const isClosed =
        ring.length > 1 &&
        Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 1e-7 &&
        Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 1e-7;
      const m = isClosed ? ring.length - 1 : ring.length;
      if (m < 3) return ring;

      const out: LonLatRing = [];
      for (let i = 0; i < m; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % m];
        out.push(a);

        const ka = quantizeCoordKey(a);
        const kb = quantizeCoordKey(b);
        if (ka === kb || !directedEdgeSet.has(`${kb}>${ka}`)) {
          continue;
        }

        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 0.11) continue;

        const forward = ka < kb;
        const k0 = forward ? ka : kb;
        const k1 = forward ? kb : ka;
        const uKey = `${k0}|${k1}`;

        const safeAdjLen = undirectedMinAdj.get(uKey) ?? 0;
        if (safeAdjLen < 0.045) continue;

        const worstCos = undirectedMaxCos.get(uKey) ?? 0;
        const cornerGuard = worstCos > 0.72 ? 0.32 : worstCos > 0.45 ? 0.62 : 1.0;

        const p0 = forward ? a : b;
        const p1 = forward ? b : a;
        const cdx = p1[0] - p0[0];
        const cdy = p1[1] - p0[1];
        const nx = -cdy / len;
        const ny = cdx / len;
        const { h1, h2 } = deterministicEdgeWave(k0, k1);
        const maxAmp = Math.min(len * 0.068, 0.11, safeAdjLen * 0.22) * cornerGuard;

        const steps = len >= 0.72 ? [0.18, 0.36, 0.5, 0.64, 0.82] : [0.25, 0.5, 0.75];
        const mids: number[][] = [];
        for (let sIdx = 0; sIdx < steps.length; sIdx++) {
          const t = steps[sIdx];
          const env = Math.sin(Math.PI * t);
          const offset =
            maxAmp * env * (0.64 * h1 + 0.36 * h2 * Math.sin(2 * Math.PI * t));
          mids.push([
            p0[0] + cdx * t + nx * offset,
            p0[1] + cdy * t + ny * offset,
          ]);
        }

        if (forward) {
          for (let mIdx = 0; mIdx < mids.length; mIdx++) {
            out.push(mids[mIdx]);
          }
        } else {
          for (let mIdx = mids.length - 1; mIdx >= 0; mIdx--) {
            out.push(mids[mIdx]);
          }
        }
      }

      if (isClosed && out.length > 0) {
        out.push([out[0][0], out[0][1]]);
      }
      return out;
    })
  );
}

