import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, GeoProjection } from 'd3-geo';
import { Crosshair } from 'lucide-react';
import { computeVisibleTerritoryIds } from '../engine/fogOfWarEngine';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  renderMapLabelsAndBattles,
} from '../map/mapLabelsAndUnitsRenderer';
import {
  renderArmyMovementsLayer,
  renderOceanAndPolygons,
  renderSeaArmiesLayer,
} from '../map/mapPolygonRenderer';
import {
  isSnowfallSeasonActive,
  renderFallingSnowOverlay,
} from '../map/snowEffectRenderer';
import {
  buildMapGeometryCache,
  getBaseProjectionScale,
  getPrewarmedMapGeometryCache,
  hitTestTerritoryAtPoint,
  MapGeometryCache,
  queryVisibleFeatures,
} from '../map/spatialIndex';
import { useMapGestures } from '../map/useMapGestures';
import { AoH3Minimap } from './hud/AoH3Minimap';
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
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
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
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedSeaArmyId?: string | null;
  multiSelectedTerritoryIds?: string[];
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId?: string | null;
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
  onSelectSeaArmy?: (seaArmyId: string | null) => void;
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
  playerNationId,
  selectedTerritoryId,
  selectedSeaArmyId = null,
  multiSelectedTerritoryIds,
  armyOrderSourceId,
  seaArmyOrderSourceId = null,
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
  onSelectSeaArmy,
  onExecuteArmyMove,
  onEmbarkToSea,
  onDisembarkFromSea,
  onCancelArmyOrder,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const geometryCacheRef = useRef<MapGeometryCache | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelsCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
    armyOrderSourceId: string | null;
    fogOfWarEnabled: boolean;
    borderThickness: BorderThicknessOption;
    seasonalSnowEnabled: boolean;
    borderGlowEnabled: boolean;
    weatherMonth: number;
  } | null>(null);
  const lastCenteredKeyRef = useRef<string>('');
  const lastFocusCapitalSignalRef = useRef<number>(focusCapitalSignal);
  const lastFocusCoordsSeqRef = useRef<number>(focusCoordsSignal?.seq || 0);
  const projectionCacheRef = useRef<{
    dimsKey: string;
    projection: GeoProjection;
  } | null>(null);
  const centroidCacheRef = useRef<{
    dimsKey: string;
    centroids: Record<string, [number, number]>;
  } | null>(null);
  const [viewportRevision, setViewportRevision] = useState(0);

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
    seaArmies,
    playerNationId,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    mapMode,
    mapLabelDensity,
    fogOfWarEnabled,
    visibleTerritoryIds,
    timelapseMode,
    onExecuteArmyMove,
    onSelectTerritory,
    onQuickBuildTerritory,
    onSelectSeaArmy,
    onEmbarkToSea,
    onDisembarkFromSea,
    transform: { k: 1.85, x: 0, y: 0 },
  });

  const handleCanvasTap = useCallback((clientX: number, clientY: number) => {
    if (clickContextRef.current.timelapseMode) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const cache = geometryCacheRef.current;
    if (!canvas || !container || !cache) return;

    const ctxState = clickContextRef.current;
    const rect = canvas.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const clickY = clientY - rect.top;

    const width = container.clientWidth || 1024;
    const height = container.clientHeight || 640;
    const { k, x, y } = ctxState.transform;
    const isMobileViewport = width < 768 || height < 540;
    const tapArmyThresholds = getArmyVisibilityZoomThresholds(
      getMapLabelThresholds(ctxState.mapLabelDensity, isMobileViewport),
      ctxState.mapMode
    );

    const mapX = (clickX - x) / k;
    const mapY = (clickY - y) / k;

    const baseScale = getBaseProjectionScale(width, height);
    const projection = geoNaturalEarth1()
      .scale(baseScale)
      .translate([width / 2, height / 2]);

    const coords = projection.invert?.([mapX, mapY]) as [number, number] | null;
    if (!coords) return;

    // 1. Hit-test anchored SeaArmies (fleets) in screen space before land polygons (only when visible at current zoom)
    let hitFleet: SeaArmy | null = null;
    let bestFleetDistSq = 30 * 30;
    if (k >= tapArmyThresholds.playerArmyMinZoom) {
      for (const fleet of ctxState.seaArmies) {
        if (
          fleet.ownerId !== ctxState.playerNationId &&
          ctxState.fogOfWarEnabled &&
          ctxState.visibleTerritoryIds
        ) {
          const withinRecon = Object.values(ctxState.territories).some(
            (t) =>
              ctxState.visibleTerritoryIds.has(t.id) &&
              (t.centroid[0] - fleet.coords[0]) ** 2 +
                (t.centroid[1] - fleet.coords[1]) ** 2 <=
                6.0 * 6.0
          );
          if (!withinRecon) continue;
        }
        const pt = projection(fleet.coords);
        if (!pt) continue;
        const sx = pt[0] * k + x;
        const sy = pt[1] * k + y;
        const dx = clickX - sx;
        const dy = clickY - sy;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestFleetDistSq) {
          bestFleetDistSq = dSq;
          hitFleet = fleet;
        }
      }
    }

    if (hitFleet) {
      if (
        (ctxState.armyOrderSourceId || ctxState.seaArmyOrderSourceId) &&
        ctxState.onEmbarkToSea &&
        ctxState.seaArmyOrderSourceId !== hitFleet.id
      ) {
        ctxState.onEmbarkToSea(
          hitFleet.coords,
          hitFleet.ownerId === ctxState.playerNationId ? hitFleet.id : null
        );
        return;
      }
      ctxState.onSelectSeaArmy?.(hitFleet.id);
      return;
    }

    // 2. O(log N) RBush hit-test for province polygon — instant AoH3 response!
    const hitId = hitTestTerritoryAtPoint({
      cache,
      features: ctxState.features,
      territories: ctxState.territories,
      projection,
      mapX,
      mapY,
      coords,
      zoomK: k,
    });

    if (hitId) {
      if (ctxState.seaArmyOrderSourceId && ctxState.onDisembarkFromSea) {
        ctxState.onDisembarkFromSea(ctxState.seaArmyOrderSourceId, hitId);
        return;
      }
      if (ctxState.armyOrderSourceId && ctxState.armyOrderSourceId !== hitId) {
        ctxState.onExecuteArmyMove(ctxState.armyOrderSourceId, hitId);
        return;
      }
      if (ctxState.onQuickBuildTerritory && ctxState.onQuickBuildTerritory(hitId)) {
        return;
      }
      ctxState.onSelectTerritory(hitId);
    } else {
      // 3. Open ocean tap: embark coastal army or reposition sea army onto open sea
      if (
        (ctxState.armyOrderSourceId || ctxState.seaArmyOrderSourceId) &&
        ctxState.onEmbarkToSea
      ) {
        ctxState.onEmbarkToSea(coords, null);
        return;
      }
      ctxState.onSelectTerritory(null);
    }
  }, []);

  const {
    transform,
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
  });
  const lastPerfTransformRef = useRef(transform);

  // AoH3 top-bar zoom plaque -> imperative zoom around the viewport centre.
  const lastZoomSeqRef = useRef(0);
  useEffect(() => {
    if (!zoomCommand || zoomCommand.seq === lastZoomSeqRef.current) return;
    lastZoomSeqRef.current = zoomCommand.seq;
    zoomBy(zoomCommand.factor);
  }, [zoomCommand, zoomBy]);

  clickContextRef.current = {
    features,
    territories,
    seaArmies,
    playerNationId,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    mapMode,
    mapLabelDensity,
    fogOfWarEnabled,
    visibleTerritoryIds,
    timelapseMode,
    onExecuteArmyMove,
    onSelectTerritory,
    onQuickBuildTerritory,
    onSelectSeaArmy,
    onEmbarkToSea,
    onDisembarkFromSea,
    transform,
  };

  // Preserve exact geographic center when user rotates phone between Portrait and Landscape!
  const prevSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    prevSizeRef.current = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      const { w: pw, h: ph } = prevSizeRef.current;
      if (pw > 0 && ph > 0 && (pw !== nw || ph !== nh)) {
        reprojectOnResize(pw, ph, nw, nh);
      }
      prevSizeRef.current = { w: nw, h: nh };
      setViewportRevision((v) => v + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [reprojectOnResize]);

  // Center on capital ONCE when campaign starts or nation changes (never re-snaps on war ticks or capital relocation)
  useEffect(() => {
    const capId =
      nations[playerNationId]?.capitalTerritoryId || playerNationId;
    const key = `${playerNationId}_${features.length}`;
    if (
      playerNationId &&
      territories[capId] &&
      lastCenteredKeyRef.current !== key
    ) {
      lastCenteredKeyRef.current = key;
      centerOnTerritory(capId, 2.45);
    }
  }, [playerNationId, nations, features.length, territories, centerOnTerritory]);

  // Re-center on player's capital ONLY when focusCapitalSignal explicitly increments from TopHudBar
  useEffect(() => {
    if (
      focusCapitalSignal <= 0 ||
      focusCapitalSignal === lastFocusCapitalSignalRef.current
    ) {
      return;
    }
    lastFocusCapitalSignalRef.current = focusCapitalSignal;
    const capId =
      nations[playerNationId]?.capitalTerritoryId || playerNationId;
    if (capId && territories[capId]) {
      centerOnTerritory(capId, 2.4);
    } else if (playerNationId && territories[playerNationId]) {
      centerOnTerritory(playerNationId, 2.4);
    }
  }, [focusCapitalSignal, nations, playerNationId, territories, centerOnTerritory]);

  // Smoothly focus camera on open-sea coordinates ONLY when focusCoordsSignal.seq increments
  useEffect(() => {
    const seq = focusCoordsSignal?.seq || 0;
    if (!focusCoordsSignal || seq <= 0 || seq === lastFocusCoordsSeqRef.current) {
      return;
    }
    lastFocusCoordsSeqRef.current = seq;
    centerOnCoords(focusCoordsSignal.coords, 2.5);
  }, [focusCoordsSignal, centerOnCoords]);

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
    const visibleFeatures = queryVisibleFeatures(
      cache,
      width,
      height,
      transform
    );

    if (!baseCanvasRef.current) {
      baseCanvasRef.current = document.createElement('canvas');
    }
    const baseCanvas = baseCanvasRef.current;
    if (baseCanvas.width !== pixelW || baseCanvas.height !== pixelH) {
      baseCanvas.width = pixelW;
      baseCanvas.height = pixelH;
      baseCacheDepsRef.current = null;
    }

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
      prevDeps.armyOrderSourceId === armyOrderSourceId &&
      prevDeps.fogOfWarEnabled === fogOfWarEnabled &&
      prevDeps.borderThickness === borderThickness &&
      prevDeps.seasonalSnowEnabled === seasonalSnowEnabled &&
      prevDeps.borderGlowEnabled === borderGlowEnabled &&
      prevDeps.weatherMonth === weatherMonth;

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

    if (!canReuseBaseCanvas) {
      const baseCtx = baseCanvas.getContext('2d');
      if (baseCtx) {
        baseCtx.save();
        baseCtx.setTransform(1, 0, 0, 1, 0, 0);
        baseCtx.clearRect(0, 0, pixelW, pixelH);
        baseCtx.scale(dpr, dpr);

        renderOceanAndPolygons({
          ctx: baseCtx,
          width,
          height,
          transform,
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
          armyOrderSourceId,
          fogOfWarEnabled,
          visibleTerritoryIds,
          classifiedBorders,
          borderThicknessMultiplier: getBorderThicknessMultiplier(borderThickness),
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
          armyOrderSourceId,
          fogOfWarEnabled,
          borderThickness,
          seasonalSnowEnabled,
          borderGlowEnabled,
          weatherMonth,
        };
      }
    }

    if (!labelsCanvasRef.current) {
      labelsCanvasRef.current = document.createElement('canvas');
    }
    const labelsCanvas = labelsCanvasRef.current;
    if (labelsCanvas.width !== pixelW || labelsCanvas.height !== pixelH) {
      labelsCanvas.width = pixelW;
      labelsCanvas.height = pixelH;
    }

    const renderStaticLabelsToBuffer = (pulseNowMs: number) => {
      const lCtx = labelsCanvas.getContext('2d');
      if (!lCtx) return false;
      lCtx.save();
      lCtx.setTransform(1, 0, 0, 1, 0, 0);
      lCtx.clearRect(0, 0, pixelW, pixelH);
      lCtx.scale(dpr, dpr);
      renderMapLabelsAndBattles({
        ctx: lCtx,
        width,
        height,
        transform,
        visibleFeatures,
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
        armyOrderSourceId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        projectedCentroids,
        timelapseMode,
        garrisonPulseUntilMs: garrisonPulseUntilRef.current,
        nowMs: pulseNowMs,
        gameMode,
        onAssetReady: () => setViewportRevision((v) => v + 1),
      });
      lCtx.restore();
      return true;
    };

    // Pre-render static labels, nation titles & garrison shields ONCE per state/camera change
    // so 60 FPS snowfall & marching animation frames never re-run 1,341-province BFS or text layout!
    const hasLabelsBuffer = renderStaticLabelsToBuffer(Date.now());

    const drawOverlayFrame = (frameNowMs: number, refreshPulsingLabels = false) => {
      // 1. Blit cached base polygon, topographic snow & border layer in <0.1ms
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(baseCanvas, 0, 0);
      ctx.scale(dpr, dpr);

      // 2. Draw smooth 60 FPS interpolated marching armies layer
      const interpolatedProgress = computeInterpolatedProgressMap(
        movementTweensRef.current,
        movements,
        speed,
        frameNowMs
      );
      const animPhaseOverride = computeMarchAnimPhase(frameNowMs, speed, 0);

      const isMobileViewport = width < 768 || height < 540;
      const frameArmyThresholds = getArmyVisibilityZoomThresholds(
        getMapLabelThresholds(mapLabelDensity, isMobileViewport),
        mapMode
      );

      renderArmyMovementsLayer({
        ctx,
        transform,
        territories,
        nations,
        relations,
        wars,
        seaArmies,
        movements,
        pendingWarMove,
        selectedTerritoryId,
        armyOrderSourceId,
        projection,
        playerNationId,
        fogOfWarEnabled,
        visibleTerritoryIds,
        minArmyZoom: frameArmyThresholds.playerArmyMinZoom,
        interpolatedProgress,
        animPhaseOverride,
      });

      // 2b. Draw fleets/armies anchored on open sea (plus active coastal blockades)
      renderSeaArmiesLayer({
        ctx,
        width,
        height,
        transform,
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
          transform,
          projection,
          spherePath: cache.spherePath,
          tick,
          gameMode,
          graphicsQuality,
          nowMs: frameNowMs,
        });
      }

      // 3. Blit pre-rendered static labels & shields in <0.08ms (only re-render if a garrison pulse is actively glowing)
      if (refreshPulsingLabels) {
        renderStaticLabelsToBuffer(Date.now());
      }
      if (hasLabelsBuffer) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(labelsCanvas, 0, 0);
        ctx.restore();
      } else {
        renderMapLabelsAndBattles({
          ctx,
          width,
          height,
          transform,
          visibleFeatures,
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
          armyOrderSourceId,
          fogOfWarEnabled,
          visibleTerritoryIds,
          projectedCentroids,
          timelapseMode,
          garrisonPulseUntilMs: garrisonPulseUntilRef.current,
          nowMs: Date.now(),
          gameMode,
          onAssetReady: () => setViewportRevision((v) => v + 1),
        });
      }

      ctx.restore();
    };

    drawOverlayFrame(nowMs, false);

    const hasActivePulses = Object.values(garrisonPulseUntilRef.current).some(
      (until) => until > Date.now()
    );
    const hasSmoothMarch =
      smoothArmyAnimations && movements.length > 0 && speed > 0;
    const hasActiveSnowfall =
      !timelapseMode &&
      seasonalSnowEnabled &&
      graphicsQuality !== 'LOW' &&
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
        const minFrameIntervalMs = needs60Fps ? 0 : 40;
        if (ts - lastDrawTs >= minFrameIntervalMs) {
          lastDrawTs = ts;
          drawOverlayFrame(ts, stillPulsing);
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
    seasonalSnowEnabled,
    selectedSeaArmyId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    smoothArmyAnimations,
    speed,
    territories,
    tick,
    timelapseMode,
    gameMode,
    transform,
    viewportRevision,
    visibleTerritoryIds,
    wars,
  ]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#0B1828]">
      <canvas
        ref={canvasRef}
        {...handlers}
        className="w-full h-full cursor-grab active:cursor-grabbing block touch-none"
      />

      {armyOrderSourceId && territories[armyOrderSourceId] && !selectedTerritoryId && (
        <div className="aoh3-hint absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1.5rem)]">
          <Crosshair className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span className="text-xs font-medium truncate">
            <strong>{territories[armyOrderSourceId].name}</strong> ordusu için{' '}
            {territories[armyOrderSourceId].isCoastal
              ? 'hedef şehir veya açık deniz noktası seçin'
              : 'haritadan hedef şehir seçin'}
          </span>
          <button
            onClick={onCancelArmyOrder}
            className="px-2 py-0.5 text-[10.5px] font-bold bg-[#2a1512] hover:bg-[#3a1d18] text-[#f6e6c6] rounded-[2px] border border-[#caa15a]/45 whitespace-nowrap shrink-0"
          >
            İptal
          </button>
        </div>
      )}

      {seaArmyOrderSourceId &&
        !selectedSeaArmyId &&
        seaArmies.some((s) => s.id === seaArmyOrderSourceId) && (
          <div className="aoh3-hint absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-1.5rem)]">
            <Crosshair className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span className="text-xs font-medium truncate">
              <strong>
                {seaArmies.find((s) => s.id === seaArmyOrderSourceId)?.name ||
                  'Deniz Filosu'}
              </strong>{' '}
              için haritadan kıyı şehri veya yeni deniz noktası seçin
            </span>
            <button
              onClick={onCancelArmyOrder}
              className="px-2 py-0.5 text-[10.5px] font-bold bg-[#2a1512] hover:bg-[#3a1d18] text-[#f6e6c6] rounded-[2px] border border-[#caa15a]/45 whitespace-nowrap shrink-0 cursor-pointer"
            >
              İptal
            </button>
          </div>
        )}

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
