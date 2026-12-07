/** Small hand-rendered Ottoman standards for the era-specific formable choices. */
export function drawOttomanEraFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  code: string
): boolean {
  if (!/^OT[1-5]$/.test(code)) return false;
  const bg = code === 'OT1' || code === 'OT2' ? '#087A42' : code === 'OT3' ? '#C8102E' : '#E30A17';
  const cx = x + w * 0.46;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  if (code === 'OT1') {
    // Zulfiqar-inspired motif associated with 16th–17th-century Ottoman war standards.
    ctx.strokeStyle = '#F5E7B2';
    ctx.lineWidth = Math.max(1.2, minDim * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    // Diagonal sword with a split (Zulfiqar-style) blade tip, guard and grip.
    ctx.moveTo(cx - minDim * 0.27, cy + minDim * 0.27);
    ctx.lineTo(cx + minDim * 0.19, cy - minDim * 0.19);
    ctx.moveTo(cx + minDim * 0.19, cy - minDim * 0.19);
    ctx.lineTo(cx + minDim * 0.08, cy - minDim * 0.34);
    ctx.moveTo(cx + minDim * 0.19, cy - minDim * 0.19);
    ctx.lineTo(cx + minDim * 0.34, cy - minDim * 0.09);
    ctx.moveTo(cx - minDim * 0.34, cy + minDim * 0.2);
    ctx.lineTo(cx - minDim * 0.2, cy + minDim * 0.34);
    ctx.moveTo(cx - minDim * 0.32, cy + minDim * 0.32);
    ctx.lineTo(cx - minDim * 0.21, cy + minDim * 0.21);
    ctx.stroke();
  } else if (code === 'OT2' || code === 'OT3') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(cx - minDim * 0.07, cy, minDim * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(cx + minDim * 0.06, cy, minDim * 0.24, 0, Math.PI * 2); ctx.fill();
  } else {
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.32, '#FFFFFF', bg, code === 'OT4' ? 8 : 5);
  }
  return true;
}

function drawCrescentAndStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  foreground: string,
  background: string,
  points: 5 | 8
) {
  ctx.beginPath(); ctx.arc(cx - radius * 0.16, cy, radius, 0, Math.PI * 2); ctx.fillStyle = foreground; ctx.fill();
  ctx.beginPath(); ctx.arc(cx + radius * 0.14, cy, radius * 0.79, 0, Math.PI * 2); ctx.fillStyle = background; ctx.fill();
  drawStar(ctx, cx + radius * 0.66, cy, radius * 0.44, points, foreground);
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, points: 5 | 8, color: string) {
  const inner = radius * (points === 8 ? 0.72 : 0.42);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? radius : inner;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
