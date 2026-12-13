import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Handshake,
  HelpCircle,
  Navigation,
  ScrollText,
  Shield,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import {
  ActiveWar,
  DiplomaticRelation,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
  WarJustification,
} from '../../types/game';
import {
  getDiplomaticOfferAcceptPreview,
  getWarThreatHoldTooltip,
  getWarThreatHudBriefing,
  OFFER_KIND_LABEL,
  OFFER_KIND_SHORT_TAG,
} from '../../engine/diplomaticOfferPreview';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../../engine/seasonSupplyAndAiProfile';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface DiplomaticAlertRibbonProps {
  offers: IncomingDiplomaticOffer[];
  justifications: WarJustification[];
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick: number;
  hidden?: boolean;
  onRespondOffer: (accept: boolean, offerId: string) => void;
  onInspectNation: (nationId: string) => void;
}

const HOLD_THRESHOLD_MS = 250;

function renderOfferCornerIcon(kind: IncomingDiplomaticOffer['kind']) {
  switch (kind) {
    case 'TRADE':
    case 'TRIBUTE_GIFT':
      return <Coins className="w-2.5 h-2.5 text-[#f6d992]" />;
    case 'DEFENSIVE_PACT':
      return <Shield className="w-2.5 h-2.5 text-emerald-300" />;
    case 'OFFENSIVE_PACT':
      return <Swords className="w-2.5 h-2.5 text-amber-300" />;
    case 'NON_AGGRESSION':
      return <Handshake className="w-2.5 h-2.5 text-sky-300" />;
    case 'MILITARY_ACCESS':
      return <Navigation className="w-2.5 h-2.5 text-amber-200" />;
    case 'CALL_TO_ARMS_DEFENSIVE':
    case 'CALL_TO_ARMS_OFFENSIVE':
      return <Swords className="w-2.5 h-2.5 text-rose-200" />;
    case 'TERRITORIAL_DEMAND':
      return <ShieldAlert className="w-2.5 h-2.5 text-amber-200" />;
  }
}

function getOfferCornerStyle(kind: IncomingDiplomaticOffer['kind']): string {
  if (
    kind === 'CALL_TO_ARMS_DEFENSIVE' ||
    kind === 'CALL_TO_ARMS_OFFENSIVE' ||
    kind === 'TERRITORIAL_DEMAND'
  ) {
    return 'bg-[#5c191c] border-rose-400/80';
  }
  if (kind === 'DEFENSIVE_PACT' || kind === 'OFFENSIVE_PACT') {
    return 'bg-[#17301e] border-emerald-400/70';
  }
  if (kind === 'MILITARY_ACCESS' || kind === 'NON_AGGRESSION') {
    return 'bg-[#19283a] border-sky-400/70';
  }
  return 'bg-[#362712] border-[#e0b86e]/80';
}

export const DiplomaticAlertRibbon: React.FC<DiplomaticAlertRibbonProps> = ({
  offers,
  justifications,
  playerNationId,
  nations,
  territories,
  relations,
  wars,
  tick,
  hidden = false,
  onRespondOffer,
  onInspectNation,
}) => {
  const [openAlertKey, setOpenAlertKey] = useState<string | null>(null);
  const [hoveredOrHeldFlagKey, setHoveredOrHeldFlagKey] = useState<string | null>(
    null
  );
  const [showAcceptPreview, setShowAcceptPreview] = useState(false);

  const flagHoldTimerRef = useRef<number | null>(null);
  const flagDidHoldRef = useRef(false);
  const flagHoldResetTimerRef = useRef<number | null>(null);
  const acceptHoldTimerRef = useRef<number | null>(null);
  const acceptDidHoldRef = useRef(false);
  const acceptHoldResetTimerRef = useRef<number | null>(null);
  const prevUrgentOfferIdsRef = useRef<Set<string>>(new Set());

  const incomingThreats = useMemo(
    () =>
      justifications.filter(
        (j) =>
          j.targetNationId === playerNationId &&
          j.attackerId !== playerNationId &&
          j.status === 'PREPARING' &&
          Boolean(nations[j.attackerId]) &&
          !nations[j.attackerId].isEliminated
      ),
    [justifications, playerNationId, nations]
  );

  const validOffers = useMemo(
    () =>
      offers.filter(
        (o) =>
          Boolean(nations[o.fromNationId]) && !nations[o.fromNationId].isEliminated
      ),
    [offers, nations]
  );

  // Auto-focus newly arrived urgent ally Call to Arms so wartime calls are never missed
  useEffect(() => {
    const prevIds = prevUrgentOfferIdsRef.current;
    const nextIds = new Set<string>();
    let newlyArrivedUrgentId: string | null = null;
    for (const o of validOffers) {
      if (
        o.kind === 'CALL_TO_ARMS_DEFENSIVE' ||
        o.kind === 'CALL_TO_ARMS_OFFENSIVE' ||
        o.kind === 'TERRITORIAL_DEMAND'
      ) {
        nextIds.add(o.id);
        if (!prevIds.has(o.id)) {
          newlyArrivedUrgentId = `offer:${o.id}`;
        }
      }
    }
    prevUrgentOfferIdsRef.current = nextIds;
    if (newlyArrivedUrgentId) {
      setOpenAlertKey(newlyArrivedUrgentId);
    }
  }, [validOffers]);

  // Close stale open card if its underlying alert disappears
  useEffect(() => {
    if (!openAlertKey) return;
    if (openAlertKey.startsWith('threat:')) {
      const id = openAlertKey.slice('threat:'.length);
      if (!incomingThreats.some((t) => t.id === id)) {
        setOpenAlertKey(null);
      }
    } else if (openAlertKey.startsWith('offer:')) {
      const id = openAlertKey.slice('offer:'.length);
      if (!validOffers.some((o) => o.id === id)) {
        setOpenAlertKey(null);
        setShowAcceptPreview(false);
      }
    }
  }, [openAlertKey, incomingThreats, validOffers]);

  // Reset accept preview when switching cards
  useEffect(() => {
    setShowAcceptPreview(false);
  }, [openAlertKey]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (flagHoldTimerRef.current !== null) {
        window.clearTimeout(flagHoldTimerRef.current);
      }
      if (flagHoldResetTimerRef.current !== null) {
        window.clearTimeout(flagHoldResetTimerRef.current);
      }
      if (acceptHoldTimerRef.current !== null) {
        window.clearTimeout(acceptHoldTimerRef.current);
      }
      if (acceptHoldResetTimerRef.current !== null) {
        window.clearTimeout(acceptHoldResetTimerRef.current);
      }
    };
  }, []);

  if (hidden || (incomingThreats.length === 0 && validOffers.length === 0)) {
    return null;
  }

  const clearFlagHold = () => {
    if (flagHoldTimerRef.current !== null) {
      window.clearTimeout(flagHoldTimerRef.current);
      flagHoldTimerRef.current = null;
    }
  };

  const handleFlagPointerDown = (key: string) => {
    clearFlagHold();
    if (flagHoldResetTimerRef.current !== null) {
      window.clearTimeout(flagHoldResetTimerRef.current);
      flagHoldResetTimerRef.current = null;
    }
    flagDidHoldRef.current = false;
    flagHoldTimerRef.current = window.setTimeout(() => {
      flagDidHoldRef.current = true;
      setHoveredOrHeldFlagKey(key);
    }, HOLD_THRESHOLD_MS);
  };

  const handleFlagPointerUpOrCancel = () => {
    clearFlagHold();
    if (flagDidHoldRef.current) {
      setHoveredOrHeldFlagKey(null);
      if (flagHoldResetTimerRef.current !== null) {
        window.clearTimeout(flagHoldResetTimerRef.current);
      }
      flagHoldResetTimerRef.current = window.setTimeout(() => {
        flagDidHoldRef.current = false;
        flagHoldResetTimerRef.current = null;
      }, 60);
    }
  };

  const clearAcceptHold = () => {
    if (acceptHoldTimerRef.current !== null) {
      window.clearTimeout(acceptHoldTimerRef.current);
      acceptHoldTimerRef.current = null;
    }
  };

  const handleAcceptPointerDown = () => {
    clearAcceptHold();
    if (acceptHoldResetTimerRef.current !== null) {
      window.clearTimeout(acceptHoldResetTimerRef.current);
      acceptHoldResetTimerRef.current = null;
    }
    acceptDidHoldRef.current = false;
    acceptHoldTimerRef.current = window.setTimeout(() => {
      acceptDidHoldRef.current = true;
      setShowAcceptPreview(true);
    }, HOLD_THRESHOLD_MS);
  };

  const handleAcceptPointerUpOrCancel = () => {
    clearAcceptHold();
    if (acceptDidHoldRef.current) {
      if (acceptHoldResetTimerRef.current !== null) {
        window.clearTimeout(acceptHoldResetTimerRef.current);
      }
      acceptHoldResetTimerRef.current = window.setTimeout(() => {
        acceptDidHoldRef.current = false;
        acceptHoldResetTimerRef.current = null;
      }, 60);
    }
  };

  const activeThreat = openAlertKey?.startsWith('threat:')
    ? incomingThreats.find((t) => `threat:${t.id}` === openAlertKey) ?? null
    : null;
  const activeOffer = openAlertKey?.startsWith('offer:')
    ? validOffers.find((o) => `offer:${o.id}` === openAlertKey) ?? null
    : null;

  const activeAcceptPreview = activeOffer
    ? getDiplomaticOfferAcceptPreview({
        offer: activeOffer,
        playerNationId,
        nations,
        territories,
        relations,
        wars,
      })
    : null;

  return (
    <div
      data-testid="diplomatic-alert-ribbon"
      className="pointer-events-auto flex flex-col items-start gap-1.5 max-w-full"
    >
      {/* Side-by-side ornate framed flag badges (accumulates horizontally like reference HUD) */}
      <div className="flex flex-wrap items-center gap-1.5 max-w-full">
        {incomingThreats.map((threat) => {
          const attacker = nations[threat.attackerId];
          if (!attacker) return null;
          const key = `threat:${threat.id}`;
          const isOpen = openAlertKey === key;
          const showTooltip = hoveredOrHeldFlagKey === key;
          const remainingDays = Math.max(1, threat.readyTick - tick);
          const totalDays = Math.max(1, threat.durationDays);
          const progressPct = Math.min(
            100,
            Math.max(4, Math.round(((tick - threat.startedTick) / totalDays) * 100))
          );
          const attackerName = cleanNationName(attacker.name);

          return (
            <div key={threat.id} className="relative flex flex-col items-center">
              <button
                type="button"
                data-testid={`incoming-war-threat-${threat.attackerId}`}
                aria-expanded={isOpen}
                aria-label={`${attackerName} savaş sebebi arıyor — ${getWarThreatHoldTooltip()}`}
                title={`${getWarThreatHoldTooltip()} · ${attackerName} (~${remainingDays}g)`}
                onMouseEnter={() => setHoveredOrHeldFlagKey(key)}
                onMouseLeave={() => {
                  clearFlagHold();
                  setHoveredOrHeldFlagKey((prev) => (prev === key ? null : prev));
                }}
                onFocus={() => setHoveredOrHeldFlagKey(key)}
                onBlur={() =>
                  setHoveredOrHeldFlagKey((prev) => (prev === key ? null : prev))
                }
                onPointerDown={() => handleFlagPointerDown(key)}
                onPointerUp={handleFlagPointerUpOrCancel}
                onPointerCancel={handleFlagPointerUpOrCancel}
                onClick={() => {
                  if (flagDidHoldRef.current) {
                    flagDidHoldRef.current = false;
                    return;
                  }
                  sound.playClick();
                  setHoveredOrHeldFlagKey(null);
                  setOpenAlertKey((prev) => (prev === key ? null : key));
                }}
                className={`group relative inline-flex items-center p-[3px] pr-2 rounded-[4px] border transition-transform active:scale-95 hover:scale-[1.04] cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.68)] ${
                  isOpen
                    ? 'border-[#f3d48c] ring-2 ring-rose-400/75 bg-gradient-to-b from-[#4c1a1e] to-[#1a0a0c]'
                    : 'border-rose-400/80 bg-gradient-to-b from-[#3d171a] via-[#1c0c0e] to-[#0f0809]'
                }`}
              >
                <div className="relative overflow-hidden rounded-[2px]">
                  <NationFlagCanvasBadge
                    nationId={attacker.id}
                    flagCode={attacker.flagCode}
                    color={attacker.color}
                    width={34}
                    height={22}
                  />
                  {/* Subtle justification progress hairline at flag bottom */}
                  <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-black/65">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-rose-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="-ml-1.5 z-10 w-4 h-4 rounded-[3px] bg-[#5c191c] border border-rose-300/80 flex items-center justify-center shadow"
                >
                  <Swords className="w-2.5 h-2.5 text-rose-100 animate-pulse" />
                </span>
              </button>

              {showTooltip && !isOpen && (
                <div
                  role="tooltip"
                  data-testid={`war-threat-hold-tooltip-${threat.attackerId}`}
                  className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-[55] whitespace-nowrap px-2 py-1 rounded-md bg-[#2a0c10]/98 border border-rose-400/85 text-[10.5px] font-extrabold text-rose-100 shadow-xl"
                >
                  {getWarThreatHoldTooltip()} · ~{remainingDays}g
                </div>
              )}
            </div>
          );
        })}

        {validOffers.map((offer) => {
          const sender = nations[offer.fromNationId];
          if (!sender) return null;
          const key = `offer:${offer.id}`;
          const isOpen = openAlertKey === key;
          const showTooltip = hoveredOrHeldFlagKey === key;
          const remainingDays = Math.max(1, offer.expiresTick - tick);
          const senderName = cleanNationName(sender.name);
          const shortTag = OFFER_KIND_SHORT_TAG[offer.kind];
          const isUrgentCall =
            offer.kind === 'CALL_TO_ARMS_DEFENSIVE' ||
            offer.kind === 'CALL_TO_ARMS_OFFENSIVE' ||
            offer.kind === 'TERRITORIAL_DEMAND';

          return (
            <div key={offer.id} className="relative flex flex-col items-center">
              <button
                type="button"
                data-testid={`diplomatic-offer-flag-${offer.fromNationId}`}
                aria-expanded={isOpen}
                aria-label={`${senderName}: ${OFFER_KIND_LABEL[offer.kind]} (${remainingDays} gün)`}
                title={`${senderName} · ${shortTag} (${remainingDays}g)`}
                onMouseEnter={() => setHoveredOrHeldFlagKey(key)}
                onMouseLeave={() => {
                  clearFlagHold();
                  setHoveredOrHeldFlagKey((prev) => (prev === key ? null : prev));
                }}
                onFocus={() => setHoveredOrHeldFlagKey(key)}
                onBlur={() =>
                  setHoveredOrHeldFlagKey((prev) => (prev === key ? null : prev))
                }
                onPointerDown={() => handleFlagPointerDown(key)}
                onPointerUp={handleFlagPointerUpOrCancel}
                onPointerCancel={handleFlagPointerUpOrCancel}
                onClick={() => {
                  if (flagDidHoldRef.current) {
                    flagDidHoldRef.current = false;
                    return;
                  }
                  sound.playClick();
                  setHoveredOrHeldFlagKey(null);
                  setOpenAlertKey((prev) => (prev === key ? null : key));
                }}
                className={`group relative inline-flex items-center p-[3px] pr-2 rounded-[4px] border transition-transform active:scale-95 hover:scale-[1.04] cursor-pointer shadow-[0_6px_16px_rgba(0,0,0,0.68)] ${
                  isOpen
                    ? 'border-[#f5d896] ring-2 ring-[#e0b86e]/70 bg-gradient-to-b from-[#493722] to-[#17120c]'
                    : isUrgentCall
                    ? 'border-amber-400/90 bg-gradient-to-b from-[#452414] via-[#1c110d] to-[#0f0a08]'
                    : 'border-[#caa15a]/80 bg-gradient-to-b from-[#33271a] via-[#17120d] to-[#0b0907]'
                }`}
              >
                <div className="relative overflow-hidden rounded-[2px]">
                  <NationFlagCanvasBadge
                    nationId={sender.id}
                    flagCode={sender.flagCode}
                    color={sender.color}
                    width={34}
                    height={22}
                  />
                </div>
                <span
                  aria-hidden="true"
                  className={`-ml-1.5 z-10 w-4 h-4 rounded-[3px] border flex items-center justify-center shadow ${getOfferCornerStyle(
                    offer.kind
                  )}`}
                >
                  {renderOfferCornerIcon(offer.kind)}
                </span>
              </button>

              {showTooltip && !isOpen && (
                <div
                  role="tooltip"
                  data-testid={`offer-flag-tooltip-${offer.fromNationId}`}
                  className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-[55] whitespace-nowrap px-2 py-1 rounded-md bg-[#16110c]/98 border border-[#caa15a]/75 text-[10.5px] font-bold text-[#f5ecd9] shadow-xl"
                >
                  {senderName} · <span className="text-[#e0b86e]">{shortTag}</span> ({remainingDays}g)
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Expanded War-Threat Commander Briefing HUD Card */}
      {activeThreat && (() => {
        const attacker = nations[activeThreat.attackerId];
        if (!attacker) return null;
        const remainingDays = Math.max(1, activeThreat.readyTick - tick);
        const totalDays = Math.max(1, activeThreat.durationDays);
        const progressPct = Math.min(
          100,
          Math.max(4, Math.round(((tick - activeThreat.startedTick) / totalDays) * 100))
        );
        const attackerName = cleanNationName(attacker.name);
        return (
          <aside
            role="dialog"
            aria-label={`${attackerName} savaş tehdidi`}
            data-testid="war-threat-hud-card"
            className="hud-diplomatic-alert-card relative z-[46] w-[min(calc(100vw-20px),350px)] [@media(max-height:540px)]:w-[min(calc(100vw-24px),440px)] max-h-[calc(100dvh-105px)] overflow-y-auto overscroll-contain rounded-xl bg-gradient-to-b from-[#251013]/98 to-[#12090a]/98 border border-rose-500/75 shadow-[0_18px_40px_rgba(0,0,0,0.78)] text-[#faf3e3]"
          >
            <div className="aoh3-panel-title px-3 py-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="aoh3-panel-title-text truncate">
                  Savaş Tehdidi · ~{remainingDays} gün
                </span>
              </div>
              <button
                type="button"
                aria-label="Savaş tehdidi penceresini kapat"
                onClick={() => {
                  sound.playClick();
                  setOpenAlertKey(null);
                }}
                className="aoh3-panel-close cursor-pointer shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>

            <div className="p-3 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <NationFlagCanvasBadge
                  nationId={attacker.id}
                  flagCode={attacker.flagCode}
                  color={attacker.color}
                  width={40}
                  height={27}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-extrabold text-rose-200">
                    {attackerName}
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#f7ebd4] font-semibold">
                    {getWarThreatHudBriefing(attacker.name)}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-rose-200/85 font-mono-num">
                  <span>Savaş Sebebi Hazırlığı</span>
                  <span>
                    %{progressPct} · ~{remainingDays} gün kaldı
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/55 border border-rose-500/30 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  data-testid={`incoming-war-threat-diplomacy-${activeThreat.attackerId}`}
                  onClick={() => {
                    sound.playClick();
                    setOpenAlertKey(null);
                    onInspectNation(attacker.id);
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 border border-rose-300/60 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ScrollText className="w-3.5 h-3.5 shrink-0" />
                  <span>Diplomasiye Bak</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    setOpenAlertKey(null);
                  }}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#241b14] hover:bg-[#31251b] border border-[#caa15a]/45 text-[#f3ead7] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Savaşa Hazırlan</span>
                </button>
              </div>
            </div>
          </aside>
        );
      })()}

      {/* Expanded Diplomatic Offer Decision HUD Card */}
      {activeOffer && activeAcceptPreview && (() => {
        const sender = nations[activeOffer.fromNationId];
        if (!sender) return null;
        const personality = resolveNationAiPersonality(sender, territories);
        const personalityMeta = AI_PERSONALITY_META[personality];
        const remainingDays = Math.max(1, activeOffer.expiresTick - tick);
        const senderName = cleanNationName(sender.name);

        return (
          <aside
            role="dialog"
            aria-label="Gelen diplomatik teklif"
            data-testid="diplomatic-offer-banner"
            className="hud-diplomatic-alert-card relative z-[46] w-[min(calc(100vw-20px),360px)] [@media(max-height:540px)]:w-[min(calc(100vw-24px),460px)] max-h-[calc(100dvh-105px)] overflow-y-auto overscroll-contain rounded-xl bg-gradient-to-b from-[#1f1710]/98 to-[#110d09]/98 border border-[#caa15a]/75 shadow-[0_18px_40px_rgba(0,0,0,0.78)] text-[#f3ead7]"
          >
            <div className="aoh3-panel-title px-3 py-1.5 rounded-t-[11px] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Handshake className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                <span className="aoh3-panel-title-text truncate">
                  {OFFER_KIND_LABEL[activeOffer.kind]}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-num text-[10px] font-bold text-[#e0b86e]">
                  {remainingDays}g
                </span>
                <button
                  type="button"
                  aria-label="Teklifi simgeye küçült"
                  onClick={() => {
                    sound.playClick();
                    setOpenAlertKey(null);
                  }}
                  className="aoh3-panel-close cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>

            <div className="p-3 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <NationFlagCanvasBadge
                  nationId={sender.id}
                  flagCode={sender.flagCode}
                  color={sender.color}
                  width={38}
                  height={25}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs font-extrabold text-[#f5ecd9]">
                    <span className="break-words">{senderName}</span>
                    <span className="text-[10px] font-medium text-[#b9aa92] shrink-0">
                      · {personalityMeta.shortLabel}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-[#ded2bd] mt-0.5">
                    {activeOffer.message}
                    {(activeOffer.kind === 'TRIBUTE_GIFT' ||
                      activeOffer.kind === 'MILITARY_ACCESS') &&
                    activeOffer.goldGift ? (
                      <strong className="text-[#e0b86e] font-mono-num">
                        {' '}
                        (+{activeOffer.goldGift.toLocaleString('tr-TR')} Altın)
                      </strong>
                    ) : null}
                  </p>
                </div>
              </div>

              {/* Press-and-hold / hover preview box for "Kabul Et" */}
              <div className="relative">
                {showAcceptPreview && (
                  <div
                    role="tooltip"
                    data-testid="accept-offer-preview-tooltip"
                    className="mb-2 p-2.5 rounded-xl bg-[#0e1510]/98 border border-emerald-500/55 shadow-2xl space-y-1.5 text-[11px]"
                  >
                    <div className="font-extrabold text-emerald-300 flex items-center justify-between gap-2">
                      <span>{activeAcceptPreview.title}</span>
                    </div>
                    <div className="text-[#f3ead7] font-semibold leading-snug">
                      {activeAcceptPreview.headline}
                    </div>
                    <ul className="space-y-1 text-[10.5px]">
                      {activeAcceptPreview.effects.map((eff, i) => (
                        <li
                          key={i}
                          className={`flex items-start gap-1.5 ${
                            eff.tone === 'positive'
                              ? 'text-emerald-300'
                              : eff.tone === 'warning'
                              ? 'text-amber-300'
                              : 'text-[#d8cbb5]'
                          }`}
                        >
                          <span className="mt-1 w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                          <span>{eff.label}</span>
                        </li>
                      ))}
                    </ul>
                    {activeAcceptPreview.quotaBlockedReason && (
                      <div className="text-[10px] font-bold text-rose-300 pt-0.5 border-t border-rose-500/30">
                        {activeAcceptPreview.quotaBlockedReason}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-stretch">
                  <button
                    type="button"
                    data-testid="diplomatic-offer-accept"
                    onMouseEnter={() => setShowAcceptPreview(true)}
                    onMouseLeave={() => {
                      clearAcceptHold();
                      setShowAcceptPreview(false);
                    }}
                    onFocus={() => setShowAcceptPreview(true)}
                    onBlur={() => setShowAcceptPreview(false)}
                    onPointerDown={handleAcceptPointerDown}
                    onPointerUp={handleAcceptPointerUpOrCancel}
                    onPointerCancel={handleAcceptPointerUpOrCancel}
                    onClick={() => {
                      if (acceptDidHoldRef.current) {
                        acceptDidHoldRef.current = false;
                        return;
                      }
                      setShowAcceptPreview(false);
                      onRespondOffer(true, activeOffer.id);
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Kabul Et</span>
                  </button>

                  <button
                    type="button"
                    data-testid="diplomatic-offer-preview-toggle"
                    aria-label="Kabul edince elde edilecekleri göster"
                    aria-pressed={showAcceptPreview}
                    title="Kabul ederseniz elde edecekleriniz"
                    onClick={() => {
                      sound.playClick();
                      setShowAcceptPreview((v) => !v);
                    }}
                    className={`min-h-[40px] px-2.5 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                      showAcceptPreview
                        ? 'bg-emerald-900/70 border-emerald-400/70 text-emerald-200'
                        : 'bg-[#1a1510] hover:bg-[#271f17] border-[#caa15a]/45 text-[#e0b86e]'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    data-testid="diplomatic-offer-decline"
                    onClick={() => onRespondOffer(false, activeOffer.id)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#221a14] hover:bg-rose-950/85 border border-[#caa15a]/35 hover:border-rose-500/60 text-[#e8dcc4] hover:text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>Reddet</span>
                  </button>
                </div>

                <div className="mt-1.5 text-[10px] text-[#a79880] text-center">
                  Kazançları görmek için <strong>Kabul Et</strong> üzerine gelin veya basılı tutun
                </div>
              </div>
            </div>
          </aside>
        );
      })()}
    </div>
  );
};
