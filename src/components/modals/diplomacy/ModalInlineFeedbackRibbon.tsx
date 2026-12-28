import React from 'react';
import { Bell, X } from 'lucide-react';

interface ModalInlineFeedbackRibbonProps {
  message?: string | null;
  onDismiss?: () => void;
  testId: string;
  compact?: boolean;
}

export const ModalInlineFeedbackRibbon: React.FC<ModalInlineFeedbackRibbonProps> = ({
  message,
  onDismiss,
  testId,
  compact = false,
}) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className={
        compact
          ? 'px-2.5 py-1.5 bg-[#231b12] border-b border-[#e0b86e]/45 flex items-center justify-between gap-1.5 text-[10.5px] text-[#faf1de] shrink-0'
          : 'px-3.5 sm:px-5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-[#231b12] border-b border-[#e0b86e]/45 flex items-center justify-between gap-2 text-xs text-[#faf1de] shrink-0'
      }
    >
      <div className={compact ? 'flex items-center gap-1.5 min-w-0' : 'flex items-center gap-2 min-w-0'}>
        <Bell className={compact ? 'w-3 h-3 text-[#e0b86e] shrink-0' : 'w-3.5 h-3.5 text-[#e0b86e] shrink-0'} />
        <span className="leading-snug break-words">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={() => onDismiss()}
          aria-label="Bildirimi kapat"
          className={
            compact
              ? 'w-6 h-6 rounded text-[#cfc3ae] hover:text-white hover:bg-black/40 flex items-center justify-center shrink-0 cursor-pointer'
              : 'w-7 h-7 rounded-lg text-[#cfc3ae] hover:text-white hover:bg-black/40 flex items-center justify-center shrink-0 cursor-pointer'
          }
        >
          <X className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        </button>
      )}
    </div>
  );
};
