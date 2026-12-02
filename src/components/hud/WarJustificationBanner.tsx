import React from 'react';
import {
  AlertTriangle,
  Clock,
  PauseCircle,
  ScrollText,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import {
  EnemyWarJustificationAlert,
  Nation,
  WarJustification,
} from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface WarJustificationBannerProps {
  justifications: WarJustification[];
  playerNationId: string;
  nations: Record<string, Nation>;
  tick: number;
  hidden?: boolean;
  enemyAlert?: EnemyWarJustificationAlert | null;
  onDismissEnemyAlert?: () => void;
  onOpenChoice: (justificationId: string) => void;
  onCancelJustification: (justificationId: string) => void;
  onInspectNation: (nationId: string) => void;
}

export const WarJustificationBanner: React.FC<WarJustificationBannerProps> = ({
  justifications,
  playerNationId,
  nations,
  tick,
  hidden = false,
  enemyAlert = null,
  onDismissEnemyAlert,
  onOpenChoice,
  onCancelJustification,
  onInspectNation,
}) => {
  if (hidden) return null;

  const playerJustifications = justifications.filter(
    (j) =>
      j.attackerId === playerNationId &&
      nations[j.targetNationId] &&
      !nations[j.targetNationId].isEliminated
  );

  const enemyJustifications = justifications.filter(
    (j) =>
      j.targetNationId === playerNationId &&
      nations[j.attackerId] &&
      !nations[j.attackerId].isEliminated
  );

  if (
    playerJustifications.length === 0 &&
    enemyJustifications.length === 0 &&
    !enemyAlert
  ) {
    return null;
  }

  return (
    <>
      {/* Auto-Paused Prominent Alert Card when an Enemy AI Starts Researching a War Justification Against Player */}
      {enemyAlert && (
        <div
          data-testid="enemy-war-justification-alert"
          role="alertdialog"
          aria-label="Düşman savaş sebebi araştırıyor bildirimi"
          className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-[46] w-[calc(100vw-1.5rem)] max-w-[33rem] rounded-2xl bg-gradient-to-b from-[#261110]/98 via-[#19110d]/98 to-[#120d0a]/98 border-2 border-rose-500/80 shadow-[0_22px_60px_rgba(0,0,0,0.92)] overflow-hidden"
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-rose-700 via-amber-400 to-rose-700" />
          <div className="p-3.5 sm:p-4 space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-950/90 border border-rose-400/60 flex items-center justify-center shrink-0 shadow-inner">
                  <ShieldAlert className="w-5 h-5 text-rose-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/45">
                      İstihbarat Uyarısı · Oyun Duraklatıldı
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-amber-200/90 font-semibold">
                      <PauseCircle className="w-3 h-3 text-amber-300" />
                      Savaş Tehdidi
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-display font-bold text-[#faf3e3] truncate mt-0.5">
                    {cleanNationName(enemyAlert.attackerNationName)} Savaş Sebebi Araştırıyor!
                  </h3>
                </div>
              </div>
              {onDismissEnemyAlert && (
                <button
                  type="button"
                  data-testid="enemy-war-justification-dismiss-btn"
                  onClick={() => {
                    sound.playClick();
                    onDismissEnemyAlert();
                  }}
                  aria-label="Bildirimi kapat"
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[#d8c7a8] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="rounded-xl bg-black/45 border border-rose-500/35 px-3 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <NationFlagCanvasBadge
                  nationId={enemyAlert.attackerNationId}
                  flagCode={enemyAlert.attackerFlagCode}
                  color={enemyAlert.attackerColor}
                  width={30}
                  height={20}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#faf3e3] truncate">
                    {cleanNationName(enemyAlert.attackerNationName)}
                  </div>
                  <div className="text-[11px] text-rose-200/90">
                    Devletimize karşı savaş gerekçesi hazırlıyor
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-[#b8a990]">
                  Tahmini Süre
                </div>
                <div className="font-mono-num text-sm font-extrabold text-rose-300">
                  ~{Math.max(1, enemyAlert.readyTick - tick)} Gün
                </div>
              </div>
            </div>

            <p className="text-[11.5px] leading-relaxed text-[#e8dcc8]">
              Sınır eyaletlerinize ordu sevk ederek savunma hattı kurabilir veya{' '}
              <strong className="text-[#e0b86e]">
                ilişkileri +10 üzerine çıkarıp saldırmazlık paktı imzalayarak
              </strong>{' '}
              savaş hazırlığını iptal ettirebilirsiniz.
            </p>

            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                data-testid="enemy-war-justification-inspect-btn"
                onClick={() => {
                  sound.playClick();
                  onInspectNation(enemyAlert.attackerNationId);
                  onDismissEnemyAlert?.();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/55 text-xs font-bold text-rose-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5 text-rose-300" />
                Ülkeyi & Diplomasiyi Aç
              </button>
              {onDismissEnemyAlert && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onDismissEnemyAlert();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#f0e4ce] cursor-pointer"
                >
                  Anlaşıldı
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {(playerJustifications.length > 0 || enemyJustifications.length > 0) && (
        <div
          data-testid="war-justification-hud-stack"
          className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-[28] w-[min(92vw,31rem)] flex flex-col items-center gap-1.5"
        >
          {/* Enemy Active War Justifications Targeting the Player */}
          {enemyJustifications.map((just) => {
            const attacker = nations[just.attackerId];
            if (!attacker) return null;
            const remainingDays = Math.max(0, just.readyTick - tick);
            const totalDays = Math.max(1, just.durationDays);
            const progressPct = Math.min(
              99,
              Math.max(4, Math.round(((tick - just.startedTick) / totalDays) * 100))
            );
            return (
              <div
                key={just.id}
                data-testid={`enemy-war-justification-preparing-${just.attackerId}`}
                className="pointer-events-auto w-full rounded-xl border bg-gradient-to-r from-[#2c1111]/95 via-[#1c100d]/95 to-[#150e0b]/95 border-rose-500/70 shadow-[0_8px_24px_rgba(0,0,0,0.7)] overflow-hidden"
              >
                <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <NationFlagCanvasBadge
                      nationId={attacker.id}
                      flagCode={attacker.flagCode}
                      color={attacker.color}
                      width={22}
                      height={15}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-rose-100 truncate flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">
                          Savaş Tehdidi: {cleanNationName(attacker.name)} Bize Savaş Sebebi Arıyor!
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-rose-300">
                      <Clock className="w-3 h-3" />
                      <span>{remainingDays}g</span>
                    </span>
                    <button
                      type="button"
                      data-testid={`inspect-enemy-justifier-btn-${attacker.id}`}
                      onClick={() => {
                        sound.playClick();
                        onInspectNation(attacker.id);
                      }}
                      className="min-h-[26px] px-2 py-0.5 rounded-md bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 text-[10.5px] font-bold cursor-pointer"
                    >
                      Diplomasi
                    </button>
                  </div>
                </div>
                <div className="h-[2.5px] w-full bg-black/50">
                  <div
                    className="h-full transition-all duration-300 bg-rose-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            );
          })}

          {/* Player Active / Ready War Justifications */}
          {playerJustifications.map((just) => {
            const target = nations[just.targetNationId];
            if (!target) return null;
            const isReady = just.status === 'READY';
            const remainingDays = Math.max(0, just.readyTick - tick);
            const totalDays = Math.max(1, just.durationDays);
            const progressPct = isReady
              ? 100
              : Math.min(
                  99,
                  Math.max(4, Math.round(((tick - just.startedTick) / totalDays) * 100))
                );
            return (
              <div
                key={just.id}
                data-testid={
                  isReady
                    ? `player-war-justification-ready-${just.targetNationId}`
                    : `player-war-justification-preparing-${just.targetNationId}`
                }
                className={`pointer-events-auto w-full rounded-xl border shadow-[0_8px_24px_rgba(0,0,0,0.65)] overflow-hidden ${
                  isReady
                    ? 'bg-gradient-to-r from-[#2b1414]/95 via-[#1d140e]/95 to-[#16110c]/95 border-[#e0b86e]/80'
                    : 'bg-[#14100c]/92 border-[#caa15a]/50'
                }`}
              >
                <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <NationFlagCanvasBadge
                      nationId={target.id}
                      flagCode={target.flagCode}
                      color={target.color}
                      width={22}
                      height={15}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#faf3e3] truncate flex items-center gap-1.5">
                        {isReady ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                        ) : (
                          <ScrollText className="w-3.5 h-3.5 text-[#caa15a] shrink-0" />
                        )}
                        <span className="truncate">
                          {isReady
                            ? `Savaş Sebebi Hazır: ${cleanNationName(target.name)}`
                            : `Savaş Sebebi Aranıyor: ${cleanNationName(target.name)}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isReady ? (
                      <button
                        type="button"
                        data-testid={`open-casus-belli-btn-${just.targetNationId}`}
                        onClick={() => {
                          sound.playClick();
                          onOpenChoice(just.id);
                        }}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] text-[11px] font-extrabold cursor-pointer"
                      >
                        Sebep Seç
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#e0b86e]">
                        <Clock className="w-3 h-3" />
                        <span>{remainingDays}g</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onCancelJustification(just.id);
                      }}
                      aria-label="Savaş sebebi hazırlığını iptal et"
                      className="w-6 h-6 rounded-md bg-black/40 hover:bg-rose-950/70 text-[#b8a990] hover:text-rose-200 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="h-[2.5px] w-full bg-black/45">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isReady ? 'bg-[#e0b86e]' : 'bg-[#caa15a]/85'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
