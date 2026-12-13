import { GeoProjection } from 'd3-geo';
import {
  ActiveNavalBattle,
  ActiveWar,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import {
  computeFleetStats,
  getTotalShipCount,
} from '../engine/navalFleetEngine';
import { drawNationFlagOnCanvas } from './nationFlagRenderer';
import { getFleetFlagshipArtworkUrl } from '../components/drawers/navalArtwork';
import { computeMapUnitScale } from './labels/mapLabelPolicy';
import {
  buildPlayerTheaterContext,
  isCoordsNearPlayerTheater,
  isNavalBattleVisibleToPlayer,
  type PlayerTheaterContext,
} from './localTheaterVisibility';
import {
  computeArrowheadNeck,
  drawDestinationArrowhead,
  shadeMapHexColor,
} from './movementArrowHelper';

const shipThumbCache = new Map<string, HTMLImageElement | 'LOADING' | 'ERROR'>();
const shipThumbRetryAt = new Map<string, number>();

function getOrLoadShipThumb(
  src: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  const cached = shipThumbCache.get(src);
  if (typeof HTMLImageElement !== 'undefined' && cached instanceof HTMLImageElement) return cached;
  if (cached === 'LOADING' || cached === 'ERROR') return null;
  if (typeof Image === 'undefined') return null;
  if ((shipThumbRetryAt.get(src) ?? 0) > Date.now()) return null;

  shipThumbCache.set(src, 'LOADING');
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    shipThumbRetryAt.delete(src);
    shipThumbCache.set(src, img);
    onLoaded?.();
  };
  img.onerror = () => {
    shipThumbCache.delete(src);
    shipThumbRetryAt.set(src, Date.now() + 1500);
    onLoaded?.();
  };
  img.src = src;
  return null;
}

function isNationHostileToPlayer(
  nationId: string,
  playerNationId: string,
  wars: ActiveWar[]
): boolean {
  if (nationId === playerNationId) return false;
  return wars.some(
    (w) =>
      (w.attackers.includes(playerNationId) && w.defenders.includes(nationId)) ||
      (w.defenders.includes(playerNationId) && w.attackers.includes(nationId))
  );
}

export function isNavalFleetVisible(params: {
  fleet: NavalFleet;
  playerNationId: string;
  territories: Record<string, Territory>;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  zoomK: number;
  minPlayerZoom: number;
  minForeignZoom: number;
  selectedNavalFleetId: string | null;
  theaterContext?: PlayerTheaterContext;
}): boolean {
  const {
    fleet, playerNationId, territories, fogOfWarEnabled, visibleTerritoryIds,
    zoomK, minPlayerZoom, minForeignZoom, selectedNavalFleetId, theaterContext,
  } = params;

  if (getTotalShipCount(fleet.ships) <= 0) return false;
  const isSelected = fleet.id === selectedNavalFleetId;
  const isPlayer = fleet.ownerId === playerNationId;
  const threshold = isPlayer ? minPlayerZoom : minForeignZoom;
  if (!isSelected && zoomK < threshold) return false;

  if (!isPlayer && !isSelected) {
    const theater = theaterContext ?? buildPlayerTheaterContext({ territories, playerNationId });
    if (!isCoordsNearPlayerTheater(fleet.coords, theater)) return false;
  }

  if (!isPlayer && fogOfWarEnabled && visibleTerritoryIds) {
    const reconRadiusSq = 7.5 * 7.5;
    let seen = false;
    for (const tId of visibleTerritoryIds) {
      const t = territories[tId];
      if (!t) continue;
      const dx = t.centroid[0] - fleet.coords[0];
      const dy = t.centroid[1] - fleet.coords[1];
      if (dx * dx + dy * dy <= reconRadiusSq) { seen = true; break; }
    }
    if (!seen) return false;
  }

  return true;
}

interface PositionedNavalFleet {
  fleet: NavalFleet;
  trueSx: number;
  trueSy: number;
  plaqueSx: number;
  plaqueSy: number;
  priority: number;
}

function getFleetRenderPriority(
  fleet: NavalFleet,
  playerNationId: string,
  selectedNavalFleetId: string | null,
  navalFleetOrderSourceId: string | null
): number {
  if (fleet.id === navalFleetOrderSourceId) return 4;
  if (fleet.id === selectedNavalFleetId) return 3;
  if (fleet.ownerId === playerNationId) return 2;
  return 1;
}

function computePositionedNavalFleets(params: {
  navalFleets: NavalFleet[];
  territories: Record<string, Territory>;
  projection: GeoProjection;
  transform: { k: number; x: number; y: number };
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  minPlayerZoom: number;
  minForeignZoom: number;
  selectedNavalFleetId: string | null;
  navalFleetOrderSourceId?: string | null;
  theaterContext?: PlayerTheaterContext;
}): PositionedNavalFleet[] {
  const {
    navalFleets, territories, projection, transform, playerNationId, fogOfWarEnabled,
    visibleTerritoryIds, minPlayerZoom, minForeignZoom, selectedNavalFleetId,
    navalFleetOrderSourceId = null, theaterContext,
  } = params;
  const theater = theaterContext ?? buildPlayerTheaterContext({ territories, playerNationId, navalFleets });
  const { k, x, y } = transform;
  const visible: PositionedNavalFleet[] = [];

  for (const fleet of navalFleets) {
    if (
      !isNavalFleetVisible({
        fleet, playerNationId, territories, fogOfWarEnabled, visibleTerritoryIds,
        zoomK: k, minPlayerZoom, minForeignZoom, selectedNavalFleetId, theaterContext: theater,
      })
    ) {
      continue;
    }
    const pt = projection(fleet.coords);
    if (!pt) continue;
    const sx = pt[0] * k + x;
    const sy = pt[1] * k + y;
    visible.push({
      fleet,
      trueSx: sx,
      trueSy: sy,
      plaqueSx: sx,
      plaqueSy: sy,
      priority: getFleetRenderPriority(
        fleet,
        playerNationId,
        selectedNavalFleetId,
        navalFleetOrderSourceId
      ),
    });
  }

  // Render lowest priority first so player & selected fleets always sit on top
  visible.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.fleet.id.localeCompare(b.fleet.id);
  });

  // Screen-space de-overlap starting from highest priority anchors down so selected/player fleets stay centered on their sea point while neighboring plaques nudge cleanly out of the way
  const unitScale = computeMapUnitScale(k);
  const placed: Array<{ sx: number; sy: number }> = [];
  const candidateOffsets: Array<[number, number]> = [
    [0, 0],
    [0, 23],
    [0, -23],
    [32, 18],
    [-32, 18],
    [0, 44],
    [0, -44],
  ];

  for (let i = visible.length - 1; i >= 0; i--) {
    const item = visible[i];
    let chosenSx = item.trueSx;
    let chosenSy = item.trueSy;
    for (const [ox, oy] of candidateOffsets) {
      const cx = item.trueSx + ox * unitScale;
      const cy = item.trueSy + oy * unitScale;
      const collides = placed.some(
        (p) =>
          Math.abs(p.sx - cx) < 58 * unitScale &&
          Math.abs(p.sy - cy) < 20 * unitScale
      );
      if (!collides) {
        chosenSx = cx;
        chosenSy = cy;
        break;
      }
    }
    item.plaqueSx = chosenSx;
    item.plaqueSy = chosenSy;
    placed.push({ sx: chosenSx, sy: chosenSy });
  }

  return visible;
}

/**
 * Screen-space hit test for clicking any rendered NavalFleet plaque.
 */
export function findNavalFleetAtScreenPoint(params: {
  clickX: number;
  clickY: number;
  navalFleets: NavalFleet[];
  territories: Record<string, Territory>;
  projection: GeoProjection;
  transform: { k: number; x: number; y: number };
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  minPlayerZoom: number;
  minForeignZoom: number;
  selectedNavalFleetId: string | null;
}): NavalFleet | null {
  const {
    clickX,
    clickY,
    navalFleets,
    territories,
    projection,
    transform,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minPlayerZoom,
    minForeignZoom,
    selectedNavalFleetId,
  } = params;

  const positioned = computePositionedNavalFleets({
    navalFleets,
    territories,
    projection,
    transform,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minPlayerZoom,
    minForeignZoom,
    selectedNavalFleetId,
  });

  const hitRadius = Math.max(18, 34 * computeMapUnitScale(transform.k));
  let best: NavalFleet | null = null;
  let bestDistSq = hitRadius * hitRadius;

  // Iterate topmost rendered fleets first so overlapping hits pick the visible top plaque
  for (let i = positioned.length - 1; i >= 0; i--) {
    const item = positioned[i];
    const dx = clickX - item.plaqueSx;
    const dy = clickY - item.plaqueSy;
    const normDistSq = (dx * 0.72) ** 2 + dy ** 2;
    if (normDistSq <= bestDistSq) {
      bestDistSq = normDistSq;
      best = item.fleet;
    }
  }

  return best;
}

/**
 * Renders all NavalFleets and prolonged ActiveNavalBattles onto the world canvas
 * in authentic AoH3 naval plaque style:
 * [ Oil-Painted Ship Thumb | Nation Flag | Deep-Blue Ship Count | Vertical Green HP Bar ]
 */
export function renderNavalFleetsLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  projection: GeoProjection;
  playerNationId: string;
  selectedNavalFleetId: string | null;
  navalFleetOrderSourceId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  minPlayerZoom: number;
  minForeignZoom: number;
  nowMs?: number;
  onAssetReady?: () => void;
  theaterContext?: import('./localTheaterVisibility').PlayerTheaterContext;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    navalFleets,
    navalBattles,
    territories,
    nations,
    wars,
    projection,
    playerNationId,
    selectedNavalFleetId,
    navalFleetOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minPlayerZoom,
    minForeignZoom,
    nowMs = Date.now(),
    onAssetReady,
    theaterContext,
  } = params;

  if ((!navalFleets || navalFleets.length === 0) && (!navalBattles || navalBattles.length === 0)) {
    return;
  }

  const { k, x, y } = transform;
  const unitScale = computeMapUnitScale(k);
  const cullX = 90 * Math.max(1, unitScale);
  const cullY = 60 * Math.max(1, unitScale);
  const activeBattleFleetIds = new Set<string>();
  for (const b of navalBattles) {
    activeBattleFleetIds.add(b.attackerFleetId);
    activeBattleFleetIds.add(b.defenderFleetId);
  }

  const theater = theaterContext ?? buildPlayerTheaterContext({ territories, playerNationId, navalFleets, navalBattles });
  const positioned = computePositionedNavalFleets({
    navalFleets, territories, projection, transform, playerNationId, fogOfWarEnabled,
    visibleTerritoryIds, minPlayerZoom, minForeignZoom, selectedNavalFleetId,
    navalFleetOrderSourceId, theaterContext: theater,
  });

  for (const item of positioned) {
    const { fleet, trueSx, trueSy, plaqueSx, plaqueSy } = item;
    const owner = nations[fleet.ownerId];
    if (!owner) continue;

    const pt = projection(fleet.coords);
    if (!pt) continue;
    if (
      trueSx < -cullX ||
      trueSx > width + cullX ||
      trueSy < -cullY ||
      trueSy > height + cullY
    ) {
      // Still draw sailing route if destination is visible
      if (!fleet.movingToCoords) continue;
    }

    const stats = computeFleetStats(fleet, 1);
    const isPlayer = fleet.ownerId === playerNationId;
    const isSelected = fleet.id === selectedNavalFleetId;
    const isOrdering = fleet.id === navalFleetOrderSourceId;
    const isHostile = isNationHostileToPlayer(fleet.ownerId, playerNationId, wars);
    const isInBattle = activeBattleFleetIds.has(fleet.id);

    // 1. Sailing route line (dashed cream/gold nautical wake across all sea waypoints)
    if (fleet.movingToCoords) {
      const routeCoords: [number, number][] = [
        fleet.movingToCoords,
        ...(fleet.seaWaypoints || []),
      ];
      const screenPts: Array<[number, number]> = [];
      for (const wp of routeCoords) {
        const wpt = projection(wp);
        if (wpt) {
          screenPts.push([wpt[0] * k + x, wpt[1] * k + y]);
        }
      }
      if (screenPts.length > 0) {
        const lastPt = screenPts[screenPts.length - 1];
        const prevPt = screenPts.length >= 2 ? screenPts[screenPts.length - 2] : [trueSx, trueSy];
        const segDist = Math.hypot(lastPt[0] - prevPt[0], lastPt[1] - prevPt[1]);
        const headLen = segDist >= 2 ? Math.min(9.5, Math.max(5.5, segDist * 0.52)) : 0;
        const neck = headLen > 0
          ? computeArrowheadNeck(prevPt[0], prevPt[1], lastPt[0], lastPt[1], headLen)
          : null;
        const wakeColor = shadeMapHexColor(
          owner.color || (isPlayer ? '#38bdf8' : isHostile ? '#f87171' : '#94a3b8'),
          1.22
        );

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -((nowMs * 0.018) % 18);
        ctx.beginPath();
        ctx.moveTo(trueSx, trueSy);
        for (let i = 0; i < screenPts.length - 1; i++) {
          ctx.lineTo(screenPts[i][0], screenPts[i][1]);
        }
        ctx.lineTo(neck ? neck.neckX : lastPt[0], neck ? neck.neckY : lastPt[1]);
        ctx.strokeStyle = 'rgba(5, 10, 18, 0.85)';
        ctx.lineWidth = isSelected ? 3.8 : 3.0;
        ctx.stroke();

        ctx.strokeStyle = wakeColor;
        ctx.lineWidth = isSelected ? 2.2 : 1.6;
        ctx.stroke();

        if (headLen > 0) {
          ctx.setLineDash([]);
          drawDestinationArrowhead(
            ctx, prevPt[0], prevPt[1], lastPt[0], lastPt[1], headLen, wakeColor, 1.0
          );
        }
        ctx.restore();
      }
    }

    // 2. Blockade radius projection halo (shown when selected or when an enemy fleet is actively blockading)
    if (isSelected || isOrdering || (isHostile && k >= 2.2)) {
      const edgePt = projection([
        fleet.coords[0] + stats.blockadeRadiusDeg,
        fleet.coords[1],
      ]);
      const radiusPx = edgePt
        ? Math.max(
            26,
            Math.min(180, Math.hypot((edgePt[0] - pt[0]) * k, (edgePt[1] - pt[1]) * k))
          )
        : 38;
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.arc(trueSx, trueSy, radiusPx, 0, Math.PI * 2);
      ctx.fillStyle = isHostile
        ? 'rgba(220, 38, 38, 0.08)'
        : 'rgba(56, 189, 248, 0.08)';
      ctx.fill();
      ctx.strokeStyle = isOrdering
        ? 'rgba(250, 204, 21, 0.9)'
        : isHostile
        ? 'rgba(248, 113, 113, 0.55)'
        : 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = isSelected || isOrdering ? 1.5 : 1.05;
      ctx.stroke();
      ctx.restore();
    }

    // 3. AoH3-style Naval Fleet Plaque: [Ship Painting | Flag | Deep-Blue Count | Vertical HP Bar]
    const plaqueH = isSelected ? 21 : 19;
    const thumbW = isSelected ? 21 : 19;
    const flagW = isSelected ? 23 : 21;
    const countText = String(stats.totalShips);
    ctx.save();
    ctx.translate(plaqueSx, plaqueSy);
    ctx.scale(unitScale, unitScale);
    ctx.font = `700 ${isSelected ? 11.5 : 10.5}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const countTextW = ctx.measureText(countText).width;
    const countW = Math.max(22, Math.ceil(countTextW + 10));
    const barW = 4;
    const totalW = thumbW + flagW + countW + barW;
    const left = Math.round(-totalW / 2);
    const top = Math.round(-plaqueH / 2);

    // Fast crisp drop backdrop (avoids GPU/CPU shadowBlur filter pass on mobile)
    ctx.fillStyle = isSelected ? 'rgba(0, 0, 0, 0.56)' : 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(left, top + 1.5, totalW + 2, plaqueH + 2);

    // Outer frame fill
    ctx.fillStyle = '#0d141c';
    ctx.fillRect(left - 1, top - 1, totalW + 2, plaqueH + 2);

    // 3a. Left slot: Miniature oil-painted warship portrait
    const artUrl = getFleetFlagshipArtworkUrl(fleet);
    const thumbImg = getOrLoadShipThumb(artUrl, onAssetReady);
    if (thumbImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, thumbW, plaqueH);
      ctx.clip();
      ctx.drawImage(thumbImg, left, top, thumbW, plaqueH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#192a3c';
      ctx.fillRect(left, top, thumbW, plaqueH);
      ctx.fillStyle = '#e0b86e';
      ctx.beginPath();
      ctx.moveTo(left + 4, top + plaqueH - 5);
      ctx.lineTo(left + thumbW - 4, top + plaqueH - 5);
      ctx.lineTo(left + thumbW - 6, top + plaqueH - 2);
      ctx.lineTo(left + 6, top + plaqueH - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(left + thumbW * 0.5, top + 3);
      ctx.lineTo(left + thumbW * 0.5, top + plaqueH - 6);
      ctx.lineTo(left + thumbW - 4, top + plaqueH - 7);
      ctx.closePath();
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
    }

    // 3b. Middle slot: Crisp Nation Flag
    drawNationFlagOnCanvas(
      ctx,
      left + thumbW,
      top,
      flagW,
      plaqueH,
      owner.id,
      owner.flagCode,
      owner.color
    );

    // 3c. Right-center slot: Authentic AoH3 Deep Maritime Blue Ship Count Box
    const countX = left + thumbW + flagW;
    const countGrad = ctx.createLinearGradient(countX, top, countX, top + plaqueH);
    if (isHostile) {
      countGrad.addColorStop(0, '#7f1d1d');
      countGrad.addColorStop(1, '#450a0a');
    } else if (isPlayer) {
      countGrad.addColorStop(0, '#1e6394');
      countGrad.addColorStop(1, '#103b5c');
    } else {
      countGrad.addColorStop(0, '#1d4d73');
      countGrad.addColorStop(1, '#112e47');
    }
    ctx.fillStyle = countGrad;
    ctx.fillRect(countX, top, countW, plaqueH);

    // Count label
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(countText, countX + countW / 2, top + plaqueH / 2 + 0.5);

    // 3d. Far-right vertical HP/Morale bar (bright green -> amber -> crimson)
    const barX = countX + countW;
    ctx.fillStyle = '#090d12';
    ctx.fillRect(barX, top, barW, plaqueH);
    const hpRatio = Math.max(0.08, Math.min(1, (fleet.hpPct ?? 100) / 100));
    const fillH = Math.round((plaqueH - 2) * hpRatio);
    ctx.fillStyle =
      hpRatio >= 0.6 ? '#4ade80' : hpRatio >= 0.32 ? '#facc15' : '#ef4444';
    ctx.fillRect(barX + 1, top + plaqueH - 1 - fillH, barW - 2, fillH);

    // Dividers & border stroke
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left + thumbW + 0.5, top);
    ctx.lineTo(left + thumbW + 0.5, top + plaqueH);
    ctx.moveTo(countX + 0.5, top);
    ctx.lineTo(countX + 0.5, top + plaqueH);
    ctx.moveTo(barX + 0.5, top);
    ctx.lineTo(barX + 0.5, top + plaqueH);
    ctx.stroke();

    ctx.strokeStyle = isOrdering
      ? '#facc15'
      : isSelected
      ? '#7dd3fc'
      : isInBattle
      ? '#fb923c'
      : isHostile
      ? '#f87171'
      : 'rgba(202, 161, 90, 0.72)';
    ctx.lineWidth = isSelected || isOrdering ? 1.8 : 1.05;
    ctx.strokeRect(left - 0.5, top - 0.5, totalW + 1, plaqueH + 1);
    ctx.restore();
  }

  // 4. Prolonged ActiveNavalBattle sea-clash marker (only in tactical zoom & player's local theater)
  if (k < minPlayerZoom) return;
  for (const nb of navalBattles) {
    if (!isNavalBattleVisibleToPlayer(nb, theater)) continue;
    const pt = projection(nb.coords);
    if (!pt) continue;
    const sx = pt[0] * k + x;
    const sy = pt[1] * k + y;
    if (sx < -cullY || sx > width + cullY || sy < -cullY || sy > height + cullY) {
      continue;
    }

    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(unitScale, unitScale);
    ctx.beginPath();
    ctx.arc(0, -20, 12 + pulse * 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(249, 115, 22, ${0.18 + pulse * 0.14})`;
    ctx.fill();

    ctx.fillStyle = '#1c120d';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-28, -29, 56, 17, 4);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#fed7aa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DENİZ R${Math.max(1, nb.round || 1)}`, 0, -20);
    ctx.restore();
  }
}
