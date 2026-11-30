import React from "react";
import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Info,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { GameModeId, Nation, TechDefinition } from "../../../types/game";
import { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import {
  computeResearchAcademyInvestmentCost,
  getNationLegacyPoints,
} from "../../../engine/civilizationLegacyEngine";
import { getTechArtwork } from "../techArtwork";
import { getTechUnlockThumbnails } from "../techUnlockIcons";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { TechComputedMeta } from "./techTreeConfig";

export const TechHoldPopover: React.FC<{
  popoverTech: TechDefinition | null;
  popoverState: TechComputedMeta | null;
  gameMode?: GameModeId;
  brokenArtworkIds: Record<string, boolean>;
}> = ({
  popoverTech,
  popoverState,
  gameMode = "EMPIRES_1440",
  brokenArtworkIds,
}) => {
  if (!popoverTech || !popoverState) return null;
  const unlockThumbs = getTechUnlockThumbnails(popoverTech, gameMode);

  return (
    <div
      data-testid="aoh3-tech-hold-popover"
      role="tooltip"
      className="fixed left-1/2 top-4 sm:top-8 -translate-x-1/2 z-[80] w-[min(92vw,420px)] pointer-events-none rounded-xl overflow-hidden bg-[#14100c]/98 border-2 border-[#caa15a]/80 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
    >
      <div
        className="relative h-24 sm:h-28 w-full overflow-hidden"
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

        <div className="absolute bottom-2 left-3 right-3">
          <h4 className="font-display text-base font-extrabold text-[#f7efe0] leading-tight drop-shadow">
            {popoverTech.name}
          </h4>
        </div>
      </div>

      <div className="p-3.5 space-y-2.5">
        <div className="text-xs font-bold text-[#e0b86e] leading-snug">
          {popoverTech.effectLabel}
        </div>

        {/* AoH3-style Unlocks Row */}
        <div className="flex items-center gap-2">
          {unlockThumbs.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-1.5 rounded-md bg-[#1b150f] border border-[#caa15a]/30 pr-2 overflow-hidden min-w-0"
            >
              <img
                src={u.asset.src}
                alt={u.label}
                referrerPolicy="no-referrer"
                className="w-7 h-7 object-cover shrink-0"
              />
              <span className="text-[10px] text-[#e5d9c3] font-medium truncate">
                {u.label}
              </span>
            </div>
          ))}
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
              <span className="text-emerald-300 font-bold">
                %{popoverState.pct} · ~{popoverState.estMonths.toFixed(1)} Ay (
                {popoverState.estDays}g)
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
  );
};

export const TechResearchSummaryHeader: React.FC<{
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  activeTech: TechDefinition | null;
  activePct: number;
  activeEstDays: number;
  activeEstMonths: number;
  dailyResearchRate: number;
  monthlyGain: number;
  monthlyCap: number;
  effectiveMonthly: number;
  capPct: number;
  unspentAdvantagePoints: number;
  isAutoResearchOn: boolean;
  showCapDetails: boolean;
  setShowCapDetails: React.Dispatch<React.SetStateAction<boolean>>;
  brokenArtworkIds: Record<string, boolean>;
  onOpenAdvantages?: () => void;
  onToggleAutoResearch?: () => void;
  onCancelResearch?: () => void;
  onUpdateBudget?: (
    category: "military" | "economy" | "research" | "welfare",
    value: number
  ) => void;
  onInvestInResearchAcademy?: () => void;
}> = ({
  playerNation,
  playerEconomy,
  activeEstDays,
  activeEstMonths,
  dailyResearchRate,
  monthlyGain,
  monthlyCap,
  effectiveMonthly,
  capPct,
  unspentAdvantagePoints,
  isAutoResearchOn,
  showCapDetails,
  setShowCapDetails,
  onOpenAdvantages,
  onToggleAutoResearch,
  onCancelResearch,
  onUpdateBudget,
  onInvestInResearchAcademy,
}) => {
  const activeProj = playerNation.activeResearch;
  const researchProfile = playerEconomy.researchProfile;
  const academyInvest = computeResearchAcademyInvestmentCost(playerNation);
  const availLegacy = getNationLegacyPoints(playerNation);
  const canInvestAcademy =
    Boolean(onInvestInResearchAcademy) &&
    academyInvest.currentTier < academyInvest.maxTier &&
    playerNation.treasury >= academyInvest.goldCost &&
    availLegacy >= academyInvest.legacyCost;

  return (
    <>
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
                +{effectiveMonthly.toFixed(1)} / Maks. {monthlyCap.toFixed(1)}{" "}
                Aylık Araştırma
              </span>
              {activeProj && (
                <span className="text-[11px] font-semibold text-[#f3ead7]">
                  · Tahmini Bitiş: ~{activeEstMonths.toFixed(1)} Ay (
                  {activeEstDays} Gün)
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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

            {onOpenAdvantages && (
              <button
                type="button"
                data-testid="tech-open-advantages-btn"
                onClick={onOpenAdvantages}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors shrink-0 cursor-pointer ${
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
        </div>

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
              <strong className="text-[#f3ead7]">
                +{monthlyGain.toFixed(1)}/ay
              </strong>{" "}
              (Günlük +{dailyResearchRate.toFixed(2)} RP)
            </span>
            <div className="flex items-center gap-2">
              {researchProfile?.isCapped ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-sans font-bold">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>
                    Üst sınıra ulaşıldı (+{(monthlyGain - monthlyCap).toFixed(1)}{" "}
                    taşma)
                  </span>
                </span>
              ) : (
                <span>
                  Tavan Kullanımı:{" "}
                  <strong className="text-[#e0b86e]">%{capPct}</strong>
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

        {researchProfile && showCapDetails && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-[#caa15a]/20 text-[10.5px] landscape-left-single-col">
            <div className="rounded-lg bg-[#120e0a] border border-[#caa15a]/20 p-2 space-y-1">
              <div className="font-bold text-[#e0b86e]">
                Aylık Üretim Kaynakları
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Bütçe Yatırımı (%{playerNation.budget.research})</span>
                <span className="text-[#f3ead7]">
                  +{researchProfile.budgetContribution.toFixed(1)}
                </span>
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>Bilim Binaları &amp; İl Gelişimi</span>
                <span className="text-[#f3ead7]">
                  +
                  {(
                    researchProfile.buildingsContribution +
                    researchProfile.developmentAndStabilityContribution
                  ).toFixed(1)}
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
              <div className="font-bold text-[#e0b86e]">
                Üst Sınırı Neler Artırır?
              </div>
              <div className="flex justify-between text-[#c5b79e] font-mono-num">
                <span>
                  Başkent Gelişimi (Sv.{researchProfile.capitalLevel})
                </span>
                <span className="text-[#f3ead7]">
                  +{researchProfile.capBreakdown.capitalLevelBonus}
                </span>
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

        {/* AoH3-style Research & Academy Investment Section */}
        {onInvestInResearchAcademy && (
          <div
            data-testid="aoh3-research-investment-card"
            className="pt-2 border-t border-[#caa15a]/25 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-bold text-[#f3ead7] flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-[#e0b86e] shrink-0" />
                <span>
                  Teknoloji &amp; Akademi Yatırımı (Kademe {academyInvest.currentTier}/
                  {academyInvest.maxTier})
                </span>
              </div>
              <div className="text-[10px] font-mono-num text-[#b8a990]">
                Her kademe kalıcı <span className="text-emerald-400 font-bold">+3,5 Aylık Bilim</span> ve{" "}
                <span className="text-[#e0b86e] font-bold">+6 Tavan</span> sağlar
              </div>
            </div>

            <button
              type="button"
              data-testid="aoh3-invest-research-btn"
              disabled={!canInvestAcademy}
              onClick={onInvestInResearchAcademy}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-[11px] font-bold font-mono-num flex items-center gap-1.5 border transition-colors shrink-0 ${
                academyInvest.currentTier >= academyInvest.maxTier
                  ? "bg-[#1f1912] border-[#e0b86e]/40 text-[#e0b86e] cursor-default"
                  : canInvestAcademy
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow cursor-pointer hover:brightness-105"
                  : "bg-[#120e0a] border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed"
              }`}
            >
              {academyInvest.currentTier >= academyInvest.maxTier ? (
                <span>Azami Kademe (10/10)</span>
              ) : (
                <span>
                  Yatırım Yap ({academyInvest.goldCost}A · {academyInvest.legacyCost}M)
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export const TechInspectorStrip: React.FC<{
  inspectedTech: TechDefinition | null;
  inspectedState: TechComputedMeta | null;
  gameMode?: GameModeId;
  brokenArtworkIds: Record<string, boolean>;
  hoverPopoverTechId: string | null;
  setHoverPopoverTechId: React.Dispatch<React.SetStateAction<string | null>>;
  onStartResearch: (techId: string) => void;
  onStartResearchRoute?: (techId: string) => void;
  onCancelResearch?: () => void;
  previewRouteStepsCount?: number;
}> = ({
  inspectedTech,
  inspectedState,
  gameMode = "EMPIRES_1440",
  brokenArtworkIds,
  hoverPopoverTechId,
  setHoverPopoverTechId,
  onStartResearch,
  onStartResearchRoute,
  onCancelResearch,
  previewRouteStepsCount = 0,
}) => {
  if (!inspectedTech || !inspectedState) return null;

  const canBuildAutoRoute =
    !inspectedState.isUnlocked &&
    !inspectedState.isActive &&
    !inspectedState.prereqMet &&
    Boolean(onStartResearchRoute) &&
    previewRouteStepsCount > 1;
  const unlockThumbs = getTechUnlockThumbnails(inspectedTech, gameMode);

  return (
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
                getTechArtwork(inspectedTech.artKey, inspectedTech.branch).src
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

      {/* AoH3-style Unlocks Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#b8a990] shrink-0">
          Açtıkları:
        </span>
        {unlockThumbs.map((u) => (
          <div
            key={u.id}
            className="flex items-center gap-1 rounded bg-[#110d09] border border-[#caa15a]/25 pr-1.5 overflow-hidden max-w-[140px]"
          >
            <img
              src={u.asset.src}
              alt={u.label}
              referrerPolicy="no-referrer"
              className="w-5 h-5 object-cover shrink-0"
            />
            <span className="text-[9.5px] text-[#e5d9c3] truncate">
              {u.label}
            </span>
          </div>
        ))}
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

        {inspectedState.isActive && onCancelResearch ? (
          <button
            type="button"
            data-testid="aoh3-inspector-action-btn"
            onClick={onCancelResearch}
            className="min-h-[38px] flex-1 px-3 py-1.5 rounded-xl bg-[#241b13] hover:bg-rose-950/70 text-[#f3ead7] hover:text-rose-200 border border-[#caa15a]/50 text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 shrink-0" />
            <span>Araştırmayı Duraklat</span>
          </button>
        ) : !inspectedState.isActive ? (
          <button
            type="button"
            data-testid="aoh3-inspector-action-btn"
            disabled={
              inspectedState.isUnlocked ||
              (!inspectedState.prereqMet && !canBuildAutoRoute)
            }
            onClick={() => {
              if (canBuildAutoRoute && onStartResearchRoute) {
                onStartResearchRoute(inspectedTech.id);
              } else {
                onStartResearch(inspectedTech.id);
              }
            }}
            className={`min-h-[38px] flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
              inspectedState.isUnlocked
                ? "bg-[#241c13] text-[#e0b86e] border border-[#e0b86e]/45 cursor-default"
                : inspectedState.prereqMet || canBuildAutoRoute
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] text-[#14110e] shadow-md"
                : "bg-[#120f0c] text-[#7c6f5c] border border-[#352b20] cursor-not-allowed"
            }`}
          >
            {inspectedState.isUnlocked ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Açıldı</span>
              </>
            ) : canBuildAutoRoute ? (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Otomatik Rota Kur ({previewRouteStepsCount} Adım)</span>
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
        ) : null}
      </div>
    </div>
  );
};
