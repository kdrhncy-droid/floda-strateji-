import React, { useMemo, useState } from 'react';
import { Crown, Sparkles, X, ChevronRight } from 'lucide-react';
import { Nation } from '../../types/game';
import {
  CIVILIZATION_LEGACY_MAX_TIER,
  getAffordableCivilizationLegacies,
} from '../../engine/civilizationLegacyEngine';

interface CivilizationLegacyReadyBannerProps {
  playerNation: Nation | undefined;
  hidden?: boolean;
  onOpenLegacyModal: () => void;
}

export const CivilizationLegacyReadyBanner: React.FC<CivilizationLegacyReadyBannerProps> = ({
  playerNation,
  hidden = false,
  onOpenLegacyModal,
}) => {
  const affordableLegacies = useMemo(
    () => getAffordableCivilizationLegacies(playerNation),
    [playerNation]
  );

  const unlockedSignature = useMemo(() => {
    const map = playerNation?.civilizationLegacies ?? {};
    return Object.entries(map)
      .map(([k, v]) => `${k}:${v}`)
      .sort()
      .join('|');
  }, [playerNation?.civilizationLegacies]);

  const currentAlertSignature = `${unlockedSignature}#${affordableLegacies.length}`;
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);

  if (hidden || !playerNation || affordableLegacies.length === 0) {
    return null;
  }

  if (dismissedSignature === currentAlertSignature) {
    return null;
  }

  const topItem = affordableLegacies[0];
  const currentPoints = Math.floor(playerNation.legacyPoints ?? 0);

  return (
    <div
      data-testid="civilization-legacy-ready-banner"
      className="fixed bottom-24 right-4 z-[82] max-w-sm pointer-events-auto animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="rounded-xl border border-[#d4af37]/55 bg-[#120e0a]/95 backdrop-blur-md shadow-[0_14px_34px_rgba(0,0,0,0.82)] px-3.5 py-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/45 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-[#f3d47c]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#f3d47c]">
                  Medeniyet Mirası Açılabilir
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#d4af37]/20 border border-[#d4af37]/40 text-[9px] font-mono font-bold text-[#fde68a]">
                  {affordableLegacies.length} Hazır
                </span>
              </div>
              <div className="text-xs font-bold text-[#f4ece1] truncate mt-0.5">
                {topItem.name} (Kademe {topItem.nextTier}/{CIVILIZATION_LEGACY_MAX_TIER})
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="dismiss-legacy-ready-banner-btn"
            onClick={() => setDismissedSignature(currentAlertSignature)}
            className="p-1 rounded-md text-[#a39481] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title="Bildirimi Gizle"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-[11px] text-[#cbbba4] mt-1.5 leading-snug line-clamp-2">
          {topItem.summary}
        </p>

        <div className="mt-2.5 pt-2 border-t border-[#d4af37]/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10px] font-mono text-[#e2c275]">
            <Sparkles className="w-3 h-3 text-[#f3d47c]" />
            <span>
              Miras: <strong className="text-white">{currentPoints}</strong> / {topItem.cost}
            </span>
          </div>

          <button
            type="button"
            data-testid="open-legacy-from-banner-btn"
            onClick={onOpenLegacyModal}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#8c6518] to-[#b88924] hover:from-[#a87b1e] hover:to-[#cfa030] border border-[#f3d47c]/50 text-[10px] font-black uppercase tracking-wider text-white shadow transition-all"
          >
            <span>Mirasları Aç</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
