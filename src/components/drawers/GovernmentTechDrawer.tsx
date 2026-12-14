import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";
import { CommandDrawersProps } from "./drawerTypes";
import {
  computeNationTechMetrics,
  getNationModernizedTier,
  getNationUnlockedMilTier,
  getReformsForMode,
  getTechTreeForMode,
} from "../../data/world2026Data";
import {
  getNationLegacyPoints,
  getNationInvestmentMaxTier,
} from "../../engine/civilizationLegacyEngine";
import { hasIdleAvailableNationalFocus } from "../../engine/nationalFocusEngine";
import { sound } from "../../utils/soundEngine";
import {
  AoH3GlyphSvg,
} from "../illustrations/AoH3Illustrations";
import { TechAdvantagesSection } from "./government/TechAdvantagesSection";
import { DivanCapitalSection } from "./government/DivanCapitalSection";
import { StateReformsSection } from "./government/StateReformsSection";
import { NationalFocusTreeSection } from "./government/NationalFocusTreeSection";
import { HOI4_HYBRID_PROFILE_ID } from "../../data/modProfiles";
import { useModProfiles } from "../../hooks/useModProfiles";
import { Hoi4GovernmentPolicyPanel } from "../hud/hoi4/Hoi4GovernmentPolicyPanel";

export const GovernmentTechDrawer: React.FC<CommandDrawersProps> = (props) => {
  const {
    playerNation,
    playerEconomy,
    territories,
    onChangeIdeology,
    onEnactReform,
    onFormEmpire,
    onUpgradeTechAdvantage,
    onBatchAssimilate,
    onBatchStabilityFestival,
    onOpenLegacyModal,
    onOpenFullScreenTechTree,
    onOpenFocusTreeModal,
    onOpenPlayerInvestments,
    onModernizeNationalArmy,
    onStartNationalFocus,
    onSelectTerritory,
    tick = 0,
    gameMode = "EMPIRES_1440",
    playerWorldRank = 1,
    openAdvantagesSignal = 0,
  } = props;
  const { activeProfile } = useModProfiles();
  const [drawerSection, setDrawerSection] = useState<
    "DIVAN" | "FOCUSES" | "STATE" | "ADVANTAGES"
  >(() => (openAdvantagesSignal > 0 ? "ADVANTAGES" : "DIVAN"));

  useEffect(() => {
    if (openAdvantagesSignal > 0) {
      setDrawerSection("ADVANTAGES");
    }
  }, [openAdvantagesSignal]);

  const techMetrics = useMemo(
    () =>
      computeNationTechMetrics(
        playerNation,
        territories,
        gameMode,
        playerEconomy.dailyResearch
      ),
    [playerNation, territories, gameMode, playerEconomy.dailyResearch]
  );

  const capitalTerritory =
    territories[playerNation.capitalTerritoryId] ??
    Object.values(territories).find(
      (t) => t && t.ownerId === playerNation.id && t.isCapital
    ) ??
    Object.values(territories).find((t) => t && t.ownerId === playerNation.id) ??
    null;

  const activeTechTree = useMemo(
    () => getTechTreeForMode(gameMode),
    [gameMode]
  );
  const activeReforms = useMemo(
    () => getReformsForMode(gameMode),
    [gameMode]
  );

  const unlockedMilTier = getNationUnlockedMilTier(playerNation);
  const modernizedMilTier = getNationModernizedTier(playerNation);
  const hasPendingArmyUpgrade = unlockedMilTier > modernizedMilTier;
  const unspentAdvantagePoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );
  const monthlyEffective =
    playerEconomy.effectiveMonthlyResearch ??
    Number((playerEconomy.dailyResearch * 30).toFixed(1));
  const monthlyCap =
    playerEconomy.maxMonthlyResearchCap ?? Math.max(monthlyEffective, 120);
  const legacyPoints = getNationLegacyPoints(playerNation);

  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4GovernmentPolicyPanel {...props} />;
  }

  return (
    <div className="space-y-2.5 relative">
      {/* Focused 4-Tab Government Switcher: Divan · Odaklar · Reform · Avantaj */}
      <div className="flex flex-col gap-2 pb-2 border-b border-[#caa15a]/25">
        <div className="landscape-left-sticky-tabs bg-[#14100c]/98">
          <div
            role="tablist"
            aria-label="Yönetim ve Divan Sekmeleri"
            className="grid grid-cols-4 gap-1 bg-[#120f0c] p-1 rounded-xl border border-[#caa15a]/30 w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={drawerSection === "DIVAN"}
              data-testid="gov-tab-divan"
              onClick={() => {
                sound.playClick();
                setDrawerSection("DIVAN");
              }}
              className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                drawerSection === "DIVAN"
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                  : "text-[#d8cbb5] hover:text-white"
              }`}
            >
              <span className="hidden sm:inline-flex">
                <AoH3PaintedEmblem id="nav_government" size="2xs" />
              </span>
              <span>Divan</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={drawerSection === "FOCUSES"}
              data-testid="gov-tab-focuses"
              onClick={() => {
                sound.playClick();
                if (onOpenFocusTreeModal) {
                  onOpenFocusTreeModal();
                } else {
                  setDrawerSection("FOCUSES");
                }
              }}
              className={`relative min-h-[38px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                drawerSection === "FOCUSES"
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                  : hasIdleAvailableNationalFocus(playerNation, gameMode)
                  ? "bg-rose-950/75 text-rose-100 border border-rose-500/75 shadow-[0_0_10px_rgba(244,63,94,0.45)] hover:bg-rose-900/80"
                  : "text-[#d8cbb5] hover:text-white"
              }`}
            >
              <span className="hidden sm:inline-flex">
                <AoH3PaintedEmblem id="legacy" size="2xs" />
              </span>
              <span>Odaklar</span>
              {hasIdleAvailableNationalFocus(playerNation, gameMode) && (
                <span
                  aria-label="Aktif odak bekleniyor"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    drawerSection === "FOCUSES"
                      ? "bg-rose-700 ring-1 ring-[#14110e]"
                      : "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.9)]"
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={drawerSection === "STATE"}
              data-testid="gov-tab-state"
              onClick={() => {
                sound.playClick();
                setDrawerSection("STATE");
              }}
              className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                drawerSection === "STATE"
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                  : "text-[#d8cbb5] hover:text-white"
              }`}
            >
              <span className="hidden sm:inline-flex">
                <AoH3PaintedEmblem id="reforms_edict" size="2xs" />
              </span>
              <span>Reform</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={drawerSection === "ADVANTAGES"}
              data-testid="gov-tab-advantages"
              onClick={() => {
                sound.playClick();
                setDrawerSection("ADVANTAGES");
              }}
              className={`relative min-h-[38px] px-1.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                drawerSection === "ADVANTAGES"
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                  : unspentAdvantagePoints > 0
                  ? "bg-amber-950/75 text-amber-100 border border-amber-400/75 shadow-[0_0_10px_rgba(251,191,36,0.45)] hover:bg-amber-900/80"
                  : "text-[#d8cbb5] hover:text-white"
              }`}
            >
              <span className="hidden sm:inline-flex">
                <AoH3PaintedEmblem id="advantages_crest" size="2xs" />
              </span>
              <span>Avantaj</span>
              {unspentAdvantagePoints > 0 && (
                <span
                  data-testid="gov-advantages-badge"
                  className={`px-1 py-0.5 rounded-full font-mono-num text-[9px] font-extrabold leading-none ${
                    drawerSection === "ADVANTAGES"
                      ? "bg-[#14110e] text-[#e0b86e]"
                      : "bg-amber-400 text-[#14110e]"
                  }`}
                >
                  {unspentAdvantagePoints}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Direct 1-Tap Launchers to Unified Fullscreen Systems (crisp untruncated labels) */}
        <div className="grid grid-cols-3 gap-1.5">
          {onOpenFullScreenTechTree && (
            <button
              type="button"
              data-testid="gov-open-tech-tree-btn"
              title="Teknoloji Ağacı"
              aria-label="Teknoloji Ağacı"
              onClick={() => {
                sound.playClick();
                onOpenFullScreenTechTree();
              }}
              className="min-h-[36px] px-2 py-1 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-1 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-bold text-[#f3ead7] whitespace-nowrap">
                Teknoloji
              </span>
              <span className="font-mono-num text-[10px] font-bold text-emerald-400 inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                <span>
                  {playerNation.unlockedTechs.length}/{activeTechTree.length}
                </span>
                <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
              </span>
            </button>
          )}

          {onOpenLegacyModal && (
            <button
              type="button"
              data-testid="gov-open-legacy-btn"
              title="Medeniyet Mirası"
              aria-label="Medeniyet Mirası"
              onClick={() => {
                sound.playClick();
                onOpenLegacyModal();
              }}
              className="min-h-[36px] px-2 py-1 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-1 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-bold text-[#f3ead7] whitespace-nowrap">
                Miras
              </span>
              <span className="font-mono-num text-[10px] font-bold text-[#e0b86e] inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                <span>{legacyPoints.toFixed(1)}M</span>
                <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
              </span>
            </button>
          )}

          {onOpenPlayerInvestments && (
            <button
              type="button"
              data-testid="gov-open-investments-btn"
              title="Kalıcı Yatırımlar"
              aria-label="Kalıcı Yatırımlar"
              onClick={() => {
                sound.playClick();
                onOpenPlayerInvestments();
              }}
              className="min-h-[36px] px-2 py-1 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-1 text-left transition-colors cursor-pointer"
            >
              <span className="text-[11px] font-bold text-[#f3ead7] whitespace-nowrap">
                Yatırım
              </span>
              <span className="font-mono-num text-[10px] font-bold text-[#e0b86e] inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                <span>
                  Sv.
                  {Math.max(
                    0,
                    Math.min(
                      getNationInvestmentMaxTier(playerNation, 'capital'),
                      Math.floor(playerNation.capitalInvestmentTier ?? 0)
                    )
                  )}
                </span>
                <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
              </span>
            </button>
          )}
        </div>

        {/* Visual Science & Capital Telemetry Flow */}
        <div
          data-testid="aoh3-tech-level-strip"
          className="rounded-xl bg-[#110e0a] border border-[#caa15a]/25 px-2.5 py-2 space-y-1.5"
        >
          <div
            data-testid="tech-science-flow-card"
            className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] text-[#d8cbb5] font-mono-num"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Akademi &amp; Bütçe → Aylık Bilim{" "}
                <strong className="text-emerald-400">
                  +{monthlyEffective.toFixed(1)}/{monthlyCap.toFixed(0)}
                </strong>
              </span>
              <span className="text-[#caa15a]/40">·</span>
              <span>
                Başkent{" "}
                <strong className="text-[#f3ead7]">
                  Sv.{techMetrics.capitalLevel}/10
                </strong>
              </span>
            </div>
            {hasPendingArmyUpgrade && (
              <button
                type="button"
                onClick={onModernizeNationalArmy}
                className="text-[11px] font-sans font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Modernize (Sv.{unlockedMilTier})
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-[#1c1610] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#caa15a] to-emerald-400"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(4, Math.round((monthlyEffective / Math.max(1, monthlyCap)) * 100))
                  )}%`,
                }}
              />
            </div>
            <span className="text-[10px] text-[#c7b9a1] whitespace-nowrap">
              Sınır: Başkent &amp; Avantaj
            </span>
          </div>
        </div>
      </div>

      {drawerSection === "FOCUSES" ? (
        <NationalFocusTreeSection
          playerNation={playerNation}
          gameMode={gameMode}
          onStartNationalFocus={onStartNationalFocus}
          onOpenFocusTreeModal={onOpenFocusTreeModal}
        />
      ) : drawerSection === "ADVANTAGES" ? (
        <TechAdvantagesSection
          playerNation={playerNation}
          onUpgradeTechAdvantage={onUpgradeTechAdvantage}
        />
      ) : drawerSection === "DIVAN" ? (
        <div className="space-y-2.5">
          <DivanCapitalSection
            playerNation={playerNation}
            playerEconomy={playerEconomy}
            capitalTerritory={capitalTerritory}
            techMetrics={techMetrics}
            modernizedMilTier={modernizedMilTier}
            gameMode={gameMode}
            tick={tick}
            playerWorldRank={playerWorldRank}
            onSelectTerritory={onSelectTerritory}
          />
          {(onBatchAssimilate || onBatchStabilityFestival) &&
            (() => {
              const ownedList = Object.values(territories).filter(
                (t) => t && t.ownerId === playerNation.id
              );
              const nonCoreCount = ownedList.filter(
                (t) =>
                  !t.isAssimilating &&
                  (t.coreOwnerId !== playerNation.id ||
                    t.isOccupied ||
                    (t.assimilation ?? 100) < 100)
              ).length;
              const restlessCount = ownedList.filter(
                (t) => (t.unrest || 0) >= 10
              ).length;
              return (
                <div
                  data-testid="gov-domestic-decrees-card"
                  className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2"
                >
                  <h4 className="text-xs font-display font-bold text-[#f3ead7]">
                    İç İdare &amp; Asayiş Kararnameleri
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {onBatchAssimilate && (
                      <button
                        type="button"
                        data-testid="batch-assimilate-btn"
                        disabled={
                          nonCoreCount === 0 || playerNation.treasury < 180
                        }
                        onClick={onBatchAssimilate}
                        className="min-h-[46px] px-2.5 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 hover:border-[#e0b86e] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#f3ead7] flex items-center gap-1">
                            <AoH3GlyphSvg
                              name="globe"
                              className="w-3 h-3 text-[#e0b86e] shrink-0"
                            />
                            <span className="truncate">Toplu Asimilasyon</span>
                          </div>
                          <div className="text-[9.5px] font-mono-num text-emerald-400">
                            {nonCoreCount > 0
                              ? `${nonCoreCount} Eyalet · 180A/Ş`
                              : "Tümü Öz Vatan"}
                          </div>
                        </div>
                      </button>
                    )}
                    {onBatchStabilityFestival && (
                      <button
                        type="button"
                        data-testid="batch-festival-btn"
                        disabled={
                          restlessCount === 0 || playerNation.treasury < 140
                        }
                        onClick={onBatchStabilityFestival}
                        className="min-h-[46px] px-2.5 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 hover:border-[#e0b86e] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#f3ead7] flex items-center gap-1">
                            <AoH3GlyphSvg
                              name="festival"
                              className="w-3 h-3 text-[#e0b86e] shrink-0"
                            />
                            <span className="truncate">Asayiş &amp; Şenlik</span>
                          </div>
                          <div className="text-[9.5px] font-mono-num text-emerald-400">
                            {restlessCount > 0
                              ? `${restlessCount} Şehir · -%15 İsyan`
                              : "Asayiş Yerinde"}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
        </div>
      ) : (
        <StateReformsSection
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          territories={territories}
          activeReforms={activeReforms}
          gameMode={gameMode}
          onChangeIdeology={onChangeIdeology}
          onEnactReform={onEnactReform}
          onFormEmpire={onFormEmpire}
          onModernizeNationalArmy={onModernizeNationalArmy}
        />
      )}
    </div>
  );
};
