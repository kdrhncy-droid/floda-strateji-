import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractOuterRingBBoxes,
  findGuaranteedInteriorPoint,
  isPointInGeometry,
  pointInOuterRing,
} from './worldGeometryHelpers';
import { isEnclosedInlandWater, isTerritoryCoastal } from './coastalGeography';
import { makeIslandRing } from './strategicIslandsInjector';
import { diversifyProvinceResource } from './provinceTopologyLinker';
import { SCENARIO_PIPELINE_REGISTRY } from './scenarioRegistry';
import { apportionIntegerTotals } from '../polygonSubdivider';

test('worldGeometryHelpers: ring containment and interior point on concave polygon', () => {
  const squareRing: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
    [0, 0],
  ];
  assert.equal(pointInOuterRing(5, 5, squareRing), true);
  assert.equal(pointInOuterRing(15, 5, squareRing), false);

  const geom = { type: 'Polygon' as const, coordinates: [squareRing] };
  assert.equal(isPointInGeometry(geom, 2, 8), true);
  const boxes = extractOuterRingBBoxes(geom);
  assert.equal(boxes.length, 1);
  assert.equal(boxes[0].minLon, 0);
  assert.equal(boxes[0].maxLat, 10);

  // Concave C-shape where geometric center (5,5) is outside
  const cRing: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 2],
    [2, 2],
    [2, 8],
    [10, 8],
    [10, 10],
    [0, 10],
    [0, 0],
  ];
  const cGeom = { type: 'Polygon' as const, coordinates: [cRing] };
  assert.equal(isPointInGeometry(cGeom, 5, 5), false);
  const interior = findGuaranteedInteriorPoint(cGeom, 5, 5);
  assert.equal(isPointInGeometry(cGeom, interior[0], interior[1]), true);
});

test('coastalGeography & strategicIslandsInjector pure helpers', () => {
  // Caspian Sea & Great Lakes are enclosed inland waters; Mediterranean is open sea
  assert.equal(isEnclosedInlandWater(51.0, 41.0), true);
  assert.equal(isEnclosedInlandWater(-84.0, 45.0), true);
  assert.equal(isEnclosedInlandWater(25.0, 36.0), false);

  assert.equal(isTerritoryCoastal({ id: 'X', isCoastal: true, resource: 'TAHIL' }), true);
  assert.equal(isTerritoryCoastal({ id: 'X', isCoastal: false, resource: 'TICARET_BOGAZI' }), false);
  assert.equal(isTerritoryCoastal({ id: 'X', isCoastal: undefined, resource: 'TICARET_BOGAZI' }), true);

  const ring = makeIslandRing(27.95, 35.92, 0.36, 0.24, 0.35);
  assert.equal(ring.length, 11);
  assert.deepEqual(ring[0], ring[ring.length - 1]);
});

test('provinceTopologyLinker & scenarioRegistry integrity', () => {
  // Curated sub-seed keeps explicit resource
  assert.equal(
    diversifyProvinceResource('792_IST', 'TICARET_BOGAZI', 'OVA', false, 29, 41, true),
    'TICARET_BOGAZI'
  );
  // Deterministic resource output for non-curated desert
  const desertRes = diversifyProvinceResource('682_TEST', 'TAHIL', 'COL', false, 45, 24, false);
  assert.ok(['PETROL', 'DOGALGAZ', 'ALTIN', 'PAMUK'].includes(desertRes));

  // Registry covers historical transformers cleanly
  assert.ok(SCENARIO_PIPELINE_REGISTRY.EMPIRES_1440?.transform);
  assert.ok(SCENARIO_PIPELINE_REGISTRY.WW2_1934?.transform);
});

test('apportionIntegerTotals conserves exact national totals across dense sub-provinces', () => {
  const allocated = apportionIntegerTotals([10, 5, 2, 1, 1, 1], 265, [12, 2, 2, 2, 2, 2]);
  assert.equal(allocated.reduce((s, v) => s + v, 0), 265);
  assert.ok(allocated[0] > allocated[1] && allocated[1] > allocated[2]);
  assert.ok(allocated.every((v, i) => v >= (i === 0 ? 12 : 2)));

  // Tight budget scales minimums proportionally while still matching exact total
  const tight = apportionIntegerTotals([10, 10, 10, 10], 8, [5, 5, 5, 5]);
  assert.equal(tight.reduce((s, v) => s + v, 0), 8);
  assert.deepEqual(tight, [2, 2, 2, 2]);
});
