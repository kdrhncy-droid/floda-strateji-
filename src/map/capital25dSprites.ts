import type { Capital25dStyle } from './soldier25dModel';

const capitalSpriteCache = new Map<Capital25dStyle, HTMLCanvasElement>();

/** Builds a crisp 2x-oversampled sculpted 2.5D architectural capital silhouette sprite once per style. */
export function getCapital25dSprite(style: Capital25dStyle): HTMLCanvasElement | null {
  const existing = capitalSpriteCache.get(style);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.scale(2, 2); // Crisp 48x36 logical coordinate space at 2x oversampling

  // Soft isometric ground shadow
  ctx.fillStyle = 'rgba(4, 6, 10, 0.42)';
  ctx.beginPath();
  ctx.ellipse(24.5, 32.5, 16.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const stoneDark = '#3a332a';
  const stoneMid = '#8e8372';
  const stoneLight = '#cfc4ae';
  const goldRoof = '#e0b860';
  const slateRoof = '#475569';

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (style === 'OTTOMAN_DOME') {
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 1.0;

    for (const mx of [10, 38]) {
      ctx.fillStyle = stoneLight;
      ctx.fillRect(mx - 1.3, 12, 2.6, 19.5);
      ctx.strokeRect(mx - 1.3, 12, 2.6, 19.5);
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.moveTo(mx - 1.8, 12);
      ctx.lineTo(mx, 5.5);
      ctx.lineTo(mx + 1.8, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    for (const dx of [16, 32]) {
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.arc(dx, 22, 4.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const domeGrad = ctx.createLinearGradient(17, 11, 31, 23);
    domeGrad.addColorStop(0, '#94a3b8');
    domeGrad.addColorStop(0.55, '#475569');
    domeGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(24, 21.5, 8.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = goldRoof;
    ctx.beginPath();
    ctx.arc(24, 11.4, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = stoneLight;
    ctx.fillRect(12.5, 21.5, 23, 10);
    ctx.strokeRect(12.5, 21.5, 23, 10);
    ctx.fillStyle = '#251e16';
    for (const ax of [16.5, 21.5, 26.5, 31.5]) {
      ctx.beginPath();
      ctx.arc(ax, 27.5, 1.4, Math.PI, 0);
      ctx.lineTo(ax + 1.4, 31.5);
      ctx.lineTo(ax - 1.4, 31.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'EAST_ASIAN_PAGODA') {
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 0.95;

    ctx.fillStyle = stoneLight;
    ctx.fillRect(13, 25, 22, 6.5);
    ctx.strokeRect(13, 25, 22, 6.5);

    const tiers = [
      { y: 25, w: 15.5, h: 4.2 },
      { y: 19, w: 12.2, h: 3.8 },
      { y: 13.6, w: 8.6, h: 3.4 },
    ];
    for (const t of tiers) {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(24 - t.w * 0.55, t.y - 2.6, t.w * 1.1, 2.8);
      ctx.strokeRect(24 - t.w * 0.55, t.y - 2.6, t.w * 1.1, 2.8);

      ctx.fillStyle = goldRoof;
      ctx.beginPath();
      ctx.moveTo(24 - t.w, t.y - 2.2);
      ctx.quadraticCurveTo(24 - t.w * 0.5, t.y - t.h - 1, 24, t.y - t.h - 2.4);
      ctx.quadraticCurveTo(24 + t.w * 0.5, t.y - t.h - 1, 24 + t.w, t.y - 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = goldRoof;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(24, 7.8);
    ctx.lineTo(24, 4.5);
    ctx.stroke();
  } else if (style === 'MODERN_CAPITOL') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.9;

    const towers = [
      { x: 10, y: 16, w: 5.5, h: 15.5, c: '#64748b' },
      { x: 32.5, y: 13, w: 5.5, h: 18.5, c: '#475569' },
      { x: 16.5, y: 10, w: 6, h: 21.5, c: '#94a3b8' },
    ];
    for (const tw of towers) {
      ctx.fillStyle = tw.c;
      ctx.fillRect(tw.x, tw.y, tw.w, tw.h);
      ctx.strokeRect(tw.x, tw.y, tw.w, tw.h);
      ctx.fillStyle = '#fde68a';
      for (let wy = tw.y + 2.5; wy < 29; wy += 3.2) {
        ctx.fillRect(tw.x + 1.2, wy, tw.w - 2.4, 1.1);
      }
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(26.5, 22.5, 6.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(19.5, 22.5, 14, 9);
    ctx.strokeRect(19.5, 22.5, 14, 9);
    ctx.fillStyle = goldRoof;
    ctx.fillRect(26, 13.5, 1, 3);
  } else {
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 1.0;

    ctx.fillStyle = stoneMid;
    ctx.fillRect(10.5, 23, 27, 8.5);
    ctx.strokeRect(10.5, 23, 27, 8.5);

    for (const tx of [12.5, 35.5]) {
      ctx.fillStyle = stoneLight;
      ctx.fillRect(tx - 3, 15.5, 6, 16);
      ctx.strokeRect(tx - 3, 15.5, 6, 16);
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.moveTo(tx - 3.6, 15.5);
      ctx.lineTo(tx, 8.5);
      ctx.lineTo(tx + 3.6, 15.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = stoneLight;
    ctx.fillRect(19, 13, 10, 18.5);
    ctx.strokeRect(19, 13, 10, 18.5);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(18.2, 13);
    ctx.lineTo(24, 4.5);
    ctx.lineTo(29.8, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1f1912';
    ctx.beginPath();
    ctx.arc(24, 27.5, 2.5, Math.PI, 0);
    ctx.lineTo(26.5, 31.5);
    ctx.lineTo(21.5, 31.5);
    ctx.closePath();
    ctx.fill();
  }

  capitalSpriteCache.set(style, c);
  return c;
}
