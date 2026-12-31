export type SpatialBattleCueKind = 'CLASH' | 'SIEGE' | 'ARTILLERY';

export interface SpatialAudioResult {
  pan: number; // -0.85..+0.85
  gainScale: number; // 0..1
  audible: boolean;
}

/**
 * Computes stereo pan and zoom/distance gain attenuation for a map battle
 * projected into screen coordinates `(screenX, screenY)`.
 */
export function computeSpatialBattleAudio(params: {
  screenX: number;
  screenY: number;
  viewportWidth: number;
  viewportHeight: number;
  zoomK: number;
  minZoom?: number;
}): SpatialAudioResult {
  const {
    screenX,
    screenY,
    viewportWidth,
    viewportHeight,
    zoomK,
    minZoom = 1.6,
  } = params;

  if (
    !Number.isFinite(screenX) ||
    !Number.isFinite(screenY) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    zoomK < minZoom
  ) {
    return { pan: 0, gainScale: 0, audible: false };
  }

  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const dxNorm = (screenX - cx) / Math.max(1, cx);
  const dyNorm = (screenY - cy) / Math.max(1, cy);
  const radialDist = Math.hypot(dxNorm, dyNorm);

  // Off-screen distant battles remain silent so global wars never turn noisy.
  if (radialDist > 1.25) {
    return { pan: 0, gainScale: 0, audible: false };
  }

  const pan = Number(Math.max(-0.85, Math.min(0.85, dxNorm * 0.85)).toFixed(3));
  const zoomFactor = Math.max(0.28, Math.min(1, (zoomK - minZoom) / 2.2 + 0.35));
  const distFactor = Math.max(0, 1 - radialDist / 1.25);
  const gainScale = Number(Math.max(0, Math.min(0.75, zoomFactor * distFactor * 0.75)).toFixed(3));

  return {
    pan,
    gainScale,
    audible: gainScale >= 0.08,
  };
}
