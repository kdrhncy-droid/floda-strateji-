import React from 'react';
import type { Nation, Territory } from '../../types/game';

export function getCouncilInfluenceFlow(
  nation: Nation,
  ownedTerritories: Territory[]
) {
  const fiefCount = ownedTerritories.filter((t) => Boolean(t.fiefLordId)).length;
  const commanderCount = nation.recruitedGeneralIds?.length || 0;
  const weeklyBase = 6;
  const weeklyCommanders = commanderCount * 3;
  const weeklyFiefs = fiefCount * 4;
  return {
    current: Math.max(0, Math.floor(nation.clanInfluence ?? 120)),
    weeklyTotal: weeklyBase + weeklyCommanders + weeklyFiefs,
    weeklyBase,
    weeklyCommanders,
    weeklyFiefs,
  };
}

interface CouncilInfluenceFlowCardProps {
  current: number;
  weeklyTotal: number;
  weeklyBase: number;
  weeklyCommanders: number;
  weeklyFiefs: number;
}

export const CouncilInfluenceFlowCard: React.FC<CouncilInfluenceFlowCardProps> = ({
  current,
  weeklyTotal,
  weeklyBase,
  weeklyCommanders,
  weeklyFiefs,
}) => (
  <div
    data-testid="council-influence-flow"
    className="rounded-xl bg-[#130f0b] border border-[#c89d54]/30 p-2.5 space-y-2"
  >
    <div className="flex items-center justify-between gap-2">
      <div>
        <div className="text-[10px] uppercase tracking-wider font-bold text-[#c89d54]">Nüfuz Akışı</div>
        <div className="text-[10px] text-[#a79982]">Divan ve askerî eylemlerin siyasi sermayesi</div>
      </div>
      <div className="text-right font-mono-num">
        <div className="text-[9px] text-[#a79982]">Mevcut</div>
        <strong className="text-lg leading-none text-[#f0ca7d]">{current}</strong>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
      <div className="rounded-lg bg-[#1c150e] border border-[#c89d54]/20 px-2 py-1.5">
        <div className="text-[#a79982]">Haftalık düzenli</div>
        <strong className="text-emerald-300">+{weeklyTotal} Nüfuz</strong>
      </div>
      <div className="rounded-lg bg-[#1c150e] border border-[#c89d54]/20 px-2 py-1.5">
        <div className="text-[#a79982]">Savaş zaferi</div>
        <strong className="text-emerald-300">+15–25 değişken</strong>
      </div>
    </div>
    <div className="flex flex-wrap gap-1 text-[9.5px] font-mono-num text-[#cbb999]">
      <span className="rounded-md bg-[#0e0b08] border border-[#c89d54]/20 px-1.5 py-0.5">Taban +{weeklyBase}</span>
      <span className="rounded-md bg-[#0e0b08] border border-[#c89d54]/20 px-1.5 py-0.5">Komutan +{weeklyCommanders}</span>
      <span className="rounded-md bg-[#0e0b08] border border-[#c89d54]/20 px-1.5 py-0.5">Fief +{weeklyFiefs}</span>
    </div>
    <div className="border-t border-[#c89d54]/20 pt-1.5 space-y-1 text-[10px]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#b8a990]">Mevcut harcama</span>
        <span className="font-mono-num font-bold text-amber-200">-20 Nüfuz / eylem</span>
      </div>
      <div className="text-[9.5px] text-[#9e907a]">
        Kervan akını ve kuşatma bombardımanı: -20 · Sonraki haftalık düzenli kazanım: +{weeklyTotal}
      </div>
    </div>
  </div>
);
