import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Coins,
    Minus,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { CommandDrawersProps } from './drawerTypes';
import {
  computeInvestInProvinceManpowerCost,
  getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import {
  computeInvestInProvincePopGrowthCost,
  computeInvestInProvinceTaxEfficiencyCost,
} from '../../engine/provinceInvestmentCosts';
import { ECONOMY_INVEST_MAX_REPEAT } from '../../engine/actions/economyInvestmentBatchActions';
import { PROVINCE_INVESTMENT_DESCRIPTIONS } from '../../engine/actions/provinceInvestmentActions';
import { cleanProvinceName, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { useGameStore } from '../../store/useGameStore';
import { useEconomyInvestUiStore } from '../../store/useEconomyInvestUiStore';

export type ProvinceInvestmentPanelKind =
  | 'POPULATION_GROWTH'
  | 'TAX_EFFICIENCY'
  | 'MANPOWER_INVEST';

type SortKey = 'NAME' | 'METRIC' | 'VALUE' | 'COST';

interface PanelVisualSpec {
  testId: string;
  listTestId: string;
  description: string;
  col2Label: string;
  col3Label: string;
  barGradientClass: string;
  barMaxedClass: string;
  valueTextClass: string;
}

const PANEL_SPECS: Record<ProvinceInvestmentPanelKind, PanelVisualSpec> = {
  POPULATION_GROWTH: {
    testId: 'pop-growth-investment-drawer',
    listTestId: 'pop-growth-investment-list',
    description: PROVINCE_INVESTMENT_DESCRIPTIONS.POPULATION_GROWTH,
    col2Label: 'Nüfus',
    col3Label: 'Büyüme',
    barGradientClass: 'bg-gradient-to-r from-[#26694a]/90 to-[#44a879]/95',
    barMaxedClass: 'bg-gradient-to-r from-[#1f5c3e]/95 to-[#63c798]/95',
    valueTextClass: 'text-[#ecfdf5]',
  },
  TAX_EFFICIENCY: {
    testId: 'tax-efficiency-investment-drawer',
    listTestId: 'tax-efficiency-investment-list',
    description: PROVINCE_INVESTMENT_DESCRIPTIONS.TAX_EFFICIENCY,
    col2Label: 'Ekonomi',
    col3Label: 'Verim',
    barGradientClass: 'bg-gradient-to-r from-[#855f1d]/90 to-[#c9973a]/95',
    barMaxedClass: 'bg-gradient-to-r from-[#a17422]/95 to-[#e5ba62]/95',
    valueTextClass: 'text-[#fef9ec]',
  },
  MANPOWER_INVEST: {
    testId: 'manpower-investment-drawer',
    listTestId: 'manpower-investment-list',
    description: PROVINCE_INVESTMENT_DESCRIPTIONS.MANPOWER_INVEST,
    col2Label: 'Nüfus',
    col3Label: 'İnsan Gücü',
    barGradientClass: 'bg-gradient-to-r from-[#732d35]/90 to-[#b04b56]/95',
    barMaxedClass: 'bg-gradient-to-r from-[#8c2f3a]/95 to-[#d1626f]/95',
    valueTextClass: 'text-[#fff1f2]',
  },
};

function formatPopulationCompact(popThousands: number): string {
  const people = Math.max(0, Math.round((popThousands || 0) * 1000));
  if (people >= 1_000_000) return `${(people / 1_000_000).toFixed(2)}M`;
  if (people >= 1_000) return `${Math.round(people / 1_000)}B`;
  return String(people);
}

interface ProvinceInvestmentDrawerProps extends CommandDrawersProps {
  kind: ProvinceInvestmentPanelKind;
}

export const ProvinceInvestmentDrawer: React.FC<ProvinceInvestmentDrawerProps> = ({
  kind,
  playerNation,
  territories,
  selectedTerritory,
  onInvestInProvincePopGrowth,
  onInvestInProvinceTaxEfficiency,
  onInvestInProvinceManpower,
}) => {
  const spec = PANEL_SPECS[kind];
  const repeatCount = useEconomyInvestUiStore((s) => s.repeatCount);
  const incrementRepeat = useEconomyInvestUiStore((s) => s.incrementRepeat);
  const decrementRepeat = useEconomyInvestUiStore((s) => s.decrementRepeat);

  const [sortBy, setSortBy] = useState<SortKey>('NAME');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableLegacy = getNationLegacyPoints(playerNation);

  const handleSortClick = (key: SortKey) => {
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
          !q || cleanProvinceName(t.name).toLocaleLowerCase('tr-TR').includes(q)
      )
      .map((t) => {
        if (kind === 'POPULATION_GROWTH') {
          const info = computeInvestInProvincePopGrowthCost(t, playerNation);
          const fillPct = Math.max(
            0,
            Math.min(100, Math.round((info.currentLevel / Math.max(1, info.maxLevel)) * 100))
          );
          const totalGrowthPct = Number(
            (info.currentLevel * info.monthlyGrowthBonusPct).toFixed(2)
          );
          return {
            territory: t,
            goldCost: info.goldCost,
            legacyCost: info.legacyCost,
            currentLevel: info.currentLevel,
            maxLevel: info.maxLevel,
            isMaxed: info.currentLevel >= info.maxLevel,
            fillPct,
            metricSort: t.population || 0,
            metricDisplay: formatPopulationCompact(t.population || 0),
            valueSort: info.currentLevel,
            valueDisplay: `+%${totalGrowthPct.toFixed(2)}`,
            barTitle: `Nüfus Artış Yatırımı: Sv.${info.currentLevel}/${info.maxLevel} (+%${totalGrowthPct.toFixed(2)}/ay)`,
          };
        }

        if (kind === 'TAX_EFFICIENCY') {
          const info = computeInvestInProvinceTaxEfficiencyCost(t, playerNation);
          const fillPct = Math.max(
            0,
            Math.min(100, Math.round((info.currentLevel / Math.max(1, info.maxLevel)) * 100))
          );
          const totalTaxPct = info.currentLevel * info.taxBonusPct;
          const gdpDisplay = ((t.baseGdp || 0) / 10).toFixed(1).replace(/\.0$/, '');
          return {
            territory: t,
            goldCost: info.goldCost,
            legacyCost: info.legacyCost,
            currentLevel: info.currentLevel,
            maxLevel: info.maxLevel,
            isMaxed: info.currentLevel >= info.maxLevel,
            fillPct,
            metricSort: t.baseGdp || 0,
            metricDisplay: gdpDisplay,
            valueSort: info.currentLevel,
            valueDisplay: `+%${totalTaxPct}`,
            barTitle: `Vergi Verimliliği: Sv.${info.currentLevel}/${info.maxLevel} (+%${totalTaxPct} yerel vergi)`,
          };
        }

        const info = computeInvestInProvinceManpowerCost(t, playerNation);
        const fillPct = Math.max(
          0,
          Math.min(100, Math.round((info.currentLevel / Math.max(1, info.maxLevel)) * 100))
        );
        const monthlyTotal = info.currentLevel * info.monthlyManpowerGain;
        return {
          territory: t,
          goldCost: info.goldCost,
          legacyCost: info.legacyCost,
          currentLevel: info.currentLevel,
          maxLevel: info.maxLevel,
          isMaxed: info.currentLevel >= info.maxLevel,
          fillPct,
          metricSort: t.population || 0,
          metricDisplay: formatPopulationCompact(t.population || 0),
          valueSort: info.currentLevel,
          valueDisplay: `+${formatTroopsShort(monthlyTotal)}/ay`,
          barTitle: `İnsan Gücü Yatırımı: Sv.${info.currentLevel}/${info.maxLevel} (+${monthlyTotal}/ay · +${(info.currentLevel * info.capGain).toLocaleString('tr-TR')} Havuz)`,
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
        if (sortBy === 'METRIC') {
          return (a.metricSort - b.metricSort) * dir;
        }
        if (sortBy === 'COST') {
          return (a.goldCost - b.goldCost) * dir;
        }
        return (a.valueSort - b.valueSort) * dir;
      });
  }, [kind, territories, playerNation, searchQuery, sortBy, sortAsc]);

  const renderSortCaret = (key: SortKey) => {
    if (sortBy !== key) return null;
    return sortAsc ? (
      <ArrowUp className="w-2.5 h-2.5 inline-block ml-0.5 text-[#f3d285]" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline-block ml-0.5 text-[#f3d285]" />
    );
  };

  const handleRowInvest = (territoryId: string) => {
    useGameStore.getState().setSelectedTerritoryId(territoryId);
    if (kind === 'POPULATION_GROWTH') {
      if (onInvestInProvincePopGrowth) {
        onInvestInProvincePopGrowth(territoryId, repeatCount);
      } else {
        useGameStore.getState().investInProvincePopGrowth(territoryId, repeatCount);
      }
    } else if (kind === 'TAX_EFFICIENCY') {
      if (onInvestInProvinceTaxEfficiency) {
        onInvestInProvinceTaxEfficiency(territoryId, repeatCount);
      } else {
        useGameStore.getState().investInProvinceTaxEfficiency(territoryId, repeatCount);
      }
    } else if (onInvestInProvinceManpower) {
      onInvestInProvinceManpower(territoryId, repeatCount);
    } else {
      useGameStore.getState().investInProvinceManpower(territoryId, repeatCount);
    }
  };

  return (
    <div
      data-testid={spec.testId}
      className="flex flex-col gap-1.5 h-full min-h-0 text-xs text-[#f0e6d2]"
    >
      <p className="eco-invest-intro px-1 text-[10.5px] leading-snug text-[#c6bcac] shrink-0">
        {spec.description}
      </p>

      {/* "İşlemi X kez uygula" (- / +) multi-action counter + search toggle */}
      <div className="eco-invest-repeat-bar flex items-center gap-1 bg-[#110f12] border border-[#caa15a]/28 rounded-lg px-2 py-1 shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <Coins className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span
            data-testid="prov-invest-repeat-count"
            className="text-[10.5px] font-semibold text-[#e6dcc9] truncate"
          >
            İşlemi <strong className="text-[#f3d285] font-mono-num">{repeatCount}</strong> kez uygula
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="prov-invest-repeat-dec"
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
            data-testid="prov-invest-repeat-inc"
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
          placeholder="Şehir ara..."
          className="eco-invest-search w-full px-2.5 py-1 rounded-lg bg-[#100e11] border border-[#caa15a]/35 focus:border-[#e0b86e] focus:outline-none text-[11px] text-[#faf3e3] placeholder:text-[#867965] shrink-0"
        />
      )}

      {/* Sortable 4-Column Table Headers */}
      <div className="eco-invest-table-header grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.75fr)_minmax(0,0.95fr)_minmax(0,1.1fr)] gap-1 px-2 py-1 rounded bg-[#14131a] border border-[#caa15a]/25 text-[10px] font-bold text-[#d7ccb8] shrink-0">
        <button
          type="button"
          onClick={() => handleSortClick('NAME')}
          className="eco-sort-col text-left hover:text-[#f3d285] truncate cursor-pointer"
        >
          İsim{renderSortCaret('NAME')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('METRIC')}
          className="eco-sort-col text-left hover:text-[#f3d285] truncate cursor-pointer"
        >
          {spec.col2Label}
          {renderSortCaret('METRIC')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('VALUE')}
          className="eco-sort-col text-center hover:text-[#f3d285] truncate cursor-pointer"
        >
          {spec.col3Label}
          {renderSortCaret('VALUE')}
        </button>
        <button
          type="button"
          onClick={() => handleSortClick('COST')}
          className="eco-sort-col text-right hover:text-[#f3d285] truncate cursor-pointer"
        >
          Maliyet{renderSortCaret('COST')}
        </button>
      </div>

      {/* Scrollable Single-Line Province Table */}
      <div
        data-testid={spec.listTestId}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] divide-y divide-white/5 border border-[#caa15a]/20 rounded-lg bg-[#0d0e13]/95"
      >
        {provinceRows.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#b8a990]">
            Eşleşen şehir bulunamadı.
          </div>
        ) : (
          provinceRows.map((row, idx) => {
            const { territory: t } = row;
            const isSelected = selectedTerritory?.id === t.id;
            const hasGold = playerNation.treasury >= row.goldCost;
            const hasLegacy = availableLegacy >= row.legacyCost;

            return (
              <button
                key={t.id}
                type="button"
                data-testid={`prov-invest-row-${kind.toLowerCase()}-${t.id}`}
                data-maxed={row.isMaxed ? 'true' : 'false'}
                onClick={(e) => {
                  e.stopPropagation();
                  handleRowInvest(t.id);
                }}
                className={`eco-invest-row w-full text-left grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.75fr)_minmax(0,0.95fr)_minmax(0,1.1fr)] items-center gap-1 px-2 py-1 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#26201a] ring-1 ring-inset ring-[#e0b86e]/65'
                    : idx % 2 === 0
                    ? 'bg-[#121319]/90 hover:bg-[#1c1f29]'
                    : 'bg-[#0d0f14]/90 hover:bg-[#1c1f29]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1">
                  {t.isCapital && (
                    <Star className="w-2.5 h-2.5 text-[#e0b86e] shrink-0 fill-[#e0b86e]" />
                  )}
                  <span className="text-[11px] font-semibold text-[#e6dfd2] truncate">
                    {cleanProvinceName(t.name)}
                  </span>
                </div>

                <div className="min-w-0 text-[10.5px] font-mono-num text-[#cfc6b6] truncate">
                  {row.metricDisplay}
                </div>

                <div
                  title={row.barTitle}
                  className="relative h-[20px] rounded-[3px] bg-[#181c26] border border-white/10 overflow-hidden flex items-center justify-center"
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                      row.isMaxed ? spec.barMaxedClass : spec.barGradientClass
                    }`}
                    style={{ width: `${row.fillPct}%` }}
                  />
                  <span
                    className={`relative z-10 text-[10px] font-bold font-mono-num tabular-nums drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] ${spec.valueTextClass}`}
                  >
                    {row.valueDisplay}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-1.5 font-mono-num tabular-nums text-[10.5px] font-bold whitespace-nowrap">
                  {row.isMaxed ? (
                    <span className="text-[9.5px] text-emerald-300">AZAMİ</span>
                  ) : (
                    <>
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          hasLegacy ? 'text-[#f0c774]' : 'text-rose-400'
                        }`}
                        title="Miras Puanı Maliyeti"
                      >
                        <span>{row.legacyCost}</span>
                        <AoH3PaintedEmblem id="legacy" size="2xs" />
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          hasGold ? 'text-[#f3d285]' : 'text-rose-400'
                        }`}
                        title="Altın Maliyeti"
                      >
                        <span>{row.goldCost}</span>
                        <AoH3PaintedEmblem id="gold" size="2xs" />
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
