/**
 * Shared leaf module for cached world-land raster masks, coastal distance fields,
 * and close-zoom coastal elevation drop-shadows.
 * Kept dependency-free so ocean, terrain, and snow renderers share it without circular imports.
 */

const MAX_LAND_MASK_ENTRIES = 4;
const worldLandMaskCache = new Map<string, HTMLCanvasElement>();

/**
 * Seals 1px anti-aliased sub-pixel seams between adjacent filled land polygons while
 * keeping true ocean coastlines untouched. Eliminates faint internal province grids
 * showing through continuous snow and topographic relief overlays at macro zoom.
 */
export function healInteriorLandMaskSeams(
  data: Uint8ClampedArray,
  width: number,
  height: number
): void {
  if (width < 3 || height < 3) return;
  const origAlpha = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    origAlpha[i] = data[i * 4 + 3];
  }
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const a = origAlpha[idx];
      if (a >= 250 || a < 12) continue;
      const l = origAlpha[idx - 1];
      const r = origAlpha[idx + 1];
      const u = origAlpha[idx - width];
      const d = origAlpha[idx + width];
      const tl = origAlpha[idx - width - 1];
      const br = origAlpha[idx + width + 1];
      const tr = origAlpha[idx - width + 1];
      const bl = origAlpha[idx + width - 1];
      const surrounded =
        (l >= 180 && r >= 180) ||
        (u >= 180 && d >= 180) ||
        (tl >= 180 && br >= 180) ||
        (tr >= 180 && bl >= 180);
      if (surrounded) {
        const p4 = idx * 4;
        data[p4] = 255;
        data[p4 + 1] = 255;
        data[p4 + 2] = 255;
        data[p4 + 3] = 255;
      }
    }
  }
}

/**
 * Builds and caches crisp offscreen alpha masks of all land polygons per resolution.
 * Uses CPU-backed 2D rasterization + interior seam healing so winter snow and terrain
 * relief never expose internal province seams across Russia or northern realms.
 */
export function getOrBuildWorldLandMaskCanvas(params: {
  dimsKey: string;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  paths: Record<string, Path2D>;
  texW?: number;
  texH?: number;
}): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const { dimsKey, minX, minY, spanW, spanH, paths, texW = 960, texH = 480 } =
    params;
  const maskKey = `${dimsKey}|${minX.toFixed(1)},${minY.toFixed(1)},${spanW.toFixed(1)},${spanH.toFixed(1)}|${texW}x${texH}`;
  const cached = worldLandMaskCache.get(maskKey);
  if (cached) return cached;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = texW;
  maskCanvas.height = texH;
  const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mCtx) return null;
  mCtx.save();
  mCtx.scale(texW / spanW, texH / spanH);
  mCtx.translate(-minX, -minY);
  mCtx.fillStyle = '#ffffff';
  for (const id in paths) {
    const p = paths[id];
    if (p) mCtx.fill(p);
  }
  mCtx.restore();

  // Heal internal province seams without expanding ocean coastlines
  const img = mCtx.getImageData(0, 0, texW, texH);
  healInteriorLandMaskSeams(img.data, texW, texH);
  mCtx.putImageData(img, 0, 0);

  if (worldLandMaskCache.size >= MAX_LAND_MASK_ENTRIES) {
    const oldest = worldLandMaskCache.keys().next().value;
    if (oldest !== undefined) worldLandMaskCache.delete(oldest);
  }
  worldLandMaskCache.set(maskKey, maskCanvas);
  return maskCanvas;
}

export function maskCanvasToWorldLand(params: {
  targets: CanvasRenderingContext2D[];
  dimsKey: string;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  paths: Record<string, Path2D>;
  texW: number;
  texH: number;
}): HTMLCanvasElement | null {
  const landMask = getOrBuildWorldLandMaskCanvas(params);
  if (!landMask) return null;
  for (const ctx of params.targets) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(landMask, 0, 0, params.texW, params.texH);
    ctx.restore();
  }
  return landMask;
}

/**
 * Fast two-pass 2D Euclidean/Chamfer distance transform (in grid pixels) over a rasterized
 * world-space land mask so coastal shelves and deep abyssal basins emerge naturally.
 */
export function buildCoastalDistanceField(
  maskW: number,
  maskH: number,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
  paths: Record<string, Path2D>
): Float32Array {
  const dist = new Float32Array(maskW * maskH);
  const INF = 1e6;
  dist.fill(INF);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  // CPU-backed 2D context avoids synchronous GPU pipeline flush/readback stalls during getImageData()
  const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mCtx) {
    dist.fill(24);
    return dist;
  }

  mCtx.save();
  mCtx.scale(maskW / spanW, maskH / spanH);
  mCtx.translate(-minX, -minY);
  mCtx.fillStyle = '#ffffff';
  for (const id in paths) {
    const p = paths[id];
    if (p) mCtx.fill(p);
  }
  mCtx.restore();

  const imgData = mCtx.getImageData(0, 0, maskW, maskH).data;
  for (let i = 0; i < maskW * maskH; i++) {
    if (imgData[i * 4 + 3] > 40) {
      dist[i] = 0;
    }
  }

  // Pass 1: top-left to bottom-right (Chamfer 1.0 / 1.414)
  for (let y = 0; y < maskH; y++) {
    const row = y * maskW;
    for (let x = 0; x < maskW; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) {
        const cand = dist[idx - 1] + 1;
        if (cand < d) d = cand;
      }
      if (y > 0) {
        const up = idx - maskW;
        const cand = dist[up] + 1;
        if (cand < d) d = cand;
        if (x > 0) {
          const candTL = dist[up - 1] + 1.414;
          if (candTL < d) d = candTL;
        }
        if (x < maskW - 1) {
          const candTR = dist[up + 1] + 1.414;
          if (candTR < d) d = candTR;
        }
      }
      dist[idx] = d;
    }
  }

  // Pass 2: bottom-right to top-left
  for (let y = maskH - 1; y >= 0; y--) {
    const row = y * maskW;
    for (let x = maskW - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < maskW - 1) {
        const cand = dist[idx + 1] + 1;
        if (cand < d) d = cand;
      }
      if (y < maskH - 1) {
        const dn = idx + maskW;
        const cand = dist[dn] + 1;
        if (cand < d) d = cand;
        if (x < maskW - 1) {
          const candBR = dist[dn + 1] + 1.414;
          if (candBR < d) d = candBR;
        }
        if (x > 0) {
          const candBL = dist[dn - 1] + 1.414;
          if (candBL < d) d = candBL;
        }
      }
      dist[idx] = d;
    }
  }

  return dist;
}

/**
 * Renders the ocean-side embossed coastal shelf drop-shadow around continents
 * BEFORE land polygons fill, lifting continents cleanly off the ocean.
 */
export function renderCoastalElevationShadow(params: {
  ctx: CanvasRenderingContext2D;
  landUnionPath?: Path2D | null;
  visibleCoastlines?: Path2D[];
  zoomK: number;
}): void {
  const { ctx, landUnionPath, visibleCoastlines, zoomK } = params;
  if (zoomK < 2.5) return;

  const hasVisibleCoast =
    Array.isArray(visibleCoastlines) && visibleCoastlines.length > 0;
  if (!hasVisibleCoast && !landUnionPath) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const strokeTargets = () => {
    if (hasVisibleCoast) {
      for (let i = 0; i < visibleCoastlines!.length; i++) {
        ctx.stroke(visibleCoastlines![i]);
      }
    } else if (landUnionPath) {
      ctx.stroke(landUnionPath);
    }
  };

  ctx.strokeStyle = 'rgba(4, 14, 28, 0.34)';
  ctx.lineWidth = Math.min(11, 5.8 + Math.log2(Math.max(1, zoomK)) * 1.2) / zoomK;
  strokeTargets();

  ctx.strokeStyle = 'rgba(130, 185, 210, 0.16)';
  ctx.lineWidth = Math.min(5.5, 2.8 + Math.log2(Math.max(1, zoomK)) * 0.55) / zoomK;
  strokeTargets();

  ctx.restore();
}
