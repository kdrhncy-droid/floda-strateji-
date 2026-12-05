import test from 'node:test';
import assert from 'node:assert/strict';
import { computeArmySupplyBarStatus } from './armySupplyStatus';
import { drawArmyCounter } from './armyCounterRenderer';

test('computeArmySupplyBarStatus returns full yellow bar when connected to supply', () => {
  const status = computeArmySupplyBarStatus(0, 5);
  assert.equal(status.fraction, 1);
  assert.equal(status.color, '#d5ba42');
  assert.equal(status.isCritical, false);
});

test('computeArmySupplyBarStatus drains gradually day by day across grace period and starvation', () => {
  const graceDays = 5;
  const fractions: number[] = [];
  for (let day = 0; day <= 10; day++) {
    fractions.push(computeArmySupplyBarStatus(day, graceDays).fraction);
  }

  for (let day = 1; day < fractions.length; day++) {
    assert.ok(
      fractions[day] < fractions[day - 1],
      `Expected day ${day} fraction (${fractions[day]}) < day ${day - 1} (${fractions[day - 1]})`
    );
  }

  // Mid-grace should still be partially filled and non-critical
  const day2 = computeArmySupplyBarStatus(2, graceDays);
  assert.ok(day2.fraction > 0.6 && day2.fraction < 0.9);
  assert.equal(day2.isCritical, false);

  // End of grace sits at 0.35 amber
  const day5 = computeArmySupplyBarStatus(5, graceDays);
  assert.equal(day5.fraction, 0.35);
  assert.equal(day5.color, '#F59E0B');

  // Starving days turn red and reach 0 at day 10
  const day7 = computeArmySupplyBarStatus(7, graceDays);
  assert.ok(day7.fraction > 0 && day7.fraction < 0.35);
  assert.equal(day7.color, '#EF4444');
  assert.equal(day7.isCritical, true);

  const day10 = computeArmySupplyBarStatus(10, graceDays);
  assert.equal(day10.fraction, 0);
  assert.equal(day10.color, '#EF4444');
});

test('drawArmyCounter highlights supply gauge frame when supply is critically low', () => {
  const strokes: string[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, prop: string) {
      if (prop === 'stroke') {
        return () => strokes.push(String(target.strokeStyle));
      }
      return target[prop] ?? (() => {});
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  drawArmyCounter(ctx, {
    x: 0,
    y: 0,
    width: 62,
    height: 18,
    nationId: '792',
    flagCode: 'TR',
    nationColor: '#b91c1c',
    text: '10B',
    statusFraction: 0.21,
    statusColor: '#EF4444',
  });

  assert.ok(
    strokes.includes('#EF4444'),
    'Critical supply fraction should stroke the supply gauge frame in warning red'
  );
});
