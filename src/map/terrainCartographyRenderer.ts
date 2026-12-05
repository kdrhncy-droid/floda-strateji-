import { GeoProjection } from 'd3-geo';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { MapMode, Territory } from '../types/game';
import {
  fbm4,
  isHotAridZone,
  sampleMountainElevation,
} from './terrainElevationField';
import {
  getOrBuildWorldLandMaskCanvas,
  maskCanvasToWorldLand,
  renderCoastalElevationShadow,
} from './worldLandMaskCache';

export { getOrBuildWorldLandMaskCanvas, renderCoastalElevationShadow };

export interface WorldRiverDef {
  id: string;
  name: string;
  tier: 'MAJOR' | 'REGIONAL';
  pts: ReadonlyArray<readonly [number, number]>;
}

/**
 * Curated major world rivers ([lon, lat] polylines) rendered cleanly inside
 * land polygons to give continents authentic historical-atlas geography.
 */
export const WORLD_RIVERS: readonly WorldRiverDef[] = [
  // Europe & Anatolia
  {
    id: 'danube',
    name: 'Tuna',
    tier: 'MAJOR',
    pts: [[8.2, 48.0], [11.6, 48.8], [16.4, 48.2], [19.0, 47.5], [20.4, 44.8], [24.2, 43.7], [28.0, 45.2], [29.6, 45.2]],
  },
  {
    id: 'rhine',
    name: 'Ren',
    tier: 'MAJOR',
    pts: [[9.5, 46.8], [7.6, 47.6], [8.3, 49.9], [6.9, 51.0], [4.4, 51.9]],
  },
  {
    id: 'seine',
    name: 'Sen',
    tier: 'REGIONAL',
    pts: [[4.7, 47.5], [2.4, 48.8], [0.2, 49.4]],
  },
  {
    id: 'loire',
    name: 'Loire',
    tier: 'REGIONAL',
    pts: [[4.2, 44.9], [3.1, 46.9], [0.7, 47.4], [-2.1, 47.3]],
  },
  {
    id: 'po',
    name: 'Po',
    tier: 'REGIONAL',
    pts: [[7.1, 44.7], [9.5, 45.1], [12.3, 45.0]],
  },
  {
    id: 'vistula',
    name: 'Vistül',
    tier: 'REGIONAL',
    pts: [[19.0, 49.7], [21.0, 52.2], [18.9, 54.3]],
  },
  {
    id: 'dnieper',
    name: 'Dinyeper',
    tier: 'MAJOR',
    pts: [[33.7, 55.8], [30.5, 50.5], [35.0, 48.4], [32.3, 46.5]],
  },
  {
    id: 'don',
    name: 'Don',
    tier: 'REGIONAL',
    pts: [[38.3, 54.0], [40.2, 50.6], [43.5, 48.8], [39.4, 47.2]],
  },
  {
    id: 'volga',
    name: 'Volga',
    tier: 'MAJOR',
    pts: [[32.6, 57.2], [39.9, 57.6], [44.0, 56.3], [49.1, 55.8], [46.0, 51.5], [44.5, 48.7], [48.0, 46.2]],
  },
  {
    id: 'kizilirmak',
    name: 'Kızılırmak',
    tier: 'REGIONAL',
    pts: [[38.1, 39.8], [35.2, 38.7], [33.5, 40.3], [35.9, 41.7]],
  },
  // Middle East & Africa
  {
    id: 'euphrates',
    name: 'Fırat',
    tier: 'MAJOR',
    pts: [[39.8, 39.8], [38.2, 37.3], [38.9, 35.9], [41.5, 34.2], [44.4, 32.5], [47.4, 31.0], [48.5, 30.0]],
  },
  {
    id: 'tigris',
    name: 'Dicle',
    tier: 'MAJOR',
    pts: [[40.2, 38.0], [43.1, 36.3], [44.4, 33.3], [47.4, 31.0]],
  },
  {
    id: 'nile',
    name: 'Nil',
    tier: 'MAJOR',
    pts: [[33.0, 0.5], [31.6, 4.9], [32.5, 15.6], [33.9, 18.0], [32.9, 24.1], [31.2, 30.0], [31.4, 31.4]],
  },
  {
    id: 'niger',
    name: 'Nijer',
    tier: 'MAJOR',
    pts: [[-10.5, 9.2], [-4.2, 14.5], [-2.8, 16.8], [2.1, 13.5], [6.7, 7.8], [6.2, 4.4]],
  },
  {
    id: 'congo',
    name: 'Kongo',
    tier: 'MAJOR',
    pts: [[26.8, -8.0], [25.2, 0.5], [21.5, 2.2], [17.5, -1.0], [15.3, -4.3], [12.4, -6.0]],
  },
  // Asia
  {
    id: 'amu_darya',
    name: 'Amu Derya',
    tier: 'REGIONAL',
    pts: [[71.5, 37.1], [66.0, 37.4], [61.5, 41.2], [59.3, 43.8]],
  },
  {
    id: 'indus',
    name: 'İndus',
    tier: 'MAJOR',
    pts: [[79.0, 32.5], [74.5, 35.4], [71.5, 32.8], [69.0, 27.7], [67.6, 24.1]],
  },
  {
    id: 'ganges',
    name: 'Ganj',
    tier: 'MAJOR',
    pts: [[78.2, 30.2], [80.4, 26.4], [84.8, 25.6], [88.3, 24.5], [90.4, 22.3]],
  },
  {
    id: 'yangtze',
    name: 'Yangtze',
    tier: 'MAJOR',
    pts: [[94.5, 33.8], [99.8, 27.5], [106.5, 29.5], [114.3, 30.6], [121.6, 31.3]],
  },
  {
    id: 'yellow_river',
    name: 'Sarı Irmak',
    tier: 'MAJOR',
    pts: [[97.5, 34.8], [103.8, 36.1], [108.8, 40.5], [110.5, 34.7], [118.9, 37.7]],
  },
  {
    id: 'mekong',
    name: 'Mekong',
    tier: 'REGIONAL',
    pts: [[96.5, 32.0], [100.5, 21.8], [104.8, 16.5], [105.8, 10.2]],
  },
  {
    id: 'ob',
    name: 'Obi',
    tier: 'REGIONAL',
    pts: [[84.0, 52.5], [82.9, 55.0], [74.0, 61.2], [68.8, 66.5]],
  },
  // Americas
  {
    id: 'mississippi',
    name: 'Mississippi',
    tier: 'MAJOR',
    pts: [[-95.2, 47.2], [-91.2, 42.0], [-90.2, 38.6], [-90.1, 35.1], [-91.2, 30.4], [-89.3, 29.1]],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    tier: 'MAJOR',
    pts: [[-75.5, -4.5], [-70.0, -4.2], [-60.0, -3.1], [-54.8, -2.4], [-49.2, -0.2]],
  },
  {
    id: 'parana',
    name: 'Paraná',
    tier: 'REGIONAL',
    pts: [[-51.0, -20.2], [-54.6, -25.5], [-58.8, -27.5], [-60.7, -33.0], [-58.3, -34.6]],
  },
];

/**
 * Gently harmonizes harsh raw RGB political hex colors into a cohesive,
 * warm antique-atlas tone while preserving each nation's distinct hue identity.
 */
export function harmonizePoliticalColor(
  hex: string,
  provinceBrightnessFactor: number
): string {
  const clean = hex.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return hex;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return hex;

  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;

  // Gentle sunlit parchment harmonization: soften harsh neon while lifting very dark nation colors for vibrant close-zoom readability
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxCh = Math.max(r, g, b);
  const darkLift = maxCh < 95 ? 1.32 : maxCh < 135 ? 1.2 : 1.03;
  const warmR = Math.min(255, lum * 1.06 + 12);
  const warmG = Math.min(255, lum * 1.03 + 9);
  const warmB = Math.max(0, lum * 0.97 + 4);
  const desat = 0.1;

  r = (r * (1 - desat) + warmR * desat) * provinceBrightnessFactor * darkLift;
  g = (g * (1 - desat) + warmG * desat) * provinceBrightnessFactor * darkLift;
  b = (b * (1 - desat) + warmB * desat) * provinceBrightnessFactor * darkLift;

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}

/**
 * Computes a vibrant sunlit luminous tint of a country's color for its inner
 * border glow ribbon so every empire's frontier shines crisply against the ink border.
 */
export function computeLuminousBorderGlowColor(
  color: string,
  liftAmount = 0.52
): string {
  const clean = color.trim();
  let r = 212;
  let g = 180;
  let b = 112;

  if (clean.startsWith('#')) {
    const hex = clean.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    if (full.length === 6) {
      const num = Number.parseInt(full, 16);
      if (Number.isFinite(num)) { r = (num >> 16) & 255; g = (num >> 8) & 255; b = num & 255; }
    }
  } else {
    const m = clean.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
    if (m) { r = Number(m[1]); g = Number(m[2]); b = Number(m[3]); }
  }

  // Lift country luminance while strictly preserving its own hue chroma (no beige/ivory washout)
  const t = Math.max(0, Math.min(1, liftAmount));
  const maxCh = Math.max(r, g, b);
  let scaledR = r, scaledG = g, scaledB = b;
  if (maxCh <= 8) {
    scaledR = scaledG = scaledB = Math.round(90 + 100 * t);
  } else {
    const baseFloor = Math.max(maxCh, 110);
    const scale = Math.min(255, baseFloor + (255 - baseFloor) * Math.min(1, t * 1.15)) / maxCh;
    scaledR = Math.min(255, r * scale);
    scaledG = Math.min(255, g * scale);
    scaledB = Math.min(255, b * scale);
  }
  const spec = t * 0.2;
  return `rgb(${Math.min(255, Math.round(scaledR + (255 - scaledR) * spec))}, ${Math.min(255, Math.round(scaledG + (252 - scaledG) * spec))}, ${Math.min(255, Math.round(scaledB + (245 - scaledB) * spec))})`;
}

/**
 * Pure zoom-adaptive multiply opacity for topographic relief so zoomed-out
 * continents show dramatic sculpted mountain depth while close-up province
 * views stay bright, airy, and readable.
 */
export function getReliefMultiplyOpacityForZoom(
  mapMode: MapMode,
  zoomK: number
): number {
  const base =
    mapMode === 'TERRAIN' ? 0.68 : mapMode === 'POLITICAL' ? 0.52 : 0.34;
  if (zoomK <= 1.8) return base;
  const fadeT = Math.min(1, (zoomK - 1.8) / 3.2);
  const closeMult = mapMode === 'TERRAIN' ? 0.62 : 0.44;
  return Number((base * (1 - fadeT * (1 - closeMult))).toFixed(3));
}

/**
 * Pure zoom-LOD opacity ramp for subtle cartographic micro-terrain marks
 * (mountain ridges, forest stipples, desert dunes, imperial roads).
 * Strictly 0 below zoom 3.0x so world/regional views stay spotless.
 */
export function getTerrainDetailOpacityForZoom(zoomK: number): number {
  if (zoomK < 3.0) return 0;
  const t = Math.min(1, (zoomK - 3.0) / 3.0);
  return Number((t * 0.44).toFixed(3));
}

/**
 * Pure topographic height + hillshade sample for a [lon, lat] point
 * (used both by the offscreen relief baker and unit tests).
 */
export function computeReliefShadeSample(lon: number, lat: number): {
  elevation: number;
  slopeShade: number;
  isArid: boolean;
} {
  const mtn = sampleMountainElevation(lon, lat);
  const arid = isHotAridZone(lon, lat);
  const macro = fbm4(lon * 0.14 + 5.7, lat * 0.19 - 2.3);
  const micro = fbm4(lon * 0.62 - 7.1, lat * 0.74 + 3.9);

  // Combine mountain chains with rolling continental highlands
  const elevHere = mtn * (0.68 + micro * 0.56) + macro * 0.24;

  // Finite difference in degrees along NW sunlight vector
  const step = 0.42;
  const mtnE = sampleMountainElevation(lon + step, lat);
  const mtnW = sampleMountainElevation(lon - step, lat);
  const mtnN = sampleMountainElevation(lon, lat + step);
  const mtnS = sampleMountainElevation(lon, lat - step);

  const microE = fbm4((lon + step) * 0.62 - 7.1, lat * 0.74 + 3.9);
  const microW = fbm4((lon - step) * 0.62 - 7.1, lat * 0.74 + 3.9);
  const microN = fbm4(lon * 0.62 - 7.1, (lat + step) * 0.74 + 3.9);
  const microS = fbm4(lon * 0.62 - 7.1, (lat - step) * 0.74 + 3.9);

  const eE = mtnE * (0.68 + microE * 0.56);
  const eW = mtnW * (0.68 + microW * 0.56);
  const eN = mtnN * (0.68 + microN * 0.56);
  const eS = mtnS * (0.68 + microS * 0.56);

  // NW light shines from (-lon, +lat) toward (+lon, -lat)
  // Positive slopeShade = sunlit NW ridge face; negative = shadowed SE ravine
  const dX = eE - eW;
  const dY = eS - eN;
  const slopeShade = Math.max(-1, Math.min(1, (dX * 1.45 - dY * 1.55) * 1.35));

  return { elevation: elevHere, slopeShade, isArid: arid };
}

interface CachedTerrainRelief {
  key: string;
  multiplyCanvas: HTMLCanvasElement;
  highlightCanvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  landMasked: boolean;
  landMaskCanvas: HTMLCanvasElement | null;
}

let cachedRelief: CachedTerrainRelief | null = null;

function hashPixel(x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function getOrBuildTerrainRelief(
  dimsKey: string,
  projection: GeoProjection,
  paths?: Record<string, Path2D>
): CachedTerrainRelief | null {
  if (typeof document === 'undefined') return null;
  const wantMasked = Boolean(paths);
  if (
    cachedRelief &&
    cachedRelief.key === dimsKey &&
    (!wantMasked || cachedRelief.landMasked)
  ) {
    return cachedRelief;
  }

  const pLeft = projection([-180, 0]);
  const pRight = projection([180, 0]);
  const pTop = projection([0, 88]);
  const pBot = projection([0, -88]);
  if (!pLeft || !pRight || !pTop || !pBot) return null;

  const minX = Math.min(pLeft[0], pRight[0]) - 8;
  const maxX = Math.max(pLeft[0], pRight[0]) + 8;
  const minY = Math.min(pTop[1], pBot[1]) - 8;
  const maxY = Math.max(pTop[1], pBot[1]) + 8;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);

  const texW = 960;
  const texH = 480;

  const multCanvas = document.createElement('canvas');
  multCanvas.width = texW;
  multCanvas.height = texH;
  const multCtx = multCanvas.getContext('2d');

  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = texW;
  hiCanvas.height = texH;
  const hiCtx = hiCanvas.getContext('2d');

  if (!multCtx || !hiCtx) return null;

  const multImg = multCtx.createImageData(texW, texH);
  const hiImg = hiCtx.createImageData(texW, texH);
  const mData = multImg.data;
  const hData = hiImg.data;

  // Pass 1: Scalar heightfield grid for super-fast gradient hillshading
  const elevGrid = new Float32Array(texW * texH);
  const mtnGrid = new Float32Array(texW * texH);
  const aridGrid = new Uint8Array(texW * texH);
  const validGrid = new Uint8Array(texW * texH);

  for (let py = 0; py < texH; py++) {
    const wy = minY + ((py + 0.5) / texH) * spanH;
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      const wx = minX + ((px + 0.5) / texW) * spanW;
      const geo = projection.invert?.([wx, wy]);
      if (!geo || !Number.isFinite(geo[0]) || !Number.isFinite(geo[1])) {
        continue;
      }
      const lon = geo[0];
      const lat = geo[1];
      if (Math.abs(lon) > 180.1 || Math.abs(lat) > 89.5) continue;

      validGrid[idx] = 1;
      const mtn = sampleMountainElevation(lon, lat);
      const arid = isHotAridZone(lon, lat);
      const nMacro = fbm4(lon * 0.15 + 4.1, lat * 0.2 - 3.6);
      const nMicro = fbm4(lon * 0.66 - 6.3, lat * 0.78 + 2.7);
      const nDune = arid
        ? Math.sin(lon * 1.45 + lat * 0.85 + nMacro * 5.2) * 0.045
        : 0;

      mtnGrid[idx] = mtn;
      aridGrid[idx] = arid ? 1 : 0;
      elevGrid[idx] = mtn * (0.64 + nMicro * 0.62) + nMacro * 0.24 + nDune;
    }
  }

  // Pass 2: Bake crisp NW-to-SE hillshade shadows + antique parchment grain + sunlit crests
  for (let py = 0; py < texH; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(texH - 1, py + 1);
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      if (!validGrid[idx]) continue;

      const pxLt = Math.max(0, px - 1);
      const pxRt = Math.min(texW - 1, px + 1);

      const dX = elevGrid[py * texW + pxRt] - elevGrid[py * texW + pxLt];
      const dY = elevGrid[pyDn * texW + px] - elevGrid[pyUp * texW + px];
      const mtn = mtnGrid[idx];
      const arid = aridGrid[idx] === 1;

      // NW directional light: slopes facing NW (+dX, +dY) are sunlit; SE faces cast crisp mountain shadow
      const slope = dX * 3.1 + dY * 3.3;

      // Fine antique parchment paper fiber grain (subtle ±3%)
      const grain = (hashPixel(px, py) - 0.5) * 10;
      const p4 = idx * 4;

      // Multiply layer: crisp sunlit white-ivory base (no flatland darkening!) so only actual mountain slopes cast shadow
      const shadowDepth =
        slope < -0.012
          ? Math.min(0.32, (-slope - 0.012) * (0.78 + mtn * 1.1))
          : 0;

      const warmBaseR = arid ? 255 : 254;
      const warmBaseG = arid ? 250 : 252;
      const warmBaseB = arid ? 240 : 246;

      const r = Math.max(138, Math.min(255, Math.round(warmBaseR * (1 - shadowDepth) + grain)));
      const g = Math.max(134, Math.min(255, Math.round(warmBaseG * (1 - shadowDepth * 1.02) + grain)));
      const b = Math.max(128, Math.min(255, Math.round(warmBaseB * (1 - shadowDepth * 1.04) + grain * 0.8)));

      mData[p4] = r;
      mData[p4 + 1] = g;
      mData[p4 + 2] = b;
      mData[p4 + 3] = 255;

      // Sunlit NW alpine ridge highlight layer (bright warm sunlight on peaks)
      if (slope > 0.02 && (mtn > 0.1 || arid)) {
        const hiStrength = Math.min(1, (slope - 0.02) * (2.0 + mtn * 2.2));
        hData[p4] = 255;
        hData[p4 + 1] = 249;
        hData[p4 + 2] = 230;
        hData[p4 + 3] = Math.round(hiStrength * (mtn > 0.25 ? 128 : 68));
      }
    }
  }

  multCtx.putImageData(multImg, 0, 0);
  hiCtx.putImageData(hiImg, 0, 0);

  const landMaskCanvas = paths
    ? maskCanvasToWorldLand({
        targets: [multCtx, hiCtx],
        dimsKey,
        minX,
        minY,
        spanW,
        spanH,
        paths,
        texW,
        texH,
      })
    : null;

  cachedRelief = {
    key: dimsKey,
    multiplyCanvas: multCanvas,
    highlightCanvas: hiCanvas,
    minX,
    minY,
    spanW,
    spanH,
    landMasked: Boolean(landMaskCanvas),
    landMaskCanvas,
  };
  return cachedRelief;
}

/**
 * Composites the cached offscreen topographic mountain hillshade + warm antique
 * parchment grain in ONE single `<0.2ms` clipped drawImage pass over all territories.
 */
export function renderTopographicReliefOverlay(params: {
  ctx: CanvasRenderingContext2D;
  dimsKey: string;
  landUnionPath?: Path2D | null;
  paths?: Record<string, Path2D>;
  projection: GeoProjection;
  mapMode: MapMode;
  zoomK: number;
  skipClip?: boolean;
}): void {
  const { ctx, dimsKey, landUnionPath, paths, projection, mapMode, zoomK, skipClip } = params;
  const relief = getOrBuildTerrainRelief(dimsKey, projection, paths);
  if (!relief) return;

  const isTerrainMode = mapMode === 'TERRAIN';
  const isPolitical = mapMode === 'POLITICAL';
  const multAlpha = getReliefMultiplyOpacityForZoom(mapMode, zoomK);
  const hiAlpha = isTerrainMode ? 0.56 : isPolitical ? 0.42 : 0.22;

  ctx.save();
  if (!skipClip && !relief.landMasked && landUnionPath) {
    ctx.clip(landUnionPath);
  }
  ctx.imageSmoothingEnabled = true;

  // 1. Multiply pass: sculpted mountain crevices, foothills, rolling elevation & warm parchment fiber
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = multAlpha;
  ctx.drawImage(
    relief.multiplyCanvas,
    relief.minX,
    relief.minY,
    relief.spanW,
    relief.spanH
  );

  // 2. Sunlit NW mountain peak highlights
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = hiAlpha;
  ctx.drawImage(
    relief.highlightCanvas,
    relief.minX,
    relief.minY,
    relief.spanW,
    relief.spanH
  );

  // 3. Gentle close-zoom daylight airiness lift so zoomed-in provinces stay crisp and bright
  if (isPolitical && zoomK > 2.2) {
    const daylightLift = Math.min(0.085, ((zoomK - 2.2) / 3.8) * 0.085);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = daylightLift;
    if (relief.landMasked && relief.landMaskCanvas) {
      ctx.drawImage(
        relief.landMaskCanvas,
        relief.minX,
        relief.minY,
        relief.spanW,
        relief.spanH
      );
    } else {
      ctx.fillStyle = '#FFFDF5';
      ctx.fillRect(relief.minX, relief.minY, relief.spanW, relief.spanH);
    }
  }

  ctx.restore();
}

interface CachedRiverPaths {
  key: string;
  majorPath: Path2D;
  regionalPath: Path2D;
}

let cachedRivers: CachedRiverPaths | null = null;

function getOrBuildRiverPaths(
  dimsKey: string,
  projection: GeoProjection
): CachedRiverPaths | null {
  if (typeof Path2D === 'undefined') return null;
  if (cachedRivers && cachedRivers.key === dimsKey) {
    return cachedRivers;
  }

  const majorPath = new Path2D();
  const regionalPath = new Path2D();

  const appendSmoothPolyline = (
    target: Path2D,
    pts: ReadonlyArray<readonly [number, number]>
  ) => {
    const projected: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = projection([pts[i][0], pts[i][1]]);
      if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
        projected.push([p[0], p[1]]);
      }
    }
    if (projected.length < 2) return;

    target.moveTo(projected[0][0], projected[0][1]);
    if (projected.length === 2) {
      target.lineTo(projected[1][0], projected[1][1]);
      return;
    }
    for (let i = 1; i < projected.length - 1; i++) {
      const xc = (projected[i][0] + projected[i + 1][0]) * 0.5;
      const yc = (projected[i][1] + projected[i + 1][1]) * 0.5;
      target.quadraticCurveTo(projected[i][0], projected[i][1], xc, yc);
    }
    const last = projected[projected.length - 1];
    target.lineTo(last[0], last[1]);
  };

  for (const river of WORLD_RIVERS) {
    appendSmoothPolyline(
      river.tier === 'MAJOR' ? majorPath : regionalPath,
      river.pts
    );
  }

  cachedRivers = { key: dimsKey, majorPath, regionalPath };
  return cachedRivers;
}

/**
 * Renders cached cartographic world rivers cleanly clipped inside continents.
 */
export function renderCartographicRivers(params: {
  ctx: CanvasRenderingContext2D;
  dimsKey: string;
  landUnionPath: Path2D;
  projection: GeoProjection;
  zoomK: number;
  mapMode: MapMode;
}): void {
  const { ctx, dimsKey, landUnionPath, projection, zoomK, mapMode } = params;
  if (zoomK < 1.15) return;
  const rivers = getOrBuildRiverPaths(dimsKey, projection);
  if (!rivers) return;

  const modeMult =
    mapMode === 'TERRAIN' ? 1.2 : mapMode === 'POLITICAL' ? 1.0 : 0.6;
  const zoomFade = Math.min(1, (zoomK - 1.15) / 1.25);
  const alpha = Math.min(0.82, 0.68 * zoomFade * modeMult);
  if (alpha <= 0.04) return;

  ctx.save();
  ctx.clip(landUnionPath);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft dark riverbank contour for separation over bright or dark territory fills
  ctx.strokeStyle = `rgba(8, 22, 36, ${(alpha * 0.42).toFixed(3)})`;
  ctx.lineWidth = (2.85 / zoomK) * Math.min(1.45, 0.85 + zoomK * 0.09);
  ctx.stroke(rivers.majorPath);

  // Core cartographic river ink (rich slate-cerulean matching ocean palette)
  ctx.strokeStyle = `rgba(48, 128, 174, ${alpha.toFixed(3)})`;
  ctx.lineWidth = (1.6 / zoomK) * Math.min(1.45, 0.88 + zoomK * 0.1);
  ctx.stroke(rivers.majorPath);

  // Subtle sunlit water crest along center of major rivers on close zoom
  if (zoomK >= 2.6) {
    ctx.strokeStyle = `rgba(186, 230, 250, ${(alpha * 0.32).toFixed(3)})`;
    ctx.lineWidth = (0.55 / zoomK) * Math.min(1.35, 0.85 + zoomK * 0.08);
    ctx.stroke(rivers.majorPath);
  }

  // Regional rivers fade in smoothly once zoomed past 2.0x
  if (zoomK >= 2.0) {
    const regAlpha = Math.min(0.68, ((zoomK - 2.0) / 1.4) * 0.56 * modeMult);
    ctx.strokeStyle = `rgba(10, 26, 40, ${(regAlpha * 0.36).toFixed(3)})`;
    ctx.lineWidth = (2.0 / zoomK) * Math.min(1.35, 0.85 + zoomK * 0.08);
    ctx.stroke(rivers.regionalPath);

    ctx.strokeStyle = `rgba(48, 126, 172, ${regAlpha.toFixed(3)})`;
    ctx.lineWidth = (1.1 / zoomK) * Math.min(1.35, 0.85 + zoomK * 0.08);
    ctx.stroke(rivers.regionalPath);
  }

  ctx.restore();
}

function deterministicSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Subtle Zoom-LOD cartographic terrain marks (mountains, forests, desert dunes)
 * and faint imperial road links between adjacent prosperous cities.
 * Strictly gated to zoom >= 3.0x (RBush-culled visible features only) and
 * offset away from province centers so labels & armies stay spotless.
 */
export function renderCloseZoomTerrainDetails(params: {
  ctx: CanvasRenderingContext2D;
  visibleFeatures: GeoCountryFeature[];
  territories: Record<string, Territory>;
  projection: GeoProjection;
  zoomK: number;
  mapMode: MapMode;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
}): void {
  const {
    ctx,
    visibleFeatures,
    territories,
    projection,
    zoomK,
    mapMode,
    fogOfWarEnabled,
    visibleTerritoryIds,
  } = params;

  const baseAlpha = getTerrainDetailOpacityForZoom(zoomK);
  if (baseAlpha <= 0.01) return;
  if (mapMode !== 'POLITICAL' && mapMode !== 'TERRAIN' && mapMode !== 'ECONOMIC') {
    return;
  }

  const modeBoost = mapMode === 'TERRAIN' ? 1.35 : 1.0;
  const invK = 1 / zoomK;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Faint antique-gold imperial roads connecting adjacent high-GDP/capital cities of the same realm
  const drawnRoadPairs = new Set<string>();
  ctx.strokeStyle = `rgba(246, 214, 146, ${(baseAlpha * 0.42).toFixed(3)})`;
  ctx.lineWidth = 0.85 * invK;
  ctx.setLineDash([2.4 * invK, 2.8 * invK]);

  for (const feat of visibleFeatures) {
    const t = territories[feat.id];
    if (!t) continue;
    if (fogOfWarEnabled && !visibleTerritoryIds.has(t.id)) continue;
    const isHub = t.isCapital || (t.baseGdp || 0) >= 65 || (t.buildings?.factory || 0) >= 2;
    if (!isHub) continue;

    const ptA = projection(t.centroid);
    if (!ptA) continue;

    for (const nId of t.neighbors) {
      const nb = territories[nId];
      if (!nb || nb.ownerId !== t.ownerId) continue;
      if (fogOfWarEnabled && !visibleTerritoryIds.has(nb.id)) continue;
      const nbHub =
        nb.isCapital || (nb.baseGdp || 0) >= 65 || (nb.buildings?.factory || 0) >= 2;
      if (!nbHub) continue;

      const pairKey = t.id < nb.id ? `${t.id}|${nb.id}` : `${nb.id}|${t.id}`;
      if (drawnRoadPairs.has(pairKey)) continue;
      drawnRoadPairs.add(pairKey);

      const ptB = projection(nb.centroid);
      if (!ptB) continue;
      const dist = Math.hypot(ptB[0] - ptA[0], ptB[1] - ptA[1]);
      if (dist > 45) continue; // skip far-apart sea jumps

      const mx = (ptA[0] + ptB[0]) * 0.5;
      const my = (ptA[1] + ptB[1]) * 0.5 - Math.min(2.2, dist * 0.08);
      ctx.beginPath();
      ctx.moveTo(ptA[0], ptA[1]);
      ctx.quadraticCurveTo(mx, my, ptB[0], ptB[1]);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  // 2. Subtle cartographic terrain micro-motifs (offset below/aside centroid to avoid text labels)
  const markScale = invK * Math.min(1.55, 1.05 + (zoomK - 3.0) * 0.1);

  for (const feat of visibleFeatures) {
    const t = territories[feat.id];
    if (!t) continue;
    if (fogOfWarEnabled && !visibleTerritoryIds.has(t.id)) continue;
    const terrain = t.terrain;
    if (terrain !== 'DAGLIK' && terrain !== 'ORMAN' && terrain !== 'COL') {
      continue;
    }

    const pt = projection(t.centroid);
    if (!pt) continue;

    const seed = deterministicSeed(t.id);
    // Offset slightly away from exact center where city label sits
    const ox = (((seed & 255) / 255) - 0.5) * 8 * markScale;
    const oy = (6.5 + (((seed >> 8) & 255) / 255) * 4) * markScale;
    const cx = pt[0] + ox;
    const cy = pt[1] + oy;

    if (terrain === 'DAGLIK') {
      // Delicate hand-drawn twin mountain ridge peaks
      const w = 5.2 * markScale;
      const h = 4.0 * markScale;
      ctx.strokeStyle = `rgba(18, 16, 14, ${(baseAlpha * 0.85 * modeBoost).toFixed(3)})`;
      ctx.lineWidth = 0.85 * invK;
      ctx.beginPath();
      // Main peak
      ctx.moveTo(cx - w, cy + h * 0.4);
      ctx.lineTo(cx - w * 0.15, cy - h * 0.7);
      ctx.lineTo(cx + w * 0.55, cy + h * 0.4);
      // Secondary shoulder peak
      ctx.moveTo(cx + w * 0.1, cy + h * 0.15);
      ctx.lineTo(cx + w * 0.65, cy - h * 0.45);
      ctx.lineTo(cx + w * 1.25, cy + h * 0.4);
      ctx.stroke();

      // Sunlit NW peak highlight
      ctx.strokeStyle = `rgba(255, 248, 228, ${(baseAlpha * 0.65 * modeBoost).toFixed(3)})`;
      ctx.lineWidth = 0.65 * invK;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.72, cy + h * 0.15);
      ctx.lineTo(cx - w * 0.15, cy - h * 0.7);
      ctx.stroke();
    } else if (terrain === 'ORMAN') {
      // Quiet clustered woodland canopy dots
      ctx.fillStyle = `rgba(14, 48, 28, ${(baseAlpha * 0.78 * modeBoost).toFixed(3)})`;
      const r = 1.45 * markScale;
      const offsets: readonly [number, number][] = [
        [-3.2, 0.4],
        [0, -1.2],
        [3.1, 0.6],
        [-1.3, 2.0],
        [1.9, 2.1],
      ];
      ctx.beginPath();
      for (const [dx, dy] of offsets) {
        const px = cx + dx * markScale;
        const py = cy + dy * markScale;
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (terrain === 'COL') {
      // Faint wind-swept sand dune crescents
      ctx.strokeStyle = `rgba(128, 86, 36, ${(baseAlpha * 0.75 * modeBoost).toFixed(3)})`;
      ctx.lineWidth = 0.75 * invK;
      ctx.beginPath();
      ctx.moveTo(cx - 5.2 * markScale, cy + 0.8 * markScale);
      ctx.quadraticCurveTo(cx - 1.5 * markScale, cy - 1.8 * markScale, cx + 2.2 * markScale, cy + 0.6 * markScale);
      ctx.moveTo(cx - 1.8 * markScale, cy + 3.0 * markScale);
      ctx.quadraticCurveTo(cx + 2.0 * markScale, cy + 0.8 * markScale, cx + 5.6 * markScale, cy + 2.8 * markScale);
      ctx.stroke();
    }
  }

  ctx.restore();
}
