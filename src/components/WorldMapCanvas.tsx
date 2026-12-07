import { resolveMapGeometry } from '../map/resolveMapGeometry';
import { GeoProjection } from 'd3-geo';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { stabilizeVisibleTerritorySet } from '../engine/fogOfWarEngine';
import {
  getBorderThicknessMultiplier,
  getGraphicsMaxDpr,
  getMapLabelScaleMultiplier,
} from '../engine/gameSettings';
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
import { buildWarEnemySet } from '../map/labels/mapLabelPolicy';
import { hasVisibleCombatEffects, renderCombatEffectsLayer } from '../map/combatEffectsRenderer';
import {
  computeNationCapitalFlagLayouts,
  computeNationRealmLabelLayouts,
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  NationCapitalFlagLayout,
  NationRealmLabelLayout,
  renderCachedNationCapitalFlags,
  renderCachedNationRealmLabels,
  renderMapLabelsAndBattles,
} from '../map/mapLabelsAndUnitsRenderer';
import {
  renderArmyMovementsLayer,
  renderOceanAndPolygons,
  renderSeaArmiesLayer,
} from '../map/mapPolygonRenderer';
import {
  computeBaseLayerVisualHash,
  OwnershipRevisionTracker,
} from '../map/mapVisualRevisions';
import {
  renderNavalFleetsLayer,
} from '../map/navalFleetsRenderer';
import {
  isSnowfallSeasonActive,
  renderFallingSnowOverlay,
} from '../map/snowEffectRenderer';
import {
  MapGeometryCache,
  queryVisibleFeatures,
} from '../map/spatialIndex';
import { useMapCameraEffects } from '../map/useMapCameraEffects';
import { useGarrisonPulses } from '../map/useGarrisonPulses';
import { useMapClickHandlers } from '../map/useMapClickHandlers';
import { useMapGestures } from '../map/useMapGestures';
import {
  BASE_CANVAS_OVERSCAN_PX,
  BaseCanvasCacheDeps,
  blitSettledMapLayer,
  canReuseBaseCanvasCache,
  canReuseWorldAtlasCache,
  computeOverscanCanvasOffsetRect,
  computeWorldAtlasMetrics,
  isBackgroundTickAtlasChangeOnly,
  isBackgroundTickBaseChangeOnly,
  isOnlySelectedLabelZoomedOut,
  MapCameraTransform,
  shouldSkipStaticLabelsBuffer,
  shouldUseWorldAtlas,
  WorldAtlasCacheDeps,
  WorldAtlasMetrics,
} from '../map/worldAtlasViewport';
import { performanceTelemetry } from '../utils/performanceTelemetry';
import { AoH3Minimap } from './hud/AoH3Minimap';
import { MapOrderHints } from './hud/MapOrderHints';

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
  borderThickness = 'NORMAL',
  graphicsQuality = 'HIGH',
  smoothArmyAnimations = true,
  seasonalSnowEnabled = true,
  borderGlowEnabled = true,
  fogOfWarEnabled = true,
  speed = 1,
  tick = 0,
  gameMode,
  focusCapitalSignal = 0,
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
  const lastAtlasBgRebuildMsRef = useRef<number>(0);
  const lastBaseBgRebuildMsRef = useRef<number>(0);
  const worldAtlasMetricsRef = useRef<WorldAtlasMetrics | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelsTransformRef = useRef<MapCameraTransform | null>(null);
  const labelsReadyRef = useRef<boolean>(false);
  const liveDrawFrameRef = useRef<
    ((liveTransform: MapCameraTransform, isInteracting: boolean) => void) | null
  >(null);
  const atlasBuildCountRef = useRef<number>(0);
  const baseBuildCountRef = useRef<number>(0);
  const movementTweensRef = useRef<MovementTweenMap>(new Map());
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

  const prevVisibleSetRef = useRef<Set<string>>(new Set());
  const visibleTerritoryIds = useMemo(() => {
    const stabilized = stabilizeVisibleTerritorySet(prevVisibleSetRef.current, fogOfWarEnabled, territories, nations, relations, movements, battles, playerNationId);
    prevVisibleSetRef.current = stabilized;
    return stabilized;
  }, [fogOfWarEnabled, territories, nations, relations, movements, battles, playerNationId]);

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
    centerOnTerritory, centerOnCoords, reprojectOnResize, zoomBy,
  });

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
    transform,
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
    const maxDpr = getGraphicsMaxDpr(graphicsQuality);
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
    const isMobileViewport = width < 768 || height < 540;
    const labelThresholds = getMapLabelThresholds(
      mapLabelDensity,
      isMobileViewport
    );
    const frameArmyThresholds = getArmyVisibilityZoomThresholds(
      labelThresholds,
      mapMode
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
            maxCanvasDim: isMobileViewport ? (graphicsQuality === 'LOW' ? 1600 : graphicsQuality === 'BALANCED' ? 2200 : 2560) : (graphicsQuality === 'LOW' ? 1920 : 2560),
          })
        : null;
    worldAtlasMetricsRef.current = atlasMetrics;

    const useAtlasForSettled =
      atlasMetrics !== null && shouldUseWorldAtlas(transform.k, mapMode);

    if (atlasMetrics && useAtlasForSettled) {
      if (!worldAtlasCanvasRef.current) {
        worldAtlasCanvasRef.current = document.createElement('canvas');
      }
      const atlasCanvas = worldAtlasCanvasRef.current;
      if (
        atlasCanvas.width !== atlasMetrics.pixelW ||
        atlasCanvas.height !== atlasMetrics.pixelH
      ) {
        atlasCanvas.width = atlasMetrics.pixelW;
        atlasCanvas.height = atlasMetrics.pixelH;
        worldAtlasDepsRef.current = null;
      }

      const nextAtlasDeps: WorldAtlasCacheDeps = {
        dimsKey,
        atlasScale: atlasMetrics.atlasScale,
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
        weatherMonth,
        mapLabelDensity,
        mapLabelScale,
        timelapseMode,
      };

      const prevAtlasDeps = worldAtlasDepsRef.current;
      const atlasNeedsRebuild = !canReuseWorldAtlasCache(
        prevAtlasDeps,
        nextAtlasDeps
      );
      const shouldDeferBgAtlasRebuild =
        isBackgroundTickAtlasChangeOnly(prevAtlasDeps, nextAtlasDeps, speed) &&
        nowMs - lastAtlasBgRebuildMsRef.current < 650;

      if (atlasNeedsRebuild && !shouldDeferBgAtlasRebuild) {
        const atlasCtx = atlasCanvas.getContext('2d');
        if (atlasCtx) {
          atlasCtx.save();
          atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
          atlasCtx.clearRect(0, 0, atlasMetrics.pixelW, atlasMetrics.pixelH);

          renderOceanAndPolygons({
            ctx: atlasCtx,
            width: atlasMetrics.pixelW,
            height: atlasMetrics.pixelH,
            transform: atlasMetrics.atlasTransform,
            cache,
            visibleFeatures: features,
            territories,
            nations,
            relations,
            wars,
            movements,
            projection,
            mapMode,
            playerNationId,
            selectedTerritoryId,
            multiSelectedTerritoryIds,
            highlightTerritoryIds,
            armyOrderSourceId,
            fogOfWarEnabled,
            visibleTerritoryIds,
            classifiedBorders,
            borderThicknessMultiplier:
              getBorderThicknessMultiplier(borderThickness),
            seasonalSnowEnabled,
            borderGlowEnabled,
            tick,
            gameMode,
            lodZoomK: 1.15,
            internalBorderMinZoom: frameArmyThresholds.playerArmyMinZoom,
          });
          atlasCtx.restore();

          worldAtlasDepsRef.current = nextAtlasDeps;
          lastAtlasBgRebuildMsRef.current = nowMs;
          atlasBuildCountRef.current += 1;
          container.dataset.atlasBuilds = String(atlasBuildCountRef.current);
        }
      }
    }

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
    }

    if (!labelsCanvasRef.current) {
      labelsCanvasRef.current = document.createElement('canvas');
    }
    const labelsCanvas = labelsCanvasRef.current;
    if (labelsCanvas.width !== basePixelW || labelsCanvas.height !== basePixelH) {
      labelsCanvas.width = basePixelW;
      labelsCanvas.height = basePixelH;
      labelsTransformRef.current = null;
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

    const prevDeps = baseCacheDepsRef.current;
    const nextBaseDeps: BaseCanvasCacheDeps = {
      dimsKey,
      k: transform.k,
      x: transform.x,
      y: transform.y,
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
      weatherMonth,
      internalBorderMinZoom: frameArmyThresholds.playerArmyMinZoom,
    };
    const canReuseBaseCanvas = canReuseBaseCanvasCache(
      prevDeps,
      nextBaseDeps,
      useAtlasForSettled
    );
    const shouldDeferBgBaseRebuild =
      !canReuseBaseCanvas &&
      isBackgroundTickBaseChangeOnly(
        prevDeps,
        nextBaseDeps,
        useAtlasForSettled,
        speed
      ) &&
      nowMs - lastBaseBgRebuildMsRef.current < 650;
    const effectiveReuseBaseCanvas =
      canReuseBaseCanvas || shouldDeferBgBaseRebuild;

    const onlySelectedLabelZoomedOut = isOnlySelectedLabelZoomedOut({
      selectedTerritoryId,
      showConstructionBadgesOnMap,
      showRecruitmentBadgesOnMap,
      mapMode,
      transformK: transform.k,
      capitalNameMinZoom: labelThresholds.capitalNameMinZoom,
      playerArmyMinZoom: frameArmyThresholds.playerArmyMinZoom,
    });

    const visibleFeatures =
      !useAtlasForSettled &&
      (!effectiveReuseBaseCanvas || (!skipStaticLabels && !onlySelectedLabelZoomedOut))
        ? queryVisibleFeatures(cache, baseWidthCss, baseHeightCss, overscanTransform)
        : [];

    if (useAtlasForSettled) {
      // Prevent stale high-zoom baseCanvas from an earlier camera position from flashing when zooming back in!
      baseCacheDepsRef.current = null;
    } else if (!effectiveReuseBaseCanvas) {
      const baseCtx = baseCanvas.getContext('2d');
      if (baseCtx) {
        baseCtx.save();
        baseCtx.setTransform(1, 0, 0, 1, 0, 0);
        baseCtx.clearRect(0, 0, basePixelW, basePixelH);
        baseCtx.scale(dpr, dpr);

        renderOceanAndPolygons({
          ctx: baseCtx,
          width: baseWidthCss,
          height: baseHeightCss,
          transform: overscanTransform,
          cache,
          visibleFeatures,
          territories,
          nations,
          relations,
          wars,
          movements,
          projection,
          mapMode,
          playerNationId,
          selectedTerritoryId,
          multiSelectedTerritoryIds,
          highlightTerritoryIds,
          armyOrderSourceId,
          fogOfWarEnabled,
          visibleTerritoryIds,
          classifiedBorders,
          borderThicknessMultiplier:
            getBorderThicknessMultiplier(borderThickness),
          seasonalSnowEnabled,
          borderGlowEnabled,
          tick,
          gameMode,
          internalBorderMinZoom: frameArmyThresholds.playerArmyMinZoom,
        });

        baseCtx.restore();
        baseCacheDepsRef.current = {
          dimsKey,
          k: transform.k,
          x: transform.x,
          y: transform.y,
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
          weatherMonth,
          internalBorderMinZoom: frameArmyThresholds.playerArmyMinZoom,
        };
        baseBuildCountRef.current += 1;
        lastBaseBgRebuildMsRef.current = nowMs;
        container.dataset.baseBuilds = String(baseBuildCountRef.current);
      }
    }

    const needsAtlasOverlayLabels =
      useAtlasForSettled &&
      (Boolean(selectedTerritoryId) ||
        showConstructionBadgesOnMap ||
        showRecruitmentBadgesOnMap ||
        (mapMode === 'MILITARY' &&
          transform.k >= frameArmyThresholds.playerArmyMinZoom) ||
        (mapMode === 'RESOURCES' && transform.k >= 1.9));

    const renderStaticLabelsToBuffer = (pulseNowMs: number): boolean => {
      if (skipStaticLabels || (useAtlasForSettled && !needsAtlasOverlayLabels)) {
        labelsReadyRef.current = false;
        labelsTransformRef.current = null;
        return false;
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
      renderMapLabelsAndBattles({
        ctx: lCtx,
        width: baseWidthCss,
        height: baseHeightCss,
        transform: overscanTransform,
        visibleFeatures: labelFeatures,
        territories,
        nations,
        relations,
        wars,
        battles,
        projection,
        mapMode,
        mapLabelDensity,
        mapLabelScaleMultiplier: getMapLabelScaleMultiplier(mapLabelScale),
        playerNationId,
        selectedTerritoryId,
        selectedArmyStackId,
        armyOrderSourceId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        projectedCentroids,
        featureWorldBounds: cache.featureWorldBounds,
        timelapseMode,
        garrisonPulseUntilMs: garrisonPulseUntilRef.current,
        nowMs: pulseNowMs,
        gameMode,
        skipNationNames: true,
        showConstructionBadgesOnMap,
        showRecruitmentBadgesOnMap,
        onAssetReady: () => setViewportRevision((v) => v + 1),
      });
      lCtx.restore();
      labelsTransformRef.current = transform;
      labelsReadyRef.current = true;
      return true;
    };

    // Pre-render labels ONCE per settled state/camera change (skipped completely in Atlas overview!)
    renderStaticLabelsToBuffer(Date.now());
    container.dataset.zoom = transform.k.toFixed(2);
    container.dataset.atlasBuilds = String(atlasBuildCountRef.current);
    container.dataset.baseBuilds = String(baseBuildCountRef.current);

    const drawCompositeFrame = (
      frameTransform: MapCameraTransform,
      isInteracting: boolean,
      frameNowMs: number,
      refreshPulsingLabels = false
    ) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#080f17';
      ctx.fillRect(0, 0, pixelW, pixelH);
      ctx.scale(dpr, dpr);

      const useAtlasNow = blitSettledMapLayer({
        ctx,
        frameTransform,
        isInteracting,
        isMobileViewport,
        speed,
        mapMode,
        dimsKey,
        width,
        height,
        pixelW,
        pixelH,
        dpr,
        baseOverscan,
        basePixelW,
        basePixelH,
        baseCanvas,
        baseDeps: baseCacheDepsRef.current,
        atlasCanvas: worldAtlasCanvasRef.current,
        atlasMetrics: worldAtlasMetricsRef.current,
        atlasMapMode: worldAtlasDepsRef.current?.mapMode,
      });

      // 1C. Capital flags appear on every country's capital right after city names vanish on zoom-out
      const mapLabelScaleMult = getMapLabelScaleMultiplier(mapLabelScale);
      if (capitalFlagLayoutCacheRef.current) {
        renderCachedNationCapitalFlags({
          ctx,
          width,
          height,
          transform: frameTransform,
          layouts: capitalFlagLayoutCacheRef.current.layouts,
          mapLabelDensity,
          mapLabelScaleMultiplier: mapLabelScaleMult,
          isMobileViewport,
        });
      }

      // 1D. Razor-sharp native-DPR vector country realm names appear when zoomed out a bit further
      if (nationLabelLayoutCacheRef.current) {
        renderCachedNationRealmLabels({
          ctx,
          width,
          height,
          transform: frameTransform,
          layouts: nationLabelLayoutCacheRef.current.layouts,
          wars,
          playerNationId,
          warEnemySet,
          mapLabelDensity,
          mapLabelScaleMultiplier: mapLabelScaleMult,
          isMobileViewport,
        });
      }

      // 2. Smooth 60 FPS interpolated marching armies layer
      const interpolatedProgress = computeInterpolatedProgressMap(
        movementTweensRef.current,
        movements,
        speed,
        frameNowMs
      );
      const animPhaseOverride = computeMarchAnimPhase(frameNowMs, speed, 0);

      renderArmyMovementsLayer({
        ctx,
        transform: frameTransform,
        territories,
        nations,
        relations,
        wars,
        seaArmies,
        movements,
        pendingWarMove,
        selectedTerritoryId,
        selectedMovementId,
        armyOrderSourceId,
        projection,
        playerNationId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        minArmyZoom: frameArmyThresholds.playerArmyMinZoom,
        interpolatedProgress,
        animPhaseOverride,
      });

      // 2b. Fleets/armies anchored on open sea
      renderSeaArmiesLayer({
        ctx,
        width,
        height,
        transform: frameTransform,
        seaArmies,
        territories,
        nations,
        relations,
        wars,
        projection,
        playerNationId,
        selectedSeaArmyId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        minArmyZoom: frameArmyThresholds.playerArmyMinZoom,
        foreignArmyMinZoom: frameArmyThresholds.foreignArmyMinZoom,
      });

      // 2b2. True Warship NavalFleets & prolonged ActiveNavalBattles (AoH3 oil-painted miniature + flag + blue count)
      if (!timelapseMode && (navalFleets.length > 0 || navalBattles.length > 0)) {
        renderNavalFleetsLayer({
          ctx,
          width,
          height,
          transform: frameTransform,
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
          minPlayerZoom: frameArmyThresholds.playerArmyMinZoom,
          minForeignZoom: frameArmyThresholds.foreignArmyMinZoom,
          nowMs: frameNowMs,
          onAssetReady: () => setViewportRevision((v) => v + 1),
        });
      }

      // 2c. Live multi-layer parallax winter snowfall (strictly clipped inside Earth globe)
      if (
        !timelapseMode &&
        seasonalSnowEnabled &&
        (mapMode === 'POLITICAL' || mapMode === 'WEATHER')
      ) {
        renderFallingSnowOverlay({
          ctx,
          width,
          height,
          transform: frameTransform,
          projection,
          spherePath: cache.spherePath,
          tick,
          gameMode,
          graphicsQuality,
          nowMs: frameNowMs,
        });
      }

      // 2d. Live land battle, siege bombardment & naval battle visual effects
      renderCombatEffectsLayer({
        ctx, width, height, transform: frameTransform, territories, nations, relations,
        battles, navalBattles, projection, playerNationId, fogOfWarEnabled, visibleTerritoryIds,
        minCombatZoom: frameArmyThresholds.playerArmyMinZoom, graphicsQuality: isMobileViewport && speed > 0 ? 'LOW' : graphicsQuality, timelapseMode, nowMs: frameNowMs,
      });

      // 3. Blit pre-rendered static labels & shields (translated via pixel offset while dragging!)
      if (refreshPulsingLabels && !isInteracting) {
        renderStaticLabelsToBuffer(Date.now());
      }
      if (labelsReadyRef.current && labelsTransformRef.current) {
        const lt = labelsTransformRef.current;
        if (
          lt.k === frameTransform.k &&
          lt.x === frameTransform.x &&
          lt.y === frameTransform.y
        ) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(
            labelsCanvas,
            Math.round(baseOverscan * dpr),
            Math.round(baseOverscan * dpr),
            pixelW,
            pixelH,
            0,
            0,
            pixelW,
            pixelH
          );
          ctx.restore();
        } else if (!useAtlasNow || needsAtlasOverlayLabels) {
          const rect = computeOverscanCanvasOffsetRect(
            lt,
            frameTransform,
            width,
            height,
            baseOverscan
          );
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            labelsCanvas,
            0,
            0,
            basePixelW,
            basePixelH,
            rect.offsetX,
            rect.offsetY,
            rect.scaledW,
            rect.scaledH
          );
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

    const hasActivePulses = Object.values(garrisonPulseUntilRef.current).some(
      (until) => until > Date.now()
    );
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
      transform.k <= 7.5 &&
      isSnowfallSeasonActive(tick, gameMode);

    const hasActiveCombatVfx = speed > 0 && hasVisibleCombatEffects({
      transformK: transform.k, minCombatZoom: frameArmyThresholds.playerArmyMinZoom,
      timelapseMode, territories, nations, relations, battles, navalBattles,
      playerNationId, fogOfWarEnabled, visibleTerritoryIds,
    });

    // Run ultra-lightweight (<0.25ms/frame) overlay animation while visible armies march, pulses glow, combat fires, or winter snow falls
    if (hasSmoothMarch || hasActivePulses || hasActiveSnowfall || hasActiveCombatVfx) {
      let rafId = 0;
      let lastDrawTs = performance.now();
      const step = (ts: number) => {
        const stillPulsing = Object.values(garrisonPulseUntilRef.current).some(
          (until) => until > Date.now()
        );
        const needs60Fps = hasSmoothMarch || stillPulsing;
        const animateCombatVfx = hasActiveCombatVfx && !isMobileViewport;
        const minFrameIntervalMs = Math.max(speed === 5 ? 50 : speed === 4 ? (isMobileViewport ? 42 : 32) : isMobileViewport && speed >= 3 ? 33 : needs60Fps ? 0 : 66, animateCombatVfx ? 33 : 0);
        if (ts - lastDrawTs >= minFrameIntervalMs) {
          lastDrawTs = ts;
          drawCompositeFrame(
            transformRef.current,
            isInteractingRef.current,
            ts,
            stillPulsing
          );
        }
        if (needs60Fps || hasActiveSnowfall || animateCombatVfx) {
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
    mapLabelDensity,
    mapLabelScale,
    mapMode,
    movements,
    nations,
    pendingWarMove,
    playerNationId,
    relations,
    seaArmies,
    navalFleets,
    navalBattles,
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

      {showMinimap && (
        <div
          data-testid="minimap-hud-dock"
          data-mobile-selection={hasBottomSelection ? 'true' : 'false'}
          className={`hud-minimap-dock absolute bottom-2 right-2 z-[22] flex flex-col items-end gap-1.5 pointer-events-none ${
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
            onSetMapMode={onSetMapMode}
            onJumpToCoords={(coords) =>
              centerOnCoords(coords, Math.max(2.1, Math.min(6, transform.k)))
            }
            onZoom={(factor) => zoomBy(factor)}
            onFocusCapital={() =>
              centerOnCoords(
                territories[
                  nations[playerNationId]?.capitalTerritoryId || playerNationId
                ]?.centroid || [28.97, 41.01],
                2.6
              )
            }
          />
        </div>
      )}

    </div>
  );
};

export const WorldMapCanvas = React.memo(WorldMapCanvasInner);
