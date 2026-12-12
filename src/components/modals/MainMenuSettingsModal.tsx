import React from 'react';
import { Sliders, X } from 'lucide-react';
import { GameSettings } from '../../engine/gameSettings';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { useTranslation } from '../../i18n/useTranslation';
import { sound } from '../../utils/soundEngine';
import { CategorizedSettingsPanel } from './CategorizedSettingsPanel';

interface MainMenuSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
}

export const MainMenuSettingsModal: React.FC<MainMenuSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
}) => {
  const { t } = useTranslation(settings.language);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-2.5 sm:p-5 [@media(max-height:540px)_and_(orientation:landscape)]:p-1.5 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sound.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="main-settings-title"
        tabIndex={-1}
        data-testid="main-settings-modal"
        className="w-full max-w-3xl [@media(max-height:540px)_and_(orientation:landscape)]:max-w-4xl h-[min(86dvh,680px)] [@media(max-height:540px)_and_(orientation:landscape)]:h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-2xl bg-[#191612] border border-[#c89d54]/45 shadow-2xl overflow-hidden text-[#f0e6d2]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-[#13110e] border-b border-[#c89d54]/30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sliders className="w-4 h-4 sm:w-5 sm:h-5 text-[#c89d54] shrink-0" />
            <div className="min-w-0">
              <h2
                id="main-settings-title"
                className="font-display text-base sm:text-lg [@media(max-height:540px)_and_(orientation:landscape)]:text-sm font-bold text-[#f0e6d2] truncate"
              >
                {t('settings.title')}
              </h2>
              <p className="text-[11px] text-[#b2a58f] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                {t('settings.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label={t('settings.closeAria')}
            className="min-w-[40px] min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[34px] rounded-xl bg-[#231f1a] hover:bg-[#2d2720] border border-[#c89d54]/35 text-[#e6dac4] hover:text-[#f0e6d2] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* 2-Column Categorized Settings Body */}
        <div className="flex-1 min-h-0 overflow-hidden p-3 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-2.5">
          <CategorizedSettingsPanel
            settings={settings}
            onUpdateSettings={onUpdateSettings}
          />
        </div>

        {/* Footer (hidden on short phone landscape where header close button saves 48px) */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#13110e] border-t border-[#c89d54]/25 flex justify-end shrink-0 [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[38px] px-5 py-1.5 rounded-xl bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d] text-xs font-bold cursor-pointer transition-colors"
          >
            {t('common.done')}
          </button>
        </div>
      </div>
    </div>
  );
};
