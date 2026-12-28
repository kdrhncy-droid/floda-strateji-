import type { GeoCountryFeature } from '../engine/worldBuilder';
import type { ClassifiedBorderMap } from './borderClassifier';
import type { MapGeometryCache } from './spatialIndex';

export interface ClassifiedBorderStrokeSpec {
  coastWidth: number;
  coastStroke: string;
  intlCasingWidth: number;
  intlCasingStroke: string;
  intlWidth: number;
  intlStroke: string;
  frontierWidth: number;
  frontierStroke: string;
  internalWidth: number;
  internalStroke: string;
  internalHighlightWidth: number;
  internalHighlightStroke: string;
  shouldDrawInternal: boolean;
}

/**
 * Pure zoom-adaptive cartographic border widths & ink tones for coastlines,
 * international sovereign frontiers, player borders, and internal province lines.
 */
export function computeClassifiedBorderStrokeSpec(params: {
  zoomK: number;
  effectiveLodK: number;
  zoomBorderScale: number;
  internalBorderAlpha: number;
  borderGlowEnabled: boolean;
  isHoi4: boolean;
}): ClassifiedBorderStrokeSpec {
  const safeK = Math.max(0.25, Number.isFinite(params.zoomK) ? params.zoomK : 1);
  const safeLodK = Math.max(0.25, Number.isFinite(params.effectiveLodK) ? params.effectiveLodK : safeK);
  const scale = Math.max(0.5, Number.isFinite(params.zoomBorderScale) ? params.zoomBorderScale : 1);
  const invK = 1 / safeK;

  // Coastlines stay clean & maritime-dark so islands and peninsulas snap cleanly off ocean water
  const coastPx = Math.min(1.55, Math.max(0.68, 0.72 + Math.min(0.75, (safeLodK - 1) * 0.14))) * scale;
  const coastAlpha = params.isHoi4 ? 0.78 : params.borderGlowEnabled ? 0.68 : 0.76;

  // International borders pair with inner country glow: subtle dark hairline + crisp graphite core
  const intlPx = Math.min(2.15, Math.max(0.85, 0.92 + Math.min(0.95, (safeLodK - 1) * 0.16))) * scale;
  const intlAlpha = params.isHoi4 ? 0.86 : params.borderGlowEnabled ? 0.72 : 0.82;
  const frontierPx = intlPx * 1.18;

  // Internal province/city borders fade smoothly once zoomed past internalBorderMinZoom
  // (e.g. when inspecting Anatolia/Aegean), giving crisp province separation without visual clutter.
  const rawInternal = Math.max(0, Math.min(1, params.internalBorderAlpha));
  const shouldDrawInternal = rawInternal > 0.004;
  const internalInkAlpha = shouldDrawInternal
    ? Math.min(0.46, Number((0.14 + rawInternal * 1.65).toFixed(3)))
    : 0;
  const internalPx = Math.min(1.05, Math.max(0.55, 0.58 + Math.min(0.36, Math.max(0, safeLodK - 4) * 0.07))) * scale;

  return {
    coastWidth: coastPx * invK,
    coastStroke: `rgba(10, 20, 32, ${coastAlpha.toFixed(2)})`,
    intlCasingWidth: (intlPx * 1.55) * invK,
    intlCasingStroke: `rgba(10, 14, 20, ${(intlAlpha * 0.26).toFixed(2)})`,
    intlWidth: intlPx * invK,
    intlStroke: `rgba(16, 18, 22, ${intlAlpha.toFixed(2)})`,
    frontierWidth: frontierPx * invK,
    frontierStroke: 'rgba(12, 14, 18, 0.88)',
    internalWidth: internalPx * invK,
    internalStroke: `rgba(15, 20, 28, ${internalInkAlpha.toFixed(3)})`,
    internalHighlightWidth: (internalPx * 0.55) * invK,
    internalHighlightStroke: `rgba(255, 250, 236, ${(internalInkAlpha * 0.22).toFixed(3)})`,
    shouldDrawInternal,
  };
}

export interface ClassifiedMapBordersPassParams {
  ctx: CanvasRenderingContext2D;
  visibleFeatures: GeoCountryFeature[];
  classifiedBorders: ClassifiedBorderMap;
  cache: MapGeometryCache;
  zoomK: number;
  effectiveLodK: number;
  zoomBorderScale: number;
  internalBorderAlpha: number;
  borderGlowEnabled: boolean;
  isHoi4: boolean;
}

/**
 * Renders crisp multi-layer cartographic borders (internal province lines,
 * coastlines, international sovereign borders, and player frontiers) over
 * visible features so zoomed-in provinces and coastal silhouettes remain razor-sharp.
 */
export function renderClassifiedMapBordersPass(
  params: ClassifiedMapBordersPassParams
): void {
  const {
    ctx,
    visibleFeatures,
    classifiedBorders,
    zoomK,
    effectiveLodK,
    zoomBorderScale,
    internalBorderAlpha,
    borderGlowEnabled,
    isHoi4,
  } = params;

  if (!classifiedBorders || visibleFeatures.length === 0) return;

  const spec = computeClassifiedBorderStrokeSpec({
    zoomK,
    effectiveLodK,
    zoomBorderScale,
    internalBorderAlpha,
    borderGlowEnabled,
    isHoi4,
  });

  ctx.save();
  ctx.lineJoin = zoomK >= 2.8 ? 'round' : 'bevel';
  ctx.lineCap = zoomK >= 2.8 ? 'round' : 'butt';

  // 1. Internal province/city boundaries (drawn first beneath international frontiers)
  if (spec.shouldDrawInternal) {
    ctx.lineWidth = spec.internalWidth;
    ctx.strokeStyle = spec.internalStroke;
    for (let i = 0; i < visibleFeatures.length; i++) {
      const b = classifiedBorders.get(visibleFeatures[i].id);
      if (b?.internal) {
        ctx.stroke(b.internal);
      }
    }

    if (effectiveLodK >= 5.2) {
      ctx.lineWidth = spec.internalHighlightWidth;
      ctx.strokeStyle = spec.internalHighlightStroke;
      for (let i = 0; i < visibleFeatures.length; i++) {
        const b = classifiedBorders.get(visibleFeatures[i].id);
        if (b?.internal) {
          ctx.stroke(b.internal);
        }
      }
    }
  }

  // 2. Refined maritime coastline contours so islands, straits, and peninsulas read crisply
  ctx.lineWidth = spec.coastWidth;
  ctx.strokeStyle = spec.coastStroke;
  for (let i = 0; i < visibleFeatures.length; i++) {
    const b = classifiedBorders.get(visibleFeatures[i].id);
    if (b?.coastline) {
      ctx.stroke(b.coastline);
    }
  }

  // 3. International sovereign borders (soft dark casing + crisp hairline core)
  if (effectiveLodK >= 2.2) {
    ctx.lineWidth = spec.intlCasingWidth;
    ctx.strokeStyle = spec.intlCasingStroke;
    for (let i = 0; i < visibleFeatures.length; i++) {
      const b = classifiedBorders.get(visibleFeatures[i].id);
      if (b?.international) {
        ctx.stroke(b.international);
      }
    }
  }

  ctx.lineWidth = spec.intlWidth;
  ctx.strokeStyle = spec.intlStroke;
  for (let i = 0; i < visibleFeatures.length; i++) {
    const b = classifiedBorders.get(visibleFeatures[i].id);
    if (b?.international) {
      ctx.stroke(b.international);
    }
  }

  // 4. Player sovereign frontier emphasis
  ctx.lineWidth = spec.frontierWidth;
  ctx.strokeStyle = spec.frontierStroke;
  for (let i = 0; i < visibleFeatures.length; i++) {
    const b = classifiedBorders.get(visibleFeatures[i].id);
    if (b?.playerFrontier) {
      ctx.stroke(b.playerFrontier);
    }
  }

  ctx.restore();
}
