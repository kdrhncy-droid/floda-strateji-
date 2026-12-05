import React from 'react';
import { Coins, Crown, Flag, ShieldOff } from 'lucide-react';
import { PEACE_ARMY_CAP_COST } from '../../engine/actions/peaceBudgetCalculator';

export interface PeaceTreatyClausesStripProps {
  isFullAnnexSelected: boolean;
  remainingProvincesCount: number;
  demandVassal: boolean;
  demandTribute: boolean;
  demandReparations: boolean;
  demandArmyCap: boolean;
  onToggleVassal: () => void;
  onToggleTribute: () => void;
  onToggleReparations: () => void;
  onToggleArmyCap: () => void;
}

export const PeaceTreatyClausesStrip: React.FC<PeaceTreatyClausesStripProps> = ({
  isFullAnnexSelected,
  remainingProvincesCount,
  demandVassal,
  demandTribute,
  demandReparations,
  demandArmyCap,
  onToggleVassal,
  onToggleTribute,
  onToggleReparations,
  onToggleArmyCap,
}) => {
  const vassalCostLabel =
    remainingProvincesCount <= 3
      ? '35P'
      : remainingProvincesCount <= 7
      ? '50P'
      : remainingProvincesCount <= 11
      ? '78P'
      : '115P';
  const projectedArmyCap = Math.max(4000, remainingProvincesCount * 1500);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 gap-2 pt-1">
      <button
        type="button"
        data-testid="peace-clause-vassal"
        disabled={isFullAnnexSelected}
        onClick={onToggleVassal}
        className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          demandVassal && !isFullAnnexSelected
            ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
            : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
        }`}
      >
        <div className="min-w-0">
          <div className="font-bold text-xs flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Kukla / Vasal Yap</span>
          </div>
          <div className="text-[10px] text-[#b8a990] truncate">
            Bağlı devlet + geçiş hakkı (+25 Prestij)
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
          {vassalCostLabel}
        </span>
      </button>

      <button
        type="button"
        data-testid="peace-clause-tribute"
        onClick={onToggleTribute}
        className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
          demandTribute
            ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
            : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
        }`}
      >
        <div className="min-w-0">
          <div className="font-bold text-xs flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Haraca Bağla</span>
          </div>
          <div className="text-[10px] text-[#b8a990] truncate">
            Anlık haraç + düzenli gelir payı
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
          20P
        </span>
      </button>

      <button
        type="button"
        data-testid="peace-clause-reparations"
        onClick={onToggleReparations}
        className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
          demandReparations
            ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
            : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
        }`}
      >
        <div className="min-w-0">
          <div className="font-bold text-xs flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Savaş Tazminatı</span>
          </div>
          <div className="text-[10px] text-[#b8a990] truncate">
            400-1.250 Altın tazminat + borç senedi
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
          15P
        </span>
      </button>

      <button
        type="button"
        data-testid="peace-clause-army-cap"
        disabled={isFullAnnexSelected}
        onClick={onToggleArmyCap}
        className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          demandArmyCap && !isFullAnnexSelected
            ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
            : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
        }`}
      >
        <div className="min-w-0">
          <div className="font-bold text-xs flex items-center gap-1.5">
            <ShieldOff className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Ordu Sınırlandırma</span>
          </div>
          <div className="text-[10px] text-[#b8a990] truncate">
            -%55 terhis · Max {(projectedArmyCap / 1000).toFixed(1)}k asker · +250G
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
          {PEACE_ARMY_CAP_COST}P
        </span>
      </button>
    </div>
  );
};
