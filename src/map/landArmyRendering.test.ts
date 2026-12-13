import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { getTerritorySupplyGraceDays } from '../engine/supplyLineEngine';
import { drawProvinceArmyPlates, drawProvinceSiegePlate } from './labels/provinceUnitPlatesRenderer';
import { renderArmyMovementsLayer } from './mapPolygonRenderer';
import type { ArmyMovement, Territory } from '../types/game';
import type { GeoProjection } from 'd3-geo';

function captureCanvas() {
  const rects: string[] = [];
  const fills: string[] = [];
  const strokes: string[] = [];
  const moveTos: Array<[number, number]> = [];
  const text: { text: string; color: string }[] = [];
  const state: Record<string, unknown> = { fillStyle: '#000000', strokeStyle: '#000000' };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === 'save') return () => stack.push({ ...target });
      if (key === 'restore') return () => Object.assign(target, stack.pop());
      if (key === 'moveTo') return (x: number, y: number) => moveTos.push([x, y]);
      if (key === 'fillRect') return () => rects.push(String(target.fillStyle));
      if (key === 'fill') return () => fills.push(String(target.fillStyle));
      if (key === 'stroke') return () => strokes.push(String(target.strokeStyle));
      if (key === 'fillText') return (value: string) => text.push({ text: value, color: String(target.fillStyle) });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return (value: string) => ({ width: value.length * 6 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key: string, value) { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, rects, fills, strokes, moveTos, text };
}

function assertGermanPlate(c: ReturnType<typeof captureCanvas>) {
  assert.ok(c.fills.includes('#252a2e'), 'the 1934 German national color is the counter background');
  assert.ok(c.rects.includes('#000000') && c.rects.includes('#FFFFFF') && c.rects.includes('#DD0000'), 'full DE34 code must draw the 1934 black-white-red flag, not a truncated code');
  assert.ok(c.text.some((t) => /\d/.test(t.text) && t.color === '#FFFFFF'), 'troop count is white');
}

test('1934 Germany stationary, marching and besieging armies use national color and the full historical flag code', () => {
  const world = initializeWorld2026('WW2_1934');
  const german = world.nations['276'];
  const capital = world.territories[german.capitalTerritoryId];
  assert.equal(german.flagCode, 'DE34');
  const stationary = captureCanvas();
  drawProvinceArmyPlates({
    ctx: stationary.ctx, territory: capital, nations: world.nations, relations: {}, playerNationId: '276',
    mapMode: 'POLITICAL', sx: 200, sy: 200, zoomK: 8, namePlaced: false, isSelected: false,
    isPlayerTerritory: true, isEnemy: false, isAlliedOrVassal: false, hasIntel: true,
    armyThresholds: { playerArmyMinZoom: 1, enemyBorderArmyMinZoom: 1, foreignArmyMinZoom: 1 },
    isAlliedNation: () => false, placedBoxes: [],
  });
  assertGermanPlate(stationary);

  const marching = captureCanvas();
  const movement: ArmyMovement = { id: 'm', ownerId: '276', fromTerritoryId: capital.id,
    toTerritoryId: capital.id, fromCoords: [0, 0], toCoords: [1, 1], troops: 10000,
    units: { infantry: 10000, armor: 0, airDrone: 0 }, progress: 50, isAttack: false };
  renderArmyMovementsLayer({ ctx: marching.ctx, transform: { x: 0, y: 0, k: 8 }, territories: world.territories,
    nations: world.nations, movements: [movement], projection: ((p: [number, number]) => p) as GeoProjection,
    playerNationId: '276', fogOfWarEnabled: false, visibleTerritoryIds: new Set() });
  assertGermanPlate(marching);
  assert.ok(marching.rects.includes('#d5ba42'), 'supplied marching land army must display the yellow supply bar instead of empty grey');
  assert.ok(!marching.rects.includes('#5f6059'), 'marching land army must not fall back to unknown grey supply bar');

  const unsuppliedTerrs = {
    ...world.territories,
    [capital.id]: { ...capital, unsuppliedDays: getTerritorySupplyGraceDays(capital) + 2 },
  };
  const starvingMarch = captureCanvas();
  renderArmyMovementsLayer({ ctx: starvingMarch.ctx, transform: { x: 0, y: 0, k: 8 }, territories: unsuppliedTerrs,
    nations: world.nations, movements: [movement], projection: ((p: [number, number]) => p) as GeoProjection,
    playerNationId: '276', fogOfWarEnabled: false, visibleTerritoryIds: new Set() });
  assert.ok(starvingMarch.rects.includes('#EF4444'), 'unsupplied marching army must reflect drained red supply status');

  const naval = captureCanvas();
  renderArmyMovementsLayer({ ctx: naval.ctx, transform: { x: 0, y: 0, k: 8 }, territories: world.territories,
    nations: world.nations, movements: [{ ...movement, isNaval: true }], projection: ((p: [number, number]) => p) as GeoProjection,
    playerNationId: '276', fogOfWarEnabled: false, visibleTerritoryIds: new Set() });
  assert.ok(naval.fills.includes('#102f25'), 'naval transport keeps its existing relation-colored background');
  assert.ok(!naval.fills.includes('#252a2e'));

  const siege = captureCanvas();
  const besieged = { ...capital, siege: { attackerId: '276', attackerTroops: 10000, progress: 50 } } as Territory;
  drawProvinceSiegePlate({ ctx: siege.ctx, territory: besieged, nations: world.nations, playerNationId: '276', sx: 200, sy: 200, namePlaced: false, placedBoxes: [] });
  assertGermanPlate(siege);
  assert.ok(siege.rects.includes('#d5ba42'), 'besieging army counter displays supply indicator');
});

test('selecting an empty province never draws a zero-soldier army counter', () => {
  const world = initializeWorld2026('WW2_1934');
  const capital = world.territories['276'];
  const blank = { ...capital, garrison: 0, units: { infantry: 0, armor: 0, airDrone: 0 }, stationedArmies: [] };
  const canvas = captureCanvas();
  const result = drawProvinceArmyPlates({
    ctx: canvas.ctx, territory: blank, nations: world.nations, relations: {}, playerNationId: '276',
    mapMode: 'POLITICAL', sx: 200, sy: 200, zoomK: 8, namePlaced: false, isSelected: true,
    isPlayerTerritory: true, isEnemy: false, isAlliedOrVassal: false, hasIntel: true,
    armyThresholds: { playerArmyMinZoom: 1, enemyBorderArmyMinZoom: 1, foreignArmyMinZoom: 1 },
    isAlliedNation: () => false, placedBoxes: [],
  });
  assert.equal(result, null);
  assert.equal(canvas.text.length, 0);
});

test('single-hop and multi-hop army movements end with a nation-colored arrowhead at the final destination', () => {
  const world = initializeWorld2026('WW2_1934');
  const turkey = world.nations['792'];
  const ownedIds = Object.values(world.territories)
    .filter((t) => t.ownerId === '792')
    .map((t) => t.id);
  assert.ok(ownedIds.length >= 3, 'Turkey should own at least 3 territories');
  const [fromId, midId, destId] = ownedIds;
  const destCentroid = world.territories[destId].centroid;

  // Single-hop movement: arrowhead tip must sit at toCoords (30, 40)
  const singleCap = captureCanvas();
  const singleMv: ArmyMovement = {
    id: 'mv_single', ownerId: '792', fromTerritoryId: fromId, toTerritoryId: midId,
    fromCoords: [10, 10], toCoords: [30, 40], troops: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 }, progress: 25, isAttack: false,
  };
  renderArmyMovementsLayer({
    ctx: singleCap.ctx, transform: { x: 0, y: 0, k: 8 }, territories: world.territories,
    nations: world.nations, movements: [singleMv], projection: ((p: [number, number]) => p) as GeoProjection,
    playerNationId: '792', fogOfWarEnabled: false, visibleTerritoryIds: new Set(),
  });
  assert.ok(
    singleCap.moveTos.some(([mx, my]) => Math.abs(mx - 30) < 0.01 && Math.abs(my - 40) < 0.01),
    'Single-hop movement must place arrowhead tip at destination'
  );
  assert.ok(
    singleCap.strokes.some((c) => c.startsWith('rgb(')) && singleCap.fills.some((c) => c.startsWith('rgb(')),
    `Movement vector & arrowhead must use brightened nation color for ${turkey.id}`
  );

  // Multi-hop routeQueue movement: arrowhead tip must sit at the final hop's centroid
  const multiCap = captureCanvas();
  const multiMv: ArmyMovement = {
    id: 'mv_multi', ownerId: '792', fromTerritoryId: fromId, toTerritoryId: midId,
    routeQueue: [destId], troops: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 }, progress: 25, isAttack: false,
  };
  renderArmyMovementsLayer({
    ctx: multiCap.ctx, transform: { x: 0, y: 0, k: 8 }, territories: world.territories,
    nations: world.nations, movements: [multiMv], projection: ((p: [number, number]) => p) as GeoProjection,
    playerNationId: '792', fogOfWarEnabled: false, visibleTerritoryIds: new Set(),
  });
  assert.ok(
    multiCap.moveTos.some(
      ([mx, my]) => Math.abs(mx - destCentroid[0]) < 0.01 && Math.abs(my - destCentroid[1]) < 0.01
    ),
    'Multi-hop routeQueue must terminate with an arrowhead tip at the final destination centroid'
  );
});
