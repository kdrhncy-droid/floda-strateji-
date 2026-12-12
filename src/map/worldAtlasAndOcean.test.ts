import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_CANVAS_OVERSCAN_PX,
  canReuseWorldAtlasCache,
  computeCachedCanvasOffsetRect,
  computeOverscanCanvasOffsetRect,
  computeWorldAtlasBlitRect,
  computeWorldAtlasMetrics,
  sameStringArray,
  shouldSkipStaticLabelsBuffer,
  shouldUseWorldAtlas,
  WORLD_ATLAS_MAX_ZOOM,
  WorldAtlasCacheDeps,
} from './worldAtlasViewport';
import {
  getArcticSeaIceIntensity,
  OCEAN_AND_SEA_LABELS,
  renderCartographicOceanLayer,
  sampleBathymetricOceanRgb,
} from './oceanCartographyRenderer';

test('World Atlas viewport math: maps world coordinates identically to camera transform without drift', () => {
  const metrics = computeWorldAtlasMetrics({
    minX: -120,
    maxX: 1560,
    minY: -40,
    maxY: 940,
    dpr: 2,
    maxCanvasDim: 3840,
  });

  assert.ok(metrics.pixelW <= 3840 && metrics.pixelH <= 3840);
  assert.ok(metrics.atlasScale >= 1.5 && metrics.atlasScale <= 3.0);
  assert.ok(WORLD_ATLAS_MAX_ZOOM <= 1.45);

  const transform = { k: 1.85, x: -245.5, y: 112.25 };
  const blit = computeWorldAtlasBlitRect(metrics, transform);

  // Verify any world point (wx, wy) baked via atlasTransform lands at exact screen pixel (wx*k + x, wy*k + y)
  const testPoints: [number, number][] = [
    [720, 450],
    [120, 210],
    [1310, 740],
  ];
  for (const [wx, wy] of testPoints) {
    const atlasPxX = wx * metrics.atlasTransform.k + metrics.atlasTransform.x;
    const atlasPxY = wy * metrics.atlasTransform.k + metrics.atlasTransform.y;
    const u = atlasPxX / metrics.pixelW;
    const v = atlasPxY / metrics.pixelH;
    const screenX = blit.destX + u * blit.destW;
    const screenY = blit.destY + v * blit.destH;
    assert.ok(Math.abs(screenX - (wx * transform.k + transform.x)) < 0.5);
    assert.ok(Math.abs(screenY - (wy * transform.k + transform.y)) < 0.5);
  }
});

test('World Atlas reuse gate: panning/zooming never invalidates atlas while ownership/month/mode changes do', () => {
  assert.equal(shouldUseWorldAtlas(1.0, 'POLITICAL'), true);
  assert.equal(shouldUseWorldAtlas(WORLD_ATLAS_MAX_ZOOM, 'POLITICAL'), true);
  assert.equal(shouldUseWorldAtlas(WORLD_ATLAS_MAX_ZOOM + 0.01, 'POLITICAL'), false);
  assert.equal(shouldUseWorldAtlas(1.8, 'ECONOMIC'), false);

  const baseDeps: WorldAtlasCacheDeps = {
    dimsKey: '1440x900_1341',
    atlasScale: 2.2,
    visualHash: 123456,
    ownershipRev: 4,
    mapMode: 'POLITICAL',
    playerNationId: 'TUR',
    selectedTerritoryId: null,
    multiSelectedTerritoryIds: undefined,
    armyOrderSourceId: null,
    fogOfWarEnabled: true,
    borderThickness: 'NORMAL',
    seasonalSnowEnabled: true,
    borderGlowEnabled: true,
    weatherMonth: 1,
    mapLabelDensity: 'BALANCED',
    mapLabelScale: 'NORMAL',
    timelapseMode: false,
  };

  // Identical visual state (regardless of any camera x/y/k) reuses atlas 100%
  assert.equal(canReuseWorldAtlasCache(baseDeps, { ...baseDeps }), true);
  assert.equal(canReuseWorldAtlasCache(null, baseDeps), false);
  // Real visual state changes invalidate atlas
  assert.equal(
    canReuseWorldAtlasCache(baseDeps, { ...baseDeps, ownershipRev: 5 }),
    false
  );
  assert.equal(
    canReuseWorldAtlasCache(baseDeps, { ...baseDeps, weatherMonth: 2 }),
    false
  );
  assert.equal(
    canReuseWorldAtlasCache(baseDeps, { ...baseDeps, mapMode: 'DIPLOMATIC' }),
    false
  );
  assert.equal(
    canReuseWorldAtlasCache(baseDeps, { ...baseDeps, selectedTerritoryId: 'TR_ANK' }),
    false
  );

  // Fresh empty or identical string arrays must NEVER invalidate cached atlas
  assert.equal(sameStringArray(undefined, []), true);
  assert.equal(sameStringArray([], []), true);
  assert.equal(sameStringArray(['A', 'B'], ['A', 'B']), true);
  assert.equal(sameStringArray(['A'], ['B']), false);
  assert.equal(
    canReuseWorldAtlasCache(
      { ...baseDeps, multiSelectedTerritoryIds: [], highlightTerritoryIds: [] },
      { ...baseDeps, multiSelectedTerritoryIds: [], highlightTerritoryIds: [] }
    ),
    true
  );

  // Zoomed-out frames without selection/badges/resource lens skip static label canvas rebuilds
  assert.equal(
    shouldSkipStaticLabelsBuffer({
      transformK: 4.2,
      capitalNameMinZoom: 5.8,
      playerArmyMinZoom: 4.45,
      mapMode: 'POLITICAL',
      selectedTerritoryId: null,
      showConstructionBadgesOnMap: false,
      showRecruitmentBadgesOnMap: false,
    }),
    true
  );
  assert.equal(
    shouldSkipStaticLabelsBuffer({
      transformK: 2.2,
      capitalNameMinZoom: 5.8,
      playerArmyMinZoom: 4.45,
      mapMode: 'POLITICAL',
      selectedTerritoryId: '792_IST',
      showConstructionBadgesOnMap: false,
      showRecruitmentBadgesOnMap: false,
    }),
    false
  );
  assert.equal(
    shouldSkipStaticLabelsBuffer({
      transformK: 4.5,
      capitalNameMinZoom: 5.8,
      playerArmyMinZoom: 4.45,
      mapMode: 'POLITICAL',
      selectedTerritoryId: null,
      showConstructionBadgesOnMap: false,
      showRecruitmentBadgesOnMap: false,
    }),
    false
  );
});

test('High-zoom drag offset math: computes exact pixel translation and scale ratio', () => {
  const cached = { k: 4.5, x: -1200, y: -600 };
  // Pure pan right by 135px and down by 48px
  const panned = { k: 4.5, x: -1065, y: -552 };
  const panRect = computeCachedCanvasOffsetRect(cached, panned, 1440, 900);
  assert.equal(panRect.scaleRatio, 1);
  assert.equal(panRect.offsetX, 135);
  assert.equal(panRect.offsetY, 48);
  assert.equal(panRect.scaledW, 1440);
  assert.equal(panRect.scaledH, 900);

  // Combined pinch-zoom around screen center (720, 450)
  const zoomed = { k: 5.4, x: 720 - (720 - cached.x) * 1.2, y: 450 - (450 - cached.y) * 1.2 };
  const zoomRect = computeCachedCanvasOffsetRect(cached, zoomed, 1440, 900);
  assert.ok(Math.abs(zoomRect.scaleRatio - 1.2) < 1e-6);
  // Center pixel (720, 450) must stay fixed at (720, 450)
  assert.ok(Math.abs(720 * zoomRect.scaleRatio + zoomRect.offsetX - 720) < 1e-6);
  assert.ok(Math.abs(450 * zoomRect.scaleRatio + zoomRect.offsetY - 450) < 1e-6);

  // Overscan-padded baseCanvas covers 100% of left & right viewport edges during a 15% zoom-out
  const zoomedOut = {
    k: 3.825,
    x: 720 - (720 - cached.x) * 0.85,
    y: 450 - (450 - cached.y) * 0.85,
  };
  const overscanRect = computeOverscanCanvasOffsetRect(
    cached,
    zoomedOut,
    1440,
    900,
    BASE_CANVAS_OVERSCAN_PX
  );
  assert.ok(overscanRect.offsetX <= 0, `Left edge must stay covered (got ${overscanRect.offsetX})`);
  assert.ok(
    overscanRect.offsetX + overscanRect.scaledW >= 1440,
    `Right edge must stay covered (got ${overscanRect.offsetX + overscanRect.scaledW})`
  );
});

test('AoH3 Bathymetric ocean palette: progresses monotonically from dark abyssal navy to muted slate-turquoise coastal shelf', () => {
  const [ar, ag, ab] = sampleBathymetricOceanRgb(0.0, 0.5, 0.5, 0.5);
  const [mr, mg, mb] = sampleBathymetricOceanRgb(0.5, 0.5, 0.5, 0.5);
  const [sr, sg, sb] = sampleBathymetricOceanRgb(1.0, 0.5, 0.5, 0.5);

  // Abyssal center stays dark slate-navy (#0c151e -> #13212e)
  assert.ok(ar >= 8 && ar <= 24, `Abyssal R=${ar}`);
  assert.ok(ag >= 16 && ag <= 38, `Abyssal G=${ag}`);
  assert.ok(ab >= 24 && ab <= 52, `Abyssal B=${ab}`);

  // Mid-depth sits smoothly between abyssal and coastal shelf (#1b2e3d -> #223849)
  assert.ok(mr > ar && mg > ag && mb > ab);
  assert.ok(mr >= 22 && mr <= 40, `Mid R=${mr}`);
  assert.ok(mg >= 38 && mg <= 64, `Mid G=${mg}`);
  assert.ok(mb >= 52 && mb <= 82, `Mid B=${mb}`);

  // Shallow coastal shelf reaches muted slate-turquoise (#2c475a -> #38586d), never neon cartoon blue
  assert.ok(sr > mr && sg > mg && sb > mb);
  assert.ok(sr >= 44 && sr <= 66, `Shallow R=${sr}`);
  assert.ok(sg >= 72 && sg <= 100, `Shallow G=${sg}`);
  assert.ok(sb >= 92 && sb <= 122, `Shallow B=${sb}`);

  // Existing exports remain intact
  assert.ok(OCEAN_AND_SEA_LABELS.length >= 18);
  assert.ok(getArcticSeaIceIntensity(1) > 0.2);
  assert.equal(getArcticSeaIceIntensity(7), 0);
  assert.equal(typeof renderCartographicOceanLayer, 'function');
});

test('Zoom-adaptive ocean quality LOD progresses monotonically with camera zoom', async () => {
  const { resolveOceanQualityLod } = await import('./oceanDetailLodRenderer');

  const overview = resolveOceanQualityLod(1.0);
  const regional = resolveOceanQualityLod(2.4);
  const tactical = resolveOceanQualityLod(4.6);
  const closeup = resolveOceanQualityLod(8.5);

  assert.equal(overview.tier, 0);
  assert.equal(overview.useHdBathymetry, false);
  assert.equal(overview.waveSwellAlpha, 0);
  assert.equal(overview.coastalDetailAlpha, 0);

  assert.equal(regional.tier, 1);
  assert.equal(regional.useHdBathymetry, true);
  assert.ok(regional.waveSwellAlpha > overview.waveSwellAlpha);
  assert.ok(regional.coastalDetailAlpha > overview.coastalDetailAlpha);

  assert.equal(tactical.tier, 2);
  assert.ok(tactical.waveSwellAlpha > regional.waveSwellAlpha);
  assert.ok(tactical.depthContourAlpha > regional.depthContourAlpha);
  assert.ok(tactical.coastalDetailAlpha > regional.coastalDetailAlpha);
  assert.ok(tactical.shorelineFoamAlpha > 0);

  assert.equal(closeup.tier, 3);
  assert.ok(closeup.microCausticAlpha > tactical.microCausticAlpha);
  assert.ok(closeup.shorelineFoamAlpha > tactical.shorelineFoamAlpha);
  assert.ok(closeup.coastalDetailAlpha >= tactical.coastalDetailAlpha);
});
