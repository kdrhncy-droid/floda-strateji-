import test from 'node:test';
import assert from 'node:assert/strict';
import RBush from 'rbush';
import { geoEquirectangular } from 'd3-geo';
import type { GeoCountryFeature } from '../engine/worldBuilder';
import {
  hitTestTerritoryAtPoint,
  queryVisibleFeatures,
  sortFeaturesForPainting,
  type MapGeometryCache,
  type SpatialFeatureItem,
} from './spatialIndex';
import type { Territory } from '../types/game';

/**
 * Nested / overlapping provinces: a tiny enclave polygon that lies entirely inside a coarse
 * mainland polygon (Gibraltar `292` inside Cádiz `724_CAD` on the refined world map). The spatial
 * index must (a) paint the small one on top and (b) return it from click hit-testing.
 */
const BIG: GeoCountryFeature = {
  type: 'Feature',
  id: '724_CAD',
  properties: { name: 'Cádiz' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-6.5, 37.2],
        [-5.0, 37.2],
        [-5.0, 35.9],
        [-6.5, 35.9],
        [-6.5, 37.2],
      ],
    ],
  },
};
const SMALL: GeoCountryFeature = {
  type: 'Feature',
  id: '292',
  properties: { name: 'Cebelitarık' },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-5.36, 36.14],
        [-5.34, 36.14],
        [-5.34, 36.11],
        [-5.36, 36.11],
        [-5.36, 36.14],
      ],
    ],
  },
};

function buildCache(): MapGeometryCache {
  const projection = geoEquirectangular().scale(100).translate([500, 250]);
  const b = (f: GeoCountryFeature): [number, number, number, number] => {
    const ring = (f.geometry as { coordinates: number[][][] }).coordinates[0];
    const xs = ring.map((p) => projection([p[0], p[1]] as [number, number])![0]);
    const ys = ring.map((p) => projection([p[0], p[1]] as [number, number])![1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const mk = (f: GeoCountryFeature): SpatialFeatureItem => {
    const [minX, minY, maxX, maxY] = b(f);
    return { minX, minY, maxX, maxY, id: f.id as string, feature: f };
  };
  const tree = new RBush<SpatialFeatureItem>();
  // Insert SMALL first so an "insertion order" implementation would return the wrong answer
  tree.insert(mk(SMALL));
  tree.insert(mk(BIG));
  return { dimsKey: 'test', paths: {}, spherePath: null, graticulePath: null, spatialTree: tree } as unknown as MapGeometryCache;
}

const territory = (id: string): Territory =>
  ({ id, ownerId: id === '292' ? '826' : '724', centroid: [-5.35, 36.12], neighbors: [] } as unknown as Territory);

test('Spatial index: nested small province paints on top of the coarse mainland polygon (painter order = area desc)', () => {
  const cache = buildCache();
  const ordered = queryVisibleFeatures(cache, 1000, 500, { k: 1, x: 0, y: 0 });
  assert.deepEqual(ordered.map((f) => f.id), ['724_CAD', '292'], 'big first, small last (drawn on top)');
  const sorted = sortFeaturesForPainting([
    { minX: 0, minY: 0, maxX: 1, maxY: 1, id: 'tiny', feature: SMALL },
    { minX: 0, minY: 0, maxX: 50, maxY: 50, id: 'huge', feature: BIG },
    { minX: 0, minY: 0, maxX: 5, maxY: 5, id: 'mid', feature: BIG },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['huge', 'mid', 'tiny']);
  // area is derived from the bbox when not precomputed, and never negative
  const neg = sortFeaturesForPainting([
    { minX: 5, minY: 5, maxX: 1, maxY: 1, id: 'swapped', feature: SMALL },
    { minX: 0, minY: 0, maxX: 1, maxY: 1, id: 'small', feature: BIG },
  ]);
  assert.equal(neg[0].id, 'swapped', '|bbox| area is used regardless of min/max order');
});

test('Spatial index: clicking inside the enclave returns the enclave, not the mainland around it', () => {
  const cache = buildCache();
  const projection = geoEquirectangular().scale(100).translate([500, 250]);
  const [mapX, mapY] = projection([-5.35, 36.12])!;
  const inside = hitTestTerritoryAtPoint({
    cache,
    features: [BIG, SMALL],
    territories: { '724_CAD': territory('724_CAD'), '292': territory('292') },
    projection,
    mapX,
    mapY,
    coords: [-5.35, 36.12],
    zoomK: 1,
    allowProximityFallback: false,
  });
  assert.equal(inside, '292', 'smallest containing polygon wins');
  const outside = hitTestTerritoryAtPoint({
    cache,
    features: [BIG, SMALL],
    territories: { '724_CAD': territory('724_CAD'), '292': territory('292') },
    projection,
    mapX: projection([-6.0, 36.5])![0],
    mapY: projection([-6.0, 36.5])![1],
    coords: [-6.0, 36.5],
    zoomK: 1,
    allowProximityFallback: false,
  });
  assert.equal(outside, '724_CAD', 'mainland still hit-testable outside the enclave');
});

function bboxOf(f: GeoCountryFeature, projection: ReturnType<typeof geoEquirectangular>): [number, number, number, number] {
  const g = f.geometry as { type: string; coordinates: number[][][] | number[][][][] };
  const polys = g.type === 'Polygon' ? [g.coordinates as number[][][]] : (g.coordinates as number[][][][]);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly[0]) {
      const p = projection([x, y] as [number, number])!;
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
  }
  return [minX, minY, maxX, maxY];
}

test('Spatial index: the refined world map resolves Gibraltar to the UK province, never to Cádiz', async () => {
  const { initializeWorld2026 } = await import('../engine/worldBuilder');
  const world = initializeWorld2026('STANDARD_2026');
  const feat292 = world.features.find((f) => f.id === '292');
  const featCad = world.features.find((f) => f.id === '724_CAD');
  assert.ok(feat292 && featCad, 'both Gibraltar and Cádiz exist on the world map');
  assert.equal(world.territories['292'].ownerId, '826', 'Gibraltar is British in 2026');
  const projection = geoEquirectangular().scale(100).translate([500, 250]);
  const box = (f: GeoCountryFeature) => bboxOf(f, projection);
  const areaOf = (b: [number, number, number, number]) => Math.abs((b[2] - b[0]) * (b[3] - b[1]));
  assert.ok(areaOf(box(feat292)) < areaOf(box(featCad)), 'Gibraltar bbox is smaller than Cádiz');
  const tree = new RBush<SpatialFeatureItem>();
  // Cádiz first, so a naive "first containing candidate" implementation would answer Cádiz
  for (const f of [featCad, feat292]) {
    const [minX, minY, maxX, maxY] = box(f);
    tree.insert({ minX, minY, maxX, maxY, id: f.id as string, feature: f, area: areaOf(box(f)) });
  }
  const cache = { dimsKey: 'test', paths: {}, spherePath: null, graticulePath: null, spatialTree: tree } as unknown as MapGeometryCache;
  const pt = [-5.345, 36.125] as [number, number];
  const [mapX, mapY] = projection(pt)!;
  const hit = hitTestTerritoryAtPoint({
    cache,
    features: [featCad, feat292],
    territories: world.territories,
    projection,
    mapX,
    mapY,
    coords: pt,
    zoomK: 1,
    allowProximityFallback: false,
  });
  assert.equal(hit, '292', 'a click on the Rock selects Cebelitarık (826), not Cádiz');
  // …and the painter puts Gibraltar after Cádiz so it is visible on top
  const ordered = queryVisibleFeatures(cache, 5000, 5000, { k: 1, x: 0, y: 0 }).map((f) => f.id);
  assert.ok(ordered.indexOf('292') > ordered.indexOf('724_CAD'), `paint order ${ordered.join(' → ')}`);
});
