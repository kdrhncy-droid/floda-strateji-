import test from 'node:test';
import assert from 'node:assert/strict';
import { drawNationFlagOnCanvas } from './nationFlagRenderer';
import { drawCachedNationFlagOnCanvas } from './flagSpriteCache';

function captureFlag(draw: typeof drawNationFlagOnCanvas, code: string) {
  const rectangles: { color: string; x: number; y: number; w: number; h: number }[] = [];
  let color = '';
  const ctx = new Proxy({}, {
    get(_target, property) {
      if (property === 'fillStyle') return color;
      if (property === 'fillRect') return (x: number, y: number, w: number, h: number) => rectangles.push({ color, x, y, w, h });
      return () => {};
    },
    set(_target, property, value) {
      if (property === 'fillStyle') color = value;
      return true;
    },
  }) as CanvasRenderingContext2D;
  draw(ctx, 0, 0, 60, 30, '276', code, '#4A525A');
  return rectangles;
}

test('1934 German tricolor is unadorned, including the army flag cache fallback', () => {
  const expected = [
    { color: '#000000', x: 0, y: 0, w: 60, h: 10 },
    { color: '#FFFFFF', x: 0, y: 10, w: 60, h: 10 },
    { color: '#DD0000', x: 0, y: 20, w: 60, h: 10 },
  ];
  assert.deepEqual(captureFlag(drawNationFlagOnCanvas, 'DE34'), expected);
  assert.deepEqual(captureFlag(drawCachedNationFlagOnCanvas, 'DE34'), expected);
  assert.deepEqual(captureFlag(drawNationFlagOnCanvas, 'DE'), [
    { ...expected[0] }, { ...expected[1], color: '#DD0000' }, { ...expected[2], color: '#FFCE00' },
  ]);
});

test('formed flag is separate from 1934 tricolor and naval display remains unchanged', async () => {
  const { getNavalFlagCode } = await import('./nationFlagRenderer');
  const rects = captureFlag(drawNationFlagOnCanvas, 'NZI');
  assert.equal(rects[0].color, '#D71920');
  assert.ok(rects.some((rect) => rect.color === '#000000'));
  assert.equal(getNavalFlagCode('NZI'), 'DE34');
  assert.equal(getNavalFlagCode('TR'), 'TR');
});
