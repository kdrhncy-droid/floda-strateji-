import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minimize2, Maximize2, X } from "lucide-react";
import { GameModeId, Nation } from "../../types/game";
import {
  type NationalFocusBranch,
  type NationalFocusDef,
} from "../../data/nationalFocusCatalog";
import {
  canStartNationalFocus,
  computeNationFocusModifiers,
  findNationalFocusDef,
  getNationalFocusCatalogForNation,
} from "../../engine/nationalFocusEngine";
import { NationFlagCanvasBadge } from "../../map/nationFlagRenderer";
import { useAccessibleDialog } from "../../hooks/useAccessibleDialog";
import { cleanNationName } from "../../utils/formatters";
import { sound } from "../../utils/soundEngine";
import { NationalFocusInspectorPane } from "./focus/NationalFocusInspectorPane";
import { Hoi4UnifiedTreeCanvas } from "./focus/Hoi4UnifiedTreeCanvas";

export interface NationalFocusTreeModalProps {
  isOpen: boolean;
  playerNation: Nation | undefined;
  gameMode: GameModeId;
  onClose: () => void;
  onStartNationalFocus: (focusId: string) => void;
}

type TreeFilterMode = "ALL" | NationalFocusBranch;

const SHORT_BRANCH: Record<NationalFocusBranch, string> = {
  HISTORICAL: "Tarih",
  INDUSTRIAL: "Sanayi",
  DOCTRINE: "Doktrin",
  NAVAL_AIR: "Donanma",
  STATECRAFT: "Devlet",
};

export const NationalFocusTreeModal: React.FC<NationalFocusTreeModalProps> = ({
  isOpen,
  playerNation,
  gameMode,
  onClose,
  onStartNationalFocus,
}) => {
  const dialogRef = useAccessibleDialog(isOpen, onClose);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  const allCatalog = useMemo(
    () =>
      playerNation ? getNationalFocusCatalogForNation(playerNation.id, gameMode) : [],
    [playerNation, gameMode]
  );

  const hasHistorical = useMemo(
    () => allCatalog.some((f) => f.branch === "HISTORICAL"),
    [allCatalog]
  );

  const availableBranches = useMemo<NationalFocusBranch[]>(() => {
    const base: NationalFocusBranch[] = ["INDUSTRIAL", "DOCTRINE", "NAVAL_AIR", "STATECRAFT"];
    return hasHistorical ? ["HISTORICAL", ...base] : base;
  }, [hasHistorical]);

  const activeFocus = playerNation?.activeNationalFocus ?? null;
  const activeDef = useMemo(
    () =>
      playerNation && activeFocus
        ? findNationalFocusDef(playerNation.id, activeFocus.focusId, gameMode)
        : undefined,
    [playerNation, activeFocus, gameMode]
  );

  const [filterMode, setFilterMode] = useState<TreeFilterMode>("ALL");
  const [compactTree, setCompactTree] = useState<boolean>(true);
  const [selectedFocusId, setSelectedFocusId] = useState<string>(
    () => activeDef?.id ?? allCatalog[0]?.id ?? "focus_ind_workshops"
  );
  const [rightTab, setRightTab] = useState<"DETAILS" | "POOL">(() =>
    activeFocus ? "DETAILS" : "POOL"
  );

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!isOpen) return;

    if (justOpened) {
      if (activeFocus?.focusId) {
        setSelectedFocusId(activeFocus.focusId);
        setRightTab("DETAILS");
      } else {
        setRightTab("POOL");
      }
    }
    if (filterMode !== "ALL" && !availableBranches.includes(filterMode)) {
      setFilterMode("ALL");
    }
  }, [isOpen, activeFocus?.focusId, availableBranches, filterMode]);

  if (!isOpen || !playerNation) return null;

  const completedIds = playerNation.completedFocusIds ?? [];

  // Ready pool includes nodes whose prerequisites/exclusivity are satisfied
  // (ignoring temporary gold shortage so cards show cost status rather than disappearing).
  const readyPool = !activeFocus
    ? allCatalog.filter(
        (f) =>
          canStartNationalFocus(
            {
              id: playerNation.id,
              activeNationalFocus: null,
              completedFocusIds: playerNation.completedFocusIds,
              treasury: Number.MAX_SAFE_INTEGER,
            },
            f.id,
            gameMode
          ).ok
      )
    : [];

  const upcomingPool = activeFocus
    ? allCatalog.filter(
        (f) =>
          f.id !== activeFocus.focusId &&
          canStartNationalFocus(
            {
              id: playerNation.id,
              activeNationalFocus: null,
              completedFocusIds: playerNation.completedFocusIds,
              treasury: Number.MAX_SAFE_INTEGER,
            },
            f.id,
            gameMode
          ).ok
      )
    : [];

  const selectedDef = allCatalog.find((f) => f.id === selectedFocusId) ?? allCatalog[0];
  const selectedCheck = selectedDef
    ? canStartNationalFocus(playerNation, selectedDef.id, gameMode)
    : { ok: false, reason: "" };
  const selectedIsCompleted = selectedDef ? completedIds.includes(selectedDef.id) : false;
  const selectedIsRunning = selectedDef ? activeFocus?.focusId === selectedDef.id : false;

  const activeMods = computeNationFocusModifiers(playerNation, gameMode);
  const activeBonusSummary: string[] = [];
  if (activeMods.productionMult !== 1) {
    const pct = Math.round((activeMods.productionMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Üretim`);
  }
  if (activeMods.militaryProdMult !== 1) {
    const pct = Math.round((activeMods.militaryProdMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Askerî Sanayi`);
  }
  if (activeMods.combatPowerBonus !== 0) {
    const pct = Math.round(activeMods.combatPowerBonus * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Savaş Gücü`);
  }
  if (activeMods.supplyCapMult !== 1) {
    const pct = Math.round((activeMods.supplyCapMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} İkmal`);
  }
  if (activeMods.taxMult !== 1) {
    const pct = Math.round((activeMods.taxMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Vergi`);
  }
  if (activeMods.tradeMult !== 1) {
    const pct = Math.round((activeMods.tradeMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Ticaret`);
  }
  if (activeMods.researchMult !== 1) {
    const pct = Math.round((activeMods.researchMult - 1) * 100);
    activeBonusSummary.push(`${pct > 0 ? "+" : ""}%${pct} Araştırma`);
  }

  const activePct =
    activeFocus && activeFocus.durationDays > 0
      ? Math.min(100, Math.round((activeFocus.progressDays / activeFocus.durationDays) * 100))
      : 0;

  const focusNodeIntoView = (focusId: string) => {
    requestAnimationFrame(() => {
      const container = canvasScrollRef.current;
      const el = container?.querySelector(`[data-testid="tree-node-${focusId}"]`);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    });
  };

  const handleSelectNode = (node: NationalFocusDef) => {
    setSelectedFocusId(node.id);
    setRightTab("DETAILS");
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[120] bg-[#070504] flex items-center justify-center p-1 sm:p-2 [@media(max-height:540px)_and_(orientation:landscape)]:p-1"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Ulusal Odak Ağacı"
        data-testid="national-focus-tree-modal"
        tabIndex={-1}
        className="w-full max-w-[1360px] h-full max-h-[97dvh] sm:max-h-[94dvh] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[97dvh] bg-[#14100c] border border-[#caa15a]/50 rounded-xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden outline-none isolate"
      >
        {/* Top Modal Header */}
        <header className="shrink-0 px-2.5 sm:px-4 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 bg-[#0f0c09] border-b border-[#caa15a]/25 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 shrink-0 max-w-[34%] sm:max-w-[26%]">
            <NationFlagCanvasBadge
              nationId={playerNation.id}
              flagCode={playerNation.flagCode}
              color={playerNation.color}
              width={26}
              height={17}
            />
            <div className="min-w-0">
              <h2 className="text-[11px] sm:text-sm font-display font-bold text-[#f5ecd9] truncate">
                {cleanNationName(playerNation.name)} · Odak Ağacı
              </h2>
              <div className="text-[9.5px] font-mono-num text-[#c7b89c] tabular-nums truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                {activeDef && activeFocus
                  ? `Aktif: ${activeDef.title} (${activeFocus.progressDays}/${activeFocus.durationDays}g · %${activePct})`
                  : `${completedIds.length}/${allCatalog.length} Odak Tamamlandı · ${readyPool.length} Seçenek Hazır`}
              </div>
            </div>
          </div>

          {/* Branch Highlight Tabs inside the Unified Tree */}
          <div
            role="tablist"
            aria-label="Odak Ağacı Dalları"
            className="min-w-0 flex-1 flex items-center justify-start sm:justify-center gap-1 bg-[#18130e] p-0.5 rounded-lg border border-[#caa15a]/25 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === "ALL"}
              data-testid="modal-branch-tab-all"
              onClick={() => {
                sound.playClick();
                setFilterMode("ALL");
              }}
              className={`min-h-[30px] sm:min-h-[32px] px-2 py-0.5 rounded-md text-[10px] sm:text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterMode === "ALL"
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e]"
                  : "text-[#d5c8ae] hover:text-white"
              }`}
            >
              Tümü
            </button>
            {availableBranches.map((branch) => {
              const items = allCatalog.filter((f) => f.branch === branch);
              const done = items.filter((f) => completedIds.includes(f.id)).length;
              const isSelected = filterMode === branch;
              return (
                <button
                  key={branch}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`modal-branch-tab-${branch.toLowerCase()}`}
                  onClick={() => {
                    sound.playClick();
                    setFilterMode(branch);
                    const targetInBranch =
                      items.find((f) => f.id === activeFocus?.focusId) ??
                      items.find((f) => canStartNationalFocus(playerNation, f.id, gameMode).ok) ??
                      items[0];
                    if (targetInBranch) {
                      setSelectedFocusId(targetInBranch.id);
                      focusNodeIntoView(targetInBranch.id);
                    }
                  }}
                  className={`min-h-[30px] sm:min-h-[32px] px-2 py-0.5 rounded-md text-[10px] sm:text-[10.5px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e]"
                      : "text-[#d5c8ae] hover:text-white"
                  }`}
                >
                  <span>{SHORT_BRANCH[branch]}</span>
                  <span className="font-mono-num text-[9px] sm:text-[9.5px] opacity-80 tabular-nums">
                    {done}/{items.length}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="focus-tree-close-btn"
            aria-label="Kapat"
            onClick={onClose}
            className="shrink-0 min-h-[32px] min-w-[32px] rounded-lg bg-[#1b1510] hover:bg-[#2a2016] border border-[#caa15a]/35 text-[#f3ead7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Main 2-Pane Split: Left Unified HOI4 Canvas + Right Options Pool / Inspector */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row [@media(max-height:540px)_and_(orientation:landscape)]:flex-row overflow-hidden bg-[#0e0b08]">
          <section className="sm:w-[57%] lg:w-[67%] [@media(max-height:540px)_and_(orientation:landscape)]:w-[64%] min-h-0 flex flex-col bg-[#0e0b08] overflow-hidden">
            {/* Compact Tree Toolbar + Legend */}
            <div className="shrink-0 px-2.5 sm:px-3 py-1 bg-[#14100b] border-b border-[#caa15a]/15 flex items-center justify-between gap-2 text-[9.5px] text-[#a89a81]">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <span className="text-emerald-400 font-semibold">Yeşil: Tamam</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#f0c975] font-semibold">Sarı: Ortak Dal</span>
                <span aria-hidden="true">·</span>
                <span className="text-rose-300 font-semibold">&gt;&lt; Çatal / Kriz Riski</span>
              </div>

              <div className="hidden sm:flex [@media(max-height:540px)_and_(orientation:landscape)]:flex items-center gap-1.5 shrink-0 text-[9px] font-mono-num tabular-nums text-[#e0b86e]">
                <span className="rounded bg-[#241b11] border border-[#caa15a]/25 px-1.5 py-0.5">
                  {completedIds.length}/{allCatalog.length} tamam
                </span>
                {activeFocus && (
                  <span className="rounded bg-[#241b11] border border-[#caa15a]/25 px-1.5 py-0.5">
                    %{activePct} ilerleme
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="focus-tree-density-toggle"
                onClick={() => {
                  sound.playClick();
                  setCompactTree((prev) => !prev);
                }}
                className="shrink-0 min-h-[26px] px-2 py-0.5 rounded bg-[#1b150f] hover:bg-[#261d14] border border-[#caa15a]/25 text-[#dfd2b9] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {compactTree ? (
                  <>
                    <Maximize2 className="w-3 h-3" />
                    <span>Genişlet</span>
                  </>
                ) : (
                  <>
                    <Minimize2 className="w-3 h-3" />
                    <span>Sığdır</span>
                  </>
                )}
              </button>
            </div>

            {/* Pannable Unified Multi-Branch HOI4 Canvas */}
            <div
              ref={canvasScrollRef}
              data-testid="hoi4-focus-canvas"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                const el = canvasScrollRef.current;
                if (!el) return;
                dragStateRef.current = {
                  active: true,
                  moved: false,
                  startX: e.clientX,
                  startY: e.clientY,
                  scrollLeft: el.scrollLeft,
                  scrollTop: el.scrollTop,
                };
              }}
              onPointerMove={(e) => {
                const st = dragStateRef.current;
                const el = canvasScrollRef.current;
                if (!st?.active || !el) return;
                const dx = e.clientX - st.startX;
                const dy = e.clientY - st.startY;
                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) st.moved = true;
                el.scrollLeft = st.scrollLeft - dx;
                el.scrollTop = st.scrollTop - dy;
              }}
              onPointerUp={() => {
                dragStateRef.current = null;
              }}
              onPointerLeave={() => {
                dragStateRef.current = null;
              }}
              className="flex-1 min-h-0 overflow-auto overscroll-contain p-2 sm:p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 bg-[#0e0b08] cursor-grab active:cursor-grabbing select-none touch-pan-x touch-pan-y"
            >
              <Hoi4UnifiedTreeCanvas
                nodes={allCatalog}
                availableBranches={availableBranches}
                highlightedBranch={filterMode}
                playerNation={playerNation}
                gameMode={gameMode}
                selectedFocusId={selectedDef?.id ?? ""}
                compact={compactTree}
                onSelectNode={handleSelectNode}
              />
            </div>

            {activeBonusSummary.length > 0 && (
              <div className="shrink-0 px-3 py-1.5 border-t border-[#caa15a]/20 bg-[#15100b] text-[10px] text-[#e0b86e] font-mono-num tabular-nums overflow-x-auto whitespace-nowrap">
                Aktif Odak Bonusları: {activeBonusSummary.join(" · ")}
              </div>
            )}
          </section>

          {/* Right Pane: Seçenek Havuzu & Sonuçlar */}
          <NationalFocusInspectorPane
            rightTab={rightTab}
            onChangeRightTab={setRightTab}
            readyPool={readyPool}
            upcomingPool={upcomingPool}
            activeFocus={activeFocus}
            activeDef={activeDef}
            activePct={activePct}
            selectedDef={selectedDef}
            selectedCheck={selectedCheck}
            selectedIsCompleted={selectedIsCompleted}
            selectedIsRunning={selectedIsRunning}
            gameMode={gameMode}
            playerNation={playerNation}
            onSelectFromPool={(_branch, focusId) => {
              setSelectedFocusId(focusId);
              setRightTab("DETAILS");
              focusNodeIntoView(focusId);
            }}
            onStartNationalFocus={onStartNationalFocus}
          />
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
};
