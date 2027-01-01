import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Nation, Territory } from '../types/game';

/** Camera signals and viewport resize lifecycle, separate from map drawing. */
export function useMapCameraEffects({
  containerRef, playerNationId, nations, territories, featureCount,
  focusCapitalSignal, focusCoordsSignal, zoomCommand,
  centerOnNationChange = true,
  centerOnTerritory, centerOnCoords, reprojectOnResize, zoomBy,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  featureCount: number;
  focusCapitalSignal: number;
  focusCoordsSignal: { coords: [number, number]; seq: number } | null;
  zoomCommand: { factor: number; seq: number } | null;
  /** Recenter on the observed nation's capital when playerNationId changes. Off in spectator mode so map clicks don't jump the view. */
  centerOnNationChange?: boolean;
  centerOnTerritory: (id: string, scale?: number, instant?: boolean) => void;
  centerOnCoords: (coords: [number, number], scale?: number) => void;
  reprojectOnResize: (oldWidth: number, oldHeight: number, newWidth: number, newHeight: number) => void;
  zoomBy: (factor: number) => void;
}) {
  const [viewportRevision, setViewportRevision] = useState(0);
  const lastCenteredKeyRef = useRef<string>('');
  const lastFocusCapitalSignalRef = useRef<number>(focusCapitalSignal);
  const lastFocusCoordsSeqRef = useRef<number>(focusCoordsSignal?.seq || 0);

  // AoH3 top-bar zoom plaque -> imperative zoom around the viewport centre.
  const lastZoomSeqRef = useRef(0);
  useEffect(() => {
    if (!zoomCommand || zoomCommand.seq === lastZoomSeqRef.current) return;
    lastZoomSeqRef.current = zoomCommand.seq;
    zoomBy(zoomCommand.factor);
  }, [zoomCommand, zoomBy]);

  // Preserve exact geographic center when user rotates phone between Portrait and Landscape!
  const prevSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    prevSizeRef.current = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      const { w: pw, h: ph } = prevSizeRef.current;
      if (pw > 0 && ph > 0 && (pw !== nw || ph !== nh)) {
        reprojectOnResize(pw, ph, nw, nh);
      }
      prevSizeRef.current = { w: nw, h: nh };
      setViewportRevision((v) => v + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [reprojectOnResize]);

  // Center on capital ONCE when campaign starts or nation changes (snap instantly once container has real dimensions
  // so an early mobile ResizeObserver event cannot cancel an in-flight pan and strand the camera over the Atlantic)
  useEffect(() => {
    if (!centerOnNationChange) return;
    const el = containerRef.current;
    if (el && (el.clientWidth <= 0 || el.clientHeight <= 0)) return;
    const capId =
      nations[playerNationId]?.capitalTerritoryId || playerNationId;
    const key = `${playerNationId}_${featureCount}`;
    if (
      playerNationId &&
      territories[capId] &&
      lastCenteredKeyRef.current !== key
    ) {
      lastCenteredKeyRef.current = key;
      centerOnTerritory(capId, 2.45, true);
    }
  }, [centerOnNationChange, containerRef, playerNationId, nations, featureCount, territories, viewportRevision, centerOnTerritory]);

  // Re-center on player's capital ONLY when focusCapitalSignal explicitly increments from TopHudBar
  useEffect(() => {
    if (
      focusCapitalSignal <= 0 ||
      focusCapitalSignal === lastFocusCapitalSignalRef.current
    ) {
      return;
    }
    lastFocusCapitalSignalRef.current = focusCapitalSignal;
    const capId =
      nations[playerNationId]?.capitalTerritoryId || playerNationId;
    if (capId && territories[capId]) {
      centerOnTerritory(capId, 2.4);
    } else if (playerNationId && territories[playerNationId]) {
      centerOnTerritory(playerNationId, 2.4);
    }
  }, [focusCapitalSignal, nations, playerNationId, territories, centerOnTerritory]);

  // Smoothly focus camera on open-sea coordinates ONLY when focusCoordsSignal.seq increments
  useEffect(() => {
    const seq = focusCoordsSignal?.seq || 0;
    if (!focusCoordsSignal || seq <= 0 || seq === lastFocusCoordsSeqRef.current) {
      return;
    }
    lastFocusCoordsSeqRef.current = seq;
    centerOnCoords(focusCoordsSignal.coords, 2.5);
  }, [focusCoordsSignal, centerOnCoords]);

  return { viewportRevision, setViewportRevision };
}
