import {
  fbm4,
  isHotAridZone,
  ProjectionInverseLut,
  resolveGeoWithLut,
  ridgedFbm,
  sampleMountainElevation,
} from './terrainElevationField';

export const SNOW_BLANKET_MAX_ALPHA = 0.84;
export const SNOW_CREVICE_MAX_ALPHA = 0.56;
export const SNOW_EDGE_LOW = 0.14;
export const SNOW_EDGE_HIGH = 0.66;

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
      const isPermanentGlacier = absLat >= 70;

      if (!isPeak && !isShoulder && !isPermanentGlacier) continue;

      const mtn = sampleMountainElevation(lon, lat);
      if (absLat < 26.5 && mtn < 0.35) continue;

      const nMacro = fbm4(lon * 0.16 + 11.3, lat * 0.22 - 4.7);
      const nMicro = fbm4(lon * 0.42 - 3.1, lat * 0.52 + 9.4);
      grainField[idx] = fbm4(lon * 0.55 + 7.1, lat * 0.64 - 2.3);

      let cragRidge = 0;
      if (mtn > 0.16) {
        const wLon =
          lon + (fbm4(lon * 0.24 + 3.1, lat * 0.28 - 1.7) - 0.5) * 0.85;
        const wLat =
          lat + (fbm4(lon * 0.26 - 5.4, lat * 0.24 + 4.2) - 0.5) * 0.7;
        const r1 = ridgedFbm(wLon * 0.48, wLat * 0.56, 3);
        const r2 = ridgedFbm(wLon * 0.85 + 7.4, wLat * 0.95 - 3.1, 1);
        cragRidge = mtn * (0.18 + (r1 * 0.75 + r2 * 0.25) * 1.14);
      }
      ridgeField[idx] = cragRidge;

      const maritimeShift =
        isNorth && lon > -14 && lon < 26 ? Math.max(0, (24 - lon) * 0.44) : 0;
      let latCover = 0;
      if (isPeak) {
        const startLat = 47.0 + maritimeShift - nMacro * 4.8;
        if (absLat > startLat) latCover = Math.min(1, (absLat - startLat) / 10.5);
      } else if (isShoulder) {
        const startLat = 54.0 + maritimeShift * 0.7 - nMacro * 4.0;
        if (absLat > startLat) {
          latCover = Math.min(0.84, ((absLat - startLat) / 12.5) * 0.84);
        }
      } else if (isPermanentGlacier) {
        latCover = Math.min(0.92, (absLat - 68) / 11);
      }

      const isNorthAfrica = lat >= 25 && lat <= 36.8 && lon >= -12 && lon <= 16;
      const mtnFloor = absLat < 35.5 ? 0.56 : 0.44;
      const mtnSeason = isPeak ? 1.15 : isShoulder ? 0.68 : 0.34;
      const mtnSnow =
        !isNorthAfrica && absLat >= 27.5
          ? Math.max(0, (cragRidge - mtnFloor) * 2.15 * mtnSeason)
          : 0;

      const combined = Math.max(latCover * (0.86 + nMicro * 0.2), mtnSnow);
      snowField[idx] =
        combined <= 0.12 ? 0 : Math.min(1, (combined - 0.12) / 0.56);
    }
  }

  for (let py = 0; py < texH; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(texH - 1, py + 1);
    const row = py * texW;
    for (let px = 0; px < texW; px++) {
      const idx = row + px;
      const s = snowField[idx];
      if (s <= 0.015) continue;

      const pxLt = Math.max(0, px - 1);
      const pxRt = Math.min(texW - 1, px + 1);
      const rHere = ridgeField[idx];
      const dX = ridgeField[row + pxRt] - ridgeField[row + pxLt];
      const dY = ridgeField[pyDn * texW + px] - ridgeField[pyUp * texW + px];
      const slopeShade = -(dX * 2.8 + dY * 3.1);

      const p4 = idx * 4;
      const crisp = Math.min(
        1,
        Math.max(0, (s - SNOW_EDGE_LOW) / (SNOW_EDGE_HIGH - SNOW_EDGE_LOW))
      );
      const grainNorm = Math.max(0, Math.min(1, grainField[idx] * 0.5 + 0.5));
      const grainMul = 0.88 + grainNorm * 0.2;

      if (rHere > 0.26 && slopeShade < -0.06) {
        const rockWeight = Math.min(0.55, (-slopeShade - 0.045) * 2.1);
        const snowAlpha = Math.min(
          SNOW_CREVICE_MAX_ALPHA,
          crisp * SNOW_CREVICE_MAX_ALPHA * grainMul
        );
        data[p4] = Math.round(244 * (1 - rockWeight) + 92 * rockWeight);
        data[p4 + 1] = Math.round(248 * (1 - rockWeight) + 106 * rockWeight);
        data[p4 + 2] = Math.round(252 * (1 - rockWeight) + 124 * rockWeight);
        data[p4 + 3] = Math.round(snowAlpha * 255);
      } else {
        const crestBoost = rHere > 0.26 ? Math.min(0.12, (rHere - 0.26) * 0.22) : 0;
        const alpha = Math.min(
          0.9,
          crisp * SNOW_BLANKET_MAX_ALPHA * grainMul + crestBoost * crisp
        );
        data[p4] = 255;
        data[p4 + 1] = Math.min(255, Math.round(252 + grainNorm * 3));
        data[p4 + 2] = Math.min(255, Math.round(250 + grainNorm * 5));
        data[p4 + 3] = Math.round(alpha * 255);
      }
    }
  }

  return data;
}
