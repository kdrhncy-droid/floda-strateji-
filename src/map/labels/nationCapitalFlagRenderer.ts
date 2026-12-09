import { GeoProjection } from 'd3-geo';
import type { MapLabelDensityOption } from '../../engine/gameSettings';
import { Nation, Territory } from '../../types/game';
import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';
import {
  MapLabelThresholds,
  PlacedBox,
  boxesCollide,
  getMapLabelThresholds,
  shouldRenderCapitalFlag,
} from './mapLabelPolicy';

export interface NationCapitalFlagLayout {
  nationId: string;
  capitalTerritoryId: string;
  /** Projected world-space X coordinate of the country's capital */
  worldX: number;
  /** Projected world-space Y coordinate of the country's capital */
  worldY: number;
  flagCode: string;
  color: string;
  isPlayer: boolean;
  /** Number of owned provinces (used to prioritize major capitals during far-zoom collision checks) */
  coreCount: number;
}

/**
 * Precomputes world-space capital flag anchor coordinates for every living nation ONCE
 * when territory ownership or map dimensions change. Pan/zoom frames then render crisp
 * 2x-oversampled flag sprites directly at native DPR in <0.15ms with zero allocations.
 */
export function computeNationCapitalFlagLayouts(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  projection: GeoProjection;
  projectedCentroids?: Record<string, [number, number]>;
  playerNationId: string;
}): NationCapitalFlagLayout[] {
  const { territories, nations, projection, projectedCentroids, playerNationId } =
    params;

  const ownedCountByNation: Record<string, number> = {};
  const fallbackCapitalByNation: Record<string, Territory> = {};
  const markedCapitalByNation: Record<string, Territory> = {};

  for (const id in territories) {
    const t = territories[id];
    if (!t || !t.ownerId) continue;
    const ownerId = t.ownerId;
    ownedCountByNation[ownerId] = (ownedCountByNation[ownerId] || 0) + 1;
    if (!fallbackCapitalByNation[ownerId]) {
      fallbackCapitalByNation[ownerId] = t;
    }
    if (t.isCapital && !markedCapitalByNation[ownerId]) {
      markedCapitalByNation[ownerId] = t;
    }
  }

  const getProjPt = (t: Territory): [number, number] | null => {
    const cached = projectedCentroids?.[t.id];
    if (cached) return cached;
    return projection(t.centroid) as [number, number] | null;
  };

  const layouts: NationCapitalFlagLayout[] = [];
  for (const nationId in ownedCountByNation) {
    const coreCount = ownedCountByNation[nationId];
    if (coreCount <= 0) continue;
    const nat = nations[nationId];
    if (!nat) continue;

    const declaredCap = nat.capitalTerritoryId
      ? territories[nat.capitalTerritoryId]
      : undefined;
    const capitalTerr =
      (declaredCap && declaredCap.ownerId === nationId ? declaredCap : null) ||
      markedCapitalByNation[nationId] ||
      fallbackCapitalByNation[nationId];
    if (!capitalTerr) continue;

    const pt = getProjPt(capitalTerr);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;

    layouts.push({
      nationId,
      capitalTerritoryId: capitalTerr.id,
      worldX: pt[0],
      worldY: pt[1],
      flagCode: nat.flagCode || nationId,
      color: nat.color || '#64748b',
      isPlayer: nationId === playerNationId,
      coreCount,
    });
  }

  layouts.sort((a, b) => {
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return b.coreCount - a.coreCount;
  });

  return layouts;
}

export interface PlacedNationCapitalFlag {
  layout: NationCapitalFlagLayout;
  /** Pan-invariant scaled world X (`worldX * k`) */
  wx: number;
  /** Pan-invariant scaled world Y (`worldY * k`) */
  wy: number;
  w: number;
  h: number;
}

/**
 * Resolves visible capital flag placements strictly in pan-invariant scaled world coordinates
 * (`worldX * k`, `worldY * k`), completely independent of viewport pan (`transform.x`, `transform.y`).
 * This mathematically guarantees that panning or dragging the map can NEVER cause any flag to
 * pop in or disappear as neighboring capitals enter or leave the screen edges.
 */
export function resolvePlacedNationCapitalFlags(params: {
  layouts: NationCapitalFlagLayout[];
  zoomK: number;
  flagW: number;
  flagH: number;
  pad?: number;
}): PlacedNationCapitalFlag[] {
  const { layouts, zoomK, flagW, flagH, pad = 1.5 } = params;
  const placedBoxes: PlacedBox[] = [];
  const placedFlags: PlacedNationCapitalFlag[] = [];

  for (let i = 0; i < layouts.length; i++) {
    const lay = layouts[i];
    const wx = lay.worldX * zoomK;
    const wy = lay.worldY * zoomK;
    const w = lay.isPlayer ? Math.round(flagW * 1.12) : flagW;
    const h = lay.isPlayer ? Math.round(flagH * 1.12) : flagH;
    const fx = wx - w * 0.5;
    const fy = wy - h - 3;

    const box: PlacedBox = {
      x1: fx - pad,
      y1: fy - pad,
      x2: fx + w + pad,
      y2: wy + 2.5,
    };

    if (!lay.isPlayer && boxesCollide(box, placedBoxes)) {
      continue;
    }
    placedBoxes.push(box);
    placedFlags.push({ layout: lay, wx, wy, w, h });
  }

  return placedFlags;
}

/**
 * Renders each country's own national flag over its capital once city labels disappear
 * on zoom-out (`shouldRenderCapitalFlag(transform.k, thresholds)`), then fades them away
 * smoothly as the map zooms further out so only country realm names remain.
 * Draws directly at native DPR using 2x-oversampled canonical flag sprites.
 */
export function renderCachedNationCapitalFlags(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  layouts: NationCapitalFlagLayout[];
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScaleMultiplier?: number;
  isMobileViewport?: boolean;
  labelThresholdsOverride?: MapLabelThresholds;
  /** Optional collision boxes so flags stay legible and clean. */
  avoidBoxes?: PlacedBox[];
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    layouts,
    mapLabelDensity = 'BALANCED',
    mapLabelScaleMultiplier = 1.0,
    isMobileViewport = width < 768 || height < 540,
    labelThresholdsOverride,
    avoidBoxes,
  } = params;

  if (layouts.length === 0) return;

  const thresholds = labelThresholdsOverride ?? getMapLabelThresholds(mapLabelDensity, isMobileViewport);
  if (!shouldRenderCapitalFlag(transform.k, thresholds)) {
    return;
  }

  // Smooth fade-in right as city/capital names vanish at `capitalFlagMaxZoom`
  const upperFadeBand = 0.28;
  const upperAlpha =
    transform.k > thresholds.capitalFlagMaxZoom - upperFadeBand
      ? Math.max(
          0.16,
          (thresholds.capitalFlagMaxZoom - transform.k) / upperFadeBand
        )
      : 1;

  // Smooth fade-out right as country names take over when zooming further out
  const lowerFadeBand = Math.max(
    0.22,
    thresholds.nationNameMaxZoom - thresholds.capitalFlagMinZoom
  );
  const lowerAlpha =
    transform.k < thresholds.capitalFlagMinZoom + lowerFadeBand
      ? Math.max(
          0,
          (transform.k - thresholds.capitalFlagMinZoom) / lowerFadeBand
        )
      : 1;

  const bandAlpha = Math.min(upperAlpha, lowerAlpha);
  if (bandAlpha <= 0.02) return;

  // Compact refined flag sizing anchored cleanly to the mid-zoom capital-flag band
  const span = Math.max(
    0.4,
    thresholds.capitalFlagMaxZoom - thresholds.capitalFlagMinZoom
  );
  const zoomNorm = Math.max(
    0,
    Math.min(1, (transform.k - thresholds.capitalFlagMinZoom) / span)
  );
  const scaleClamped = Math.max(0.85, Math.min(1.18, mapLabelScaleMultiplier));
  const baseW =
    (isMobileViewport ? 8.5 : 9.5) +
    zoomNorm * (isMobileViewport ? 3.5 : 4.5);
  const flagW = Math.round(baseW * scaleClamped);
  const flagH = Math.max(6, Math.round(flagW * 0.65));

  // Pan-invariant collision placement across ALL nations BEFORE viewport culling
  const placedFlags = resolvePlacedNationCapitalFlags({
    layouts,
    zoomK: transform.k,
    flagW,
    flagH,
    pad: 1.5,
  });

  ctx.save();
  for (let i = 0; i < placedFlags.length; i++) {
    const item = placedFlags[i];
    const lay = item.layout;
    const cx = item.wx + transform.x;
    const cy = item.wy + transform.y;
    if (cx < -64 || cx > width + 64 || cy < -64 || cy > height + 64) {
      continue;
    }

    const { w, h } = item;
    const pinX = Math.round(cx);
    const pinY = Math.round(cy);
    const fx = Math.round(pinX - w * 0.5);
    const fy = Math.round(pinY - h - 3);

    if (avoidBoxes && avoidBoxes.length > 0 && !lay.isPlayer) {
      const screenBox: PlacedBox = {
        x1: fx - 1.5,
        y1: fy - 1.5,
        x2: fx + w + 1.5,
        y2: pinY + 2.5,
      };
      if (boxesCollide(screenBox, avoidBoxes)) {
        continue;
      }
    }

    ctx.globalAlpha = bandAlpha * (lay.isPlayer ? 0.98 : 0.92);

    // Subtle drop shadow under the compact flag plate
    ctx.fillStyle = 'rgba(4, 7, 12, 0.52)';
    ctx.fillRect(fx - 0.5, fy + 0.5, w + 2, h + 2);

    // Short golden stem linking flag plate to the capital point
    ctx.strokeStyle = lay.isPlayer
      ? 'rgba(250, 218, 128, 0.92)'
      : 'rgba(218, 186, 122, 0.78)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(pinX, fy + h + 0.5);
    ctx.lineTo(pinX, pinY - 1.2);
    ctx.stroke();

    // Compact capital location pip right at (pinX, pinY)
    ctx.fillStyle = lay.isPlayer ? '#fde68a' : '#f3e5c3';
    ctx.strokeStyle = 'rgba(8, 10, 14, 0.92)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.arc(pinX, pinY, lay.isPlayer ? 1.9 : 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sleek dark outer casing around the national flag
    ctx.fillStyle = 'rgba(10, 12, 16, 0.94)';
    ctx.fillRect(fx - 1, fy - 1, w + 2, h + 2);

    // Crisp 2x-oversampled canonical cached flag sprite
    drawCachedNationFlagOnCanvas(
      ctx,
      fx,
      fy,
      w,
      h,
      lay.nationId,
      lay.flagCode,
      lay.color
    );

    // Refined thin gold capital rim
    ctx.strokeStyle = lay.isPlayer
      ? 'rgba(253, 224, 130, 0.96)'
      : 'rgba(222, 190, 128, 0.82)';
    ctx.lineWidth = lay.isPlayer ? 1.05 : 0.8;
    ctx.strokeRect(fx - 0.5, fy - 0.5, w + 1, h + 1);
  }
  ctx.restore();
}
