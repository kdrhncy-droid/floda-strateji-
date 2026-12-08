import { DiplomaticRelation } from '../../../types/game';
import { isNationEmbargoing } from '../../../engine/core/diplomacyHelpers';
import { DIPLOMACY_POINT_COSTS } from '../../../engine/actions/diplomacyActionHelpers';
import { TOP_EMBARGO_RANK_LIMIT } from '../../../engine/economy/liveCommodityMarketEngine';

export interface EmbargoActionViewState {
  isOutgoingEmbargoActive: boolean;
  isIncomingEmbargoActive: boolean;
  isRankEligible: boolean;
  dpCost: number;
  label: string;
  subLabel: string;
  tooltip: string;
}

export function deriveEmbargoActionState(params: {
  playerRel: DiplomaticRelation | null;
  playerNationId: string;
  targetNationId: string;
  playerWorldRank?: number;
}): EmbargoActionViewState {
  const { playerRel, playerNationId, targetNationId, playerWorldRank } = params;
  const dpCost = DIPLOMACY_POINT_COSTS.EMBARGO ?? 15;
  const isOutgoingEmbargoActive = Boolean(
    playerRel && isNationEmbargoing(playerRel, playerNationId)
  );
  const isIncomingEmbargoActive = Boolean(
    playerRel && isNationEmbargoing(playerRel, targetNationId)
  );
  const isRankEligible =
    typeof playerWorldRank === 'number' && playerWorldRank > 0
      ? playerWorldRank <= TOP_EMBARGO_RANK_LIMIT
      : true;

  if (isOutgoingEmbargoActive) {
    return {
      isOutgoingEmbargoActive: true,
      isIncomingEmbargoActive,
      isRankEligible,
      dpCost: 0,
      label: 'Ambargo Kaldır',
      subLabel: 'Aktif · 0 DP',
      tooltip: isIncomingEmbargoActive
        ? 'Karşılıklı ambargo aktif · Kendi ambargonuzu kaldırmak için tıklayın (0 DP · +10 İlişki)'
        : 'Aktif ticaret ambargosunu kaldır (0 DP · +10 İlişki)',
    };
  }

  if (!isRankEligible && typeof playerWorldRank === 'number') {
    return {
      isOutgoingEmbargoActive: false,
      isIncomingEmbargoActive,
      isRankEligible: false,
      dpCost,
      label: 'Ambargo Uygula',
      subLabel: `İlk ${TOP_EMBARGO_RANK_LIMIT} (#${playerWorldRank})`,
      tooltip: `Ambargo yalnızca Küresel Güç Sıralamasında İlk ${TOP_EMBARGO_RANK_LIMIT} içinde yer alan devletler tarafından uygulanabilir (Sıranız: #${playerWorldRank})`,
    };
  }

  return {
    isOutgoingEmbargoActive: false,
    isIncomingEmbargoActive,
    isRankEligible: true,
    dpCost,
    label: 'Ambargo Uygula',
    subLabel: `${dpCost} DP · -20`,
    tooltip: isIncomingEmbargoActive
      ? `${dpCost} DP · Bu devlet size ambargo uyguluyor! Karşı ticaret ambargosu uygula (-20 İlişki · karaborsa darbesi)`
      : `${dpCost} DP · Ticaret ambargosu uygula (-20 İlişki · ticaret paktını bozar · karaborsa ithalat darbesi)`,
  };
}
