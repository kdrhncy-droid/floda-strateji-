import React from 'react';
import { Ban } from 'lucide-react';
import { DiplomaticRelation } from '../../../types/game';
import { DiplomaticActionType } from '../../drawers/drawerTypes';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { deriveEmbargoActionState } from './embargoActionHelpers';

export interface NationEmbargoActionButtonProps {
  targetNationId: string;
  playerNationId: string;
  playerRel: DiplomaticRelation | null;
  playerWorldRank?: number;
  onDiplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
}

export const NationEmbargoActionButton: React.FC<NationEmbargoActionButtonProps> = ({
  targetNationId,
  playerNationId,
  playerRel,
  playerWorldRank,
  onDiplomaticAction,
}) => {
  const view = deriveEmbargoActionState({
    playerRel,
    playerNationId,
    targetNationId,
    playerWorldRank,
  });

  const buttonClasses = view.isOutgoingEmbargoActive
    ? 'bg-rose-900/70 hover:bg-rose-800/80 border-rose-400/75 text-rose-100 shadow-sm'
    : view.isRankEligible
    ? 'bg-rose-950/45 hover:bg-rose-900/55 border-rose-500/40 text-rose-200'
    : 'bg-[#1b1412] hover:bg-[#261b18] border-rose-500/25 text-rose-200/80';

  return (
    <button
      type="button"
      data-testid="modal-embargo-btn"
      aria-pressed={view.isOutgoingEmbargoActive}
      onClick={() => onDiplomaticAction(targetNationId, 'EMBARGO')}
      title={view.tooltip}
      className={`min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 text-center cursor-pointer transition-colors ${buttonClasses}`}
    >
      <AoH3PaintedEmblem
        id="embargo"
        size="sm"
        fallback={<Ban className="w-4 h-4 shrink-0 text-rose-300" />}
      />
      <span className="leading-tight truncate max-w-full inline-flex items-center gap-0.5">
        <span>{view.label}</span>
        {view.isOutgoingEmbargoActive && (
          <AoH3GlyphSvg name="check" className="w-3 h-3 shrink-0" />
        )}
      </span>
      <span
        className={`text-[9px] font-mono-num truncate max-w-full ${
          view.isOutgoingEmbargoActive
            ? 'text-rose-200'
            : view.isRankEligible
            ? 'text-rose-300'
            : 'text-[#b29988]'
        }`}
      >
        {view.subLabel}
      </span>
    </button>
  );
};
