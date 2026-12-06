import React, { useMemo, useState } from "react";
import type { Nation, Territory } from "../../../types/game";
import {
  computeCapitalDefenseBonuses,
  evaluateCapitalRelocation,
  CAPITAL_TRANSITION_TICKS,
} from "../../../engine/capitalRelocationEngine";
import { cleanProvinceName } from "../../../utils/formatters";
import { sound } from "../../../utils/soundEngine";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";

interface CapitalRelocationCardProps {
  playerNation: Nation;
  territory: Territory;
  territories: Record<string, Territory>;
  currentTick: number;
  onRelocateCapital?: (territoryId: string) => void;
}

export const CapitalRelocationCard: React.FC<CapitalRelocationCardProps> = ({
  playerNation,
  territory,
  territories,
  currentTick,
  onRelocateCapital,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isCapital =
    territory.isCapital || territory.id === playerNation.capitalTerritoryId;

  const defenseProfile = useMemo(
    () => computeCapitalDefenseBonuses(playerNation, territory, currentTick),
    [playerNation, territory, currentTick]
  );

  const evalRes = useMemo(
    () =>
      isCapital
        ? null
        : evaluateCapitalRelocation({
            nation: playerNation,
            targetTerritory: territory,
            territories,
            currentTick,
          }),
    [isCapital, playerNation, territory, territories, currentTick]
  );

  if (isCapital) {
    const defPct = Math.round(defenseProfile.defenseBonusDelta * 100);
    const casPct = Math.round(defenseProfile.defenderCasualtyReduction * 100);
    const siegePct = Math.round((1 - defenseProfile.siegeSpeedMultiplier) * 100);

    return (
      <div
        data-testid="capital-defense-doctrine-card"
        className="rounded-xl bg-[#1b1510] border border-[#e0b86e]/55 p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
            <AoH3PaintedEmblem
              id="doctrine_seal"
              size="xs"
              fallback={<AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
            />
            <span>Başkent Savunma Doktrini</span>
          </span>
          <span className="text-[10.5px] font-mono-num font-bold text-[#e0b86e]">
            {defenseProfile.statusLabel}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num">
          <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/25 py-1.5 px-1">
            <div className="text-xs font-extrabold text-emerald-400">+{defPct}%</div>
            <div className="text-[9.5px] text-[#b8a990] inline-flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="shield" className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              <span>Savunma</span>
            </div>
          </div>
          <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/25 py-1.5 px-1">
            <div className="text-xs font-extrabold text-emerald-400">-{casPct}%</div>
            <div className="text-[9.5px] text-[#b8a990] inline-flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="heart" className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
              <span>Zayiat</span>
            </div>
          </div>
          <div className="rounded-lg bg-[#14100c] border border-[#caa15a]/25 py-1.5 px-1">
            <div className="text-xs font-extrabold text-amber-300">+{siegePct}%</div>
            <div className="text-[9.5px] text-[#b8a990] inline-flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="fortress" className="w-2.5 h-2.5 text-amber-300 shrink-0" />
              <span>Kuşatma Direnci</span>
            </div>
          </div>
        </div>

        {defenseProfile.transitionDaysRemaining > 0 && (
          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]"
                style={{ width: `${Math.round(defenseProfile.transitionProgress * 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-[#b8a990]">
              Yeni başkent savunması {CAPITAL_TRANSITION_TICKS} gün içinde tam kapasiteye ulaşır ({defenseProfile.transitionDaysRemaining} gün kaldı).
            </p>
          </div>
        )}
      </div>
    );
  }

  if (!onRelocateCapital || !evalRes) return null;

  return (
    <div
      data-testid="capital-relocation-card"
      className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#f3ead7] flex items-center gap-1.5">
          <AoH3PaintedEmblem
            id="doctrine_seal"
            size="xs"
            fallback={<AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
          />
          <span>Başkenti Buraya Taşı</span>
        </span>
        <span className="font-mono-num text-[10.5px] text-[#e0b86e] inline-flex items-center gap-1.5">
          <span className="inline-flex items-center gap-0.5">
            <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0" />
            <span>{evalRes.goldCost}A</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-0.5">
            <AoH3GlyphSvg name="crown" className="w-2.5 h-2.5 shrink-0" />
            <span>{evalRes.legacyCost}M</span>
          </span>
        </span>
      </div>

      <p className="text-[10.5px] text-[#b8a990] leading-snug">
        {cleanProvinceName(territory.name)} yeni devlet merkezi olur
        {evalRes.willTransferPalaceLevel > 0
          ? ` (Başkent Sarayı Sv.${evalRes.willTransferPalaceLevel} aktarılır)`
          : ""}
        ; tam savunma bonusu 90 günde etkinleşir.
      </p>

      {!evalRes.canRelocate && evalRes.reason && (
        <div className="text-[10.5px] text-amber-300/95 flex items-start gap-1.5">
          <AoH3GlyphSvg name="alert" className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
          <span>{evalRes.reason}</span>
        </div>
      )}

      {evalRes.canRelocate && !confirmOpen && (
        <button
          type="button"
          data-testid="btn-relocate-capital-trigger"
          onClick={() => {
            sound.playClick();
            setConfirmOpen(true);
          }}
          className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/50 text-xs font-bold text-[#f3ead7] transition-colors cursor-pointer"
        >
          Başkenti {cleanProvinceName(territory.name)} Şehrine Taşı
        </button>
      )}

      {evalRes.canRelocate && confirmOpen && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="btn-relocate-capital-confirm"
            onClick={() => {
              onRelocateCapital(territory.id);
              setConfirmOpen(false);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-xs font-extrabold cursor-pointer"
          >
            Onayla (-{evalRes.goldCost}A)
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setConfirmOpen(false);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#14100c] hover:bg-[#221a12] border border-[#caa15a]/30 text-[#d8cbb5] text-xs font-semibold cursor-pointer"
          >
            Vazgeç
          </button>
        </div>
      )}
    </div>
  );
};
