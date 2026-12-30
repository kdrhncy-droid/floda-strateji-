import React, { useMemo, useState } from 'react';
import { Coins, Globe2 } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../types/game';
import {
  computeCultureFamilyReport,
  computeNationCurrencyReport,
} from '../../engine/cultureFamilyAndCurrency';
import { cleanNationName, formatPopulation } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface CultureFamilyAndCurrencyViewProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  gameMode: GameModeId;
}

export const CultureFamilyAndCurrencyView: React.FC<CultureFamilyAndCurrencyViewProps> = ({
  playerNation,
  territories,
  nations,
  gameMode,
}) => {
  const [subTab, setSubTab] = useState<'FAMILIES' | 'CULTURES'>('FAMILIES');

  const report = useMemo(
    () => computeCultureFamilyReport(territories, nations),
    [territories, nations]
  );

  const currencyReport = useMemo(
    () => computeNationCurrencyReport(playerNation, gameMode),
    [playerNation, gameMode]
  );

  const strengthColor =
    currencyReport.strengthIndex >= 75
      ? 'bg-emerald-400'
      : currencyReport.strengthIndex >= 55
      ? 'bg-[#e0b86e]'
      : currencyReport.strengthIndex >= 36
      ? 'bg-amber-500'
      : 'bg-rose-500';

  return (
    <div data-testid="culture-currency-view" className="space-y-3.5">
      {/* National Currency Strip */}
      <section
        data-testid="national-currency-card"
        className="rounded-xl border border-[#caa15a]/45 bg-[#120e0a] p-3 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#241b11] border border-[#e0b86e]/60 flex items-center justify-center font-mono-num text-base font-black text-[#f0cf7b] shrink-0">
              {currencyReport.currency.symbol}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-bold text-[#9c8f78]">
                {cleanNationName(playerNation.name)} · Ulusal Para Birimi
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#faf1de] truncate">
                  {currencyReport.currency.name}
                </span>
                <span className="text-[10.5px] font-mono-num font-bold text-[#e0b86e] shrink-0">
                  ({currencyReport.currency.code})
                </span>
              </div>
              <div className="text-[10.5px] text-[#a99b84] truncate">
                {currencyReport.currency.eraNote}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-[#9c8f78] font-bold flex items-center justify-end gap-1">
              <Coins className="w-3 h-3 text-[#e0b86e]" />
              Para Gücü
            </div>
            <div className="text-sm font-mono-num font-extrabold text-[#faf1de]">
              {currencyReport.strengthIndex}/100 · {currencyReport.statusLabel}
            </div>
            <div className="text-[10px] font-mono-num text-[#b8a990]">
              Enflasyon %{currencyReport.inflationPct} · Kredi Notu {currencyReport.creditScore}
            </div>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-[#241c13] overflow-hidden">
          <div
            className={`h-full transition-all ${strengthColor}`}
            style={{ width: `${currencyReport.strengthIndex}%` }}
          />
        </div>
      </section>

      {/* Sub-tab Switcher: Kültür Aileleri vs Kültürler */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="culture-subtab-families"
            onClick={() => {
              sound.playTabSwitch();
              setSubTab('FAMILIES');
            }}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
              subTab === 'FAMILIES'
                ? 'bg-[#2e2415] border-[#e0b86e]/70 text-[#faf1de]'
                : 'bg-[#120e0a] border-white/10 text-[#9c8f78] hover:text-[#faf1de]'
            }`}
          >
            Kültür Aileleri ({report.families.length})
          </button>
          <button
            type="button"
            data-testid="culture-subtab-cultures"
            onClick={() => {
              sound.playTabSwitch();
              setSubTab('CULTURES');
            }}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
              subTab === 'CULTURES'
                ? 'bg-[#2e2415] border-[#e0b86e]/70 text-[#faf1de]'
                : 'bg-[#120e0a] border-white/10 text-[#9c8f78] hover:text-[#faf1de]'
            }`}
          >
            Kültürler ({report.cultures.length})
          </button>
        </div>

        <div className="text-[10.5px] font-mono-num text-[#b8a990] inline-flex items-center gap-1">
          <Globe2 className="w-3.5 h-3.5 text-[#caa15a]" />
          <span>
            {report.totalProvinces.toLocaleString('tr-TR')} Eyalet ·{' '}
            {formatPopulation(report.totalWorldPopulation)} Nüfus
          </span>
        </div>
      </div>

      {/* Culture Families Progress Table */}
      {subTab === 'FAMILIES' ? (
        <div className="space-y-2">
          {report.families.map((fam) => (
            <div
              key={fam.id}
              data-testid={`culture-family-row-${fam.id.toLowerCase()}`}
              className="rounded-lg border border-white/10 bg-[#120e0a] p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                    style={{ backgroundColor: fam.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#faf1de] truncate">
                      {fam.name}
                    </div>
                    <div className="text-[10px] text-[#9c8f78] truncate">
                      {fam.description}
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono-num shrink-0">
                  <div className="text-xs font-extrabold text-[#e8c67a]">
                    %{fam.worldSharePct}
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    {fam.provinceCount} eyalet · {fam.nationCount} ülke
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#241c13] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(3, Math.min(100, fam.worldSharePct))}%`,
                    backgroundColor: fam.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          {report.cultures.map((cult) => (
            <div
              key={cult.id}
              className="rounded-lg border border-white/10 bg-[#120e0a] px-3 py-2 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: cult.color }}
                  />
                  <span className="text-xs font-bold text-[#faf1de] truncate">
                    {cult.name}
                  </span>
                  <span className="text-[10px] text-[#9c8f78] truncate hidden sm:inline">
                    · {cult.familyName}
                  </span>
                </div>
                <div className="text-right font-mono-num text-[11px] shrink-0">
                  <span className="font-extrabold text-[#e8c67a] mr-2">
                    %{cult.worldSharePct}
                  </span>
                  <span className="text-[#b8a990]">
                    {cult.provinceCount} il · {cult.nationCount} ülke
                  </span>
                </div>
              </div>
              <div className="w-full h-1 rounded-full bg-[#241c13] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(2, Math.min(100, cult.worldSharePct))}%`,
                    backgroundColor: cult.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
