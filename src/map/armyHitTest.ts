import { GeoProjection } from 'd3-geo';
import {
  ArmyMovement,
  DiplomaticRelation,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { getProvinceOwnArmies } from '../engine/core/separateArmiesHelpers';
import { REBEL_DEFENDER_ID } from '../engine/core/rebelHelpers';
import {
  ArmyVisibilityZoomThresholds,
  MapLabelThresholds,
  computeMapUnitScale,
  isNationPlayerOrAlly,
  shouldRenderProvinceLabel,
} from './labels/mapLabelPolicy';
import {
  buildPlayerTheaterContext,
  isMovementVisibleToPlayer,
  isTerritoryInLocalTheater,
} from './localTheaterVisibility';

export interface HitProvinceArmyPlate {
  territoryId: string;
  stackId: string | null;
  ownerId: string;
  isStationed: boolean;
  troops: number;
  stackIndex: number;
  totalStacks: number;
}

/**
 * Screen-space hit-test for marching land armies (`ArmyMovement`) floating on the map
 * (including between provinces, over borders, or over water crossings).
 */
export function findMarchingArmyAtScreenPoint(params: {
  clickX: number;
  clickY: number;
  movements: ArmyMovement[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  projection: GeoProjection;
  transform: { k: number; x: number; y: number };
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  minArmyZoom: number;
  interpolatedProgress?: Record<string, number>;
}): ArmyMovement | null {
  const {
    clickX,
    clickY,
    movements,
    territories,
    nations,
    relations,
    projection,
    transform,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    minArmyZoom,
    interpolatedProgress,
  } = params;

  if (!movements || movements.length === 0 || transform.k < minArmyZoom) {
    return null;
  }

  const unitScale = computeMapUnitScale(transform.k);
  const overlapRadius = 14 * unitScale;
  const halfW = Math.max(14, (62 * unitScale) / 2 + 3.5);
  const halfH = Math.max(8, (19 * unitScale) / 2 + 3.5);

  const isPlayerOrAlly = (nationId: string | undefined): boolean =>
    isNationPlayerOrAlly(nationId, playerNationId, nations, relations);
  const playerTheater = buildPlayerTheaterContext({
    territories,
    playerNationId,
    movements,
  });

  const renderedPlates: Array<{
    mv: ArmyMovement;
    sx: number;
    sy: number;
    baseSy: number;
    edgeKey: string;
  }> = [];

  for (const mv of movements) {
    const fromT = territories[mv.fromTerritoryId];
    const toT = territories[mv.toTerritoryId];
    if (!mv.fromCoords && !fromT) continue;
    if (!mv.toCoords && !toT) continue;

    const involvesPlayerOrAlly =
      isPlayerOrAlly(mv.ownerId) ||
      isPlayerOrAlly(fromT?.ownerId) ||
      isPlayerOrAlly(toT?.ownerId);
    if (!involvesPlayerOrAlly || !isMovementVisibleToPlayer(mv, territories, playerTheater)) {
      continue;
    }

    if (
      fogOfWarEnabled &&
      visibleTerritoryIds &&
      !isPlayerOrAlly(mv.ownerId) &&
      !visibleTerritoryIds.has(mv.fromTerritoryId) &&
      !visibleTerritoryIds.has(mv.toTerritoryId)
    ) {
      continue;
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
    if (!p1 || !p2) continue;

    const displayProgress = Math.max(
      0,
      Math.min(100, interpolatedProgress?.[mv.id] ?? mv.progress)
    );
    const curX = p1[0] + (p2[0] - p1[0]) * (displayProgress / 100);
    const curY = p1[1] + (p2[1] - p1[1]) * (displayProgress / 100);
    const screenX = curX * transform.k + transform.x;
    const screenY = curY * transform.k + transform.y;

    const edgeKey = `${mv.fromTerritoryId}->${mv.toTerritoryId}`;
    let stackIndex = 0;
    for (const prev of renderedPlates) {
      if (prev.edgeKey !== edgeKey) continue;
      const dx = screenX - prev.sx;
      const dy = screenY - prev.baseSy;
      if (dx * dx + dy * dy < overlapRadius * overlapRadius) {
        stackIndex++;
      }
    }
    const stackedSy = screenY + stackIndex * 19 * unitScale;
    renderedPlates.push({
      mv,
      sx: screenX,
      sy: stackedSy,
      baseSy: screenY,
      edgeKey,
    });
  }

  let best: ArmyMovement | null = null;
  let bestDistSq = Infinity;
  // Check topmost drawn plates first
  for (let i = renderedPlates.length - 1; i >= 0; i--) {
    const item = renderedPlates[i];
    const dx = Math.abs(clickX - item.sx);
    const dy = Math.abs(clickY - item.sy);
    if (dx <= halfW && dy <= halfH) {
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item.mv;
      }
    }
  }

  return best;
}

/**
 * Screen-space hit-test for stationary land army plates (including vertically stacked
 * separate armies that extend above a province centroid or over coastal water).
 */
export function findProvinceArmyPlateAtScreenPoint(params: {
  clickX: number;
  clickY: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  warEnemySet: Set<string>;
  projection: GeoProjection;
  transform: { k: number; x: number; y: number };
  playerNationId: string;
  selectedTerritoryId: string | null;
  mapMode: MapMode;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds?: Set<string>;
  labelThresholds: MapLabelThresholds;
  armyThresholds: ArmyVisibilityZoomThresholds;
}): HitProvinceArmyPlate | null {
  const {
    clickX,
    clickY,
    territories,
    nations,
    relations,
    warEnemySet,
    projection,
    transform,
    playerNationId,
    selectedTerritoryId,
    mapMode,
    fogOfWarEnabled,
    visibleTerritoryIds,
    labelThresholds,
    armyThresholds,
  } = params;

  if (
    transform.k < armyThresholds.playerArmyMinZoom ||
    mapMode === 'RESOURCES' ||
    mapMode === 'ECONOMIC'
  ) {
    return null;
  }

  const unitScale = computeMapUnitScale(transform.k);
  const badgeH = 18;
  const stackStepY = badgeH + 2.5;
  const halfH = Math.max(7, (badgeH * unitScale) / 2 + 2);
  const halfW = Math.max(14, (60 * unitScale) / 2 + 3);

  let best: HitProvinceArmyPlate | null = null;
  let bestDistSq = Infinity;
  const plateTheater = buildPlayerTheaterContext({
    territories,
    playerNationId,
  });

  for (const t of Object.values(territories)) {
    if (!t || !t.centroid) continue;
    const isPlayerTerritory = t.ownerId === playerNationId;
    const isEnemy = !isPlayerTerritory && warEnemySet.has(t.ownerId);
    const isAlliedOrVassal =
      !isPlayerTerritory &&
      isNationPlayerOrAlly(t.ownerId, playerNationId, nations, relations);
    const isInLocalTheater =
      isPlayerTerritory || isTerritoryInLocalTheater(t.id, plateTheater);
    const hasIntel =
      isInLocalTheater &&
      (!fogOfWarEnabled || Boolean(visibleTerritoryIds?.has(t.id)));
    const isSelected = t.id === selectedTerritoryId;

    const garrison = t.garrison || 0;
    const stationedList = (t.stationedArmies || []).filter(
      (st) =>
        st &&
        st.troops > 0 &&
        (st.ownerId === playerNationId ||
          (isInLocalTheater &&
            (hasIntel ||
              isNationPlayerOrAlly(st.ownerId, playerNationId, nations, relations))))
    );
    if (garrison <= 0 && stationedList.length === 0) continue;

    const isRebelProvince = Boolean(t.rebelHeld);
    const canShowLocalGarrison =
      (isPlayerTerritory || isInLocalTheater) &&
      (isRebelProvince
        ? isPlayerTerritory ||
          (hasIntel &&
            (isSelected || transform.k >= armyThresholds.enemyBorderArmyMinZoom))
        : isPlayerTerritory ||
          isAlliedOrVassal ||
          (hasIntel &&
            (isSelected ||
              (isEnemy && transform.k >= armyThresholds.enemyBorderArmyMinZoom) ||
              transform.k >= armyThresholds.foreignArmyMinZoom)));
    if (!canShowLocalGarrison && stationedList.length === 0) continue;

    const pt = projection(t.centroid);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;

    // Fast coarse reject before building stack array (armies stack downward)
    if (Math.abs(clickX - sx) > halfW + 24) continue;
    if (
      clickY < sy - 60 * Math.max(1, unitScale) ||
      clickY > sy + 160 * Math.max(1, unitScale)
    ) {
      continue;
    }

    const ownerNation = nations[t.ownerId];
    const isCapital = Boolean(
      t.isCapital ||
        (ownerNation ? ownerNation.capitalTerritoryId === t.id : t.id === t.ownerId)
    );
    const isDistrictTier = Boolean(t.isDistrict) && !isCapital;
    const labelTier = isCapital ? 'capital' : isDistrictTier ? 'district' : 'city';
    const namePlaced = shouldRenderProvinceLabel(
      labelTier,
      transform.k,
      labelThresholds,
      isSelected
    );
    const baseBadgeY = namePlaced
      ? sy + Math.max(8, (badgeH * 0.5 + 1.5) * unitScale)
      : sy + 2 * unitScale;

    const plates: Array<{
      stackId: string | null;
      ownerId: string;
      isStationed: boolean;
      troops: number;
    }> = [];

    if (canShowLocalGarrison && garrison > 0) {
      if (isRebelProvince) {
        plates.push({
          stackId: null,
          ownerId: REBEL_DEFENDER_ID,
          isStationed: false,
          troops: garrison,
        });
      } else {
        const ownStacks = getProvinceOwnArmies(t);
        const canSeeIndividual = hasIntel || isPlayerTerritory || isAlliedOrVassal;
        if (ownStacks.length >= 2 && canSeeIndividual) {
          const visibleCount = Math.min(ownStacks.length, 4);
          for (let i = 0; i < visibleCount; i++) {
            const st = ownStacks[i];
            plates.push({
              stackId: st.id,
              ownerId: t.ownerId,
              isStationed: false,
              troops: st.troops,
            });
          }
        } else {
          plates.push({
            stackId: ownStacks[0]?.id ?? null,
            ownerId: t.ownerId,
            isStationed: false,
            troops: garrison,
          });
        }
      }
    }

    for (let idx = 0; idx < stationedList.length && plates.length < 5; idx++) {
      const st = stationedList[idx];
      plates.push({
        stackId: st.id,
        ownerId: st.ownerId,
        isStationed: true,
        troops: st.troops,
      });
    }

    // Iterate last-drawn (bottom-most) plate back so overlapping stacked edges pick cleanly
    for (let stackIdx = plates.length - 1; stackIdx >= 0; stackIdx--) {
      const p = plates[stackIdx];
      const plateCenterY = baseBadgeY + stackIdx * stackStepY * unitScale;
      const dx = Math.abs(clickX - sx);
      const dy = Math.abs(clickY - plateCenterY);
      if (dx <= halfW && dy <= halfH) {
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = {
            territoryId: t.id,
            stackId: p.stackId,
            ownerId: p.ownerId,
            isStationed: p.isStationed,
            troops: p.troops,
            stackIndex: stackIdx,
            totalStacks: plates.length,
          };
        }
      }
    }
  }

  return best;
}
