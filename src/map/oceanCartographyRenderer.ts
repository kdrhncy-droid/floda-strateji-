import { GeoProjection } from 'd3-geo';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { GameModeId, MapMode } from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import {
  renderZoomAdaptiveOceanDetail,
  resolveOceanQualityLod,
} from './oceanDetailLodRenderer';
import { MapGeometryCache } from './spatialIndex';
import { buildCoastalDistanceField } from './worldLandMaskCache';
import { sampleBathymetricOceanRgb } from './oceanBathymetryPalette';
import { isHoi4HybridMapActive } from './hoi4CartographyMode';
import {
  computeOceanSunGlintSpec,
  renderOceanSunGlint,
  type OceanSunGlintSpec,
} from './oceanSunGlintRenderer';

export { computeOceanSunGlintSpec, sampleBathymetricOceanRgb };
export type { OceanSunGlintSpec };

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
  /** Optional longitudinal basin width in degrees; label font shrinks smoothly to stay strictly inside water. */
  maxLonSpanDeg?: number;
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
    maxLonSpanDeg: 4.0,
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
    maxLonSpanDeg: 3.8,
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
    maxLonSpanDeg: 4.4,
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
    maxLonSpanDeg: 3.6,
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
    maxLonSpanDeg: 4.8,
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
    coords: [28.05, 40.72],
    tier: 'COASTAL',
    angleDeg: -10,
    letterSpacing: 0.35,
    sizeScale: 0.56,
    minZoom: 4.8,
    maxLonSpanDeg: 2.05,
  },
  {
    id: 'sea_azov',
    name: 'AZAK DENİZİ',
    coords: [36.9, 46.2],
    tier: 'COASTAL',
    angleDeg: 0,
    letterSpacing: 0.45,
    sizeScale: 0.64,
    minZoom: 4.2,
    maxLonSpanDeg: 2.35,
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

interface CachedBathymetricOceanLayer {
  key: string;
  canvas: HTMLCanvasElement;
  texW: number;
  texH: number;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
}

const MAX_OCEAN_TEXTURE_CACHE = 12;
const oceanTextureCache = new Map<string, CachedBathymetricOceanLayer>();
const coastalDistanceFieldCache = new Map<string, Float32Array>();

function getOrBuildBathymetricOceanTexture(
  cache: MapGeometryCache,
  month: number,
  seasonalSnowEnabled: boolean,
  projection: GeoProjection,
  hdMode: boolean
): CachedBathymetricOceanLayer | null {
  if (typeof document === 'undefined') return null;

  const iceIntensity = seasonalSnowEnabled ? getArcticSeaIceIntensity(month) : 0;
  const iceBucket = Math.round(iceIntensity * 20);
  const qualityTag = hdMode ? 'hd' : 'std';
  const isHoi4 = isHoi4HybridMapActive();
  const cacheKey = `${cache.dimsKey}:ice${iceBucket}:${qualityTag}:${isHoi4 ? 'hoi4' : 'aoh3'}`;
  const existingTex = oceanTextureCache.get(cacheKey);
  if (existingTex) {
    return existingTex;
  }

  const pLeft = projection([-180, 0]);
  const pRight = projection([180, 0]);
  const pTop = projection([0, 89.5]);
  const pBot = projection([0, -89.5]);
  if (!pLeft || !pRight || !pTop || !pBot) return null;

  const minX = Math.min(pLeft[0], pRight[0]);
  const maxX = Math.max(pLeft[0], pRight[0]);
  const minY = Math.min(pTop[1], pBot[1]) - 10;
  const maxY = Math.max(pTop[1], pBot[1]) + 10;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);

  const maskW = hdMode ? 640 : 320;
  const maskH = hdMode ? 320 : 160;
  const distKey = `${cache.dimsKey}:${maskW}x${maskH}:periodic`;
  let distField = coastalDistanceFieldCache.get(distKey);
  if (!distField) {
    distField = buildCoastalDistanceField(
      maskW,
      maskH,
      minX,
      minY,
      spanW,
      spanH,
      cache.paths
    );
    // Stitch East/West distance field across the ±180° antimeridian seamlessly
    const stitchWidth = hdMode ? 10 : 6;
    for (let y = 0; y < maskH; y++) {
      const row = y * maskW;
      const edgeMin = Math.min(distField[row], distField[row + maskW - 1]);
      distField[row] = edgeMin;
      distField[row + maskW - 1] = edgeMin;
      for (let x = 1; x < stitchWidth; x++) {
        distField[row + x] = Math.min(distField[row + x], distField[row + x - 1] + 1);
        const rx = maskW - 1 - x;
        distField[row + rx] = Math.min(distField[row + rx], distField[row + rx + 1] + 1);
      }
    }
    if (coastalDistanceFieldCache.size >= 4) {
      const oldestDistKey = coastalDistanceFieldCache.keys().next().value;
      if (oldestDistKey !== undefined) coastalDistanceFieldCache.delete(oldestDistKey);
    }
    coastalDistanceFieldCache.set(distKey, distField);
  }

  const texW = hdMode ? 1024 : 512;
  const texH = hdMode ? 512 : 256;
  const coastFalloff = hdMode ? 4.4 : 2.2;
  // Add 1px periodic horizontal border columns (sx=0 wraps tx=texW-1, sx=texW+1 wraps tx=0)
  // so bilinear interpolation across the ±180° Russia-to-America antimeridian has zero seam.
  const canvasW = texW + 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(canvasW, texH);
  const data = img.data;

  for (let py = 0; py < texH; py++) {
    const v = (py + 0.5) / texH;
    const my = v * (maskH - 1);
    const y0 = Math.floor(my);
    const y1 = Math.min(maskH - 1, y0 + 1);
    const fy = my - y0;
    const row0 = y0 * maskW;
    const row1 = y1 * maskW;

    const latFactor = Math.abs(v - 0.5) * 2;
    const atmosLight = 0.54 - latFactor * 0.14 + Math.sin(v * Math.PI) * 0.06;

    for (let px = 0; px < texW; px++) {
      const u = (px + 0.5) / texW;
      const mx = u * maskW;
      const x0 = Math.floor(mx) % maskW;
      const x1 = (x0 + 1) % maskW;
      const fx = mx - Math.floor(mx);

      const d00 = distField[row0 + x0];
      const d10 = distField[row0 + x1];
      const d01 = distField[row1 + x0];
      const d11 = distField[row1 + x1];
      const dTop = d00 + (d10 - d00) * fx;
      const dBot = d01 + (d11 - d01) * fx;
      const coastDist = dTop + (dBot - dTop) * fy;
      const coastalProximity01 = Math.exp(-coastDist / coastFalloff);

      const lonRad = u * Math.PI * 2;
      const cx = Math.cos(lonRad);
      const sx = Math.sin(lonRad);
      const macroFbm = fbm3(cx * 3.1 + sx * 1.4 + 4.2, v * 5.2 + sx * 1.2 - 1.9);
      const microFbm = hdMode
        ? fbm3(cx * 14.2 - sx * 4.8 - 7.3, v * 24.5 + cx * 3.1 + 4.1)
        : fbm3(cx * 9.5 - sx * 3.2 - 7.3, v * 16.5 + cx * 2.1 + 4.1);

      let [r, g, b] = sampleBathymetricOceanRgb(
        coastalProximity01,
        macroFbm,
        microFbm,
        atmosLight,
        isHoi4
      );

      if (iceIntensity > 0.01 && v < 0.145) {
        const polarT = smoothstep(0.145, 0.025, v);
        const iceMix = clamp01(polarT * iceIntensity * (1.2 + macroFbm * 0.9));
        r = Math.round(lerpNum(r, 178, iceMix));
        g = Math.round(lerpNum(g, 198, iceMix));
        b = Math.round(lerpNum(b, 214, iceMix));
      }

      const p4 = (py * canvasW + (px + 1)) * 4;
      data[p4] = r;
      data[p4 + 1] = g;
      data[p4 + 2] = b;
      data[p4 + 3] = 255;
    }

    // Mirror periodic border texels to columns 0 and texW+1
    const rowStart = py * canvasW * 4;
    const firstCol = rowStart + 4;
    const lastCol = rowStart + texW * 4;
    const padRight = rowStart + (texW + 1) * 4;
    for (let c = 0; c < 4; c++) {
      data[rowStart + c] = data[lastCol + c];
      data[padRight + c] = data[firstCol + c];
    }
  }

  ctx.putImageData(img, 0, 0);
  const built: CachedBathymetricOceanLayer = {
    key: cacheKey,
    canvas,
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
  };
  if (oceanTextureCache.size >= MAX_OCEAN_TEXTURE_CACHE) {
    const oldestKey = oceanTextureCache.keys().next().value;
    if (oldestKey !== undefined) oceanTextureCache.delete(oldestKey);
  }
  oceanTextureCache.set(cacheKey, built);
  return built;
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
      ? Math.max(0.55, Math.min(2.8, 5.4 * invK * Math.pow(safeK, 0.22)))
      : Math.max(1.8, Math.min(6.4, 6.6 * invK * Math.pow(safeK, 0.26)));
    let fontPx = baseFontPx * scale;
    let spacingPx = (lbl.letterSpacing || 1.2) * invK * (isOcean ? 1.05 : isCoastalSea ? 0.38 : 0.58);

    // Strictly fit narrow/enclosed sea names inside their projected water basin so text never spills onto coastlines
    const charCount = Math.max(1, lbl.name.length);
    let textW = charCount * fontPx * 0.72 + Math.max(0, charCount - 1) * spacingPx;
    if (lbl.maxLonSpanDeg && lbl.maxLonSpanDeg > 0) {
      const halfDeg = lbl.maxLonSpanDeg * 0.5;
      const pL = projection([lbl.coords[0] - halfDeg, lbl.coords[1]]);
      const pR = projection([lbl.coords[0] + halfDeg, lbl.coords[1]]);
      if (pL && pR) {
        const basinSpanWorld = Math.hypot(pR[0] - pL[0], pR[1] - pL[1]);
        if (basinSpanWorld > 0.25 && textW > basinSpanWorld) {
          const shrink = basinSpanWorld / textW;
          fontPx *= shrink;
          spacingPx *= shrink;
          textW = basinSpanWorld;
        }
      }
      // Hide tiny enclosed sea labels until zoomed close enough to read cleanly without muddying the water
      if (fontPx * safeK < 3.8) {
        continue;
      }
    }

    const alpha = isOcean
      ? Math.max(0.09, Math.min(0.21, 0.25 - safeK * 0.036))
      : isCoastalSea
      ? Math.max(0.14, Math.min(0.28, (safeK - (minZ - 0.6)) * 0.12))
      : Math.max(0.1, Math.min(0.22, (safeK - 1.55) * 0.16));

    // Conservative rotated AABB around spaced serif text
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
  oceanSunGlintEnabled?: boolean;
  skipBackdropFill?: boolean;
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
    oceanSunGlintEnabled = true,
    skipBackdropFill = false,
  } = params;

  const month = getCalendarMonthForTick(tick, gameMode);

  const isHoi4 = isHoi4HybridMapActive();
  const abyssFill = isHoi4 ? '#070d15' : '#0c151e';

  // 1. Seamless flat abyssal ocean backdrop (only once per pass so wrap copies don't erase each other)
  if (!skipBackdropFill) {
    ctx.fillStyle = abyssFill;
    ctx.fillRect(0, 0, width, height);
  }

  // Enter World Space for projected bathymetric water basin & soft coastal shelf
  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);

  const oceanLod = resolveOceanQualityLod(transform.k);
  const oceanTex = getOrBuildBathymetricOceanTexture(
    cache,
    month,
    seasonalSnowEnabled,
    projection,
    oceanLod.useHdBathymetry
  );

  // Clip ONLY vertically at North/South poles (never clip horizontally at ±180° so Russia-to-America is seamless)
  ctx.save();
  const safeK = Math.max(0.05, transform.k);
  const worldLeft = -transform.x / safeK;
  const worldRight = (width - transform.x) / safeK;
  const worldTop = -transform.y / safeK;
  const worldBottom = (height - transform.y) / safeK;

  if (oceanTex) {
    ctx.beginPath();
    ctx.rect(-1e6, oceanTex.minY, 2e6, oceanTex.spanH);
    ctx.clip();
    if (!skipBackdropFill) {
      ctx.imageSmoothingEnabled = true;
      const startTile = Math.floor((worldLeft - oceanTex.minX) / oceanTex.spanW) - 1;
      const endTile = Math.ceil((worldRight - oceanTex.minX) / oceanTex.spanW);
      const overdraw = Math.max(0.5, 1.2 / Math.max(0.5, transform.k));
      for (let m = startTile; m <= endTile; m++) {
        const dx = oceanTex.minX + m * oceanTex.spanW;
        if (dx + oceanTex.spanW < worldLeft - 2 || dx > worldRight + 2) continue;
        ctx.drawImage(
          oceanTex.canvas,
          1,
          0,
          oceanTex.texW,
          oceanTex.texH,
          dx,
          oceanTex.minY,
          oceanTex.spanW + overdraw,
          oceanTex.spanH
        );
      }
    }
  } else if (cache.spherePath && !skipBackdropFill) {
    ctx.fillStyle = abyssFill;
    ctx.fill(cache.spherePath);
  }

  // Progressive zoom-adaptive ocean waves, bathymetric contours, coastal shelves & shoreline surf
  if (oceanLod.tier > 0) {
    const clampedTop = oceanTex ? Math.max(oceanTex.minY, worldTop) : worldTop;
    const clampedBottom = oceanTex
      ? Math.min(oceanTex.minY + oceanTex.spanH, worldBottom)
      : worldBottom;
    renderZoomAdaptiveOceanDetail({
      ctx,
      transformK: transform.k,
      visibleWorldRect: {
        x: worldLeft,
        y: clampedTop,
        w: Math.max(0, worldRight - worldLeft),
        h: Math.max(0, clampedBottom - clampedTop),
      },
      visibleFeatures,
      classifiedBorders,
      skipSurfacePatterns: skipBackdropFill,
    });
  }

  // Optional warm atmospheric Ocean Sun Glint shimmer (strictly beneath land polygons)
  if (oceanSunGlintEnabled && !skipBackdropFill) {
    renderOceanSunGlint({
      ctx,
      visibleWorldRect: {
        x: worldLeft,
        y: oceanTex ? Math.max(oceanTex.minY, worldTop) : worldTop,
        w: Math.max(0, worldRight - worldLeft),
        h: Math.max(
          0,
          (oceanTex ? Math.min(oceanTex.minY + oceanTex.spanH, worldBottom) : worldBottom) -
            (oceanTex ? Math.max(oceanTex.minY, worldTop) : worldTop)
        ),
      },
      zoomK: transform.k,
      month,
    });
  }

  // Low-contrast cartographic sea & ocean watermarks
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

  ctx.restore();
  ctx.restore();
}

