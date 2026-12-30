import React, { useMemo, useState } from 'react';
import {
  Clock,
  Handshake,
  MapPin,
  X,
} from 'lucide-react';
import type { AoH3PaintedEmblemId } from '../common/AoH3PaintedEmblem';
import { CrispHudBadge, mapEmblemIdToCrispBadgeId } from '../common/CrispHudBadge';
import { ensureNationRulerState } from '../../engine/dynastyAndSuccessionEngine';
import { formatGameDate } from '../../engine/simulationEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { useAiDiplomacyStore } from '../../store/useAiDiplomacyStore';
import type {
  DiplomaticOfferKind,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { getRulerPortraitAsset } from '../common/rulerPortraitArtwork';
import type {
  ParchmentAlertItem,
  ParchmentAlertSummary,
} from './ImperialParchmentHub';

interface AoH3TopLeftFlagNotificationsProps {
  open: boolean;
  hasActiveWar?: boolean;
  summary: ParchmentAlertSummary;
  playerNation: Nation | undefined;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  gameMode: GameModeId;
  tick: number;
  onRespondOffer: (accept: boolean, offerId?: string) => void;
  onDismissIncident: (key: string) => void;
  onDismissEnemyWarJustification: () => void;
  onInspectNation: (nationId: string) => void;
  onOpenCasusBelliChoice: (justificationId: string) => void;
}

function getAoH3ProposalHeaderTitle(item: ParchmentAlertItem, senderName: string): string {
  if (item.kind === 'DIPLOMATIC_OFFER' && item.offer) {
    const kind: DiplomaticOfferKind = item.offer.kind;
    switch (kind) {
      case 'NON_AGGRESSION': return `Şununla Saldırmazlık Paktı imzala: ${senderName}`;
      case 'DEFENSIVE_PACT': return `Şununla Savunma Paktı imzala: ${senderName}`;
      case 'TRADE': return `Şununla Ticaret Anlaşması imzala: ${senderName}`;
      case 'TRIBUTE_GIFT': return `İyi Niyet Hediyesi Teklifi: ${senderName}`;
      case 'MILITARY_ACCESS': return `Şununla Kara Geçiş İzni imzala: ${senderName}`;
      case 'OFFENSIVE_PACT': return `Şununla Ortak Taarruz Paktı imzala: ${senderName}`;
      case 'CALL_TO_ARMS_DEFENSIVE':
      case 'CALL_TO_ARMS_OFFENSIVE': return `Müttefik Savaşa Çağrısı: ${senderName}`;
      case 'TERRITORIAL_DEMAND': return `Toprak Ültimatomu: ${senderName}`;
    }
  }
  if (item.kind === 'DIPLOMATIC_INCIDENT') {
    return item.id.includes('INSULT')
      ? `Diplomatik Hakaret Notası: ${senderName}`
      : `${senderName} sizinle ilişkilerini düşürmeye başladı`;
  }
  if (item.kind === 'ENEMY_WAR_JUSTIFICATION') return `Sınırda Savaş Hazırlığı Tehdidi: ${senderName}`;
  if (item.kind === 'PLAYER_WAR_JUSTIFICATION') return `Savaş Sebebi (Casus Belli) Hazır: ${senderName}`;
  return item.title;
}

function getFlagAlertEmblemId(item: ParchmentAlertItem): AoH3PaintedEmblemId {
  if (item.kind === 'DIPLOMATIC_INCIDENT') {
    return item.id.includes('INSULT') ? 'insult' : 'damage_relations';
  }
  if (item.kind === 'ENEMY_WAR_JUSTIFICATION' || item.kind === 'PLAYER_WAR_JUSTIFICATION') {
    return 'war';
  }
  if (item.kind === 'DIPLOMATIC_OFFER' && item.offer) {
    switch (item.offer.kind) {
      case 'TRADE': return 'trade';
      case 'NON_AGGRESSION': return 'non_aggression';
      case 'DEFENSIVE_PACT': return 'defensive_pact';
      case 'OFFENSIVE_PACT': return 'offensive_pact';
      case 'CALL_TO_ARMS_DEFENSIVE':
      case 'CALL_TO_ARMS_OFFENSIVE':
      case 'TERRITORIAL_DEMAND': return 'war';
      default: return 'improve_relations';
    }
  }
  return 'notif_scroll';
}

export const AoH3TopLeftFlagNotifications: React.FC<
  AoH3TopLeftFlagNotificationsProps
> = ({
  open,
  hasActiveWar = false,
  summary,
  playerNation,
  playerNationId,
  nations,
  territories,
  relations,
  gameMode,
  tick,
  onRespondOffer,
  onDismissIncident,
  onDismissEnemyWarJustification,
  onInspectNation,
  onOpenCasusBelliChoice,
}) => {
  const dismissStorageKey = `aoh3_dismissed_flag_alerts:${gameMode}:${playerNationId}`;
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [locallyDismissedIds, setLocallyDismissedIds] = useState<
    Record<string, boolean>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.sessionStorage?.getItem(dismissStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const customPlayerRulerName = useAiDiplomacyStore(
    (s) => s.customPlayerRulerName
  );

  // Filter for AoH3 top-left flag notifications: diplomatic offers, relation drops/insults,
  // enemy war preparations, and ready casus belli — auto-expiring after 18–22 days if unopened.
  const flagAlerts = useMemo(() => {
    const combined = [...summary.items, ...(summary.incidentAlerts ?? [])];
    const seenIds = new Set<string>();
    const seenIncidentNations = new Set<string>();
    return combined.filter((item) => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      if (locallyDismissedIds[item.id]) return false;
      if (!item.flagNationId || !nations[item.flagNationId]) return false;
      const maxAgeDays = item.kind === 'DIPLOMATIC_INCIDENT' ? 18 : 22;
      if (
        item.incidentTick !== undefined &&
        tick - item.incidentTick > maxAgeDays
      ) {
        return false;
      }
      if (item.kind === 'DIPLOMATIC_OFFER') {
        if (!item.offer || item.offer.expiresTick <= tick) return false;
        if (
          item.offer.createdTick !== undefined &&
          tick - item.offer.createdTick > maxAgeDays
        ) {
          return false;
        }
        return true;
      }
      if (item.kind === 'DIPLOMATIC_INCIDENT') {
        if (seenIncidentNations.has(item.flagNationId)) return false;
        seenIncidentNations.add(item.flagNationId);
        return true;
      }
      if (item.kind === 'ENEMY_WAR_JUSTIFICATION') {
        return true;
      }
      if (
        item.kind === 'PLAYER_WAR_JUSTIFICATION' &&
        item.justification?.status === 'READY'
      ) {
        if (tick - item.justification.readyTick > maxAgeDays) {
          return false;
        }
        return true;
      }
      return false;
    });
  }, [summary.items, summary.incidentAlerts, locallyDismissedIds, nations, tick]);

  const provinceCountByNation = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const terr of Object.values(territories)) {
      if (terr?.ownerId) {
        counts[terr.ownerId] = (counts[terr.ownerId] || 0) + 1;
      }
    }
    return counts;
  }, [territories]);

  if (!open || !playerNation || flagAlerts.length === 0) {
    return null;
  }

  const activeAlert =
    flagAlerts.find((a) => a.id === selectedAlertId) || null;

  const senderRaw =
    activeAlert?.flagNationId ? nations[activeAlert.flagNationId] : null;
  const senderNation = senderRaw
    ? ensureNationRulerState(senderRaw, gameMode, tick)
    : null;
  const ensuredPlayer = ensureNationRulerState(playerNation, gameMode, tick);

  const senderName = senderNation
    ? cleanNationName(senderNation.name)
    : 'Yabancı Devlet';
  const playerName = cleanNationName(ensuredPlayer.name);

  const senderRulerName =
    senderNation?.ruler?.name || `${senderName} Lideri`;
  const playerRulerName =
    customPlayerRulerName.trim() ||
    ensuredPlayer.ruler?.name ||
    `${playerName} Lideri`;

  const senderPortrait =
    senderNation && senderNation.ruler
      ? getRulerPortraitAsset({
          nationId: senderNation.id,
          dynastyName: senderNation.ruler.dynastyName,
          rulerName: senderNation.ruler.name,
          rulerTitle: senderNation.ruler.title,
          isElected: senderNation.ruler.isElected,
          primaryCulture: senderNation.primaryCulture,
          stateReligion: senderNation.stateReligion,
          ideology: senderNation.ideology,
          gameMode,
        })
      : null;

  const playerPortrait = ensuredPlayer.ruler
    ? getRulerPortraitAsset({
        nationId: ensuredPlayer.id,
        dynastyName: ensuredPlayer.ruler.dynastyName,
        rulerName: playerRulerName,
        rulerTitle: ensuredPlayer.ruler.title,
        isElected: ensuredPlayer.ruler.isElected,
        primaryCulture: ensuredPlayer.primaryCulture,
        stateReligion: ensuredPlayer.stateReligion,
        ideology: ensuredPlayer.ideology,
        gameMode,
      })
    : null;

  const relationObj = senderNation
    ? Object.values(relations).find(
        (r) =>
          (r.nationA === playerNationId && r.nationB === senderNation.id) ||
          (r.nationB === playerNationId && r.nationA === senderNation.id)
      )
    : undefined;
  const relationScore = Math.round(relationObj?.score ?? 0);
  const improveLockUntil = relationObj?.improveLockedUntilTick ?? 0;
  const lockedBySender =
    !relationObj?.improveLockedByNationId ||
    relationObj.improveLockedByNationId === senderNation?.id;
  const improveLockRemDays =
    lockedBySender && improveLockUntil > tick
      ? Math.max(1, improveLockUntil - tick)
      : 0;
  const aiDamageRemDays =
    relationObj?.aiDamageRelationsUntilTick &&
    relationObj.aiDamageRelationsUntilTick > tick
      ? Math.max(1, relationObj.aiDamageRelationsUntilTick - tick)
      : 0;

  const senderProvs = senderNation
    ? provinceCountByNation[senderNation.id] || 0
    : 0;
  const playerProvs = provinceCountByNation[playerNationId] || 0;

  const handleDismissCurrent = (alertItem: ParchmentAlertItem) => {
    if (alertItem.kind === 'DIPLOMATIC_INCIDENT') {
      const incidentKey = alertItem.id.replace(/^incident:/, '');
      onDismissIncident(incidentKey);
    } else if (alertItem.kind === 'ENEMY_WAR_JUSTIFICATION') {
      onDismissEnemyWarJustification();
    }
    setLocallyDismissedIds((prev) => {
      const next = { ...prev, [alertItem.id]: true };
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage?.setItem(dismissStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
    setSelectedAlertId(null);
  };

  return (
    <>
      {/* Top-Left AoH3 Dropped Country Flag Bar (shifts below LiveWarHudBadges when at war so peace button is never covered) */}
      <div
        data-testid="aoh3-topleft-flag-notifications"
        className={`hud-country-notification-stack fixed top-[54px] left-[86px] sm:left-[96px] z-[42] max-w-[calc(100vw-98px)] pointer-events-none ${
          hasActiveWar ? 'has-active-war translate-y-[54px]' : ''
        }`}
      >
        <div className="flex items-center gap-2 pt-2.5 pb-1 w-fit max-w-full overflow-x-auto no-scrollbar pointer-events-auto">
        {flagAlerts.slice(0, 5).map((item) => {
          const nation = item.flagNationId ? nations[item.flagNationId] : null;
          if (!nation) return null;
          const isHostile =
            item.kind === 'DIPLOMATIC_INCIDENT' ||
            item.kind === 'ENEMY_WAR_JUSTIFICATION' ||
            item.kind === 'PLAYER_WAR_JUSTIFICATION' ||
            (item.kind === 'DIPLOMATIC_OFFER' &&
              item.offer?.kind === 'TERRITORIAL_DEMAND');
          const emblemId = getFlagAlertEmblemId(item);
          const isGift =
            item.kind === 'DIPLOMATIC_OFFER' &&
            item.offer?.kind === 'TRIBUTE_GIFT';
          const isSelected = selectedAlertId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`aoh3-flag-notif-${item.id}`}
              title={`${cleanNationName(nation.name)}: ${item.title}`}
              onClick={() => {
                sound.playClick();
                setSelectedAlertId((prev) =>
                  prev === item.id ? null : item.id
                );
              }}
              className={`group relative shrink-0 flex items-center gap-1 p-0.5 bg-transparent border-0 transition-transform cursor-pointer drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)] hover:-translate-y-0.5 ${
                isSelected ? 'scale-105' : ''
              }`}
            >
              {/* Frameless Floating Country Flag */}
              <div
                className={`rounded-[3px] overflow-hidden border shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
                  isSelected
                    ? 'border-[#f3d48c] ring-2 ring-[#e0b86e]/70'
                    : isHostile
                    ? 'border-rose-400/85'
                    : 'border-[#d6b26f]/75'
                }`}
              >
                <NationFlagCanvasBadge
                  nationId={nation.id}
                  flagCode={nation.flagCode}
                  color={nation.color}
                  width={34}
                  height={22}
                />
              </div>

              {/* Floating Crisp Diplomatic Action Badge */}
              <CrispHudBadge
                id={mapEmblemIdToCrispBadgeId(emblemId)}
                size="xs"
                className={`shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                  isGift ? '!border-emerald-400/85' : ''
                }`}
              />
            </button>
          );
        })}
        </div>
      </div>

      {/* Centered AoH3 Diplomatic Notification Modal */}
      {activeAlert && senderNation && (
        <div
          data-testid="aoh3-diplomatic-flag-modal"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[78] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-2 sm:p-3 pointer-events-auto"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-[540px] [@media(max-height:540px)]:max-w-[680px] max-h-[94dvh] flex flex-col rounded-xl bg-[#16151c]/98 border-2 border-[#5c4938] shadow-[0_24px_70px_rgba(0,0,0,0.92)] text-[#f3ead7] overflow-hidden"
          >
            {/* Top Header Bar */}
            <div className="px-3 sm:px-3.5 py-2 [@media(max-height:540px)]:py-1.5 bg-gradient-to-r from-[#2e1a1e] via-[#3c2026] to-[#26171b] border-b border-[#634b3a] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <CrispHudBadge
                  id={mapEmblemIdToCrispBadgeId(getFlagAlertEmblemId(activeAlert))}
                  size="sm"
                />
                <h3 className="text-xs sm:text-sm font-extrabold text-[#faf3e3] leading-snug break-words">
                  {getAoH3ProposalHeaderTitle(activeAlert, senderName)}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Bildirimi kapat"
                data-testid="aoh3-diplomatic-modal-close-btn"
                onClick={() => {
                  sound.playClick();
                  if (
                    activeAlert.kind === 'PLAYER_WAR_JUSTIFICATION' ||
                    activeAlert.kind === 'ENEMY_WAR_JUSTIFICATION'
                  ) {
                    handleDismissCurrent(activeAlert);
                  } else {
                    setSelectedAlertId(null);
                  }
                }}
                className="w-7 h-7 rounded hover:bg-black/40 text-[#cbbba0] hover:text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Sub-header Bar: Left Country Name | Flags + Scroll | Right Country Name */}
            <div className="px-3 sm:px-4 py-1.5 [@media(max-height:540px)]:py-1 bg-[#121117] border-b border-[#342c26] grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-xs sm:text-sm font-bold shrink-0">
              <div className="text-left text-[#f3ead7] leading-tight break-words min-w-0">
                {senderName}
              </div>
              <div className="flex items-center justify-center gap-2 shrink-0">
                <NationFlagCanvasBadge
                  nationId={senderNation.id}
                  flagCode={senderNation.flagCode}
                  color={senderNation.color}
                  width={30}
                  height={20}
                />
                <CrispHudBadge id="scroll" size="xs" />
                <NationFlagCanvasBadge
                  nationId={ensuredPlayer.id}
                  flagCode={ensuredPlayer.flagCode}
                  color={ensuredPlayer.color}
                  width={30}
                  height={20}
                />
              </div>
              <div className="text-right text-[#f3ead7] leading-tight break-words min-w-0">
                {playerName}
              </div>
            </div>

            {/* Scrollable Comparison Body + Full-Width Readable Message Box */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] bg-[#181720] px-3 sm:px-4 py-3 [@media(max-height:540px)]:py-2 space-y-2.5 [@media(max-height:540px)]:space-y-2">
              <div className="grid grid-cols-[92px_minmax(0,1fr)_92px] sm:grid-cols-[120px_minmax(0,1fr)_120px] [@media(max-height:540px)]:grid-cols-[88px_minmax(0,1fr)_88px] gap-2 sm:gap-3 items-start">
                {/* Left Column: Sender Leader Portrait & Full Name */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-[88px] h-[112px] sm:w-[114px] sm:h-[144px] [@media(max-height:540px)]:w-[74px] [@media(max-height:540px)]:h-[94px] rounded border border-[#5a4a38] bg-[#0e131f] overflow-hidden shadow-md">
                    {senderPortrait ? (
                      <img
                        src={senderPortrait.src}
                        alt={senderRulerName}
                        style={{ objectPosition: senderPortrait.objectPosition }}
                        className={`w-full h-full object-cover ${
                          senderPortrait.imageClassName || ''
                        }`}
                      />
                    ) : null}
                  </div>
                  <div className="mt-1.5 text-[11px] sm:text-xs font-semibold text-[#e2d8c5] leading-tight break-words max-w-full">
                    {senderRulerName}
                  </div>
                </div>

                {/* Center Column: Relation Score, Province Counts, Gold / Date */}
                <div className="flex flex-col justify-center space-y-2 [@media(max-height:540px)]:space-y-1.5 text-xs min-w-0 self-center">
                  {/* Row 1: Görüş (Relation) */}
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded bg-[#121118] border border-[#2f2924]">
                    <Handshake className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e0b86e] shrink-0" />
                    <span className="font-semibold text-[#d8cbb5] text-center">
                      Görüş:{' '}
                      <strong
                        className={
                          relationScore >= 0
                            ? 'text-emerald-300 font-mono-num'
                            : 'text-rose-300 font-mono-num'
                        }
                      >
                        {relationScore > 0 ? `+${relationScore}` : relationScore}
                      </strong>
                    </span>
                    <span className="w-3.5 sm:w-4 shrink-0" />
                  </div>

                  {/* Row 2: Province Comparison */}
                  <div className="grid grid-cols-2 items-center px-2.5 py-1.5 rounded bg-[#121118] border border-[#2f2924] font-mono-num">
                    <div className="flex items-center gap-1.5 justify-start border-r border-[#352e28] pr-2">
                      <MapPin className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                      <span className="font-bold text-[#faf3e3]">
                        {senderProvs}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-end pl-2">
                      <span className="font-bold text-[#faf3e3]">
                        {playerProvs}
                      </span>
                      <MapPin className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                    </div>
                  </div>

                  {/* Row 3: Date or Gold Gift (no truncate clipping) */}
                  <div className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-[#121118] border border-[#2f2924] text-[11px] sm:text-xs">
                    <Clock className="w-3.5 h-3.5 text-[#b9aa90] shrink-0" />
                    <span className="text-[#e5dac6] font-semibold text-center leading-tight break-words">
                      {activeAlert.offer?.goldGift
                        ? `+${activeAlert.offer.goldGift.toLocaleString('tr-TR')} Altın Hediye`
                        : formatGameDate(tick, gameMode)}
                    </span>
                  </div>
                </div>

                {/* Right Column: Player Leader Portrait & Full Custom Ruler Name */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-[88px] h-[112px] sm:w-[114px] sm:h-[144px] [@media(max-height:540px)]:w-[74px] [@media(max-height:540px)]:h-[94px] rounded border border-[#5a4a38] bg-[#0e131f] overflow-hidden shadow-md">
                    {playerPortrait ? (
                      <img
                        src={playerPortrait.src}
                        alt={playerRulerName}
                        style={{ objectPosition: playerPortrait.objectPosition }}
                        className={`w-full h-full object-cover ${
                          playerPortrait.imageClassName || ''
                        }`}
                      />
                    ) : null}
                  </div>
                  <div className="mt-1.5 text-[11px] sm:text-xs font-semibold text-[#f3d48c] leading-tight break-words max-w-full">
                    {playerRulerName}
                  </div>
                </div>
              </div>

              {/* Full-Width Message Box — zero line-clamp clipping in portrait or landscape */}
              <div
                data-testid="aoh3-diplomatic-modal-message"
                className="px-3 py-2 rounded-lg bg-[#121118]/90 border border-[#2f2924] text-xs sm:text-[12.5px] text-[#e5dac6] text-center leading-relaxed break-words space-y-1"
              >
                <div>{activeAlert.subtitle}</div>
                {activeAlert.kind === 'DIPLOMATIC_INCIDENT' && aiDamageRemDays > 0 && (
                  <div className="text-[11px] font-semibold text-amber-300">
                    Aktif ilişki düşürme ({aiDamageRemDays} gün kaldı) · Karşı elçi (+İlişki) açık
                  </div>
                )}
                {activeAlert.kind === 'DIPLOMATIC_INCIDENT' && improveLockRemDays > 0 && (
                  <div className="text-[11px] font-semibold text-rose-300">
                    Hakaret soğuması: Normal elçi {improveLockRemDays} gün kapalı · Hediye gönderebilir veya yanıt verebilirsiniz
                  </div>
                )}
              </div>
            </div>

            {/* Bottom 2-Button Action Bar (Geri çevir | Kabul et) */}
            <div className="p-2.5 [@media(max-height:540px)]:p-2 bg-[#121117] border-t border-[#342c26] grid grid-cols-2 gap-2.5 shrink-0">
              {activeAlert.kind === 'DIPLOMATIC_OFFER' && activeAlert.offer ? (
                <>
                  <button
                    type="button"
                    data-testid="aoh3-offer-reject-btn"
                    onClick={() => {
                      sound.playClick();
                      onRespondOffer(false, activeAlert.offer?.id);
                      setSelectedAlertId(null);
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-[#232631] hover:bg-[#2f3342] border border-[#4a4f62] text-xs sm:text-sm font-bold text-[#e2e8f0] transition-colors cursor-pointer"
                  >
                    Geri çevir
                  </button>
                  <button
                    type="button"
                    data-testid="aoh3-offer-accept-btn"
                    onClick={() => {
                      sound.playClick();
                      onRespondOffer(true, activeAlert.offer?.id);
                      setSelectedAlertId(null);
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-[#273142] hover:bg-[#334159] border border-[#64748b] text-xs sm:text-sm font-bold text-[#f8fafc] transition-colors cursor-pointer"
                  >
                    Kabul et
                  </button>
                </>
              ) : activeAlert.kind === 'PLAYER_WAR_JUSTIFICATION' &&
                activeAlert.justification ? (
                <>
                  <button
                    type="button"
                    data-testid="aoh3-casus-belli-later-btn"
                    onClick={() => {
                      sound.playClick();
                      handleDismissCurrent(activeAlert);
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-[#232631] hover:bg-[#2f3342] border border-[#4a4f62] text-xs sm:text-sm font-bold text-[#e2e8f0] cursor-pointer"
                  >
                    Daha Sonra
                  </button>
                  <button
                    type="button"
                    data-testid="aoh3-casus-belli-choose-btn"
                    onClick={() => {
                      sound.playClick();
                      const justId = activeAlert.justification?.id;
                      handleDismissCurrent(activeAlert);
                      if (justId) {
                        onOpenCasusBelliChoice(justId);
                      }
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-rose-900/80 hover:bg-rose-800 border border-rose-400/70 text-xs sm:text-sm font-bold text-rose-100 cursor-pointer"
                  >
                    Savaş Gerekçesi Seç
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="aoh3-incident-dismiss-btn"
                    onClick={() => {
                      sound.playClick();
                      handleDismissCurrent(activeAlert);
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-[#232631] hover:bg-[#2f3342] border border-[#4a4f62] text-xs sm:text-sm font-bold text-[#e2e8f0] cursor-pointer"
                  >
                    Görmezden Gel
                  </button>
                  <button
                    type="button"
                    data-testid="aoh3-incident-inspect-btn"
                    onClick={() => {
                      sound.playClick();
                      const targetId = activeAlert.flagNationId;
                      handleDismissCurrent(activeAlert);
                      if (targetId) {
                        onInspectNation(targetId);
                      }
                    }}
                    className="min-h-[40px] [@media(max-height:540px)]:min-h-[36px] py-2 [@media(max-height:540px)]:py-1.5 px-3 rounded bg-[#273142] hover:bg-[#334159] border border-[#64748b] text-xs sm:text-sm font-bold text-[#f8fafc] cursor-pointer"
                  >
                    {improveLockRemDays > 0 ? 'Diplomasiyi Aç' : 'İlişkileri Geliştir'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
