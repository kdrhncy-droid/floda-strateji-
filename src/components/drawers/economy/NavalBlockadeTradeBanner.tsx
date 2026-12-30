import React from 'react';
import type { NavalBlockadeTradeReport } from '../../../engine/economy/tradeConcessionEngine';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { sound } from '../../../utils/soundEngine';

interface NavalBlockadeTradeBannerProps {
  report: NavalBlockadeTradeReport;
  onSelectTerritory?: (territoryId: string) => void;
  compact?: boolean;
}

export const NavalBlockadeTradeBanner: React.FC<NavalBlockadeTradeBannerProps> = ({
  report,
  onSelectTerritory,
  compact = false,
}) => {
  if (!report.hasAnyActivity) return null;

  const underBlockade =
    report.blockadedPortCount > 0 ||
    report.dailyTradeLoss > 0 ||
    report.blockadedCorridorCount > 0;
  const concessionCutPct = Math.round(report.blockadeRatio * 50);

  return (
    <div
      data-testid="naval-blockade-trade-banner"
      className="space-y-1.5"
    >
      {underBlockade && (
        <div className="rounded-xl bg-rose-950/35 border border-rose-500/45 px-3 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <AoH3GlyphSvg name="anchor" className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-[11.5px] font-display font-bold text-rose-200 truncate">
                Deniz Ablukası Ticaret Kaybı
              </span>
            </div>
            {report.dailyTradeLoss > 0 && (
              <span className="font-mono-num tabular-nums text-[11px] font-extrabold text-rose-300 shrink-0">
                -{report.monthlyTradeLoss.toLocaleString('tr-TR')} A/ay{' '}
                <span className="text-[10px] font-normal text-rose-300/80">
                  (-{report.dailyTradeLoss}/g)
                </span>
              </span>
            )}
          </div>

          <div className="text-[10.5px] text-rose-100/85 font-mono-num leading-snug">
            {report.blockadedPortCount > 0 && (
              <span>
                {report.blockadedPortCount}/{Math.max(1, report.totalCoastalPorts)} Liman Ablukada
              </span>
            )}
            {report.blockadingEnemyNames.length > 0 && (
              <span> · {report.blockadingEnemyNames.join(', ')}</span>
            )}
            {report.blockadedCorridorCount > 0 && (
              <span> · {report.blockadedCorridorCount} Ticaret Hattı Kesildi</span>
            )}
            {concessionCutPct > 0 && (
              <span className="text-amber-300"> · Deniz İmtiyaz Akışı -%{concessionCutPct}</span>
            )}
          </div>

          {!compact && report.blockadedPortIds.length > 0 && onSelectTerritory && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {report.blockadedPortIds.slice(0, 3).map((portId, idx) => (
                <button
                  key={portId}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSelectTerritory(portId);
                  }}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#1b1210] hover:bg-rose-950/60 border border-rose-500/40 text-[10.5px] font-semibold text-rose-200 transition-colors cursor-pointer"
                >
                  {report.blockadedPortNames[idx] || portId} Limanına Git
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {report.dailySeizedIncome > 0 && (
        <div className="rounded-xl bg-[#171c15] border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <AoH3GlyphSvg name="anchor" className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-[11px] font-bold text-emerald-200 truncate">
              Abluka Ganimeti &amp; Deniz Ticaret El Koyması
            </span>
          </div>
          <span className="font-mono-num tabular-nums text-[11px] font-extrabold text-emerald-300 shrink-0">
            +{report.monthlySeizedIncome.toLocaleString('tr-TR')} A/ay{' '}
            <span className="text-[10px] font-normal text-emerald-300/80">
              (+{report.dailySeizedIncome}/g)
            </span>
          </span>
        </div>
      )}
    </div>
  );
};
