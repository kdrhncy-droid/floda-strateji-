import React, { useMemo } from 'react';
import { CheckCircle2, Crown, Globe2, MapPin, TrendingUp } from 'lucide-react';
import type { Territory } from '../../types/game';
import { evaluateVictoryProgress } from '../../engine/core/victoryProgress';

interface CampaignVictoryProgressPanelProps {
  territories: Record<string, Territory>;
  playerNationId: string;
  compact?: boolean;
}

export const CampaignVictoryProgressPanel: React.FC<
  CampaignVictoryProgressPanelProps
> = ({ territories, playerNationId, compact = false }) => {
  const progress = useMemo(
    () => evaluateVictoryProgress(territories, playerNationId),
    [territories, playerNationId]
  );

  return (
    <section
      aria-label="Kademeli Zafer Hedefleri"
      data-testid="victory-progress-panel"
      className="bg-[#18130e] border border-[#caa15a]/40 rounded-2xl p-3 sm:p-4 space-y-3 text-[#f3ead7]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#241c13] border border-[#e0b86e]/45 flex items-center justify-center text-[#e0b86e] shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-xs sm:text-sm text-[#faf3e3] truncate">
              Kademeli Zafer Puanı — {progress.currentTierTitle}
            </h3>
            <p className="text-[11px] text-[#b8a990] truncate">
              {progress.nextMilestone
                ? `Sonraki aşama: ${progress.nextMilestone.title} (${progress.nextMilestone.requirementLabel})`
                : 'Tüm sefer zafer aşamaları tamamlandı!'}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono-num text-sm sm:text-base font-extrabold text-[#e0b86e]">
            {progress.victoryScore} / 100
          </div>
          <div className="text-[10px] uppercase tracking-wider text-[#9b8e78]">
            Zafer Puanı
          </div>
        </div>
      </div>

      {/* Main progress bar with stage markers at 25 / 50 / 75 / 100 */}
      <div className="relative h-2.5 w-full rounded-full bg-[#0e0b08] border border-[#caa15a]/30 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[#9e7736] via-[#caa15a] to-[#f0cb7e] transition-all duration-300"
          style={{ width: `${Math.max(2, progress.victoryScore)}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-[25%] w-px bg-[#caa15a]/45"
        />
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-[50%] w-px bg-[#caa15a]/45"
        />
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-[75%] w-px bg-[#e0b86e]/75"
        />
      </div>

      {/* Key metrics row */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2 rounded-xl bg-[#120e0a] border border-[#caa15a]/25">
          <div className="flex items-center gap-1 text-[10px] text-[#a99b82]">
            <Globe2 className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span className="truncate">Dünya Payı</span>
          </div>
          <div className="font-mono-num text-xs font-bold text-[#faf3e3] mt-0.5">
            %{progress.worldSharePct.toFixed(1)}{' '}
            <span className="text-[10px] text-[#9b8e78] font-normal">
              ({progress.ownedCount}/{progress.totalCount})
            </span>
          </div>
        </div>

        <div className="p-2 rounded-xl bg-[#120e0a] border border-[#caa15a]/25">
          <div className="flex items-center gap-1 text-[10px] text-[#a99b82]">
            <MapPin className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <span className="truncate">
              {progress.bestContinent ? progress.bestContinent.label : 'Kıta'}
            </span>
          </div>
          <div className="font-mono-num text-xs font-bold text-[#faf3e3] mt-0.5">
            {progress.bestContinent
              ? `%${progress.bestContinent.sharePct.toFixed(1)}`
              : '—'}
          </div>
        </div>

        <div className="p-2 rounded-xl bg-[#120e0a] border border-[#caa15a]/25">
          <div className="flex items-center gap-1 text-[10px] text-[#a99b82]">
            <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
            <span className="truncate">Küresel GSYİH</span>
          </div>
          <div className="font-mono-num text-xs font-bold text-[#faf3e3] mt-0.5">
            %{progress.gdpSharePct.toFixed(1)}
          </div>
        </div>
      </div>

      {/* 4-Stage Milestone Ladder */}
      <div
        className={`grid gap-2 ${
          compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {progress.milestones.map((m) => (
          <div
            key={m.id}
            data-testid={`victory-stage-${m.id}`}
            className={`p-2.5 rounded-xl border transition-colors ${
              m.achieved
                ? 'bg-[#261d12] border-[#e0b86e]/70 text-[#faf3e3]'
                : 'bg-[#120e0a] border-[#caa15a]/20 text-[#b8a990]'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[11px] font-bold truncate">
                {m.shortTitle}
              </span>
              {m.achieved ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
              ) : (
                <span className="font-mono-num text-[10px] text-[#9b8e78]">
                  {m.scoreRequired}p
                </span>
              )}
            </div>
            <div className="h-1.5 rounded-full bg-[#0a0806] overflow-hidden mb-1">
              <div
                className={`h-full ${
                  m.achieved ? 'bg-[#e0b86e]' : 'bg-[#7a6035]'
                }`}
                style={{ width: `${Math.max(4, m.progressPct)}%` }}
              />
            </div>
            <div className="text-[10px] leading-tight text-[#9b8e78]">
              {m.isCampaignVictoryTrigger ? 'Sefer Zaferi' : 'Ara Hedef'} · %
              {m.progressPct}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
