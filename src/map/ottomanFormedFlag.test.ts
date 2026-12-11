import test from 'node:test';
import assert from 'node:assert/strict';
import { drawNationFlagOnCanvas } from './nationFlagRenderer';
import { drawCachedNationFlagOnCanvas } from './flagSpriteCache';
import { FORMABLE_CIVILIZATIONS } from '../data/formableCivilizationsData';

function capture(draw: typeof drawNationFlagOnCanvas, code: string, id: string) {
  const fills: string[] = [];
  const rects: string[] = [];
  let color = '';
  let strokes = 0;
  let arcs = 0;
  const ctx = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'fillStyle') return color;
      if (prop === 'fill') return () => fills.push(color);
      if (prop === 'fillRect') return () => rects.push(color);
      if (prop === 'stroke') return () => { strokes += 1; };
      if (prop === 'arc') return () => { arcs += 1; };
      return () => {};
    },
    set(_target, prop, value) { if (prop === 'fillStyle') color = value; return true; },
  }) as CanvasRenderingContext2D;
  draw(ctx, 0, 0, 180, 100, id, code, '#A5000D');
  return { fills, rects, strokes, arcs };
}

test('Ottoman era flag variants use distinct period palettes and motifs', () => {
  const selim = capture(drawNationFlagOnCanvas, 'OT1', '792');
  const flag1600 = capture(drawNationFlagOnCanvas, 'OT2', '792');
  const flag1700 = capture(drawNationFlagOnCanvas, 'OT3', '792');
  const flag1800 = capture(drawNationFlagOnCanvas, 'OT4', '792');
  const flag1900 = capture(drawNationFlagOnCanvas, 'OT5', '792');
  assert.deepEqual(selim.rects, ['#C8102E']);
  assert.ok(selim.fills.includes('#087A42'), '1512/1520 flag must include the green central roundel');
  assert.ok(selim.fills.includes('#F6C945'), '1512/1520 flag must include the gold three-crescent motif');
  for (const year of [1512, 1520]) {
    const era = FORMABLE_CIVILIZATIONS.find((civ) => civ.id === `civ_ottoman_${year}`);
    assert.equal(era?.newFlagCode, 'OS3');
    assert.equal(era?.newColor, '#A5000D');
  }
  assert.deepEqual(flag1600.rects, ['#087A42']);
  assert.deepEqual(flag1700.rects, ['#C8102E']);
  assert.deepEqual(flag1800.rects, ['#E30A17']);
  assert.deepEqual(flag1900.rects, ['#E30A17']);
  assert.ok(flag1800.fills.length > 0 && flag1900.fills.length > 0, 'both late-era flags render their crescent-star motif');
});

test('formed Ottoman flag overrides the base country and army cache draws the same three crescents', () => {
  const expected = { rects: ['#A5000D'], fills: ['#008000', '#FFD800', '#008000', '#FFD800', '#008000', '#FFD800', '#008000'], strokes: 0, arcs: 7 };
  assert.deepEqual(capture(drawNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.deepEqual(capture(drawCachedNationFlagOnCanvas, 'OS3', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'OSM', '792'), expected);
  assert.notDeepEqual(capture(drawNationFlagOnCanvas, 'TR', '792'), expected);
});
