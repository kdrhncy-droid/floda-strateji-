import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mic, MicOff, PhoneCall, PhoneOff, Send, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { useAiDiplomacyStore } from '../../../store/useAiDiplomacyStore';
import { useGameStore } from '../../../store/useGameStore';
import type { AiLeaderChatMessage } from '../../../types/aiDiplomacy';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import {
  getSpeechRecognitionCtor,
  openMicrophoneRecorderStream,
  speakTurkishLeaderVoice,
  transcribeAudioBlobOnServer,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionInstanceLike,
} from './voiceAudioHelpers';

export { speakTurkishLeaderVoice };

const EMPTY_MESSAGES: AiLeaderChatMessage[] = [];

interface RedLineVoicePhoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  speakerNationId: string;
  explicitTargetNationId?: string | null;
}

export const RedLineVoicePhoneModal: React.FC<RedLineVoicePhoneModalProps> = ({
  isOpen,
  onClose,
  speakerNationId,
  explicitTargetNationId = null,
}) => {
  const playerNationId = useGameStore((s) => s.playerNationId);
  const nations = useGameStore((s) => s.nations);

  const chatMessages = useAiDiplomacyStore((s) => s.chatsByNationId[speakerNationId] ?? EMPTY_MESSAGES);
  const isLoading = useAiDiplomacyStore((s) => Boolean(s.isLoadingByNationId[speakerNationId]));
  const customPlayerRulerName = useAiDiplomacyStore((s) => s.customPlayerRulerName);
  const adminLabToken = useAiDiplomacyStore((s) => s.adminLabToken);
  const sendLeaderMessage = useAiDiplomacyStore((s) => s.sendLeaderMessage);
  const recordTokenUsage = useAiDiplomacyStore((s) => s.recordTokenUsage);

  const [isListeningMic, setIsListeningMic] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [isLeaderSpeaking, setIsLeaderSpeaking] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [spokenDraft, setSpokenDraft] = useState('');
  const [micStatusNote, setMicStatusNote] = useState<string | null>(null);
  const [showIframeBypassLink, setShowIframeBypassLink] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const liveTranscriptRef = useRef<string>('');
  const lastSpokenMessageIdRef = useRef<string | null>(null);

  const cleanupMicResources = () => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) track.stop();
      mediaStreamRef.current = null;
    }
  };

  const isActiveCallRef = useRef(false);

  useEffect(() => {
    isActiveCallRef.current = isOpen;
    if (!isOpen) {
      setCallSeconds(0);
      cleanupMicResources();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      setIsListeningMic(false);
      setIsTranscribingAudio(false);
      setIsLeaderSpeaking(false);
      return;
    }
    const timer = window.setInterval(() => setCallSeconds((prev) => prev + 1), 1000);
    return () => {
      isActiveCallRef.current = false;
      window.clearInterval(timer);
      cleanupMicResources();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !voiceOutputEnabled || chatMessages.length === 0) return;
    const latest = chatMessages[chatMessages.length - 1];
    if (latest && latest.sender === 'LEADER' && latest.id !== lastSpokenMessageIdRef.current) {
      lastSpokenMessageIdRef.current = latest.id;
      speakTurkishLeaderVoice(latest.text, speakerNationId, setIsLeaderSpeaking);
    }
  }, [chatMessages, isOpen, voiceOutputEnabled, speakerNationId]);

  if (!isOpen) return null;

  const playerNation = nations[playerNationId];
  const speakerNation = nations[speakerNationId];
  if (!playerNation || !speakerNation) return null;

  const cleanPlayer = cleanNationName(playerNation.name);
  const cleanSpeaker = cleanNationName(speakerNation.name);
  const playerRuler = customPlayerRulerName || playerNation.ruler?.name || `${cleanPlayer} Lideri`;
  const speakerRuler = speakerNation.ruler?.name || `${cleanSpeaker} Devlet Lideri`;

  const formatDuration = (sec: number) =>
    `${Math.floor(sec / 60).toString().padStart(2, '0')}:${(sec % 60).toString().padStart(2, '0')}`;

  const stopAndProcessRecording = async (autoSendAfterTranscribe: boolean) => {
    setIsListeningMic(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupMicResources();
      return;
    }

    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      try {
        recorder.stop();
      } catch {
        resolve();
      }
    });

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;

    const existingText = (liveTranscriptRef.current || spokenDraft).trim();
    if (existingText) {
      setSpokenDraft(existingText);
      if (autoSendAfterTranscribe) {
        setSpokenDraft('');
        liveTranscriptRef.current = '';
        await sendLeaderMessage({
          speakerNationId,
          playerMessage: existingText,
          explicitTargetNationId,
          channelLabel: 'PHONE_CALL',
        });
      }
      return;
    }

    if (recordedChunksRef.current.length === 0) return;

    const mimeType = recorder.mimeType || 'audio/webm';
    const audioBlob = new Blob(recordedChunksRef.current, { type: mimeType });
    recordedChunksRef.current = [];
    if (audioBlob.size < 300) return;

    setIsTranscribingAudio(true);
    setMicStatusNote('Sesiniz şifreli hatta çözümleniyor...');
    try {
      const { transcript, tokenUsage } = await transcribeAudioBlobOnServer(
        audioBlob,
        mimeType,
        adminLabToken
      );
      recordTokenUsage(tokenUsage);
      setIsTranscribingAudio(false);

      if (transcript) {
        setMicStatusNote(null);
        if (autoSendAfterTranscribe) {
          setSpokenDraft('');
          liveTranscriptRef.current = '';
          await sendLeaderMessage({
            speakerNationId,
            playerMessage: transcript,
            explicitTargetNationId,
            channelLabel: 'PHONE_CALL',
          });
        } else {
          setSpokenDraft(transcript);
        }
      } else {
        setMicStatusNote(
          'Ses kaydında net bir cümle algılanamadı; tekrar konuşabilir veya aşağıdan yazabilirsiniz.'
        );
      }
    } catch {
      setIsTranscribingAudio(false);
      setMicStatusNote(
        'Ses çözümlenirken bağlantı gecikmesi oldu; tekrar deneyebilir veya yazabilirsiniz.'
      );
    }
  };

  const toggleMicrophone = async () => {
    sound.playClick();

    if (isListeningMic) {
      await stopAndProcessRecording(true);
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsLeaderSpeaking(false);
    }

    setMicStatusNote(null);
    setShowIframeBypassLink(false);
    liveTranscriptRef.current = '';
    recordedChunksRef.current = [];

    const { stream, recorder, permissionBlocked } =
      await openMicrophoneRecorderStream((chunk) => {
        recordedChunksRef.current.push(chunk);
      });

    if (!isActiveCallRef.current) {
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
      return;
    }

    if (permissionBlocked) {
      setShowIframeBypassLink(true);
      setMicStatusNote(
        'Önizleme penceresi (iframe) mikrofon iznini kısıtlıyor olabilir. Sayfayı bir kez yenileyin veya sağdaki "Yeni Sekmede Tam Ekran Aç" butonuna basın.'
      );
      return;
    }

    if (stream) mediaStreamRef.current = stream;
    if (recorder) {
      mediaRecorderRef.current = recorder;
      setIsListeningMic(true);
    }

    const Ctor = getSpeechRecognitionCtor();
    if (Ctor) {
      try {
        const rec = new Ctor();
        rec.lang = 'tr-TR';
        rec.continuous = true;
        rec.interimResults = true;

        rec.onresult = (event: SpeechRecognitionEventLike) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i += 1) {
            combined += event.results[i][0].transcript + ' ';
          }
          const cleaned = combined.trim();
          liveTranscriptRef.current = cleaned;
          setSpokenDraft(cleaned);
        };

        rec.onerror = (ev) => {
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state === 'recording'
          ) {
            return;
          }
          setIsListeningMic(false);
          if (
            ev.error === 'not-allowed' ||
            ev.error === 'service-not-allowed'
          ) {
            setShowIframeBypassLink(true);
            setMicStatusNote(
              'Önizleme çerçevesi mikrofonu engelledi. Sayfayı yenileyin veya "Yeni Sekmede Tam Ekran Aç" butonuna tıklayın.'
            );
          }
        };

        rec.onend = () => {
          if (
            !mediaRecorderRef.current ||
            mediaRecorderRef.current.state !== 'recording'
          ) {
            setIsListeningMic(false);
          }
        };

        recognitionRef.current = rec;
        setIsListeningMic(true);
        rec.start();
      } catch {
        // MediaRecorder is still running
      }
    }

    if (!stream && !Ctor) {
      setMicStatusNote(
        'Cihazınızda ses kaydı desteklenmiyor; aşağıdaki satırdan yazarak konuşabilirsiniz.'
      );
    }
  };

  const handleSendSpokenOrTyped = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isListeningMic) {
      await stopAndProcessRecording(true);
      return;
    }

    const msg = spokenDraft.trim();
    if (!msg || isLoading || isTranscribingAudio) return;

    sound.playClick();
    setSpokenDraft('');
    liveTranscriptRef.current = '';
    await sendLeaderMessage({
      speakerNationId,
      playerMessage: msg,
      explicitTargetNationId,
      channelLabel: 'PHONE_CALL',
    });
  };

  return (
    <div
      data-testid="red-line-voice-phone-modal"
      className="fixed inset-0 z-[98] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-gradient-to-b from-[#17120e] via-[#120e0a] to-[#0d0a07] border-2 border-[#c89d54]/80 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-[#f5ecd9]">
        <header className="px-4 py-3 bg-[#1f1710] border-b border-[#c89d54]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <div>
              <div className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-[#f5ead4] flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-emerald-400" />
                <span>Kırmızı Hat · Canlı Lider Telefon Görüşmesi</span>
              </div>
              <div className="text-[11px] text-[#b9aa90] font-mono-num">
                Şifreli Devlet Hattı Bağlı · Süre: {formatDuration(callSeconds)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                if (
                  voiceOutputEnabled &&
                  typeof window !== 'undefined' &&
                  'speechSynthesis' in window
                ) {
                  window.speechSynthesis.cancel();
                  setIsLeaderSpeaking(false);
                }
                setVoiceOutputEnabled((v) => !v);
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                voiceOutputEnabled
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                  : 'bg-[#241c14] border-[#4a3b2a] text-[#a99b84]'
              }`}
            >
              {voiceOutputEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Hoparlör Açık</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Sessiz</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="end-red-line-call-btn"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-800 border border-rose-400/60 text-xs font-extrabold text-rose-100 flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>Telefonu Kapat</span>
            </button>
          </div>
        </header>

        <div className="px-4 py-3 bg-[#14100b] border-b border-[#2e2419] grid grid-cols-2 gap-3">
          <div
            className={`rounded-xl p-3 border flex items-center gap-3 transition-all ${
              isListeningMic
                ? 'bg-emerald-950/35 border-emerald-400 shadow-md'
                : 'bg-[#1a140e] border-[#382d20]'
            }`}
          >
            <NationFlagCanvasBadge
              nationId={playerNation.id}
              flagCode={playerNation.flagCode}
              color={playerNation.color}
              width={42}
              height={28}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-[#faf3e3] truncate">
                {playerRuler}
              </div>
              <div className="text-[11px] text-[#c89d54] truncate">
                {cleanPlayer} (Siz)
              </div>
              <div className="text-[10px] mt-0.5 text-emerald-300 font-semibold">
                {isListeningMic
                  ? '● Mikrofon Kaydediyor (Konuşun...)'
                  : isTranscribingAudio
                  ? '● Sesiniz Çözümleniyor...'
                  : 'Hat Açık'}
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl p-3 border flex items-center gap-3 transition-all ${
              isLeaderSpeaking || isLoading
                ? 'bg-[#2b2013] border-[#e0bc78] shadow-md'
                : 'bg-[#1a140e] border-[#382d20]'
            }`}
          >
            <NationFlagCanvasBadge
              nationId={speakerNation.id}
              flagCode={speakerNation.flagCode}
              color={speakerNation.color}
              width={42}
              height={28}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-[#faf3e3] truncate">
                {speakerRuler}
              </div>
              <div className="text-[11px] text-[#e0bc78] truncate">
                {cleanSpeaker}
              </div>
              <div className="text-[10px] mt-0.5 text-[#f0d9a6] font-semibold">
                {isLoading
                  ? '● Düşünüyor...'
                  : isLeaderSpeaking
                  ? '🔊 Telefonda Konuşuyor...'
                  : 'Sizi Dinliyor'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0f0c09]">
          {chatMessages.length === 0 ? (
            <div className="text-center py-6 px-4 text-xs text-[#a99b84] space-y-1.5">
              <p className="text-sm font-bold text-[#f3ead7]">
                {speakerRuler} telefonda: &ldquo;Evet {playerRuler}, seni
                dinliyorum. Ne konuşmak istiyorsun?&rdquo;
              </p>
              <p>
                Aşağıdaki <strong>Mikrofonla Sesli Konuş</strong> butonuna basıp
                konuşun; sözünüz bittiğinde tekrar basınca söyledikleriniz
                otomatik olarak lidere iletilir.
              </p>
            </div>
          ) : (
            chatMessages.slice(-8).map((msg) => {
              const isPlayer = msg.sender === 'PLAYER';
              return (
                <div
                  key={msg.id}
                  className={`rounded-xl p-3 text-xs space-y-1.5 border ${
                    isPlayer
                      ? 'bg-[#221a11] border-[#c89d54]/45 ml-6'
                      : 'bg-[#17130e] border-[#3d3123] mr-6'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#e0bc78]">
                      {isPlayer
                        ? `${playerRuler} (${cleanPlayer})`
                        : `${speakerRuler} (${cleanSpeaker})`}
                    </span>
                    {!isPlayer && (
                      <button
                        type="button"
                        onClick={() =>
                          speakTurkishLeaderVoice(
                            msg.text,
                            speakerNationId,
                            setIsLeaderSpeaking
                          )
                        }
                        className="px-2 py-0.5 rounded bg-[#261e15] hover:bg-[#35291c] border border-[#c89d54]/40 text-[10px] font-bold text-[#e0bc78] flex items-center gap-1 cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>Tekrar Dinle</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[#faf3e3] leading-relaxed">{msg.text}</p>
                  {msg.appliedEffects && msg.appliedEffects.length > 0 && (
                    <div className="pt-1 space-y-0.5 text-[11px] font-mono-num text-emerald-300">
                      {msg.appliedEffects.map((ef) => (
                        <div key={ef} className="flex items-center gap-1.5">
                          {msg.decisionAction === 'LEAK_PLOT_AND_SANCTION' ||
                          msg.decisionAction === 'IMPOSE_DIRECT_SANCTIONS' ? (
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                          <span>{ef}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {(isLoading || isTranscribingAudio) && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1c1610] border border-[#c89d54]/40 text-xs text-[#e0bc78]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                {isTranscribingAudio
                  ? 'Konuşmanız çözümlenip lidere aktarılıyor...'
                  : `${speakerRuler} hattın diğer ucunda yanıtlıyor...`}
              </span>
            </div>
          )}
        </div>

        <footer className="p-3.5 bg-[#19130e] border-t border-[#34291d] space-y-2.5">
          {micStatusNote && (
            <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/40 rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <span>{micStatusNote}</span>
              {showIframeBypassLink && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded bg-[#c89d54] hover:bg-[#d8af66] text-[#14100c] font-extrabold text-[10.5px] inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Yeni Sekmede Tam Ekran Aç</span>
                </a>
              )}
            </div>
          )}

          <form
            onSubmit={handleSendSpokenOrTyped}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <button
              type="button"
              data-testid="red-line-mic-toggle-btn"
              disabled={isTranscribingAudio || isLoading}
              onClick={() => void toggleMicrophone()}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0 border disabled:opacity-50 ${
                isListeningMic
                  ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-300 animate-pulse'
                  : 'bg-[#271f16] hover:bg-[#362b1e] text-[#e0bc78] border-[#c89d54]/60'
              }`}
            >
              {isListeningMic ? (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>Konuşmayı Bitir &amp; Gönder</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Mikrofonla Sesli Konuş</span>
                </>
              )}
            </button>

            <input
              type="text"
              data-testid="red-line-voice-input"
              value={spokenDraft}
              disabled={isLoading || isTranscribingAudio}
              onChange={(e) => setSpokenDraft(e.target.value)}
              placeholder={
                isListeningMic
                  ? 'Mikrofon açık, konuşun... Bitince kırmızı butona basın.'
                  : `${speakerRuler} ile telefonda konuşun (sesli söyleyin veya buraya yazın)...`
              }
              className="flex-1 min-h-[44px] rounded-xl bg-[#110d0a] border border-[#c89d54]/60 focus:border-[#e0bc78] px-3 py-2 text-xs text-[#faf3e3] placeholder-[#8f826d] focus:outline-none"
            />

            <button
              type="submit"
              data-testid="red-line-send-btn"
              disabled={
                isLoading ||
                isTranscribingAudio ||
                (!isListeningMic && !spokenDraft.trim())
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#c89d54] hover:bg-[#d8af66] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Telefonda Söyle</span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
};
