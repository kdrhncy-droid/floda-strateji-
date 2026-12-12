import React, { useMemo } from "react";
import type { Nation, Territory, UnitType } from "../../../types/game";
import {
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
  getTreatyArmyCapViolation,
} from "../../../engine/empireAndArmyActions";
import { computeRecruitEquipmentCost } from "../../../engine/industrialEquipmentEngine";

interface RecruitmentSelection {
  unitType: UnitType;
  amount: number;
}

interface RecruitUnitOption {
  unitType: UnitType;
  title: string;
}

interface RecruitSupplyPreview {
  activeTroops: number;
  totalCapacity: number;
}

interface RecruitmentDecisionPreviewProps {
  selection: RecruitmentSelection | null;
  unitOptions: RecruitUnitOption[];
  playerNation: Nation;
  activeRecruitCity: Territory | null;
  territories: Record<string, Territory>;
  tick: number;
  nationalSupply?: RecruitSupplyPreview | null;
  onConfirm: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onCancel: () => void;
}

export const RecruitmentDecisionPreview: React.FC<
  RecruitmentDecisionPreviewProps
> = ({
  selection,
  unitOptions,
  playerNation,
  activeRecruitCity,
  territories,
  tick,
  nationalSupply,
  onConfirm,
  onCancel,
}) => {
  const preview = useMemo(() => {
    if (!selection || !activeRecruitCity) return null;
    const unit = unitOptions.find(
      (candidate) => candidate.unitType === selection.unitType
    );
    if (!unit) return null;

    const goldCost = calculateRecruitGoldCost(
      unit.unitType,
      selection.amount,
      playerNation
    );
    const equipment = computeRecruitEquipmentCost(
      unit.unitType,
      selection.amount
    );
    const trainingDays = calculateRecruitmentDurationDays(
      selection.amount,
      unit.unitType,
      activeRecruitCity,
      playerNation
    );
    const treatyViolation = getTreatyArmyCapViolation(
      playerNation,
      territories,
      selection.amount,
      tick
    );
    const blockers = [
      activeRecruitCity.isOccupied
        ? "Şehir işgal altında; burada asker eğitilemez."
        : null,
      playerNation.treasury < goldCost
        ? `Hazine yetersiz (${goldCost.toLocaleString("tr-TR")} altın gerekli).`
        : null,
      playerNation.manpower < selection.amount
        ? `İnsan gücü yetersiz (${selection.amount.toLocaleString("tr-TR")} gerekli).`
        : null,
      treatyViolation,
    ].filter((reason): reason is string => reason !== null);

    return {
      unit,
      amount: selection.amount,
      goldCost,
      equipment,
      trainingDays,
      blockers,
      canRecruit: blockers.length === 0,
    };
  }, [
    selection,
    unitOptions,
    playerNation,
    activeRecruitCity,
    territories,
    tick,
  ]);

  if (!preview || !activeRecruitCity) return null;

  return (
    <section
      data-testid="recruit-decision-preview"
      aria-label="Asker alımı karar önizlemesi"
      className="rounded-2xl border border-[#e0b86e]/55 bg-[#17120d] p-3 shadow-lg space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#f3d285]">
            Alım Önizlemesi
          </h3>
          <p className="text-[11px] text-[#d8cbb5]">
            {preview.unit.title} · +{preview.amount.toLocaleString("tr-TR")} asker
          </p>
        </div>
        <span className="shrink-0 rounded-lg border border-[#caa15a]/30 bg-[#0e0b08] px-2 py-1 text-[10px] text-[#e0b86e]">
          Karar
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[10.5px]">
        <div className="rounded-xl border border-[#caa15a]/20 bg-[#100d09] p-2">
          <span className="block text-[#a89b84]">Hazine</span>
          <strong className="text-[#f3ead7]">
            {Math.round(playerNation.treasury).toLocaleString("tr-TR")} → {Math.round(
              playerNation.treasury - preview.goldCost
            ).toLocaleString("tr-TR")} A
          </strong>
        </div>
        <div className="rounded-xl border border-[#caa15a]/20 bg-[#100d09] p-2">
          <span className="block text-[#a89b84]">İnsan gücü</span>
          <strong className="text-[#f3ead7]">
            {playerNation.manpower.toLocaleString("tr-TR")} → {(
              playerNation.manpower - preview.amount
            ).toLocaleString("tr-TR")}
          </strong>
        </div>
        <div className="rounded-xl border border-[#caa15a]/20 bg-[#100d09] p-2">
          <span className="block text-[#a89b84]">Gereken teçhizat</span>
          <strong className="text-[#f3ead7]">
            {preview.equipment.light.toLocaleString("tr-TR")} hafif
            {preview.equipment.heavy > 0
              ? ` · ${preview.equipment.heavy.toLocaleString("tr-TR")} ağır`
              : ""}
          </strong>
        </div>
        <div className="rounded-xl border border-[#caa15a]/20 bg-[#100d09] p-2">
          <span className="block text-[#a89b84]">Eğitim süresi</span>
          <strong className="text-amber-200">
            {preview.trainingDays} oyun günü
          </strong>
        </div>
      </div>

      {nationalSupply && (
        <div className="rounded-xl border border-[#caa15a]/20 bg-[#100d09] px-2.5 py-2 text-[10.5px]">
          <span className="block text-[#a89b84]">
            Eğitim tamamlanınca ikmal kullanımı
          </span>
          <strong className="text-[#f3ead7]">
            {nationalSupply.activeTroops.toLocaleString("tr-TR")} → {(
              nationalSupply.activeTroops + preview.amount
            ).toLocaleString("tr-TR")} / {nationalSupply.totalCapacity.toLocaleString("tr-TR")}
          </strong>
        </div>
      )}

      {preview.blockers.length > 0 ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-950/25 px-2.5 py-2 text-[10.5px] text-rose-200 space-y-1"
        >
          {preview.blockers.map((blocker) => (
            <p key={blocker}>{blocker}</p>
          ))}
        </div>
      ) : (
        <p className="text-[10.5px] text-emerald-300">
          Bu alım mevcut kaynaklarla kuyruğa eklenebilir.
        </p>
      )}

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button
          type="button"
          data-testid="recruit-decision-confirm"
          disabled={!preview.canRecruit}
          onClick={() => {
            if (!activeRecruitCity || !preview.canRecruit) return;
            onConfirm(
              activeRecruitCity.id,
              preview.unit.unitType,
              preview.amount,
              preview.goldCost
            );
            onCancel();
          }}
          className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] px-3 text-[11px] font-extrabold text-[#14100c] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Onayla ve kuyruğa ekle · {preview.goldCost.toLocaleString("tr-TR")} A
        </button>
        <button
          type="button"
          data-testid="recruit-decision-cancel"
          onClick={onCancel}
          className="min-h-[44px] rounded-xl border border-[#caa15a]/35 bg-[#100d09] px-3 text-[11px] font-bold text-[#d8cbb5]"
        >
          Vazgeç
        </button>
      </div>
    </section>
  );
};
