import type { GeoProjection } from 'd3-geo';
import { isAtWar } from '../engine/core/diplomacyHelpers';
import type { ActiveWar, Territory } from '../types/game';

export interface FortifiedNode {
  id: string;
  lon: number;
  lat: number;
  ownerId: string;
  fortLevel: number;
  wallHp: number;
  isCapital: boolean;
  isSieged: boolean;
  isBreached: boolean;
  isFrontierWar: boolean;
}

export interface FortifiedChainEdge {
  aId: string;
  bId: string;
  ownerId: string;
  aLon: number;
  aLat: number;
  bLon: number;
  bLat: number;
  maxFortLevel: number;
  minWallHp: number;
  isSieged: boolean;
  isBreached: boolean;
  isPermanentChain: boolean;
}

export interface FortifiedChainGraph {
  nodes: FortifiedNode[];
  edges: FortifiedChainEdge[];
}

const MAX_CHAIN_EDGES = 180;
const MAX_NODE_MARKERS = 420;

function effectiveController(t: Territory): string {
  return t.isOccupied && t.occupiedById ? t.occupiedById : t.ownerId;
}

function buildActiveWarEnemyMap(wars: ActiveWar[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const w of wars) {
    for (const att of w.attackers) {
      let set = map.get(att);
      if (!set) {
        set = new Set<string>();
        map.set(att, set);
      }
      for (const def of w.defenders) set.add(def);
    }
    for (const def of w.defenders) {
      let set = map.get(def);
      if (!set) {
        set = new Set<string>();
        map.set(def, set);
      }
      for (const att of w.attackers) set.add(att);
    }
  }
  return map;
}

/**
 * Pure graph builder for physical stone fortification wall chains and star-fort bastions.
 * Keeps peacetime backwaters clean (zero spaghetti) by showing:
 * - Permanent Maginot-style stone wall chains whenever two adjacent same-owner provinces have fortress >= 2.
 * - Wartime frontier wall chains when adjacent same-owner fortified provinces (fortress >= 1) border an active war enemy.
 * - Individual bastion rings for fortress >= 2, capitals with fortress >= 1, active sieges, or breached walls (< 85 HP).
 */
export function collectFortifiedChainGraph(params: {
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
}): FortifiedChainGraph {
  const {
    territories,
    wars,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
  } = params;

  const enemyMap = wars.length > 0 ? buildActiveWarEnemyMap(wars) : null;
  const visibleCheck = (t: Territory): boolean => {
    if (!fogOfWarEnabled) return true;
    const ctrl = effectiveController(t);
    return ctrl === playerNationId || visibleTerritoryIds.has(t.id);
  };

  const frontierWarSet = new Set<string>();
  const fortifiedIds: string[] = [];

  for (const id in territories) {
    const t = territories[id];
    if (!t) continue;
    const fortLevel = t.buildings?.fortress || 0;
    if (fortLevel < 1) continue;
    if (!visibleCheck(t)) continue;

    fortifiedIds.push(id);

    if (enemyMap && t.neighbors?.length) {
      const ctrl = effectiveController(t);
      const enemies = enemyMap.get(ctrl);
      if (enemies && enemies.size > 0) {
        for (let i = 0; i < t.neighbors.length; i++) {
          const nb = territories[t.neighbors[i]];
          if (!nb) continue;
          const nbCtrl = effectiveController(nb);
          if (
            enemies.has(nbCtrl) ||
            (nbCtrl !== ctrl && isAtWar(wars, ctrl, nbCtrl))
          ) {
            frontierWarSet.add(id);
            break;
          }
        }
      }
    }
  }

  const edgeCandidates: FortifiedChainEdge[] = [];
  const connectedNodeIds = new Set<string>();
  const seenEdges = new Set<string>();

  for (let i = 0; i < fortifiedIds.length; i++) {
    const aId = fortifiedIds[i];
    const a = territories[aId];
    if (!a || !a.neighbors?.length) continue;
    const aCtrl = effectiveController(a);
    const aFort = a.buildings?.fortress || 0;
    const aIsFrontier = frontierWarSet.has(aId);
    const aWallHp = a.castleWallHp ?? 100;

    for (let j = 0; j < a.neighbors.length; j++) {
      const bId = a.neighbors[j];
      const b = territories[bId];
      if (!b) continue;
      const bFort = b.buildings?.fortress || 0;
      if (bFort < 1) continue;
      if (!visibleCheck(b)) continue;

      const bCtrl = effectiveController(b);
      if (bCtrl !== aCtrl) continue;

      const edgeKey = aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
      if (seenEdges.has(edgeKey)) continue;

      const isPermanentChain = aFort >= 2 && bFort >= 2;
      const isFrontierChain =
        aIsFrontier && frontierWarSet.has(bId) && (aFort >= 1 && bFort >= 1);

      if (!isPermanentChain && !isFrontierChain) continue;
      seenEdges.add(edgeKey);

      const bWallHp = b.castleWallHp ?? 100;
      const minWallHp = Math.min(aWallHp, bWallHp);
      const isSieged = Boolean(a.siege || b.siege);

      edgeCandidates.push({
        aId,
        bId,
        ownerId: aCtrl,
        aLon: a.centroid[0],
        aLat: a.centroid[1],
        bLon: b.centroid[0],
        bLat: b.centroid[1],
        maxFortLevel: Math.max(aFort, bFort),
        minWallHp,
        isSieged,
        isBreached: minWallHp < 65,
        isPermanentChain,
      });
      connectedNodeIds.add(aId);
      connectedNodeIds.add(bId);
    }
  }

  edgeCandidates.sort((ea, eb) => {
    const scoreA =
      (ea.ownerId === playerNationId ? 100 : 0) +
      (ea.isSieged ? 60 : 0) +
      (ea.isPermanentChain ? 40 : 0) +
      ea.maxFortLevel * 8;
    const scoreB =
      (eb.ownerId === playerNationId ? 100 : 0) +
      (eb.isSieged ? 60 : 0) +
      (eb.isPermanentChain ? 40 : 0) +
      eb.maxFortLevel * 8;
    return scoreB - scoreA;
  });

  const edges =
    edgeCandidates.length > MAX_CHAIN_EDGES
      ? edgeCandidates.slice(0, MAX_CHAIN_EDGES)
      : edgeCandidates;

  const nodes: FortifiedNode[] = [];
  for (let i = 0; i < fortifiedIds.length; i++) {
    const id = fortifiedIds[i];
    const t = territories[id];
    if (!t) continue;
    const fortLevel = t.buildings?.fortress || 0;
    const wallHp = t.castleWallHp ?? 100;
    const isSieged = Boolean(t.siege);
    const isFrontierWar = frontierWarSet.has(id);
    const include =
      fortLevel >= 2 ||
      connectedNodeIds.has(id) ||
      isSieged ||
      wallHp < 85 ||
      (t.isCapital && fortLevel >= 1);

    if (!include) continue;

    nodes.push({
      id,
      lon: t.centroid[0],
      lat: t.centroid[1],
      ownerId: effectiveController(t),
      fortLevel,
      wallHp,
      isCapital: Boolean(t.isCapital),
      isSieged,
      isBreached: wallHp < 65,
      isFrontierWar,
    });
  }

  nodes.sort((na, nb) => {
    const scoreA =
      (na.ownerId === playerNationId ? 100 : 0) +
      (na.isSieged ? 80 : 0) +
      (connectedNodeIds.has(na.id) ? 45 : 0) +
      na.fortLevel * 12 +
      (na.isCapital ? 10 : 0);
    const scoreB =
      (nb.ownerId === playerNationId ? 100 : 0) +
      (nb.isSieged ? 80 : 0) +
      (connectedNodeIds.has(nb.id) ? 45 : 0) +
      nb.fortLevel * 12 +
      (nb.isCapital ? 10 : 0);
    return scoreB - scoreA;
  });

  return {
    nodes:
      nodes.length > MAX_NODE_MARKERS ? nodes.slice(0, MAX_NODE_MARKERS) : nodes,
    edges,
  };
}

let cachedGraph: {
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIdsRef: Set<string>;
  visibleSize: number;
  graph: FortifiedChainGraph;
} | null = null;

function getCachedFortifiedChainGraph(params: {
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
}): FortifiedChainGraph {
  if (
    cachedGraph &&
    cachedGraph.territories === params.territories &&
    cachedGraph.wars === params.wars &&
    cachedGraph.playerNationId === params.playerNationId &&
    cachedGraph.fogOfWarEnabled === params.fogOfWarEnabled &&
    cachedGraph.visibleTerritoryIdsRef === params.visibleTerritoryIds &&
    cachedGraph.visibleSize === params.visibleTerritoryIds.size
  ) {
    return cachedGraph.graph;
  }

  const graph = collectFortifiedChainGraph(params);
  cachedGraph = {
    territories: params.territories,
    wars: params.wars,
    playerNationId: params.playerNationId,
    fogOfWarEnabled: params.fogOfWarEnabled,
    visibleTerritoryIdsRef: params.visibleTerritoryIds,
    visibleSize: params.visibleTerritoryIds.size,
    graph,
  };
  return graph;
}

/**
 * Draws a crisp Vauban star-fort polygon (Lv.2+) or octagonal stone bastion ring (Lv.1).
 */
function traceBastionPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number
): void {
  const total = points * 2;
  ctx.beginPath();
  for (let i = 0; i < total; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/**
 * Renders physical stone fortification wall chains (connecting adjacent fortified provinces)
 * and star-fort bastion markers on the world map canvas.
 * Runs in <0.15ms per frame using the cached graph.
 */
export function renderFortificationChainLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  projection: GeoProjection;
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  minFortZoom?: number;
}): { drawnEdges: number; drawnNodes: number } {
  const {
    ctx,
    width,
    height,
    transform,
    territories,
    wars,
    projection,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minFortZoom = 2.05,
  } = params;

  if (transform.k < minFortZoom) {
    return { drawnEdges: 0, drawnNodes: 0 };
  }

  const graph = getCachedFortifiedChainGraph({
    territories,
    wars,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
  });

  if (graph.edges.length === 0 && graph.nodes.length === 0) {
    return { drawnEdges: 0, drawnNodes: 0 };
  }

  const invK = 1 / Math.max(0.25, transform.k);
  const pad = 32;
  const isOnScreen = (sx: number, sy: number) =>
    sx >= -pad && sx <= width + pad && sy >= -pad && sy <= height + pad;

  let drawnEdges = 0;
  let drawnNodes = 0;

  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // 1. Stone Wall Chain Links between adjacent fortified provinces
  for (let i = 0; i < graph.edges.length; i++) {
    const edge = graph.edges[i];
    const pA = projection([edge.aLon, edge.aLat]);
    const pB = projection([edge.bLon, edge.bLat]);
    if (!pA || !pB) continue;

    // Skip antimeridian wrap links
    if (Math.abs(pB[0] - pA[0]) > 240) continue;

    const sxA = pA[0] * transform.k + transform.x;
    const syA = pA[1] * transform.k + transform.y;
    const sxB = pB[0] * transform.k + transform.x;
    const syB = pB[1] * transform.k + transform.y;
    if (!isOnScreen(sxA, syA) && !isOnScreen(sxB, syB)) continue;

    const dx = pB[0] - pA[0];
    const dy = pB[1] - pA[1];
    const worldLen = Math.hypot(dx, dy);
    const screenLen = worldLen * transform.k;
    if (screenLen < 12) continue;

    const nx = -dy / worldLen;
    const ny = dx / worldLen;

    // Ground shadow casing
    ctx.beginPath();
    ctx.moveTo(pA[0], pA[1]);
    ctx.lineTo(pB[0], pB[1]);
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.72)';
    ctx.lineWidth = (edge.maxFortLevel >= 3 ? 5.6 : 4.4) * invK;
    ctx.stroke();

    // Carved stone rampart body (dashed fracture if breached by siege)
    ctx.beginPath();
    ctx.moveTo(pA[0], pA[1]);
    ctx.lineTo(pB[0], pB[1]);
    if (edge.isBreached) {
      ctx.setLineDash([5.5 * invK, 3.8 * invK]);
      ctx.strokeStyle = edge.isSieged
        ? 'rgba(239, 104, 84, 0.90)'
        : 'rgba(176, 152, 128, 0.78)';
    } else if (edge.isPermanentChain) {
      ctx.setLineDash([]);
      ctx.strokeStyle =
        edge.maxFortLevel >= 3
          ? 'rgba(224, 211, 186, 0.92)'
          : 'rgba(198, 188, 170, 0.88)';
    } else {
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(182, 170, 150, 0.72)';
    }
    ctx.lineWidth = (edge.maxFortLevel >= 3 ? 3.1 : 2.35) * invK;
    ctx.stroke();
    ctx.setLineDash([]);

    // Brass ridge accent line on upgraded permanent walls (Lv.2+)
    if (edge.isPermanentChain && !edge.isBreached) {
      ctx.beginPath();
      ctx.moveTo(pA[0], pA[1]);
      ctx.lineTo(pB[0], pB[1]);
      ctx.strokeStyle =
        edge.maxFortLevel >= 3
          ? 'rgba(232, 193, 104, 0.78)'
          : 'rgba(196, 160, 92, 0.56)';
      ctx.lineWidth = 0.85 * invK;
      ctx.stroke();
    }

    // Perpendicular battlement merlons / tower ticks along the wall
    const merlonSpacingPx = 11;
    const merlonCount = Math.min(18, Math.max(2, Math.floor(screenLen / merlonSpacingPx)));
    const tickHalf = (edge.maxFortLevel >= 3 ? 3.1 : 2.4) * invK;
    ctx.beginPath();
    for (let m = 1; m < merlonCount; m++) {
      const t = m / merlonCount;
      // Leave visible gap in the middle when heavily breached
      if (edge.isBreached && t > 0.4 && t < 0.6) continue;
      const mx = pA[0] + dx * t;
      const my = pA[1] + dy * t;
      ctx.moveTo(mx - nx * tickHalf, my - ny * tickHalf);
      ctx.lineTo(mx + nx * tickHalf, my + ny * tickHalf);
    }
    ctx.strokeStyle = edge.isSieged
      ? 'rgba(252, 165, 165, 0.85)'
      : 'rgba(42, 34, 24, 0.82)';
    ctx.lineWidth = 1.2 * invK;
    ctx.stroke();

    drawnEdges += 1;
  }

  // 2. Vauban Star-Fort & Stone Citadel Bastion Rings
  const zoomScale = Math.min(1.22, Math.max(0.76, transform.k / 5.5));
  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i];
    const pt = projection([node.lon, node.lat]);
    if (!pt) continue;

    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (!isOnScreen(sx, sy)) continue;

    const isStarFort = node.fortLevel >= 2;
    const starPoints = node.fortLevel >= 3 ? 8 : isStarFort ? 6 : 8;
    const baseOuter = isStarFort
      ? (node.fortLevel >= 3 ? 10.6 : 9.2)
      : 7.4;
    const outerR = baseOuter * zoomScale * invK;
    const innerR = outerR * (isStarFort ? 0.68 : 0.82);

    traceBastionPolygon(ctx, pt[0], pt[1], outerR, innerR, starPoints);

    // Subtle stone fill with dark ground shadow outline
    ctx.fillStyle = node.isSieged
      ? 'rgba(127, 29, 29, 0.34)'
      : isStarFort
      ? 'rgba(44, 38, 30, 0.44)'
      : 'rgba(34, 30, 24, 0.28)';
    ctx.fill();

    ctx.strokeStyle = 'rgba(20, 16, 11, 0.84)';
    ctx.lineWidth = (isStarFort ? 2.5 : 1.9) * invK;
    ctx.stroke();

    ctx.strokeStyle = node.isSieged
      ? '#f87171'
      : node.isBreached
      ? '#fb923c'
      : node.fortLevel >= 3
      ? '#e8c168'
      : isStarFort
      ? '#d8cbb5'
      : 'rgba(216, 203, 181, 0.68)';
    ctx.lineWidth = (isStarFort ? 1.2 : 0.95) * invK;
    ctx.stroke();

    // Small crimson breach arc on damaged walls
    if (node.isBreached) {
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], outerR * 1.12, -Math.PI * 0.25, Math.PI * 0.25);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
      ctx.lineWidth = 1.5 * invK;
      ctx.stroke();
    }

    drawnNodes += 1;
  }

  ctx.restore();
  return { drawnEdges, drawnNodes };
}
