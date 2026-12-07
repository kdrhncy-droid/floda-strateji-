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
  const bg = code === 'OT1' ? '#C8102E' : code === 'OT2' ? '#087A42' : code === 'OT3' ? '#C8102E' : '#E30A17';
  const cx = x + w * 0.46;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  if (code === 'OT1') {
    // 1512 and Kanuni-era standard as requested: red field, green roundel,
    // and three small gold crescents arranged vertically within it.
    const roundelRadius = minDim * 0.39;
    ctx.beginPath();
    ctx.arc(cx, cy, roundelRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#087A42';
    ctx.fill();
    const crescentRadius = minDim * 0.12;
    for (const [offsetX, offsetY] of [[-0.1, -0.14], [0.11, 0], [-0.1, 0.14]]) {
      const moonX = cx + minDim * offsetX;
      const moonY = cy + minDim * offsetY;
      ctx.beginPath();
      ctx.arc(moonX, moonY, crescentRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#F6C945';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(moonX + crescentRadius * 0.42, moonY, crescentRadius * 0.82, 0, Math.PI * 2);
      ctx.fillStyle = '#087A42';
      ctx.fill();
    }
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
