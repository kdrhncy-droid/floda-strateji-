import React from 'react';
import { Hammer } from 'lucide-react';
import type { Nation } from '../../types/game';
import { computeConstructionOfficeUpgradeCost, CONSTRUCTION_OFFICE_MAX_TIER } from '../../engine/actions/development/constructionOfficeActions';

export const ConstructionOfficeUpgradeCard: React.FC<{
  nation: Nation;
  onUpgrade?: () => void;
}> = ({ nation, onUpgrade }) => {
  const tier = Math.max(0, Math.min(CONSTRUCTION_OFFICE_MAX_TIER, Math.floor(nation.constructionOfficeTier ?? 0)));
  const cost = computeConstructionOfficeUpgradeCost(tier);
  const isMaxed = tier >= CONSTRUCTION_OFFICE_MAX_TIER;
  const canAfford = nation.treasury >= cost;

  return (
    <section data-testid="construction-office-upgrade-card" className="rounded-xl border border-[#caa15a]/35 bg-[#17120d] px-2.5 py-2 space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#f3ead7]">
            <Hammer className="w-3.5 h-3.5 shrink-0 text-[#e0b86e]" />
            Ulusal Şantiye Müdürlüğü
          </h3>
          <p className="mt-0.5 text-[9.5px] leading-snug text-[#bfae91]">
            Seviye {tier}/{CONSTRUCTION_OFFICE_MAX_TIER} · Her seviye +1 eşzamanlı şantiye. Teknoloji, yatırımlar ve medeniyet bonusları da kapasiteyi artırır.
          </p>
        </div>
        <button
          type="button"
          data-testid="upgrade-construction-office-btn"
          disabled={isMaxed || !canAfford || !onUpgrade}
          onClick={onUpgrade}
          title={isMaxed ? 'Azami seviye' : `Yükseltme bedeli: ${cost.toLocaleString('tr-TR')} Altın`}
          className="min-h-8 shrink-0 rounded-lg border border-[#caa15a]/60 bg-[#2a2015] px-2 text-[9.5px] font-extrabold text-[#f3d48c] enabled:hover:bg-[#382b1d] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isMaxed ? 'Azami' : `Yükselt · ${cost.toLocaleString('tr-TR')} A`}
        </button>
      </div>
      {!isMaxed && !canAfford && (
        <div className="text-[9px] text-rose-300">Yetersiz hazine · {Math.max(0, Math.ceil(cost - nation.treasury)).toLocaleString('tr-TR')} Altın eksik</div>
      )}
    </section>
  );
};
