import { drawNationFlagOnCanvas } from './nationFlagRenderer';

const MAX_FLAG_SPRITE_ENTRIES = 512;
const SPRITE_SCALE = 2;

const spriteCache = new Map<string, HTMLCanvasElement>();
let cacheHits = 0;
let cacheMisses = 0;

function canCreateOffscreenSprite(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

function getOrCreateFlagSprite(
  nationId: string,
  flagCode: string,
  baseColor: string,
  w: number,
  h: number
): HTMLCanvasElement | null {
  if (!canCreateOffscreenSprite()) return null;

  const rw = Math.max(1, Math.round(w));
  const rh = Math.max(1, Math.round(h));
  const key = `${nationId}|${flagCode}|${baseColor}|${rw}x${rh}`;

  const existing = spriteCache.get(key);
  if (existing) {
    cacheHits += 1;
    // Refresh insertion order for lightweight LRU eviction
    spriteCache.delete(key);
    spriteCache.set(key, existing);
    return existing;
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = rw * SPRITE_SCALE;
  offscreen.height = rh * SPRITE_SCALE;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return null;

  // Verify real 2D canvas blit support (skip caching under stubbed test contexts)
  if (typeof offCtx.scale !== 'function') return null;

  cacheMisses += 1;
  offCtx.scale(SPRITE_SCALE, SPRITE_SCALE);
  drawNationFlagOnCanvas(offCtx, 0, 0, rw, rh, nationId, flagCode, baseColor);

  if (spriteCache.size >= MAX_FLAG_SPRITE_ENTRIES) {
    const oldestKey = spriteCache.keys().next().value;
    if (oldestKey !== undefined) {
      spriteCache.delete(oldestKey);
    }
  }
  spriteCache.set(key, offscreen);
  return offscreen;
}

/**
 * Draws a cached 2x-oversampled bitmap sprite of a nation's flag onto the target canvas.
 * Falls back cleanly to direct vector drawing when offscreen canvases are unavailable.
 */
export function drawCachedNationFlagOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  nationId: string,
  flagCode: string,
  baseColor: string
): void {
  if (typeof ctx.drawImage === 'function') {
    const sprite = getOrCreateFlagSprite(nationId, flagCode, baseColor, w, h);
    if (sprite) {
      ctx.drawImage(sprite, x, y, w, h);
      return;
    }
  }
  drawNationFlagOnCanvas(ctx, x, y, w, h, nationId, flagCode, baseColor);
}

export function clearFlagSpriteCache(): void {
  spriteCache.clear();
  cacheHits = 0;
  cacheMisses = 0;
}

export function getFlagSpriteCacheStats(): {
  size: number;
  hits: number;
  misses: number;
} {
  return {
    size: spriteCache.size,
    hits: cacheHits,
    misses: cacheMisses,
  };
}
