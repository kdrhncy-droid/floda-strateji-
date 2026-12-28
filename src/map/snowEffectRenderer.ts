import { GeoProjection } from 'd3-geo';
import {
  computeProvinceSnowOverlayOpacity,
  getCalendarMonthForTick,
} from '../engine/seasonalWeatherEngine';
import { GameModeId, Territory } from '../types/game';
import { bakeSnowReliefImageBytes } from './snowReliefRaster';
import {
  getSnowfallIntensityAtCoords,
  hasViewportSnowPixels,
  isSnowfallSeasonActive,
  renderFallingSnowOverlay,
} from './snowParticlesOverlay';
import {
  isSnowWorkerSupported,
  requestBackgroundSnowBake,
  subscribeSnowWorkerReady,
} from './snowWorkerBridge';
import {
  buildProjectionInverseLut,
  fbm4,
  isHotAridZone,
  MountainChainDef,
  ProjectionInverseLut,
  sampleMountainElevation,
  WORLD_MOUNTAIN_CHAINS,
} from './terrainElevationField';
import { getOrBuildWorldLandMaskCanvas } from './worldLandMaskCache';

export type { MountainChainDef };
export {
  fbm4,
  getSnowfallIntensityAtCoords,
  hasViewportSnowPixels,
  isHotAridZone,
  isSnowfallSeasonActive,
  renderFallingSnowOverlay,
  sampleMountainElevation,
  WORLD_MOUNTAIN_CHAINS,
};

interface CachedSnowReliefLayer {
  key: string;
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  landMasked: boolean;
  isHighRes: boolean;
}

const PREVIEW_TEX_W = 1024;
const PREVIEW_TEX_H = 512;
const FULL_TEX_W = 2048;
const FULL_TEX_H = 1024;
const MAX_SNOW_RELIEF_CACHE_ENTRIES = 16;

const snowReliefCache = new Map<string, CachedSnowReliefLayer>();
const landAlphaMaskCache = new Map<string, Uint8Array>();
const lutCache = new Map<string, ProjectionInverseLut>();
const upgradeListeners = new Set<() => void>();
let workerListenerRegistered = false;

export function subscribeSnowLayerUpgrade(cb: () => void): () => void {
  upgradeListeners.add(cb);
  if (!workerListenerRegistered) {
    workerListenerRegistered = true;
    subscribeSnowWorkerReady(() => {
      upgradeListeners.forEach((fn) => fn());
    });
  }
  return () => {
    upgradeListeners.delete(cb);
  };
}

function cacheSnowLayer(key: string, layer: CachedSnowReliefLayer): void {
  if (snowReliefCache.size >= MAX_SNOW_RELIEF_CACHE_ENTRIES) {
    const oldestKey = snowReliefCache.keys().next().value;
    if (oldestKey !== undefined) snowReliefCache.delete(oldestKey);
  }
  snowReliefCache.set(key, layer);
}

function getOrExtractLandAlphaMask(params: {
  dimsKey: string;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  paths: Record<string, Path2D>;
  texW: number;
  texH: number;
}): { canvas: HTMLCanvasElement; alphaBytes: Uint8Array } | null {
  const landMask = getOrBuildWorldLandMaskCanvas(params);
  if (!landMask) return null;

  const key = `${params.dimsKey}:${params.texW}x${params.texH}`;
  const cachedAlpha = landAlphaMaskCache.get(key);
  if (cachedAlpha) {
    return { canvas: landMask, alphaBytes: cachedAlpha };
  }

  const mCtx = landMask.getContext('2d', { willReadFrequently: true });
  if (!mCtx) return null;
  const rgba = mCtx.getImageData(0, 0, params.texW, params.texH).data;
  const alphaBytes = new Uint8Array(params.texW * params.texH);
  for (let i = 0; i < alphaBytes.length; i++) {
    alphaBytes[i] = rgba[i * 4 + 3];
  }
  if (landAlphaMaskCache.size >= 4) {
    const oldest = landAlphaMaskCache.keys().next().value;
    if (oldest !== undefined) landAlphaMaskCache.delete(oldest);
  }
  landAlphaMaskCache.set(key, alphaBytes);
  return { canvas: landMask, alphaBytes };
}

function getOrBuildInverseLutCached(
  dimsKey: string,
  texW: number,
  texH: number,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
  invert: ((point: [number, number]) => [number, number] | null) | undefined
): ProjectionInverseLut {
  const key = `${dimsKey}:${texW}x${texH}`;
  const existing = lutCache.get(key);
  if (existing) return existing;
  const built = buildProjectionInverseLut(
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
    invert
  );
  if (lutCache.size >= 6) {
    const oldest = lutCache.keys().next().value;
    if (oldest !== undefined) lutCache.delete(oldest);
  }
  lutCache.set(key, built);
  return built;
}

function buildCanvasFromRgba(params: {
  texW: number;
  texH: number;
  rgba: Uint8ClampedArray;
  landMaskCanvas: HTMLCanvasElement | null;
}): { canvas: HTMLCanvasElement; landMasked: boolean } | null {
  if (typeof document === 'undefined') return null;
  const { texW, texH, rgba, landMaskCanvas } = params;
  const canvas = document.createElement('canvas');
  canvas.width = texW;
  canvas.height = texH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const safeCopy = new Uint8ClampedArray(rgba.length);
  safeCopy.set(rgba);
  const img = new ImageData(safeCopy, texW, texH);
  ctx.putImageData(img, 0, 0);

  let landMasked = false;
  if (landMaskCanvas) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(landMaskCanvas, 0, 0, texW, texH);
    ctx.restore();
    landMasked = true;
  }
  return { canvas, landMasked };
}

function scheduleWorkerSnowBake(params: {
  cacheKey: string;
  dimsKey: string;
  month: number;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  projection: GeoProjection;
  paths?: Record<string, Path2D>;
}): void {
  const { cacheKey, dimsKey, month, minX, minY, spanW, spanH, projection, paths } =
    params;

  const existing = snowReliefCache.get(cacheKey);
  if (existing?.isHighRes) return;

  const lut = getOrBuildInverseLutCached(
    dimsKey,
    FULL_TEX_W,
    FULL_TEX_H,
    minX,
    minY,
    spanW,
    spanH,
    projection.invert
  );

  const maskInfo = paths
    ? getOrExtractLandAlphaMask({
        dimsKey,
        minX,
        minY,
        spanW,
        spanH,
        paths,
        texW: FULL_TEX_W,
        texH: FULL_TEX_H,
      })
    : null;

  requestBackgroundSnowBake({
    requestId: cacheKey,
    texW: FULL_TEX_W,
    texH: FULL_TEX_H,
    month,
    minX,
    minY,
    spanW,
    spanH,
    lut,
    landAlphaMask: maskInfo?.alphaBytes ?? null,
    onComplete: (res) => {
      const built = buildCanvasFromRgba({
        texW: res.texW,
        texH: res.texH,
        rgba: res.rgba,
        landMaskCanvas: maskInfo?.canvas ?? null,
      });
      if (!built) return;
      cacheSnowLayer(cacheKey, {
        key: cacheKey,
        canvas: built.canvas,
        minX,
        minY,
        spanW,
        spanH,
        landMasked: built.landMasked,
        isHighRes: true,
      });
    },
  });
}

function getOrBuildSnowReliefLayer(
  dimsKey: string,
  month: number,
  projection: GeoProjection,
  paths?: Record<string, Path2D>
): CachedSnowReliefLayer | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${dimsKey}:m${month}:${paths ? 'm1' : 'm0'}`;
  const existing = snowReliefCache.get(cacheKey);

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

  if (existing) {
    if (isSnowWorkerSupported()) {
      const nextMonth = (month + 1) % 12;
      const nextKey = `${dimsKey}:m${nextMonth}:${paths ? 'm1' : 'm0'}`;
      if (!snowReliefCache.get(nextKey)?.isHighRes) {
        scheduleWorkerSnowBake({
          cacheKey: nextKey,
          dimsKey,
          month: nextMonth,
          minX,
          minY,
          spanW,
          spanH,
          projection,
          paths,
        });
      }
    }
    return existing;
  }

  // When Web Workers exist, bake an instant 512x256 smooth preview synchronously (~4ms)
  // and offload the 2048x1024 raster + next-month pre-warm to `terrainWorker.ts`.
  const useWorkerUpgrade = isSnowWorkerSupported();
  const texW = useWorkerUpgrade ? PREVIEW_TEX_W : FULL_TEX_W;
  const texH = useWorkerUpgrade ? PREVIEW_TEX_H : FULL_TEX_H;

  const lut = getOrBuildInverseLutCached(
    dimsKey,
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
    projection.invert
  );
  const maskInfo = paths
    ? getOrExtractLandAlphaMask({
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

  const rgba = bakeSnowReliefImageBytes({
    texW,
    texH,
    month,
    minX,
    minY,
    spanW,
    spanH,
    lut,
    invert: projection.invert,
    landAlphaMask: maskInfo?.alphaBytes ?? null,
  });

  const built = buildCanvasFromRgba({
    texW,
    texH,
    rgba,
    landMaskCanvas: maskInfo?.canvas ?? null,
  });
  if (!built) return null;

  const layer: CachedSnowReliefLayer = {
    key: cacheKey,
    canvas: built.canvas,
    minX,
    minY,
    spanW,
    spanH,
    landMasked: built.landMasked,
    isHighRes: !useWorkerUpgrade,
  };
  cacheSnowLayer(cacheKey, layer);

  if (useWorkerUpgrade) {
    scheduleWorkerSnowBake({
      cacheKey,
      dimsKey,
      month,
      minX,
      minY,
      spanW,
      spanH,
      projection,
      paths,
    });
    const nextMonth = (month + 1) % 12;
    scheduleWorkerSnowBake({
      cacheKey: `${dimsKey}:m${nextMonth}:${paths ? 'm1' : 'm0'}`,
      dimsKey,
      month: nextMonth,
      minX,
      minY,
      spanW,
      spanH,
      projection,
      paths,
    });
  }

  return layer;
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
  const {
    ctx,
    dimsKey,
    landUnionPath,
    paths,
    projection,
    tick,
    gameMode,
    zoomK,
    skipClip,
  } = params;
  if ((!landUnionPath && !paths && !skipClip) || zoomK > 9.0) return;

  const month = getCalendarMonthForTick(tick, gameMode);
  const layer = getOrBuildSnowReliefLayer(dimsKey, month, projection, paths);
  if (!layer) return;

  const zoomAlpha = computeWinterBlanketLayerAlpha(zoomK);
  if (zoomAlpha <= 0.01) return;
  ctx.save();
  if (!skipClip && !layer.landMasked && landUnionPath) ctx.clip(landUnionPath);
  ctx.globalAlpha = zoomAlpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(layer.canvas, layer.minX, layer.minY, layer.spanW, layer.spanH);
  ctx.restore();
}

/**
 * Pure zoom-adaptive winter blanket opacity so snow reads cleanly across macro & regional
 * views without washing out realm hues or province borders, fading smoothly on tactical close-up.
 */
export function computeWinterBlanketLayerAlpha(zoomK: number): number {
  const safeK = Number.isFinite(zoomK) && zoomK > 0 ? zoomK : 1;
  if (safeK > 9.0) return 0;
  if (safeK <= 2.4) return 0.64;
  if (safeK <= 5.5) {
    const t = (safeK - 2.4) / 3.1;
    return Number((0.64 - t * 0.24).toFixed(3));
  }
  const t = Math.min(1, (safeK - 5.5) / 3.5);
  return Number(Math.max(0.18, 0.4 - t * 0.22).toFixed(3));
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
  const { ctx, path2d, territory, tick, gameMode, zoomK, hasIntel, provinceHash01 } =
    params;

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
