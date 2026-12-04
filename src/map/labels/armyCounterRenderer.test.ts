import test from 'node:test';
import assert from 'node:assert/strict';
import { drawArmyCounter } from './armyCounterRenderer';

function draw(statusFraction: number | undefined) {
  const rects: Array<{ color: string; x: number; y: number; w: number; h: number }> = [];
  const labels: Array<{ text: string; color: string; x: number; y: number; max: number }> = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, prop: string) {
      if (prop === 'fillRect') return (x: number, y: number, w: number, h: number) => rects.push({ color: String(target.fillStyle), x, y, w, h });
      if (prop === 'fillText') return (text: string, x: number, y: number, max: number) => labels.push({ text, color: String(target.fillStyle), x, y, max });
      return target[prop] ?? (() => {});
    },
    set(target, prop: string, value) { target[prop] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  drawArmyCounter(ctx, { x: 0, y: 0, width: 62, height: 18, nationId: '276', flagCode: 'DE34', nationColor: '#252a2e', text: '220', statusFraction });
  return { rects, labels };
}

test('counter has a white bounded number, full 1934 flag and right-side supply indicator', () => {
  const { rects, labels } = draw(0.5);
  assert.ok(labels.some((label) => label.text === '220' && label.color === '#FFFFFF' && label.x > 18 && label.x < 55 && label.max > 0));
  for (const color of ['#000000', '#FFFFFF', '#DD0000']) assert.ok(rects.some((rect) => rect.color === color && rect.x < 5));
  const status = rects.find((rect) => rect.color === '#d5ba42');
  assert.ok(status && status.x > 54 && status.x + status.w < 62);
  assert.ok(Math.abs(status.h - 18 * 0.64 * 0.5) < 1e-6);
});

test('unknown status is grey rather than a false full-status indicator', () => {
  const { rects } = draw(undefined);
  assert.ok(rects.some((rect) => rect.color === '#5f6059' && rect.x > 54));
  assert.ok(!rects.some((rect) => rect.color === '#d5ba42'));
});

test('counter does not draw a relation stripe beneath the count', () => {
  const { rects } = draw(1);
  assert.ok(!rects.some((rect) => rect.color === '#fb7185'));
});
