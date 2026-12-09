import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Handshake,
  MapPin,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { PeaceConquestSummary } from '../../engine/gameplayFeelAndAlerts';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { sound } from '../../utils/soundEngine';
import peaceTreatyHallPainting from '../../assets/images/peace_treaty_hall_painting_1796839787076.jpg';

export interface PeaceConquestSummaryModalProps {
  summary: PeaceConquestSummary | null;
  onClose: () => void;
  onOpenAssimilation?: () => void;
  onOpenDiplomacy?: () => void;
}

export const PeaceConquestSummaryModal: React.FC<PeaceConquestSummaryModalProps> = ({
  summary,
  onClose,
  onOpenAssimilation,
  onOpenDiplomacy,
}) => {
  const isOpen = Boolean(summary);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!summary) return null;

  const isVictory =
    summary.enemyEliminated ||
    summary.provincesGained > summary.provincesLost ||
    summary.vassalized ||
    summary.tributeDemanded ||
    summary.reparationsDemanded;
  const isDefeat = summary.mode === 'SURRENDER' || summary.provincesLost > summary.provincesGained;

  const headline = summary.enemyEliminated
    ? 'Komple İlhak Tamamlandı'
    : isDefeat
    ? 'Savaş Sona Erdi'
    : isVictory
    ? 'Zafer Antlaşması İmzalandı'
    : 'Ateşkes İmzalandı';

  const subtitle = summary.enemyEliminated
    ? `${summary.enemyNationName} tarih sahnesinden silindi`
    : summary.mode === 'WHITE_PEACE'
    ? `${summary.enemyNationName} ile galipsiz barış sağlandı`
    : `${summary.enemyNationName} ile barış şartları yürürlüğe girdi`;

  const terms: string[] = [];
  if (summary.enemyEliminated) terms.push('Tam İlhak');
  if (summary.vassalized) terms.push('Vasallık');
  if (summary.tributeDemanded) terms.push('Yıllık Haraç');
  if (summary.reparationsDemanded) terms.push('Savaş Tazminatı');
  if (summary.armyCapDemanded) terms.push('Ordu Sınırlaması');

  const aeRiskLabel =
    summary.coalitionRiskTier === 'CRITICAL'
      ? 'Kritik Koalisyon Riski'
      : summary.coalitionRiskTier === 'WARNING'
      ? 'Yüksek Saldırganlık'
      : summary.coalitionRiskTier === 'WATCH'
      ? 'Dikkatli Ol'
      : 'Dengeli';

  const aeColorClass =
    summary.coalitionRiskTier === 'CRITICAL'
      ? 'text-rose-300'
      : summary.coalitionRiskTier === 'WARNING'
      ? 'text-amber-300'
      : 'text-emerald-300';

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center p-3 bg-black/78 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="peace-conquest-summary-title"
        tabIndex={-1}
        data-testid="peace-conquest-summary-modal"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[90dvh] flex flex-col rounded-2xl bg-[#15110d] border shadow-2xl text-[#f3ead7] overflow-hidden ${
          isDefeat ? 'border-rose-500/55' : 'border-[#d4aa5a]/75'
        }`}
      >
        {/* Baroque Peace Treaty Painting Header */}
        <div
          className={`relative px-4 pt-12 pb-3 border-b flex items-end justify-between gap-2 shrink-0 overflow-hidden ${
            isDefeat ? 'border-rose-500/35' : 'border-[#caa15a]/45'
          }`}
        >
          <img
            src={peaceTreatyHallPainting}
            alt={headline}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
          <div
            className={`absolute inset-0 ${
              isDefeat
                ? 'bg-gradient-to-t from-[#15110d] via-[#261214]/82 to-[#120d0b]/45'
                : 'bg-gradient-to-t from-[#15110d] via-[#1c150e]/78 to-[#120d0b]/40'
            }`}
          />
          <div className="relative z-10 flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 backdrop-blur-sm ${
                isDefeat
                  ? 'bg-rose-950/85 border-rose-500/60 text-rose-200'
                  : 'bg-[#2a1f10]/85 border-[#e0b86e]/70 text-[#e0b86e]'
              }`}
            >
              {summary.enemyEliminated ? (
                <Crown className="w-5 h-5" />
              ) : isVictory ? (
                <Award className="w-5 h-5" />
              ) : (
                <Handshake className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="peace-conquest-summary-title"
                className="font-display font-bold text-sm sm:text-base text-[#faf3e3] truncate drop-shadow"
              >
                {headline}
              </h2>
              <p className="text-[11px] text-[#e0d3bc] truncate drop-shadow">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Barış özetini kapat"
            className="relative z-10 w-8 h-8 rounded-lg bg-[#1d1711]/90 hover:bg-[#2a2117] border border-[#caa15a]/40 flex items-center justify-center text-[#d8cbb5] hover:text-white cursor-pointer shrink-0 self-start -mt-9"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {/* Two Nations Header */}
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <NationFlagCanvasBadge
                nationId={summary.playerNationId}
                flagCode={summary.playerFlagCode}
                color={summary.playerColor}
                width={32}
                height={22}
              />
              <span className="text-xs font-bold text-[#faf3e3] truncate">
                {summary.playerNationName}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#9e907a] shrink-0">vs</span>
            <div className="flex items-center gap-2 min-w-0 justify-end">
              <span className="text-xs font-bold text-[#d8cbb5] truncate">
                {summary.enemyNationName}
              </span>
              <NationFlagCanvasBadge
                nationId={summary.enemyNationId}
                flagCode={summary.enemyFlagCode}
                color={summary.enemyColor}
                width={32}
                height={22}
              />
            </div>
          </div>

          {/* 3-Column Tabular Outcomes */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2.5">
              <div className="text-[10.5px] text-[#a79a84] flex items-center justify-center gap-1">
                <MapPin className="w-3 h-3 text-[#e0b86e]" />
                <span>Toprak</span>
              </div>
              <div
                className={`font-mono-num tabular-nums text-base font-extrabold mt-0.5 ${
                  summary.provincesGained > 0
                    ? 'text-emerald-300'
                    : summary.provincesLost > 0
                    ? 'text-rose-300'
                    : 'text-[#e6dac4]'
                }`}
              >
                {summary.provincesGained > 0
                  ? `+${summary.provincesGained}`
                  : summary.provincesLost > 0
                  ? `-${summary.provincesLost}`
                  : '0'}
              </div>
              <div className="text-[10px] font-mono-num text-[#9e907a]">
                Toplam {summary.totalProvincesAfter}
              </div>
            </div>

            <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2.5">
              <div className="text-[10.5px] text-[#a79a84] flex items-center justify-center gap-1">
                {summary.rankDelta >= 0 ? (
                  <TrendingUp className="w-3 h-3 text-emerald-300" />
                ) : (
                  <TrendingDown className="w-3 h-3 text-rose-300" />
                )}
                <span>Dünya Sırası</span>
              </div>
              <div className="font-mono-num tabular-nums text-base font-extrabold text-[#e0b86e] mt-0.5">
                #{summary.rankAfter}
              </div>
              <div className="text-[10px] font-mono-num text-[#9e907a]">
                {summary.rankDelta > 0
                  ? `▲ ${summary.rankDelta} sıra`
                  : summary.rankDelta < 0
                  ? `▼ ${Math.abs(summary.rankDelta)} sıra`
                  : 'Değişmedi'}
              </div>
            </div>

            <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2.5">
              <div className="text-[10.5px] text-[#a79a84] flex items-center justify-center gap-1">
                <Flame className="w-3 h-3 text-amber-400" />
                <span>Saldırganlık</span>
              </div>
              <div className={`font-mono-num tabular-nums text-base font-extrabold mt-0.5 ${aeColorClass}`}>
                %{summary.aeAfter}
              </div>
              <div className="text-[10px] text-[#9e907a] truncate">{aeRiskLabel}</div>
            </div>
          </div>

          {/* Gained Provinces & Diplomatic Terms */}
          {(summary.gainedProvinceNames.length > 0 || terms.length > 0) && (
            <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-3 space-y-1.5 text-xs">
              {summary.gainedProvinceNames.length > 0 && (
                <div className="text-[#e6dac4] leading-snug">
                  <span className="font-bold text-[#e0b86e]">Fethedilenler: </span>
                  <span>
                    {summary.gainedProvinceNames.join(', ')}
                    {summary.provincesGained > summary.gainedProvinceNames.length
                      ? ` ve +${summary.provincesGained - summary.gainedProvinceNames.length} eyalet`
                      : ''}
                  </span>
                </div>
              )}
              {terms.length > 0 && (
                <div className="text-[#cbbda4] text-[11px]">
                  <span className="font-bold text-[#e0b86e]">Antlaşma Maddeleri: </span>
                  <span>{terms.join(' · ')}</span>
                </div>
              )}
            </div>
          )}

          {/* Coalition Risk Warning when elevated */}
          {(summary.coalitionRiskTier === 'CRITICAL' || summary.coalitionRiskTier === 'WARNING') &&
            summary.coalitionCandidateCount > 0 && (
              <div className="rounded-xl bg-rose-950/45 border border-rose-500/45 px-3 py-2 flex items-start gap-2 text-[11px] text-rose-100">
                <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>
                  {summary.coalitionCandidateCount} rakip devlet genişlemenden rahatsız.
                  Koalisyon riskini düşürmek için diplomasiyi dengede tut.
                </span>
              </div>
            )}

          {/* Next Suggested Goal */}
          <div className="rounded-xl bg-[#1d1710] border border-[#caa15a]/30 px-3 py-2 flex items-start gap-2 text-[11.5px] text-[#ded2bc]">
            {summary.coalitionRiskTier === 'CRITICAL' ? (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#e0b86e] shrink-0 mt-0.5" />
            )}
            <span>{summary.nextSuggestedGoal}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#caa15a]/25 bg-[#120e0b] flex items-center justify-end gap-2 shrink-0">
          {summary.hasUnassimilatedGains && onOpenAssimilation && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onClose();
                onOpenAssimilation();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/45 text-xs font-bold text-[#e0b86e] cursor-pointer whitespace-nowrap"
            >
              Asimilasyonu Aç
            </button>
          )}
          {(summary.coalitionRiskTier === 'CRITICAL' || summary.coalitionRiskTier === 'WARNING') &&
            onOpenDiplomacy && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                  onOpenDiplomacy();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-950/75 hover:bg-rose-900 border border-rose-500/50 text-xs font-bold text-rose-100 cursor-pointer whitespace-nowrap"
              >
                Diplomasiyi Aç
              </button>
            )}
          <button
            type="button"
            data-testid="peace-summary-continue-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] text-xs font-extrabold cursor-pointer whitespace-nowrap shadow-md"
          >
            Haritaya Dön
          </button>
        </div>
      </div>
    </div>
  );
};
