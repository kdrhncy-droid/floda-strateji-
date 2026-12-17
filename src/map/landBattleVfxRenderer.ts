export function drawSmokePuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  warmTint = false
): void {
  if (alpha <= 0.02 || radius <= 0.5) return;
  ctx.fillStyle = warmTint
    ? `rgba(72, 52, 38, ${alpha.toFixed(3)})`
    : `rgba(38, 43, 52, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawLandBattleVfx(params: {
  ctx: CanvasRenderingContext2D;
  sx: number;
  sy: number;
  axisAngle: number;
  unitScale: number;
  nowMs: number;
  seedOffset: number;
  isLowQuality: boolean;
  isPlayerInvolved: boolean;
}): void {
  const {
    ctx,
    sx,
    sy,
    axisAngle,
    unitScale,
    nowMs,
    seedOffset,
    isLowQuality,
    isPlayerInvolved,
  } = params;
  const tSec = nowMs * 0.001 + seedOffset * 13.7;
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.8);
  const clashBeat = (tSec * 1.85) % 1;
  const clashFlash = clashBeat < 0.28 ? Math.sin((clashBeat / 0.28) * Math.PI) : 0;
  const cosA = Math.cos(axisAngle);
  const sinA = Math.sin(axisAngle);

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(unitScale, unitScale);

  // 1. Dual staggered expanding shockwave rings + hot clash epicenter core
  const ringCount = isLowQuality ? 1 : 2;
  for (let r = 0; r < ringCount; r++) {
    const wave = (tSec * 0.95 + r * 0.5) % 1;
    const radius = 12 + wave * 20;
    const alpha = (1 - wave) * (isPlayerInvolved ? 0.62 : 0.52);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = isPlayerInvolved
      ? `rgba(251, 191, 36, ${alpha.toFixed(3)})`
      : `rgba(248, 113, 113, ${alpha.toFixed(3)})`;
    ctx.lineWidth = (1 - wave) * 2.1 + 0.6;
    ctx.stroke();
  }

  // Warm inner clash glow underneath the battle widget
  const coreRadius = 15 + pulse * 5 + clashFlash * 4;
  ctx.beginPath();
  ctx.arc(0, 0, coreRadius, 0, Math.PI * 2);
  ctx.fillStyle = isPlayerInvolved
    ? `rgba(245, 158, 11, ${(0.14 + pulse * 0.09 + clashFlash * 0.14).toFixed(3)})`
    : `rgba(239, 68, 68, ${(0.12 + pulse * 0.08 + clashFlash * 0.12).toFixed(3)})`;
  ctx.fill();

  // 2. Opposing animated battle-line charge arcs lunging along the combat axis
  const lunge = Math.sin(tSec * 5.6) * 3.2;
  ctx.save();
  ctx.rotate(axisAngle);
  ctx.lineCap = 'round';
  const arcOffset = 15.5 - lunge;
  ctx.strokeStyle = isPlayerInvolved
    ? `rgba(253, 224, 71, ${(0.55 + clashFlash * 0.38).toFixed(3)})`
    : `rgba(252, 165, 165, ${(0.52 + clashFlash * 0.35).toFixed(3)})`;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(-arcOffset, 0, 11, -0.68, 0.68);
  ctx.stroke();

  ctx.strokeStyle = `rgba(251, 146, 60, ${(0.52 + clashFlash * 0.35).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(arcOffset, 0, 11, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  // 3. Crescent steel blade-clash slash arcs sweeping across the epicenter
  if (clashFlash > 0.05) {
    const sweep = clashBeat / 0.28;
    const slashR = 9.5 + sweep * 5.5;
    ctx.strokeStyle = `rgba(255, 251, 235, ${(clashFlash * 0.92).toFixed(3)})`;
    ctx.lineWidth = 2.2 * (1 - sweep * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, slashR, -0.95 + sweep * 0.7, 0.35 + sweep * 0.7);
    ctx.stroke();

    if (!isLowQuality) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${(clashFlash * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.7 * (1 - sweep * 0.4);
      ctx.beginPath();
      ctx.arc(0, 0, slashR * 0.86, Math.PI - 0.95 - sweep * 0.65, Math.PI + 0.3 - sweep * 0.65);
      ctx.stroke();
    }

    // Center clash star glint
    ctx.fillStyle = `rgba(255, 255, 255, ${(clashFlash * 0.95).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, 2.4 + clashFlash * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Layered rising battlefield gunsmoke plumes (dark charcoal outer + warm firelit inner)
  const puffCount = isLowQuality ? 2 : 4;
  for (let i = 0; i < puffCount; i++) {
    const phase = (tSec * 0.52 + i / puffCount) % 1;
    const spread = (i - (puffCount - 1) / 2) * 8.5;
    const px = spread * cosA + Math.sin(tSec * 2.1 + i * 2.3) * 3.4;
    const py = spread * sinA - phase * 22 - 3;
    drawSmokePuff(
      ctx,
      px,
      py,
      3.6 + phase * 6.8,
      (1 - phase) * 0.46,
      i % 2 === 1
    );
  }

  // 5. Ballistic ember & steel clash sparks spraying outward from the impact
  const sparkCount = isLowQuality ? 3 : 7;
  ctx.lineCap = 'round';
  for (let s = 0; s < sparkCount; s++) {
    const sPhase = (tSec * 1.85 + s * 0.13) % 1;
    if (sPhase > 0.62) continue;
    const u = sPhase / 0.62;
    const angle = axisAngle + (s - (sparkCount - 1) / 2) * 0.88 + Math.sin(seedOffset * 19 + s * 3.1) * 0.3;
    const dist = 4 + u * 21;
    const prevDist = Math.max(2, dist - 5.2 * (1 - u * 0.5));
    const gravity = u * u * 5.5;
    const prevGravity = Math.max(0, u - 0.14) ** 2 * 5.5;
    const alpha = (1 - u) * 0.95;

    ctx.strokeStyle =
      s % 2 === 0
        ? `rgba(254, 240, 138, ${alpha.toFixed(3)})`
        : `rgba(251, 146, 60, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.55 * (1 - u * 0.45);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * prevDist, Math.sin(angle) * prevDist + prevGravity);
    ctx.lineTo(Math.cos(angle) * dist, Math.sin(angle) * dist + gravity);
    ctx.stroke();
  }

  // 6. Opposing artillery / rifle volley tracers with muzzle flash + impact burst
  const volleyCount = isLowQuality ? 2 : 4;
  for (let i = 0; i < volleyCount; i++) {
    const cycle = (tSec * 2.55 + i * 0.31) % 1;
    if (cycle > 0.52) continue;
    const u = cycle / 0.52;
    const flashAlpha = Math.sin(u * Math.PI);
    const side = i % 2 === 0 ? -1 : 1;
    const lateral = (i < 2 ? -1 : 1) * 7.2;
    const perpX = -sinA * lateral;
    const perpY = cosA * lateral;
    const startDist = 24 * side;
    const tailDist = startDist - side * Math.max(0, 18 * (u - 0.28));
    const headDist = startDist - side * 18 * u;
    const x1 = tailDist * cosA + perpX * (1 - u * 0.45);
    const y1 = tailDist * sinA + perpY * (1 - u * 0.45);
    const x2 = headDist * cosA + perpX * (1 - u * 0.65);
    const y2 = headDist * sinA + perpY * (1 - u * 0.65);

    ctx.strokeStyle =
      side < 0
        ? `rgba(253, 224, 71, ${(flashAlpha * 0.96).toFixed(3)})`
        : `rgba(251, 146, 60, ${(flashAlpha * 0.94).toFixed(3)})`;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Glowing projectile tip
    ctx.fillStyle = `rgba(255, 251, 235, ${(flashAlpha * 0.98).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x2, y2, 1.9 + flashAlpha * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Brief impact ring near end of tracer travel
    if (!isLowQuality && u > 0.72) {
      const imp = (u - 0.72) / 0.28;
      ctx.strokeStyle = `rgba(251, 191, 36, ${((1 - imp) * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x2, y2, 2 + imp * 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}
