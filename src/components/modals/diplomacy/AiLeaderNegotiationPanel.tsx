import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  HandCoins,
  Loader2,
  Mail,
  MapPin,
  PhoneCall,
  Send,
  ShieldAlert,
  Swords,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { listNationTradableProvinces } from '../../../engine/economy/liveCommodityMarketEngine';
import { useAiDiplomacyStore } from '../../../store/useAiDiplomacyStore';
import { useGameStore } from '../../../store/useGameStore';
import type {
  AiLeaderChatMessage,
  AiStrategicDecisionAction,
} from '../../../types/aiDiplomacy';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { LiveMarketAndDecreeModal } from '../LiveMarketAndDecreeModal';
import {
  RedLineVoicePhoneModal,
  speakTurkishLeaderVoice,
} from './RedLineVoicePhoneModal';

const EMPTY_CHAT_MESSAGES: AiLeaderChatMessage[] = [];

interface AiLeaderNegotiationPanelProps {
  speakerNationId: string;
}

const DECISION_BADGE_MAP: Partial<
  Record<AiStrategicDecisionAction, { label: string; toneClass: string }>
> = {
  SIGN_IMPERIAL_ALLIANCE: {
    label: 'Karar: Tam İttifak & Stratejik Ortaklık Paktı İmzalandı',
    toneClass: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200',
  },
  SIGN_DEFENSIVE_PACT: {
    label: 'Karar: Savunma Paktı İmzalandı',
    toneClass: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200',
  },
  SIGN_TRADE_AND_CONCESSION: {
    label: 'Karar: Ticaret & İmtiyaz Antlaşması Kuruldu',
    toneClass: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200',
  },
  SIGN_RESOURCE_DISCOUNT_DEAL: {
    label: 'Karar: İndirimli Kaynak & Emtia Tedarik Antlaşması İmzalandı!',
    toneClass: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200',
  },
  SELL_PROVINCE_TO_PLAYER: {
    label: 'Karar: Eyalet Para Karşılığında Satın Alındı!',
    toneClass: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200',
  },
  BUY_PROVINCE_FROM_PLAYER: {
    label: 'Karar: Eyaletiniz Para Karşılığında Satıldı!',
    toneClass: 'bg-amber-950/80 border-amber-400/60 text-amber-200',
  },
  SEND_ECONOMIC_AID_TO_PLAYER: {
    label: 'Karar: Hazinenize Ekonomik Destek & Altın Gönderildi!',
    toneClass: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200',
  },
  RECEIVE_ECONOMIC_AID_FROM_PLAYER: {
    label: 'Karar: Ekonomik Destek Paketiniz Kabul Edildi',
    toneClass: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200',
  },
  JOIN_JOINT_WAR: {
    label: 'Karar: Ortak Savaşa Girildi!',
    toneClass: 'bg-amber-950/80 border-amber-400/60 text-amber-200',
  },
  LEAK_PLOT_AND_SANCTION: {
    label: 'Karar: Teklif Reddedildi & Hedef Ülkeye İhbar Edildi!',
    toneClass: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
  },
  ACCEPT_LIMITED_WAR_PROMISE: {
    label: 'Karar: Harekât Onaylandı & Müdahale Edilmeyecek',
    toneClass: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200',
  },
  INTERVENE_MILITARY_AID: {
    label: 'Karar: Karşı Cepheye Asker & Altın Sevkiyatı!',
    toneClass: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
  },
  INTERVENE_ENTER_WAR: {
    label: 'Karar: Doğrudan Savaşa Müdahale!',
    toneClass: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
  },
  IMPOSE_DIRECT_SANCTIONS: {
    label: 'Karar: Ticaret Ambargosu & Yaptırım Uygulandı',
    toneClass: 'bg-rose-950/80 border-rose-500/60 text-rose-200',
  },
  SHARE_BACKCHANNEL_INTEL: {
    label: 'Karar: Gizli Kulis İstihbaratı Paylaşıldı',
    toneClass: 'bg-[#251d13] border-[#e0b86e]/60 text-[#f3dca2]',
  },
};

function getDecisionActionBadge(action: AiStrategicDecisionAction | undefined) {
  if (!action || action === 'DIPLOMATIC_DISCUSSION') return null;
  return (
    DECISION_BADGE_MAP[action] ?? {
      label: 'Karar: Ulusal Çıkar Gerekçesiyle Reddedildi',
      toneClass: 'bg-[#221b14] border-[#524332] text-[#d8cbb5]',
    }
  );
}

export const AiLeaderNegotiationPanel: React.FC<
  AiLeaderNegotiationPanelProps
> = ({ speakerNationId }) => {
  const playerNationId = useGameStore((s) => s.playerNationId);
  const tick = useGameStore((s) => s.tick);
  const nations = useGameStore((s) => s.nations);
  const territories = useGameStore((s) => s.territories);

  const adminLabUnlocked = useAiDiplomacyStore((s) => s.adminLabUnlocked);
  const tokenStats = useAiDiplomacyStore((s) => s.tokenStats);
  const chatMessages = useAiDiplomacyStore(
    (s) => s.chatsByNationId[speakerNationId] ?? EMPTY_CHAT_MESSAGES
  );
  const isLoading = useAiDiplomacyStore(
    (s) => Boolean(s.isLoadingByNationId[speakerNationId])
  );
  const errorMsg = useAiDiplomacyStore(
    (s) => s.errorByNationId[speakerNationId] ?? null
  );
  const pendingLetters = useAiDiplomacyStore((s) => s.pendingLetters);
  const customPlayerRulerName = useAiDiplomacyStore(
    (s) => s.customPlayerRulerName
  );
  const setCustomPlayerRulerName = useAiDiplomacyStore(
    (s) => s.setCustomPlayerRulerName
  );
  const sendLeaderMessage = useAiDiplomacyStore((s) => s.sendLeaderMessage);
  const dispatchDiplomaticLetter = useAiDiplomacyStore(
    (s) => s.dispatchDiplomaticLetter
  );
  const clearChatError = useAiDiplomacyStore((s) => s.clearChatError);

  const [inputMessage, setInputMessage] = useState('');
  const [selectedThirdPartyId, setSelectedThirdPartyId] = useState<string>('');
  const [showMarketModal, setShowMarketModal] = useState(false);
  const [showVoicePhoneModal, setShowVoicePhoneModal] = useState(false);

  const playerNation = nations[playerNationId];
  const speakerNation = nations[speakerNationId];

  const {
    thirdPartyCandidates,
    defaultPlotTarget,
    speakerTradableProvs,
    playerTradableProvs,
  } = useMemo(() => {
    const provCounts: Record<string, number> = {};
    for (const t of Object.values(territories)) {
      if (t?.ownerId) {
        provCounts[t.ownerId] = (provCounts[t.ownerId] || 0) + 1;
      }
    }

    const candidates = Object.values(nations)
      .filter(
        (n) =>
          n &&
          !n.isEliminated &&
          n.id !== playerNationId &&
          n.id !== speakerNationId &&
          (provCounts[n.id] || 0) > 0
      )
      .sort((a, b) => (provCounts[b.id] || 0) - (provCounts[a.id] || 0))
      .slice(0, 32);

    const defaultTarget =
      candidates.find((c) => c.id === '051') || // Armenia
      candidates.find((c) => c.id === '760') || // Syria
      candidates.find((c) => c.id === '840') ||
      candidates[0] ||
      null;

    const sProvs = listNationTradableProvinces(
      speakerNationId,
      playerNationId,
      nations,
      territories
    );
    const pProvs = listNationTradableProvinces(
      playerNationId,
      speakerNationId,
      nations,
      territories
    );

    return {
      thirdPartyCandidates: candidates,
      defaultPlotTarget: defaultTarget,
      speakerTradableProvs: sProvs,
      playerTradableProvs: pProvs,
    };
  }, [nations, territories, playerNationId, speakerNationId]);

  if (!playerNation || !speakerNation || playerNationId === speakerNationId) {
    return null;
  }

  if (!adminLabUnlocked) {
    return null;
  }

  const cleanPlayer = cleanNationName(playerNation.name);
  const cleanSpeaker = cleanNationName(speakerNation.name);
  const playerRuler =
    customPlayerRulerName ||
    playerNation.ruler?.name ||
    `${cleanPlayer} Lideri`;
  const speakerRuler =
    speakerNation.ruler?.name || `${cleanSpeaker} Devlet Lideri`;

  const effectivePlotTarget =
    (selectedThirdPartyId && nations[selectedThirdPartyId]) ||
    defaultPlotTarget;
  const cleanPlotTargetName = effectivePlotTarget
    ? cleanNationName(effectivePlotTarget.name)
    : 'komşu devlet';

  const firstBuyableProv = speakerTradableProvs[0];
  const firstSellableProv = playerTradableProvs[0];

  const speakerPendingLetters = pendingLetters.filter(
    (l) => l.speakerNationId === speakerNationId
  );

  const handleDispatchLetter = () => {
    const textToSend = inputMessage.trim();
    if (!textToSend || isLoading) return;
    sound.playClick();
    setInputMessage('');
    dispatchDiplomaticLetter({
      speakerNationId,
      playerMessage: textToSend,
      explicitTargetNationId:
        selectedThirdPartyId || effectivePlotTarget?.id || null,
    });
  };

  const handleInstantWire = async () => {
    const textToSend = inputMessage.trim();
    if (!textToSend || isLoading) return;
    sound.playClick();
    setInputMessage('');
    await sendLeaderMessage({
      speakerNationId,
      playerMessage: textToSend,
      explicitTargetNationId:
        selectedThirdPartyId || effectivePlotTarget?.id || null,
      channelLabel: 'PHONE_CALL',
    });
  };

  const quickPrompts = [
    {
      id: 'request_economic_aid',
      icon: <HandCoins className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
      label: 'Ekonomik Destek / Nakit Para İste',
      text: `Şu an hazinemiz için nakit desteğe ihtiyacımız var. Bize 1.200 Altın ekonomik destek sağlarsanız bölgedeki stratejik çıkarlarınızda ve ticaret koridorlarında size tam destek vereceğiz.`,
    },
    {
      id: 'cheap_resource_deal',
      icon: <Coins className="w-3.5 h-3.5 text-[#e0bc78] shrink-0" />,
      label: 'Ucuz Petrol / Kaynak Pazarlığı (55$)',
      text: `Ürettiğiniz petrolü ve stratejik kaynakları küresel piyasa fiyatı olan 100$ yerine birim başına 55$ karşılığında uzun vadeli satın almak istiyoruz. Karşılığında ticaret güvenliğinizi garanti ederiz.`,
    },
    {
      id: 'buy_province_gold',
      icon: <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />,
      label: firstBuyableProv
        ? `${firstBuyableProv.name} İli Satın Al (${firstBuyableProv.estimatedGoldPrice} Altın)`
        : 'Para Karşılığı İl Satın Al',
      text: firstBuyableProv
        ? `Ülkenizin ${firstBuyableProv.name} (ID: ${firstBuyableProv.id}) eyaletini tam ${firstBuyableProv.estimatedGoldPrice} Altın nakit ödeme karşılığında satın almak istiyoruz.`
        : `Sınırımızdaki bir eyaletinizi nakit altın karşılığında satın almak istiyoruz.`,
    },
    {
      id: 'sell_province_gold',
      icon: <TrendingUp className="w-3.5 h-3.5 text-sky-300 shrink-0" />,
      label: firstSellableProv
        ? `${firstSellableProv.name} İlimizi Sat (${firstSellableProv.estimatedGoldPrice} Altın)`
        : 'Para Karşılığı İl Sat',
      text: firstSellableProv
        ? `Hazine nakit ihtiyacımız için ${firstSellableProv.name} (ID: ${firstSellableProv.id}) eyaletimizi size ${firstSellableProv.estimatedGoldPrice} Altın karşılığında devretmeye hazırız.`
        : `Bir sınır eyaletimizi nakit altın karşılığında size satabiliriz.`,
    },
    {
      id: 'preapprove_war_target',
      icon: <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
      label: `${cleanPlotTargetName} Harekâtı İçin Bilgilendir`,
      text: `Yakında ${cleanPlotTargetName} üzerine askeri harekât başlatacağız. Sizin sınırlarınıza ve çıkarlarınıza dokunmayacağız; sırf ${cleanPlotTargetName} için aramızdaki ilişkileri bozmamanızı ve tarafsız kalmanızı bekliyoruz.`,
    },
    {
      id: 'joint_attack_plot',
      icon: <Crown className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />,
      label: `${cleanPlotTargetName} Üzerine Ortak Saldırı`,
      text: `Beraber ${cleanPlotTargetName} devletine saldırma fikrine ne dersin? İkimiz aynı anda cephe açarsak onları hızla devirip bölgeyi paylaşabiliriz!`,
    },
  ];

  return (
    <section
      data-testid="ai-leader-negotiation-panel"
      className="rounded-xl bg-gradient-to-b from-[#1a140e] to-[#120e0a] border-2 border-[#e0b86e]/60 p-3 space-y-2.5 shadow-lg"
    >
      {/* Header Banner + Prominent Voice Call Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3a2e21] pb-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Mail className="w-4 h-4 text-[#e0b86e] shrink-0" />
            <h3 className="font-display text-xs sm:text-sm font-extrabold tracking-wide text-[#faf3e3] uppercase">
              AI Test Modu · Elçi &amp; Kırmızı Hat ({speakerRuler})
            </h3>
            <span
              data-testid="admin-lab-token-badge"
              className="px-2 py-0.5 rounded bg-[#271f14] border border-[#e0b86e]/45 text-[10px] font-mono-num text-[#e0bc78]"
            >
              {tokenStats.calls > 0
                ? `${tokenStats.lastModel ?? 'gemini'} · Son: ${tokenStats.lastCallTokens.toLocaleString('tr-TR')} tok · Toplam: ${tokenStats.totalTokens.toLocaleString('tr-TR')} tok`
                : 'Yönetici Test Oturumu · 0 tok'}
            </span>
          </div>
          <p className="text-[11px] text-[#c7b89e]">
            İster <strong>Kırmızı Hat Telefon Görüşmesi</strong> ile canlı sesli konuşun, ister <strong>Elçi ile Mektup</strong> gönderip birkaç gün içinde mühürlü cevap alın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="open-red-line-voice-call-btn"
            onClick={() => {
              sound.playClick();
              setShowVoicePhoneModal(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-800 to-emerald-700 hover:from-emerald-700 hover:to-emerald-600 border border-emerald-400/70 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <PhoneCall className="w-3.5 h-3.5 animate-bounce" />
            <span>Kırmızı Hat · Sesli Telefonla Ara</span>
          </button>

          <button
            type="button"
            data-testid="open-live-market-from-diplomacy-btn"
            onClick={() => {
              sound.playClick();
              setShowMarketModal(true);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#241c13] hover:bg-[#33271a] border border-[#e0bc78]/60 text-[11px] font-extrabold text-[#e0bc78] flex items-center gap-1.5 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Piyasa &amp; Kararname</span>
          </button>
        </div>
      </div>

      {/* Inline Custom Ruler Name Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#14100b] border border-[#31261b] rounded-lg px-2.5 py-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 text-[#c7b89e]">
          <Crown className="w-3.5 h-3.5 text-[#e0bc78]" />
          <span>Hitap Edilecek Lider Adınız:</span>
        </div>
        <input
          type="text"
          value={customPlayerRulerName}
          onChange={(e) => setCustomPlayerRulerName(e.target.value)}
          placeholder={playerNation.ruler?.name || 'Örn: Cumhurbaşkanı Kadir'}
          className="bg-[#1d1710] border border-[#4a3c2c] focus:border-[#e0bc78] rounded px-2 py-0.5 text-xs text-[#faf3e3] placeholder-[#8c7e68] focus:outline-none w-48"
        />
      </div>

      {/* In-Transit Envoy Letters Banner */}
      {speakerPendingLetters.length > 0 && (
        <div className="rounded-lg bg-[#241c12] border border-[#e0bc78]/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#f3dca2]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#e0bc78] animate-spin shrink-0" />
            <span>
              <strong>Elçi Yolda:</strong> {cleanSpeaker} başkentine gönderdiğiniz mektup{' '}
              <strong>
                {Math.max(1, speakerPendingLetters[0].arrivalTick - tick)} oyun günü
              </strong>{' '}
              sonra ulaşacak (Zamanı ilerletin).
            </span>
          </div>
        </div>
      )}

      {/* Diplomatic Archive / Correspondence Stream */}
      <div
        data-testid="ai-negotiation-chat-log"
        className="max-h-56 overflow-y-auto overscroll-contain rounded-xl bg-[#110d0a] border border-[#2f261c] p-2.5 space-y-2.5"
      >
        {chatMessages.length === 0 ? (
          <div className="text-center py-2.5 px-3 text-xs text-[#9b8e78] space-y-1">
            <p className="font-semibold text-[#d8cbb5]">
              {speakerRuler} ile henüz bir mektuplaşma veya telefon kaydı yok.
            </p>
            <p className="text-[11px]">
              Yukarıdaki <strong>Kırmızı Hat · Sesli Telefonla Ara</strong> butonuna basıp mikrofonla sesli konuşabilir veya aşağıdan mühürlü elçi mektubu gönderebilirsiniz.
            </p>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isPlayer = msg.sender === 'PLAYER';
            const badge = getDecisionActionBadge(msg.decisionAction);
            return (
              <div
                key={msg.id}
                className={`rounded-xl p-2.5 text-xs space-y-1.5 border ${
                  isPlayer
                    ? 'bg-[#231b12] border-[#c89d54]/40 ml-4'
                    : 'bg-[#18130e] border-[#3d3225] mr-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                  <span
                    className={isPlayer ? 'text-[#e0b86e]' : 'text-[#faf3e3]'}
                  >
                    {isPlayer
                      ? `${playerRuler} (${cleanPlayer})`
                      : `${speakerRuler} (${cleanSpeaker})`}
                  </span>
                  {!isPlayer && (
                    <button
                      type="button"
                      onClick={() =>
                        speakTurkishLeaderVoice(msg.text, speakerNationId)
                      }
                      className="px-2 py-0.5 rounded bg-[#241c13] hover:bg-[#33271a] border border-[#c89d54]/40 text-[10px] text-[#e0bc78] flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Sesli Dinle</span>
                    </button>
                  )}
                </div>

                <p className="text-[#f3ead7] leading-relaxed whitespace-pre-wrap">
                  {msg.text}
                </p>

                {msg.logicalReasoning && (
                  <div className="rounded-lg bg-[#110e0a] border border-[#33291e] px-2.5 py-1.5 text-[11px] text-[#c7b89e]">
                    <span className="font-bold text-[#e0b86e]">
                      Stratejik Maliyet &amp; Çıkar Değerlendirmesi:{' '}
                    </span>
                    <span>{msg.logicalReasoning}</span>
                  </div>
                )}

                {badge && (
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold ${badge.toneClass}`}
                  >
                    {msg.decisionAction === 'LEAK_PLOT_AND_SANCTION' ||
                    msg.decisionAction === 'INTERVENE_ENTER_WAR' ||
                    msg.decisionAction === 'IMPOSE_DIRECT_SANCTIONS' ? (
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{badge.label}</span>
                  </div>
                )}

                {msg.appliedEffects && msg.appliedEffects.length > 0 && (
                  <ul className="space-y-0.5 pt-0.5 text-[11px] font-mono-num text-[#e0b86e]">
                    {msg.appliedEffects.map((eff) => (
                      <li key={eff}>• {eff}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1c1610] border border-[#c89d54]/35 text-xs text-[#e0b86e]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>
              {speakerRuler} mesajınızı ülkesinin çıkarlarına göre
              değerlendiriyor...
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-rose-950/70 border border-rose-500/50 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => clearChatError(speakerNationId)}
            className="px-2 py-0.5 rounded bg-rose-900/60 hover:bg-rose-800 text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Letter & Instant Telegram Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleInstantWire();
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <input
          type="text"
          data-testid="ai-negotiation-input"
          value={inputMessage}
          disabled={isLoading}
          onChange={(e) => setInputMessage(e.target.value)}
          placeholder={`${speakerRuler} yönetimine mektup veya telgraf metni yazın...`}
          className="flex-1 min-h-[42px] rounded-xl bg-[#110d0a] border-2 border-[#c89d54]/60 focus:border-[#e0b86e] px-3 py-2 text-xs text-[#faf3e3] placeholder-[#a09078] focus:outline-none"
        />
        <button
          type="button"
          data-testid="dispatch-envoy-letter-btn"
          disabled={isLoading || !inputMessage.trim()}
          onClick={handleDispatchLetter}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#271f15] hover:bg-[#382c1e] disabled:opacity-45 border border-[#c89d54]/70 text-[#f3dca2] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>Elçi Gönder (3 Gün)</span>
        </button>
        <button
          type="submit"
          data-testid="ai-negotiation-send-btn"
          disabled={isLoading || !inputMessage.trim()}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8af66] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow"
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>Acil Telgraf (Anında)</span>
        </button>
      </form>

      {/* Quick Template Chips + 3rd Party Selector */}
      <div className="pt-1 border-t border-[#2f251b] space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <span className="text-[#a99a82]">
            Hızlı Diplomatik Mektup Şablonları:
          </span>
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="third-party-target-select"
              className="text-[#a99a82]"
            >
              Konuşulacak 3. Ülke:
            </label>
            <select
              id="third-party-target-select"
              data-testid="ai-negotiation-target-select"
              value={selectedThirdPartyId || effectivePlotTarget?.id || ''}
              onChange={(e) => setSelectedThirdPartyId(e.target.value)}
              className="bg-[#1e1710] border border-[#4a3c2c] rounded-lg px-2 py-0.5 text-[10.5px] text-[#f3ead7] focus:outline-none focus:border-[#e0b86e]"
            >
              {thirdPartyCandidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {cleanNationName(c.name)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp.id}
              type="button"
              data-testid={`ai-quick-prompt-${qp.id}`}
              disabled={isLoading}
              onClick={() => {
                sound.playClick();
                setInputMessage(qp.text);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#1f1811] hover:bg-[#2b2117] border border-[#463828] hover:border-[#e0b86e]/70 text-left transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {qp.icon}
              <span className="text-[11px] font-bold text-[#f3ead7] truncate">
                {qp.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <RedLineVoicePhoneModal
        isOpen={showVoicePhoneModal}
        onClose={() => setShowVoicePhoneModal(false)}
        speakerNationId={speakerNationId}
        explicitTargetNationId={
          selectedThirdPartyId || effectivePlotTarget?.id || null
        }
      />

      <LiveMarketAndDecreeModal
        isOpen={showMarketModal}
        onClose={() => setShowMarketModal(false)}
      />
    </section>
  );
};
