import React, { useMemo } from "react";
import type { GameModeId, Nation, Territory } from "../../types/game";
import type { NationEnergyProfile } from "../../engine/energyAndConstructionEngine";
import {
  computeNationEnergyProfile,
  getEnergyGridDisplayLabel,
} from "../../engine/energyAndConstructionEngine";
import { sound } from "../../utils/soundEngine";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";
import { AoH3GlyphSvg } from "../illustrations/AoH3Illustrations";

interface EconomyEnergyCardProps {
  energyProfile?: NationEnergyProfile;
  playerNation: Nation;
  ownedTerritories: Territory[];
  gameMode: GameModeId;
  onOpenConstruction?: () => void;
}

export const EconomyEnergyCard: React.FC<EconomyEnergyCardProps> = ({
  energyProfile: providedProfile,
  playerNation,
  ownedTerritories,
  gameMode,
  onOpenConstruction,
}) => {
  const energyProfile = useMemo(
    () =>
      providedProfile ||
      computeNationEnergyProfile(
        playerNation,
        ownedTerritories.filter((t) => !t.isOccupied)
      ),
    [providedProfile, playerNation, ownedTerritories]
  );

  return (
    <div
      data-testid="economy-energy-grid-card"
      className={`rounded-xl border p-3 space-y-2 ${
        energyProfile.hasDeficit
          ? "bg-rose-950/20 border-rose-500/45"
          : "bg-[#14100c] border-[#caa15a]/35"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AoH3PaintedEmblem id="power_grid" size="sm" />
          <div className="min-w-0">
            <h3 className="text-xs font-display font-bold text-[#f3ead7] truncate">
              Ulusal Enerji Şebekesi
            </h3>
            <div className="text-[10.5px] text-[#c7b9a1] truncate">
              {getEnergyGridDisplayLabel(gameMode)}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div
            className={`font-mono-num text-xs font-extrabold inline-flex items-center gap-1 ${
              energyProfile.hasDeficit
                ? "text-rose-400"
                : energyProfile.utilizationRatio >= 0.85
                ? "text-amber-300"
                : "text-emerald-400"
            }`}
          >
            <AoH3GlyphSvg name="bolt" className="w-3 h-3 shrink-0" />
            <span>
              {energyProfile.totalProduced}/{energyProfile.totalConsumed}
            </span>
          </div>
          <div
            className={`font-mono-num text-[10px] font-bold ${
              energyProfile.balance >= 0 ? "text-emerald-400" : "text-rose-300"
            }`}
          >
            {energyProfile.balance >= 0
              ? `+${energyProfile.balance} Fazla`
              : `${energyProfile.balance} Açık`}
          </div>
        </div>
      </div>

      <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
        <div
          className={`h-full ${
            energyProfile.hasDeficit
              ? "bg-rose-500"
              : energyProfile.utilizationRatio >= 0.85
              ? "bg-amber-400"
              : "bg-emerald-500"
          }`}
          style={{
            width: `${Math.min(100, Math.round(energyProfile.utilizationRatio * 100))}%`,
          }}
        />
      </div>

      {/* Visual 2-Step Energy Production & Consumption Chain */}
      <div
        data-testid="energy-visual-flow-card"
        className="grid grid-cols-2 gap-1.5 text-[10.5px]"
      >
        <div className="rounded-lg bg-[#100d0a] border border-[#caa15a]/25 px-2 py-1.5">
          <div className="text-[10px] font-bold text-[#e0b86e]">1. Üretim Kaynağı</div>
          <div className="text-[#e6dac4] font-semibold leading-snug">
            Santral + Yakıt → <strong className="font-mono-num text-emerald-300">{energyProfile.totalProduced} Güç</strong>
          </div>
        </div>
        <div className="rounded-lg bg-[#100d0a] border border-[#caa15a]/25 px-2 py-1.5">
          <div className="text-[10px] font-bold text-[#e0b86e]">2. Tüketim &amp; Etki</div>
          <div className="text-[#e6dac4] font-semibold leading-snug">
            {energyProfile.hasDeficit ? (
              <span className="text-rose-300">
                Sanayi -%{Math.round((1 - energyProfile.productionMultiplier) * 100)} · Bilim -%{Math.round((1 - energyProfile.researchMultiplier) * 100)}
              </span>
            ) : (
              <span>
                {energyProfile.totalConsumed} Tüketim → <strong className="text-emerald-300">%100 Verim</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num text-[#d8cbb5]">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="fortress" className="w-2.5 h-2.5 text-[#e0b86e]" />
            <span>{energyProfile.powerPlantLevels} Santral</span>
          </span>
          {energyProfile.fusionReactorLevels > 0 && (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <AoH3GlyphSvg name="bolt" className="w-2.5 h-2.5" />
              <span>{energyProfile.fusionReactorLevels} İleri</span>
            </span>
          )}
          {energyProfile.fuelProvinceEnergy > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <span>+{energyProfile.fuelProvinceEnergy} Yakıt</span>
            </span>
          )}
        </div>
        {onOpenConstruction && (
          <button
            type="button"
            data-testid="eco-energy-open-construction-btn"
            onClick={() => {
              sound.playClick();
              onOpenConstruction();
            }}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/45 text-[10.5px] font-bold text-[#e0b86e] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <AoH3GlyphSvg name="hammer" className="w-3 h-3 shrink-0" />
            <span>Santral Kur</span>
          </button>
        )}
      </div>

      {energyProfile.hasDeficit && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-rose-500/25 text-[10.5px] font-mono-num font-bold text-rose-300"
          title="Enerji açığını kapatmak için Santral kurun veya enerji teknolojisi geliştirin."
        >
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="alert" className="w-3 h-3 text-rose-400 shrink-0" />
            <span>Enerji Açığı: Yeni santral kurun</span>
          </span>
        </div>
      )}
    </div>
  );
};
