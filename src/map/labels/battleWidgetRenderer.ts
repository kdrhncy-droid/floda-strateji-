import { GeoProjection } from 'd3-geo';
import { ActiveBattle, Nation, Territory } from '../../types/game';
import { REBEL_DEFENDER_ID, REBEL_UI_NATION } from '../../engine/core/rebelHelpers';
import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';
import { isHoi4HybridMapActive } from '../hoi4CartographyMode';
import { computeHoi4BattleOddsPercent } from '../hoi4BattleDrawingsRenderer';
import { computeMapUnitScale, formatTroopBadgeNumber } from './mapLabelPolicy';

/**
 * Renders AoH3-style live on-map battle widgets (dual flags, crossed swords,
 * troop counts, and tug-of-war balance bar) in tactical view.
 */
export function renderLiveBattleWidgets(params: {
  ctx: CanvasRenderingContext2D;
  visibleBattles: ActiveBattle[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  projection: GeoProjection;
  transform: { x: number; y: number; k: number };
  playerNationId: string;
  nowMs?: number;
}): void {
  const {
    ctx,
    visibleBattles,
    territories,
    nations,
    projection,
    transform,
    playerNationId,
    nowMs = Date.now(),
  } = params;

  const unitScale = computeMapUnitScale(transform.k);
  const isHoi4 = isHoi4HybridMapActive();
  const tSec = nowMs * 0.001;

  for (const btl of visibleBattles) {
    const t = territories[btl.territoryId];
    if (!t) continue;
    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;

    if (isHoi4) {
      const odds = computeHoi4BattleOddsPercent(
        btl.attackerTroops,
        btl.defenderTroops,
        btl.attackerId === playerNationId,
        btl.defenderId === playerNationId
      );
      const r = 11.5;
      ctx.save();
      ctx.translate(sx, sy - 6 * unitScale);
      ctx.scale(unitScale, unitScale);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      ctx.beginPath();
      ctx.arc(0.8, 1.4, r + 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = odds.isWinning ? '#15803d' : '#991b1b';
      ctx.strokeStyle = odds.isWinning ? '#4ade80' : '#f87171';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${odds.pct}`, 0, 0.6);
      ctx.restore();
      continue;
    }

    const attNation =
      nations[btl.attackerId] ??
      (btl.attackerId === REBEL_DEFENDER_ID ? REBEL_UI_NATION : undefined);
    const defNation =
      nations[btl.defenderId] ??
      (btl.defenderId === REBEL_DEFENDER_ID ? REBEL_UI_NATION : undefined);
    const attFlag = attNation?.flagCode || 'SLD';
    const defFlag = defNation?.flagCode || 'SVN';
    const attStr = formatTroopBadgeNumber(btl.attackerTroops, 2.5);
    const defStr = formatTroopBadgeNumber(btl.defenderTroops, 2.5);

    const totalTroops = Math.max(1, btl.attackerTroops + btl.defenderTroops);
    const attRatio = Math.max(
      0.12,
      Math.min(0.88, btl.attackerTroops / totalTroops)
    );

    const pillW = 122;
    const pillH = 23;
    const bx = -pillW / 2;
    const by = -8 - pillH / 2;
    const isPlayerInvolved =
      btl.attackerId === playerNationId || btl.defenderId === playerNationId;
    const clashCycle = (tSec * 2.2) % 1;
    const clashPulse = clashCycle < 0.25 ? Math.sin((clashCycle / 0.25) * Math.PI) : 0;
    const swordSwing = Math.sin(tSec * 6.8) * 0.16;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(unitScale, unitScale);

    // Main dark battle frame with subtle clash-beat border highlight
    ctx.fillStyle = 'rgba(12, 14, 20, 0.96)';
    ctx.strokeStyle = isPlayerInvolved
      ? `rgba(251, 191, 36, ${(0.72 + clashPulse * 0.26).toFixed(3)})`
      : `rgba(226, 232, 240, ${(0.68 + clashPulse * 0.24).toFixed(3)})`;
    ctx.lineWidth = isPlayerInvolved ? 1.4 : 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();

    // Left Attacker Graphical Flag & Right Defender Graphical Flag (cached sprites)
    drawCachedNationFlagOnCanvas(
      ctx,
      bx + 1.5,
      by + 1.5,
      20,
      pillH - 6.5,
      btl.attackerId,
      attFlag,
      attNation?.color || '#DC2626'
    );
    drawCachedNationFlagOnCanvas(
      ctx,
      bx + pillW - 21.5,
      by + 1.5,
      20,
      pillH - 6.5,
      btl.defenderId,
      defFlag,
      defNation?.color || '#2563EB'
    );

    // Attacker Troops vs Defender Troops
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle =
      btl.attackerId === playerNationId ? '#A7F3D0' : '#FECDD3';
    ctx.fillText(attStr, bx + 38, by + 9.5);

    // Animated crossed swords emblem (metallic blades + golden crossguards + clash glint)
    const cy = by + 9.5;
    ctx.save();
    ctx.translate(0, cy);
    ctx.lineCap = 'round';
    // Left blade swinging right
    ctx.save();
    ctx.rotate(swordSwing);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(-4.2, 4.0);
    ctx.lineTo(4.0, -4.2);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4.4, 1.8);
    ctx.lineTo(-1.8, 4.4);
    ctx.stroke();
    ctx.restore();

    // Right blade swinging left
    ctx.save();
    ctx.rotate(-swordSwing);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(4.2, 4.0);
    ctx.lineTo(-4.0, -4.2);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4.4, 1.8);
    ctx.lineTo(1.8, 4.4);
    ctx.stroke();
    ctx.restore();

    // Periodic white-gold steel clash spark right at the sword intersection
    if (clashPulse > 0.08) {
      ctx.fillStyle = `rgba(254, 240, 138, ${(clashPulse * 0.95).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, -0.3, 1.4 + clashPulse * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#A7F3D0' : '#E2E8F0';
    ctx.fillText(defStr, bx + pillW - 38, by + 9.5);

    // Bottom Tug-of-War Balance Bar with live clash spark seam
    const barY = by + pillH - 4.2;
    const barW = pillW - 4;
    const attBarW = Math.round(barW * attRatio);

    ctx.fillStyle =
      btl.attackerId === playerNationId ? '#10B981' : '#EF4444';
    ctx.fillRect(bx + 2, barY, attBarW, 2.7);

    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#10B981' : '#3B82F6';
    ctx.fillRect(bx + 2 + attBarW, barY, barW - attBarW, 2.7);

    // Animated frontline clash seam marker
    ctx.fillStyle = `rgba(255, 251, 235, ${(0.7 + clashPulse * 0.3).toFixed(3)})`;
    ctx.fillRect(bx + 1.5 + attBarW, barY - 0.6, 1.6, 3.9);

    ctx.restore();
  }
}
