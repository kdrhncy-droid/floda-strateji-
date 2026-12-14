import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Route,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  GameModeId,
  Nation,
  TechDefinition,
} from '../../types/game';
import { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { getTechTreeForMode } from '../../data/world2026Data';
import {
  computeTechPrerequisiteChain,
  computeTechResearchCost,
  estimateResearchCompletion,
  estimateTechRouteSummary,
  getTechPrerequisiteIds,
  areTechPrerequisitesMet,
} from '../../engine/researchAndAdvantagesEngine';
import { getTechCardArtwork } from '../drawers/techCardArtworkCatalog';
import {
  BRANCH_CONFIGS,
  BRANCH_EMBLEM_MAP,
  ERA_COLUMNS_1440,
  ERA_COLUMNS_1876,
  ERA_COLUMNS_1934,
  ERA_COLUMNS_2026,
  formatShortTechBadge,
} from '../drawers/government/techTreeConfig';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { TechUnlockPreviewPanel } from './TechUnlockPreviewPanel';
import { getTechNodeUnlockChips } from './techTreeUnlockChips';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { sound } from '../../utils/soundEngine';
import { StrategicRecommendationStrip } from '../common/StrategicRecommendationStrip';
import { chooseRecommendedTech } from '../../engine/strategicRecommendationEngine';
import { TechTreeBranchRail, TechTreeStatusLegend } from './TechTreeTreeChrome';

export interface FullScreenTechTreeModalProps {
  isOpen: boolean;
  playerNation: Nation | undefined;
  playerEconomy: NationEconomyBreakdown;
  gameMode: GameModeId;
  tick: number;
  onClose: () => void;
  onStartResearch: (techId: string) => void;
  onStartResearchRoute: (techId: string) => void;
  onClearResearchQueue: () => void;
  onCancelResearch: () => void;
  onToggleAutoResearch: () => void;
  onUpdateBudget: (key: keyof Nation['budget'], value: number) => void;
  onOpenAdvantages: () => void;
}

type ModalZoomLevel = 75 | 100 | 125;

const MODAL_ZOOM_METRICS: Record<
  ModalZoomLevel,
  {
    railW: number;
    colW: number;
    colGap: number;
    rowH: number;
    rowGap: number;
    branchGap: number;
    titleCls: string;
    badgeCls: string;
  }
> = {
  75: {
    railW: 108,
    colW: 160,
    colGap: 18,
    rowH: 78,
    rowGap: 10,
    branchGap: 16,
    titleCls: 'text-[10px]',
    badgeCls: 'text-[8.5px]',
  },
  100: {
    railW: 122,
    colW: 190,
    colGap: 24,
    rowH: 94,
    rowGap: 12,
    branchGap: 20,
    titleCls: 'text-[11px]',
    badgeCls: 'text-[9.5px]',
  },
  125: {
    railW: 138,
    colW: 222,
    colGap: 30,
    rowH: 112,
    rowGap: 14,
    branchGap: 24,
    titleCls: 'text-xs',
    badgeCls: 'text-[10px]',
  },
};

interface NodeGeometry {
  tech: TechDefinition;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FullScreenTechTreeModal: React.FC<FullScreenTechTreeModalProps> = ({
  isOpen,
  playerNation,
  playerEconomy,
  gameMode,
  tick,
  onClose,
  onStartResearch,
  onStartResearchRoute,
  onClearResearchQueue,
  onCancelResearch,
  onToggleAutoResearch,
  onOpenAdvantages,
}) => {
  const dialogRef = useAccessibleDialog(isOpen, onClose);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{
    active: boolean;
    dragging: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({
    active: false,
    dragging: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });
  const suppressClickRef = useRef(false);

  const [zoomLevel, setZoomLevel] = useState<ModalZoomLevel>(100);
  const [selectedTechId, setSelectedTechId] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(true);
  const [brokenArtworkIds, setBrokenArtworkIds] = useState<
    Record<string, boolean>
  >({});

  const activeTechTree = useMemo(
    () => getTechTreeForMode(gameMode),
    [gameMode]
  );

  const eraColumns =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
      ? ERA_COLUMNS_1440
      : gameMode === 'SICK_MAN_1876'
      ? ERA_COLUMNS_1876
      : gameMode === 'WW2_1934'
      ? ERA_COLUMNS_1934
      : ERA_COLUMNS_2026;

  const unlockedTechs = playerNation?.unlockedTechs ?? [];
  const activeProj = playerNation?.activeResearch ?? null;
  const activeTech = activeProj
    ? activeTechTree.find((t) => t.id === activeProj.techId) ?? null
    : null;

  const researchQueueIds = useMemo(
    () =>
      (playerNation?.researchQueue ?? []).filter(
        (id) => !unlockedTechs.includes(id) && id !== activeProj?.techId
      ),
    [playerNation?.researchQueue, unlockedTechs, activeProj?.techId]
  );

  const queuePositionById = useMemo(() => {
    const map = new Map<string, number>();
    let idx = 1;
    if (activeProj) {
      map.set(activeProj.techId, 1);
      idx = 2;
    }
    for (const qId of researchQueueIds) {
      if (!map.has(qId)) {
        map.set(qId, idx++);
      }
    }
    return map;
  }, [activeProj, researchQueueIds]);

  const dailyResearchRate = Math.max(0.25, playerEconomy.dailyResearch);
  const monthlyCap =
    playerEconomy.maxMonthlyResearchCap ??
    Math.max(dailyResearchRate * 30, 120);
  const effectiveMonthly =
    playerEconomy.effectiveMonthlyResearch ??
    Math.min(dailyResearchRate * 30, monthlyCap);
  const unspentAdvPoints = Math.max(
    0,
    Math.floor(playerNation?.techAdvantagePoints ?? 0)
  );
  const isAutoResearchOn = playerNation?.autoResearch === true;

  const recommendedTech = chooseRecommendedTech(activeTechTree, unlockedTechs, playerEconomy);

  const inspectedTech: TechDefinition | null = useMemo(() => {
    if (selectedTechId) {
      const found = activeTechTree.find((t) => t.id === selectedTechId);
      if (found) return found;
    }
    if (activeTech) return activeTech;
    const firstAvailable = activeTechTree.find(
      (t) =>
        !unlockedTechs.includes(t.id) &&
        areTechPrerequisitesMet(t, unlockedTechs)
    );
    return firstAvailable ?? activeTechTree[0] ?? null;
  }, [selectedTechId, activeTech, activeTechTree, unlockedTechs]);

  const previewChain = useMemo(() => {
    if (!inspectedTech) return [];
    if (unlockedTechs.includes(inspectedTech.id)) return [];
    return computeTechPrerequisiteChain(
      inspectedTech.id,
      activeTechTree,
      unlockedTechs
    );
  }, [inspectedTech, activeTechTree, unlockedTechs]);

  const previewChainStepMap = useMemo(() => {
    const map = new Map<string, number>();
    previewChain.forEach((t, idx) => {
      map.set(t.id, idx + 1);
    });
    return map;
  }, [previewChain]);

  const previewRouteSummary = useMemo(
    () =>
      estimateTechRouteSummary({
        chain: previewChain,
        activeResearch: activeProj,
        researchProgressByTech: playerNation?.researchProgressByTech,
        tick,
        gameMode,
        effectiveMonthlyResearch: effectiveMonthly,
      }),
    [
      previewChain,
      activeProj,
      playerNation?.researchProgressByTech,
      tick,
      gameMode,
      effectiveMonthly,
    ]
  );

  const activeQueueChain = useMemo(() => {
    const byId = new Map(activeTechTree.map((t) => [t.id, t]));
    const items: TechDefinition[] = [];
    if (activeTech) items.push(activeTech);
    for (const id of researchQueueIds) {
      const def = byId.get(id);
      if (def) items.push(def);
    }
    return items;
  }, [activeTechTree, activeTech, researchQueueIds]);

  const activeQueueSummary = useMemo(
    () =>
      estimateTechRouteSummary({
        chain: activeQueueChain,
        activeResearch: activeProj,
        researchProgressByTech: playerNation?.researchProgressByTech,
        tick,
        gameMode,
        effectiveMonthlyResearch: effectiveMonthly,
      }),
    [
      activeQueueChain,
      activeProj,
      playerNation?.researchProgressByTech,
      tick,
      gameMode,
      effectiveMonthly,
    ]
  );

  // Deterministic Pixel Grid Geometry for Nodes & SVG Bezier Dependency Curves
  const visibleBranches = BRANCH_CONFIGS;

  const metrics = MODAL_ZOOM_METRICS[zoomLevel];
  const padX = 12;
  const padY = 6;
  const headerH = 38;
  const headerGap = 6;
  const treeStartX = padX + metrics.railW + 16;
  const totalCanvasW =
    treeStartX +
    eraColumns.length * metrics.colW +
    Math.max(0, eraColumns.length - 1) * metrics.colGap +
    padX * 2;

  const layoutData = useMemo(() => {
    const nodeMap = new Map<string, NodeGeometry>();
    const branchLayouts: Array<{
      branch: (typeof BRANCH_CONFIGS)[number];
      y: number;
      h: number;
      tracks: Array<{ subRow: 0 | 1; y: number }>;
    }> = [];

    let cursorY = padY + headerH + headerGap;
    for (const branch of visibleBranches) {
      const branchTop = cursorY;
      const track0Y = branchTop + 10;
      const track1Y = track0Y + metrics.rowH + metrics.rowGap;
      const branchHeight = 10 + metrics.rowH * 2 + metrics.rowGap + 10;

      branchLayouts.push({
        branch,
        y: branchTop,
        h: branchHeight,
        tracks: [
          { subRow: 0, y: track0Y },
          { subRow: 1, y: track1Y },
        ],
      });

      const branchTechs = activeTechTree.filter((t) => t.branch === branch.id);
      for (const tech of branchTechs) {
        const colIdx = Math.max(0, Math.min(eraColumns.length - 1, tech.tier - 1));
        const x = treeStartX + colIdx * (metrics.colW + metrics.colGap);
        const y = (tech.subRow ?? 0) === 1 ? track1Y : track0Y;
        nodeMap.set(tech.id, {
          tech,
          x,
          y,
          w: metrics.colW,
          h: metrics.rowH,
        });
      }

      cursorY += branchHeight + metrics.branchGap;
    }

    const totalCanvasH = Math.max(360, cursorY - metrics.branchGap + padY);

    // Build SVG connector curves for visible nodes
    const connectors: Array<{
      id: string;
      from: NodeGeometry;
      to: NodeGeometry;
      pathD: string;
      status: 'PREVIEW' | 'QUEUED' | 'UNLOCKED' | 'AVAILABLE' | 'LOCKED';
    }> = [];

    const unlockedSet = new Set(unlockedTechs);
    const activeSet = new Set<string>(
      activeQueueChain.map((t) => t.id)
    );
    const previewSet = new Set<string>(previewChain.map((t) => t.id));

    for (const geo of nodeMap.values()) {
      const prereqIds = getTechPrerequisiteIds(geo.tech);
      for (const prereqId of prereqIds) {
        const fromGeo = nodeMap.get(prereqId);
        if (!fromGeo) continue;

        const x1 = fromGeo.x + fromGeo.w;
        const y1 = fromGeo.y + fromGeo.h / 2;
        const x2 = geo.x - 6;
        const y2 = geo.y + geo.h / 2;
        const dx = Math.max(24, x2 - x1);
        const cx1 = x1 + dx * 0.48;
        const cx2 = x2 - dx * 0.48;
        const pathD = `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;

        let status: 'PREVIEW' | 'QUEUED' | 'UNLOCKED' | 'AVAILABLE' | 'LOCKED' = 'LOCKED';
        const allPrereqsMet = areTechPrerequisitesMet(geo.tech, unlockedTechs);
        if (previewChain.length > 1 && previewSet.has(geo.tech.id) && (previewSet.has(fromGeo.tech.id) || unlockedSet.has(fromGeo.tech.id))) {
          status = 'PREVIEW';
        } else if (activeSet.has(geo.tech.id) && (activeSet.has(fromGeo.tech.id) || unlockedSet.has(fromGeo.tech.id))) {
          status = 'QUEUED';
        } else if (unlockedSet.has(geo.tech.id) && unlockedSet.has(fromGeo.tech.id)) {
          status = 'UNLOCKED';
        } else if (allPrereqsMet && unlockedSet.has(fromGeo.tech.id)) {
          status = 'AVAILABLE';
        }

        connectors.push({
          id: `${fromGeo.tech.id}__${geo.tech.id}`,
          from: fromGeo,
          to: geo,
          pathD,
          status,
        });
      }
    }

    return {
      nodeMap,
      branchLayouts,
      totalCanvasH,
      connectors,
    };
  }, [
    visibleBranches,
    activeTechTree,
    eraColumns.length,
    treeStartX,
    metrics,
    unlockedTechs,
    activeQueueChain,
    previewChain,
  ]);

  const scrollToTier = (tier: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const colIdx = Math.max(0, Math.min(eraColumns.length - 1, tier - 1));
    if (colIdx >= eraColumns.length - 1) {
      el.scrollTo({ left: Math.max(0, el.scrollWidth - el.clientWidth), behavior: 'smooth' });
      return;
    }
    const targetX = Math.max(
      0,
      treeStartX + colIdx * (metrics.colW + metrics.colGap) - metrics.railW - 28
    );
    el.scrollTo({ left: targetX, behavior: 'smooth' });
  };

  // Scroll near active tech when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const targetTier = activeTech?.tier ?? inspectedTech?.tier ?? 1;
    const timer = window.setTimeout(() => {
      if (!scrollRef.current) return;
      if (targetTier <= 2) {
        scrollRef.current.scrollLeft = 0;
      } else {
        scrollToTier(Math.max(1, targetTier - 1));
      }
    }, 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen || !playerNation) return null;

  const markBroken = (id: string) =>
    setBrokenArtworkIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));

  const inspectedMeta = (() => {
    if (!inspectedTech) return null;
    const isUnlocked = unlockedTechs.includes(inspectedTech.id);
    const isActive = activeProj?.techId === inspectedTech.id;
    const prereqMet =
      areTechPrerequisitesMet(inspectedTech, unlockedTechs);
    const aot = computeTechResearchCost({
      tech: inspectedTech,
      tick,
      gameMode,
      unlockedTechs,
      techTree: activeTechTree,
    });
    const savedProg = Math.max(
      0,
      Number(playerNation.researchProgressByTech?.[inspectedTech.id] ?? 0)
    );
    const currProg = isActive ? activeProj?.progress ?? 0 : savedProg;
    const totalCost = isActive
      ? activeProj?.totalCost ?? aot.effectiveCost
      : aot.effectiveCost;
    const pct = isUnlocked
      ? 100
      : Math.min(100, Math.round((currProg / Math.max(1, totalCost)) * 100));
    const est = estimateResearchCompletion(
      Math.max(0, totalCost - currProg),
      effectiveMonthly
    );
    const branchCfg =
      BRANCH_CONFIGS.find((b) => b.id === inspectedTech.branch) ??
      BRANCH_CONFIGS[0];
    const prereqDefs = getTechPrerequisiteIds(inspectedTech)
      .map((id) => activeTechTree.find((t) => t.id === id))
      .filter((tech): tech is TechDefinition => Boolean(tech));
    return {
      isUnlocked,
      isActive,
      prereqMet,
      aot,
      savedProg,
      currProg,
      totalCost,
      pct,
      est,
      branchCfg,
      prereqDefs,
      inQueuePos: queuePositionById.get(inspectedTech.id) ?? null,
    };
  })();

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

  return (
    <div
      data-testid="fullscreen-tech-tree-modal"
      data-tech-tree-skin="campaign-map"
      className="fixed inset-0 z-[65] h-[100dvh] min-h-0 bg-black/40 text-[#f3ead7] flex flex-col overflow-hidden"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fullscreen-tech-tree-title"
        tabIndex={-1}
        className="flex flex-col w-full h-full overflow-hidden focus:outline-none"
      >
        {/* Compact Single-Row Top HUD */}
        <header className="shrink-0 bg-[#14100c]/92 border-b border-[#caa15a]/35 px-3 sm:px-4 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-[max(0.375rem,env(safe-area-inset-top,0px))] py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AoH3PaintedEmblem id="tech" size="sm" className="shrink-0" />
              <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span
                  data-testid="fullscreen-tech-country"
                  title={playerNation.name}
                  className="max-w-[28vw] truncate rounded border border-[#caa15a]/35 bg-[#0d0b08]/75 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#e0b86e]"
                >
                  {playerNation.name}
                </span>
                <h2
                  id="fullscreen-tech-tree-title"
                  className="font-display text-xs sm:text-sm font-extrabold text-[#f7efe0] leading-tight truncate"
                >
                  Teknoloji Ağacı
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#d8cbb5] font-mono-num">
                  <span>
                    Aylık Bilim{' '}
                    <strong className="text-emerald-400">
                      +{effectiveMonthly.toFixed(1)}
                    </strong>
                    <span className="text-[#c7b9a1]"> / Sınır {monthlyCap.toFixed(0)}</span>
                  </span>
                  <span className="text-[#caa15a]/40">·</span>
                  <span>
                    Açık{' '}
                    <strong className="text-[#e0b86e]">
                      {unlockedTechs.length}/{activeTechTree.length}
                    </strong>
                  </span>
                  {researchQueueIds.length > 0 && (
                    <>
                      <span className="text-[#caa15a]/40">·</span>
                      <span className="text-emerald-300 font-bold">
                        Rota: {activeQueueChain.length} Adım (~
                        {activeQueueSummary.estMonths.toFixed(1)} Ay)
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right Utility Controls: Auto + Advantages + Zoom + Close */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="fullscreen-auto-research-btn"
                aria-pressed={isAutoResearchOn}
                onClick={onToggleAutoResearch}
                className={`min-h-[44px] min-w-[44px] px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                  isAutoResearchOn
                    ? 'bg-[#251d14] border-[#e0b86e]/65 text-[#e0b86e]'
                    : 'bg-[#1a150f] border-[#caa15a]/30 text-[#c5b79e] hover:text-white'
                }`}
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>Oto: {isAutoResearchOn ? 'Açık' : 'Kapalı'}</span>
              </button>

              <button
                type="button"
                data-testid="fullscreen-open-advantages-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenAdvantages();
                }}
                className={`min-h-[44px] min-w-[44px] px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                  unspentAdvPoints > 0
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow'
                    : 'bg-[#1a150f] border-[#caa15a]/35 text-[#e0b86e] hover:bg-[#241d15]'
                }`}
              >
                <AoH3PaintedEmblem id="legacy" size="2xs" />
                <span>Avantajlar</span>
                {unspentAdvPoints > 0 && (
                  <span className="px-1 py-0.5 rounded bg-[#14100c] text-[#e0b86e] font-mono-num text-[9.5px] font-extrabold leading-none">
                    +{unspentAdvPoints}
                  </span>
                )}
              </button>

              <div
                className="flex items-center gap-0.5 bg-[#0e0b08] p-0.5 rounded-md border border-[#caa15a]/25"
                aria-label="Ağaç yakınlaştırma"
              >
                <ZoomIn className="w-3 h-3 text-[#caa15a] mx-0.5 shrink-0" />
                {([75, 100, 125] as ModalZoomLevel[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomLevel(z)}
                    className={`min-h-[44px] min-w-[40px] px-1.5 rounded text-[9.5px] font-mono-num font-bold cursor-pointer transition-colors ${
                      zoomLevel === z
                        ? 'bg-[#caa15a] text-[#14100c]'
                        : 'text-[#b8a990] hover:text-white'
                    }`}
                  >
                    %{z}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="fullscreen-tech-tree-close"
                aria-label="Teknoloji ağacını kapat"
                onClick={() => {
                  sound.playClick();
                  onClose();
                }}
                className="min-h-[44px] min-w-[44px] px-2 py-1 rounded-md bg-[#1d1610] hover:bg-[#2a2016] border border-[#caa15a]/45 text-[10.5px] font-bold text-[#f3ead7] flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Kapat</span>
              </button>
            </div>
          </div>
        </header>

        {recommendedTech && <StrategicRecommendationStrip testId="tech-recommended-action" title={`Devletine öneri: ${recommendedTech.shortTitle ?? recommendedTech.name}`} reason={recommendedTech.effectLabel} onClick={() => { sound.playClick(); setSelectedTechId(recommendedTech.id); setIsInspectorOpen(true); }} />}

        <TechTreeStatusLegend />

        {/* Main scrollable tree: eras stay visible vertically and branch labels stay visible horizontally. */}
        <div
          ref={scrollRef}
          data-testid="fullscreen-tech-tree-canvas"
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasMouseUp}
          data-tech-tree-canvas-skin="campaign-map"
          className="relative flex-1 min-h-0 overflow-auto bg-[#0b0907]/35 select-none cursor-grab active:cursor-grabbing"
          style={{
            backgroundImage:
              'linear-gradient(rgba(9, 14, 20, 0.18), rgba(10, 8, 6, 0.34)), radial-gradient(circle at 20% 20%, rgba(202, 161, 90, 0.10), transparent 55%), radial-gradient(circle at 80% 70%, rgba(75, 112, 125, 0.12), transparent 55%), repeating-linear-gradient(0deg, rgba(224, 184, 110, 0.025) 0px, rgba(224, 184, 110, 0.025) 1px, transparent 1px, transparent 40px)',
          }}
        >
          <div
            className="relative"
            style={{
              width: `${totalCanvasW}px`,
              height: `${layoutData.totalCanvasH}px`,
            }}
          >
            {/* Sticky Top Era Column Headers (Çağ I -> Çağ XII) */}
            <div
              className="sticky top-0 z-40 relative bg-[#0b0907]/80 backdrop-blur-sm"
              style={{
                width: `${totalCanvasW}px`,
                height: `${padY + headerH + 4}px`,
              }}
            >
              <div
                className="absolute rounded-md bg-[#16120d]/88 border border-[#caa15a]/30 px-2 flex items-center justify-between"
                style={{
                  left: `${padX}px`,
                  top: `${padY}px`,
                  width: `${metrics.railW}px`,
                  height: `${headerH}px`,
                }}
              >
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#c5b79e]">
                  Dal · Hat
                </span>
                <span className="font-mono-num text-[9.5px] text-[#caa15a]">
                  {activeTechTree.length}
                </span>
              </div>

              {eraColumns.map((col, idx) => {
                const colX = treeStartX + idx * (metrics.colW + metrics.colGap);
                return (
                  <button
                    key={col.tier}
                    type="button"
                    data-testid={`fullscreen-era-col-${col.tier}`}
                    onClick={() => scrollToTier(col.tier)}
                    title={`${col.title} · ${col.subtitle}`}
                    className="absolute rounded-md bg-[#17120d]/88 hover:bg-[#221a12]/95 border border-[#caa15a]/35 px-2 flex items-center justify-between gap-1.5 text-left cursor-pointer transition-colors"
                    style={{
                      left: `${colX}px`,
                      top: `${padY}px`,
                      width: `${metrics.colW}px`,
                      height: `${headerH}px`,
                    }}
                  >
                    <div className="min-w-0 flex items-baseline gap-1.5">
                      <span className="text-[10.5px] font-display font-extrabold text-[#e0b86e] truncate shrink-0">
                        {col.title}
                      </span>
                      <span className="text-[9px] text-[#b8a990] truncate">
                        {col.subtitle}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] font-bold text-[#caa15a] shrink-0">
                      {col.tier}
                    </span>
                  </button>
                );
              })}
            </div>

            <TechTreeBranchRail
              branchLayouts={layoutData.branchLayouts}
              padX={padX}
              railW={metrics.railW}
              rowH={metrics.rowH}
              activeTechTree={activeTechTree}
              unlockedTechs={unlockedTechs}
            />

            {/* Branch Row Containers & Left Labels */}
            {layoutData.branchLayouts.map((bl) => {
              return (
                <React.Fragment key={bl.branch.id}>
                  {/* Subtle full-width branch band */}
                  <div
                    aria-hidden="true"
                    className="absolute rounded-xl bg-[#130f0b]/55 border border-[#caa15a]/30"
                    style={{
                      left: `${padX}px`,
                      top: `${bl.y}px`,
                      width: `${totalCanvasW - padX * 2}px`,
                      height: `${bl.h}px`,
                    }}
                  />

                </React.Fragment>
              );
            })}

            {/* SVG Bezier Prerequisite Dependency Curves */}
            <svg
              aria-hidden="true"
              data-testid="fullscreen-tech-svg-connectors"
              width={totalCanvasW}
              height={layoutData.totalCanvasH}
              className="absolute inset-0 pointer-events-none z-10"
            >
              <defs>
                {[
                  ['preview', '#fbbf24'],
                  ['queued', '#34d399'],
                  ['unlocked', '#34d399'],
                  ['available', '#e0b86e'],
                  ['locked', '#64748b'],
                ].map(([id, color]) => (
                  <marker
                    key={id}
                    id={`tech-tree-arrow-${id}`}
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    markerUnits="userSpaceOnUse"
                    orient="auto"
                  >
                    <path d="M 0 0 L 6 3 L 0 6 z" fill={color} />
                  </marker>
                ))}
              </defs>
              {layoutData.connectors.map((c) => {
                const stroke =
                  c.status === 'PREVIEW'
                    ? '#fbbf24'
                    : c.status === 'QUEUED'
                    ? '#34d399'
                    : c.status === 'UNLOCKED'
                    ? '#e0b86e'
                    : c.status === 'AVAILABLE'
                    ? '#caa15a'
                    : '#4b3d2e';
                const strokeWidth =
                  c.status === 'PREVIEW'
                    ? 3
                    : c.status === 'QUEUED'
                    ? 2.75
                    : c.status === 'UNLOCKED'
                    ? 2.25
                    : 1.75;
                const opacity =
                  c.status === 'PREVIEW' || c.status === 'QUEUED'
                    ? 0.95
                    : c.status === 'UNLOCKED'
                    ? 0.85
                    : c.status === 'AVAILABLE'
                    ? 0.65
                    : 0.55;
                const arrowId =
                  c.status === 'PREVIEW'
                    ? 'preview'
                    : c.status === 'QUEUED'
                    ? 'queued'
                    : c.status === 'UNLOCKED'
                    ? 'unlocked'
                    : c.status === 'AVAILABLE'
                    ? 'available'
                    : 'locked';

                return (
                  <g key={c.id}>
                    <path
                      d={c.pathD}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeOpacity={opacity}
                      strokeDasharray={
                        c.status === 'PREVIEW' ? '6 4' : undefined
                      }
                      markerEnd={`url(#tech-tree-arrow-${arrowId})`}
                    />
                    {(c.status === 'PREVIEW' ||
                      c.status === 'QUEUED' ||
                      c.status === 'UNLOCKED') && (
                      <circle
                        cx={c.to.x}
                        cy={c.to.y + c.to.h / 2}
                        r={3}
                        fill={stroke}
                        fillOpacity={opacity}
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Technology Node Cards */}
            {Array.from(layoutData.nodeMap.values()).map((geo) => {
              const { tech } = geo;
              const isUnlocked = unlockedTechs.includes(tech.id);
              const isActive = activeProj?.techId === tech.id;
              const queuePos = queuePositionById.get(tech.id) ?? null;
              const previewStep = previewChainStepMap.get(tech.id) ?? null;
              const isInPreviewRoute =
                previewChain.length > 1 && previewStep !== null;

              const prereqMet =
                areTechPrerequisitesMet(tech, unlockedTechs);
              const aot = computeTechResearchCost({
                tech,
                tick,
                gameMode,
                unlockedTechs,
                techTree: activeTechTree,
              });
              const savedProg = Math.max(
                0,
                Number(playerNation.researchProgressByTech?.[tech.id] ?? 0)
              );
              const currProg = isActive ? activeProj?.progress ?? 0 : savedProg;
              const totalCost = isActive
                ? activeProj?.totalCost ?? aot.effectiveCost
                : aot.effectiveCost;
              const pct = isUnlocked
                ? 100
                : Math.min(
                    100,
                    Math.round((currProg / Math.max(1, totalCost)) * 100)
                  );
              const isSelected = inspectedTech?.id === tech.id;
              const artwork = getTechCardArtwork(tech, gameMode);
              const statusLabel = isUnlocked
                ? 'Araştırıldı'
                : isActive
                ? 'Araştırılıyor'
                : queuePos !== null
                ? `Araştırma sırasında ${queuePos}`
                : isInPreviewRoute
                ? `Rota önizlemesi, adım ${previewStep}`
                : prereqMet
                ? 'Araştırılabilir'
                : 'Kilitli, ön koşullar tamamlanmadı';

              return (
                <button
                  key={tech.id}
                  type="button"
                  data-testid={`fs-tech-node-${tech.id}`}
                  data-status={statusLabel}
                  aria-label={`${tech.shortTitle ?? tech.name}: ${statusLabel}`}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    sound.playClick();
                    setSelectedTechId(tech.id);
                    setIsInspectorOpen(true);
                  }}
                  onDoubleClick={() => {
                    if (suppressClickRef.current || isUnlocked) return;
                    if (prereqMet && !isActive) {
                      onStartResearch(tech.id);
                    } else if (!prereqMet) {
                      onStartResearchRoute(tech.id);
                    }
                  }}
                  style={{
                    left: `${geo.x}px`,
                    top: `${geo.y}px`,
                    width: `${geo.w}px`,
                    height: `${geo.h}px`,
                  }}
                  className={`absolute z-20 rounded-lg border text-left overflow-hidden flex flex-col transition-all cursor-pointer select-none ${
                    isUnlocked
                      ? 'bg-emerald-950/55 border-emerald-400/90 shadow-sm shadow-emerald-500/20'
                      : isActive
                      ? 'bg-sky-950/55 border-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.32)]'
                      : queuePos !== null
                      ? 'bg-emerald-950/45 border-emerald-400/90 shadow-[0_0_12px_rgba(52,211,153,0.22)]'
                      : isInPreviewRoute
                      ? 'bg-amber-950/55 border-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                      : prereqMet
                      ? 'bg-[#21190e] border-[#e0b86e]/85 hover:border-[#f2d699]'
                      : 'bg-slate-950/80 border-slate-600/85 opacity-90 hover:border-slate-400'
                  } ${
                    isSelected
                      ? 'ring-2 ring-[#faf3e3] ring-offset-1 ring-offset-[#0b0907]'
                      : ''
                  }`}
                >
                  {/* AoH3 Top Title Strip + Status Icon + RP Cost / % */}
                  <div
                    className={`px-2 py-1 border-b flex items-center justify-between gap-1.5 shrink-0 ${
                      isUnlocked
                        ? 'bg-emerald-950/80 border-emerald-400/45'
                        : isActive
                        ? 'bg-sky-950/80 border-sky-400/45'
                        : queuePos !== null
                        ? 'bg-emerald-950/40 border-emerald-400/35'
                        : isInPreviewRoute
                        ? 'bg-amber-950/50 border-amber-400/35'
                        : prereqMet
                        ? 'bg-[#2a2115] border-[#e0b86e]/40'
                        : 'bg-slate-900/90 border-slate-500/35'
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-sm flex items-center justify-center shrink-0 ${
                          isUnlocked
                            ? 'bg-emerald-950 text-emerald-300'
                            : isActive
                            ? 'bg-sky-950/90 text-sky-300'
                            : queuePos !== null
                            ? 'bg-emerald-950/90 text-emerald-300'
                            : isInPreviewRoute
                            ? 'bg-amber-950/90 text-amber-300'
                            : prereqMet
                            ? 'bg-[#3a2c17] text-[#f2d28e]'
                            : 'bg-slate-950 text-slate-400'
                        }`}
                      >
                        {isUnlocked ? (
                          <Check className="w-2.5 h-2.5" />
                        ) : isActive ? (
                          <Sparkles className="w-2.5 h-2.5" />
                        ) : prereqMet ? (
                          <Play className="w-2 h-2" />
                        ) : (
                          <Lock className="w-2 h-2" />
                        )}
                      </span>

                      <span
                        className={`${metrics.titleCls} font-display font-bold ${prereqMet || isUnlocked || isActive || queuePos !== null || isInPreviewRoute ? 'text-[#faf3e3]' : 'text-slate-300'} leading-none truncate`}
                      >
                        {tech.shortTitle ?? tech.name}
                      </span>

                      {queuePos !== null && !isActive && (
                        <span className="px-1 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/50 text-emerald-200 font-mono-num text-[8.5px] font-extrabold leading-none shrink-0">
                          #{queuePos}
                        </span>
                      )}

                      {queuePos === null && isInPreviewRoute && previewStep !== null && (
                        <span className="px-1 py-0.5 rounded bg-amber-950/90 border border-amber-400/60 text-amber-200 font-mono-num text-[8.5px] font-extrabold leading-none shrink-0">
                          R{previewStep}
                        </span>
                      )}
                    </div>

                    <span
                      className={`font-mono-num text-[9.5px] font-extrabold leading-none shrink-0 ${
                        isUnlocked
                          ? 'text-emerald-300'
                          : isActive
                          ? 'text-sky-300'
                          : prereqMet
                          ? 'text-[#e0b86e]'
                          : 'text-slate-400'
                      }`}
                    >
                      {isUnlocked
                        ? 'Açık'
                        : isActive
                        ? `%${pct}`
                        : aot.penaltyPct > 0 || aot.singleBranchMultiplier > 1
                        ? `${totalCost}(+%${Math.round(
                            (totalCost / Math.max(1, aot.lengthenedBaseCost) - 1) * 100
                          )})`
                        : `${totalCost}`}
                    </span>
                  </div>

                  {/* Single Large Full-Fit Technology Artwork + Crisp Bottom Effect Overlay */}
                  <div
                    className="relative flex-1 w-full min-h-0 overflow-hidden"
                    style={{ background: artwork.fallbackGradient }}
                  >
                    {!brokenArtworkIds[tech.id] && (
                      <img
                        src={artwork.src}
                        alt={tech.shortTitle ?? tech.name}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        referrerPolicy="no-referrer"
                        onError={() => markBroken(tech.id)}
                        style={{
                          objectPosition: artwork.objectPosition,
                        }}
                        className={`block w-full h-full object-cover ${
                          !prereqMet &&
                          !isUnlocked &&
                          !isActive &&
                          !isInPreviewRoute &&
                          queuePos === null
                            ? 'grayscale brightness-50'
                            : ''
                        }`}
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#0c0906]/92 via-[#0c0906]/45 to-transparent"
                    />
                    <div className="absolute inset-x-1.5 bottom-1 z-10 flex items-end justify-between gap-1">
                      <div className="flex flex-wrap gap-0.5 min-w-0">
                        {getTechNodeUnlockChips(tech.id).map((chip) => (
                          <span key={chip.label} title={chip.title} className={`px-1 py-[1px] rounded text-[8px] font-bold leading-none border ${chip.cls}`}>
                            {chip.label}
                          </span>
                        ))}
                      </div>
                      <span className={`${metrics.badgeCls} font-mono-num font-bold text-[#f3d48a] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] leading-tight text-right truncate shrink-0`}>
                        {formatShortTechBadge(tech)}
                      </span>
                    </div>
                  </div>

                  {/* Embedded Progress Strip */}
                  {(isActive || (!isUnlocked && savedProg > 0)) && (
                    <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/75 z-20">
                      <div
                        className={`h-full ${
                          isActive ? 'bg-emerald-400' : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rich AoH3-Style Floating Inspector Popover Card with Concrete Unlock Stats & Army Comparison */}
        {inspectedTech && inspectedMeta && isInspectorOpen && (
          <div
            data-testid="fullscreen-tech-popover"
            className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+2.75rem)] z-30 w-[min(92vw,372px)] max-h-[calc(100dvh-5.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-xl bg-[#15110d]/98 border border-[#caa15a]/75 shadow-[0_14px_36px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* Slim Painted Header Banner */}
            {(() => {
              const inspectedArtwork = getTechCardArtwork(inspectedTech, gameMode);
              return (
                <div
                  className="relative h-12 [@media(max-height:520px)]:h-10 shrink-0 overflow-hidden"
                  style={{
                    background: inspectedArtwork.fallbackGradient,
                  }}
                >
                  {!brokenArtworkIds[inspectedTech.id] && (
                    <img
                      src={inspectedArtwork.src}
                      alt={inspectedTech.name}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => markBroken(inspectedTech.id)}
                      style={{ objectPosition: inspectedArtwork.objectPosition }}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#15110d] via-[#15110d]/60 to-black/35" />

                  <div className="absolute top-1 left-2.5 right-1.5 flex items-center justify-between gap-1.5 text-[9.5px] font-mono-num">
                    <div className="flex items-center gap-1 min-w-0">
                      <AoH3PaintedEmblem
                        id={BRANCH_EMBLEM_MAP[inspectedTech.branch]}
                        size="2xs"
                      />
                      <span className="font-sans font-extrabold text-[#e0b86e] uppercase tracking-wider truncate">
                        {inspectedMeta.branchCfg.shortLabel} · Ç.{inspectedTech.tier}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="İnceleme penceresini küçült"
                      onClick={() => setIsInspectorOpen(false)}
                      className="w-11 h-11 rounded-lg bg-black/60 hover:bg-black/85 border border-[#caa15a]/35 text-[#e7dcc6] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="absolute bottom-1 left-2.5 right-2.5 flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-xs sm:text-[13px] font-extrabold text-[#faf3e3] leading-tight truncate">
                      {inspectedTech.name}
                    </h3>
                    <span className="font-mono-num text-[11px] font-extrabold text-amber-300 shrink-0">
                      {inspectedMeta.totalCost} araştırma puanı
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="p-2.5 space-y-2 overflow-y-auto overscroll-contain flex-1 min-h-0">
              {/* Effect & Est Time */}
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-semibold text-emerald-400 leading-snug break-words min-w-0">
                  {inspectedTech.effectLabel}
                </span>
                {!inspectedMeta.isUnlocked && (
                  <span className="font-mono-num text-[10px] text-[#b8a990] shrink-0">
                    ~{inspectedMeta.est.months.toFixed(1)} Ay ({inspectedMeta.est.days}g)
                  </span>
                )}
              </div>

              {/* v1.7.0 Uzun Araştırma / Çağ Ötesi / Tek-Dal cost breakdown */}
              {!inspectedMeta.isUnlocked &&
                (inspectedMeta.aot.penaltyPct > 0 || inspectedMeta.aot.singleBranchMultiplier > 1) && (
                  <div
                    data-testid="fs-tech-cost-breakdown"
                    className="text-[10px] leading-snug text-amber-200/90"
                  >
                    Maliyet: {inspectedMeta.aot.baseCost} temel ×1.35 Uzun Araştırma
                    {inspectedMeta.aot.penaltyPct > 0
                      ? ` ×${inspectedMeta.aot.costMultiplier.toFixed(2)} Çağ Ötesi`
                      : ''}
                    {inspectedMeta.aot.singleBranchMultiplier > 1
                      ? ` ×${inspectedMeta.aot.singleBranchMultiplier.toFixed(2)} Tek-Dal Yükü (diğer dallardan ${inspectedMeta.aot.singleBranchLead} kademe önde)`
                      : ''}{' '}
                    = {inspectedMeta.totalCost} araştırma puanı
                  </div>
                )}

              {/* Concrete Buildings, Land Units, Army Comparison & Warships */}
              <TechUnlockPreviewPanel
                tech={inspectedTech}
                playerNation={playerNation}
                gameMode={gameMode}
              />

              {/* Compact Prerequisites / Route Preview / Description */}
              {inspectedMeta.inQueuePos !== null && !inspectedMeta.isActive ? (
                <div className="text-[10px] text-emerald-300 font-semibold truncate">
                  Aktif Rotada: Sıra #{inspectedMeta.inQueuePos}
                </div>
              ) : previewChain.length > 1 ? (
                <div className="text-[10px] text-amber-200 leading-snug">
                  <strong>Rota ({previewChain.length}):</strong>{' '}
                  {previewChain.map((t) => t.shortTitle ?? t.name).join(' → ')}
                </div>
              ) : inspectedMeta.prereqDefs.length > 0 ? (
                <div
                  className={`text-[10px] font-semibold leading-snug ${
                    inspectedMeta.prereqMet ? 'text-[#e0b86e]' : 'text-rose-300'
                  }`}
                >
                  <div>
                    {inspectedMeta.prereqMet
                      ? 'Ön koşullar tamamlandı:'
                      : 'Önce şu teknolojiler araştırılmalı:'}
                  </div>
                  <div className="mt-0.5 text-[#d8c8aa] font-normal">
                    {inspectedMeta.prereqDefs
                      .map((tech) => tech.shortTitle ?? tech.name)
                      .join(' · ')}
                  </div>
                </div>
              ) : (
                <p className="text-[10px] text-[#b8a990] leading-snug">
                  {inspectedTech.description}
                </p>
              )}

              {/* Compact Primary CTA Button */}
              {inspectedMeta.isActive ? (
                <button
                  type="button"
                  data-testid="fullscreen-tech-cta-btn"
                  onClick={onCancelResearch}
                  className="w-full min-h-[44px] px-2.5 py-1 rounded-lg bg-[#241b13] hover:bg-rose-950/70 border border-[#caa15a]/50 text-[#f3ead7] hover:text-rose-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>Araştırmayı Duraklat</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="fullscreen-tech-cta-btn"
                  disabled={
                    inspectedMeta.isUnlocked ||
                    inspectedMeta.inQueuePos !== null
                  }
                  onClick={() => {
                    if (
                      inspectedMeta.isUnlocked ||
                      inspectedMeta.inQueuePos !== null
                    ) {
                      return;
                    }
                    if (inspectedMeta.prereqMet) {
                      onStartResearch(inspectedTech.id);
                    } else {
                      onStartResearchRoute(inspectedTech.id);
                    }
                  }}
                  className={`w-full min-h-[44px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    inspectedMeta.isUnlocked
                      ? 'bg-[#221a12] border border-[#e0b86e]/45 text-[#e0b86e] cursor-default'
                      : inspectedMeta.inQueuePos !== null
                      ? 'bg-emerald-950/60 border border-emerald-400/60 text-emerald-200 cursor-default'
                      : inspectedMeta.prereqMet
                      ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow-md'
                      : 'bg-gradient-to-r from-amber-500 to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow-md'
                  }`}
                >
                  {inspectedMeta.isUnlocked ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Araştırıldı</span>
                    </>
                  ) : inspectedMeta.inQueuePos !== null ? (
                    <>
                      <Route className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono-num">
                        Rotada (Sıra #{inspectedMeta.inQueuePos})
                      </span>
                    </>
                  ) : inspectedMeta.prereqMet ? (
                    <>
                      <Play className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {inspectedMeta.savedProg > 0
                          ? `Devam Et (%${inspectedMeta.pct})`
                          : 'Araştırmaya Başla'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Route className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono-num">
                        Otomatik Rota Kur ({previewChain.length} Adım · ~
                        {previewRouteSummary.estMonths.toFixed(1)} Ay)
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Slim Bottom Bar: Active Queue Chips + Popover Re-Open Toggle */}
        <footer className="shrink-0 bg-[#14100c] border-t border-[#caa15a]/35 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
            <Route className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {activeQueueChain.length > 0 ? (
              <>
                <span className="text-[10.5px] font-mono-num font-bold text-emerald-300 whitespace-nowrap shrink-0">
                  Rota ({activeQueueChain.length}):
                </span>
                {activeQueueChain.map((stepTech, idx) => {
                  const isStepActive = activeProj?.techId === stepTech.id;
                  return (
                    <button
                      key={stepTech.id}
                      type="button"
                      data-testid={`fs-queue-chip-${stepTech.id}`}
                      onClick={() => {
                        setSelectedTechId(stepTech.id);
                        setIsInspectorOpen(true);
                        scrollToTier(stepTech.tier);
                      }}
                      className={`min-h-[44px] px-2 py-1 rounded border text-left flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                        isStepActive
                          ? 'bg-emerald-950/55 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#17120d] border-[#caa15a]/30 text-[#d8cbb5] hover:border-[#e0b86e]'
                      }`}
                    >
                      <span className="font-mono-num text-[9.5px] font-extrabold text-[#e0b86e]">
                        #{idx + 1}
                      </span>
                      <span className="text-[10px] font-semibold whitespace-nowrap">
                        {stepTech.shortTitle ?? stepTech.name}
                      </span>
                    </button>
                  );
                })}
              </>
            ) : (
              <span className="text-[10.5px] text-[#b8a990] truncate">
                Gelecek bir teknolojiye tıklayarak otomatik araştırma rotası kurabilirsiniz.
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {researchQueueIds.length > 0 && (
              <button
                type="button"
                data-testid="fullscreen-clear-queue-btn"
                onClick={onClearResearchQueue}
                className="min-h-[44px] px-2 py-1 rounded bg-[#1d1510] hover:bg-rose-950/60 border border-[#caa15a]/25 text-[10px] font-bold text-[#d8cbb5] hover:text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Temizle</span>
              </button>
            )}
            {activeProj && (
              <button
                type="button"
                data-testid="fullscreen-cancel-research-btn"
                onClick={onCancelResearch}
                className="min-h-[44px] px-2 py-1 rounded bg-[#1d1510] hover:bg-rose-950/60 border border-[#caa15a]/25 text-[10px] font-bold text-[#d8cbb5] hover:text-rose-200 flex items-center gap-1 cursor-pointer"
              >
                <Pause className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Duraklat</span>
              </button>
            )}
            {inspectedTech && !isInspectorOpen && (
              <button
                type="button"
                onClick={() => setIsInspectorOpen(true)}
                className="min-h-[44px] max-w-[35vw] truncate px-2.5 py-1 rounded bg-[#241c13] border border-[#e0b86e]/50 text-[10px] font-bold text-[#e0b86e] cursor-pointer"
              >
                Detayı Aç ({inspectedTech.shortTitle ?? inspectedTech.name})
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
