import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GAME_SETTINGS,
  MAP_COLOR_THEME_OPTIONS,
} from './gameSettings';
import {
  getActiveMapColorTheme,
  getBiomeOverlayOpacityForZoom,
  getReliefMultiplyOpacityForZoom,
  harmonizePoliticalColor,
  isMountainReliefEnabled,
  normalizeMapColorTheme,
  setActiveMapColorTheme,
  setMountainReliefEnabled,
} from '../map/terrainCartographyRenderer';
import {
  filterScenarioModes,
  getScenarioPreviewMeta,
  normalizeTurkishSearchText,
} from './scenarioCatalogFilter';
import { collectSelectedNationFrontierPaths } from '../map/selectedNationGoldBorder';
import { GAME_MODES } from '../data/world2026Data';
import type { ClassifiedBorderMap } from '../map/borderClassifier';
import type { Territory } from '../types/game';

test('CLEAN_MATTE_RELIEF is registered, keeps matte low-biome tint, and sharpens mountain relief', () => {
  const opt = MAP_COLOR_THEME_OPTIONS.find((o) => o.value === 'CLEAN_MATTE_RELIEF');
  assert.ok(opt, 'CLEAN_MATTE_RELIEF option must exist in MAP_COLOR_THEME_OPTIONS');
  assert.equal(normalizeMapColorTheme('CLEAN_MATTE_RELIEF'), 'CLEAN_MATTE_RELIEF');
  assert.equal(normalizeMapColorTheme('HOI4_STRATEGIC'), 'CLASSIC_AOH3');

  setActiveMapColorTheme('CLASSIC_AOH3');
  const classicBiome = getBiomeOverlayOpacityForZoom('POLITICAL', 2.0);
  const classicRelief = getReliefMultiplyOpacityForZoom('POLITICAL', 2.0);
  const classicColor = harmonizePoliticalColor('#C9383E', 1.0, 'CLASSIC_AOH3');

  setActiveMapColorTheme('CLEAN_MATTE_RELIEF');
  assert.equal(getActiveMapColorTheme(), 'CLEAN_MATTE_RELIEF');
  const matteBiome = getBiomeOverlayOpacityForZoom('POLITICAL', 2.0);
  const matteRelief = getReliefMultiplyOpacityForZoom('POLITICAL', 2.0);
  const matteColor = harmonizePoliticalColor('#C9383E', 1.0, 'CLEAN_MATTE_RELIEF');

  assert.ok(matteBiome < classicBiome, 'Matte political style should suppress muddy biome wash');
  assert.ok(matteRelief > classicRelief, 'Matte political + sharp mountain style should boost relief contrast');
  assert.notEqual(matteColor, classicColor, 'Matte palette should produce distinct calibrated tones');

  setActiveMapColorTheme('CLASSIC_AOH3');
});

test('Per-layer visual performance toggles default on and mutate reactive mountain relief cleanly', () => {
  assert.equal(DEFAULT_GAME_SETTINGS.mountainReliefEnabled, true);
  assert.equal(DEFAULT_GAME_SETTINGS.fortificationChainsEnabled, true);

  setMountainReliefEnabled(false);
  assert.equal(isMountainReliefEnabled(), false);
  setMountainReliefEnabled(true);
  assert.equal(isMountainReliefEnabled(), true);
});

test('Turkish-aware scenario search and era filtering locate matching eras cleanly', () => {
  assert.equal(normalizeTurkishSearchText('İstanbul Çağdaş'), 'istanbul cagdas');

  const byYear = filterScenarioModes(GAME_MODES, '1876', 'ALL');
  assert.equal(byYear.length, 1);
  assert.equal(byYear[0].id, 'SICK_MAN_1876');

  const byKeyword = filterScenarioModes(GAME_MODES, 'viyana', 'ALL');
  assert.equal(byKeyword.length, 1);
  assert.equal(byKeyword[0].id, 'EMPIRES_1683');

  const byEra = filterScenarioModes(GAME_MODES, '', 'MEDIEVAL_EARLY');
  assert.deepEqual(
    byEra.map((m) => m.id),
    ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683']
  );

  const emptyRes = filterScenarioModes(GAME_MODES, 'xyznonexistent', 'ALL');
  assert.equal(emptyRes.length, 0);

  for (const mode of GAME_MODES) {
    const meta = getScenarioPreviewMeta(mode.id);
    assert.ok(meta.year >= 1440 && meta.year <= 2026);
    assert.ok(meta.featuredPowers.length >= 3);
  }
});

test('collectSelectedNationFrontierPaths collects only outer frontier and coastal paths of target nation', () => {
  const fakePathA = { id: 'a' } as unknown as Path2D;
  const fakeCoastA = { id: 'ac' } as unknown as Path2D;
  const fakePathB = { id: 'b' } as unknown as Path2D;

  const borders: ClassifiedBorderMap = new Map([
    ['t1', { playerFrontier: fakePathA, coastline: fakeCoastA }],
    ['t2', { international: fakePathB }],
  ]);
  const territories = {
    t1: { id: 't1', ownerId: '792' } as Territory,
    t2: { id: 't2', ownerId: '250' } as Territory,
  };

  const ottomanPaths = collectSelectedNationFrontierPaths('792', borders, territories);
  assert.equal(ottomanPaths.length, 2);
  assert.equal(ottomanPaths[0], fakePathA);
  assert.equal(ottomanPaths[1], fakeCoastA);

  const francePaths = collectSelectedNationFrontierPaths('250', borders, territories);
  assert.equal(francePaths.length, 1);
  assert.equal(francePaths[0], fakePathB);
});
