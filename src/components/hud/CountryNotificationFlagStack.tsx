import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Handshake, X } from 'lucide-react';
import type { Nation } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import type { ParchmentAlertItem, ParchmentAlertSummary } from './ImperialParchmentHub';
import { sound } from '../../utils/soundEngine';

interface CountryNotificationFlagStackProps {
  summary: ParchmentAlertSummary;
  nations: Record<string, Nation>;
  onInspectNation: (nationId: string) => void;
  onRespondOffer: (accept: boolean, offerId: string) => void;
}

interface NationNoticeGroup {
  nation: Nation;
  items: ParchmentAlertItem[];
  totalCount: number;
}

export const CountryNotificationFlagStack: React.FC<CountryNotificationFlagStackProps> = ({
  summary,
  nations,
  onInspectNation,
  onRespondOffer,
}) => {
  const [activeNationId, setActiveNationId] = useState<string | null>(null);
  const groups = useMemo(() => {
    const grouped = new Map<string, ParchmentAlertItem[]>();
    for (const item of summary.items) {
      const nationId = item.flagNationId || item.nationId;
      if (!nationId || !nations[nationId] || nations[nationId].isEliminated) continue;
      const items = grouped.get(nationId) || [];
      items.push(item);
      grouped.set(nationId, items);
    }
    return Array.from(grouped, ([nationId, items]): NationNoticeGroup => ({
      nation: nations[nationId],
      items,
      totalCount: items.length,
    }));
  }, [summary.items, nations]);

  useEffect(() => {
    if (!activeNationId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveNationId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeNationId]);

  useEffect(() => {
    if (activeNationId && !groups.some((group) => group.nation.id === activeNationId)) {
      setActiveNationId(null);
    }
  }, [activeNationId, groups]);

  if (groups.length === 0) return null;
  const activeGroup = groups.find((group) => group.nation.id === activeNationId);

  return (
    <div
      data-testid="country-notification-flag-stack"
      className="fixed z-[53] pointer-events-auto flex flex-col items-start gap-1.5"
      style={{
        top: 'calc(env(safe-area-inset-top, 0px) + 0.45rem)',
        left: 'calc(env(safe-area-inset-left, 0px) + 3.45rem)',
      }}
    >
      <div className="flex max-h-[38dvh] max-w-[min(68vw,20rem)] flex-wrap items-start gap-1.5 overflow-y-auto overscroll-contain rounded-xl border border-[#caa15a]/40 bg-[#110d09]/90 p-1.5 shadow-lg backdrop-blur-sm">
        {groups.map(({ nation, items, totalCount }) => {
          const urgent = items.some((item) => item.urgent);
          return (
            <button
              key={nation.id}
              type="button"
              data-testid={`country-notification-flag-${nation.id}`}
              aria-label={`${nation.name}: ${totalCount} bildirim`}
              aria-expanded={activeNationId === nation.id}
              title={`${nation.name} · ${totalCount} bildirim`}
              onClick={() => {
                sound.playClick();
                setActiveNationId((current) => current === nation.id ? null : nation.id);
              }}
              className={`relative rounded-md border p-0.5 transition-colors cursor-pointer ${activeNationId === nation.id ? 'border-[#f3d48c] bg-[#caa15a]/20' : urgent ? 'border-rose-400/70 bg-rose-950/40' : 'border-[#caa15a]/35 bg-[#1b1510] hover:border-[#e0b86e]'}`}
            >
              <NationFlagCanvasBadge nationId={nation.id} flagCode={nation.flagCode} color={nation.color} width={31} height={21} />
              <span className={`absolute -right-1.5 -top-1.5 flex min-w-[15px] h-[15px] items-center justify-center rounded-full border px-1 text-[8px] font-black leading-none text-white ${urgent ? 'border-rose-100 bg-rose-700' : 'border-amber-100 bg-[#9b7128]'}`}>
                {totalCount}
              </span>
              {urgent && <AlertTriangle className="absolute -bottom-1 -left-1 h-3 w-3 rounded-full bg-[#140d0b] text-rose-300" />}
            </button>
          );
        })}
      </div>

      {activeGroup && (
        <section
          role="dialog"
          aria-label={`${activeGroup.nation.name} bildirimleri`}
          data-testid="country-notification-detail"
          className="w-[min(340px,calc(100vw-1rem))] max-h-[min(55dvh,390px)] overflow-hidden rounded-xl border border-[#caa15a]/70 bg-[#17120e]/[0.98] text-[#f3ead7] shadow-2xl backdrop-blur-md"
        >
          <header className="flex items-center justify-between gap-2 border-b border-[#caa15a]/30 px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <NationFlagCanvasBadge nationId={activeGroup.nation.id} flagCode={activeGroup.nation.flagCode} color={activeGroup.nation.color} width={31} height={21} />
              <h2 className="truncate text-[11px] font-extrabold">{activeGroup.nation.name} · Bildirimler</h2>
            </div>
            <button type="button" aria-label="Ülke bildirimlerini kapat" onClick={() => setActiveNationId(null)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#caa15a]/30 text-[#c5b79e] hover:bg-[#302316]">
              <X className="h-3.5 w-3.5" />
            </button>
          </header>
          <div className="max-h-[calc(min(55dvh,390px)-3rem)] space-y-1.5 overflow-y-auto overscroll-contain p-2">
            {activeGroup.items.map((item) => (
              <article key={item.id} data-testid="country-notification-item" className="rounded-lg border border-[#caa15a]/25 bg-[#21190f] px-2.5 py-2">
                <div className="flex items-start gap-1.5">
                  {item.urgent ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" /> : <Handshake className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e0b86e]" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[10.5px] font-bold leading-snug">{item.title}</h3>
                      {item.meta && <span className="shrink-0 text-[9px] font-mono-num text-[#d9ba7b]">{item.meta}</span>}
                    </div>
                    <p className="mt-0.5 text-[9.5px] leading-snug text-[#c7b89e]">{item.subtitle}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.offer && (
                        <>
                          <button type="button" data-testid="country-notification-accept-offer" onClick={() => { onRespondOffer(true, item.offer!.id); setActiveNationId(null); }} className="min-h-7 rounded-md border border-emerald-400/50 bg-emerald-900/45 px-2 text-[9.5px] font-bold text-emerald-100">Kabul et</button>
                          <button type="button" data-testid="country-notification-decline-offer" onClick={() => { onRespondOffer(false, item.offer!.id); setActiveNationId(null); }} className="min-h-7 rounded-md border border-rose-400/40 bg-rose-950/35 px-2 text-[9.5px] font-bold text-rose-100">Reddet</button>
                        </>
                      )}
                      <button type="button" onClick={() => { setActiveNationId(null); onInspectNation(activeGroup.nation.id); }} className="min-h-7 rounded-md border border-[#caa15a]/45 bg-[#2a2015] px-2 text-[9.5px] font-bold text-[#f3d48c] hover:bg-[#382b1d]">Diplomasiye bak</button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
