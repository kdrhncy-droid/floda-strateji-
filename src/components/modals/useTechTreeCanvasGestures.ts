import React, { useEffect, useRef } from 'react';
import type { ModalZoomLevel } from './techTreeResponsiveLayout';

export function useTechTreeCanvasGestures(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  zoomLevel: ModalZoomLevel,
  setZoomLevel: React.Dispatch<React.SetStateAction<ModalZoomLevel>>,
  isOpen = true
) {
  const zoomLevelRef = useRef<ModalZoomLevel>(zoomLevel);
  zoomLevelRef.current = zoomLevel;
  const panStateRef = useRef({
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const suppressClickRef = useRef(false);
  const touchPanRef = useRef({
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
    pinchDistance: 0,
    pinchApplied: false,
  });

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = scrollRef.current;
    if (!container) return;
    panStateRef.current = {
      active: true,
      dragging: false,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const pan = panStateRef.current;
    if (!pan.active) return;
    const dx = e.clientX - pan.startX;
    const dy = e.clientY - pan.startY;
    if (!pan.dragging && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      pan.dragging = true;
    }
    if (pan.dragging && scrollRef.current) {
      scrollRef.current.scrollLeft = pan.scrollLeft - dx;
      scrollRef.current.scrollTop = pan.scrollTop - dy;
    }
  };

  const handleCanvasMouseUp = () => {
    if (panStateRef.current.dragging) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }
    panStateRef.current.active = false;
    panStateRef.current.dragging = false;
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) {
      const canScrollX = container.scrollWidth > container.clientWidth + 4;
      if (canScrollX) {
        container.scrollLeft += e.deltaY;
      }
    }
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container) return;
    if (e.touches.length >= 2) {
      const first = e.touches[0];
      const second = e.touches[1];
      touchPanRef.current = {
        active: false,
        dragging: false,
        startX: 0,
        startY: 0,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
        pinchDistance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
        pinchApplied: false,
      };
      return;
    }
    const touch = e.touches[0];
    touchPanRef.current = {
      active: true,
      dragging: false,
      startX: touch.clientX,
      startY: touch.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
      pinchDistance: 0,
      pinchApplied: false,
    };
  };

  // Attach native non-passive touchmove listener so 1-finger drag and 2-finger pinch-zoom
  // can call preventDefault() cleanly without passive-listener browser warnings.
  useEffect(() => {
    if (!isOpen) return;
    const container = scrollRef.current;
    if (!container) return;

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        if (e.cancelable) e.preventDefault();
        const first = e.touches[0];
        const second = e.touches[1];
        const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
        const gesture = touchPanRef.current;
        if (!gesture.pinchDistance) {
          gesture.pinchDistance = distance;
          return;
        }
        if (gesture.pinchApplied || Math.abs(distance - gesture.pinchDistance) < 34) return;
        const currentZoom = zoomLevelRef.current;
        const zoomStops: ModalZoomLevel[] = [75, 100, 125];
        const nextIndex = Math.max(
          0,
          Math.min(
            zoomStops.length - 1,
            zoomStops.indexOf(currentZoom) + (distance > gesture.pinchDistance ? 1 : -1)
          )
        );
        const nextZoom = zoomStops[nextIndex];
        if (nextZoom === currentZoom) return;
        gesture.pinchApplied = true;
        const rect = container.getBoundingClientRect();
        const centerX = (first.clientX + second.clientX) / 2 - rect.left;
        const centerY = (first.clientY + second.clientY) / 2 - rect.top;
        const contentX = container.scrollLeft + centerX;
        const contentY = container.scrollTop + centerY;
        setZoomLevel(nextZoom);
        window.requestAnimationFrame(() => {
          if (!scrollRef.current) return;
          const scale = nextZoom / currentZoom;
          scrollRef.current.scrollLeft = Math.max(0, contentX * scale - centerX);
          scrollRef.current.scrollTop = Math.max(0, contentY * scale - centerY);
        });
        return;
      }
      const gesture = touchPanRef.current;
      if (!gesture.active) return;
      const touch = e.touches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;
      if (!gesture.dragging && (Math.abs(dx) >= 8 || Math.abs(dy) >= 8)) {
        gesture.dragging = true;
      }
      if (!gesture.dragging) return;
      if (e.cancelable) e.preventDefault();
      container.scrollLeft = gesture.scrollLeft - dx;
      container.scrollTop = gesture.scrollTop - dy;
    };

    container.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
    return () => container.removeEventListener('touchmove', handleNativeTouchMove);
  }, [isOpen, scrollRef, setZoomLevel]);

  const handleCanvasTouchEnd = () => {
    if (touchPanRef.current.dragging) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
    touchPanRef.current.active = false;
    touchPanRef.current.dragging = false;
    if (touchPanRef.current.pinchDistance) {
      touchPanRef.current.pinchDistance = 0;
      touchPanRef.current.pinchApplied = false;
    }
  };

  return {
    suppressClickRef,
    handleCanvasMouseDown,
    handleCanvasMouseMove,
    handleCanvasMouseUp,
    handleCanvasWheel,
    handleCanvasTouchStart,
    handleCanvasTouchEnd,
  };
}
