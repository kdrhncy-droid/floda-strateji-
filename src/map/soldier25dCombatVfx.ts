import type { Soldier25dAnimPose, Soldier25dCombatStyle } from './soldier25dModel';

/** Subtle pulsing crimson-amber ground ring marking active 2.5D clashes beneath dueling armies. */
export function drawBattleGroundRing(
  ctx: CanvasRenderingContext2D,
  nowMs: number,
  animated: boolean
): void {
  const pulse = animated ? 0.5 + 0.5 * Math.sin(nowMs * 0.0085) : 0.5;
  ctx.save();
  const rx = 28 + pulse * 3.5;
  const ry = 8.4 + pulse * 1.1;

  const grad = ctx.createRadialGradient(0, 0.5, 4, 0, 0.5, rx);
  grad.addColorStop(0, `rgba(251, 146, 60, ${0.22 + pulse * 0.14})`);
  grad.addColorStop(0.65, `rgba(220, 38, 38, ${0.14 + pulse * 0.1})`);
  grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx * 1.08, ry * 1.25, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 + pulse * 0.34})`;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(0, 0.4, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Draws a crisp directional golden-white muzzle flash or melee clash starburst. */
export function drawCombatSpark(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  facingLeft: boolean,
  spriteH: number,
  isTank: boolean,
  originShiftX = 0
): void {
  if (alpha <= 0.05) return;
  const dir = facingLeft ? -1 : 1;
  const fx = originShiftX + dir * (isTank ? 17.5 : 12.6);
  const fy = -spriteH * (isTank ? 0.56 : 0.57);
  const radius = (isTank ? 9.5 : 6.4) * (0.78 + alpha * 0.35);

  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(fx, fy);

  const grad = ctx.createRadialGradient(0, 0, 0.4, 0, 0, radius);
  grad.addColorStop(0, 'rgba(255, 253, 235, 1)');
  grad.addColorStop(0.42, 'rgba(251, 191, 36, 0.85)');
  grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Sharp forward directional flare cone
  ctx.fillStyle = 'rgba(255, 251, 224, 0.86)';
  ctx.beginPath();
  ctx.moveTo(0, -1.6);
  ctx.lineTo(dir * radius * 1.15, 0);
  ctx.lineTo(0, 1.6);
  ctx.closePath();
  ctx.fill();

  // Crossed spark star
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.58, 0);
  ctx.lineTo(radius * 0.58, 0);
  ctx.moveTo(0, -radius * 0.48);
  ctx.lineTo(0, radius * 0.48);
  ctx.stroke();
  ctx.restore();
}

/** Draws layered billowing black-powder or cannon recoil smoke drifting from the muzzle. */
export function drawCombatSmokePlume(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  facingLeft: boolean,
  spriteH: number,
  style: Soldier25dCombatStyle,
  originShiftX = 0
): void {
  if (alpha <= 0.04 || style === 'MELEE') return;
  const dir = facingLeft ? -1 : 1;
  const isTank = style === 'TANK';
  const isMusket = style === 'MUSKET';
  const drift = (1 - alpha) * (isTank ? 10 : isMusket ? 8.5 : 5);
  const bx = originShiftX + dir * ((isTank ? 17 : 12) + drift);
  const by = -spriteH * (isTank ? 0.58 : 0.57) - (1 - alpha) * (isTank ? 7 : 5.5);

  ctx.save();
  ctx.globalAlpha = alpha * (isTank ? 0.62 : isMusket ? 0.54 : 0.34);
  ctx.fillStyle = isTank ? '#d6d3d1' : '#e7e5e4';
  ctx.beginPath();
  ctx.arc(bx, by, (isTank ? 5.2 : isMusket ? 4.2 : 2.5) + (1 - alpha) * 2.5, 0, Math.PI * 2);
  ctx.arc(
    bx + dir * 4.2,
    by - 2.2,
    (isTank ? 3.8 : isMusket ? 3.1 : 1.9) + (1 - alpha) * 1.8,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();
}

/** Draws a sweeping metallic steel crescent slash arc for medieval melee strikes. */
export function drawMeleeSlashArc(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  progress: number,
  facingLeft: boolean,
  spriteH: number,
  originShiftX = 0
): void {
  if (alpha <= 0.04) return;
  const dir = facingLeft ? -1 : 1;
  const cx = originShiftX + dir * 13.5;
  const cy = -spriteH * 0.56;
  const r = 13.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir, 1);
  ctx.globalAlpha = Math.min(1, alpha);

  const startAngle = -1.35 + progress * 0.55;
  const endAngle = startAngle + 1.45;

  ctx.strokeStyle = 'rgba(255, 251, 235, 0.92)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r, startAngle, endAngle);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(0, 0, r + 2.1, startAngle + 0.12, endAngle - 0.08);
  ctx.stroke();
  ctx.restore();
}

/** Draws an in-flight musket/rifle tracer or tank shell plus an impact clash spark at the opponent. */
export function drawCombatTracerAndImpact(
  ctx: CanvasRenderingContext2D,
  pose: Soldier25dAnimPose,
  facingLeft: boolean,
  opponentDistPx: number,
  spriteH: number,
  style: Soldier25dCombatStyle
): void {
  const dir = facingLeft ? -1 : 1;
  const muzzleX = dir * (style === 'TANK' ? 17.5 : 12.6);
  const muzzleY = -spriteH * (style === 'TANK' ? 0.56 : 0.57);
  const targetX = dir * Math.max(22, opponentDistPx - 6);
  const targetY = -spriteH * (style === 'TANK' ? 0.48 : 0.52);

  if (pose.tracerProgress !== null && style !== 'MELEE') {
    const t = Math.max(0, Math.min(1, pose.tracerProgress));
    const tailT = Math.max(0, t - (style === 'TANK' ? 0.28 : 0.34));
    const x1 = muzzleX + (targetX - muzzleX) * tailT;
    const y1 = muzzleY + (targetY - muzzleY) * tailT;
    const x2 = muzzleX + (targetX - muzzleX) * t;
    const y2 = muzzleY + (targetY - muzzleY) * t;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle =
      style === 'TANK'
        ? 'rgba(251, 146, 60, 0.96)'
        : style === 'MUSKET'
        ? 'rgba(254, 243, 199, 0.9)'
        : 'rgba(253, 224, 71, 0.95)';
    ctx.lineWidth = style === 'TANK' ? 2.8 : 1.7;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Hot glowing shell tip
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(x2, y2, style === 'TANK' ? 2.2 : 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (pose.clashBurstAlpha > 0.05) {
    const bx = style === 'MELEE' ? dir * Math.max(15, opponentDistPx * 0.5) : targetX;
    const by = style === 'MELEE' ? -spriteH * 0.55 : targetY;
    const r = (style === 'TANK' ? 11.5 : 8.0) * (0.6 + pose.clashBurstAlpha * 0.55);

    ctx.save();
    ctx.translate(bx, by);
    ctx.globalAlpha = Math.min(1, pose.clashBurstAlpha);

    // Expanding shockwave ring
    ctx.strokeStyle = style === 'TANK' ? '#fb923c' : '#fef3c7';
    ctx.lineWidth = style === 'TANK' ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    // Bright radial core flash
    const g = ctx.createRadialGradient(0, 0, 0.4, 0, 0, r * 0.72);
    g.addColorStop(0, 'rgba(255, 255, 240, 0.98)');
    g.addColorStop(0.55, style === 'TANK' ? 'rgba(249, 115, 22, 0.72)' : 'rgba(251, 191, 36, 0.68)');
    g.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
