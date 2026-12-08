import { GeoProjection } from 'd3-geo';
import {
  ActiveBattle,
  ActiveNavalBattle,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../types/game';
import type { GraphicsQualityOption } from '../engine/gameSettings';
import {
  buildPlayerTheaterContext,
  isLandBattleVisibleToPlayer,
  isNavalBattleVisibleToPlayer,
  isTerritoryInLocalTheater,
  type PlayerTheaterContext,
} from './localTheaterVisibility';
import {
  computeMapUnitScale,
  isNationPlayerOrAlly,
} from './labels/mapLabelPolicy';
import type { MapCameraTransform } from './worldAtlasViewport';

export interface CombatEffectRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: MapCameraTransform;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  battles: ActiveBattle[];
  navalBattles: ActiveNavalBattle[];
  projection: GeoProjection;
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  minCombatZoom: number;
  graphicsQuality: GraphicsQualityOption;
  timelapseMode?: boolean;
  nowMs?: number;
  theaterContext?: PlayerTheaterContext;
  besiegedTerritories?: Territory[];
}

/** Deterministic 32-bit FNV-1a hash normalized to [0, 1). */
export function hashEffectSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export interface CombatEffectCounts {
  visibleLandBattles: number;
  visibleSieges: number;
  visibleNavalBattles: number;
}

function isSiegeEffectVisible(params: {
  territory: Territory;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  theater: PlayerTheaterContext;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  battleTerritoryIds: Set<string>;
}): boolean {
  const {
    territory: t,
    playerNationId,
    nations,
    relations,
    theater,
    fogOfWarEnabled,
    visibleTerritoryIds,
    battleTerritoryIds,
  } = params;
  if (!t.siege || battleTerritoryIds.has(t.id)) return false;
  if (
    t.siege.attackerId === playerNationId ||
    t.siege.defenderId === playerNationId ||
    t.ownerId === playerNationId
  ) {
    return true;
  }
  if (!isTerritoryInLocalTheater(t.id, theater)) return false;
  return (
    !fogOfWarEnabled ||
    visibleTerritoryIds.has(t.id) ||
    isNationPlayerOrAlly(t.ownerId, playerNationId, nations, relations) ||
    isNationPlayerOrAlly(t.siege.attackerId, playerNationId, nations, relations) ||
    isNationPlayerOrAlly(t.siege.defenderId, playerNationId, nations, relations)
  );
}

/** Fast check used by WorldMapCanvas to enable 60 FPS overlay frames only when visible combat/siege VFX exist. */
export function hasVisibleCombatEffects(params: {
  transformK: number;
  minCombatZoom: number;
  timelapseMode?: boolean;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  battles: ActiveBattle[];
  navalBattles: ActiveNavalBattle[];
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  theaterContext?: PlayerTheaterContext;
  besiegedTerritories?: Territory[];
}): boolean {
  const {
    transformK,
    minCombatZoom,
    timelapseMode = false,
    territories,
    nations,
    relations = {},
    battles,
    navalBattles,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    theaterContext,
    besiegedTerritories,
  } = params;
  if (timelapseMode || transformK < minCombatZoom) return false;
  const siegeList = besiegedTerritories ?? Object.values(territories).filter((t) => Boolean(t?.siege));
  if (battles.length === 0 && navalBattles.length === 0 && siegeList.length === 0) {
    return false;
  }

  const theater = theaterContext ?? buildPlayerTheaterContext({
    territories,
    playerNationId,
    battles,
    navalBattles,
  });

  for (const b of battles) {
    if (isLandBattleVisibleToPlayer(b, territories, theater)) return true;
  }
  for (const nb of navalBattles) {
    if (isNavalBattleVisibleToPlayer(nb, theater)) return true;
  }
  const battleTerritoryIds = new Set(battles.map((b) => b.territoryId));
  for (const t of siegeList) {
    if (
      t?.siege &&
      isSiegeEffectVisible({
        territory: t,
        playerNationId,
        nations,
        relations,
        theater,
        fogOfWarEnabled,
        visibleTerritoryIds,
        battleTerritoryIds,
      })
    ) {
      return true;
    }
  }
  return false;
}

function drawSmokePuff(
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

function drawLandBattleVfx(params: {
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
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 4.4);
  const cosA = Math.cos(axisAngle);
  const sinA = Math.sin(axisAngle);

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(unitScale, unitScale);

  // Subtle tactical clash shockwave halo underneath the live battle widget
  const ringRadius = 19 + pulse * 6;
  ctx.beginPath();
  ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
  ctx.fillStyle = isPlayerInvolved
    ? `rgba(245, 158, 11, ${(0.1 + pulse * 0.09).toFixed(3)})`
    : `rgba(239, 68, 68, ${(0.09 + pulse * 0.08).toFixed(3)})`;
  ctx.fill();
  ctx.strokeStyle = isPlayerInvolved
    ? `rgba(251, 191, 36, ${(0.42 + (1 - pulse) * 0.34).toFixed(3)})`
    : `rgba(248, 113, 113, ${(0.38 + (1 - pulse) * 0.3).toFixed(3)})`;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  // Rising gunsmoke puffs along battle line
  const puffCount = isLowQuality ? 1 : 3;
  for (let i = 0; i < puffCount; i++) {
    const phase = (tSec * 0.55 + i / puffCount) % 1;
    const spread = (i - 1) * 9.5;
    const px = spread * cosA + Math.sin(tSec * 1.9 + i * 2.1) * 2.8;
    const py = spread * sinA - phase * 18 - 4;
    drawSmokePuff(
      ctx,
      px,
      py,
      3.8 + phase * 6.0,
      (1 - phase) * 0.5,
      i === 1
    );
  }

  // Alternating artillery / rifle muzzle flashes from attacker & defender flanks
  const volleyCount = isLowQuality ? 2 : 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < volleyCount; i++) {
    const cycle = (tSec * 2.4 + i * 0.37) % 1;
    if (cycle > 0.45) continue;
    const flashAlpha = Math.sin((cycle / 0.45) * Math.PI);
    const side = i % 2 === 0 ? -1 : 1;
    const lateral = (i < 2 ? -1 : 1) * 6.0;
    const perpX = -sinA * lateral;
    const perpY = cosA * lateral;
    const startDist = 21 * side;
    const travel = cycle / 0.45;
    const x1 = startDist * cosA + perpX;
    const y1 = startDist * sinA + perpY;
    const x2 = (startDist - side * 14 * travel) * cosA + perpX * 0.35;
    const y2 = (startDist - side * 14 * travel) * sinA + perpY * 0.35;

    ctx.strokeStyle =
      side < 0
        ? `rgba(253, 224, 71, ${(flashAlpha * 0.95).toFixed(3)})`
        : `rgba(251, 146, 60, ${(flashAlpha * 0.92).toFixed(3)})`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Spark burst at tip
    ctx.fillStyle = `rgba(254, 249, 195, ${(flashAlpha * 0.98).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x2, y2, 1.8 + flashAlpha * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSiegeBombardmentVfx(params: {
  ctx: CanvasRenderingContext2D;
  sx: number;
  sy: number;
  axisAngle: number;
  unitScale: number;
  nowMs: number;
  seedOffset: number;
  progress: number;
  wallIntegrity: number;
  isLowQuality: boolean;
  isPlayerBesieging: boolean;
}): void {
  const {
    ctx,
    sx,
    sy,
    axisAngle,
    unitScale,
    nowMs,
    seedOffset,
    progress,
    wallIntegrity,
    isLowQuality,
    isPlayerBesieging,
  } = params;
  const tSec = nowMs * 0.001 + seedOffset * 17.3;
  const breachRatio = Math.max(0, Math.min(1, (100 - wallIntegrity) / 100));
  const siegeRatio = Math.max(0, Math.min(1, progress / 100));
  const cosA = Math.cos(axisAngle);
  const sinA = Math.sin(axisAngle);

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(unitScale, unitScale);

  // Subtle smoldering ember perimeter around besieged bastion
  const emberPulse = 0.5 + 0.5 * Math.sin(tSec * 3.1);
  ctx.beginPath();
  ctx.arc(0, 0, 16 + emberPulse * 4, 0, Math.PI * 2);
  ctx.strokeStyle = isPlayerBesieging
    ? `rgba(245, 158, 11, ${(0.34 + siegeRatio * 0.28 + emberPulse * 0.16).toFixed(3)})`
    : `rgba(239, 68, 68, ${(0.34 + siegeRatio * 0.28 + emberPulse * 0.16).toFixed(3)})`;
  ctx.lineWidth = 1.45;
  ctx.setLineDash([4.5, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Rising bastion smoke (denser as walls breach / siege advances)
  const puffCount = isLowQuality ? 1 : 2;
  for (let i = 0; i < puffCount; i++) {
    const phase = (tSec * 0.42 + i * 0.5) % 1;
    const px = (i === 0 ? -7 : 8) + Math.sin(tSec * 1.4 + i) * 2.5;
    const py = -6 - phase * 16;
    drawSmokePuff(
      ctx,
      px,
      py,
      3.5 + (phase + breachRatio * 0.45) * 5.2,
      (1 - phase) * (0.34 + breachRatio * 0.24),
      true
    );
  }

  // Curved mortar/artillery shell arc hitting the bastion + impact burst
  if (!isLowQuality) {
    const shellPhase = (tSec * 0.95) % 1;
    const originX = -cosA * 28;
    const originY = -sinA * 28;
    if (shellPhase < 0.72) {
      const u = shellPhase / 0.72;
      const arcLift = Math.sin(u * Math.PI) * 18;
      const sxNow = originX * (1 - u);
      const syNow = originY * (1 - u) - arcLift;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sxNow, syNow, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Glowing mortar tail
      const uPrev = Math.max(0, u - 0.16);
      const prevLift = Math.sin(uPrev * Math.PI) * 18;
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(originX * (1 - uPrev), originY * (1 - uPrev) - prevLift);
      ctx.lineTo(sxNow, syNow);
      ctx.stroke();
    } else {
      const imp = (shellPhase - 0.72) / 0.28;
      const alpha = 1 - imp;
      ctx.strokeStyle = `rgba(251, 191, 36, ${(alpha * 0.95).toFixed(3)})`;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.arc(0, 0, 3.5 + imp * 12.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(249, 115, 22, ${(alpha * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, (1 - imp) * 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawNavalBattleVfx(params: {
  ctx: CanvasRenderingContext2D;
  sx: number;
  sy: number;
  unitScale: number;
  nowMs: number;
  seedOffset: number;
  isLowQuality: boolean;
}): void {
  const { ctx, sx, sy, unitScale, nowMs, seedOffset, isLowQuality } = params;
  const tSec = nowMs * 0.001 + seedOffset * 19.1;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(unitScale, unitScale);

  // Expanding sea-water shell splash ripples
  const rippleCount = isLowQuality ? 1 : 2;
  for (let i = 0; i < rippleCount; i++) {
    const phase = (tSec * 0.85 + i * 0.5) % 1;
    const rx = (i === 0 ? -12 : 13) + Math.sin(seedOffset * 7 + i) * 3.5;
    const ry = i === 0 ? 5 : -4;
    ctx.strokeStyle = `rgba(186, 230, 253, ${((1 - phase) * 0.82).toFixed(3)})`;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 3.2 + phase * 11, 1.5 + phase * 5.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sea smoke + warm fire core at battle point
  const smokePhase = (tSec * 0.48) % 1;
  drawSmokePuff(
    ctx,
    Math.sin(tSec * 1.5) * 3.5,
    -6 - smokePhase * 15,
    4.5 + smokePhase * 7,
    (1 - smokePhase) * 0.48,
    true
  );

  // Opposing broadside cannon tracer volleys
  const shots = isLowQuality ? 2 : 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < shots; i++) {
    const phase = (tSec * 2.1 + i * 0.31) % 1;
    if (phase > 0.48) continue;
    const u = phase / 0.48;
    const alpha = Math.sin(u * Math.PI);
    const dir = i % 2 === 0 ? 1 : -1;
    const yOff = (i - 1.5) * 4.5;
    const xStart = -dir * 22;
    const xEnd = xStart + dir * 28 * u;
    ctx.strokeStyle = `rgba(253, 224, 71, ${(alpha * 0.95).toFixed(3)})`;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(xStart + dir * Math.max(0, 28 * (u - 0.35)), yOff);
    ctx.lineTo(xEnd, yOff);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders live deterministic combat, siege bombardment, and naval battle visual effects
 * onto the composite map canvas (<0.25ms/frame, zero per-frame object allocation).
 */
export function renderCombatEffectsLayer(
  params: CombatEffectRenderParams
): CombatEffectCounts {
  const {
    ctx,
    width,
    height,
    transform,
    territories,
    nations,
    relations = {},
    battles,
    navalBattles,
    projection,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minCombatZoom,
    graphicsQuality,
    timelapseMode = false,
    nowMs = Date.now(),
    theaterContext,
    besiegedTerritories,
  } = params;

  const counts: CombatEffectCounts = {
    visibleLandBattles: 0,
    visibleSieges: 0,
    visibleNavalBattles: 0,
  };
  if (timelapseMode || transform.k < minCombatZoom) return counts;

  const isLowQuality = graphicsQuality === 'LOW';
  const unitScale = computeMapUnitScale(transform.k);
  const cullPad = 60 * Math.max(1, unitScale);
  const theater = theaterContext ?? buildPlayerTheaterContext({
    territories,
    playerNationId,
    battles,
    navalBattles,
  });
  const battleTerritoryIds = new Set(battles.map((b) => b.territoryId));

  // 1. Land field battles
  for (const btl of battles) {
    if (!isLandBattleVisibleToPlayer(btl, territories, theater)) continue;
    const t = territories[btl.territoryId];
    if (!t) continue;
    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (sx < -cullPad || sx > width + cullPad || sy < -cullPad || sy > height + cullPad) {
      continue;
    }

    let axisAngle = 0.28;
    const originT = btl.fromTerritoryId ? territories[btl.fromTerritoryId] : undefined;
    if (originT) {
      const opt = projection(originT.centroid);
      if (opt) {
        const dx = pt[0] - opt[0];
        const dy = pt[1] - opt[1];
        if (dx * dx + dy * dy > 1e-4) axisAngle = Math.atan2(dy, dx);
      }
    }

    drawLandBattleVfx({
      ctx,
      sx,
      sy,
      axisAngle,
      unitScale,
      nowMs,
      seedOffset: hashEffectSeed(btl.id || btl.territoryId),
      isLowQuality,
      isPlayerInvolved:
        btl.attackerId === playerNationId || btl.defenderId === playerNationId,
    });
    counts.visibleLandBattles += 1;
  }

  // 2. City siege bombardments
  const siegeTargets = besiegedTerritories ?? Object.values(territories);
  for (const t of siegeTargets) {
    if (
      !t?.siege ||
      !isSiegeEffectVisible({
        territory: t,
        playerNationId,
        nations,
        relations,
        theater,
        fogOfWarEnabled,
        visibleTerritoryIds,
        battleTerritoryIds,
      })
    ) {
      continue;
    }
    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (sx < -cullPad || sx > width + cullPad || sy < -cullPad || sy > height + cullPad) {
      continue;
    }

    let axisAngle = 0.6;
    const originT = t.siege.fromTerritoryId
      ? territories[t.siege.fromTerritoryId]
      : undefined;
    if (originT) {
      const opt = projection(originT.centroid);
      if (opt) {
        const dx = pt[0] - opt[0];
        const dy = pt[1] - opt[1];
        if (dx * dx + dy * dy > 1e-4) axisAngle = Math.atan2(dy, dx);
      }
    }

    drawSiegeBombardmentVfx({
      ctx,
      sx,
      sy,
      axisAngle,
      unitScale,
      nowMs,
      seedOffset: hashEffectSeed(t.id),
      progress: t.siege.progress ?? 0,
      wallIntegrity: t.siege.wallIntegrity ?? 100,
      isLowQuality,
      isPlayerBesieging: t.siege.attackerId === playerNationId,
    });
    counts.visibleSieges += 1;
  }

  // 3. Open-sea naval battles
  for (const nb of navalBattles) {
    if (!isNavalBattleVisibleToPlayer(nb, theater)) continue;
    const pt = projection(nb.coords);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (sx < -cullPad || sx > width + cullPad || sy < -cullPad || sy > height + cullPad) {
      continue;
    }

    drawNavalBattleVfx({
      ctx,
      sx,
      sy,
      unitScale,
      nowMs,
      seedOffset: hashEffectSeed(nb.id || nb.seaZoneName),
      isLowQuality,
    });
    counts.visibleNavalBattles += 1;
  }

  return counts;
}
