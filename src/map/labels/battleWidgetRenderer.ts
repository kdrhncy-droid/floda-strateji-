import { GeoProjection } from 'd3-geo';
import { ActiveBattle, Nation, Territory } from '../../types/game';
import { REBEL_DEFENDER_ID, REBEL_UI_NATION } from '../../engine/core/rebelHelpers';
import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';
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
}): void {
  const {
    ctx,
    visibleBattles,
    territories,
    nations,
    projection,
    transform,
    playerNationId,
  } = params;

  const unitScale = computeMapUnitScale(transform.k);

  for (const btl of visibleBattles) {
    const t = territories[btl.territoryId];
    if (!t) continue;
    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;

    const attNation =
      nations[btl.attackerId] ??
      (btl.attackerId === REBEL_DEFENDER_ID ? REBEL_UI_NATION : undefined);
    const defNation =
      nations[btl.defenderId] ??
      (btl.defenderId === REBEL_DEFENDER_ID ? REBEL_UI_NATION : undefined);
    const attFlag = (attNation?.flagCode || 'SLD').slice(0, 3);
    const defFlag = (defNation?.flagCode || 'SVN').slice(0, 3);
    const attStr = formatTroopBadgeNumber(btl.attackerTroops, 2.5);
    const defStr = formatTroopBadgeNumber(btl.defenderTroops, 2.5);

    const totalTroops = Math.max(1, btl.attackerTroops + btl.defenderTroops);
    const attRatio = Math.max(
      0.12,
      Math.min(0.88, btl.attackerTroops / totalTroops)
    );

    const pillW = 120;
    const pillH = 22;
    const bx = -pillW / 2;
    const by = -8 - pillH / 2;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(unitScale, unitScale);

    // Main dark battle frame (clean crisp border, no yellow glow)
    ctx.fillStyle = 'rgba(14, 16, 22, 0.96)';
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.lineWidth = 1.25;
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
    ctx.fillText(attStr, bx + 38, by + 9);

    // Crisp crossed swords vector emblem between attacker and defender counts
    const cy = by + 9;
    ctx.save();
    ctx.strokeStyle = '#F87171';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.6, cy + 3.4);
    ctx.lineTo(3.6, cy - 3.4);
    ctx.moveTo(3.6, cy + 3.4);
    ctx.lineTo(-3.6, cy - 3.4);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#A7F3D0' : '#E2E8F0';
    ctx.fillText(defStr, bx + pillW - 38, by + 9);

    // Bottom Tug-of-War Balance Bar
    const barY = by + pillH - 4;
    const barW = pillW - 4;
    const attBarW = Math.round(barW * attRatio);

    ctx.fillStyle =
      btl.attackerId === playerNationId ? '#10B981' : '#EF4444';
    ctx.fillRect(bx + 2, barY, attBarW, 2.5);

    ctx.fillStyle =
      btl.defenderId === playerNationId ? '#10B981' : '#3B82F6';
    ctx.fillRect(bx + 2 + attBarW, barY, barW - attBarW, 2.5);

    ctx.restore();
  }
}
