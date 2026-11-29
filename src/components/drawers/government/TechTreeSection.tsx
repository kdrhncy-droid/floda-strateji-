import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  FlaskConical,
  Info,
  Landmark,
  LayoutGrid,
  List,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Swords,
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

interface BranchConfig {
  id: TechBranch;
  label: string;
  shortLabel: string;
  mainRowLabel: string;
  specRowLabel: string;
  color: string;
  borderTint: string;
  surfaceTint: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const BRANCH_CONFIGS: BranchConfig[] = [
  {
    id: "MILITARY",
    label: "Askerî Doktrin",
    shortLabel: "Askerî",
    mainRowLabel: "Kara & Ateş",
    specRowLabel: "Donanma & Lojistik",
    color: "#e0b86e",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Swords,
  },
  {
    id: "ECONOMY",
    label: "Ekonomi & Üretim",
    shortLabel: "Ekonomi",
    mainRowLabel: "Hazine & Sanayi",
    specRowLabel: "Tarım & Ticaret",
    color: "#d4ab62",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Coins,
  },
  {
    id: "ADMINISTRATION",
    label: "İdare & Devlet",
    shortLabel: "İdare",
    mainRowLabel: "Merkezi Devlet",
    specRowLabel: "Diplomasi & Hukuk",
    color: "#caa15a",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: Landmark,
  },
  {
    id: "SCIENCE",
    label: "Bilim & Çağ",
    shortLabel: "Bilim",
    mainRowLabel: "Akademi & Kuram",
    specRowLabel: "Tıp & Mühendislik",
    color: "#e6c785",
    borderTint: "rgba(202, 161, 90, 0.42)",
    surfaceTint: "rgba(202, 161, 90, 0.14)",
    Icon: FlaskConical,
  },
];

const ERA_COLUMNS_1440 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "1444 Erken Doktrin" },
  { tier: 2, title: "ÇAĞ II", subtitle: "1520 Teşkilat & Ocak" },
  { tier: 3, title: "ÇAĞ III", subtitle: "1600 İmparatorluk" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "1700 Cihan Hakimiyeti" },
  { tier: 5, title: "ÇAĞ V", subtitle: "1780 Altın Çağ" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "1830 Sanayi Şafağı" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "1890 Endüstri & Buhar" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "1945 Zırh & Hava" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "1985 Balistik Füze" },
  { tier: 10, title: "ÇAĞ X", subtitle: "2026 Nükleer Füze" },
];

const ERA_COLUMNS_1934 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "1934 Silahlanma" },
  { tier: 2, title: "ÇAĞ II", subtitle: "1935 Motorize Ordu" },
  { tier: 3, title: "ÇAĞ III", subtitle: "1937 Hava & Zırh" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "1938 Radar Ağı" },
  { tier: 5, title: "ÇAĞ V", subtitle: "1939 Yıldırım Harbi" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "1940 Topyekûn Savaş" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "1941 Ağır Zırhlılar" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "1943 Jet & Denizaltı" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "1944 Balistik Roket" },
  { tier: 10, title: "ÇAĞ X", subtitle: "1945 Atom Çağı" },
];

const ERA_COLUMNS_2026 = [
  { tier: 1, title: "ÇAĞ I", subtitle: "Temel Altyapı" },
  { tier: 2, title: "ÇAĞ II", subtitle: "Modernizasyon" },
  { tier: 3, title: "ÇAĞ III", subtitle: "Süper Güç" },
  { tier: 4, title: "ÇAĞ IV", subtitle: "İleri Teknoloji" },
  { tier: 5, title: "ÇAĞ V", subtitle: "Gelecek Çağı" },
  { tier: 6, title: "ÇAĞ VI", subtitle: "Uzay & Kuantum" },
  { tier: 7, title: "ÇAĞ VII", subtitle: "Hipersonik Ağ" },
  { tier: 8, title: "ÇAĞ VIII", subtitle: "Otonom Ordu" },
  { tier: 9, title: "ÇAĞ IX", subtitle: "Kıtalararası Füze" },
  { tier: 10, title: "ÇAĞ X", subtitle: "2026 Nükleer Füze" },
];

type TreeZoomLevel = 75 | 100 | 115;

const ZOOM_SPECS: Record<
  TreeZoomLevel,
  {
    minCanvasPx: number;
    railPx: number;
    colMinPx: number;
    cardHeightClass: string;
    titleClass: string;
  }
> = {
  75: {
    minCanvasPx: 1340,
    railPx: 108,
    colMinPx: 114,
    cardHeightClass: "h-[74px]",
    titleClass: "text-[10px]",
  },
  100: {
    minCanvasPx: 1640,
    railPx: 124,
    colMinPx: 140,
    cardHeightClass: "h-[88px]",
    titleClass: "text-[11px]",
  },
  115: {
    minCanvasPx: 1920,
    railPx: 136,
    colMinPx: 164,
    cardHeightClass: "h-[102px]",
    titleClass: "text-xs",
  },
};

function formatShortTechBadge(tech: TechDefinition): string {
  const firstSegment = tech.effectLabel.split("·")[0]?.trim() ?? tech.effectLabel;
  const compact = firstSegment
    .replace(/Muharebe Gücü/g, "Güç")
    .replace(/Ulusal Savunma Gücü/g, "Savunma")
    .replace(/Ulusal Savunma/g, "Savunma")
    .replace(/Deniz Muharebe Gücü/g, "Donanma")
    .replace(/Deniz Gücü/g, "Donanma")
    .replace(/Vergi Geliri/g, "Vergi")
    .replace(/Üretim Geliri/g, "Üretim")
    .replace(/İç Pazar Ticareti/g, "Ticaret")
    .replace(/Ticaret Geliri/g, "Ticaret")
    .replace(/Araştırma Hızı/g, "Bilim")
    .replace(/İnsan Gücü Tavanı/g, "İG Tavanı")
    .replace(/İnsan Gücü/g, "İG")
    .replace(/Nüfus Artışı/g, "Nüfus")
    .replace(/Asimilasyon Hızı/g, "Asim.")
    .replace(/İkmal Limiti/g, "İkmal")
    .replace(/Vasal Haraç Geliri/g, "Vasal")
    .replace(/Vasal Haracı/g, "Vasal")
    .replace(/Agresif Genişleme Kazanımı/g, "AE")
    .replace(/Çekirdek Dışı Huzursuzluk Artışı/g, "İsyan")
    .replace(/Günlük Enflasyon/g, "Enf.")
    .replace(/Günlük Huzursuzluk/g, "İsyan")
    .replace(/Günlük Diplomasi Puanı/g, "Dip.")
    .replace(/İnşa Süresi/g, "İnşa");
  const unlocksUnit = tech.effectLabel.includes("Nesil");
  return unlocksUnit ? `${compact} · +Birim` : compact;
}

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
  const researchProfile = playerEconomy.researchProfile;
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

  const computeTechMeta = (tech: TechDefinition) => {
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
      {/* Floating Illustrated Press-and-Hold / Hover Explanation Card */}
      {popoverTech && popoverState && (
        <div
          data-testid="aoh3-tech-hold-popover"
          role="tooltip"
          className="fixed left-1/2 top-4 sm:top-8 -translate-x-1/2 z-[80] w-[min(92vw,420px)] pointer-events-none rounded-2xl overflow-hidden bg-[#14100c]/98 border-2 border-[#caa15a]/80 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
        >
          {/* Popover Artwork Banner */}
          <div
            className="relative h-28 sm:h-32 w-full overflow-hidden"
            style={{
              background: getTechArtwork(popoverTech.artKey, popoverTech.branch)
                .fallbackGradient,
            }}
          >
            {!brokenArtworkIds[popoverTech.id] && (
              <img
                src={getTechArtwork(popoverTech.artKey, popoverTech.branch).src}
                alt={popoverTech.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                style={{
                  objectPosition: getTechArtwork(
                    popoverTech.artKey,
                    popoverTech.branch
                  ).objectPosition,
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#14100c] via-[#14100c]/45 to-black/35" />

            {/* Top Meta Kicker */}
            <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-mono-num">
              <span
                className="font-sans font-extrabold uppercase tracking-wider drop-shadow"
                style={{ color: popoverState.branchCfg.color }}
              >
                {popoverState.branchCfg.label} ·{" "}
                {(popoverTech.subRow ?? 0) === 0
                  ? popoverState.branchCfg.mainRowLabel
                  : popoverState.branchCfg.specRowLabel}
              </span>
              <span className="font-bold text-amber-200 drop-shadow shrink-0">
                ÇAĞ {popoverTech.tier}
              </span>
            </div>

            {/* Bottom Title over Artwork */}
            <div className="absolute bottom-2 left-3 right-3">
              <h4 className="font-display text-base font-extrabold text-[#f7efe0] leading-tight drop-shadow">
                {popoverTech.name}
              </h4>
            </div>
          </div>

          {/* Popover Gameplay Effect & Full Description */}
          <div className="p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-[#e0b86e] leading-snug">
              {popoverTech.effectLabel}
            </div>

            <p className="text-xs text-[#d6c9b2] leading-relaxed">
              {popoverTech.description}
            </p>

            <div className="pt-2 border-t border-[#caa15a]/25 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#b8a990]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#e0b86e] font-bold">
                  {popoverState.totalCost} RP
                </span>
                {popoverState.aot.penaltyPct > 0 && !popoverState.isUnlocked && (
                  <span className="text-amber-300 font-bold">
                    (+%{popoverState.aot.penaltyPct} Çağ Ötesi)
                  </span>
                )}
                <span>·</span>
                {popoverState.isUnlocked ? (
                  <span className="text-[#e0b86e] font-sans font-bold">
                    Araştırıldı
                  </span>
                ) : popoverState.isActive ? (
                  <span className="text-[#f3ead7] font-bold">
                    %{popoverState.pct} · ~{popoverState.estMonths.toFixed(1)} Ay ({popoverState.estDays}g)
                  </span>
                ) : (
                  <span>
                    ~{popoverState.estMonths.toFixed(1)} Ay ({popoverState.estDays}g)
                  </span>
                )}
              </div>

              {popoverState.prereqDef ? (
                <span
                  className={`font-sans text-[10.5px] font-semibold inline-flex items-center gap-1 truncate max-w-[200px] ${
                    popoverState.prereqMet ? "text-[#e0b86e]" : "text-rose-300"
                  }`}
                >
                  <AoH3GlyphSvg
                    name={popoverState.prereqMet ? "check" : "lock"}
                    className="w-3 h-3 shrink-0"
                  />
                  <span className="truncate">
                    {popoverState.prereqDef.shortTitle ?? popoverState.prereqDef.name}
                  </span>
                </span>
              ) : (
                <span className="font-sans text-[10.5px] text-[#a79880]">
                  Başlangıç Araştırması
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Monthly Research Gain, Cap & Tall-vs-Wide Info Card */}
      <div
        data-testid="monthly-research-cap-card"
        className="rounded-xl bg-[#16120e] border border-[#caa15a]/45 p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#f3ead7]">
              <FlaskConical className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              <span>Aylık Araştırma Kapasitesi &amp; Üst Sınır</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono-num">
              <span className="text-sm sm:text-base font-extrabold text-[#e0b86e]">
                +{effectiveMonthly.toFixed(1)} / Maks. {monthlyCap.toFixed(1)} Aylık Araştırma
              </span>
              {activeProj && (
                <span className="text-[11px] font-semibold text-[#f3ead7]">
                  · Tahmini Bitiş: ~{activeEstMonths.toFixed(1)} Ay ({activeEstDays} Gün)
                </span>
              )}
            </div>
          </div>

          {onOpenAdvantages && (
            <button
              type="button"
              data-testid="tech-open-advantages-btn"
              onClick={onOpenAdvantages}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors shrink-0 cursor-pointer ${
                unspentAdvantagePoints > 0
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14110e] shadow"
                  : "bg-[#1c1610] hover:bg-[#261d14] border-[#caa15a]/40 text-[#e0b86e]"
              }`}
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>Avantajlar</span>
              {unspentAdvantagePoints > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#14100c] text-[#e0b86e] font-mono-num text-[10px] font-extrabold leading-none">
                  +{unspentAdvantagePoints}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Cap Fill Bar */}
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
            <div
              className={`h-full transition-all ${
                researchProfile?.isCapped
                  ? "bg-gradient-to-r from-amber-500 to-amber-300"
                  : "bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]"
              }`}
              style={{ width: `${Math.max(4, capPct)}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] font-mono-num text-[#b8a990]">
            <span>
              Ham Üretim:{" "}
              <strong className="text-[#f3ead7]">+{monthlyGain.toFixed(1)}/ay</strong>{" "}
              (Günlük +{dailyResearchRate.toFixed(2)} RP)
            </span>
            <div className="flex items-center gap-2">
              {researchProfile?.isCapped ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-sans font-bold">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Üst sınıra ulaşıldı (+{(monthlyGain - monthlyCap).toFixed(1)} taşma)</span>
                </span>
              ) : (
                <span>
                  Tavan Kullanımı: <strong className="text-[#e0b86e]">%{capPct}</strong>
                </span>
              )}
              {researchProfile && (
                <button
                  type="button"
                  data-testid="tech-cap-details-toggle"
                  aria-expanded={showCapDetails}
                  onClick={() => setShowCapDetails((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1d1711] hover:bg-[#2a2117] border border-[#caa15a]/30 text-[10px] font-sans font-bold text-[#e0b86e] cursor-pointer"
                >
                  <span>{showCapDetails ? "Gizle" : "Detay"}</span>
                  {showCapDetails ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Breakdown: Production & What Raises the Cap */}
        {researchProfile && showCapDetails && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-[#caa15a]/20 text-[10.5px] landscape-left-single-col">
            <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/20 p-2 space-y-1">
              <div className="font-bold text-[#e0b86e]">Aylık Üretim Kaynakları</div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Bütçe Yatırımı (%{playerNation.budget.research})</span>
                <span className="text-[#f3ead7]">+{researchProfile.budgetContribution.toFixed(1)}</span>
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Bilim Binaları &amp; İl Gelişimi</span>
                <span className="text-[#f3ead7]">
                  +{(researchProfile.buildingsContribution + researchProfile.developmentAndStabilityContribution).toFixed(1)}
                </span>
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Dikey / Genişleme Dengesi</span>
                <span
                  className={
                    researchProfile.tallVsWideMultiplier < 0.99
                      ? "text-amber-300 font-bold"
                      : researchProfile.tallVsWideMultiplier > 1.01
                      ? "text-emerald-400 font-bold"
                      : "text-[#f3ead7]"
                  }
                >
                  ×{researchProfile.tallVsWideMultiplier.toFixed(2)}
                  {researchProfile.unassimilatedCount > 0
                    ? ` (${researchProfile.unassimilatedCount} asim. dışı)`
                    : ""}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/20 p-2 space-y-1">
              <div className="font-bold text-[#e0b86e]">Üst Sınırı Neler Artırır?</div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Başkent Gelişimi (Sv.{researchProfile.capitalLevel})</span>
                <span className="text-[#f3ead7]">+{researchProfile.capBreakdown.capitalLevelBonus}</span>
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Üniversite, Rasathane &amp; Reformlar</span>
                <span className="text-[#f3ead7]">
                  +{researchProfile.capBreakdown.buildingsAndReformsBonus.toFixed(0)}
                </span>
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Akademi Avantajı &amp; Sefer Kurumu</span>
                <span className="text-[#f3ead7]">
                  {researchProfile.capBreakdown.advantageBonus +
                    researchProfile.capBreakdown.startingTierBonus +
                    researchProfile.capBreakdown.difficultyBonus >=
                  0
                    ? "+"
                    : ""}
                  {(
                    researchProfile.capBreakdown.advantageBonus +
                    researchProfile.capBreakdown.startingTierBonus +
                    researchProfile.capBreakdown.difficultyBonus
                  ).toFixed(0)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Research Command Strip */}
      <div className="rounded-xl bg-[#16120e] border border-[#caa15a]/40 px-3 py-2 shadow-md space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Active Project Summary with Thumbnail */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className="w-11 h-9 rounded-lg overflow-hidden shrink-0 border border-[#caa15a]/45 relative"
              style={{
                background: activeTech
                  ? getTechArtwork(activeTech.artKey, activeTech.branch)
                      .fallbackGradient
                  : "rgba(202, 161, 90, 0.14)",
              }}
            >
              {activeTech && !brokenArtworkIds[activeTech.id] ? (
                <img
                  src={getTechArtwork(activeTech.artKey, activeTech.branch).src}
                  alt={activeTech.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#caa15a]">
                  <FlaskConical className="w-4 h-4" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#caa15a]">
                  {activeTech ? "Aktif Araştırma" : "Araştırma Beklemede"}
                </span>
                {activeTech && (
                  <span className="font-mono-num text-[11px] font-bold text-amber-200">
                    %{activePct} · ~{activeEstDays} Gün
                  </span>
                )}
              </div>
              <div className="text-sm font-display font-bold text-[#f3ead7] truncate">
                {activeTech
                  ? activeTech.name
                  : "Ağaçtan bir teknoloji seçin veya Otomatik Araştırmayı açın"}
              </div>
            </div>
          </div>

          {/* Single-Line Controls: Auto-Research Toggle + Boost + Pause + Budget */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto max-w-full">
            {onToggleAutoResearch && (
              <button
                type="button"
                data-testid="auto-research-toggle"
                aria-pressed={isAutoResearchOn}
                onClick={onToggleAutoResearch}
                title="Araştırmalar bittiğinde sıradaki teknolojiyi otomatik başlatır"
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isAutoResearchOn
                    ? "bg-[#251d14] border-[#e0b86e]/65 text-[#e0b86e] hover:bg-[#31261a]"
                    : "bg-[#1e1914] border-[#caa15a]/30 text-[#c5b79e] hover:text-white"
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Oto: {isAutoResearchOn ? "Açık" : "Kapalı"}</span>
              </button>
            )}

            {activeProj && onCancelResearch && (
              <button
                type="button"
                onClick={onCancelResearch}
                title="Mevcut araştırmayı ilerlemeyi koruyarak duraklat"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#211b15] hover:bg-rose-950/70 hover:text-rose-200 border border-[#caa15a]/25 text-[11px] font-semibold text-[#d8cbb5] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 shrink-0" />
                <span>Duraklat</span>
              </button>
            )}

            {onUpdateBudget && (
              <div className="flex items-center gap-1 bg-[#100d0a] px-2 py-1 rounded-lg border border-[#caa15a]/25">
                <span className="text-[10px] text-[#b8a990] mr-0.5 hidden sm:inline">
                  Bütçe
                </span>
                {[15, 30, 50].map((bVal) => (
                  <button
                    type="button"
                    key={bVal}
                    onClick={() => onUpdateBudget("research", bVal)}
                    className={`min-h-[26px] px-2 rounded text-[10px] font-mono-num font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      (playerNation.budget?.research || 15) === bVal
                        ? "bg-[#caa15a] text-[#14110e]"
                        : "text-[#c5b79e] hover:text-white hover:bg-white/5"
                    }`}
                  >
                    %{bVal}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Research Progress Bar */}
        {activeProj && activeTech && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#e0b86e] font-semibold truncate pr-2">
                {activeTech.effectLabel}
              </span>
              <span className="font-mono-num text-[#d8cbb5] shrink-0">
                {activeProj.progress.toFixed(1)} / {activeProj.totalCost} RP
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#0d0b08] border border-[#caa15a]/30 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#8f6a34] via-[#caa15a] to-[#f3ead7] transition-all duration-300"
                style={{ width: `${Math.max(3, activePct)}%` }}
              />
            </div>
          </div>
        )}
      </div>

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

      {/* Selected Technology Action Strip */}
      {inspectedTech && inspectedState && (
        <div
          data-testid="aoh3-tech-inspector"
          className="rounded-xl bg-[#17130f] border border-[#caa15a]/45 p-2.5 flex flex-col gap-2 shadow-md"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-[#caa15a]/40"
              style={{
                background: getTechArtwork(
                  inspectedTech.artKey,
                  inspectedTech.branch
                ).fallbackGradient,
              }}
            >
              {!brokenArtworkIds[inspectedTech.id] && (
                <img
                  src={
                    getTechArtwork(
                      inspectedTech.artKey,
                      inspectedTech.branch
                    ).src
                  }
                  alt={inspectedTech.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 space-y-0.5 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono-num text-[#b8a990]">
                <span
                  className="font-sans font-bold uppercase tracking-wider"
                  style={{ color: inspectedState.branchCfg.color }}
                >
                  {inspectedState.branchCfg.shortLabel}
                </span>
                <span>·</span>
                <span>Çağ {inspectedTech.tier}</span>
                <span>·</span>
                <span className="text-amber-300 font-bold">
                  {inspectedState.totalCost} RP
                </span>
                {!inspectedState.isUnlocked && inspectedState.aot.penaltyPct > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-amber-300 font-bold">
                      +%{inspectedState.aot.penaltyPct}
                    </span>
                  </>
                )}
                {!inspectedState.isUnlocked && (
                  <>
                    <span>·</span>
                    <span>~{inspectedState.estDays}g</span>
                  </>
                )}
              </div>

              <h4 className="text-xs font-display font-bold text-[#f3ead7] leading-tight line-clamp-1">
                {inspectedTech.name}
              </h4>
              <div className="text-[11px] font-semibold text-emerald-400 leading-tight line-clamp-1">
                {inspectedTech.effectLabel}
              </div>
              {inspectedState.prereqDef && (
                <div
                  className={`text-[10px] truncate ${
                    inspectedState.prereqMet ? "text-[#e0b86e]" : "text-rose-300"
                  }`}
                >
                  Ön Koşul:{" "}
                  {inspectedState.prereqDef.shortTitle ??
                    inspectedState.prereqDef.name}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setHoverPopoverTechId((prev) =>
                  prev === inspectedTech.id ? null : inspectedTech.id
                )
              }
              aria-label="Teknoloji açıklamasını göster"
              title="Basılı tutun veya dokunun: Tam açıklama"
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-colors shrink-0 cursor-pointer ${
                hoverPopoverTechId === inspectedTech.id
                  ? "bg-[#caa15a]/25 border-[#caa15a] text-[#f3ead7]"
                  : "bg-[#1d1711] border-[#caa15a]/30 text-[#d8cbb5] hover:text-white"
              }`}
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>Detay</span>
            </button>
            <button
              type="button"
              data-testid="aoh3-inspector-action-btn"
              disabled={
                inspectedState.isUnlocked ||
                inspectedState.isActive ||
                !inspectedState.prereqMet
              }
              onClick={() => handleStartResearch(inspectedTech.id)}
              className={`min-h-[38px] flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                inspectedState.isUnlocked
                  ? "bg-[#241c13] text-[#e0b86e] border border-[#e0b86e]/45 cursor-default"
                  : inspectedState.isActive
                  ? "bg-[#251d14] text-[#f3ead7] border border-[#caa15a]/60 cursor-default"
                  : inspectedState.prereqMet
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] text-[#14110e] shadow-md"
                  : "bg-[#120f0c] text-[#7c6f5c] border border-[#352b20] cursor-not-allowed"
              }`}
            >
              {inspectedState.isUnlocked ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Açıldı</span>
                </>
              ) : inspectedState.isActive ? (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Araştırılıyor (%{inspectedState.pct})</span>
                </>
              ) : !inspectedState.prereqMet ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Ön Koşul Gerekli</span>
                </>
              ) : inspectedState.savedProg > 0 ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Devam Et (%{inspectedState.pct})</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Araştırmaya Başla</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
