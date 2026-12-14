import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from './AoH3PaintedEmblem';
import { sound } from '../../utils/soundEngine';

export interface AoH3StatEmblemItem {
  key: string;
  emblemId: AoH3PaintedEmblemId;
  /** Compact quantity shown directly underneath the painted visual icon (e.g. "56", "42/85", "18") */
  shortValue: string;
  /** Value text color override */
  valueColorClass?: string;
  /** Full name revealed when the player taps/clicks this visual icon */
  label: string;
  /** Detailed explanation revealed on tap/click */
  detail: string;
  /** Optional quick action button inside the revealed info plaque */
  actionLabel?: string;
  onAction?: () => void;
  /** Optional data-testid for E2E contract compatibility */
  testId?: string;
  valueTestId?: string;
  /** Optional pointer handlers (e.g. long-press economy popover) */
  pointerHandlers?: {
    onPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
    onPointerUp?: React.PointerEventHandler<HTMLButtonElement>;
    onPointerLeave?: React.PointerEventHandler<HTMLButtonElement>;
    onPointerCancel?: React.PointerEventHandler<HTMLButtonElement>;
    consumeLongPressFlag?: () => boolean;
  };
}

interface AoH3StatEmblemStripProps {
  items: readonly AoH3StatEmblemItem[];
  /** Number of columns on mobile / compact drawers vs wider modals */
  compact?: boolean;
  /** Removes plaque-like backgrounds for dense AoH3 council telemetry rows. */
  flat?: boolean;
  testId?: string;
}

/**
 * Pure visual emblem telemetry strip:
 * Displays ONLY custom oil-painted visual icons (`AoH3PaintedEmblem`) with their numeric quantity
 * directly underneath (`56`, `42/85`, `18`, etc.) — zero text clutter!
 * Tapping/clicking any icon reveals its full name and breakdown right below the strip.
 */
export const AoH3StatEmblemStrip: React.FC<AoH3StatEmblemStripProps> = ({
  items,
  compact = false,
  flat = false,
  testId = 'aoh3-stat-emblem-strip',
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const activeItem = items.find((it) => it.key === selectedKey) || null;

  return (
    <div
      data-testid={testId}
      data-badge-layout={flat ? 'connected-strip' : 'individual-tiles'}
      className={flat ? 'space-y-1.5 rounded-lg border border-[#c89d54]/25 bg-[#0d0b08]/90 p-0.5' : 'space-y-1.5'}
    >
      <div
        className={
          flat
            ? 'grid grid-cols-6 gap-px overflow-hidden rounded-md'
            : compact
            ? 'grid grid-cols-6 gap-1'
            : 'grid grid-cols-5 sm:grid-cols-5 gap-1.5'
        }
      >
        {items.map((item) => {
          const isSelected = selectedKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              data-testid={item.testId || `emblem-stat-${item.key}`}
              aria-label={`${item.label}: ${item.shortValue}`}
              aria-pressed={isSelected}
              title={`${item.label}: ${item.detail}`}
              onPointerDown={item.pointerHandlers?.onPointerDown}
              onPointerUp={item.pointerHandlers?.onPointerUp}
              onPointerLeave={item.pointerHandlers?.onPointerLeave}
              onPointerCancel={item.pointerHandlers?.onPointerCancel}
              onClick={() => {
                if (item.pointerHandlers?.consumeLongPressFlag?.()) return;
                sound.playClick();
                setSelectedKey((prev) => (prev === item.key ? null : item.key));
              }}
              className={`${flat ? 'min-h-[40px] py-0.5 px-0.5 rounded-sm border border-transparent' : 'min-h-[52px] py-1.5 px-1 rounded-xl border'} flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer select-none touch-manipulation ${
                flat
                  ? isSelected
                    ? 'bg-[#281f14]/85 !border-[#e0b86e]/70'
                    : 'hover:bg-[#1f1912]/75 hover:border-[#c89d54]/45'
                  : isSelected
                  ? 'bg-[#281f14] border-[#e0b86e] shadow-[0_0_12px_rgba(224,184,110,0.25)]'
                  : 'bg-[#15110c] hover:bg-[#1f1912] border-[#c89d54]/30 hover:border-[#c89d54]/60'
              }`}
            >
              <AoH3PaintedEmblem
                id={item.emblemId}
                size={flat ? '2xs' : compact ? 'xs' : 'sm'}
                className="rounded-md shadow-sm"
              />
              <span
                data-testid={item.valueTestId}
                className={`font-mono-num tabular-nums ${flat ? 'text-[9px]' : 'text-[10.5px] sm:text-[11px]'} font-extrabold leading-none tracking-tight truncate max-w-full ${
                  item.valueColorClass || 'text-[#fbf4e4]'
                }`}
              >
                {item.shortValue}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tap-to-Reveal Name & Meaning Plaque */}
      {activeItem && (
        <div
          data-testid="aoh3-stat-emblem-tooltip"
          className="px-2.5 py-1.5 rounded-xl bg-[#1d160f] border border-[#e0b86e]/55 flex items-center justify-between gap-2 animate-in fade-in duration-150"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AoH3PaintedEmblem
              id={activeItem.emblemId}
              size="xs"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-display font-bold text-[#e0b86e] truncate">
                {activeItem.label}
              </div>
              <div className="text-[10.5px] font-mono-num text-[#f3ead7] truncate">
                {activeItem.detail}
              </div>
            </div>
          </div>

          {activeItem.onAction && activeItem.actionLabel && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                activeItem.onAction?.();
              }}
              className="min-h-[30px] px-2.5 py-0.5 rounded-lg bg-[#2a2015] hover:bg-[#35291b] border border-[#e0b86e]/50 text-[10.5px] font-bold text-[#fbf4e4] inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{activeItem.actionLabel}</span>
              <ChevronRight className="w-3 h-3 text-[#e0b86e]" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
