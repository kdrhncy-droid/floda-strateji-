import { GeoProjection } from 'd3-geo';
import {
  computeNationSupplyNetwork,
  reconstructSupplyLinePath,
  SupplyLineRouteTrace,
} from '../engine/supplyLineEngine';
import { isAtWar } from '../engine/core/diplomacyHelpers';
import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  SeaArmy,
  Territory,
} from '../types/game';
import { getCachedSupplyLineTrace } from './borderGlowGrouping';

export interface WarSupplyLineTarget {
  territoryId: string;
  nationId: string;
  priority: number;
}

export interface CurvedSupplySegment {
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
}

/**
 * Selects the territories whose supply lines should be drawn:
 * 1) Any explicitly selected/active-order army province, AND
 * 2) During active war, the player's front-line / foreign-soil / besieged / unsupplied armies
 *    automatically (capped at 10 highest-priority fronts so the map stays clean).
 */
export function collectWarSupplyLineTargets(params: {
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  playerNationId: string;
  selectedTerritoryId: string | null;
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  transformK: number;
  minArmyZoom: number;
}): WarSupplyLineTarget[] {
  const {
    territories,
    wars,
    playerNationId,
    selectedTerritoryId,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    transformK,
    minArmyZoom,
  } = params;

  const targets = new Map<string, WarSupplyLineTarget>();

  const focusId = armyOrderSourceId || selectedTerritoryId;
  if (focusId) {
    const t = territories[focusId];
    const hasArmy = Boolean(
      t &&
        (t.garrison > 0 || (t.stationedArmies && t.stationedArmies.length > 0))
    );
    if (
      t &&
      hasArmy &&
      (!fogOfWarEnabled ||
        t.ownerId === playerNationId ||
        visibleTerritoryIds.has(t.id))
    ) {
      const playerDet = (t.stationedArmies || []).find(
        (st) => st.ownerId === playerNationId && st.troops > 0
      );
      targets.set(t.id, {
        territoryId: t.id,
        nationId: playerDet ? playerNationId : t.ownerId,
        priority: 100,
      });
    }
  }

  const playerAtWar = wars.some(
    (w) =>
      w.attackers.includes(playerNationId) ||
      w.defenders.includes(playerNationId)
  );
  if (!playerAtWar || transformK < minArmyZoom * 0.78) {
    return Array.from(targets.values());
  }

  const enemyNationIds = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      for (const id of w.defenders) enemyNationIds.add(id);
    } else if (w.defenders.includes(playerNationId)) {
      for (const id of w.attackers) enemyNationIds.add(id);
    }
  }

  for (const id in territories) {
    const t = territories[id];
    if (!t || targets.has(id)) continue;

    const playerDet = (t.stationedArmies || []).find(
      (st) => st.ownerId === playerNationId && st.troops > 0
    );
    const isPlayerOwnArmy =
      t.ownerId === playerNationId &&
      (!t.isOccupied || t.occupiedById === playerNationId) &&
      t.garrison > 0;
    const isPlayerOccupiedArmy =
      t.isOccupied &&
      t.occupiedById === playerNationId &&
      (t.garrison > 0 || Boolean(playerDet));

    if (!playerDet && !isPlayerOwnArmy && !isPlayerOccupiedArmy) continue;

    const onEnemySoil =
      Boolean(playerDet && t.ownerId !== playerNationId) ||
      isPlayerOccupiedArmy;
    const isUnsupplied = (t.unsuppliedDays || 0) > 0;
    const bordersEnemy = t.neighbors.some((nbId) => {
      const nb = territories[nbId];
      if (!nb) return false;
      const ctrl =
        nb.isOccupied && nb.occupiedById ? nb.occupiedById : nb.ownerId;
      return enemyNationIds.has(ctrl) || isAtWar(wars, playerNationId, ctrl);
    });

    if (!onEnemySoil && !isUnsupplied && !bordersEnemy) continue;

    const priority =
      (onEnemySoil ? 60 : 0) + (isUnsupplied ? 30 : 0) + (bordersEnemy ? 15 : 0);
    targets.set(id, {
      territoryId: id,
      nationId: playerNationId,
      priority,
    });
  }

  return Array.from(targets.values())
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 10);
}

/**
 * Computes a graceful quadratic Bezier curve between two projected points, bowing
 * gently outward (especially across maritime/sea-crossing supply hops).
 */
export function computeCurvedSupplySegment(
  pA: [number, number],
  pB: [number, number],
  isLongOrMaritime: boolean
): CurvedSupplySegment {
  const dx = pB[0] - pA[0];
  const dy = pB[1] - pA[1];
  const dist = Math.hypot(dx, dy);
  const mx = (pA[0] + pB[0]) * 0.5;
  const my = (pA[1] + pB[1]) * 0.5;
  if (dist < 1e-3) {
    return { x0: pA[0], y0: pA[1], cx: mx, cy: my, x1: pB[0], y1: pB[1] };
  }
  // Gentle perpendicular bow; maritime/long links arch softly downward/seaward
  const bowRatio = isLongOrMaritime ? 0.17 : 0.09;
  let nx = -dy / dist;
  let ny = dx / dist;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const offset = dist * bowRatio;
  return {
    x0: pA[0],
    y0: pA[1],
    cx: mx + nx * offset,
    cy: my + ny * offset,
    x1: pB[0],
    y1: pB[1],
  };
}

let cachedWarSupplyBatch: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies: SeaArmy[];
  playerNationId: string;
  targetKey: string;
  traces: SupplyLineRouteTrace[];
} | null = null;

function resolveSupplyTraces(params: {
  targets: WarSupplyLineTarget[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies: SeaArmy[];
  playerNationId: string;
}): SupplyLineRouteTrace[] {
  const { targets, territories, nations, relations, wars, seaArmies, playerNationId } = params;
  if (targets.length === 0) return [];

  if (targets.length === 1) {
    const single = getCachedSupplyLineTrace({
      targetTerritoryId: targets[0].territoryId,
      nationId: targets[0].nationId,
      territories,
      nations,
      relations,
      wars,
      seaArmies,
    });
    return single && single.hops.length >= 2 ? [single] : [];
  }

  const targetKey = targets.map((t) => `${t.territoryId}:${t.nationId}`).join(',');
  if (
    cachedWarSupplyBatch &&
    cachedWarSupplyBatch.territories === territories &&
    cachedWarSupplyBatch.nations === nations &&
    cachedWarSupplyBatch.relations === relations &&
    cachedWarSupplyBatch.wars === wars &&
    cachedWarSupplyBatch.seaArmies === seaArmies &&
    cachedWarSupplyBatch.playerNationId === playerNationId &&
    cachedWarSupplyBatch.targetKey === targetKey
  ) {
    return cachedWarSupplyBatch.traces;
  }

  // Fast shared network check for player armies to avoid redundant BFS passes
  const playerNet = computeNationSupplyNetwork({
    nationId: playerNationId,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
  });

  const traces: SupplyLineRouteTrace[] = [];
  for (const tgt of targets) {
    if (tgt.nationId === playerNationId) {
      const isSupplied = playerNet.suppliedTerritoryIds.has(tgt.territoryId);
      if (isSupplied) {
        const hops: string[] = [];
        let cur: string | null | undefined = tgt.territoryId;
        let guard = 0;
        while (cur && guard < 40) {
          hops.push(cur);
          cur = playerNet.parentMap[cur];
          guard++;
        }
        hops.reverse();
        if (hops.length >= 2) {
          traces.push({
            isSupplied: true,
            status: 'SUPPLIED',
            hops,
            unsuppliedDays: 0,
            graceDays: 5,
            moraleCap: 100,
            combatMultiplier: 1,
          });
        }
        continue;
      }
    }

    const traced = reconstructSupplyLinePath({
      targetTerritoryId: tgt.territoryId,
      nationId: tgt.nationId,
      territories,
      nations,
      relations,
      wars,
      seaArmies,
    });
    if (traced && traced.hops.length >= 2) {
      traces.push(traced);
    }
  }

  cachedWarSupplyBatch = {
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    playerNationId,
    targetKey,
    traces,
  };
  return traces;
}

/**
 * Computes the visual midpoint along a rendered supply curve so a severed-link
 * cut-off marker (`✕`) sits cleanly on the dashed path.
 */
export function computeSeveredSupplyMidpoint(
  pts: Array<[number, number]>,
  isLongOrMaritime: boolean
): { x: number; y: number; span: number } | null {
  if (pts.length < 2) return null;
  if (pts.length === 2) {
    const seg = computeCurvedSupplySegment(pts[0], pts[1], isLongOrMaritime);
    const span = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0);
    // Exact quadratic Bezier point at t = 0.5: 0.25*P0 + 0.5*C + 0.25*P1
    return {
      x: 0.25 * seg.x0 + 0.5 * seg.cx + 0.25 * seg.x1,
      y: 0.25 * seg.y0 + 0.5 * seg.cy + 0.25 * seg.y1,
      span,
    };
  }
  const midIdx = Math.floor((pts.length - 1) / 2);
  const a = pts[midIdx];
  const b = pts[Math.min(pts.length - 1, midIdx + 1)];
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (Math.abs(b[0] - a[0]) > 260) return null;
  return {
    x: (a[0] + b[0]) * 0.5,
    y: (a[1] + b[1]) * 0.5,
    span,
  };
}

/**
 * Renders sleek AoH3-style curved dashed wartime supply lines:
 * - Thin curved pale silver-white dashed line when supplied (arching gracefully over sea/land)
 * - Bold crimson-red dashed line with high-contrast backing and midpoint `✕` cut-off node when severed
 */
export function renderWarSupplyLinesLayer(params: {
  ctx: CanvasRenderingContext2D;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies: SeaArmy[];
  projection: GeoProjection;
  playerNationId: string;
  selectedTerritoryId: string | null;
  armyOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  minArmyZoom: number;
}): void {
  const {
    ctx,
    transform,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    projection,
    playerNationId,
    selectedTerritoryId,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minArmyZoom,
  } = params;

  const targets = collectWarSupplyLineTargets({
    territories,
    wars,
    playerNationId,
    selectedTerritoryId,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    transformK: transform.k,
    minArmyZoom,
  });
  if (targets.length === 0) return;

  const traces = resolveSupplyTraces({
    targets,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    playerNationId,
  });
  if (traces.length === 0) return;

  const invK = 1 / Math.max(0.25, transform.k);
  const suppliedDashOn = 4.4 * invK;
  const suppliedDashOff = 4.2 * invK;
  const severedDashOn = 6.2 * invK;
  const severedDashOff = 3.8 * invK;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let tIdx = 0; tIdx < traces.length; tIdx++) {
    const trace = traces[tIdx];
    const pts: Array<{ pt: [number, number]; id: string }> = [];
    for (let i = 0; i < trace.hops.length; i++) {
      const terr = territories[trace.hops[i]];
      if (!terr) continue;
      const p = projection(terr.centroid);
      if (p) pts.push({ pt: p, id: terr.id });
    }
    if (pts.length < 2) continue;

    const isSevered = !trace.isSupplied;
    const isGrace = !isSevered && trace.status === 'GRACE_PERIOD';
    const mainColor = isSevered
      ? 'rgba(248, 64, 64, 0.96)'
      : isGrace
      ? 'rgba(245, 158, 11, 0.90)'
      : 'rgba(228, 236, 245, 0.78)';
    const backingColor = isSevered
      ? 'rgba(34, 4, 8, 0.84)'
      : 'rgba(4, 10, 18, 0.44)';

    const isTwoPointMaritime =
      pts.length === 2
        ? !territories[pts[0].id]?.neighbors.includes(pts[1].id) ||
          Boolean(territories[pts[0].id]?.isCoastal && territories[pts[1].id]?.isCoastal)
        : false;

    const strokeCurvePath = () => {
      ctx.beginPath();
      if (pts.length === 2) {
        const seg = computeCurvedSupplySegment(
          pts[0].pt,
          pts[1].pt,
          isTwoPointMaritime
        );
        ctx.moveTo(seg.x0, seg.y0);
        ctx.quadraticCurveTo(seg.cx, seg.cy, seg.x1, seg.y1);
      } else {
        ctx.moveTo(pts[0].pt[0], pts[0].pt[1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const cur = pts[i].pt;
          const next = pts[i + 1].pt;
          if (Math.abs(next[0] - cur[0]) > 260) {
            ctx.moveTo(next[0], next[1]);
            continue;
          }
          const midX = (cur[0] + next[0]) * 0.5;
          const midY = (cur[1] + next[1]) * 0.5;
          ctx.quadraticCurveTo(cur[0], cur[1], midX, midY);
        }
        const last = pts[pts.length - 1].pt;
        const prev = pts[pts.length - 2].pt;
        if (Math.abs(last[0] - prev[0]) <= 260) {
          ctx.lineTo(last[0], last[1]);
        }
      }
      ctx.stroke();
    };

    ctx.setLineDash(
      isSevered ? [severedDashOn, severedDashOff] : [suppliedDashOn, suppliedDashOff]
    );
    ctx.strokeStyle = backingColor;
    ctx.lineWidth = (isSevered ? 3.5 : 1.95) * invK;
    strokeCurvePath();

    ctx.strokeStyle = mainColor;
    ctx.lineWidth = (isSevered ? 1.9 : 1.05) * invK;
    strokeCurvePath();

    // Draw a crisp crimson cut-off `✕` node at the midpoint of severed supply lines
    if (isSevered) {
      const mid = computeSeveredSupplyMidpoint(
        pts.map((p) => p.pt),
        isTwoPointMaritime
      );
      if (mid && mid.span * transform.k >= 22) {
        ctx.setLineDash([]);
        const r = 5.4 * invK;
        ctx.beginPath();
        ctx.arc(mid.x, mid.y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#991B1B';
        ctx.fill();
        ctx.lineWidth = 1.3 * invK;
        ctx.strokeStyle = '#FEE2E2';
        ctx.stroke();

        const cross = 2.4 * invK;
        ctx.beginPath();
        ctx.moveTo(mid.x - cross, mid.y - cross);
        ctx.lineTo(mid.x + cross, mid.y + cross);
        ctx.moveTo(mid.x + cross, mid.y - cross);
        ctx.lineTo(mid.x - cross, mid.y + cross);
        ctx.lineWidth = 1.45 * invK;
        ctx.strokeStyle = '#FEF2F2';
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}
