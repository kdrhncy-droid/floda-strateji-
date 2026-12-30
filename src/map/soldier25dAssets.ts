import {
  chromaKeyMagentaRgba,
  type Soldier25dSpriteKey,
} from './soldier25dModel';

const SOLDIER_SPRITE_URLS: Record<Soldier25dSpriteKey, string> = {
  medieval_1440: new URL('../assets/images/soldier_25d_medieval_1440_1798628224821.jpg', import.meta.url).href,
  musket_1683: new URL('../assets/images/soldier_25d_musket_1683_1798628223930.jpg', import.meta.url).href,
  line_1876: new URL('../assets/images/soldier_25d_line_1876_1798628225696.jpg', import.meta.url).href,
  ww2_1934: new URL('../assets/images/soldier_25d_ww2_1934_1798628225652.jpg', import.meta.url).href,
  modern_2026: new URL('../assets/images/soldier_25d_modern_2026_1798628226427.jpg', import.meta.url).href,
  tank_armor: new URL('../assets/images/tank_25d_armor_modern_1798628228963.jpg', import.meta.url).href,
};

export interface PreparedSoldier25dSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  aspect: number;
}

const WORK_RESOLUTION = 224;
const preparedCache = new Map<Soldier25dSpriteKey, PreparedSoldier25dSprite>();
const loadingKeys = new Set<Soldier25dSpriteKey>();
const failedKeys = new Set<Soldier25dSpriteKey>();
const pendingListeners = new Map<Soldier25dSpriteKey, Set<() => void>>();

function notifySpriteListeners(key: Soldier25dSpriteKey): void {
  const listeners = pendingListeners.get(key);
  if (!listeners) return;
  pendingListeners.delete(key);
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function processLoadedSpriteImage(
  img: HTMLImageElement
): PreparedSoldier25dSprite | null {
  if (typeof document === 'undefined') return null;
  const work = document.createElement('canvas');
  work.width = WORK_RESOLUTION;
  work.height = WORK_RESOLUTION;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return null;

  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = 'high';
  wCtx.drawImage(img, 0, 0, WORK_RESOLUTION, WORK_RESOLUTION);

  const imgData = wCtx.getImageData(0, 0, WORK_RESOLUTION, WORK_RESOLUTION);
  const bounds = chromaKeyMagentaRgba(
    imgData.data,
    WORK_RESOLUTION,
    WORK_RESOLUTION
  );
  wCtx.putImageData(imgData, 0, 0);

  if (!bounds) {
    return {
      canvas: work,
      width: WORK_RESOLUTION,
      height: WORK_RESOLUTION,
      aspect: 1,
    };
  }

  const pad = 2;
  const sx = Math.max(0, bounds.minX - pad);
  const sy = Math.max(0, bounds.minY - pad);
  const sw = Math.min(WORK_RESOLUTION - sx, bounds.maxX - bounds.minX + 1 + pad * 2);
  const sh = Math.min(WORK_RESOLUTION - sy, bounds.maxY - bounds.minY + 1 + pad * 2);

  const cropped = document.createElement('canvas');
  cropped.width = Math.max(1, sw);
  cropped.height = Math.max(1, sh);
  const cCtx = cropped.getContext('2d');
  if (!cCtx) return null;
  cCtx.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);

  return {
    canvas: cropped,
    width: cropped.width,
    height: cropped.height,
    aspect: cropped.width / Math.max(1, cropped.height),
  };
}

/**
 * Returns the transparent, tight-cropped offscreen canvas for a 2.5D soldier/tank miniature.
 * Lazily kicks off image decode + one-time chroma-key matting and invokes every queued `onReady` once ready.
 */
export function getPreparedSoldier25dSprite(
  key: Soldier25dSpriteKey,
  onReady?: () => void
): PreparedSoldier25dSprite | null {
  const cached = preparedCache.get(key);
  if (cached) return cached;
  if (failedKeys.has(key)) return null;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;

  if (onReady) {
    let set = pendingListeners.get(key);
    if (!set) {
      set = new Set();
      pendingListeners.set(key, set);
    }
    set.add(onReady);
  }
  if (loadingKeys.has(key)) return null;

  loadingKeys.add(key);
  const img = new Image();
  img.decoding = 'async';
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    loadingKeys.delete(key);
    try {
      const prepared = processLoadedSpriteImage(img);
      if (prepared) {
        preparedCache.set(key, prepared);
        notifySpriteListeners(key);
      } else {
        failedKeys.add(key);
        pendingListeners.delete(key);
      }
    } catch {
      failedKeys.add(key);
      pendingListeners.delete(key);
    }
  };
  img.onerror = () => {
    loadingKeys.delete(key);
    failedKeys.add(key);
    pendingListeners.delete(key);
  };
  img.src = SOLDIER_SPRITE_URLS[key];
  return null;
}

/** Pre-warms all 6 era sprites during idle time so zoom-in shows 2.5D figures instantaneously. */
export function warmSoldier25dSprites(onReady?: () => void): void {
  (Object.keys(SOLDIER_SPRITE_URLS) as Soldier25dSpriteKey[]).forEach((key) => {
    getPreparedSoldier25dSprite(key, onReady);
  });
}
