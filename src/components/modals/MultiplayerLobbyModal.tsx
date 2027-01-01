import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  FolderOpen,
  Handshake,
  Link2,
  Lock,
  LogOut,
  Play,
  Save,
  Search,
  Send,
  Shield,
  Trash2,
  Upload,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { GAME_MODES } from '../../data/world2026Data';
import { initializeWorld2026 } from '../../engine/worldBuilder';
import { formatGameDate } from '../../engine/simulationEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { multiplayerClient } from '../../multiplayer/multiplayerClient';
import {
  deleteOnlineCampaignFromIdb,
  listOnlineCampaignSaves,
  parseOnlineCampaignSaveJson,
  saveOnlineCampaignToIdb,
  toOnlineSaveSummary,
} from '../../multiplayer/onlineSaveManager';
import {
  normalizeRoomCode,
  OnlineCampaignSaveFile,
} from '../../multiplayer/protocol';
import { useMultiplayerStore } from '../../store/useMultiplayerStore';
import { GameModeId, Nation } from '../../types/game';
import { sound } from '../../utils/soundEngine';

const SCENARIO_NATIONS_CACHE = new Map<GameModeId, Nation[]>();

function getNationsForScenario(mode: GameModeId): Nation[] {
  const cached = SCENARIO_NATIONS_CACHE.get(mode);
  if (cached) return cached;
  const bundle = initializeWorld2026(mode);
  const provCounts: Record<string, number> = {};
  for (const t of Object.values(bundle.territories)) {
    provCounts[t.ownerId] = (provCounts[t.ownerId] || 0) + 1;
  }
  const list = Object.values(bundle.nations)
    .filter((n) => n && !n.isEliminated && (provCounts[n.id] || 0) > 0)
    .sort((a, b) => (provCounts[b.id] || 0) - (provCounts[a.id] || 0));
  SCENARIO_NATIONS_CACHE.set(mode, list);
  return list;
}

export const MultiplayerLobbyModal: React.FC = () => {
  const {
    isLobbyModalOpen,
    initialJoinCode,
    connectionStatus,
    seat,
    room,
    chatMessages,
    errorMessage,
    roomClosedNotice,
    closeLobbyModal,
    clearError,
    clearRoomClosedNotice,
  } = useMultiplayerStore();

  const [entryTab, setEntryTab] = useState<'CREATE' | 'JOIN'>('CREATE');
  const [playerName, setPlayerName] = useState<string>('Komutan');
  const [createMode, setCreateMode] = useState<GameModeId>('EMPIRES_1440');
  const [coopAlliedStart, setCoopAlliedStart] = useState<boolean>(true);
  const [hostOnlySpeedControl, setHostOnlySpeedControl] = useState<boolean>(false);
  const [savedCampaigns, setSavedCampaigns] = useState<OnlineCampaignSaveFile[]>([]);
  const [selectedSave, setSelectedSave] = useState<OnlineCampaignSaveFile | null>(null);
  const [saveUploadError, setSaveUploadError] = useState<string | null>(null);
  const [isPreparingSave, setIsPreparingSave] = useState<boolean>(false);
  const [joinCode, setJoinCode] = useState<string>('');
  const [nationSearch, setNationSearch] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [chatDraft, setChatDraft] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isLobbyModalOpen && initialJoinCode) {
      setJoinCode(initialJoinCode);
      setEntryTab('JOIN');
    }
  }, [isLobbyModalOpen, initialJoinCode]);

  useEffect(() => {
    if (!isLobbyModalOpen || room) return;
    let cancelled = false;
    void listOnlineCampaignSaves().then((list) => {
      if (!cancelled) {
        setSavedCampaigns(list);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLobbyModalOpen, room]);

  const activeScenarioMode: GameModeId = room?.gameMode ?? createMode;
  const scenarioNations = useMemo(
    () => (isLobbyModalOpen && room ? getNationsForScenario(activeScenarioMode) : []),
    [isLobbyModalOpen, room, activeScenarioMode]
  );

  const nationsById = useMemo(() => {
    const map: Record<string, Nation> = {};
    for (const n of scenarioNations) {
      map[n.id] = n;
    }
    return map;
  }, [scenarioNations]);

  const filteredNations = useMemo(() => {
    const q = nationSearch.trim().toLowerCase();
    if (!q) return scenarioNations.slice(0, 60);
    return scenarioNations
      .filter((n) => n.name.toLowerCase().includes(q))
      .slice(0, 60);
  }, [scenarioNations, nationSearch]);

  if (!isLobbyModalOpen) return null;

  const isHost = seat === 'HOST';
  const mySeatInfo = room ? (isHost ? room.host : room.guest) : null;
  const partnerSeatInfo = room ? (isHost ? room.guest : room.host) : null;
  const inviteUrl = room
    ? `${window.location.origin}/?room=${encodeURIComponent(room.roomCode)}`
    : '';

  const handleCopyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored cleanly
    }
    if (kind === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleSelectSavedCampaign = (save: OnlineCampaignSaveFile | null) => {
    sound.playClick();
    setSaveUploadError(null);
    setSelectedSave(save);
    if (save) {
      setCreateMode(save.gameMode);
      setCoopAlliedStart(save.coopAlliedStart);
      setHostOnlySpeedControl(save.hostOnlySpeedControl);
    }
  };

  const handleUploadSaveFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaveUploadError(null);
    if (file.size > 6 * 1024 * 1024) {
      setSaveUploadError('Kayıt dosyası 6 MB sınırını aşıyor.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseOnlineCampaignSaveJson(text);
      if (!parsed.ok) {
        setSaveUploadError(parsed.error);
        return;
      }
      const nextList = await saveOnlineCampaignToIdb(parsed.save);
      setSavedCampaigns(nextList);
      handleSelectSavedCampaign(parsed.save);
    } catch {
      setSaveUploadError('Dosya okunamadı.');
    }
  };

  const handleDeleteSavedCampaign = async (saveId: string) => {
    sound.playClick();
    const nextList = await deleteOnlineCampaignFromIdb(saveId);
    setSavedCampaigns(nextList);
    if (selectedSave?.id === saveId) {
      setSelectedSave(null);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    sound.playClick();
    clearError();
    clearRoomClosedNotice();
    setSaveUploadError(null);

    if (selectedSave) {
      setIsPreparingSave(true);
      const prep = await multiplayerClient.prepareSavedOnlineCampaign(selectedSave);
      setIsPreparingSave(false);
      if (!prep.ok) {
        setSaveUploadError(prep.error);
        return;
      }
      multiplayerClient.createRoom({
        playerName: playerName.trim() || 'Ev Sahibi',
        gameMode: selectedSave.gameMode,
        nationId: selectedSave.hostNationId,
        coopAlliedStart: selectedSave.coopAlliedStart,
        hostOnlySpeedControl,
        resumeSaveId: prep.saveId,
      });
      return;
    }

    multiplayerClient.createRoom({
      playerName: playerName.trim() || 'Ev Sahibi',
      gameMode: createMode,
      nationId: '792',
      coopAlliedStart,
      hostOnlySpeedControl,
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    sound.playClick();
    clearError();
    clearRoomClosedNotice();
    const normalized = normalizeRoomCode(joinCode);
    multiplayerClient.joinRoom({
      roomCode: normalized || joinCode.trim(),
      playerName: playerName.trim() || 'Misafir',
    });
  };

  const handleSendLobbyChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    multiplayerClient.sendChat(chatDraft);
    setChatDraft('');
  };

  const handleCloseOrLeave = () => {
    sound.playClick();
    if (room) {
      multiplayerClient.leaveRoom();
    }
    closeLobbyModal();
  };

  const canHostStart = Boolean(
    isHost &&
      room?.guest?.connected &&
      room.guest.ready &&
      room.host.nationId !== room.guest.nationId
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="2 Kişilik Online Özel Oda"
      data-testid="multiplayer-lobby-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#090807]/85 backdrop-blur-sm p-3 sm:p-5"
    >
      <div className="aoh3-menu-panel relative w-full max-w-4xl max-h-[92dvh] rounded-2xl border border-[#c89d54]/45 shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-[#f4ead5]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#c89d54]/30 bg-gradient-to-r from-[#1e1812] via-[#261f16] to-[#1e1812]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#c89d54]/20 border border-[#c89d54]/50 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-[#e6c27a]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7ebd4] truncate">
                2 Kişilik Online · Özel Oda
              </h2>
              <p className="text-[11px] text-[#baa98c] truncate">
                Canlı sunucu senkronizasyonlu özel sefer — şifreli davet koduyla birlikte oynayın
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connectionStatus === 'CONNECTED' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-950/70 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300">
                <Wifi className="w-3.5 h-3.5" />
                Bağlı
              </span>
            )}
            <button
              type="button"
              onClick={handleCloseOrLeave}
              data-testid="mp-close-modal-btn"
              aria-label="Kapat"
              className="p-2 rounded-lg bg-[#2a2219] hover:bg-[#3a2f22] border border-[#c89d54]/30 text-[#d8c8a9] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notices / Errors */}
        {(errorMessage || roomClosedNotice) && (
          <div
            data-testid="mp-error-banner"
            className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-rose-950/75 border border-rose-500/50 text-xs text-rose-100 flex items-center justify-between gap-2"
          >
            <span>{errorMessage || roomClosedNotice}</span>
            <button
              type="button"
              onClick={() => {
                clearError();
                clearRoomClosedNotice();
              }}
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!room ? (
            <div className="max-w-xl mx-auto space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#14100c] border border-[#c89d54]/25">
                <button
                  type="button"
                  data-testid="mp-tab-create"
                  onClick={() => {
                    sound.playClick();
                    setEntryTab('CREATE');
                    clearError();
                  }}
                  className={`py-2.5 rounded-lg text-sm font-bold transition cursor-pointer ${
                    entryTab === 'CREATE'
                      ? 'bg-[#c89d54] text-[#17120c] shadow'
                      : 'text-[#cbbca0] hover:bg-[#231c14]'
                  }`}
                >
                  Özel Oda Kur
                </button>
                <button
                  type="button"
                  data-testid="mp-tab-join"
                  onClick={() => {
                    sound.playClick();
                    setEntryTab('JOIN');
                    clearError();
                  }}
                  className={`py-2.5 rounded-lg text-sm font-bold transition cursor-pointer ${
                    entryTab === 'JOIN'
                      ? 'bg-[#c89d54] text-[#17120c] shadow'
                      : 'text-[#cbbca0] hover:bg-[#231c14]'
                  }`}
                >
                  Odaya Katıl
                </button>
              </div>

              {entryTab === 'CREATE' ? (
                <form id="mp-create-room-form" onSubmit={handleCreateRoom} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#d6c29d] mb-1.5">
                      Oyuncu Adınız
                    </label>
                    <input
                      type="text"
                      maxLength={22}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      data-testid="mp-player-name-input"
                      placeholder="Örn. Kerem"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#14100c] border border-[#c89d54]/35 text-sm text-[#f7ebd4] focus:outline-none focus:border-[#e6c27a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#d6c29d] mb-1.5">
                      Senaryo Dönemi
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {GAME_MODES.slice(0, 6).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={Boolean(selectedSave)}
                          onClick={() => {
                            sound.playClick();
                            setCreateMode(m.id);
                          }}
                          className={`px-3 py-2.5 rounded-lg border text-left transition ${
                            selectedSave
                              ? createMode === m.id
                                ? 'bg-[#c89d54]/20 border-[#e6c27a] text-[#fff4de] opacity-85 cursor-not-allowed'
                                : 'bg-[#17130e] border-[#c89d54]/15 text-[#8a7c66] opacity-55 cursor-not-allowed'
                              : createMode === m.id
                              ? 'bg-[#c89d54]/20 border-[#e6c27a] text-[#fff4de] cursor-pointer'
                              : 'bg-[#17130e] border-[#c89d54]/25 text-[#c7b89c] hover:border-[#c89d54]/50 cursor-pointer'
                          }`}
                        >
                          <div className="font-display text-sm font-bold">
                            {m.id === 'EMPIRES_1440'
                              ? '1440'
                              : m.id === 'EMPIRES_1512'
                              ? '1512'
                              : m.id === 'EMPIRES_1683'
                              ? '1683'
                              : m.id === 'SICK_MAN_1876'
                              ? '1876'
                              : m.id === 'WW2_1934'
                              ? '1934'
                              : '2026'}
                          </div>
                          <div className="text-[11px] opacity-80 truncate">
                            {m.name}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Resume From Saved Online Campaign */}
                  <div className="p-3.5 rounded-xl bg-[#16120d] border border-[#c89d54]/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#f2dfb7] flex items-center gap-1.5">
                        <FolderOpen className="w-4 h-4 text-[#e0bc78]" />
                        Kayıtlı Online Seferden Devam Et
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".json,.floda-mp.json,application/json"
                          data-testid="mp-resume-file-input"
                          onChange={(e) => void handleUploadSaveFile(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          data-testid="mp-upload-save-btn"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1 rounded-md bg-[#261f16] hover:bg-[#342a1e] border border-[#c89d54]/40 text-[11px] font-semibold text-[#f1deb8] flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          Dosya Yükle
                        </button>
                      </div>
                    </div>

                    {saveUploadError && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200">
                        {saveUploadError}
                      </div>
                    )}

                    {selectedSave ? (
                      <div
                        data-testid="mp-selected-save-card"
                        className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/45 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-emerald-200 flex items-center gap-1.5 truncate">
                            <Save className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{selectedSave.label}</span>
                          </div>
                          <div className="text-[11px] text-emerald-100/80 truncate">
                            {formatGameDate(selectedSave.tick, selectedSave.gameMode)} ·{' '}
                            {toOnlineSaveSummary(selectedSave).hostNationName} &{' '}
                            {toOnlineSaveSummary(selectedSave).guestNationName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectSavedCampaign(null)}
                          className="px-2 py-1 rounded bg-[#231c14] hover:bg-[#32281d] border border-[#c89d54]/30 text-[11px] font-semibold text-[#ead8b4] shrink-0 cursor-pointer"
                        >
                          Yeni Sefer
                        </button>
                      </div>
                    ) : savedCampaigns.length > 0 ? (
                      <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                        {savedCampaigns.map((s) => {
                          const meta = toOnlineSaveSummary(s);
                          return (
                            <div
                              key={s.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#1d1710] border border-[#c89d54]/20 hover:border-[#c89d54]/45 text-xs"
                            >
                              <button
                                type="button"
                                data-testid={`mp-saved-item-${s.id}`}
                                onClick={() => handleSelectSavedCampaign(s)}
                                className="flex-1 text-left min-w-0 cursor-pointer"
                              >
                                <div className="font-semibold text-[#f3e3c3] truncate">
                                  {meta.label}
                                </div>
                                <div className="text-[10.5px] text-[#aa9b81] truncate">
                                  {formatGameDate(meta.tick, meta.gameMode)} ·{' '}
                                  {meta.hostNationName} & {meta.guestNationName}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSavedCampaign(s.id)}
                                title="Kaydı sil"
                                className="p-1 rounded text-[#9d8e75] hover:text-rose-300 hover:bg-rose-950/40 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#9b8d75]">
                        Kayıtlı online sefer yok. Oyun içinden kaydettikleriniz burada görünür veya <code>.floda-mp.json</code> yükleyebilirsiniz.
                      </p>
                    )}
                  </div>

                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#1a150f] border border-[#c89d54]/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coopAlliedStart}
                      disabled={Boolean(selectedSave)}
                      onChange={(e) => setCoopAlliedStart(e.target.checked)}
                      data-testid="mp-coop-toggle"
                      className="mt-1 accent-[#c89d54] w-4 h-4"
                    />
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-[#f2dfb7] flex items-center gap-1.5">
                        <Handshake className="w-4 h-4 text-[#e0bc78]" />
                        İttifak Başlangıcı (Ortak Oyun)
                      </div>
                      <p className="text-[#b8a98e] mt-0.5">
                        İki ülke doğrudan +90 dostluk, Savunma İttifakı, Ticaret Antlaşması ve Kara Geçiş Hakkı ile omuz omuza başlar.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#1a150f] border border-[#c89d54]/30 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hostOnlySpeedControl}
                      onChange={(e) => setHostOnlySpeedControl(e.target.checked)}
                      data-testid="mp-host-speed-lock-toggle"
                      className="mt-1 accent-[#c89d54] w-4 h-4"
                    />
                    <div className="text-xs leading-relaxed">
                      <div className="font-bold text-[#f2dfb7] flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-[#e0bc78]" />
                        Hızı Sadece Kurucu Yönetir
                      </div>
                      <p className="text-[#b8a98e] mt-0.5">
                        Açık olduğunda duraklatma ve oyun hızını (1x–4x) yalnızca oda kurucusu değiştirebilir.
                      </p>
                    </div>
                  </label>

                </form>
              ) : (
                <form id="mp-join-room-form" onSubmit={handleJoinRoom} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#d6c29d] mb-1.5">
                      Oyuncu Adınız
                    </label>
                    <input
                      type="text"
                      maxLength={22}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      data-testid="mp-join-name-input"
                      placeholder="Örn. Selin"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#14100c] border border-[#c89d54]/35 text-sm text-[#f7ebd4] focus:outline-none focus:border-[#e6c27a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#d6c29d] mb-1.5">
                      Özel Oda Kodu
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      data-testid="mp-room-code-input"
                      placeholder="Örn. FL-4K9M"
                      className="w-full px-3.5 py-3 rounded-lg bg-[#14100c] border border-[#c89d54]/45 text-center font-mono text-lg font-bold tracking-[0.22em] text-[#f7dfab] uppercase focus:outline-none focus:border-[#e6c27a]"
                    />
                  </div>

                </form>
              )}

              <div className="p-3 rounded-xl bg-[#16120d]/90 border border-[#c89d54]/20 text-[11px] text-[#b4a58a] flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#c89d54] shrink-0 mt-0.5" />
                <span>
                  Odanız yalnızca 2 kişiliktir. Bağlantı koparsa oyun otomatik duraklatılır ve koltuğunuz 10 dakika boyunca güvenli oturum anahtarıyla saklanır.
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-3.5">
                <div className="p-3.5 rounded-xl bg-[#18130d] border border-[#c89d54]/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-widest text-[#b8a586] font-semibold">
                      Özel Oda Kodu
                    </span>
                    <span className="text-[11px] font-semibold text-[#e4c27c]">
                      {room.coopAlliedStart ? 'İttifak Modu' : 'Serbest Diplomasi'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      data-testid="mp-room-code-display"
                      className="font-mono text-2xl font-extrabold tracking-[0.2em] text-[#fae3b2]"
                    >
                      {room.roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(room.roomCode, 'code')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2a2117] hover:bg-[#3a2e20] border border-[#c89d54]/35 text-xs font-semibold text-[#f1dfc0] flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Kod
                        </>
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="mp-copy-invite-btn"
                    onClick={() => handleCopyText(inviteUrl, 'link')}
                    className="w-full py-2 px-3 rounded-lg bg-[#c89d54]/15 hover:bg-[#c89d54]/25 border border-[#c89d54]/45 text-xs font-bold text-[#f4dfb6] flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Davet Linki Kopyalandı!
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Davet Linkini Kopyala (?room={room.roomCode})
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-2">
                  {[
                    { label: 'Ev Sahibi', info: room.host, isMe: isHost },
                    { label: 'Partner', info: room.guest, isMe: !isHost },
                  ].map((slot) => {
                    const nat = slot.info ? nationsById[slot.info.nationId] : null;
                    return (
                      <div
                        key={slot.label}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          slot.isMe
                            ? 'bg-[#241c13] border-[#e0bc78]/60'
                            : 'bg-[#17130e] border-[#c89d54]/25'
                        }`}
                      >
                        {slot.info ? (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <NationFlagCanvasBadge
                                nationId={slot.info.nationId}
                                flagCode={nat?.flagCode || ''}
                                color={nat?.color || '#7a684a'}
                                width={34}
                                height={24}
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-[#f7ebd4] truncate flex items-center gap-1.5">
                                  <span>{slot.info.playerName}</span>
                                  {slot.isMe && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#c89d54]/25 text-[#f0d295]">
                                      Siz
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#bba98a] truncate">
                                  {nat?.name || `Ülke #${slot.info.nationId}`}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-md shrink-0 flex items-center gap-1 ${
                                slot.info.ready
                                  ? 'bg-emerald-950/80 border border-emerald-500/45 text-emerald-300'
                                  : 'bg-amber-950/60 border border-amber-500/35 text-amber-300'
                              }`}
                            >
                              {slot.info.ready ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Hazır
                                </>
                              ) : (
                                'Seçiyor'
                              )}
                            </span>
                          </>
                        ) : (
                          <div className="w-full py-1.5 text-center text-xs text-[#a5967b]">
                            Partner bekleniyor... Davet linkini veya oda kodunu paylaşın.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {isHost && (
                  <div className="p-3 rounded-xl bg-[#16120d] border border-[#c89d54]/25 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#d2be98]">
                        {room.resumedFromSave ? 'Senaryo (Kayıttan):' : 'Senaryo:'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            'EMPIRES_1440',
                            'EMPIRES_1512',
                            'EMPIRES_1683',
                            'SICK_MAN_1876',
                            'WW2_1934',
                            'STANDARD_2026',
                          ] as GameModeId[]
                        ).map((m) => (
                          <button
                            key={m}
                            type="button"
                            disabled={Boolean(room.resumedFromSave)}
                            onClick={() =>
                              multiplayerClient.updateLobby({ gameMode: m })
                            }
                            className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                              room.resumedFromSave
                                ? room.gameMode === m
                                  ? 'bg-[#c89d54] text-[#17120c] opacity-80 cursor-not-allowed'
                                  : 'bg-[#241d15] text-[#7c6f59] opacity-50 cursor-not-allowed'
                                : room.gameMode === m
                                ? 'bg-[#c89d54] text-[#17120c] cursor-pointer'
                                : 'bg-[#241d15] text-[#c7b79b] hover:bg-[#32281d] cursor-pointer'
                            }`}
                          >
                            {m === 'EMPIRES_1440'
                              ? '1440'
                              : m === 'EMPIRES_1512'
                              ? '1512'
                              : m === 'EMPIRES_1683'
                              ? '1683'
                              : m === 'SICK_MAN_1876'
                              ? '1876'
                              : m === 'WW2_1934'
                              ? '1934'
                              : '2026'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {!room.resumedFromSave && (
                      <label className="flex items-center justify-between gap-2 text-xs text-[#d6c5a7] cursor-pointer">
                        <span className="flex items-center gap-1.5">
                          <Handshake className="w-3.5 h-3.5 text-[#e0bc78]" />
                          İttifak Başlangıcı (Ortak Oyun)
                        </span>
                        <input
                          type="checkbox"
                          checked={room.coopAlliedStart}
                          onChange={(e) =>
                            multiplayerClient.updateLobby({
                              coopAlliedStart: e.target.checked,
                            })
                          }
                          className="accent-[#c89d54] w-4 h-4"
                        />
                      </label>
                    )}
                    <label className="flex items-center justify-between gap-2 text-xs text-[#d6c5a7] cursor-pointer">
                      <span className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#e0bc78]" />
                        Hızı Sadece Kurucu Yönetir
                      </span>
                      <input
                        type="checkbox"
                        checked={room.hostOnlySpeedControl}
                        data-testid="mp-lobby-host-speed-lock-toggle"
                        onChange={(e) =>
                          multiplayerClient.updateLobby({
                            hostOnlySpeedControl: e.target.checked,
                          })
                        }
                        className="accent-[#c89d54] w-4 h-4"
                      />
                    </label>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-[#14100c] border border-[#c89d54]/25 flex flex-col h-36">
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
                    {chatMessages.length === 0 ? (
                      <div className="text-[#8e7f67] text-[11px] italic">
                        Lobi sohbeti — ülke seçiminizi buradan konuşabilirsiniz.
                      </div>
                    ) : (
                      chatMessages.map((m) => (
                        <div key={m.id} className="leading-snug">
                          <span className="font-bold text-[#e6c27a]">
                            {m.senderName}:{' '}
                          </span>
                          <span className="text-[#f1e5ce] break-words">
                            {m.text}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleSendLobbyChat} className="mt-2 flex gap-1.5">
                    <input
                      type="text"
                      maxLength={200}
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder="Mesaj yaz..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#1e1812] border border-[#c89d54]/30 text-xs text-[#f7ebd4] focus:outline-none focus:border-[#e6c27a]"
                    />
                    <button
                      type="submit"
                      aria-label="Gönder"
                      className="px-2.5 py-1.5 rounded-lg bg-[#c89d54] text-[#17120c] hover:bg-[#dcb56c] cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col rounded-xl bg-[#15110d] border border-[#c89d54]/30 overflow-hidden max-h-[460px]">
                <div className="p-3 border-b border-[#c89d54]/25 flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#c89d54] shrink-0" />
                  <input
                    type="text"
                    value={nationSearch}
                    onChange={(e) => setNationSearch(e.target.value)}
                    data-testid="mp-nation-search"
                    placeholder="Ülke ara (ör. Osmanlı, Fransa, Almanya, İspanya)..."
                    className="w-full bg-transparent text-xs sm:text-sm text-[#f7ebd4] placeholder:text-[#8f8069] focus:outline-none"
                  />
                </div>
                <div className="flex-1 overflow-y-auto p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {filteredNations.map((nat) => {
                    const isMine = mySeatInfo?.nationId === nat.id;
                    const isPartnerPick = partnerSeatInfo?.nationId === nat.id;
                    return (
                      <button
                        key={nat.id}
                        type="button"
                        disabled={isPartnerPick}
                        data-testid={`mp-nation-option-${nat.id}`}
                        onClick={() => {
                          sound.playSelectTerritory();
                          multiplayerClient.updateLobby({ nationId: nat.id });
                        }}
                        className={`px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition ${
                          isMine
                            ? 'bg-[#c89d54]/25 border-[#e6c27a] text-[#fff6e3]'
                            : isPartnerPick
                            ? 'bg-[#1b1611] border-rose-500/35 text-[#8a7c67] opacity-65 cursor-not-allowed'
                            : 'bg-[#1b1610] border-[#c89d54]/20 text-[#e2d4ba] hover:border-[#c89d54]/55 cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <NationFlagCanvasBadge
                            nationId={nat.id}
                            flagCode={nat.flagCode}
                            color={nat.color}
                            width={26}
                            height={19}
                          />
                          <span className="text-xs font-semibold truncate">
                            {nat.name}
                          </span>
                        </span>
                        {isMine && (
                          <span className="text-[10px] font-bold text-[#f3d494] shrink-0">
                            Seçili
                          </span>
                        )}
                        {isPartnerPick && (
                          <span className="text-[10px] font-bold text-rose-300 shrink-0">
                            Partner
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {room && (
          <div className="px-5 py-3.5 border-t border-[#c89d54]/30 bg-[#19140f] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCloseOrLeave}
              data-testid="mp-leave-lobby-btn"
              className="px-3.5 py-2 rounded-lg bg-[#272017] hover:bg-[#352b1f] border border-[#c89d54]/30 text-xs font-semibold text-[#d7c6a9] flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Odadan Ayrıl
            </button>

            <div className="flex items-center gap-2.5">
              {!isHost && mySeatInfo && (
                <button
                  type="button"
                  data-testid="mp-ready-btn"
                  onClick={() => {
                    sound.playClick();
                    multiplayerClient.updateLobby({ ready: !mySeatInfo.ready });
                  }}
                  className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer ${
                    mySeatInfo.ready
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400/50'
                      : 'aoh3-menu-btn-primary'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {mySeatInfo.ready ? 'Hazırım (İptal Et)' : 'Hazırım'}
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  data-testid="mp-start-game-btn"
                  disabled={!canHostStart}
                  onClick={() => {
                    sound.playClick();
                    multiplayerClient.startMatch();
                  }}
                  className="aoh3-menu-btn-primary px-6 py-2.5 rounded-xl font-display text-sm font-bold tracking-wide flex items-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {!room.guest
                    ? 'Partner Bekleniyor'
                    : !room.guest.ready
                    ? 'Partner Hazır Değil'
                    : 'Seferi Başlat'}
                </button>
              )}
            </div>
          </div>
        )}
        {/* Pinned Entry Footer (!room) so Create/Join CTA stays reachable on short landscape phones */}
        {!room && (
          <div className="px-4 sm:px-5 py-2.5 border-t border-[#c89d54]/30 bg-[#1a150f] shrink-0">
            <div className="max-w-xl mx-auto">
              {entryTab === 'CREATE' ? (
                <button
                  type="submit"
                  form="mp-create-room-form"
                  data-testid="mp-create-room-btn"
                  disabled={connectionStatus === 'CONNECTING' || isPreparingSave}
                  className="aoh3-menu-btn-primary w-full py-2.5 rounded-xl font-display text-sm font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Crown className="w-4 h-4" />
                  {isPreparingSave
                    ? 'Kayıt Hazırlanıyor...'
                    : connectionStatus === 'CONNECTING'
                    ? 'Oda Kuruluyor...'
                    : selectedSave
                    ? 'Kayıttan Özel Oda Oluştur'
                    : 'Özel Oda Oluştur'}
                </button>
              ) : (
                <button
                  type="submit"
                  form="mp-join-room-form"
                  data-testid="mp-join-room-btn"
                  disabled={connectionStatus === 'CONNECTING'}
                  className="aoh3-menu-btn-primary w-full py-2.5 rounded-xl font-display text-sm font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Users className="w-4 h-4" />
                  {connectionStatus === 'CONNECTING' ? 'Bağlanılıyor...' : 'Odaya Katıl'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
