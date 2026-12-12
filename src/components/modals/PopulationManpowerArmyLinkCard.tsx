import React from 'react';
import { ArrowRight, Shield, Swords, Users } from 'lucide-react';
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
  const readyRegiments = Math.floor(Math.max(0, manpower) / 1000);
  const currentRegiments = Math.max(0, Math.round(currentArmy / 1000));

  return (
    <div data-testid="population-manpower-army-link" className="rounded-xl bg-[#18130e] border border-[#c89d54]/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] uppercase tracking-wider font-extrabold text-[#e0b86e]">
            Nüfus Nasıl Asker Olur? (Üç Adımlı Zincir)
          </div>
          <div className="text-[11px] text-[#d6c8b0]">
            Nüfus yatırımı seferberlik havuzunu doldurur; havuzdan asker eğitilir ve alay sınırı büyür.
          </div>
        </div>
        <Shield className="w-4 h-4 text-[#e0b86e] shrink-0" />
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-1.5">
        <div className="rounded-lg bg-[#211910] border border-[#c89d54]/30 px-2.5 py-2 min-w-0 flex flex-col justify-between">
          <div className="text-[10.5px] text-[#cabca2] inline-flex items-center gap-1 font-semibold">
            <Users className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>1. Şehir Nüfusu</span>
          </div>
          <strong className="block text-xs font-mono-num text-[#faf3e3] truncate mt-0.5">
            {formatPopulation(population)}
          </strong>
          <div className="text-[10px] text-[#b8a990] mt-0.5 truncate">
            Vergi &amp; asker kaynağı
          </div>
        </div>

        <ArrowRight className="w-4 h-4 self-center text-[#e0b86e]" />

        <div className="rounded-lg bg-[#211910] border border-emerald-500/35 px-2.5 py-2 min-w-0 flex flex-col justify-between">
          <div className="text-[10.5px] text-emerald-200 font-semibold truncate">
            2. İnsan Gücü Havuzu
          </div>
          <strong className="block text-xs font-mono-num text-emerald-300 truncate mt-0.5">
            {formatTroopsShort(manpower)} / {formatTroopsShort(manpowerCap)}
          </strong>
          <div className="mt-1 h-1.5 rounded-full bg-[#0e0b08] overflow-hidden">
            <div className="h-full bg-emerald-500" style={{ width: `${manpowerPct}%` }} />
          </div>
          <div className="text-[10px] font-mono-num text-[#cabca2] mt-0.5 truncate">
            Şu an ~{readyRegiments} alaylık hazır
          </div>
        </div>

        <ArrowRight className="w-4 h-4 self-center text-[#e0b86e]" />

        <div className={`rounded-lg border px-2.5 py-2 min-w-0 flex flex-col justify-between ${armyOverLimit ? 'bg-rose-950/30 border-rose-500/45' : 'bg-[#211910] border-[#c89d54]/30'}`}>
          <div className="text-[10.5px] text-[#cabca2] inline-flex items-center gap-1 font-semibold truncate">
            <Swords className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>3. Ordu Sınırı</span>
          </div>
          <strong className={`block text-xs font-mono-num truncate mt-0.5 ${armyOverLimit ? 'text-rose-300' : 'text-[#faf3e3]'}`}>
            {currentRegiments}/{armyLimit} Alay
          </strong>
          <div className="mt-1 h-1.5 rounded-full bg-[#0e0b08] overflow-hidden">
            <div className={`h-full ${armyOverLimit ? 'bg-rose-500' : 'bg-[#d2a957]'}`} style={{ width: `${armyPct}%` }} />
          </div>
          <div className="text-[10px] font-mono-num text-[#cabca2] truncate mt-0.5">
            {formatTroopsShort(currentArmy)} / {formatTroopsShort(armyLimitTroops)}
          </div>
        </div>
      </div>

      <div className="text-[10.5px] text-[#cabca2] leading-snug">
        Asker bastıkça <strong className="text-emerald-300">İnsan Gücü Havuzu</strong> azalır ve her ay yeniden dolar. Nüfus yatırımı bu dolumu ve <strong className="text-[#f3ead7]">Alay Sınırını</strong> kalıcı olarak yükseltir.
      </div>
    </div>
  );
};
