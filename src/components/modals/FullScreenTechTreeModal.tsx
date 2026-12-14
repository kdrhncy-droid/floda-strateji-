import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Route,
  Smartphone,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  GameModeId,
  Nation,
  TechBranch,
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
import {
  getTechCardArtwork,
  getTechCardAssetId,
  TECH_ART_CATALOG,
} from '../drawers/techCardArtworkCatalog';
import {
  BRANCH_CONFIGS,
  BRANCH_EMBLEM_MAP,
  formatShortTechBadge,
} from '../drawers/government/techTreeConfig';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { TechUnlockPreviewPanel } from './TechUnlockPreviewPanel';
import { getTechNodeUnlockChips } from './techTreeUnlockChips';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { sound } from '../../utils/soundEngine';
import {
  buildFiveColumnTechTreeLayout,
  getVisualTechColumn,
  type TechNodeGeometry as NodeGeometry,
} from './techTreeFiveColumnLayout';
import {
  COMPACT_ZOOM_METRICS,
  MODAL_ZOOM_METRICS,
  ModalZoomLevel,
  useCompactTechTreeViewport,
  useLandscapeTechTreeViewport,
} from './techTreeResponsiveLayout';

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

const BRANCH_ARTWORK_STRIPS: Record<TechBranch, Array<keyof typeof TECH_ART_CATALOG>> = {
  MILITARY: [
    'unitEra1Infantry', 'unitAkinci', 'techSiegeArtillery', 'techNavalArmada',
    'unitEra3Tank', 'unitEra4Mbt', 'techModernAirDefense', 'shipEra3Heavy',
  ],
  ECONOMY: [
    'techTreasuryMint', 'techAgricultureHarvest', 'techSilkTrade', 'resSilkSpice',
    'bldGranary', 'techSteamRailway', 'resCoal', 'techModernMegaIndustry',
  ],
  ADMINISTRATION: [
    'techImperialCourt', 'techRoyalArchives', 'investCapitalCity', 'investJusticePalace',
    'legacyAdmin', 'legacyDiplomacy', 'legacyHeroHall', 'flodaWarRoom',
  ],
  SCIENCE: [
    'techObservatoryScience', 'bldMadrasa', 'techCartographyAtlas', 'techAlchemyChemistry',
    'techEngineeringPress', 'investScienceAcademy', 'techModernQuantumLab', 'techModernFusionGrid',
  ],
};

const getTechArtworkStrip = (tech: TechDefinition, gameMode: GameModeId) => {
  const primaryAssetId = getTechCardAssetId(tech, gameMode);
  const primary = TECH_ART_CATALOG[primaryAssetId]?.asset ?? getTechCardArtwork(tech, gameMode);
  const supporting = BRANCH_ARTWORK_STRIPS[tech.branch]
    .map((assetId) => TECH_ART_CATALOG[assetId]?.asset)
    .filter((asset): asset is NonNullable<typeof asset> => Boolean(asset))
    .filter((asset) => asset.src !== primary.src);
  return [primary, ...supporting].slice(0, 4);
};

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
  const touchPanRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    pinchDistance: number;
    pinchApplied: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
    pinchDistance: 0,
    pinchApplied: false,
  });

  const isCompactViewport = useCompactTechTreeViewport();
  const isLandscapeViewport = useLandscapeTechTreeViewport();
  const [zoomLevel, setZoomLevel] = useState<ModalZoomLevel>(100);
  const [selectedTechId, setSelectedTechId] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [brokenArtworkIds, setBrokenArtworkIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (isCompactViewport) setIsInspectorOpen(false);
  }, [isCompactViewport]);

  const activeTechTree = useMemo(
    () => getTechTreeForMode(gameMode),
    [gameMode]
  );
  const permanentTechTree = useMemo(
    () => activeTechTree.filter((tech) => !tech.repeatable),
    [activeTechTree]
  );
  const totalTierCount = Math.max(
    1,
    ...activeTechTree.map((tech) => tech.tier)
  );

  const unlockedTechs = playerNation?.unlockedTechs ?? [];
  const unlockedPermanentTechCount = permanentTechTree.filter((tech) =>
    unlockedTechs.includes(tech.id)
  ).length;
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
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 900 : window.innerHeight,
  }));
  useEffect(() => {
    const update = () => setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const baseMetrics = isCompactViewport
    ? COMPACT_ZOOM_METRICS[zoomLevel]
    : MODAL_ZOOM_METRICS[zoomLevel];
  const layoutData = useMemo(() => {
    const geometry = buildFiveColumnTechTreeLayout({
      techs: activeTechTree,
      branchOrder: visibleBranches.map((branch) => branch.id),
      totalTierCount,
      viewportWidth: viewportSize.width,
      viewportHeight: viewportSize.height,
      isCompact: isCompactViewport,
      metrics: baseMetrics,
    });
    const { nodeMap, totalCanvasH } = geometry;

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

        const y1 = fromGeo.y + fromGeo.h / 2;
        const y2 = geo.y + geo.h / 2;
        const sameStage = getVisualTechColumn(fromGeo.tech.tier, totalTierCount) === getVisualTechColumn(geo.tech.tier, totalTierCount);
        const x1 = sameStage ? fromGeo.x - 4 : fromGeo.x + fromGeo.w;
        const x2 = sameStage ? geo.x - 4 : geo.x - 6;
        const dx = Math.max(18, Math.abs(x2 - x1) * 0.48);
        const direction = x2 >= x1 ? 1 : -1;
        const cx1 = x1 + dx * direction;
        const cx2 = x2 - dx * direction;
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
      totalCanvasH,
      connectors,
      stages: geometry.stages,
      totalCanvasW: geometry.totalCanvasW,
      isCompact: geometry.isCompact,
    };
  }, [
    visibleBranches,
    activeTechTree,
    totalTierCount,
    baseMetrics,
    viewportSize.width,
    viewportSize.height,
    isCompactViewport,
    unlockedTechs,
    activeQueueChain,
    previewChain,
  ]);

  const scrollToTier = (tier: number) => {
    const container = scrollRef.current;
    if (!container) return;
    const stageIndex = getVisualTechColumn(tier, totalTierCount);
    const stage = layoutData.stages[stageIndex];
    if (!stage) return;
    container.scrollTo({
      left: Math.max(0, stage.x - container.clientWidth * 0.28),
      top: 0,
      behavior: 'smooth',
    });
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

  if (!isLandscapeViewport) {
    return (
      <div
        data-testid="fullscreen-tech-tree-portrait-gate"
        className="fixed inset-0 z-[65] flex items-center justify-center bg-[#080d1a] px-6 text-[#f3ead7]"
      >
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#caa15a]/50 bg-[#17120d] text-[#e0b86e]">
            <div className="relative">
              <Smartphone className="h-8 w-8" />
              <RotateCw className="absolute -right-4 -top-2 h-4 w-4" />
            </div>
          </div>
          <h2 className="font-display text-xl font-extrabold">Yatay Görünüm Gerekli</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#c5b79e]">
            Teknoloji ağacı geniş bir harita olarak tasarlandı. Devam etmek için cihazınızı yatay çevirin.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 min-h-11 rounded-lg border border-[#caa15a]/40 bg-[#1d1610] px-5 text-sm font-bold text-[#f3ead7]"
          >
            Geri dön
          </button>
        </div>
      </div>
    );
  }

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

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container) return;
    if (e.touches.length >= 2) {
      const first = e.touches[0];
      const second = e.touches[1];
      touchPanRef.current = {
        active: false,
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
      startX: touch.clientX,
      startY: touch.clientY,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
      pinchDistance: 0,
      pinchApplied: false,
    };
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const container = scrollRef.current;
    if (!container) return;
    if (e.touches.length >= 2) {
      e.preventDefault();
      const first = e.touches[0];
      const second = e.touches[1];
      const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
      const gesture = touchPanRef.current;
      if (!gesture.pinchDistance) {
        gesture.pinchDistance = distance;
        return;
      }
      if (gesture.pinchApplied || Math.abs(distance - gesture.pinchDistance) < 34) return;
      const zoomStops: ModalZoomLevel[] = [75, 100, 125];
      const nextIndex = Math.max(
        0,
        Math.min(
          zoomStops.length - 1,
          zoomStops.indexOf(zoomLevel) + (distance > gesture.pinchDistance ? 1 : -1)
        )
      );
      const nextZoom = zoomStops[nextIndex];
      if (nextZoom === zoomLevel) return;
      gesture.pinchApplied = true;
      const rect = container.getBoundingClientRect();
      const centerX = (first.clientX + second.clientX) / 2 - rect.left;
      const centerY = (first.clientY + second.clientY) / 2 - rect.top;
      const contentX = container.scrollLeft + centerX;
      const contentY = container.scrollTop + centerY;
      setZoomLevel(nextZoom);
      window.requestAnimationFrame(() => {
        if (!scrollRef.current) return;
        const scale = nextZoom / zoomLevel;
        scrollRef.current.scrollLeft = Math.max(0, contentX * scale - centerX);
        scrollRef.current.scrollTop = Math.max(0, contentY * scale - centerY);
      });
      return;
    }
    const gesture = touchPanRef.current;
    if (!gesture.active) return;
    e.preventDefault();
    const touch = e.touches[0];
    container.scrollLeft = gesture.scrollLeft - (touch.clientX - gesture.startX);
    container.scrollTop = gesture.scrollTop - (touch.clientY - gesture.startY);
  };

  const handleCanvasTouchEnd = () => {
    touchPanRef.current.active = false;
    if (touchPanRef.current.pinchDistance) {
      touchPanRef.current.pinchDistance = 0;
      touchPanRef.current.pinchApplied = false;
    }
  };

  return (
    <div
      data-testid="fullscreen-tech-tree-modal"
      className="fixed inset-0 z-[65] h-[100dvh] min-h-0 bg-[#0b0907] text-[#f3ead7] flex flex-col overflow-hidden"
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
        <header className="shrink-0 bg-[#14100c] border-b border-[#caa15a]/35 px-2 sm:px-4 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] pt-[max(0.375rem,env(safe-area-inset-top,0px))] py-1.5">
          <div className={`flex items-center justify-between ${isCompactViewport ? 'gap-1' : 'gap-2'}`}>
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <AoH3PaintedEmblem
                id="tech"
                size="sm"
                className={isCompactViewport ? 'hidden' : 'shrink-0'}
              />
              <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2
                  id="fullscreen-tech-tree-title"
                  className={`font-display ${isCompactViewport ? 'text-[10px]' : 'text-xs sm:text-sm'} font-extrabold text-[#f7efe0] leading-tight truncate`}
                >
                  Teknoloji Ağacı
                </h2>
                <div className={`${isCompactViewport ? 'hidden' : 'flex flex-wrap'} items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#d8cbb5] font-mono-num`}>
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
                      {unlockedPermanentTechCount}/{permanentTechTree.length}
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
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="fullscreen-auto-research-btn"
                aria-label="Otomatik araştırma"
                aria-pressed={isAutoResearchOn}
                onClick={onToggleAutoResearch}
                className={`min-h-[44px] ${isCompactViewport ? 'min-w-[40px] px-1.5' : 'min-w-[44px] px-2'} py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                  isAutoResearchOn
                    ? 'bg-[#251d14] border-[#e0b86e]/65 text-[#e0b86e]'
                    : 'bg-[#1a150f] border-[#caa15a]/30 text-[#c5b79e] hover:text-white'
                }`}
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                  <span className={isCompactViewport ? 'sr-only' : ''}>Oto: {isAutoResearchOn ? 'Açık' : 'Kapalı'}</span>
              </button>

              <button
                type="button"
                data-testid="fullscreen-open-advantages-btn"
                aria-label="Teknoloji avantajlarını aç"
                onClick={() => {
                  sound.playClick();
                  onOpenAdvantages();
                }}
                className={`min-h-[44px] ${isCompactViewport ? 'min-w-[40px] px-1.5' : 'min-w-[44px] px-2'} py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                  unspentAdvPoints > 0
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow'
                    : 'bg-[#1a150f] border-[#caa15a]/35 text-[#e0b86e] hover:bg-[#241d15]'
                }`}
              >
                <AoH3PaintedEmblem id="legacy" size="2xs" />
                  <span className={isCompactViewport ? 'sr-only' : ''}>Avantajlar</span>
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
                <ZoomIn className={`${isCompactViewport ? 'hidden' : 'w-3 h-3 mx-0.5'} text-[#caa15a] shrink-0`} />
                {([75, 100, 125] as ModalZoomLevel[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomLevel(z)}
                    className={`min-h-[44px] ${isCompactViewport ? 'min-w-[32px] px-1' : 'min-w-[40px] px-1.5'} rounded text-[9.5px] font-mono-num font-bold cursor-pointer transition-colors ${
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
          <div className="mt-1 flex min-h-8 min-w-0 items-center gap-1.5 border-t border-[#caa15a]/20 pt-1">
            <Route className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="shrink-0 whitespace-nowrap font-mono-num text-[9px] font-bold text-emerald-300">
              {activeQueueChain.length > 0 ? `Rota ${activeQueueChain.length}:` : 'Araştırma Rotası'}
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain">
              {activeQueueChain.length > 0 ? activeQueueChain.map((stepTech, idx) => (
                <button
                  key={stepTech.id}
                  type="button"
                  data-testid={`fs-queue-chip-${stepTech.id}`}
                  onClick={() => {
                    setSelectedTechId(stepTech.id);
                    setIsInspectorOpen(true);
                    scrollToTier(stepTech.tier);
                  }}
                  className={`min-h-7 shrink-0 rounded border px-1.5 py-0.5 text-left text-[8.5px] font-semibold transition-colors cursor-pointer ${
                    activeProj?.techId === stepTech.id
                      ? 'border-emerald-400/70 bg-emerald-950/55 text-emerald-100'
                      : 'border-[#caa15a]/30 bg-[#17120d] text-[#d8cbb5] hover:border-[#e0b86e]'
                  }`}
                >
                  <span className="mr-1 font-mono-num font-extrabold text-[#e0b86e]">{idx + 1}</span>
                  {stepTech.shortTitle ?? stepTech.name}
                </button>
              )) : (
                <span className="truncate text-[9px] text-[#b8a990]">
                  Gelecek bir teknoloji seçerek rota oluştur.
                </span>
              )}
            </div>
            {researchQueueIds.length > 0 && (
              <button type="button" data-testid="fullscreen-clear-queue-btn" aria-label="Araştırma rotasını temizle"
                onClick={onClearResearchQueue}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#caa15a]/25 bg-[#1d1510] text-[#d8cbb5] hover:text-rose-200 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {activeProj && (
              <button type="button" data-testid="fullscreen-cancel-research-btn" aria-label="Araştırmayı duraklat"
                onClick={onCancelResearch}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#caa15a]/25 bg-[#1d1510] text-[#d8cbb5] hover:text-rose-200 cursor-pointer">
                <Pause className="h-3.5 w-3.5" />
              </button>
            )}
            {inspectedTech && !isInspectorOpen && (
              <button type="button" aria-label="Seçili teknolojinin ayrıntısını aç"
                onClick={() => setIsInspectorOpen(true)}
                className="h-8 max-w-[22vw] shrink-0 truncate rounded border border-[#e0b86e]/40 bg-[#241c13] px-2 text-[9px] font-bold text-[#e0b86e] cursor-pointer">
                {inspectedTech.shortTitle ?? inspectedTech.name}
              </button>
            )}
          </div>
        </header>

        {/* Five airy technology stages; each stage keeps its two related paths paired. */}
        <div
          ref={scrollRef}
          data-testid="fullscreen-tech-tree-canvas"
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasMouseUp}
          onTouchStart={handleCanvasTouchStart}
          onTouchMove={handleCanvasTouchMove}
          onTouchEnd={handleCanvasTouchEnd}
          onTouchCancel={handleCanvasTouchEnd}
          className="relative flex-1 min-h-0 overflow-x-auto overflow-y-hidden overscroll-none touch-none bg-[#080d1a] select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 18% 26%, rgba(63, 83, 130, 0.12), transparent 42%), radial-gradient(ellipse at 78% 74%, rgba(37, 52, 91, 0.15), transparent 48%), linear-gradient(135deg, #0b1020 0%, #080d1a 60%, #0a1022 100%)',
          }}
        >
          <div
            className="relative"
            style={{
              width: `${layoutData.totalCanvasW}px`,
              height: `${layoutData.totalCanvasH}px`,
            }}
          >
            {layoutData.stages.map((stage) => (
              <React.Fragment key={`stage-${stage.index}`}>
                <div
                  data-testid={`fullscreen-tech-stage-${stage.index + 1}`}
                  className="pointer-events-none absolute rounded-xl border border-[#caa15a]/15 bg-white/[0.012]"
                  style={{
                    left: `${stage.x}px`,
                    top: `${stage.cardsTop}px`,
                    width: `${stage.width}px`,
                    height: `${stage.height}px`,
                  }}
                />
                <div
                  className="pointer-events-none absolute z-[15] flex h-4 items-center justify-between gap-1 px-1.5 font-mono-num text-[8px] sm:text-[9px] font-extrabold tracking-[0.08em] text-[#d8c18e] uppercase"
                  style={{ left: `${stage.x}px`, top: `${stage.top}px`, width: `${stage.width}px` }}
                >
                  <span>{stage.index === 4 ? 'SONRAKİ ADIM' : `AŞAMA ${stage.index + 1}`}</span>
                  <span className="text-[#a8936b]">{stage.firstTier}–{stage.lastTier}</span>
                </div>
              </React.Fragment>
            ))}
            {/* SVG Bezier Prerequisite Dependency Curves */}
            <svg
              aria-hidden="true"
              data-testid="fullscreen-tech-svg-connectors"
              width={layoutData.totalCanvasW}
              height={layoutData.totalCanvasH}
              className="absolute inset-0 pointer-events-none z-10"
            >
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
                    ? 2.2
                    : c.status === 'QUEUED'
                    ? 1.9
                    : c.status === 'UNLOCKED'
                    ? 1.55
                    : 1.25;
                const opacity =
                  c.status === 'PREVIEW' || c.status === 'QUEUED'
                    ? 0.92
                    : c.status === 'UNLOCKED'
                    ? 0.72
                    : c.status === 'AVAILABLE'
                    ? 0.56
                    : 0.38;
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
                    />
                  </g>
                );
              })}
            </svg>

            {/* Technology Node Cards */}
            {Array.from(layoutData.nodeMap.values()).map((geo) => {
              const { tech } = geo;
              const denseCard = geo.h < 42;
              const nodeStage = getVisualTechColumn(tech.tier, totalTierCount) + 1;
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
              const artworkStrip = getTechArtworkStrip(tech, gameMode);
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
                  data-stage={nodeStage}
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
                      : 'bg-[#242424] border-[#66615a]/85 opacity-90 hover:border-[#a39a8b]'
                  } ${
                    isSelected
                      ? 'ring-2 ring-[#faf3e3] ring-offset-1 ring-offset-[#0b0907]'
                      : ''
                  }`}
                >
                  {/* AoH3 Top Title Strip + Status Icon + RP Cost / % */}
                  <div
                    className={`${isCompactViewport ? 'px-1 py-0.5 gap-1' : 'px-2 py-1 gap-1.5'} border-b flex items-center justify-between shrink-0 ${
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
                        : 'bg-[#333333]/90 border-[#77716a]/35'
                    }`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`${isCompactViewport ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-sm flex items-center justify-center shrink-0 ${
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
                            : 'bg-[#171717] text-[#b3ada5]'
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
                        className={`${geo.h < 28 ? 'text-[6px]' : geo.h < 42 ? 'text-[7px]' : layoutData.isCompact ? 'text-[8px]' : baseMetrics.titleCls} font-display font-bold ${prereqMet || isUnlocked || isActive || queuePos !== null || isInPreviewRoute ? 'text-[#faf3e3]' : 'text-slate-300'} leading-none truncate`}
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
                      className={`font-mono-num ${isCompactViewport ? 'text-[8px]' : 'text-[9.5px]'} font-extrabold leading-none shrink-0 ${
                        isUnlocked
                          ? 'text-emerald-300'
                          : isActive
                          ? 'text-sky-300'
                          : prereqMet
                          ? 'text-[#e0b86e]'
                          : 'text-[#b3ada5]'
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

                  {/* Four compact scene tiles echo the reference tree's illustrated research cards. */}
                  <div className="relative grid min-h-0 flex-1 grid-cols-4 gap-[3px] bg-[#070b15] p-[3px]">
                    {artworkStrip.map((artwork, index) => (
                      <div
                        key={`${tech.id}-art-${index}`}
                        className="relative min-w-0 overflow-hidden rounded-[3px]"
                        style={{ background: artwork.fallbackGradient }}
                      >
                        {!brokenArtworkIds[`${tech.id}-${index}`] && (
                          <img
                            src={artwork.src}
                            alt={index === 0 ? (tech.shortTitle ?? tech.name) : ''}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            referrerPolicy="no-referrer"
                            onError={() => markBroken(`${tech.id}-${index}`)}
                            style={{ objectPosition: artwork.objectPosition }}
                            className={`block h-full w-full object-cover transition-[filter] duration-300 ${
                              !prereqMet &&
                              !isUnlocked &&
                              !isActive &&
                              !isInPreviewRoute &&
                              queuePos === null
                                ? 'grayscale brightness-[0.58]'
                                : 'brightness-90'
                            }`}
                          />
                        )}
                      </div>
                    ))}
                    <div className="pointer-events-none absolute bottom-1 left-1.5 z-10 flex max-w-[68%] flex-wrap gap-0.5">
                      {getTechNodeUnlockChips(tech.id).slice(0, 2).map((chip) => (
                        <span
                          key={chip.label}
                          title={chip.title}
                          className={`${isCompactViewport ? 'px-0.5 text-[6px]' : 'px-1 text-[8px]'} rounded border py-[1px] font-bold leading-none shadow-sm ${chip.cls}`}
                        >
                          {chip.label}
                        </span>
                      ))}
                    </div>
                    <span className="pointer-events-none absolute bottom-1 right-1.5 z-10 max-w-[38%] truncate text-right font-mono-num text-[8px] font-bold leading-tight text-[#f3d48a] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {formatShortTechBadge(tech)}
                    </span>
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

      </div>
    </div>
  );
};
