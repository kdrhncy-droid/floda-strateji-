import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Radio } from 'lucide-react';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import {
  buildCompactLiveTickerItems,
  type LiveTickerTone,
} from '../../engine/liveEventTicker';
import { sound } from '../../utils/soundEngine';

interface CompactLiveEventTickerProps {
  newsEvents: WorldNewsEvent[];
  battles: ActiveBattle[];
  navalBattles: ActiveNavalBattle[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  onFocusProvince?: (territoryId: string, coords?: [number, number]) => void;
  onOpenNewsFeed: () => void;
}

const TONE_BADGE_CLASS: Record<LiveTickerTone, string> = {
  WAR: 'text-rose-300 border-rose-500/45 bg-rose-950/75',
  NAVY: 'text-sky-300 border-sky-400/45 bg-sky-950/75',
  CANAL: 'text-cyan-200 border-cyan-400/45 bg-cyan-950/75',
  REFUGEE: 'text-amber-200 border-amber-400/45 bg-amber-950/75',
  PEACE: 'text-emerald-300 border-emerald-400/45 bg-emerald-950/75',
  ECONOMY: 'text-[#e8c67a] border-[#caa15a]/45 bg-[#241c13]/90',
};

/**
 * Compact 3-line Live Campaign Event Ticker docked cleanly above AoH3Minimap.
 * Non-blocking, collapsible, and tap-to-focus on active battles or news items.
 */
export const CompactLiveEventTicker: React.FC<CompactLiveEventTickerProps> = ({
  newsEvents,
  battles,
  navalBattles,
  territories,
  nations,
  playerNationId,
  tick,
  gameMode,
  onFocusProvince,
  onOpenNewsFeed,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const items = useMemo(
    () =>
      buildCompactLiveTickerItems({
        newsEvents,
        battles,
        navalBattles,
        territories,
        nations,
        playerNationId,
        tick,
        gameMode,
        maxItems: 3,
      }),
    [newsEvents, battles, navalBattles, territories, nations, playerNationId, tick, gameMode]
  );

  if (items.length === 0) return null;

  return (
    <div
      data-testid="compact-live-event-ticker"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="pointer-events-auto w-[176px] sm:w-[228px] rounded-lg border border-[#caa15a]/45 bg-[#120e0a]/92 backdrop-blur-sm shadow-lg overflow-hidden"
    >
      <div className="flex items-center justify-between gap-1 px-2 py-1 border-b border-[#caa15a]/20 bg-[#1a140d]/95">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onOpenNewsFeed();
          }}
          className="inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#e0b86e] hover:text-[#faf1de] cursor-pointer truncate"
        >
          <Radio className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
          <span className="truncate">Canlı Akış</span>
        </button>
        <button
          type="button"
          data-testid="live-ticker-collapse-btn"
          aria-label={collapsed ? 'Canlı akışı aç' : 'Canlı akışı daralt'}
          onClick={() => {
            sound.playClick();
            setCollapsed((prev) => !prev);
          }}
          className="w-5 h-5 rounded hover:bg-white/10 text-[#c5b79e] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {collapsed ? (
            <ChevronUp className="w-3 h-3" />
          ) : (
            <ChevronDown className="w-3 h-3" />
          )}
        </button>
      </div>

      {!collapsed && (
        <ul className="divide-y divide-white/6">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid="live-ticker-item"
                onClick={() => {
                  sound.playClick();
                  if (item.focusTerritoryId && onFocusProvince) {
                    onFocusProvince(item.focusTerritoryId, item.focusCoords);
                  } else {
                    onOpenNewsFeed();
                  }
                }}
                className="w-full px-1.5 py-1 text-left flex items-center gap-1.5 hover:bg-[#231b12]/80 transition-colors cursor-pointer"
                title={`${item.headline} (${item.dateStr})`}
              >
                <span
                  className={`px-1 py-0.2 rounded border text-[8px] font-extrabold tracking-tight shrink-0 ${TONE_BADGE_CLASS[item.tone]}`}
                >
                  {item.badge}
                </span>
                <span className="text-[10px] font-semibold text-[#f3ead7] truncate flex-1 leading-tight">
                  {item.headline}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
