import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { GameSettings } from '../../engine/gameSettings';
import { useTranslation } from '../../i18n/useTranslation';
import { sound } from '../../utils/soundEngine';
import { MUSIC_TRACKS, music } from '../../services/musicEngine';
import { SettingsSection, SettingsToggleRow } from './SettingsRowPrimitives';

interface SettingsAudioSectionProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  isSoundEnabled: boolean;
  onToggleSound: () => void;
  audioExtraSlot?: React.ReactNode;
}

export const SettingsAudioSection: React.FC<SettingsAudioSectionProps> = ({
  settings,
  onUpdateSettings,
  isSoundEnabled,
  onToggleSound,
  audioExtraSlot,
}) => {
  const { t } = useTranslation(settings.language);
  const previousMusicVolume = useRef(
    settings.musicVolume > 0 ? settings.musicVolume : 65
  );
  const [activeTrackId, setActiveTrackId] = useState(music.activeTrackId);
  useEffect(() => music.subscribe(() => setActiveTrackId(music.activeTrackId)), []);

  return (
    <>
      <SettingsSection
        title={t('settings.audioTitle')}
        description={t('settings.audioDesc')}
        rightSlot={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSound}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSoundEnabled
                  ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                  : 'bg-[#1c1814] border-[#3a3228] text-[#9e927d]'
              }`}
            >
              {isSoundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#c89d54]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#9e927d]" />
              )}
              <span>
                {isSoundEnabled
                  ? t('settings.sfxToggleOn')
                  : t('settings.sfxToggleOff')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => sound.playTreaty()}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/40 text-[11px] font-semibold text-[#e0bc78] cursor-pointer"
            >
              {t('settings.sfxTest')}
            </button>
          </div>
        }
      >
        <div className="p-3.5 space-y-3">
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#f3ead7]">
                {t('settings.masterVolume')}
              </span>
              <span className="font-mono-num font-bold text-[#e5c27b]">
                %{settings.masterVolume ?? 85}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              data-testid="slider-master-volume"
              value={settings.masterVolume ?? 85}
              onChange={(e) =>
                onUpdateSettings({ masterVolume: Number(e.target.value) })
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
            />
          </label>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#f3ead7]">
                {t('settings.musicVolume')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="toggle-music-volume"
                  aria-pressed={(settings.musicVolume ?? 65) > 0}
                  onClick={() => {
                    const current = settings.musicVolume ?? 65;
                    if (current > 0) previousMusicVolume.current = current;
                    onUpdateSettings({
                      musicVolume:
                        current > 0 ? 0 : previousMusicVolume.current || 65,
                    });
                  }}
                  className="px-2 py-0.5 rounded-md bg-[#211d18] border border-[#c89d54]/35 text-[10px] font-semibold text-[#e0bc78] cursor-pointer"
                >
                  {(settings.musicVolume ?? 65) > 0
                    ? t('settings.muteMusic')
                    : t('settings.unmuteMusic')}
                </button>
                <span className="font-mono-num font-bold text-[#e5c27b] w-9 text-right">
                  %{settings.musicVolume ?? 65}
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              data-testid="slider-music-volume"
              aria-label={t('settings.musicVolume')}
              value={settings.musicVolume ?? 65}
              onChange={(e) => {
                const volume = Number(e.target.value);
                if (volume > 0) previousMusicVolume.current = volume;
                onUpdateSettings({ musicVolume: volume });
              }}
              className="w-full h-1.5 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
            />
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#f3ead7]">
                {t('settings.sfxVolume')}
              </span>
              <span className="font-mono-num font-bold text-[#e5c27b]">
                %{settings.sfxVolume ?? 80}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              data-testid="slider-sfx-volume"
              value={settings.sfxVolume ?? 80}
              onChange={(e) =>
                onUpdateSettings({ sfxVolume: Number(e.target.value) })
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
            />
          </label>
        </div>

        <SettingsToggleRow
          testId="toggle-dynamic-war-music"
          title={t('settings.dynamicWarMusicTitle')}
          description={
            (settings.dynamicWarMusic ?? true)
              ? t('settings.dynamicWarMusicOnDesc')
              : t('settings.dynamicWarMusicOffDesc')
          }
          checked={settings.dynamicWarMusic ?? true}
          onChange={() =>
            onUpdateSettings({
              dynamicWarMusic: !(settings.dynamicWarMusic ?? true),
            })
          }
        />

        <SettingsToggleRow
          testId="toggle-spatial-combat-audio"
          title={t('settings.spatialCombatAudioTitle')}
          description={
            (settings.spatialCombatAudioEnabled ?? true)
              ? t('settings.spatialCombatAudioOnDesc')
              : t('settings.spatialCombatAudioOffDesc')
          }
          checked={settings.spatialCombatAudioEnabled ?? true}
          onChange={() =>
            onUpdateSettings({
              spatialCombatAudioEnabled: !(settings.spatialCombatAudioEnabled ?? true),
            })
          }
        />

        <div className="px-3.5 py-2.5 border-t border-[#2d251b] space-y-1.5">
          <div className="text-[11px] font-semibold text-[#a79a84]">
            {t('settings.periodMusicLibraryTitle')}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {MUSIC_TRACKS.map((track) => {
              const active = activeTrackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  data-testid={`music-track-${track.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    music.setTrack(track.id, true);
                    if (!music.isPlaying) music.play();
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f3ead7]'
                      : 'bg-[#1a1510] border-[#30281f] text-[#cfc3ae] hover:border-[#7a5e2f]'
                  }`}
                >
                  <div className="text-[10.5px] font-bold truncate text-[#e5c27b]">
                    {track.title}
                  </div>
                  <div className="text-[9.5px] text-[#9e927d] truncate">
                    {track.eraTag}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3.5 py-2.5 space-y-1.5">
          <div className="text-[11px] font-semibold text-[#a79a84]">
            {t('settings.sfxPaletteTitle')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: t('settings.sfxCue.treaty'), fn: () => sound.playTreaty() },
              { label: t('settings.sfxCue.warDrum'), fn: () => sound.playWarDrum() },
              { label: t('settings.sfxCue.warHorn'), fn: () => sound.playWarHorn() },
              {
                label: t('settings.sfxCue.battleClash'),
                fn: () => sound.playBattleClash(),
              },
              {
                label: t('settings.sfxCue.siegeFall'),
                fn: () => sound.playSiegeFall(),
              },
              { label: t('settings.sfxCue.coin'), fn: () => sound.playCoin() },
            ].map((cue) => (
              <button
                key={cue.label}
                type="button"
                onClick={cue.fn}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#1c1814] hover:bg-[#2a241c] border border-[#3a3228] text-[11px] font-semibold text-[#e0bc78] transition-colors cursor-pointer"
              >
                {cue.label}
              </button>
            ))}
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        title={t('settings.notifFiltersTitle')}
        description={t('settings.notifFiltersDesc')}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-[#2b2319]">
          <div className="bg-[#18130e]">
            <SettingsToggleRow
              testId="toggle-notif-war"
              title={t('settings.notifWarTitle')}
              description={t('settings.notifWarDesc')}
              checked={settings.notifWarEnabled ?? true}
              onChange={() =>
                onUpdateSettings({ notifWarEnabled: !(settings.notifWarEnabled ?? true) })
              }
            />
          </div>
          <div className="bg-[#18130e]">
            <SettingsToggleRow
              testId="toggle-notif-diplomacy"
              title={t('settings.notifDiplomacyTitle')}
              description={t('settings.notifDiplomacyDesc')}
              checked={settings.notifDiplomacyEnabled ?? true}
              onChange={() =>
                onUpdateSettings({
                  notifDiplomacyEnabled: !(settings.notifDiplomacyEnabled ?? true),
                })
              }
            />
          </div>
          <div className="bg-[#18130e]">
            <SettingsToggleRow
              testId="toggle-notif-construction"
              title={t('settings.notifConstructionTitle')}
              description={t('settings.notifConstructionDesc')}
              checked={settings.notifConstructionEnabled ?? true}
              onChange={() =>
                onUpdateSettings({
                  notifConstructionEnabled: !(settings.notifConstructionEnabled ?? true),
                })
              }
            />
          </div>
          <div className="bg-[#18130e]">
            <SettingsToggleRow
              testId="toggle-notif-succession"
              title={t('settings.notifSuccessionTitle')}
              description={t('settings.notifSuccessionDesc')}
              checked={settings.notifSuccessionEnabled ?? true}
              onChange={() =>
                onUpdateSettings({
                  notifSuccessionEnabled: !(settings.notifSuccessionEnabled ?? true),
                })
              }
            />
          </div>
        </div>
      </SettingsSection>
      {audioExtraSlot}
    </>
  );
};
