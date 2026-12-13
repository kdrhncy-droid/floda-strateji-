/**
 * Shared Canvas2D helpers for nation-colored movement vectors and crisp destination arrowheads (——>).
 * Kept dependency-free inside `src/map/` so land and naval renderers share identical geometry.
 */

export function shadeMapHexColor(hex: string, factor: number): string {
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
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((num >> 16) & 255) * factor);
  const g = clamp(((num >> 8) & 255) * factor);
  const b = clamp((num & 255) * factor);
  return `rgb(${r}, ${g}, ${b})`;
}

export function computeArrowheadNeck(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  headLen: number
): { neckX: number; neckY: number; clampedHead: number; angle: number } | null {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) return null;
  const clampedHead = Math.min(headLen, dist * 0.62);
  const notch = clampedHead * 0.68;
  return {
    neckX: toX - (dx / dist) * notch,
    neckY: toY - (dy / dist) * notch,
    clampedHead,
    angle: Math.atan2(dy, dx),
  };
}

export function drawDestinationArrowhead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  headLen: number,
  fillColor: string,
  outlineWidth: number
): void {
  const geom = computeArrowheadNeck(fromX, fromY, toX, toY, headLen);
  if (!geom) return;
  const { neckX, neckY, clampedHead, angle } = geom;
  const wingSpread = Math.PI / 5.6;
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - clampedHead * Math.cos(angle - wingSpread),
    toY - clampedHead * Math.sin(angle - wingSpread)
  );
  ctx.lineTo(neckX, neckY);
  ctx.lineTo(
    toX - clampedHead * Math.cos(angle + wingSpread),
    toY - clampedHead * Math.sin(angle + wingSpread)
  );
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = outlineWidth;
  ctx.strokeStyle = 'rgba(5, 10, 18, 0.92)';
  ctx.stroke();
}
