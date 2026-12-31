import test from 'node:test';
import assert from 'node:assert/strict';
import { geoNaturalEarth1 } from 'd3-geo';
import { computeClassifiedBorderStrokeSpec } from './mapClassifiedBordersPass';
import { computeWinterBlanketLayerAlpha } from './snowEffectRenderer';
import {
  computeOceanSunGlintSpec,
  OCEAN_AND_SEA_LABELS,
  selectNonOverlappingSeaLabels,
} from './oceanCartographyRenderer';
import { computeSeveredSupplyMidpoint } from './warSupplyLineRenderer';
import { drawArmyCounter } from './labels/armyCounterRenderer';
import { DEFAULT_GAME_SETTINGS } from '../engine/gameSettings';
import { loadGameSettings } from '../services/settingsStorage';

function createMockCtx() {
  const fills: string[] = [];
  const strokes: string[] = [];
  const texts: string[] = [];
  const state: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000' };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === 'save') return () => stack.push({ ...target });
      if (key === 'restore') return () => Object.assign(target, stack.pop());
      if (key === 'fill') return () => fills.push(String(target.fillStyle));
      if (key === 'stroke') return () => strokes.push(String(target.strokeStyle));
      if (key === 'fillText') return (v: string) => texts.push(v);
      if (key === 'measureText') return (v: string) => ({ width: v.length * 6 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, fills, strokes, texts };
}

test('classified border stroke spec hides internal borders at macro zoom and sharpens them on zoom-in', () => {
  const macro = computeClassifiedBorderStrokeSpec({
    zoomK: 1.5,
    effectiveLodK: 1.5,
    zoomBorderScale: 1,
    internalBorderAlpha: 0,
    borderGlowEnabled: true,
    isHoi4: false,
  });
  assert.equal(macro.shouldDrawInternal, false);
  assert.ok(macro.coastWidth > 0 && macro.intlWidth > macro.coastWidth);

  const close = computeClassifiedBorderStrokeSpec({
    zoomK: 6.5,
    effectiveLodK: 6.5,
    zoomBorderScale: 1.2,
    internalBorderAlpha: 0.18,
    borderGlowEnabled: true,
    isHoi4: false,
  });
  assert.equal(close.shouldDrawInternal, true);
  assert.ok(close.internalWidth > 0 && close.internalWidth < close.intlWidth);
  assert.ok(close.frontierWidth > close.intlWidth);
  assert.ok(close.coastWidth < macro.coastWidth, 'world-space stroke widths must scale inversely with zoomK');
});

test('winter snow blanket alpha fades smoothly from macro overview to tactical close-up', () => {
  const overview = computeWinterBlanketLayerAlpha(1.4);
  const regional = computeWinterBlanketLayerAlpha(4.0);
  const close = computeWinterBlanketLayerAlpha(7.5);
  const deep = computeWinterBlanketLayerAlpha(9.5);

  assert.equal(overview, 0.34);
  assert.ok(regional < overview && regional > 0.2);
  assert.ok(close < regional && close >= 0.09);
  assert.equal(deep, 0);
});

test('ocean sun glint spec responds cleanly to season and zoom without over-brightening', () => {
  const summer = computeOceanSunGlintSpec({
    visibleWorldRect: { x: 100, y: 50, w: 600, h: 360 },
    zoomK: 2.0,
    month: 7,
  });
  const winter = computeOceanSunGlintSpec({
    visibleWorldRect: { x: 100, y: 50, w: 600, h: 360 },
    zoomK: 2.0,
    month: 1,
  });
  const closeSummer = computeOceanSunGlintSpec({
    visibleWorldRect: { x: 100, y: 50, w: 200, h: 120 },
    zoomK: 7.0,
    month: 7,
  });

  assert.ok(summer.peakAlpha > winter.peakAlpha, 'summer glint should be warmer/brighter than winter');
  assert.ok(summer.peakAlpha <= 0.22 && summer.streakAlpha <= 0.14, 'glint alpha must stay subtle');
  assert.ok(closeSummer.peakAlpha < summer.peakAlpha, 'glint softens gently at deep close zoom');
});

test('Marmara Sea label waits for close zoom and fits strictly inside its maritime basin', () => {
  const projection = geoNaturalEarth1().scale(220).translate([720, 450]);

  const midLabels = selectNonOverlappingSeaLabels(OCEAN_AND_SEA_LABELS, projection, 3.8);
  assert.equal(
    midLabels.some((l) => l.label.id === 'sea_marmara'),
    false,
    'MARMARA DENİZİ should stay hidden below zoom 4.8 so it never crowds Istanbul/Yalova'
  );

  const closeLabels = selectNonOverlappingSeaLabels(OCEAN_AND_SEA_LABELS, projection, 7.0);
  const marmara = closeLabels.find((l) => l.label.id === 'sea_marmara');
  assert.ok(marmara, 'MARMARA DENİZİ should appear when zoomed into the Marmara basin');

  const pLeft = projection([28.05 - 2.05 * 0.5, 40.72])!;
  const pRight = projection([28.05 + 2.05 * 0.5, 40.72])!;
  const basinWidthWorld = Math.hypot(pRight[0] - pLeft[0], pRight[1] - pLeft[1]);
  const approxTextWidth =
    marmara!.label.name.length * marmara!.fontPx * 0.64 +
    Math.max(0, marmara!.label.name.length - 1) * marmara!.spacingPx;
  assert.ok(
    approxTextWidth <= basinWidthWorld * 0.92,
    `MARMARA DENİZİ width (${approxTextWidth.toFixed(2)}) must fit inside basin (${basinWidthWorld.toFixed(2)})`
  );
});

test('severed supply midpoint computes exact curve center for 2-hop and multi-hop links', () => {
  const twoHop = computeSeveredSupplyMidpoint(
    [
      [0, 0],
      [100, 0],
    ],
    true
  );
  assert.ok(twoHop);
  assert.ok(Math.abs(twoHop!.x - 50) < 0.01);
  assert.ok(twoHop!.y > 5, 'curved maritime midpoint should bow below chord');
  assert.equal(twoHop!.span, 100);

  const multiHop = computeSeveredSupplyMidpoint(
    [
      [0, 0],
      [40, 20],
      [90, 60],
    ],
    false
  );
  assert.ok(multiHop);
  assert.equal(multiHop!.x, 65);
  assert.equal(multiHop!.y, 40);
});

test('army counter renders crimson alert badge when supply is critical and omits it when supplied', () => {
  const supplied = createMockCtx();
  drawArmyCounter(supplied.ctx, {
    x: 0,
    y: 0,
    width: 62,
    height: 19,
    nationId: '792',
    flagCode: 'TR',
    nationColor: '#DC2626',
    text: '12B',
    statusFraction: 1,
    statusColor: '#d5ba42',
  });
  assert.equal(supplied.texts.includes('!'), false);

  const starving = createMockCtx();
  drawArmyCounter(starving.ctx, {
    x: 0,
    y: 0,
    width: 62,
    height: 19,
    nationId: '792',
    flagCode: 'TR',
    nationColor: '#DC2626',
    text: '12B',
    statusFraction: 0.2,
    statusColor: '#EF4444',
  });
  assert.equal(starving.texts.includes('!'), true);
  assert.ok(starving.fills.includes('#DC2626'));
});

test('oceanSunGlintEnabled defaults to true and normalizes safely in settings storage', () => {
  assert.equal(DEFAULT_GAME_SETTINGS.oceanSunGlintEnabled, true);
  const loaded = loadGameSettings();
  assert.equal(loaded.oceanSunGlintEnabled, true);
});
