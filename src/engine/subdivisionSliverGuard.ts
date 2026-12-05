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
