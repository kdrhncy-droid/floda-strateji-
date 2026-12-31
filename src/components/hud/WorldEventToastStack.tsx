import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Handshake,
  Scale,
  ScrollText,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import { WorldNewsEvent } from '../../types/game';
import {
  isWorldNewsToastRelevant,
  type NotificationRelevanceContext,
} from '../../utils/notificationFilter';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { useGameStore } from '../../store/useGameStore';

interface WorldEventToastStackProps {
  newsEvents: WorldNewsEvent[];
  notificationContext?: NotificationRelevanceContext;
  toastMessage?: string | null;
  isDrawerOpen?: boolean;
  onDismissToast?: () => void;
  onOpenNewsFeed: () => void;
  unreadNewspaperCount?: number;
  latestNewspaperYear?: number;
  onOpenAnnualNewspaper?: () => void;
}

interface ActiveLiveToast {
  event: WorldNewsEvent;
  shownAtMs: number;
}

const AUTO_DISMISS_MS = 3200;

function getEventAccent(type: WorldNewsEvent['type']): {
  border: string;
  badgeBg: string;
  label: string;
  icon: React.ReactNode;
} {
  switch (type) {
    case 'WAR':
      return {
        border: 'border-rose-500/55',
        badgeBg: 'bg-rose-500/20 text-rose-300',
        label: 'Savaş',
        icon: <AoH3PaintedEmblem id="war" size="2xs" fallback={<Swords className="w-3 h-3 text-rose-400 shrink-0" />} />,
      };
    case 'PEACE':
      return {
        border: 'border-emerald-500/50',
        badgeBg: 'bg-emerald-500/20 text-emerald-300',
        label: 'Barış',
        icon: <AoH3PaintedEmblem id="trade" size="2xs" fallback={<Handshake className="w-3 h-3 text-emerald-400 shrink-0" />} />,
      };
    case 'COALITION':
      return {
        border: 'border-[#caa15a]/55',
        badgeBg: 'bg-[#caa15a]/20 text-[#e0b86e]',
        label: 'Diplomasi',
        icon: <AoH3PaintedEmblem id="offensive_pact" size="2xs" fallback={<Scale className="w-3 h-3 text-[#e0b86e] shrink-0" />} />,
      };
    case 'REFORM':
      return {
        border: 'border-amber-500/55',
        badgeBg: 'bg-amber-500/20 text-amber-300',
        label: 'Reform',
        icon: <AoH3PaintedEmblem id="reforms_edict" size="2xs" fallback={<ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />} />,
      };
    default:
      return {
        border: 'border-[#caa15a]/50',
        badgeBg: 'bg-amber-500/20 text-amber-300',
        label: 'Haber',
        icon: <AoH3PaintedEmblem id="notif_scroll" size="2xs" fallback={<ScrollText className="w-3 h-3 text-amber-300 shrink-0" />} />,
      };
  }
}

/**
 * Unified Horizontal Compact Notification Ribbon & Annual Newspaper Badge (Right Side Above Minimap).
 */
export const WorldEventToastStack: React.FC<WorldEventToastStackProps> = ({
  newsEvents,
  notificationContext,
  toastMessage,
  onDismissToast,
  onOpenNewsFeed,
  unreadNewspaperCount = 0,
  latestNewspaperYear,
  onOpenAnnualNewspaper,
}) => {
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const [liveToasts, setLiveToasts] = useState<ActiveLiveToast[]>([]);
  // Action feedback is transient in the game store. Keep a short, session-only
  // copy so a message that disappears or is truncated can still be read.
  const [recentMessages, setRecentMessages] = useState<string[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    if (!toastMessage) return;
    setRecentMessages((previous) =>
      previous[0] === toastMessage ? previous : [toastMessage, ...previous].slice(0, 10)
    );
  }, [toastMessage]);

  useEffect(() => {
    if (!historyOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHistoryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyOpen]);

  // Seed initial events without spamming on campaign load
  useEffect(() => {
    if (!initializedRef.current) {
      newsEvents.forEach((ev) => seenIdsRef.current.add(ev.id));
      initializedRef.current = true;
      return;
    }

    const notifSettings = useGameStore.getState().settings;
    const notifPrefs = {
      war: notifSettings?.notifWarEnabled ?? true,
      diplomacy: notifSettings?.notifDiplomacyEnabled ?? true,
      construction: notifSettings?.notifConstructionEnabled ?? true,
      succession: notifSettings?.notifSuccessionEnabled ?? true,
    };
    const fresh: WorldNewsEvent[] = [];
    for (const ev of newsEvents) {
      if (seenIdsRef.current.has(ev.id)) break;
      seenIdsRef.current.add(ev.id);
      if (isWorldNewsToastRelevant(ev, notificationContext, notifPrefs)) {
        fresh.push(ev);
      }
    }

    if (fresh.length === 0) return;

    const now = Date.now();
    setLiveToasts((prev) => {
      const incoming = fresh
        .slice(0, 1)
        .map((event) => ({ event, shownAtMs: now }));
      return [...incoming, ...prev].slice(0, 1);
    });
  }, [newsEvents, notificationContext]);

  // Auto-dismiss expired notifications using a single exact timer (no 300ms battery-draining polling)
  useEffect(() => {
    if (liveToasts.length === 0) return;

    const dismissExpired = () => {
      if (document.hidden) return;
      const now = Date.now();
      setLiveToasts((prev) =>
        prev.filter((item) => now - item.shownAtMs < AUTO_DISMISS_MS)
      );
    };

    const now = Date.now();
    const nextExpiryMs = liveToasts.reduce(
      (minRemaining, item) =>
        Math.min(minRemaining, Math.max(0, AUTO_DISMISS_MS - (now - item.shownAtMs))),
      AUTO_DISMISS_MS
    );

    const timer = window.setTimeout(dismissExpired, nextExpiryMs + 25);
    const onVisibilityChange = () => {
      if (!document.hidden) dismissExpired();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [liveToasts]);

  // When a direct toastMessage is active, suppress redundant simultaneous liveToast so only ONE compact notification renders on the right
  const visibleNewsToasts = toastMessage ? [] : liveToasts;

  if (!toastMessage && visibleNewsToasts.length === 0 && unreadNewspaperCount <= 0 && recentMessages.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="world-event-toast-stack"
      aria-live="polite"
      className="hud-world-toast-stack relative pointer-events-none flex flex-col items-end gap-1.5 w-[176px] sm:w-[228px]"
    >
      {/* Annual Newspaper Badge Above Minimap (accumulates unread editions, expires after ~2.5 months if unopened) */}
      {unreadNewspaperCount > 0 && onOpenAnnualNewspaper && (
        <button
          type="button"
          data-testid="minimap-newspaper-badge"
          onClick={onOpenAnnualNewspaper}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          aria-label={`Okunmamış Yıllık Gazete (${unreadNewspaperCount} baskı)`}
          title={
            latestNewspaperYear
              ? `${latestNewspaperYear} Yılbaşı Özel Gazetesi (${unreadNewspaperCount} okunmamış baskı)`
              : `Yıllık Gazete (${unreadNewspaperCount} okunmamış baskı)`
          }
          className="pointer-events-auto group relative flex items-center gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 rounded-xl bg-gradient-to-b from-[#231b12]/95 to-[#15100b]/95 border-2 border-[#d4af37]/75 hover:border-[#f0cf7b] px-2.5 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 shadow-[0_10px_28px_rgba(0,0,0,0.85)] transition-all hover:scale-[1.03] active:scale-95 cursor-pointer"
        >
          {/* Tilted miniature parchment newspaper icon */}
          <div className="relative w-8 h-9 [@media(max-height:540px)_and_(orientation:landscape)]:w-6 [@media(max-height:540px)_and_(orientation:landscape)]:h-7 rounded-md bg-gradient-to-br from-[#e7d7b6] via-[#d2be96] to-[#b59d72] border border-[#6e5632] shadow-md -rotate-6 group-hover:rotate-0 transition-transform flex flex-col px-1 py-0.5 shrink-0">
            <div className="text-[6.5px] font-black tracking-tighter text-[#2c2011] border-b border-[#5a4628]/60 leading-none pb-0.5 text-center font-serif">
              NEWS
            </div>
            <div className="mt-0.5 flex gap-0.5 items-start">
              <div className="w-2.5 h-2.5 rounded-[1px] bg-[#6b5230]/75 shrink-0" />
              <div className="flex-1 flex flex-col gap-[1.5px]">
                <div className="h-[1.5px] w-full bg-[#3f2e18]/80 rounded-full" />
                <div className="h-[1.5px] w-4/5 bg-[#3f2e18]/70 rounded-full" />
                <div className="h-[1.5px] w-full bg-[#3f2e18]/65 rounded-full" />
              </div>
            </div>
            <div className="mt-0.5 flex flex-col gap-[1.5px]">
              <div className="h-[1.5px] w-full bg-[#3f2e18]/65 rounded-full" />
              <div className="h-[1.5px] w-3/4 bg-[#3f2e18]/55 rounded-full" />
            </div>
          </div>

          <div className="flex flex-col items-start text-left min-w-0 pr-1">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#e8c674] leading-none">
              {latestNewspaperYear ? `${latestNewspaperYear} BASKISI` : 'YILLIK BASIN'}
            </span>
            <span className="text-[11px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10px] font-bold text-[#faf1de] leading-tight truncate mt-0.5">
              Dünya & Yerel Basın
            </span>
            <span className="text-[8.5px] text-[#bfa982] leading-none mt-0.5 [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
              Okumak için tıkla
            </span>
          </div>

          {/* Unread edition counter badge */}
          <span
            data-testid="minimap-newspaper-unread-count"
            className="min-w-[20px] h-5 [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[17px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[17px] px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-1 rounded-full bg-gradient-to-b from-rose-500 to-rose-700 border border-amber-200/80 text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-black font-mono-num text-white flex items-center justify-center shadow-md shrink-0"
          >
            {unreadNewspaperCount}
          </span>
        </button>
      )}

      {/* Tap the compact preview to read the complete action feedback. */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="hud-toast-banner pointer-events-auto w-full rounded-lg bg-[#14110e]/95 border border-[#caa15a]/65 shadow-xl text-[#f5ecd9] flex items-center backdrop-blur-sm"
        >
          <button
            type="button"
            data-testid="action-toast-open-details"
            aria-label="Bildirimin tamamını oku"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen(true)}
            className="min-w-0 flex-1 flex items-center gap-1.5 px-2 py-1.5 text-left cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="flex-1 min-w-0 text-[10.5px] font-semibold leading-snug line-clamp-2 break-words">
              {toastMessage}
            </span>
            <span className="text-[10px] font-bold text-[#e0b86e] shrink-0">Oku</span>
          </button>
          {onDismissToast && (
            <button
              type="button"
              aria-label="Bildirimi kapat"
              onClick={onDismissToast}
              className="w-8 h-8 rounded text-[#c5b79e] hover:text-white hover:bg-black/50 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {historyOpen && recentMessages.length > 0 && (
        <section
          role="dialog"
          aria-label="Son işlem bildirimleri"
          data-testid="recent-action-messages-panel"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="hud-action-feedback-panel pointer-events-auto fixed z-[60] top-[calc(env(safe-area-inset-top,0px)+6.35rem)] sm:top-[max(3.75rem,env(safe-area-inset-top,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+3.05rem)] right-[max(0.5rem,env(safe-area-inset-right,0px))] w-[min(400px,calc(100vw-1rem))] max-h-[calc(100dvh-10.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-3.75rem-env(safe-area-inset-bottom,0px))] flex flex-col overflow-hidden rounded-xl border border-[#caa15a]/70 bg-[#17120e]/[0.98] shadow-2xl text-[#f5ecd9]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/30 px-3 py-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Son işlem bildirimleri</h2>
              <p className="text-[11px] text-[#c7b89e]">Son 10 mesaj · yalnızca bu oturumda</p>
            </div>
            <button type="button" aria-label="Bildirim geçmişini kapat" onClick={() => setHistoryOpen(false)}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-[#caa15a]/30 shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="flex-1 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] min-h-0 px-3 py-2 space-y-2 text-xs leading-relaxed">
            {recentMessages.map((message, index) => (
              <li key={`${index}:${message}`} className="rounded-lg bg-[#261d14] border border-[#caa15a]/20 px-3 py-2 break-words">
                {message}
              </li>
            ))}
          </ol>
          <div className="flex items-center justify-between gap-2 border-t border-[#caa15a]/25 px-3 py-2 shrink-0">
            <button type="button" onClick={() => { setHistoryOpen(false); onOpenNewsFeed(); }}
              className="min-h-9 rounded-md px-2 text-[11px] font-bold text-[#e0b86e] hover:bg-[#302316]">
              Dünya haberlerini aç
            </button>
            <button type="button" onClick={() => { setRecentMessages([]); setHistoryOpen(false); }}
              className="min-h-9 rounded-md px-2 text-[11px] font-semibold text-[#d4c6b0] hover:bg-[#302316]">
              Listeyi temizle
            </button>
          </div>
        </section>
      )}

      {/* Compact AoH3 Horizontal World Event Ribbon */}
      {visibleNewsToasts.map(({ event }) => {
        const accent = getEventAccent(event.type);
        return (
          <div
            key={event.id}
            data-full-text={`${event.title} — ${event.description} (${event.dateStr})`}
            className={`hud-world-toast-item pointer-events-auto w-full rounded-lg bg-[#14110e]/95 border ${accent.border} shadow-lg px-2 py-1 text-[#f5ecd9] transition-all backdrop-blur-sm`}
          >
            <div className="flex items-center gap-1.5">
              {accent.icon}
              <button
                type="button"
                onClick={() => {
                  setLiveToasts((prev) =>
                    prev.filter((x) => x.event.id !== event.id)
                  );
                  onOpenNewsFeed();
                }}
                className="flex-1 min-w-0 text-left flex items-center gap-1.5"
              >
                <span
                  className={`text-[8px] font-bold ${accent.badgeBg} px-1 py-0.2 rounded shrink-0`}
                >
                  {accent.label}
                </span>
                <span className="text-[10px] font-bold text-amber-100 leading-tight truncate flex-1">
                  {event.title}
                </span>
              </button>
              <button
                type="button"
                aria-label="Bildirimi kapat"
                onClick={() =>
                  setLiveToasts((prev) =>
                    prev.filter((x) => x.event.id !== event.id)
                  )
                }
                className="w-4 h-4 rounded text-[#c5b79e] hover:text-white hover:bg-black/50 flex items-center justify-center shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
