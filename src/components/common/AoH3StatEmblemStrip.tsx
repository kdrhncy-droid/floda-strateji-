import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import type { AoH3PaintedEmblemId } from './AoH3PaintedEmblem';
import { CrispHudBadge, mapEmblemIdToCrispBadgeId } from './CrispHudBadge';
import { sound } from '../../utils/soundEngine';

export interface AoH3StatEmblemItem {
  key: string;
  emblemId: AoH3PaintedEmblemId;
  /** Compact quantity shown directly underneath the icon (e.g. "56", "42/85", "18") */
  shortValue: string;
  /** Optional crisp 1-word caption shown on the tile (defaults to concise short label) */
  shortLabel?: string;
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
  testId?: string;
  /** Collapses long stat grids (>5 items) to a 1-row summary on short landscape phones (`<=540px` height). */
  collapsibleOnShortLandscape?: boolean;
}

function deriveShortTileLabel(item: AoH3StatEmblemItem): string {
  if (item.shortLabel) return item.shortLabel;
  switch (item.key) {
    case 'provinces':
      return 'Eyalet';
    case 'army':
      return 'Alay';
    case 'economy':
      return 'Ekonomi';
    case 'tech':
      return 'Bilim';
    case 'legacy':
      return 'Miras';
    case 'treasury':
      return 'Hazine';
    case 'population':
      return 'Nüfus';
    case 'stability':
      return 'İstikrar';
    case 'ae':
      return 'AE';
    case 'rank':
      return 'Sıra';
    case 'diplomacy':
      return 'DP';
    case 'manpower':
      return 'İG';
    case 'supply':
      return 'İkmal';
    case 'prestige':
      return 'Prestij';
    case 'inflation':
      return 'Enflasyon';
    case 'war_exhaustion':
      return 'Yorgunluk';
    case 'tech_points':
      return 'Tek. Puan';
    case 'focuses':
      return 'Odak';
    case 'manpower_pool':
      return 'İnsan G.';
    case 'construction_sites':
      return 'İnşaat';
    default: {
      const firstWord = item.label.trim().split(/\s+/)[0] || item.label;
      return firstWord.length > 10 ? `${firstWord.slice(0, 9)}.` : firstWord;
    }
  }
}

/**
 * Clean, airy visual telemetry strip:
 * Displays crisp color-coded icon medallions (`CrispHudBadge`), bold numeric values,
 * and concise 1-word captions so players read every stat at a glance without guessing.
 * Tapping any tile reveals its full breakdown and quick action right below.
 */
export const AoH3StatEmblemStrip: React.FC<AoH3StatEmblemStripProps> = ({
  items,
  testId = 'aoh3-stat-emblem-strip',
  collapsibleOnShortLandscape = false,
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() => {
    if (!collapsibleOnShortLandscape || typeof window === 'undefined') return false;
    return window.innerHeight <= 540 && window.innerWidth > window.innerHeight;
  });
  const [expandedAll, setExpandedAll] = useState(false);

  useEffect(() => {
    if (!collapsibleOnShortLandscape || typeof window === 'undefined') return;
    const sync = () => {
      setIsShortLandscape(
        window.innerHeight <= 540 && window.innerWidth > window.innerHeight
      );
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [collapsibleOnShortLandscape]);

  const shouldCollapse =
    collapsibleOnShortLandscape && isShortLandscape && items.length > 5 && !expandedAll;
  const visibleItems = shouldCollapse ? items.slice(0, 5) : items;
  const activeItem = items.find((it) => it.key === selectedKey) || null;

  return (
    <div data-testid={testId} data-badge-layout="individual-tiles" className="space-y-1.5">
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 sm:gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-5 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1">
        {visibleItems.map((item) => {
          const isSelected = selectedKey === item.key;
          const badgeId =
            item.key === 'ae' ? 'ae' : mapEmblemIdToCrispBadgeId(item.emblemId);
          const tileCaption = deriveShortTileLabel(item);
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
              className={`min-h-[60px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[44px] py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-1 rounded-xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-lg border flex flex-col items-center justify-center gap-1 [@media(max-height:540px)_and_(orientation:landscape)]:gap-0.5 transition-all cursor-pointer select-none touch-manipulation ${
                isSelected
                  ? 'bg-[#261e14] border-[#e0b86e] shadow-[0_0_12px_rgba(224,184,110,0.22)]'
                  : 'bg-[#15110c] hover:bg-[#1e1812] border-[#c89d54]/30 hover:border-[#c89d54]/60'
              }`}
            >
              <CrispHudBadge id={badgeId} size="sm" active={isSelected} />
              <span
                data-testid={item.valueTestId}
                className={`font-mono-num tabular-nums text-[11px] sm:text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[10px] font-extrabold leading-none tracking-tight truncate max-w-full ${
                  item.valueColorClass || 'text-[#fbf4e4]'
                }`}
              >
                {item.shortValue}
              </span>
              <span className="text-[9px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[8.5px] font-semibold text-[#b8a990] leading-none truncate max-w-full">
                {tileCaption}
              </span>
            </button>
          );
        })}
      </div>

      {collapsibleOnShortLandscape && isShortLandscape && items.length > 5 && (
        <button
          type="button"
          data-testid="stat-emblem-expand-toggle"
          aria-expanded={expandedAll}
          onClick={() => {
            sound.playClick();
            setExpandedAll((prev) => !prev);
          }}
          className="w-full min-h-[30px] px-2 py-1 rounded-lg bg-[#17120c] hover:bg-[#221a11] border border-[#c89d54]/30 text-[10px] font-bold text-[#e0b86e] flex items-center justify-center gap-1 cursor-pointer"
        >
          <span>
            {expandedAll
              ? 'Özete Daralt'
              : `Tüm İstatistikleri Göster (+${items.length - 5})`}
          </span>
          {expandedAll ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
          )}
        </button>
      )}

      {/* Tap-to-Reveal Name & Meaning Plaque */}
      {activeItem && (
        <div
          data-testid="aoh3-stat-emblem-tooltip"
          className="px-3 py-2 rounded-xl bg-[#1d160f] border border-[#e0b86e]/55 flex items-center justify-between gap-2.5 animate-in fade-in duration-150"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CrispHudBadge
              id={
                activeItem.key === 'ae'
                  ? 'ae'
                  : mapEmblemIdToCrispBadgeId(activeItem.emblemId)
              }
              size="sm"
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
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#2a2015] hover:bg-[#35291b] border border-[#e0b86e]/50 text-[10.5px] font-bold text-[#fbf4e4] inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
