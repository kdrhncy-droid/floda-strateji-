import React, { useEffect } from 'react';
import type { BlockadeDamageNotice as BlockadeDamageNoticeData } from '../../types/game';

interface BlockadeDamageNoticeProps {
  notice: BlockadeDamageNoticeData | null;
  onDismiss: () => void;
}

/**
 * Subtle translucent red bottom HUD notice shown briefly (2.6s) after troops
 * suffer heavy naval blockade casualties without blocking any clicks or panels.
 */
export const BlockadeDamageNotice: React.FC<BlockadeDamageNoticeProps> = ({
  notice,
  onDismiss,
}) => {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [notice?.id, onDismiss]);

  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="blockade-damage-notice"
      className="fixed bottom-16 sm:bottom-14 left-1/2 -translate-x-1/2 z-[45] pointer-events-none select-none px-3 py-1 rounded-lg bg-rose-950/35 border border-rose-500/25 text-rose-400/85 text-[11px] sm:text-xs font-semibold tracking-tight text-center max-w-[min(92vw,520px)] shadow-sm"
    >
      {notice.message}
    </div>
  );
};
