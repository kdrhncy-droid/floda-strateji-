import { resolveMapGeometry } from '../map/resolveMapGeometry';
import { GeoProjection } from 'd3-geo';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { stabilizeVisibleTerritorySet } from '../engine/fogOfWarEngine';
import { getBorderThicknessMultiplier, getMapLabelScaleMultiplier } from '../engine/gameSettings';
import { useAdaptiveGraphicsQuality } from '../map/useAdaptiveGraphicsQuality';
import { maybePlaySpatialBattleSound } from '../map/spatialBattleSoundTrigger';
import {
  collectWartimeFrameCache, computeEffectiveMapDpr, computeMapAnimationFrameIntervalMs,
  PULSE_LABEL_REFRESH_INTERVAL_MS,
  WartimeFrameCache,
} from '../map/wartimeRenderPerfHelpers';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import {
  computeInterpolatedProgressMap,
  computeMarchAnimPhase,
  MovementTweenMap,
  syncMovementTweens,
} from '../map/armyInterpolation';
import {
  buildClassifiedBorderPaths,
  ClassifiedBorderMap,
} from '../map/borderClassifier';
import { buildWarEnemySet, resolveEffectiveMapZoomVisibility } from '../map/labels/mapLabelPolicy';
import { bindCanvasContextRecovery } from '../map/canvasContextRecovery';
import { clearFlagSpriteCache } from '../map/flagSpriteCache';
import { hasVisibleCombatEffects, renderCombatEffectsLayer } from '../map/combatEffectsRenderer';
import { renderFortificationChainLayer } from '../map/fortificationChainRenderer';
import { renderMap25DFiguresLayer } from '../map/soldier25dRenderer';
import {
  computeNationCapitalFlagLayouts,
  computeNationRealmLabelLayouts,
  NationCapitalFlagLayout,
  NationRealmLabelLayout,
  renderCachedNationCapitalFlags,
  renderCachedNationRealmLabels,
  renderMapLabelsAndBattles,
} from '../map/mapLabelsAndUnitsRenderer';
import {
  renderArmyMovementsLayer,
  renderSeaArmiesLayer,
} from '../map/mapPolygonRenderer';
import {
  computeBaseLayerVisualHash,
  OwnershipRevisionTracker,
} from '../map/mapVisualRevisions';
import { renderNavalFleetsLayer } from '../map/navalFleetsRenderer';
import {
  hasViewportSnowPixels,
  renderFallingSnowOverlay,
  subscribeSnowLayerUpgrade,
} from '../map/snowEffectRenderer';
import {
  subscribeMapColorThemeChange,
  subscribeTerrainReliefUpgrade,
} from '../map/terrainCartographyRenderer';
import {
  MapGeometryCache,
  queryVisibleFeatures,
} from '../map/spatialIndex';
import { getVisibleWorldWrapOffsets } from '../map/worldProjection';
import { useMapCameraEffects } from '../map/useMapCameraEffects';
import { useGarrisonPulses } from '../map/useGarrisonPulses';
import { useMapClickHandlers } from '../map/useMapClickHandlers';
import { useMapGestures } from '../map/useMapGestures';
import {
  BASE_CANVAS_OVERSCAN_PX,
  BaseCanvasCacheDeps,
  blitSettledMapLayer,
  computeOverscanCanvasOffsetRect,
  computeWorldAtlasMetrics,
  isOnlySelectedLabelZoomedOut,
  MapCameraTransform,
  shouldSkipStaticLabelsBuffer,
  shouldUseWorldAtlas,
  WorldAtlasCacheDeps,
  WorldAtlasMetrics,
} from '../map/worldAtlasViewport';
import { TerritoryPatchSnapshots } from '../map/dirtyProvincePatcher';
import {
  canReuseLabelsBufferWithOverscanPan,
  computeStaticLabelsVisualHash,
  StaticLabelsCacheDeps,
} from '../map/mapBufferReuseHelpers';
import {
  syncHighZoomBaseCanvasLayer,
  syncWorldAtlasCanvasLayer,
} from '../map/worldCanvasPassHelpers';
import { performanceTelemetry } from '../utils/performanceTelemetry';
import { AoH3Minimap } from './hud/AoH3Minimap';
import { MapOrderHints } from './hud/MapOrderHints';

import { renderSelectedNationGoldBorderPass } from '../map/selectedNationGoldBorder';
import type { WorldMapCanvasProps } from './WorldMapCanvasProps';

const WorldMapCanvasInner: React.FC<WorldMapCanvasProps> = ({
  features,
  territories,
  nations,
  relations,
  wars,
  battles,
  movements,
  pendingWarMove = null,
  seaArmies = [],
  navalFleets = [],
  navalBattles = [],
  playerNationId,
  selectedTerritoryId,
  selectedArmyStackId = null,
  selectedMovementId = null,
  selectedSeaArmyId = null,
  selectedNavalFleetId = null,
  multiSelectedTerritoryIds,
  highlightTerritoryIds,
  armyOrderSourceId,
  seaArmyOrderSourceId = null,
  navalFleetOrderSourceId = null,
  mapMode,
  mapLabelDensity = 'BALANCED',
  mapLabelScale = 'NORMAL',
  mapZoomVisibility,
  borderThickness = 'NORMAL',
  graphicsQuality: userGraphicsQuality = 'HIGH',
  autoQualityBalanceEnabled = true, spatialCombatAudioEnabled = true,
  smoothArmyAnimations = true,
  seasonalSnowEnabled = true,
  borderGlowEnabled = true,
  oceanSunGlintEnabled = true, map25DSoldiersEnabled = true, map25DCapitalsEnabled = true, fortificationChainsEnabled = true, highlightPlayerGoldBorder = false,
  fogOfWarEnabled = true,
  speed = 1,
  tick = 0,
  gameMode,
  focusCapitalSignal = 0,
  centerOnNationChange = true,
  focusCoordsSignal = null,
  zoomCommand = null,
  showMinimap = true,
  hasBottomSelection = false,
  minimapTopSlot,
  timelapseMode = false,
  onSetMapMode,
  onSelectTerritory,
  onQuickBuildTerritory = null,
  showConstructionBadgesOnMap = false,
  showRecruitmentBadgesOnMap = false,
  redirectMovementId = null,
  onRedirectMarchingArmy,
  onSelectMarchingArmy,
  onSelectProvinceArmy,
  onSelectSeaArmy,
  onSelectNavalFleet,
  onOrderNavalFleetMove,
  onExecuteArmyMove,
  onEmbarkToSea,
  onDisembarkFromSea,
  onCancelArmyOrder,
}) => {
  const { effectiveQuality: graphicsQuality, recordFrameDraw } = useAdaptiveGraphicsQuality(
    userGraphicsQuality,
    autoQualityBalanceEnabled
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const geometryCacheRef = useRef<MapGeometryCache | null>(null);
  const worldAtlasCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nationLabelLayoutCacheRef = useRef<{
    dimsKey: string;
    ownershipRev: number;
    playerNationId: string;
    layouts: NationRealmLabelLayout[];
  } | null>(null);
  const capitalFlagLayoutCacheRef = useRef<{
    dimsKey: string;
    ownershipRev: number;
    playerNationId: string;
    layouts: NationCapitalFlagLayout[];
  } | null>(null);
  const worldAtlasDepsRef = useRef<WorldAtlasCacheDeps | null>(null);
  const worldAtlasPatchSnapRef = useRef<TerritoryPatchSnapshots | null>(null);
  const lastAtlasBgRebuildMsRef = useRef<number>(0);
  const lastBaseBgRebuildMsRef = useRef<number>(0);
  const worldAtlasMetricsRef = useRef<WorldAtlasMetrics | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const basePatchSnapRef = useRef<TerritoryPatchSnapshots | null>(null);
  const labelsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelsTransformRef = useRef<MapCameraTransform | null>(null);
  const labelsCacheDepsRef = useRef<StaticLabelsCacheDeps | null>(null);
  const labelsReadyRef = useRef<boolean>(false);
  const liveDrawFrameRef = useRef<
    ((liveTransform: MapCameraTransform, isInteracting: boolean) => void) | null
  >(null);
  const atlasBuildCountRef = useRef<number>(0);
  const atlasPatchCountRef = useRef<number>(0);
  const baseBuildCountRef = useRef<number>(0);
  const basePatchCountRef = useRef<number>(0);
  const labelBuildCountRef = useRef<number>(0);
  const movementTweensRef = useRef<MovementTweenMap>(new Map());
  const wartimeFrameMemoRef = useRef<{
    territories: WorldMapCanvasProps['territories'];
    playerNationId: string;
    movements: typeof movements;
    battles: typeof battles;
    navalFleets: typeof navalFleets;
    seaArmies: typeof seaArmies;
    navalBattles: typeof navalBattles;
    result: WartimeFrameCache;
  } | null>(null);
  const ownershipTrackerRef = useRef<OwnershipRevisionTracker | null>(null);
  if (!ownershipTrackerRef.current) {
    ownershipTrackerRef.current = new OwnershipRevisionTracker();
  }
  const borderCacheRef = useRef<{
    dimsKey: string;
    /** Monotonic revision incremented only when any province ownerId actually changes. */
    ownershipRev: number;
    playerNationId: string;
    paths: ClassifiedBorderMap;
  } | null>(null);
  const baseCacheDepsRef = useRef<BaseCanvasCacheDeps | null>(null);
  const projectionCacheRef = useRef<{
    dimsKey: string;
    projection: GeoProjection;
  } | null>(null);
  const centroidCacheRef = useRef<{
    dimsKey: string;
    centroids: Record<string, [number, number]>;
  } | null>(null);

  const ownershipRev = ownershipTrackerRef.current.getRevision(territories);

  const prevVisibleSetRef = useRef<Set<string>>(new Set());
  const visibleTerritoryIds = useMemo(() => {
    const stabilized = stabilizeVisibleTerritorySet(prevVisibleSetRef.current, fogOfWarEnabled, territories, nations, relations, movements, battles, playerNationId);
    prevVisibleSetRef.current = stabilized;
    return stabilized;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fogOfWarEnabled, ownershipRev, relations, movements, battles, playerNationId]);

  useEffect(() => {
    performanceTelemetry.start();
    return () => performanceTelemetry.stop();
  }, []);

  const garrisonPulseUntilRef = useGarrisonPulses(territories, playerNationId);

  // Latest click context ref so gesture callback never goes stale across renders
  const clickContextRef = useRef({
    features,
    territories,
    nations,
    relations,
    wars,
    movements,
    seaArmies,
    navalFleets,
    speed,
    playerNationId,
    selectedTerritoryId,
    selectedMovementId,
    selectedSeaArmyId,
    selectedNavalFleetId,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    navalFleetOrderSourceId,
    mapMode,
    mapLabelDensity,
    fogOfWarEnabled,
    visibleTerritoryIds,
    timelapseMode,
    redirectMovementId,
    onRedirectMarchingArmy,
    onExecuteArmyMove,
    onSelectTerritory,
    onQuickBuildTerritory,
    onSelectMarchingArmy,
    onSelectProvinceArmy,
    onSelectSeaArmy,
    onSelectNavalFleet,
    onOrderNavalFleetMove,
    onEmbarkToSea,
    onDisembarkFromSea,
    transform: { k: 1.85, x: 0, y: 0 },
  });

  const { handleCanvasTap, handleCanvasContextMenu } = useMapClickHandlers({
    clickContextRef, canvasRef, containerRef, geometryCacheRef, movementTweensRef,
  });

  const handleLiveTransformChange = useCallback(
    (liveTransform: MapCameraTransform, isInteracting: boolean) => {
      clickContextRef.current.transform = liveTransform;
      if (liveTransform.k !== lastPerfTransformRef.current.k) {
        performanceTelemetry.setInteraction('zoom');
      } else if (
        liveTransform.x !== lastPerfTransformRef.current.x ||
        liveTransform.y !== lastPerfTransformRef.current.y
      ) {
        performanceTelemetry.setInteraction('pan');
      }
      lastPerfTransformRef.current = liveTransform;
      if (containerRef.current) {
        containerRef.current.dataset.zoom = liveTransform.k.toFixed(2);
      }
      liveDrawFrameRef.current?.(liveTransform, isInteracting);
    },
    []
  );

  const {
    transform,
    transformRef,
    isInteractingRef,
    centerOnTerritory,
    centerOnCoords,
    reprojectOnResize,
    zoomBy,
    handlers,
  } = useMapGestures({
    canvasRef,
    containerRef,
    territories,
    onTapClientPoint: handleCanvasTap,
    onLiveTransformChange: handleLiveTransformChange,
  });
  const lastPerfTransformRef = useRef(transform);

  const { viewportRevision, setViewportRevision } = useMapCameraEffects({
    containerRef, playerNationId, nations, territories, featureCount: features.length,
    focusCapitalSignal, focusCoordsSignal, zoomCommand,
    centerOnNationChange,
    centerOnTerritory, centerOnCoords, reprojectOnResize, zoomBy,
  });

  useEffect(() => {
    const invalidateMapLayers = () => {
      worldAtlasDepsRef.current = worldAtlasPatchSnapRef.current = baseCacheDepsRef.current = basePatchSnapRef.current = null;
      setViewportRevision((v) => v + 1);
    };
    const unsubs = [
      subscribeSnowLayerUpgrade(invalidateMapLayers),
      subscribeMapColorThemeChange(invalidateMapLayers),
      subscribeTerrainReliefUpgrade(invalidateMapLayers),
      canvasRef.current
        ? bindCanvasContextRecovery({
            canvas: canvasRef.current,
            getTrackedCanvases: () => [worldAtlasCanvasRef.current, baseCanvasRef.current, labelsCanvasRef.current],
            onRecover: () => {
              worldAtlasCanvasRef.current = baseCanvasRef.current = labelsCanvasRef.current = null;
              labelsTransformRef.current = labelsCacheDepsRef.current = null;
              labelsReadyRef.current = false;
              clearFlagSpriteCache();
              invalidateMapLayers();
            },
          })
        : () => {},
    ];
    return () => unsubs.forEach((fn) => fn());
  }, [setViewportRevision]);

  clickContextRef.current = {
    features,
    territories,
    nations,
    relations,
    wars,
    movements,
    seaArmies,
    navalFleets,
    speed,
    playerNationId,
    selectedTerritoryId,
    selectedMovementId,
    selectedSeaArmyId,
    selectedNavalFleetId,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    navalFleetOrderSourceId,
    mapMode,
    mapLabelDensity,
    fogOfWarEnabled,
    visibleTerritoryIds,
    timelapseMode,
    redirectMovementId,
    onRedirectMarchingArmy,
    onExecuteArmyMove,
    onSelectTerritory,
    onQuickBuildTerritory,
    onSelectMarchingArmy,
    onSelectProvinceArmy,
    onSelectSeaArmy,
    onSelectNavalFleet,
    onOrderNavalFleetMove,
    onEmbarkToSea,
    onDisembarkFromSea,
    transform: transformRef.current,
  };

  // Main 2D Canvas Render Pass (with measured frame timings for map interactions)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = container.clientWidth || 1024;
    const height = container.clientHeight || 640;
    if (transform.k !== lastPerfTransformRef.current.k) {
      performanceTelemetry.setInteraction('zoom');
    } else if (
      transform.x !== lastPerfTransformRef.current.x ||
      transform.y !== lastPerfTransformRef.current.y
    ) {
      performanceTelemetry.setInteraction('pan');
    }
    lastPerfTransformRef.current = transform;
    const isMobileViewport = width < 768 || height < 540;
    const dpr = computeEffectiveMapDpr(window.devicePixelRatio || 1, graphicsQuality, isMobileViewport);
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);

    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { dimsKey, projection, projectedCentroids, cache } = resolveMapGeometry({
      width, height, features, territories, projectionCacheRef, geometryCacheRef, centroidCacheRef,
    });
    const {
      labelThresholds,
      armyThresholds: frameArmyThresholds,
      internalBorderMinZoom,
      navyMinZoom,
      navyForeignMinZoom,
    } = resolveEffectiveMapZoomVisibility(
      mapLabelDensity,
      isMobileViewport,
      mapMode,
      mapZoomVisibility
    );
    const weatherMonth = getCalendarMonthForTick(tick, gameMode);
    const visualHash = computeBaseLayerVisualHash({
      mapMode,
      territories,
      nations,
      relations,
      wars,
      playerNationId,
      fogOfWarEnabled,
      visibleTerritoryIds,
    });

    const warEnemySet = buildWarEnemySet(wars, playerNationId);

    // Sync smooth 60 FPS sub-tick movement tweens whenever movement state updates
    const nowMs = performance.now();
    syncMovementTweens(movementTweensRef.current, movements, speed, nowMs);

    // Cache classified sovereign/internal/coastal border paths with zero string allocation.
    let classifiedBorders: ClassifiedBorderMap | null = null;
    const borderCache = borderCacheRef.current;
    const ownershipRev = ownershipTrackerRef.current!.getRevision(territories);
    if (
      borderCache &&
      borderCache.dimsKey === dimsKey &&
      borderCache.ownershipRev === ownershipRev &&
      borderCache.playerNationId === playerNationId
    ) {
      classifiedBorders = borderCache.paths;
    } else if (features.length > 0) {
      classifiedBorders = buildClassifiedBorderPaths({
        features,
        territories,
        projection,
        playerNationId,
      });
      borderCacheRef.current = {
        dimsKey,
        ownershipRev,
        playerNationId,
        paths: classifiedBorders,
      };
    }

    // -------------------------------------------------------------------------
    // TIER 1: World-Space Offscreen Atlas (`worldAtlasCanvasRef`)
    // Caches bathymetric ocean + all 1,341 land polygons + topographic winter snow
    // + classified borders + distant country realm names in World Space (~2x res).
    // NEVER rebuilt when transform.x / transform.y / transform.k change!
    // -------------------------------------------------------------------------
    const pLeft = projection([-180, 0]);
    const pRight = projection([180, 0]);
    const pTop = projection([0, 90]);
    const pBot = projection([0, -90]);
    const atlasMetrics =
      pLeft && pRight && pTop && pBot
        ? computeWorldAtlasMetrics({
            minX: Math.min(pLeft[0], pRight[0]),
            maxX: Math.max(pLeft[0], pRight[0]),
            minY: Math.min(pTop[1], pBot[1]),
            maxY: Math.max(pTop[1], pBot[1]),
            dpr,
            maxCanvasDim: isMobileViewport ? (graphicsQuality === 'LOW' ? 1600 : graphicsQuality === 'BALANCED' ? 2400 : 3072) : (graphicsQuality === 'LOW' ? 2048 : graphicsQuality === 'BALANCED' ? 3200 : 3840),
          })
        : null;
    worldAtlasMetricsRef.current = atlasMetrics;

    const useAtlasForSettled =
      atlasMetrics !== null && shouldUseWorldAtlas(transform.k, mapMode);

    syncWorldAtlasCanvasLayer({
      container,
      worldAtlasCanvasRef,
      worldAtlasDepsRef,
      worldAtlasPatchSnapRef,
      lastAtlasBgRebuildMsRef,
      atlasBuildCountRef,
      atlasPatchCountRef,
      atlasMetrics,
      useAtlasForSettled,
      dimsKey,
      visualHash,
      ownershipRev,
      mapMode,
      playerNationId,
      selectedTerritoryId,
      multiSelectedTerritoryIds,
      highlightTerritoryIds,
      armyOrderSourceId,
      fogOfWarEnabled,
      borderThickness,
      seasonalSnowEnabled,
      borderGlowEnabled,
      oceanSunGlintEnabled,
      weatherMonth,
      mapLabelDensity,
      mapLabelScale,
      timelapseMode,
      internalBorderMinZoom,
      speed,
      nowMs,
      cache,
      features,
      territories,
      nations,
      relations,
      wars,
      movements,
      projection,
      visibleTerritoryIds,
      classifiedBorders,
      tick,
      gameMode,
    });

    // Cache world-space nation realm label & capital flag geometry ONCE per ownership/dimension change
    // so every pan/zoom frame renders razor-sharp native-DPR vector typography & flag sprites (zero blur!)
    const prevLabelLayoutCache = nationLabelLayoutCacheRef.current;
    if (
      !prevLabelLayoutCache ||
      prevLabelLayoutCache.dimsKey !== dimsKey ||
      prevLabelLayoutCache.ownershipRev !== ownershipRev ||
      prevLabelLayoutCache.playerNationId !== playerNationId
    ) {
      nationLabelLayoutCacheRef.current = {
        dimsKey,
        ownershipRev,
        playerNationId,
        layouts: computeNationRealmLabelLayouts({
          territories,
          nations,
          projection,
          projectedCentroids,
          featureWorldBounds: cache.featureWorldBounds,
          playerNationId,
        }),
      };
    }

    const prevCapitalFlagCache = capitalFlagLayoutCacheRef.current;
    if (
      !prevCapitalFlagCache ||
      prevCapitalFlagCache.dimsKey !== dimsKey ||
      prevCapitalFlagCache.ownershipRev !== ownershipRev ||
      prevCapitalFlagCache.playerNationId !== playerNationId
    ) {
      capitalFlagLayoutCacheRef.current = {
        dimsKey,
        ownershipRev,
        playerNationId,
        layouts: computeNationCapitalFlagLayouts({
          territories,
          nations,
          projection,
          projectedCentroids,
          playerNationId,
        }),
      };
    }

    // -------------------------------------------------------------------------
    // TIER 2: High-Zoom Viewport Buffers (`baseCanvasRef` + `labelsCanvasRef`)
    // Built ONLY when transform.k > 2.8 (or mapMode === 'ECONOMIC') and settled!
    // Uses `BASE_CANVAS_OVERSCAN_PX` padding around viewport so pan/zoom-out never exposes edges.
    // -------------------------------------------------------------------------
    const baseOverscan = BASE_CANVAS_OVERSCAN_PX;
    const baseWidthCss = width + baseOverscan * 2;
    const baseHeightCss = height + baseOverscan * 2;
    const basePixelW = Math.round(baseWidthCss * dpr);
    const basePixelH = Math.round(baseHeightCss * dpr);

    if (!baseCanvasRef.current) {
      baseCanvasRef.current = document.createElement('canvas');
    }
    const baseCanvas = baseCanvasRef.current;
    if (baseCanvas.width !== basePixelW || baseCanvas.height !== basePixelH) {
      baseCanvas.width = basePixelW;
      baseCanvas.height = basePixelH;
      baseCacheDepsRef.current = null;
      basePatchSnapRef.current = null;
    }

    if (!labelsCanvasRef.current) {
      labelsCanvasRef.current = document.createElement('canvas');
    }
    const labelsCanvas = labelsCanvasRef.current;
    if (labelsCanvas.width !== basePixelW || labelsCanvas.height !== basePixelH) {
      labelsCanvas.width = basePixelW;
      labelsCanvas.height = basePixelH;
      labelsTransformRef.current = null;
      labelsCacheDepsRef.current = null;
      labelsReadyRef.current = false;
    }

    const overscanTransform = {
      k: transform.k,
      x: transform.x + baseOverscan,
      y: transform.y + baseOverscan,
    };

    const skipStaticLabels = shouldSkipStaticLabelsBuffer({
      transformK: transform.k,
      capitalNameMinZoom: labelThresholds.capitalNameMinZoom,
      playerArmyMinZoom: frameArmyThresholds.playerArmyMinZoom,
      mapMode,
      selectedTerritoryId,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
    });

    const onlySelectedLabelZoomedOut = isOnlySelectedLabelZoomedOut({
      selectedTerritoryId,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
      mapMode,
      transformK: transform.k,
      capitalNameMinZoom: labelThresholds.capitalNameMinZoom,
      playerArmyMinZoom: frameArmyThresholds.playerArmyMinZoom,
    });

    const { visibleFeatures } = syncHighZoomBaseCanvasLayer({
      container,
      baseCanvas,
      baseCacheDepsRef,
      basePatchSnapRef,
      lastBaseBgRebuildMsRef,
      baseBuildCountRef,
      basePatchCountRef,
      useAtlasForSettled,
      skipStaticLabels,
      onlySelectedLabelZoomedOut,
      dimsKey,
      transform,
      overscanTransform,
      width,
      height,
      baseOverscan,
      baseWidthCss,
      baseHeightCss,
      basePixelW,
      basePixelH,
      dpr,
      visualHash,
      mapMode,
      playerNationId,
      selectedTerritoryId,
      multiSelectedTerritoryIds,
      highlightTerritoryIds,
      armyOrderSourceId,
      fogOfWarEnabled,
      borderThickness,
      seasonalSnowEnabled,
      borderGlowEnabled,
      oceanSunGlintEnabled,
      weatherMonth,
      internalBorderMinZoom,
      speed,
      nowMs,
      cache,
      territories,
      nations,
      relations,
      wars,
      movements,
      projection,
      visibleTerritoryIds,
      classifiedBorders,
      tick,
      gameMode,
    });

    const needsAtlasOverlayLabels =
      useAtlasForSettled &&
      (Boolean(selectedTerritoryId) ||
        showConstructionBadgesOnMap ||
        showRecruitmentBadgesOnMap ||
        (mapMode === 'MILITARY' &&
          transform.k >= frameArmyThresholds.playerArmyMinZoom) ||
        (mapMode === 'RESOURCES' && transform.k >= 1.9));

    const staticLabelsHash = computeStaticLabelsVisualHash({
      territories,
      battles,
      mapMode,
      playerNationId,
      selectedTerritoryId,
      selectedArmyStackId,
      armyOrderSourceId,
      fogOfWarEnabled,
      visibleTerritoryIds,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
    });

    const nextLabelsDeps: StaticLabelsCacheDeps = {
      dimsKey,
      k: transform.k,
      x: transform.x,
      y: transform.y,
      staticLabelsHash,
      ownershipRev,
      mapMode,
      mapLabelDensity,
      mapLabelScale,
      playerNationId,
      selectedTerritoryId,
      selectedArmyStackId,
      armyOrderSourceId,
      fogOfWarEnabled,
      timelapseMode,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
      useAtlasForSettled,
      needsAtlasOverlayLabels,
    };

    const hasActivePulseAt = (nowCheck: number): boolean => {
      const pulses = garrisonPulseUntilRef.current;
      for (const id in pulses) {
        if (pulses[id] > nowCheck) return true;
      }
      return false;
    };
    const hasActiveGarrisonPulsesNow = hasActivePulseAt(Date.now());

    const renderStaticLabelsToBuffer = (
      pulseNowMs: number,
      forceRedraw = false
    ): boolean => {
      if (skipStaticLabels || (useAtlasForSettled && !needsAtlasOverlayLabels)) {
        labelsReadyRef.current = false;
        labelsTransformRef.current = null;
        labelsCacheDepsRef.current = null;
        return false;
      }
      if (
        !forceRedraw &&
        labelsReadyRef.current &&
        canReuseLabelsBufferWithOverscanPan(
          labelsCacheDepsRef.current,
          nextLabelsDeps,
          hasActiveGarrisonPulsesNow
        )
      ) {
        return true;
      }
      const lCtx = labelsCanvas.getContext('2d');
      if (!lCtx) return false;
      const labelFeatures = onlySelectedLabelZoomedOut
        ? features.filter((f) => f.id === selectedTerritoryId)
        : useAtlasForSettled
        ? selectedTerritoryId &&
          !showConstructionBadgesOnMap &&
          !showRecruitmentBadgesOnMap &&
          !((mapMode === 'MILITARY' &&
            transform.k >= frameArmyThresholds.playerArmyMinZoom) ||
            (mapMode === 'RESOURCES' && transform.k >= 1.9))
          ? features.filter((f) => f.id === selectedTerritoryId)
          : queryVisibleFeatures(cache, baseWidthCss, baseHeightCss, overscanTransform)
        : visibleFeatures;

      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, basePixelW, basePixelH);
      lCtx.scale(dpr, dpr);
      for (const off of getVisibleWorldWrapOffsets(overscanTransform, baseWidthCss, width, height, 60)) {
        const wt = off === 0 ? overscanTransform : { ...overscanTransform, x: overscanTransform.x + off * overscanTransform.k };
        const wtFeatures = off === 0 || onlySelectedLabelZoomedOut ? labelFeatures : queryVisibleFeatures(cache, baseWidthCss, baseHeightCss, wt);
        renderMapLabelsAndBattles({
          ctx: lCtx, width: baseWidthCss, height: baseHeightCss, transform: wt, visibleFeatures: wtFeatures,
          territories, nations, relations, wars, battles, projection, mapMode, mapLabelDensity,
          mapLabelScaleMultiplier: getMapLabelScaleMultiplier(mapLabelScale), mapZoomVisibility,
          playerNationId, selectedTerritoryId, selectedArmyStackId, armyOrderSourceId,
          fogOfWarEnabled, visibleTerritoryIds, projectedCentroids, featureWorldBounds: cache.featureWorldBounds,
          timelapseMode, garrisonPulseUntilMs: garrisonPulseUntilRef.current, nowMs: pulseNowMs, gameMode,
          skipNationNames: true, showConstructionBadgesOnMap, showRecruitmentBadgesOnMap,
          onAssetReady: () => setViewportRevision((v) => v + 1),
        });
      }
      lCtx.restore();
      labelsTransformRef.current = forceRedraw && labelsTransformRef.current ? labelsTransformRef.current : transform;
      labelsCacheDepsRef.current = {
        ...nextLabelsDeps,
        x: labelsTransformRef.current.x,
        y: labelsTransformRef.current.y,
        k: labelsTransformRef.current.k,
      };
      labelsReadyRef.current = true;
      labelBuildCountRef.current += 1;
      container.dataset.labelBuilds = String(labelBuildCountRef.current);
      return true;
    };

    // Pre-render labels ONCE per settled state/camera change (reuses overscan buffer & hash when unchanged!)
    renderStaticLabelsToBuffer(Date.now(), false);
    container.dataset.zoom = transform.k.toFixed(2);
    container.dataset.atlasBuilds = String(atlasBuildCountRef.current);
    container.dataset.atlasPatches = String(atlasPatchCountRef.current);
    container.dataset.baseBuilds = String(baseBuildCountRef.current);
    container.dataset.basePatches = String(basePatchCountRef.current);
    container.dataset.labelBuilds = String(labelBuildCountRef.current);

    let wartimeCache: WartimeFrameCache;
    const prevWartimeMemo = wartimeFrameMemoRef.current;
    if (
      prevWartimeMemo &&
      prevWartimeMemo.territories === territories &&
      prevWartimeMemo.playerNationId === playerNationId &&
      prevWartimeMemo.movements === movements &&
      prevWartimeMemo.battles === battles &&
      prevWartimeMemo.navalFleets === navalFleets &&
      prevWartimeMemo.seaArmies === seaArmies &&
      prevWartimeMemo.navalBattles === navalBattles
    ) {
      wartimeCache = prevWartimeMemo.result;
    } else {
      wartimeCache = collectWartimeFrameCache({
        territories, playerNationId, movements, battles, navalFleets, seaArmies, navalBattles,
      });
      wartimeFrameMemoRef.current = {
        territories, playerNationId, movements, battles, navalFleets, seaArmies, navalBattles,
        result: wartimeCache,
      };
    }
    const { theaterContext, besiegedTerritories } = wartimeCache;
    let lastPulseLabelRefreshMs = nowMs;

    const drawCompositeFrame = (
      frameTransform: MapCameraTransform,
      isInteracting: boolean,
      frameNowMs: number,
      refreshPulsingLabels = false
    ) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0c151e';
      ctx.fillRect(0, 0, pixelW, pixelH);
      ctx.scale(dpr, dpr);

      const useAtlasNow = blitSettledMapLayer({
        ctx, frameTransform, isInteracting, isMobileViewport, speed, mapMode, dimsKey,
        width, height, pixelW, pixelH, dpr, baseOverscan, basePixelW, basePixelH, baseCanvas,
        baseDeps: baseCacheDepsRef.current,
        atlasCanvas: worldAtlasCanvasRef.current,
        atlasMetrics: worldAtlasMetricsRef.current,
        atlasMapMode: worldAtlasDepsRef.current?.mapMode,
      });

      const mapLabelScaleMult = getMapLabelScaleMultiplier(mapLabelScale);
      const interpolatedProgress = computeInterpolatedProgressMap(
        movementTweensRef.current, movements, speed, frameNowMs
      );
      const animPhaseOverride = computeMarchAnimPhase(frameNowMs, speed, 0);
      const wrapTransforms = getVisibleWorldWrapOffsets(frameTransform, width, width, height, 40).map(
        (off) => (off === 0 ? frameTransform : { ...frameTransform, x: frameTransform.x + off * frameTransform.k })
      );

      for (const wt of wrapTransforms) {
        if (capitalFlagLayoutCacheRef.current) {
          renderCachedNationCapitalFlags({
            ctx, width, height, transform: wt, layouts: capitalFlagLayoutCacheRef.current.layouts,
            mapLabelDensity, mapLabelScaleMultiplier: mapLabelScaleMult, isMobileViewport,
            labelThresholdsOverride: labelThresholds,
          });
        }
        if (nationLabelLayoutCacheRef.current) {
          renderCachedNationRealmLabels({
            ctx, width, height, transform: wt, layouts: nationLabelLayoutCacheRef.current.layouts,
            wars, playerNationId, warEnemySet, mapLabelDensity,
            mapLabelScaleMultiplier: mapLabelScaleMult, isMobileViewport,
            labelThresholdsOverride: labelThresholds,
          });
        }
        if (highlightPlayerGoldBorder && !timelapseMode) renderSelectedNationGoldBorderPass({ ctx, transform: wt, nationId: playerNationId, classifiedBorders, territories, borderThicknessMultiplier: getBorderThicknessMultiplier(borderThickness) });
        if (!timelapseMode && fortificationChainsEnabled) renderFortificationChainLayer({ ctx, width, height, transform: wt, territories, wars, projection, playerNationId, fogOfWarEnabled, visibleTerritoryIds, minFortZoom: frameArmyThresholds.playerArmyMinZoom });
        renderArmyMovementsLayer({ ctx, transform: wt, territories, nations, relations, wars, seaArmies, movements, pendingWarMove, selectedTerritoryId, selectedMovementId, armyOrderSourceId, projection, playerNationId, fogOfWarEnabled, visibleTerritoryIds, minArmyZoom: frameArmyThresholds.playerArmyMinZoom, interpolatedProgress, animPhaseOverride, theaterContext, classifiedBorders, gameMode: gameMode || 'EMPIRES_1440', nowMs: frameNowMs, speed, smoothArmyAnimations, show25DSoldiers: map25DSoldiersEnabled && !timelapseMode, onAssetReady: () => setViewportRevision((v) => v + 1) });
        renderSeaArmiesLayer({
          ctx, width, height, transform: wt, seaArmies, territories, nations, relations,
          wars, projection, playerNationId, selectedSeaArmyId, fogOfWarEnabled, visibleTerritoryIds,
          minArmyZoom: navyMinZoom, foreignArmyMinZoom: navyForeignMinZoom, theaterContext,
        });
        if (!timelapseMode && (navalFleets.length > 0 || navalBattles.length > 0)) {
          renderNavalFleetsLayer({
            ctx, width, height, transform: wt, navalFleets, navalBattles, territories,
            nations, wars, projection, playerNationId, selectedNavalFleetId, navalFleetOrderSourceId,
            fogOfWarEnabled, visibleTerritoryIds, minPlayerZoom: navyMinZoom, minForeignZoom: navyForeignMinZoom,
            nowMs: frameNowMs, theaterContext, onAssetReady: () => setViewportRevision((v) => v + 1),
          });
        }
        renderCombatEffectsLayer({
          ctx, width, height, transform: wt, territories, nations, relations,
          battles, navalBattles, projection, playerNationId, fogOfWarEnabled, visibleTerritoryIds,
          minCombatZoom: frameArmyThresholds.playerArmyMinZoom, graphicsQuality, timelapseMode,
          nowMs: frameNowMs, theaterContext, besiegedTerritories,
        });
      }

      if (!timelapseMode && seasonalSnowEnabled && (mapMode === 'POLITICAL' || mapMode === 'WEATHER')) {
        renderFallingSnowOverlay({
          ctx, width, height, transform: frameTransform, projection, spherePath: cache.spherePath,
          tick, gameMode, graphicsQuality, nowMs: frameNowMs,
        });
      }

      // 3. Blit pre-rendered static labels & shields (throttled pulse redraws avoid 60fps mobile CPU spikes)
      if (refreshPulsingLabels && !isInteracting && frameNowMs - lastPulseLabelRefreshMs >= PULSE_LABEL_REFRESH_INTERVAL_MS) {
        lastPulseLabelRefreshMs = frameNowMs;
        renderStaticLabelsToBuffer(Date.now(), true);
      }
      if (labelsReadyRef.current && labelsTransformRef.current) {
        const lt = labelsTransformRef.current;
        if (lt.k === frameTransform.k && lt.x === frameTransform.x && lt.y === frameTransform.y) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(labelsCanvas, Math.round(baseOverscan * dpr), Math.round(baseOverscan * dpr), pixelW, pixelH, 0, 0, pixelW, pixelH);
          ctx.restore();
        } else if (!useAtlasNow || needsAtlasOverlayLabels) {
          const rect = computeOverscanCanvasOffsetRect(lt, frameTransform, width, height, baseOverscan);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = isInteracting ? 'medium' : 'high';
          ctx.drawImage(labelsCanvas, 0, 0, basePixelW, basePixelH, rect.offsetX, rect.offsetY, rect.scaledW, rect.scaledH);
        }
      }

      if (!timelapseMode && (map25DSoldiersEnabled || map25DCapitalsEnabled)) {
        const on25dReady = () => setViewportRevision((v) => v + 1);
        for (const wt of wrapTransforms) {
          renderMap25DFiguresLayer({ ctx, width, height, transform: wt, territories, nations, relations, wars, battles, projection, gameMode: gameMode || 'EMPIRES_1440', playerNationId, selectedTerritoryId, fogOfWarEnabled, visibleTerritoryIds, minArmyZoom: frameArmyThresholds.playerArmyMinZoom, nowMs: frameNowMs, speed, smoothArmyAnimations, show25DSoldiers: map25DSoldiersEnabled, show25DCapitals: map25DCapitalsEnabled, theaterContext, onAssetReady: on25dReady });
        }
      }

      ctx.restore();
    };

    liveDrawFrameRef.current = (
      liveTransform: MapCameraTransform,
      isInteracting: boolean
    ) => {
      drawCompositeFrame(liveTransform, isInteracting, performance.now(), false);
    };

    drawCompositeFrame(
      transformRef.current,
      isInteractingRef.current,
      nowMs,
      false
    );

    const hasActivePulses = hasActivePulseAt(Date.now());
    const hasSmoothMarch =
      smoothArmyAnimations && movements.length > 0 && speed > 0 &&
      (transform.k >= frameArmyThresholds.playerArmyMinZoom || Boolean(pendingWarMove));
    const hasActiveSnowfall =
      !timelapseMode &&
      seasonalSnowEnabled &&
      graphicsQuality !== 'LOW' &&
      speed > 0 &&
      speed < 5 &&
      (mapMode === 'POLITICAL' || mapMode === 'WEATHER') &&
      hasViewportSnowPixels({ width, height, transform, projection, tick, gameMode });

    const hasActiveCombatVfx = speed > 0 && hasVisibleCombatEffects({
      transformK: transform.k, minCombatZoom: frameArmyThresholds.playerArmyMinZoom,
      timelapseMode, territories, nations, relations, battles, navalBattles,
      playerNationId, fogOfWarEnabled, visibleTerritoryIds, theaterContext, besiegedTerritories,
    });

    const hasIdle25DSoldiers =
      !timelapseMode && speed > 0 && map25DSoldiersEnabled && smoothArmyAnimations &&
      graphicsQuality !== 'LOW' && transform.k >= frameArmyThresholds.playerArmyMinZoom;

    if (hasSmoothMarch || hasActivePulses || hasActiveSnowfall || hasActiveCombatVfx || hasIdle25DSoldiers) {
      let rafId = 0;
      let lastDrawTs = performance.now();
      const step = (ts: number) => {
        const stillPulsing = hasActivePulseAt(Date.now());
        const minFrameIntervalMs = computeMapAnimationFrameIntervalMs({
          speed, isMobileViewport, graphicsQuality, hasSmoothMarch, stillPulsing, hasActiveCombatVfx, hasActiveSnowfall,
        });
        if (!document.hidden && ts - lastDrawTs >= minFrameIntervalMs) {
          const elapsedMs = ts - lastDrawTs;
          lastDrawTs = ts;
          const drawStart = performance.now();
          drawCompositeFrame(transformRef.current, isInteractingRef.current, ts, stillPulsing);
          const drawEnd = performance.now();
          recordFrameDraw(drawEnd - drawStart, elapsedMs, drawEnd);
          if (hasActiveCombatVfx) maybePlaySpatialBattleSound({ enabled: spatialCombatAudioEnabled, speed, battles, navalBattles, territories, width, height, transform: transformRef.current, project: projection, wrapOffsets: getVisibleWorldWrapOffsets(transformRef.current, width, width, height, 40) });
        }
        if (hasSmoothMarch || stillPulsing || hasActiveCombatVfx || hasActiveSnowfall || hasIdle25DSoldiers) {
          rafId = window.requestAnimationFrame(step);
        }
      };
      rafId = window.requestAnimationFrame(step);
      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }
  }, [
    armyOrderSourceId,
    battles,
    borderGlowEnabled,
    borderThickness,
    features,
    fogOfWarEnabled,
    graphicsQuality,
    recordFrameDraw,
    mapLabelDensity,
    mapLabelScale,
    mapZoomVisibility,
    mapMode,
    movements,
    nations,
    pendingWarMove,
    playerNationId,
    relations,
    seaArmies,
    navalFleets,
    navalBattles,
    oceanSunGlintEnabled, map25DSoldiersEnabled, map25DCapitalsEnabled, fortificationChainsEnabled, highlightPlayerGoldBorder, spatialCombatAudioEnabled,
    seasonalSnowEnabled,
    selectedArmyStackId,
    selectedMovementId,
    selectedSeaArmyId,
    selectedNavalFleetId,
    navalFleetOrderSourceId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    highlightTerritoryIds,
    smoothArmyAnimations,
    speed,
    territories,
    tick,
    timelapseMode,
    gameMode,
    transform,
    transformRef,
    isInteractingRef,
    viewportRevision,
    visibleTerritoryIds,
    wars,
    showConstructionBadgesOnMap,
    showRecruitmentBadgesOnMap,
  ]);

  return (
    <div
      ref={containerRef}
      data-testid="world-map-container"
      className="relative w-full h-full overflow-hidden bg-[#080f17]"
    >
      <canvas
        ref={canvasRef}
        {...handlers}
        onContextMenu={handleCanvasContextMenu}
        className="w-full h-full cursor-grab active:cursor-grabbing block touch-none"
      />

      {(armyOrderSourceId || seaArmyOrderSourceId || navalFleetOrderSourceId) && (
        <MapOrderHints
          territories={territories}
          seaArmies={seaArmies}
          navalFleets={navalFleets}
          armyOrderSourceId={armyOrderSourceId}
          seaArmyOrderSourceId={seaArmyOrderSourceId}
          navalFleetOrderSourceId={navalFleetOrderSourceId}
          selectedTerritoryId={selectedTerritoryId}
          selectedSeaArmyId={selectedSeaArmyId}
          selectedNavalFleetId={selectedNavalFleetId}
          onCancelArmyOrder={onCancelArmyOrder}
        />
      )}

      {showMinimap && (
        <div
          data-testid="minimap-hud-dock"
          data-mobile-selection={hasBottomSelection ? 'true' : 'false'}
          className={`hud-minimap-dock absolute bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] right-[max(0.5rem,env(safe-area-inset-right,0px))] z-[22] flex flex-col items-end gap-1.5 pointer-events-none ${
            hasBottomSelection ? 'hud-minimap-avoid-selection' : ''
          }`}
        >
          {minimapTopSlot}
          <AoH3Minimap
            features={features}
            territories={territories}
            nations={nations}
            wars={wars}
            playerNationId={playerNationId}
            mapMode={mapMode}
            transform={transform}
            viewportWidth={containerRef.current?.clientWidth || 1024}
            viewportHeight={containerRef.current?.clientHeight || 640}
            compactForMobileSelection={hasBottomSelection}
            ownershipRev={ownershipRev}
            onSetMapMode={onSetMapMode}
            onJumpToCoords={(coords) =>
              centerOnCoords(coords, Math.max(2.1, Math.min(6, transformRef.current.k)))
            }
            onZoom={(factor) => zoomBy(factor)}
            onFocusCapital={() => {
              const ctx = clickContextRef.current;
              const capId = ctx.nations[ctx.playerNationId]?.capitalTerritoryId || ctx.playerNationId;
              centerOnCoords(ctx.territories[capId]?.centroid || [28.97, 41.01], 2.6);
            }}
          />
        </div>
      )}

    </div>
  );
};

export const WorldMapCanvas = React.memo(WorldMapCanvasInner);
