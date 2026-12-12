import React, { useMemo, useState } from 'react';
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
  const [investBurst, setInvestBurst] = useState<{
    gainGdp: number;
    dailyGold: number;
    key: number;
  } | null>(null);

  const provTitle = cleanProvinceName(territory.name);

  return (
    <div
      data-testid="aoh3-economy-invest-hud-card"
      className={`rounded-xl bg-[#16110c] border overflow-hidden shadow-md transition-all duration-300 ${
        investBurst
          ? 'border-emerald-400/80 shadow-[0_0_24px_rgba(52,211,153,0.28)]'
          : 'border-[#caa15a]/40'
      }`}
    >
      {/* Historical Commerce & Guildhall Oil-Painting Header Banner */}
      <div className={`relative w-full overflow-hidden bg-[#120e0a] border-b border-[#caa15a]/30 ${compact ? 'h-[66px]' : 'h-24 sm:h-28'}`}>
        <img
          src={ecoProvinceInvestBannerImg}
          alt={`${provTitle} ekonomi yatırımı ve lonca hazinesi`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center brightness-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0e0b08]/92 via-[#14100c]/60 to-[#0e0b08]/88" />
        <div className={`relative h-full ${compact ? 'px-2.5 py-1.5 gap-2' : 'px-3 py-2 gap-2.5'} flex items-center justify-between`}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AoH3PaintedEmblem
              id="eco_invest"
              size={compact ? 'sm' : 'lg'}
              className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} rounded-lg border-[#e0b86e]/65 shrink-0`}
              fallback={<AoH3GlyphSvg name="gold" className="w-5 h-5 text-[#e0b86e]" />}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0">
                {territory.isCapital && (
                  <AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                )}
                <span className="font-display text-xs sm:text-[13px] font-extrabold text-[#faf2e0] truncate drop-shadow">
                  {compact ? provTitle : `Ekonomiye Yatırım: ${provTitle}`}
                </span>
              </div>
              <div className="text-[10px] font-semibold text-[#e0b86e] flex items-center gap-1 mt-0.5 truncate">
                <span className="shrink-0">{resMeta.shortName}</span>
                <span className="text-[#8d7d64] shrink-0">·</span>
                <span className="truncate">{provDev.tierLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right font-mono-num">
              <div className="text-[9px] uppercase tracking-wider text-[#cabca4]">
                Kota
              </div>
              <div className="text-xs font-extrabold text-[#f3ead7]">
                {roi.currentInvested}/{roi.maxCap}
              </div>
            </div>
            <ResourceIllustratedBadge
              resource={territory.resource}
              color={resMeta.color}
              sizeClass={`${compact ? 'w-8 h-8' : 'w-9 h-9'} rounded-lg border border-[#caa15a]/50`}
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
              +{roi.gainGdp}
              {!isMaxed && (
                <span className="text-[10px] text-emerald-300 ml-1">
                  (+{roi.estimatedDailyGoldGain.toFixed(1)}A/g)
                </span>
              )}
            </div>
          </div>

          <div
            className="rounded-lg bg-[#110d0a] border border-[#caa15a]/25 px-2 py-1.5"
            title="Yaklaşık Altın geri dönüş süresi (Miras maliyeti hariç)"
          >
            <div className="text-[9.5px] font-sans text-[#a99980] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="scale" className="w-2.5 h-2.5 text-[#e0b86e]" />
              <span>Amorti</span>
            </div>
            <div className="text-xs font-extrabold text-[#e0b86e] mt-0.5">
              {isMaxed ? 'Tavan' : roi.paybackDays > 0 ? `~${roi.paybackDays}g` : '—'}
            </div>
          </div>
        </div>
        <p
          data-testid="investment-roi-caveat"
          className="text-[9.5px] leading-snug text-[#a99980]"
        >
          Günlük Altın ve amorti yaklaşık tahmindir; bütçe, teknoloji, savaş, abluka, enerji ve olaylar gerçek tick’i değiştirebilir. Miras maliyeti amortiye dahil değildir.
        </p>

        {/* Tangible Instant Investment Pulse Banner */}
        {investBurst && (
          <div
            key={investBurst.key}
            data-testid="economy-invest-feedback-burst"
            className="px-2.5 py-1.5 rounded-lg bg-emerald-950/75 border border-emerald-400/55 flex items-center justify-between text-[10.5px] font-bold text-emerald-200 animate-pulse"
          >
            <span>Yatırım Tamamlandı</span>
            <span className="font-mono-num">
              +{investBurst.gainGdp} GSYİH · +{investBurst.dailyGold.toFixed(1)} A/g
            </span>
          </div>
        )}

        {/* Capacity Progress Bar */}
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/30 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8f6a34] via-[#caa15a] to-[#f0cb7e] transition-all duration-300"
              style={{ width: `${roi.utilizationPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#b8a990]">
            <span>Kapasite %{roi.utilizationPct}</span>
            <span>Nüfus {(territory.population / 1000).toFixed(0)}B</span>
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
            setInvestBurst({
              gainGdp: roi.gainGdp,
              dailyGold: roi.estimatedDailyGoldGain,
              key: Date.now(),
            });
            window.setTimeout(() => setInvestBurst(null), 2400);
            onInvestInProvinceEconomy(territory.id);
          }}
          className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold font-mono-num border flex items-center justify-between gap-2 transition-all active:scale-[0.98] ${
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
                : 'Ekonomiye Yatırım Yap'}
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

export interface ProvinceEconomyCityRow {
  territory: Territory;
  resMeta: (typeof RESOURCE_INFO)[keyof typeof RESOURCE_INFO];
  dev: ReturnType<typeof calculateProvinceDevelopment>;
  econInvest: ReturnType<typeof estimateProvinceEconomyInvestmentRoi>;
}

interface ProvinceEconomyCitiesListProps {
  rows: ProvinceEconomyCityRow[];
  playerNation: Nation;
  onSelectTerritory: (id: string) => void;
  onInvestInProvinceEconomy?: (territoryId?: string) => void;
}

export const ProvinceEconomyCitiesList: React.FC<ProvinceEconomyCitiesListProps> = ({
  rows,
  playerNation,
  onSelectTerritory,
  onInvestInProvinceEconomy,
}) => {
  const [sortMode, setSortMode] = useState<'DEV' | 'PAYBACK'>('DEV');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const availLegacy = getNationLegacyPoints(playerNation);

  const sortedRows = useMemo(() => {
    if (sortMode === 'DEV') return rows;
    return [...rows].sort((a, b) => {
      const aInvestable = !a.territory.isOccupied && a.econInvest.remainingCap > 0 && a.econInvest.paybackDays > 0;
      const bInvestable = !b.territory.isOccupied && b.econInvest.remainingCap > 0 && b.econInvest.paybackDays > 0;
      if (aInvestable !== bInvestable) return aInvestable ? -1 : 1;
      if (aInvestable && bInvestable && a.econInvest.paybackDays !== b.econInvest.paybackDays) {
        return a.econInvest.paybackDays - b.econInvest.paybackDays;
      }
      return b.dev.developmentScore - a.dev.developmentScore;
    });
  }, [rows, sortMode]);

  const rowById = useMemo(
    () => new Map(rows.map((r) => [r.territory.id, r])),
    [rows]
  );

  const validSelectedIds = useMemo(
    () =>
      selectedIds.filter((id) => {
        const row = rowById.get(id);
        return Boolean(row && !row.territory.isOccupied && row.econInvest.remainingCap > 0);
      }),
    [selectedIds, rowById]
  );

  const bulkSummary = useMemo(() => {
    let totalGold = 0;
    let totalLegacy = 0;
    let totalGdpGain = 0;
    let totalDailyGold = 0;
    for (const id of validSelectedIds) {
      const row = rowById.get(id);
      if (!row) continue;
      totalGold += row.econInvest.goldCost;
      totalLegacy += row.econInvest.legacyCost;
      totalGdpGain += row.econInvest.gainGdp;
      totalDailyGold += row.econInvest.estimatedDailyGoldGain;
    }
    return {
      totalGold,
      totalLegacy,
      totalGdpGain,
      totalDailyGold,
      canAfford:
        validSelectedIds.length > 0 &&
        playerNation.treasury >= totalGold &&
        availLegacy >= totalLegacy,
    };
  }, [validSelectedIds, rowById, playerNation.treasury, availLegacy]);

  const toggleSelect = (territoryId: string) => {
    setSelectedIds((prev) =>
      prev.includes(territoryId)
        ? prev.filter((id) => id !== territoryId)
        : [...prev, territoryId]
    );
  };

  return (
    <div className="space-y-2" data-testid="eco-cities-panel">
      <div className="flex items-center justify-between gap-2 bg-[#14100c] border border-[#caa15a]/30 rounded-xl px-2.5 py-1.5">
        <span className="text-[10.5px] font-bold text-[#d8cbb5]">
          Sıralama ({rows.length} Şehir)
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={sortMode === 'DEV'}
            onClick={() => setSortMode('DEV')}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              sortMode === 'DEV'
                ? 'bg-[#caa15a] text-[#14100c]'
                : 'bg-[#1b1510] text-[#c5b79e] hover:text-white'
            }`}
          >
            Gelişmişlik
          </button>
          <button
            type="button"
            data-testid="eco-cities-sort-payback"
            aria-pressed={sortMode === 'PAYBACK'}
            aria-label="Altın geri dönüş süresine göre sırala (Miras maliyeti hariç)"
            onClick={() => setSortMode('PAYBACK')}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              sortMode === 'PAYBACK'
                ? 'bg-[#caa15a] text-[#14100c]'
                : 'bg-[#1b1510] text-[#c5b79e] hover:text-white'
            }`}
          >
            En Hızlı Geri Dönüş
          </button>
        </div>
      </div>
      <p className="px-1 text-[9.5px] leading-snug text-[#a99980]">
        Günlük Altın ve amorti yaklaşık tahmindir; bütçe, teknoloji, savaş, abluka, enerji ve olaylar sonucu değiştirebilir. Miras maliyeti hariçtir.
      </p>

      {validSelectedIds.length >= 2 && onInvestInProvinceEconomy && (
        <div
          data-testid="eco-bulk-investment-preview"
          className="rounded-xl bg-[#1a140e] border border-[#e0b86e]/60 p-2.5 space-y-1.5 text-[11px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#faf3e3]">
              Toplu Yatırım ({validSelectedIds.length} Eyalet)
            </span>
            <span className="font-mono-num font-extrabold text-[#e0b86e]">
              {bulkSummary.totalGold.toLocaleString('tr-TR')} A · {bulkSummary.totalLegacy} M
            </span>
          </div>
          <div className="text-[10px] text-[#c5b79e]">
            Yaklaşık +{bulkSummary.totalGdpGain} GSYİH (+{bulkSummary.totalDailyGold.toFixed(1)} A/g). Gerçek tick bütçe, teknoloji, savaş, abluka ve olaylara göre değişir; amorti hesabı Miras maliyetini içermez.
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 rounded-lg bg-[#14100c] border border-[#caa15a]/30 text-[10.5px] font-bold text-[#d8cbb5] cursor-pointer"
            >
              Temizle
            </button>
            <button
              type="button"
              data-testid="eco-bulk-investment-confirm"
              disabled={!bulkSummary.canAfford}
              onClick={() => {
                if (!bulkSummary.canAfford) return;
                sound.playCoin?.();
                for (const tid of validSelectedIds) {
                  onInvestInProvinceEconomy(tid);
                }
                setSelectedIds([]);
              }}
              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] disabled:opacity-50 text-[10.5px] font-extrabold text-[#14100c] cursor-pointer"
            >
              Seçililere Yatırım Yap
            </button>
          </div>
        </div>
      )}

      <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-0.5">
        {sortedRows.map(({ territory, resMeta, dev, econInvest }) => {
          const isMaxed = Boolean(territory.isOccupied) || econInvest.remainingCap <= 0;
          const canAfford =
            !isMaxed &&
            playerNation.treasury >= econInvest.goldCost &&
            availLegacy >= econInvest.legacyCost;
          const checked = validSelectedIds.includes(territory.id);
          return (
            <div
              key={territory.id}
              data-testid={`eco-city-row-${territory.id}`}
              data-payback-days={econInvest.paybackDays}
              className="rounded-xl bg-[#17120d] border border-[#caa15a]/25 p-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!isMaxed && onInvestInProvinceEconomy && (
                  <input
                    type="checkbox"
                    aria-label={`${cleanProvinceName(territory.name)} toplu yatırım seçimi`}
                    checked={checked}
                    onChange={() => toggleSelect(territory.id)}
                    className="w-4 h-4 accent-[#caa15a] shrink-0 cursor-pointer"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    sound.playSelectTerritory?.();
                    onSelectTerritory(territory.id);
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ResourceIllustratedBadge
                    resource={territory.resource}
                    color={resMeta.color}
                    sizeClass="w-8 h-8 rounded-lg shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#faf3e3] truncate">
                      {cleanProvinceName(territory.name)}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#b8a990] flex flex-wrap items-center gap-1.5">
                      <span className="text-emerald-400 font-bold">+{dev.effectiveDailyGdp}A/g</span>
                      <span>·</span>
                      <span>
                        {isMaxed
                          ? 'Tavan'
                          : econInvest.paybackDays > 0
                          ? `~${econInvest.paybackDays}g`
                          : '-'}
                      </span>
                    </div>
                  </div>
                </button>
              </div>

              {onInvestInProvinceEconomy && (
                <button
                  type="button"
                  data-testid={`eco-city-invest-${territory.id}`}
                  disabled={!canAfford}
                  onClick={() => {
                    if (!canAfford) return;
                    sound.playCoin?.();
                    onInvestInProvinceEconomy(territory.id);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold font-mono-num shrink-0 transition-colors ${
                    canAfford
                      ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] cursor-pointer'
                      : 'bg-[#120e0a] border border-[#caa15a]/20 text-[#7c6f5c] cursor-not-allowed'
                  }`}
                >
                  {isMaxed ? 'Tavan' : `${econInvest.goldCost}A · ${econInvest.legacyCost}M`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
