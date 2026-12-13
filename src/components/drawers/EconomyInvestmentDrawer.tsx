import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Coins,
  Flame,
  Landmark,
  Minus,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { CommandDrawersProps } from './drawerTypes';
import { RESOURCE_INFO } from '../../data/world2026Data';
import { calculateProvinceDevelopment } from '../../engine/simulationEngine';
import {
  computeInvestInProvinceEconomyCost,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import {
  computeProvinceExploitEconomyReward,
  ECONOMY_INVEST_MAX_REPEAT,
} from '../../engine/actions/economyInvestmentBatchActions';
import { cleanProvinceName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { ResourceSvg } from '../illustrations/AoH3Illustrations';
import { useGameStore } from '../../store/useGameStore';
import { useEconomyInvestUiStore } from '../../store/useEconomyInvestUiStore';

type EconomySortKey = 'NAME' | 'RESOURCE' | 'ECONOMY' | 'COST';

/**
 * Faithful AoH3-style "Ekonomiye Yatırım" left-docked panel.
 * Features:
 * - "Ekonomiyi Sömür" (Exploit Economy) mode toggle right below the header
 * - "İşlemi X kez uygula" (- / +) multi-click repeat counter synced with direct map clicks
 * - Direct clickable column sort headers (İsim / Kaynak / Ekonomi / Maliyet)
 * - Ultra-clean single-line rows with full-cell steel-blue fill bars behind the economy number
 *   and side-by-side Legacy + Gold cost icons
 */
export const EconomyInvestmentDrawer: React.FC<CommandDrawersProps> = ({
  playerNation,
  territories,
  selectedTerritory,
  onInvestInProvinceEconomy,
  onExploitProvinceEconomy,
}) => {
  const mode = useEconomyInvestUiStore((s) => s.mode);
  const repeatCount = useEconomyInvestUiStore((s) => s.repeatCount);
  const toggleMode = useEconomyInvestUiStore((s) => s.toggleMode);
  const incrementRepeat = useEconomyInvestUiStore((s) => s.incrementRepeat);
  const decrementRepeat = useEconomyInvestUiStore((s) => s.decrementRepeat);

  const [sortBy, setSortBy] = useState<EconomySortKey>('NAME');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableLegacy = getNationLegacyPoints(playerNation);

  const handleSortClick = (key: EconomySortKey) => {
    sound.playClick();
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(key === 'NAME' || key === 'COST');
    }
  };

  const provinceRows = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const dir = sortAsc ? 1 : -1;

    return Object.values(territories)
      .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
      .filter(
        (t) =>
          !q ||
          cleanProvinceName(t.name).toLocaleLowerCase('tr-TR').includes(q) ||
          (RESOURCE_INFO[t.resource]?.shortName || '')
            .toLocaleLowerCase('tr-TR')
            .includes(q)
      )
      .map((t) => {
        const info = computeInvestInProvinceEconomyCost(t, playerNation);
        const exploit = computeProvinceExploitEconomyReward(t, playerNation);
        const dev = calculateProvinceDevelopment(t, playerNation);
        const resMeta = RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL;
        const fillPct = Math.max(
          0,
          Math.min(
            100,
            Math.round((info.currentInvested / Math.max(1, info.maxCap)) * 100)
          )
        );
        const isMaxed = info.currentInvested >= info.maxCap;
        const canAfford =
          playerNation.treasury >= info.goldCost &&
          availableLegacy >= info.legacyCost;

        // Clean decimal display like AoH3 (e.g. 24.5 or 3.96)
        const economyDisplay = (dev.effectiveDailyGdp / 10).toFixed(2).replace(/\.00$/, '');

        return {
          territory: t,
          info,
          exploit,
          dev,
          resMeta,
          fillPct,
          isMaxed,
          canAfford,
          economyDisplay,
        };
      })
      .sort((a, b) => {
        if (sortBy === 'NAME') {
          return (
            cleanProvinceName(a.territory.name).localeCompare(
              cleanProvinceName(b.territory.name),
              'tr'
            ) * dir
          );
        }
        if (sortBy === 'RESOURCE') {
          return (
            (a.resMeta.shortName.localeCompare(b.resMeta.shortName, 'tr') ||
              b.dev.effectiveResourceValue - a.dev.effectiveResourceValue) * dir
          );
        }
        if (sortBy === 'COST') {
          const av = mode === 'EXPLOIT' ? a.exploit.goldGain : a.info.goldCost;
          const bv = mode === 'EXPLOIT' ? b.exploit.goldGain : b.info.goldCost;
          return (av - bv) * dir;
        }
        return (a.dev.effectiveDailyGdp - b.dev.effectiveDailyGdp) * dir;
      });
  }, [territories, playerNation, availableLegacy, searchQuery, sortBy, sortAsc, mode]);

  const renderSortCaret = (key: EconomySortKey) => {
    if (sortBy !== key) return null;
    return sortAsc ? (
      <ArrowUp className="w-2.5 h-2.5 inline-block ml-0.5 text-[#f3d285]" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline-block ml-0.5 text-[#f3d285]" />
    );
  };

  return (
    <div
      data-testid="economy-investment-drawer"
      data-invest-mode={mode}
      className="flex flex-col gap-1.5 h-full min-h-0 text-xs text-[#f0e6d2]"
    >
      {/* 1. "Ekonomiyi Sömür" (Exploit Economy) toggle button */}
      <button
        type="button"
        data-testid="eco-exploit-mode-toggle"
        onClick={() => {
          sound.playClick();
          toggleMode();
        }}
        className={`eco-invest-exploit-btn w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer shrink-0 ${
          mode === 'EXPLOIT'
            ? 'bg-gradient-to-r from-[#3a161a] to-[#241013] border-rose-400/75 text-rose-100 shadow-md'
            : 'bg-[#171316]/95 border-[#caa15a]/30 hover:border-[#e0b86e]/65 text-[#e6dcc9]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border ${
              mode === 'EXPLOIT'
                ? 'bg-rose-950/80 border-rose-400/60 text-rose-300'
                : 'bg-[#221b18] border-[#caa15a]/40 text-[#e0b86e]'
            }`}
          >
            {mode === 'EXPLOIT' ? (
              <Flame className="w-3.5 h-3.5" />
            ) : (
              <Landmark className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="text-[11.5px] font-bold truncate">
            {mode === 'EXPLOIT' ? 'Ekonomiyi Sömür (Aktif)' : 'Ekonomiyi Sömür'}
          </span>
        </div>
        <span
          className={`text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
            mode === 'EXPLOIT'
              ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
              : 'bg-black/40 text-[#b7aa94] border border-white/10'
          }`}
        >
          {mode === 'EXPLOIT' ? 'Yatırıma Dön' : 'Nakit Al'}
        </span>
      </button>

      {/* 2. Concise AoH3 description (hidden on tight mobile landscape to maximize city list) */}
      <p className="eco-invest-intro px-1 text-[10.5px] leading-snug text-[#c6bcac] shrink-0">
        {mode === 'EXPLOIT'
          ? 'Şehir ekonomisini geçici olarak küçültüp hazineye anında altın aktarın. Kendi şehirlerinize listeden veya haritadan tıklayın.'
          : 'Eyaletin ekonomi geliri ekonomik seviyesine ve kaynak değerine, azami yatırım tavanı ise nüfusa bağlıdır.'}
      </p>

      {/* 3. "İşlemi X kez uygula" (- / +) multi-action counter + compact search toggle */}
      <div className="eco-invest-repeat-bar flex items-center gap-1 bg-[#110f12] border border-[#caa15a]/28 rounded-lg px-2 py-1 shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <Coins className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span
            data-testid="eco-repeat-count"
            className="text-[10.5px] font-semibold text-[#e6dcc9] truncate"
          >
            İşlemi <strong className="text-[#f3d285] font-mono-num">{repeatCount}</strong> kez uygula
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="eco-repeat-dec"
            aria-label="İşlem sayısını azalt"
            disabled={repeatCount <= 1}
            onClick={() => {
              sound.playClick();
              decrementRepeat();
            }}
            className="eco-repeat-btn w-6 h-6 rounded bg-[#1d191e] hover:bg-[#2a242b] disabled:opacity-35 border border-[#caa15a]/35 flex items-center justify-center text-[#f3ead7] cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-testid="eco-repeat-inc"
            aria-label="İşlem sayısını artır"
            disabled={repeatCount >= ECONOMY_INVEST_MAX_REPEAT}
            onClick={() => {
              sound.playClick();
              incrementRepeat();
            }}
            className="eco-repeat-btn w-6 h-6 rounded bg-[#1d191e] hover:bg-[#2a242b] disabled:opacity-35 border border-[#caa15a]/35 flex items-center justify-center text-[#f3ead7] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
          <button
            type="button"
            aria-label="Şehir ara"
            onClick={() => {
              sound.playClick();
              setSearchOpen((v) => {
                if (v) setSearchQuery('');
                return !v;
              });
            }}
            className={`eco-repeat-btn w-6 h-6 rounded border flex items-center justify-center cursor-pointer transition-colors ${
              searchOpen
                ? 'bg-[#caa15a]/25 border-[#e0b86e] text-[#f3d285]'
                : 'bg-[#1d191e] hover:bg-[#2a242b] border-[#caa15a]/30 text-[#b7aa94]'
            }`}
          >
            <Search className="w-3 h-3" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Şehir veya kaynak ara..."
          className="eco-invest-search w-full px-2.5 py-1 rounded-lg bg-[#100e11] border border-[#caa15a]/35 focus:border-[#e0b86e] focus:outline-none text-[11px] text-[#faf3e3] placeholder:text-[#867965] shrink-0"
        />
      )}

      {/* 4. Direct Clickable Table Column Headers (İsim | Kaynak | Ekonomi | Maliyet) */}
      <div className="eco-invest-table-header grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,0.82fr)_minmax(0,1.08fr)] gap-1 px-2 py-1 rounded bg-[#14131a] border border-[#caa15a]/25 text-[10px] font-bold text-[#d7ccb8] shrink-0">
        <button
          type="button"
          onClick={() => handleSortClick('NAME')}
          className="eco-sort-col text-left hover:text-[#f3d285] truncate cursor-pointer"
        >
          İsim{renderSortCaret('NAME')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('RESOURCE')}
          className="eco-sort-col text-left hover:text-[#f3d285] truncate cursor-pointer"
        >
          Kaynak{renderSortCaret('RESOURCE')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('ECONOMY')}
          className="eco-sort-col text-center hover:text-[#f3d285] truncate cursor-pointer"
        >
          Ekonomi{renderSortCaret('ECONOMY')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('COST')}
          className="eco-sort-col text-right hover:text-[#f3d285] truncate cursor-pointer"
        >
          {mode === 'EXPLOIT' ? 'Kazanç' : 'Maliyet'}
          {renderSortCaret('COST')}
        </button>
      </div>

      {/* 5. High-Density Single-Line Scrollable Province Table (12+ rows visible like AoH3) */}
      <div
        data-testid="economy-investment-list"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] divide-y divide-white/5 border border-[#caa15a]/20 rounded-lg bg-[#0d0e13]/95"
      >
        {provinceRows.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#b8a990]">
            Eşleşen şehir bulunamadı.
          </div>
        ) : (
          provinceRows.map(
            (
              {
                territory: t,
                info,
                exploit,
                resMeta,
                fillPct,
                isMaxed,
                canAfford,
                economyDisplay,
              },
              idx
            ) => {
              const isSelected = selectedTerritory?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`eco-invest-row-${t.id}`}
                  data-maxed={isMaxed ? 'true' : 'false'}
                  onClick={(e) => {
                    e.stopPropagation();
                    useGameStore.getState().setSelectedTerritoryId(t.id);
                    if (mode === 'EXPLOIT') {
                      if (onExploitProvinceEconomy) {
                        onExploitProvinceEconomy(t.id, repeatCount);
                      } else {
                        useGameStore.getState().exploitProvinceEconomy(t.id, repeatCount);
                      }
                    } else if (onInvestInProvinceEconomy) {
                      onInvestInProvinceEconomy(t.id, repeatCount);
                    }
                  }}
                  className={`eco-invest-row w-full text-left grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,0.82fr)_minmax(0,1.08fr)] items-center gap-1 px-2 py-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#26201a] ring-1 ring-inset ring-[#e0b86e]/65'
                      : idx % 2 === 0
                      ? 'bg-[#121319]/90 hover:bg-[#1c1f29]'
                      : 'bg-[#0d0f14]/90 hover:bg-[#1c1f29]'
                  }`}
                >
                  {/* Col 1: City Name (single line) */}
                  <div className="min-w-0 flex items-center gap-1">
                    {t.isCapital && (
                      <Star className="w-2.5 h-2.5 text-[#e0b86e] shrink-0 fill-[#e0b86e]" />
                    )}
                    <span className="text-[11px] font-semibold text-[#e6dfd2] truncate">
                      {cleanProvinceName(t.name)}
                    </span>
                  </div>

                  {/* Col 2: Illustrated Resource Icon + Short Name */}
                  <div className="min-w-0 flex items-center gap-1.5">
                    <ResourceSvg resource={t.resource} className="w-4 h-4 shrink-0" />
                    <span className="text-[10.5px] font-medium text-[#cfc6b6] truncate">
                      {resMeta.shortName}
                    </span>
                  </div>

                  {/* Col 3: Economy Value WITH Full-Cell Steel-Blue Progress Fill Behind the Number */}
                  <div
                    data-testid={`eco-invest-bar-${t.id}`}
                    data-fill-pct={fillPct}
                    title={`Ekonomi Yatırımı: ${info.currentInvested} / ${info.maxCap} (Nüfus tavanı)`}
                    className="relative h-[20px] rounded-[3px] bg-[#181c26] border border-white/10 overflow-hidden flex items-center justify-center"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                        isMaxed
                          ? 'bg-gradient-to-r from-[#8f3241]/90 to-[#b54759]/90'
                          : 'bg-gradient-to-r from-[#315d87]/90 to-[#4f86b5]/95'
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                    <span
                      className={`relative z-10 text-[10.5px] font-bold font-mono-num tabular-nums drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] ${
                        isMaxed ? 'text-rose-100' : 'text-[#eef4fb]'
                      }`}
                    >
                      {economyDisplay}
                    </span>
                  </div>

                  {/* Col 4: Side-by-Side Legacy + Gold Costs on One Clean Line (or Gold Payout in Exploit mode) */}
                  <div className="flex items-center justify-end gap-1.5 font-mono-num tabular-nums text-[10.5px] font-bold whitespace-nowrap">
                    {mode === 'EXPLOIT' ? (
                      exploit.canExploit ? (
                        <span className="inline-flex items-center gap-1 text-[#f3d285]">
                          <span>+{exploit.goldGain}</span>
                          <AoH3PaintedEmblem id="gold" size="2xs" />
                        </span>
                      ) : (
                        <span className="text-[9.5px] text-rose-400">MIN</span>
                      )
                    ) : (
                      <>
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            availableLegacy >= info.legacyCost
                              ? 'text-[#f0c774]'
                              : 'text-rose-400'
                          }`}
                          title="Miras Puanı Maliyeti"
                        >
                          <span>{info.legacyCost}</span>
                          <Landmark className="w-2.5 h-2.5 text-[#c9b796] shrink-0" />
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            canAfford && playerNation.treasury >= info.goldCost
                              ? 'text-[#f3d285]'
                              : 'text-rose-400'
                          }`}
                          title="Altın Maliyeti"
                        >
                          <span>{info.goldCost}</span>
                          <AoH3PaintedEmblem id="gold" size="2xs" />
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            }
          )
        )}
      </div>
    </div>
  );
};
