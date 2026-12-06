import React from 'react';
import { X } from 'lucide-react';
import { getNationModernizedTier } from '../../data/world2026Data';
import {
  BatchRecruitScope,
  BatchRecruitUnitMode,
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
} from '../../engine/empireAndArmyActions';
import { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { GameModeId, Nation, Territory, UnitType } from '../../types/game';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { UnitEraArtworkThumb } from '../drawers/UnitEraArtworkThumb';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';

interface ProvinceQuickRecruitCardProps {
  territory: Territory;
  pNation: Nation;
  cleanName: string;
  gameMode: GameModeId;
  armyGen: {
    infantryShort: string;
    infantryName: string;
    armorShort: string;
    armorName: string;
    airArtilleryShort: string;
    airArtilleryName: string;
  };
  nationalSupply?: NationEconomyBreakdown['nationalSupply'];
  provSupplyContrib: number;
  quickUnitType: UnitType;
  onSelectUnitType: (u: UnitType) => void;
  onQuickRecruitInfantry: (territoryId: string) => void;
  onRecruitUnit?: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number
  ) => void;
  onClose: () => void;
}

export const ProvinceQuickRecruitCard: React.FC<ProvinceQuickRecruitCardProps> = ({
  territory,
  pNation,
  cleanName,
  gameMode,
  armyGen,
  nationalSupply,
  provSupplyContrib,
  quickUnitType,
  onSelectUnitType,
  onQuickRecruitInfantry,
  onRecruitUnit,
  onBatchRecruitUnits,
  onClose,
}) => {
  const modTier = getNationModernizedTier(pNation);
  const barracksLvl = territory.buildings?.barracks ?? 0;
  const hearthLvl = territory.buildings?.armyHearth ?? 0;
  const foundryLvl = territory.buildings?.artilleryFoundry ?? 0;

  const unitCards = [
    {
      id: 'infantry' as const,
      glyph: 'shield' as const,
      label: armyGen.infantryShort,
      fullName: armyGen.infantryName,
      atk: 14 + modTier * 5,
      def: 16 + modTier * 5,
      cost1k: calculateRecruitGoldCost('infantry', 1000, pNation),
      days1k: calculateRecruitmentDurationDays(1000, 'infantry', territory, pNation),
    },
    {
      id: 'armor' as const,
      glyph: 'cavalry' as const,
      label: armyGen.armorShort,
      fullName: armyGen.armorName,
      atk: 20 + modTier * 6,
      def: 12 + modTier * 4,
      cost1k: calculateRecruitGoldCost('armor', 1000, pNation),
      days1k: calculateRecruitmentDurationDays(1000, 'armor', territory, pNation),
    },
    {
      id: 'airDrone' as const,
      glyph: 'artillery' as const,
      label: armyGen.airArtilleryShort,
      fullName: armyGen.airArtilleryName,
      atk: 24 + modTier * 7,
      def: 8 + modTier * 3,
      cost1k: calculateRecruitGoldCost('airDrone', 1000, pNation),
      days1k: calculateRecruitmentDurationDays(1000, 'airDrone', territory, pNation),
    },
  ];

  const activeUnitMeta = unitCards.find((u) => u.id === quickUnitType) || unitCards[0];
  const cost1k = activeUnitMeta.cost1k;
  const days1k = activeUnitMeta.days1k;
  const bigAmt = quickUnitType === 'infantry' ? 5000 : 2500;
  const costBig = calculateRecruitGoldCost(quickUnitType, bigAmt, pNation);
  const daysBig = calculateRecruitmentDurationDays(bigAmt, quickUnitType, territory, pNation);
  const cost10k = calculateRecruitGoldCost(quickUnitType, 10000, pNation);
  const days10k = calculateRecruitmentDurationDays(10000, quickUnitType, territory, pNation);

  const canAfford1k = !territory.isOccupied && pNation.treasury >= cost1k && pNation.manpower >= 1000;
  const canAffordBig = !territory.isOccupied && pNation.treasury >= costBig && pNation.manpower >= bigAmt;
  const canAfford10k = !territory.isOccupied && pNation.treasury >= cost10k && pNation.manpower >= 10000;

  const maxByGold = cost1k > 0 ? Math.floor((pNation.treasury / cost1k) * 1000) : 0;
  const maxAffordable = Math.max(
    0,
    Math.min(25000, Math.floor(Math.min(maxByGold, pNation.manpower) / 500) * 500)
  );

  return (
    <div
      data-testid="province-bar-recruit-strip"
      className="flex flex-col gap-2 px-2.5 py-2.5 rounded-xl bg-gradient-to-b from-[#1e1711]/98 to-[#130f0b]/98 border border-[#caa15a]/65 shadow-2xl text-[11px]"
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#caa15a]/25">
        <div className="flex items-center gap-1.5 min-w-0">
          <AoH3PaintedEmblem
            id="army"
            size="xs"
            fallback={<AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-display font-extrabold text-[#faf3e3] truncate leading-tight">
              Seferberlik Karargâhı · {cleanName}
            </div>
            <div className="text-[9.5px] font-mono-num text-[#c5b79e] truncate leading-tight flex items-center gap-1">
              <AoH3GlyphSvg name="caravan" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
              <span className="truncate">
                {barracksLvl > 0 || hearthLvl > 0 || foundryLvl > 0
                  ? [
                      barracksLvl > 0 ? `Kışla Sv.${barracksLvl}` : null,
                      hearthLvl > 0 ? `Ocak Sv.${hearthLvl}` : null,
                      foundryLvl > 0 ? `Tophâne Sv.${foundryLvl}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Standart Eğitim'}{' '}
                ·{' '}
                {nationalSupply
                  ? `İkmal ${formatTroopsShort(nationalSupply.activeTroops)}/${formatTroopsShort(nationalSupply.totalCapacity)}`
                  : `+${formatTroopsShort(provSupplyContrib)}`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono-num text-[10px] font-extrabold">
          <span className="px-1.5 py-0.5 rounded bg-[#0e0b08] border border-[#caa15a]/35 text-[#e0b86e] inline-flex items-center gap-1">
            <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0" />
            <span>{Math.round(pNation.treasury).toLocaleString('tr-TR')}</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#0e0b08] border border-emerald-500/30 text-emerald-400 inline-flex items-center gap-1">
            <AoH3GlyphSvg name="users" className="w-2.5 h-2.5 shrink-0" />
            <span>{formatTroopsShort(pNation.manpower)}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Asker basma panelini kapat"
            className="w-6 h-6 rounded-lg bg-[#14100c] text-[#b8a990] hover:text-[#faf3e3] hover:border-[#caa15a] border border-[#3a2f22] shrink-0 cursor-pointer flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {unitCards.map((u) => {
          const isSelected = quickUnitType === u.id;
          return (
            <button
              key={u.id}
              type="button"
              data-testid={`province-unit-select-${u.id}`}
              onClick={() => {
                sound.playClick();
                onSelectUnitType(u.id);
              }}
              className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-1.5 min-w-0 ${
                isSelected
                  ? 'bg-gradient-to-br from-[#2d2216] to-[#1e170f] border-[#e0b86e] ring-1 ring-[#e0b86e]/50 shadow-md'
                  : 'bg-[#14100c]/90 border-[#caa15a]/30 hover:border-[#caa15a]/65'
              }`}
            >
              <UnitEraArtworkThumb
                unitType={u.id}
                gameMode={gameMode}
                tier={modTier}
                alt={u.fullName}
                className="w-9 h-9 rounded-lg shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[10.5px] font-extrabold truncate leading-tight flex items-center gap-1 ${
                    isSelected ? 'text-[#faf3e3]' : 'text-[#d8cbb5]'
                  }`}
                >
                  <AoH3GlyphSvg name={u.glyph} className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                  <span className="truncate">{u.label}</span>
                </div>
                <div className="text-[9px] font-mono-num text-[#e0b86e] font-bold truncate leading-tight">
                  {u.cost1k}A · {u.days1k}g
                </div>
                <div className="text-[8.5px] font-mono-num text-[#b8a990] truncate leading-tight flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5">
                    <AoH3GlyphSvg name="sword" className="w-2 h-2 text-rose-300" />
                    {u.atk}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <AoH3GlyphSvg name="shield" className="w-2 h-2 text-sky-300" />
                    {u.def}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          data-testid="province-recruit-1k-btn"
          onClick={() =>
            onRecruitUnit
              ? onRecruitUnit(territory.id, quickUnitType, 1000, cost1k)
              : onQuickRecruitInfantry(territory.id)
          }
          className={`px-2 py-1.5 rounded-lg border text-center transition-all cursor-pointer ${
            canAfford1k
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3]'
              : 'bg-[#120e0a] border-[#3a2f22] text-[#7e705a]'
          }`}
        >
          <div className="text-[10.5px] font-extrabold text-emerald-400 leading-tight">+1.000</div>
          <div className="text-[9px] font-mono-num text-[#d8cbb5] leading-tight">
            {cost1k}A · {days1k}g
          </div>
        </button>

        <button
          type="button"
          data-testid="province-recruit-25k-btn"
          onClick={() =>
            onRecruitUnit
              ? onRecruitUnit(territory.id, quickUnitType, bigAmt, costBig)
              : onQuickRecruitInfantry(territory.id)
          }
          className={`px-2 py-1.5 rounded-lg border text-center transition-all cursor-pointer ${
            canAffordBig
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#e0b86e]'
              : 'bg-[#120e0a] border-[#3a2f22] text-[#7e705a]'
          }`}
        >
          <div className="text-[10.5px] font-extrabold text-[#e0b86e] leading-tight">
            +{bigAmt.toLocaleString('tr-TR')}
          </div>
          <div className="text-[9px] font-mono-num text-[#d8cbb5] leading-tight">
            {costBig}A · {daysBig}g
          </div>
        </button>

        <button
          type="button"
          data-testid="province-recruit-10k-btn"
          onClick={() =>
            onRecruitUnit
              ? onRecruitUnit(territory.id, quickUnitType, 10000, cost10k)
              : onQuickRecruitInfantry(territory.id)
          }
          className={`px-2 py-1.5 rounded-lg border text-center transition-all cursor-pointer ${
            canAfford10k
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3]'
              : 'bg-[#120e0a] border-[#3a2f22] text-[#7e705a]'
          }`}
        >
          <div className="text-[10.5px] font-extrabold text-amber-300 leading-tight">+10.000</div>
          <div className="text-[9px] font-mono-num text-[#d8cbb5] leading-tight">
            {cost10k}A · {days10k}g
          </div>
        </button>

        {onBatchRecruitUnits && (
          <button
            type="button"
            data-testid="province-recruit-max-btn"
            onClick={() => onBatchRecruitUnits('SINGLE_MAX', quickUnitType, territory.id)}
            className="px-2 py-1.5 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d7b068] hover:to-[#ecc77e] text-[#14100c] text-center cursor-pointer shadow"
          >
            <div className="text-[10.5px] font-extrabold leading-tight flex items-center justify-center gap-0.5">
              <AoH3GlyphSvg name="bolt" className="w-3 h-3 shrink-0" />
              <span>Şehirde Maks</span>
            </div>
            <div className="text-[9px] font-mono-num font-bold opacity-90 leading-tight">
              {maxAffordable >= 500
                ? `+${formatTroopsShort(maxAffordable)} ${activeUnitMeta.label}`
                : activeUnitMeta.label}
            </div>
          </button>
        )}
      </div>

      {onBatchRecruitUnits && (
        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#caa15a]/20">
          <button
            type="button"
            data-testid="province-recruit-border-btn"
            onClick={() => onBatchRecruitUnits('BORDER', quickUnitType, territory.id, 1)}
            className="px-2.5 py-1.5 rounded-lg bg-[#14100c] hover:bg-[#241c13] border border-[#caa15a]/45 text-[#f3ead7] text-[10px] font-extrabold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
          >
            <AoH3GlyphSvg name="shield" className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span>Sınırlara Toplu Bas</span>
          </button>
          <button
            type="button"
            data-testid="province-recruit-all-btn"
            onClick={() => onBatchRecruitUnits('ALL', quickUnitType, territory.id, 1)}
            className="px-2.5 py-1.5 rounded-lg bg-[#14100c] hover:bg-[#241c13] border border-[#caa15a]/45 text-[#e0b86e] text-[10px] font-extrabold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
          >
            <AoH3GlyphSvg name="globe" className="w-3 h-3 shrink-0" />
            <span>Tüm Ülkeye Toplu Bas</span>
          </button>
        </div>
      )}
    </div>
  );
};
