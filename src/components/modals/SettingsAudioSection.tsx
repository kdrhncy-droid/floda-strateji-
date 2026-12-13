import React, { useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { GameSettings } from '../../engine/gameSettings';
import { useTranslation } from '../../i18n/useTranslation';
import { sound } from '../../utils/soundEngine';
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
      {audioExtraSlot}
    </>
  );
};
