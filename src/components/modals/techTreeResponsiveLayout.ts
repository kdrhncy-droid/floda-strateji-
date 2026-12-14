import { useEffect, useState } from 'react';

export type ModalZoomLevel = 75 | 100 | 125;

export interface TechTreeZoomMetrics {
  railW: number;
  colW: number;
  colGap: number;
  rowH: number;
  rowGap: number;
  branchGap: number;
  titleCls: string;
  badgeCls: string;
}

// Landscape-first canvas sizing: preserve readable AoH-style cards on phones and
// let the player pan across the tree rather than shrinking the whole graph.
export const MODAL_ZOOM_METRICS: Record<ModalZoomLevel, TechTreeZoomMetrics> = {
  75: {
    railW: 0,
    colW: 194,
    colGap: 40,
    rowH: 82,
    rowGap: 10,
    branchGap: 18,
    titleCls: 'text-[10px]',
    badgeCls: 'text-[8.5px]',
  },
  100: {
    railW: 0,
    colW: 232,
    colGap: 58,
    rowH: 96,
    rowGap: 14,
    branchGap: 24,
    titleCls: 'text-[11px]',
    badgeCls: 'text-[9.5px]',
  },
  125: {
    railW: 0,
    colW: 276,
    colGap: 74,
    rowH: 112,
    rowGap: 17,
    branchGap: 30,
    titleCls: 'text-xs',
    badgeCls: 'text-[10px]',
  },
};

export const COMPACT_ZOOM_METRICS: Record<ModalZoomLevel, TechTreeZoomMetrics> = {
  75: {
    railW: 0,
    colW: 176,
    colGap: 34,
    rowH: 72,
    rowGap: 8,
    branchGap: 14,
    titleCls: 'text-[9px]',
    badgeCls: 'text-[8px]',
  },
  100: {
    railW: 0,
    colW: 202,
    colGap: 42,
    rowH: 82,
    rowGap: 10,
    branchGap: 16,
    titleCls: 'text-[9.5px]',
    badgeCls: 'text-[8px]',
  },
  125: {
    railW: 0,
    colW: 232,
    colGap: 50,
    rowH: 92,
    rowGap: 12,
    branchGap: 18,
    titleCls: 'text-[10px]',
    badgeCls: 'text-[8.5px]',
  },
};

export const getIsLandscapeTechTreeViewport = () =>
  typeof window === 'undefined' || window.innerWidth > window.innerHeight;

export const getIsCompactTechTreeViewport = () =>
  typeof window !== 'undefined' &&
  (window.innerWidth <= 900 || window.innerHeight <= 560);

export function useCompactTechTreeViewport() {
  const [isCompact, setIsCompact] = useState(getIsCompactTechTreeViewport);

  useEffect(() => {
    const handleResize = () => setIsCompact(getIsCompactTechTreeViewport());
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return isCompact;
}

export function useLandscapeTechTreeViewport() {
  const [isLandscape, setIsLandscape] = useState(getIsLandscapeTechTreeViewport);

  useEffect(() => {
    const handleResize = () => setIsLandscape(getIsLandscapeTechTreeViewport());
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return isLandscape;
}
