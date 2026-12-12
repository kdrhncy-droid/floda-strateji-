/**
 * Shared procedural elevation, mountain-chain, arid-zone, and 2D FBM noise field
 * used by both topographic relief and seasonal winter snow renderers.
 */

export interface MountainChainDef {
  widthDeg: number;
  height: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

export const WORLD_MOUNTAIN_CHAINS: readonly MountainChainDef[] = [
  // Pontic / North Anatolian Mountains
  { widthDeg: 1.7, height: 0.96, pts: [[31.2, 41.2], [35.5, 40.9], [39.6, 40.7], [42.4, 41.3]] },
  // Western Anatolian & Aegean horst ridges (Kaz, Bozdağ, Menteşe)
  { widthDeg: 1.35, height: 0.66, pts: [[26.8, 39.7], [28.4, 38.4], [29.2, 37.2]] },
  // Taurus & Anti-Taurus -> Eastern Anatolia / Ararat
  { widthDeg: 2.1, height: 1.0, pts: [[29.4, 36.8], [32.8, 37.0], [35.8, 37.7], [39.2, 39.1], [42.2, 39.5], [44.4, 39.7]] },
  // Central-East Anatolian & Armenian Highland bridge
  { widthDeg: 2.5, height: 0.88, pts: [[36.5, 39.6], [39.8, 39.9], [43.5, 40.2], [45.6, 39.6]] },
  // Greater Caucasus
  { widthDeg: 1.9, height: 1.08, pts: [[39.2, 44.0], [42.8, 43.1], [45.8, 42.2], [48.6, 41.1]] },
  // Zagros Mountains (Iran / Iraq frontier)
  { widthDeg: 2.3, height: 0.98, pts: [[44.6, 37.2], [46.8, 34.8], [49.5, 32.4], [52.4, 29.8], [55.0, 28.2]] },
  // Alborz / Elburz (Northern Iran)
  { widthDeg: 1.7, height: 0.96, pts: [[48.8, 37.2], [51.8, 36.1], [54.8, 36.6], [57.8, 37.4]] },
  // European Alps
  { widthDeg: 2.0, height: 1.08, pts: [[5.8, 44.8], [7.8, 46.1], [10.4, 46.9], [13.4, 47.2], [15.8, 47.4]] },
  // Massif Central & Jura (France)
  { widthDeg: 1.5, height: 0.64, pts: [[2.4, 45.4], [3.8, 44.8], [5.8, 46.6]] },
  // Dinaric Alps & Pindus (Balkans / Greece)
  { widthDeg: 1.85, height: 0.92, pts: [[14.8, 45.2], [17.4, 43.6], [19.8, 42.1], [21.1, 40.2], [22.1, 38.6]] },
  // Balkan / Stara Planina & Rhodope
  { widthDeg: 1.7, height: 0.86, pts: [[22.6, 43.2], [24.8, 42.7], [27.2, 42.7]] },
  // Carpathian Arc
  { widthDeg: 2.0, height: 0.94, pts: [[18.4, 49.3], [21.5, 49.1], [24.6, 47.9], [26.2, 45.7], [24.2, 45.3], [22.2, 44.9]] },
  // Pyrenees & Cantabrian
  { widthDeg: 1.65, height: 0.92, pts: [[-6.5, 43.1], [-2.2, 42.9], [0.6, 42.7], [2.8, 42.4]] },
  // Iberian Central / Sierra Nevada
  { widthDeg: 1.7, height: 0.74, pts: [[-5.2, 40.4], [-2.5, 40.2], [-3.3, 37.1]] },
  // Apennines (Italy)
  { widthDeg: 1.4, height: 0.78, pts: [[9.4, 44.4], [11.8, 43.4], [13.6, 42.2], [15.8, 40.4]] },
  // Scottish Highlands
  { widthDeg: 1.3, height: 0.68, pts: [[-5.5, 56.6], [-4.4, 57.3], [-3.5, 57.1]] },
  // Atlas Mountains (Morocco / Algeria)
  { widthDeg: 1.95, height: 0.85, pts: [[-8.4, 31.1], [-4.8, 32.4], [-1.2, 34.0], [3.5, 35.8], [7.2, 36.2]] },
  // Ethiopian Highlands
  { widthDeg: 2.4, height: 0.88, pts: [[37.5, 13.0], [38.8, 10.5], [39.5, 8.2], [37.2, 6.8]] },
  // Scandinavian Mountains
  { widthDeg: 3.0, height: 1.02, pts: [[6.4, 59.8], [9.6, 62.4], [13.8, 65.4], [18.2, 68.2], [22.5, 69.6]] },
  // Ural Mountains
  { widthDeg: 2.6, height: 0.9, pts: [[58.8, 52.2], [59.6, 56.8], [60.2, 61.5], [63.5, 65.8], [66.5, 67.8]] },
  // Himalayas & Karakoram
  { widthDeg: 3.4, height: 1.15, pts: [[73.2, 35.8], [77.5, 32.8], [82.5, 29.6], [88.5, 27.9], [94.8, 28.6]] },
  // Hindu Kush & Pamirs
  { widthDeg: 2.9, height: 1.05, pts: [[66.8, 34.4], [70.8, 36.2], [73.8, 38.6]] },
  // Tian Shan & Altai
  { widthDeg: 3.0, height: 0.98, pts: [[74.2, 41.2], [80.4, 42.4], [86.2, 43.6], [89.5, 48.6], [96.5, 47.2]] },
  // Tibetan Plateau / Kunlun
  { widthDeg: 4.5, height: 0.95, pts: [[79.0, 35.2], [86.5, 34.8], [94.5, 34.2], [100.5, 33.5]] },
  // East Siberian / Verkhoyansk / Stanovoy
  { widthDeg: 3.8, height: 0.95, pts: [[126.0, 56.0], [134.0, 60.5], [130.0, 66.5]] },
  // Japanese Alps
  { widthDeg: 1.6, height: 0.85, pts: [[136.8, 35.8], [138.4, 36.8], [140.2, 38.8], [142.5, 43.4]] },
  // North American Rockies & Coast Ranges
  { widthDeg: 3.8, height: 1.02, pts: [[-136.0, 60.5], [-124.5, 53.5], [-116.5, 48.0], [-110.5, 43.0], [-106.2, 38.5], [-105.5, 35.5]] },
  // Appalachians
  { widthDeg: 2.2, height: 0.72, pts: [[-83.5, 35.4], [-79.5, 38.4], [-75.5, 41.8], [-71.2, 44.6]] },
  // South American Andes
  { widthDeg: 2.6, height: 1.05, pts: [[-76.5, 2.0], [-76.0, -9.5], [-69.5, -18.0], [-69.8, -28.0], [-70.4, -36.0], [-72.2, -45.5], [-73.0, -51.5]] },
];

function hash2D(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm4(x: number, y: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.07;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Ridged multifractal noise [0..1] producing crisp branching mountain spines,
 * eroded alpine ridges, and steep V-shaped valleys for authentic grand-strategy relief.
 */
export function ridgedFbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.56;
  let freq = 1;
  let weight = 1;
  let norm = 0;
  let rx = x;
  let ry = y;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(rx * freq + i * 17.3, ry * freq - i * 11.7);
    let signal = 1 - Math.abs(n * 2 - 1);
    signal = signal * signal;
    signal *= weight;
    weight = Math.max(0.38, Math.min(1, signal * 1.55));
    sum += signal * amp;
    norm += amp;
    // Rotate coordinates each octave so ridges braid organically instead of forming grid blobs
    const nx = rx * 0.8 - ry * 0.6;
    const ny = rx * 0.6 + ry * 0.8;
    rx = nx;
    ry = ny;
    freq *= 2.04;
    amp *= 0.52;
  }
  return norm > 0 ? sum / norm : 0;
}

function distSqToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  let t = lenSq > 1e-6 ? (wx * vx + wy * vy) / lenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return dx * dx + dy * dy;
}

interface PrecomputedMountainChain {
  height: number;
  maxR2: number;
  invDecayDenom: number;
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

const PRECOMPUTED_MOUNTAIN_CHAINS: readonly PrecomputedMountainChain[] =
  WORLD_MOUNTAIN_CHAINS.map((chain) => {
    let minLon = 180;
    let maxLon = -180;
    let minLat = 90;
    let maxLat = -90;
    for (let i = 0; i < chain.pts.length; i++) {
      const p = chain.pts[i];
      if (p[0] < minLon) minLon = p[0];
      if (p[0] > maxLon) maxLon = p[0];
      if (p[1] < minLat) minLat = p[1];
      if (p[1] > maxLat) maxLat = p[1];
    }
    const w = chain.widthDeg;
    const margin = w * 1.6;
    return {
      height: chain.height,
      maxR2: w * w * 2.4,
      invDecayDenom: 1 / (w * w * 0.85),
      minLon: minLon - margin,
      maxLon: maxLon + margin,
      minLat: minLat - margin,
      maxLat: maxLat + margin,
      pts: chain.pts,
    };
  });

export function sampleMountainElevation(lon: number, lat: number): number {
  let maxElev = 0;
  for (let c = 0; c < PRECOMPUTED_MOUNTAIN_CHAINS.length; c++) {
    const chain = PRECOMPUTED_MOUNTAIN_CHAINS[c];
    if (
      lon < chain.minLon ||
      lon > chain.maxLon ||
      lat < chain.minLat ||
      lat > chain.maxLat
    ) {
      continue;
    }

    const pts = chain.pts;
    let bestD2 = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const d2 = distSqToSegment(
        lon,
        lat,
        pts[i][0],
        pts[i][1],
        pts[i + 1][0],
        pts[i + 1][1]
      );
      if (d2 < bestD2) bestD2 = d2;
    }
    if (bestD2 < chain.maxR2) {
      const falloff = Math.exp(-bestD2 * chain.invDecayDenom);
      const e = falloff * chain.height;
      if (e > maxElev) maxElev = e;
    }
  }
  return maxElev;
}

export function isHotAridZone(lon: number, lat: number): boolean {
  // Sahara, Arabian Peninsula, Thar & central Australian interior
  if (lat >= 13 && lat <= 30.2 && lon >= -16 && lon <= 57) return true;
  if (lat >= -29 && lat <= -19 && lon >= 118 && lon <= 142) return true;
  return false;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous 0..1 arid desert weight with wide FBM-warped latitudinal & longitudinal
 * feathering so Sahara/Sahel, Maghreb, and Australian desert edges blend organically.
 */
export function getHotAridWeight(lon: number, lat: number): number {
  const warpLat = (fbm4(lon * 0.085 + 2.7, lat * 0.11 - 1.9) - 0.5) * 4.4;
  const warpLon = (fbm4(lon * 0.075 - 4.1, lat * 0.095 + 3.4) - 0.5) * 5.2;
  const wLat = lat + warpLat;
  const wLon = lon + warpLon;

  const saharaLat =
    smoothstep01(10.5, 16.5, wLat) * (1 - smoothstep01(28.5, 34.2, wLat));
  const saharaLon =
    smoothstep01(-19.0, -13.0, wLon) * (1 - smoothstep01(54.0, 62.0, wLon));
  const sahara = saharaLat * saharaLon;

  const ausLat =
    smoothstep01(-31.5, -26.0, wLat) * (1 - smoothstep01(-20.5, -15.5, wLat));
  const ausLon =
    smoothstep01(114.5, 120.5, wLon) * (1 - smoothstep01(139.0, 145.5, wLon));
  const aus = ausLat * ausLon;

  return Math.max(sahara, aus);
}

export interface ProjectionInverseLut {
  gridW: number;
  gridH: number;
  lon: Float32Array;
  lat: Float32Array;
  ok: Uint8Array;
}

export function buildProjectionInverseLut(
  texW: number,
  texH: number,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
  invert: ((point: [number, number]) => [number, number] | null) | undefined
): ProjectionInverseLut {
  const gridStep = 4;
  const gridW = texW / gridStep + 1;
  const gridH = texH / gridStep + 1;
  const lon = new Float32Array(gridW * gridH);
  const lat = new Float32Array(gridW * gridH);
  const ok = new Uint8Array(gridW * gridH);

  if (!invert) return { gridW, gridH, lon, lat, ok };

  for (let gy = 0; gy < gridH; gy++) {
    const wy = minY + (Math.min(texH, gy * gridStep) / texH) * spanH;
    for (let gx = 0; gx < gridW; gx++) {
      const wx = minX + (Math.min(texW, gx * gridStep) / texW) * spanW;
      const gi = gy * gridW + gx;
      const geo = invert([wx, wy]);
      if (
        geo &&
        Number.isFinite(geo[0]) &&
        Number.isFinite(geo[1]) &&
        Math.abs(geo[0]) <= 180.1 &&
        Math.abs(geo[1]) <= 89.5
      ) {
        ok[gi] = 1;
        lon[gi] = geo[0];
        lat[gi] = geo[1];
      }
    }
  }
  return { gridW, gridH, lon, lat, ok };
}

export function resolveGeoWithLut(
  px: number,
  py: number,
  texW: number,
  texH: number,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
  lut: ProjectionInverseLut,
  invert: ((point: [number, number]) => [number, number] | null) | undefined
): [number, number] | null {
  const gy = Math.min(lut.gridH - 2, py >> 2);
  const fy = (py - (gy << 2)) * 0.25;
  const gx = Math.min(lut.gridW - 2, px >> 2);
  const fx = (px - (gx << 2)) * 0.25;
  const g00 = gy * lut.gridW + gx;
  const g10 = g00 + 1;
  const g01 = g00 + lut.gridW;
  const g11 = g01 + 1;

  if (lut.ok[g00] && lut.ok[g10] && lut.ok[g01] && lut.ok[g11]) {
    const l00 = lut.lon[g00];
    const l10 = lut.lon[g10];
    const l01 = lut.lon[g01];
    const l11 = lut.lon[g11];
    if (
      Math.abs(l10 - l00) < 25 &&
      Math.abs(l01 - l00) < 25 &&
      Math.abs(l11 - l00) < 25
    ) {
      const topLon = l00 + (l10 - l00) * fx;
      const botLon = l01 + (l11 - l01) * fx;
      const topLat = lut.lat[g00] + (lut.lat[g10] - lut.lat[g00]) * fx;
      const botLat = lut.lat[g01] + (lut.lat[g11] - lut.lat[g01]) * fx;
      return [topLon + (botLon - topLon) * fy, topLat + (botLat - topLat) * fy];
    }
  }

  const wx = minX + ((px + 0.5) / texW) * spanW;
  const wy = minY + ((py + 0.5) / texH) * spanH;
  const geo = invert?.([wx, wy]);
  if (
    !geo ||
    !Number.isFinite(geo[0]) ||
    !Number.isFinite(geo[1]) ||
    Math.abs(geo[0]) > 180.1 ||
    Math.abs(geo[1]) > 89.5
  ) {
    return null;
  }
  return geo;
}

