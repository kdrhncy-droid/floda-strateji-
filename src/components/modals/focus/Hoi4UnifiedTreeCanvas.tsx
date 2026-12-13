import React from "react";
import {
  FOCUS_BRANCH_META,
  type NationalFocusBranch,
  type NationalFocusDef,
} from "../../../data/nationalFocusCatalog";
import {
  canStartNationalFocus,
  formatFocusRewardDetails,
} from "../../../engine/nationalFocusEngine";
import type { GameModeId, Nation } from "../../../types/game";
import { Hoi4FocusMedallionNode } from "./Hoi4FocusMedallionNode";

export interface Hoi4UnifiedTreeCanvasProps {
  nodes: NationalFocusDef[];
  availableBranches: NationalFocusBranch[];
  highlightedBranch: "ALL" | NationalFocusBranch;
  playerNation: Nation;
  gameMode: GameModeId;
  selectedFocusId: string;
  compact: boolean;
  onSelectNode: (node: NationalFocusDef) => void;
}

interface PositionedNode {
  def: NationalFocusDef;
  cx: number;
  topY: number;
  bottomY: number;
  medallionMidY: number;
}

interface EdgeDraw {
  key: string;
  pathD: string;
  stroke: string;
  dashed: boolean;
  isCrossBranch: boolean;
  isActivePath: boolean;
  touchesHighlighted: boolean;
}

export const Hoi4UnifiedTreeCanvas: React.FC<Hoi4UnifiedTreeCanvasProps> = ({
  nodes,
  availableBranches,
  highlightedBranch,
  playerNation,
  gameMode,
  selectedFocusId,
  compact,
  onSelectNode,
}) => {
  const completedIds = playerNation.completedFocusIds ?? [];
  const activeFocus = playerNation.activeNationalFocus ?? null;

  const hasHistorical = nodes.some((n) => n.branch === "HISTORICAL");
  const baseMinCol = hasHistorical ? 1 : 3;
  const minCol = nodes.reduce((m, n) => Math.min(m, n.gridCol), baseMinCol);
  const maxCol = nodes.reduce((m, n) => Math.max(m, n.gridCol), 12);
  const maxRow = nodes.reduce((m, n) => Math.max(m, n.gridRow), 5);

  const colStep = compact ? 128 : 158;
  const rowStep = compact ? 132 : 152;
  const nodeWidth = compact ? 116 : 140;
  const nodeHeight = compact ? 80 : 96;
  const topOffset = compact ? 50 : 54;
  const padX = compact ? 74 : 92;

  const totalWidth = Math.round(padX * 2 + (maxCol - minCol) * colStep);
  const totalHeight = Math.round(topOffset + (maxRow - 1) * rowStep + nodeHeight + 28);

  const isExcludedNode = (node: NationalFocusDef): boolean => {
    if (!node.mutuallyExclusiveGroup) return false;
    return nodes.some(
      (other) =>
        other.id !== node.id &&
        other.mutuallyExclusiveGroup === node.mutuallyExclusiveGroup &&
        completedIds.includes(other.id)
    );
  };

  const posById = new Map<string, PositionedNode>();
  for (const def of nodes) {
    const cx = Math.round(padX + (def.gridCol - minCol) * colStep);
    const topY = Math.round(topOffset + (def.gridRow - 1) * rowStep);
    const bottomY = topY + nodeHeight;
    const medallionMidY = topY + (compact ? 22 : 28);
    posById.set(def.id, { def, cx, topY, bottomY, medallionMidY });
  }

  // Top lane titles without vertical divider walls
  const branchGuides = availableBranches.map((branch) => {
    const branchNodes = nodes.filter(
      (n) => n.branch === branch && (!n.crossBranchSources || n.crossBranchSources.length <= 1)
    );
    const cols = branchNodes.map((n) => posById.get(n.id)?.cx ?? 0).filter((x) => x > 0);
    const minX = cols.length > 0 ? Math.min(...cols) - nodeWidth / 2 : 0;
    const maxX = cols.length > 0 ? Math.max(...cols) + nodeWidth / 2 : 0;
    const centerX = cols.length > 0 ? (minX + maxX) / 2 : 0;
    const allInBranch = nodes.filter((n) => n.branch === branch);
    const done = allInBranch.filter((n) => completedIds.includes(n.id)).length;
    return {
      branch,
      centerX,
      width: Math.max(nodeWidth, maxX - minX),
      done,
      total: allInBranch.length,
    };
  });

  // Build orthogonal SVG edge segments across the entire interconnected tree
  const edges: EdgeDraw[] = [];
  let trackCounter = 0;

  for (const child of nodes) {
    const cPos = posById.get(child.id);
    if (!cPos) continue;

    const groups: string[][] =
      child.prerequisiteGroups && child.prerequisiteGroups.length > 0
        ? child.prerequisiteGroups
        : child.prerequisites.length > 0
        ? [child.prerequisites]
        : [];

    for (const group of groups) {
      const isOrEdge =
        group.length > 1 ||
        Boolean(child.anyPrerequisite) ||
        Boolean(child.prerequisiteGroups && child.prerequisiteGroups.length > 0);

      for (const pid of group) {
        const pPos = posById.get(pid);
        if (!pPos) continue;

        const parentDone = completedIds.includes(pid);
        const childDone = completedIds.includes(child.id);
        const childRunning = activeFocus?.focusId === child.id;
        const parentExcluded = isExcludedNode(pPos.def);
        const childExcluded = isExcludedNode(child);
        const isCrossBranch =
          pPos.def.branch !== child.branch || Boolean(child.crossBranchSources?.length);

        let stroke = isCrossBranch ? "#8f7141" : "#64748b";
        let isActivePath = false;
        if (parentExcluded || childExcluded) {
          stroke = "#3a2f24";
        } else if (childRunning && parentDone) {
          stroke = "#f6d992";
          isActivePath = true;
        } else if (parentDone && childDone) {
          stroke = isCrossBranch ? "#f0c975" : "#34d399";
          isActivePath = true;
        } else if (parentDone) {
          stroke = isCrossBranch ? "#eab308" : "#34d399";
          isActivePath = true;
        }

        const x1 = pPos.cx;
        const y1 = pPos.bottomY;
        const x2 = cPos.cx;
        const y2 = cPos.topY;
        const rowSpan = child.gridRow - pPos.def.gridRow;

        const laneOffset = ((trackCounter++ % 4) - 1.5) * 4;
        let pathD: string;

        if (Math.abs(x1 - x2) <= 2 && rowSpan === 1) {
          pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
        } else if (rowSpan <= 1) {
          const midY = Math.round((y1 + y2) / 2 + (isCrossBranch ? laneOffset : 0));
          pathD = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
        } else {
          const entryY = Math.round(y2 - 22 + laneOffset);
          pathD = `M ${x1} ${y1} L ${x1} ${entryY} L ${x2} ${entryY} L ${x2} ${y2}`;
        }

        const touchesHighlighted =
          highlightedBranch === "ALL" ||
          pPos.def.branch === highlightedBranch ||
          child.branch === highlightedBranch ||
          Boolean(child.crossBranchSources?.includes(highlightedBranch));

        edges.push({
          key: `${pid}__${child.id}`,
          pathD,
          stroke,
          dashed: isOrEdge,
          isCrossBranch,
          isActivePath,
          touchesHighlighted,
        });
      }
    }
  }

  // Group mutually exclusive sibling pairs for HOI4 `><` bracket pills
  const exclusivePairs: {
    groupKey: string;
    left: PositionedNode;
    right: PositionedNode;
    chosen: boolean;
  }[] = [];
  const seenGroups = new Set<string>();
  for (const node of nodes) {
    if (!node.mutuallyExclusiveGroup || seenGroups.has(node.mutuallyExclusiveGroup)) {
      continue;
    }
    const siblings = nodes
      .filter((n) => n.mutuallyExclusiveGroup === node.mutuallyExclusiveGroup)
      .map((n) => posById.get(n.id))
      .filter((x): x is PositionedNode => Boolean(x))
      .sort((a, b) => a.cx - b.cx);
    if (siblings.length >= 2) {
      seenGroups.add(node.mutuallyExclusiveGroup);
      const anyChosen = siblings.some((s) => completedIds.includes(s.def.id));
      for (let i = 0; i < siblings.length - 1; i++) {
        exclusivePairs.push({
          groupKey: `${node.mutuallyExclusiveGroup}_${i}`,
          left: siblings[i],
          right: siblings[i + 1],
          chosen: anyChosen,
        });
      }
    }
  }

  const formatShortOutcome = (item: { label: string; value: string } | undefined) => {
    if (!item) return undefined;
    if (item.value.includes("Altın")) return item.value;
    const firstWord = item.label.split(" ")[0];
    return `${item.value} ${firstWord}`;
  };

  return (
    <div
      data-testid="hoi4-unified-graph"
      className="relative mx-auto rounded-2xl border border-[#caa15a]/25 bg-[#120e0a]"
      style={{
        width: `${totalWidth}px`,
        height: `${totalHeight}px`,
      }}
    >
      {/* Top Lane Guide Titles (completely open canvas with zero walls) */}
      {branchGuides.map((g) => {
        const meta = FOCUS_BRANCH_META[g.branch];
        const dimmed = highlightedBranch !== "ALL" && highlightedBranch !== g.branch;
        return (
          <div
            key={g.branch}
            data-testid={`branch-guide-${g.branch.toLowerCase()}`}
            className={`absolute top-2 text-center pointer-events-none ${
              dimmed ? "opacity-30" : "opacity-100"
            }`}
            style={{
              left: `${Math.round(g.centerX - g.width / 2)}px`,
              width: `${g.width}px`,
            }}
          >
            <div className={`text-[10.5px] sm:text-xs font-display font-bold truncate ${meta.accentText}`}>
              {meta.label}
            </div>
            <div className="text-[9px] font-mono-num tabular-nums text-[#9c8e74]">
              {g.done}/{g.total} tamam
            </div>
          </div>
        );
      })}

      {/* Single Unified SVG Connector & Convergence Layer */}
      <svg
        width={totalWidth}
        height={totalHeight}
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-0"
      >
        {edges
          .slice()
          .sort((a, b) => Number(a.isActivePath) - Number(b.isActivePath))
          .map((edge) => (
            <path
              key={edge.key}
              d={edge.pathD}
              fill="none"
              stroke={edge.stroke}
              strokeWidth={edge.isCrossBranch ? 2.2 : 2}
              strokeDasharray={edge.dashed ? "5 4" : undefined}
              strokeLinejoin="round"
              opacity={edge.touchesHighlighted ? (edge.isActivePath ? 0.95 : 0.78) : 0.22}
            />
          ))}

        {exclusivePairs.map((pair) => {
          const y = Math.round((pair.left.medallionMidY + pair.right.medallionMidY) / 2);
          return (
            <line
              key={`excl_bar_${pair.groupKey}`}
              x1={pair.left.cx + 22}
              y1={y}
              x2={pair.right.cx - 22}
              y2={y}
              stroke={pair.chosen ? "#34d399" : "#e11d48"}
              strokeWidth={2}
              strokeDasharray="3 3"
              opacity={0.75}
            />
          );
        })}
      </svg>

      {/* `><` Mutually Exclusive Pills Centered Between Pairs */}
      {exclusivePairs.map((pair) => {
        const midX = Math.round((pair.left.cx + pair.right.cx) / 2);
        const midY = Math.round((pair.left.medallionMidY + pair.right.medallionMidY) / 2);
        return (
          <div
            key={`excl_pill_${pair.groupKey}`}
            title="Yalnızca Biri: Bir yolu seçmek aynı sıradaki diğer yolu kalıcı olarak kilitler"
            className={`absolute z-20 w-6 h-5 flex items-center justify-center rounded border text-[9px] font-mono-num font-extrabold tracking-tight select-none pointer-events-none ${
              pair.chosen
                ? "bg-[#1a1510] border-emerald-500/55 text-emerald-300"
                : "bg-[#261414] border-rose-500/70 text-rose-300"
            }`}
            style={{ left: `${midX - 12}px`, top: `${midY - 10}px` }}
          >
            &gt;&lt;
          </div>
        );
      })}

      {/* Positioned Medallion Nodes */}
      {nodes.map((node) => {
        const pos = posById.get(node.id);
        if (!pos) return null;

        const isCompleted = completedIds.includes(node.id);
        const isRunning = activeFocus?.focusId === node.id;
        const isSelected = selectedFocusId === node.id;
        const isExcluded = isExcludedNode(node);
        const check = canStartNationalFocus(playerNation, node.id, gameMode);
        const preview = formatFocusRewardDetails(node, gameMode);
        const firstGain = preview.instantItems[0] ?? preview.passiveItems[0];
        const firstCost = preview.costItems[0];
        const runPct =
          isRunning && activeFocus && activeFocus.durationDays > 0
            ? Math.min(100, Math.round((activeFocus.progressDays / activeFocus.durationDays) * 100))
            : 0;

        const branchMatches =
          highlightedBranch === "ALL" ||
          node.branch === highlightedBranch ||
          Boolean(node.crossBranchSources?.includes(highlightedBranch));

        return (
          <div
            key={node.id}
            className={`absolute z-10 ${
              branchMatches || isSelected ? "opacity-100" : "opacity-35"
            }`}
            style={{
              left: `${Math.round(pos.cx - nodeWidth / 2)}px`,
              top: `${pos.topY}px`,
            }}
          >
            <Hoi4FocusMedallionNode
              node={node}
              isCompleted={isCompleted}
              isRunning={isRunning}
              isSelected={isSelected}
              isAvailable={check.ok}
              isExcluded={isExcluded}
              runPct={runPct}
              progressDays={activeFocus?.progressDays ?? 0}
              durationDays={node.durationDays}
              topOutcomeText={formatShortOutcome(firstGain)}
              topRiskText={
                node.riskWarning
                  ? `%${node.riskWarning.chancePct} Risk`
                  : firstCost
                  ? formatShortOutcome(firstCost)
                  : undefined
              }
              compact={compact}
              onSelect={onSelectNode}
            />
          </div>
        );
      })}
    </div>
  );
};
