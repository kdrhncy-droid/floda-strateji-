import React from 'react';
import type { GameModeId, Nation } from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { NationalSupplyCapacityProfile } from '../../engine/nationalSupplyEngine';
import { formatTroopsShort } from '../../utils/formatters';
import { getScienceResearchTierSummary } from './topHudScienceResearch';

export type HoldStatPopoverId = 'POPULATION' | 'RESEARCH' | 'MANPOWER' | 'ARMY';

interface TopHudHoldPopoverProps {
  activeHoldStat: HoldStatPopoverId;
  playerNation: Nation;
  gameMode?: GameModeId;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap?: number;
  monthlyManpowerTotal: number;
  nationalSupply?: NationalSupplyCapacityProfile;
  supplyStatus: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  intlLocale: string;
}

const signedVal = (value: number, digits = 0, locale = 'tr-TR') => {
  const effectiveDigits = Math.abs(value) >= 100 ? 0 : digits;
  const rounded =
    effectiveDigits > 0 ? Number(value.toFixed(effectiveDigits)) : Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString(locale)}`;
};

export const TopHudHoldPopover: React.FC<TopHudHoldPopoverProps> = ({
  activeHoldStat,
  playerNation,
  gameMode,
  playerEconomy,
  playerManpowerCap,
  monthlyManpowerTotal,
  nationalSupply,
  supplyStatus,
  intlLocale,
}) => {
  const scienceTierSummary = getScienceResearchTierSummary(playerNation, gameMode);

  return (
    <div
      data-testid={`hud-hold-tooltip-${activeHoldStat.toLowerCase()}`}
      role="tooltip"
      className="fixed top-14 left-1/2 -translate-x-1/2 z-[95] w-[min(92vw,340px)] rounded-xl bg-[#15110c]/96 border border-[#d4aa60]/60 shadow-[0_16px_40px_rgba(0,0,0,0.88)] px-3.5 py-2.5 text-xs text-[#f2e7d3] pointer-events-none"
    >
      {activeHoldStat === 'RESEARCH' && (
        <div className="space-y-1">
          <div className="font-display font-bold text-[#f3d47c] text-xs">
            Teknoloji & Araştırma Dengesi
          </div>
          <p className="text-[11px] text-[#b9aa90]">
            Araştırma puanı, teknolojileri açmak için birikir.
          </p>
          <div className="flex items-center justify-between gap-2 font-mono-num text-[11px]">
            <span className="text-[#c4b49a]">En Yüksek Açılmış Teknoloji Seviyesi:</span>
            <span data-testid="hud-research-current-tier" className="font-bold text-[#f5ecd8]">
              {scienceTierSummary.currentTier}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono-num text-[11px]">
            <span className="text-[#c4b49a]">Şu An Araştırdığın Seviye:</span>
            <span data-testid="hud-research-active-tier" className="font-bold text-sky-300">
              {scienceTierSummary.activeResearchTier ?? 'Yok'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 font-mono-num text-[11px]">
            <span className="text-[#c4b49a]">Şimdi Araştırabileceğin En Yüksek Seviye:</span>
            <span data-testid="hud-research-max-tier" className="font-bold text-[#f0cb75]">
              {scienceTierSummary.maxResearchableTier}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Aylık Etkin Araştırma:</span>
            <span className="font-bold text-emerald-300">
              +{playerEconomy.effectiveMonthlyResearch.toFixed(1)} puan/ay
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Maksimum Araştırma Dengesi:</span>
            <span className="font-bold text-[#f0cb75]">
              {playerEconomy.maxMonthlyResearchCap.toFixed(1)} puan/ay
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num text-[11px]">
            <span className="text-[#a8997f]">Ham Araştırma Üretimi:</span>
            <span className="text-[#dfd2bc]">
              +{playerEconomy.monthlyResearchGain.toFixed(1)} puan/ay
            </span>
          </div>
        </div>
      )}

      {activeHoldStat === 'POPULATION' && (
        <div className="space-y-1">
          <div className="font-display font-bold text-[#f3d47c] text-xs">
            Ülke Nüfusu ({playerEconomy.territoryCount} Vilayet)
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Toplam Halk:</span>
            <span className="font-bold text-[#f5ecd8]">
              {Math.round(playerEconomy.totalPopulation).toLocaleString(intlLocale)} Bin
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Günlük Vergi Katkısı:</span>
            <span className="font-bold text-emerald-300">
              {signedVal(playerEconomy.taxIncome, 1, intlLocale)} Altın/gün
            </span>
          </div>
          <p className="text-[11px] text-[#b9aa90] leading-snug pt-0.5 border-t border-[#2e251b]">
            Şehirlerinizde yaşayan toplam nüfustur; vergi gelirini, şehir yatırım tavanını ve askerlik havuzunu büyütür.
          </p>
        </div>
      )}

      {activeHoldStat === 'MANPOWER' && (
        <div className="space-y-1">
          <div className="font-display font-bold text-[#f3d47c] text-xs">
            İnsan Gücü (Askerlik Havuzu)
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Mevcut / Azami Havuz:</span>
            <span className="font-bold text-[#f5ecd8]">
              {Math.round(playerNation.manpower).toLocaleString(intlLocale)}
              {typeof playerManpowerCap === 'number'
                ? ` / ${playerManpowerCap.toLocaleString(intlLocale)}`
                : ''}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Aylık İnsan Gücü Artışı:</span>
            <span className="font-bold text-emerald-300">
              +{monthlyManpowerTotal.toLocaleString(intlLocale)} / ay
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num text-[11px]">
            <span className="text-[#a8997f]">Yaklaşık günlük birikim:</span>
            <span className="text-[#dfd2bc]">
              +{Math.round(monthlyManpowerTotal / 30).toLocaleString(intlLocale)} / gün
            </span>
          </div>
          <p className="text-[11px] text-[#b9aa90] leading-snug pt-0.5 border-t border-[#2e251b]">
            Bu değer aylık toplam tahmindir; takvim ilerledikçe yaklaşık günlük paylar halinde havuza eklenir ve havuz tavanını aşamaz. Dokunarak şehirlere yatırım yapabilirsiniz.
          </p>
        </div>
      )}

      {activeHoldStat === 'ARMY' && nationalSupply && (
        <div className="space-y-1">
          <div className="font-display font-bold text-[#f3d47c] text-xs">
            Başkent Merkezli Ulusal İkmal Kapasitesi
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span className="text-[#c4b49a]">Ordu / İkmal Havuzu:</span>
            <span
              className={`font-bold ${
                supplyStatus === 'CRITICAL'
                  ? 'text-rose-300'
                  : supplyStatus === 'WARNING'
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {formatTroopsShort(nationalSupply.activeTroops)} /{' '}
              {formatTroopsShort(nationalSupply.totalCapacity)}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num text-[11px]">
            <span className="text-[#a8997f]">Bağlı Şehir Sayısı:</span>
            <span className="text-[#dfd2bc]">
              {nationalSupply.connectedProvinceCount} şehir
              {nationalSupply.disconnectedProvinceCount > 0
                ? ` (${nationalSupply.disconnectedProvinceCount} kesik)`
                : ''}
            </span>
          </div>
          {nationalSupply.overagePct > 0 ? (
            <p className="text-[11px] text-amber-200 leading-snug pt-0.5 border-t border-[#2e251b]">
              %{nationalSupply.overagePct} kapasite aşımı: Ordu bakımına +%{nationalSupply.upkeepSurchargePct} ek gider ve savaşta moral tavanı %{nationalSupply.overCapacityMoraleCap}.
            </p>
          ) : (
            <p className="text-[11px] text-[#b9aa90] leading-snug pt-0.5 border-t border-[#2e251b]">
              Başkente bağlı tüm şehirlerin erzağı tek havuzda toplanır; sınır içinde tek şehirde ordu toplamanın cezası yoktur.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
