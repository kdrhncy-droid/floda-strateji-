import { GeoProjection } from 'd3-geo';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { GameModeId, MapMode } from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import { MapGeometryCache } from './spatialIndex';

export interface SeaLabelDef {
  id: string;
  name: string;
  coords: [number, number]; // [lon, lat]
  tier: 'OCEAN' | 'SEA' | 'COASTAL';
  angleDeg?: number;
  letterSpacing?: number;
  sizeScale?: number;
  minZoom?: number;
  maxZoom?: number;
}

export interface CompassRoseDef {
  id: string;
  coords: [number, number];
  radiusPx: number;
  withRhumbLines?: boolean;
}

export interface MaritimeLaneDef {
  id: string;
  name: string;
  waypoints: [number, number][];
}

/**
 * Curated open-water labels positioned strictly in water basins so they never
 * clash with dense land cities. Tier 'OCEAN' appears at world view; 'SEA' reveals on zoom;
 * 'COASTAL' (v1.7.0: Marmara, Azak) only appears once the map is zoomed onto the region.
 */
export const OCEAN_AND_SEA_LABELS: SeaLabelDef[] = [
  // Major Oceans (Tier 1)
  {
    id: 'ocean_atlantic_n',
    name: 'KUZEY ATLAS OKYANUSU',
    coords: [-40, 31],
    tier: 'OCEAN',
    angleDeg: -10,
    letterSpacing: 3.2,
  },
  {
    id: 'ocean_atlantic_s',
    name: 'GÜNEY ATLAS OKYANUSU',
    coords: [-11, -27],
    tier: 'OCEAN',
    angleDeg: 8,
    letterSpacing: 2.6,
    sizeScale: 0.88,
  },
  {
    id: 'ocean_indian',
    name: 'HİNT OKYANUSU',
    coords: [76, -15],
    tier: 'OCEAN',
    angleDeg: -4,
    letterSpacing: 3.4,
  },
  {
    id: 'ocean_pacific_w',
    name: 'PASİFİK OKYANUSU',
    coords: [158, 16],
    tier: 'OCEAN',
    angleDeg: -6,
    letterSpacing: 3.4,
  },
  {
    id: 'ocean_pacific_e',
    name: 'BÜYÜK OKYANUS',
    coords: [-136, -12],
    tier: 'OCEAN',
    angleDeg: 5,
    letterSpacing: 3.2,
  },
  {
    id: 'ocean_arctic',
    name: 'KUZEY BUZ DENİZİ',
    coords: [72, 80.5],
    tier: 'OCEAN',
    angleDeg: 0,
    letterSpacing: 2.4,
    sizeScale: 0.86,
  },

  // Regional Historic & Strategic Seas (Tier 2 — curated non-overlapping basins)
  {
    id: 'sea_mediterranean',
    name: 'AKDENİZ',
    coords: [15.4, 34.8],
    tier: 'SEA',
    angleDeg: -4,
    letterSpacing: 2.0,
    sizeScale: 0.94,
    minZoom: 1.7,
  },
  {
    id: 'sea_black',
    name: 'KARADENİZ',
    coords: [34.2, 43.3],
    tier: 'SEA',
    angleDeg: -2,
    letterSpacing: 1.2,
    sizeScale: 0.78,
    minZoom: 1.8,
  },
  {
    id: 'sea_aegean',
    name: 'EGE DENİZİ',
    coords: [25.0, 37.7],
    tier: 'SEA',
    angleDeg: -10,
    letterSpacing: 0.75,
    sizeScale: 0.56,
    minZoom: 2.15,
  },
  {
    id: 'sea_adriatic',
    name: 'ADRİYATİK',
    coords: [15.5, 43.2],
    tier: 'SEA',
    angleDeg: 35,
    letterSpacing: 0.65,
    sizeScale: 0.54,
    minZoom: 2.4,
  },
  {
    id: 'sea_red',
    name: 'KIZILDENİZ',
    coords: [38.4, 20.5],
    tier: 'SEA',
    angleDeg: 58,
    letterSpacing: 0.75,
    sizeScale: 0.58,
    minZoom: 2.15,
  },
  {
    id: 'sea_persian',
    name: 'BASRA KÖRFEZİ',
    coords: [51.3, 26.8],
    tier: 'SEA',
    angleDeg: 28,
    letterSpacing: 0.75,
    sizeScale: 0.56,
    minZoom: 2.25,
  },
  {
    id: 'sea_caspian',
    name: 'HAZAR DENİZİ',
    coords: [51.0, 41.5],
    tier: 'SEA',
    angleDeg: -74,
    letterSpacing: 0.85,
    sizeScale: 0.66,
    minZoom: 1.85,
  },
  {
    id: 'sea_baltic',
    name: 'BALTIK DENİZİ',
    coords: [19.5, 57.3],
    tier: 'SEA',
    angleDeg: -24,
    letterSpacing: 0.95,
    sizeScale: 0.66,
    minZoom: 1.85,
  },
  {
    id: 'sea_north',
    name: 'KUZEY DENİZİ',
    coords: [3.2, 56.6],
    tier: 'SEA',
    angleDeg: -8,
    letterSpacing: 1.0,
    sizeScale: 0.74,
    minZoom: 1.75,
  },
  {
    id: 'sea_biscay',
    name: 'BİSKAY KÖRFEZİ',
    coords: [-5.4, 45.4],
    tier: 'SEA',
    angleDeg: -8,
    letterSpacing: 0.85,
    sizeScale: 0.68,
    minZoom: 1.9,
  },
  {
    id: 'sea_arabian',
    name: 'ARAP DENİZİ',
    coords: [64.5, 14.8],
    tier: 'SEA',
    angleDeg: -6,
    letterSpacing: 1.75,
    sizeScale: 0.9,
    minZoom: 1.75,
  },
  {
    id: 'sea_bengal',
    name: 'BENGAL KÖRFEZİ',
    coords: [89.0, 13.5],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.5,
    sizeScale: 0.86,
    minZoom: 1.75,
  },
  {
    id: 'sea_south_china',
    name: 'GÜNEY ÇİN DENİZİ',
    coords: [114.2, 12.6],
    tier: 'SEA',
    angleDeg: -22,
    letterSpacing: 1.5,
    sizeScale: 0.84,
    minZoom: 1.75,
  },
  {
    id: 'sea_japan',
    name: 'JAPON DENİZİ',
    coords: [135.5, 41.5],
    tier: 'SEA',
    angleDeg: -34,
    letterSpacing: 1.15,
    sizeScale: 0.74,
    minZoom: 1.85,
  },
  {
    id: 'sea_caribbean',
    name: 'KARAYİP DENİZİ',
    coords: [-75.5, 15.2],
    tier: 'SEA',
    angleDeg: -6,
    letterSpacing: 1.45,
    sizeScale: 0.84,
    minZoom: 1.75,
  },
  {
    id: 'sea_mexico',
    name: 'MEKSİKA KÖRFEZİ',
    coords: [-90.2, 25.1],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.25,
    sizeScale: 0.78,
    minZoom: 1.75,
  },
  {
    id: 'ocean_southern',
    name: 'GÜNEY OKYANUSU',
    coords: [-30, -60],
    tier: 'OCEAN',
    angleDeg: 3,
    letterSpacing: 3.0,
    sizeScale: 0.9,
  },
  {
    id: 'sea_levant',
    name: 'LEVANT DENİZİ',
    coords: [32.4, 33.4],
    tier: 'SEA',
    angleDeg: -26,
    letterSpacing: 1.25,
    sizeScale: 0.72,
    minZoom: 2.1,
  },
  {
    id: 'gulf_aden',
    name: 'ADEN KÖRFEZİ',
    coords: [47.5, 13.0],
    tier: 'SEA',
    angleDeg: 32,
    letterSpacing: 1.25,
    sizeScale: 0.62,
    minZoom: 2.25,
  },
  {
    id: 'sea_okhotsk',
    name: 'OHOTSK DENİZİ',
    coords: [148, 55],
    tier: 'SEA',
    angleDeg: -8,
    letterSpacing: 1.6,
    sizeScale: 0.8,
    minZoom: 1.85,
  },
  {
    id: 'sea_bering',
    name: 'BERİNG DENİZİ',
    coords: [-178, 58],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.6,
    sizeScale: 0.8,
    minZoom: 1.85,
  },
  {
    id: 'sea_philippine',
    name: 'FİLİPİN DENİZİ',
    coords: [133, 17],
    tier: 'SEA',
    angleDeg: 75,
    letterSpacing: 1.5,
    sizeScale: 0.76,
    minZoom: 1.9,
  },
  {
    id: 'gulf_guinea',
    name: 'GİNE KÖRFEZİ',
    coords: [-2.0, 2.5],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.6,
    sizeScale: 0.82,
    minZoom: 1.8,
  },
  {
    id: 'gulf_hudson',
    name: 'HUDSON KÖRFEZİ',
    coords: [-85, 60],
    tier: 'SEA',
    angleDeg: 0,
    letterSpacing: 1.4,
    sizeScale: 0.7,
    minZoom: 1.85,
  },
  {
    id: 'sea_labrador',
    name: 'LABRADOR DENİZİ',
    coords: [-55, 57],
    tier: 'SEA',
    angleDeg: -40,
    letterSpacing: 1.5,
    sizeScale: 0.76,
    minZoom: 1.9,
  },
  {
    id: 'gulf_alaska',
    name: 'ALASKA KÖRFEZİ',
    coords: [-145, 56],
    tier: 'SEA',
    angleDeg: 25,
    letterSpacing: 1.5,
    sizeScale: 0.76,
    minZoom: 1.9,
  },
  {
    id: 'sea_coral',
    name: 'MERCAN DENİZİ',
    coords: [155, -18],
    tier: 'SEA',
    angleDeg: 15,
    letterSpacing: 1.6,
    sizeScale: 0.8,
    minZoom: 1.85,
  },
  {
    id: 'sea_tasman',
    name: 'TASMAN DENİZİ',
    coords: [160, -38],
    tier: 'SEA',
    angleDeg: -35,
    letterSpacing: 1.5,
    sizeScale: 0.76,
    minZoom: 1.85,
  },
  {
    id: 'sea_java',
    name: 'JAVA DENİZİ',
    coords: [110.5, -5.2],
    tier: 'SEA',
    angleDeg: -14,
    letterSpacing: 1.25,
    sizeScale: 0.62,
    minZoom: 2.35,
  },
  {
    id: 'sea_marmara',
    name: 'MARMARA DENİZİ',
    coords: [28.0, 40.75],
    tier: 'COASTAL',
    angleDeg: -12,
    letterSpacing: 0.9,
    sizeScale: 0.76,
    minZoom: 3.35,
  },
  {
    id: 'sea_azov',
    name: 'AZAK DENİZİ',
    coords: [36.9, 46.2],
    tier: 'COASTAL',
    angleDeg: 0,
    letterSpacing: 0.9,
    sizeScale: 0.78,
    minZoom: 3.35,
  },
];

/**
 * Three open-ocean cartographic compass roses tucked well away from land masses.
 */
export const COMPASS_ROSES: CompassRoseDef[] = [
  { id: 'rose_atlantic', coords: [-37, 23], radiusPx: 26, withRhumbLines: true },
  { id: 'rose_indian', coords: [75, -24], radiusPx: 22, withRhumbLines: true },
  { id: 'rose_pacific', coords: [-140, 10], radiusPx: 23, withRhumbLines: false },
];

/**
 * Pure open-water maritime lanes connecting major historic & modern straits.
 * Drawn beneath land polygons so they naturally hug coasts without crossing inland.
 */
export const MARITIME_SEA_LANES: MaritimeLaneDef[] = [
  {
    id: 'lane_med_black',
    name: 'Akdeniz – Boğazlar Hattı',
    waypoints: [
      [-6.5, 36.0],
      [2.0, 37.8],
      [12.0, 37.2],
      [21.0, 35.6],
      [25.6, 38.6],
      [29.1, 41.2],
      [33.8, 43.8],
    ],
  },
  {
    id: 'lane_levant_suez',
    name: 'Doğu Akdeniz – İskenderiye Hattı',
    waypoints: [
      [21.0, 35.6],
      [29.8, 33.2],
      [33.4, 34.4],
    ],
  },
  {
    id: 'lane_spice_indian',
    name: 'Kızıldeniz – Hint – Malakka Baharat Yolu',
    waypoints: [
      [34.5, 26.8],
      [42.8, 13.0],
      [54.5, 13.8],
      [68.0, 14.2],
      [77.5, 6.2],
      [92.0, 6.0],
      [101.0, 2.5],
      [109.5, 8.5],
      [118.0, 20.5],
      [128.0, 32.5],
    ],
  },
  {
    id: 'lane_hormuz_arabian',
    name: 'Hürmüz – Arap Denizi Hattı',
    waypoints: [
      [51.2, 26.8],
      [56.4, 26.4],
      [62.0, 21.5],
      [68.0, 14.2],
    ],
  },
  {
    id: 'lane_north_baltic',
    name: 'Manş – Kuzey Denizi – Baltık Hansa Hattı',
    waypoints: [
      [-5.5, 49.0],
      [1.4, 51.0],
      [5.5, 55.2],
      [11.2, 57.6],
      [13.4, 55.3],
      [19.6, 57.4],
      [23.5, 59.8],
    ],
  },
  {
    id: 'lane_atlantic_cape',
    name: 'Atlantik – Ümit Burnu Rotası',
    waypoints: [
      [-9.8, 38.5],
      [-17.2, 27.5],
      [-20.5, 12.0],
      [-8.0, -5.0],
      [8.0, -24.0],
      [19.5, -36.5],
      [44.0, -28.0],
      [62.0, -10.0],
      [77.5, 6.2],
    ],
  },
  {
    id: 'lane_transatlantic',
    name: 'Transatlantik Hat',
    waypoints: [
      [-9.8, 38.5],
      [-28.0, 37.5],
      [-52.0, 28.0],
      [-71.0, 21.0],
      [-83.0, 23.8],
    ],
  },
];

/**
 * Returns 0..1 seasonal Arctic sea-ice opacity for the given calendar month (1..12).
 * Peak winter (Dec-Feb) yields distinct translucent Arctic pack-ice shelves; summer melts completely.
 */
export function getArcticSeaIceIntensity(month: number): number {
  if (month === 12 || month === 1 || month === 2) return 0.24;
  if (month === 11 || month === 3) return 0.13;
  if (month === 4 || month === 10) return 0.05;
  return 0;
}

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

function fbm3(x: number, y: number): number {
  const n0 = valueNoise2D(x, y);
  const n1 = valueNoise2D(x * 2.03 + 17.1, y * 2.07 - 9.3);
  const n2 = valueNoise2D(x * 4.11 - 5.7, y * 4.09 + 13.4);
  return n0 * 0.56 + n1 * 0.29 + n2 * 0.15;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure deterministic AoH3 bathymetric color ramp:
 * - Deep abyssal ocean centers (coastalProximity01 = 0): #0c151e -> #13212e
 * - Mid-depth organic basins (coastalProximity01 ~ 0.35..0.68): #1b2e3d -> #223849
 * - Shallow coastal shelves (coastalProximity01 -> 1.0): #2c475a -> #38586d
 */
export function sampleBathymetricOceanRgb(
  coastalProximity01: number,
  macroFbm01: number,
  microFbm01: number,
  atmosLight01: number
): [number, number, number] {
  const prox = clamp01(coastalProximity01);
  const macro = clamp01(macroFbm01);
  const micro = clamp01(microFbm01);
  const light = clamp01(atmosLight01);

  // Subtle organic depth perturbation so bathymetric shelves undulate naturally
  const warped = clamp01(prox + (macro - 0.5) * 0.14 + (micro - 0.5) * 0.045);

  let r: number;
  let g: number;
  let b: number;

  if (warped < 0.32) {
    // Abyssal trench -> open ocean floor: #0c151e (12,21,30) -> #13212e (19,33,46)
    const t = smoothstep(0.0, 0.32, warped);
    const basinMod = (macro - 0.5) * 0.25;
    const k = clamp01(t + basinMod);
    r = lerpNum(12, 19, k);
    g = lerpNum(21, 33, k);
    b = lerpNum(30, 46, k);
  } else if (warped < 0.66) {
    // Open ocean -> mid-depth continental slope: #13212e -> #1b2e3d (27,46,61) -> #223849 (34,56,73)
    const t = smoothstep(0.32, 0.66, warped);
    if (t < 0.5) {
      const k = t * 2;
      r = lerpNum(19, 27, k);
      g = lerpNum(33, 46, k);
      b = lerpNum(46, 61, k);
    } else {
      const k = (t - 0.5) * 2;
      r = lerpNum(27, 34, k);
      g = lerpNum(46, 56, k);
      b = lerpNum(61, 73, k);
    }
  } else {
    // Mid-depth -> shallow coastal slate-turquoise shelf: #223849 -> #2c475a (44,71,90) -> #38586d (56,88,109)
    const t = smoothstep(0.66, 1.0, warped);
    if (t < 0.52) {
      const k = t / 0.52;
      r = lerpNum(34, 44, k);
      g = lerpNum(56, 71, k);
      b = lerpNum(73, 90, k);
    } else {
      const k = (t - 0.52) / 0.48;
      r = lerpNum(44, 56, k);
      g = lerpNum(71, 88, k);
      b = lerpNum(90, 109, k);
    }
  }

  // Ultra-subtle atmospheric surface sheen & organic water grain (non-fatiguing, zero cartoon neon)
  const grain = (micro - 0.5) * 5.2 + (light - 0.5) * 5.8;
  return [
    Math.max(8, Math.min(82, Math.round(r + grain * 0.72))),
    Math.max(15, Math.min(112, Math.round(g + grain * 0.92))),
    Math.max(22, Math.min(134, Math.round(b + grain * 1.05))),
  ];
}

interface CachedBathymetricOceanLayer {
  key: string;
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
}

let cachedBathymetricOcean: CachedBathymetricOceanLayer | null = null;

/**
 * Computes a fast 2-pass Chamfer 3-4 distance transform from all land pixels in a compact
 * 320x160 world-space land mask so coastal shelves (Aegean, Adriatic, Azov, English Channel,
 * Northern Caspian, all continental rims) and deep abyssal basins emerge naturally.
 */
function buildCoastalDistanceField(
  maskW: number,
  maskH: number,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
  cache: MapGeometryCache
): Float32Array {
  const dist = new Float32Array(maskW * maskH);
  const INF = 1e6;
  dist.fill(INF);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) {
    dist.fill(24);
    return dist;
  }

  mCtx.save();
  mCtx.scale(maskW / spanW, maskH / spanH);
  mCtx.translate(-minX, -minY);
  mCtx.fillStyle = '#ffffff';
  if (cache.landUnionPath) {
    mCtx.fill(cache.landUnionPath);
  } else {
    for (const id in cache.paths) {
      const p = cache.paths[id];
      if (p) mCtx.fill(p);
    }
  }
  mCtx.restore();

  const imgData = mCtx.getImageData(0, 0, maskW, maskH).data;
  for (let i = 0; i < maskW * maskH; i++) {
    if (imgData[i * 4 + 3] > 40) {
      dist[i] = 0;
    }
  }

  // Pass 1: top-left to bottom-right (Chamfer 1.0 / 1.414)
  for (let y = 0; y < maskH; y++) {
    const row = y * maskW;
    for (let x = 0; x < maskW; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) {
        const cand = dist[idx - 1] + 1;
        if (cand < d) d = cand;
      }
      if (y > 0) {
        const up = idx - maskW;
        const cand = dist[up] + 1;
        if (cand < d) d = cand;
        if (x > 0) {
          const candUL = dist[up - 1] + 1.414;
          if (candUL < d) d = candUL;
        }
        if (x + 1 < maskW) {
          const candUR = dist[up + 1] + 1.414;
          if (candUR < d) d = candUR;
        }
      }
      dist[idx] = d;
    }
  }

  // Pass 2: bottom-right to top-left
  for (let y = maskH - 1; y >= 0; y--) {
    const row = y * maskW;
    for (let x = maskW - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x + 1 < maskW) {
        const cand = dist[idx + 1] + 1;
        if (cand < d) d = cand;
      }
      if (y + 1 < maskH) {
        const dn = idx + maskW;
        const cand = dist[dn] + 1;
        if (cand < d) d = cand;
        if (x > 0) {
          const candDL = dist[dn - 1] + 1.414;
          if (candDL < d) d = candDL;
        }
        if (x + 1 < maskW) {
          const candDR = dist[dn + 1] + 1.414;
          if (candDR < d) d = candDR;
        }
      }
      dist[idx] = d;
    }
  }

  return dist;
}

function getOrBuildBathymetricOceanTexture(
  cache: MapGeometryCache,
  month: number,
  seasonalSnowEnabled: boolean,
  projection: GeoProjection
): CachedBathymetricOceanLayer | null {
  if (typeof document === 'undefined') return null;

  const cacheKey = `${cache.dimsKey}:m${month}:s${seasonalSnowEnabled ? 1 : 0}`;
  if (cachedBathymetricOcean && cachedBathymetricOcean.key === cacheKey) {
    return cachedBathymetricOcean;
  }

  const pLeft = projection([-180, 0]);
  const pRight = projection([180, 0]);
  const pTop = projection([0, 89.5]);
  const pBot = projection([0, -89.5]);
  if (!pLeft || !pRight || !pTop || !pBot) return null;

  const minX = Math.min(pLeft[0], pRight[0]) - 10;
  const maxX = Math.max(pLeft[0], pRight[0]) + 10;
  const minY = Math.min(pTop[1], pBot[1]) - 10;
  const maxY = Math.max(pTop[1], pBot[1]) + 10;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);

  const maskW = 320;
  const maskH = 160;
  const distField = buildCoastalDistanceField(
    maskW,
    maskH,
    minX,
    minY,
    spanW,
    spanH,
    cache
  );

  const texW = 768;
  const texH = 384;
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(texW, texH);
  const data = img.data;
  const iceIntensity = seasonalSnowEnabled ? getArcticSeaIceIntensity(month) : 0;

  for (let py = 0; py < texH; py++) {
    const v = (py + 0.5) / texH;
    const my = v * (maskH - 1);
    const y0 = Math.floor(my);
    const y1 = Math.min(maskH - 1, y0 + 1);
    const fy = my - y0;
    const row0 = y0 * maskW;
    const row1 = y1 * maskW;

    // Gentle north-west atmospheric sheen across the globe + slight polar cooling
    const latFactor = Math.abs(v - 0.5) * 2; // 0 at equator, 1 at poles

    for (let px = 0; px < texW; px++) {
      const u = (px + 0.5) / texW;
      const mx = u * (maskW - 1);
      const x0 = Math.floor(mx);
      const x1 = Math.min(maskW - 1, x0 + 1);
      const fx = mx - x0;

      // Bilinear distance to nearest coastline (in mask cells)
      const d00 = distField[row0 + x0];
      const d10 = distField[row0 + x1];
      const d01 = distField[row1 + x0];
      const d11 = distField[row1 + x1];
      const dTop = d00 + (d10 - d00) * fx;
      const dBot = d01 + (d11 - d01) * fx;
      const coastDist = dTop + (dBot - dTop) * fy;

      // Exponential falloff turns coastDist into smooth [0..1] bathymetric shelf proximity:
      // 0..2.5 cells -> shallow shelf (0.68..1.0); 2.5..8.5 cells -> mid-depth (0.30..0.68); >10 cells -> abyssal
      const coastalProximity01 = Math.exp(-coastDist / 5.4);

      const macroFbm = fbm3(u * 9.5 + 3.7, v * 5.2 - 1.9);
      const microFbm = fbm3(u * 29.0 - 7.3, v * 16.5 + 4.1);
      const atmosLight =
        0.52 +
        (0.5 - Math.hypot(u - 0.44, v - 0.42)) * 0.34 -
        latFactor * 0.12;

      let [r, g, b] = sampleBathymetricOceanRgb(
        coastalProximity01,
        macroFbm,
        microFbm,
        atmosLight
      );

      // Subtle northern polar pack-ice frost tint in winter months
      if (iceIntensity > 0.01 && v < 0.145) {
        const polarT = smoothstep(0.145, 0.025, v);
        const iceMix = clamp01(polarT * iceIntensity * (1.2 + macroFbm * 0.9));
        r = Math.round(lerpNum(r, 178, iceMix));
        g = Math.round(lerpNum(g, 198, iceMix));
        b = Math.round(lerpNum(b, 214, iceMix));
      }

      const p4 = (py * texW + px) * 4;
      data[p4] = r;
      data[p4 + 1] = g;
      data[p4 + 2] = b;
      data[p4 + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedBathymetricOcean = {
    key: cacheKey,
    canvas,
    minX,
    minY,
    spanW,
    spanH,
  };
  return cachedBathymetricOcean;
}

/**
 * Renders wide-tracked uppercase/italic cartographic text cleanly across all browsers
 * without relying on non-standard canvas letterSpacing support.
 */
function drawSpacedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  spacingWorld: number
): void {
  if (spacingWorld <= 0.05 || text.length <= 1) {
    ctx.fillText(text, 0, 0);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + spacingWorld * (chars.length - 1);
  let cursor = -totalWidth / 2;
  for (let i = 0; i < chars.length; i++) {
    const chW = widths[i];
    ctx.fillText(chars[i], cursor + chW / 2, 0);
    cursor += chW + spacingWorld;
  }
}

function strokeSoftCoastalShelfBands(
  ctx: CanvasRenderingContext2D,
  transformK: number,
  visibleFeatures: GeoCountryFeature[],
  classifiedBorders: ClassifiedBorderMap
): void {
  const scalePow = Math.pow(Math.max(0.75, transformK), 0.78);
  const deepShelfW = Math.min(13.5, Math.max(3.6, 10.2 / scalePow));
  const midShelfW = Math.min(7.4, Math.max(2.0, 5.4 / scalePow));
  const shallowShelfW = Math.min(3.2, Math.max(0.95, 2.3 / scalePow));

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft outer mid-depth slope halo (#223849)
  ctx.strokeStyle = 'rgba(34, 56, 73, 0.24)';
  ctx.lineWidth = deepShelfW;
  for (const feat of visibleFeatures) {
    const coastPath = classifiedBorders.get(feat.id)?.coastline;
    if (coastPath) ctx.stroke(coastPath);
  }

  // Soft layered coastal shelf (#2c475a)
  ctx.strokeStyle = 'rgba(44, 71, 90, 0.28)';
  ctx.lineWidth = midShelfW;
  for (const feat of visibleFeatures) {
    const coastPath = classifiedBorders.get(feat.id)?.coastline;
    if (coastPath) ctx.stroke(coastPath);
  }

  // Delicate shallow-water turquoise-slate rim hugging coastlines (#38586d)
  ctx.strokeStyle = 'rgba(56, 88, 109, 0.30)';
  ctx.lineWidth = shallowShelfW;
  for (const feat of visibleFeatures) {
    const coastPath = classifiedBorders.get(feat.id)?.coastline;
    if (coastPath) ctx.stroke(coastPath);
  }

  ctx.restore();
}

/**
 * Renders the Age of History 3-inspired realistic dark bathymetric ocean:
 * - Offscreen-cached (rebuilt once per resize/month) multi-layer bathymetry from abyssal slate-navy
 *   (#0c151e -> #13212e) through organic FBM mid-depth (#1b2e3d -> #223849) to soft coastal shelves
 *   (#2c475a -> #38586d) across the Aegean, Adriatic, Azov, Channel, Northern Caspian, and all coasts.
 * - Subtle winter polar ice shelf and understated low-contrast ocean watermarks.
 */
export interface PlacedSeaLabel {
  label: SeaLabelDef;
  x: number;
  y: number;
  fontPx: number;
  spacingPx: number;
  alpha: number;
  box: { minX: number; minY: number; maxX: number; maxY: number };
}

/**
 * Selects & lays out ocean/sea watermarks with strict rotated bounding-box
 * collision avoidance so no two sea labels ever overlap at any zoom level.
 */
export function selectNonOverlappingSeaLabels(
  labels: ReadonlyArray<SeaLabelDef>,
  projection: GeoProjection,
  zoomK: number
): PlacedSeaLabel[] {
  const safeK = Math.max(0.5, zoomK);
  const invK = 1 / safeK;
  const padWorld = 3.5 * invK;

  // Higher priority for regional/coastal basins once zoomed in so global ocean tags yield cleanly
  const tierPriority = (t: SeaLabelDef['tier']) =>
    safeK >= 2.5 ? (t === 'COASTAL' ? 0 : t === 'SEA' ? 1 : 2) : t === 'OCEAN' ? 0 : t === 'SEA' ? 1 : 2;

  const candidates = [...labels].sort((a, b) => tierPriority(a.tier) - tierPriority(b.tier));
  const placed: PlacedSeaLabel[] = [];

  for (const lbl of candidates) {
    const isOcean = lbl.tier === 'OCEAN';
    const isCoastalSea = lbl.tier === 'COASTAL';
    const minZ = lbl.minZoom ?? (isCoastalSea ? 3.2 : isOcean ? 0 : 1.75);
    const maxZ = lbl.maxZoom ?? (isOcean ? 2.95 : 99);
    if (safeK < minZ || safeK > maxZ) continue;

    const pt = projection(lbl.coords);
    if (!pt) continue;

    const scale = lbl.sizeScale ?? 1.0;
    const baseFontPx = isOcean
      ? Math.max(6.0, Math.min(11.6, 10.2 * invK * Math.sqrt(safeK)))
      : isCoastalSea
      ? Math.max(2.6, Math.min(5.2, 6.4 * invK * Math.pow(safeK, 0.28) * 0.8))
      : Math.max(3.2, Math.min(6.8, 6.8 * invK * Math.pow(safeK, 0.28)));
    const fontPx = baseFontPx * scale;
    const spacingPx = (lbl.letterSpacing || 1.2) * invK * (isOcean ? 1.05 : 0.62);

    const alpha = isOcean
      ? Math.max(0.09, Math.min(0.21, 0.25 - safeK * 0.036))
      : isCoastalSea
      ? Math.max(0.12, Math.min(0.25, (safeK - 3.0) * 0.14))
      : Math.max(0.1, Math.min(0.22, (safeK - 1.55) * 0.16));

    // Conservative rotated AABB around spaced serif text
    const charCount = Math.max(1, lbl.name.length);
    const textW = charCount * fontPx * 0.72 + Math.max(0, charCount - 1) * spacingPx;
    const textH = fontPx * 1.25;
    const rad = ((lbl.angleDeg || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const halfW = (textW * cos + textH * sin) * 0.5 + padWorld;
    const halfH = (textW * sin + textH * cos) * 0.5 + padWorld;

    const box = {
      minX: pt[0] - halfW,
      maxX: pt[0] + halfW,
      minY: pt[1] - halfH,
      maxY: pt[1] + halfH,
    };

    const collides = placed.some(
      (p) =>
        !(
          box.maxX <= p.box.minX ||
          box.minX >= p.box.maxX ||
          box.maxY <= p.box.minY ||
          box.minY >= p.box.maxY
        )
    );
    if (collides) continue;

    placed.push({
      label: lbl,
      x: pt[0],
      y: pt[1],
      fontPx,
      spacingPx,
      alpha,
      box,
    });
  }

  return placed;
}

export function renderCartographicOceanLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  cache: MapGeometryCache;
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders?: ClassifiedBorderMap | null;
  projection: GeoProjection;
  mapMode: MapMode;
  tick: number;
  gameMode?: GameModeId;
  seasonalSnowEnabled?: boolean;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    cache,
    visibleFeatures,
    classifiedBorders,
    projection,
    tick,
    gameMode,
    seasonalSnowEnabled = true,
  } = params;

  const invK = 1 / Math.max(0.5, transform.k);
  const month = getCalendarMonthForTick(tick, gameMode);

  // 1. Deep Abyssal Backdrop outside the projected globe
  ctx.fillStyle = '#080f17';
  ctx.fillRect(0, 0, width, height);

  // Enter World Space for projected bathymetric water basin & soft coastal shelf
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  if (cache.spherePath) {
    ctx.fillStyle = '#0e1924';
    ctx.fill(cache.spherePath);

    ctx.save();
    ctx.clip(cache.spherePath);

    // 2. Single <0.15ms blit of cached multi-layer bathymetric FBM ocean texture
    const oceanTex = getOrBuildBathymetricOceanTexture(
      cache,
      month,
      seasonalSnowEnabled,
      projection
    );
    if (oceanTex) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        oceanTex.canvas,
        oceanTex.minX,
        oceanTex.minY,
        oceanTex.spanW,
        oceanTex.spanH
      );
    }

    // 3. Soft layered shallow coastal shelf refinement (keeps narrow straits & islands crisp at high zoom)
    if (classifiedBorders && visibleFeatures.length > 0) {
      strokeSoftCoastalShelfBands(
        ctx,
        transform.k,
        visibleFeatures,
        classifiedBorders
      );
    }

    // 4. Understated Low-Contrast Sea & Ocean Watermark Labels (zero overlaps enforced)
    const placedLabels = selectNonOverlappingSeaLabels(
      OCEAN_AND_SEA_LABELS,
      projection,
      transform.k
    );
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const item of placedLabels) {
      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.label.angleDeg) {
        ctx.rotate((item.label.angleDeg * Math.PI) / 180);
      }
      ctx.font = `italic 600 ${item.fontPx}px "Cinzel", Georgia, "Times New Roman", serif`;
      ctx.fillStyle = `rgba(162, 192, 214, ${item.alpha})`;
      drawSpacedCenteredText(ctx, item.label.name, item.spacingPx);
      ctx.restore();
    }
    ctx.restore();

    ctx.restore(); // end spherePath clip

    // Crisp dark-ink globe edge (#050a10)
    ctx.lineWidth = 1.15 * invK;
    ctx.strokeStyle = 'rgba(5, 10, 16, 0.92)';
    ctx.stroke(cache.spherePath);
  } else if (classifiedBorders && visibleFeatures.length > 0) {
    strokeSoftCoastalShelfBands(
      ctx,
      transform.k,
      visibleFeatures,
      classifiedBorders
    );
  }

  ctx.restore();
}
