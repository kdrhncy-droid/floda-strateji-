import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Territory } from '../types/game';
import {
  createWorldMapProjection,
  getWorldSpanY,
  wrapCameraTransformX,
} from './worldProjection';
import {
  MAP_INTERACTION_SETTLE_MS,
  MapCameraTransform,
} from './worldAtlasViewport';

const MIN_ZOOM = 0.78;
const MAX_ZOOM = 28;

function clampMapTransform(
  t: MapCameraTransform,
  width: number,
  height: number
): MapCameraTransform {
  const safeK = Number.isFinite(t.k) ? t.k : 1.85;
  const safeX = Number.isFinite(t.x) ? t.x : 0;
  const safeY = Number.isFinite(t.y) ? t.y : 0;
  const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, safeK));
  const halfWorldH = getWorldSpanY(width, height) * 0.49;
  const mapMinY = height / 2 - halfWorldH;
  const mapMaxY = height / 2 + halfWorldH;
  const minY = Math.min(height / 2 - mapMaxY * k, height - mapMaxY * k);
  const maxY = Math.max(height / 2 - mapMinY * k, -mapMinY * k);

  return {
    k,
    x: wrapCameraTransformX(safeX, k, width, height),
    y: Math.max(minY, Math.min(maxY, safeY)),
  };
}

export function useMapGestures(params: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  territories: Record<string, Territory>;
  onTapClientPoint: (clientX: number, clientY: number) => void;
  /**
   * Imperative high-frequency frame callback invoked via requestAnimationFrame during active
   * drag/pinch/wheel gestures without triggering a React re-render on every pointermove.
   */
  onLiveTransformChange?: (
    transform: MapCameraTransform,
    isInteracting: boolean
  ) => void;
}) {
  const {
    canvasRef,
    containerRef,
    territories,
    onTapClientPoint,
    onLiveTransformChange,
  } = params;

  const [transform, setTransform] = useState<MapCameraTransform>({
    k: 1.85,
    x: 0,
    y: 0,
  });

  const transformRef = useRef<MapCameraTransform>(transform);
  const isInteractingRef = useRef<boolean>(false);
  const liveRafIdRef = useRef<number>(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const territoriesRef = useRef(territories);
  territoriesRef.current = territories;

  const onLiveTransformChangeRef = useRef(onLiveTransformChange);
  onLiveTransformChangeRef.current = onLiveTransformChange;

  const lastPinchTimeRef = useRef<number>(0);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const focusAnimationRafIdRef = useRef<number>(0);

  const dragRef = useRef<{
    isDragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    movedDistance: number;
    pinchDist: number | null;
    pinchMidX: number | null;
    pinchMidY: number | null;
    wasPinching: boolean;
  }>({
    isDragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    movedDistance: 0,
    pinchDist: null,
    pinchMidX: null,
    pinchMidY: null,
    wasPinching: false,
  });

  const clearPendingTimers = useCallback(() => {
    if (liveRafIdRef.current) {
      window.cancelAnimationFrame(liveRafIdRef.current);
      liveRafIdRef.current = 0;
    }
    if (settleTimerRef.current !== null) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const cancelFocusAnimation = useCallback(() => {
    if (focusAnimationRafIdRef.current) {
      window.cancelAnimationFrame(focusAnimationRafIdRef.current);
      focusAnimationRafIdRef.current = 0;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimers();
      cancelFocusAnimation();
    };
  }, [clearPendingTimers, cancelFocusAnimation]);

  const commitSettledTransform = useCallback(
    (next: MapCameraTransform) => {
      clearPendingTimers();
      isInteractingRef.current = false;
      transformRef.current = next;
      onLiveTransformChangeRef.current?.(next, false);
      setTransform((prev) =>
        prev.k === next.k && prev.x === next.x && prev.y === next.y
          ? prev
          : next
      );
    },
    [clearPendingTimers]
  );

  const animateSettledTransform = useCallback(
    (next: MapCameraTransform) => {
      cancelFocusAnimation();
      clearPendingTimers();
      // A user gesture always wins over an automatic recenter request.
      if (isInteractingRef.current) return;
      const from = transformRef.current;
      if (from.k === next.k && from.x === next.x && from.y === next.y) {
        commitSettledTransform(next);
        return;
      }

      let startedAt: number | null = null;
      const durationMs = 380;
      const step = (timestamp: number) => {
        if (startedAt === null) startedAt = timestamp;
        const progress = Math.min(1, Math.max(0, (timestamp - startedAt) / durationMs));
        const eased = progress * progress * (3 - 2 * progress);
        const frame: MapCameraTransform = {
          k: from.k + (next.k - from.k) * eased,
          x: from.x + (next.x - from.x) * eased,
          y: from.y + (next.y - from.y) * eased,
        };
        transformRef.current = frame;
        if (onLiveTransformChangeRef.current) {
          onLiveTransformChangeRef.current(frame, progress < 1);
        } else {
          setTransform(frame);
        }

        if (progress >= 1) {
          focusAnimationRafIdRef.current = 0;
          commitSettledTransform(next);
        } else {
          focusAnimationRafIdRef.current = window.requestAnimationFrame(step);
        }
      };
      focusAnimationRafIdRef.current = window.requestAnimationFrame(step);
    },
    [cancelFocusAnimation, clearPendingTimers, commitSettledTransform]
  );

  const scheduleLiveInteractionFrame = useCallback(
    (next: MapCameraTransform, scheduleIdleSettle: boolean) => {
      transformRef.current = next;
      isInteractingRef.current = true;

      if (onLiveTransformChangeRef.current) {
        if (!liveRafIdRef.current) {
          liveRafIdRef.current = window.requestAnimationFrame(() => {
            liveRafIdRef.current = 0;
            onLiveTransformChangeRef.current?.(
              transformRef.current,
              isInteractingRef.current
            );
          });
        }
      } else {
        setTransform(next);
      }

      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }

      if (scheduleIdleSettle) {
        settleTimerRef.current = setTimeout(() => {
          settleTimerRef.current = null;
          isInteractingRef.current = false;
          const settled = transformRef.current;
          onLiveTransformChangeRef.current?.(settled, false);
          setTransform((prev) =>
            prev.k === settled.k && prev.x === settled.x && prev.y === settled.y
              ? prev
              : settled
          );
        }, MAP_INTERACTION_SETTLE_MS);
      }
    },
    []
  );

  const getContainerDims = useCallback(() => {
    const container = containerRef.current;
    return {
      width: container?.clientWidth || 1024,
      height: container?.clientHeight || 640,
    };
  }, [containerRef]);

  const centerOnTerritory = useCallback(
    (territoryId: string, targetScale = 2.6, instant = false) => {
      const container = containerRef.current;
      const territory = territoriesRef.current[territoryId];
      if (!container || !territory) return;
      const width = container.clientWidth || 1024;
      const height = container.clientHeight || 640;
      const pt = createWorldMapProjection(width, height)(territory.centroid);
      if (!pt) return;
      const nextTransform = clampMapTransform(
        { k: targetScale, x: width / 2 - pt[0] * targetScale, y: height / 2 - pt[1] * targetScale },
        width,
        height
      );
      if (instant) { cancelFocusAnimation(); commitSettledTransform(nextTransform); }
      else { animateSettledTransform(nextTransform); }
    },
    [containerRef, animateSettledTransform, cancelFocusAnimation, commitSettledTransform]
  );

  const centerOnCoords = useCallback(
    (coords: [number, number], targetScale = 2.6) => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth || 1024;
      const height = container.clientHeight || 640;

      const projection = createWorldMapProjection(width, height);

      const pt = projection(coords);
      if (!pt) return;

      const nextTransform = clampMapTransform(
        {
          k: targetScale,
          x: width / 2 - pt[0] * targetScale,
          y: height / 2 - pt[1] * targetScale,
        },
        width,
        height
      );
      animateSettledTransform(nextTransform);
    },
    [containerRef, animateSettledTransform]
  );

  const reprojectOnResize = useCallback(
    (
      prevWidth: number,
      prevHeight: number,
      nextWidth: number,
      nextHeight: number
    ) => {
      cancelFocusAnimation();
      if (
        prevWidth <= 0 ||
        prevHeight <= 0 ||
        nextWidth <= 0 ||
        nextHeight <= 0 ||
        (prevWidth === nextWidth && prevHeight === nextHeight)
      ) {
        return;
      }

      const cur = transformRef.current;
      const oldProj = createWorldMapProjection(prevWidth, prevHeight);

      const oldMapX = (prevWidth / 2 - cur.x) / cur.k;
      const oldMapY = (prevHeight / 2 - cur.y) / cur.k;
      const centerGeo = oldProj.invert?.([oldMapX, oldMapY]) as
        | [number, number]
        | null;
      if (!centerGeo) return;

      const newProj = createWorldMapProjection(nextWidth, nextHeight);
      const newPt = newProj(centerGeo);
      if (!newPt) return;

      const nextTransform = clampMapTransform(
        {
          k: cur.k,
          x: nextWidth / 2 - newPt[0] * cur.k,
          y: nextHeight / 2 - newPt[1] * cur.k,
        },
        nextWidth,
        nextHeight
      );
      commitSettledTransform(nextTransform);
    },
    [cancelFocusAnimation, commitSettledTransform]
  );

  const zoomAtPoint = useCallback(
    (factor: number, focalX: number, focalY: number, isWheel = false) => {
      cancelFocusAnimation();
      const { width, height } = getContainerDims();
      const prev = transformRef.current;
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const ratio = nextK / prev.k;
      const next = clampMapTransform(
        {
          k: nextK,
          x: focalX - (focalX - prev.x) * ratio,
          y: focalY - (focalY - prev.y) * ratio,
        },
        width,
        height
      );
      if (isWheel) {
        scheduleLiveInteractionFrame(next, true);
      } else {
        commitSettledTransform(next);
      }
    },
    [cancelFocusAnimation, getContainerDims, scheduleLiveInteractionFrame, commitSettledTransform]
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const { width, height } = getContainerDims();
      zoomAtPoint(factor, width / 2, height / 2, false);
    },
    [getContainerDims, zoomAtPoint]
  );

  const endPointerDrag = useCallback(() => {
    if (!dragRef.current.isDragging && !isInteractingRef.current) return;
    dragRef.current.isDragging = false;
    commitSettledTransform(transformRef.current);
  }, [commitSettledTransform]);

  // Guarantee drag settles cleanly even if the pointer is released outside the canvas
  useEffect(() => {
    const onWindowMouseUp = () => {
      if (dragRef.current.isDragging) {
        endPointerDrag();
      }
    };
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, [endPointerDrag]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const now = Date.now();
    if (
      (lastTapRef.current && now - lastTapRef.current.time < 700) ||
      now - lastPinchTimeRef.current < 700
    ) {
      return;
    }
    cancelFocusAnimation();
    dragRef.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: transformRef.current.x,
      origY: transformRef.current.y,
      movedDistance: 0,
      pinchDist: null,
      pinchMidX: null,
      pinchMidY: null,
      wasPinching: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.isDragging) return;
    if ((e.buttons & 1) === 0) {
      endPointerDrag();
      return;
    }
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    dragRef.current.movedDistance = Math.hypot(dx, dy);
    const { width, height } = getContainerDims();

    const next = clampMapTransform(
      {
        ...transformRef.current,
        x: dragRef.current.origX + dx,
        y: dragRef.current.origY + dy,
      },
      width,
      height
    );
    scheduleLiveInteractionFrame(next, true);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const now = Date.now();
    if (
      (lastTapRef.current && now - lastTapRef.current.time < 700) ||
      now - lastPinchTimeRef.current < 700
    ) {
      dragRef.current.isDragging = false;
      return;
    }
    if (!dragRef.current.isDragging) return;
    const wasTap = dragRef.current.movedDistance < 6;
    dragRef.current.isDragging = false;
    if (wasTap) {
      isInteractingRef.current = false;
      clearPendingTimers();
      onTapClientPoint(e.clientX, e.clientY);
    } else {
      commitSettledTransform(transformRef.current);
    }
  };

  // Native non-passive wheel listener so browser scroll/zoom never steals events and zoom stays smooth
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY === 0) return;
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const clampedDelta = Math.max(-240, Math.min(240, e.deltaY));
      const factor = Math.pow(0.9982, clampedDelta);
      zoomAtPoint(factor, mouseX, mouseY, true);
    };
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onNativeWheel);
    };
  }, [canvasRef, zoomAtPoint]);

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    cancelFocusAnimation();
    if (e.touches.length === 1) {
      const t = e.touches[0];
      dragRef.current = {
        isDragging: true,
        startX: t.clientX,
        startY: t.clientY,
        origX: transformRef.current.x,
        origY: transformRef.current.y,
        movedDistance: 0,
        pinchDist: null,
        pinchMidX: null,
        pinchMidY: null,
        wasPinching: false,
      };
    } else if (e.touches.length >= 2) {
      lastPinchTimeRef.current = Date.now();
      lastTapRef.current = null;
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const d = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      const midX = (t0.clientX + t1.clientX) / 2 - (rect?.left || 0);
      const midY = (t0.clientY + t1.clientY) / 2 - (rect?.top || 0);

      dragRef.current.isDragging = false;
      dragRef.current.movedDistance = 999;
      dragRef.current.wasPinching = true;
      dragRef.current.pinchDist = Math.max(12, d);
      dragRef.current.pinchMidX = midX;
      dragRef.current.pinchMidY = midY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const { width, height } = getContainerDims();
    if (
      e.touches.length === 1 &&
      dragRef.current.isDragging &&
      !dragRef.current.wasPinching
    ) {
      const t = e.touches[0];
      const dx = t.clientX - dragRef.current.startX;
      const dy = t.clientY - dragRef.current.startY;
      dragRef.current.movedDistance = Math.hypot(dx, dy);
      const next = clampMapTransform(
        {
          ...transformRef.current,
          x: dragRef.current.origX + dx,
          y: dragRef.current.origY + dy,
        },
        width,
        height
      );
      scheduleLiveInteractionFrame(next, true);
    } else if (e.touches.length >= 2 && dragRef.current.pinchDist) {
      lastPinchTimeRef.current = Date.now();
      dragRef.current.wasPinching = true;
      dragRef.current.movedDistance = 999;

      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const t0 = e.touches[0];
      const t1 = e.touches[1];

      const midX = (t0.clientX + t1.clientX) / 2 - (rect?.left || 0);
      const midY = (t0.clientY + t1.clientY) / 2 - (rect?.top || 0);

      const newDist = Math.max(
        12,
        Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY)
      );
      const factor = newDist / dragRef.current.pinchDist;
      const panDx =
        dragRef.current.pinchMidX !== null ? midX - dragRef.current.pinchMidX : 0;
      const panDy =
        dragRef.current.pinchMidY !== null ? midY - dragRef.current.pinchMidY : 0;

      dragRef.current.pinchDist = newDist;
      dragRef.current.pinchMidX = midX;
      dragRef.current.pinchMidY = midY;

      const prev = transformRef.current;
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const ratio = nextK / prev.k;
      const next = clampMapTransform(
        {
          k: nextK,
          x: midX - (midX - prev.x) * ratio + panDx,
          y: midY - (midY - prev.y) * ratio + panDy,
        },
        width,
        height
      );
      scheduleLiveInteractionFrame(next, true);
    }
  };

  const resetTouchState = () => {
    dragRef.current.isDragging = false;
    dragRef.current.pinchDist = null;
    dragRef.current.pinchMidX = null;
    dragRef.current.pinchMidY = null;
    dragRef.current.wasPinching = false;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const now = Date.now();
    const isRecentPinch = now - lastPinchTimeRef.current < 450;
    const isTap =
      dragRef.current.isDragging &&
      !dragRef.current.wasPinching &&
      !isRecentPinch &&
      dragRef.current.movedDistance < 10 &&
      e.changedTouches.length === 1 &&
      e.touches.length === 0;

    if (isTap) {
      const t = e.changedTouches[0];
      lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
      isInteractingRef.current = false;
      clearPendingTimers();
      onTapClientPoint(t.clientX, t.clientY);
    }

    if (e.touches.length === 1) {
      const remaining = e.touches[0];
      dragRef.current.isDragging = true;
      dragRef.current.startX = remaining.clientX;
      dragRef.current.startY = remaining.clientY;
      dragRef.current.origX = transformRef.current.x;
      dragRef.current.origY = transformRef.current.y;
      dragRef.current.movedDistance = 999;
      dragRef.current.pinchDist = null;
      dragRef.current.pinchMidX = null;
      dragRef.current.pinchMidY = null;
      dragRef.current.wasPinching = true;
    } else if (e.touches.length === 0) {
      resetTouchState();
      if (!isTap) {
        commitSettledTransform(transformRef.current);
      }
    }
  };

  const handleTouchCancel = () => {
    resetTouchState();
    lastTapRef.current = null;
    commitSettledTransform(transformRef.current);
  };

  return {
    transform,
    transformRef,
    isInteractingRef,
    centerOnTerritory,
    centerOnCoords,
    reprojectOnResize,
    zoomBy,
    handlers: {
      onMouseDown: handleMouseDown,
      onMouseMove: handleMouseMove,
      onMouseUp: handleMouseUp,
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchCancel,
    },
  };
}
