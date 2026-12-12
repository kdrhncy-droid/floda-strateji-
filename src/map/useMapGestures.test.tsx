import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { useMapGestures } from './useMapGestures';

const win = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, {
  window: win,
  document: win.document,
  IS_REACT_ACT_ENVIRONMENT: true,
});

test('camera focus eases across frames and cancels when the player starts dragging', async () => {
  const originalRaf = Object.getOwnPropertyDescriptor(win, 'requestAnimationFrame');
  const originalCancelRaf = Object.getOwnPropertyDescriptor(win, 'cancelAnimationFrame');
  let nextFrameId = 1;
  const frames = new Map<number, FrameRequestCallback>();
  Object.defineProperty(win, 'requestAnimationFrame', {
    configurable: true,
    value: (callback: FrameRequestCallback) => {
      const id = nextFrameId++;
      frames.set(id, callback);
      return id;
    },
  });
  Object.defineProperty(win, 'cancelAnimationFrame', {
    configurable: true,
    value: (id: number) => { frames.delete(id); },
  });

  const container = document.createElement('div');
  Object.defineProperties(container, {
    clientWidth: { configurable: true, value: 800 },
    clientHeight: { configurable: true, value: 600 },
  });
  const containerRef: RefObject<HTMLDivElement | null> = { current: container };
  const canvasRef: RefObject<HTMLCanvasElement | null> = { current: null };
  const mount = document.createElement('div');
  document.body.appendChild(mount);
  const root = createRoot(mount);
  let camera: ReturnType<typeof useMapGestures> | null = null;

  function Probe() {
    camera = useMapGestures({
      canvasRef,
      containerRef,
      territories: {},
      onTapClientPoint: () => {},
    });
    return null;
  }
  const getCamera = () => camera as ReturnType<typeof useMapGestures>;
  const flushFrame = async (time: number) => {
    const batch = Array.from(frames.values());
    frames.clear();
    await act(async () => {
      for (const callback of batch) callback(time);
    });
  };

  try {
    await act(async () => root.render(<Probe />));
    const initial = { ...getCamera().transformRef.current };
    await act(async () => getCamera().centerOnCoords([20, 30], 2.6));
    assert.equal(frames.size, 1, 'focus should be scheduled instead of committed immediately');

    await flushFrame(0);
    await flushFrame(190);
    const halfway = { ...getCamera().transformRef.current };
    assert.notDeepEqual(halfway, initial, 'the camera should move during the transition');
    assert.notEqual(halfway.k, 2.6, 'the midpoint should not jump to the final zoom');

    await flushFrame(380);
    assert.equal(getCamera().transformRef.current.k, 2.6, 'the transition should settle at its target zoom');
    assert.equal(frames.size, 0);

    await act(async () => getCamera().centerOnCoords([-40, 10], 2.8));
    await flushFrame(500);
    const beforeDrag = { ...getCamera().transformRef.current };
    await act(async () => {
      getCamera().handlers.onMouseDown({
        button: 0,
        clientX: 10,
        clientY: 10,
      } as React.MouseEvent<HTMLCanvasElement>);
    });
    assert.equal(frames.size, 0, 'drag start must cancel the pending focus frame');
    await flushFrame(900);
    assert.deepEqual(getCamera().transformRef.current, beforeDrag, 'the canceled focus must not keep moving the map');
  } finally {
    await act(async () => root.unmount());
    mount.remove();
    if (originalRaf) Object.defineProperty(win, 'requestAnimationFrame', originalRaf);
    else delete (win as unknown as { requestAnimationFrame?: unknown }).requestAnimationFrame;
    if (originalCancelRaf) Object.defineProperty(win, 'cancelAnimationFrame', originalCancelRaf);
    else delete (win as unknown as { cancelAnimationFrame?: unknown }).cancelAnimationFrame;
  }
});
