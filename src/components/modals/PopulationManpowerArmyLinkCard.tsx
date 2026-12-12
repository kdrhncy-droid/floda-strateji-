import React from 'react';
import { ArrowRight, Shield, Users } from 'lucide-react';
import { formatPopulation, formatTroopsShort } from '../../utils/formatters';

interface PopulationManpowerArmyLinkCardProps {
  population: number;
  manpower: number;
  manpowerCap: number;
  currentArmy: number;
  armyLimit: number;
  armyLimitTroops: number;
}

export const PopulationManpowerArmyLinkCard: React.FC<PopulationManpowerArmyLinkCardProps> = ({
  population,
  manpower,
  manpowerCap,
  currentArmy,
  armyLimit,
  armyLimitTroops,
}) => {
  const manpowerPct = Math.min(100, Math.round((Math.max(0, manpower) / Math.max(1, manpowerCap)) * 100));
  const armyPct = Math.min(100, Math.round((Math.max(0, currentArmy) / Math.max(1, armyLimitTroops)) * 100));
  const armyOverLimit = currentArmy > armyLimitTroops;

  return (
    <div data-testid="population-manpower-army-link" className="rounded-xl bg-[#18130e] border border-[#c89d54]/35 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">Devletin insan ve ordu zinciri</div>
          <div className="text-[10px] text-[#a8997f]">Nüfus yatırımı, seferberlik havuzunu ve alay sınırını büyütür</div>
        </div>
        <Shield className="w-4 h-4 text-[#e0b86e] shrink-0" />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-1">
        <div className="rounded-lg bg-[#211910] border border-[#c89d54]/25 px-2 py-1.5 min-w-0">
          <div className="text-[9px] text-[#a8997f] inline-flex items-center gap-1"><Users className="w-3 h-3" /> Nüfus</div>
          <strong className="block text-[11px] font-mono-num text-[#f5ebd6] truncate">{formatPopulation(population)}</strong>
        </div>
        <ArrowRight className="w-3.5 h-3.5 self-center text-[#c89d54]" />
        <div className="rounded-lg bg-[#211910] border border-emerald-500/25 px-2 py-1.5 min-w-0">
          <div className="text-[9px] text-[#a8997f]">İnsan gücü</div>
          <strong className="block text-[11px] font-mono-num text-emerald-300 truncate">{formatTroopsShort(manpower)}/{formatTroopsShort(manpowerCap)}</strong>
          <div className="mt-1 h-1 rounded-full bg-[#0e0b08] overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${manpowerPct}%` }} /></div>
        </div>
        <ArrowRight className="w-3.5 h-3.5 self-center text-[#c89d54]" />
        <div className={`rounded-lg border px-2 py-1.5 min-w-0 ${armyOverLimit ? 'bg-rose-950/30 border-rose-500/40' : 'bg-[#211910] border-[#c89d54]/25'}`}>
          <div className="text-[9px] text-[#a8997f]">Mevcut ordu</div>
          <strong className={`block text-[11px] font-mono-num truncate ${armyOverLimit ? 'text-rose-300' : 'text-[#f5ebd6]'}`}>{formatTroopsShort(currentArmy)}</strong>
          <div className="text-[9px] font-mono-num text-[#b8aa92] truncate">{armyLimit} alay · {formatTroopsShort(armyLimitTroops)}</div>
          <div className="mt-1 h-1 rounded-full bg-[#0e0b08] overflow-hidden"><div className={`h-full ${armyOverLimit ? 'bg-rose-500' : 'bg-[#d2a957]'}`} style={{ width: `${armyPct}%` }} /></div>
        </div>
      </div>
      <div className="text-[9.5px] text-[#b8aa92]">İnsan gücü havuzu asker toplamada harcanır; alay sınırı ise nüfus, toprak, altyapı ve insan gücü kapasitesinden oluşur.</div>
    </div>
  );
};
