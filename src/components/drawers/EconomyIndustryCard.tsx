import React, { useMemo } from "react";
import type { ActiveWar, GameModeId, Nation, Territory } from "../../types/game";
import {
  computeNationIndustrialEquipmentProfile,
  getEquipmentLabelsForMode,
} from "../../engine/industrialEquipmentEngine";
import { sound } from "../../utils/soundEngine";
import { AoH3GlyphSvg } from "../illustrations/AoH3Illustrations";

interface EconomyIndustryCardProps {
  playerNation: Nation;
  ownedTerritories: Territory[];
  wars: ActiveWar[];
  gameMode: GameModeId;
  energyProductionMult?: number;
  onOpenMilitaryEquipment?: () => void;
}

export const EconomyIndustryCard: React.FC<EconomyIndustryCardProps> = ({
  playerNation,
  ownedTerritories,
  wars,
  gameMode,
  energyProductionMult = 1.0,
  onOpenMilitaryEquipment,
}) => {
  const labels = useMemo(() => getEquipmentLabelsForMode(gameMode), [gameMode]);
  const profile = useMemo(
    () =>
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedTerritories,
        wars,
        energyProductionMult,
        gameMode,
      }),
    [playerNation, ownedTerritories, wars, energyProductionMult, gameMode]
  );

  const civIncomePct = Math.round((profile.civilianIncomeMult - 1) * 100);
  const isLow = profile.status === "LOW" || profile.status === "CRITICAL";

  return (
    <div
      data-testid="economy-industry-card"
      className={`rounded-xl border p-3 space-y-2 ${
        isLow
          ? "bg-amber-950/15 border-amber-500/40"
          : "bg-[#14100c] border-[#caa15a]/35"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#231a11] border border-[#caa15a]/40 flex items-center justify-center shrink-0">
            <AoH3GlyphSvg name="hammer" className="w-3.5 h-3.5 text-[#e0b86e]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] truncate">
              Sanayi Dağılımı Özeti
            </h3>
            <div className="text-[10px] font-mono-num text-[#b8a990] truncate">
              {labels.civilianLabel} %{profile.civilianFactoryShare} ·{" "}
              {labels.militaryLabel} %{profile.militaryFactoryShare}
            </div>
          </div>
        </div>

        {onOpenMilitaryEquipment && (
          <button
            type="button"
            data-testid="economy-open-military-equipment-btn"
            onClick={() => {
              sound.playClick();
              onOpenMilitaryEquipment();
            }}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#231a11] hover:bg-[#312518] border border-[#caa15a]/45 text-[10.5px] font-bold text-[#e0b86e] shrink-0 whitespace-nowrap cursor-pointer"
          >
            Ordugâh → Teçhizat
          </button>
        )}
      </div>

      {/* Slim Sivil / Askerî Ratio Bar */}
      <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden flex">
        <div
          className="h-full bg-gradient-to-r from-[#2563eb] to-[#60a5fa]"
          style={{ width: `${profile.civilianFactoryShare}%` }}
        />
        <div
          className="h-full bg-gradient-to-r from-[#d97706] to-[#dc2626]"
          style={{ width: `${profile.militaryFactoryShare}%` }}
        />
      </div>

      <div data-testid="economy-industry-tradeoff" className="rounded-lg border border-[#caa15a]/25 bg-[#1b140d] px-2.5 py-2 text-[11px] leading-relaxed text-[#d6c8b0]">
        <span className="font-bold text-amber-300">Askerî pay %{profile.militaryFactoryShare}</span>
        <span className="mx-1 text-[#caa15a]/60">→</span>
        <span>
          {labels.lightShort} {profile.netDailyLight >= 0 ? "+" : ""}{profile.netDailyLight}/gün · {labels.heavyShort} {profile.netDailyHeavy >= 0 ? "+" : ""}{profile.netDailyHeavy}/gün
        </span>
        <span className="mx-1 text-[#caa15a]/60">·</span>
        <span className={profile.constructionSpeedMult >= 1 ? "text-emerald-300" : "text-amber-200"}>
          İnşaat hızı {profile.constructionSpeedMult.toFixed(2)}x
        </span>
      </div>

      {/* Concise 3-Metric Economic Readout */}
      <div className="grid grid-cols-3 gap-2 pt-0.5 text-[10px] font-mono-num tabular-nums">
        <div className="min-w-0">
          <div className="text-[9.5px] font-sans text-[#9e907a] truncate">
            İnşaat Hızı
          </div>
          <div
            className={`font-bold ${
              profile.constructionSpeedMult >= 1
                ? "text-emerald-400"
                : "text-amber-300"
            }`}
          >
            {profile.constructionSpeedMult.toFixed(2)}x
          </div>
        </div>
        <div className="min-w-0 border-l border-[#caa15a]/15 pl-2">
          <div className="text-[9.5px] font-sans text-[#9e907a] truncate">
            Üretim Geliri
          </div>
          <div
            className={`font-bold ${
              civIncomePct >= 0 ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            {civIncomePct >= 0
              ? `+%${civIncomePct}`
              : `-%${Math.abs(civIncomePct)}`}
          </div>
        </div>
        <div className="min-w-0 border-l border-[#caa15a]/15 pl-2">
          <div className="text-[9.5px] font-sans text-[#9e907a] truncate">
            Ordu Teçhizatı
          </div>
          <div
            className={`font-bold ${
              isLow ? "text-amber-300" : "text-[#e0b86e]"
            }`}
          >
            %{profile.readinessPct} Hazır
          </div>
        </div>
      </div>
    </div>
  );
};
