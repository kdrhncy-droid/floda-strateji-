import type { TechBranch, TechDefinition } from '../../types/game';
import type { TechTreeZoomMetrics } from './techTreeResponsiveLayout';

export const VISUAL_TECH_COLUMN_COUNT = 5;
const COLUMN_POSITIONS = [0, 1, 2.35, 3.35, 4.8] as const;

export interface TechNodeGeometry {
  tech: TechDefinition;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TechVisualStage {
  index: number;
  x: number;
  top: number;
  cardsTop: number;
  width: number;
  height: number;
  firstTier: number;
  lastTier: number;
}

export interface FiveColumnTechTreeLayout {
  nodeMap: Map<string, TechNodeGeometry>;
  stages: TechVisualStage[];
  totalCanvasW: number;
  totalCanvasH: number;
  rowGap: number;
  isCompact: boolean;
}

export function getVisualTechColumn(tier: number, totalTierCount: number): number {
  return Math.max(
    0,
    Math.min(
      VISUAL_TECH_COLUMN_COUNT - 1,
      Math.floor(((tier - 1) * VISUAL_TECH_COLUMN_COUNT) / Math.max(1, totalTierCount))
    )
  );
}

/** Groups all logical tiers into five spacious visual stages without removing any tech. */
export function buildFiveColumnTechTreeLayout(params: {
  techs: TechDefinition[];
  branchOrder: TechBranch[];
  totalTierCount: number;
  viewportWidth: number;
  viewportHeight: number;
  isCompact: boolean;
  metrics: TechTreeZoomMetrics;
}): FiveColumnTechTreeLayout {
  const {
    techs,
    branchOrder,
    totalTierCount,
    viewportWidth,
    viewportHeight,
    isCompact,
    metrics,
  } = params;
  const padX = isCompact ? 8 : 18;
  const padY = isCompact ? 8 : 14;
  const viewportCanvasW = Math.max(320, viewportWidth - padX * 2);
  const zoomScale = metrics.rowH / (isCompact ? 82 : 96);
  const columnGap = Math.max(6, Math.min(22, Math.round(viewportWidth * 0.014 * zoomScale)));
  const columnWidth = Math.max(
    84,
    Math.floor(((viewportCanvasW - padX * 2 - columnGap * 4.8) / 5.8) * zoomScale)
  );
  const rowGap = isCompact ? 4 : 7;
  const columnRows: TechDefinition[][][] = Array.from(
    { length: VISUAL_TECH_COLUMN_COUNT },
    () => []
  );
  const branchIndex = new Map(branchOrder.map((branch, index) => [branch, index]));
  const rowsByColumn = Array.from(
    { length: VISUAL_TECH_COLUMN_COUNT },
    () => new Map<string, TechDefinition[]>()
  );

  for (const tech of techs) {
    const columnIndex = getVisualTechColumn(tech.tier, totalTierCount);
    const key = `${tech.branch}|${tech.tier}`;
    const row = rowsByColumn[columnIndex].get(key) ?? [];
    row.push(tech);
    rowsByColumn[columnIndex].set(key, row);
  }

  rowsByColumn.forEach((rowMap, columnIndex) => {
    columnRows[columnIndex] = [...rowMap.values()].sort(
      (a, b) =>
        (branchIndex.get(a[0]?.branch) ?? 0) - (branchIndex.get(b[0]?.branch) ?? 0) ||
        (a[0]?.tier ?? 0) - (b[0]?.tier ?? 0)
    );
    columnRows[columnIndex].forEach((row) =>
      row.sort((a, b) => (a.subRow ?? 0) - (b.subRow ?? 0))
    );
  });

  const maxRows = Math.max(1, ...columnRows.map((rows) => rows.length));
  const totalCanvasH = Math.max(220, viewportHeight - (isCompact ? 116 : 132));
  const headerH = isCompact ? 15 : 20;
  const rowPitch = Math.max(
    isCompact ? 15 : 28,
    Math.floor((totalCanvasH - padY * 2 - headerH) / (maxRows + 1.3))
  );
  const cardHeight = Math.min(metrics.rowH, Math.max(12, rowPitch - rowGap));
  const stageOffset = Math.round(rowPitch * 1.3);
  const yOffsets = [0, 0, stageOffset, stageOffset, Math.round(rowPitch * 0.55)];
  const stageSlotWidth = columnWidth + columnGap;
  const totalCanvasW = Math.max(
    viewportCanvasW,
    Math.ceil(padX + COLUMN_POSITIONS[COLUMN_POSITIONS.length - 1] * stageSlotWidth + columnWidth + padX)
  );
  const nodeMap = new Map<string, TechNodeGeometry>();

  columnRows.forEach((rows, columnIndex) => {
    const x = padX + COLUMN_POSITIONS[columnIndex] * stageSlotWidth;
    rows.forEach((row, rowIndex) => {
      const y = padY + headerH + yOffsets[columnIndex] + rowIndex * rowPitch;
      const innerGap = isCompact ? 3 : 5;
      const pairWidth = row.length > 1 ? (columnWidth - innerGap) / 2 : columnWidth;
      row.forEach((tech, pairIndex) => {
        nodeMap.set(tech.id, {
          tech,
          x: row.length > 1 ? x + pairIndex * (pairWidth + innerGap) : x,
          y,
          w: pairWidth,
          h: cardHeight,
        });
      });
    });
  });

  const stages = columnRows.map((rows, index) => {
    const tiers = rows.flatMap((row) => row.map((tech) => tech.tier));
    return {
      index,
      x: padX + COLUMN_POSITIONS[index] * stageSlotWidth,
      top: padY + yOffsets[index],
      cardsTop: padY + headerH + yOffsets[index],
      width: columnWidth,
      height: rows.length * rowPitch,
      firstTier: tiers.length ? Math.min(...tiers) : 0,
      lastTier: tiers.length ? Math.max(...tiers) : 0,
    };
  });

  return { nodeMap, stages, totalCanvasW, totalCanvasH, rowGap, isCompact };
}
