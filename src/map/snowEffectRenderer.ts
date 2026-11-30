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

const FLAKE_POOL_SIZE = 210;
let cachedFlakeSeeds: SnowflakeSeed[] | null = null;
let cachedSoftFlakeSprite: HTMLCanvasElement | null = null;
let cachedCrystalFlakeSprite: HTMLCanvasElement | null = null;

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
        ? 1.2 + nextRand() * 0.95
        : layer === 1
        ? 2.15 + nextRand() * 1.45
        : 3.6 + nextRand() * 2.1;

    const fallSpeed =
      layer === 0
        ? 22 + nextRand() * 14
        : layer === 1
        ? 38 + nextRand() * 22
        : 60 + nextRand() * 28;

    const windDrift =
      layer === 0
        ? 6 + nextRand() * 7
        : layer === 1
        ? 11 + nextRand() * 11
        : 16 + nextRand() * 15;

    const swayAmp =
      layer === 0
        ? 5 + nextRand() * 6
        : layer === 1
        ? 9 + nextRand() * 11
        : 13 + nextRand() * 14;

    const swayFreq = 0.75 + nextRand() * 1.25;
    const alpha =
      layer === 0
        ? 0.36 + nextRand() * 0.18
        : layer === 1
        ? 0.56 + nextRand() * 0.22
        : 0.72 + nextRand() * 0.2;

    seeds.push({
      u: nextRand(),
      v: nextRand(),
      fallSpeed,
      windDrift,
      swayAmp,
      swayFreq,
      phase: nextRand() * Math.PI * 2,
      radius,
      alpha,
      layer,
    });
  }

  cachedFlakeSeeds = seeds;
  return seeds;
}

function getSoftFlakeSprite(): HTMLCanvasElement | null {
  if (cachedSoftFlakeSprite) return cachedSoftFlakeSprite;
  if (typeof document === 'undefined') return null;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(244, 250, 255, 0.92)');
  grad.addColorStop(0.68, 'rgba(214, 236, 255, 0.34)');
  grad.addColorStop(1, 'rgba(200, 228, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedSoftFlakeSprite = canvas;
  return canvas;
}

function getCrystalFlakeSprite(): HTMLCanvasElement | null {
  if (cachedCrystalFlakeSprite) return cachedCrystalFlakeSprite;
  if (typeof document === 'undefined') return null;
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const halo = ctx.createRadialGradient(half, half, 1, half, half, half);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  halo.addColorStop(0.35, 'rgba(235, 246, 255, 0.52)');
  halo.addColorStop(1, 'rgba(205, 230, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Subtle 6-branch ice crystal arms for foreground winter flakes
  ctx.save();
  ctx.translate(half, half);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  const armLen = half * 0.62;
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI) / 3;
    const dx = Math.cos(ang) * armLen;
    const dy = Math.sin(ang) * armLen;
    ctx.beginPath();
    ctx.moveTo(-dx, -dy);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }
  ctx.restore();

  cachedCrystalFlakeSprite = canvas;
  return canvas;
}

/**
 * Returns true if either Northern or Southern Hemisphere winter snowfall is active on this tick,
 * allowing WorldMapCanvas to run its lightweight snowfall animation loop only during snow months.
 */
export function isSnowfallSeasonActive(
  tick: number,
  gameMode?: GameModeId
): boolean {
  const m = getCalendarMonthForTick(tick, gameMode);
  // Northern winter/blizzard: Nov (10), Dec (11), Jan (0), Feb (1), Mar (2)
  // Austral winter: May (4), Jun (5), Jul (6), Aug (7), Sep (8)
  return (m >= 10 || m <= 2) || (m >= 4 && m <= 8);
}

/**
 * Computes localized snowfall intensity (0..1) at geographic coordinates `[lon, lat]`.
 * Ensures snow falls realistically over snowy winter latitudes & alpine ranges while never
 * snowing over warm seas, deserts, or summer hemispheres.
 */
export function getSnowfallIntensityAtCoords(
  lon: number,
  lat: number,
  tick: number,
  gameMode?: GameModeId
): number {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return 0;
  const month = getCalendarMonthForTick(tick, gameMode);

  // Exclude hyper-arid hot desert belts (Sahara, Arabian Peninsula, Rub' al Khali)
  if (lat > 14 && lat < 31.5 && lon > -17 && lon < 58) {
    return 0;
  }

  // Northern Hemisphere Winter (Nov - Mar)
  if (month >= 10 || month <= 2) {
    const monthStrength =
      month === 11 || month === 0
        ? 1.0
        : month === 1
        ? 0.92
        : month === 10
        ? 0.68
        : 0.52; // March late subarctic/mountain snow

    // High-altitude Eurasian mountain snow belt (Anatolia/Caucasus/Alps/Zagros/Himalayas/Altai)
    const isAlpineBelt =
      (lon >= 6 && lon <= 18 && lat >= 44 && lat <= 48.5) || // Alps
      (lon >= 27 && lon <= 50 && lat >= 36.2 && lat <= 44) || // Anatolia & Caucasus
      (lon >= 68 && lon <= 104 && lat >= 28.5 && lat <= 41); // Hindu Kush / Pamir / Himalayas

    const minSnowLat = month === 2 ? (isAlpineBelt ? 37.5 : 46) : isAlpineBelt ? 30 : 35.5;
    if (lat >= minSnowLat) {
      const latFactor = Math.min(1, (lat - minSnowLat) / 15 + (isAlpineBelt ? 0.38 : 0.16));
      return Number((latFactor * monthStrength).toFixed(3));
    }
  }

  // Southern Hemisphere Austral Winter (May - Sep)
  if (month >= 4 && month <= 8 && lat <= -27.5) {
    const australStrength =
      month === 5 || month === 6
        ? 1.0
        : month === 7
        ? 0.88
        : 0.55;
    const isAndesOrSouthernAlps =
      (lon >= -76 && lon <= -66 && lat <= -28) ||
      (lon >= 166 && lon <= 175 && lat <= -40);
    const minSouthAbsLat = isAndesOrSouthernAlps ? 28 : 36.5;
    const absLat = Math.abs(lat);
    if (absLat >= minSouthAbsLat) {
      const latFactor = Math.min(
        1,
        (absLat - minSouthAbsLat) / 14 + (isAndesOrSouthernAlps ? 0.35 : 0.18)
      );
      return Number((latFactor * australStrength).toFixed(3));
    }
  }

  return 0;
}

/**
 * Renders realistic multi-tone winter snowpack, alpine snow-drift shading, and frozen rim
 * inside a single province polygon during the base map pass.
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
    projection,
    tick,
    gameMode,
    zoomK,
    zoomBorderScale,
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
  if (snow.fillAlpha <= 0.005) return;

  const intelFactor = hasIntel ? 1 : 0.58;
  const terrainBoost =
    territory.terrain === 'DAGLIK'
      ? 1.32
      : territory.terrain === 'ORMAN'
      ? 1.14
      : 1.04;
  const effectiveAlpha = Math.min(
    0.54,
    snow.fillAlpha * terrainBoost * intelFactor
  );

  const centerPt = projection(territory.centroid);
  ctx.save();
  ctx.globalAlpha = 1;

  if (centerPt) {
    const span = territory.terrain === 'DAGLIK' ? 28 : 38;
    const isSouth = territory.centroid[1] < 0;
    const ySun = isSouth ? centerPt[1] + span : centerPt[1] - span;
    const yShadow = isSouth ? centerPt[1] - span : centerPt[1] + span;
    const grad = ctx.createLinearGradient(
      centerPt[0] - span * 0.45,
      ySun,
      centerPt[0] + span * 0.45,
      yShadow
    );
    grad.addColorStop(
      0,
      `rgba(250, 253, 255, ${Math.min(0.62, effectiveAlpha * 1.18).toFixed(4)})`
    );
    grad.addColorStop(
      0.55,
      `rgba(236, 246, 255, ${effectiveAlpha.toFixed(4)})`
    );
    grad.addColorStop(
      1,
      `rgba(206, 229, 250, ${(effectiveAlpha * 0.84).toFixed(4)})`
    );
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = `rgba(241, 248, 255, ${effectiveAlpha.toFixed(4)})`;
  }
  ctx.fill(path2d);

  // Crisp frosted snow-drift rim on severe winter or alpine mountain provinces
  if ((snow.isSevere || territory.terrain === 'DAGLIK') && zoomK <= 4.4) {
    ctx.save();
    ctx.clip(path2d);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = (1.55 * zoomBorderScale) / zoomK;
    ctx.strokeStyle = `rgba(248, 252, 255, ${Math.min(
      0.52,
      effectiveAlpha * 0.92
    ).toFixed(4)})`;
    ctx.stroke(path2d);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders animated 3-layer parallax falling snowflakes over winter zones,
 * strictly clipped inside the projected Earth `spherePath` so zero flakes ever drift outside the globe.
 */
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
    spherePath,
    tick,
    gameMode,
    graphicsQuality = 'HIGH',
    nowMs,
  } = params;

  if (width <= 0 || height <= 0) return;
  if (!isSnowfallSeasonActive(tick, gameMode)) return;
  // Fade gentle snowfall smoothly on extreme city micro-zoom (> 9x) so tactical view stays crisp
  if (transform.k > 9.5) return;

  const zoomFade =
    transform.k <= 5.0
      ? 1.0
      : Math.max(0.18, 1 - (transform.k - 5.0) / 4.8);

  const count =
    graphicsQuality === 'LOW'
      ? 72
      : graphicsQuality === 'BALANCED'
      ? 145
      : FLAKE_POOL_SIZE;

  const seeds = buildFlakeSeeds();
  const softSprite = getSoftFlakeSprite();
  const crystalSprite = getCrystalFlakeSprite();
  const timeSec = nowMs * 0.001;
  const gust = Math.sin(timeSec * 0.42) * 8 + Math.cos(timeSec * 0.19) * 5;

  // Clip strictly inside the Earth globe in world space, then reset to screen space for crisp flakes
  ctx.save();
  if (spherePath) {
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);
    ctx.clip(spherePath);
    // Undo only the user pan/zoom while preserving existing DPR base transform on ctx
    ctx.scale(1 / transform.k, 1 / transform.k);
    ctx.translate(-transform.x, -transform.y);
  }

  const pad = 24;
  const spanW = width + pad * 2;
  const spanH = height + pad * 2;

  for (let i = 0; i < count; i++) {
    const f = seeds[i];
    // Anchor gently to pan offset (0.35 parallax factor) so flakes feel grounded in the world sky
    const panParallax = f.layer === 0 ? 0.45 : f.layer === 1 ? 0.32 : 0.2;
    const rawX =
      f.u * spanW +
      transform.x * panParallax +
      timeSec * f.windDrift +
      gust * (0.4 + f.layer * 0.3) +
      Math.sin(timeSec * f.swayFreq + f.phase) * f.swayAmp;
    const rawY =
      f.v * spanH +
      transform.y * panParallax +
      timeSec * f.fallSpeed;

    const sx = (((rawX % spanW) + spanW) % spanW) - pad;
    const sy = (((rawY % spanH) + spanH) % spanH) - pad;

    const worldX = (sx - transform.x) / transform.k;
    const worldY = (sy - transform.y) / transform.k;
    const geo = projection.invert?.([worldX, worldY]);
    if (!geo) continue;

    const snowIntensity = getSnowfallIntensityAtCoords(
      geo[0],
      geo[1],
      tick,
      gameMode
    );
    if (snowIntensity <= 0.04) continue;

    const finalAlpha = Math.min(
      0.92,
      f.alpha * snowIntensity * zoomFade
    );
    if (finalAlpha <= 0.03) continue;

    ctx.globalAlpha = finalAlpha;
    const sprite = f.layer === 2 ? crystalSprite || softSprite : softSprite;
    const drawR = f.radius * (0.88 + snowIntensity * 0.24);

    if (sprite) {
      ctx.drawImage(
        sprite,
        sx - drawR,
        sy - drawR,
        drawR * 2,
        drawR * 2
      );
    } else {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, drawR * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
