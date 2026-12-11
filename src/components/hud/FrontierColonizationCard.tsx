import React from 'react';
import { Compass, Flag, Sparkles } from 'lucide-react';
import {
  COLONIZATION_DURATION_DAYS,
  COLONIZATION_GOLD_COST,
  COLONIZATION_MANPOWER_COST,
  canNationReachFrontier,
  EXPLORATION_DURATION_DAYS,
  EXPLORATION_GOLD_COST,
} from '../../engine/colonizationEngine';
import { useGameStore } from '../../store/useGameStore';
import { Nation, Territory } from '../../types/game';
import { cleanNationName } from '../../utils/formatters';

interface FrontierColonizationCardProps {
  territory: Territory;
  playerNation?: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  compact?: boolean;
}

export const FrontierColonizationCard: React.FC<FrontierColonizationCardProps> = ({
  territory,
  playerNation,
  nations,
  territories,
  compact = false,
}) => {
  const isUnexplored = Boolean(territory.isUnexplored);
  const isUnclaimed = Boolean(
    territory.isUnclaimed || territory.ownerId === 'UNCLAIMED'
  );

  if (!isUnexplored && !isUnclaimed) return null;

  const expOrder = territory.explorationProgress;
  const colOrder = territory.colonizationProgress;
  const expSponsor = expOrder ? nations[expOrder.nationId] : undefined;
  const colSponsor = colOrder ? nations[colOrder.nationId] : undefined;

  const reachResult = playerNation
    ? canNationReachFrontier(playerNation.id, territory, territories)
    : { reachable: false };
  const canReach = reachResult.reachable;

  const canExplore = Boolean(
    isUnexplored &&
      !expOrder &&
      playerNation &&
      canReach &&
      playerNation.treasury >= EXPLORATION_GOLD_COST
  );

  const canColonize = Boolean(
    !isUnexplored &&
      isUnclaimed &&
      !colOrder &&
      playerNation &&
      canReach &&
      playerNation.treasury >= COLONIZATION_GOLD_COST &&
      playerNation.manpower >= COLONIZATION_MANPOWER_COST
  );

  const handleExplore = () => {
    const fn = useGameStore.getState().exploreTerritory;
    if (fn) fn(territory.id);
  };

  const handleColonize = () => {
    const fn = useGameStore.getState().colonizeTerritory;
    if (fn) fn(territory.id);
  };

  const expPct = expOrder
    ? Math.min(
        100,
        Math.round(
          (expOrder.progressDays / Math.max(1, expOrder.totalDays)) * 100
        )
      )
    : 0;
  const expRemaining = expOrder
    ? Math.max(0, expOrder.totalDays - expOrder.progressDays)
    : 0;

  const colPct = colOrder
    ? Math.min(
        100,
        Math.round(
          (colOrder.progressDays / Math.max(1, colOrder.totalDays)) * 100
        )
      )
    : 0;
  const colRemaining = colOrder
    ? Math.max(0, colOrder.totalDays - colOrder.progressDays)
    : 0;

  return (
    <div
      data-testid="frontier-colonization-card"
      className={`rounded-xl border ${
        isUnexplored
          ? 'bg-[#1c1610]/95 border-amber-500/45'
          : 'bg-[#171d14]/95 border-emerald-500/45'
      } ${compact ? 'px-2.5 py-2 space-y-1.5' : 'p-3 space-y-2.5'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isUnexplored ? (
            <Compass className="w-4 h-4 text-amber-300 shrink-0" />
          ) : (
            <Flag className="w-4 h-4 text-emerald-300 shrink-0" />
          )}
          <span className="text-xs font-extrabold text-[#f5ecd9] truncate">
            {isUnexplored
              ? 'Keşfedilmemiş Toprak (Terra Incognita)'
              : 'Sahipsiz Toprak · Kolonileştirilebilir'}
          </span>
        </div>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold shrink-0 ${
            isUnexplored
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
              : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
          }`}
        >
          {isUnexplored
            ? `${EXPLORATION_DURATION_DAYS} Gün Keşif`
            : `${COLONIZATION_DURATION_DAYS} Gün İskân`}
        </span>
      </div>

      {expOrder && (
        <div
          data-testid="exploration-progress-banner"
          className="space-y-1 rounded-lg bg-black/35 border border-amber-400/35 px-2.5 py-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200">
            <span className="truncate">
              Keşif Seferi ({expSponsor ? cleanNationName(expSponsor.name) : expOrder.nationId})
            </span>
            <span className="font-mono-num font-bold">
              {expRemaining} gün kaldı · %{expPct}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all"
              style={{ width: `${expPct}%` }}
            />
          </div>
        </div>
      )}

      {colOrder && (
        <div
          data-testid="colonization-progress-banner"
          className="space-y-1 rounded-lg bg-black/35 border border-emerald-400/35 px-2.5 py-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-200">
            <span className="truncate">
              Koloni Kuruluyor ({colSponsor ? cleanNationName(colSponsor.name) : colOrder.nationId})
            </span>
            <span className="font-mono-num font-bold">
              {colRemaining} gün kaldı · %{colPct}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all"
              style={{ width: `${colPct}%` }}
            />
          </div>
        </div>
      )}

      {!expOrder && isUnexplored && (
        <button
          type="button"
          data-testid="explore-territory-btn"
          disabled={!canExplore}
          onClick={handleExplore}
          title={
            !canReach
              ? 'Keşif için komşu bir toprağınız, limanınız veya bu eyalette bir ordunuz olmalı'
              : `Keşif seferi başlat (${EXPLORATION_GOLD_COST} Altın, ${EXPLORATION_DURATION_DAYS} gün)`
          }
          className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 transition-colors ${
            canExplore
              ? 'bg-gradient-to-r from-amber-700/80 to-amber-600/80 hover:from-amber-600 hover:to-amber-500 border-amber-300/70 text-[#fff7e6] cursor-pointer shadow'
              : 'bg-[#17130e] border-[#caa15a]/25 text-[#8a7c66] cursor-not-allowed'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Keşif Seferi Gönder</span>
          </span>
          <span className="font-mono-num text-[11px]">
            {EXPLORATION_GOLD_COST} Altın · {EXPLORATION_DURATION_DAYS} Gün
          </span>
        </button>
      )}

      {!colOrder && !isUnexplored && isUnclaimed && (
        <button
          type="button"
          data-testid="colonize-territory-btn"
          disabled={!canColonize}
          onClick={handleColonize}
          title={
            !canReach
              ? 'Koloni kurmak için komşu bir toprağınız, limanınız veya bu eyalette bir ordunuz olmalı'
              : `Sahipsiz toprağı kolonileştir (${COLONIZATION_GOLD_COST} Altın, ${COLONIZATION_MANPOWER_COST} İnsangücü, ${COLONIZATION_DURATION_DAYS} gün)`
          }
          className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center justify-between gap-2 transition-colors ${
            canColonize
              ? 'bg-gradient-to-r from-emerald-700/85 to-teal-600/85 hover:from-emerald-600 hover:to-teal-500 border-emerald-300/70 text-[#f2fff9] cursor-pointer shadow'
              : 'bg-[#17130e] border-[#caa15a]/25 text-[#8a7c66] cursor-not-allowed'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span>Koloni Kur &amp; Toprağa Kat</span>
          </span>
          <span className="font-mono-num text-[11px]">
            {COLONIZATION_GOLD_COST}A · {COLONIZATION_MANPOWER_COST} İG
          </span>
        </button>
      )}

      <div className="flex items-center gap-1.5 text-[10px] text-[#c7b89e]">
        <Sparkles className="w-3 h-3 text-[#e0b86e] shrink-0" />
        <span>
          {canReach
            ? 'Bu bölgeye doğrudan ordu yürüterek de otomatik keşif ve koloni kurabilirsiniz.'
            : 'Mesafe: Sınır komşusu olun, deniz aşırı liman kurun veya bölgeye ordu gönderin.'}
        </span>
      </div>
    </div>
  );
};
