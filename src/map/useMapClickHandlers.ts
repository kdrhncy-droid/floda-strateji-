import { isNavalLandingMovement } from '../engine/actions/redirectMarchingArmy';
import React, { useCallback } from 'react';
import type { GeoCountryFeature } from '../engine/worldBuilder';
import { isTerritoryCoastal } from '../engine/world/coastalGeography';
import type { MapLabelDensityOption } from '../engine/gameSettings';
import type { ActiveWar, ArmyMovement, DiplomaticRelation, MapMode, Nation, NavalFleet, SeaArmy, SpeedLevel, Territory } from '../types/game';
import {
  buildWarEnemySet,
  computeMapUnitScale,
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
} from './labels/mapLabelPolicy';
import { findNavalFleetAtScreenPoint } from './navalFleetsRenderer';
import { findMarchingArmyAtScreenPoint, findProvinceArmyPlateAtScreenPoint } from './armyHitTest';
import { hitTestTerritoryAtPoint, type MapGeometryCache } from './spatialIndex';
import {
  createWorldMapProjection,
  getVisibleWorldWrapOffsets,
  wrapWorldX,
} from './worldProjection';
import { computeInterpolatedProgressMap, type MovementTweenMap } from './armyInterpolation';
import type { MapCameraTransform } from './worldAtlasViewport';
import {
  buildPlayerTheaterContext,
  isCoordsNearPlayerTheater,
} from './localTheaterVisibility';

/** Snapshot of map state and callbacks used by pointer handlers. The ref is refreshed on every render. */
export interface MapClickContext {
  features: GeoCountryFeature[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  speed: SpeedLevel;
  playerNationId: string;
  selectedTerritoryId: string | null;
  selectedMovementId: string | null;
  selectedSeaArmyId: string | null;
  selectedNavalFleetId: string | null;
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  mapMode: MapMode;
  mapLabelDensity: MapLabelDensityOption;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  timelapseMode: boolean;
  redirectMovementId: string | null;
  onRedirectMarchingArmy?: (movementId: string, targetId: string) => void;
  onExecuteArmyMove: (fromId: string, toId: string) => void;
  onSelectTerritory: (territoryId: string | null) => void;
  onQuickBuildTerritory: ((territoryId: string) => boolean) | null;
  onSelectMarchingArmy?: (movementId: string | null) => void;
  onSelectProvinceArmy?: (territoryId: string, stackId: string | null) => void;
  onSelectSeaArmy?: (seaArmyId: string | null) => void;
  onSelectNavalFleet?: (fleetId: string | null) => void;
  onOrderNavalFleetMove?: (fleetId: string, targetCoords: [number, number], isTargetLand?: boolean, targetTerritoryId?: string | null) => void;
  onEmbarkToSea?: (coords: [number, number], targetSeaArmyId?: string | null) => void;
  onDisembarkFromSea?: (sourceSeaArmyId: string, toTerritoryId: string) => void;
  transform: MapCameraTransform;
}

/** Hit-testing and order dispatch for map taps and right clicks. */
export function useMapClickHandlers({ clickContextRef, canvasRef, containerRef, geometryCacheRef, movementTweensRef, transformRef }: {
  clickContextRef: React.RefObject<MapClickContext>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  geometryCacheRef: React.RefObject<MapGeometryCache | null>;
  movementTweensRef: React.RefObject<MovementTweenMap>;
  transformRef?: React.RefObject<MapCameraTransform>;
}) {
  const handleCanvasTap = useCallback((clientX: number, clientY: number) => {
    if (clickContextRef.current.timelapseMode) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const cache = geometryCacheRef.current;
    if (!canvas || !container || !cache) return;

    const ctxState = clickContextRef.current;
    const rect = canvas.getBoundingClientRect();
    const width = container.clientWidth || rect.width || 1024;
    const height = container.clientHeight || rect.height || 640;
    const scaleX = rect.width > 0 ? width / rect.width : 1;
    const scaleY = rect.height > 0 ? height / rect.height : 1;
    const clickX = (clientX - rect.left) * scaleX;
    const clickY = (clientY - rect.top) * scaleY;

    const liveTransform = transformRef?.current ?? ctxState.transform;
    const { k, x, y } = liveTransform;
    const isMobileViewport = width < 768 || height < 540;
    const tapArmyThresholds = getArmyVisibilityZoomThresholds(
      getMapLabelThresholds(ctxState.mapLabelDensity, isMobileViewport),
      ctxState.mapMode
    );

    const rawMapX = (clickX - x) / k;
    const mapX = wrapWorldX(rawMapX, width, height);
    const mapY = (clickY - y) / k;

    const projection = createWorldMapProjection(width, height);

    const coords = projection.invert?.([mapX, mapY]) as [number, number] | null;
    if (!coords) return;

    if (ctxState.redirectMovementId) {
      const hitId = hitTestTerritoryAtPoint({ cache, features: ctxState.features, territories: ctxState.territories, projection, mapX, mapY, coords, zoomK: k });
      if (hitId) ctxState.onRedirectMarchingArmy?.(ctxState.redirectMovementId, hitId);
      return;
    }

    const wrapTransforms = getVisibleWorldWrapOffsets(liveTransform, width, width, height, 60).map(
      (off) => (off === 0 ? liveTransform : { ...liveTransform, x: liveTransform.x + off * k })
    );

    // 0. Hit-test true Warship NavalFleets first so clicking a fleet always selects or engages it cleanly
    let hitNavalFleet: NavalFleet | null = null;
    for (const wt of wrapTransforms) {
      hitNavalFleet = findNavalFleetAtScreenPoint({
        clickX,
        clickY,
        navalFleets: ctxState.navalFleets,
        territories: ctxState.territories,
        projection,
        transform: wt,
        playerNationId: ctxState.playerNationId,
        fogOfWarEnabled: ctxState.fogOfWarEnabled,
        visibleTerritoryIds: ctxState.visibleTerritoryIds,
        minPlayerZoom: tapArmyThresholds.playerArmyMinZoom,
        minForeignZoom: tapArmyThresholds.foreignArmyMinZoom,
        selectedNavalFleetId: ctxState.selectedNavalFleetId,
      });
      if (hitNavalFleet) break;
    }

    if (hitNavalFleet) {
      if (
        ctxState.navalFleetOrderSourceId &&
        ctxState.onOrderNavalFleetMove &&
        ctxState.navalFleetOrderSourceId !== hitNavalFleet.id
      ) {
        ctxState.onOrderNavalFleetMove(
          ctxState.navalFleetOrderSourceId,
          hitNavalFleet.coords,
          false
        );
        return;
      }
      ctxState.onSelectNavalFleet?.(hitNavalFleet.id);
      return;
    }

    // 1. Hit-test anchored SeaArmies (embarked land armies) in screen space before land polygons
    let hitFleet: SeaArmy | null = null;
    const seaHitRadius = Math.max(18, 30 * computeMapUnitScale(k));
    let bestFleetDistSq = seaHitRadius * seaHitRadius;
    if (k >= tapArmyThresholds.playerArmyMinZoom) {
      const seaTheater = buildPlayerTheaterContext({
        territories: ctxState.territories,
        playerNationId: ctxState.playerNationId,
        seaArmies: ctxState.seaArmies,
      });
      for (const fleet of ctxState.seaArmies) {
        if (
          fleet.ownerId !== ctxState.playerNationId &&
          fleet.id !== ctxState.selectedSeaArmyId &&
          !isCoordsNearPlayerTheater(fleet.coords, seaTheater)
        ) {
          continue;
        }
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
        for (const wt of wrapTransforms) {
          const sx = pt[0] * k + wt.x;
          const sy = pt[1] * k + wt.y;
          const dx = clickX - sx;
          const dy = clickY - sy;
          const dSq = dx * dx + dy * dy;
          if (dSq <= bestFleetDistSq) {
            bestFleetDistSq = dSq;
            hitFleet = fleet;
          }
        }
      }
    }

    if (hitFleet) {
      if (ctxState.navalFleetOrderSourceId && ctxState.onOrderNavalFleetMove) {
        // Warships ignore embarked land armies and simply sail to those sea coordinates
        ctxState.onOrderNavalFleetMove(
          ctxState.navalFleetOrderSourceId,
          hitFleet.coords,
          false
        );
        return;
      }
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

    // 1B. Direct screen-space hit-test for marching land armies AND stacked province army plates
    // (allows clicking armies directly anywhere on the map — even floating over borders/water or stacked above provinces)
    if (
      !ctxState.armyOrderSourceId &&
      !ctxState.seaArmyOrderSourceId &&
      !ctxState.navalFleetOrderSourceId &&
      !ctxState.onQuickBuildTerritory
    ) {
      const tapInterpolatedProgress = computeInterpolatedProgressMap(
        movementTweensRef.current,
        ctxState.movements,
        ctxState.speed,
        performance.now()
      );
      let hitMarchingArmy: ArmyMovement | null = null;
      for (const wt of wrapTransforms) {
        hitMarchingArmy = findMarchingArmyAtScreenPoint({
          clickX,
          clickY,
          movements: ctxState.movements,
          territories: ctxState.territories,
          nations: ctxState.nations,
          relations: ctxState.relations,
          projection,
          transform: wt,
          playerNationId: ctxState.playerNationId,
          fogOfWarEnabled: ctxState.fogOfWarEnabled,
          visibleTerritoryIds: ctxState.visibleTerritoryIds,
          minArmyZoom: tapArmyThresholds.playerArmyMinZoom,
          interpolatedProgress: tapInterpolatedProgress,
        });
        if (hitMarchingArmy) break;
      }
      if (hitMarchingArmy && ctxState.onSelectMarchingArmy) {
        ctxState.onSelectMarchingArmy(hitMarchingArmy.id);
        return;
      }

      const tapLabelThresholds = getMapLabelThresholds(
        ctxState.mapLabelDensity,
        isMobileViewport
      );
      let hitProvincePlate: { territoryId: string; stackId: string | null } | null = null;
      for (const wt of wrapTransforms) {
        hitProvincePlate = findProvinceArmyPlateAtScreenPoint({
          clickX,
          clickY,
          territories: ctxState.territories,
          nations: ctxState.nations,
          relations: ctxState.relations,
          warEnemySet: buildWarEnemySet(ctxState.wars, ctxState.playerNationId),
          projection,
          transform: wt,
          playerNationId: ctxState.playerNationId,
          selectedTerritoryId: ctxState.selectedTerritoryId,
          mapMode: ctxState.mapMode,
          fogOfWarEnabled: ctxState.fogOfWarEnabled,
          visibleTerritoryIds: ctxState.visibleTerritoryIds,
          labelThresholds: tapLabelThresholds,
          armyThresholds: tapArmyThresholds,
        });
        if (hitProvincePlate) break;
      }
      if (hitProvincePlate && ctxState.onSelectProvinceArmy) {
        ctxState.onSelectProvinceArmy(
          hitProvincePlate.territoryId,
          hitProvincePlate.stackId
        );
        return;
      }
    }

    // 2. O(log N) RBush hit-test for province polygon — instant AoH3 response!
    // Disable centroid proximity fallback when ordering fleets, sea armies, or coastal land armies so clicks on coastal water stay on water.
    const isCoastalArmyOrder = Boolean(
      ctxState.armyOrderSourceId &&
        isTerritoryCoastal(ctxState.territories[ctxState.armyOrderSourceId])
    );
    const hitId = hitTestTerritoryAtPoint({
      cache,
      features: ctxState.features,
      territories: ctxState.territories,
      projection,
      mapX,
      mapY,
      coords,
      zoomK: k,
      allowProximityFallback: !(
        ctxState.navalFleetOrderSourceId ||
        ctxState.seaArmyOrderSourceId ||
        isCoastalArmyOrder
      ),
    });

    if (hitId) {
      if (ctxState.navalFleetOrderSourceId && ctxState.onOrderNavalFleetMove) {
        // Warships can move to open water or dock at any owned coastal port with a shipyard (never enemy/inland land)
        ctxState.onOrderNavalFleetMove(
          ctxState.navalFleetOrderSourceId,
          coords,
          true,
          hitId
        );
        return;
      }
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
      // 3. Open ocean tap: move warship fleet, embark coastal army, or reposition sea army onto open sea
      if (ctxState.navalFleetOrderSourceId && ctxState.onOrderNavalFleetMove) {
        ctxState.onOrderNavalFleetMove(
          ctxState.navalFleetOrderSourceId,
          coords,
          false
        );
        return;
      }
      if (
        (ctxState.armyOrderSourceId || ctxState.seaArmyOrderSourceId) &&
        ctxState.onEmbarkToSea
      ) {
        ctxState.onEmbarkToSea(coords, null);
        return;
      }
      ctxState.onSelectTerritory(null);
    }
  }, [clickContextRef, canvasRef, containerRef, geometryCacheRef, movementTweensRef]);

  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const ctxState = clickContextRef.current;
      if (ctxState.timelapseMode) return;
      const canvas = canvasRef.current;
      const container = containerRef.current;
      const cache = geometryCacheRef.current;
      if (!canvas || !container || !cache) return;

      const rect = canvas.getBoundingClientRect();
      const width = container.clientWidth || rect.width || 1024;
      const height = container.clientHeight || rect.height || 640;
      const scaleX = rect.width > 0 ? width / rect.width : 1;
      const scaleY = rect.height > 0 ? height / rect.height : 1;
      const clickX = (e.clientX - rect.left) * scaleX;
      const clickY = (e.clientY - rect.top) * scaleY;
      const liveTransform = transformRef?.current ?? ctxState.transform;
      const { k, x, y } = liveTransform;
      const rawMapX = (clickX - x) / k;
      const mapX = wrapWorldX(rawMapX, width, height);
      const mapY = (clickY - y) / k;
      const projection = createWorldMapProjection(width, height);
      const coords = projection.invert?.([mapX, mapY]) as [number, number] | null;
      if (!coords) return;

      const selectedMarch = ctxState.movements.find(m => m.id === ctxState.selectedMovementId && m.ownerId === ctxState.playerNationId && (!m.isNaval || isNavalLandingMovement(m)) && !m.isRetreating);
      if (selectedMarch && ctxState.onRedirectMarchingArmy) {
        const hitId = hitTestTerritoryAtPoint({ cache, features: ctxState.features, territories: ctxState.territories, projection, mapX, mapY, coords, zoomK: k });
        if (hitId) ctxState.onRedirectMarchingArmy(selectedMarch.id, hitId);
        return;
      }

      const selectedFleet = ctxState.selectedNavalFleetId
        ? ctxState.navalFleets.find(
            (f) =>
              f.id === ctxState.selectedNavalFleetId &&
              f.ownerId === ctxState.playerNationId
          )
        : null;
      const activeNavalSourceId =
        ctxState.navalFleetOrderSourceId || selectedFleet?.id || null;

      if (activeNavalSourceId && ctxState.onOrderNavalFleetMove) {
        const isMobileViewport = width < 768 || height < 540;
        const tapArmyThresholds = getArmyVisibilityZoomThresholds(
          getMapLabelThresholds(ctxState.mapLabelDensity, isMobileViewport),
          ctxState.mapMode
        );
        const hitNavalFleet = findNavalFleetAtScreenPoint({
          clickX,
          clickY,
          navalFleets: ctxState.navalFleets,
          territories: ctxState.territories,
          projection,
          transform: liveTransform,
          playerNationId: ctxState.playerNationId,
          fogOfWarEnabled: ctxState.fogOfWarEnabled,
          visibleTerritoryIds: ctxState.visibleTerritoryIds,
          minPlayerZoom: tapArmyThresholds.playerArmyMinZoom,
          minForeignZoom: tapArmyThresholds.foreignArmyMinZoom,
          selectedNavalFleetId: ctxState.selectedNavalFleetId,
        });
        if (hitNavalFleet && hitNavalFleet.id !== activeNavalSourceId) {
          ctxState.onOrderNavalFleetMove(activeNavalSourceId, hitNavalFleet.coords, false);
          return;
        }
        const hitId = hitTestTerritoryAtPoint({
          cache,
          features: ctxState.features,
          territories: ctxState.territories,
          projection,
          mapX,
          mapY,
          coords,
          zoomK: k,
          allowProximityFallback: false,
        });
        if (hitId) {
          ctxState.onOrderNavalFleetMove(activeNavalSourceId, coords, true, hitId);
        } else {
          ctxState.onOrderNavalFleetMove(activeNavalSourceId, coords, false);
        }
        return;
      }

      const selectedSea = ctxState.selectedSeaArmyId
        ? ctxState.seaArmies.find(
            (s) =>
              s.id === ctxState.selectedSeaArmyId &&
              s.ownerId === ctxState.playerNationId
          )
        : null;
      const activeSeaSourceId =
        ctxState.seaArmyOrderSourceId || selectedSea?.id || null;
      if (activeSeaSourceId) {
        const hitId = hitTestTerritoryAtPoint({
          cache,
          features: ctxState.features,
          territories: ctxState.territories,
          projection,
          mapX,
          mapY,
          coords,
          zoomK: k,
          allowProximityFallback: false,
        });
        if (hitId && ctxState.onDisembarkFromSea) {
          ctxState.onDisembarkFromSea(activeSeaSourceId, hitId);
          return;
        }
        if (!hitId && ctxState.onEmbarkToSea) {
          ctxState.onEmbarkToSea(coords, null);
          return;
        }
      }

      const selectedTerr = ctxState.selectedTerritoryId
        ? ctxState.territories[ctxState.selectedTerritoryId]
        : null;
      const activeLandSourceId =
        ctxState.armyOrderSourceId ||
        (selectedTerr &&
        selectedTerr.ownerId === ctxState.playerNationId &&
        !selectedTerr.isOccupied &&
        selectedTerr.garrison > 0
          ? selectedTerr.id
          : null);
      if (activeLandSourceId) {
        const sourceIsCoastal = isTerritoryCoastal(
          ctxState.territories[activeLandSourceId]
        );
        const hitId = hitTestTerritoryAtPoint({
          cache,
          features: ctxState.features,
          territories: ctxState.territories,
          projection,
          mapX,
          mapY,
          coords,
          zoomK: k,
          allowProximityFallback: !sourceIsCoastal,
        });
        if (hitId && hitId !== activeLandSourceId) {
          ctxState.onExecuteArmyMove(activeLandSourceId, hitId);
        } else if (!hitId && sourceIsCoastal && ctxState.onEmbarkToSea) {
          ctxState.onEmbarkToSea(coords, null);
        }
      }
    },
    [clickContextRef, canvasRef, containerRef, geometryCacheRef]
  );

  return { handleCanvasTap, handleCanvasContextMenu };
}
