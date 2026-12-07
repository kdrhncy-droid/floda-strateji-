export interface SiegeProgressBarMetrics {
  clampedPct: number;
  fraction: number;
  fillWidth: number;
  percentLabel: string;
  fillColor: string;
  borderColor: string;
}

export function computeSiegeProgressBarMetrics(params: {
  progress: number;
  width: number;
  isPlayerOrAlliedBesieging: boolean;
}): SiegeProgressBarMetrics {
  const { progress, width, isPlayerOrAlliedBesieging } = params;
  const clampedPct = Math.max(
    0,
    Math.min(100, Number.isFinite(progress) ? progress : 0)
  );
  const fraction = clampedPct / 100;
  const innerW = Math.max(2, width - 2);
  const fillWidth = fraction > 0 ? Math.max(1.5, innerW * fraction) : 0;

  const fillColor = isPlayerOrAlliedBesieging
    ? clampedPct >= 75
      ? '#22c55e'
      : clampedPct >= 40
      ? '#fbbf24'
      : '#f59e0b'
    : clampedPct >= 75
    ? '#f97316'
    : '#ef4444';

  return {
    clampedPct,
    fraction,
    fillWidth,
    percentLabel: `%${Math.round(clampedPct)}`,
    fillColor,
    borderColor: isPlayerOrAlliedBesieging ? '#d4a64a' : '#f87171',
  };
}

/**
 * Draws the horizontal siege capture progress bar directly underneath
 * the besieging soldier counter plate (0% -> 100% capitulation).
 */
export function drawSiegeProgressBar(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    progress: number;
    isPlayerOrAlliedBesieging: boolean;
  }
): void {
  const { x, y, width, height, progress, isPlayerOrAlliedBesieging } = opts;
  const m = computeSiegeProgressBarMetrics({
    progress,
    width,
    isPlayerOrAlliedBesieging,
  });

  ctx.save();
  // Dark obsidian casing
  ctx.fillStyle = '#140f0b';
  ctx.strokeStyle = m.borderColor;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 2.2);
  ctx.fill();
  ctx.stroke();

  // Inner progress fill
  if (m.fillWidth > 0) {
    ctx.fillStyle = m.fillColor;
    ctx.beginPath();
    ctx.roundRect(
      x + 1,
      y + 1,
      Math.min(width - 2, m.fillWidth),
      Math.max(1.5, height - 2),
      1.3
    );
    ctx.fill();

    // Subtle top sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(x + 1.2, y + 1.1, Math.max(0, m.fillWidth - 0.5), 1.3);

    // Bright leading edge spark while siege is actively progressing
    if (m.clampedPct > 0 && m.clampedPct < 100) {
      const tipX = Math.min(x + width - 2.2, x + 1 + m.fillWidth - 1.2);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(tipX, y + 1, 1.3, Math.max(1.5, height - 2));
    }
  }

  // Subtle outer quartile ticks (25% / 75%) leaving center clear for %XX text
  ctx.fillStyle = 'rgba(15, 10, 6, 0.45)';
  for (const q of [1, 3]) {
    const qx = x + (width * q) / 4;
    ctx.fillRect(qx - 0.35, y + 1, 0.7, Math.max(1.5, height - 2));
  }

  // Crisp centered percentage readout
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 7.8px "JetBrains Mono", monospace';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(10, 8, 6, 0.96)';
  ctx.fillStyle = '#fefce8';
  const cy = y + height / 2 + 0.3;
  ctx.strokeText(m.percentLabel, x + width / 2, cy);
  ctx.fillText(m.percentLabel, x + width / 2, cy);
  ctx.restore();
}
