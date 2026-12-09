import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Crown,
  Search,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { Nation, Territory } from '../../types/game';
import {
  computeInvestInProvinceManpowerCost,
  PROVINCE_MANPOWER_INVEST_CAP_GAIN,
  PROVINCE_MANPOWER_INVEST_DAILY_GAIN,
} from '../../engine/civilizationLegacyEngine';
import { computeBulkManpowerInvestmentPackages } from '../../engine/actions/development/bulkInvestmentEngine';
import { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { cleanProvinceName, formatPopulation } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import bldBarracksArt from '../../assets/images/bld_barracks_garrison_1795623057346.jpg';

interface ManpowerInvestmentModalProps {
  open: boolean;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap: number;
  territories: Record<string, Territory>;
  onClose: () => void;
  onInvestInProvinceManpower: (territoryId?: string) => void;
  onFocusTerritory?: (territoryId: string) => void;
}

export const ManpowerInvestmentModal: React.FC<ManpowerInvestmentModalProps> = ({
  open,
  playerNation,
  playerEconomy,
  playerManpowerCap,
  territories,
  onClose,
  onInvestInProvinceManpower,
  onFocusTerritory,
}) => {
  const dialogRef = useAccessibleDialog(open, onClose);
  const [searchQuery, setSearchQuery] = useState('');

  const bulkManpower = useMemo(
    () => computeBulkManpowerInvestmentPackages(playerNation, territories),
    [playerNation, territories]
  );

  const cityRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return Object.values(territories)
      .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
      .map((t) => {
        const info = computeInvestInProvinceManpowerCost(t, playerNation);
        return {
          territory: t,
          name: cleanProvinceName(t.name),
          ...info,
          isMaxed: info.currentLevel >= info.maxLevel,
          canAfford: playerNation.treasury >= info.goldCost,
        };
      })
      .filter((row) =>
        q ? row.name.toLocaleLowerCase('tr-TR').includes(q) : true
      )
      .sort(
        (a, b) =>
          Number(a.isMaxed) - Number(b.isMaxed) ||
          Number(b.territory.isCapital) - Number(a.territory.isCapital) ||
          a.goldCost - b.goldCost
      );
  }, [territories, playerNation, searchQuery]);

  const bestAutoRow = useMemo(
    () => cityRows.find((r) => !r.isMaxed) ?? null,
    [cityRows]
  );

  if (!open) return null;

  const monthlyManpower = Math.round(playerEconomy.dailyManpower * 30);
  const poolPct = Math.min(
    100,
    Math.round(
      (Math.max(0, playerNation.manpower) / Math.max(1, playerManpowerCap)) * 100
    )
  );

  return (
    <div
      data-testid="manpower-investment-modal"
      className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 bg-black/78 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sound.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manpower-invest-modal-title"
        tabIndex={-1}
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#16120e] border border-[#c89d54]/50 shadow-[0_24px_64px_rgba(0,0,0,0.88)] overflow-hidden text-[#f2e8d5]"
      >
        {/* Compact Oil-Painted Banner Header (Mobile Landscape Friendly) */}
        <div className="relative px-4 py-3 sm:py-3.5 border-b border-[#c89d54]/35 overflow-hidden shrink-0">
          <img
            src={bldBarracksArt}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-[50%_38%] opacity-30 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#120e0a]/95 via-[#17120d]/85 to-[#120e0a]/92 pointer-events-none" />

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#c89d54]/20 border border-[#e0b86e]/55 flex items-center justify-center shrink-0">
                <UserRound className="w-4.5 h-4.5 text-[#f3d47c]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="manpower-invest-modal-title"
                  className="font-display text-sm sm:text-base font-bold text-[#f6ead3] truncate"
                >
                  İnsan Gücü &amp; AoH3 Toplu Seferberlik Yatırımları
                </h2>
                <p className="text-[11px] text-[#c7b79b] truncate">
                  Şehirlerinize tekli veya toplu yatırım yaparak aylık insan gücü kazanımını ve azami asker havuzunu kalıcı artırın
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 rounded-lg bg-[#1c1610]/90 border border-[#c89d54]/40 text-xs font-mono-num font-bold text-[#f3d47c] inline-flex items-center gap-1">
                <AoH3PaintedEmblem id="gold" size="2xs" />
                {Math.round(playerNation.treasury).toLocaleString('tr-TR')}
              </span>
              <button
                type="button"
                data-testid="manpower-invest-close-btn"
                onClick={() => {
                  sound.playClick();
                  onClose();
                }}
                aria-label="Kapat"
                className="w-9 h-9 rounded-xl bg-[#221b14] hover:bg-[#2e251b] border border-[#c89d54]/35 text-[#d8cab2] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Summary Metrics + AoH3 Bulk Manpower Packages + Quick Auto-Invest Bar */}
        <div className="px-3.5 sm:px-4 py-2.5 bg-[#120f0b] border-b border-[#2e261d] shrink-0 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#1b1611] border border-[#382e22] px-2.5 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#a8997f]">
                Mevcut / Azami Havuz
              </div>
              <div className="text-xs sm:text-sm font-mono-num font-extrabold text-[#f5ebd6] mt-0.5">
                {Math.round(playerNation.manpower).toLocaleString('tr-TR')}{' '}
                <span className="text-[#9e8f77] font-semibold">
                  / {playerManpowerCap.toLocaleString('tr-TR')}
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[#0e0b08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#b5893d] to-[#f0cb75]"
                  style={{ width: `${poolPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#1b1611] border border-emerald-500/30 px-2.5 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#a8997f]">
                Aylık İnsan Gücü Artışı
              </div>
              <div
                data-testid="manpower-modal-monthly-gain"
                className="text-xs sm:text-sm font-mono-num font-extrabold text-emerald-300 mt-0.5"
              >
                +{monthlyManpower.toLocaleString('tr-TR')} / ay
              </div>
              <div className="text-[10px] font-mono-num text-[#b4a68e] mt-0.5">
                Günlük: +{Math.round(playerEconomy.dailyManpower).toLocaleString('tr-TR')}/gün
              </div>
            </div>

            <div className="rounded-xl bg-[#1b1611] border border-[#c89d54]/30 px-2.5 py-2 flex flex-col justify-between">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#a8997f]">
                Ulusal Seferberlik Kademesi
              </div>
              <div className="text-[11px] font-bold text-[#f0d28a] mt-0.5 font-mono-num">
                {bulkManpower.totalLevels}/{bulkManpower.totalMaxLevels} (%{bulkManpower.nationalUtilizationPct})
              </div>
              <div className="text-[10px] text-[#b4a68e]">
                +{PROVINCE_MANPOWER_INVEST_DAILY_GAIN * 30}/ay · +{PROVINCE_MANPOWER_INVEST_CAP_GAIN.toLocaleString('tr-TR')} Havuz
              </div>
            </div>
          </div>

          {/* AoH3 Bulk Manpower Investment Grid (1x, 3x, 5x, 10x Cities) */}
          <div
            data-testid="aoh3-bulk-manpower-packages"
            className="rounded-xl bg-[#18130e] border border-[#c89d54]/35 p-2 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[10.5px] font-extrabold text-[#f3ead7] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#f0cb75]" />
                <span>AoH3 Toplu İnsan Gücü Yatırımı (1 · 3 · 5 · 10 Şehir)</span>
              </span>
              <span className="text-[9.5px] text-[#b8aa92]">
                Kademeli artan maliyet · Erken kartopu dengeli
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {bulkManpower.packages.map((pkg) => (
                <button
                  key={pkg.batchSize}
                  type="button"
                  data-testid={`aoh3-bulk-manpower-btn-${pkg.batchSize}`}
                  disabled={!pkg.canAfford || pkg.availableSteps === 0}
                  onClick={() => {
                    if (!pkg.canAfford || pkg.availableSteps === 0) return;
                    sound.playCoin?.();
                    for (const tid of pkg.targetTerritoryIds) {
                      onInvestInProvinceManpower(tid);
                    }
                  }}
                  className={`rounded-xl p-2 border text-left transition-all flex flex-col justify-between gap-1 ${
                    pkg.canAfford && pkg.availableSteps > 0
                      ? 'bg-[#221b13] hover:bg-[#2d2318] border-[#c89d54]/55 hover:border-[#f0cb75] cursor-pointer shadow-sm'
                      : 'bg-[#120e0a]/80 border-[#382e22] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="text-[10.5px] font-extrabold text-[#faf2e0] truncate">
                      {pkg.label}
                    </div>
                    <div className="text-[9px] text-[#b8aa92] truncate">
                      {pkg.targetNamesSummary}
                    </div>
                  </div>
                  <div className="text-[9.5px] font-mono-num text-emerald-300 font-bold">
                    +{pkg.totalMonthlyManpowerGain.toLocaleString('tr-TR')}/ay · +{(pkg.totalCapGain / 1000).toFixed(0)}B Havuz
                  </div>
                  <div className="pt-1 border-t border-[#c89d54]/20 flex items-center justify-between font-mono-num text-[10px] font-extrabold text-[#f3d47c]">
                    <span>{pkg.availableSteps} Kademe</span>
                    <span>{pkg.totalGoldCost.toLocaleString('tr-TR')}A</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#9c8d74] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Yatırım yapılacak şehri ara..."
                className="w-full min-h-[36px] pl-8 pr-3 rounded-xl bg-[#19140f] border border-[#3a3023] text-xs text-[#f2e8d5] placeholder:text-[#847763] focus:outline-none focus:border-[#c89d54]"
              />
            </div>

            {bestAutoRow && (
              <button
                type="button"
                data-testid="manpower-quick-invest-btn"
                disabled={!bestAutoRow.canAfford}
                onClick={() => onInvestInProvinceManpower(bestAutoRow.territory.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                  bestAutoRow.canAfford
                    ? 'bg-[#c89d54] hover:bg-[#dcb468] text-[#14100b] border-[#f0d394] cursor-pointer'
                    : 'bg-[#211b15] border-[#382e22] text-[#7f725e] cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>
                  En Uygun Şehre Yatırım ({bestAutoRow.name} · {bestAutoRow.goldCost}A)
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Province List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {cityRows.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#9c8d74]">
              Aramanızla eşleşen şehir bulunamadı.
            </div>
          ) : (
            cityRows.map((row) => (
              <div
                key={row.territory.id}
                data-testid={`manpower-city-row-${row.territory.id}`}
                className="rounded-xl bg-[#1b1611] border border-[#332a1f] hover:border-[#6e5630] px-3 py-2.5 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {row.territory.isCapital && (
                      <Crown className="w-3.5 h-3.5 text-[#f0cb75] shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (onFocusTerritory) {
                          sound.playClick();
                          onFocusTerritory(row.territory.id);
                        }
                      }}
                      className="text-xs sm:text-sm font-bold text-[#f4ead5] hover:text-[#f0cb75] truncate inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{row.name}</span>
                      {onFocusTerritory && (
                        <ArrowUpRight className="w-3 h-3 opacity-65 shrink-0" />
                      )}
                    </button>
                    <span className="px-1.5 py-0.5 rounded bg-[#272018] border border-[#c89d54]/35 text-[10px] font-mono-num font-bold text-[#e6c47a]">
                      Kademe {row.currentLevel}/{row.maxLevel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#b8aa92] mt-1">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Users className="w-3 h-3 text-[#c89d54]" />
                      Nüfus: {formatPopulation(row.territory.population)}
                    </span>
                    <span className="text-emerald-300 font-semibold font-mono-num">
                      +{row.monthlyManpowerGain}/ay İnsan Gücü · +
                      {row.capGain.toLocaleString('tr-TR')} Havuz
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid={`manpower-invest-btn-${row.territory.id}`}
                  disabled={row.isMaxed || !row.canAfford}
                  onClick={() => onInvestInProvinceManpower(row.territory.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    row.isMaxed
                      ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300 cursor-default'
                      : row.canAfford
                      ? 'bg-[#2a2117] hover:bg-[#c89d54] text-[#f3d47c] hover:text-[#14100b] border-[#c89d54]/60 cursor-pointer'
                      : 'bg-[#17130e] border-[#2e261d] text-[#736754] cursor-not-allowed'
                  }`}
                >
                  {row.isMaxed ? (
                    <span>Azami</span>
                  ) : (
                    <>
                      <AoH3PaintedEmblem id="gold" size="2xs" />
                      <span className="font-mono-num">{row.goldCost}</span>
                      <span>Yatırım Yap</span>
                    </>
                  )}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
