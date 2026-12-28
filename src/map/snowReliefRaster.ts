import {
  fbm4,
  isHotAridZone,
  ProjectionInverseLut,
  resolveGeoWithLut,
  ridgedFbm,
  sampleMountainElevation,
} from './terrainElevationField';

export const SNOW_BLANKET_MAX_ALPHA = 0.72;
export const SNOW_CREVICE_MAX_ALPHA = 0.48;
export const SNOW_EDGE_LOW = 0.12;
export const SNOW_EDGE_HIGH = 0.68;

export interface BakeSnowReliefParams {
  texW: number;
  texH: number;
  month: number;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  lut: ProjectionInverseLut;
  invert?: ((point: [number, number]) => [number, number] | null) | undefined;
  /** Optional single-channel alpha mask (`0..255`, length = texW * texH); values < 12 skip pixel compute immediately. */
  landAlphaMask?: Uint8Array | null;
}

/**
 * Headless-safe pure snow relief rasterizer used both on the main thread (quick preview)
 * and inside `terrainWorker.ts` (full 2048x1024 off-thread bake). Skips ~70% ocean pixels
 * in O(1) when `landAlphaMask` is provided.
 */
export function bakeSnowReliefImageBytes(
  params: BakeSnowReliefParams
): Uint8ClampedArray {
  const {
    texW,
    texH,
    month,
    minX,
    minY,
    spanW,
    spanH,
    lut,
    invert,
    landAlphaMask,
  } = params;

  const totalPx = texW * texH;
  const data = new Uint8ClampedArray(totalPx * 4);
  const snowField = new Float32Array(totalPx);
  const ridgeField = new Float32Array(totalPx);
  const grainField = new Float32Array(totalPx);
  const hasMask =
    landAlphaMask !== undefined &&
    landAlphaMask !== null &&
    landAlphaMask.length === totalPx;

  for (let py = 0; py < texH; py++) {
    const row = py * texW;
    for (let px = 0; px < texW; px++) {
      const idx = row + px;
      if (hasMask && landAlphaMask![idx] < 12) continue;

      const geo = resolveGeoWithLut(
        px,
        py,
        texW,
        texH,
        minX,
        minY,
        spanW,
        spanH,
        lut,
        invert
      );
      if (!geo) continue;
      const lon = geo[0];
      const lat = geo[1];
      if (isHotAridZone(lon, lat)) continue;

      const absLat = Math.abs(lat);
      const isNorth = lat >= 0;
      const isPeak = isNorth
        ? month === 11 || month === 0 || month === 1
        : month === 5 || month === 6 || month === 7;
      const isShoulder = isNorth
        ? month === 2 || month === 10
        : month === 4 || month === 8;
      const isPermanentGlacier = absLat >= 71.5;

      if (!isPeak && !isShoulder && !isPermanentGlacier) continue;

      const mtn = sampleMountainElevation(lon, lat);
      if (absLat < 30.5 && mtn < 0.42) continue;

      const nMacro = fbm4(lon * 0.20 + 11.3, lat * 0.26 - 4.7);
      const nMicro = fbm4(lon * 0.62 - 3.1, lat * 0.74 + 9.4);
      grainField[idx] = fbm4(lon * 1.25 + 7.1, lat * 1.38 - 2.3);

      let cragRidge = 0;
      if (mtn > 0.18) {
        const wLon =
          lon + (fbm4(lon * 0.26 + 3.1, lat * 0.30 - 1.7) - 0.5) * 0.72;
        const wLat =
          lat + (fbm4(lon * 0.28 - 5.4, lat * 0.26 + 4.2) - 0.5) * 0.60;
        const r1 = ridgedFbm(wLon * 0.54, wLat * 0.62, 3);
        const r2 = ridgedFbm(wLon * 0.96 + 7.4, wLat * 1.06 - 3.1, 1);
        cragRidge = mtn * (0.20 + (r1 * 0.72 + r2 * 0.28) * 1.18);
      }
      ridgeField[idx] = cragRidge;

      // Gulf Stream / maritime warmth keeps Western & Mediterranean Europe greener in winter
      const maritimeShift =
        isNorth && lon > -14 && lon < 28 ? Math.max(0, (26 - lon) * 0.46) : 0;
      let latCover = 0;
      if (isPeak) {
        const startLat = 48.0 + maritimeShift - nMacro * 4.2;
        if (absLat > startLat) latCover = Math.min(1, (absLat - startLat) / 10.5);
      } else if (isShoulder) {
        const startLat = 55.0 + maritimeShift * 0.7 - nMacro * 3.2;
        if (absLat > startLat) {
          latCover = Math.min(0.78, ((absLat - startLat) / 12.0) * 0.78);
        }
      } else if (isPermanentGlacier) {
        latCover = Math.min(0.90, (absLat - 70) / 10);
      }

      const isWarmMedOrSahara = lat >= 22 && lat <= 37.5 && lon >= -12 && lon <= 25;
      const mtnFloor = absLat < 37.0 ? 0.54 : 0.40;
      const mtnSeason = isPeak ? 1.18 : isShoulder ? 0.68 : 0.32;
      const mtnSnow =
        !isWarmMedOrSahara && absLat >= 31.0
          ? Math.max(0, (cragRidge - mtnFloor) * 2.15 * mtnSeason)
          : 0;

      // Painterly drift breakup along snowpack margins so valleys reveal nation color cleanly
      const combined = Math.max(latCover * (0.82 + nMicro * 0.28), mtnSnow * (0.86 + nMicro * 0.22));
      snowField[idx] =
        combined <= 0.13 ? 0 : Math.min(1, (combined - 0.13) / 0.54);
    }
  }

  for (let py = 0; py < texH; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(texH - 1, py + 1);
    const row = py * texW;
    for (let px = 0; px < texW; px++) {
      const idx = row + px;
      const s = snowField[idx];
      if (s <= 0.02) continue;

      const pxLt = Math.max(0, px - 1);
      const pxRt = Math.min(texW - 1, px + 1);
      const rHere = ridgeField[idx];
      const dX = ridgeField[row + pxRt] - ridgeField[row + pxLt];
      const dY = ridgeField[pyDn * texW + px] - ridgeField[pyUp * texW + px];
      const slopeShade = -(dX * 2.9 + dY * 3.2);

      const p4 = idx * 4;
      const rawCrisp = Math.min(
        1,
        Math.max(0, (s - SNOW_EDGE_LOW) / (SNOW_EDGE_HIGH - SNOW_EDGE_LOW))
      );
      // Hermite smoothstep feathering eliminates harsh blocky snow margins
      const crisp = rawCrisp * rawCrisp * (3 - 2 * rawCrisp);
      const grainNorm = Math.max(0, Math.min(1, grainField[idx] * 0.5 + 0.5));
      const grainMul = 0.86 + grainNorm * 0.18;

      if (rHere > 0.26 && slopeShade < -0.055) {
        const rockWeight = Math.min(0.55, (-slopeShade - 0.04) * 2.1);
        const snowAlpha = Math.min(
          SNOW_CREVICE_MAX_ALPHA,
          crisp * SNOW_CREVICE_MAX_ALPHA * grainMul
        );
        data[p4] = Math.round(234 * (1 - rockWeight) + 84 * rockWeight);
        data[p4 + 1] = Math.round(241 * (1 - rockWeight) + 98 * rockWeight);
        data[p4 + 2] = Math.round(250 * (1 - rockWeight) + 118 * rockWeight);
        data[p4 + 3] = Math.round(snowAlpha * 255);
      } else {
        const crestBoost = rHere > 0.26 ? Math.min(0.07, (rHere - 0.26) * 0.16) : 0;
        const alpha = Math.min(
          0.76,
          crisp * SNOW_BLANKET_MAX_ALPHA * grainMul + crestBoost * crisp
        );
        data[p4] = Math.min(255, Math.round(236 + grainNorm * 13));
        data[p4 + 1] = Math.min(255, Math.round(242 + grainNorm * 10));
        data[p4 + 2] = Math.min(255, Math.round(250 + grainNorm * 5));
        data[p4 + 3] = Math.round(alpha * 255);
      }
    }
  }

  return data;
}
