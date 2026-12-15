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
import { GameModeId, Nation, Territory } from '../../types/game';
import {
  computeInvestInProvinceManpowerCost,
  PROVINCE_MANPOWER_INVEST_CAP_GAIN,
  PROVINCE_MANPOWER_INVEST_DAILY_GAIN,
} from '../../engine/civilizationLegacyEngine';
import { computeBulkManpowerInvestmentPackages } from '../../engine/actions/development/bulkInvestmentEngine';
import { computeNationRegimentStats, NationEconomyBreakdown } from '../../engine/simulationEngine';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { cleanProvinceName, formatPopulation, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import bldBarracksArt from '../../assets/images/bld_barracks_garrison_1795623057346.jpg';
import { PopulationManpowerArmyLinkCard } from './PopulationManpowerArmyLinkCard';

interface ManpowerInvestmentModalProps {
  open: boolean;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap: number;
  territories: Record<string, Territory>;
  gameMode?: GameModeId;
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
  gameMode = 'STANDARD_2026',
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

  const ownedTerritories = useMemo(
    () => Object.values(territories).filter((t) => t && t.ownerId === playerNation.id),
    [territories, playerNation.id]
  );
  const currentArmy = useMemo(() => {
    let total = 0;
    for (const territory of ownedTerritories) {
      total += territory.garrison || 0;
      for (const army of territory.stationedArmies || []) {
        if (army.ownerId === playerNation.id) total += army.troops || 0;
      }
    }
    return total;
  }, [ownedTerritories, playerNation.id]);
  const armyStats = useMemo(
    () => computeNationRegimentStats(playerNation, ownedTerritories, currentArmy, gameMode),
    [playerNation, ownedTerritories, currentArmy, gameMode]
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
      className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-1 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] bg-black/78 backdrop-blur-sm"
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
        className="w-full max-w-3xl [@media(max-height:540px)_and_(orientation:landscape)]:max-w-none max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:h-[calc(100dvh-0.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-0.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl bg-[#16120e] border border-[#c89d54]/50 shadow-[0_24px_64px_rgba(0,0,0,0.88)] overflow-hidden text-[#f2e8d5]"
      >
        {/* Compact Oil-Painted Banner Header (Mobile Landscape Friendly) */}
        <div className="relative px-4 py-3 sm:py-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 border-b border-[#c89d54]/35 overflow-hidden shrink-0">
          <img
            src={bldBarracksArt}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-[50%_38%] opacity-30 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#120e0a]/95 via-[#17120d]/85 to-[#120e0a]/92 pointer-events-none" />

          <div className="relative flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 [@media(max-height:540px)_and_(orientation:landscape)]:w-7 [@media(max-height:540px)_and_(orientation:landscape)]:h-7 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#c89d54]/20 border border-[#e0b86e]/55 flex items-center justify-center shrink-0">
                <UserRound className="w-4.5 h-4.5 [@media(max-height:540px)_and_(orientation:landscape)]:w-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:h-3.5 text-[#f3d47c]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="manpower-invest-modal-title"
                  className="font-display text-sm sm:text-base [@media(max-height:540px)_and_(orientation:landscape)]:text-xs font-bold text-[#f6ead3] truncate"
                >
                  İnsan Gücü &amp; Toplu Seferberlik Yatırımları
                </h2>
                <p className="text-[11px] text-[#c7b79b] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                  Şehirlerinize tekli veya toplu yatırım yaparak aylık insan gücü kazanımını ve azami asker havuzunu kalıcı artırın
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-0.5 rounded-lg bg-[#1c1610]/90 border border-[#c89d54]/40 text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] font-mono-num font-bold text-[#f3d47c] inline-flex items-center gap-1">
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
                className="w-9 h-9 [@media(max-height:540px)_and_(orientation:landscape)]:w-7 [@media(max-height:540px)_and_(orientation:landscape)]:h-7 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#221b14] hover:bg-[#2e251b] border border-[#c89d54]/35 text-[#d8cab2] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Responsive Body: portrait scrolls smoothly as one flow; landscape splits into 2 independent panes */}
        <div
          data-testid="manpower-modal-body"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain [@media(max-height:540px)_and_(orientation:landscape)]:grid [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] [@media(max-height:540px)_and_(orientation:landscape)]:grid-rows-[minmax(0,1fr)] [@media(max-height:540px)_and_(orientation:landscape)]:overflow-hidden"
        >
          {/* Left / Top Pane: Summary Metrics + Bulk Manpower Packages */}
          <div className="px-3.5 sm:px-4 py-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-2 bg-[#120f0b] border-b [@media(max-height:540px)_and_(orientation:landscape)]:border-b-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-r border-[#2e261d] space-y-2 [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-contain">
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <div className="rounded-xl bg-[#1b1611] border border-[#382e22] px-2.5 py-2">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#cabca2] truncate">
                  Asker Havuzu
                </div>
                <div className="text-xs sm:text-sm font-mono-num font-extrabold text-[#f5ebd6] mt-0.5 truncate">
                  {formatTroopsShort(playerNation.manpower)}{' '}
                  <span className="text-[#b8a990] font-semibold text-[10.5px]">
                    / {formatTroopsShort(playerManpowerCap)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-[#0e0b08] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#b5893d] to-[#f0cb75]"
                    style={{ width: `${poolPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#1b1611] border border-emerald-500/35 px-2.5 py-2">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#cabca2] truncate">
                  Aylık Dolum
                </div>
                <div
                  data-testid="manpower-modal-monthly-gain"
                  className="text-xs sm:text-sm font-mono-num font-extrabold text-emerald-300 mt-0.5 truncate"
                >
                  +{monthlyManpower.toLocaleString('tr-TR')}/ay
                </div>
                <div className="text-[10.5px] font-mono-num text-[#cabca2] mt-0.5 truncate">
                  +{Math.round(playerEconomy.dailyManpower).toLocaleString('tr-TR')} asker/gün
                </div>
              </div>

              <div className="rounded-xl bg-[#1b1611] border border-[#c89d54]/35 px-2.5 py-2 flex flex-col justify-between">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#cabca2] truncate">
                  Her Kademe Etkisi
                </div>
                <div className="text-xs font-bold text-[#f0d28a] mt-0.5 font-mono-num truncate">
                  {bulkManpower.totalLevels}/{bulkManpower.totalMaxLevels} (%{bulkManpower.nationalUtilizationPct})
                </div>
                <div className="text-[10.5px] text-emerald-300 truncate font-mono-num">
                  +{PROVINCE_MANPOWER_INVEST_DAILY_GAIN * 30}/ay · +{PROVINCE_MANPOWER_INVEST_CAP_GAIN.toLocaleString('tr-TR')} Tavan
                </div>
              </div>
            </div>

            <PopulationManpowerArmyLinkCard
              population={ownedTerritories.reduce((sum, territory) => sum + (territory.population || 0), 0)}
              manpower={playerNation.manpower}
              manpowerCap={playerManpowerCap}
              currentArmy={currentArmy}
              armyLimit={armyStats.regimentLimit}
              armyLimitTroops={armyStats.limitTroops}
            />

            {/* Bulk Manpower Investment Grid (1x, 3x, 5x, 10x Cities) */}
            <div
              data-testid="aoh3-bulk-manpower-packages"
              className="rounded-xl bg-[#18130e] border border-[#c89d54]/35 p-2 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1 px-0.5">
                <span className="text-[10.5px] font-extrabold text-[#f3ead7] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#f0cb75] shrink-0" />
                  <span>Toplu İnsan Gücü Yatırımı (1 · 3 · 5 · 10 Şehir)</span>
                </span>
                <span className="text-[9px] text-[#b8aa92]">
                  Kademeli maliyet
                </span>
              </div>
              <div className="grid grid-cols-2 [@media(min-width:640px)_and_(min-height:541px)]:grid-cols-4 gap-1.5">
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
                    <div className="text-[9.5px] font-mono-num text-emerald-300 font-bold truncate">
                      +{pkg.totalMonthlyManpowerGain.toLocaleString('tr-TR')}/ay · +{(pkg.totalCapGain / 1000).toFixed(0)}B
                    </div>
                    <div className="pt-1 border-t border-[#c89d54]/20 flex items-center justify-between font-mono-num text-[10px] font-extrabold text-[#f3d47c]">
                      <span>{pkg.availableSteps} Kademe</span>
                      <span>{pkg.totalGoldCost.toLocaleString('tr-TR')}A</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right / Bottom Pane: Search + Quick Invest + Scrollable City List */}
          <div className="flex flex-col min-w-0 [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-hidden">
            <div className="px-3.5 sm:px-4 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-[#14100c] border-b border-[#2e261d] shrink-0">
              <div className="flex flex-col sm:flex-row [@media(max-height:540px)_and_(orientation:landscape)]:flex-row items-stretch sm:items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#9c8d74] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Şehir ara..."
                    className="w-full min-h-[34px] pl-8 pr-2.5 rounded-xl bg-[#19140f] border border-[#3a3023] text-xs text-[#f2e8d5] placeholder:text-[#847763] focus:outline-none focus:border-[#c89d54]"
                  />
                </div>

                {bestAutoRow && (
                  <button
                    type="button"
                    data-testid="manpower-quick-invest-btn"
                    disabled={!bestAutoRow.canAfford}
                    onClick={() => onInvestInProvinceManpower(bestAutoRow.territory.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors shrink-0 max-w-full ${
                      bestAutoRow.canAfford
                        ? 'bg-[#c89d54] hover:bg-[#dcb468] text-[#14100b] border-[#f0d394] cursor-pointer'
                        : 'bg-[#211b15] border-[#382e22] text-[#7f725e] cursor-not-allowed'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Hızlı: {bestAutoRow.name} ({bestAutoRow.goldCost}A)
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Province List */}
            <div
              data-testid="manpower-city-list"
              className="flex-1 p-3 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-2.5 space-y-2 [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-contain [@media(max-height:540px)_and_(orientation:landscape)]:min-h-0"
            >
              {cityRows.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#9c8d74]">
                  Aramanızla eşleşen şehir bulunamadı.
                </div>
              ) : (
                cityRows.map((row) => (
                  <div
                    key={row.territory.id}
                    data-testid={`manpower-city-row-${row.territory.id}`}
                    className="rounded-xl bg-[#1b1611] border border-[#332a1f] hover:border-[#6e5630] px-2.5 py-2 flex items-center justify-between gap-2.5 transition-colors"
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
                  className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                    row.isMaxed
                      ? 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300 cursor-default'
                      : row.canAfford
                      ? 'bg-[#2a2117] hover:bg-[#c89d54] text-[#f3d47c] hover:text-[#14100b] border-[#c89d54]/60 cursor-pointer'
                      : 'bg-[#17130e] border-[#2e261d] text-[#8a7c66] cursor-not-allowed'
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
      </div>
    </div>
  );
};
