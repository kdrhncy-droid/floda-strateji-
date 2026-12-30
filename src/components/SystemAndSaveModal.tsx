import { AoH3PaintedEmblem } from './common/AoH3PaintedEmblem';
import React, { useRef, useState } from 'react';
import {
  X,
  Save,
  Upload,
  Download,
  Trash2,
  Play,
  Square,
  Volume2,
  VolumeX,
  Globe,
  Calendar,
  CheckCircle2,
  Settings,
  History,
  Music,
  Film,
  Archive,
  SkipForward,
} from 'lucide-react';
import { CampaignDifficulty, CampaignTimelapse } from '../types/game';
import { getCampaignDifficultyProfile } from '../engine/campaignDifficulty';
import {
  deleteSaveSlot,
  exportSaveRecordToJson,
  getRollbackBackupMetadata,
  hasRollbackBackup,
  importSaveRecordFromJson,
  listAllSaveSlots,
  loadGameFromSlot,
  restoreRollbackBackup,
  SAVE_SLOT_DEFINITIONS,
  SaveSlotId,
  SaveSlotMetadata,
  SaveSlotRecord,
} from '../services/saveManager';
import { GameSettings } from '../engine/gameSettings';
import { music, MUSIC_TRACKS } from '../services/musicEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { CategorizedSettingsPanel } from './modals/CategorizedSettingsPanel';
import { NationFlagCanvasBadge } from '../map/nationFlagRenderer';
import { cleanNationName } from '../utils/formatters';
import { sound } from '../utils/soundEngine';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { useTranslation } from '../i18n/useTranslation';
import { emitManualSaveSplash } from '../services/manualSaveSplashBus';

interface SystemAndSaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  campaignDifficulty?: CampaignDifficulty;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onReturnToTitleMenu: () => void;
  onSaveToSlot: (slotId: SaveSlotId) => SaveSlotMetadata | null;
  onLoadRecord: (record: SaveSlotRecord) => void;
  onWatchCurrentTimelapse?: () => void;
  onOpenTimelapseArchive?: () => void;
  onPlayTimelapse?: (timelapse: CampaignTimelapse, title?: string) => void;
  onShowToast: (msg: string) => void;
}

export const SystemAndSaveModal: React.FC<SystemAndSaveModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  campaignDifficulty,
  soundEnabled,
  onToggleSound,
  onReturnToTitleMenu,
  onSaveToSlot,
  onLoadRecord,
  onWatchCurrentTimelapse,
  onOpenTimelapseArchive,
  onPlayTimelapse,
  onShowToast,
}) => {
  const { t, intlLocale } = useTranslation(settings.language);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mp3InputRef = useRef<HTMLInputElement | null>(null);
  const [modalTab, setModalTab] = useState<'SETTINGS' | 'SAVES'>('SETTINGS');
  const [, setMusicTick] = useState(0);
  const [slots, setSlots] = useState<Record<SaveSlotId, SaveSlotMetadata | null>>(
    () => listAllSaveSlots()
  );
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const refreshSlots = () => {
    setSlots(listAllSaveSlots());
  };

  const handleSaveClick = (slotId: SaveSlotId) => {
    sound.playTreaty();
    const meta = onSaveToSlot(slotId);
    refreshSlots();
    if (meta) {
      emitManualSaveSplash(meta.label);
      onShowToast(`${meta.label} başarıyla kaydedildi.`);
    }
  };

  const handleLoadClick = (slotId: SaveSlotId) => {
    const rec = loadGameFromSlot(slotId);
    if (!rec) {
      onShowToast('Bu kayıt yuvası boş.');
      return;
    }
    sound.playWarHorn();
    onLoadRecord(rec);
    onClose();
  };

  const handleExportClick = (slotId: SaveSlotId) => {
    const rec = loadGameFromSlot(slotId);
    if (!rec) {
      onShowToast('İndirilecek kayıt bulunamadı.');
      return;
    }
    sound.playClick();
    exportSaveRecordToJson(rec);
    onShowToast(`${rec.metadata.nationName} kaydı (.json) cihazınıza indirildi.`);
  };

  const handleDeleteClick = (slotId: SaveSlotId) => {
    sound.playClick();
    deleteSaveSlot(slotId);
    refreshSlots();
    onShowToast('Kayıt yuvası temizlendi.');
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const imported = importSaveRecordFromJson(text, 'SLOT_1');
      if (imported) {
        sound.playTreaty();
        refreshSlots();
        onLoadRecord(imported);
        onShowToast(
          `${imported.metadata.nationName} yedeği Kayıt Yuvası 1'e yüklendi ve açıldı.`
        );
        onClose();
      } else {
        onShowToast('Geçersiz veya bozuk kayıt dosyası (.json).');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sound.playClick();
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="system-settings-title"
        tabIndex={-1}
        className="w-full max-w-3xl [@media(max-height:540px)_and_(orientation:landscape)]:max-w-4xl h-[min(90dvh,720px)] [@media(max-height:540px)_and_(orientation:landscape)]:h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] bg-[#191612] border border-[#c89d54]/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f0e6d2]"
      >
        {/* Modal Header with Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-4 sm:px-5 py-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 border-b border-[#c89d54]/30 bg-[#13110e] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="system-settings-title"
                className="font-display text-base sm:text-lg [@media(max-height:540px)_and_(orientation:landscape)]:text-sm font-bold text-[#f0e6d2] truncate"
              >
                {t('system.title')}
              </h2>
              <p className="text-[11px] text-[#b2a58f] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                {t('system.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('system.closeAria')}
              className="sm:hidden min-w-[40px] min-h-[40px] rounded-xl bg-[#231f1a] hover:bg-[#2d2720] border border-[#c89d54]/35 flex items-center justify-center text-[#e6dac4] shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-[#1e1a15] rounded-xl border border-[#3a3228] flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setModalTab('SETTINGS');
                }}
                className={`flex-1 sm:flex-initial min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-3 py-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  modalTab === 'SETTINGS'
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'text-[#cfc3ae] hover:text-[#f0e6d2]'
                }`}
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>{t('system.tabSettings')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  refreshSlots();
                  setModalTab('SAVES');
                }}
                className={`flex-1 sm:flex-initial min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-3 py-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  modalTab === 'SAVES'
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'text-[#cfc3ae] hover:text-[#f0e6d2]'
                }`}
              >
                <Save className="w-3.5 h-3.5 shrink-0" />
                <span>{t('system.tabSaves')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('system.closeAria')}
              className="hidden sm:flex min-w-[40px] min-h-[40px] [@media(max-height:540px)_and_(orientation:landscape)]:min-w-[34px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[34px] rounded-xl bg-[#231f1a] hover:bg-[#2d2720] border border-[#c89d54]/35 items-center justify-center text-[#e6dac4] hover:text-[#f0e6d2] cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div
          className={`p-3 sm:p-4 [@media(max-height:540px)_and_(orientation:landscape)]:p-2.5 flex-1 min-h-0 flex flex-col gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2 ${
            modalTab === 'SETTINGS' ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          {/* Quick System Controls Bar */}
          <section className="bg-[#13110e] border border-[#342d24] rounded-xl p-2 [@media(max-height:540px)_and_(orientation:landscape)]:p-1.5 shrink-0">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={onToggleSound}
                className="min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-2.5 py-1 rounded-lg bg-[#1e1a15] hover:bg-[#29231c] border border-[#3a3228] flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#f0e6d2] cursor-pointer"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">{t('system.sfxOn')}</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#9e927d] shrink-0" />
                    <span className="truncate">{t('system.sfxOff')}</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-center bg-[#1e1a15] border border-[#3a3228] rounded-lg px-2 min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px]">
                <PWAInstallButton compact />
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onClose();
                  onReturnToTitleMenu();
                }}
                className="min-h-[36px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-rose-200 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="truncate">{t('system.scenarioMenu')}</span>
              </button>
            </div>
          </section>

          {modalTab === 'SETTINGS' && (
            <div className="flex-1 min-h-0 overflow-hidden">
            <CategorizedSettingsPanel
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              campaignDifficulty={campaignDifficulty}
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              audioExtraSlot={
                <section className="bg-[#13110e] border border-[#c89d54]/35 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#e0bc78] flex items-center gap-1.5">
                        <Music className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                        <span className="truncate">
                          {t('system.orchestraTitle', { track: music.activeTrackTitle })}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#b2a58f] mt-0.5">
                        {t('system.orchestraDesc')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          music.toggle();
                          setMusicTick((t) => t + 1);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          music.isPlaying
                            ? 'bg-rose-700 hover:bg-rose-600 text-white'
                            : 'bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d]'
                        }`}
                      >
                        {music.isPlaying ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>{t('system.stopMusic')}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>{t('system.playMusic')}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid="settings-next-track-btn"
                        onClick={() => {
                          sound.playClick();
                          music.nextTrack();
                          setMusicTick((t) => t + 1);
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/40 text-xs font-semibold text-[#e0bc78] flex items-center gap-1.5 cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        <span>Sonraki Parça</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => mp3InputRef.current?.click()}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#3a3228] text-xs font-semibold text-[#e6dac4] cursor-pointer"
                      >
                        {t('system.pickMp3')}
                      </button>
                      <input
                        ref={mp3InputRef}
                        type="file"
                        accept="audio/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            music.loadCustomMp3File(f);
                            setMusicTick((t) => t + 1);
                            onShowToast(`${f.name} arka plan müziği olarak yüklendi ve çalıyor.`);
                          }
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MUSIC_TRACKS.map((trk) => {
                      const isSelected = music.activeTrackId === trk.id;
                      return (
                        <button
                          key={trk.id}
                          type="button"
                          onClick={() => {
                            music.setTrack(trk.id, true);
                            if (!music.isPlaying) {
                              music.play();
                            }
                            setMusicTick((t) => t + 1);
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f0e6d2]'
                              : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#f0e6d2] truncate">
                              {trk.title}
                            </span>
                            <span className="text-[10px] font-semibold text-[#e0bc78] shrink-0">
                              {trk.eraTag}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#b2a58f] truncate mt-0.5">
                            {trk.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              }
            />
            </div>
          )}

          {modalTab === 'SAVES' && (
            <section className="space-y-3">
              {/* Timelapse Quick Replay & Archive Bar */}
              {(onWatchCurrentTimelapse || onOpenTimelapseArchive) && (
                <div className="rounded-xl border border-[#c89d54]/35 bg-[#13110e] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#e0bc78] flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                      <span>{t('system.timelapseTitle')}</span>
                    </div>
                    <p className="text-[11px] text-[#b2a58f]">
                      {t('system.timelapseDesc')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {onWatchCurrentTimelapse && (
                      <button
                        type="button"
                        data-testid="system-watch-timelapse-btn"
                        onClick={() => {
                          sound.playWarHorn();
                          onClose();
                          onWatchCurrentTimelapse();
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{t('system.watchCampaign')}</span>
                      </button>
                    )}
                    {onOpenTimelapseArchive && (
                      <button
                        type="button"
                        data-testid="system-open-timelapse-archive-btn"
                        onClick={() => {
                          sound.playClick();
                          onClose();
                          onOpenTimelapseArchive();
                        }}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/45 text-[#e0bc78] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{t('system.archive')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#e0bc78]">
                    {t('system.saveSlotsTitle')}
                  </div>
                  <p className="text-[11px] text-[#b2a58f]">
                    {t('system.autoSaveFreqPrefix')}{' '}
                    <strong className="text-[#f0e6d2]">
                      {settings.autoSaveIntervalDays === 0
                        ? t('system.autoSaveOff')
                        : t('system.autoSaveDays', { days: settings.autoSaveIntervalDays })}
                    </strong>
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/45 text-[#e0bc78] text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{t('system.importJson')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {SAVE_SLOT_DEFINITIONS.map((def) => {
                  const meta = slots[def.id];
                  const isAuto =
                    def.id === 'AUTOSAVE' || def.id === 'AUTOSAVE_BACKUP';

                  return (
                    <div
                      key={def.id}
                      className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        meta
                          ? 'bg-[#13110e] border-[#3a3228]'
                          : 'bg-[#13110e]/60 border-[#2b251e]'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        {meta ? (
                          <NationFlagCanvasBadge
                            nationId={meta.playerNationId}
                            flagCode={meta.flagCode}
                            color={meta.nationColor}
                            width={44}
                            height={30}
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-[#1e1a15] border border-[#342d24] flex items-center justify-center text-[#9e927d] shrink-0">
                            <Save className="w-4 h-4" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[#e0bc78]">
                              {def.title}
                            </span>
                            {meta && (
                              <span className="text-xs font-semibold text-[#f0e6d2] truncate">
                                · {cleanNationName(meta.nationName)}
                              </span>
                            )}
                            {meta?.campaignDifficulty && (
                              <span className="px-1.5 py-0.5 rounded bg-[#211d18] border border-[#c89d54]/40 text-[10px] font-bold text-[#e0bc78]">
                                {getCampaignDifficultyProfile(meta.campaignDifficulty).label}
                              </span>
                            )}
                          </div>

                          {meta ? (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#cfc3ae] mt-1">
                              <span className="flex items-center gap-1 font-mono-num">
                                <Calendar className="w-3 h-3 text-[#c89d54]" />
                                {meta.gameDateStr}
                              </span>
                              <span className="text-[#5d5243]">·</span>
                              <span className="flex items-center gap-1 font-mono-num">
                                <AoH3PaintedEmblem id="gold" size="2xs" />
                                {meta.treasury.toLocaleString(intlLocale)} {t('common.gold')}
                              </span>
                              <span className="text-[#5d5243]">·</span>
                              <span className="font-mono-num text-emerald-400">
                                {meta.territoryCount} {t('common.provinces')}
                              </span>
                              <span className="text-[#9e927d]">
                                · {meta.savedAtDisplay}
                              </span>
                            </div>
                          ) : (
                            <p className="text-[11px] text-[#9e927d] mt-0.5">
                              {t('system.emptySlot', { subtitle: def.subtitle })}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Slot Action Buttons */}
                      <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                        {!isAuto && (
                          <button
                            type="button"
                            onClick={() => handleSaveClick(def.id)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#c89d54] hover:bg-[#d8b26e] text-[#110f0d] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('system.saveBtn')}</span>
                          </button>
                        )}

                        {meta && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleLoadClick(def.id)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>{t('system.loadBtn')}</span>
                            </button>

                            {onPlayTimelapse && (() => {
                              const slotTl = loadGameFromSlot(def.id)?.payload?.timelapse;
                              if (!slotTl) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playWarHorn();
                                    onClose();
                                    onPlayTimelapse(
                                      slotTl,
                                      `${cleanNationName(meta.nationName)} (${def.title})`
                                    );
                                  }}
                                  title="Bu kaydın Timelapse zaman çizelgesini izle"
                                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/40 text-[#e0bc78] font-semibold text-xs flex items-center gap-1 whitespace-nowrap cursor-pointer"
                                >
                                  <Film className="w-3.5 h-3.5" />
                                  <span>{t('system.watchBtn')}</span>
                                </button>
                              );
                            })()}

                            {hasRollbackBackup(def.id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const restored = restoreRollbackBackup(def.id);
                                  if (restored) {
                                    sound.playTreaty();
                                    refreshSlots();
                                    onShowToast(
                                      `${restored.metadata.nationName} (${restored.metadata.gameDateStr}) önceki yedeğe geri döndürüldü.`
                                    );
                                  }
                                }}
                                title={`Önceki kayda geri dön (${getRollbackBackupMetadata(def.id)?.gameDateStr || ''})`}
                                className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/40 text-[#e0bc78] font-semibold text-xs flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>{t('system.rollbackBtn')}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleExportClick(def.id)}
                              title={t('system.exportTitle')}
                              aria-label={t('system.exportTitle')}
                              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#3a3228] flex items-center justify-center text-[#e0b86e] cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteClick(def.id)}
                              title={t('system.deleteTitle')}
                              aria-label={t('system.deleteTitle')}
                              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#211d18] hover:bg-rose-950/60 border border-[#3a3228] hover:border-rose-500/40 flex items-center justify-center text-[#9e927d] hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
