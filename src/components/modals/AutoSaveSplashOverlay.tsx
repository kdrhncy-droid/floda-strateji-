import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Compass, Save, ShieldCheck } from 'lucide-react';
import { GameModeId, Nation } from '../../types/game';
import { formatGameDate } from '../../engine/simulationEngine';
import { STRATEGY_LOADING_TIPS } from '../../services/bootLoader';
import { HISTORICAL_ART_SLIDES } from '../LoadingSplashScreen';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';

interface AutoSaveSplashOverlayProps {
  open: boolean;
  playerNation: Nation;
  tick: number;
  gameMode: GameModeId;
  durationMs?: number;
  verified?: boolean;
  saveMode?: 'AUTO' | 'MANUAL';
  saveLabel?: string | null;
}

export const AutoSaveSplashOverlay: React.FC<AutoSaveSplashOverlayProps> = ({
  open,
  playerNation,
  tick,
  gameMode,
  durationMs = 3800,
  verified = false,
  saveMode = 'AUTO',
  saveLabel = null,
}) => {
  const [progressPct, setProgressPct] = useState(8);
  const [rotationTick, setRotationTick] = useState(0);

  const slide = useMemo(() => {
    const idx = Math.abs(tick + rotationTick) % HISTORICAL_ART_SLIDES.length;
    return HISTORICAL_ART_SLIDES[idx] || HISTORICAL_ART_SLIDES[0];
  }, [tick, rotationTick]);

  const activeTip = useMemo(() => {
    const idx = Math.abs(tick + rotationTick) % STRATEGY_LOADING_TIPS.length;
    return STRATEGY_LOADING_TIPS[idx] || STRATEGY_LOADING_TIPS[0];
  }, [tick, rotationTick]);

  useEffect(() => {
    if (!open) {
      setProgressPct(8);
      return;
    }
    setRotationTick(Math.floor(Math.random() * STRATEGY_LOADING_TIPS.length));
    setProgressPct(12);
    const effectiveDuration = saveMode === 'MANUAL' ? 2000 : durationMs;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const ratio = Math.min(1, elapsed / Math.max(1000, effectiveDuration - 220));
      setProgressPct(Math.min(100, Math.round(12 + ratio * 88)));
    }, 80);
    const tipTimer = window.setInterval(() => {
      setRotationTick((prev) => prev + 1);
    }, 2200);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(tipTimer);
    };
  }, [open, durationMs, saveMode]);

  if (!open) return null;

  const nationTitle = cleanNationName(playerNation.name);
  const dateLabel = formatGameDate(tick, gameMode);

  return (
    <div
      data-testid="autosave-splash-overlay"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[120] flex flex-col justify-between bg-[#0d0a07] text-[#f4ead5] select-none overflow-hidden animate-in fade-in duration-200"
    >
      {/* Fullscreen Classical Oil Painting Background */}
      <img
        src={slide.src}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03] transition-transform duration-1000"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b0806] via-[#0f0c09]/55 to-[#0b0806]/80 pointer-events-none" />
      <div className="absolute inset-0 ring-1 ring-inset ring-[#c89d54]/35 pointer-events-none" />

      {/* Top Nation Plaque */}
      <div className="relative z-10 px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#130f0b]/88 border border-[#c89d54]/45 backdrop-blur-md shadow-xl">
          <NationFlagCanvasBadge
            nationId={playerNation.id}
            flagCode={playerNation.flagCode}
            color={playerNation.color}
            width={36}
            height={24}
          />
          <div>
            <div className="text-xs sm:text-sm font-display font-bold text-[#f5ead4]">
              {nationTitle}
            </div>
            <div className="text-[11px] font-mono-num text-[#d8b878]">
              {dateLabel}
            </div>
          </div>
        </div>

        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#130f0b]/85 border border-[#c89d54]/35 text-[11px] text-[#d8cab2]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>
            {saveMode === 'MANUAL'
              ? 'Manuel Kayıt Koruması'
              : 'Çift Yedekli Kayıt Koruması (Oto-Kayıt 1 & 2)'}
          </span>
        </div>
      </div>

      {/* Bottom Rotating Strategy Tip + Save Progress Card */}
      <div className="relative z-10 px-4 sm:px-8 pb-5 sm:pb-8 max-w-2xl w-full mx-auto space-y-2.5">
        {/* Strategy Tip Card */}
        <div
          data-testid="save-splash-strategy-tip"
          className="rounded-2xl bg-[#120e0a]/90 border border-[#c89d54]/45 backdrop-blur-md px-4 py-2.5 shadow-xl flex items-start gap-2.5"
        >
          <div className="w-7 h-7 rounded-lg bg-[#c89d54]/20 border border-[#e0b86e]/45 flex items-center justify-center shrink-0 mt-0.5">
            <Compass className="w-4 h-4 text-[#f0cb75]" />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#f0cb75] truncate">
              İpucu · {activeTip.title}
            </div>
            <p className="text-[11.5px] text-[#e8dcc2] leading-snug line-clamp-2 mt-0.5">
              {activeTip.body}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#120e0a]/92 border border-[#c89d54]/55 backdrop-blur-md shadow-[0_20px_50px_rgba(0,0,0,0.9)] px-4 sm:px-6 py-3.5 sm:py-4 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#c89d54]/20 border border-[#e0b86e]/55 flex items-center justify-center shrink-0">
                {verified && progressPct >= 95 ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-300" />
                ) : (
                  <Save className="w-4.5 h-4.5 text-[#f3d47c] animate-pulse" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-display text-base sm:text-lg font-bold text-[#f6ecd8] truncate">
                  {saveMode === 'MANUAL' ? 'Manuel Kayıt Kaydediliyor...' : 'Oyun Kaydediliyor...'}
                </div>
                <div className="text-[11px] text-[#c7b79b] truncate">
                  {saveMode === 'MANUAL' && saveLabel
                    ? `${saveLabel} yuvaya güvenle yazılıyor ve doğrulanıyor`
                    : verified
                    ? 'Sefer verileri ve yedek kayıt bütünlüğü doğrulandı'
                    : 'Sefer durumu kaydediliyor ve önceki kayıt Oto-Kayıt 2 yedeğine aktarılıyor...'}
                </div>
              </div>
            </div>

            <span className="text-xs sm:text-sm font-mono-num font-extrabold text-[#f0cb75] shrink-0">
              %{progressPct}
            </span>
          </div>

          <div className="h-2 rounded-full bg-[#090705] border border-[#3a2f21] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#9e742f] via-[#e0b86e] to-[#f8df9d] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] text-[#a6967c]">
            <span className="truncate italic">{slide.caption}</span>
            <span className="shrink-0 font-semibold text-[#d4b26a]">{slide.era}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
