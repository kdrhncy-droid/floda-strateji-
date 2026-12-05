/**
 * Fast 2D Pole of Inaccessibility (Polylabel) solver for geographical polygon rings.
 *
 * Unlike arithmetic/geometric centroids (`d3.geoCentroid`), which often fall near
 * concave borders, peninsulas, or corners on L-shaped / crescent territories,
 * Polylabel finds the center of the largest inscribed circle inside the polygon
 * (accounting for `cos(lat)` longitude scaling). This places Age of History 3-style
 * province names squarely in the widest interior belly of each territory.
 */

interface PolylabelCell {
  x: number;
  y: number;
  h: number;
  d: number;
  max: number;
}

const SQRT2 = Math.SQRT2;

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  let x = ax;
  let y = ay;
  let dx = bx - x;
  let dy = by - y;

  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = bx;
      y = by;
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }

  dx = px - x;
  dy = py - y;
  return dx * dx + dy * dy;
}

/**
 * Signed distance from (px, py) to polygon rings in isotropic scaled coordinates:
 * positive if inside the polygon, negative if outside.
 */
function pointToPolygonDist(px: number, py: number, rings: number[][][]): number {
  let inside = false;
  let minDistSq = Infinity;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const len = ring.length;
    if (len < 3) continue;

    for (let i = 0, j = len - 1; i < len; j = i++) {
      const a = ring[i];
      const b = ring[j];
      const ax = a[0];
      const ay = a[1];
      const bx = b[0];
      const by = b[1];

      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) {
        inside = !inside;
      }

      const distSq = pointToSegmentDistSq(px, py, ax, ay, bx, by);
      if (distSq < minDistSq) {
        minDistSq = distSq;
      }
    }
  }

  const minDist = Math.sqrt(minDistSq);
  return (inside ? 1 : -1) * minDist;
}

function createCell(x: number, y: number, h: number, rings: number[][][]): PolylabelCell {
  const d = pointToPolygonDist(x, y, rings);
  return {
    x,
    y,
    h,
    d,
    max: d + h * SQRT2,
  };
}

function getCentroidCell(rings: number[][][]): PolylabelCell {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const outer = rings[0];
  const len = outer.length;

  for (let i = 0, j = len - 1; i < len; j = i++) {
    const a = outer[i];
    const b = outer[j];
    const f = a[0] * b[1] - b[0] * a[1];
    cx += (a[0] + b[0]) * f;
    cy += (a[1] + b[1]) * f;
    area += f * 3;
  }

  if (Math.abs(area) < 1e-9) {
    return createCell(outer[0][0], outer[0][1], 0, rings);
  }
  return createCell(cx / area, cy / area, 0, rings);
}

export interface PolylabelResult {
  point: [number, number];
  /** Inscribed circle clearance radius in degrees (latitude-equivalent) */
  radius: number;
}

/**
 * Computes the Pole of Inaccessibility (`[lon, lat]`) and inscribed circle clearance
 * radius for a single polygon's coordinate rings (`number[][][]`).
 */
export function computePolygonPoleOfInaccessibility(
  rawRings: number[][][],
  precision = 0.015
): PolylabelResult | null {
  if (!rawRings || rawRings.length === 0 || !rawRings[0] || rawRings[0].length < 3) {
    return null;
  }

  const outerRaw = rawRings[0];
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (let i = 0; i < outerRaw.length; i++) {
    const pt = outerRaw[i];
    if (!pt || pt.length < 2) continue;
    const lon = pt[0];
    const lat = pt[1];
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) {
    return null;
  }

  const midLatRad = (((minLat + maxLat) * 0.5) * Math.PI) / 180;
  const cosLat = Math.max(0.22, Math.cos(midLatRad));

  // Project longitude by cos(midLat) so horizontal and vertical distances are isotropic
  const scaledRings: number[][][] = rawRings.map((ring) =>
    ring.map((pt) => [pt[0] * cosLat, pt[1]])
  );

  const minX = minLon * cosLat;
  const maxX = maxLon * cosLat;
  const minY = minLat;
  const maxY = maxLat;
  const width = maxX - minX;
  const height = maxY - minY;
  const cellSize = Math.min(width, height);

  if (cellSize <= 1e-7) {
    return {
      point: [(minLon + maxLon) * 0.5, (minLat + maxLat) * 0.5],
      radius: 0,
    };
  }

  let h = cellSize * 0.5;
  const adaptivePrecision = Math.max(1e-4, Math.min(precision, cellSize * 0.04));

  const queue: PolylabelCell[] = [];
  for (let x = minX; x < maxX; x += cellSize) {
    for (let y = minY; y < maxY; y += cellSize) {
      queue.push(createCell(x + h, y + h, h, scaledRings));
    }
  }

  let bestCell = getCentroidCell(scaledRings);
  const bboxCenterCell = createCell(minX + width * 0.5, minY + height * 0.5, 0, scaledRings);
  if (bboxCenterCell.d > bestCell.d) {
    bestCell = bboxCenterCell;
  }

  let iterations = 0;
  const maxIterations = 650;

  while (queue.length > 0 && iterations < maxIterations) {
    iterations++;
    // Pop cell with highest potential `max`
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].max > queue[bestIdx].max) {
        bestIdx = i;
      }
    }
    const cell = queue[bestIdx];
    queue[bestIdx] = queue[queue.length - 1];
    queue.pop();

    if (cell.d > bestCell.d) {
      bestCell = cell;
    }

    if (cell.max - bestCell.d <= adaptivePrecision) {
      continue;
    }

    h = cell.h * 0.5;
    queue.push(createCell(cell.x - h, cell.y - h, h, scaledRings));
    queue.push(createCell(cell.x + h, cell.y - h, h, scaledRings));
    queue.push(createCell(cell.x - h, cell.y + h, h, scaledRings));
    queue.push(createCell(cell.x + h, cell.y + h, h, scaledRings));
  }

  return {
    point: [bestCell.x / cosLat, bestCell.y],
    radius: Math.max(0, bestCell.d),
  };
}
