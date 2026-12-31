import { GeoProjection } from 'd3-geo';
import {
  ActiveBattle,
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { getOrCreateRelation } from '../engine/simulationEngine';
import type { MapLabelDensityOption, MapZoomThresholdsSetting } from '../engine/gameSettings';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  PlacedBox,
  ProvinceLabelTier,
  buildWarEnemySet,
  isNationPlayerOrAlly,
  resolveEffectiveMapZoomVisibility,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderProvinceLabel,
  shouldRenderRecruitmentBadgeOnMap,
} from './labels/mapLabelPolicy';
import { renderDynamicNationRealmLabels } from './labels/nationRealmLabelRenderer';
import {
  drawProvinceArmyPlates,
  drawProvinceNameLabel,
  drawProvinceOverlayMetricBadge,
  drawProvinceProductionBadges,
  drawProvinceResourceBadge,
  drawProvinceSiegePlate,
} from './labels/provinceUnitPlatesRenderer';
import { isDataOverlayMapMode } from './efficiencyAndPopulationMapLayers';
import { renderLiveBattleWidgets } from './labels/battleWidgetRenderer';
import {
  buildPlayerTheaterContext,
  isLandBattleVisibleToPlayer,
  isTerritoryInLocalTheater,
} from './localTheaterVisibility';

export type {
  PlacedBox,
  MapLabelThresholds,
  ArmyVisibilityZoomThresholds,
  ProvinceLabelTier,
} from './labels/mapLabelPolicy';
export {
  MAP_UNIT_REF_ZOOM,
  MAP_UNIT_MIN_SCALE,
  MAP_UNIT_MAX_SCALE,
  computeMapUnitScale,
  getArmyVisibilityZoomThresholds,
  shouldRenderProductionQueueBadge,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderRecruitmentBadgeOnMap,
  shouldRenderCapitalFlag,
  getMapLabelThresholds,
  formatProvinceMapLabel,
  shouldRenderProvinceLabel,
  isNationPlayerOrAlly,
} from './labels/mapLabelPolicy';

export type { NationRealmLabelLayout } from './labels/nationRealmLabelRenderer';
export {
  computeNationRealmLabelLayouts,
  renderCachedNationRealmLabels,
} from './labels/nationRealmLabelRenderer';
export type { NationCapitalFlagLayout } from './labels/nationCapitalFlagRenderer';
export {
  computeNationCapitalFlagLayouts,
  renderCachedNationCapitalFlags,
} from './labels/nationCapitalFlagRenderer';

export interface RenderLabelsParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  visibleFeatures: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  projection: GeoProjection;
  mapMode: MapMode;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScaleMultiplier?: number;
  mapZoomVisibility?: MapZoomThresholdsSetting;
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId?: string | null;
  armyOrderSourceId?: string | null;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  projectedCentroids?: Record<string, [number, number]>;
  /** Precomputed world-space territory polygon bounds used for 1:1 world-locked city typography. */
  featureWorldBounds?: Record<string, { width: number; height: number }>;
  timelapseMode?: boolean;
  garrisonPulseUntilMs?: Record<string, number>;
  nowMs?: number;
  gameMode?: GameModeId;
  onAssetReady?: () => void;
  /** When true, renders ONLY world-space distant country realm names (used for offscreen World Atlas baking). */
  nationNamesOnly?: boolean;
  /** When true, skips the 1,341-province nation realm BFS (already baked into World Atlas). */
  skipNationNames?: boolean;
  /** Optional viewport mobile flag override when rendering into a large World-Space Atlas canvas. */
  isMobileViewportOverride?: boolean;
  /** When true (Construction menu is active), shows active building construction badges over player cities on the map; when false, hides them. */
  showConstructionBadgesOnMap?: boolean;
  /** When true (Military/Recruitment mode is active), shows active unit recruitment badges over player cities on the map; when false, hides them. */
  showRecruitmentBadgesOnMap?: boolean;
}

interface PreparedLabelItem {
  t: Territory;
  sx: number;
  sy: number;
  isSelected: boolean;
  isPlayerTerritory: boolean;
  isEnemy: boolean;
  isAlliedOrVassal: boolean;
  isInLocalTheater: boolean;
  isCapital: boolean;
  isDistrictTier: boolean;
  hasIntel: boolean;
  wantsName: boolean;
  canSeeSiege: boolean;
  wantsResourceBadge: boolean;
  wantsArmyShield: boolean;
  rank: number;
}

export function renderMapLabelsAndBattles(params: RenderLabelsParams): void {
  const {
    ctx,
    width,
    height,
    transform,
    visibleFeatures,
    territories,
    nations,
    relations = {},
    wars,
    battles,
    projection,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    selectedArmyStackId = null,
    fogOfWarEnabled,
    visibleTerritoryIds,
    mapLabelDensity = 'BALANCED',
    mapLabelScaleMultiplier = 1.0,
    mapZoomVisibility,
    projectedCentroids,
    featureWorldBounds,
    timelapseMode = false,
    gameMode = 'EMPIRES_1440',
    onAssetReady,
    nationNamesOnly = false,
    skipNationNames = false,
    isMobileViewportOverride,
    showConstructionBadgesOnMap = false,
    showRecruitmentBadgesOnMap = false,
  } = params;

  const isMobileViewport =
    isMobileViewportOverride !== undefined
      ? isMobileViewportOverride
      : width < 768 || height < 540;
  const { labelThresholds, armyThresholds } = resolveEffectiveMapZoomVisibility(
    mapLabelDensity,
    isMobileViewport,
    mapMode,
    mapZoomVisibility
  );
  const placedBoxes: PlacedBox[] = [];

  // Precompute active war enemies of the player once per frame (O(W) instead of O(N*W))
  const warEnemySet = buildWarEnemySet(wars, playerNationId);
  const playerTheater = buildPlayerTheaterContext({
    territories,
    playerNationId,
    battles,
  });

  const getProjPt = (t: Territory): [number, number] | null =>
    projectedCentroids?.[t.id] ?? projection(t.centroid);

  // Only show battles when zoomed into tactical view and involving player or player's immediate local theater
  const visibleBattles =
    transform.k < armyThresholds.playerArmyMinZoom
      ? []
      : battles.filter((b) =>
          isLandBattleVisibleToPlayer(b, territories, playerTheater)
        );

  // Track provinces with visible active battles so stationary shield doesn't overlap the live battle widget
  const battleTerritorySet = new Set(visibleBattles.map((b) => b.territoryId));

  const visibleTerritories: Territory[] = [];
  for (const feat of visibleFeatures) {
    const t = territories[feat.id];
    if (t) visibleTerritories.push(t);
  }

  // 0. AoH3 Grand Strategy Country Realm Names (overview LOD only, centered over each country's core contiguous landmass)
  if (
    !skipNationNames &&
    (nationNamesOnly || transform.k < labelThresholds.nationNameMaxZoom)
  ) {
    renderDynamicNationRealmLabels({
      ctx,
      width,
      height,
      transform,
      territories,
      nations,
      playerNationId,
      warEnemySet,
      labelThresholds,
      mapLabelScaleMultiplier,
      isMobileViewport,
      nationNamesOnly,
      getProjPt,
      featureWorldBounds,
      placedBoxes,
    });
  }

  if (nationNamesOnly) {
    return;
  }

  // Pre-filter on-screen territories that actually need a label, siege, resource badge, or army shield
  // so zoomed-out frames never sort or inspect hundreds of off-screen / hidden provinces.
  const isResourceOrEcoLens =
    mapMode === 'RESOURCES' || mapMode === 'ECONOMIC';
  const isDataOverlayLens = isDataOverlayMapMode(mapMode);
  const alliedCache = new Map<string, boolean>();
  const isAlliedNation = (ownerId: string): boolean => {
    if (!ownerId || ownerId === playerNationId) return false;
    const cached = alliedCache.get(ownerId);
    if (cached !== undefined) return cached;
    const rel = getOrCreateRelation(relations, playerNationId, ownerId);
    const owner = nations[ownerId];
    const val =
      Boolean(rel?.isAllied) ||
      Boolean(rel?.allianceType) ||
      owner?.vassalOf === playerNationId ||
      nations[playerNationId]?.vassalOf === ownerId;
    alliedCache.set(ownerId, val);
    return val;
  };

  const labelCandidates: PreparedLabelItem[] = [];
  for (const t of visibleTerritories) {
    const pt = getProjPt(t);
    if (!pt) continue;
    const sx = pt[0] * transform.k + transform.x;
    const sy = pt[1] * transform.k + transform.y;
    if (sx < -60 || sx > width + 60 || sy < -60 || sy > height + 60) {
      continue;
    }

    const isSelected = t.id === selectedTerritoryId;
    const isPlayerTerritory = t.ownerId === playerNationId;
    const isEnemy = !isPlayerTerritory && warEnemySet.has(t.ownerId);
    const isAlliedOrVassal = !isPlayerTerritory && isAlliedNation(t.ownerId);
    const isInLocalTheater =
      isPlayerTerritory || isTerritoryInLocalTheater(t.id, playerTheater);
    const ownerNation = nations[t.ownerId];
    const isCapital = Boolean(
      ownerNation?.capitalTerritoryId
        ? ownerNation.capitalTerritoryId === t.id
        : t.isCapital || t.id === t.ownerId
    );
    const isDistrictTier = Boolean(t.isDistrict) && !isCapital;
    const hasIntel =
      isInLocalTheater && (!fogOfWarEnabled || visibleTerritoryIds.has(t.id));
    const inBattle = battleTerritorySet.has(t.id);

    const labelTier: ProvinceLabelTier = isCapital
      ? 'capital'
      : isDistrictTier
      ? 'district'
      : 'city';
    const wantsName =
      !inBattle &&
      shouldRenderProvinceLabel(
        labelTier,
        transform.k,
        labelThresholds,
        isSelected
      );

    const involvesPlayerInSiege = Boolean(
      t.siege &&
        (t.siege.attackerId === playerNationId ||
          t.siege.defenderId === playerNationId)
    );
    const canSeeSiege =
      !timelapseMode &&
      transform.k >= armyThresholds.playerArmyMinZoom &&
      Boolean(t.siege) &&
      !inBattle &&
      (involvesPlayerInSiege ||
        (isInLocalTheater &&
          (hasIntel ||
            isPlayerTerritory ||
            isAlliedOrVassal ||
            isNationPlayerOrAlly(t.siege?.attackerId, playerNationId, nations, relations) ||
            isNationPlayerOrAlly(t.siege?.defenderId, playerNationId, nations, relations))));

    const wantsResourceBadge =
      !timelapseMode &&
      !inBattle &&
      !canSeeSiege &&
      ((isResourceOrEcoLens &&
        (mapMode === 'ECONOMIC'
          ? isSelected || isPlayerTerritory || isCapital || transform.k >= 0.42
          : isSelected ||
            isPlayerTerritory ||
            isCapital ||
            transform.k >= (isMobileViewport ? 1.35 : 1.2))) ||
        (isDataOverlayLens &&
          (isSelected ||
            transform.k >= (isMobileViewport ? 1.55 : 1.4))));

    const garrison = t.garrison || 0;
    const stationedList = (t.stationedArmies || []).filter(
      (st) =>
        st &&
        st.troops > 0 &&
        (st.ownerId === playerNationId ||
          (isInLocalTheater && (hasIntel || isAlliedNation(st.ownerId))))
    );
    const hasFriendlyStationed = stationedList.some(
      (st) => st.ownerId === playerNationId || isAlliedNation(st.ownerId)
    );
    const hasForeignStationed = stationedList.some(
      (st) => st.ownerId !== playerNationId && !isAlliedNation(st.ownerId)
    );
    const hasStationedArmies = stationedList.length > 0;
    const canShowRecruitOnMap = shouldRenderRecruitmentBadgeOnMap(
      transform.k,
      showRecruitmentBadgesOnMap
    );
    const canShowBuildOnMap = shouldRenderConstructionBadgeOnMap(
      transform.k,
      showConstructionBadgesOnMap
    );
    const hasPlayerQueueBadge =
      !timelapseMode &&
      isPlayerTerritory &&
      Boolean(
        (canShowBuildOnMap &&
          t.constructionQueue &&
          t.constructionQueue.length > 0) ||
          (canShowRecruitOnMap &&
            t.recruitmentQueue &&
            t.recruitmentQueue.length > 0)
      );

    // Hide distant armies/garrisons outside the player's local theater (even with FoW off or distant allies)
    const wantsArmyShield =
      !timelapseMode &&
      !isResourceOrEcoLens &&
      !inBattle &&
      !canSeeSiege &&
      transform.k >= armyThresholds.playerArmyMinZoom &&
      (garrison > 0 || hasStationedArmies) &&
      (isPlayerTerritory || hasFriendlyStationed || isInLocalTheater) &&
      ((t.rebelHeld &&
        garrison > 0 &&
        (isPlayerTerritory ||
          (hasIntel &&
            (isSelected || transform.k >= armyThresholds.enemyBorderArmyMinZoom)))) ||
        (isSelected &&
          (isPlayerTerritory ||
            (isInLocalTheater && (isAlliedOrVassal || hasIntel)))) ||
        hasFriendlyStationed ||
        (hasIntel &&
          ((garrison > 0 && (isPlayerTerritory || isAlliedOrVassal)) ||
            (isEnemy &&
              (garrison >= 500 || hasForeignStationed) &&
              transform.k >= armyThresholds.enemyBorderArmyMinZoom) ||
            ((garrison >= 500 || hasForeignStationed) &&
              transform.k >= armyThresholds.foreignArmyMinZoom))));

    if (
      !wantsName &&
      !canSeeSiege &&
      !wantsResourceBadge &&
      !wantsArmyShield &&
      !hasPlayerQueueBadge
    ) {
      continue;
    }

    const rank = isSelected
      ? 0
      : canSeeSiege
      ? 0.5
      : isCapital
      ? isPlayerTerritory
        ? 1
        : 2
      : isDistrictTier
      ? isPlayerTerritory
        ? 6
        : 7
      : isPlayerTerritory
      ? 3
      : isEnemy
      ? 4
      : 5;

    labelCandidates.push({
      t,
      sx,
      sy,
      isSelected,
      isPlayerTerritory,
      isEnemy,
      isAlliedOrVassal,
      isInLocalTheater,
      isCapital,
      isDistrictTier,
      hasIntel,
      wantsName,
      canSeeSiege,
      wantsResourceBadge,
      wantsArmyShield,
      rank,
    });
  }

  labelCandidates.sort((a, b) => {
    const rankDiff = a.rank - b.rank;
    if (rankDiff !== 0) return rankDiff;
    return (b.t.garrison || 0) - (a.t.garrison || 0);
  });

  const maxCityLabelsOnScreen = isMobileViewport ? 320 : 600;
  let placedCityLabelCount = 0;

  for (const item of labelCandidates) {
    const {
      t,
      sx,
      sy,
      isSelected,
      isPlayerTerritory,
      isEnemy,
      isAlliedOrVassal,
      isInLocalTheater,
      isCapital,
      isDistrictTier,
      hasIntel,
      wantsName,
      canSeeSiege,
      wantsResourceBadge,
      wantsArmyShield,
    } = item;
    const owner = nations[t.ownerId];

    // 1. Province / City Name Label (Only pure city names, hidden when zoomed out)
    let namePlaced = false;
    let placedNameBox: { y1: number; y2: number } | null = null;
    if (wantsName && (isSelected || placedCityLabelCount < maxCityLabelsOnScreen)) {
      const nameRes = drawProvinceNameLabel({
        ctx,
        territory: t,
        sx,
        sy,
        zoomK: transform.k,
        isSelected,
        isPlayerTerritory,
        isEnemy,
        isCapital,
        isDistrictTier,
        isMobileViewport,
        mapLabelScaleMultiplier,
        worldBounds: featureWorldBounds?.[t.id],
        placedBoxes,
      });
      namePlaced = nameRes.namePlaced;
      placedNameBox = nameRes.placedNameBox;
      if (namePlaced) {
        placedCityLabelCount += 1;
      }
    }

    // 1B. Clean Under-Army Siege Bar
    if (canSeeSiege && t.siege) {
      drawProvinceSiegePlate({
        ctx,
        territory: t,
        nations,
        playerNationId,
        sx,
        sy,
        zoomK: transform.k,
        namePlaced,
        placedNameBox,
        placedBoxes,
      });
    }

    // 1C. Compact Resource Dot, Investment Value, or Data Overlay Metric Badge
    if (wantsResourceBadge) {
      if (isDataOverlayLens) {
        drawProvinceOverlayMetricBadge({
          ctx,
          territory: t,
          owner,
          mapMode,
          sx,
          sy,
          namePlaced,
          isSelected,
          placedBoxes,
        });
      } else {
        drawProvinceResourceBadge({
          ctx,
          territory: t,
          owner,
          mapMode,
          sx,
          sy,
          zoomK: transform.k,
          namePlaced,
          isSelected,
          worldBounds: featureWorldBounds?.[t.id],
          placedBoxes,
        });
      }
    }

    // 2. Clean AoH3-Style Army Counter Plates (Local Garrison + Stationed Allied/Player Armies)
    const placedArmyBox = wantsArmyShield
      ? drawProvinceArmyPlates({
          ctx,
          territory: t,
          nations,
          relations,
          playerNationId,
          mapMode,
          sx,
          sy,
          zoomK: transform.k,
          namePlaced,
          isSelected,
          selectedArmyStackId,
          isPlayerTerritory,
          isEnemy,
          isAlliedOrVassal,
          isInLocalTheater,
          hasIntel,
          armyThresholds,
          isAlliedNation,
          garrisonPulseUntilMs: params.garrisonPulseUntilMs,
          nowMs: params.nowMs,
          placedBoxes,
        })
      : null;

    // 2F. Live On-Map Construction & Recruitment Visual Badges
    drawProvinceProductionBadges({
      ctx,
      territory: t,
      nations,
      playerNationId,
      gameMode,
      sx,
      sy,
      zoomK: transform.k,
      timelapseMode,
      isPlayerTerritory,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
      labelThresholds,
      armyThresholds,
      placedNameBox,
      placedArmyBox,
      placedBoxes,
      onAssetReady,
    });
  }

  // 3. AoH3 Live On-Map Battle Widget
  if (transform.k >= armyThresholds.playerArmyMinZoom) {
    renderLiveBattleWidgets({
      ctx,
      visibleBattles,
      territories,
      nations,
      projection,
      transform,
      playerNationId,
    });
  }
}
