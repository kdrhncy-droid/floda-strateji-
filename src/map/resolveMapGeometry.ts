import { geoNaturalEarth1, type GeoProjection } from 'd3-geo';
import type { RefObject } from 'react';
import type { GeoCountryFeature } from '../engine/worldBuilder';
import type { Territory } from '../types/game';
import { buildMapGeometryCache, getBaseProjectionScale, getPrewarmedMapGeometryCache, type MapGeometryCache } from './spatialIndex';

/** Reuse projection and geometry until the viewport or feature count changes. */
export function resolveMapGeometry({ width, height, features, territories, projectionCacheRef, geometryCacheRef, centroidCacheRef }: {
  width: number; height: number; features: GeoCountryFeature[]; territories: Record<string, Territory>;
  projectionCacheRef: RefObject<{ dimsKey: string; projection: GeoProjection } | null>;
  geometryCacheRef: RefObject<MapGeometryCache | null>;
  centroidCacheRef: RefObject<{ dimsKey: string; centroids: Record<string, [number, number]> } | null>;
}) {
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
    return { dimsKey, projection, projectedCentroids, cache };
}
