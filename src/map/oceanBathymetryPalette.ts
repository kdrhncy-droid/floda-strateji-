function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Samples the bathymetric ocean RGB triplet from abyssal deep navy (coastalProximity01 = 0)
 * through mid-ocean slate-blue (0.5) to muted coastal shelf slate-turquoise (1.0).
 * When `isHoi4` is enabled, shifts to a deeper, desaturated strategic-table slate-navy.
 */
export function sampleBathymetricOceanRgb(
  coastalProximity01: number,
  macroFbm = 0.5,
  microFbm = 0.5,
  atmosLight = 0.5,
  isHoi4 = false
): [number, number, number] {
  const t = clamp01(Number.isFinite(coastalProximity01) ? coastalProximity01 : 0);
  const macro = clamp01(Number.isFinite(macroFbm) ? macroFbm : 0.5);
  const micro = clamp01(Number.isFinite(microFbm) ? microFbm : 0.5);
  const light = clamp01(Number.isFinite(atmosLight) ? atmosLight : 0.5);

  // 3-stop bathymetric ramp: abyssal (#0e1a26) -> mid (#1e3242) -> shallow coastal shelf (#34546a)
  let r: number;
  let g: number;
  let b: number;

  if (t <= 0.5) {
    const k = t * 2;
    r = lerp(14, 30, k);
    g = lerp(26, 50, k);
    b = lerp(38, 66, k);
  } else {
    const k = (t - 0.5) * 2;
    r = lerp(30, 52, k);
    g = lerp(50, 84, k);
    b = lerp(66, 106, k);
  }

  // Subtle organic bathymetric relief from macro/micro fbm + latitude lighting
  const relief = (macro - 0.5) * 6 + (micro - 0.5) * 3 + (light - 0.5) * 5;
  r += relief * 0.65;
  g += relief * 0.9;
  b += relief * 1.1;

  if (isHoi4) {
    // Deeper, desaturated HOI4 maritime slate-navy
    r = r * 0.84 - 1;
    g = g * 0.88 - 1;
    b = b * 0.9 - 2;
  }

  return [clampByte(r), clampByte(g), clampByte(b)];
}
