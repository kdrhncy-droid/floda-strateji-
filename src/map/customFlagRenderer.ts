export type CustomFlagPattern =
  | 'HORIZONTAL_TRICOLOR'
  | 'VERTICAL_TRICOLOR'
  | 'BICOLOR_HORIZONTAL'
  | 'BICOLOR_VERTICAL'
  | 'NORDIC_CROSS'
  | 'CANTON'
  | 'DIAGONAL'
  | 'SOLID';

export type CustomFlagEmblem =
  | 'NONE'
  | 'CRESCENT_STAR'
  | 'EIGHT_STAR'
  | 'FIVE_STAR'
  | 'EAGLE_CREST'
  | 'CROWN_SHIELD'
  | 'SOLAR_SUN'
  | 'CROSS_EMBLEM';

export interface CustomFlagSpec {
  pattern: CustomFlagPattern;
  color1: string;
  color2: string;
  color3: string;
  emblem: CustomFlagEmblem;
}

export const CUSTOM_FLAG_PATTERN_OPTIONS: {
  id: CustomFlagPattern;
  label: string;
}[] = [
  { id: 'HORIZONTAL_TRICOLOR', label: 'Yatay Üç Şerit' },
  { id: 'VERTICAL_TRICOLOR', label: 'Dikey Üç Şerit' },
  { id: 'BICOLOR_HORIZONTAL', label: 'Yatay İki Şerit' },
  { id: 'BICOLOR_VERTICAL', label: 'Dikey İki Şerit' },
  { id: 'NORDIC_CROSS', label: 'Haç Sancağı' },
  { id: 'CANTON', label: 'Kanton & Çizgi' },
  { id: 'DIAGONAL', label: 'Çapraz Kuşak' },
  { id: 'SOLID', label: 'Düz Zemin' },
];

export const CUSTOM_FLAG_EMBLEM_OPTIONS: {
  id: CustomFlagEmblem;
  label: string;
}[] = [
  { id: 'CRESCENT_STAR', label: 'Hilal & Yıldız' },
  { id: 'EIGHT_STAR', label: 'Sekiz Köşeli Yıldız' },
  { id: 'FIVE_STAR', label: 'Beş Köşeli Yıldız' },
  { id: 'CROWN_SHIELD', label: 'Hanedan Kalkanı' },
  { id: 'EAGLE_CREST', label: 'Kartal Arması' },
  { id: 'SOLAR_SUN', label: 'Güneş Kursu' },
  { id: 'CROSS_EMBLEM', label: 'Nişan Haçı' },
  { id: 'NONE', label: 'Armasız' },
];

export const CUSTOM_NATION_COLOR_PALETTE: string[] = [
  '#B91C1C',
  '#D97706',
  '#047857',
  '#1D4ED8',
  '#7C3AED',
  '#0E7490',
  '#BE185D',
  '#334155',
  '#FACC15',
  '#F8FAFC',
  '#111827',
  '#9A3412',
];

function sanitizeHex(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const clean = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : fallback;
}

export function encodeCustomFlagCode(spec: CustomFlagSpec): string {
  const p = spec.pattern || 'HORIZONTAL_TRICOLOR';
  const c1 = sanitizeHex(spec.color1, '#991B1B');
  const c2 = sanitizeHex(spec.color2, '#FACC15');
  const c3 = sanitizeHex(spec.color3, '#111827');
  const e = spec.emblem || 'CRESCENT_STAR';
  return `CUSTOM|${p}|${c1}|${c2}|${c3}|${e}`;
}

export function parseCustomFlagCode(flagCode: string): CustomFlagSpec | null {
  if (!flagCode || !flagCode.toUpperCase().startsWith('CUSTOM|')) return null;
  const parts = flagCode.split('|');
  if (parts.length < 6) return null;
  return {
    pattern: (parts[1].toUpperCase() as CustomFlagPattern) || 'HORIZONTAL_TRICOLOR',
    color1: sanitizeHex(parts[2], '#991B1B'),
    color2: sanitizeHex(parts[3], '#FACC15'),
    color3: sanitizeHex(parts[4], '#111827'),
    emblem: (parts[5].toUpperCase() as CustomFlagEmblem) || 'NONE',
  };
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number,
  color: string,
  rotOffset = -Math.PI / 2
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + rotOffset;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export function drawCustomFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  flagCode: string
): boolean {
  const spec = parseCustomFlagCode(flagCode);
  if (!spec) return false;

  const { pattern, color1, color2, color3, emblem } = spec;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base Pattern
  if (pattern === 'HORIZONTAL_TRICOLOR') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h / 3);
    ctx.fillStyle = color2;
    ctx.fillRect(x, y + h / 3, w, h / 3);
    ctx.fillStyle = color3;
    ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
  } else if (pattern === 'VERTICAL_TRICOLOR') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w / 3, h);
    ctx.fillStyle = color2;
    ctx.fillRect(x + w / 3, y, w / 3, h);
    ctx.fillStyle = color3;
    ctx.fillRect(x + (2 * w) / 3, y, w / 3, h);
  } else if (pattern === 'BICOLOR_HORIZONTAL') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = color2;
    ctx.fillRect(x, y + h / 2, w, h / 2);
  } else if (pattern === 'BICOLOR_VERTICAL') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w / 2, h);
    ctx.fillStyle = color2;
    ctx.fillRect(x + w / 2, y, w / 2, h);
  } else if (pattern === 'NORDIC_CROSS') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color3;
    ctx.fillRect(x + w * 0.28, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.12, w, h * 0.24);
    ctx.fillStyle = color2;
    ctx.fillRect(x + w * 0.315, y, w * 0.09, h);
    ctx.fillRect(x, cy - h * 0.07, w, h * 0.14);
  } else if (pattern === 'CANTON') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h);
    const stripes = 5;
    for (let i = 1; i < stripes; i += 2) {
      ctx.fillStyle = color2;
      ctx.fillRect(x, y + (i * h) / stripes, w, h / stripes);
    }
    ctx.fillStyle = color3;
    ctx.fillRect(x, y, w * 0.44, h * 0.54);
  } else if (pattern === 'DIAGONAL') {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color2;
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = color3;
    ctx.lineWidth = Math.max(2, minDim * 0.22);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  } else {
    ctx.fillStyle = color1;
    ctx.fillRect(x, y, w, h);
  }

  // Emblem
  const emblemX = pattern === 'CANTON' ? x + w * 0.22 : pattern === 'NORDIC_CROSS' ? x + w * 0.36 : cx;
  const emblemY = pattern === 'CANTON' ? y + h * 0.27 : cy;
  const fg = color3 === color1 && color2 !== color1 ? color2 : color2;
  const cutout = pattern === 'SOLID' ? color1 : color3;

  if (emblem === 'CRESCENT_STAR') {
    const r = minDim * 0.27;
    ctx.beginPath();
    ctx.arc(emblemX - r * 0.14, emblemY, r, 0, Math.PI * 2);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(emblemX + r * 0.14, emblemY, r * 0.78, 0, Math.PI * 2);
    ctx.fillStyle = cutout === fg ? color1 : cutout;
    ctx.fill();
    drawStar(ctx, emblemX + r * 0.62, emblemY, 5, r * 0.4, r * 0.16, fg);
  } else if (emblem === 'EIGHT_STAR') {
    drawStar(ctx, emblemX, emblemY, 8, minDim * 0.28, minDim * 0.125, fg, -Math.PI / 8);
  } else if (emblem === 'FIVE_STAR') {
    drawStar(ctx, emblemX, emblemY, 5, minDim * 0.26, minDim * 0.105, fg);
  } else if (emblem === 'SOLAR_SUN') {
    drawStar(ctx, emblemX, emblemY, 12, minDim * 0.3, minDim * 0.18, fg, 0);
    ctx.beginPath();
    ctx.arc(emblemX, emblemY, minDim * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = color3;
    ctx.fill();
  } else if (emblem === 'CROWN_SHIELD') {
    ctx.fillStyle = color3;
    ctx.fillRect(emblemX - minDim * 0.18, emblemY - minDim * 0.2, minDim * 0.36, minDim * 0.4);
    ctx.strokeStyle = fg;
    ctx.lineWidth = Math.max(1, minDim * 0.06);
    ctx.strokeRect(emblemX - minDim * 0.18, emblemY - minDim * 0.2, minDim * 0.36, minDim * 0.4);
    drawStar(ctx, emblemX, emblemY, 5, minDim * 0.12, minDim * 0.05, fg);
  } else if (emblem === 'EAGLE_CREST') {
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(emblemX, emblemY - minDim * 0.24);
    ctx.lineTo(emblemX + minDim * 0.3, emblemY - minDim * 0.06);
    ctx.lineTo(emblemX + minDim * 0.16, emblemY + minDim * 0.24);
    ctx.lineTo(emblemX, emblemY + minDim * 0.12);
    ctx.lineTo(emblemX - minDim * 0.16, emblemY + minDim * 0.24);
    ctx.lineTo(emblemX - minDim * 0.3, emblemY - minDim * 0.06);
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'CROSS_EMBLEM') {
    ctx.fillStyle = fg;
    ctx.fillRect(emblemX - minDim * 0.07, emblemY - minDim * 0.24, minDim * 0.14, minDim * 0.48);
    ctx.fillRect(emblemX - minDim * 0.24, emblemY - minDim * 0.07, minDim * 0.48, minDim * 0.14);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
  ctx.restore();
  return true;
}
