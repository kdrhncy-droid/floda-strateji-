import React, { useEffect, useMemo, useState } from "react";
import { Award, Crown, FlaskConical, Landmark, ScrollText } from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import {
  computeNationTechMetrics,
  getNationModernizedTier,
  getNationUnlockedMilTier,
  getReformsForMode,
  getTechTreeForMode,
} from "../../data/world2026Data";
import { getNationLegacyPoints } from "../../engine/civilizationLegacyEngine";
import { TechTreeSection } from "./government/TechTreeSection";
import { TechAdvantagesSection } from "./government/TechAdvantagesSection";
import { CivilizationLegacySection } from "./government/CivilizationLegacySection";
import { DivanCapitalSection } from "./government/DivanCapitalSection";
import { StateReformsSection } from "./government/StateReformsSection";

export const GovernmentTechDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  playerEconomy,
  territories,
  onChangeIdeology,
  onEnactReform,
  onFormEmpire,
  onUnlockTech,
  onUpgradeTechAdvantage,
  onUnlockCivilizationLegacy,
  onInvestInResearchAcademy,
  onOpenLegacyModal,
  onOpenFullScreenTechTree,
  onStartResearch,
  onStartResearchRoute,
  onCancelResearch,
  onToggleAutoResearch,
  onUpdateBudget,
  onModernizeNationalArmy,
  onSelectTerritory,
  tick = 0,
  gameMode = "EMPIRES_1440",
  playerWorldRank = 1,
  openAdvantagesSignal = 0,
}) => {
  const [drawerSection, setDrawerSection] = useState<
    "TECH" | "LEGACY" | "ADVANTAGES" | "DIVAN" | "STATE"
  >("TECH");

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

  return (
    <div className="space-y-2.5 relative">
      {/* Top Mode Switcher: Tech Tree vs. Advantages vs. Divan & Capital vs. State / Reforms */}
      <div className="landscape-left-sticky-tabs flex flex-col gap-1.5 pb-1.5 border-b border-[#caa15a]/25 bg-[#14100c]/98">
        <div
          role="tablist"
          aria-label="Hükümet ve Teknoloji Sekmeleri"
          className="grid grid-cols-5 gap-1 bg-[#120f0c] p-1 rounded-xl border border-[#caa15a]/30 w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={drawerSection === "TECH"}
            data-testid="gov-tab-tech"
            onClick={() => setDrawerSection("TECH")}
            className={`min-h-[38px] px-1 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "TECH"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span>Tekno</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={drawerSection === "LEGACY"}
            data-testid="gov-tab-legacy"
            onClick={() => setDrawerSection("LEGACY")}
            className={`min-h-[38px] px-1 py-1 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "LEGACY"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            <span>Miras</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={drawerSection === "ADVANTAGES"}
            data-testid="gov-tab-advantages"
            onClick={() => setDrawerSection("ADVANTAGES")}
            className={`relative min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "ADVANTAGES"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>Avantaj</span>
            {unspentAdvantagePoints > 0 && (
              <span
                data-testid="gov-advantages-badge"
                className={`px-1 py-0.5 rounded-full font-mono-num text-[9.5px] font-extrabold leading-none ${
                  drawerSection === "ADVANTAGES"
                    ? "bg-[#14110e] text-[#e0b86e]"
                    : "bg-amber-400 text-[#14110e]"
                }`}
              >
                {unspentAdvantagePoints}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={drawerSection === "DIVAN"}
            data-testid="gov-tab-divan"
            onClick={() => setDrawerSection("DIVAN")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "DIVAN"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span>Divan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={drawerSection === "STATE"}
            data-testid="gov-tab-state"
            onClick={() => setDrawerSection("STATE")}
            className={`min-h-[38px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "STATE"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            <span>Reform</span>
          </button>
        </div>

        {/* Inline Unboxed Technology Level & Monthly Research Telemetry */}
        <div
          data-testid="aoh3-tech-level-strip"
          className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] text-[#c5b79e] font-mono-num"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Aylık{" "}
              <strong className="text-emerald-400">
                +{monthlyEffective.toFixed(1)}/{monthlyCap.toFixed(0)}
              </strong>
            </span>
            <span className="text-[#caa15a]/40">·</span>
            <span>
              Teknoloji{" "}
              <strong className="text-[#e0b86e]">
                {playerNation.unlockedTechs.length}/{activeTechTree.length}
              </strong>
            </span>
            <span className="text-[#caa15a]/40">·</span>
            <span>
              Başkent{" "}
              <strong className="text-[#f3ead7]">
                Sv.{techMetrics.capitalLevel}/10
              </strong>
            </span>
            <span className="text-[#caa15a]/40">·</span>
            <span>
              Miras{" "}
              <strong className="text-[#e0b86e]">
                {getNationLegacyPoints(playerNation).toFixed(1)}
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
      </div>

      {drawerSection === "TECH" ? (
        <TechTreeSection
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          gameMode={gameMode}
          tick={tick}
          activeTechTree={activeTechTree}
          onUnlockTech={onUnlockTech}
          onStartResearch={onStartResearch}
          onStartResearchRoute={onStartResearchRoute}
          onCancelResearch={onCancelResearch}
          onToggleAutoResearch={onToggleAutoResearch}
          onUpdateBudget={onUpdateBudget}
          onInvestInResearchAcademy={onInvestInResearchAcademy}
          onOpenAdvantages={() => setDrawerSection("ADVANTAGES")}
          onOpenFullScreenTechTree={onOpenFullScreenTechTree}
        />
      ) : drawerSection === "LEGACY" ? (
        <CivilizationLegacySection
          playerNation={playerNation}
          territories={territories}
          onUnlockCivilizationLegacy={onUnlockCivilizationLegacy}
          onOpenLegacyModal={onOpenLegacyModal}
        />
      ) : drawerSection === "ADVANTAGES" ? (
        <TechAdvantagesSection
          playerNation={playerNation}
          onUpgradeTechAdvantage={onUpgradeTechAdvantage}
        />
      ) : drawerSection === "DIVAN" ? (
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

