import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  Lock,
  Play,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import {
  GameModeId,
  Nation,
  TechBranch,
  TechDefinition,
} from "../../../types/game";
import { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import {
  calculateAheadOfTimePenalty,
  estimateResearchCompletion,
} from "../../../engine/researchAndAdvantagesEngine";
import { getTechArtwork } from "../techArtwork";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import {
  BRANCH_CONFIGS,
  ERA_COLUMNS_1440,
  ERA_COLUMNS_1934,
  ERA_COLUMNS_2026,
  formatShortTechBadge,
  TechComputedMeta,
  TreeZoomLevel,
  ZOOM_SPECS,
} from "./techTreeConfig";
import {
  TechHoldPopover,
  TechInspectorStrip,
  TechResearchSummaryHeader,
} from "./TechResearchSummaryHeader";

export interface TechTreeSectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  gameMode: GameModeId;
  tick?: number;
  activeTechTree: TechDefinition[];
  onUnlockTech: (techId: string) => void;
  onStartResearch?: (techId: string) => void;
  onCancelResearch?: () => void;
  onToggleAutoResearch?: () => void;
  onUpdateBudget?: (key: keyof Nation["budget"], value: number) => void;
  onInvestInResearchAcademy?: () => void;
  onOpenAdvantages?: () => void;
}

export const TechTreeSection: React.FC<TechTreeSectionProps> = ({
  playerNation,
  playerEconomy,
  gameMode,
  tick = 0,
  activeTechTree,
  onUnlockTech,
  onStartResearch,
  onCancelResearch,
  onToggleAutoResearch,
  onUpdateBudget,
  onInvestInResearchAcademy,
  onOpenAdvantages,
}) => {
  const [branchFilter, setBranchFilter] = useState<"ALL" | TechBranch>("ALL");
  const [selectedTechId, setSelectedTechId] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<TreeZoomLevel>(100);
  const [showCapDetails, setShowCapDetails] = useState(false);
  const [eraExpandOverrides, setEraExpandOverrides] = useState<
    Record<number, boolean>
  >({});
  const [userLayoutOverride, setUserLayoutOverride] = useState<
    "TREE" | "LIST" | null
  >(null);
  const [isMobileLandscape, setIsMobileLandscape] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-height: 540px) and (orientation: landscape)")
          .matches
      : false
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia(
      "(max-height: 540px) and (orientation: landscape)"
    );
    const sync = () => setIsMobileLandscape(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  const layoutMode: "TREE" | "LIST" =
    userLayoutOverride ?? (isMobileLandscape ? "LIST" : "TREE");

  // Press-and-hold (touch & mouse) + desktop mouse hover rich explanation popover
  const [holdPopoverTechId, setHoldPopoverTechId] = useState<string | null>(null);
  const [hoverPopoverTechId, setHoverPopoverTechId] = useState<string | null>(null);
  const [brokenArtworkIds, setBrokenArtworkIds] = useState<Record<string, boolean>>({});

  const holdTimerRef = useRef<number | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const holdTriggeredRef = useRef(false);
  const suppressHoverTechRef = useRef<string | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearHoldTimer();
      clearHoverTimer();
    };
  }, []);

  // Dismiss any active hold popover on global pointerup/blur so it can never get stuck
  useEffect(() => {
    if (!holdPopoverTechId) return;
    const handleGlobalRelease = () => {
      clearHoldTimer();
      setHoldPopoverTechId(null);
      setHoverPopoverTechId(null);
      pointerOriginRef.current = null;
    };
    window.addEventListener("pointerup", handleGlobalRelease);
    window.addEventListener("pointercancel", handleGlobalRelease);
    window.addEventListener("blur", handleGlobalRelease);
    return () => {
      window.removeEventListener("pointerup", handleGlobalRelease);
      window.removeEventListener("pointercancel", handleGlobalRelease);
      window.removeEventListener("blur", handleGlobalRelease);
    };
  }, [holdPopoverTechId]);

  const eraColumns =
    gameMode === "EMPIRES_1440"
      ? ERA_COLUMNS_1440
      : gameMode === "WW2_1934"
      ? ERA_COLUMNS_1934
      : ERA_COLUMNS_2026;

  const activeProj = playerNation.activeResearch;
  const activeTech = activeProj
    ? activeTechTree.find((t) => t.id === activeProj.techId) ?? null
    : null;
  const activePct = activeProj
    ? Math.min(
        100,
        Math.round((activeProj.progress / Math.max(1, activeProj.totalCost)) * 100)
      )
    : 0;
  const activeRemainingRP = activeProj
    ? Math.max(0, activeProj.totalCost - activeProj.progress)
    : 0;
  const dailyResearchRate = Math.max(0.25, playerEconomy.dailyResearch);
  const monthlyGain = playerEconomy.monthlyResearchGain ?? Number((dailyResearchRate * 30).toFixed(1));
  const monthlyCap = playerEconomy.maxMonthlyResearchCap ?? Math.max(monthlyGain, 120);
  const effectiveMonthly = playerEconomy.effectiveMonthlyResearch ?? Math.min(monthlyGain, monthlyCap);
  const activeEst = activeProj
    ? estimateResearchCompletion(activeRemainingRP, effectiveMonthly)
    : { days: 0, months: 0 };
  const activeEstDays = activeEst.days;
  const activeEstMonths = activeEst.months;
  const unspentAdvantagePoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );
  const capPct = Math.min(100, Math.round((effectiveMonthly / Math.max(1, monthlyCap)) * 100));

  const isAutoResearchOn = playerNation.autoResearch === true;

  const inspectedTech: TechDefinition | null = useMemo(() => {
    if (selectedTechId) {
      const found = activeTechTree.find((t) => t.id === selectedTechId);
      if (found) return found;
    }
    if (activeTech) return activeTech;
    const firstAvailable = activeTechTree.find(
      (t) =>
        !playerNation.unlockedTechs.includes(t.id) &&
        (!t.prerequisite || playerNation.unlockedTechs.includes(t.prerequisite))
    );
    return firstAvailable ?? activeTechTree[0] ?? null;
  }, [selectedTechId, activeTech, activeTechTree, playerNation.unlockedTechs]);

  const activePopoverTechId = holdPopoverTechId ?? hoverPopoverTechId;
  const popoverTech: TechDefinition | null = useMemo(() => {
    if (!activePopoverTechId) return null;
    return activeTechTree.find((t) => t.id === activePopoverTechId) ?? null;
  }, [activePopoverTechId, activeTechTree]);

  const computeTechMeta = (tech: TechDefinition): TechComputedMeta => {
    const isUnlocked = playerNation.unlockedTechs.includes(tech.id);
    const isActive = activeProj?.techId === tech.id;
    const prereqMet =
      !tech.prerequisite ||
      playerNation.unlockedTechs.includes(tech.prerequisite);
    const prereqDef = tech.prerequisite
      ? activeTechTree.find((t) => t.id === tech.prerequisite) ?? null
      : null;
    const aot = calculateAheadOfTimePenalty({
      tech,
      tick,
      gameMode,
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
      : Math.min(100, Math.round((currProg / Math.max(1, totalCost)) * 100));
    const remRp = Math.max(0, totalCost - currProg);
    const est = estimateResearchCompletion(remRp, effectiveMonthly);
    const branchCfg =
      BRANCH_CONFIGS.find((b) => b.id === tech.branch) ?? BRANCH_CONFIGS[0];

    return {
      isUnlocked,
      isActive,
      prereqMet,
      prereqDef,
      savedProg,
      currProg,
      totalCost,
      aot,
      pct,
      estDays: est.days,
      estMonths: est.months,
      branchCfg,
    };
  };

  const inspectedState = useMemo(
    () => (inspectedTech ? computeTechMeta(inspectedTech) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      inspectedTech,
      playerNation.unlockedTechs,
      playerNation.researchProgressByTech,
      activeProj,
      activeTechTree,
      effectiveMonthly,
      tick,
      gameMode,
    ]
  );

  const popoverState = useMemo(
    () => (popoverTech ? computeTechMeta(popoverTech) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      popoverTech,
      playerNation.unlockedTechs,
      playerNation.researchProgressByTech,
      activeProj,
      activeTechTree,
      effectiveMonthly,
      tick,
      gameMode,
    ]
  );

  const handleStartResearch = (techId: string) => {
    if (onStartResearch) {
      onStartResearch(techId);
    } else {
      onUnlockTech(techId);
    }
  };

  const handleNodePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    techId: string
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    clearHoldTimer();
    clearHoverTimer();
    holdTriggeredRef.current = false;
    pointerOriginRef.current = { x: e.clientX, y: e.clientY };

    holdTimerRef.current = window.setTimeout(() => {
      holdTriggeredRef.current = true;
      setHoldPopoverTechId(techId);
      setSelectedTechId(techId);
    }, 240);
  };

  const handleNodePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pointerOriginRef.current || holdTimerRef.current === null) return;
    const dx = Math.abs(e.clientX - pointerOriginRef.current.x);
    const dy = Math.abs(e.clientY - pointerOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearHoldTimer();
      pointerOriginRef.current = null;
    }
  };

  const handleNodePointerRelease = (techId: string) => {
    clearHoldTimer();
    clearHoverTimer();
    pointerOriginRef.current = null;
    if (holdTriggeredRef.current) {
      suppressHoverTechRef.current = techId;
      setHoldPopoverTechId(null);
      setHoverPopoverTechId(null);
    }
  };

  const handleNodePointerEnter = (
    e: React.PointerEvent<HTMLButtonElement>,
    techId: string
  ) => {
    if (e.pointerType !== "mouse") return;
    if (suppressHoverTechRef.current === techId) return;
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      setHoverPopoverTechId(techId);
    }, 220);
  };

  const handleNodePointerLeave = (techId: string) => {
    clearHoverTimer();
    if (suppressHoverTechRef.current === techId) {
      suppressHoverTechRef.current = null;
    }
    setHoverPopoverTechId((prev) => (prev === techId ? null : prev));
  };

  const visibleBranches =
    branchFilter === "ALL"
      ? BRANCH_CONFIGS
      : BRANCH_CONFIGS.filter((b) => b.id === branchFilter);

  const zoomSpec = ZOOM_SPECS[zoomLevel];

  return (
    <div className="space-y-2.5" data-testid="aoh3-research-screen">
      <TechHoldPopover
        popoverTech={popoverTech}
        popoverState={popoverState}
        brokenArtworkIds={brokenArtworkIds}
      />

      <TechResearchSummaryHeader
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        activeTech={activeTech}
        activePct={activePct}
        activeEstDays={activeEstDays}
        activeEstMonths={activeEstMonths}
        dailyResearchRate={dailyResearchRate}
        monthlyGain={monthlyGain}
        monthlyCap={monthlyCap}
        effectiveMonthly={effectiveMonthly}
        capPct={capPct}
        unspentAdvantagePoints={unspentAdvantagePoints}
        isAutoResearchOn={isAutoResearchOn}
        showCapDetails={showCapDetails}
        setShowCapDetails={setShowCapDetails}
        brokenArtworkIds={brokenArtworkIds}
        onOpenAdvantages={onOpenAdvantages}
        onToggleAutoResearch={onToggleAutoResearch}
        onCancelResearch={onCancelResearch}
        onUpdateBudget={onUpdateBudget}
        onInvestInResearchAcademy={onInvestInResearchAcademy}
      />

      {/* Branch Filters + Zoom Controls + Press-and-Hold Hint */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5">
          <button
            type="button"
            onClick={() => setBranchFilter("ALL")}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              branchFilter === "ALL"
                ? "bg-[#caa15a]/20 border-[#caa15a] text-[#f3ead7]"
                : "bg-[#15110d] border-[#caa15a]/20 text-[#b8a990] hover:text-white"
            }`}
          >
            Tümü ({activeTechTree.length})
          </button>
          {BRANCH_CONFIGS.map((br) => {
            const BranchIcon = br.Icon;
            const unlockedInBranch = activeTechTree.filter(
              (t) =>
                t.branch === br.id &&
                playerNation.unlockedTechs.includes(t.id)
            ).length;
            const totalInBranch = activeTechTree.filter(
              (t) => t.branch === br.id
            ).length;
            const isSelected = branchFilter === br.id;
            return (
              <button
                type="button"
                key={br.id}
                onClick={() => setBranchFilter(br.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? "bg-[#211b14] text-[#f3ead7]"
                    : "bg-[#15110d] border-[#caa15a]/20 text-[#b8a990] hover:text-white"
                }`}
                style={isSelected ? { borderColor: br.color } : undefined}
              >
                <BranchIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{br.shortLabel}</span>
                <span className="font-mono-num text-[10px] opacity-80">
                  {unlockedInBranch}/{totalInBranch}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div
            className="flex items-center gap-0.5 bg-[#120f0c] p-0.5 rounded-lg border border-[#caa15a]/25"
            role="group"
            aria-label="Teknoloji görünüm düzeni"
          >
            <button
              type="button"
              data-testid="tech-layout-list-btn"
              onClick={() => setUserLayoutOverride("LIST")}
              className={`min-h-[26px] px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                layoutMode === "LIST"
                  ? "bg-[#caa15a] text-[#14110e]"
                  : "text-[#b8a990] hover:text-white"
              }`}
            >
              <List className="w-3 h-3 shrink-0" />
              <span>Dikey Liste</span>
            </button>
            <button
              type="button"
              data-testid="tech-layout-tree-btn"
              onClick={() => setUserLayoutOverride("TREE")}
              className={`min-h-[26px] px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                layoutMode === "TREE"
                  ? "bg-[#caa15a] text-[#14110e]"
                  : "text-[#b8a990] hover:text-white"
              }`}
            >
              <LayoutGrid className="w-3 h-3 shrink-0" />
              <span>Ağaç</span>
            </button>
          </div>

          {layoutMode === "TREE" && (
            <>
              <span className="text-[10.5px] text-[#b8a990] whitespace-nowrap hidden sm:inline">
                Basılı tut: Açıklama
              </span>
              <div
                className="flex items-center gap-0.5 bg-[#120f0c] p-0.5 rounded-lg border border-[#caa15a]/25"
                aria-label="Ağaç yakınlaştırma"
              >
                <ZoomIn className="w-3 h-3 text-[#caa15a] mx-1 shrink-0" />
                {([75, 100, 115] as TreeZoomLevel[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomLevel(z)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold transition-colors cursor-pointer ${
                      zoomLevel === z
                        ? "bg-[#caa15a] text-[#14110e]"
                        : "text-[#b8a990] hover:text-white"
                    }`}
                  >
                    %{z}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {layoutMode === "LIST" ? (
        /* AoH3-Style Single-Column Vertical Technology List (Default in Mobile Landscape) */
        <div
          data-testid="aoh3-tech-vertical-list"
          className="space-y-2.5"
        >
          {eraColumns.map((col) => {
            const eraTechs = activeTechTree.filter(
              (t) =>
                t.tier === col.tier &&
                (branchFilter === "ALL" || t.branch === branchFilter)
            );
            if (eraTechs.length === 0) return null;
            const unlockedInEra = eraTechs.filter((t) =>
              playerNation.unlockedTechs.includes(t.id)
            ).length;
            const hasActiveInEra = eraTechs.some(
              (t) => playerNation.activeResearch?.techId === t.id
            );
            const hasPrereqMetInEra = eraTechs.some(
              (t) =>
                !playerNation.unlockedTechs.includes(t.id) &&
                (!t.prerequisite || playerNation.unlockedTechs.includes(t.prerequisite))
            );
            const defaultExpanded =
              col.tier <= 1 ||
              unlockedInEra > 0 ||
              hasActiveInEra ||
              hasPrereqMetInEra;
            const isEraExpanded =
              eraExpandOverrides[col.tier] ?? defaultExpanded;

            return (
              <div
                key={col.tier}
                className="rounded-xl bg-[#120e0a] border border-[#caa15a]/30 p-2.5 space-y-2"
              >
                <button
                  type="button"
                  data-testid={`tech-era-toggle-${col.tier}`}
                  aria-expanded={isEraExpanded}
                  onClick={() =>
                    setEraExpandOverrides((prev) => ({
                      ...prev,
                      [col.tier]: !isEraExpanded,
                    }))
                  }
                  className={`w-full flex items-center justify-between gap-2 text-left cursor-pointer ${
                    isEraExpanded ? "pb-1.5 border-b border-[#caa15a]/20" : ""
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    {isEraExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[#caa15a] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[#caa15a] shrink-0" />
                    )}
                    <div className="text-xs font-display font-bold text-[#e0b86e] truncate">
                      {col.title} · {col.subtitle}
                    </div>
                  </div>
                  <span className="font-mono-num text-[10.5px] font-bold text-[#c5b79e] shrink-0">
                    {unlockedInEra}/{eraTechs.length} Açık
                  </span>
                </button>

                {isEraExpanded && (
                <div className="grid grid-cols-1 gap-2">
                  {eraTechs.map((tech) => {
                    const st = computeTechMeta(tech);
                    const artwork = getTechArtwork(tech.artKey, tech.branch);
                    const isSelected = inspectedTech?.id === tech.id;
                    const BranchIcon = st.branchCfg.Icon;

                    return (
                      <div
                        key={tech.id}
                        data-testid={`tech-list-card-${tech.id}`}
                        onClick={() => setSelectedTechId(tech.id)}
                        className={`rounded-xl border p-2 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                          st.isUnlocked
                            ? "bg-[#1a150f] border-[#e0b86e]/65"
                            : st.isActive
                            ? "bg-[#221a11] border-[#f3ead7]/80"
                            : st.prereqMet
                            ? "bg-[#16120d] border-[#caa15a]/35 hover:border-[#e0b86e]"
                            : "bg-[#110e0a] border-[#3d3226]/65 opacity-70"
                        } ${
                          isSelected
                            ? "ring-1 ring-[#f6ecd7]"
                            : ""
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div
                            className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-[#caa15a]/35 relative"
                            style={{ background: artwork.fallbackGradient }}
                          >
                            {!brokenArtworkIds[tech.id] && (
                              <img
                                src={artwork.src}
                                alt={tech.name}
                                loading="lazy"
                                draggable={false}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenArtworkIds((prev) => ({
                                    ...prev,
                                    [tech.id]: true,
                                  }))
                                }
                                style={{ objectPosition: artwork.objectPosition }}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="shrink-0 inline-flex"
                                style={{ color: st.branchCfg.color }}
                              >
                                <BranchIcon className="w-3 h-3" />
                              </span>
                              <span className="text-xs font-display font-bold text-[#f3ead7] truncate">
                                {tech.name}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-[#e0b86e] font-semibold truncate">
                              {tech.effectLabel}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono-num text-[#b8a990]">
                              <span className="text-[#f3ead7] font-bold">
                                {st.totalCost} RP
                              </span>
                              {!st.isUnlocked && st.aot.penaltyPct > 0 && (
                                <span className="text-amber-300 font-bold">
                                  (+%{st.aot.penaltyPct})
                                </span>
                              )}
                              {!st.isUnlocked && (
                                <span>· ~{st.estMonths.toFixed(1)} Ay</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {st.isUnlocked ? (
                            <span className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#251d14] border border-[#e0b86e]/50 text-[#e0b86e] text-[10.5px] font-bold inline-flex items-center gap-1">
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Açık</span>
                            </span>
                          ) : st.isActive ? (
                            <span className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-300/60 text-amber-200 font-mono-num text-[10.5px] font-bold inline-flex items-center gap-1">
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>%{st.pct}</span>
                            </span>
                          ) : st.prereqMet ? (
                            <button
                              type="button"
                              data-testid={`tech-list-start-${tech.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartResearch(tech.id);
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] text-[11px] font-extrabold inline-flex items-center gap-1 shadow cursor-pointer"
                            >
                              <Play className="w-3 h-3 shrink-0" />
                              <span>Araştır</span>
                            </button>
                          ) : (
                            <span className="min-h-[36px] px-2 py-1 rounded-lg bg-[#18130e] border border-[#3d3226] text-[#8e806a] text-[10px] font-semibold inline-flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>Kilitli</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
      /* Grand Illustrated 96-Tech Horizontal Tree Canvas */
      <div
        data-testid="aoh3-tech-tree-canvas"
        className="rounded-xl bg-[#0f0c09] border border-[#caa15a]/45 p-2 sm:p-3 overflow-x-auto overflow-y-auto max-h-[25vh] sm:max-h-[37vh] landscape:max-h-[24vh] lg:landscape:max-h-[37vh] shadow-inner"
      >
        <div
          className="space-y-3"
          style={{ minWidth: `${zoomSpec.minCanvasPx}px` }}
        >
          {/* Era Column Headers (Çağ I -> Çağ X) */}
          <div
            className="grid gap-2.5 pb-2 border-b border-[#caa15a]/25 items-center bg-[#0f0c09]"
            style={{
              gridTemplateColumns: `${zoomSpec.railPx}px repeat(${eraColumns.length}, minmax(${zoomSpec.colMinPx}px, 1fr))`,
            }}
          >
            <div className="px-2 py-1 text-[10px] font-display font-bold uppercase tracking-wider text-[#b8a990]">
              Dal · Hat
            </div>
            {eraColumns.map((col) => (
              <div
                key={col.tier}
                className="px-2.5 py-1 rounded-lg bg-[#1a1510] border border-[#caa15a]/25 flex items-center justify-between gap-1"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-display font-extrabold text-amber-300 tracking-wide truncate">
                    {col.title}
                  </div>
                  <div className="text-[9px] text-[#a79880] truncate">
                    {col.subtitle}
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#caa15a] shrink-0">
                  {col.tier}
                </span>
              </div>
            ))}
          </div>

          {/* 4 Branch Clusters × 2 Parallel Tracks (40 Illustrated Cards) */}
          <div className="space-y-3">
            {visibleBranches.map((branch) => {
              const BranchIcon = branch.Icon;
              const branchTechs = activeTechTree.filter(
                (t) => t.branch === branch.id
              );
              const unlockedCount = branchTechs.filter((t) =>
                playerNation.unlockedTechs.includes(t.id)
              ).length;

              return (
                <div
                  key={branch.id}
                  data-testid={`aoh3-branch-row-${branch.id}`}
                  className="rounded-xl bg-[#14100c]/85 border p-2 space-y-2"
                  style={{ borderColor: branch.borderTint }}
                >
                  {([0, 1] as const).map((subRow) => {
                    const rowTechs = branchTechs.filter(
                      (t) => (t.subRow ?? 0) === subRow
                    );
                    const rowLabel =
                      subRow === 0
                        ? branch.mainRowLabel
                        : branch.specRowLabel;

                    return (
                      <div
                        key={`${branch.id}_row_${subRow}`}
                        className="grid gap-2.5 items-stretch"
                        style={{
                          gridTemplateColumns: `${zoomSpec.railPx - 16}px repeat(${eraColumns.length}, minmax(${zoomSpec.colMinPx}px, 1fr))`,
                        }}
                      >
                        {/* Compact Track Label Cell */}
                        <div className="rounded-lg px-2 py-1.5 bg-[#19140f] border border-[#caa15a]/15 flex flex-col justify-between">
                          {subRow === 0 ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: branch.surfaceTint,
                                  color: branch.color,
                                }}
                              >
                                <BranchIcon className="w-3 h-3" />
                              </span>
                              <span className="text-[10.5px] font-display font-bold text-[#f3ead7] truncate">
                                {branch.shortLabel}
                              </span>
                            </div>
                          ) : (
                            <span
                              className="text-[9.5px] font-bold uppercase tracking-wider truncate"
                              style={{ color: branch.color }}
                            >
                              Uzmanlık
                            </span>
                          )}

                          <div className="space-y-0.5">
                            <div className="text-[9.5px] text-[#c5b79e] leading-tight line-clamp-1">
                              {rowLabel}
                            </div>
                            {subRow === 0 && (
                              <div className="font-mono-num text-[9.5px] text-[#9f917a]">
                                <span
                                  className="font-bold"
                                  style={{ color: branch.color }}
                                >
                                  {unlockedCount}
                                </span>
                                /{branchTechs.length}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 10 Era Illustrated Tech Cards Connected Horizontally */}
                        {eraColumns.map((col) => {
                          const tierNum = col.tier;
                          const tech = rowTechs.find((t) => t.tier === tierNum);
                          if (!tech) {
                            return (
                              <div
                                key={tierNum}
                                className="rounded-lg border border-dashed border-[#caa15a]/15 bg-[#120e0b]/40"
                              />
                            );
                          }

                          const isUnlocked =
                            playerNation.unlockedTechs.includes(tech.id);
                          const isActive = activeProj?.techId === tech.id;
                          const savedProg = Math.max(
                            0,
                            Number(
                              playerNation.researchProgressByTech?.[tech.id] ?? 0
                            )
                          );
                          const cardAot = calculateAheadOfTimePenalty({
                            tech,
                            tick,
                            gameMode,
                          });
                          const cardTotalCost = isActive
                            ? activeProj?.totalCost ?? cardAot.effectiveCost
                            : cardAot.effectiveCost;
                          const hasSavedProg = !isActive && savedProg > 0;
                          const currProg = isActive
                            ? activeProj?.progress ?? 0
                            : savedProg;
                          const pct = isUnlocked
                            ? 100
                            : Math.min(
                                100,
                                Math.round(
                                  (currProg / Math.max(1, cardTotalCost)) * 100
                                )
                              );
                          const prereqMet =
                            !tech.prerequisite ||
                            playerNation.unlockedTechs.includes(
                              tech.prerequisite
                            );
                          const isSelected = inspectedTech?.id === tech.id;
                          const isHeld = holdPopoverTechId === tech.id;
                          const artwork = getTechArtwork(
                            tech.artKey,
                            tech.branch
                          );

                          return (
                            <div
                              key={tech.id}
                              className="relative flex items-center"
                            >
                              {/* Horizontal Prerequisite Connector Rail */}
                              {tierNum > 1 && (
                                <div
                                  aria-hidden="true"
                                  className={`absolute -left-2.5 top-1/2 -translate-y-1/2 w-2.5 h-[2px] ${
                                    isUnlocked
                                      ? "bg-[#e0b86e]"
                                      : isActive
                                      ? "bg-[#f3ead7]"
                                      : prereqMet
                                      ? "bg-[#caa15a]/70"
                                      : "bg-[#3d3226]/75"
                                  }`}
                                />
                              )}

                              <button
                                type="button"
                                data-testid={`tech-node-${tech.id}`}
                                onPointerDown={(e) =>
                                  handleNodePointerDown(e, tech.id)
                                }
                                onPointerMove={handleNodePointerMove}
                                onPointerUp={() =>
                                  handleNodePointerRelease(tech.id)
                                }
                                onPointerCancel={() =>
                                  handleNodePointerRelease(tech.id)
                                }
                                onPointerEnter={(e) =>
                                  handleNodePointerEnter(e, tech.id)
                                }
                                onPointerLeave={() =>
                                  handleNodePointerLeave(tech.id)
                                }
                                onContextMenu={(e) => e.preventDefault()}
                                onClick={() => {
                                  if (holdTriggeredRef.current) {
                                    holdTriggeredRef.current = false;
                                    return;
                                  }
                                  if (
                                    isSelected &&
                                    !isUnlocked &&
                                    !isActive &&
                                    prereqMet
                                  ) {
                                    handleStartResearch(tech.id);
                                  } else {
                                    setSelectedTechId(tech.id);
                                  }
                                }}
                                onDoubleClick={() => {
                                  if (!isUnlocked && !isActive && prereqMet) {
                                    handleStartResearch(tech.id);
                                  }
                                }}
                                style={{
                                  background: artwork.fallbackGradient,
                                }}
                                className={`group w-full ${zoomSpec.cardHeightClass} rounded-lg border text-left relative overflow-hidden select-none touch-pan-x touch-pan-y transition-all cursor-pointer ${
                                  isUnlocked
                                    ? "border-[#e0b86e]/90 shadow-sm shadow-[#caa15a]/15"
                                    : isActive
                                    ? "border-[#f3ead7] shadow-md shadow-[#caa15a]/25"
                                    : prereqMet
                                    ? "border-[#caa15a]/55 hover:border-[#ebd090]"
                                    : "border-[#3d3226]/80 opacity-65 hover:opacity-90"
                                } ${
                                  isSelected || isHeld
                                    ? "ring-2 ring-[#f6ecd7] ring-offset-1 ring-offset-[#0f0c09]"
                                    : ""
                                }`}
                              >
                                {/* Full-Bleed Historical Artwork */}
                                {!brokenArtworkIds[tech.id] && (
                                  <img
                                    src={artwork.src}
                                    alt={tech.shortTitle ?? tech.name}
                                    loading="eager"
                                    decoding="sync"
                                    draggable={false}
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      const el = e.currentTarget;
                                      if (!el.dataset.retried) {
                                        el.dataset.retried = "1";
                                        el.src = `${artwork.src}${
                                          artwork.src.includes("?") ? "&" : "?"
                                        }r=1`;
                                        return;
                                      }
                                      setBrokenArtworkIds((prev) => ({
                                        ...prev,
                                        [tech.id]: true,
                                      }));
                                    }}
                                    style={{
                                      objectPosition: artwork.objectPosition,
                                    }}
                                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ${
                                      !prereqMet && !isUnlocked && !isActive
                                        ? "grayscale-[55%] brightness-75"
                                        : isUnlocked
                                        ? "brightness-95"
                                        : "brightness-90"
                                    }`}
                                  />
                                )}

                                {/* Measured Dark Scrim for Crisp Title Legibility */}
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0 bg-gradient-to-t from-[#090705]/95 via-[#090705]/35 to-[#090705]/45"
                                />

                                {/* Top Row Over Image: Status Glyph + Compact RP / % */}
                                <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 z-10">
                                  <span
                                    className={`w-4 h-4 rounded-sm flex items-center justify-center ${
                                      isUnlocked
                                        ? "bg-[#251d14]/90 text-[#e0b86e]"
                                        : isActive
                                        ? "bg-[#2f2314]/90 text-[#f3ead7]"
                                        : prereqMet
                                        ? "bg-black/65 text-[#e8c682]"
                                        : "bg-black/75 text-[#8e806a]"
                                    }`}
                                  >
                                    {isUnlocked ? (
                                      <Check className="w-3 h-3" />
                                    ) : isActive ? (
                                      <Sparkles className="w-3 h-3" />
                                    ) : prereqMet ? (
                                      <Play className="w-2.5 h-2.5" />
                                    ) : (
                                      <Lock className="w-2.5 h-2.5" />
                                    )}
                                  </span>

                                  <span
                                    className={`font-mono-num text-[9.5px] font-extrabold px-1 py-0.5 rounded bg-black/65 leading-none inline-flex items-center ${
                                      isUnlocked
                                        ? "text-[#e0b86e]"
                                        : isActive
                                        ? "text-[#f3ead7]"
                                        : prereqMet
                                        ? "text-[#f3ead7]"
                                        : "text-[#8e806a]"
                                    }`}
                                  >
                                    {isUnlocked ? (
                                      <AoH3GlyphSvg
                                        name="check"
                                        className="w-2.5 h-2.5"
                                      />
                                    ) : isActive ? (
                                      `%${pct}`
                                    ) : (
                                      `${cardTotalCost}`
                                    )}
                                  </span>
                                </div>

                                {/* Small Crisp Title + Short Effect Badge Overlay on Bottom of Image */}
                                <div className="absolute bottom-1.5 left-1.5 right-1.5 z-10 space-y-0.5">
                                  <div
                                    className={`${zoomSpec.titleClass} font-display font-bold text-[#faf3e3] leading-tight line-clamp-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]`}
                                  >
                                    {tech.shortTitle ?? tech.name}
                                  </div>
                                  <div className="text-[9.5px] font-mono-num font-bold text-[#e0b86e] leading-none line-clamp-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                                    {formatShortTechBadge(tech)}
                                  </div>
                                </div>

                                {/* Embedded Bottom Progress Strip */}
                                {(isActive || hasSavedProg) && (
                                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-black/75 z-20">
                                    <div
                                      className={`h-full transition-all ${
                                        isActive
                                          ? "bg-amber-400"
                                          : "bg-amber-600/85"
                                      }`}
                                      style={{
                                        width: `${Math.max(6, pct)}%`,
                                      }}
                                    />
                                  </div>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      )}

      <TechInspectorStrip
        inspectedTech={inspectedTech}
        inspectedState={inspectedState}
        brokenArtworkIds={brokenArtworkIds}
        hoverPopoverTechId={hoverPopoverTechId}
        setHoverPopoverTechId={setHoverPopoverTechId}
        onStartResearch={handleStartResearch}
      />
    </div>
  );
};
