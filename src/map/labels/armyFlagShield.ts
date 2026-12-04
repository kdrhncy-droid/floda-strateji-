import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';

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
