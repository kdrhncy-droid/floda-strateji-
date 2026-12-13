import type { ResourceType } from '../../types/game';
import { RESOURCE_INFO } from '../../data/world2026Data';

const SPRITE_SIZE = 44; // Rendered at 44x44 offscreen for crisp retina downscaling
const iconSpriteCache = new Map<ResourceType, HTMLCanvasElement>();

function drawResourceArtwork(
  ctx: CanvasRenderingContext2D,
  resource: ResourceType
): void {
  const cx = SPRITE_SIZE / 2;
  const cy = SPRITE_SIZE / 2;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft dark drop shadow so icons pop cleanly over both dark emerald and light olive provinces
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1.5;

  switch (resource) {
    case 'TAHIL': {
      // Golden wheat sheaf
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, 35);
      ctx.lineTo(cx, 12);
      ctx.moveTo(cx, 28);
      ctx.quadraticCurveTo(cx - 8, 22, cx - 9, 13);
      ctx.moveTo(cx, 28);
      ctx.quadraticCurveTo(cx + 8, 22, cx + 9, 13);
      ctx.stroke();

      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 1.1;
      const grains: Array<[number, number, number]> = [
        [cx, 11, 0],
        [cx - 4, 15, -0.45],
        [cx + 4, 15, 0.45],
        [cx - 5, 20, -0.55],
        [cx + 5, 20, 0.55],
        [cx - 9, 14, -0.5],
        [cx + 9, 14, 0.5],
      ];
      for (const [gx, gy, rot] of grains) {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, 2.7, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Red ribbon tie
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(cx - 5, 27, 10, 3);
      break;
    }

    case 'KERESTE': {
      // Stacked timber logs
      const logs: Array<[number, number]> = [
        [15, 29],
        [23, 29],
        [29, 29],
        [19, 22],
        [26, 22],
        [22.5, 15.5],
      ];
      for (const [lx, ly] of logs) {
        ctx.fillStyle = '#78350F';
        ctx.strokeStyle = '#3B1A08';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(lx, ly, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E6B980';
        ctx.beginPath();
        ctx.arc(lx, ly, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#92400E';
        ctx.beginPath();
        ctx.arc(lx, ly, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'SIGIR': {
      // Cattle / livestock silhouette with cream horns
      ctx.fillStyle = '#92400E';
      ctx.strokeStyle = '#291508';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(11, 18, 21, 12, 4);
      ctx.fill();
      ctx.stroke();
      // Legs
      ctx.fillRect(13, 29, 3, 6);
      ctx.fillRect(18, 29, 3, 5);
      ctx.fillRect(26, 29, 3, 6);
      // White spots
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(19, 23, 3.5, 2.6, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // Head
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.roundRect(27, 14, 8, 8, 2.5);
      ctx.fill();
      ctx.stroke();
      // Horns
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(29, 14);
      ctx.lineTo(27, 10);
      ctx.moveTo(33, 14);
      ctx.lineTo(35, 10);
      ctx.stroke();
      break;
    }

    case 'PAMUK': {
      // Fluffy cotton boll with green sepals
      ctx.fillStyle = '#15803D';
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, 35);
      ctx.lineTo(cx - 10, 26);
      ctx.lineTo(cx, 29);
      ctx.lineTo(cx + 10, 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2;
      const puffs: Array<[number, number, number]> = [
        [cx - 6, 22, 6.2],
        [cx + 6, 22, 6.2],
        [cx, 16, 6.8],
        [cx, 24, 5.8],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    case 'DEMIR_CELIK': {
      // Gleaming iron/steel ore & anvil bar
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(9, 27);
      ctx.lineTo(15, 16);
      ctx.lineTo(31, 16);
      ctx.lineTo(36, 27);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.moveTo(15, 16);
      ctx.lineTo(20, 22);
      ctx.lineTo(34, 22);
      ctx.lineTo(31, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(16, 19);
      ctx.lineTo(28, 19);
      ctx.stroke();
      break;
    }

    case 'ALTIN': {
      // Stacked shiny gold ingots
      const drawBar = (x: number, y: number) => {
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x - 8, y + 4);
        ctx.lineTo(x - 5, y - 4);
        ctx.lineTo(x + 6, y - 4);
        ctx.lineTo(x + 9, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(x - 4, y - 2.5, 8, 2);
      };
      drawBar(16, 28);
      drawBar(28, 28);
      drawBar(22, 20);
      break;
    }

    case 'PETROL': {
      // Oil barrel + amber droplet
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(13, 10, 18, 25, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(13, 17);
      ctx.lineTo(31, 17);
      ctx.moveTo(13, 28);
      ctx.lineTo(31, 28);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(cx, 19);
      ctx.quadraticCurveTo(cx + 4.5, 24, cx, 26.5);
      ctx.quadraticCurveTo(cx - 4.5, 24, cx, 19);
      ctx.fill();
      break;
    }

    case 'DOGALGAZ': {
      // Crisp sky-blue natural gas flame
      ctx.fillStyle = '#0284C7';
      ctx.strokeStyle = '#0C4A6E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, 8);
      ctx.bezierCurveTo(cx + 12, 18, cx + 11, 33, cx, 35);
      ctx.bezierCurveTo(cx - 11, 33, cx - 12, 18, cx, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.moveTo(cx, 17);
      ctx.bezierCurveTo(cx + 5.5, 23, cx + 5, 31, cx, 32);
      ctx.bezierCurveTo(cx - 5, 31, cx - 5.5, 23, cx, 17);
      ctx.fill();
      break;
    }

    case 'TICARET_BOGAZI': {
      // Golden maritime trade anchor
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, 13, 3.2, 0, Math.PI * 2);
      ctx.moveTo(cx, 16);
      ctx.lineTo(cx, 33);
      ctx.moveTo(cx - 7, 20);
      ctx.lineTo(cx + 7, 20);
      ctx.moveTo(cx - 10, 26);
      ctx.quadraticCurveTo(cx, 36, cx + 10, 26);
      ctx.stroke();
      break;
    }

    case 'FINANS_MERKEZI': {
      // Golden treasury coins + classical pediment
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#854D0E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(10, 18);
      ctx.lineTo(cx, 9);
      ctx.lineTo(34, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF9C3';
      ctx.fillRect(13, 18, 3.5, 13);
      ctx.fillRect(20.2, 18, 3.5, 13);
      ctx.fillRect(27.5, 18, 3.5, 13);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(10, 31, 24, 4);
      break;
    }

    case 'YARI_ILETKEN': {
      // Violet-gold advanced craft / microchip emblem
      ctx.fillStyle = '#7E22CE';
      ctx.strokeStyle = '#F5D0FE';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(13, 13, 18, 18, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.8;
      for (const offset of [17, 22, 27]) {
        ctx.beginPath();
        ctx.moveTo(offset, 9);
        ctx.lineTo(offset, 13);
        ctx.moveTo(offset, 31);
        ctx.lineTo(offset, 35);
        ctx.moveTo(9, offset);
        ctx.lineTo(13, offset);
        ctx.moveTo(31, offset);
        ctx.lineTo(35, offset);
        ctx.stroke();
      }
      ctx.fillStyle = '#E9D5FF';
      ctx.fillRect(18, 18, 8, 8);
      break;
    }

    case 'NADIR_TOPRAK': {
      // Faceted rose-magenta gemstone
      ctx.fillStyle = '#EC4899';
      ctx.strokeStyle = '#500724';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(14, 13);
      ctx.lineTo(30, 13);
      ctx.lineTo(36, 20);
      ctx.lineTo(cx, 35);
      ctx.lineTo(8, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBCFE8';
      ctx.beginPath();
      ctx.moveTo(17, 13);
      ctx.lineTo(27, 13);
      ctx.lineTo(29, 20);
      ctx.lineTo(15, 20);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'KOMUR': {
      // Dark faceted coal lump pile
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(10, 30);
      ctx.lineTo(14, 18);
      ctx.lineTo(24, 13);
      ctx.lineTo(34, 21);
      ctx.lineTo(32, 31);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.moveTo(16, 19);
      ctx.lineTo(24, 15);
      ctx.lineTo(27, 22);
      ctx.lineTo(19, 23);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'BAKIR': {
      // Warm gleaming copper / bronze ingot
      ctx.fillStyle = '#EA580C';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(9, 29);
      ctx.lineTo(15, 16);
      ctx.lineTo(30, 16);
      ctx.lineTo(36, 29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FDBA74';
      ctx.fillRect(16, 18.5, 13, 3);
      break;
    }

    case 'IPEK_BAHARAT': {
      // Crimson-magenta silk spool with gold trim
      ctx.fillStyle = '#C026D3';
      ctx.strokeStyle = '#4A044E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(13, 14, 18, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(11, 11, 22, 4);
      ctx.fillRect(11, 29, 22, 4);
      ctx.strokeStyle = '#F5D0FE';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(15, 19);
      ctx.lineTo(29, 19);
      ctx.moveTo(15, 24);
      ctx.lineTo(29, 24);
      ctx.stroke();
      break;
    }

    case 'ZEYTIN_MEYVE': {
      // Olive cluster with bright leaf
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 14);
      ctx.quadraticCurveTo(22, 16, 32, 12);
      ctx.stroke();
      ctx.fillStyle = '#84CC16';
      ctx.strokeStyle = '#1A2E05';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(18, 26, 5.2, 6.8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#65A30D';
      ctx.beginPath();
      ctx.ellipse(27, 25, 5.2, 6.8, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'BALIK_DENIZ': {
      // Bright silver-cyan fish
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#0C4A6E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(20, 22, 11, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(29, 22);
      ctx.lineTo(36, 15);
      ctx.lineTo(36, 29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(14, 21, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'MERMER_TAS': {
      // Classical white marble column
      ctx.fillStyle = '#F1F5F9';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.4;
      ctx.fillRect(13, 11, 18, 4.5);
      ctx.strokeRect(13, 11, 18, 4.5);
      ctx.fillRect(16, 15.5, 12, 14);
      ctx.strokeRect(16, 15.5, 12, 14);
      ctx.fillRect(13, 29.5, 18, 4.5);
      ctx.strokeRect(13, 29.5, 18, 4.5);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(20, 17);
      ctx.lineTo(20, 28);
      ctx.moveTo(24, 17);
      ctx.lineTo(24, 28);
      ctx.stroke();
      break;
    }

    default: {
      ctx.fillStyle = RESOURCE_INFO.TAHIL.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

const ALL_ILLUSTRATED_RESOURCES: ReadonlyArray<ResourceType> = [
  'KERESTE',
  'SIGIR',
  'PAMUK',
  'TAHIL',
  'DEMIR_CELIK',
  'ALTIN',
  'PETROL',
  'DOGALGAZ',
  'TICARET_BOGAZI',
  'FINANS_MERKEZI',
  'YARI_ILETKEN',
  'NADIR_TOPRAK',
  'KOMUR',
  'BAKIR',
  'IPEK_BAHARAT',
  'ZEYTIN_MEYVE',
  'BALIK_DENIZ',
  'MERMER_TAS',
];

const pngSpriteCache = new Map<ResourceType, HTMLCanvasElement>();
const pngLoadStarted = new Set<ResourceType>();
const PNG_SPRITE_SIZE = 72;

function ensureResourcePngLoaded(resource: ResourceType): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined' || typeof document === 'undefined') {
    return;
  }
  if (pngSpriteCache.has(resource) || pngLoadStarted.has(resource)) return;
  pngLoadStarted.add(resource);

  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.onload = () => {
    if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const baked = document.createElement('canvas');
    baked.width = PNG_SPRITE_SIZE;
    baked.height = PNG_SPRITE_SIZE;
    const bctx = baked.getContext('2d');
    if (!bctx) return;
    bctx.save();
    bctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    bctx.shadowBlur = 4;
    bctx.shadowOffsetX = 0;
    bctx.shadowOffsetY = 2;
    const pad = 5;
    bctx.drawImage(img, pad, pad, PNG_SPRITE_SIZE - pad * 2, PNG_SPRITE_SIZE - pad * 2);
    bctx.restore();
    pngSpriteCache.set(resource, baked);
  };
  img.src = `/assets/resources/${resource}.png`;
}

/** Pre-warms all 18 illustrated resource icon PNGs in the browser so map icons appear instantly. */
export function preloadAllProvinceResourceIcons(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (const res of ALL_ILLUSTRATED_RESOURCES) {
    ensureResourcePngLoaded(res);
  }
}

// Kick off lightweight background preload in browser environments
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  preloadAllProvinceResourceIcons();
}

function getResourceIconSprite(resource: ResourceType): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const pngBaked = pngSpriteCache.get(resource);
  if (pngBaked) return pngBaked;
  ensureResourcePngLoaded(resource);

  const cached = iconSpriteCache.get(resource);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawResourceArtwork(ctx, resource);
  iconSpriteCache.set(resource, canvas);
  return canvas;
}

/**
 * Draws an illustrated AoH3-style resource icon directly onto the map canvas.
 * Uses the painted transparent PNG artwork once loaded, falling back smoothly to
 * the procedural canvas sprite while loading or in non-DOM test environments.
 */
export function drawProvinceResourceIconSprite(
  ctx: CanvasRenderingContext2D,
  resource: ResourceType,
  cx: number,
  cy: number,
  sizePx: number
): void {
  const sprite = getResourceIconSprite(resource);
  if (sprite) {
    ctx.drawImage(sprite, cx - sizePx / 2, cy - sizePx / 2, sizePx, sizePx);
    return;
  }
  const meta = RESOURCE_INFO[resource] || RESOURCE_INFO.TAHIL;
  ctx.save();
  ctx.fillStyle = meta.color;
  ctx.strokeStyle = 'rgba(10, 14, 22, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, sizePx * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
