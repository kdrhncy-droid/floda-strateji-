import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_RIVERS,
  computeLuminousBorderGlowColor,
  computeReliefShadeSample,
  getActiveMapColorTheme,
  getReliefMultiplyOpacityForZoom,
  getTerrainDetailOpacityForZoom,
  harmonizePoliticalColor,
  setActiveMapColorTheme,
} from './terrainCartographyRenderer';

test('WORLD_RIVERS provides valid geographic polylines for major and regional world rivers', () => {
  assert.ok(WORLD_RIVERS.length >= 20, 'Should include at least 20 curated world rivers');
  const ids = new Set<string>();
  for (const r of WORLD_RIVERS) {
    assert.ok(!ids.has(r.id), `Duplicate river id: ${r.id}`);
    ids.add(r.id);
    assert.ok(r.pts.length >= 3, `River ${r.id} should have at least 3 polyline points`);
    for (const [lon, lat] of r.pts) {
      assert.ok(lon >= -180 && lon <= 180, `River ${r.id} lon out of range: ${lon}`);
      assert.ok(lat >= -90 && lat <= 90, `River ${r.id} lat out of range: ${lat}`);
    }
  }
  assert.ok(ids.has('danube') && ids.has('nile') && ids.has('euphrates') && ids.has('tigris'));
});

test('computeReliefShadeSample elevates real mountain ranges above lowlands and marks arid Sahara', () => {
  const himalayas = computeReliefShadeSample(84.0, 29.0);
  const alps = computeReliefShadeSample(10.4, 46.9);
  const taurus = computeReliefShadeSample(35.8, 37.7);
  const lowland = computeReliefShadeSample(15.0, 52.5);
  const sahara = computeReliefShadeSample(10.0, 23.0);

  assert.ok(himalayas.elevation > lowland.elevation + 0.35, 'Himalayas must have strong elevation');
  assert.ok(alps.elevation > lowland.elevation + 0.3, 'Alps must have strong elevation');
  assert.ok(taurus.elevation > lowland.elevation + 0.25, 'Taurus mountains must have strong elevation');
  assert.equal(sahara.isArid, true, 'Sahara should be classified as hot arid zone');
  assert.equal(alps.isArid, false, 'Alps should not be classified as arid');
});

test('harmonizePoliticalColor preserves hue and lifts dark nations across CLASSIC_AOH3 and HISTORICAL_PARCHMENT', () => {
  const prevTheme = getActiveMapColorTheme();
  try {
    setActiveMapColorTheme('CLASSIC_AOH3');
    const red = harmonizePoliticalColor('#FF0000', 1.0);
    const blue = harmonizePoliticalColor('#0000FF', 1.0);
    const darkGreen = harmonizePoliticalColor('#1E4D2B', 1.0);
    const matchRed = red.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    const matchBlue = blue.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    const matchDarkGreen = darkGreen.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    assert.ok(matchRed && matchBlue && matchDarkGreen, 'Output must be valid rgb(r, g, b)');

    const [rR, rG] = [Number(matchRed[1]), Number(matchRed[2])];
    const [bR, , bB] = [Number(matchBlue[1]), Number(matchBlue[2]), Number(matchBlue[3])];
    const [dgR, dgG] = [Number(matchDarkGreen[1]), Number(matchDarkGreen[2])];

    assert.ok(rR > rG + 150, 'Classic red stays distinctly red');
    assert.ok(bB > bR + 150, 'Classic blue stays distinctly blue');
    assert.ok(dgG > 82 && dgG > dgR + 30, 'Dark green nation gets a clean readability lift while staying green');

    setActiveMapColorTheme('HISTORICAL_PARCHMENT');
    const parchRed = harmonizePoliticalColor('#FF0000', 1.0);
    const parchBlue = harmonizePoliticalColor('#0000FF', 1.0);
    const mParchRed = parchRed.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    const mParchBlue = parchBlue.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    assert.ok(mParchRed && mParchBlue, 'Parchment output must be valid rgb(r, g, b)');
    assert.ok(Number(mParchRed[1]) > Number(mParchRed[2]) + 100, 'Parchment red keeps red hue');
    assert.ok(Number(mParchBlue[3]) > Number(mParchBlue[1]) + 100, 'Parchment blue keeps blue hue');
  } finally {
    setActiveMapColorTheme(prevTheme);
  }
});

test('computeLuminousBorderGlowColor lifts hex and rgb country hues brightly while preserving color identity', () => {
  const greenGlow = computeLuminousBorderGlowColor('#1E4D2B', 0.55);
  const crimsonGlow = computeLuminousBorderGlowColor('rgb(160, 32, 32)', 0.55);
  const mG = greenGlow.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  const mC = crimsonGlow.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  assert.ok(mG && mC, 'Glow output must be valid rgb(r, g, b)');

  const [gR, gG, gB] = [Number(mG[1]), Number(mG[2]), Number(mG[3])];
  const [cR, cG, cB] = [Number(mC[1]), Number(mC[2]), Number(mC[3])];

  // Luminous lift must brighten all channels well above base while retaining nation tint
  assert.ok(gG > 165 && gG > gR && gG > gB, 'Green country glow stays brightly greenish-luminous');
  assert.ok(cR > 205 && cR > cG + 35 && cR > cB + 35, 'Crimson country glow stays brightly warm-red');
});

test('getReliefMultiplyOpacityForZoom tapers multiply shading down smoothly on close zoom', () => {
  const prevTheme = getActiveMapColorTheme();
  setActiveMapColorTheme('CLASSIC_AOH3');
  try {
    const polRegional = getReliefMultiplyOpacityForZoom('POLITICAL', 1.5);
    const polMid = getReliefMultiplyOpacityForZoom('POLITICAL', 3.5);
    const polClose = getReliefMultiplyOpacityForZoom('POLITICAL', 6.5);
    const terRegional = getReliefMultiplyOpacityForZoom('TERRAIN', 1.5);
    const terClose = getReliefMultiplyOpacityForZoom('TERRAIN', 6.5);

    assert.ok(polRegional > polMid && polMid > polClose, 'Political relief multiply opacity must decrease as zoom increases');
    assert.ok(polClose <= 0.28 && polClose >= 0.2, 'Close-zoom political multiply opacity should stay light and airy');
    assert.ok(terRegional > terClose && terClose > polClose, 'Terrain mode stays slightly richer than political mode');
  } finally {
    setActiveMapColorTheme(prevTheme);
  }
});

test('getTerrainDetailOpacityForZoom hides micro-terrain below 3.0x and ramps subtly on close zoom', () => {
  assert.equal(getTerrainDetailOpacityForZoom(1.0), 0);
  assert.equal(getTerrainDetailOpacityForZoom(2.99), 0);
  assert.ok(getTerrainDetailOpacityForZoom(3.5) > 0);
  assert.ok(getTerrainDetailOpacityForZoom(8.0) <= 0.48, 'Close-zoom terrain marks must remain subtle');
  assert.ok(getTerrainDetailOpacityForZoom(6.0) > getTerrainDetailOpacityForZoom(3.5));
});
