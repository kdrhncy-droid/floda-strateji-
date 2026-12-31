import React from 'react';
import type { GameModeId, Nation, UnitComposition } from '../../types/game';
import {
  resolveNationBattleUnitShowcase,
  type BattleUnitShowcaseEntry,
} from '../../engine/unitDesignVisibility';
import { formatTroopsShort } from '../../utils/formatters';
import { UnitVisualPaintingThumb } from './unitDesigner/UnitVisualPaintingThumb';

export interface CustomUnitShowcaseStripProps {
  entries?: BattleUnitShowcaseEntry[];
  nation?: Nation;
  units?: UnitComposition;
  totalTroops?: number;
  gameMode?: GameModeId | string;
  testId?: string;
  compact?: boolean;
}

/**
 * Displays active custom unit designs (oil-painting portrait, custom Turkish nickname,
 * tactical role, troop count, and key combat stats) inside Battle Overview & Province Army panels.
 */
export const CustomUnitShowcaseStrip: React.FC<CustomUnitShowcaseStripProps> = ({
  entries,
  nation,
  units,
  totalTroops = 0,
  gameMode = 'WW2_1939',
  testId,
  compact = false,
}) => {
  const list =
    entries ??
    resolveNationBattleUnitShowcase({
      nation,
      units,
      totalTroops,
      gameMode,
    });
  if (!list || list.length === 0) return null;

  return (
    <div
      data-testid={testId}
      className={`${compact ? 'pt-1.5 space-y-1' : 'mt-2 pt-2 border-t border-white/10 space-y-1.5'}`}
    >
      <div className="text-[9px] font-bold uppercase tracking-wider text-[#b8a990]">
        Cephedeki Birlik Tasarımları
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        {list.map((entry) => {
          const roleColor =
            entry.role.tone === 'emerald'
              ? 'text-emerald-300'
              : entry.role.tone === 'rose'
              ? 'text-rose-300'
              : entry.role.tone === 'sky'
              ? 'text-sky-300'
              : 'text-[#e8c67a]';

          return (
            <div
              key={`${entry.category}_${entry.templateId}`}
              data-testid={`showcase-unit-${entry.category}`}
              className="flex items-center gap-2 rounded-lg bg-black/35 border border-[#caa15a]/25 px-2 py-1.5 min-w-0"
            >
              <UnitVisualPaintingThumb
                visualId={entry.iconKey}
                category={entry.category}
                gameMode={gameMode}
                alt={entry.name}
                className={compact ? 'w-9 h-9 rounded-lg' : 'w-10 h-10 rounded-lg'}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span
                    className="text-[11px] font-display font-bold text-[#faf3e3] truncate"
                    title={entry.name}
                  >
                    {entry.name}
                  </span>
                  <span className="font-mono-num text-[10.5px] font-extrabold text-[#e0b86e] shrink-0">
                    {formatTroopsShort(entry.troops)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 text-[9.5px] leading-tight mt-0.5">
                  <span className={`font-semibold truncate ${roleColor}`}>
                    {entry.role.labelTr}
                  </span>
                  <span className="font-mono-num text-[#c5b79e] shrink-0">
                    S:{Math.round(entry.attack)} · Sv:{Math.round(entry.defense)}
                    {entry.armor > 0 ? ` · Z:${Math.round(entry.armor)}` : ''} · H:{entry.speed.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
