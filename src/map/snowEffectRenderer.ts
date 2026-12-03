import { GeoProjection } from 'd3-geo';
import {
  computeProvinceSnowOverlayOpacity,
  getCalendarMonthForTick,
} from '../engine/seasonalWeatherEngine';
import { GraphicsQualityOption } from '../engine/gameSettings';
import { GameModeId, Territory } from '../types/game';

interface SnowflakeSeed {
  u: number;
  v: number;
  fallSpeed: number;
  windDrift: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  radius: number;
  alpha: number;
  layer: 0 | 1 | 2;
}

const FLAKE_POOL_SIZE = 78;
let cachedFlakeSeeds: SnowflakeSeed[] | null = null;
let cachedSoftFlakeSprite: HTMLCanvasElement | null = null;
let cachedCrystalFlakeSprite: HTMLCanvasElement | null = null;

/**
 * Major real-world mountain chains ([lon, lat] polylines + ridge width in degrees + peak weight)
 * producing authentic AoH3-style continuous mountain snow & relief across borders.
 */
export interface MountainChainDef {
  widthDeg: number;
  height: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

export const WORLD_MOUNTAIN_CHAINS: readonly MountainChainDef[] = [
  // Pontic / North Anatolian Mountains
  { widthDeg: 1.9, height: 0.92, pts: [[31.2, 41.2], [35.5, 40.9], [39.6, 40.7], [42.4, 41.3]] },
  // Taurus & Anti-Taurus -> Eastern Anatolia / Ararat
  { widthDeg: 2.3, height: 0.98, pts: [[29.4, 36.8], [32.8, 37.0], [35.8, 37.7], [39.2, 39.1], [42.2, 39.5], [44.4, 39.7]] },
  // Central-East Anatolian Highland bridge
  { widthDeg: 2.8, height: 0.84, pts: [[36.5, 39.6], [39.8, 39.9], [43.5, 40.2]] },
  // Greater Caucasus
  { widthDeg: 2.1, height: 1.05, pts: [[39.2, 44.0], [42.8, 43.1], [45.8, 42.2], [48.6, 41.1]] },
  // Zagros Mountains (Iran / Iraq frontier)
  { widthDeg: 2.5, height: 0.95, pts: [[44.6, 37.2], [46.8, 34.8], [49.5, 32.4], [52.4, 29.8], [55.0, 28.2]] },
  // Alborz / Elburz (Northern Iran)
  { widthDeg: 1.8, height: 0.94, pts: [[48.8, 37.2], [51.8, 36.1], [54.8, 36.6], [57.8, 37.4]] },
  // European Alps
  { widthDeg: 2.2, height: 1.05, pts: [[5.8, 44.8], [7.8, 46.1], [10.4, 46.9], [13.4, 47.2], [15.8, 47.4]] },
  // Dinaric Alps & Pindus (Balkans / Greece)
  { widthDeg: 2.0, height: 0.88, pts: [[14.8, 45.2], [17.4, 43.6], [19.8, 42.1], [21.1, 40.2], [22.1, 38.6]] },
  // Balkan / Stara Planina & Rhodope
  { widthDeg: 1.9, height: 0.84, pts: [[22.6, 43.2], [24.8, 42.7], [27.2, 42.7]] },
  // Carpathian Arc
  { widthDeg: 2.2, height: 0.9, pts: [[18.4, 49.3], [21.5, 49.1], [24.6, 47.9], [26.2, 45.7], [24.2, 45.3], [22.2, 44.9]] },
  // Pyrenees & Cantabrian
  { widthDeg: 1.8, height: 0.9, pts: [[-6.5, 43.1], [-2.2, 42.9], [0.6, 42.7], [2.8, 42.4]] },
  // Iberian Central / Sierra Nevada
  { widthDeg: 1.9, height: 0.72, pts: [[-5.2, 40.4], [-2.5, 40.2], [-3.3, 37.1]] },
  // Apennines (Italy)
  { widthDeg: 1.5, height: 0.76, pts: [[9.4, 44.4], [11.8, 43.4], [13.6, 42.2], [15.8, 40.4]] },
  // Atlas Mountains (Morocco / Algeria)
  { widthDeg: 2.1, height: 0.82, pts: [[-8.4, 31.1], [-4.8, 32.4], [-1.2, 34.0], [3.5, 35.8], [7.2, 36.2]] },
  // Scandinavian Mountains
  { widthDeg: 3.2, height: 1.0, pts: [[6.4, 59.8], [9.6, 62.4], [13.8, 65.4], [18.2, 68.2], [22.5, 69.6]] },
  // Ural Mountains
  { widthDeg: 2.8, height: 0.88, pts: [[58.8, 52.2], [59.6, 56.8], [60.2, 61.5], [63.5, 65.8], [66.5, 67.8]] },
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

export function sampleMountainElevation(lon: number, lat: number): number {
  let maxElev = 0;
  for (let c = 0; c < WORLD_MOUNTAIN_CHAINS.length; c++) {
    const chain = WORLD_MOUNTAIN_CHAINS[c];
    const pts = chain.pts;
    const w = chain.widthDeg;
    const maxR2 = w * w * 2.4;

    // Quick bounding-box reject
    let minLon = 180;
    let maxLon = -180;
    let minLat = 90;
    let maxLat = -90;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p[0] < minLon) minLon = p[0];
      if (p[0] > maxLon) maxLon = p[0];
      if (p[1] < minLat) minLat = p[1];
      if (p[1] > maxLat) maxLat = p[1];
    }
    const margin = w * 1.6;
    if (
      lon < minLon - margin ||
      lon > maxLon + margin ||
      lat < minLat - margin ||
      lat > maxLat + margin
    ) {
      continue;
    }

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
    if (bestD2 < maxR2) {
      const falloff = Math.exp(-bestD2 / (w * w * 0.85));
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

/**
 * Seasonal snowfall intensity [0..1] for any geographic [lon, lat].
 */
export function getSnowfallIntensityAtCoords(
  lon: number,
  lat: number,
  tick: number,
  gameMode?: GameModeId
): number {
  const month = getCalendarMonthForTick(tick, gameMode);
  const absLat = Math.abs(lat);
  if (absLat < 24.5) return 0;
  if (isHotAridZone(lon, lat)) return 0;

  const isNorthern = lat >= 0;
  const isPeakWinter = isNorthern
    ? month === 11 || month === 0 || month === 1
    : month === 5 || month === 6 || month === 7;
  const isShoulderWinter = isNorthern
    ? month === 2 || month === 10
    : month === 4 || month === 8;

  if (!isPeakWinter && !isShoulderWinter) {
    return 0;
  }

  const mtn = sampleMountainElevation(lon, lat);
  const minLat = isPeakWinter ? (mtn > 0.28 ? 27.0 : 34.5) : mtn > 0.35 ? 35.0 : 45.0;
  if (absLat < minLat) return 0;

  const latNorm = Math.min(1, (absLat - minLat) / (isPeakWinter ? 20 : 18));
  const seasonMult = isPeakWinter
    ? month === 0 || month === 6
      ? 1.0
      : 0.9
    : 0.52;

  return Number(
    Math.min(1, (latNorm * 0.82 + mtn * 0.58) * seasonMult).toFixed(3)
  );
}

export function isSnowfallSeasonActive(
  tick: number,
  gameMode?: GameModeId
): boolean {
  const month = getCalendarMonthForTick(tick, gameMode);
  return (
    month === 10 ||
    month === 11 ||
    month === 0 ||
    month === 1 ||
    month === 2 ||
    month === 4 ||
    month === 5 ||
    month === 6 ||
    month === 7 ||
    month === 8
  );
}

interface CachedSnowReliefLayer {
  key: string;
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
}

let cachedSnowRelief: CachedSnowReliefLayer | null = null;

function getOrBuildSnowReliefLayer(
  dimsKey: string,
  month: number,
  projection: GeoProjection
): CachedSnowReliefLayer | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${dimsKey}:m${month}`;
  if (cachedSnowRelief && cachedSnowRelief.key === cacheKey) {
    return cachedSnowRelief;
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
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(texW, texH);
  const data = img.data;

  // First pass: compute height/snow scalar grid for crisp NW-to-SE 3D ridge shading
  const snowField = new Float32Array(texW * texH);
  const ridgeField = new Float32Array(texW * texH);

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
      if (isHotAridZone(lon, lat)) continue;

      const absLat = Math.abs(lat);
      const isNorth = lat >= 0;
      const isPeak = isNorth
        ? month === 11 || month === 0 || month === 1
        : month === 5 || month === 6 || month === 7;
      const isShoulder = isNorth
        ? month === 2 || month === 10
        : month === 4 || month === 8;
      const isPermanentGlacier = absLat >= 70;

      if (!isPeak && !isShoulder && !isPermanentGlacier) continue;

      const mtn = sampleMountainElevation(lon, lat);
      if (absLat < 26.5 && mtn < 0.35) continue;

      // Multi-scale FBM organic snow drift & alpine ridge crags
      const nMacro = fbm4(lon * 0.16 + 11.3, lat * 0.22 - 4.7);
      const nMicro = fbm4(lon * 0.68 - 3.1, lat * 0.82 + 9.4);
      const cragRidge = mtn * (0.62 + nMicro * 0.68);
      ridgeField[idx] = cragRidge;

      // Latitude winter blanket (strong in Scandinavia/Russia/Canada, feathered southward)
      let latCover = 0;
      if (isPeak) {
        const startLat = 41.5 - nMacro * 6.5;
        if (absLat > startLat) {
          latCover = Math.min(1, (absLat - startLat) / 16.5);
        }
      } else if (isShoulder) {
        const startLat = 50.5 - nMacro * 5.0;
        if (absLat > startLat) {
          latCover = Math.min(0.78, ((absLat - startLat) / 17.0) * 0.78);
        }
      } else if (isPermanentGlacier) {
        latCover = Math.min(0.85, (absLat - 68) / 12);
      }

      // Mountain winter snowline (covers Anatolia, Persia, Alps, Balkans, Caucasus, Rockies, Himalayas!)
      const mtnSeason = isPeak ? 1.0 : isShoulder ? 0.62 : 0.32;
      const mtnSnow =
        absLat >= 25.5
          ? Math.max(0, (cragRidge - 0.17) * 1.48 * mtnSeason)
          : 0;

      // Mottled organic edge breakup so snow blends naturally into each country's green/blue/red fill
      const combined = Math.max(latCover * (0.76 + nMicro * 0.34), mtnSnow);
      const thresholded =
        combined <= 0.12 ? 0 : Math.min(1, (combined - 0.12) / 0.72);
      snowField[idx] = thresholded;
    }
  }

  // Second pass: shade crisp chalk-white snow & dark slate mountain crevices (AoH3 topographic look)
  for (let py = 0; py < texH; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(texH - 1, py + 1);
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      const s = snowField[idx];
      if (s <= 0.015) continue;

      const pxLt = Math.max(0, px - 1);
      const pxRt = Math.min(texW - 1, px + 1);
      const rHere = ridgeField[idx];
      const dX = ridgeField[py * texW + pxRt] - ridgeField[py * texW + pxLt];
      const dY = ridgeField[pyDn * texW + px] - ridgeField[pyUp * texW + px];
      // NW sunlight vector: negative slope = sunlit snowy peak, positive slope = rocky shadow crevice
      const slopeShade = -(dX * 2.6 + dY * 2.9);

      const p4 = idx * 4;
      if (rHere > 0.24 && slopeShade < -0.055) {
        // Dark slate-grey alpine crevice shadow (gives dramatic 3D mountain depth like AoH3!)
        const rockWeight = Math.min(0.62, (-slopeShade - 0.04) * 2.2);
        const snowAlpha = Math.min(0.86, s * 0.82);
        data[p4] = Math.round(238 * (1 - rockWeight) + 64 * rockWeight);
        data[p4 + 1] = Math.round(244 * (1 - rockWeight) + 74 * rockWeight);
        data[p4 + 2] = Math.round(250 * (1 - rockWeight) + 84 * rockWeight);
        data[p4 + 3] = Math.round(snowAlpha * 255);
      } else {
        // Crisp alabaster-white snow blanket with subtle sunlit highlight on crests
        const sunBoost = Math.max(0, Math.min(18, slopeShade * 65));
        const alpha = Math.min(0.88, Math.pow(s, 0.86) * 0.86);
        data[p4] = Math.min(255, Math.round(234 + sunBoost));
        data[p4 + 1] = Math.min(255, Math.round(241 + sunBoost * 0.8));
        data[p4 + 2] = Math.min(255, Math.round(248 + sunBoost * 0.45));
        data[p4 + 3] = Math.round(alpha * 255);
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedSnowRelief = { key: cacheKey, canvas, minX, minY, spanW, spanH };
  return cachedSnowRelief;
}

/**
 * Renders the continuous AoH3-style Topographic Mountain & Latitude Winter Snow Blanket
 * across all land continents in ONE `< 0.15ms` GPU drawImage call (zero per-province clip lag!).
 */
export function renderTopographicWinterBlanket(params: {
  ctx: CanvasRenderingContext2D;
  dimsKey: string;
  landUnionPath: Path2D | null;
  projection: GeoProjection;
  tick: number;
  gameMode?: GameModeId;
  zoomK: number;
}): void {
  const { ctx, dimsKey, landUnionPath, projection, tick, gameMode, zoomK } =
    params;
  if (!landUnionPath) return;
  // Smoothly fade heavy ground blanket only at extreme tactical micro-zoom (> 8.5x)
  if (zoomK > 9.0) return;

  const month = getCalendarMonthForTick(tick, gameMode);
  const layer = getOrBuildSnowReliefLayer(dimsKey, month, projection);
  if (!layer) return;

  const zoomAlpha =
    zoomK <= 4.8 ? 1.0 : Math.max(0.22, 1 - (zoomK - 4.8) / 4.8);

  ctx.save();
  ctx.clip(landUnionPath);
  ctx.globalAlpha = zoomAlpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    layer.canvas,
    layer.minX,
    layer.minY,
    layer.spanW,
    layer.spanH
  );
  ctx.restore();
}

/**
 * Lightweight per-province frost booster for high-altitude / severe winter provinces
 * when `landUnionPath` is unavailable (e.g., headless fallback). Uses zero `ctx.clip`.
 */
export function renderProvinceGroundSnow(params: {
  ctx: CanvasRenderingContext2D;
  path2d: Path2D;
  territory: Territory;
  projection: GeoProjection;
  tick: number;
  gameMode?: GameModeId;
  zoomK: number;
  zoomBorderScale: number;
  hasIntel: boolean;
  provinceHash01: number;
}): void {
  const {
    ctx,
    path2d,
    territory,
    tick,
    gameMode,
    zoomK,
    hasIntel,
    provinceHash01,
  } = params;

  const snow = computeProvinceSnowOverlayOpacity({
    territory,
    tick,
    gameMode,
    zoomK,
    provinceHash01,
  });
  if (snow.fillAlpha <= 0.01) return;

  const effectiveAlpha = Math.min(
    0.58,
    snow.fillAlpha * (hasIntel ? 0.55 : 0.35)
  );
  if (effectiveAlpha <= 0.015) return;

  ctx.fillStyle = snow.isSevere
    ? `rgba(244, 250, 255, ${effectiveAlpha.toFixed(3)})`
    : `rgba(232, 243, 252, ${(effectiveAlpha * 0.85).toFixed(3)})`;
  ctx.fill(path2d);
}

function buildFlakeSeeds(): SnowflakeSeed[] {
  if (cachedFlakeSeeds) return cachedFlakeSeeds;
  const seeds: SnowflakeSeed[] = [];
  let state = 0x5f3759df;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  for (let i = 0; i < FLAKE_POOL_SIZE; i++) {
    const rLayer = nextRand();
    const layer: 0 | 1 | 2 = rLayer < 0.46 ? 0 : rLayer < 0.86 ? 1 : 2;
    const radius =
      layer === 0
        ? 1.25 + nextRand() * 0.85
        : layer === 1
        ? 2.1 + nextRand() * 1.25
        : 3.3 + nextRand() * 1.6;
    const fallSpeed =
      layer === 0
        ? 18 + nextRand() * 11
        : layer === 1
        ? 30 + nextRand() * 16
        : 44 + nextRand() * 20;
    const windDrift =
      layer === 0
        ? 5 + nextRand() * 5
        : layer === 1
        ? 9 + nextRand() * 8
        : 13 + nextRand() * 11;
    const swayAmp =
      layer === 0
        ? 4 + nextRand() * 5
        : layer === 1
        ? 7 + nextRand() * 8
        : 10 + nextRand() * 10;

    seeds.push({
      u: nextRand(),
      v: nextRand(),
      fallSpeed,
      windDrift,
      swayAmp,
      swayFreq: 0.7 + nextRand() * 1.1,
      phase: nextRand() * Math.PI * 2,
      radius,
      alpha:
        layer === 0
          ? 0.34 + nextRand() * 0.16
          : layer === 1
          ? 0.52 + nextRand() * 0.18
          : 0.66 + nextRand() * 0.18,
      layer,
    });
  }

  cachedFlakeSeeds = seeds;
  return seeds;
}

function getSoftFlakeSprite(): HTMLCanvasElement | null {
  if (cachedSoftFlakeSprite) return cachedSoftFlakeSprite;
  if (typeof document === 'undefined') return null;
  const size = 28;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(244, 250, 255, 0.9)');
  grad.addColorStop(1, 'rgba(200, 228, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedSoftFlakeSprite = canvas;
  return canvas;
}

function getCrystalFlakeSprite(): HTMLCanvasElement | null {
  if (cachedCrystalFlakeSprite) return cachedCrystalFlakeSprite;
  if (typeof document === 'undefined') return null;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const glow = ctx.createRadialGradient(half, half, 0.5, half, half, half);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.5, 'rgba(226, 243, 255, 0.45)');
  glow.addColorStop(1, 'rgba(195, 226, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(half, half);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  const arm = half * 0.56;
  for (let a = 0; a < 3; a++) {
    const ang = (a * Math.PI) / 3;
    const dx = Math.cos(ang) * arm;
    const dy = Math.sin(ang) * arm;
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }
  ctx.restore();

  cachedCrystalFlakeSprite = canvas;
  return canvas;
}

const MASK_COLS = 64;
const MASK_ROWS = 32;
let cachedViewportMaskKey = '';
let cachedViewportMask: Uint8Array | null = null;

/**
 * Pre-bakes a tiny 64x32 O(1) winter intensity lookup grid once per camera cell & month
 * so animation frames NEVER call `projection.invert()` or `ctx.clip(spherePath)`!
 */
function getViewportSnowMask(
  width: number,
  height: number,
  transform: { k: number; x: number; y: number },
  projection: GeoProjection,
  tick: number,
  gameMode?: GameModeId
): Uint8Array {
  const month = getCalendarMonthForTick(tick, gameMode);
  const qx = Math.round(transform.x / 12);
  const qy = Math.round(transform.y / 12);
  const qk = Math.round(transform.k * 40);
  const key = `${width}x${height}:${qk}:${qx}:${qy}:m${month}`;
  if (cachedViewportMask && cachedViewportMaskKey === key) {
    return cachedViewportMask;
  }

  const grid = new Uint8Array(MASK_COLS * MASK_ROWS);
  for (let gy = 0; gy < MASK_ROWS; gy++) {
    const sy = ((gy + 0.5) / MASK_ROWS) * height;
    const wy = (sy - transform.y) / transform.k;
    for (let gx = 0; gx < MASK_COLS; gx++) {
      const sx = ((gx + 0.5) / MASK_COLS) * width;
      const wx = (sx - transform.x) / transform.k;
      const geo = projection.invert?.([wx, wy]);
      if (!geo || Math.abs(geo[0]) > 180 || Math.abs(geo[1]) > 89.5) continue;
      const intensity = getSnowfallIntensityAtCoords(
        geo[0],
        geo[1],
        tick,
        gameMode
      );
      if (intensity > 0.08) {
        grid[(gy << 6) | gx] = Math.min(255, Math.round(intensity * 255));
      }
    }
  }

  cachedViewportMaskKey = key;
  cachedViewportMask = grid;
  return grid;
}

export function renderFallingSnowOverlay(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  projection: GeoProjection;
  spherePath: Path2D | null;
  tick: number;
  gameMode?: GameModeId;
  graphicsQuality?: GraphicsQualityOption;
  nowMs: number;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    projection,
    tick,
    gameMode,
    graphicsQuality = 'HIGH',
    nowMs,
  } = params;

  if (width <= 0 || height <= 0) return;
  if (graphicsQuality === 'LOW') return;
  if (!isSnowfallSeasonActive(tick, gameMode)) return;
  if (transform.k > 7.5) return;

  const count = graphicsQuality === 'BALANCED' ? 38 : FLAKE_POOL_SIZE;
  const mask = getViewportSnowMask(
    width,
    height,
    transform,
    projection,
    tick,
    gameMode
  );
  const seeds = buildFlakeSeeds();
  const softSprite = getSoftFlakeSprite();
  const crystalSprite = getCrystalFlakeSprite();
  const timeSec = nowMs * 0.001;
  const gust = Math.sin(timeSec * 0.38) * 6;
  const zoomFade =
    transform.k <= 4.2 ? 1.0 : Math.max(0.2, 1 - (transform.k - 4.2) / 3.5);

  ctx.save();
  for (let i = 0; i < count; i++) {
    const f = seeds[i];
    const panParallax = f.layer === 0 ? 0.42 : f.layer === 1 ? 0.3 : 0.18;
    const rawX =
      f.u * width +
      transform.x * panParallax +
      timeSec * f.windDrift +
      gust +
      Math.sin(timeSec * f.swayFreq + f.phase) * f.swayAmp;
    const rawY = f.v * height + transform.y * panParallax + timeSec * f.fallSpeed;

    const sx = ((rawX % width) + width) % width;
    const sy = ((rawY % height) + height) % height;

    const gx = Math.min(MASK_COLS - 1, Math.max(0, ((sx / width) * MASK_COLS) | 0));
    const gy = Math.min(MASK_ROWS - 1, Math.max(0, ((sy / height) * MASK_ROWS) | 0));
    const maskByte = mask[(gy << 6) | gx];
    if (maskByte < 24) continue;

    const finalAlpha = Math.min(
      0.85,
      f.alpha * (maskByte / 255) * zoomFade
    );
    if (finalAlpha < 0.05) continue;

    ctx.globalAlpha = finalAlpha;
    const r = f.radius;
    const sprite = f.layer === 2 ? crystalSprite : softSprite;
    if (sprite) {
      const d = r * 2.4;
      ctx.drawImage(sprite, sx - d * 0.5, sy - d * 0.5, d, d);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
