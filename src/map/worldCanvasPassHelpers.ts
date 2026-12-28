import { GeoProjection } from 'd3-geo';
import {
  BorderThicknessOption,
  getBorderThicknessMultiplier,
  MapLabelDensityOption,
  MapLabelScaleOption,
} from '../engine/gameSettings';
import { GeoCountryFeature } from '../engine/worldBuilder';
import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { ClassifiedBorderMap } from './borderClassifier';
import {
  buildTerritoryPatchSnapshots,
  collectDirtyTerritoryPatchPlan,
  computeWorldDirtyRects,
  executeDirtyRectCanvasPatches,
  TerritoryPatchSnapshots,
} from './dirtyProvincePatcher';
import {
  canReuseBaseCanvasWithOverscanPan,
  isBaseCanvasEligibleForDirtyPatch,
  isWorldAtlasEligibleForDirtyPatch,
} from './mapBufferReuseHelpers';
import { renderOceanAndPolygons } from './mapPolygonRenderer';
import { MapGeometryCache, queryVisibleFeatures } from './spatialIndex';
import {
  BaseCanvasCacheDeps,
  canReuseWorldAtlasCache,
  isBackgroundTickAtlasChangeOnly,
  isBackgroundTickBaseChangeOnly,
  MapCameraTransform,
  WorldAtlasCacheDeps,
  WorldAtlasMetrics,
} from './worldAtlasViewport';
import { getVisibleWorldWrapOffsets } from './worldProjection';

export interface WorldAtlasSyncResult {
  built: boolean;
  patched: boolean;
}

export function syncWorldAtlasCanvasLayer(params: {
  container: HTMLDivElement;
  worldAtlasCanvasRef: { current: HTMLCanvasElement | null };
  worldAtlasDepsRef: { current: WorldAtlasCacheDeps | null };
  worldAtlasPatchSnapRef: { current: TerritoryPatchSnapshots | null };
  lastAtlasBgRebuildMsRef: { current: number };
  atlasBuildCountRef: { current: number };
  atlasPatchCountRef: { current: number };
  atlasMetrics: WorldAtlasMetrics | null;
  useAtlasForSettled: boolean;
  dimsKey: string;
  visualHash: number;
  ownershipRev: number;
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
  oceanSunGlintEnabled?: boolean;
  weatherMonth: number;
  mapLabelDensity: MapLabelDensityOption;
  mapLabelScale: MapLabelScaleOption;
  timelapseMode: boolean;
  internalBorderMinZoom: number;
  speed: number;
  nowMs: number;
  cache: MapGeometryCache;
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  projection: GeoProjection;
  visibleTerritoryIds: Set<string>;
  classifiedBorders: ClassifiedBorderMap | null;
  tick: number;
  gameMode?: GameModeId;
}): WorldAtlasSyncResult {
  const {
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
    oceanSunGlintEnabled = true,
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
  } = params;

  if (!atlasMetrics || !useAtlasForSettled) {
    return { built: false, patched: false };
  }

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
    worldAtlasPatchSnapRef.current = null;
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
    oceanSunGlintEnabled,
    weatherMonth,
    mapLabelDensity,
    mapLabelScale,
    timelapseMode,
    internalBorderMinZoom,
  };

  const prevAtlasDeps = worldAtlasDepsRef.current;
  const atlasNeedsRebuild = !canReuseWorldAtlasCache(prevAtlasDeps, nextAtlasDeps);
  if (!atlasNeedsRebuild) {
    return { built: false, patched: false };
  }

  const shouldDeferBgAtlasRebuild =
    isBackgroundTickAtlasChangeOnly(prevAtlasDeps, nextAtlasDeps, speed) &&
    nowMs - lastAtlasBgRebuildMsRef.current < 650;
  if (shouldDeferBgAtlasRebuild) {
    return { built: false, patched: false };
  }

  const atlasCtx = atlasCanvas.getContext('2d');
  if (!atlasCtx) return { built: false, patched: false };

  const sharedPatchArgs = {
    cache,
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
    borderThickness,
    seasonalSnowEnabled,
    borderGlowEnabled,
    oceanSunGlintEnabled,
    tick,
    gameMode,
    lodZoomK: 1.15,
    internalBorderMinZoom,
  };

  const nextSnapshots = buildTerritoryPatchSnapshots({
    territories,
    nations,
    relations,
    wars,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    highlightTerritoryIds,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
  });

  if (
    isWorldAtlasEligibleForDirtyPatch(prevAtlasDeps, nextAtlasDeps) &&
    worldAtlasPatchSnapRef.current
  ) {
    const plan = collectDirtyTerritoryPatchPlan({
      prevSnapshots: worldAtlasPatchSnapRef.current,
      nextSnapshots,
      territories,
    });
    if (!plan.needsFullRebuild && plan.dirtyIds.length > 0) {
      const dirtyRects = computeWorldDirtyRects({
        territoryIds: plan.dirtyIds,
        cache,
      });
      if (dirtyRects.length > 0) {
        executeDirtyRectCanvasPatches({
          ctx: atlasCtx,
          logicalWidth: atlasMetrics.pixelW,
          logicalHeight: atlasMetrics.pixelH,
          transforms: [atlasMetrics.atlasTransform],
          dprScale: 1,
          dirtyRects,
          ...sharedPatchArgs,
        });
        worldAtlasDepsRef.current = nextAtlasDeps;
        worldAtlasPatchSnapRef.current = nextSnapshots;
        lastAtlasBgRebuildMsRef.current = nowMs;
        atlasPatchCountRef.current += 1;
        container.dataset.atlasPatches = String(atlasPatchCountRef.current);
        return { built: false, patched: true };
      }
    } else if (!plan.needsFullRebuild && plan.dirtyIds.length === 0) {
      worldAtlasDepsRef.current = nextAtlasDeps;
      worldAtlasPatchSnapRef.current = nextSnapshots;
      return { built: false, patched: false };
    }
  }

  atlasCtx.save();
  atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
  atlasCtx.clearRect(0, 0, atlasMetrics.pixelW, atlasMetrics.pixelH);
  renderOceanAndPolygons({
    ctx: atlasCtx,
    width: atlasMetrics.pixelW,
    height: atlasMetrics.pixelH,
    transform: atlasMetrics.atlasTransform,
    visibleFeatures: features,
    borderThicknessMultiplier: getBorderThicknessMultiplier(borderThickness),
    ...sharedPatchArgs,
  });
  atlasCtx.restore();

  worldAtlasDepsRef.current = nextAtlasDeps;
  worldAtlasPatchSnapRef.current = nextSnapshots;
  lastAtlasBgRebuildMsRef.current = nowMs;
  atlasBuildCountRef.current += 1;
  container.dataset.atlasBuilds = String(atlasBuildCountRef.current);
  return { built: true, patched: false };
}

export interface HighZoomBaseSyncResult {
  visibleFeatures: GeoCountryFeature[];
  effectiveReuseBaseCanvas: boolean;
  built: boolean;
  patched: boolean;
}

export function syncHighZoomBaseCanvasLayer(params: {
  container: HTMLDivElement;
  baseCanvas: HTMLCanvasElement;
  baseCacheDepsRef: { current: BaseCanvasCacheDeps | null };
  basePatchSnapRef: { current: TerritoryPatchSnapshots | null };
  lastBaseBgRebuildMsRef: { current: number };
  baseBuildCountRef: { current: number };
  basePatchCountRef: { current: number };
  useAtlasForSettled: boolean;
  skipStaticLabels: boolean;
  onlySelectedLabelZoomedOut: boolean;
  dimsKey: string;
  transform: MapCameraTransform;
  overscanTransform: MapCameraTransform;
  width: number;
  height: number;
  baseOverscan: number;
  baseWidthCss: number;
  baseHeightCss: number;
  basePixelW: number;
  basePixelH: number;
  dpr: number;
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
  oceanSunGlintEnabled?: boolean;
  weatherMonth: number;
  internalBorderMinZoom: number;
  speed: number;
  nowMs: number;
  cache: MapGeometryCache;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  projection: GeoProjection;
  visibleTerritoryIds: Set<string>;
  classifiedBorders: ClassifiedBorderMap | null;
  tick: number;
  gameMode?: GameModeId;
}): HighZoomBaseSyncResult {
  const {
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
    oceanSunGlintEnabled = true,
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
  } = params;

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
    oceanSunGlintEnabled,
    weatherMonth,
    internalBorderMinZoom,
  };

  const canReuseBaseCanvas = canReuseBaseCanvasWithOverscanPan(
    prevDeps,
    nextBaseDeps,
    useAtlasForSettled
  );
  const shouldDeferBgBaseRebuild =
    !canReuseBaseCanvas &&
    isBackgroundTickBaseChangeOnly(prevDeps, nextBaseDeps, useAtlasForSettled, speed) &&
    nowMs - lastBaseBgRebuildMsRef.current < 650;
  const effectiveReuseBaseCanvas = canReuseBaseCanvas || shouldDeferBgBaseRebuild;

  const visibleFeatures =
    !useAtlasForSettled &&
    (!effectiveReuseBaseCanvas || (!skipStaticLabels && !onlySelectedLabelZoomedOut))
      ? queryVisibleFeatures(cache, baseWidthCss, baseHeightCss, overscanTransform)
      : [];

  if (useAtlasForSettled) {
    baseCacheDepsRef.current = null;
    basePatchSnapRef.current = null;
    return {
      visibleFeatures,
      effectiveReuseBaseCanvas,
      built: false,
      patched: false,
    };
  }

  if (effectiveReuseBaseCanvas) {
    return {
      visibleFeatures,
      effectiveReuseBaseCanvas: true,
      built: false,
      patched: false,
    };
  }

  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) {
    return {
      visibleFeatures,
      effectiveReuseBaseCanvas: false,
      built: false,
      patched: false,
    };
  }

  const sharedBasePatchArgs = {
    cache,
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
    borderThickness,
    seasonalSnowEnabled,
    borderGlowEnabled,
    oceanSunGlintEnabled,
    tick,
    gameMode,
    internalBorderMinZoom,
  };

  const nextSnapshots = buildTerritoryPatchSnapshots({
    territories,
    nations,
    relations,
    wars,
    mapMode,
    playerNationId,
    selectedTerritoryId,
    multiSelectedTerritoryIds,
    highlightTerritoryIds,
    armyOrderSourceId,
    fogOfWarEnabled,
    visibleTerritoryIds,
  });

  if (
    prevDeps &&
    isBaseCanvasEligibleForDirtyPatch(prevDeps, nextBaseDeps, useAtlasForSettled) &&
    basePatchSnapRef.current
  ) {
    const plan = collectDirtyTerritoryPatchPlan({
      prevSnapshots: basePatchSnapRef.current,
      nextSnapshots,
      territories,
    });
    if (!plan.needsFullRebuild && plan.dirtyIds.length > 0) {
      const dirtyRects = computeWorldDirtyRects({
        territoryIds: plan.dirtyIds,
        cache,
      });
      if (dirtyRects.length > 0) {
        // Keep the baked buffer transform (`prevDeps.k, prevDeps.x, prevDeps.y`)
        // so overscan offsets & blitting remain pixel-locked.
        const bakedOverscanTransform: MapCameraTransform = {
          k: prevDeps.k,
          x: prevDeps.x + baseOverscan,
          y: prevDeps.y + baseOverscan,
        };
        const wrapTransforms = getVisibleWorldWrapOffsets(
          bakedOverscanTransform,
          baseWidthCss,
          width,
          height,
          60
        ).map((off) =>
          off === 0
            ? bakedOverscanTransform
            : {
                ...bakedOverscanTransform,
                x: bakedOverscanTransform.x + off * bakedOverscanTransform.k,
              }
        );

        executeDirtyRectCanvasPatches({
          ctx: baseCtx,
          logicalWidth: baseWidthCss,
          logicalHeight: baseHeightCss,
          transforms: wrapTransforms,
          dprScale: dpr,
          dirtyRects,
          ...sharedBasePatchArgs,
        });
        baseCacheDepsRef.current = {
          ...nextBaseDeps,
          k: prevDeps.k,
          x: prevDeps.x,
          y: prevDeps.y,
        };
        basePatchSnapRef.current = nextSnapshots;
        basePatchCountRef.current += 1;
        lastBaseBgRebuildMsRef.current = nowMs;
        container.dataset.basePatches = String(basePatchCountRef.current);
        return {
          visibleFeatures,
          effectiveReuseBaseCanvas: false,
          built: false,
          patched: true,
        };
      }
    } else if (!plan.needsFullRebuild && plan.dirtyIds.length === 0) {
      baseCacheDepsRef.current = {
        ...nextBaseDeps,
        k: prevDeps.k,
        x: prevDeps.x,
        y: prevDeps.y,
      };
      basePatchSnapRef.current = nextSnapshots;
      return {
        visibleFeatures,
        effectiveReuseBaseCanvas: true,
        built: false,
        patched: false,
      };
    }
  }

  baseCtx.save();
  baseCtx.setTransform(1, 0, 0, 1, 0, 0);
  baseCtx.clearRect(0, 0, basePixelW, basePixelH);
  baseCtx.scale(dpr, dpr);

  const baseWrapOffsets = getVisibleWorldWrapOffsets(
    overscanTransform,
    baseWidthCss,
    width,
    height,
    60
  );
  baseWrapOffsets.forEach((off, idx) => {
    const wt =
      off === 0
        ? overscanTransform
        : {
            ...overscanTransform,
            x: overscanTransform.x + off * overscanTransform.k,
          };
    renderOceanAndPolygons({
      ctx: baseCtx,
      width: baseWidthCss,
      height: baseHeightCss,
      transform: wt,
      visibleFeatures:
        off === 0
          ? visibleFeatures
          : queryVisibleFeatures(cache, baseWidthCss, baseHeightCss, wt),
      borderThicknessMultiplier: getBorderThicknessMultiplier(borderThickness),
      skipBackdropFill: idx > 0,
      ...sharedBasePatchArgs,
    });
  });

  baseCtx.restore();
  baseCacheDepsRef.current = nextBaseDeps;
  basePatchSnapRef.current = nextSnapshots;
  baseBuildCountRef.current += 1;
  lastBaseBgRebuildMsRef.current = nowMs;
  container.dataset.baseBuilds = String(baseBuildCountRef.current);
  return {
    visibleFeatures,
    effectiveReuseBaseCanvas: false,
    built: true,
    patched: false,
  };
}
