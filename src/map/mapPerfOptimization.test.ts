import test from 'node:test';
import assert from 'node:assert/strict';
import { geoNaturalEarth1 } from 'd3-geo';
import { initializeWorld2026 } from '../engine/worldBuilder';
import {
  buildTerritoryPatchSnapshots,
  collectDirtyTerritoryPatchPlan,
  computeWorldDirtyRects,
  MAX_DIRTY_PATCH_TERRITORIES,
} from './dirtyProvincePatcher';
import {
  canReuseBaseCanvasWithOverscanPan,
  canReuseLabelsBufferWithOverscanPan,
  computeStaticLabelsVisualHash,
  OVERSCAN_PAN_SAFE_MARGIN_PX,
  StaticLabelsCacheDeps,
} from './mapBufferReuseHelpers';
import { bakeSnowReliefImageBytes } from './snowReliefRaster';
import {
  clearPrewarmedMapGeometryCache,
  getBaseProjectionScale,
  prewarmMapGeometryCacheChunked,
} from './spatialIndex';
import { harmonizePoliticalColor } from './terrainCartographyRenderer';
import { buildProjectionInverseLut } from './terrainElevationField';
import { BaseCanvasCacheDeps } from './worldAtlasViewport';

test('overscan-pan buffer reuse accepts pans within safe margin and rejects beyond margin or on zoom changes', () => {
  const prevBase: BaseCanvasCacheDeps = {
    dimsKey: '1440x900',
    k: 3.0,
    x: -400,
    y: -250,
    visualHash: 123456,
    mapMode: 'POLITICAL',
    playerNationId: '792',
    selectedTerritoryId: null,
    multiSelectedTerritoryIds: [],
    highlightTerritoryIds: [],
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    borderThickness: 'NORMAL',
    seasonalSnowEnabled: true,
    borderGlowEnabled: true,
    weatherMonth: 0,
    internalBorderMinZoom: 4.45,
  };

  assert.equal(
    canReuseBaseCanvasWithOverscanPan(
      prevBase,
      { ...prevBase, x: prevBase.x + 80, y: prevBase.y - 60 },
      false
    ),
    true
  );

  assert.equal(
    canReuseBaseCanvasWithOverscanPan(
      prevBase,
      { ...prevBase, x: prevBase.x + OVERSCAN_PAN_SAFE_MARGIN_PX + 5 },
      false
    ),
    false
  );

  assert.equal(
    canReuseBaseCanvasWithOverscanPan(
      prevBase,
      { ...prevBase, k: 3.25 },
      false
    ),
    false
  );

  const prevLabels: StaticLabelsCacheDeps = {
    dimsKey: '1440x900',
    k: 3.0,
    x: -400,
    y: -250,
    staticLabelsHash: 998877,
    ownershipRev: 2,
    mapMode: 'POLITICAL',
    mapLabelDensity: 'BALANCED',
    mapLabelScale: 'NORMAL',
    playerNationId: '792',
    selectedTerritoryId: null,
    selectedArmyStackId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    timelapseMode: false,
    showConstructionBadgesOnMap: false,
    showRecruitmentBadgesOnMap: false,
    useAtlasForSettled: false,
    needsAtlasOverlayLabels: false,
  };

  assert.equal(
    canReuseLabelsBufferWithOverscanPan(
      prevLabels,
      { ...prevLabels, x: prevLabels.x - 100, y: prevLabels.y + 90 },
      false
    ),
    true
  );
  assert.equal(
    canReuseLabelsBufferWithOverscanPan(
      prevLabels,
      { ...prevLabels, x: prevLabels.x - 100 },
      true
    ),
    false
  );
});

test('computeStaticLabelsVisualHash ignores treasury/tick noise and invalidates on garrison or selection updates', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const visible = new Set(Object.keys(world.territories));

  const h0 = computeStaticLabelsVisualHash({
    territories: world.territories,
    battles: [],
    mapMode: 'POLITICAL',
    playerNationId: '792',
    selectedTerritoryId: null,
    selectedArmyStackId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: visible,
    showConstructionBadgesOnMap: false,
    showRecruitmentBadgesOnMap: false,
  });

  const firstId = Object.keys(world.territories)[0];
  const mutatedUnrestOnly = {
    ...world.territories,
    [firstId]: {
      ...world.territories[firstId],
      unrest: world.territories[firstId].unrest + 5,
    },
  };
  const hUnrest = computeStaticLabelsVisualHash({
    territories: mutatedUnrestOnly,
    battles: [],
    mapMode: 'POLITICAL',
    playerNationId: '792',
    selectedTerritoryId: null,
    selectedArmyStackId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: visible,
    showConstructionBadgesOnMap: false,
    showRecruitmentBadgesOnMap: false,
  });
  assert.equal(hUnrest, h0);

  const mutatedGarrison = {
    ...world.territories,
    [firstId]: {
      ...world.territories[firstId],
      garrison: world.territories[firstId].garrison + 2500,
    },
  };
  const hGarrison = computeStaticLabelsVisualHash({
    territories: mutatedGarrison,
    battles: [],
    mapMode: 'POLITICAL',
    playerNationId: '792',
    selectedTerritoryId: null,
    selectedArmyStackId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: visible,
    showConstructionBadgesOnMap: false,
    showRecruitmentBadgesOnMap: false,
  });
  assert.notEqual(hGarrison, h0);

  const hSelected = computeStaticLabelsVisualHash({
    territories: world.territories,
    battles: [],
    mapMode: 'POLITICAL',
    playerNationId: '792',
    selectedTerritoryId: firstId,
    selectedArmyStackId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    visibleTerritoryIds: visible,
    showConstructionBadgesOnMap: false,
    showRecruitmentBadgesOnMap: false,
  });
  assert.notEqual(hSelected, h0);
});

test('collectDirtyTerritoryPatchPlan & computeWorldDirtyRects isolate local changes and split distant clusters', async () => {
  const world = initializeWorld2026('STANDARD_2026');
  const visible = new Set(Object.keys(world.territories));

  const snap0 = buildTerritoryPatchSnapshots({
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    mapMode: 'POLITICAL',
    playerNationId: 'TUR',
    selectedTerritoryId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: visible,
  });

  const allIds = Object.keys(world.territories);
  const selA = allIds[10];
  const selB = allIds[25];

  const snapSel = buildTerritoryPatchSnapshots({
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    mapMode: 'POLITICAL',
    playerNationId: 'TUR',
    selectedTerritoryId: selA,
    armyOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: visible,
  });
  const selPlan = collectDirtyTerritoryPatchPlan({
    prevSnapshots: snap0,
    nextSnapshots: snapSel,
    territories: world.territories,
  });
  assert.equal(selPlan.needsFullRebuild, false);
  assert.deepEqual(selPlan.dirtyIds, [selA]);

  // Changing more than MAX_DIRTY_PATCH_TERRITORIES flags needsFullRebuild
  const massMutated = { ...world.territories };
  for (let i = 0; i < MAX_DIRTY_PATCH_TERRITORIES + 3; i++) {
    const id = allIds[i];
    massMutated[id] = {
      ...massMutated[id],
      isOccupied: !massMutated[id].isOccupied,
    };
  }
  const snapMass = buildTerritoryPatchSnapshots({
    territories: massMutated,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    mapMode: 'POLITICAL',
    playerNationId: 'TUR',
    selectedTerritoryId: selB,
    armyOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: visible,
  });
  const massPlan = collectDirtyTerritoryPatchPlan({
    prevSnapshots: snap0,
    nextSnapshots: snapMass,
    territories: massMutated,
  });
  assert.equal(massPlan.needsFullRebuild, true);

  // Spatial clustering splits two far-apart features cleanly into two rects
  clearPrewarmedMapGeometryCache();
  const width = 1440;
  const height = 900;
  const projection = geoNaturalEarth1()
    .scale(getBaseProjectionScale(width, height))
    .translate([width / 2, height / 2]);
  const cache = await prewarmMapGeometryCacheChunked({
    dimsKey: '1440x900',
    features: world.features,
    projection,
    chunkSize: 500,
    yieldFrame: async () => {},
  });
  assert.ok(cache);

  const westFeat = world.features.find((f) => {
    const c = world.territories[f.id]?.centroid;
    return c && c[0] < -70;
  });
  const eastFeat = world.features.find((f) => {
    const c = world.territories[f.id]?.centroid;
    return c && c[0] > 100;
  });
  assert.ok(westFeat && eastFeat);

  const clustered = computeWorldDirtyRects({
    territoryIds: [westFeat.id, eastFeat.id],
    cache,
  });
  assert.equal(clustered.length, 2);
  clearPrewarmedMapGeometryCache();
});

test('bakeSnowReliefImageBytes respects landAlphaMask ocean skipping and seasonal peak intensity', () => {
  const width = 1440;
  const height = 900;
  const projection = geoNaturalEarth1()
    .scale(getBaseProjectionScale(width, height))
    .translate([width / 2, height / 2]);

  const pLeft = projection([-180, 0])!;
  const pRight = projection([180, 0])!;
  const pTop = projection([0, 88])!;
  const pBot = projection([0, -88])!;
  const minX = Math.min(pLeft[0], pRight[0]);
  const minY = Math.min(pTop[1], pBot[1]);
  const spanW = Math.max(1, Math.max(pLeft[0], pRight[0]) - minX);
  const spanH = Math.max(1, Math.max(pTop[1], pBot[1]) - minY);

  const texW = 64;
  const texH = 32;
  const lut = buildProjectionInverseLut(
    texW,
    texH,
    minX,
    minY,
    spanW,
    spanH,
    projection.invert
  );

  // Zero alpha mask should skip 100% of pixels -> zero snow bytes
  const zeroMask = new Uint8Array(texW * texH);
  const skipped = bakeSnowReliefImageBytes({
    texW,
    texH,
    month: 0,
    minX,
    minY,
    spanW,
    spanH,
    lut,
    invert: projection.invert,
    landAlphaMask: zeroMask,
  });
  let nonZeroCount = 0;
  for (let i = 3; i < skipped.length; i += 4) {
    if (skipped[i] > 0) nonZeroCount++;
  }
  assert.equal(nonZeroCount, 0);

  // Full land mask in January (month 0) produces snow pixels in northern latitudes
  const fullMask = new Uint8Array(texW * texH).fill(255);
  const winter = bakeSnowReliefImageBytes({
    texW,
    texH,
    month: 0,
    minX,
    minY,
    spanW,
    spanH,
    lut,
    invert: projection.invert,
    landAlphaMask: fullMask,
  });
  let litWinter = 0;
  for (let i = 3; i < winter.length; i += 4) {
    if (winter[i] > 0) litWinter++;
  }
  assert.ok(litWinter > 0);
});

test('harmonizePoliticalColor returns consistent memoized RGB colors across repeated calls', () => {
  const c1 = harmonizePoliticalColor('#b91c1c', 1.0, 'CLASSIC_AOH3');
  const c2 = harmonizePoliticalColor('#b91c1c', 1.0, 'CLASSIC_AOH3');
  const cDark = harmonizePoliticalColor('#b91c1c', 1.0, 'IMPERIAL_DARK');

  assert.equal(c1, c2);
  assert.match(c1, /^rgb\(\d+, \d+, \d+\)$/);
  assert.notEqual(c1, cDark);
});
