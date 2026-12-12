import test from 'node:test';
import assert from 'node:assert/strict';
import { act, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { useMapCameraEffects } from './useMapCameraEffects';

const win = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, { window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true });

test('map camera centers once, consumes signals once, and reprojects on resize', async () => {
  let resizeCallback: (() => void) | undefined;
  let disconnected = false;
  const originalObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) { resizeCallback = () => callback([], this as ResizeObserver); }
    observe() {}
    unobserve() {}
    disconnect() { disconnected = true; }
  };
  const container = document.createElement('div');
  let width = 800;
  let height = 600;
  Object.defineProperties(container, { clientWidth: { get: () => width }, clientHeight: { get: () => height } });
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const root = createRoot(mount);
  const cameraRef = { current: container } as RefObject<HTMLDivElement>;
  const calls: unknown[][] = [];
  const centerOnTerritory = (id: string, scale?: number) => calls.push(['territory', id, scale]);
  const centerOnCoords = (coords: [number, number], scale?: number) => calls.push(['coords', coords, scale]);
  const reprojectOnResize = (...sizes: number[]) => calls.push(['resize', ...sizes]);
  const zoomBy = (factor: number) => calls.push(['zoom', factor]);
  const territories = { A: mkFaz3Territory('A'), B: mkFaz3Territory('B') };
  const nation = mkFaz3Nation('N', { capitalTerritoryId: 'A' });
  const state = { nations: { N: nation }, focusCapitalSignal: 0, focusCoordsSignal: null as { coords: [number, number]; seq: number } | null, zoomCommand: null as { factor: number; seq: number } | null };
  function Probe() {
    const { viewportRevision } = useMapCameraEffects({ containerRef: cameraRef, playerNationId: 'N', nations: state.nations, territories, featureCount: 2, focusCapitalSignal: state.focusCapitalSignal, focusCoordsSignal: state.focusCoordsSignal, zoomCommand: state.zoomCommand, centerOnTerritory, centerOnCoords, reprojectOnResize, zoomBy });
    return <span>{viewportRevision}</span>;
  }
  const render = async () => { await act(async () => root.render(<Probe />)); };
  try {
    await render();
    assert.deepEqual(calls, [['territory', 'A', 2.45]]);
    state.nations = { N: { ...nation, capitalTerritoryId: 'B' } };
    await render();
    assert.equal(calls.length, 1, 'capital relocation must not recenter automatically');
    state.focusCapitalSignal = 1;
    state.focusCoordsSignal = { coords: [20, 30], seq: 1 };
    state.zoomCommand = { factor: 1.3, seq: 1 };
    await render();
    assert.deepEqual(calls.slice(1), [['zoom', 1.3], ['territory', 'B', 2.4], ['coords', [20, 30], 2.5]]);
    await render();
    assert.equal(calls.length, 4, 'same sequence must not replay commands');
    width = 600; height = 800;
    await act(async () => resizeCallback?.());
    assert.deepEqual(calls.at(-1), ['resize', 800, 600, 600, 800]);
    assert.equal(mount.textContent, '1');
  } finally {
    await act(async () => root.unmount());
    globalThis.ResizeObserver = originalObserver;
    mount.remove();
  }
  assert.equal(disconnected, true);
});

test('spectator mode keeps the camera still when the observed nation changes', async () => {
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const root = createRoot(mount);
  const cameraRef: RefObject<HTMLDivElement | null> = { current: null };
  const calls: unknown[][] = [];
  const territories = { A: mkFaz3Territory('A'), B: mkFaz3Territory('B') };
  const state = {
    playerNationId: 'N',
    centerOnNationChange: false,
    nations: {
      N: mkFaz3Nation('N', { capitalTerritoryId: 'A' }),
      M: mkFaz3Nation('M', { capitalTerritoryId: 'B' }),
    },
  };
  function Probe() {
    useMapCameraEffects({
      containerRef: cameraRef,
      playerNationId: state.playerNationId,
      nations: state.nations,
      territories,
      featureCount: 2,
      focusCapitalSignal: 0,
      focusCoordsSignal: null,
      zoomCommand: null,
      centerOnNationChange: state.centerOnNationChange,
      centerOnTerritory: (id, scale) => calls.push(['territory', id, scale]),
      centerOnCoords: () => undefined,
      reprojectOnResize: () => undefined,
      zoomBy: () => undefined,
    });
    return null;
  }
  try {
    await act(async () => root.render(<Probe />));
    assert.deepEqual(calls, [], 'observer start must not snap the camera');
    state.playerNationId = 'M';
    await act(async () => root.render(<Probe />));
    assert.deepEqual(calls, [], 'clicking another country must not move the map');
  } finally {
    await act(async () => root.unmount());
    mount.remove();
  }
});
