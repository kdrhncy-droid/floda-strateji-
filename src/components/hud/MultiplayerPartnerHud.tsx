import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Compass,
  Handshake,
  Lock,
  LogOut,
  MessageSquare,
  Radio,
  RefreshCw,
  Save,
  Send,
  WifiOff,
  X,
} from 'lucide-react';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { multiplayerClient } from '../../multiplayer/multiplayerClient';
import {
  buildOnlineCampaignSave,
  saveOnlineCampaignToIdb,
  triggerOnlineSaveDownload,
} from '../../multiplayer/onlineSaveManager';
import {
  PartnerDiplomacyOffer,
  PartnerDiplomacyOfferType,
} from '../../multiplayer/protocol';
import { useGameStore } from '../../store/useGameStore';
import { useMultiplayerStore } from '../../store/useMultiplayerStore';
import { sound } from '../../utils/soundEngine';

const OFFER_TYPE_LABELS: Record<PartnerDiplomacyOfferType, string> = {
  ALLIANCE: 'Savunma İttifakı Teklifi',
  TRADE: 'Ticaret Antlaşması Teklifi',
  MILITARY_ACCESS: 'Askerî Geçiş Hakkı Teklifi',
  NON_AGGRESSION: 'Saldırmazlık Paktı Teklifi',
  PEACE: 'Barış Antlaşması Teklifi',
  GIFT: 'Hazine Desteği Gönderimi',
};

function getPartnerOfferTitle(offer: PartnerDiplomacyOffer): string {
  if (offer.type === 'ALLIANCE' && offer.allianceType === 'OFFENSIVE') {
    return 'Tam İttifak (Saldırı Paktı) Teklifi';
  }
  return OFFER_TYPE_LABELS[offer.type];
}

export const MultiplayerPartnerHud: React.FC = () => {
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);
  const hasRoom = useMultiplayerStore((s) => Boolean(s.room));
  if (!isInOnlineMatch || !hasRoom) return null;
  return <MultiplayerPartnerHudActive />;
};

const MultiplayerPartnerHudActive: React.FC = () => {
  const {
    isInOnlineMatch,
    room,
    seat,
    partnerNationId,
    connectionStatus,
    chatMessages,
    unreadChatCount,
    isChatOpen,
    activeMapPing,
    pendingPartnerOffer,
    setChatOpen,
    triggerFocusCoords,
  } = useMultiplayerStore();

  const nations = useGameStore((s) => s.nations);
  const territories = useGameStore((s) => s.territories);
  const selectedTerritoryId = useGameStore((s) => s.selectedTerritoryId);
  const playerNationId = useGameStore((s) => s.playerNationId);

  const [chatDraft, setChatDraft] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isChatOpen, chatMessages.length]);

  if (!isInOnlineMatch || !room) return null;

  const partnerSeat = seat === 'HOST' ? room.guest : room.host;
  const partnerNation = partnerNationId ? nations[partnerNationId] : undefined;
  const partnerCapital = partnerNation?.capitalTerritoryId
    ? territories[partnerNation.capitalTerritoryId]
    : undefined;
  const isPartnerOffline =
    room.pausedReason === 'PARTNER_DISCONNECTED' ||
    (partnerSeat ? !partnerSeat.connected : false);
  const isReconnecting = connectionStatus === 'RECONNECTING';

  const handleFocusPartner = () => {
    sound.playSelectTerritory();
    if (partnerCapital?.centroid) {
      triggerFocusCoords(partnerCapital.centroid);
    }
  };

  const handlePingSelected = () => {
    sound.playSelectTerritory();
    const targetTerr =
      (selectedTerritoryId && territories[selectedTerritoryId]) ||
      (nations[playerNationId]?.capitalTerritoryId
        ? territories[nations[playerNationId].capitalTerritoryId]
        : undefined);
    if (targetTerr?.centroid) {
      multiplayerClient.sendMapPing(
        targetTerr.centroid,
        targetTerr.name.replace(/^★\s*/, '')
      );
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    multiplayerClient.sendChat(chatDraft);
    setChatDraft('');
  };

  const handleSendGift = () => {
    sound.playCoin();
    multiplayerClient.sendPartnerGift(500);
  };

  const handleSaveOnlineCampaign = async () => {
    const s = useGameStore.getState();
    const mp = useMultiplayerStore.getState();
    if (!mp.room || !mp.yourNationId) return;
    const save = buildOnlineCampaignSave({
      room: mp.room,
      yourNationId: mp.yourNationId,
      partnerNationId: mp.partnerNationId || '',
      gameMode: s.gameMode,
      worldSeed: s.worldSeed,
      tick: s.tick,
      hour: s.hour,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      movements: s.movements,
      seaArmies: s.seaArmies,
      navalFleets: s.navalFleets,
      navalBattles: s.navalBattles,
      newsEvents: s.newsEvents,
      diplomaticEnvoys: s.diplomaticEnvoys,
      warJustifications: s.warJustifications,
    });
    await saveOnlineCampaignToIdb(save);
    triggerOnlineSaveDownload(save);
    sound.playTreaty();
    s.showToast('Online sefer kaydedildi ve yedek dosya indirildi!');
  };

  return (
    <>
      {(isPartnerOffline || isReconnecting) && (
        <div
          data-testid="mp-disconnect-banner"
          className="fixed top-[58px] left-1/2 -translate-x-1/2 z-[65] px-4 py-2 rounded-xl bg-amber-950/95 border border-amber-400/60 shadow-[0_12px_32px_rgba(0,0,0,0.7)] flex items-center gap-2.5 text-xs font-semibold text-amber-100 max-w-[92vw]"
        >
          {isReconnecting ? (
            <>
              <RefreshCw className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
              <span>Sunucuya yeniden bağlanılıyor... Oyun güvenle duraklatıldı.</span>
            </>
          ) : (
            <>
              <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {partnerSeat?.playerName || 'Partner'} bağlantısı koptu — oyun otomatik duraklatıldı (10 dk bekleniyor).
              </span>
            </>
          )}
        </div>
      )}

      {activeMapPing && (
        <button
          type="button"
          data-testid="mp-map-ping-banner"
          onClick={() => triggerFocusCoords(activeMapPing.coords)}
          className="fixed top-[104px] left-1/2 -translate-x-1/2 z-[60] px-3.5 py-1.5 rounded-full bg-[#241c12]/95 border border-[#e6c27a]/70 shadow-lg text-xs font-bold text-[#fae5b8] flex items-center gap-2 hover:bg-[#332718] cursor-pointer"
        >
          <Radio className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          <span>
            {activeMapPing.senderName} işaretledi
            {activeMapPing.label ? `: ${activeMapPing.label}` : ''} · Haritada Git
          </span>
        </button>
      )}

      <div
        data-testid="mp-partner-hud"
        className="fixed top-[60px] right-3 z-[45] flex flex-col items-end gap-2 pointer-events-none"
      >
        <div className="pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#17130e]/92 backdrop-blur-md border border-[#c89d54]/45 shadow-[0_8px_24px_rgba(0,0,0,0.6)] text-[#f5ead4]">
          <div className="flex items-center gap-2 pr-1 border-r border-[#c89d54]/25">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                partnerSeat?.connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
              title={partnerSeat?.connected ? 'Partner çevrimiçi' : 'Partner çevrimdışı'}
            />
            {partnerNationId && (
              <NationFlagCanvasBadge
                nationId={partnerNationId}
                flagCode={partnerNation?.flagCode || ''}
                color={partnerNation?.color || '#7c6b4d'}
                width={26}
                height={19}
              />
            )}
            <div className="leading-tight max-w-[120px]">
              <div className="text-[11px] font-bold text-[#f7e7c4] truncate">
                {partnerSeat?.playerName || 'Partner'}
              </div>
              <div className="text-[10px] text-[#b9a788] truncate">
                {partnerNation?.name || room.roomCode}
              </div>
            </div>
          </div>

          {room.hostOnlySpeedControl && (
            <span
              data-testid="mp-speed-lock-badge"
              title={
                seat === 'HOST'
                  ? 'Hız kontrolü kurucuda kilitli'
                  : 'Hız kontrolü oda kurucusuna kilitli'
              }
              className="px-1.5 py-1 rounded-md bg-amber-950/75 border border-amber-500/40 text-amber-300 flex items-center gap-1 text-[10px] font-bold shrink-0"
            >
              <Lock className="w-3 h-3" />
            </span>
          )}

          <button
            type="button"
            onClick={handleFocusPartner}
            title="Partnerin başkentine odaklan"
            className="p-1.5 rounded-lg hover:bg-[#2c2318] text-[#e0c48d] transition cursor-pointer"
          >
            <Compass className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleSendGift}
            data-testid="mp-gift-btn"
            title="Partnere +500 Altın hazine desteği gönder"
            className="p-1.5 rounded-lg hover:bg-[#2c2318] text-[#e0c48d] transition cursor-pointer"
          >
            <Coins className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleSaveOnlineCampaign()}
            data-testid="mp-save-campaign-btn"
            title="Online seferi kaydet (.floda-mp.json indir)"
            className="p-1.5 rounded-lg hover:bg-[#2c2318] text-[#e0c48d] transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handlePingSelected}
            title="Seçili şehri partnere işaret gönder (Ping)"
            data-testid="mp-ping-btn"
            className="p-1.5 rounded-lg hover:bg-[#2c2318] text-[#e0c48d] transition cursor-pointer"
          >
            <Radio className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setChatOpen(!isChatOpen);
            }}
            data-testid="mp-chat-toggle-btn"
            title="Ortak Sohbet"
            className="relative p-1.5 rounded-lg hover:bg-[#2c2318] text-[#e0c48d] transition cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[#17120c] text-[10px] font-extrabold flex items-center justify-center">
                {unreadChatCount}
              </span>
            )}
          </button>

          {!confirmLeave ? (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              data-testid="mp-leave-room-btn"
              title="Online odadan ayrıl"
              className="p-1.5 rounded-lg hover:bg-rose-950/70 text-rose-300 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-1 pl-1 border-l border-rose-500/30">
              <button
                type="button"
                onClick={() => {
                  setConfirmLeave(false);
                  multiplayerClient.leaveRoom();
                }}
                data-testid="mp-confirm-leave-btn"
                className="px-2 py-1 rounded bg-rose-700 hover:bg-rose-600 text-[10px] font-bold text-white cursor-pointer"
              >
                Ayrıl
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="p-1 rounded hover:bg-[#2c2318] text-[#cabaa0] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {isChatOpen && (
          <div
            data-testid="mp-chat-panel"
            className="pointer-events-auto w-72 sm:w-80 rounded-xl bg-[#15110c]/95 backdrop-blur-md border border-[#c89d54]/45 shadow-[0_14px_40px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-[#c89d54]/25 flex items-center justify-between text-xs font-bold text-[#efd8a7]">
              <span>Oda Sohbeti · {room.roomCode}</span>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="text-[#bba98a] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-44 overflow-y-auto p-2.5 space-y-1.5 text-xs">
              {chatMessages.length === 0 ? (
                <div className="text-[#8f8068] italic text-[11px]">
                  Henüz mesaj yok. Partnerinize strateji mesajı yazın!
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`px-2.5 py-1.5 rounded-lg ${
                      m.seat === seat
                        ? 'bg-[#c89d54]/18 text-[#fbf0db] ml-5'
                        : 'bg-[#221c14] text-[#ede1ca] mr-5'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-[#dfc082]">
                      {m.senderName}
                    </div>
                    <div className="break-words leading-snug">{m.text}</div>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="p-2 border-t border-[#c89d54]/25 flex gap-1.5"
            >
              <input
                type="text"
                maxLength={200}
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                data-testid="mp-chat-input"
                placeholder="Mesaj yaz..."
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#1f1912] border border-[#c89d54]/30 text-xs text-[#f7ebd4] focus:outline-none focus:border-[#e6c27a]"
              />
              <button
                type="submit"
                data-testid="mp-chat-send-btn"
                aria-label="Mesaj Gönder"
                className="px-2.5 py-1.5 rounded-lg bg-[#c89d54] hover:bg-[#dfb970] text-[#17120c] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {pendingPartnerOffer && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="mp-partner-offer-modal"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-[#090807]/70 backdrop-blur-[2px] p-4"
        >
          <div className="aoh3-menu-panel w-full max-w-md rounded-2xl border border-[#e0bc78]/60 p-5 text-[#f6ebd5] shadow-[0_20px_60px_rgba(0,0,0,0.85)] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#c89d54]/20 border border-[#e0bc78]/50 flex items-center justify-center shrink-0">
                <Handshake className="w-5 h-5 text-[#f0cf88]" />
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-widest text-[#d4b67c] font-bold">
                  Canlı Partner Diplomasisi
                </div>
                <h3 className="font-display text-base font-bold text-[#fff4dd]">
                  {getPartnerOfferTitle(pendingPartnerOffer)}
                </h3>
              </div>
            </div>

            <p className="text-sm text-[#e1d3b8] leading-relaxed">
              <strong>{pendingPartnerOffer.fromNationName}</strong> size canlı olarak{' '}
              <strong>
                {getPartnerOfferTitle(pendingPartnerOffer).toLocaleLowerCase('tr-TR')}
              </strong>{' '}
              gönderdi
              {pendingPartnerOffer.goldAmount
                ? ` (${pendingPartnerOffer.goldAmount.toLocaleString('tr-TR')} Altın)`
                : ''}
              . Kabul etmek ister misiniz?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                data-testid="mp-offer-decline-btn"
                onClick={() =>
                  multiplayerClient.respondPartnerOffer(
                    pendingPartnerOffer.id,
                    false
                  )
                }
                className="px-4 py-2 rounded-lg bg-[#2a2118] hover:bg-[#3a2e21] border border-[#c89d54]/30 text-xs font-bold text-[#dccbb0] cursor-pointer"
              >
                Reddet
              </button>
              <button
                type="button"
                data-testid="mp-offer-accept-btn"
                onClick={() =>
                  multiplayerClient.respondPartnerOffer(
                    pendingPartnerOffer.id,
                    true
                  )
                }
                className="aoh3-menu-btn-primary px-5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Kabul Et
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
