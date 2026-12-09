import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorldMapProjection,
  getVisibleWorldWrapOffsets,
  getWorldPeriodX,
  getWorldSpanY,
  wrapCameraTransformX,
  wrapWorldX,
} from './worldProjection';

test('flat equirectangular projection spans exact 2*PI*scale width and PI*scale height', () => {
  const w = 1440;
  const h = 900;
  const proj = createWorldMapProjection(w, h);
  const pLeft = proj([-180, 0]);
  const pRight = proj([180, 0]);
  const pTop = proj([0, 90]);
  const pBot = proj([0, -90]);

  assert.ok(pLeft && pRight && pTop && pBot);
  const spanX = Math.abs(pRight[0] - pLeft[0]);
  const spanY = Math.abs(pBot[1] - pTop[1]);
  assert.ok(Math.abs(spanX - getWorldPeriodX(w, h)) < 0.01);
  assert.ok(Math.abs(spanY - getWorldSpanY(w, h)) < 0.01);
  // Flat rectangular top/bottom edges: (-180, 60) and (+180, 60) share exact same Y
  const pWestHigh = proj([-180, 60]);
  const pEastHigh = proj([180, 60]);
  assert.ok(pWestHigh && pEastHigh);
  assert.ok(Math.abs(pWestHigh[1] - pEastHigh[1]) < 0.001);
});

test('wrapWorldX maps clicks past Chukotka (+180°) directly onto Alaska (-170°)', () => {
  const w = 1200;
  const h = 700;
  const proj = createWorldMapProjection(w, h);
  const period = getWorldPeriodX(w, h);
  const alaska = proj([-155, 64]);
  assert.ok(alaska);

  // Clicking on the east-wrapped copy of Alaska (to the right of Russia)
  const wrappedCopyX = alaska[0] + period;
  const unwrappedX = wrapWorldX(wrappedCopyX, w, h);
  assert.ok(Math.abs(unwrappedX - alaska[0]) < 0.01);

  const inverted = proj.invert?.([unwrappedX, alaska[1]]);
  assert.ok(inverted);
  assert.ok(Math.abs(inverted[0] - -155) < 0.05);
  assert.ok(Math.abs(inverted[1] - 64) < 0.05);
});

test('wrapCameraTransformX keeps infinite east/west panning seamless across ±180°', () => {
  const w = 1280;
  const h = 720;
  const k = 2.5;
  const periodScreen = getWorldPeriodX(w, h) * k;
  const baseX = -320;

  const shiftedEast = wrapCameraTransformX(baseX - periodScreen, k, w, h);
  const shiftedWest = wrapCameraTransformX(baseX + periodScreen, k, w, h);
  assert.ok(Math.abs(shiftedEast - baseX) < 0.01);
  assert.ok(Math.abs(shiftedWest - baseX) < 0.01);
});

test('getVisibleWorldWrapOffsets includes adjacent copy when camera straddles Russia/Alaska seam', () => {
  const w = 1280;
  const h = 720;
  const k = 2.0;
  const proj = createWorldMapProjection(w, h);
  const dateline = proj([180, 55]);
  assert.ok(dateline);

  // Center viewport right on the +180° Pacific dateline
  const t = { k, x: w / 2 - dateline[0] * k, y: h / 2 - dateline[1] * k };
  const offsets = getVisibleWorldWrapOffsets(t, w, w, h);
  assert.ok(offsets.includes(0));
  assert.ok(offsets.some((off) => off > 0), 'must render eastern wrapped copy of Americas beside Russia');
});
