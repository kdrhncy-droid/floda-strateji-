import React, { useMemo } from 'react';
import { RESOURCE_INFO } from '../../../data/world2026Data';
import { estimateProvinceEconomyInvestmentRoi } from '../../../engine/core/economyInvestmentRoi';
import { calculateProvinceDevelopment } from '../../../engine/simulationEngine';
import { getNationLegacyPoints } from '../../../engine/civilizationLegacyEngine';
import type { Nation, Territory } from '../../../types/game';
import { cleanProvinceName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg, ResourceIllustratedBadge } from '../../illustrations/AoH3Illustrations';
import ecoProvinceInvestBannerImg from '../../../assets/images/eco_province_invest_banner_1796582404937.jpg';

interface ProvinceEconomyInvestCardProps {
  territory: Territory;
  playerNation: Nation;
  territories: Record<string, Territory>;
  onInvestInProvinceEconomy: (territoryId?: string) => void;
  dataTestId?: string;
  compact?: boolean;
}

export const ProvinceEconomyInvestCard: React.FC<ProvinceEconomyInvestCardProps> = ({
  territory,
  playerNation,
  territories,
  onInvestInProvinceEconomy,
  dataTestId = 'province-invest-economy-btn',
  compact = false,
}) => {
  const roi = useMemo(
    () => estimateProvinceEconomyInvestmentRoi(territory, playerNation, territories),
    [territory, playerNation, territories]
  );
  const provDev = useMemo(
    () => calculateProvinceDevelopment(territory, playerNation),
    [territory, playerNation]
  );

  const resMeta = RESOURCE_INFO[territory.resource] || RESOURCE_INFO.TAHIL;
  const availLegacy = getNationLegacyPoints(playerNation);
  const isMaxed = Boolean(territory.isOccupied) || roi.currentInvested >= roi.maxCap;
  const canAfford =
    !isMaxed &&
    playerNation.treasury >= roi.goldCost &&
    availLegacy >= roi.legacyCost;
  const provTitle = cleanProvinceName(territory.name);

  return (
    <div
      data-testid="aoh3-economy-invest-hud-card"
      className="rounded-xl bg-[#16110c] border border-[#caa15a]/40 overflow-hidden shadow-md"
    >
      {/* Historical Commerce & Guildhall Oil-Painting Header Banner */}
      <div className={`relative w-full overflow-hidden bg-[#120e0a] border-b border-[#caa15a]/30 ${compact ? 'h-20' : 'h-24 sm:h-28'}`}>
        <img
          src={ecoProvinceInvestBannerImg}
          alt={`${provTitle} ekonomi yatırımı ve lonca hazinesi`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center brightness-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0e0b08]/92 via-[#14100c]/60 to-[#0e0b08]/88" />
        <div className="relative h-full px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <AoH3PaintedEmblem
              id="eco_invest"
              size="lg"
              className="w-10 h-10 rounded-lg border-[#e0b86e]/65 shrink-0"
              fallback={<AoH3GlyphSvg name="gold" className="w-5 h-5 text-[#e0b86e]" />}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {territory.isCapital && (
                  <AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                )}
                <span className="font-display text-xs sm:text-[13px] font-extrabold text-[#faf2e0] truncate drop-shadow">
                  Ekonomiye Yatırım: {provTitle}
                </span>
              </div>
              <div className="text-[10.5px] font-semibold text-[#e0b86e] flex items-center gap-1.5 mt-0.5 truncate">
                <span>{resMeta.shortName}</span>
                <span className="text-[#8d7d64]">·</span>
                <span>{provDev.tierLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right font-mono-num">
              <div className="text-[9.5px] uppercase tracking-wider text-[#cabca4]">
                Yatırım Kotası
              </div>
              <div className="text-xs font-extrabold text-[#f3ead7]">
                {roi.currentInvested}/{roi.maxCap}
              </div>
            </div>
            <ResourceIllustratedBadge
              resource={territory.resource}
              color={resMeta.color}
              sizeClass="w-9 h-9 rounded-lg border border-[#caa15a]/50"
            />
          </div>
        </div>
      </div>

      {/* AoH3-Style Economics Telemetry & Capacity Rail */}
      <div className="p-2.5 sm:p-3 space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5 font-mono-num text-center">
          <div className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] font-sans text-[#a99980] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 text-[#e0b86e]" />
              <span>Günlük Çıktı</span>
            </div>
            <div className="text-xs font-extrabold text-emerald-400 mt-0.5">
              +{provDev.effectiveDailyGdp}A/g
            </div>
          </div>

          <div className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] font-sans text-[#a99980] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="star" className="w-2.5 h-2.5 text-[#e0b86e]" />
              <span>Ekonomik Artış</span>
            </div>
            <div className="text-xs font-extrabold text-[#f3ead7] mt-0.5">
              +{roi.gainGdp} GSYİH
              {!isMaxed && (
                <span className="text-[10px] text-emerald-300 ml-1">
                  (+{roi.estimatedDailyGoldGain.toFixed(1)} A/g tahmini)
                </span>
              )}
            </div>
          </div>

          <div className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5">
            <div className="text-[9.5px] font-sans text-[#a99980] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="scale" className="w-2.5 h-2.5 text-[#e0b86e]" />
              <span>Altın Geri Dönüşü</span>
            </div>
            <div className="text-xs font-extrabold text-[#e0b86e] mt-0.5">
              {isMaxed ? 'Tavan' : roi.paybackDays > 0 ? `~${roi.paybackDays} gün` : 'Ölçülemiyor'}
            </div>
          </div>
        </div>
        <p className="text-[9px] leading-snug text-[#9f927d]">
          Geri dönüş yaklaşık Altın geliridir; Miras maliyeti bu süreye dahil değildir.
        </p>

        {/* Capacity Progress Bar */}
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/30 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8f6a34] via-[#caa15a] to-[#f0cb7e] transition-all duration-300"
              style={{ width: `${roi.utilizationPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#b8a990]">
            <span>Nüfus Tavanı: %{roi.utilizationPct}</span>
            <span>
              {roi.empireScaleFactor < 0.99
                ? `İmparatorluk Ölçeği ×${roi.empireScaleFactor.toFixed(2)}`
                : 'Tam Bölgesel Verim'}
            </span>
          </div>
        </div>

        {/* Invest CTA Button */}
        <button
          type="button"
          data-testid={dataTestId}
          disabled={!canAfford}
          onClick={() => {
            if (!canAfford) return;
            sound.playCoin?.();
            onInvestInProvinceEconomy(territory.id);
          }}
          className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold font-mono-num border flex items-center justify-between gap-2 transition-all ${
            isMaxed
              ? 'bg-[#1a140e] border-[#e0b86e]/35 text-[#e0b86e] cursor-default'
              : canAfford
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] shadow cursor-pointer hover:brightness-105'
              : 'bg-[#120e0a] border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-sans">
            <AoH3GlyphSvg
              name={isMaxed ? 'check' : 'gold'}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span>
              {territory.isOccupied
                ? 'İşgal Altında'
                : roi.currentInvested >= roi.maxCap
                ? 'Yatırım Tavanı Doldu'
                : 'Eyalet Ekonomisine Yatırım Yap'}
            </span>
          </span>
          {!isMaxed && (
            <span className="shrink-0">
              {roi.goldCost}A · {roi.legacyCost}M
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
