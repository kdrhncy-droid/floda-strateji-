import test from 'node:test';
import assert from 'node:assert/strict';
import { drawNationFlagOnCanvas } from './nationFlagRenderer';
import { drawCachedNationFlagOnCanvas } from './flagSpriteCache';

function capture(draw: typeof drawNationFlagOnCanvas, code: string, id: string) {
  const fills: string[] = [];
  const rects: string[] = [];
  let color = '';
  const ctx = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'fillStyle') return color;
      if (prop === 'fill') return () => fills.push(color);
      if (prop === 'fillRect') return () => rects.push(color);
      return () => {};
    },
    set(_target, prop, value) { if (prop === 'fillStyle') color = value; return true; },
  }) as CanvasRenderingContext2D;
  draw(ctx, 0, 0, 180, 100, id, code, '#A5000D');
  return { fills, rects };
}

test('Ottoman era flag variants use distinct period palettes and motifs', () => {
  const selim = capture(drawNationFlagOnCanvas, 'OT1', '792');
  const flag1600 = capture(drawNationFlagOnCanvas, 'OT2', '792');
  const flag1700 = capture(drawNationFlagOnCanvas, 'OT3', '792');
  const flag1800 = capture(drawNationFlagOnCanvas, 'OT4', '792');
  const flag1900 = capture(drawNationFlagOnCanvas, 'OT5', '792');
  assert.deepEqual(selim.rects, ['#8A1C24']);
  assert.deepEqual(flag1600.rects, ['#087A42']);
  assert.deepEqual(flag1700.rects, ['#C8102E']);
  assert.deepEqual(flag1800.rects, ['#E30A17']);
  assert.deepEqual(flag1900.rects, ['#E30A17']);
  assert.ok(flag1800.fills.length > 0 && flag1900.fills.length > 0, 'both late-era flags render their crescent-star motif');
});

test('formed Ottoman flag overrides the base country and army cache draws the same three crescents', () => {
  const expected = { rects: ['#A5000D'], fills: ['#008000', '#FFD800', '#008000', '#FFD800', '#008000', '#FFD800', '#008000'] };
  assert.deepEqual(capture(drawNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.deepEqual(capture(drawCachedNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'OSM', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'TR', '792'), expected);
});
