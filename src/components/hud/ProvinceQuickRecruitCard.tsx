import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Shield, Swords, X } from 'lucide-react';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { GameModeId, Nation, Territory, UnitType } from '../../types/game';
import {
  buildResourceRequirementRows,
  computeMaxAffordableTemplateBatches,
  getActiveLandTemplatesForNation,
  getNationAvailableResourceBundle,
  scaleResourceBundleSafe,
} from '../../engine/customRecruitmentEngine';
import { resolveUnitTemplateStats } from '../../engine/unitTemplates';
import { useGameStore } from '../../store/useGameStore';
import { formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { UnitVisualPaintingThumb } from '../modals/unitDesigner/UnitVisualPaintingThumb';

interface ProvinceQuickRecruitCardProps {
  territory: Territory;
  pNation: Nation;
  cleanName: string;
  gameMode: GameModeId;
  nationalSupply?: NationEconomyBreakdown['nationalSupply'];
  provSupplyContrib: number;
  onSelectUnitType: (u: UnitType) => void;
  onClose: () => void;
}

function fmtShort(val: number): string {
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}B`;
  return Math.round(val).toLocaleString('tr-TR');
}

export const ProvinceQuickRecruitCard: React.FC<ProvinceQuickRecruitCardProps> = ({
  territory,
  pNation,
  cleanName,
  gameMode,
  nationalSupply,
  provSupplyContrib,
  onSelectUnitType,
  onClose,
}) => {
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const recruitFromTemplate = useGameStore((s) => s.recruitFromTemplate);
  const recruitBatchTemplates = useGameStore((s) => s.recruitBatchTemplates);

  const activeTemplates = useMemo(
    () => getActiveLandTemplatesForNation(pNation, gameMode),
    [pNation, gameMode]
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    () => activeTemplates[0]?.id || ''
  );

  useEffect(() => {
    if (!activeTemplates.some((t) => t.id === selectedTemplateId) && activeTemplates[0]) {
      setSelectedTemplateId(activeTemplates[0].id);
    }
  }, [activeTemplates, selectedTemplateId]);

  const activeTemplate =
    activeTemplates.find((t) => t.id === selectedTemplateId) || activeTemplates[0];

  const available = useMemo(
    () =>
      getNationAvailableResourceBundle({
        nation: pNation,
        territories,
        relations,
        wars,
        gameMode,
      }),
    [pNation, territories, relations, wars, gameMode]
  );

  if (!activeTemplate) return null;

  const stats = resolveUnitTemplateStats(activeTemplate, pNation, gameMode, territory);
  const maxInfo = computeMaxAffordableTemplateBatches({
    template: activeTemplate,
    nation: pNation,
    territory,
    territories,
    relations,
    wars,
    gameMode,
    maxCap: 20,
  });
  const reqRows1x = buildResourceRequirementRows(stats.unitCost, available);
  const cost3x = scaleResourceBundleSafe(stats.unitCost, 3);
  const cost5x = scaleResourceBundleSafe(stats.unitCost, 5);

  const canAfford1 = !territory.isOccupied && stats.isFullyUnlocked && maxInfo.maxBatches >= 1;
  const canAfford3 = !territory.isOccupied && stats.isFullyUnlocked && maxInfo.maxBatches >= 3;
  const canAfford5 = !territory.isOccupied && stats.isFullyUnlocked && maxInfo.maxBatches >= 5;

  const barracksLvl = territory.buildings?.barracks ?? 0;
  const hearthLvl = territory.buildings?.armyHearth ?? 0;
  const foundryLvl = territory.buildings?.artilleryFoundry ?? 0;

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
            <div className="text-[9.5px] font-mono-num text-[#c5b79e] truncate leading-tight">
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
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Asker basma panelini kapat"
          className="w-7 h-7 rounded-lg bg-[#14100c] text-[#b8a990] hover:text-[#faf3e3] hover:border-[#caa15a] border border-[#3a2f22] shrink-0 cursor-pointer flex items-center justify-center"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Active Custom Land Templates Selector */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {activeTemplates.map((tpl) => {
          const isSelected = tpl.id === activeTemplate.id;
          const tplStats = resolveUnitTemplateStats(tpl, pNation, gameMode, territory);
          return (
            <button
              key={tpl.id}
              type="button"
              data-testid={`province-template-select-${tpl.id}`}
              onClick={() => {
                sound.playClick();
                setSelectedTemplateId(tpl.id);
                onSelectUnitType(tpl.legacyUnitType || (tpl.category === 'tank' ? 'armor' : 'infantry'));
              }}
              className={`min-w-[138px] max-w-[168px] p-1.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                isSelected
                  ? 'bg-gradient-to-br from-[#2d2216] to-[#1e170f] border-[#e0b86e] ring-1 ring-[#e0b86e]/50 shadow-md'
                  : 'bg-[#14100c]/90 border-[#caa15a]/30 hover:border-[#caa15a]/65'
              }`}
            >
              <UnitVisualPaintingThumb
                visualId={tpl.iconKey}
                category={tpl.category}
                gameMode={gameMode}
                alt={tpl.name}
                className="w-9 h-9 rounded-lg shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div
                  className={`text-[10.5px] font-extrabold truncate leading-tight ${
                    isSelected ? 'text-[#faf3e3]' : 'text-[#d8cbb5]'
                  }`}
                >
                  {tpl.name}
                </div>
                <div className="text-[9px] font-mono-num text-[#e0b86e] font-bold truncate leading-tight">
                  {tplStats.unitCost.gold}A · {tplStats.buildDays}g
                </div>
                <div className="text-[8.5px] font-mono-num text-[#b8a990] flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5">
                    <Swords className="w-2.5 h-2.5 text-rose-300" />
                    {Math.round(tplStats.attack)}
                  </span>
                  <span className="inline-flex items-center gap-0.5">
                    <Shield className="w-2.5 h-2.5 text-sky-300" />
                    {Math.round(tplStats.defense)}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Multi-Resource Cost Chips */}
      <div className="grid grid-cols-2 gap-1.5">
        {reqRows1x.map((row) => (
          <div
            key={row.key}
            data-insufficient={row.isSufficient ? 'false' : 'true'}
            className={`px-2 py-1 rounded-lg border text-[9.5px] font-mono-num tabular-nums flex items-center justify-between gap-1 ${
              row.isSufficient
                ? 'bg-[#120e0a] border-[#caa15a]/25 text-[#d8cbb5]'
                : 'bg-rose-950/75 border-rose-500/75 text-rose-200 font-extrabold'
            }`}
          >
            <span>{row.shortLabel}</span>
            <span>
              {fmtShort(row.required)}/{fmtShort(row.available)}
            </span>
          </div>
        ))}
      </div>

      {maxInfo.bottleneckNoteTr && maxInfo.limitingResourceKey !== 'gold' && (
        <div className="px-2 py-1 rounded-lg bg-amber-950/60 border border-amber-500/45 text-[9.5px] font-bold text-amber-200 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span className="truncate">{maxInfo.bottleneckNoteTr}</span>
        </div>
      )}

      {/* Recruit Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          disabled={!canAfford1}
          data-testid="province-recruit-1k-btn"
          onClick={() => recruitFromTemplate(territory.id, activeTemplate.id, 1)}
          className={`min-h-[40px] px-2 py-1 rounded-lg border text-center transition-all ${
            canAfford1
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3] cursor-pointer'
              : 'bg-[#120e0a] border-rose-500/35 text-rose-300/60 cursor-not-allowed'
          }`}
        >
          <div className="text-[10.5px] font-extrabold leading-tight">+1.000</div>
          <div className="text-[9px] font-mono-num opacity-85 leading-tight">
            {stats.unitCost.gold}A · {stats.buildDays}g
          </div>
        </button>

        <button
          type="button"
          disabled={!canAfford3}
          data-testid="province-recruit-25k-btn"
          onClick={() => recruitFromTemplate(territory.id, activeTemplate.id, 3)}
          className={`min-h-[40px] px-2 py-1 rounded-lg border text-center transition-all ${
            canAfford3
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#e0b86e] cursor-pointer'
              : 'bg-[#120e0a] border-[#3a2f22] text-[#7e705a] cursor-not-allowed'
          }`}
        >
          <div className="text-[10.5px] font-extrabold leading-tight">+3.000</div>
          <div className="text-[9px] font-mono-num opacity-85 leading-tight">
            {cost3x.gold}A
          </div>
        </button>

        <button
          type="button"
          disabled={!canAfford5}
          data-testid="province-recruit-10k-btn"
          onClick={() => recruitFromTemplate(territory.id, activeTemplate.id, 5)}
          className={`min-h-[40px] px-2 py-1 rounded-lg border text-center transition-all ${
            canAfford5
              ? 'bg-[#221a12] hover:bg-[#312519] border-[#caa15a]/55 text-[#faf3e3] cursor-pointer'
              : 'bg-[#120e0a] border-[#3a2f22] text-[#7e705a] cursor-not-allowed'
          }`}
        >
          <div className="text-[10.5px] font-extrabold leading-tight">+5.000</div>
          <div className="text-[9px] font-mono-num opacity-85 leading-tight">
            {cost5x.gold}A
          </div>
        </button>

        <button
          type="button"
          disabled={!canAfford1}
          data-testid="province-recruit-max-btn"
          onClick={() =>
            recruitFromTemplate(
              territory.id,
              activeTemplate.id,
              Math.max(1, maxInfo.maxBatches)
            )
          }
          className={`min-h-[40px] px-2 py-1 rounded-lg text-center ${
            canAfford1
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] cursor-pointer shadow'
              : 'bg-[#120e0a] border border-rose-500/35 text-rose-300/60 cursor-not-allowed'
          }`}
        >
          <div className="text-[10.5px] font-extrabold leading-tight">
            {canAfford1 ? `Maks (${maxInfo.maxBatches})` : 'Yetersiz'}
          </div>
          <div className="text-[9px] font-mono-num font-bold opacity-90 leading-tight truncate">
            {canAfford1
              ? `+${formatTroopsShort(maxInfo.maxBatches * 1000)}`
              : maxInfo.limitingResourceLabel || 'Kaynak'}
          </div>
        </button>
      </div>

      {/* Quick Scope Mobilization for Active Custom Template */}
      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#caa15a]/20">
        <button
          type="button"
          disabled={!canAfford1}
          data-testid="province-recruit-border-btn"
          onClick={() =>
            recruitBatchTemplates({
              templateCounts: { [activeTemplate.id]: Math.max(1, Math.min(3, maxInfo.maxBatches)) },
              scope: 'BORDER',
              targetTerritoryId: territory.id,
              capToAffordable: true,
            })
          }
          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#14100c] hover:bg-[#241c13] disabled:opacity-45 border border-[#caa15a]/45 text-[#f3ead7] text-[10px] font-extrabold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
        >
          <AoH3GlyphSvg name="shield" className="w-3 h-3 text-[#e0b86e] shrink-0" />
          <span>Sınırlara Toplu Bas</span>
        </button>
        <button
          type="button"
          disabled={!canAfford1}
          data-testid="province-recruit-all-btn"
          onClick={() =>
            recruitBatchTemplates({
              templateCounts: { [activeTemplate.id]: Math.max(1, Math.min(5, maxInfo.maxBatches)) },
              scope: 'ALL',
              targetTerritoryId: territory.id,
              spawnTerritoryId: territory.id,
              capToAffordable: true,
            })
          }
          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#14100c] hover:bg-[#241c13] disabled:opacity-45 border border-[#caa15a]/45 text-[#e0b86e] text-[10px] font-extrabold whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
        >
          <AoH3GlyphSvg name="globe" className="w-3 h-3 shrink-0" />
          <span>Tüm Ülkeye Toplu Bas</span>
        </button>
      </div>
    </div>
  );
};
