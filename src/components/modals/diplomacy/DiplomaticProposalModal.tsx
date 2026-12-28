import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Crown,
  Handshake,
  Info,
  Shield,
  Swords,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import { Nation } from '../../../types/game';
import {
  DiplomaticProposalActionKind,
  DiplomaticProposalEvaluation,
} from '../../../engine/diplomaticProposalEngine';
import { resolveWartimePactWarningText } from '../../../engine/actions/diplomacy/wartimePactWarning';
import { useDiplomacyWarningStore } from '../../../store/useDiplomacyWarningStore';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../../common/AoH3PaintedEmblem';
import { useAccessibleDialog } from '../../../hooks/useAccessibleDialog';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

export interface DiplomaticProposalModalProps {
  isOpen: boolean;
  actorNation: Nation;
  peerNation: Nation;
  evaluation: DiplomaticProposalEvaluation | null;
  isHumanPartner?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

const LIVE_PARTNER_OFFER_ACTIONS = new Set<DiplomaticProposalActionKind>([
  'TRADE',
  'NON_AGGRESSION',
  'DEFENSIVE_PACT',
  'OFFENSIVE_PACT',
  'RENEW_ALLIANCE',
  'MILITARY_ACCESS',
  'OFFER_MILITARY_ACCESS',
]);

const MUTUAL_STATE_BLOCKER_IDS = new Set<string>([
  'active_war',
  'already_access',
  'already_vassal',
  'not_vassal',
  'no_active_alliance',
]);

function getActionEmblem(action: DiplomaticProposalActionKind): {
  emblemId: AoH3PaintedEmblemId;
  fallback: React.ReactNode;
} {
  switch (action) {
    case 'TRADE':
      return {
        emblemId: 'trade',
        fallback: <Coins className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'DEFENSIVE_PACT':
      return {
        emblemId: 'defensive_pact',
        fallback: <Shield className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'OFFENSIVE_PACT':
      return {
        emblemId: 'offensive_pact',
        fallback: <Swords className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'RENEW_ALLIANCE':
      return {
        emblemId: 'defensive_pact',
        fallback: <Timer className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'NON_AGGRESSION':
      return {
        emblemId: 'non_aggression',
        fallback: <Handshake className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'MILITARY_ACCESS':
    case 'OFFER_MILITARY_ACCESS':
    case 'ULTIMATUM_MILITARY_ACCESS':
      return {
        emblemId: 'army',
        fallback: <Compass className="w-4 h-4 text-[#e0b86e]" />,
      };
    case 'ULTIMATUM_VASSAL':
    case 'ANNEX_VASSAL':
      return {
        emblemId: 'vassal',
        fallback: <Crown className="w-4 h-4 text-[#e0b86e]" />,
      };
  }
}

export const DiplomaticProposalModal: React.FC<DiplomaticProposalModalProps> = ({
  isOpen,
  actorNation,
  peerNation,
  evaluation,
  isHumanPartner = false,
  onConfirm,
  onClose,
}) => {
  const dialogRef = useAccessibleDialog(isOpen, onClose);
  const backdropPressedRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);

  const [isHoldingBar, setIsHoldingBar] = useState(false);
  const [isBreakdownPinned, setIsBreakdownPinned] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsHoldingBar(false);
      setIsBreakdownPinned(false);
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      return;
    }
    const warWarn = resolveWartimePactWarningText(evaluation, peerNation.name);
    if (warWarn) {
      useDiplomacyWarningStore.getState().triggerWarning(warWarn);
    }
  }, [isOpen, evaluation, peerNation.id, peerNation.name]);

  if (!isOpen || !evaluation) return null;

  const cleanActor = cleanNationName(actorNation.name);
  const cleanPeer = cleanNationName(peerNation.name);
  const emblem = getActionEmblem(evaluation.action);
  const isLiveHumanProposal =
    Boolean(isHumanPartner) &&
    !evaluation.isCancellation &&
    LIVE_PARTNER_OFFER_ACTIONS.has(evaluation.action);
  const effectiveHardBlockers = isLiveHumanProposal
    ? evaluation.hardBlockers.filter((b) => MUTUAL_STATE_BLOCKER_IDS.has(b.id))
    : evaluation.hardBlockers;
  const hasHardBlocker = effectiveHardBlockers.length > 0;
  const showBreakdown = isHoldingBar || isBreakdownPinned;
  const canAfford = isLiveHumanProposal
    ? true
    : evaluation.hasEnoughDp && evaluation.hasEnoughGold;
  const canSend =
    evaluation.isCancellation ||
    (isLiveHumanProposal ? !hasHardBlocker : evaluation.willAccept && canAfford);

  const handleBarPointerDown = () => {
    didHoldRef.current = false;
    setIsHoldingBar(true);
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
    }
    holdTimerRef.current = window.setTimeout(() => {
      didHoldRef.current = true;
    }, 300);
  };

  const handleBarPointerEnd = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHoldingBar(false);
  };

  const handleBarClick = () => {
    if (didHoldRef.current) {
      didHoldRef.current = false;
      return;
    }
    sound.playClick();
    setIsBreakdownPinned((prev) => !prev);
  };

  const handlePrimaryAction = () => {
    if (evaluation.isCancellation) {
      sound.playClick();
      onConfirm();
      return;
    }
    if (isLiveHumanProposal) {
      if (hasHardBlocker) {
        sound.playClick();
        const warWarn = resolveWartimePactWarningText(evaluation, peerNation.name);
        if (warWarn) {
          useDiplomacyWarningStore.getState().triggerWarning(warWarn);
        }
        return;
      }
      onConfirm();
      return;
    }
    if (!canAfford) {
      sound.playClick();
      return;
    }
    if (!evaluation.willAccept) {
      sound.playClick();
      setIsBreakdownPinned(true);
      const warWarn = resolveWartimePactWarningText(evaluation, peerNation.name);
      if (warWarn) {
        useDiplomacyWarningStore.getState().triggerWarning(warWarn);
      }
      return;
    }
    onConfirm();
  };

  const costParts: string[] = [];
  if (evaluation.durationLabel) costParts.push(evaluation.durationLabel);
  if (evaluation.dpCost > 0) costParts.push(`${evaluation.dpCost} DP`);
  if (evaluation.goldCost > 0) {
    costParts.push(`${evaluation.goldCost.toLocaleString('tr-TR')} Altın`);
  }
  if (costParts.length === 0 && evaluation.isCancellation) {
    costParts.push('Ücretsiz Fesih (0 DP)');
  }

  return (
    <div
      data-testid="diplomatic-proposal-modal"
      className="fixed inset-0 z-[85] flex items-center justify-center p-2 sm:p-4 bg-black/75 overscroll-contain overflow-y-auto"
      onPointerDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPressedRef.current = false;
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="diplomatic-proposal-title"
        tabIndex={-1}
        className="w-full max-w-lg max-h-[min(92dvh,640px)] bg-[#17130f] border border-[#caa15a]/55 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]"
      >
        {/* Header */}
        <div className="px-4 py-2.5 sm:py-3 bg-[#120f0c] border-b border-[#caa15a]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AoH3PaintedEmblem
              id={emblem.emblemId}
              size="sm"
              fallback={emblem.fallback}
            />
            <div className="min-w-0">
              <h3
                id="diplomatic-proposal-title"
                className="font-display font-bold text-sm sm:text-base text-[#f8f0df] truncate"
              >
                {evaluation.title}
              </h3>
              <p className="text-[11px] text-[#c7b99f] truncate">
                {costParts.join(' · ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label="Teklif penceresini kapat"
            className="w-10 h-10 rounded-xl bg-[#211c16] hover:bg-[#2c251d] border border-[#42382b] flex items-center justify-center text-[#cfc3ae] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-3 sm:p-4 space-y-3 sm:space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {/* Bilateral Crest Strip */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#342c22]">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="rounded-md p-0.5 bg-[#241d15] border border-[#caa15a]/40 shrink-0">
                <NationFlagCanvasBadge
                  nationId={actorNation.id}
                  flagCode={actorNation.flagCode}
                  color={actorNation.color}
                  width={34}
                  height={22}
                />
              </div>
              <span className="text-xs font-bold text-[#f6ecd7] truncate">
                {cleanActor}
              </span>
            </div>

            <span
              className="text-xs font-semibold text-[#c89d54] shrink-0 px-1"
              aria-hidden="true"
            >
              ↔
            </span>

            <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
              <span className="text-xs font-bold text-[#f6ecd7] truncate text-right">
                {cleanPeer}
              </span>
              <div className="rounded-md p-0.5 bg-[#241d15] border border-[#caa15a]/40 shrink-0">
                <NationFlagCanvasBadge
                  nationId={peerNation.id}
                  flagCode={peerNation.flagCode}
                  color={peerNation.color}
                  width={34}
                  height={22}
                />
              </div>
            </div>
          </div>

          {evaluation.isCancellation ? (
            <div className="space-y-3">
              <p className="text-xs text-[#dfd3bd] leading-relaxed">
                {evaluation.subtitle}
              </p>
              <div className="rounded-xl bg-rose-950/35 border border-rose-500/40 p-3 space-y-1.5">
                <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>Fesih Sonuçları</span>
                </div>
                <ul className="space-y-1 text-xs text-rose-100/90">
                  {(evaluation.cancellationConsequences || []).map((item) => (
                    <li key={item} className="leading-snug">
                      · {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : isLiveHumanProposal ? (
            <>
              <div
                data-testid="proposal-human-partner-banner"
                className={`rounded-xl border p-3.5 space-y-2 ${
                  hasHardBlocker
                    ? 'bg-rose-950/35 border-rose-500/45'
                    : 'bg-emerald-950/30 border-emerald-500/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {hasHardBlocker ? (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : (
                      <Handshake className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span
                      data-testid="proposal-verdict-label"
                      className={`text-xs font-extrabold tracking-wide ${
                        hasHardBlocker ? 'text-rose-200' : 'text-emerald-200'
                      }`}
                    >
                      {hasHardBlocker
                        ? effectiveHardBlockers[0].label
                        : 'Canlı İnsan Partner · Onay Bekler'}
                    </span>
                  </div>
                  {!hasHardBlocker && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 shrink-0">
                      CANLI TEKLİF
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#e5d9c3] leading-relaxed">
                  {hasHardBlocker
                    ? effectiveHardBlockers[0].detail
                    : `${cleanPeer} odanızdaki gerçek oyuncu tarafından yönetiliyor. Yapay zekanın %50 kabul eşiği ve kıta/kota engelleri uygulanmaz; teklifi gönderdiğinizde partnerinizin ekranında Kabul Et / Reddet penceresi açılır.`}
                </p>
              </div>

              {evaluation.benefits.length > 0 && (
                <div className="pt-2 border-t border-[#30281f] space-y-1">
                  <div className="text-[11px] font-bold text-[#c89d54]">
                    Anlaşma Etkileri
                  </div>
                  <ul className="space-y-1 text-xs text-[#d9ccb4]">
                    {evaluation.benefits.map((b) => (
                      <li key={b} className="leading-snug">
                        · {b}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Focal Acceptance Meter (0% - 100% with 50% threshold marker) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {hasHardBlocker ? (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : evaluation.willAccept ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span
                      data-testid="proposal-verdict-label"
                      className={`text-xs font-extrabold tracking-wide ${
                        evaluation.willAccept
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {hasHardBlocker
                        ? 'Engel Var · Kabul Etmez'
                        : evaluation.willAccept
                        ? `${cleanPeer} Kabul Eder`
                        : `${cleanPeer} Reddeder`}
                    </span>
                  </div>

                  <span
                    data-testid="proposal-acceptance-pct"
                    className={`font-mono-num tabular-nums text-base font-black ${
                      evaluation.willAccept
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    %{evaluation.acceptancePct}
                  </span>
                </div>

                {/* Interactive Hold / Hover / Tap Progress Bar */}
                <button
                  type="button"
                  data-testid="proposal-acceptance-bar"
                  aria-expanded={showBreakdown}
                  aria-label={`Kabul olasılığı yüzde ${evaluation.acceptancePct}. Nedenlerini görmek için basılı tutun veya dokunun.`}
                  onPointerDown={handleBarPointerDown}
                  onPointerUp={handleBarPointerEnd}
                  onPointerLeave={handleBarPointerEnd}
                  onPointerCancel={handleBarPointerEnd}
                  onClick={handleBarClick}
                  className="w-full text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0b86e] rounded-xl select-none cursor-pointer"
                >
                  <div className="relative h-9 w-full rounded-xl bg-[#0e0b09] border border-[#4a3e2e] group-hover:border-[#caa15a]/75 overflow-hidden transition-colors">
                    {/* Animated Fill (compositor-only scaleX) */}
                    <div
                      className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-200 ${
                        evaluation.willAccept
                          ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-400'
                          : 'bg-gradient-to-r from-rose-900 via-rose-700 to-rose-500'
                      }`}
                      style={{
                        transform: `scaleX(${Math.max(
                          0,
                          Math.min(1, evaluation.acceptancePct / 100)
                        )})`,
                      }}
                    />

                    {/* Exact 50% Acceptance Threshold Marker */}
                    <div
                      className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-[#f6d98e] shadow-[0_0_6px_rgba(246,217,142,0.8)] z-10 pointer-events-none"
                      aria-hidden="true"
                    />

                    {/* Centered High-Contrast Bar Readout */}
                    <div className="relative z-20 h-full px-3 flex items-center justify-between text-[11px] font-bold">
                      <span className="font-mono-num tabular-nums text-[#faf3e3] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        {evaluation.acceptancePct} / 100
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#f6ecd7] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                        <Info className="w-3.5 h-3.5 text-[#f3d285]" />
                        <span>Nedenler</span>
                        {showBreakdown ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Clean Numeric Scale + Hold Instruction */}
                  <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-[#b8a990] font-mono-num tabular-nums">
                    <span>%0</span>
                    <span className="text-[#e0b86e] font-semibold">
                      %50 Kabul Eşiği
                    </span>
                    <span>%100</span>
                  </div>
                </button>

                <p className="text-[11px] text-[#bfb29b] leading-snug">
                  {showBreakdown
                    ? evaluation.summaryReason
                    : 'Çubuğun neden dolup dolmadığını görmek için üzerine basılı tutun veya dokunun.'}
                </p>

                {/* Hold / Hover / Tap Itemized Acceptance Breakdown */}
                {showBreakdown && (
                  <div
                    data-testid="proposal-acceptance-breakdown"
                    className="rounded-xl bg-[#110e0b] border border-[#caa15a]/40 p-3 space-y-2.5"
                  >
                    {hasHardBlocker && (
                      <div className="space-y-1.5 pb-2 border-b border-rose-500/30">
                        <div className="text-[11px] font-extrabold text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Kesin Engel (Çubuğu %0 Yapar)</span>
                        </div>
                        {evaluation.hardBlockers.map((blocker) => (
                          <div
                            key={blocker.id}
                            data-testid={`proposal-blocker-${blocker.id}`}
                            className="space-y-0.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold text-rose-200">
                              <span>{blocker.label}</span>
                              <span className="font-mono-num tabular-nums text-rose-400 shrink-0">
                                ENGEL
                              </span>
                            </div>
                            <p className="text-[11px] text-rose-200/80 leading-snug">
                              {blocker.detail}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[#e0b86e]">
                        Kabul Puanı Dökümü
                      </div>
                      <div className="divide-y divide-[#2a221a]">
                        {evaluation.factors.map((factor) => {
                          const isPos = factor.delta > 0;
                          const isNeg = factor.delta < 0;
                          return (
                            <div
                              key={factor.id}
                              data-testid={`proposal-factor-${factor.id}`}
                              className="py-1.5 flex items-start justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="text-[#f3ead7] font-medium leading-snug">
                                  {factor.label}
                                </div>
                                {factor.detail && (
                                  <div className="text-[10.5px] text-[#a99b82] leading-snug">
                                    {factor.detail}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`font-mono-num tabular-nums font-bold shrink-0 ${
                                  isPos
                                    ? 'text-emerald-400'
                                    : isNeg
                                    ? 'text-rose-400'
                                    : 'text-[#bfb29b]'
                                }`}
                              >
                                {isPos ? `+${factor.delta}` : factor.delta}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-[#3b3126] flex items-center justify-between text-xs font-bold">
                        <span className="text-[#dfd3bd]">
                          Net Skor (Eşik: 0 → %50)
                        </span>
                        <span
                          className={`font-mono-num tabular-nums ${
                            hasHardBlocker
                              ? 'text-rose-400'
                              : evaluation.willAccept
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {hasHardBlocker
                            ? '%0 (Engel)'
                            : `${
                                evaluation.netScore >= 0
                                  ? `+${evaluation.netScore}`
                                  : evaluation.netScore
                              } → %${evaluation.acceptancePct}`}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Treaty Benefits */}
              {evaluation.benefits.length > 0 && (
                <div className="pt-2 border-t border-[#30281f] space-y-1">
                  <div className="text-[11px] font-bold text-[#c89d54]">
                    Anlaşma Etkileri
                  </div>
                  <ul className="space-y-1 text-xs text-[#d9ccb4]">
                    {evaluation.benefits.map((b) => (
                      <li key={b} className="leading-snug">
                        · {b}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Resource Warning if insufficient DP or Gold */}
              {!canAfford && (
                <div className="rounded-xl bg-amber-950/40 border border-amber-500/45 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    {!evaluation.hasEnoughDp
                      ? `Yetersiz Diplomasi Puanı (${evaluation.dpCost} DP gerekli, mevcut ${Math.floor(
                          actorNation.diplomacyPoints ?? 0
                        )} DP).`
                      : `Yetersiz Hazine (${evaluation.goldCost.toLocaleString(
                          'tr-TR'
                        )} Altın gerekli, mevcut ${Math.floor(
                          actorNation.treasury ?? 0
                        ).toLocaleString('tr-TR')} Altın).`}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="px-4 py-2.5 sm:py-3 bg-[#120f0c] border-t border-[#caa15a]/25 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            data-testid="proposal-cancel-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#211c16] hover:bg-[#2c251d] border border-[#42382b] text-xs font-bold text-[#dfd3bd] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Vazgeç
          </button>

          <button
            type="button"
            data-testid="proposal-submit-btn"
            disabled={!canAfford || (isLiveHumanProposal && hasHardBlocker)}
            onClick={handlePrimaryAction}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
              !canAfford || (isLiveHumanProposal && hasHardBlocker)
                ? 'bg-[#2a241d] border border-[#42382b] text-[#8d806b] cursor-not-allowed'
                : evaluation.isCancellation
                ? 'bg-rose-700 hover:bg-rose-600 text-white cursor-pointer'
                : canSend
                ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] shadow cursor-pointer'
                : 'bg-rose-950/65 hover:bg-rose-900/75 border border-rose-500/50 text-rose-200 cursor-pointer'
            }`}
          >
            {evaluation.isCancellation
              ? 'Anlaşmayı Feshet'
              : isLiveHumanProposal
              ? hasHardBlocker
                ? effectiveHardBlockers[0].label
                : 'Partnere Canlı Teklif Gönder'
              : !canAfford
              ? !evaluation.hasEnoughDp
                ? 'Yetersiz DP'
                : 'Yetersiz Altın'
              : evaluation.willAccept
              ? 'Teklifi Gönder'
              : `Kabul Etmez (%${evaluation.acceptancePct}) · Neden?`}
          </button>
        </div>
      </div>
    </div>
  );
};
