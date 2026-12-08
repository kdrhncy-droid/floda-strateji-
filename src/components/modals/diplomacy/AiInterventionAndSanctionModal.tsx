import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  Swords,
  TrendingUp,
  X,
} from 'lucide-react';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { useAiDiplomacyStore } from '../../../store/useAiDiplomacyStore';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';
import { LiveMarketAndDecreeModal } from '../LiveMarketAndDecreeModal';

export const AiInterventionAndSanctionModal: React.FC = () => {
  const playerNationId = useGameStore((s) => s.playerNationId);
  const nations = useGameStore((s) => s.nations);
  const wars = useGameStore((s) => s.wars);
  const tick = useGameStore((s) => s.tick);

  const adminLabUnlocked = useAiDiplomacyStore((s) => s.adminLabUnlocked);
  const activeInterventionNotice = useAiDiplomacyStore(
    (s) => s.activeInterventionNotice
  );
  const activeSanctionLeakAlert = useAiDiplomacyStore(
    (s) => s.activeSanctionLeakAlert
  );
  const activeWarPromises = useAiDiplomacyStore((s) => s.activeWarPromises);
  const chatsByNationId = useAiDiplomacyStore((s) => s.chatsByNationId);
  const isLoadingByNationId = useAiDiplomacyStore((s) => s.isLoadingByNationId);
  const errorByNationId = useAiDiplomacyStore((s) => s.errorByNationId);

  const checkNewPlayerWarsForIntervention = useAiDiplomacyStore(
    (s) => s.checkNewPlayerWarsForIntervention
  );
  const enforceWarPromisesOnAnnexation = useAiDiplomacyStore(
    (s) => s.enforceWarPromisesOnAnnexation
  );
  const sendLeaderMessage = useAiDiplomacyStore((s) => s.sendLeaderMessage);
  const processArrivedDiplomaticLetters = useAiDiplomacyStore(
    (s) => s.processArrivedDiplomaticLetters
  );
  const dismissInterventionNotice = useAiDiplomacyStore(
    (s) => s.dismissInterventionNotice
  );
  const dismissSanctionLeakAlert = useAiDiplomacyStore(
    (s) => s.dismissSanctionLeakAlert
  );

  const [replyText, setReplyText] = useState('');
  const [showLiveMarketModal, setShowLiveMarketModal] = useState(false);
  const initialDefenderProvsRef = useRef<Record<string, number>>({});

  // Deliver any 3-day envoy letters whose arrivalTick has been reached (Admin Lab only)
  useEffect(() => {
    if (!adminLabUnlocked) return;
    void processArrivedDiplomaticLetters(tick);
  }, [adminLabUnlocked, tick, processArrivedDiplomaticLetters]);

  // 1. Watch for new player offensive wars to trigger third-party intervention (Admin Lab only)
  useEffect(() => {
    if (!adminLabUnlocked) return;
    const currentTerritories = useGameStore.getState().territories;
    for (const w of wars) {
      if (
        w.attackerId === playerNationId &&
        initialDefenderProvsRef.current[w.defenderId] === undefined
      ) {
        const defCount = Object.values(currentTerritories).filter(
          (t) => t && t.ownerId === w.defenderId
        ).length;
        initialDefenderProvsRef.current[w.defenderId] = defCount;
      }
    }
    checkNewPlayerWarsForIntervention();
  }, [adminLabUnlocked, wars, playerNationId, checkNewPlayerWarsForIntervention]);

  // 2. Watch active war promises; when the war with that defender ends, verify how many provinces the player took
  useEffect(() => {
    if (!adminLabUnlocked || activeWarPromises.length === 0) return;
    const currentTerritories = useGameStore.getState().territories;
    for (const prom of activeWarPromises) {
      const stillAtWar = wars.some(
        (w) =>
          (w.attackers.includes(playerNationId) &&
            w.defenders.includes(prom.defenderNationId)) ||
          (w.defenders.includes(playerNationId) &&
            w.attackers.includes(prom.defenderNationId))
      );
      if (!stillAtWar) {
        const startCount =
          initialDefenderProvsRef.current[prom.defenderNationId] ?? 0;
        const currentCount = Object.values(currentTerritories).filter(
          (t) => t && t.ownerId === prom.defenderNationId
        ).length;
        const annexedCount = Math.max(0, startCount - currentCount);
        delete initialDefenderProvsRef.current[prom.defenderNationId];
        enforceWarPromisesOnAnnexation(prom.defenderNationId, annexedCount);
      }
    }
  }, [
    wars,
    playerNationId,
    activeWarPromises,
    enforceWarPromisesOnAnnexation,
  ]);

  // Completely hidden for normal players; only active inside the Admin AI Test Lab
  if (!adminLabUnlocked) {
    return null;
  }

  // Modal 1: Secret Plot Leaked & Heavy Sanctions Telegram (e.g. Russia leaks to USA -> USA sanctions player)
  if (activeSanctionLeakAlert) {
    const leaker = nations[activeSanctionLeakAlert.leakerNationId];
    const sanctioner = nations[activeSanctionLeakAlert.sanctioningNationId];

    return (
      <div
        data-testid="ai-sanction-leak-modal"
        className="fixed inset-0 z-[65] flex items-center justify-center bg-black/85 backdrop-blur-xs p-3 sm:p-4 overscroll-contain"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sanction-leak-modal-title"
          className="w-full max-w-lg rounded-2xl bg-[#16110d] border-2 border-rose-500/70 shadow-2xl text-[#f3ead7] overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]"
        >
          <div className="px-4 py-3 bg-rose-950/60 border-b border-rose-500/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
              <h3
                id="sanction-leak-modal-title"
                className="font-display text-sm sm:text-base font-extrabold text-rose-100 truncate"
              >
                Diplomatik İhbar &amp; Ağır Yaptırım Bildirisi
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                dismissSanctionLeakAlert();
              }}
              aria-label="Yaptırım bildirisini kapat"
              className="w-8 h-8 rounded-lg bg-black/40 hover:bg-black/60 text-rose-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto space-y-3.5 text-xs sm:text-sm">
            {/* Step 1: Leaker's Betrayal */}
            <div className="rounded-xl bg-[#1e1711] border border-[#4a3b2c] p-3 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#e0b86e]">
                {leaker && (
                  <NationFlagCanvasBadge
                    nationId={leaker.id}
                    flagCode={leaker.flagCode}
                    color={leaker.color}
                    width={26}
                    height={17}
                  />
                )}
                <span>
                  1. {activeSanctionLeakAlert.leakerNationName} Teklifinizi
                  Reddetti ve Sızdırdı:
                </span>
              </div>
              <p className="text-[#e5d9c3] leading-relaxed">
                &ldquo;{activeSanctionLeakAlert.leakerMessage}&rdquo;
              </p>
            </div>

            {/* Step 2: Target Superpower's Sanction Telegram */}
            <div className="rounded-xl bg-rose-950/40 border border-rose-500/50 p-3 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-rose-200">
                {sanctioner && (
                  <NationFlagCanvasBadge
                    nationId={sanctioner.id}
                    flagCode={sanctioner.flagCode}
                    color={sanctioner.color}
                    width={26}
                    height={17}
                  />
                )}
                <span>
                  2. {activeSanctionLeakAlert.sanctioningNationName} (
                  {activeSanctionLeakAlert.sanctioningRulerName}) Yaptırım
                  Kararı:
                </span>
              </div>
              <p className="text-rose-100 leading-relaxed">
                &ldquo;{activeSanctionLeakAlert.sanctionTelegram}&rdquo;
              </p>
            </div>

            {/* Concrete Game Consequences */}
            <div className="rounded-xl bg-[#110d0a] border border-rose-500/35 p-3 space-y-1">
              <div className="text-xs font-bold text-rose-300">
                Uygulanan Yaptırımlar:
              </div>
              <ul className="space-y-1 text-xs font-mono-num text-[#f3ead7]">
                {activeSanctionLeakAlert.effectsSummary.map((eff) => (
                  <li key={eff}>• {eff}</li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              data-testid="dismiss-sanction-leak-btn"
              onClick={() => {
                sound.playClick();
                dismissSanctionLeakAlert();
              }}
              className="w-full min-h-[42px] rounded-xl bg-[#c89d54] hover:bg-[#d8af66] text-[#14100c] font-extrabold text-xs sm:text-sm cursor-pointer"
            >
              Anlaşıldı
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Modal 2: Third-Party War Intervention Crisis — Admin AI Test Lab HUD button when no crisis is open
  if (!activeInterventionNotice) {
    return (
      <>
        <div className="fixed bottom-16 right-3 z-[38] pointer-events-auto">
          <button
            type="button"
            data-testid="hud-open-live-market-decree-btn"
            onClick={() => {
              sound.playClick();
              setShowLiveMarketModal(true);
            }}
            className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#1f1810] to-[#2c2115] hover:from-[#2b2116] hover:to-[#3b2d1d] border-2 border-[#e0bc78]/75 shadow-xl text-[#faf3e3] flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
          >
            <TrendingUp className="w-4 h-4 text-[#e0bc78] shrink-0" />
            <div className="text-left leading-tight">
              <div className="text-[11px] font-extrabold text-[#e0bc78]">
                AI Test Laboratuvarı
              </div>
              <div className="text-[9.5px] text-[#c7b89e]">
                Canlı Piyasa · Kararname · Ambargo
              </div>
            </div>
          </button>
        </div>
        <LiveMarketAndDecreeModal
          isOpen={showLiveMarketModal}
          onClose={() => setShowLiveMarketModal(false)}
        />
      </>
    );
  }

  const watcherNation = nations[activeInterventionNotice.interveningNationId];
  const isLoading = Boolean(
    isLoadingByNationId[activeInterventionNotice.interveningNationId]
  );
  const errorMsg =
    errorByNationId[activeInterventionNotice.interveningNationId] || null;
  const watcherChat =
    chatsByNationId[activeInterventionNotice.interveningNationId] || [];
  const latestDecisionMsg = [...watcherChat]
    .reverse()
    .find((m) => m.sender === 'LEADER' && m.decisionAction);

  const handleSendInterventionReply = async (customMsg?: string) => {
    const msg = (customMsg ?? replyText).trim();
    if (!msg || isLoading) return;
    sound.playClick();
    if (!customMsg) setReplyText('');
    await sendLeaderMessage({
      speakerNationId: activeInterventionNotice.interveningNationId,
      playerMessage: msg,
      explicitTargetNationId: activeInterventionNotice.defenderNationId,
      isInterventionReply: true,
    });
  };

  const quickReplies = [
    {
      id: 'limited_op',
      label: 'Sınırlı Güvenlik Harekâtı (En Fazla 2 Eyalet)',
      text: `${activeInterventionNotice.defenderNationName} topraklarında kalıcı bir işgal niyetimiz yok. Sadece sınır güvenliğimiz için en fazla 2 sınır eyaleti alıp duracağız; sizin bölgesel çıkarlarınıza ve üslerinize dokunmayacağız.`,
    },
    {
      id: 'trade_concession',
      label: 'Ticari ve Stratejik İmtiyaz Teklif Et',
      text: `Bu harekâta müdahale etmezseniz ülkenize ticari imtiyaz ve geçiş kolaylığı tanımaya hazırız. İki büyük güç olarak karşı karşıya gelmek yerine bölgeyi uzlaşıyla şekillendirelim.`,
    },
    {
      id: 'defiant_refusal',
      label: 'Rest Çek ("İç İşlerimize Karışmayın!")',
      text: `Ordularımızın nerede harekât yürüteceğine yalnız biz karar veririz! Geri çekilmiyoruz, ${activeInterventionNotice.defenderNationName} üzerindeki hedeflerimizden vazgeçmeyeceğiz.`,
    },
  ];

  return (
    <div
      data-testid="ai-war-intervention-modal"
      className="fixed inset-0 z-[64] flex items-center justify-center bg-black/85 backdrop-blur-xs p-3 sm:p-4 overscroll-contain"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="war-intervention-modal-title"
        className="w-full max-w-xl rounded-2xl bg-[#16110d] border-2 border-[#c89d54]/75 shadow-2xl text-[#f3ead7] overflow-hidden flex flex-col max-h-[calc(100dvh-2rem)]"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#1d1610] border-b border-[#c89d54]/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {watcherNation && (
              <NationFlagCanvasBadge
                nationId={watcherNation.id}
                flagCode={watcherNation.flagCode}
                color={watcherNation.color}
                width={34}
                height={22}
              />
            )}
            <div className="min-w-0">
              <h3
                id="war-intervention-modal-title"
                className="font-display text-sm sm:text-base font-extrabold text-[#faf3e3] truncate"
              >
                {activeInterventionNotice.interveningNationName} Diplomatik
                Müdahale Notaları
              </h3>
              <p className="text-[11px] text-[#e0b86e] truncate">
                {activeInterventionNotice.interveningRulerName} ·{' '}
                {activeInterventionNotice.defenderNationName} Harekâtı Sorgusu
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              dismissInterventionNotice();
            }}
            aria-label="Müdahale penceresini kapat"
            className="w-8 h-8 rounded-lg bg-[#261d14] hover:bg-[#33271b] text-[#d8cbb5] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3 text-xs sm:text-sm">
          {/* Initial message from intervening power */}
          <div className="rounded-xl bg-[#1f1811] border border-[#c89d54]/45 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#e0b86e]">
              <span>
                {activeInterventionNotice.interveningNationName} (
                {activeInterventionNotice.interveningRulerName}):
              </span>
              <span className="text-[10.5px] text-[#b8a990]">Acil Nota</span>
            </div>
            <p className="text-[#faf3e3] leading-relaxed">
              &ldquo;{activeInterventionNotice.initialMessage}&rdquo;
            </p>
          </div>

          {!activeInterventionNotice.resolved ? (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#c7b89e]">
                  Hızlı Diplomatik Yanıt Seç (veya kendi açıklamanı aşağıya
                  yaz):
                </div>
                <div className="space-y-1.5">
                  {quickReplies.map((qr) => (
                    <button
                      key={qr.id}
                      type="button"
                      data-testid={`intervention-quick-reply-${qr.id}`}
                      disabled={isLoading}
                      onClick={() => void handleSendInterventionReply(qr.text)}
                      className="w-full text-left p-2.5 rounded-xl bg-[#1c1610] hover:bg-[#281f16] border border-[#463828] hover:border-[#e0b86e] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="text-xs font-bold text-[#e0b86e]">
                        {qr.label}
                      </div>
                      <div className="text-[11px] text-[#d8cbb5] mt-0.5 line-clamp-2">
                        &ldquo;{qr.text}&rdquo;
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-rose-950/70 border border-rose-500/50 px-3 py-2 flex items-center gap-2 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {isLoading && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1c1610] border border-[#c89d54]/40 text-xs text-[#e0b86e]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    {activeInterventionNotice.interveningRulerName} cevabınızı
                    değerlendiriyor...
                  </span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendInterventionReply();
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  data-testid="intervention-reply-input"
                  value={replyText}
                  disabled={isLoading}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`${activeInterventionNotice.interveningNationName} liderine gerekçenizi yazın...`}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#110d0a] border border-[#463828] focus:border-[#e0b86e] px-3 py-2 text-xs text-[#faf3e3] placeholder-[#8c7d67] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="intervention-reply-send-btn"
                  disabled={isLoading || !replyText.trim()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8af66] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>Yanıtla</span>
                </button>
              </form>
            </>
          ) : (
            /* Resolved outcome display */
            <div className="space-y-3">
              {latestDecisionMsg && (
                <div className="rounded-xl bg-[#18130e] border border-[#c89d54]/50 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#e0b86e]">
                    <Brain className="w-4 h-4 shrink-0" />
                    <span>
                      {activeInterventionNotice.interveningNationName} Kararı:
                    </span>
                  </div>
                  <p className="text-[#faf3e3] leading-relaxed">
                    &ldquo;{latestDecisionMsg.text}&rdquo;
                  </p>
                  {latestDecisionMsg.logicalReasoning && (
                    <div className="text-[11px] text-[#c7b89e] bg-[#110d0a] border border-[#33291e] rounded-lg px-2.5 py-1.5">
                      <strong className="text-[#e0b86e]">Mantık: </strong>
                      {latestDecisionMsg.logicalReasoning}
                    </div>
                  )}
                  {latestDecisionMsg.appliedEffects &&
                    latestDecisionMsg.appliedEffects.length > 0 && (
                      <ul className="space-y-1 text-xs font-mono-num text-emerald-300 pt-1">
                        {latestDecisionMsg.appliedEffects.map((eff) => (
                          <li key={eff} className="flex items-center gap-1.5">
                            {latestDecisionMsg.decisionAction ===
                              'INTERVENE_ENTER_WAR' ||
                            latestDecisionMsg.decisionAction ===
                              'INTERVENE_MILITARY_AID' ? (
                              <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                            <span>{eff}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                </div>
              )}

              <button
                type="button"
                data-testid="close-intervention-modal-btn"
                onClick={() => {
                  sound.playClick();
                  dismissInterventionNotice();
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#c89d54] hover:bg-[#d8af66] text-[#14100c] font-extrabold text-xs sm:text-sm cursor-pointer"
              >
                Haritaya Dön
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
