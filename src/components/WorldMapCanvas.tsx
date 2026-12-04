import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { geoNaturalEarth1, GeoProjection } from 'd3-geo';
import { computeVisibleTerritoryIds } from '../engine/fogOfWarEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  computeNationRealmLabelLayouts,
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  NationRealmLabelLayout,
  renderCachedNationRealmLabels,
  renderMapLabelsAndBattles,
} from '../map/mapLabelsAndUnitsRenderer';
import {
  renderArmyMovementsLayer,
  renderOceanAndPolygons,
  renderSeaArmiesLayer,
} from '../map/mapPolygonRenderer';
import {
  renderNavalFleetsLayer,
} from '../map/navalFleetsRenderer';
import {
  isSnowfallSeasonActive,
  renderFallingSnowOverlay,
} from '../map/snowEffectRenderer';
import {
  buildMapGeometryCache,
  getBaseProjectionScale,
  getPrewarmedMapGeometryCache,
  MapGeometryCache,
  queryVisibleFeatures,
} from '../map/spatialIndex';
import { useMapGestures } from '../map/useMapGestures';
import { useMapClickHandlers } from '../map/useMapClickHandlers';
import { useMapCameraEffects } from '../map/useMapCameraEffects';
import { AoH3Minimap } from './hud/AoH3Minimap';
import { MapOrderHints } from './hud/MapOrderHints';
import { performanceTelemetry } from '../utils/performanceTelemetry';
import {
  BorderThicknessOption,
  getBorderThicknessMultiplier,
  getGraphicsMaxDpr,
  getMapLabelScaleMultiplier,
  GraphicsQualityOption,
  MapLabelDensityOption,
  MapLabelScaleOption,
} from '../engine/gameSettings';
import {
  buildClassifiedBorderPaths,
  ClassifiedBorderMap,
} from '../map/borderClassifier';
import {
  computeInterpolatedProgressMap,
  computeMarchAnimPhase,
  MovementTweenMap,
  syncMovementTweens,
} from '../map/armyInterpolation';
import { getCalendarMonthForTick } from '../engine/seasonalWeatherEngine';
import {
  computeBaseLayerVisualHash,
  OwnershipRevisionTracker,
} from '../map/mapVisualRevisions';
import {
  BASE_CANVAS_OVERSCAN_PX,
  canReuseWorldAtlasCache,
  computeCachedCanvasOffsetRect,
  computeOverscanCanvasOffsetRect,
  computeWorldAtlasBlitRect,
  computeWorldAtlasMetrics,
  MapCameraTransform,
  shouldUseWorldAtlas,
  WorldAtlasCacheDeps,
  WorldAtlasMetrics,
} from '../map/worldAtlasViewport';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  NavalFleet,
  PendingWarMoveRequest,
  SeaArmy,
  SpeedLevel,
  Territory,
} from '../types/game';

interface WorldMapCanvasProps {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  pendingWarMove?: PendingWarMoveRequest | null;
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedArmyStackId?: string | null;
  selectedMovementId?: string | null;
  selectedSeaArmyId?: string | null;
  selectedNavalFleetId?: string | null;
  multiSelectedTerritoryIds?: string[];
  highlightTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId?: string | null;
  navalFleetOrderSourceId?: string | null;
  mapMode: MapMode;
  mapLabelDensity?: MapLabelDensityOption;
  mapLabelScale?: MapLabelScaleOption;
  borderThickness?: BorderThicknessOption;
  graphicsQuality?: GraphicsQualityOption;
  smoothArmyAnimations?: boolean;
  seasonalSnowEnabled?: boolean;
  borderGlowEnabled?: boolean;
  fogOfWarEnabled?: boolean;
  speed?: SpeedLevel;
  tick?: number;
  gameMode?: GameModeId;
  focusCapitalSignal?: number;
  focusCoordsSignal?: { coords: [number, number]; seq: number } | null;
  /** Imperative zoom from the AoH3 top-bar `-` / `+` plaque. */
  zoomCommand?: { factor: number; seq: number } | null;
  /** Bottom-right AoH3 world plate (visible on all viewports with minimize button). */
  showMinimap?: boolean;
  /** True when SelectedProvinceBar or SeaArmyBar is visible on mobile portrait so Minimap avoids overlapping it. */
  hasBottomSelection?: boolean;
  /** Optional HUD stack (notifications / chronicle) pinned directly above the bottom-right minimap. */
  minimapTopSlot?: React.ReactNode;
  timelapseMode?: boolean;
  onSetMapMode?: (mode: MapMode) => void;
  onSelectTerritory: (territoryId: string | null) => void;
  /** Optional direct-build map click handler when Construction drawer has an active building/specialty selected. Returns true if consumed. */
  onQuickBuildTerritory?: ((territoryId: string) => boolean) | null;
  /** True when the player has the Construction Menu open so city construction badges render on the map and disappear when closed. */
  showConstructionBadgesOnMap?: boolean;
  /** True when the player has the Military/Recruitment mode open so city recruitment badges render on the map and disappear when closed. */
  showRecruitmentBadgesOnMap?: boolean;
  redirectMovementId?: string | null;
  onRedirectMarchingArmy?: (movementId: string, targetId: string) => void;
  onSelectMarchingArmy?: (movementId: string | null) => void;
  onSelectProvinceArmy?: (territoryId: string, stackId: string | null) => void;
  onSelectSeaArmy?: (seaArmyId: string | null) => void;
  onSelectNavalFleet?: (fleetId: string | null) => void;
  onOrderNavalFleetMove?: (
    fleetId: string,
    targetCoords: [number, number],
    isTargetLand?: boolean,
    targetTerritoryId?: string | null
  ) => void;
  onExecuteArmyMove: (fromId: string, toId: string) => void;
  onEmbarkToSea?: (
    coords: [number, number],
    targetSeaArmyId?: string | null
  ) => void;
  onDisembarkFromSea?: (
    sourceSeaArmyId: string,
    toTerritoryId: string
  ) => void;
  onCancelArmyOrder: () => void;
}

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
  const worldAtlasDepsRef = useRef<WorldAtlasCacheDeps | null>(null);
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
  const baseCacheDepsRef = useRef<{
    dimsKey: string;
    k: number;
    x: number;
    y: number;
    visualHash: number;
    mapMode: MapMode;
    playerNationId: string;
    selectedTerritoryId: string | null;
    multiSelectedTerritoryIds?: string[];
    highlightTerritoryIds?: string[];
    armyOrderSourceId: string | null;
    fogOfWarEnabled: boolean;
    borderThickness: BorderThicknessOption;
    seasonalSnowEnabled: boolean;
    borderGlowEnabled: boolean;
    weatherMonth: number;
  } | null>(null);
  const projectionCacheRef = useRef<{
    dimsKey: string;
    projection: GeoProjection;
  } | null>(null);
  const centroidCacheRef = useRef<{
    dimsKey: string;
    centroids: Record<string, [number, number]>;
  } | null>(null);

  const visibleTerritoryIds = useMemo(
    () =>
      computeVisibleTerritoryIds(
        territories,
        nations,
        relations,
        movements,
        battles,
        playerNationId
      ),
    [territories, nations, relations, movements, battles, playerNationId]
  );

  useEffect(() => {
    performanceTelemetry.start();
    return () => performanceTelemetry.stop();
  }, []);

  const prevPlayerGarrisonsRef = useRef<Map<string, number>>(new Map());
  const garrisonPulseUntilRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const now = Date.now();
    const prevMap = prevPlayerGarrisonsRef.current;
    const nextMap = new Map<string, number>();
    for (const t of Object.values(territories)) {
      if (!t || t.ownerId !== playerNationId) continue;
      const g = t.garrison || 0;
      nextMap.set(t.id, g);
      const prevG = prevMap.get(t.id);
      if (prevG !== undefined && g > prevG + 50) {
        garrisonPulseUntilRef.current[t.id] = now + 1400;
      }
    }
    prevPlayerGarrisonsRef.current = nextMap;
    // Prune expired pulses
    for (const [id, until] of Object.entries(garrisonPulseUntilRef.current)) {
      if (until <= now) {
        delete garrisonPulseUntilRef.current[id];
      }
    }
  }, [territories, playerNationId]);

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

    const sizeKey = `${width}x${height}`;
    let projection: GeoProjection;
    if (projectionCacheRef.current?.dimsKey === sizeKey) {
      projection = projectionCacheRef.current.projection;
    } else {
      const baseScale = getBaseProjectionScale(width, height);
      projection = geoNaturalEarth1()
        .scale(baseScale)
        .translate([width / 2, height / 2]);
      projectionCacheRef.current = { dimsKey: sizeKey, projection };
    }

    const dimsKey = `${sizeKey}_${features.length}`;
    if (
      !geometryCacheRef.current ||
      geometryCacheRef.current.dimsKey !== dimsKey
    ) {
      geometryCacheRef.current =
        getPrewarmedMapGeometryCache(dimsKey) ||
        buildMapGeometryCache(dimsKey, features, projection);
      centroidCacheRef.current = null;
    }

    if (
      !centroidCacheRef.current ||
      centroidCacheRef.current.dimsKey !== dimsKey
    ) {
      const centroids: Record<string, [number, number]> = {};
      for (const id in territories) {
        const pt = projection(territories[id].centroid);
        if (pt) centroids[id] = pt;
      }
      centroidCacheRef.current = { dimsKey, centroids };
    }
    const projectedCentroids = centroidCacheRef.current.centroids;

    const cache = geometryCacheRef.current;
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
            maxCanvasDim: graphicsQuality === 'LOW' ? 2048 : 3840,
          })
        : null;
    worldAtlasMetricsRef.current = atlasMetrics;

    const useAtlasForSettled =
      atlasMetrics !== null && shouldUseWorldAtlas(transform.k, mapMode);

    if (atlasMetrics && (useAtlasForSettled || !worldAtlasCanvasRef.current)) {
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

      if (!canReuseWorldAtlasCache(worldAtlasDepsRef.current, nextAtlasDeps)) {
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
          });
          atlasCtx.restore();

          worldAtlasDepsRef.current = nextAtlasDeps;
          atlasBuildCountRef.current += 1;
          container.dataset.atlasBuilds = String(atlasBuildCountRef.current);
        }
      }
    }

    // Cache world-space nation realm label geometry ONCE per ownership/dimension change
    // so every pan/zoom frame renders razor-sharp native-DPR vector typography (zero raster blur!)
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
    if (labelsCanvas.width !== pixelW || labelsCanvas.height !== pixelH) {
      labelsCanvas.width = pixelW;
      labelsCanvas.height = pixelH;
      labelsTransformRef.current = null;
      labelsReadyRef.current = false;
    }

    const visibleFeatures = !useAtlasForSettled
      ? queryVisibleFeatures(cache, width, height, transform)
      : [];

    if (useAtlasForSettled) {
      // Prevent stale high-zoom baseCanvas from an earlier camera position from flashing when zooming back in!
      baseCacheDepsRef.current = null;
    } else {
      const prevDeps = baseCacheDepsRef.current;
      const canReuseBaseCanvas =
        prevDeps !== null &&
        mapMode !== 'ECONOMIC' &&
        prevDeps.dimsKey === dimsKey &&
        prevDeps.k === transform.k &&
        prevDeps.x === transform.x &&
        prevDeps.y === transform.y &&
        prevDeps.visualHash === visualHash &&
        prevDeps.mapMode === mapMode &&
        prevDeps.playerNationId === playerNationId &&
        prevDeps.selectedTerritoryId === selectedTerritoryId &&
        prevDeps.multiSelectedTerritoryIds === multiSelectedTerritoryIds &&
        prevDeps.highlightTerritoryIds === highlightTerritoryIds &&
        prevDeps.armyOrderSourceId === armyOrderSourceId &&
        prevDeps.fogOfWarEnabled === fogOfWarEnabled &&
        prevDeps.borderThickness === borderThickness &&
        prevDeps.seasonalSnowEnabled === seasonalSnowEnabled &&
        prevDeps.borderGlowEnabled === borderGlowEnabled &&
        prevDeps.weatherMonth === weatherMonth;

      if (!canReuseBaseCanvas) {
        const baseCtx = baseCanvas.getContext('2d');
        if (baseCtx) {
          const overscanTransform = {
            k: transform.k,
            x: transform.x + baseOverscan,
            y: transform.y + baseOverscan,
          };
          const baseVisibleFeatures = queryVisibleFeatures(
            cache,
            baseWidthCss,
            baseHeightCss,
            overscanTransform
          );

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
            visibleFeatures: baseVisibleFeatures,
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
          };
          baseBuildCountRef.current += 1;
          container.dataset.baseBuilds = String(baseBuildCountRef.current);
        }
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
      if (useAtlasForSettled && !needsAtlasOverlayLabels) {
        labelsReadyRef.current = false;
        labelsTransformRef.current = null;
        return false;
      }
      const lCtx = labelsCanvas.getContext('2d');
      if (!lCtx) return false;
      const labelFeatures = useAtlasForSettled
        ? selectedTerritoryId &&
          !showConstructionBadgesOnMap &&
          !showRecruitmentBadgesOnMap &&
          !((mapMode === 'MILITARY' &&
            transform.k >= frameArmyThresholds.playerArmyMinZoom) ||
            (mapMode === 'RESOURCES' && transform.k >= 1.9))
          ? features.filter((f) => f.id === selectedTerritoryId)
          : queryVisibleFeatures(cache, width, height, transform)
        : visibleFeatures;

      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, pixelW, pixelH);
      lCtx.scale(dpr, dpr);
      renderMapLabelsAndBattles({
        ctx: lCtx,
        width,
        height,
        transform,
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
      const currentAtlasCanvas = worldAtlasCanvasRef.current;
      const currentAtlasMetrics = worldAtlasMetricsRef.current;
      const useAtlasNow =
        currentAtlasCanvas !== null &&
        currentAtlasMetrics !== null &&
        shouldUseWorldAtlas(frameTransform.k, mapMode);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#080f17';
      ctx.fillRect(0, 0, pixelW, pixelH);
      ctx.scale(dpr, dpr);

      if (useAtlasNow && currentAtlasCanvas && currentAtlasMetrics) {
        // 1A. Ultra-fast (<0.2ms) single drawImage blit of pre-rendered World-Space Atlas
        const blit = computeWorldAtlasBlitRect(
          currentAtlasMetrics,
          frameTransform
        );
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          currentAtlasCanvas,
          0,
          0,
          currentAtlasMetrics.pixelW,
          currentAtlasMetrics.pixelH,
          blit.destX,
          blit.destY,
          blit.destW,
          blit.destH
        );
      } else {
        // 1B. Close tactical view (> 2.8x or ECONOMIC):
        // Overscan-padded `baseCanvas` keeps left/right/top/bottom edges covered during pan/zoom-out.
        // Any extreme fallback beyond overscan blits ONLY clean `worldAtlasCanvas` (zero country text!).
        const baseDeps = baseCacheDepsRef.current;
        const canOffsetBase =
          baseDeps !== null && baseDeps.dimsKey === dimsKey;

        if (
          isInteracting &&
          currentAtlasCanvas &&
          currentAtlasMetrics &&
          worldAtlasDepsRef.current?.mapMode === mapMode
        ) {
          const atlasBlit = computeWorldAtlasBlitRect(
            currentAtlasMetrics,
            frameTransform
          );
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            currentAtlasCanvas,
            0,
            0,
            currentAtlasMetrics.pixelW,
            currentAtlasMetrics.pixelH,
            atlasBlit.destX,
            atlasBlit.destY,
            atlasBlit.destW,
            atlasBlit.destH
          );
        }

        if (canOffsetBase && baseDeps) {
          if (
            baseDeps.k === frameTransform.k &&
            baseDeps.x === frameTransform.x &&
            baseDeps.y === frameTransform.y
          ) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(
              baseCanvas,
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
          } else {
            const rect = computeOverscanCanvasOffsetRect(
              { k: baseDeps.k, x: baseDeps.x, y: baseDeps.y },
              frameTransform,
              width,
              height,
              baseOverscan
            );
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(
              baseCanvas,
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
        } else if (currentAtlasCanvas && currentAtlasMetrics) {
          const atlasBlit = computeWorldAtlasBlitRect(
            currentAtlasMetrics,
            frameTransform
          );
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            currentAtlasCanvas,
            0,
            0,
            currentAtlasMetrics.pixelW,
            currentAtlasMetrics.pixelH,
            atlasBlit.destX,
            atlasBlit.destY,
            atlasBlit.destW,
            atlasBlit.destH
          );
        }
      }

      // 1C. Razor-sharp native-DPR vector country realm names (cached world-space layout -> 0 blur at every zoom!)
      if (nationLabelLayoutCacheRef.current) {
        renderCachedNationRealmLabels({
          ctx,
          width,
          height,
          transform: frameTransform,
          layouts: nationLabelLayoutCacheRef.current.layouts,
          wars,
          playerNationId,
          mapLabelDensity,
          mapLabelScaleMultiplier: getMapLabelScaleMultiplier(mapLabelScale),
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
          ctx.drawImage(labelsCanvas, 0, 0);
          ctx.restore();
        } else if (!useAtlasNow || needsAtlasOverlayLabels) {
          const rect = computeCachedCanvasOffsetRect(
            lt,
            frameTransform,
            width,
            height
          );
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            labelsCanvas,
            0,
            0,
            pixelW,
            pixelH,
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
      smoothArmyAnimations && movements.length > 0 && speed > 0;
    const hasActiveSnowfall =
      !timelapseMode &&
      seasonalSnowEnabled &&
      graphicsQuality !== 'LOW' &&
      speed < 5 &&
      (mapMode === 'POLITICAL' || mapMode === 'WEATHER') &&
      transform.k <= 7.5 &&
      isSnowfallSeasonActive(tick, gameMode);

    // Run ultra-lightweight (<0.25ms/frame) overlay animation while armies march, pulses glow, or winter snow falls
    if (hasSmoothMarch || hasActivePulses || hasActiveSnowfall) {
      let rafId = 0;
      let lastDrawTs = performance.now();
      const step = (ts: number) => {
        const stillPulsing = Object.values(garrisonPulseUntilRef.current).some(
          (until) => until > Date.now()
        );
        const needs60Fps = hasSmoothMarch || stillPulsing;
        const minFrameIntervalMs =
          speed === 5 ? 32 : needs60Fps ? 0 : 40;
        if (ts - lastDrawTs >= minFrameIntervalMs) {
          lastDrawTs = ts;
          drawCompositeFrame(
            transformRef.current,
            isInteractingRef.current,
            ts,
            stillPulsing
          );
        }
        if (needs60Fps || hasActiveSnowfall) {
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
