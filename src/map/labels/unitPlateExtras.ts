import { GameModeId, Nation, Territory } from '../../types/game';
import {
  computeProductionBadgeLayout,
  drawOnMapProductionBadge,
  resolveBuildingProductionImageUrl,
  resolveRecruitProductionImageUrl,
} from '../productionBadgeRenderer';
import {
  ArmyVisibilityZoomThresholds,
  MapLabelThresholds,
  PlacedBox,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderRecruitmentBadgeOnMap,
} from './mapLabelPolicy';

export function drawArmyRecoveryProgressBar(params: {
  ctx: CanvasRenderingContext2D;
  bx: number;
  by: number;
  badgeW: number;
  badgeH: number;
  troops: number;
  recoverTargetTroops: number;
}): void {
  const { ctx, bx, by, badgeW, badgeH, troops, recoverTargetTroops } = params;
  const recRatio = Math.max(0.06, Math.min(1, troops / recoverTargetTroops));
  const ry = by + badgeH + 2;
  const barH = 3.5;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.roundRect(bx, ry, badgeW, barH, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#34D399';
  ctx.beginPath();
  ctx.roundRect(bx + 0.5, ry + 0.5, Math.max(3, (badgeW - 1) * recRatio), barH - 1, 1);
  ctx.fill();
  ctx.restore();
}

export function drawProvinceProductionBadges(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  sx: number;
  sy: number;
  zoomK: number;
  timelapseMode: boolean;
  isPlayerTerritory: boolean;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  labelThresholds: MapLabelThresholds;
  armyThresholds: ArmyVisibilityZoomThresholds;
  placedNameBox: { y1: number; y2: number } | null;
  placedArmyBox: { y1: number; y2: number } | null;
  placedBoxes: PlacedBox[];
  onAssetReady?: () => void;
}): void {
  const {
    ctx,
    territory: t,
    nations,
    playerNationId,
    gameMode,
    sx,
    sy,
    zoomK,
    timelapseMode,
    isPlayerTerritory,
    showConstructionBadgesOnMap,
    showRecruitmentBadgesOnMap,
    placedNameBox,
    placedArmyBox,
    placedBoxes,
    onAssetReady,
  } = params;

  const canShowBuildNow = shouldRenderConstructionBadgeOnMap(
    zoomK,
    showConstructionBadgesOnMap
  );
  const canShowRecruitNow = shouldRenderRecruitmentBadgeOnMap(
    zoomK,
    showRecruitmentBadgesOnMap
  );
  const activeBuild =
    isPlayerTerritory && canShowBuildNow ? t.constructionQueue?.[0] : undefined;
  const activeRecruit =
    isPlayerTerritory && canShowRecruitNow
      ? t.recruitmentQueue?.[0]
      : undefined;

  if (timelapseMode || !isPlayerTerritory || (!activeBuild && !activeRecruit)) {
    return;
  }

  const queueItems: Array<{
    kind: 'BUILD' | 'RECRUIT';
    progressRatio: number;
    imageUrl: string;
  }> = [];

  if (activeBuild) {
    queueItems.push({
      kind: 'BUILD',
      progressRatio: Math.max(
        0.05,
        Math.min(1, activeBuild.progressDays / Math.max(1, activeBuild.totalDays))
      ),
      imageUrl: resolveBuildingProductionImageUrl(
        activeBuild.building,
        activeBuild.specialtyName
      ),
    });
  }
  if (activeRecruit) {
    const playerTier = nations[playerNationId]?.modernizedArmyTier ?? 0;
    queueItems.push({
      kind: 'RECRUIT',
      progressRatio: Math.max(
        0.05,
        Math.min(
          1,
          activeRecruit.progressDays / Math.max(1, activeRecruit.totalDays)
        )
      ),
      imageUrl: resolveRecruitProductionImageUrl(
        activeRecruit,
        gameMode,
        playerTier
      ),
    });
  }

  const layout = computeProductionBadgeLayout({
    sx,
    sy,
    count: queueItems.length,
    zoomK,
    nameBox: placedNameBox,
    armyBox: placedArmyBox,
  });

  placedBoxes.push(layout.bounds);

  queueItems.forEach((qi, qIdx) => {
    const qx = layout.startX + qIdx * (layout.size + layout.itemGap);
    drawOnMapProductionBadge({
      ctx,
      x: qx,
      y: layout.y,
      size: layout.size,
      barH: layout.barH,
      barGap: layout.barGap,
      kind: qi.kind,
      progressRatio: qi.progressRatio,
      imageUrl: qi.imageUrl,
      onAssetReady,
    });
  });
}
