import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';

/** Relation colors are independent of the army's attack order and national flag. */
export function armyPlateTone(relation: 'player' | 'ally' | 'enemy' | 'neutral' | 'rebel') {
  switch (relation) {
    case 'player': return { background: '#102f25', accent: '#6ee7b7' };
    case 'ally': return { background: '#102d45', accent: '#38bdf8' };
    case 'enemy': return { background: '#501820', accent: '#fb7185' };
    case 'rebel': return { background: '#40131d', accent: '#fb7185' };
    default: return { background: '#1e293b', accent: '#cbd5e1' };
  }
}

/** Keep each nation's hue while limiting brightness for legible white text. */
export function armyPlateBackground(color?: string): string {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color?.trim() || '');
  if (!match) return '#26313b';
  const raw = match[1].length === 3
    ? [...match[1]].map((ch) => ch + ch).join('')
    : match[1];
  const channels = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16));
  const factor = Math.min(1, 110 / Math.max(1, ...channels));
  return `#${channels.map((channel) => Math.round(channel * factor).toString(16).padStart(2, '0')).join('')}`;
}

export interface ArmySupplyBarStatus {
  /** 0..1 gauge fill fraction (1 = fully supplied, drains day by day when cut off) */
  fraction: number;
  /** Fill color matching supply health: yellow -> amber -> critical red */
  color: string;
  /** True once supply enters starvation/critical levels */
  isCritical: boolean;
}

export const SUPPLY_STARVATION_DRAIN_DAYS = 5;

/**
 * Computes a gradual supply bar level for on-map army counters so the player can
 * see supply slowly draining over grace days and starvation days after a cutoff.
 */
export function computeArmySupplyBarStatus(
  unsuppliedDays: number,
  graceDays: number
): ArmySupplyBarStatus {
  const safeDays = Math.max(0, Number.isFinite(unsuppliedDays) ? unsuppliedDays : 0);
  if (safeDays <= 0) {
    return { fraction: 1, color: '#d5ba42', isCritical: false };
  }

  const safeGrace = Math.max(1, Number.isFinite(graceDays) ? graceDays : 5);
  if (safeDays <= safeGrace) {
    const progress = safeDays / safeGrace;
    const fraction = Number(Math.max(0.35, 1 - progress * 0.65).toFixed(4));
    const color = fraction > 0.65 ? '#e0b842' : '#F59E0B';
    return { fraction, color, isCritical: false };
  }

  const overGrace = safeDays - safeGrace;
  const starveProgress = Math.min(1, overGrace / SUPPLY_STARVATION_DRAIN_DAYS);
  const fraction = Number(Math.max(0, 0.35 * (1 - starveProgress)).toFixed(4));
  return { fraction, color: '#EF4444', isCritical: true };
}

/** Draw the full flag code inside a small shield without changing its sprite cache. */
export function drawArmyFlagShield(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  nationId: string, flagCode: string, color: string,
): void {
  const shieldPath = () => {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.05, y + h * 0.05);
    ctx.lineTo(x + w * 0.95, y + h * 0.05);
    ctx.lineTo(x + w * 0.95, y + h * 0.54);
    ctx.quadraticCurveTo(x + w * 0.91, y + h * 0.82, x + w * 0.5, y + h * 0.97);
    ctx.quadraticCurveTo(x + w * 0.09, y + h * 0.82, x + w * 0.05, y + h * 0.54);
    ctx.closePath();
  };
  ctx.save();
  shieldPath();
  ctx.clip();
  drawCachedNationFlagOnCanvas(ctx, x, y, w, h, nationId, flagCode, color);
  ctx.restore();
  ctx.save();
  shieldPath();
  ctx.strokeStyle = '#2c251d';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  shieldPath();
  ctx.strokeStyle = '#d0c4a4';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

export interface ArmyCounterOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  nationId: string;
  flagCode: string;
  nationColor: string;
  text: string;
  highlighted?: boolean;
  /** Supply status: 1 connected, gradually drops toward 0 when cut off; undefined when not tracked. */
  statusFraction?: number;
  statusColor?: string;
}

/** Compact, shield-led counter. All parts stay inside its supplied hit/collision box. */
export function drawArmyCounter(ctx: CanvasRenderingContext2D, p: ArmyCounterOptions): void {
  const { x, y, width, height } = p;
  const shieldW = Math.min(21, height * 1.08);
  const bodyX = x + shieldW * 0.78;
  const statusW = Math.min(7, width * 0.13);
  const statusX = x + width - statusW;
  const bodyY = y + height * 0.19;
  const bodyH = height * 0.62;
  const bodyW = statusX - bodyX + 1;

  ctx.save();
  // Fast crisp drop offset instead of shadowBlur filter pass on every marching army
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.roundRect(bodyX + 0.8, bodyY + 1.2, bodyW, bodyH, 1.5);
  ctx.fill();
  ctx.fillStyle = '#241e17';
  ctx.strokeStyle = p.highlighted ? '#f8cf72' : '#a99b77';
  ctx.lineWidth = p.highlighted ? 1.5 : 1.1;
  ctx.beginPath();
  ctx.roundRect(bodyX, bodyY, bodyW, bodyH, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = armyPlateBackground(p.nationColor);
  ctx.beginPath();
  ctx.roundRect(bodyX + 1, bodyY + 1, Math.max(1, bodyW - 2), Math.max(1, bodyH - 2), 1);
  ctx.fill();
  // Right-side supply indicator; grey means the game does not track this army’s supply.
  const isCriticalSupply =
    p.statusFraction !== undefined && p.statusFraction <= 0.35;
  ctx.fillStyle = '#242019';
  ctx.strokeStyle = isCriticalSupply ? (p.statusColor || '#ef4444') : '#a99b77';
  ctx.lineWidth = isCriticalSupply ? 1.0 : 0.8;
  ctx.beginPath();
  ctx.roundRect(statusX, y + height * 0.08, statusW - 0.5, height * 0.84, 1.4);
  ctx.fill();
  ctx.stroke();
  if (p.statusFraction !== undefined) {
    const fraction = Math.max(0, Math.min(1, p.statusFraction));
    const trackH = height * 0.64;
    const filledH = trackH * fraction;
    ctx.fillStyle = p.statusColor || '#d5ba42';
    ctx.fillRect(statusX + 1.3, y + height * 0.18 + trackH - filledH, Math.max(1, statusW - 3), filledH);
  } else {
    ctx.fillStyle = '#5f6059';
    ctx.fillRect(statusX + 1.3, y + height * 0.18, Math.max(1, statusW - 3), height * 0.64);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  const textX = (bodyX + statusX) / 2 + 1;
  const textY = y + height / 2;
  const maxTextW = Math.max(5, statusX - bodyX - 4);
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText(p.text, textX + 0.7, textY + 0.8, maxTextW);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(p.text, textX, textY, maxTextW);

  // The shield sits over the left edge of the plate, like the reference image.
  drawArmyFlagShield(ctx, x, y, shieldW, height, p.nationId, p.flagCode, p.nationColor);
  ctx.restore();
}
