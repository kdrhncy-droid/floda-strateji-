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

export const MODAL_ZOOM_METRICS: Record<ModalZoomLevel, TechTreeZoomMetrics> = {
  75: {
    railW: 112,
    colW: 176,
    colGap: 34,
    rowH: 88,
    rowGap: 12,
    branchGap: 20,
    titleCls: 'text-[10px]',
    badgeCls: 'text-[8.5px]',
  },
  100: {
    railW: 132,
    colW: 214,
    colGap: 44,
    rowH: 106,
    rowGap: 14,
    branchGap: 24,
    titleCls: 'text-[11px]',
    badgeCls: 'text-[9.5px]',
  },
  125: {
    railW: 150,
    colW: 250,
    colGap: 52,
    rowH: 124,
    rowGap: 16,
    branchGap: 28,
    titleCls: 'text-xs',
    badgeCls: 'text-[10px]',
  },
};

export const COMPACT_ZOOM_METRICS: Record<ModalZoomLevel, TechTreeZoomMetrics> = {
  75: {
    railW: 80,
    colW: 124,
    colGap: 8,
    rowH: 48,
    rowGap: 4,
    branchGap: 6,
    titleCls: 'text-[8px]',
    badgeCls: 'text-[7px]',
  },
  100: {
    railW: 86,
    colW: 136,
    colGap: 10,
    rowH: 54,
    rowGap: 5,
    branchGap: 8,
    titleCls: 'text-[8.5px]',
    badgeCls: 'text-[7.5px]',
  },
  125: {
    railW: 94,
    colW: 150,
    colGap: 12,
    rowH: 62,
    rowGap: 7,
    branchGap: 10,
    titleCls: 'text-[9px]',
    badgeCls: 'text-[8px]',
  },
};

export const getIsCompactTechTreeViewport = () =>
  typeof window !== 'undefined' &&
  (window.innerWidth <= 640 || window.innerHeight <= 560);

export function useCompactTechTreeViewport() {
  const [isCompact, setIsCompact] = useState(getIsCompactTechTreeViewport);

  useEffect(() => {
    const handleResize = () => setIsCompact(getIsCompactTechTreeViewport());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return isCompact;
}
