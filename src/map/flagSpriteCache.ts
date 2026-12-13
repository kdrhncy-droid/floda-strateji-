import { drawNationFlagOnCanvas } from './nationFlagRenderer';

const ATLAS_WIDTH = 1024;
const ATLAS_HEIGHT = 512;
const ATLAS_PAD = 2;
const SPRITE_SCALE = 2;

interface FlagAtlasSlot {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

let atlasCanvas: HTMLCanvasElement | null = null;
let atlasCtx: CanvasRenderingContext2D | null = null;
let cursorX = ATLAS_PAD;
let cursorY = ATLAS_PAD;
let rowHeight = 0;

const spriteSlots = new Map<string, FlagAtlasSlot>();
let cacheHits = 0;
let cacheMisses = 0;

function canCreateOffscreenSprite(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function'
  );
}

type Context2DWithLossCheck = CanvasRenderingContext2D & {
  isContextLost?: () => boolean;
};

function isAtlasContextValid(): boolean {
  if (!atlasCanvas || !atlasCtx) return false;
  if (atlasCanvas.width !== ATLAS_WIDTH || atlasCanvas.height !== ATLAS_HEIGHT) {
    return false;
  }
  const maybeLoss = atlasCtx as Context2DWithLossCheck;
  if (typeof maybeLoss.isContextLost === 'function' && maybeLoss.isContextLost()) {
    return false;
  }
  return true;
}

function ensureAtlasContext(): CanvasRenderingContext2D | null {
  if (!canCreateOffscreenSprite()) return null;
  if (isAtlasContextValid()) return atlasCtx;

  // Context was lost or not yet initialized: drop stale slot records so flags redraw cleanly.
  spriteSlots.clear();
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_WIDTH;
  canvas.height = ATLAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.scale !== 'function') return null;

  if (typeof canvas.addEventListener === 'function') {
    const handleLoss = () => {
      atlasCanvas = null;
      atlasCtx = null;
      spriteSlots.clear();
      cursorX = ATLAS_PAD;
      cursorY = ATLAS_PAD;
      rowHeight = 0;
    };
    canvas.addEventListener('contextlost', handleLoss);
    canvas.addEventListener('contextrestored', handleLoss);
  }

  atlasCanvas = canvas;
  atlasCtx = ctx;
  cursorX = ATLAS_PAD;
  cursorY = ATLAS_PAD;
  rowHeight = 0;
  return atlasCtx;
}

function resetAtlasSurface(): void {
  spriteSlots.clear();
  cursorX = ATLAS_PAD;
  cursorY = ATLAS_PAD;
  rowHeight = 0;
  if (isAtlasContextValid() && atlasCtx) {
    atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
    atlasCtx.clearRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);
  } else {
    atlasCanvas = null;
    atlasCtx = null;
  }
}

const CANONICAL_FLAG_W = 24;
const CANONICAL_FLAG_H = 16;

function getOrAllocateFlagSlot(
  nationId: string,
  flagCode: string,
  baseColor: string
): FlagAtlasSlot | null {
  const ctx = ensureAtlasContext();
  if (!ctx || !atlasCanvas) return null;

  const sw = CANONICAL_FLAG_W * SPRITE_SCALE;
  const sh = CANONICAL_FLAG_H * SPRITE_SCALE;

  // One canonical high-res slot per unique nation flag -> 1024x512 holds 300 flags permanently
  // and never overflows/resets mid-frame during smooth zooming or panning.
  const key = `${nationId}|${flagCode}|${baseColor}`;
  const existing = spriteSlots.get(key);
  if (existing) {
    cacheHits += 1;
    return existing;
  }

  // Shelf-pack into the single 1024x512 atlas canvas (1 GPU texture, <=2 MB VRAM total!)
  if (cursorX + sw + ATLAS_PAD > ATLAS_WIDTH) {
    cursorX = ATLAS_PAD;
    cursorY += rowHeight + ATLAS_PAD;
    rowHeight = 0;
  }
  if (cursorY + sh + ATLAS_PAD > ATLAS_HEIGHT) {
    // Graceful direct fallback instead of clearing the atlas mid-frame
    return null;
  }

  const sx = cursorX;
  const sy = cursorY;
  cursorX += sw + ATLAS_PAD;
  if (sh > rowHeight) rowHeight = sh;

  cacheMisses += 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(sx, sy, sw, sh);
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();
  ctx.translate(sx, sy);
  ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
  drawNationFlagOnCanvas(
    ctx,
    0,
    0,
    CANONICAL_FLAG_W,
    CANONICAL_FLAG_H,
    nationId,
    flagCode,
    baseColor
  );
  ctx.restore();

  const slot: FlagAtlasSlot = { sx, sy, sw, sh };
  spriteSlots.set(key, slot);
  return slot;
}

/**
 * Draws a cached 2x-oversampled bitmap sprite of a nation's flag from a single
 * shelf-packed sprite atlas canvas (prevents per-flag GPU backing-store bloat and
 * avoids mid-frame atlas wipes while zooming or panning).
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
    const slot = getOrAllocateFlagSlot(nationId, flagCode, baseColor);
    if (slot && atlasCanvas) {
      ctx.drawImage(
        atlasCanvas,
        slot.sx,
        slot.sy,
        slot.sw,
        slot.sh,
        x,
        y,
        w,
        h
      );
      return;
    }
  }
  drawNationFlagOnCanvas(ctx, x, y, w, h, nationId, flagCode, baseColor);
}

export function clearFlagSpriteCache(): void {
  resetAtlasSurface();
  cacheHits = 0;
  cacheMisses = 0;
}

export function getFlagSpriteCacheStats(): {
  size: number;
  hits: number;
  misses: number;
} {
  return {
    size: spriteSlots.size,
    hits: cacheHits,
    misses: cacheMisses,
  };
}
