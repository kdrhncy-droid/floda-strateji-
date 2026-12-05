import { measureCachedTextWidth } from './mapLabelPolicy';

export interface NationRealmTypography {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  font: string;
  maxLineWidth: number;
}

export function splitRealmNameTwoLines(label: string): string[] {
  const words = label.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [label];
  let bestSplit = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const diff = Math.abs(l1.length - l2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

/**
 * Selects the zoom-invariant line layout & letter-spacing strictly from the realm's
 * world-space landmass geometry (`worldSpanW x worldSpanH`, `coreCount`) so labels
 * never jump or flip variants mid-zoom while tailoring 1-line, 2-line, and spaced styles
 * to each country's shape.
 */
function selectZoomInvariantRealmLines(params: {
  worldSpanW: number;
  worldSpanH: number;
  coreCount: number;
  shortNameUpper: string;
  ultraShortNameUpper: string;
}): string[] {
  const {
    worldSpanW,
    worldSpanH,
    coreCount,
    shortNameUpper,
    ultraShortNameUpper,
  } = params;

  const baseLabel =
    worldSpanW < 24 ? ultraShortNameUpper : shortNameUpper;
  const aspect = worldSpanW / Math.max(1, worldSpanH);
  const words = baseLabel.split(/\s+/).filter(Boolean);

  if (words.length >= 2) {
    const twoLines = splitRealmNameTwoLines(baseLabel);
    const maxTwoLineChars = Math.max(twoLines[0].length, twoLines[1].length);
    // Compact, tall, or long multi-word union territories gain much better proportion & avoid
    // overlapping neighbors when stacked onto 2 balanced centered lines
    if (
      aspect < 1.38 ||
      (aspect < 2.05 && baseLabel.length > maxTwoLineChars * 1.42) ||
      (aspect < 2.6 &&
        baseLabel.length >= 15 &&
        baseLabel.length > maxTwoLineChars * 1.22)
    ) {
      return twoLines;
    }
  }

  // Wide sweeping empires wear classic grand-strategy letter spacing
  if (
    coreCount >= 14 &&
    worldSpanW >= 82 &&
    aspect >= 1.32 &&
    baseLabel.length <= 12 &&
    !baseLabel.includes(' ')
  ) {
    return [baseLabel.split('').join(' ')];
  }

  return [baseLabel];
}

/**
 * Computes territory-shaped country realm typography strictly sized & shaped to fit
 * the country's solid interior span (`spanW x spanH`), real land area, and aspect ratio:
 *   - Strictly contained inside borders (`maxAllowedW = spanW * 0.58`, `maxAllowedH = spanH * 0.34`).
 *   - Scaled proportionally by real solid land area (`solidWorldArea`) and local cross-section
 *     thickness so skinny coastal/sea-split realms (e.g. Denmark, Norway, Italy) stay compact
 *     inside borders while solid empires (Timur, Ming, Osmanlı) scale boldly.
 *   - ALL countries (including player) render in semi-transparent blackish cartographic ink.
 */
export function computeNationRealmTypography(params: {
  ctx: CanvasRenderingContext2D;
  spanW: number;
  spanH: number;
  worldSpanW: number;
  solidWorldArea?: number;
  coreCount: number;
  shortNameUpper: string;
  ultraShortNameUpper: string;
  isPlayer: boolean;
  zoomK: number;
  isMobileViewport: boolean;
  mapLabelScaleMultiplier: number;
}): NationRealmTypography | null {
  const {
    ctx,
    spanW,
    spanH,
    worldSpanW,
    solidWorldArea,
    coreCount,
    shortNameUpper,
    ultraShortNameUpper,
    isPlayer,
    zoomK,
    isMobileViewport,
    mapLabelScaleMultiplier,
  } = params;

  const maxAllowedW = spanW * 0.58;
  const maxAllowedH = Math.max(3.8, spanH * 0.34);
  if (maxAllowedW < (isPlayer ? 11.5 : 15)) {
    return null;
  }

  const worldSpanH = spanH / Math.max(0.1, zoomK);
  const lines = selectZoomInvariantRealmLines({
    worldSpanW,
    worldSpanH,
    coreCount,
    shortNameUpper,
    ultraShortNameUpper,
  });

  const zoomFactor = Math.max(0.55, Math.min(1.16, 0.44 + zoomK * 0.18));
  const maxFontGlobal = (isMobileViewport ? 19 : 24) * mapLabelScaleMultiplier;

  const areaSqrt =
    typeof solidWorldArea === 'number' && Number.isFinite(solidWorldArea) && solidWorldArea > 0
      ? Math.sqrt(solidWorldArea)
      : Math.sqrt(Math.max(12, worldSpanW * worldSpanH * 0.45));
  const targetBySolidArea =
    (2.6 + areaSqrt * 0.24) * zoomFactor * mapLabelScaleMultiplier;
  const spanScale =
    lines.length > 1
      ? Math.min(spanW * 0.145, spanH * 0.18)
      : Math.min(spanW * 0.115, spanH * 0.24);
  const targetByTerritorySpan = spanScale * mapLabelScaleMultiplier;
  const aspect = spanW / Math.max(1, spanH);
  const stripAttenuation =
    aspect > 1.65 ? Math.max(0.68, 1.65 / aspect) : 1.0;
  const thicknessCap =
    Math.min(spanW, spanH) * 0.27 * stripAttenuation * mapLabelScaleMultiplier;
  const blendedDesired = Math.max(
    targetBySolidArea * 0.72,
    (targetBySolidArea + targetByTerritorySpan) * 0.52
  );
  const desiredFont = Math.min(
    maxFontGlobal,
    Math.min(
      blendedDesired * (lines.length > 1 ? stripAttenuation * 0.15 + 0.85 : 1),
      Math.max(targetByTerritorySpan * 1.22, thicknessCap)
    )
  );

  const effectiveMaxAllowedH = maxAllowedH * stripAttenuation;
  const heightCap =
    lines.length > 1
      ? Math.min(desiredFont, effectiveMaxAllowedH / (lines.length * 1.12))
      : Math.min(desiredFont, effectiveMaxAllowedH);

  const fontWeight = isPlayer ? '700' : '600';
  let fontSize = heightCap;
  let font = `${fontWeight} ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
  let widest = 0;
  for (const ln of lines) {
    widest = Math.max(widest, measureCachedTextWidth(ctx, font, ln));
  }
  if (widest > maxAllowedW && widest > 0) {
    fontSize = fontSize * (maxAllowedW / widest);
    font = `${fontWeight} ${fontSize.toFixed(1)}px "Cinzel", "Georgia", serif`;
    widest = 0;
    for (const ln of lines) {
      widest = Math.max(widest, measureCachedTextWidth(ctx, font, ln));
    }
  }

  const minReadableFont = isPlayer ? 3.8 : 4.2;
  if (fontSize < minReadableFont || widest > maxAllowedW * 1.02) {
    return null;
  }

  return {
    lines,
    fontSize,
    lineHeight: fontSize * 1.12,
    font,
    maxLineWidth: widest,
  };
}

export function drawNationRealmTypography(params: {
  ctx: CanvasRenderingContext2D;
  typography: NationRealmTypography;
  x: number;
  y: number;
  angleRad: number;
  alpha: number;
  isPlayer: boolean;
  isAtWarWithPlayer: boolean;
}): void {
  const { ctx, typography, x, y, angleRad, alpha, isPlayer } = params;
  const { lines, fontSize, lineHeight, font } = typography;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (angleRad !== 0) {
    ctx.rotate(angleRad);
  }
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.5, Math.min(1.05, fontSize * 0.062));
  ctx.strokeStyle = 'rgba(246, 240, 226, 0.20)';

  // Uniform semi-transparent blackish cartographic ink for ALL countries including player
  ctx.fillStyle = isPlayer
    ? 'rgba(8, 10, 15, 0.78)'
    : 'rgba(10, 12, 18, 0.70)';

  const totalH = (lines.length - 1) * lineHeight;
  for (let i = 0; i < lines.length; i++) {
    const ly = -totalH * 0.5 + i * lineHeight;
    ctx.strokeText(lines[i], 0, ly);
    ctx.fillText(lines[i], 0, ly);
  }
  ctx.restore();
}
