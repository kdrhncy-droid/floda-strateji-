import React from "react";
import type { PeaceConferenceRequest } from "../../../engine/diplomacyAndWarActions";
import { PEACE_TERRITORY_DEMAND_MIN_SCORE } from "../../../engine/diplomacyAndWarActions";
import { sound } from "../../../utils/soundEngine";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";

export interface PeaceConferenceActionBarProps {
  warId: string;
  enemyNationName: string;
  validSelectedIds: string[];
  recipientByTerritoryId: Record<string, string>;
  grantAllyOccupationsToAllies: boolean;
  demandVassal: boolean;
  demandTribute: boolean;
  demandReparations: boolean;
  demandArmyCap: boolean;
  isFullAnnexSelected: boolean;
  unconditionalFullAnnexSelected: boolean;
  hasTerritoryDemand: boolean;
  canDemandTerritory: boolean;
  canSignDemands: boolean;
  effectivePeaceScore: number;
  displayScore: number;
  totalSpentPoints: number;
  availableBudget: number;
  isPlayerWarLeader: boolean;
  onResolvePeaceConference: (request: PeaceConferenceRequest) => void;
  onClose: () => void;
}

export const PeaceConferenceActionBar: React.FC<PeaceConferenceActionBarProps> = ({
  warId,
  enemyNationName,
  validSelectedIds,
  recipientByTerritoryId,
  grantAllyOccupationsToAllies,
  demandVassal,
  demandTribute,
  demandReparations,
  demandArmyCap,
  isFullAnnexSelected,
  unconditionalFullAnnexSelected,
  hasTerritoryDemand,
  canDemandTerritory,
  canSignDemands,
  effectivePeaceScore,
  displayScore,
  totalSpentPoints,
  availableBudget,
  isPlayerWarLeader,
  onResolvePeaceConference,
  onClose,
}) => (
  <div className="px-3.5 sm:px-5 py-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap bg-[#17120d] border-t border-[#caa15a]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
    <div
      data-testid="peace-action-scroll"
      role="group"
      aria-label="Barış işlemleri; yatay kaydırılabilir"
      tabIndex={0}
      className="flex flex-wrap items-center gap-2 min-w-0 [@media(max-height:540px)_and_(orientation:landscape)]:flex-1 [@media(max-height:540px)_and_(orientation:landscape)]:flex-nowrap [@media(max-height:540px)_and_(orientation:landscape)]:overflow-x-auto [@media(max-height:540px)_and_(orientation:landscape)]:overscroll-x-contain"
    >
      <button
        type="button"
        data-testid="peace-sign-demands-btn"
        aria-disabled={!canSignDemands}
        title={
          hasTerritoryDemand && !canDemandTerritory
            ? `Toprak talep edebilmek için en az %${PEACE_TERRITORY_DEMAND_MIN_SCORE} toprak skoru gerekir (Mevcut: %${displayScore})`
            : effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)
            ? `Barış antlaşması için en az +25% Savaş Skoru gereklidir`
            : undefined
        }
        onClick={() => {
          if (canSignDemands) {
            sound.playTreaty();
          } else {
            sound.playClick();
          }
          onResolvePeaceConference({
            warId,
            mode: "PEACE_DEMANDS",
            demandedTerritoryIds: validSelectedIds,
            recipientByTerritoryId,
            grantAllyOccupationsToAllies,
            demandVassal: demandVassal && !isFullAnnexSelected,
            demandTribute,
            demandReparations,
            demandArmyCap: demandArmyCap && !isFullAnnexSelected,
            fullAnnexation: unconditionalFullAnnexSelected,
          });
        }}
        className={`min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-4 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] font-extrabold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] shadow-lg flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
          !canSignDemands
            ? "opacity-50 hover:brightness-95"
            : "hover:from-[#d9b26b] hover:to-[#ecc77f]"
        }`}
      >
        <AoH3GlyphSvg
          name={
            (effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)) ||
            (hasTerritoryDemand && !canDemandTerritory)
              ? "lock"
              : "scroll"
          }
          className="w-3.5 h-3.5 shrink-0"
        />
        <span>
          {!canDemandTerritory && hasTerritoryDemand
            ? `Toprak Talebi için %${PEACE_TERRITORY_DEMAND_MIN_SCORE}+ Şartı`
            : effectivePeaceScore < 25 && !(hasTerritoryDemand && canDemandTerritory)
            ? "Barış İmzala (+25% Skor Şartı)"
            : unconditionalFullAnnexSelected
            ? `Komple İlhak Et (${validSelectedIds.length} il · ${enemyNationName} haritadan silinir)`
            : `Barış Talebini İmzala (${totalSpentPoints}/${availableBudget} Puan)`}
        </span>
      </button>

      {!isPlayerWarLeader ? (
        <button
          type="button"
          data-testid="separate-peace-btn"
          onClick={() =>
            onResolvePeaceConference({
              warId,
              mode: "SEPARATE_PEACE",
            })
          }
          className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/45 text-[#f3ead7] font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <AoH3GlyphSvg name="dove" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span>Savaştan Çekil (Ayrı Ateşkes)</span>
        </button>
      ) : (
        <button
          type="button"
          data-testid="peace-white-peace-btn"
          aria-disabled={effectivePeaceScore < 25}
          title={
            effectivePeaceScore < 25
              ? `Galipsiz barış için en az +25% Savaş Skoru gereklidir (Mevcut: %${displayScore})`
              : undefined
          }
          onClick={() =>
            onResolvePeaceConference({
              warId,
              mode: "WHITE_PEACE",
            })
          }
          className={`min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/35 text-[#f3ead7] font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
            effectivePeaceScore < 25 ? "opacity-50" : ""
          }`}
        >
          <AoH3GlyphSvg
            name={effectivePeaceScore < 25 ? "lock" : "dove"}
            className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
          />
          <span>
            {effectivePeaceScore < 25
              ? "Galipsiz Barış (+25% Şart)"
              : "Galipsiz Barış"}
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={() =>
          onResolvePeaceConference({
            warId,
            mode: "SURRENDER",
          })
        }
        className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
      >
        <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 shrink-0" />
        <span>Teslim Ol</span>
      </button>
    </div>

    <button
      type="button"
      data-testid="peace-return-map-btn"
      onClick={onClose}
      className="min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[32px] px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/35 text-[#e6d7bd] font-semibold text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] shrink-0 whitespace-nowrap cursor-pointer"
    >
      Haritaya Dön
    </button>
  </div>
);
