import assert from 'node:assert/strict';
import test from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { useGarrisonPulses } from './useGarrisonPulses';

const win = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, { window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true });

test('garrison pulses track only meaningful growth in player provinces and expire', async () => {
  const mount = document.createElement('div');
  const root = createRoot(mount);
  let now = 1000;
  const originalNow = Date.now;
  Date.now = () => now;
  let territories = {
    A: mkFaz3Territory('A', { ownerId: 'P', garrison: 1000 }),
    B: mkFaz3Territory('B', { ownerId: 'E', garrison: 1000 }),
  };
  let pulses: Record<string, number> = {};
  function Probe() {
    pulses = useGarrisonPulses(territories, 'P').current;
    return null;
  }
  const render = () => act(async () => root.render(<Probe />));
  try {
    await render();
    assert.deepEqual(pulses, {});
    territories = { A: { ...territories.A, garrison: 1050 }, B: { ...territories.B, garrison: 2000 } };
    await render();
    assert.deepEqual(pulses, {});
    territories = { ...territories, A: { ...territories.A, garrison: 1101 } };
    await render();
    assert.equal(pulses.A, 2400);
    now = 2401;
    territories = { ...territories };
    await render();
    assert.deepEqual(pulses, {});
  } finally {
    await act(async () => root.unmount());
    Date.now = originalNow;
    await win.close();
  }
});
