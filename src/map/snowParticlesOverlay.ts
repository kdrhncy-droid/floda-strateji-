import { GeoProjection } from 'd3-geo';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import { GraphicsQualityOption } from '../engine/gameSettings';
import { GameModeId } from '../types/game';
import { isHotAridZone, sampleMountainElevation } from './terrainElevationField';
import { wrapWorldX } from './worldProjection';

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
  if (absLat < 30.0) return 0;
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
  const maritimeShift =
    isNorthern && lon > -14 && lon < 24 ? Math.max(0, (22 - lon) * 0.22) : 0;
  const minLat = isPeakWinter
    ? mtn > 0.28
      ? 33.5
      : 42.5 + maritimeShift
    : mtn > 0.36
    ? 39.0
    : 50.5 + maritimeShift * 0.6;
  if (absLat < minLat) return 0;

  const latNorm = Math.min(1, (absLat - minLat) / (isPeakWinter ? 13 : 14));
  const seasonMult = isPeakWinter
    ? month === 0 || month === 6
      ? 1.0
      : 0.9
    : 0.48;

  return Number(
    Math.min(1, (latNorm * 0.85 + mtn * 0.62) * seasonMult).toFixed(3)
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
        ? 0.85 + nextRand() * 0.5
        : layer === 1
        ? 1.35 + nextRand() * 0.65
        : 2.0 + nextRand() * 0.85;
    const fallSpeed =
      layer === 0
        ? 16 + nextRand() * 9
        : layer === 1
        ? 26 + nextRand() * 14
        : 38 + nextRand() * 16;
    const windDrift =
      layer === 0
        ? 4 + nextRand() * 4
        : layer === 1
        ? 8 + nextRand() * 7
        : 12 + nextRand() * 9;
    const swayAmp =
      layer === 0
        ? 3 + nextRand() * 4
        : layer === 1
        ? 6 + nextRand() * 7
        : 9 + nextRand() * 8;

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
          ? 0.28 + nextRand() * 0.14
          : layer === 1
          ? 0.42 + nextRand() * 0.16
          : 0.54 + nextRand() * 0.16,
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

export function hasViewportSnowPixels(params: {
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  projection: GeoProjection;
  tick: number;
  gameMode?: GameModeId;
}): boolean {
  const { width, height, transform, projection, tick, gameMode } = params;
  if (
    width <= 0 ||
    height <= 0 ||
    !isSnowfallSeasonActive(tick, gameMode) ||
    transform.k > 7.5
  ) {
    return false;
  }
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
      0.66,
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
