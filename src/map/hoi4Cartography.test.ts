import test from 'node:test';
import assert from 'node:assert/strict';
import { getHotAridWeight, isHotAridZone } from './terrainElevationField';
import {
  computeCurvedOffensiveArrowGeometry,
  computeHoi4BattleOddsPercent,
  evalQuadBezier,
  evalQuadTangentAngle,
  splitQuadBezierSegment,
} from './hoi4BattleDrawingsRenderer';
import {
  isHoi4HybridMapActive,
  setHoi4HybridMapActive,
} from './hoi4CartographyMode';
import {
  getBiomeOverlayOpacityForZoom,
  getReliefMultiplyOpacityForZoom,
  harmonizePoliticalColor,
  subscribeMapColorThemeChange,
} from './terrainCartographyRenderer';
import { sampleBathymetricOceanRgb } from './oceanBathymetryPalette';

test('getHotAridWeight smoothly feathers Sahara transition without hard latitude seams', () => {
  assert.equal(isHotAridZone(10, 23), true);
  assert.ok(getHotAridWeight(10, 22) > 0.85, 'Central Sahara must be strongly arid');
  assert.ok(getHotAridWeight(10, 40) < 0.05, 'Mediterranean / Europe must be non-arid');

  let prev = getHotAridWeight(12, 8);
  for (let lat = 8.75; lat <= 38; lat += 0.75) {
    const curr = getHotAridWeight(12, lat);
    assert.ok(
      Math.abs(curr - prev) <= 0.28,
      `Expected smooth arid transition across lat ${lat}, got jump from ${prev} to ${curr}`
    );
    prev = curr;
  }
});

test('computeCurvedOffensiveArrowGeometry produces exact De Casteljau shaft without backward flip on short hops', () => {
  const geom = computeCurvedOffensiveArrowGeometry(0, 0, 100, 50, 1, 1);
  assert.ok(Number.isFinite(geom.ctrlX) && Number.isFinite(geom.ctrlY));
  assert.ok(Number.isFinite(geom.tipX) && Number.isFinite(geom.tipY));
  assert.ok(Number.isFinite(geom.headAngle));
  assert.notEqual(geom.ctrlY, 25, 'Control point should bow away from linear midpoint');
  assert.ok(geom.tipX > 50 && geom.tipX < 100, 'Arrow tip stops just shy of target centroid');
  assert.ok(geom.shaftStartX > 0 && geom.shaftEndX < geom.tipX, 'Shaft spans strictly forward from trimmed start to trimmed neck');

  // Verify De Casteljau segment midpoint matches original Bezier curve at midpoint
  const seg = splitQuadBezierSegment({ x: 0, y: 0 }, { x: geom.ctrlX, y: geom.ctrlY }, { x: 100, y: 50 }, 0.2, 0.8);
  const exactMid = evalQuadBezier({ x: 0, y: 0 }, { x: geom.ctrlX, y: geom.ctrlY }, { x: 100, y: 50 }, 0.5);
  const subMid = evalQuadBezier(seg.s0, seg.s1, seg.s2, 0.5);
  assert.ok(Math.abs(exactMid.x - subMid.x) < 1e-6 && Math.abs(exactMid.y - subMid.y) < 1e-6);

  // Verify tangent angle alignment at end of split shaft
  const subEndTan = evalQuadTangentAngle(seg.s0, seg.s1, seg.s2, 1);
  const fullTan = evalQuadTangentAngle({ x: 0, y: 0 }, { x: geom.ctrlX, y: geom.ctrlY }, { x: 100, y: 50 }, 0.8);
  assert.ok(Math.abs(subEndTan - fullTan) < 1e-6, 'Sub-curve tangent at endpoint must match original Bezier tangent');

  // Short province hop (dist = 14) must scale arrowhead down without inverting shaft
  const shortGeom = computeCurvedOffensiveArrowGeometry(10, 10, 24, 10, 1, 2.5);
  assert.ok(shortGeom.shaftEndX > shortGeom.shaftStartX, 'Short hop arrow shaft must still run forward');
  assert.ok(shortGeom.headLen < 14, 'Arrowhead must scale down cleanly on tight province hops');

  const negGeom = computeCurvedOffensiveArrowGeometry(0, 0, 100, 50, -1, 1);
  assert.ok(
    Math.sign(negGeom.ctrlY - 25) === -Math.sign(geom.ctrlY - 25),
    'Opposite curveSign mirrors arc direction cleanly'
  );
});

test('computeHoi4BattleOddsPercent computes winning and losing odds accurately', () => {
  const winning = computeHoi4BattleOddsPercent(7600, 2400, true, false);
  assert.equal(winning.pct, 76);
  assert.equal(winning.isWinning, true);

  const losing = computeHoi4BattleOddsPercent(2000, 8000, true, false);
  assert.equal(losing.pct, 20);
  assert.equal(losing.isWinning, false);

  const defendingWell = computeHoi4BattleOddsPercent(2000, 8000, false, true);
  assert.equal(defendingWell.pct, 80);
  assert.equal(defendingWell.isWinning, true);
});

test('HOI4 hybrid map toggle notifies theme listeners, adjusts ocean navy and political matte tones, and restores cleanly', () => {
  const prev = isHoi4HybridMapActive();
  let notified = 0;
  const unsub = subscribeMapColorThemeChange(() => {
    notified += 1;
  });

  try {
    setHoi4HybridMapActive(false);
    const baselineOcean = sampleBathymetricOceanRgb(0.2, 0.5, 0.5, 0.5, false);
    const hoi4Ocean = sampleBathymetricOceanRgb(0.2, 0.5, 0.5, 0.5, true);
    assert.ok(
      hoi4Ocean[2] <= baselineOcean[2] && hoi4Ocean[0] <= baselineOcean[0],
      'HOI4 ocean should be deeper slate-navy than AoH3 baseline'
    );

    setHoi4HybridMapActive(true);
    assert.ok(notified >= 1, 'Toggling HOI4 map mode should notify theme change subscribers');
    assert.ok(
      getBiomeOverlayOpacityForZoom('POLITICAL', 2.5) >= 0.2,
      'HOI4 political view mixes stronger topographic biome relief'
    );
    assert.ok(
      getReliefMultiplyOpacityForZoom('POLITICAL', 1.5) >= 0.6,
      'HOI4 political relief multiply should be richer'
    );
    const matteColor = harmonizePoliticalColor('#FF0000', 1.0);
    assert.match(matteColor, /^rgb\(\d+, \d+, \d+\)$/);
  } finally {
    unsub();
    setHoi4HybridMapActive(prev);
  }
});
