import React from "react";
import {
  GameModeId,
  IdeologyId,
  Nation,
  Territory,
} from "../../../types/game";
import { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import { ArmyModernizationCard } from "../ArmyModernizationCard";
import {
  getReformsForMode,
  IDEOLOGIES,
} from "../../../data/world2026Data";
import { AoH3GlyphName, AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";
import { VisualEffectStrip } from "../../common/VisualEffectChips";

const IDEOLOGY_GLYPHS: Record<string, AoH3GlyphName> = {
  DEMOCRACY: "scale",
  AUTHORITARIAN: "shield",
  MONARCHY: "crown",
  SOCIALIST: "star",
  MILITARY_JUNTA: "sword",
  TECHNO_CORPORATISM: "science",
};

const REFORM_GLYPHS: AoH3GlyphName[] = [
  "scroll",
  "sword",
  "anchor",
  "hammer",
  "science",
  "scale",
];

export interface StateReformsSectionProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  territories: Record<string, Territory>;
  activeReforms: ReturnType<typeof getReformsForMode>;
  gameMode: GameModeId;
  onChangeIdeology: (ideology: IdeologyId) => void;
  onEnactReform: (reformId: string) => void;
  onFormEmpire: (empireId: string) => void;
  onModernizeNationalArmy: () => void;
}

export const StateReformsSection: React.FC<StateReformsSectionProps> = ({
  playerNation,
  playerEconomy,
  activeReforms,
  gameMode,
  onChangeIdeology,
  onEnactReform,
  onModernizeNationalArmy,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left 6 Cols: Ideology + Army Modernization */}
      <div className="lg:col-span-6 space-y-4">
        <ArmyModernizationCard
          playerNation={playerNation}
          totalGarrison={playerEconomy.totalGarrison}
          gameMode={gameMode}
          onModernizeNationalArmy={onModernizeNationalArmy}
        />

        <div className="bg-[#15110d] border border-[#caa15a]/30 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-display font-bold text-[#f3ead7] flex items-center gap-2">
            <AoH3GlyphSvg name="scale" className="w-4 h-4 text-[#e0b86e] shrink-0" />
            <span>Devlet İdeolojisi ve Rejim Seçimi</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.values(IDEOLOGIES).map((ideo) => {
              const isCurrent = playerNation.ideology === ideo.id;
              const glyphName = IDEOLOGY_GLYPHS[ideo.id] ?? "crown";
              return (
                <button
                  type="button"
                  key={ideo.id}
                  onClick={() => onChangeIdeology(ideo.id)}
                  aria-pressed={isCurrent}
                  className={`p-2.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                    isCurrent
                      ? "bg-[#241c13] border-2 border-[#e0b86e] text-[#faf3e3] shadow-lg"
                      : "bg-[#1a1510] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/55"
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      isCurrent
                        ? "bg-[#2c2216] border-[#e0b86e]/60 text-[#e0b86e]"
                        : "bg-[#14100c] border-[#caa15a]/30 text-[#caa15a]"
                    }`}
                    aria-hidden="true"
                  >
                    <AoH3GlyphSvg name={glyphName} className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#faf3e3] truncate">
                      {ideo.name}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#d8cbb5] mt-1 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[#e0b86e]">
                        <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {ideo.taxBonus >= 0 ? `+${ideo.taxBonus}` : ideo.taxBonus}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ideo.militaryAttackBonus < 0
                            ? "text-rose-300"
                            : "text-[#f3ead7]"
                        }`}
                      >
                        <AoH3GlyphSvg name="sword" className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {ideo.militaryAttackBonus >= 0
                            ? `+${ideo.militaryAttackBonus}`
                            : ideo.militaryAttackBonus}
                        </span>
                      </span>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-300 font-bold">
                          <AoH3GlyphSvg name="check" className="w-2.5 h-2.5 shrink-0" />
                          <span>Aktif</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right 6 Cols: National Reforms */}
      <div className="lg:col-span-6 space-y-4">
        <div className="bg-[#15110d] border border-[#caa15a]/30 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-display font-bold text-[#f3ead7] flex items-center gap-2">
            <AoH3PaintedEmblem id="reforms_edict" size="xs" />
            <span>Ulusal Reformlar ve Kanunlar</span>
          </h3>
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {activeReforms.map((ref, reformIndex) => {
              const enacted = playerNation.enactedReforms.includes(ref.id);
              const canAfford =
                !enacted &&
                playerNation.treasury >= ref.costGold &&
                playerNation.researchPoints >= ref.costResearch;
              const reformGlyph =
                REFORM_GLYPHS[reformIndex % REFORM_GLYPHS.length];
              return (
                <div
                  key={ref.id}
                  className="bg-[#1b1611] border border-[#caa15a]/25 rounded-xl p-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#241c13] border border-[#caa15a]/35 text-[#e0b86e] flex items-center justify-center shrink-0">
                      <AoH3GlyphSvg name={reformGlyph} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#faf3e3] truncate">
                        {ref.name}
                      </div>
                      <VisualEffectStrip
                        summary={ref.effectLabel}
                        className="mt-0.5"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onEnactReform(ref.id)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                      enacted
                        ? "bg-[#241c13] text-[#e0b86e] border border-[#e0b86e]/40 cursor-default"
                        : canAfford
                        ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e]"
                        : "bg-[#120f0c] text-[#7c6f5c] border border-[#352b20] cursor-not-allowed"
                    }`}
                  >
                    {enacted ? (
                      <>
                        <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
                        <span>Yürürlükte</span>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-mono-num">
                        <span className="inline-flex items-center gap-0.5">
                          <AoH3GlyphSvg name="gold" className="w-3 h-3 shrink-0" />
                          {ref.costGold}
                        </span>
                        <span className="opacity-45">·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <AoH3GlyphSvg name="science" className="w-3 h-3 shrink-0" />
                          {ref.costResearch}
                        </span>
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
