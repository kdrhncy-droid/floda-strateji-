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
  computeSoldier25dAnimPose,
  computeUnitPhaseOffset,
  resolveCapital25dStyle,
  resolveSoldier25dSpriteKey,
  type Capital25dStyle,
  type Soldier25dAnimMode,
} from './soldier25dModel';
import { getPreparedSoldier25dSprite } from './soldier25dAssets';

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

/** Draws a crisp directional golden-white muzzle flash or melee clash spark during battle/siege. */
function drawCombatSpark(
  ctx: CanvasRenderingContext2D,
  alpha: number,
  facingLeft: boolean,
  spriteH: number,
  isTank: boolean
): void {
  if (alpha <= 0.05) return;
  const dir = facingLeft ? -1 : 1;
  const fx = dir * (isTank ? 16.5 : 12.2);
  const fy = -spriteH * (isTank ? 0.58 : 0.56);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(fx, fy);

  // Outer warm glow halo
  const grad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, isTank ? 7.5 : 5.4);
  grad.addColorStop(0, 'rgba(255, 252, 224, 0.98)');
  grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.78)');
  grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, isTank ? 7.5 : 5.4, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point spark star
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-3.2, 0);
  ctx.lineTo(3.2, 0);
  ctx.moveTo(0, -2.6);
  ctx.lineTo(0, 2.6);
  ctx.stroke();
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
    onAssetReady,
  } = params;

  const spriteKey = resolveSoldier25dSpriteKey({ gameMode, tier, units });
  const sprite = getPreparedSoldier25dSprite(spriteKey, onAssetReady);
  if (!sprite) return false;

  const isTank = spriteKey === 'tank_armor';
  const phaseOffset = computeUnitPhaseOffset(seed);
  const pose = computeSoldier25dAnimPose({
    mode,
    nowMs,
    phaseOffset,
    speed,
    isTank,
    animated,
  });

  const drawH = isTank ? heightPx * 0.88 : heightPx;
  const drawW = drawH * sprite.aspect;
  const sizeRatio = Math.max(0.85, heightPx / 42);

  ctx.save();
  drawGroundedMiniatureBase(ctx, nationColor, pose.shadowScale, isTank, highlighted, sizeRatio);
  drawFootDustPuff(ctx, pose.dustPuffAlpha, facingLeft, isTank);

  const dir = facingLeft ? -1 : 1;
  ctx.translate(pose.recoilX * dir * sizeRatio, pose.bobY * sizeRatio);
  ctx.scale(dir * pose.scaleX, pose.scaleY);
  ctx.rotate(pose.leanRad);

  ctx.drawImage(sprite.canvas, -drawW * 0.5, -drawH + 2.0, drawW, drawH);
  ctx.restore();

  if (pose.muzzleFlashAlpha > 0.05) {
    drawCombatSpark(ctx, pose.muzzleFlashAlpha, facingLeft, drawH, isTank);
  }
  return true;
}

const capitalSpriteCache = new Map<Capital25dStyle, HTMLCanvasElement>();

/** Builds a crisp 2x-oversampled sculpted 2.5D architectural capital silhouette sprite once per style. */
function getCapital25dSprite(style: Capital25dStyle): HTMLCanvasElement | null {
  const existing = capitalSpriteCache.get(style);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 72;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.scale(2, 2); // Crisp 48x36 logical coordinate space at 2x oversampling

  // Soft isometric ground shadow
  ctx.fillStyle = 'rgba(4, 6, 10, 0.42)';
  ctx.beginPath();
  ctx.ellipse(24.5, 32.5, 16.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const stoneDark = '#3a332a';
  const stoneMid = '#8e8372';
  const stoneLight = '#cfc4ae';
  const goldRoof = '#e0b860';
  const slateRoof = '#475569';

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (style === 'OTTOMAN_DOME') {
    // Imperial multi-domed mosque/palace citadel with twin slender minarets
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 1.0;

    // Left & right minarets
    for (const mx of [10, 38]) {
      ctx.fillStyle = stoneLight;
      ctx.fillRect(mx - 1.3, 12, 2.6, 19.5);
      ctx.strokeRect(mx - 1.3, 12, 2.6, 19.5);
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.moveTo(mx - 1.8, 12);
      ctx.lineTo(mx, 5.5);
      ctx.lineTo(mx + 1.8, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Side domes
    for (const dx of [16, 32]) {
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.arc(dx, 22, 4.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Grand central dome
    const domeGrad = ctx.createLinearGradient(17, 11, 31, 23);
    domeGrad.addColorStop(0, '#94a3b8');
    domeGrad.addColorStop(0.55, '#475569');
    domeGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(24, 21.5, 8.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold crescent finial
    ctx.fillStyle = goldRoof;
    ctx.beginPath();
    ctx.arc(24, 11.4, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Limestone base facade + arches
    ctx.fillStyle = stoneLight;
    ctx.fillRect(12.5, 21.5, 23, 10);
    ctx.strokeRect(12.5, 21.5, 23, 10);
    ctx.fillStyle = '#251e16';
    for (const ax of [16.5, 21.5, 26.5, 31.5]) {
      ctx.beginPath();
      ctx.arc(ax, 27.5, 1.4, Math.PI, 0);
      ctx.lineTo(ax + 1.4, 31.5);
      ctx.lineTo(ax - 1.4, 31.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'EAST_ASIAN_PAGODA') {
    // Tiered imperial palace / pagoda roofs with upturned eaves
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 0.95;

    ctx.fillStyle = stoneLight;
    ctx.fillRect(13, 25, 22, 6.5);
    ctx.strokeRect(13, 25, 22, 6.5);

    const tiers = [
      { y: 25, w: 15.5, h: 4.2 },
      { y: 19, w: 12.2, h: 3.8 },
      { y: 13.6, w: 8.6, h: 3.4 },
    ];
    for (const t of tiers) {
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(24 - t.w * 0.55, t.y - 2.6, t.w * 1.1, 2.8);
      ctx.strokeRect(24 - t.w * 0.55, t.y - 2.6, t.w * 1.1, 2.8);

      ctx.fillStyle = goldRoof;
      ctx.beginPath();
      ctx.moveTo(24 - t.w, t.y - 2.2);
      ctx.quadraticCurveTo(24 - t.w * 0.5, t.y - t.h - 1, 24, t.y - t.h - 2.4);
      ctx.quadraticCurveTo(24 + t.w * 0.5, t.y - t.h - 1, 24 + t.w, t.y - 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = goldRoof;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(24, 7.8);
    ctx.lineTo(24, 4.5);
    ctx.stroke();
  } else if (style === 'MODERN_CAPITOL') {
    // Sleek 2.5D modern capital skyline + lit glass towers & neoclassical capitol dome
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 0.9;

    const towers = [
      { x: 10, y: 16, w: 5.5, h: 15.5, c: '#64748b' },
      { x: 32.5, y: 13, w: 5.5, h: 18.5, c: '#475569' },
      { x: 16.5, y: 10, w: 6, h: 21.5, c: '#94a3b8' },
    ];
    for (const tw of towers) {
      ctx.fillStyle = tw.c;
      ctx.fillRect(tw.x, tw.y, tw.w, tw.h);
      ctx.strokeRect(tw.x, tw.y, tw.w, tw.h);
      // Warm lit window bands
      ctx.fillStyle = '#fde68a';
      for (let wy = tw.y + 2.5; wy < 29; wy += 3.2) {
        ctx.fillRect(tw.x + 1.2, wy, tw.w - 2.4, 1.1);
      }
    }

    // Central capitol dome
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(26.5, 22.5, 6.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(19.5, 22.5, 14, 9);
    ctx.strokeRect(19.5, 22.5, 14, 9);
    ctx.fillStyle = goldRoof;
    ctx.fillRect(26, 13.5, 1, 3);
  } else {
    // EUROPEAN_CITADEL: Gothic keep + pointed slate spires + fortified curtain wall
    ctx.strokeStyle = stoneDark;
    ctx.lineWidth = 1.0;

    // Curtain wall base
    ctx.fillStyle = stoneMid;
    ctx.fillRect(10.5, 23, 27, 8.5);
    ctx.strokeRect(10.5, 23, 27, 8.5);

    // Side turrets + slate roofs
    for (const tx of [12.5, 35.5]) {
      ctx.fillStyle = stoneLight;
      ctx.fillRect(tx - 3, 15.5, 6, 16);
      ctx.strokeRect(tx - 3, 15.5, 6, 16);
      ctx.fillStyle = slateRoof;
      ctx.beginPath();
      ctx.moveTo(tx - 3.6, 15.5);
      ctx.lineTo(tx, 8.5);
      ctx.lineTo(tx + 3.6, 15.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Central cathedral keep + tall gilded spire
    ctx.fillStyle = stoneLight;
    ctx.fillRect(19, 13, 10, 18.5);
    ctx.strokeRect(19, 13, 10, 18.5);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(18.2, 13);
    ctx.lineTo(24, 4.5);
    ctx.lineTo(29.8, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Arched keep gate
    ctx.fillStyle = '#1f1912';
    ctx.beginPath();
    ctx.arc(24, 27.5, 2.5, Math.PI, 0);
    ctx.lineTo(26.5, 31.5);
    ctx.lineTo(21.5, 31.5);
    ctx.closePath();
    ctx.fill();
  }

  capitalSpriteCache.set(style, c);
  return c;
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

  const activeBattleTerrIds = new Set<string>();
  for (const b of battles) {
    if (b?.territoryId) activeBattleTerrIds.add(b.territoryId);
  }

  const unitScale = computeMapUnitScale(k);
  const worldScale = unitScale / Math.max(0.0001, k);
  // Dedicated miniature scale with a readable mid-zoom floor (~38–58 CSS px tall on mobile & desktop)
  const figureScale = Math.min(1.16, Math.max(0.72, unitScale * 1.18));
  const figureWorldScale = figureScale / Math.max(0.0001, k);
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
    const hasAnyArmy = hasGarrison || Boolean(stationedLead);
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
      t.occupiedById === playerNationId;

    const canDrawSoldierForProv =
      showSoldiersNow &&
      hasAnyArmy &&
      drawnSoldiers < MAX_25D_SOLDIERS_PER_FRAME &&
      (!fogOfWarEnabled || isPlayerOrLocal || visibleTerritoryIds.has(t.id)) &&
      (isPlayerOrLocal ||
        !theaterContext ||
        isTerritoryInLocalTheater(t.id, theaterContext));

    // 1. Optional 2.5D Capital Architectural Silhouette (sits cleanly above city name; shifts left when garrison stands beside it)
    const willDrawCapital =
      showCapitalsNow && t.isCapital && drawnCapitals < MAX_25D_CAPITALS_PER_FRAME;
    if (willDrawCapital) {
      const style = resolveCapital25dStyle(gameMode, t.ownerId);
      const capSprite = getCapital25dSprite(style);
      if (capSprite) {
        ctx.save();
        ctx.translate(proj[0], proj[1] - 11.5 * worldScale);
        ctx.scale(figureWorldScale, figureWorldScale);
        const capW = 46;
        const capH = 34.5;
        const capShiftX = canDrawSoldierForProv ? -23 : 0;
        ctx.globalAlpha = 0.95;
        ctx.drawImage(capSprite, -capW * 0.5 + capShiftX, -capH, capW, capH);
        ctx.restore();
        drawnCapitals++;
      }
    }

    // 2. Animated 2.5D Era Soldier Miniature standing cleanly above city name & garrison counter plate
    if (!canDrawSoldierForProv) continue;
    const ownerNation = nations[displayOwnerId];
    if (!ownerNation && !t.rebelHeld) continue;

    const tier = ownerNation ? getNationModernizedTier(ownerNation) : 1;
    const units = hasGarrison ? t.units : stationedLead?.units;
    const animMode: Soldier25dAnimMode = activeBattleTerrIds.has(t.id)
      ? 'COMBAT'
      : t.siege
      ? 'SIEGE'
      : 'IDLE';
    const facingLeft = (t.centroid[0] || 0) > 42 && !isPlayerOrLocal;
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
      heightPx: 54,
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
    onAssetReady,
  } = params;
  if (!owner) return;

  ctx.save();
  ctx.translate(0, -pillH * 0.5 - 2.0);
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
    heightPx: 72,
    onAssetReady,
  });
  ctx.restore();
}
