import React from "react";
import { AlertTriangle, CheckCircle2, GitBranch, GitMerge, Lock, Play } from "lucide-react";
import { GameModeId, Nation } from "../../../types/game";
import {
  FOCUS_BRANCH_META,
  type NationalFocusBranch,
  type NationalFocusDef,
} from "../../../data/nationalFocusCatalog";
import { getNationalFocusCatalogForNation } from "../../../engine/nationalFocusEngine";
import {
  canStartNationalFocus,
  formatFocusRewardDetails,
  type FormattedFocusEffectItem,
} from "../../../engine/nationalFocusEngine";
import { sound } from "../../../utils/soundEngine";
import { getFocusArtworkUrl } from "./focusMediaCatalog";

export const FOCUS_TONE_CLASSES: Record<FormattedFocusEffectItem["tone"], string> = {
  gold: "border-[#caa15a]/40 bg-[#1d160d] text-[#f4d484]",
  emerald: "border-emerald-500/35 bg-emerald-950/35 text-emerald-300",
  amber: "border-amber-500/35 bg-amber-950/35 text-amber-300",
  sky: "border-sky-500/35 bg-sky-950/35 text-sky-300",
  danger: "border-rose-500/45 bg-rose-950/40 text-rose-300",
};

const POOL_ITEM_COLOR: Record<FormattedFocusEffectItem["tone"], string> = {
  gold: "text-[#f4d484]",
  emerald: "text-emerald-300",
  amber: "text-amber-300",
  sky: "text-sky-300",
  danger: "text-rose-300",
};

interface NationalFocusInspectorPaneProps {
  rightTab: "DETAILS" | "POOL";
  onChangeRightTab: (tab: "DETAILS" | "POOL") => void;
  readyPool: NationalFocusDef[];
  upcomingPool: NationalFocusDef[];
  activeFocus: Nation["activeNationalFocus"] | null;
  activeDef: NationalFocusDef | undefined;
  activePct: number;
  selectedDef: NationalFocusDef | undefined;
  selectedCheck: { ok: boolean; reason?: string };
  selectedIsCompleted: boolean;
  selectedIsRunning: boolean;
  gameMode: GameModeId;
  onSelectFromPool: (branch: NationalFocusBranch, focusId: string) => void;
  onStartNationalFocus: (focusId: string) => void;
  playerNation: Nation;
}

export const NationalFocusInspectorPane: React.FC<NationalFocusInspectorPaneProps> = ({
  rightTab,
  onChangeRightTab,
  readyPool,
  upcomingPool,
  activeFocus,
  activeDef,
  activePct,
  selectedDef,
  selectedCheck,
  selectedIsCompleted,
  selectedIsRunning,
  gameMode,
  onSelectFromPool,
  onStartNationalFocus,
  playerNation,
}) => {
  const selectedEffects = selectedDef
    ? formatFocusRewardDetails(selectedDef, gameMode)
    : { instantItems: [], passiveItems: [], costItems: [], strategicNotes: [] };
  const focusCatalog = getNationalFocusCatalogForNation(playerNation.id, gameMode);
  const poolDisplayCount = readyPool.length > 0 ? readyPool.length : upcomingPool.length;

  return (
    <aside className="sm:w-[43%] lg:w-[33%] [@media(max-height:540px)_and_(orientation:landscape)]:w-[36%] min-h-0 flex flex-col border-t sm:border-t-0 sm:border-l border-[#caa15a]/30 bg-[#16110c]">
      <div
        role="tablist"
        aria-label="Odak Detayı ve Seçenek Havuzu"
        className="shrink-0 grid grid-cols-2 gap-1 p-1.5 bg-[#0f0c09] border-b border-[#caa15a]/20"
      >
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === "POOL"}
          data-testid="focus-modal-pool-tab"
          onClick={() => {
            sound.playClick();
            onChangeRightTab("POOL");
          }}
          className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
            rightTab === "POOL"
              ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e]"
              : "text-[#d5c8ae] hover:text-white"
          }`}
        >
          Seçenek Havuzu ({poolDisplayCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rightTab === "DETAILS"}
          data-testid="focus-modal-details-tab"
          onClick={() => {
            sound.playClick();
            onChangeRightTab("DETAILS");
          }}
          className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
            rightTab === "DETAILS"
              ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e]"
              : "text-[#d5c8ae] hover:text-white"
          }`}
        >
          Seçili Odak &amp; Sonuçlar
        </button>
      </div>

      {rightTab === "POOL" ? (
        <div
          data-testid="focus-options-pool"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3 space-y-2"
        >
          {activeDef && activeFocus && (
            <div className="rounded-xl border border-[#f0c975]/60 bg-[#23190e] p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#f0c975] tabular-nums">
                <span>ŞU AN YÜRÜTÜLÜYOR</span>
                <span>
                  {activeFocus.progressDays}/{activeFocus.durationDays}g (%{activePct})
                </span>
              </div>
              <div className="text-xs font-display font-bold text-[#faf2df]">
                {activeDef.title}
              </div>
              <div className="text-[10px] text-emerald-300/95">{activeDef.effectSummary}</div>
            </div>
          )}

          {readyPool.length > 0 ? (
            readyPool.map((opt) => {
              const details = formatFocusRewardDetails(opt, gameMode);
              const allBadges = [
                ...details.instantItems,
                ...details.passiveItems,
                ...details.costItems,
              ];
              const startCheck = canStartNationalFocus(playerNation, opt.id, gameMode);
              return (
                <div
                  key={opt.id}
                  data-testid={`pool-option-${opt.id}`}
                  className="rounded-xl border border-[#caa15a]/40 hover:border-[#e0b86e] bg-[#1b150f] p-2 sm:p-2.5 space-y-1.5 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-9 h-9 rounded-full overflow-hidden border border-[#caa15a]/50 bg-[#120e09] shrink-0 mt-0.5">
                      <img
                        src={getFocusArtworkUrl(opt.id, opt.branch)}
                        alt={opt.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onSelectFromPool(opt.branch, opt.id);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-[9.5px] font-bold text-[#caa15a] truncate">
                        {opt.crossBranchSources && opt.crossBranchSources.length >= 2
                          ? "Ortak Dal · "
                          : ""}
                        {FOCUS_BRANCH_META[opt.branch].label} · {opt.durationDays} Gün
                      </div>
                      <div className="text-xs font-display font-bold text-[#f5ecd9] leading-snug">
                        {opt.title}
                      </div>
                      <p className="text-[10px] text-[#b8aa90] leading-snug line-clamp-2 mt-0.5">
                        {opt.subtitle}
                      </p>
                    </button>
                    {startCheck.ok ? (
                      <button
                        type="button"
                        data-testid={`pool-start-${opt.id}`}
                        onClick={() => {
                          sound.playClick();
                          onStartNationalFocus(opt.id);
                          onSelectFromPool(opt.branch, opt.id);
                        }}
                        className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14110e] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Başlat</span>
                      </button>
                    ) : (
                      <span className="shrink-0 min-h-[34px] px-2 py-1 rounded-lg bg-[#221912] border border-rose-500/40 text-rose-300 text-[9.5px] font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>{opt.upfrontTreasuryCost ? `${opt.upfrontTreasuryCost} Altın` : "Kilitli"}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold font-mono-num tabular-nums pt-0.5">
                    {allBadges.map((item, idx) => (
                      <span key={`${opt.id}_${idx}`} className={POOL_ITEM_COLOR[item.tone]}>
                        {item.value} {item.label}
                        {idx < allBadges.length - 1 && (
                          <span className="text-[#6e604c] ml-2" aria-hidden="true">
                            ·
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  {opt.riskWarning && (
                    <div className="rounded-md border border-rose-500/40 bg-rose-950/35 px-2 py-1 text-[9.5px] text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 shrink-0 text-rose-400" />
                      <span className="truncate">
                        %{opt.riskWarning.chancePct} Risk: {opt.riskWarning.label} (
                        {opt.riskWarning.penaltySummary})
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          ) : upcomingPool.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#b7a98f] px-0.5">
                Sıradaki Açık Seçenekler (Aktif Odak Bitince Açılır)
              </div>
              {upcomingPool.map((opt) => {
                const details = formatFocusRewardDetails(opt, gameMode);
                const allBadges = [
                  ...details.instantItems,
                  ...details.passiveItems,
                  ...details.costItems,
                ];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`pool-upcoming-${opt.id}`}
                    onClick={() => {
                      sound.playClick();
                      onSelectFromPool(opt.branch, opt.id);
                    }}
                    className="w-full text-left rounded-xl border border-[#caa15a]/25 hover:border-[#caa15a]/55 bg-[#15100c] p-2 sm:p-2.5 space-y-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-bold text-[#caa15a]">
                        {FOCUS_BRANCH_META[opt.branch].label} · {opt.durationDays} Gün
                      </span>
                      <span className="text-[9px] font-bold text-[#a89a81]">Sırada</span>
                    </div>
                    <div className="text-xs font-display font-bold text-[#e9dec8] leading-snug">
                      {opt.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold font-mono-num tabular-nums">
                      {allBadges.map((item, idx) => (
                        <span key={`${opt.id}_u_${idx}`} className={POOL_ITEM_COLOR[item.tone]}>
                          {item.value} {item.label}
                          {idx < allBadges.length - 1 && (
                            <span className="text-[#6e604c] ml-2" aria-hidden="true">
                              ·
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                    {opt.riskWarning && (
                      <div className="text-[9px] text-rose-300 font-semibold flex items-center gap-1 pt-0.5">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>%{opt.riskWarning.chancePct} {opt.riskWarning.label}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-[#caa15a]/25 bg-[#120e0a] p-3 text-center text-[11px] text-[#b4a58b]">
              Tüm ulusal odaklar tamamlandı.
            </div>
          )}
        </div>
      ) : (
        selectedDef && (
          <>
            <div
              data-testid="focus-selected-outcomes"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#d6ab5c]/75 bg-[#120e09] shrink-0 shadow-inner">
                  <img
                    src={getFocusArtworkUrl(selectedDef.id, selectedDef.branch)}
                    alt={selectedDef.title}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num text-[#caa15a] font-bold">
                    <span>{FOCUS_BRANCH_META[selectedDef.branch].label}</span>
                    <span>Süre: {selectedDef.durationDays} Gün</span>
                  </div>
                  <h3 className="text-[13px] sm:text-sm font-display font-bold text-[#faf2df] mt-0.5 leading-snug">
                    {selectedDef.title}
                  </h3>
                </div>
              </div>

              <div
                data-testid="inspector-focus-description"
                className="rounded-lg border border-[#caa15a]/25 bg-[#120e09] px-2.5 py-2 space-y-1.5"
              >
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#e0b86e]">
                  Bu Odak Ne Sağlar?
                </div>
                <p className="text-[11px] text-[#e8dcc4] leading-relaxed">
                  {selectedDef.subtitle}
                </p>
                {selectedEffects.strategicNotes.length > 0 && (
                  <ul className="space-y-1 pt-0.5 border-t border-[#caa15a]/15 text-[10px] text-[#cbbca0] leading-snug">
                    {selectedEffects.strategicNotes.map((note, idx) => (
                      <li key={`snote_${idx}`}>• {note}</li>
                    ))}
                  </ul>
                )}
              </div>

              {selectedDef.crossBranchSources && selectedDef.crossBranchSources.length >= 2 && (
                <div className="rounded-lg border border-[#f0c975]/45 bg-[#241a0d] px-2 py-1 text-[10px] text-[#f5d588] flex items-center gap-1.5">
                  <GitMerge className="w-3.5 h-3.5 shrink-0 text-[#f0c975]" />
                  <span>
                    Ortak Dal Birleşimi:{" "}
                    {selectedDef.crossBranchSources
                      .map((b) => FOCUS_BRANCH_META[b].label)
                      .join(" + ")}
                  </span>
                </div>
              )}

              {selectedDef.mutuallyExclusiveGroup && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2 py-1 text-[10px] text-amber-200 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span>
                    Seçenek Çatalı (&gt;&lt;): Seçilirse aynı sıradaki diğer yol kilitlenir.
                  </span>
                </div>
              )}

              {selectedDef.prerequisites.length > 0 && (
                <div className="rounded-lg border border-[#caa15a]/30 bg-[#19130d] px-2 py-1.5 space-y-1">
                  <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#b7a98f]">
                    Ön Koşul ve Yol Durumu
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {selectedDef.prerequisites.map((prerequisiteId) => {
                      const prerequisite = focusCatalog.find((focus) => focus.id === prerequisiteId);
                      const isDone = playerNation.completedFocusIds?.includes(prerequisiteId) ?? false;
                      return (
                        <span
                          key={prerequisiteId}
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${
                            isDone
                              ? "border-emerald-500/40 bg-emerald-950/35 text-emerald-300"
                              : "border-amber-500/35 bg-amber-950/25 text-amber-200"
                          }`}
                          title={prerequisite?.title ?? prerequisiteId}
                        >
                          {isDone ? "✓ " : "○ "}{prerequisite?.title ?? prerequisiteId}
                        </span>
                      );
                    })}
                  </div>
                  {selectedDef.prerequisiteGroups && selectedDef.prerequisiteGroups.length > 0 && (
                    <div className="text-[9px] text-[#c7b99e]">
                      Gruplar birlikte gerekir; aynı grup içindeki seçeneklerden biri yeterlidir.
                    </div>
                  )}
                </div>
              )}

              {selectedEffects.instantItems.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-[#b7a98f]">
                    Tamamlandığında Anlık Kazanımlar
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {selectedEffects.instantItems.map((item, idx) => (
                      <div
                        key={`inst_${idx}`}
                        className={`rounded-lg border px-2 py-1 ${FOCUS_TONE_CLASSES[item.tone]}`}
                      >
                        <div className="text-[9px] sm:text-[9.5px] opacity-85 truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] sm:text-xs font-mono-num font-extrabold tabular-nums">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedEffects.passiveItems.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-[#b7a98f]">
                    Kalıcı Devlet Bonusları
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {selectedEffects.passiveItems.map((item, idx) => (
                      <div
                        key={`pas_${idx}`}
                        className={`rounded-lg border px-2 py-1 ${FOCUS_TONE_CLASSES[item.tone]}`}
                      >
                        <div className="text-[9px] sm:text-[9.5px] opacity-85 truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] sm:text-xs font-mono-num font-extrabold tabular-nums">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedEffects.costItems.length > 0 && (
                <div className="space-y-1" data-testid="inspector-costs-section">
                  <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    Kesin Bedeller &amp; Eksi Etkiler
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {selectedEffects.costItems.map((item, idx) => (
                      <div
                        key={`cost_${idx}`}
                        className={`rounded-lg border px-2 py-1 ${FOCUS_TONE_CLASSES[item.tone]}`}
                      >
                        <div className="text-[9px] sm:text-[9.5px] opacity-85 truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] sm:text-xs font-mono-num font-extrabold tabular-nums">
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedDef.riskWarning && (
                <div
                  data-testid="inspector-risk-warning"
                  className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-rose-200">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>Olası Kriz Riski: {selectedDef.riskWarning.label}</span>
                    </span>
                    <span className="font-mono-num tabular-nums px-1.5 py-0.5 rounded bg-rose-900/70 text-rose-100">
                      %{selectedDef.riskWarning.chancePct} İhtimal
                    </span>
                  </div>
                  <div className="text-[11px] font-display font-bold text-[#ffe4e6]">
                    {selectedDef.riskWarning.title}
                  </div>
                  <div className="text-[10px] font-mono-num font-semibold text-rose-300 tabular-nums">
                    Tetiklenirse: {selectedDef.riskWarning.penaltySummary}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 p-2 sm:p-3 border-t border-[#caa15a]/25 bg-[#0f0c09]">
              {selectedIsCompleted ? (
                <div className="min-h-[38px] rounded-xl bg-emerald-950/45 border border-emerald-500/45 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Tamamlandı · Kalıcı Etkiler Devrede</span>
                </div>
              ) : selectedIsRunning && activeFocus ? (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10.5px] font-mono-num text-[#f0c975] font-bold tabular-nums">
                    <span>Yürürlükte</span>
                    <span>
                      {activeFocus.progressDays}/{activeFocus.durationDays} Gün (%{activePct})
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#1a140e] overflow-hidden border border-[#caa15a]/30">
                    <div
                      className="h-full bg-gradient-to-r from-[#caa15a] to-[#f7d894]"
                      style={{ width: `${activePct}%` }}
                    />
                  </div>
                </div>
              ) : selectedCheck.ok ? (
                <button
                  type="button"
                  data-testid={`modal-focus-start-${selectedDef.id}`}
                  onClick={() => {
                    sound.playClick();
                    onStartNationalFocus(selectedDef.id);
                  }}
                  className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14110e] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer tabular-nums"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    Bu Odağı Başlat · {selectedDef.durationDays} Gün
                    {selectedDef.upfrontTreasuryCost
                      ? ` (-${selectedDef.upfrontTreasuryCost} Altın)`
                      : ""}
                  </span>
                </button>
              ) : (
                <div className="min-h-[36px] rounded-xl bg-[#18130e] border border-[#caa15a]/25 px-3 py-1.5 text-[11px] text-[#b4a58b] flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-[#caa15a]" />
                  <span>{selectedCheck.reason || "Kilitli"}</span>
                </div>
              )}
            </div>
          </>
        )
      )}
    </aside>
  );
};
