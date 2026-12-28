export interface OceanSunGlintSpec {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  peakAlpha: number;
  streakAlpha: number;
}

/**
 * Pure sun-glint geometry & intensity calculation for open ocean sheen.
 * Subtle warm-pearl reflection anchored in the upper-left sunlit quadrant of the viewport,
 * scaling cleanly across macro & tactical zoom levels without washing out bathymetry.
 */
export function computeOceanSunGlintSpec(params: {
  visibleWorldRect: { x: number; y: number; w: number; h: number };
  zoomK: number;
  month: number;
}): OceanSunGlintSpec {
  const { visibleWorldRect: r, zoomK, month } = params;
  const safeK = Math.max(0.5, Number.isFinite(zoomK) ? zoomK : 1);
  // Subtle seasonal warmth shift (brighter in summer months 5..8, softer in deep winter)
  const seasonalBoost = month >= 5 && month <= 8 ? 1.15 : month === 12 || month <= 2 ? 0.86 : 1.0;
  const zoomFactor = safeK <= 2.5 ? 1.0 : Math.max(0.62, 1.0 - (safeK - 2.5) * 0.05);
  return {
    centerX: r.x + r.w * 0.34,
    centerY: r.y + r.h * 0.28,
    radiusX: Math.max(1, r.w * 0.46),
    radiusY: Math.max(1, r.h * 0.38),
    peakAlpha: Number(Math.min(0.22, 0.145 * seasonalBoost * zoomFactor).toFixed(3)),
    streakAlpha: Number(Math.min(0.14, 0.075 * seasonalBoost * zoomFactor).toFixed(3)),
  };
}

/**
 * Draws an optional warm atmospheric sun-glint reflection & subtle specular wave ribbons
 * across open ocean water strictly beneath land polygons.
 */
export function renderOceanSunGlint(params: {
  ctx: CanvasRenderingContext2D;
  visibleWorldRect: { x: number; y: number; w: number; h: number };
  zoomK: number;
  month: number;
}): void {
  const { ctx, visibleWorldRect, zoomK, month } = params;
  if (visibleWorldRect.w <= 1 || visibleWorldRect.h <= 1) return;

  const spec = computeOceanSunGlintSpec({ visibleWorldRect, zoomK, month });
  if (spec.peakAlpha <= 0.005) return;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Soft elliptical sunlit atmosphere glow on open sea water
  ctx.save();
  ctx.translate(spec.centerX, spec.centerY);
  ctx.scale(1, spec.radiusY / spec.radiusX);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, spec.radiusX);
  grad.addColorStop(0, `rgba(255, 244, 214, ${spec.peakAlpha})`);
  grad.addColorStop(0.36, `rgba(186, 224, 245, ${(spec.peakAlpha * 0.56).toFixed(3)})`);
  grad.addColorStop(0.75, `rgba(120, 178, 212, ${(spec.peakAlpha * 0.18).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(120, 178, 212, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, spec.radiusX, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Delicate diagonal specular wave-glint ribbons on mid/close zoom
  if (zoomK >= 1.6 && spec.streakAlpha > 0.01) {
    const invK = 1 / Math.max(0.5, zoomK);
    ctx.strokeStyle = `rgba(248, 244, 226, ${spec.streakAlpha})`;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1 * invK;
    const stepX = Math.max(12 * invK, visibleWorldRect.w / 14);
    const stepY = Math.max(10 * invK, visibleWorldRect.h / 10);
    ctx.beginPath();
    for (let row = 0; row < 7; row++) {
      const sy = spec.centerY - spec.radiusY * 0.55 + row * stepY * 0.72;
      for (let col = 0; col < 6; col++) {
        const sx =
          spec.centerX -
          spec.radiusX * 0.55 +
          col * stepX * 0.85 +
          (row % 2) * stepX * 0.42;
        const dx = (sx - spec.centerX) / spec.radiusX;
        const dy = (sy - spec.centerY) / spec.radiusY;
        if (dx * dx + dy * dy > 0.72) continue;
        const segLen = (11 + ((row * 7 + col * 13) % 9)) * invK;
        ctx.moveTo(sx - segLen * 0.5, sy);
        ctx.lineTo(sx + segLen * 0.5, sy - segLen * 0.08);
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}
