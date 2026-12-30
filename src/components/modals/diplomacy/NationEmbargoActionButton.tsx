import React from 'react';
import { DiplomaticRelation } from '../../../types/game';
import { DiplomaticActionType } from '../../drawers/drawerTypes';
import { CrispHudBadge } from '../../common/CrispHudBadge';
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
    ? 'bg-rose-900/65 hover:bg-rose-800/75 border-rose-400/75 text-rose-100 shadow-sm'
    : view.isRankEligible
    ? 'bg-[#1a1213] hover:bg-rose-950/60 border-rose-500/35 text-rose-200'
    : 'bg-[#181311] hover:bg-[#231a17] border-rose-500/20 text-rose-200/75';

  return (
    <button
      type="button"
      data-testid="modal-embargo-btn"
      aria-pressed={view.isOutgoingEmbargoActive}
      onClick={() => onDiplomaticAction(targetNationId, 'EMBARGO')}
      title={view.tooltip}
      className={`min-h-[60px] px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-1 text-center cursor-pointer transition-colors ${buttonClasses}`}
    >
      <CrispHudBadge
        id="embargo"
        size="sm"
        active={view.isOutgoingEmbargoActive}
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
