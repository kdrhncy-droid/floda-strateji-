import { drawArmyFlagShield } from './armyFlagShield';
import { armyPlateBackground } from './armyPlateStyle';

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
  // A narrow metal frame around the nation's colored count panel.
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#241e17';
  ctx.strokeStyle = p.highlighted ? '#f8cf72' : '#a99b77';
  ctx.lineWidth = p.highlighted ? 1.5 : 1.1;
  ctx.beginPath();
  ctx.roundRect(bodyX, bodyY, bodyW, bodyH, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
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
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 2;
  ctx.fillText(p.text, (bodyX + statusX) / 2 + 1, y + height / 2, Math.max(5, statusX - bodyX - 4));
  ctx.shadowBlur = 0;

  // The shield sits over the left edge of the plate, like the reference image.
  drawArmyFlagShield(ctx, x, y, shieldW, height, p.nationId, p.flagCode, p.nationColor);
  ctx.restore();
}
