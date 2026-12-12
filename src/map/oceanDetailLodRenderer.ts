import { GeoCountryFeature } from '../engine/worldBuilder';
import { ClassifiedBorderMap } from './borderClassifier';

export type OceanQualityTier = 0 | 1 | 2 | 3;

export interface OceanQualityLod {
  tier: OceanQualityTier;
  useHdBathymetry: boolean;
  waveSwellAlpha: number;
  microCausticAlpha: number;
  depthContourAlpha: number;
  coastalDetailAlpha: number;
  shorelineFoamAlpha: number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Resolves progressive zoom-adaptive ocean fidelity.
 * Keeps world-overview frames lightweight (tier 0) while progressively unlocking
 * HD 1024x512 bathymetry, anisotropic wind-blown ocean wave swells, fine close-up
 * capillary ripples, multi-tier coastal shelves, and shoreline surf as you zoom in.
 */
export function resolveOceanQualityLod(zoomK: number): OceanQualityLod {
  const k = Number.isFinite(zoomK) ? Math.max(0.25, zoomK) : 1;

  if (k < 1.6) {
    return {
      tier: 0,
      useHdBathymetry: false,
      waveSwellAlpha: 0,
      microCausticAlpha: 0,
      depthContourAlpha: 0,
      coastalDetailAlpha: 0,
      shorelineFoamAlpha: 0,
    };
  }

  const tier: OceanQualityTier = k < 3.2 ? 1 : k < 6.0 ? 2 : 3;
  const useHdBathymetry = k >= 2.0;

  const waveSwellAlpha = Number(
    (smoothstep(1.6, 3.2, k) * 0.14 + smoothstep(3.2, 6.4, k) * 0.08).toFixed(3)
  );
  const depthContourAlpha = Number(
    (smoothstep(2.1, 4.8, k) * 0.12 + smoothstep(4.8, 7.5, k) * 0.06).toFixed(3)
  );
  const microCausticAlpha = Number(
    (smoothstep(4.5, 9.8, k) * 0.16).toFixed(3)
  );
  const coastalDetailAlpha = Number(
    (smoothstep(1.6, 3.4, k) * 0.48 + smoothstep(3.4, 7.8, k) * 0.52).toFixed(3)
  );
  const shorelineFoamAlpha = Number(
    (smoothstep(3.3, 6.2, k) * 0.56 + smoothstep(6.2, 10.5, k) * 0.36).toFixed(3)
  );

  return {
    tier,
    useHdBathymetry,
    waveSwellAlpha,
    microCausticAlpha,
    depthContourAlpha,
    coastalDetailAlpha,
    shorelineFoamAlpha,
  };
}

let cachedWaveSwellTile: HTMLCanvasElement | null = null;
let cachedFineRippleTile: HTMLCanvasElement | null = null;
let cachedMarineCurrentTile: HTMLCanvasElement | null = null;

/**
 * Generates a 256x256 seamless anisotropic ocean swell texture once.
 * Uses elongated wind-driven horizontal-diagonal wave ridges (vertical wave frequency
 * 4-6x higher than horizontal) so water reads as silky rolling swells, never dots.
 */
function getWaveSwellTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedWaveSwellTile) return cachedWaveSwellTile;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;

      // Gentle domain warp along horizontal wave fronts (integer harmonics = zero seam)
      const warpA = Math.sin(u * 2 + v * 3) * 0.55 + Math.cos(u * 3 - v * 2) * 0.35;
      const warpB = Math.cos(u * -2 + v * 5) * 0.4;

      // Elongated wind-swept ocean wave ridges
      const w1 = Math.sin(v * 9 + u * 2 + warpA);
      const w2 = Math.sin(v * 15 - u * 3 + warpB) * 0.58;
      const w3 = Math.sin(v * 23 + u * 4 + warpA * 0.7) * 0.32;

      const combined = (w1 + w2 + w3) / 1.9;
      const ridge = Math.pow(Math.max(0, combined), 1.45);
      const trough = Math.pow(Math.max(0, -combined), 1.35);

      const idx = (y * size + x) * 4;
      if (ridge >= trough) {
        data[idx] = 116;
        data[idx + 1] = 162;
        data[idx + 2] = 188;
        data[idx + 3] = Math.min(130, Math.round(ridge * 115));
      } else {
        data[idx] = 6;
        data[idx + 1] = 15;
        data[idx + 2] = 24;
        data[idx + 3] = Math.min(145, Math.round(trough * 125));
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedWaveSwellTile = canvas;
  return canvas;
}

/**
 * Generates a 256x256 seamless high-frequency fine capillary water-ripple tile
 * revealed smoothly at close tactical zoom (k >= 4.5). Uses stretched wavelets
 * for crisp realistic water grain without star-like dots.
 */
function getFineRippleTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedFineRippleTile) return cachedFineRippleTile;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;

      const bend = Math.sin(u * 4 + v * 6) * 0.45 + Math.cos(u * -3 + v * 4) * 0.3;
      const r1 = Math.sin(v * 18 + u * 3 + bend);
      const r2 = Math.sin(v * 29 - u * 5 + bend * 0.8) * 0.55;
      const r3 = Math.cos(v * 41 + u * 6 - bend * 0.5) * 0.28;

      const wave = (r1 + r2 + r3) / 1.83;
      // Thin silky highlights along horizontal ripple crests
      const shimmer = Math.pow(Math.max(0, wave), 2.1);
      const shadow = Math.pow(Math.max(0, -wave), 1.6);

      const idx = (y * size + x) * 4;
      if (shimmer >= shadow) {
        data[idx] = 144;
        data[idx + 1] = 188;
        data[idx + 2] = 208;
        data[idx + 3] = Math.min(115, Math.round(shimmer * 105));
      } else {
        data[idx] = 8;
        data[idx + 1] = 19;
        data[idx + 2] = 30;
        data[idx + 3] = Math.min(95, Math.round(shadow * 80));
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedFineRippleTile = canvas;
  return canvas;
}

/**
 * Generates a 256x256 seamless broad ocean-current & seafloor tonal variation tile
 * that enriches mid-zoom sea depth smoothly with zero concentric bullseye artifacts.
 */
function getMarineCurrentTile(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedMarineCurrentTile) return cachedMarineCurrentTile;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;

      const drift = Math.sin(u * 2 + v * 2) * 0.6 + Math.cos(u * -2 + v * 3) * 0.4;
      const band =
        Math.sin(u * 1 + v * 3 + drift) * 0.55 +
        Math.cos(u * 2 - v * 4 + drift * 0.7) * 0.45;
      const highlight = Math.max(0, band);

      const idx = (y * size + x) * 4;
      data[idx] = 56;
      data[idx + 1] = 98;
      data[idx + 2] = 124;
      data[idx + 3] = Math.round(highlight * 58);
    }
  }

  ctx.putImageData(img, 0, 0);
  cachedMarineCurrentTile = canvas;
  return canvas;
}

function drawWorldSpaceTilePattern(
  ctx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  worldScale: number,
  alpha: number,
  rect: { x: number; y: number; w: number; h: number },
  composite: GlobalCompositeOperation = 'source-over'
): void {
  if (alpha <= 0.005 || rect.w <= 0 || rect.h <= 0) return;
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = composite;
  if (typeof DOMMatrix !== 'undefined' && typeof pattern.setTransform === 'function') {
    pattern.setTransform(new DOMMatrix().scale(worldScale, worldScale));
    ctx.fillStyle = pattern;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  } else {
    ctx.scale(worldScale, worldScale);
    ctx.fillStyle = pattern;
    ctx.fillRect(
      rect.x / worldScale,
      rect.y / worldScale,
      rect.w / worldScale,
      rect.h / worldScale
    );
  }
  ctx.restore();
}

function strokeCoastlineLayer(
  ctx: CanvasRenderingContext2D,
  visibleFeatures: GeoCountryFeature[],
  classifiedBorders: ClassifiedBorderMap,
  strokeStyle: string,
  lineWidth: number,
  lineDash?: number[]
): void {
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  if (lineDash) {
    ctx.setLineDash(lineDash);
  } else {
    ctx.setLineDash([]);
  }
  for (let i = 0; i < visibleFeatures.length; i++) {
    const coastPath = classifiedBorders.get(visibleFeatures[i].id)?.coastline;
    if (coastPath) ctx.stroke(coastPath);
  }
}

/**
 * Renders zoom-adaptive anisotropic ocean wave swells, fine close-up water ripples,
 * broad marine current depth variation, multi-tier littoral shelves, and crisp
 * coastal shoreline surf foam over the visible ocean viewport.
 */
export function renderZoomAdaptiveOceanDetail(params: {
  ctx: CanvasRenderingContext2D;
  transformK: number;
  visibleWorldRect: { x: number; y: number; w: number; h: number };
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders?: ClassifiedBorderMap | null;
  skipSurfacePatterns?: boolean;
}): OceanQualityLod {
  const {
    ctx,
    transformK,
    visibleWorldRect,
    visibleFeatures,
    classifiedBorders,
    skipSurfacePatterns = false,
  } = params;

  const lod = resolveOceanQualityLod(transformK);
  if (lod.tier === 0) return lod;

  // 1. Multi-octave wind-blown water surface & marine depth variation (world-locked, viewport-clipped)
  if (!skipSurfacePatterns) {
    if (lod.depthContourAlpha > 0.01) {
      const currentTile = getMarineCurrentTile();
      if (currentTile) {
        drawWorldSpaceTilePattern(
          ctx,
          currentTile,
          0.42,
          lod.depthContourAlpha,
          visibleWorldRect,
          'screen'
        );
      }
    }

    if (lod.waveSwellAlpha > 0.01) {
      const waveTile = getWaveSwellTile();
      if (waveTile) {
        // Broad regional swells (mid zoom, gently fades as finer octave takes over)
        const broadFade = 1 - smoothstep(5.0, 10.5, transformK) * 0.55;
        drawWorldSpaceTilePattern(
          ctx,
          waveTile,
          0.26,
          lod.waveSwellAlpha * broadFade,
          visibleWorldRect,
          'source-over'
        );

        // Finer tactical wave-crest octave (emerges smoothly at k >= 2.6)
        const fineMix = smoothstep(2.6, 6.0, transformK);
        if (fineMix > 0.02) {
          drawWorldSpaceTilePattern(
            ctx,
            waveTile,
            0.095,
            lod.waveSwellAlpha * 0.9 * fineMix,
            visibleWorldRect,
            'source-over'
          );
        }
      }
    }

    // Ultra-close silky capillary ripples (k >= 4.5)
    if (lod.microCausticAlpha > 0.01) {
      const rippleTile = getFineRippleTile();
      if (rippleTile) {
        drawWorldSpaceTilePattern(
          ctx,
          rippleTile,
          0.042,
          lod.microCausticAlpha,
          visibleWorldRect,
          'source-over'
        );
      }
    }
  }

  // 2. Multi-tier zoom-adaptive littoral shelf & crisp shoreline surf/foam contours
  if (classifiedBorders && visibleFeatures.length > 0 && lod.coastalDetailAlpha > 0.01) {
    const safeK = Math.max(1.2, transformK);
    const invK = 1 / safeK;
    const scalePow = Math.pow(safeK, 0.72);

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer deep continental shelf transition
    const deepShelfW = Math.min(10.5, Math.max(2.0, 8.4 / scalePow));
    strokeCoastlineLayer(
      ctx,
      visibleFeatures,
      classifiedBorders,
      `rgba(28, 52, 72, ${(0.28 * lod.coastalDetailAlpha).toFixed(3)})`,
      deepShelfW
    );

    // Mid littoral slate-turquoise shelf glow
    const midShelfW = Math.min(5.2, Math.max(0.95, 4.2 / scalePow));
    strokeCoastlineLayer(
      ctx,
      visibleFeatures,
      classifiedBorders,
      `rgba(48, 90, 112, ${(0.34 * lod.coastalDetailAlpha).toFixed(3)})`,
      midShelfW
    );

    // Shallow turquoise coastal shoal rim (emerges at k >= 2.2)
    if (safeK >= 2.2) {
      const shoalMix = smoothstep(2.2, 4.8, safeK);
      const shoalW = Math.min(2.5, Math.max(0.42, 2.5 * invK * Math.pow(safeK, 0.16)));
      strokeCoastlineLayer(
        ctx,
        visibleFeatures,
        classifiedBorders,
        `rgba(76, 136, 158, ${(0.4 * shoalMix).toFixed(3)})`,
        shoalW
      );
    }

    // Crisp coastal shoreline surf / whitewater foam contour at close zoom (k >= 3.3)
    if (lod.shorelineFoamAlpha > 0.02) {
      // Soft outer wave-break echo (visible at tier 3)
      if (lod.tier >= 3) {
        const echoAlpha = 0.22 * smoothstep(5.8, 9.2, safeK);
        strokeCoastlineLayer(
          ctx,
          visibleFeatures,
          classifiedBorders,
          `rgba(154, 204, 220, ${echoAlpha.toFixed(3)})`,
          Math.max(0.2, 2.4 * invK),
          [Math.max(0.6, 5.2 * invK), Math.max(0.4, 3.2 * invK)]
        );
      }

      // Inner delicate surf foam right along the land-water edge
      strokeCoastlineLayer(
        ctx,
        visibleFeatures,
        classifiedBorders,
        `rgba(186, 222, 234, ${(0.38 * lod.shorelineFoamAlpha).toFixed(3)})`,
        Math.max(0.14, 1.15 * invK)
      );
    }

    ctx.restore();
  }

  return lod;
}
