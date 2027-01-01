import type { GeoProjection } from 'd3-geo';
import type {
  ActiveBattle,
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  SpeedLevel,
  Territory,
  UnitComposition,
} from '../types/game';
import { getNationModernizedTier } from '../data/world2026Data';
import { computeMapUnitScale } from './labels/mapLabelPolicy';
import {
  isTerritoryInLocalTheater,
  type PlayerTheaterContext,
} from './localTheaterVisibility';
import {
  SOLDIER_25D_BASE_HEIGHT_PX,
  computeSoldier25dAnimPose,
  computeSoldier25dZoomMetrics,
  computeUnitPhaseOffset,
  resolveCapital25dStyle,
  resolveSoldier25dCombatStyle,
  resolveSoldier25dSpriteKey,
  type Soldier25dAnimMode,
} from './soldier25dModel';
import { getPreparedSoldier25dSprite } from './soldier25dAssets';
import { getCapital25dSprite } from './capital25dSprites';
import {
  drawBattleGroundRing,
  drawCombatSmokePlume,
  drawCombatSpark,
  drawCombatTracerAndImpact,
  drawMeleeSlashArc,
} from './soldier25dCombatVfx';

const MAX_25D_SOLDIERS_PER_FRAME = 135;
const MAX_25D_CAPITALS_PER_FRAME = 55;

/** Draws an elliptical grounded contact shadow + subtle nation-colored tabletop tactical ring. */
function drawGroundedMiniatureBase(
  ctx: CanvasRenderingContext2D,
  nationColor: string,
  shadowScale: number,
  isTank: boolean,
  highlighted: boolean,
  sizeRatio: number
): void {
  const rx = (isTank ? 18.5 : 12.2) * shadowScale * sizeRatio;
  const ry = (isTank ? 6.6 : 4.6) * shadowScale * sizeRatio;

  // Soft elliptical ambient contact shadow directly beneath boots/tracks
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 10, 0.54)';
  ctx.beginPath();
  ctx.ellipse(0.7, 0.9, rx * 1.1, ry * 1.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle nation-tinted tactical stand ring (clean tabletop strategy cue)
  ctx.strokeStyle = highlighted ? '#fbbf24' : nationColor || '#d4aa52';
  ctx.globalAlpha = highlighted ? 0.95 : 0.78;
  ctx.lineWidth = highlighted ? 1.8 : 1.25;
  ctx.beginPath();
  ctx.ellipse(0, 0.25, rx * 0.96, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Draws subtle footstep / track dust puffs behind a marching or firing miniature. */
function drawFootDustPuff(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  facingLeft: boolean,
  isTank: boolean
): void {
  if (alpha <= 0.04) return;
  const dir = facingLeft ? 1 : -1;
  ctx.save();
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = '#d8ccb4';
  ctx.beginPath();
  ctx.arc(dir * (isTank ? 11 : 6.5), -1.5, isTank ? 3.2 : 2.1, 0, Math.PI * 2);
  ctx.arc(dir * (isTank ? 15.5 : 9.8), -3.2, isTank ? 2.1 : 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}



/**
 * Draws a single grounded, animated 2.5D era soldier or tank miniature at local (0, 0)
 * where (0, 0) is the exact boot/track contact point directly above an army counter plate.
 */
export function drawSoldier25dMiniature(params: {
  ctx: CanvasRenderingContext2D;
  gameMode: GameModeId;
  tier: number;
  units?: UnitComposition;
  nationColor: string;
  mode: Soldier25dAnimMode;
  nowMs: number;
  seed: string;
  facingLeft: boolean;
  speed: SpeedLevel;
  animated: boolean;
  highlighted?: boolean;
  heightPx?: number;
  sideOffset?: number;
  opponentDistPx?: number;
  onAssetReady?: () => void;
}): boolean {
  const {
    ctx,
    gameMode,
    tier,
    units,
    nationColor,
    mode,
    nowMs,
    seed,
    facingLeft,
    speed,
    animated,
    highlighted = false,
    heightPx = 31,
    sideOffset = 0,
    opponentDistPx,
    onAssetReady,
  } = params;

  const spriteKey = resolveSoldier25dSpriteKey({ gameMode, tier, units });
  const sprite = getPreparedSoldier25dSprite(spriteKey, onAssetReady);
  if (!sprite) return false;

  const isTank = spriteKey === 'tank_armor';
  const combatStyle = resolveSoldier25dCombatStyle(spriteKey);
  const phaseOffset = computeUnitPhaseOffset(seed);
  const pose = computeSoldier25dAnimPose({
    mode,
    nowMs,
    phaseOffset,
    speed,
    isTank,
    animated,
    combatStyle,
    sideOffset,
  });

  const drawH = isTank ? heightPx * 0.88 : heightPx;
  const drawW = drawH * sprite.aspect;
  const sizeRatio = Math.max(0.55, heightPx / SOLDIER_25D_BASE_HEIGHT_PX);

  ctx.save();
  drawGroundedMiniatureBase(ctx, nationColor, pose.shadowScale, isTank, highlighted, sizeRatio);
  drawFootDustPuff(ctx, pose.dustPuffAlpha, facingLeft, isTank);

  const dir = facingLeft ? -1 : 1;
  const offsetX = (pose.recoilX + pose.hitFlinchX) * dir * sizeRatio;
  ctx.translate(offsetX, pose.bobY * sizeRatio);
  ctx.scale(dir * pose.scaleX, pose.scaleY);
  ctx.rotate(pose.leanRad);

  ctx.drawImage(sprite.canvas, -drawW * 0.5, -drawH + 2.0, drawW, drawH);
  ctx.restore();

  if (mode === 'COMBAT' || mode === 'SIEGE') {
    if (pose.smokePuffAlpha > 0.04) {
      drawCombatSmokePlume(ctx, pose.smokePuffAlpha, facingLeft, drawH, combatStyle, offsetX);
    }
    if (pose.slashArcAlpha > 0.04) {
      drawMeleeSlashArc(ctx, pose.slashArcAlpha, pose.slashArcProgress, facingLeft, drawH, offsetX);
    }
    if (pose.muzzleFlashAlpha > 0.05) {
      drawCombatSpark(ctx, pose.muzzleFlashAlpha, facingLeft, drawH, isTank, offsetX);
    }
    if (opponentDistPx && opponentDistPx > 0) {
      drawCombatTracerAndImpact(ctx, pose, facingLeft, opponentDistPx, drawH, combatStyle);
    }
  }
  return true;
}



const centroidProjectionCache = new WeakMap<
  GeoProjection,
  Map<string, [number, number] | null>
>();

/**
 * Renders the 60-FPS animated 2.5D era soldier figurines above visible garrisons
 * and optional sculpted 2.5D capital silhouettes on the live map frame.
 */
export function renderMap25DFiguresLayer(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  projection: GeoProjection;
  gameMode: GameModeId;
  playerNationId: string;
  selectedTerritoryId: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  minArmyZoom: number;
  nowMs: number;
  speed: SpeedLevel;
  smoothArmyAnimations: boolean;
  show25DSoldiers: boolean;
  show25DCapitals: boolean;
  theaterContext?: PlayerTheaterContext;
  onAssetReady?: () => void;
}): void {
  const {
    ctx,
    width,
    height,
    transform,
    territories,
    nations,
    relations,
    wars,
    battles,
    projection,
    gameMode,
    playerNationId,
    selectedTerritoryId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minArmyZoom,
    nowMs,
    speed,
    smoothArmyAnimations,
    show25DSoldiers,
    show25DCapitals,
    theaterContext,
    onAssetReady,
  } = params;

  if (!show25DSoldiers && !show25DCapitals) return;
  const k = transform.k;
  const showSoldiersNow = show25DSoldiers && k >= minArmyZoom;
  const showCapitalsNow = show25DCapitals && k >= Math.max(2.35, minArmyZoom * 0.88);
  if (!showSoldiersNow && !showCapitalsNow) return;

  const battleByTerrId = new Map<string, ActiveBattle>();
  for (const b of battles) {
    if (b?.territoryId) battleByTerrId.set(b.territoryId, b);
  }

  const unitScale = computeMapUnitScale(k);
  const worldScale = unitScale / Math.max(0.0001, k);
  // Shared balanced zoom curve across tactical & deep zoom (25–46 CSS px, never giant or tiny)
  const { figureWorldScale } = computeSoldier25dZoomMetrics(k);
  const pad = 64;

  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(k, k);

  let projCache = centroidProjectionCache.get(projection);
  if (!projCache) {
    projCache = new Map<string, [number, number] | null>();
    centroidProjectionCache.set(projection, projCache);
  }

  let drawnCapitals = 0;
  let drawnSoldiers = 0;

  for (const tid in territories) {
    const t = territories[tid];
    if (!t || !t.centroid || t.ownerId === 'UNCLAIMED') continue;
    const hasGarrison = (t.garrison || 0) > 0;
    const stationedLead = t.stationedArmies?.find((a) => a.troops > 0);
    const activeBattle = battleByTerrId.get(t.id);
    const hasAnyArmy = hasGarrison || Boolean(stationedLead) || Boolean(activeBattle);
    if (!hasAnyArmy && !(showCapitalsNow && t.isCapital)) continue;

    let proj = projCache.get(tid);
    if (proj === undefined) {
      proj = projection(t.centroid) ?? null;
      projCache.set(tid, proj);
    }
    if (!proj) continue;

    const sx = proj[0] * k + transform.x;
    const sy = proj[1] * k + transform.y;
    if (sx < -pad || sx > width + pad || sy < -pad || sy > height + pad) continue;

    const displayOwnerId = hasGarrison ? t.ownerId : stationedLead?.ownerId || t.ownerId;
    const isPlayerOrLocal =
      displayOwnerId === playerNationId ||
      t.ownerId === playerNationId ||
      t.occupiedById === playerNationId ||
      activeBattle?.attackerId === playerNationId ||
      activeBattle?.defenderId === playerNationId;

    const canDrawSoldierForProv =
      showSoldiersNow &&
      hasAnyArmy &&
      drawnSoldiers < MAX_25D_SOLDIERS_PER_FRAME &&
      (!fogOfWarEnabled || isPlayerOrLocal || visibleTerritoryIds.has(t.id)) &&
      (isPlayerOrLocal ||
        !theaterContext ||
        isTerritoryInLocalTheater(t.id, theaterContext));

    // 1. Optional 2.5D Capital Architectural Silhouette
    const willDrawCapital =
      showCapitalsNow && t.isCapital && drawnCapitals < MAX_25D_CAPITALS_PER_FRAME;
    if (willDrawCapital) {
      const style = resolveCapital25dStyle(gameMode, t.ownerId);
      const capSprite = getCapital25dSprite(style);
      if (capSprite) {
        ctx.save();
        ctx.translate(
          proj[0],
          proj[1] - 11.5 * worldScale - (activeBattle && canDrawSoldierForProv ? 14 * figureWorldScale : 0)
        );
        ctx.scale(figureWorldScale, figureWorldScale);
        const capW = 46;
        const capH = 34.5;
        const capShiftX = canDrawSoldierForProv && !activeBattle ? -23 : 0;
        ctx.globalAlpha = activeBattle ? 0.72 : 0.95;
        ctx.drawImage(capSprite, -capW * 0.5 + capShiftX, -capH, capW, capH);
        ctx.restore();
        drawnCapitals++;
      }
    }

    // 2. Animated 2.5D Soldier Miniature(s)
    if (!canDrawSoldierForProv) continue;

    if (activeBattle) {
      const atkNation = nations[activeBattle.attackerId];
      const defNation = nations[activeBattle.defenderId] || nations[displayOwnerId];
      const duelHalfGap = 19;
      const anchorY = proj[1] - 11.5 * worldScale;

      ctx.save();
      ctx.translate(proj[0], anchorY);
      ctx.scale(figureWorldScale, figureWorldScale);
      drawBattleGroundRing(ctx, nowMs, smoothArmyAnimations);
      ctx.restore();

      // Attacker (left, facing right, alternating cycle offset 0)
      ctx.save();
      ctx.translate(proj[0] - duelHalfGap * figureWorldScale, anchorY);
      ctx.scale(figureWorldScale, figureWorldScale);
      const drewAtk = drawSoldier25dMiniature({
        ctx,
        gameMode,
        tier: atkNation ? getNationModernizedTier(atkNation) : 1,
        units: activeBattle.attackerUnits,
        nationColor: atkNation?.color || '#ef4444',
        mode: 'COMBAT',
        nowMs,
        seed: activeBattle.id,
        facingLeft: false,
        speed,
        animated: smoothArmyAnimations,
        highlighted: selectedTerritoryId === t.id,
        heightPx: SOLDIER_25D_BASE_HEIGHT_PX,
        sideOffset: 0,
        opponentDistPx: duelHalfGap * 2,
        onAssetReady,
      });
      ctx.restore();

      // Defender (right, facing left, shared seed + offset 0.5 guarantees exact alternating exchange)
      ctx.save();
      ctx.translate(proj[0] + duelHalfGap * figureWorldScale, anchorY);
      ctx.scale(figureWorldScale, figureWorldScale);
      const drewDef = drawSoldier25dMiniature({
        ctx,
        gameMode,
        tier: defNation ? getNationModernizedTier(defNation) : 1,
        units: activeBattle.defenderUnits || (hasGarrison ? t.units : stationedLead?.units),
        nationColor: t.rebelHeld ? '#dc2626' : defNation?.color || '#3b82f6',
        mode: 'COMBAT',
        nowMs,
        seed: activeBattle.id,
        facingLeft: true,
        speed,
        animated: smoothArmyAnimations,
        highlighted: selectedTerritoryId === t.id,
        heightPx: SOLDIER_25D_BASE_HEIGHT_PX,
        sideOffset: 0.5,
        opponentDistPx: duelHalfGap * 2,
        onAssetReady,
      });
      ctx.restore();

      if (drewAtk || drewDef) drawnSoldiers += 2;
      continue;
    }

    const ownerNation = nations[displayOwnerId];
    if (!ownerNation && !t.rebelHeld) continue;

    const tier = ownerNation ? getNationModernizedTier(ownerNation) : 1;
    const units = hasGarrison ? t.units : stationedLead?.units;
    const animMode: Soldier25dAnimMode = t.siege ? 'SIEGE' : 'IDLE';
    const siegeOrigin = t.siege?.fromTerritoryId ? territories[t.siege.fromTerritoryId] : null;
    const facingLeft =
      siegeOrigin?.centroid && t.centroid
        ? siegeOrigin.centroid[0] < t.centroid[0]
        : (t.centroid[0] || 0) > 42 && !isPlayerOrLocal;
    const soldierShiftX = willDrawCapital ? 21 : 0;
    const ringColor = t.rebelHeld ? '#dc2626' : ownerNation?.color || '#d4aa52';

    ctx.save();
    ctx.translate(
      proj[0] + soldierShiftX * figureWorldScale,
      proj[1] - 11.5 * worldScale
    );
    ctx.scale(figureWorldScale, figureWorldScale);
    const drew = drawSoldier25dMiniature({
      ctx,
      gameMode,
      tier,
      units,
      nationColor: ringColor,
      mode: animMode,
      nowMs,
      seed: `${t.id}_${displayOwnerId}`,
      facingLeft,
      speed,
      animated: smoothArmyAnimations,
      highlighted: selectedTerritoryId === t.id,
      heightPx: SOLDIER_25D_BASE_HEIGHT_PX,
      onAssetReady,
    });
    ctx.restore();

    if (drew) drawnSoldiers++;
  }

  ctx.restore();
}

/**
 * Draws a live marching 2.5D soldier miniature directly above a moving land army plate
 * inside `renderArmyMovementsLayer`'s already-translated local plate coordinate space.
 */
export function drawMarchingSoldier25dOnPlate(params: {
  ctx: CanvasRenderingContext2D;
  gameMode: GameModeId;
  owner: Nation | undefined;
  units?: UnitComposition;
  movementId: string;
  facingLeft: boolean;
  nowMs: number;
  speed: SpeedLevel;
  animated: boolean;
  highlighted: boolean;
  pillH: number;
  zoomK?: number;
  unitScale?: number;
  onAssetReady?: () => void;
}): void {
  const {
    ctx,
    gameMode,
    owner,
    units,
    movementId,
    facingLeft,
    nowMs,
    speed,
    animated,
    highlighted,
    pillH,
    zoomK,
    unitScale,
    onAssetReady,
  } = params;
  if (!owner) return;

  // Match stationary garrison 2.5D soldier height 1:1 in CSS pixels by factoring out plate unitScale
  const resolvedScale =
    unitScale && unitScale > 0
      ? unitScale
      : zoomK && zoomK > 0
      ? computeMapUnitScale(zoomK)
      : 1;
  const { figureScale } = computeSoldier25dZoomMetrics(zoomK ?? 6);
  const plateCompensatedScale = figureScale / Math.max(0.0001, resolvedScale);

  ctx.save();
  ctx.translate(0, -pillH * 0.5 - 2.0);
  ctx.scale(plateCompensatedScale, plateCompensatedScale);
  drawSoldier25dMiniature({
    ctx,
    gameMode,
    tier: getNationModernizedTier(owner),
    units,
    nationColor: owner.color || '#d4aa52',
    mode: 'MARCH',
    nowMs,
    seed: movementId,
    facingLeft,
    speed,
    animated,
    highlighted,
    heightPx: SOLDIER_25D_BASE_HEIGHT_PX,
    onAssetReady,
  });
  ctx.restore();
}
