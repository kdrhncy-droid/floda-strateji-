import { GeoProjection } from 'd3-geo';
import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  PendingWarMoveRequest,
  Territory,
} from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import {
  buildPlayerTheaterContext,
  isMovementVisibleToPlayer,
  type PlayerTheaterContext,
} from './localTheaterVisibility';
import { buildWarEnemySet } from './labels/mapLabelPolicy';

export interface CurvedOffensiveArrowGeometry {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  headAngle: number;
  tipX: number;
  tipY: number;
  baseMidX: number;
  baseMidY: number;
  shaftStartX: number;
  shaftStartY: number;
  shaftCtrlX: number;
  shaftCtrlY: number;
  shaftEndX: number;
  shaftEndY: number;
  headLen: number;
  shaftScale: number;
}

export interface BezierPoint {
  x: number;
  y: number;
}

export function evalQuadBezier(
  p0: BezierPoint,
  p1: BezierPoint,
  p2: BezierPoint,
  t: number
): BezierPoint {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
    y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
  };
}

export function evalQuadTangentAngle(
  p0: BezierPoint,
  p1: BezierPoint,
  p2: BezierPoint,
  t: number
): number {
  const inv = 1 - t;
  const tx = 2 * inv * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const ty = 2 * inv * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  return Math.atan2(ty, tx);
}

/**
 * Exact De Casteljau split of quadratic Bezier (p0, p1, p2) onto sub-interval [t0, t1].
 * Guarantees tangent continuity where the curved shaft meets the barbed arrowhead.
 */
export function splitQuadBezierSegment(
  p0: BezierPoint,
  p1: BezierPoint,
  p2: BezierPoint,
  t0: number,
  t1: number
): { s0: BezierPoint; s1: BezierPoint; s2: BezierPoint } {
  const clampedT0 = Math.max(0, Math.min(0.95, t0));
  const clampedT1 = Math.max(clampedT0 + 0.02, Math.min(1, t1));

  // Step 1: Split [0, 1] at t1 -> [0, t1] has control R1
  const r1: BezierPoint = {
    x: (1 - clampedT1) * p0.x + clampedT1 * p1.x,
    y: (1 - clampedT1) * p0.y + clampedT1 * p1.y,
  };
  const r2 = evalQuadBezier(p0, p1, p2, clampedT1);

  // Step 2: Split [0, t1] at u = t0 / t1 -> [t0, t1]
  const u = clampedT1 > 1e-6 ? clampedT0 / clampedT1 : 0;
  const s0 = evalQuadBezier(p0, r1, r2, u);
  const s1: BezierPoint = {
    x: (1 - u) * r1.x + u * r2.x,
    y: (1 - u) * r1.y + u * r2.y,
  };
  return { s0, s1, s2: r2 };
}

/**
 * Pure geometry helper computing a HOI4-style curved quadratic Bezier tactical arrow
 * with clean troop-counter clearance, adaptive scale on short hops, and exact tangent alignment.
 */
export function computeCurvedOffensiveArrowGeometry(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveSign = 1,
  worldUnitScale = 1
): CurvedOffensiveArrowGeometry {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;

  if (dist < 1e-4) {
    return {
      startX: x1,
      startY: y1,
      ctrlX: mx,
      ctrlY: my,
      endX: x2,
      endY: y2,
      headAngle: 0,
      tipX: x2,
      tipY: y2,
      baseMidX: x2,
      baseMidY: y2,
      shaftStartX: x1,
      shaftStartY: y1,
      shaftCtrlX: mx,
      shaftCtrlY: my,
      shaftEndX: x2,
      shaftEndY: y2,
      headLen: 0,
      shaftScale: 1,
    };
  }

  const nx = -dy / dist;
  const ny = dx / dist;
  const arcOffset = Math.min(20, Math.max(3.5, dist * 0.18)) * (curveSign >= 0 ? 1 : -1);
  const ctrlX = mx + nx * arcOffset;
  const ctrlY = my + ny * arcOffset;

  const p0 = { x: x1, y: y1 };
  const p1 = { x: ctrlX, y: ctrlY };
  const p2 = { x: x2, y: y2 };

  // Trim both ends proportionally so arrow emerges cleanly from counter rim & points cleanly at front
  const startPad = Math.min(dist * 0.14, 7.5 * worldUnitScale);
  const tipPad = Math.min(dist * 0.16, 8.5 * worldUnitScale);
  const tStart = Math.max(0.05, Math.min(0.22, startPad / dist));
  const tTip = Math.min(0.95, Math.max(tStart + 0.42, 1 - tipPad / dist));

  const tipPt = evalQuadBezier(p0, p1, p2, tTip);
  const headAngle = evalQuadTangentAngle(p0, p1, p2, tTip);

  // Prevent arrowheads from ballooning past short province hops
  const maxHeadForSpan = dist * (tTip - tStart) * 0.48;
  const desiredHeadLen = 10.5 * worldUnitScale;
  const headLen = Math.max(2.6 * worldUnitScale, Math.min(desiredHeadLen, maxHeadForSpan));
  const shaftScale = Math.max(0.55, Math.min(1.0, headLen / Math.max(1e-4, desiredHeadLen)));

  // Neck attaches along exact curve slightly behind tTip
  const neckFrac = Math.min((tTip - tStart) * 0.52, (headLen * 0.72) / Math.max(dist, 1e-4));
  const tShaftEnd = Math.max(tStart + 0.08, tTip - neckFrac);
  const shaftSeg = splitQuadBezierSegment(p0, p1, p2, tStart, tShaftEnd);

  return {
    startX: x1,
    startY: y1,
    ctrlX,
    ctrlY,
    endX: x2,
    endY: y2,
    headAngle,
    tipX: tipPt.x,
    tipY: tipPt.y,
    baseMidX: shaftSeg.s2.x,
    baseMidY: shaftSeg.s2.y,
    shaftStartX: shaftSeg.s0.x,
    shaftStartY: shaftSeg.s0.y,
    shaftCtrlX: shaftSeg.s1.x,
    shaftCtrlY: shaftSeg.s1.y,
    shaftEndX: shaftSeg.s2.x,
    shaftEndY: shaftSeg.s2.y,
    headLen,
    shaftScale,
  };
}

/**
 * Computes classic HOI4 percentage battle bubble readout (1..99) from attacker vs defender strength.
 */
export function computeHoi4BattleOddsPercent(
  attackerTroops: number,
  defenderTroops: number,
  isPlayerAttacker: boolean,
  isPlayerDefender: boolean
): { pct: number; isWinning: boolean } {
  const att = Math.max(1, attackerTroops);
  const def = Math.max(1, defenderTroops);
  const playerRatio = isPlayerDefender && !isPlayerAttacker
    ? def / (att + def)
    : att / (att + def);
  const pct = Math.max(1, Math.min(99, Math.round(playerRatio * 100)));
  return {
    pct,
    isWinning: pct >= 50,
  };
}

function drawCurvedBattleArrow(
  ctx: CanvasRenderingContext2D,
  geom: CurvedOffensiveArrowGeometry,
  worldUnitScale: number,
  primaryColor: string,
  highlightColor: string,
  dashed = false
): void {
  if (geom.headLen <= 0.1) return;
  const {
    shaftStartX,
    shaftStartY,
    shaftCtrlX,
    shaftCtrlY,
    shaftEndX,
    shaftEndY,
    tipX,
    tipY,
    headAngle,
    headLen,
    shaftScale,
  } = geom;

  const s = worldUnitScale * shaftScale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) {
    ctx.setLineDash([4.2 * s, 3.0 * s]);
  }

  // Dark crisp outer casing matching HOI4 battleplan ribbons
  ctx.beginPath();
  ctx.moveTo(shaftStartX, shaftStartY);
  ctx.quadraticCurveTo(shaftCtrlX, shaftCtrlY, shaftEndX, shaftEndY);
  ctx.lineWidth = 6.2 * s;
  ctx.strokeStyle = 'rgba(7, 10, 16, 0.92)';
  ctx.stroke();

  // Main saturated tactical ribbon
  ctx.beginPath();
  ctx.moveTo(shaftStartX, shaftStartY);
  ctx.quadraticCurveTo(shaftCtrlX, shaftCtrlY, shaftEndX, shaftEndY);
  ctx.lineWidth = 3.8 * s;
  ctx.strokeStyle = primaryColor;
  ctx.stroke();

  // Inner bright spine stripe for legibility over dark terrain
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(shaftStartX, shaftStartY);
  ctx.quadraticCurveTo(shaftCtrlX, shaftCtrlY, shaftEndX, shaftEndY);
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = highlightColor;
  ctx.stroke();

  // Barbed HOI4 arrowhead centered cleanly on tangent at tipPt
  const wingSpread = Math.PI / 5.4;
  const leftWingX = tipX - headLen * Math.cos(headAngle - wingSpread);
  const leftWingY = tipY - headLen * Math.sin(headAngle - wingSpread);
  const rightWingX = tipX - headLen * Math.cos(headAngle + wingSpread);
  const rightWingY = tipY - headLen * Math.sin(headAngle + wingSpread);
  const notchX = tipX - headLen * 0.62 * Math.cos(headAngle);
  const notchY = tipY - headLen * 0.62 * Math.sin(headAngle);

  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(leftWingX, leftWingY);
  ctx.lineTo(notchX, notchY);
  ctx.lineTo(rightWingX, rightWingY);
  ctx.closePath();
  ctx.fillStyle = primaryColor;
  ctx.fill();
  ctx.lineWidth = Math.max(0.8 * s, 1.25 * s);
  ctx.strokeStyle = 'rgba(7, 10, 16, 0.96)';
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders HOI4-inspired tactical map drawings in world space:
 * 1) Active frontline battle borders between war enemies
 * 2) Curved crimson offensive & emerald advance/maneuver plan arrows + multi-leg dashed continuation
 */
export function renderHoi4BattleDrawingsLayer(params: {
  ctx: CanvasRenderingContext2D;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  pendingWarMove: PendingWarMoveRequest | null;
  projection: GeoProjection;
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  classifiedBorders?: ClassifiedBorderMap | null;
  worldUnitScale: number;
  minArmyZoom: number;
  theaterContext?: PlayerTheaterContext;
}): void {
  const {
    ctx,
    transform,
    territories,
    nations,
    wars,
    movements,
    pendingWarMove,
    projection,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    classifiedBorders,
    worldUnitScale,
    minArmyZoom,
    theaterContext,
  } = params;

  const warEnemies = buildWarEnemySet(wars, playerNationId);

  // 1. Crisp crimson-gold war frontline border along provinces adjoining enemy fronts
  if (classifiedBorders && warEnemies.size > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const tid in territories) {
      const t = territories[tid];
      if (!t || t.ownerId !== playerNationId) continue;
      if (fogOfWarEnabled && !visibleTerritoryIds.has(tid)) continue;
      const bordersEnemy = t.neighbors.some((nId) => {
        const nb = territories[nId];
        return nb && warEnemies.has(nb.ownerId);
      });
      if (!bordersEnemy) continue;
      const border = classifiedBorders.get(tid);
      if (!border?.international) continue;
      ctx.lineWidth = 3.2 / transform.k;
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.55)';
      ctx.stroke(border.international);
      ctx.setLineDash([4.2 / transform.k, 3.0 / transform.k]);
      ctx.lineWidth = 1.45 / transform.k;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
      ctx.stroke(border.international);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // 2. Curved planned/active preview arrow if user is picking an attack or march leg
  if (
    pendingWarMove &&
    !pendingWarMove.sourceSeaArmyId &&
    pendingWarMove.fromId &&
    pendingWarMove.toId
  ) {
    const fromT = territories[pendingWarMove.fromId];
    const toT = territories[pendingWarMove.toId];
    const p1 = fromT ? projection(fromT.centroid) : null;
    const p2 = toT ? projection(toT.centroid) : null;
    if (p1 && p2) {
      const isHostile = Boolean(
        toT && (warEnemies.has(toT.ownerId) || toT.ownerId !== playerNationId)
      );
      const geom = computeCurvedOffensiveArrowGeometry(
        p1[0],
        p1[1],
        p2[0],
        p2[1],
        1,
        worldUnitScale
      );
      drawCurvedBattleArrow(
        ctx,
        geom,
        worldUnitScale,
        isHostile ? '#ef4444' : '#22c55e',
        isHostile ? '#fca5a5' : '#86efac',
        true
      );
    }
  }

  if (movements.length === 0 || transform.k < minArmyZoom) return;

  const theater =
    theaterContext ??
    buildPlayerTheaterContext({ territories, playerNationId, movements });

  movements.forEach((mv, idx) => {
    const fromT = territories[mv.fromTerritoryId];
    const toT = territories[mv.toTerritoryId];
    if (!mv.fromCoords && !fromT) return;
    if (!mv.toCoords && !toT) return;
    if (!isMovementVisibleToPlayer(mv, territories, theater)) return;
    if (
      fogOfWarEnabled &&
      mv.ownerId !== playerNationId &&
      !visibleTerritoryIds.has(mv.fromTerritoryId) &&
      !visibleTerritoryIds.has(mv.toTerritoryId)
    ) {
      return;
    }

    const p1 = mv.fromCoords
      ? projection(mv.fromCoords)
      : fromT
      ? projection(fromT.centroid)
      : null;
    const p2 = mv.toCoords
      ? projection(mv.toCoords)
      : toT
      ? projection(toT.centroid)
      : null;
    if (!p1 || !p2) return;

    const targetOwner = toT?.ownerId;
    const isAttackMove =
      Boolean(mv.isAttack) ||
      Boolean(targetOwner && targetOwner !== mv.ownerId && !mv.isRetreating && !nations[mv.ownerId]?.vassalOf);

    const curveSign = idx % 2 === 0 ? 1 : -1;
    const geom = computeCurvedOffensiveArrowGeometry(
      p1[0],
      p1[1],
      p2[0],
      p2[1],
      curveSign,
      worldUnitScale
    );

    const primaryColor = mv.isRetreating
      ? '#f59e0b'
      : isAttackMove
      ? '#dc2626'
      : '#16a34a';
    const highlightColor = mv.isRetreating
      ? '#fde68a'
      : isAttackMove
      ? '#f87171'
      : '#4ade80';

    drawCurvedBattleArrow(
      ctx,
      geom,
      worldUnitScale,
      primaryColor,
      highlightColor,
      Boolean(mv.isRetreating)
    );

    // Multi-waypoint continuation dashed arrows so long operations trace cleanly
    if (mv.routeQueue && mv.routeQueue.length > 0 && !mv.isRetreating) {
      let prevPt = p2;
      for (let wIdx = 0; wIdx < Math.min(4, mv.routeQueue.length); wIdx += 1) {
        const nextTerr = territories[mv.routeQueue[wIdx]];
        const nextPt = nextTerr ? projection(nextTerr.centroid) : null;
        if (!nextPt) continue;
        const nextHostile = Boolean(nextTerr && nextTerr.ownerId !== mv.ownerId);
        const legGeom = computeCurvedOffensiveArrowGeometry(
          prevPt[0],
          prevPt[1],
          nextPt[0],
          nextPt[1],
          curveSign,
          worldUnitScale * 0.85
        );
        drawCurvedBattleArrow(
          ctx,
          legGeom,
          worldUnitScale * 0.85,
          nextHostile ? '#ef4444' : '#22c55e',
          nextHostile ? '#fca5a5' : '#86efac',
          true
        );
        prevPt = nextPt;
      }
    }
  });
}
