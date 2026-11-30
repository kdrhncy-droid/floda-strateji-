import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Building2,
  ChevronRight,
  Crown,
  FlaskConical,
  Landmark,
  ScrollText,
} from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import {
  computeNationTechMetrics,
  getNationModernizedTier,
  getNationUnlockedMilTier,
  getReformsForMode,
  getTechTreeForMode,
} from "../../data/world2026Data";
import { getNationLegacyPoints } from "../../engine/civilizationLegacyEngine";
import { sound } from "../../utils/soundEngine";
import { TechAdvantagesSection } from "./government/TechAdvantagesSection";
import { DivanCapitalSection } from "./government/DivanCapitalSection";
import { StateReformsSection } from "./government/StateReformsSection";

export const GovernmentTechDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  playerEconomy,
  territories,
  onChangeIdeology,
  onEnactReform,
  onFormEmpire,
  onUpgradeTechAdvantage,
  onOpenLegacyModal,
  onOpenFullScreenTechTree,
  onOpenPlayerInvestments,
  onModernizeNationalArmy,
  onSelectTerritory,
  tick = 0,
  gameMode = "EMPIRES_1440",
  playerWorldRank = 1,
  openAdvantagesSignal = 0,
}) => {
  const [drawerSection, setDrawerSection] = useState<
    "DIVAN" | "STATE" | "ADVANTAGES"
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

  return (
    <div className="space-y-2.5 relative">
      {/* Focused 3-Tab Government Switcher: Divan · Reformlar · Avantajlar */}
      <div className="landscape-left-sticky-tabs flex flex-col gap-2 pb-2 border-b border-[#caa15a]/25 bg-[#14100c]/98">
        <div
          role="tablist"
          aria-label="Yönetim ve Divan Sekmeleri"
          className="grid grid-cols-3 gap-1 bg-[#120f0c] p-1 rounded-xl border border-[#caa15a]/30 w-full"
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
            className={`min-h-[38px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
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
            onClick={() => {
              sound.playClick();
              setDrawerSection("STATE");
            }}
            className={`min-h-[38px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "STATE"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            <span>Reformlar</span>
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
            className={`relative min-h-[38px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              drawerSection === "ADVANTAGES"
                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] shadow"
                : "text-[#d8cbb5] hover:text-white"
            }`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span>Avantajlar</span>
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
        </div>

        {/* Direct 1-Tap Launchers to Unified Fullscreen Systems (No Duplicate Drawer Lists) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {onOpenFullScreenTechTree && (
            <button
              type="button"
              data-testid="gov-open-tech-tree-btn"
              onClick={() => {
                sound.playClick();
                onOpenFullScreenTechTree();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <FlaskConical className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span className="text-[11px] font-bold text-[#f3ead7] truncate">
                  Teknoloji Ağacı
                </span>
              </span>
              <span className="font-mono-num text-[10.5px] font-bold text-emerald-400 inline-flex items-center gap-0.5 shrink-0">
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
              onClick={() => {
                sound.playClick();
                onOpenLegacyModal();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Landmark className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span className="text-[11px] font-bold text-[#f3ead7] truncate">
                  Medeniyet Mirası
                </span>
              </span>
              <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e] inline-flex items-center gap-0.5 shrink-0">
                <span>{legacyPoints.toFixed(1)} M</span>
                <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
              </span>
            </button>
          )}

          {onOpenPlayerInvestments && (
            <button
              type="button"
              data-testid="gov-open-investments-btn"
              onClick={() => {
                sound.playClick();
                onOpenPlayerInvestments();
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/40 hover:border-[#e0b86e] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span className="text-[11px] font-bold text-[#f3ead7] truncate">
                  Kalıcı Yatırımlar
                </span>
              </span>
              <span className="font-mono-num text-[10.5px] font-bold text-[#e0b86e] inline-flex items-center gap-0.5 shrink-0">
                <span>Bşk.Sv.{techMetrics.capitalLevel}</span>
                <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
              </span>
            </button>
          )}
        </div>

        {/* Inline Telemetry Strip */}
        <div
          data-testid="aoh3-tech-level-strip"
          className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] text-[#c5b79e] font-mono-num"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Aylık Bilim{" "}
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
      </div>

      {drawerSection === "ADVANTAGES" ? (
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
