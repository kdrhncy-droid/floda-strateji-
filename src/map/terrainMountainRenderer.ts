import { GeoProjection } from 'd3-geo';
import {
  fbm4,
  getHotAridWeight,
  ridgedFbm,
  sampleMountainElevation,
} from './terrainElevationField';
import {
  getOrBuildWorldLandMaskCanvas,
  maskCanvasToWorldLand,
} from './worldLandMaskCache';

/**
 * Pure deterministic physical atlas biome color sampler (forests, plains, deserts,
 * tundra, alpine granite & snow ridges) with NW directional hillshade.
 */
export function samplePhysicalBiomeRgb(
  lon: number,
  lat: number,
  mtn: number,
  arid: boolean | number,
  elev: number,
  slope: number,
  macroNoise: number
): [number, number, number] {
  const absLat = Math.abs(lat);
  const forestMix = Math.max(0, Math.min(1, (macroNoise - 0.28) * 1.9));
  const aridWeight =
    typeof arid === 'number'
      ? Math.max(0, Math.min(1, arid))
      : arid
      ? 1
      : 0;

  // Base lowland biome color
  let r: number;
  let g: number;
  let b: number;

  if (absLat > 71) {
    // High Arctic / Antarctic ice & frost
    r = 210;
    g = 220;
    b = 226;
  } else if (absLat > 58) {
    // Subarctic taiga & northern tundra transition
    const tundraT = Math.min(1, (absLat - 58) / 13);
    r = 78 * (1 - tundraT) + 142 * tundraT;
    g = 104 * (1 - tundraT) + 152 * tundraT;
    b = 76 * (1 - tundraT) + 144 * tundraT;
  } else if (absLat < 16) {
    // Equatorial / tropical dense canopy & savanna
    r = 52 + (1 - forestMix) * 58;
    g = 94 + (1 - forestMix) * 32;
    b = 56 + (1 - forestMix) * 20;
  } else {
    // Temperate emerald woodlands, river valleys & golden plains
    const steppiness = Math.max(0, Math.min(1, (Math.abs(lon - 58) < 35 && lat > 38 && lat < 54) ? 0.55 : 0));
    const greenR = 72 * forestMix + 124 * (1 - forestMix);
    const greenG = 106 * forestMix + 142 * (1 - forestMix);
    const greenB = 64 * forestMix + 92 * (1 - forestMix);
    r = greenR * (1 - steppiness) + 162 * steppiness;
    g = greenG * (1 - steppiness) + 150 * steppiness;
    b = greenB * (1 - steppiness) + 104 * steppiness;
  }

  if (aridWeight > 0.005 && absLat <= 71) {
    const duneTone = Math.max(-1, Math.min(1, (macroNoise - 0.5) * 2));
    const desertR = 198 + duneTone * 14;
    const desertG = 172 + duneTone * 12;
    const desertB = 126 + duneTone * 9;
    r = r * (1 - aridWeight) + desertR * aridWeight;
    g = g * (1 - aridWeight) + desertG * aridWeight;
    b = b * (1 - aridWeight) + desertB * aridWeight;
  }

  // Blend smooth highland stone & alpine elevation tone (continuous gradient, no harsh blocky snow blobs)
  if (mtn > 0.1) {
    const rockT = Math.min(0.72, (mtn - 0.1) * 0.95);
    const peakMetric = Math.max(mtn, elev * 0.85);
    const highLift = peakMetric > 0.48 ? Math.min(1, (peakMetric - 0.48) * 1.45) : 0;
    const rockR = 128 + highLift * 40;
    const rockG = 122 + highLift * 38;
    const rockB = 112 + highLift * 36;
    r = r * (1 - rockT) + rockR * rockT;
    g = g * (1 - rockT) + rockG * rockT;
    b = b * (1 - rockT) + rockB * rockT;
  }

  // Gentle NW sunlight modulation (main crisp Sobel shading lives in multiplyCanvas/highlightCanvas)
  const lightDelta = Math.max(-0.16, Math.min(0.14, slope * (mtn > 0.12 ? 0.36 : 0.2)));
  const shadeMult = 1 + lightDelta;
  const clamp = (v: number) => Math.max(36, Math.min(234, Math.round(v)));
  return [clamp(r * shadeMult), clamp(g * shadeMult), clamp(b * shadeMult)];
}

export interface BuiltTerrainReliefCanvases {
  key: string;
  biomeCanvas: HTMLCanvasElement;
  multiplyCanvas: HTMLCanvasElement;
  highlightCanvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  landMasked: boolean;
  landMaskCanvas: HTMLCanvasElement | null;
  isHighRes?: boolean;
}

export const PREVIEW_TERRAIN_RELIEF_DIMS = { texW: 640, texH: 320 } as const;
export const HIGH_RES_TERRAIN_RELIEF_DIMS = { texW: 1600, texH: 800 } as const;

interface ReliefBakerJob {
  dimsKey: string;
  texW: number;
  texH: number;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  biomeCanvas: HTMLCanvasElement;
  biomeCtx: CanvasRenderingContext2D;
  multCanvas: HTMLCanvasElement;
  multCtx: CanvasRenderingContext2D;
  hiCanvas: HTMLCanvasElement;
  hiCtx: CanvasRenderingContext2D;
  biomeImg: ImageData;
  multImg: ImageData;
  hiImg: ImageData;
  landMaskCanvas: HTMLCanvasElement | null;
  landAlphaBytes: Uint8ClampedArray | null;
  gridStep: number;
  gridW: number;
  gridH: number;
  gridLon: Float32Array;
  gridLat: Float32Array;
  gridOk: Uint8Array;
  elevGrid: Float32Array;
  mtnGrid: Float32Array;
  macroGrid: Float32Array;
  aridGrid: Float32Array;
  validGrid: Uint8Array;
  projection: GeoProjection;
  paths?: Record<string, Path2D>;
}

function createReliefBakerJob(
  dimsKey: string,
  projection: GeoProjection,
  paths: Record<string, Path2D> | undefined,
  texW: number,
  texH: number
): ReliefBakerJob | null {
  if (typeof document === 'undefined') return null;

  const pLeft = projection([-180, 0]);
  const pRight = projection([180, 0]);
  const pTop = projection([0, 88]);
  const pBot = projection([0, -88]);
  if (!pLeft || !pRight || !pTop || !pBot) return null;

  const minX = Math.min(pLeft[0], pRight[0]) - 8;
  const maxX = Math.max(pLeft[0], pRight[0]) + 8;
  const minY = Math.min(pTop[1], pBot[1]) - 8;
  const maxY = Math.max(pTop[1], pBot[1]) + 8;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);

  const biomeCanvas = document.createElement('canvas');
  biomeCanvas.width = texW;
  biomeCanvas.height = texH;
  const biomeCtx = biomeCanvas.getContext('2d');

  const multCanvas = document.createElement('canvas');
  multCanvas.width = texW;
  multCanvas.height = texH;
  const multCtx = multCanvas.getContext('2d');

  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = texW;
  hiCanvas.height = texH;
  const hiCtx = hiCanvas.getContext('2d');

  if (!biomeCtx || !multCtx || !hiCtx) return null;

  let landMaskCanvas: HTMLCanvasElement | null = null;
  let landAlphaBytes: Uint8ClampedArray | null = null;
  if (paths) {
    landMaskCanvas = getOrBuildWorldLandMaskCanvas({
      dimsKey,
      minX,
      minY,
      spanW,
      spanH,
      paths,
      texW,
      texH,
    });
    const maskCtx = landMaskCanvas?.getContext('2d', { willReadFrequently: true });
    if (maskCtx) {
      landAlphaBytes = maskCtx.getImageData(0, 0, texW, texH).data;
    }
  }

  const gridStep = 4;
  const gridW = Math.floor(texW / gridStep) + 1;
  const gridH = Math.floor(texH / gridStep) + 1;
  const gridLon = new Float32Array(gridW * gridH);
  const gridLat = new Float32Array(gridW * gridH);
  const gridOk = new Uint8Array(gridW * gridH);

  for (let gy = 0; gy < gridH; gy++) {
    const wy = minY + (Math.min(texH, gy * gridStep) / texH) * spanH;
    for (let gx = 0; gx < gridW; gx++) {
      const wx = minX + (Math.min(texW, gx * gridStep) / texW) * spanW;
      const gi = gy * gridW + gx;
      const geo = projection.invert?.([wx, wy]);
      if (
        geo &&
        Number.isFinite(geo[0]) &&
        Number.isFinite(geo[1]) &&
        Math.abs(geo[0]) <= 180.1 &&
        Math.abs(geo[1]) <= 89.5
      ) {
        gridOk[gi] = 1;
        gridLon[gi] = geo[0];
        gridLat[gi] = geo[1];
      }
    }
  }

  const totalPixels = texW * texH;
  return {
    dimsKey,
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
    biomeCanvas,
    biomeCtx,
    multCanvas,
    multCtx,
    hiCanvas,
    hiCtx,
    biomeImg: biomeCtx.createImageData(texW, texH),
    multImg: multCtx.createImageData(texW, texH),
    hiImg: hiCtx.createImageData(texW, texH),
    landMaskCanvas,
    landAlphaBytes,
    gridStep,
    gridW,
    gridH,
    gridLon,
    gridLat,
    gridOk,
    elevGrid: new Float32Array(totalPixels),
    mtnGrid: new Float32Array(totalPixels),
    macroGrid: new Float32Array(totalPixels),
    aridGrid: new Float32Array(totalPixels),
    validGrid: new Uint8Array(totalPixels),
    projection,
    paths,
  };
}

function sampleGridLonLat(
  job: ReliefBakerJob,
  px: number,
  py: number,
  wy: number
): [number, number] | null {
  const { gridW, gridH, gridOk, gridLon, gridLat, texW, minX, spanW, projection } = job;
  const gy = Math.min(gridH - 2, py >> 2);
  const fy = (py - (gy << 2)) * 0.25;
  const gx = Math.min(gridW - 2, px >> 2);
  const fx = (px - (gx << 2)) * 0.25;
  const g00 = gy * gridW + gx;
  const g10 = g00 + 1;
  const g01 = g00 + gridW;
  const g11 = g01 + 1;

  if (gridOk[g00] && gridOk[g10] && gridOk[g01] && gridOk[g11]) {
    const l00 = gridLon[g00];
    const l10 = gridLon[g10];
    const l01 = gridLon[g01];
    const l11 = gridLon[g11];
    if (
      Math.abs(l10 - l00) < 25 &&
      Math.abs(l01 - l00) < 25 &&
      Math.abs(l11 - l00) < 25
    ) {
      const topLon = l00 + (l10 - l00) * fx;
      const botLon = l01 + (l11 - l01) * fx;
      const lon = topLon + (botLon - topLon) * fy;

      const topLat = gridLat[g00] + (gridLat[g10] - gridLat[g00]) * fx;
      const botLat = gridLat[g01] + (gridLat[g11] - gridLat[g01]) * fx;
      const lat = topLat + (botLat - topLat) * fy;
      return [lon, lat];
    }
  }

  const wx = minX + ((px + 0.5) / texW) * spanW;
  const geo = projection.invert?.([wx, wy]);
  if (
    !geo ||
    !Number.isFinite(geo[0]) ||
    !Number.isFinite(geo[1]) ||
    Math.abs(geo[0]) > 180.1 ||
    Math.abs(geo[1]) > 89.5
  ) {
    return null;
  }
  return [geo[0], geo[1]];
}

function runPass1Rows(job: ReliefBakerJob, rowStart: number, rowEnd: number): void {
  const {
    texW,
    texH,
    minY,
    spanH,
    landAlphaBytes,
    elevGrid,
    mtnGrid,
    macroGrid,
    aridGrid,
    validGrid,
  } = job;
  const clampedEnd = Math.min(texH, rowEnd);

  for (let py = rowStart; py < clampedEnd; py++) {
    const rowOff = py * texW;
    const wy = minY + ((py + 0.5) / texH) * spanH;

    for (let px = 0; px < texW; px++) {
      const idx = rowOff + px;
      if (landAlphaBytes && landAlphaBytes[idx * 4 + 3] < 8) {
        continue;
      }

      const coords = sampleGridLonLat(job, px, py, wy);
      if (!coords) continue;
      const lon = coords[0];
      const lat = coords[1];

      validGrid[idx] = 1;
      const mtn = sampleMountainElevation(lon, lat);
      const aridW = getHotAridWeight(lon, lat);
      const nMacro = fbm4(lon * 0.14 + 4.1, lat * 0.18 - 3.6);
      mtnGrid[idx] = mtn;
      macroGrid[idx] = nMacro;
      aridGrid[idx] = aridW;

      if (mtn > 0.03) {
        const warpLon = lon + (fbm4(lon * 0.24 + 3.1, lat * 0.28 - 1.7) - 0.5) * 0.85;
        const warpLat = lat + (fbm4(lon * 0.26 - 5.4, lat * 0.24 + 4.2) - 0.5) * 0.7;
        const ridgePrimary = ridgedFbm(warpLon * 0.48, warpLat * 0.56, 3);
        const ridgeSecondary = ridgedFbm(warpLon * 0.85 + 7.4, warpLat * 0.95 - 3.1, 1);
        const smoothSpine = ridgePrimary * 0.75 + ridgeSecondary * 0.25;
        elevGrid[idx] = mtn * (0.28 + smoothSpine * 1.06);
      } else {
        const nDune = aridW > 0.02
          ? Math.sin(lon * 0.95 + lat * 0.65 + nMacro * 4.2) * 0.032 * aridW
          : 0;
        elevGrid[idx] = nMacro * 0.11 + nDune;
      }
    }
  }
}

function runPass2Rows(job: ReliefBakerJob, rowStart: number, rowEnd: number): void {
  const {
    texW,
    texH,
    minY,
    spanH,
    elevGrid,
    mtnGrid,
    macroGrid,
    aridGrid,
    validGrid,
  } = job;
  const bData = job.biomeImg.data;
  const mData = job.multImg.data;
  const hData = job.hiImg.data;
  const clampedEnd = Math.min(texH, rowEnd);

  for (let py = rowStart; py < clampedEnd; py++) {
    const y0 = Math.max(0, py - 1) * texW;
    const y1 = py * texW;
    const y2 = Math.min(texH - 1, py + 1) * texW;
    const wy = minY + ((py + 0.5) / texH) * spanH;

    for (let px = 0; px < texW; px++) {
      const idx = y1 + px;
      if (!validGrid[idx]) continue;

      const x0 = Math.max(0, px - 1);
      const x2 = Math.min(texW - 1, px + 1);

      const eTL = elevGrid[y0 + x0];
      const eTC = elevGrid[y0 + px];
      const eTR = elevGrid[y0 + x2];
      const eML = elevGrid[y1 + x0];
      const eMR = elevGrid[y1 + x2];
      const eBL = elevGrid[y2 + x0];
      const eBC = elevGrid[y2 + px];
      const eBR = elevGrid[y2 + x2];

      const dX = (eTR + 2 * eMR + eBR - (eTL + 2 * eML + eBL)) * 0.25;
      const dY = (eBL + 2 * eBC + eBR - (eTL + 2 * eTC + eTR)) * 0.25;

      const mtn = mtnGrid[idx];
      const aridW = aridGrid[idx];
      const elev = elevGrid[idx];

      const slope = dX * 6.2 + dY * 6.6;
      const p4 = idx * 4;

      const coords = sampleGridLonLat(job, px, py, wy);
      const lon = coords ? coords[0] : 0;
      const lat = coords ? coords[1] : 0;

      const [br, bg, bb] = samplePhysicalBiomeRgb(
        lon,
        lat,
        mtn,
        aridW,
        elev,
        slope,
        macroGrid[idx]
      );
      bData[p4] = br;
      bData[p4 + 1] = bg;
      bData[p4 + 2] = bb;
      bData[p4 + 3] = 255;

      const ridgeShadowBoost = mtn > 0.08 ? 0.82 + mtn * 1.15 : 0.26;
      const rawShadow =
        slope < -0.006 ? Math.min(0.42, (-slope - 0.006) * ridgeShadowBoost) : 0;

      const valleyShade =
        mtn > 0.2 && elev < mtn * 0.64
          ? Math.min(0.1, (mtn * 0.64 - elev) * 0.2)
          : 0;
      const totalShadow = Math.min(0.45, rawShadow + valleyShade);

      const warmBaseR = 255;
      const warmBaseG = 254 - aridW * 2;
      const warmBaseB = 251 - aridW * 6;

      mData[p4] = Math.max(138, Math.round(warmBaseR * (1 - totalShadow)));
      mData[p4 + 1] = Math.max(134, Math.round(warmBaseG * (1 - totalShadow * 1.02)));
      mData[p4 + 2] = Math.max(128, Math.round(warmBaseB * (1 - totalShadow * 1.05)));
      mData[p4 + 3] = 255;

      if (slope > 0.012 && (mtn > 0.1 || aridW > 0.35)) {
        const hiStrength = Math.min(1, (slope - 0.012) * (2.1 + mtn * 1.6));
        hData[p4] = 255;
        hData[p4 + 1] = 252;
        hData[p4 + 2] = 244;
        hData[p4 + 3] = Math.min(
          118,
          Math.round(hiStrength * (mtn > 0.22 ? 104 : Math.round(38 * aridW)))
        );
      }
    }
  }
}

function finalizeReliefBakerJob(
  job: ReliefBakerJob,
  isHighRes: boolean
): BuiltTerrainReliefCanvases {
  const {
    dimsKey,
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
    biomeCanvas,
    biomeCtx,
    multCanvas,
    multCtx,
    hiCanvas,
    hiCtx,
    biomeImg,
    multImg,
    hiImg,
    paths,
  } = job;
  let landMaskCanvas = job.landMaskCanvas;

  biomeCtx.putImageData(biomeImg, 0, 0);
  multCtx.putImageData(multImg, 0, 0);
  hiCtx.putImageData(hiImg, 0, 0);

  if (paths && !landMaskCanvas) {
    landMaskCanvas = maskCanvasToWorldLand({
      targets: [biomeCtx, multCtx, hiCtx],
      dimsKey,
      minX,
      minY,
      spanW,
      spanH,
      paths,
      texW,
      texH,
    });
  } else if (paths && landMaskCanvas) {
    for (const targetCtx of [biomeCtx, multCtx, hiCtx]) {
      targetCtx.save();
      targetCtx.globalCompositeOperation = 'destination-in';
      targetCtx.drawImage(landMaskCanvas, 0, 0, texW, texH);
      targetCtx.restore();
    }
  }

  return {
    key: dimsKey,
    biomeCanvas,
    multiplyCanvas: multCanvas,
    highlightCanvas: hiCanvas,
    minX,
    minY,
    spanW,
    spanH,
    landMasked: Boolean(landMaskCanvas),
    landMaskCanvas,
    isHighRes,
  };
}

/**
 * Bakes geological ridged-multifractal alpine relief + physical biome canvases synchronously.
 * Defaults to a fast 640x320 preview (<18ms) so first-paint never blocks the main thread;
 * high-resolution 1600x800 upgrade runs incrementally via `buildHighResTerrainReliefAsync`.
 */
export function buildHighResTerrainRelief(
  dimsKey: string,
  projection: GeoProjection,
  paths?: Record<string, Path2D>,
  resolution: { texW: number; texH: number } = PREVIEW_TERRAIN_RELIEF_DIMS
): BuiltTerrainReliefCanvases | null {
  const job = createReliefBakerJob(
    dimsKey,
    projection,
    paths,
    resolution.texW,
    resolution.texH
  );
  if (!job) return null;
  runPass1Rows(job, 0, job.texH);
  runPass2Rows(job, 0, job.texH);
  return finalizeReliefBakerJob(
    job,
    resolution.texW >= HIGH_RES_TERRAIN_RELIEF_DIMS.texW
  );
}

/**
 * Incrementally bakes crisp 1600x800 high-resolution relief in short <=7ms idle slices
 * so zooming, panning, and 5x simulation stay smooth with zero multi-second stalls.
 */
export function buildHighResTerrainReliefAsync(params: {
  dimsKey: string;
  projection: GeoProjection;
  paths?: Record<string, Path2D>;
  isCancelled: () => boolean;
  onComplete: (built: BuiltTerrainReliefCanvases) => void;
}): void {
  const { dimsKey, projection, paths, isCancelled, onComplete } = params;
  const schedule = (fn: () => void) => {
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => fn(), { timeout: 500 });
    } else {
      setTimeout(fn, 24);
    }
  };

  schedule(() => {
    if (isCancelled()) return;
    const job = createReliefBakerJob(
      dimsKey,
      projection,
      paths,
      HIGH_RES_TERRAIN_RELIEF_DIMS.texW,
      HIGH_RES_TERRAIN_RELIEF_DIMS.texH
    );
    if (!job) return;

    let phase: 1 | 2 = 1;
    let nextRow = 0;

    const stepSlice = () => {
      if (isCancelled()) return;
      const sliceStart = performance.now();
      const budgetMs = 3.5;

      if (phase === 1) {
        while (nextRow < job.texH) {
          const batchEnd = Math.min(job.texH, nextRow + 4);
          runPass1Rows(job, nextRow, batchEnd);
          nextRow = batchEnd;
          if (performance.now() - sliceStart >= budgetMs) break;
        }
        if (nextRow >= job.texH) {
          phase = 2;
          nextRow = 0;
        }
        schedule(stepSlice);
        return;
      }

      while (nextRow < job.texH) {
        const batchEnd = Math.min(job.texH, nextRow + 6);
        runPass2Rows(job, nextRow, batchEnd);
        nextRow = batchEnd;
        if (performance.now() - sliceStart >= budgetMs) break;
      }

      if (nextRow < job.texH) {
        schedule(stepSlice);
        return;
      }

      if (isCancelled()) return;
      const built = finalizeReliefBakerJob(job, true);
      if (!isCancelled()) {
        onComplete(built);
      }
    };

    schedule(stepSlice);
  });
}
