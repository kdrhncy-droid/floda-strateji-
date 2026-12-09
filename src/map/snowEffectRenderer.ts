import { GeoProjection } from 'd3-geo';
import {
  computeProvinceSnowOverlayOpacity,
  getCalendarMonthForTick,
} from '../engine/seasonalWeatherEngine';
import { GraphicsQualityOption } from '../engine/gameSettings';
import { GameModeId, Territory } from '../types/game';
import { getOrBuildWorldLandMaskCanvas } from './worldLandMaskCache';
import { wrapWorldX } from './worldProjection';
import {
  buildProjectionInverseLut,
  fbm4,
  isHotAridZone,
  MountainChainDef,
  resolveGeoWithLut,
  ridgedFbm,
  sampleMountainElevation,
  WORLD_MOUNTAIN_CHAINS,
} from './terrainElevationField';

export type { MountainChainDef };
export { fbm4, isHotAridZone, sampleMountainElevation, WORLD_MOUNTAIN_CHAINS };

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

/** Kar örtüsü, kaya gölgesi ve kar sınırı sabitleri. */
export const SNOW_BLANKET_MAX_ALPHA = 0.84;
export const SNOW_CREVICE_MAX_ALPHA = 0.56;
export const SNOW_EDGE_LOW = 0.14;
export const SNOW_EDGE_HIGH = 0.66;

const FLAKE_POOL_SIZE = 78;
let cachedFlakeSeeds: SnowflakeSeed[] | null = null;
let cachedSoftFlakeSprite: HTMLCanvasElement | null = null;
let cachedCrystalFlakeSprite: HTMLCanvasElement | null = null;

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
  landMasked: boolean;
}

const MAX_SNOW_RELIEF_CACHE_ENTRIES = 12;
const snowReliefCache = new Map<string, CachedSnowReliefLayer>();

function getOrBuildSnowReliefLayer(
  dimsKey: string,
  month: number,
  projection: GeoProjection,
  paths?: Record<string, Path2D>
): CachedSnowReliefLayer | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${dimsKey}:m${month}:${paths ? 'm1' : 'm0'}`;
  const existing = snowReliefCache.get(cacheKey);
  if (existing) {
    return existing;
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

  // 2048x1024 crisp snow blanket aligned with high-res ridged mountain spines
  const texW = 2048;
  const texH = 1024;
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
  const grainField = new Float32Array(texW * texH);

  const lut = buildProjectionInverseLut(texW, texH, minX, minY, spanW, spanH, projection.invert);

  for (let py = 0; py < texH; py++) {
    for (let px = 0; px < texW; px++) {
      const idx = py * texW + px;
      const geo = resolveGeoWithLut(px, py, texW, texH, minX, minY, spanW, spanH, lut, projection.invert);
      if (!geo) continue;
      const lon = geo[0];
      const lat = geo[1];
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

      // Silky-smooth Nyquist-safe braided ridge snow spines synced with terrainMountainRenderer
      const nMacro = fbm4(lon * 0.16 + 11.3, lat * 0.22 - 4.7);
      const nMicro = fbm4(lon * 0.42 - 3.1, lat * 0.52 + 9.4);
      grainField[idx] = fbm4(lon * 0.55 + 7.1, lat * 0.64 - 2.3);
      let cragRidge = 0;
      if (mtn > 0.16) {
        const wLon = lon + (fbm4(lon * 0.24 + 3.1, lat * 0.28 - 1.7) - 0.5) * 0.85;
        const wLat = lat + (fbm4(lon * 0.26 - 5.4, lat * 0.24 + 4.2) - 0.5) * 0.7;
        const r1 = ridgedFbm(wLon * 0.48, wLat * 0.56, 3);
        const r2 = ridgedFbm(wLon * 0.85 + 7.4, wLat * 0.95 - 3.1, 1);
        cragRidge = mtn * (0.18 + (r1 * 0.75 + r2 * 0.25) * 1.14);
      }
      ridgeField[idx] = cragRidge;

      // Continental winter blanket: bright Russia/Scandinavia/East Europe, clean West/Central Europe
      const maritimeShift = isNorth && lon > -14 && lon < 26 ? Math.max(0, (24 - lon) * 0.44) : 0;
      let latCover = 0;
      if (isPeak) {
        const startLat = 47.0 + maritimeShift - nMacro * 4.8;
        if (absLat > startLat) latCover = Math.min(1, (absLat - startLat) / 10.5);
      } else if (isShoulder) {
        const startLat = 54.0 + maritimeShift * 0.7 - nMacro * 4.0;
        if (absLat > startLat) latCover = Math.min(0.84, ((absLat - startLat) / 12.5) * 0.84);
      } else if (isPermanentGlacier) {
        latCover = Math.min(0.92, (absLat - 68) / 11);
      }

      // Crisp mountain spine frost (clean North Africa, refined southern Zagros, bright Alps/Balkans/Anatolia/Caucasus)
      const isNorthAfrica = lat >= 25 && lat <= 36.8 && lon >= -12 && lon <= 16;
      const mtnFloor = absLat < 35.5 ? 0.56 : 0.44;
      const mtnSeason = isPeak ? 1.15 : isShoulder ? 0.68 : 0.34;
      const mtnSnow = !isNorthAfrica && absLat >= 27.5 ? Math.max(0, (cragRidge - mtnFloor) * 2.15 * mtnSeason) : 0;

      const combined = Math.max(latCover * (0.86 + nMicro * 0.2), mtnSnow);
      const thresholded = combined <= 0.12 ? 0 : Math.min(1, (combined - 0.12) / 0.56);
      snowField[idx] = thresholded;
    }
  }

  // Second pass: luminous alabaster-white snow & sculpted alpine ridge contrast (AoH3 look)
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
      const slopeShade = -(dX * 2.8 + dY * 3.1);

      const p4 = idx * 4;
      const crisp = Math.min(1, Math.max(0, (s - SNOW_EDGE_LOW) / (SNOW_EDGE_HIGH - SNOW_EDGE_LOW)));
      const grainNorm = Math.max(0, Math.min(1, grainField[idx] * 0.5 + 0.5));
      const grainMul = 0.88 + grainNorm * 0.2;
      if (rHere > 0.26 && slopeShade < -0.06) {
        // Cool winter slate crevices right beside bright snow crests
        const rockWeight = Math.min(0.55, (-slopeShade - 0.045) * 2.1);
        const snowAlpha = Math.min(SNOW_CREVICE_MAX_ALPHA, crisp * SNOW_CREVICE_MAX_ALPHA * grainMul);
        data[p4] = Math.round(244 * (1 - rockWeight) + 92 * rockWeight);
        data[p4 + 1] = Math.round(248 * (1 - rockWeight) + 106 * rockWeight);
        data[p4 + 2] = Math.round(252 * (1 - rockWeight) + 124 * rockWeight);
        data[p4 + 3] = Math.round(snowAlpha * 255);
      } else {
        // Bright gleaming white frost on plains and luminous pure-white alpine crests
        const crestBoost = rHere > 0.26 ? Math.min(0.12, (rHere - 0.26) * 0.22) : 0;
        const rawAlpha = crisp * SNOW_BLANKET_MAX_ALPHA * grainMul + crestBoost * crisp;
        const alpha = Math.min(0.9, rawAlpha);
        data[p4] = 255;
        data[p4 + 1] = Math.min(255, Math.round(252 + grainNorm * 3));
        data[p4 + 2] = Math.min(255, Math.round(250 + grainNorm * 5));
        data[p4 + 3] = Math.round(alpha * 255);
      }
    }
  }

  ctx.putImageData(img, 0, 0);

  let landMasked = false;
  if (paths) {
    const landMask = getOrBuildWorldLandMaskCanvas({
      dimsKey,
      minX,
      minY,
      spanW,
      spanH,
      paths,
      texW,
      texH,
    });
    if (landMask) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(landMask, 0, 0, texW, texH);
      ctx.restore();
      landMasked = true;
    }
  }

  const built: CachedSnowReliefLayer = {
    key: cacheKey,
    canvas,
    minX,
    minY,
    spanW,
    spanH,
    landMasked,
  };
  if (snowReliefCache.size >= MAX_SNOW_RELIEF_CACHE_ENTRIES) {
    const oldestKey = snowReliefCache.keys().next().value;
    if (oldestKey !== undefined) snowReliefCache.delete(oldestKey);
  }
  snowReliefCache.set(cacheKey, built);
  return built;
}

/** Renders the continuous Topographic Mountain & Latitude Winter Snow Blanket across all land in 1 GPU call. */
export function renderTopographicWinterBlanket(params: {
  ctx: CanvasRenderingContext2D;
  dimsKey: string;
  landUnionPath?: Path2D | null;
  paths?: Record<string, Path2D>;
  projection: GeoProjection;
  tick: number;
  gameMode?: GameModeId;
  zoomK: number;
  skipClip?: boolean;
}): void {
  const { ctx, dimsKey, landUnionPath, paths, projection, tick, gameMode, zoomK, skipClip } = params;
  if ((!landUnionPath && !paths && !skipClip) || zoomK > 9.0) return;

  const month = getCalendarMonthForTick(tick, gameMode);
  const layer = getOrBuildSnowReliefLayer(dimsKey, month, projection, paths);
  if (!layer) return;

  const zoomAlpha = zoomK <= 6.0 ? 1.0 : Math.max(0.42, 1 - (zoomK - 6.0) / 5.0);
  ctx.save();
  if (!skipClip && !layer.landMasked && landUnionPath) ctx.clip(landUnionPath);
  ctx.globalAlpha = zoomAlpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(layer.canvas, layer.minX, layer.minY, layer.spanW, layer.spanH);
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

const MASK_COLS = 32;
const MASK_ROWS = 16;
let cachedViewportMaskKey = '';
let cachedViewportMask: Uint8Array | null = null;
let cachedViewportMaskHasSnow = false;

/**
 * Pre-bakes a lightweight 32x16 O(1) winter intensity lookup grid once per camera cell & month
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
  const qx = Math.round(transform.x / 20);
  const qy = Math.round(transform.y / 20);
  const qk = Math.round(transform.k * 20);
  const key = `${width}x${height}:${qk}:${qx}:${qy}:m${month}`;
  if (cachedViewportMask && cachedViewportMaskKey === key) {
    return cachedViewportMask;
  }

  const grid = new Uint8Array(MASK_COLS * MASK_ROWS);
  let hasSnow = false;
  for (let gy = 0; gy < MASK_ROWS; gy++) {
    const sy = ((gy + 0.5) / MASK_ROWS) * height;
    const wy = (sy - transform.y) / transform.k;
    for (let gx = 0; gx < MASK_COLS; gx++) {
      const sx = ((gx + 0.5) / MASK_COLS) * width;
      const wx = wrapWorldX((sx - transform.x) / transform.k, width, height);
      const geo = projection.invert?.([wx, wy]);
      if (!geo || Math.abs(geo[0]) > 180 || Math.abs(geo[1]) > 89.5) continue;
      const intensity = getSnowfallIntensityAtCoords(
        geo[0],
        geo[1],
        tick,
        gameMode
      );
      if (intensity > 0.08) {
        const byte = Math.min(255, Math.round(intensity * 255));
        grid[(gy << 5) | gx] = byte;
        if (byte >= 24) hasSnow = true;
      }
    }
  }

  cachedViewportMaskKey = key;
  cachedViewportMask = grid;
  cachedViewportMaskHasSnow = hasSnow;
  return grid;
}

/** Returns true only if the visible camera viewport contains active winter snow cells. */
export function hasViewportSnowPixels(params: {
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  projection: GeoProjection;
  tick: number;
  gameMode?: GameModeId;
}): boolean {
  const { width, height, transform, projection, tick, gameMode } = params;
  if (width <= 0 || height <= 0 || !isSnowfallSeasonActive(tick, gameMode) || transform.k > 7.5) return false;
  getViewportSnowMask(width, height, transform, projection, tick, gameMode);
  return cachedViewportMaskHasSnow;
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
    const maskByte = mask[(gy << 5) | gx];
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
