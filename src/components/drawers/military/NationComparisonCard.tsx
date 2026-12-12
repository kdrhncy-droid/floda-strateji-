import React from 'react';
import { ArrowDown, ArrowUp, Scale } from 'lucide-react';
import type { Territory } from '../../../types/game';
import type { NationPowerRankingEntry } from '../../../engine/worldRankings';
import { cleanNationName, formatPopulation, formatTroopsShort } from '../../../utils/formatters';

interface NationComparisonCardProps {
  playerEntry: NationPowerRankingEntry;
  targetEntry: NationPowerRankingEntry;
  territories: Record<string, Territory>;
}

const formatMetric = (value: number, kind: 'number' | 'troops' | 'population' = 'number') =>
  kind === 'troops' ? formatTroopsShort(value) : kind === 'population' ? formatPopulation(value) : value.toLocaleString('tr-TR');

export const NationComparisonCard: React.FC<NationComparisonCardProps> = ({
  playerEntry,
  targetEntry,
  territories,
}) => {
  const populationOf = (nationId: string) =>
    Object.values(territories).reduce((sum, territory) => sum + (territory.ownerId === nationId ? territory.population || 0 : 0), 0);
  const rows = [
    { label: 'Toplam güç', player: playerEntry.score, target: targetEntry.score, kind: 'number' as const },
    { label: 'Ordu', player: playerEntry.army, target: targetEntry.army, kind: 'troops' as const },
    { label: 'Ekonomi', player: playerEntry.totalEconomy, target: targetEntry.totalEconomy, kind: 'number' as const },
    { label: 'Teknoloji', player: playerEntry.techLevel, target: targetEntry.techLevel, kind: 'number' as const, decimals: true },
    { label: 'İnsan gücü', player: playerEntry.manpower, target: targetEntry.manpower, kind: 'troops' as const },
    { label: 'Nüfuz', player: playerEntry.nation.clanInfluence ?? 120, target: targetEntry.nation.clanInfluence ?? 120, kind: 'number' as const },
    { label: 'Nüfus', player: populationOf(playerEntry.nation.id), target: populationOf(targetEntry.nation.id), kind: 'population' as const },
  ];

  return (
    <div data-testid={`nation-comparison-${targetEntry.nation.id}`} className="rounded-xl bg-[#211910] border border-[#e0b86e]/60 p-2.5 space-y-2 shadow">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#f3ead7]"><Scale className="w-4 h-4 text-[#e0b86e]" /> Karşılaştırmalı güç analizi</div>
        <span className="text-[10px] font-mono-num text-[#c5b79e]">Siz · {cleanNationName(targetEntry.nation.name)}</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-1 text-[9.5px] font-mono-num text-[#a79982] text-center">
        <span className="truncate text-[#e0b86e]">{cleanNationName(playerEntry.nation.name)}</span><span>FARK</span><span className="truncate text-sky-200">{cleanNationName(targetEntry.nation.name)}</span>
      </div>
      <div className="space-y-1.5">
        {rows.map((row) => {
          const diff = row.target - row.player;
          const targetHigher = diff > 0;
          const display = (value: number) => row.decimals ? value.toFixed(1) : formatMetric(value, row.kind);
          return (
            <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-[10px] font-mono-num">
              <span className="text-right text-[#f3ead7] truncate">{display(row.player)}</span>
              <span className={`min-w-[76px] text-center inline-flex items-center justify-center gap-0.5 ${targetHigher ? 'text-rose-300' : diff < 0 ? 'text-emerald-300' : 'text-[#b8aa92]'}`}>
                {diff === 0 ? 'Eşit' : <>{targetHigher ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />} {row.decimals ? Math.abs(diff).toFixed(1) : formatMetric(Math.abs(diff), row.kind)}</>}
              </span>
              <span className="text-[#d8cbb5] truncate">{display(row.target)}</span>
              <span className="col-span-3 text-center text-[9px] text-[#a79982] -mt-1">{row.label}</span>
            </div>
          );
        })}
      </div>
      <div className="rounded-lg bg-[#130f0b] border border-[#c89d54]/20 px-2 py-1.5 text-[10px] text-[#c5b79e]">
        {targetEntry.army > playerEntry.army * 1.1 && targetEntry.techLevel >= playerEntry.techLevel
          ? 'Saldırı için riskli: ordu ve teknoloji üstünlüğü var.'
          : targetEntry.totalEconomy > playerEntry.totalEconomy * 1.15
          ? 'Ekonomik olarak üstün: uzun savaşta kaynak avantajı var.'
          : playerEntry.army >= targetEntry.army && playerEntry.totalEconomy >= targetEntry.totalEconomy
          ? 'Genel güç dengesi sizden yana; ikmal ve savaş yorgunluğunu yine kontrol edin.'
          : 'Denge yakın: saldırıdan önce ikmal ve teçhizat hazırlığını karşılaştırın.'}
      </div>
    </div>
  );
};
