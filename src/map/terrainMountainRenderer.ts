import { GeoProjection } from 'd3-geo';
import {
  fbm4,
  isHotAridZone,
  ridgedFbm,
  sampleMountainElevation,
} from './terrainElevationField';
import {
  getOrBuildWorldLandMaskCanvas,
  maskCanvasToWorldLand,
} from './worldLandMaskCache';

export interface BuiltTerrainReliefCanvases {
  key: string;
  multiplyCanvas: HTMLCanvasElement;
  highlightCanvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  landMasked: boolean;
  landMaskCanvas: HTMLCanvasElement | null;
}

/**
 * Bakes silky-smooth 2400x1200 geological ridged-multifractal alpine relief canvases
 * using domain-warped anti-aliased mountain spines and a 3x3 Sobel gradient filter,
 * giving AoH3-style sculpted mountain ranges with zero pixel speckles or cone stamps.
 */
export function buildHighResTerrainRelief(
  dimsKey: string,
  projection: GeoProjection,
  paths?: Record<string, Path2D>
): BuiltTerrainReliefCanvases | null {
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

  const texW = 2400;
  const texH = 1200;

  const multCanvas = document.createElement('canvas');
  multCanvas.width = texW;
  multCanvas.height = texH;
  const multCtx = multCanvas.getContext('2d');

  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = texW;
  hiCanvas.height = texH;
  const hiCtx = hiCanvas.getContext('2d');

  if (!multCtx || !hiCtx) return null;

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

  // Coarse 600x300 inverse LUT avoids 2.88M iterative projection inversions
  const gridStep = 4;
  const gridW = texW / gridStep + 1;
  const gridH = texH / gridStep + 1;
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

  const multImg = multCtx.createImageData(texW, texH);
  const hiImg = hiCtx.createImageData(texW, texH);
  const mData = multImg.data;
  const hData = hiImg.data;

  const elevGrid = new Float32Array(texW * texH);
  const mtnGrid = new Float32Array(texW * texH);
  const aridGrid = new Uint8Array(texW * texH);
  const validGrid = new Uint8Array(texW * texH);

  for (let py = 0; py < texH; py++) {
    const gy = Math.min(gridH - 2, py >> 2);
    const fy = (py - (gy << 2)) * 0.25;
    const rowOff = py * texW;
    const wy = minY + ((py + 0.5) / texH) * spanH;

    for (let px = 0; px < texW; px++) {
      const idx = rowOff + px;
      if (landAlphaBytes && landAlphaBytes[idx * 4 + 3] < 8) {
        continue;
      }

      const gx = Math.min(gridW - 2, px >> 2);
      const fx = (px - (gx << 2)) * 0.25;
      const g00 = gy * gridW + gx;
      const g10 = g00 + 1;
      const g01 = g00 + gridW;
      const g11 = g01 + 1;

      let lon = 0;
      let lat = 0;
      let hasCoords = false;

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
          lon = topLon + (botLon - topLon) * fy;

          const topLat = gridLat[g00] + (gridLat[g10] - gridLat[g00]) * fx;
          const botLat = gridLat[g01] + (gridLat[g11] - gridLat[g01]) * fx;
          lat = topLat + (botLat - topLat) * fy;
          hasCoords = true;
        }
      }

      if (!hasCoords) {
        const wx = minX + ((px + 0.5) / texW) * spanW;
        const geo = projection.invert?.([wx, wy]);
        if (
          !geo ||
          !Number.isFinite(geo[0]) ||
          !Number.isFinite(geo[1]) ||
          Math.abs(geo[0]) > 180.1 ||
          Math.abs(geo[1]) > 89.5
        ) {
          continue;
        }
        lon = geo[0];
        lat = geo[1];
      }

      validGrid[idx] = 1;
      const mtn = sampleMountainElevation(lon, lat);
      const arid = isHotAridZone(lon, lat);
      mtnGrid[idx] = mtn;
      aridGrid[idx] = arid ? 1 : 0;

      if (mtn > 0.03) {
        // Nyquist-safe continuous braided ridges matched smoothly to 2400x1200 relief
        const warpLon = lon + (fbm4(lon * 0.24 + 3.1, lat * 0.28 - 1.7) - 0.5) * 0.85;
        const warpLat = lat + (fbm4(lon * 0.26 - 5.4, lat * 0.24 + 4.2) - 0.5) * 0.7;
        const ridgePrimary = ridgedFbm(warpLon * 0.48, warpLat * 0.56, 3);
        const ridgeSecondary = ridgedFbm(warpLon * 0.85 + 7.4, warpLat * 0.95 - 3.1, 1);
        const smoothSpine = ridgePrimary * 0.75 + ridgeSecondary * 0.25;
        elevGrid[idx] = mtn * (0.28 + smoothSpine * 1.06);
      } else {
        // Smooth rolling lowlands without noisy speckles so country colors stay crisp
        const nMacro = fbm4(lon * 0.14 + 4.1, lat * 0.18 - 3.6);
        const nDune = arid
          ? Math.sin(lon * 0.95 + lat * 0.65 + nMacro * 4.2) * 0.032
          : 0;
        elevGrid[idx] = nMacro * 0.11 + nDune;
      }
    }
  }

  // Pass 2: 3x3 Sobel slope shading for silky-smooth, sculpted cartographic relief
  for (let py = 0; py < texH; py++) {
    const y0 = Math.max(0, py - 1) * texW;
    const y1 = py * texW;
    const y2 = Math.min(texH - 1, py + 1) * texW;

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
      const arid = aridGrid[idx] === 1;
      const elev = elevGrid[idx];

      const slope = dX * 6.2 + dY * 6.6;
      const p4 = idx * 4;

      const ridgeShadowBoost = mtn > 0.08 ? 1.08 + mtn * 1.85 : 0.32;
      const rawShadow =
        slope < -0.005 ? Math.min(0.52, (-slope - 0.005) * ridgeShadowBoost) : 0;

      // Soft ambient crease along mountain foothills
      const valleyShade =
        mtn > 0.2 && elev < mtn * 0.64
          ? Math.min(0.13, (mtn * 0.64 - elev) * 0.26)
          : 0;
      const totalShadow = Math.min(0.55, rawShadow + valleyShade);

      const warmBaseR = 255;
      const warmBaseG = arid ? 252 : 254;
      const warmBaseB = arid ? 245 : 251;

      mData[p4] = Math.max(116, Math.round(warmBaseR * (1 - totalShadow)));
      mData[p4 + 1] = Math.max(112, Math.round(warmBaseG * (1 - totalShadow * 1.03)));
      mData[p4 + 2] = Math.max(106, Math.round(warmBaseB * (1 - totalShadow * 1.07)));
      mData[p4 + 3] = 255;

      if (slope > 0.008 && (mtn > 0.08 || arid)) {
        const hiStrength = Math.min(1, (slope - 0.008) * (3.1 + mtn * 2.8));
        hData[p4] = 255;
        hData[p4 + 1] = 254;
        hData[p4 + 2] = 250;
        hData[p4 + 3] = Math.min(
          184,
          Math.round(hiStrength * (mtn > 0.2 ? 168 : 56))
        );
      }
    }
  }

  multCtx.putImageData(multImg, 0, 0);
  hiCtx.putImageData(hiImg, 0, 0);

  if (paths && !landMaskCanvas) {
    landMaskCanvas = maskCanvasToWorldLand({
      targets: [multCtx, hiCtx],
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
    for (const targetCtx of [multCtx, hiCtx]) {
      targetCtx.save();
      targetCtx.globalCompositeOperation = 'destination-in';
      targetCtx.drawImage(landMaskCanvas, 0, 0, texW, texH);
      targetCtx.restore();
    }
  }

  return {
    key: dimsKey,
    multiplyCanvas: multCanvas,
    highlightCanvas: hiCanvas,
    minX,
    minY,
    spanW,
    spanH,
    landMasked: Boolean(landMaskCanvas),
    landMaskCanvas,
  };
}
