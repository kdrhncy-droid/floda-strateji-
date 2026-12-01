import React from 'react';
import { AlertTriangle, Clock, ScrollText, X } from 'lucide-react';
import { Nation, WarJustification } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface WarJustificationBannerProps {
  justifications: WarJustification[];
  playerNationId: string;
  nations: Record<string, Nation>;
  tick: number;
  hidden?: boolean;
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
  onOpenChoice,
  onCancelJustification,
}) => {
  if (hidden || justifications.length === 0) return null;

  const playerJustifications = justifications.filter(
    (j) =>
      j.attackerId === playerNationId &&
      nations[j.targetNationId] &&
      !nations[j.targetNationId].isEliminated
  );

  if (playerJustifications.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="war-justification-hud-stack"
      className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-[28] w-[min(92vw,31rem)] flex flex-col items-center gap-1.5"
    >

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
  );
};
