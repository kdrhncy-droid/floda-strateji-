import React, { useMemo, useState } from 'react';
import { RESOURCE_INFO } from '../../../data/world2026Data';
import type { ProvinceEconomyInvestmentRoi } from '../../../engine/core/economyInvestmentRoi';
import { calculateProvinceDevelopment } from '../../../engine/simulationEngine';
import { getNationLegacyPoints } from '../../../engine/civilizationLegacyEngine';
import type { Nation, Territory } from '../../../types/game';
import { cleanProvinceName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg, ResourceIllustratedBadge } from '../../illustrations/AoH3Illustrations';
import type { CommandDrawersProps } from '../drawerTypes';

type CitySort = 'DEVELOPMENT' | 'PAYBACK';
type CityRow = {
  territory: Territory;
  resMeta: (typeof RESOURCE_INFO)[keyof typeof RESOURCE_INFO];
  dev: ReturnType<typeof calculateProvinceDevelopment>;
  econInvest: ProvinceEconomyInvestmentRoi;
};

interface ProvinceEconomyCitiesListProps {
  rows: CityRow[];
  playerNation: Nation;
  onSelectTerritory: (territoryId: string) => void;
  onInvestInProvinceEconomy?: (territoryId?: string) => void;
  onSetActiveTab?: CommandDrawersProps['onSetActiveTab'];
}

export const ProvinceEconomyCitiesList: React.FC<ProvinceEconomyCitiesListProps> = ({
  rows,
  playerNation,
  onSelectTerritory,
  onInvestInProvinceEconomy,
  onSetActiveTab,
}) => {
  const [citySort, setCitySort] = useState<CitySort>('DEVELOPMENT');
  const [selectedCityIds, setSelectedCityIds] = useState<Set<string>>(() => new Set());

  const sortedCityRows = useMemo(() => {
    const sorted = [...rows];
    if (citySort === 'PAYBACK') {
      sorted.sort((a, b) => {
        const aCanInvest = !a.territory.isOccupied && a.econInvest.remainingCap > 0;
        const bCanInvest = !b.territory.isOccupied && b.econInvest.remainingCap > 0;
        if (aCanInvest !== bCanInvest) return aCanInvest ? -1 : 1;
        const aPayback = a.econInvest.paybackDays;
        const bPayback = b.econInvest.paybackDays;
        if ((aPayback > 0) !== (bPayback > 0)) return aPayback > 0 ? -1 : 1;
        return (aPayback > 0 ? aPayback - bPayback : 0) ||
          b.dev.developmentScore - a.dev.developmentScore;
      });
    }
    return sorted;
  }, [rows, citySort]);

  const selectedInvestmentRows = useMemo(
    () => sortedCityRows.filter(({ territory, econInvest }) =>
      selectedCityIds.has(territory.id) && !territory.isOccupied && econInvest.remainingCap > 0
    ),
    [sortedCityRows, selectedCityIds]
  );
  const bulkTotals = useMemo(() => selectedInvestmentRows.reduce(
    (totals, row) => ({
      goldCost: totals.goldCost + row.econInvest.goldCost,
      legacyCost: totals.legacyCost + row.econInvest.legacyCost,
      gainGdp: totals.gainGdp + Math.min(row.econInvest.gainGdp, row.econInvest.remainingCap),
      dailyGoldGain: totals.dailyGoldGain + row.econInvest.estimatedDailyGoldGain,
    }),
    { goldCost: 0, legacyCost: 0, gainGdp: 0, dailyGoldGain: 0 }
  ), [selectedInvestmentRows]);
  const bulkPaybackDays = bulkTotals.dailyGoldGain > 0
    ? Math.max(1, Math.round(bulkTotals.goldCost / bulkTotals.dailyGoldGain))
    : 0;
  const bulkPaybackLabel = bulkPaybackDays > 0
    ? `~${bulkPaybackDays.toLocaleString('tr-TR')} gün Altın dönüşü`
    : 'Altın dönüşü şu an ölçülemiyor';
  const hasBulkResources = playerNation.treasury >= bulkTotals.goldCost &&
    getNationLegacyPoints(playerNation) >= bulkTotals.legacyCost;
  const canConfirmBulk = Boolean(onInvestInProvinceEconomy) &&
    selectedInvestmentRows.length > 0 && hasBulkResources;
  const maxDevScore = Math.max(100, rows[0]?.dev.developmentScore ?? 100);

  return (
    <div className="space-y-3">
      <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl overflow-hidden">
        <div className="px-3 py-2 border-b border-[#caa15a]/25 flex items-center justify-between gap-2 bg-[#1a140f]">
          <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-1.5">
            <AoH3PaintedEmblem id="eco_invest" size="2xs" fallback={<AoH3GlyphSvg name="gold" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />} />
            <span>Eyalet Ekonomi Yatırımı</span>
          </h3>
          <div className="flex items-center gap-2">
            {onSetActiveTab && (
              <button
                type="button"
                data-testid="eco-cities-open-construction-btn"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('CONSTRUCTION');
                }}
                className="px-2 py-0.5 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/40 text-[10.5px] font-bold text-[#e0b86e] inline-flex items-center gap-1 cursor-pointer"
              >
                <AoH3GlyphSvg name="hammer" className="w-3 h-3 shrink-0" />
                <span>İnşaat</span>
              </button>
            )}
            <span className="font-mono-num text-[11px] text-[#e0b86e] font-bold">{rows.length} Şehir</span>
          </div>
        </div>

        <div className="px-2.5 py-1.5 border-b border-[#caa15a]/15 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold text-[#a99980]">Sıralama</span>
          <div className="flex items-center gap-1 rounded-lg bg-[#110d0a] p-0.5 border border-[#caa15a]/20">
            <button
              type="button"
              data-testid="eco-cities-sort-development"
              aria-pressed={citySort === 'DEVELOPMENT'}
              onClick={() => setCitySort('DEVELOPMENT')}
              className={`min-h-[28px] px-2 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${citySort === 'DEVELOPMENT' ? 'bg-[#caa15a] text-[#14100c]' : 'text-[#c5b79e] hover:text-[#faf3e3]'}`}
            >
              Gelişim
            </button>
            <button
              type="button"
              data-testid="eco-cities-sort-payback"
              aria-label="Tahmini Altın geri dönüşüne göre sırala; Miras maliyeti hariç"
              aria-pressed={citySort === 'PAYBACK'}
              onClick={() => setCitySort('PAYBACK')}
              className={`min-h-[28px] px-2 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${citySort === 'PAYBACK' ? 'bg-[#caa15a] text-[#14100c]' : 'text-[#c5b79e] hover:text-[#faf3e3]'}`}
            >
              Altın dönüşü
            </button>
          </div>
        </div>

        {selectedCityIds.size > 0 && (
          <div data-testid="eco-bulk-investment-preview" className="mx-2.5 my-2 rounded-xl border border-[#e0b86e]/45 bg-[#20180f] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#f3ead7]">{selectedInvestmentRows.length} eyalet için yatırım önizlemesi</span>
              <span className="font-mono-num text-[10px] font-bold text-[#e0b86e]">{bulkTotals.goldCost.toLocaleString('tr-TR')} A · {bulkTotals.legacyCost} M</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[10px] text-[#c5b79e]">
              <span>Tahmini getiri: <strong className="text-emerald-300">+{bulkTotals.dailyGoldGain.toFixed(1)} A/g</strong></span>
              <span>+{bulkTotals.gainGdp} GSYİH · {bulkPaybackLabel}</span>
            </div>
            <p className="text-[9px] leading-snug text-[#9f927d]">Yaklaşık gelir tahminidir; Miras maliyetini ve günlük hazine yuvarlamalarını içermez.</p>
            {canConfirmBulk ? (
              <button
                type="button"
                data-testid="eco-bulk-investment-confirm"
                onClick={() => {
                  for (const row of selectedInvestmentRows) onInvestInProvinceEconomy?.(row.territory.id);
                  setSelectedCityIds(new Set());
                }}
                className="w-full min-h-[34px] rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-[10.5px] font-extrabold cursor-pointer hover:brightness-105"
              >
                Seçililere yatırım yap
              </button>
            ) : (
              <p className="text-[10px] font-semibold text-rose-300" role="status">
                {!onInvestInProvinceEconomy
                  ? 'Yatırım işlemi bu görünümde kullanılamıyor.'
                  : !hasBulkResources
                  ? `Yetersiz kaynak: ${playerNation.treasury < bulkTotals.goldCost ? 'Altın' : 'Miras Puanı'} gerekiyor.`
                  : 'Seçilen eyaletlerde yatırım yapılamıyor.'}
              </p>
            )}
          </div>
        )}

        <div className="divide-y divide-[#caa15a]/15 lg:max-h-[340px] lg:overflow-y-auto">
          {sortedCityRows.map(({ territory, resMeta, dev, econInvest }) => {
            const fillPct = Math.max(8, Math.min(100, Math.round((dev.developmentScore / maxDevScore) * 100)));
            const isMaxed = territory.isOccupied || econInvest.currentInvested >= econInvest.maxCap;
            const canAffordInvest = Boolean(onInvestInProvinceEconomy && !isMaxed &&
              playerNation.treasury >= econInvest.goldCost &&
              getNationLegacyPoints(playerNation) >= econInvest.legacyCost);
            const selected = selectedCityIds.has(territory.id);

            return (
              <div
                key={territory.id}
                data-testid={`eco-city-row-${territory.id}`}
                data-payback-days={econInvest.paybackDays}
                data-investable={!isMaxed}
                data-selected={selected}
                className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[#1e1812] transition-colors"
              >
                <input
                  type="checkbox"
                  data-testid={`eco-city-select-${territory.id}`}
                  aria-label={`${cleanProvinceName(territory.name)} eyaletini toplu yatırıma ekle`}
                  checked={selected}
                  disabled={isMaxed}
                  onChange={() => setSelectedCityIds((current) => {
                    const next = new Set(current);
                    if (next.has(territory.id)) next.delete(territory.id);
                    else next.add(territory.id);
                    return next;
                  })}
                  className="w-4 h-4 shrink-0 accent-[#d5a953] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                />
                <button type="button" onClick={() => onSelectTerritory(territory.id)} className="min-w-0 flex-1 text-left flex items-center gap-2 cursor-pointer">
                  <ResourceIllustratedBadge resource={territory.resource} color={resMeta.color} sizeClass="w-8 h-8 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0 flex items-center gap-1">
                        {territory.isCapital && <AoH3GlyphSvg name="star" className="w-3 h-3 text-[#e0b86e] shrink-0" />}
                        <span className="text-xs font-bold text-[#f3ead7] truncate">{cleanProvinceName(territory.name)}</span>
                      </div>
                      <span className="font-mono-num text-[11px] font-bold text-emerald-400 shrink-0">+{dev.effectiveDailyGdp}A/g</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#b8a990] truncate max-w-[76px] shrink-0">{resMeta.shortName}</span>
                      <div className="relative flex-1 h-3.5 rounded bg-[#0d0a07] border border-[#caa15a]/30 overflow-hidden flex items-center px-1">
                        <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]" style={{ width: `${fillPct}%` }} />
                        <span className="relative z-10 font-mono-num text-[9px] font-extrabold text-[#faf3e3] drop-shadow">Gelişim {dev.developmentScore} · Kota {econInvest.currentInvested}/{econInvest.maxCap}</span>
                      </div>
                    </div>
                  </div>
                </button>
                {!isMaxed && onInvestInProvinceEconomy ? (
                  <button
                    type="button"
                    data-testid={`eco-city-invest-${territory.id}`}
                    disabled={!canAffordInvest}
                    onClick={() => onInvestInProvinceEconomy(territory.id)}
                    title={`${cleanProvinceName(territory.name)}: +${econInvest.gainGdp} GSYİH (+${econInvest.estimatedDailyGoldGain.toFixed(1)}A/g tahmini, Altın geri dönüşü ${econInvest.paybackDays > 0 ? `~${econInvest.paybackDays}g` : 'ölçülemiyor'}; Miras hariç)`}
                    className={`min-h-[38px] min-w-[78px] px-2 py-1 rounded-lg border font-mono-num text-center flex flex-col items-center justify-center shrink-0 transition-colors ${canAffordInvest ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] font-black shadow cursor-pointer hover:brightness-105' : 'bg-[#16120e] border-[#caa15a]/25 text-[#8a7d68] cursor-not-allowed'}`}
                  >
                    <span className="text-[11px] font-extrabold leading-tight">{econInvest.legacyCost > 0 ? `${econInvest.goldCost}A·${econInvest.legacyCost}M` : `${econInvest.goldCost}A`}</span>
                    <span className={`text-[9px] font-bold leading-tight ${canAffordInvest ? 'text-[#14100c]/85' : 'text-emerald-400/70'}`}>
                      +{econInvest.gainGdp} GSYİH · {econInvest.paybackDays > 0 ? `~${econInvest.paybackDays}g Altın` : 'Altın dönüşü —'}
                    </span>
                  </button>
                ) : (
                  <span className="px-2 py-1 rounded-lg bg-[#16120e] border border-emerald-500/35 text-[10px] font-bold text-emerald-400 shrink-0">Maks</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
