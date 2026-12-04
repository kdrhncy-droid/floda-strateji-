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

test('formed Ottoman flag overrides the base country and army cache draws the same three crescents', () => {
  const expected = { rects: ['#A5000D'], fills: ['#008000', '#FFD800', '#008000', '#FFD800', '#008000', '#FFD800', '#008000'] };
  assert.deepEqual(capture(drawNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.deepEqual(capture(drawCachedNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'OSM', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'TR', '792'), expected);
});
