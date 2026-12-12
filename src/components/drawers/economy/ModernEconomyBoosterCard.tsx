import React, { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import type { Nation } from '../../../types/game';
import type { NationEconomyBreakdown } from '../../../engine/simulationEngine';
import { MODERN_BUDGET_PRESETS } from '../../../data/modernModFeatures';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';

interface ModernEconomyBoosterCardProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
}

interface TrendPoint {
  treasury: number;
  netGold: number;
}

export const ModernEconomyBoosterCard: React.FC<ModernEconomyBoosterCardProps> = ({
  playerNation,
  playerEconomy,
}) => {
  const [history, setHistory] = useState<TrendPoint[]>(() => {
    const baseT = Math.max(0, Math.round(playerNation.treasury));
    const net = Math.round(playerEconomy.netDailyGold);
    return Array.from({ length: 8 }, (_, idx) => {
      const stepsBack = 7 - idx;
      return {
        treasury: Math.max(0, baseT - net * stepsBack * 2),
        netGold: net,
      };
    });
  });

  useEffect(() => {
    const currentT = Math.max(0, Math.round(playerNation.treasury));
    const currentNet = Math.round(playerEconomy.netDailyGold);
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.abs(last.treasury - currentT) < 5 && last.netGold === currentNet) {
        return prev;
      }
      return [...prev.slice(-17), { treasury: currentT, netGold: currentNet }];
    });
  }, [playerNation.treasury, playerEconomy.netDailyGold]);

  const applyBudgetPreset = (taxRate: number, label: string) => {
    sound.playClick();
    useGameStore.setState((s) => {
      const cur = s.nations[s.playerNationId];
      if (!cur) return {};
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...cur,
            taxRate,
          },
        },
        toastMessage: `Bütçe profili güncellendi: ${label} (Vergi %${taxRate})`,
      };
    });
  };

  // Build crisp SVG sparkline coordinates
  const values = history.map((h) => h.treasury);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values, minVal + 10);
  const span = Math.max(1, maxVal - minVal);
  const width = 280;
  const height = 52;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width;
    const y = height - 6 - ((v - minVal) / span) * (height - 14);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const polyline = pts.join(' ');
  const areaPath = `M 0,${height} L ${pts.join(' L ')} L ${width},${height} Z`;

  return (
    <section
      data-testid="modern-economy-booster-card"
      className="rounded-xl border border-white/14 bg-[#14161b] p-3 space-y-3"
    >
      {/* Live Treasury Trend Sparkline */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#f5f6f8]">
            <TrendingUp className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)]" />
            <span>Canlı Hazine Trendi</span>
          </div>
          <span
            className={`font-mono-num text-[11px] font-bold ${
              playerEconomy.netDailyGold >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {playerEconomy.netDailyGold >= 0
              ? `+${Math.round(playerEconomy.netDailyGold)}`
              : Math.round(playerEconomy.netDailyGold)}{' '}
            A/gün
          </span>
        </div>

        <div className="rounded-lg bg-[#0d0f13] border border-white/8 px-2 py-1.5">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-12 overflow-visible"
            aria-label="Hazine gidişat grafiği"
          >
            <defs>
              <linearGradient id="modernEconArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--floda-mod-accent, #d8b97a)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--floda-mod-accent, #d8b97a)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#modernEconArea)" />
            <polyline
              fill="none"
              stroke="var(--floda-mod-accent, #d8b97a)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polyline}
            />
          </svg>
          <div className="flex items-center justify-between font-mono-num text-[9.5px] text-[#8e94a0] mt-0.5">
            <span>Taban: {minVal.toLocaleString('tr-TR')} A</span>
            <span>Güncel: {Math.round(playerNation.treasury).toLocaleString('tr-TR')} A</span>
          </div>
        </div>
      </div>

      {/* One-Click Grand Strategy Budget Stance Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-[#d4d7de]">Tek Tık Bütçe Politikası</span>
          <span className="font-mono-num text-[#989da8]">
            Aktif Vergi: %{Math.round(playerNation.taxRate || 25)}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {MODERN_BUDGET_PRESETS.map((preset) => {
            const isActive = Math.abs((playerNation.taxRate || 25) - preset.taxRate) <= 2;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`modern-budget-preset-${preset.id.toLowerCase()}`}
                onClick={() => applyBudgetPreset(preset.taxRate, preset.label)}
                title={preset.summary}
                className={`min-h-[42px] px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#f0eadc] border-[#faf5e8] text-[#0c0d0f]'
                    : 'bg-[#1a1c22] border-white/10 text-[#d4d7de] hover:border-[var(--floda-mod-accent,#d8b97a)]/50 hover:text-white'
                }`}
              >
                <div className="text-[11px] font-extrabold leading-tight truncate">
                  {preset.label}
                </div>
                <div
                  className={`font-mono-num text-[9.5px] mt-0.5 ${
                    isActive ? 'text-[#2b2d34] font-bold' : 'text-[#8e94a0]'
                  }`}
                >
                  Vergi %{preset.taxRate}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
