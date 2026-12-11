import React, { useMemo } from "react";
import { AlertTriangle, GitBranch, Lock, Play, Sparkles } from "lucide-react";
import { GameModeId, Nation } from "../../../types/game";
import { FOCUS_BRANCH_META } from "../../../data/nationalFocusCatalog";
import {
  canStartNationalFocus,
  computeNationFocusModifiers,
  findNationalFocusDef,
  formatFocusRewardDetails,
  getNationalFocusCatalogForNation,
  type FormattedFocusEffectItem,
} from "../../../engine/nationalFocusEngine";
import { sound } from "../../../utils/soundEngine";

interface NationalFocusTreeSectionProps {
  playerNation: Nation;
  gameMode: GameModeId;
  onStartNationalFocus?: (focusId: string) => void;
  onOpenFocusTreeModal?: () => void;
}

const TONE_CLASSES: Record<FormattedFocusEffectItem["tone"], string> = {
  gold: "border-[#caa15a]/40 bg-[#1d160d] text-[#f4d484]",
  emerald: "border-emerald-500/35 bg-emerald-950/35 text-emerald-300",
  amber: "border-amber-500/35 bg-amber-950/35 text-amber-300",
  sky: "border-sky-500/35 bg-sky-950/35 text-sky-300",
  danger: "border-rose-500/45 bg-rose-950/40 text-rose-300",
};

export const NationalFocusTreeSection: React.FC<NationalFocusTreeSectionProps> = ({
  playerNation,
  gameMode,
  onStartNationalFocus,
  onOpenFocusTreeModal,
}) => {
  const allCatalog = useMemo(
    () => getNationalFocusCatalogForNation(playerNation.id, gameMode),
    [playerNation.id, gameMode]
  );

  const activeFocus = playerNation.activeNationalFocus ?? null;
  const activeDef = useMemo(
    () =>
      activeFocus
        ? findNationalFocusDef(playerNation.id, activeFocus.focusId, gameMode)
        : undefined,
    [activeFocus, playerNation.id, gameMode]
  );

  const completedIds = playerNation.completedFocusIds ?? [];
  const readyOptions = useMemo(
    () =>
      activeFocus
        ? []
        : allCatalog.filter(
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
          ),
    [allCatalog, activeFocus, playerNation.id, playerNation.completedFocusIds, gameMode]
  );

  const activeMods = useMemo(
    () => computeNationFocusModifiers(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const activeBonusTokens = useMemo(() => {
    const items: string[] = [];
    if (activeMods.productionMult !== 1) {
      const pct = Math.round((activeMods.productionMult - 1) * 100);
      items.push(`${pct > 0 ? "+" : ""}%${pct} Üretim`);
    }
    if (activeMods.militaryProdMult !== 1) {
      const pct = Math.round((activeMods.militaryProdMult - 1) * 100);
      items.push(`${pct > 0 ? "+" : ""}%${pct} Askerî Sanayi`);
    }
    if (activeMods.taxMult !== 1) {
      const pct = Math.round((activeMods.taxMult - 1) * 100);
      items.push(`${pct > 0 ? "+" : ""}%${pct} Vergi`);
    }
    if (activeMods.tradeMult !== 1) {
      const pct = Math.round((activeMods.tradeMult - 1) * 100);
      items.push(`${pct > 0 ? "+" : ""}%${pct} Ticaret`);
    }
    if (activeMods.constructionSpeedMult > 1) {
      items.push(`+%${Math.round((activeMods.constructionSpeedMult - 1) * 100)} İnşaat`);
    }
    if (activeMods.supplyCapMult > 1) {
      items.push(`+%${Math.round((activeMods.supplyCapMult - 1) * 100)} İkmal`);
    }
    if (activeMods.combatPowerBonus !== 0) {
      const pct = Math.round(activeMods.combatPowerBonus * 100);
      items.push(`${pct > 0 ? "+" : ""}%${pct} Savaş Gücü`);
    }
    if (activeMods.manpowerCapMult > 1) {
      items.push(`+%${Math.round((activeMods.manpowerCapMult - 1) * 100)} İG Tavanı`);
    }
    if (activeMods.researchMult > 1) {
      items.push(`+%${Math.round((activeMods.researchMult - 1) * 100)} Araştırma`);
    }
    if (activeMods.armyUpkeepMult < 1) {
      items.push(`-%${Math.round((1 - activeMods.armyUpkeepMult) * 100)} Ordu Bakımı`);
    }
    return items;
  }, [activeMods]);

  const progressPct =
    activeFocus && activeFocus.durationDays > 0
      ? Math.min(100, Math.round((activeFocus.progressDays / activeFocus.durationDays) * 100))
      : 0;

  return (
    <div data-testid="gov-focus-panel" className="space-y-2.5">
      {/* Active Focus & Fullscreen Branching Tree CTA */}
      <div
        data-testid="active-focus-banner"
        className="bg-[#14100c] border border-[#caa15a]/45 rounded-xl p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#caa15a]">
              Aktif Ulusal Odak
            </div>
            <h4 className="text-xs font-display font-bold text-[#f5ecd9] truncate mt-0.5">
              {activeDef ? activeDef.title : "Aktif Odak Seçilmedi"}
            </h4>
          </div>
          <div className="shrink-0 text-right font-mono-num tabular-nums">
            <div className="text-[10.5px] font-bold text-[#e0b86e]">
              {activeFocus
                ? `${activeFocus.progressDays}/${activeFocus.durationDays} Gün`
                : `${completedIds.length}/${allCatalog.length} Tamam`}
            </div>
            {activeDef && (
              <div className="text-[9.5px] text-[#b4a68c]">
                {FOCUS_BRANCH_META[activeDef.branch].label}
              </div>
            )}
          </div>
        </div>

        {activeDef && activeFocus && (
          <div className="space-y-1">
            <div className="h-2 w-full rounded-full bg-[#0d0a07] overflow-hidden border border-[#caa15a]/30">
              <div
                className="h-full bg-gradient-to-r from-[#caa15a] via-[#e4bd73] to-[#f7d894] transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="text-[10px] text-emerald-300/95 leading-snug">
              Tamamlandığında: {activeDef.effectSummary}
            </div>
          </div>
        )}

        {onOpenFocusTreeModal && (
          <button
            type="button"
            data-testid="open-focus-tree-modal-btn"
            onClick={() => {
              sound.playClick();
              onOpenFocusTreeModal();
            }}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14110e] text-xs font-extrabold flex items-center justify-center gap-2 shadow transition cursor-pointer"
          >
            <GitBranch className="w-4 h-4 shrink-0" />
            <span>Birleşik Odak Ağacını &amp; Riskleri Aç</span>
          </button>
        )}

        {activeBonusTokens.length > 0 && (
          <div className="pt-1 border-t border-[#caa15a]/20 flex items-center gap-1.5 flex-wrap text-[10px] text-[#e0b86e] font-mono-num tabular-nums">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>{activeBonusTokens.join(" · ")}</span>
          </div>
        )}
      </div>

      {/* Inline Quick Options Pool (Hazır Seçenekler & Sonuçları) */}
      <div className="bg-[#14100c] border border-[#caa15a]/30 rounded-xl p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/15 pb-1.5">
          <h4 className="text-[11px] font-display font-bold text-[#f3ead7]">
            Hazır Seçenek Havuzu ({readyOptions.length})
          </h4>
          <span className="text-[9.5px] text-[#a79980]">
            Sonuçlar &amp; Bedeller
          </span>
        </div>

        {readyOptions.length === 0 ? (
          <div className="text-[10.5px] text-[#b4a68c] py-1">
            {activeFocus
              ? "Aktif odak yürürlükte. Tam ekran Odak Ağacından tüm dalları ve sıradaki seçenekleri inceleyebilirsiniz."
              : "Tüm odaklar tamamlandı."}
          </div>
        ) : (
          <div className="space-y-2">
            {readyOptions.map((opt) => {
              const details = formatFocusRewardDetails(opt, gameMode);
              const badges = [
                ...details.instantItems,
                ...details.passiveItems,
                ...details.costItems,
              ];
              const startCheck = canStartNationalFocus(playerNation, opt.id, gameMode);
              return (
                <div
                  key={opt.id}
                  data-testid={`focus-card-${opt.id}`}
                  className="rounded-xl border border-[#caa15a]/35 bg-[#19140f] p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-bold text-[#caa15a]">
                        {FOCUS_BRANCH_META[opt.branch].label} · {opt.durationDays} Gün
                      </div>
                      <h5 className="text-[11.5px] font-display font-bold text-[#f4ead6] leading-snug">
                        {opt.title}
                      </h5>
                    </div>
                    {onStartNationalFocus && (
                      startCheck.ok ? (
                        <button
                          type="button"
                          data-testid={`focus-start-${opt.id}`}
                          onClick={() => {
                            sound.playClick();
                            onStartNationalFocus(opt.id);
                          }}
                          className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14110e] text-[10.5px] font-bold flex items-center gap-1 cursor-pointer tabular-nums"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Başlat</span>
                        </button>
                      ) : (
                        <span className="shrink-0 min-h-[34px] px-2 py-1 rounded-lg bg-[#221912] border border-rose-500/40 text-rose-300 text-[9.5px] font-bold flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>{opt.upfrontTreasuryCost} Altın</span>
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {badges.map((item, idx) => (
                      <span
                        key={`${opt.id}_r_${idx}`}
                        className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold font-mono-num tabular-nums ${TONE_CLASSES[item.tone]}`}
                      >
                        {item.value} {item.label}
                      </span>
                    ))}
                  </div>

                  {opt.riskWarning && (
                    <div className="rounded border border-rose-500/40 bg-rose-950/35 px-2 py-1 text-[9.5px] text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 shrink-0 text-rose-400" />
                      <span>
                        %{opt.riskWarning.chancePct} {opt.riskWarning.label} ({opt.riskWarning.penaltySummary})
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
