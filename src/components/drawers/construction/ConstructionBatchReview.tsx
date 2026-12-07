import React, { useMemo } from 'react';
import { ArrowLeft, Check, Clock3, Layers, Wallet } from 'lucide-react';
import type { Territory } from '../../../types/game';
import { calculateBuildingConstructionDays } from '../../../engine/constructionDuration';
import type { AffordableBatchBuildPlan } from '../../../engine/constructionBatchHelper';
import type { ConstructionCatalogItem } from '../ConstructionDrawerSubparts';

interface ConstructionBatchReviewProps {
  title: string;
  startCount: number;
  eligibleCount: number;
  goldCost: number;
  legacyCost: number;
  minDays: number;
  maxDays: number;
  remainingSlots: number;
  canConfirm: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConstructionBatchReview: React.FC<ConstructionBatchReviewProps> = ({
  title,
  startCount,
  eligibleCount,
  goldCost,
  legacyCost,
  minDays,
  maxDays,
  remainingSlots,
  canConfirm,
  onCancel,
  onConfirm,
}) => (
  <section
    data-testid="construction-batch-review"
    role="region"
    aria-label="Toplu inşaat önizlemesi"
    className="rounded-xl border border-[#e0b86e]/50 bg-[#20180f] p-2.5 space-y-2 shrink-0"
  >
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-xs font-bold text-[#faf3e3] truncate">Toplu İnşaat Önizlemesi · {title}</h3>
      <span className="text-[10px] font-mono-num font-bold text-[#e0b86e] shrink-0">
        {startCount}/{eligibleCount} şehir
      </span>
    </div>
    <div className="grid grid-cols-3 gap-1.5 text-center">
      <div className="rounded-lg bg-[#120e0a] p-1.5">
        <div className="text-[9px] text-[#a99980] flex items-center justify-center gap-1"><Wallet className="w-3 h-3" /> Toplam bedel</div>
        <div className="text-[11px] font-mono-num font-bold text-[#f3d285]">{goldCost.toLocaleString('tr-TR')} A{legacyCost > 0 ? ` · ${legacyCost.toLocaleString('tr-TR')} M` : ''}</div>
      </div>
      <div className="rounded-lg bg-[#120e0a] p-1.5">
        <div className="text-[9px] text-[#a99980] flex items-center justify-center gap-1"><Clock3 className="w-3 h-3" /> İnşaat süresi</div>
        <div className="text-[11px] font-mono-num font-bold text-[#e0b86e]">{minDays === maxDays ? `~${minDays}` : `~${minDays}–${maxDays}`} gün</div>
      </div>
      <div className="rounded-lg bg-[#120e0a] p-1.5">
        <div className="text-[9px] text-[#a99980] flex items-center justify-center gap-1"><Layers className="w-3 h-3" /> Boş şantiye</div>
        <div className="text-[11px] font-mono-num font-bold text-[#f3ead7]">{remainingSlots}</div>
      </div>
    </div>
    <p className="text-[9.5px] leading-snug text-[#b8a990]">
      {startCount < eligibleCount
        ? `${eligibleCount - startCount} uygun şehir bütçe veya ulusal şantiye sınırı nedeniyle bu partide başlamayacak. `
        : ''}
      Süreler şehir kuyruğundaki beklemeyi içermez; başlayan şantiyeler paralel ilerler.
    </p>
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        data-testid="construction-batch-cancel"
        onClick={onCancel}
        className="min-h-[34px] rounded-lg border border-[#caa15a]/35 bg-[#17120d] text-[10px] font-bold text-[#d8cbb5] hover:bg-[#261d14] cursor-pointer"
      >
        Vazgeç
      </button>
      <button
        type="button"
        data-testid="construction-batch-confirm"
        disabled={!canConfirm}
        onClick={onConfirm}
        className="min-h-[34px] rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[10px] font-extrabold text-[#14100c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-1"
      >
        <Check className="w-3 h-3" /> Onayla ve başlat
      </button>
    </div>
  </section>
);

export const ConstructionBatchPlanButton: React.FC<{
  plan: AffordableBatchBuildPlan;
  onClick: () => void;
}> = ({ plan, onClick }) => (
  <button
    type="button"
    data-testid="construction-city-view-build-all-btn"
    onClick={onClick}
    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-[11px] font-extrabold font-mono-num tabular-nums inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow"
  >
    <Layers className="w-3.5 h-3.5 shrink-0" />
    <span>
      Planı İncele ({plan.affordableCount} · {plan.totalGoldCost.toLocaleString('tr-TR')}A
      {plan.totalLegacyCost > 0 ? ` · ${plan.totalLegacyCost.toLocaleString('tr-TR')}M` : ''})
    </span>
  </button>
);

export const ConstructionCityPickerToolbar: React.FC<{
  plan?: AffordableBatchBuildPlan;
  onBack: () => void;
  onReview: () => void;
}> = ({ plan, onBack, onReview }) => (
  <div className="flex items-center justify-between gap-2 shrink-0">
    <button
      type="button"
      data-testid="construction-back-btn"
      onClick={onBack}
      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1e1710] hover:bg-[#2a2016] border border-[#caa15a]/45 text-xs font-bold text-[#f3ead7] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
    >
      <ArrowLeft className="w-3.5 h-3.5 text-[#e0b86e]" />
      <span>Yapılara Dön</span>
    </button>
    {plan && plan.affordableCount > 0 && (
      <ConstructionBatchPlanButton plan={plan} onClick={onReview} />
    )}
  </div>
);

export const ConstructionBatchReviewForItem: React.FC<{
  item: ConstructionCatalogItem;
  plan: AffordableBatchBuildPlan;
  territories: Record<string, Territory>;
  durationMultiplier: number;
  canExecute: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ item, plan, territories, durationMultiplier, canExecute, onCancel, onConfirm }) => {
  const durationRange = useMemo(() => {
    const durations = plan.affordableTerritoryIds
      .map((id) => territories[id])
      .filter((territory): territory is Territory => Boolean(territory))
      .map((territory) => {
        if (item.kind === 'SPECIALTY') return item.option.buildDays;
        return calculateBuildingConstructionDays(
          item.baseBuildDays,
          territory.buildings?.[item.buildingType] || 0,
          durationMultiplier
        );
      });
    return durations.length > 0
      ? { minDays: Math.min(...durations), maxDays: Math.max(...durations) }
      : { minDays: 0, maxDays: 0 };
  }, [item, plan, territories, durationMultiplier]);

  return (
    <ConstructionBatchReview
      title={item.title}
      startCount={plan.affordableCount}
      eligibleCount={plan.eligibleCount}
      goldCost={plan.totalGoldCost}
      legacyCost={plan.totalLegacyCost}
      minDays={durationRange.minDays}
      maxDays={durationRange.maxDays}
      remainingSlots={plan.remainingConstructionSlots}
      canConfirm={plan.affordableCount > 0 && canExecute}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
};
