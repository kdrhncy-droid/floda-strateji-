import React, { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import type { GameModeId, UnitTemplate } from '../../../types/game';
import { UnitVisualPaintingThumb } from './UnitVisualPaintingThumb';

export interface UnitDeleteConfirmModalProps {
  template: UnitTemplate | null;
  gameMode: GameModeId;
  onCancel: () => void;
  onConfirm: (templateId: string) => void;
}

export const UnitDeleteConfirmModal: React.FC<UnitDeleteConfirmModalProps> = ({
  template,
  gameMode,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!template) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [template, onCancel]);

  if (!template) return null;

  return (
    <div
      data-testid="unit-delete-confirm-backdrop"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="unit-delete-confirm-title"
        aria-describedby="unit-delete-confirm-desc"
        data-testid="unit-delete-confirm-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] rounded-2xl border border-rose-400/45 bg-[#17120e] shadow-[0_24px_64px_rgba(0,0,0,0.85)] p-4 text-[#f3ead7] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UnitVisualPaintingThumb
              visualId={template.iconKey}
              category={template.category}
              gameMode={gameMode}
              alt={template.name}
              className="w-14 h-14 rounded-xl"
            />
            <div className="min-w-0">
              <h3
                id="unit-delete-confirm-title"
                className="font-display text-sm sm:text-base font-bold text-[#faf2e0] leading-snug"
              >
                Bu birim tasarımını silmek istediğinize emin misiniz?
              </h3>
              <p
                className="text-xs font-semibold text-[#e0b86e] truncate mt-0.5"
                title={template.name}
              >
                {template.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Silme penceresini kapat"
            className="min-w-[44px] min-h-[44px] -mt-1 -mr-1 rounded-xl border border-[#caa15a]/25 bg-[#221a12] hover:bg-[#2d2318] flex items-center justify-center text-[#d6c5a5] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p
          id="unit-delete-confirm-desc"
          className="text-xs text-[#cbbda4] leading-relaxed"
        >
          Bu tasarım yalnızca yeni asker ve birlik toplama listelerinden kaldırılır. Haritada halihazırda görev yapan birlikleriniz ve eğitim kuyrukları etkilenmez.
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            data-testid="unit-delete-cancel-btn"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#caa15a]/35 bg-[#221a12] hover:bg-[#2e2419] text-sm font-bold text-[#f3ead7] transition-colors cursor-pointer"
          >
            İptal
          </button>
          <button
            type="button"
            data-testid="unit-delete-confirm-btn"
            onClick={() => onConfirm(template.id)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-400/70 bg-rose-700 hover:bg-rose-600 text-sm font-bold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sil</span>
          </button>
        </div>
      </div>
    </div>
  );
};
