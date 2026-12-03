import React, { useMemo, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { GameModeId, Nation } from '../../types/game';
import { ADVISOR_SLOTS, getAdvisorSlotTitle } from '../../engine/courtAdvisorsEngine';
import { sound } from '../../utils/soundEngine';

interface MissingAdvisorsHudAlertProps {
  playerNation: Nation | undefined;
  gameMode: GameModeId;
  hidden?: boolean;
  onOpenCouncilAdvisors: () => void;
}

export const MissingAdvisorsHudAlert: React.FC<MissingAdvisorsHudAlertProps> = ({
  playerNation,
  gameMode,
  hidden = false,
  onOpenCouncilAdvisors,
}) => {
  const missingSlots = useMemo(() => {
    if (!playerNation) return [];
    const map = playerNation.advisors ?? {};
    return ADVISOR_SLOTS.filter((slot) => !map[slot]);
  }, [playerNation]);

  const signature = useMemo(() => {
    const filled = ADVISOR_SLOTS.map(
      (slot) => `${slot}:${playerNation?.advisors?.[slot]?.id ?? 'EMPTY'}`
    ).join('|');
    return filled;
  }, [playerNation?.advisors]);

  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);

  if (hidden || !playerNation || missingSlots.length === 0) {
    return null;
  }

  if (dismissedSignature === signature) {
    return null;
  }

  const firstMissingTitle = getAdvisorSlotTitle(missingSlots[0], gameMode);

  return (
    <div
      data-testid="missing-advisors-hud-alert"
      className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-[#17120c]/94 border border-[#e0b86e]/55 shadow-[0_8px_22px_rgba(0,0,0,0.72)] px-2.5 py-1.5 max-w-[310px]"
    >
      <button
        type="button"
        data-testid="missing-advisors-open-btn"
        onClick={() => {
          sound.playClick();
          onOpenCouncilAdvisors();
        }}
        title={`Boş Divan Koltuğu: ${firstMissingTitle}. Danışman atamak için dokunun.`}
        className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
      >
        <span className="w-6 h-6 rounded-lg bg-[#c89d54]/20 border border-[#e0b86e]/60 flex items-center justify-center shrink-0 group-hover:bg-[#c89d54]/35 transition-colors">
          <UserPlus className="w-3.5 h-3.5 text-[#f5d68a]" />
        </span>
        <span className="min-w-0">
          <span className="block text-[11px] font-bold text-[#f5e7cb] leading-tight truncate">
            Danışman Eksik ({missingSlots.length}/4 Boş)
          </span>
          <span className="block text-[10px] text-[#c7b38e] leading-tight truncate">
            {firstMissingTitle} · Atamak için dokun
          </span>
        </span>
      </button>

      <button
        type="button"
        data-testid="missing-advisors-dismiss-btn"
        onClick={() => {
          sound.playClick();
          setDismissedSignature(signature);
        }}
        aria-label="Danışman uyarısını gizle"
        className="w-5 h-5 rounded-md hover:bg-[#2b2218] text-[#9e8f76] hover:text-[#f2e6cf] flex items-center justify-center shrink-0 cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};
