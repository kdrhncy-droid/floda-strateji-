import React from "react";
import { GameModeId, Nation } from "../../../types/game";
import { getArmyGenerationInfo, getCommandersForMode } from "../../../data/world2026Data";
import {
  AoH3GlyphSvg,
  CommanderPortraitSvg,
} from "../../illustrations/AoH3Illustrations";

export interface CommandersSectionProps {
  playerNation: Nation;
  gameMode: GameModeId;
  activeArmyGen: ReturnType<typeof getArmyGenerationInfo>;
  onRecruitOrAssignGeneral: (generalId: string) => void;
}

export const CommandersSection: React.FC<CommandersSectionProps> = ({
  playerNation,
  gameMode,
  activeArmyGen,
  onRecruitOrAssignGeneral,
}) => {
  const eraCommanders = getCommandersForMode(gameMode);

  return (
    <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-2.5">
        <h3 className="text-sm font-display font-bold text-[#f3ead7] flex items-center gap-2">
          <AoH3GlyphSvg name="crown" className="w-4 h-4 text-[#e0b86e]" />
          <span>
            {gameMode === "EMPIRES_1440" ||
            gameMode === "EMPIRES_1512" ||
            gameMode === "EMPIRES_1683" ||
            gameMode === "SICK_MAN_1876"
              ? "Paşalar & Serdarlar Divanı"
              : "Komutanlar & Kurmay Heyeti"}
          </span>
        </h3>
        <div className="flex items-center gap-2 font-mono-num text-xs text-[#d8cbb5]">
          <span className="text-[#e0b86e] font-bold">
            {(playerNation.recruitedGeneralIds || []).length}/{eraCommanders.length} Kadro
          </span>
          <span className="text-[#caa15a]/40">·</span>
          <span className="text-[#f3ead7] font-bold">
            {activeArmyGen.generationLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
        {eraCommanders.map((cmd) => {
          const isRecruited = playerNation.recruitedGeneralIds?.includes(cmd.id);
          const isActive = playerNation.activeGeneralId === cmd.id;
          const canAfford = playerNation.treasury >= cmd.costGold;

          return (
            <div
              key={cmd.id}
              className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                isActive
                  ? "bg-[#211910] border-[#e0b86e]"
                  : "bg-[#1b1510] border-[#caa15a]/30"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CommanderPortraitSvg
                  specialty={
                    cmd.attackBonus >= cmd.defenseBonus ? "OFFENSE" : "DEFENSE"
                  }
                  loyalty={92}
                  className="w-11 h-11 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[#f3ead7] truncate">
                      {cmd.name}
                    </span>
                    {isActive && (
                      <span className="text-[10.5px] font-bold text-[#e0b86e] inline-flex items-center gap-1 shrink-0">
                        <AoH3GlyphSvg name="star" className="w-3 h-3 shrink-0" />
                        <span>Aktif</span>
                      </span>
                    )}
                  </div>

                  <div className="text-[11px] font-mono-num text-[#e0b86e] mt-0.5">
                    {cmd.title}
                  </div>

                  <div className="font-mono-num text-[11px] text-[#d8cbb5] mt-0.5 flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1">
                      <AoH3GlyphSvg
                        name="sword"
                        className="w-3 h-3 text-[#e0b86e]"
                      />
                      <span>+%{cmd.attackBonus}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <AoH3GlyphSvg
                        name="shield"
                        className="w-3 h-3 text-[#e0b86e]"
                      />
                      <span>+%{cmd.defenseBonus}</span>
                    </span>
                    <span>−%{cmd.casualtyReduction} Kayıp</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onRecruitOrAssignGeneral(cmd.id)}
                  disabled={!isRecruited && !canAfford}
                  className={`min-h-[44px] flex-1 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]"
                      : isRecruited
                      ? "bg-[#261e16] hover:bg-[#33281d] text-[#f3ead7] border border-[#caa15a]/40"
                      : canAfford
                      ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]"
                      : "bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/15 cursor-not-allowed"
                  }`}
                >
                  {isActive ? (
                    <>
                      <AoH3GlyphSvg name="star" className="w-3 h-3 shrink-0" />
                      <span>Başkomutan</span>
                    </>
                  ) : isRecruited ? (
                    <span>
                      {gameMode === "EMPIRES_1440" ||
                      gameMode === "EMPIRES_1512" ||
                      gameMode === "EMPIRES_1683" ||
                      gameMode === "SICK_MAN_1876"
                        ? "Serdar Ata"
                        : "Başkomutan Ata"}
                    </span>
                  ) : (
                    <span>Göreve Al ({cmd.costGold}A)</span>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
