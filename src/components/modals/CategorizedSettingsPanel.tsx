import React, { useState } from 'react';
import {
  Cpu,
  Eye,
  EyeOff,
  Gamepad2,
  Keyboard,
  Languages,
  Map,
  Sparkles,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { CampaignDifficulty } from '../../types/game';
import {
  AI_AGGRESSIVENESS_OPTIONS,
  AUTO_SAVE_OPTIONS,
  BORDER_THICKNESS_OPTIONS,
  CRISIS_FREQUENCY_OPTIONS,
  GameSettings,
  GRAPHICS_QUALITY_OPTIONS,
  KEYBOARD_SHORTCUTS_LIST,
  MAP_LABEL_DENSITY_OPTIONS,
  MAP_LABEL_SCALE_OPTIONS,
  UI_SCALE_OPTIONS,
} from '../../engine/gameSettings';
import {
  SUPPORTED_LANGUAGES,
  TranslationKey,
} from '../../i18n/translations';
import { useTranslation } from '../../i18n/useTranslation';
import { sound } from '../../utils/soundEngine';

export type SettingsCategoryId =
  | 'GRAPHICS'
  | 'MAP'
  | 'AUDIO'
  | 'GAMEPLAY'
  | 'SHORTCUTS';

interface CategorizedSettingsPanelProps {
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  campaignDifficulty?: CampaignDifficulty;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  audioExtraSlot?: React.ReactNode;
}

const CATEGORY_TABS: ReadonlyArray<{
  id: SettingsCategoryId;
  labelKey: TranslationKey;
  testId: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'GRAPHICS', labelKey: 'settings.tab.GRAPHICS', testId: 'settings-tab-graphics', icon: Cpu },
  { id: 'MAP', labelKey: 'settings.tab.MAP', testId: 'settings-tab-map', icon: Map },
  { id: 'AUDIO', labelKey: 'settings.tab.AUDIO', testId: 'settings-tab-audio', icon: Volume2 },
  { id: 'GAMEPLAY', labelKey: 'settings.tab.GAMEPLAY', testId: 'settings-tab-gameplay', icon: Gamepad2 },
  { id: 'SHORTCUTS', labelKey: 'settings.tab.SHORTCUTS', testId: 'settings-tab-shortcuts', icon: Keyboard },
];

const SHORTCUT_GROUPS: ReadonlyArray<{
  key: 'Zaman & Kamera' | 'Harita Modları' | 'Ordu & Yönetim';
  labelKey: TranslationKey;
}> = [
  { key: 'Zaman & Kamera', labelKey: 'settings.shortcutGroup.time' },
  { key: 'Harita Modları', labelKey: 'settings.shortcutGroup.map' },
  { key: 'Ordu & Yönetim', labelKey: 'settings.shortcutGroup.army' },
];

export const CategorizedSettingsPanel: React.FC<CategorizedSettingsPanelProps> = ({
  settings,
  onUpdateSettings,
  soundEnabled: controlledSoundEnabled,
  onToggleSound,
  audioExtraSlot,
}) => {
  const { language, t } = useTranslation(settings.language);
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>('GRAPHICS');
  const [localSoundEnabled, setLocalSoundEnabled] = useState<boolean>(() => sound.enabled);

  const isSoundEnabled =
    typeof controlledSoundEnabled === 'boolean'
      ? controlledSoundEnabled
      : localSoundEnabled;

  const handleToggleSound = () => {
    if (onToggleSound) {
      onToggleSound();
      return;
    }
    const next = !sound.enabled;
    sound.enabled = next;
    setLocalSoundEnabled(next);
    if (next) {
      sound.playClick();
    }
  };

  return (
    <div className="space-y-4">
      {/* Always-accessible Game Language Switcher */}
      <section
        data-testid="language-selector"
        className="rounded-xl bg-[#13110e] border border-[#c89d54]/30 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Languages className="w-4 h-4 text-[#c89d54] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#e0bc78]">
              {t('settings.languageTitle')}
            </div>
            <div className="text-[11px] text-[#b2a58f] truncate">
              {t('settings.languageDesc')}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 shrink-0 sm:w-[210px]">
          {SUPPORTED_LANGUAGES.map((langOpt) => {
            const active = language === langOpt.id;
            return (
              <button
                key={langOpt.id}
                type="button"
                aria-pressed={active}
                data-testid={`lang-btn-${langOpt.id}`}
                onClick={() => {
                  sound.playClick();
                  onUpdateSettings({ language: langOpt.id });
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                }`}
              >
                <span className="text-[10px] font-mono-num opacity-80">{langOpt.code}</span>
                <span>{langOpt.nativeLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Category Tab Strip */}
      <div
        role="tablist"
        aria-label={t('settings.categoriesAria')}
        className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5"
      >
        {CATEGORY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={tab.testId}
              onClick={() => {
                sound.playClick();
                setActiveCategory(tab.id);
              }}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                  : 'bg-[#211d18] text-[#cfc3ae] border-[#3a3228] hover:border-[#7a5e2f] hover:text-[#f0e6d2]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {/* 1. GRAPHICS & PERFORMANCE */}
      {activeCategory === 'GRAPHICS' && (
        <div className="space-y-4">
          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
                {t('settings.graphicsQualityTitle')}
              </h3>
              <p className="text-[11px] text-[#b2a58f] mt-0.5">
                {t('settings.graphicsQualityDesc')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {GRAPHICS_QUALITY_OPTIONS.map((opt) => {
                const active = (settings.graphicsQuality || 'HIGH') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      sound.playClick();
                      onUpdateSettings({ graphicsQuality: opt.value });
                    }}
                    className={`min-h-[46px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f0e6d2]'
                        : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#e0bc78]">
                      {t(`settings.graphics.${opt.value}.label` as TranslationKey)}
                    </div>
                    <div className="text-[11px] text-[#b2a58f] mt-0.5 leading-snug">
                      {t(`settings.graphics.${opt.value}.desc` as TranslationKey)}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <button
              type="button"
              aria-pressed={settings.smoothArmyAnimations ?? true}
              onClick={() => {
                sound.playClick();
                onUpdateSettings({
                  smoothArmyAnimations: !(settings.smoothArmyAnimations ?? true),
                });
              }}
              className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                (settings.smoothArmyAnimations ?? true)
                  ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                  : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                  <span>{t('settings.smoothArmyTitle')}</span>
                </div>
                <div className="text-[11px] text-[#b2a58f] mt-0.5">
                  {(settings.smoothArmyAnimations ?? true)
                    ? t('settings.smoothArmyOnDesc')
                    : t('settings.smoothArmyOffDesc')}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                  (settings.smoothArmyAnimations ?? true)
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'bg-[#2b251e] text-[#cfc3ae]'
                }`}
              >
                {(settings.smoothArmyAnimations ?? true) ? t('common.on') : t('common.off')}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-seasonal-snow-btn"
              aria-pressed={settings.seasonalSnowEnabled ?? true}
              onClick={() => {
                sound.playClick();
                onUpdateSettings({
                  seasonalSnowEnabled: !(settings.seasonalSnowEnabled ?? true),
                });
              }}
              className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                (settings.seasonalSnowEnabled ?? true)
                  ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                  : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>{t('settings.seasonalSnowTitle')}</span>
                </div>
                <div className="text-[11px] text-[#b2a58f] mt-0.5">
                  {(settings.seasonalSnowEnabled ?? true)
                    ? t('settings.seasonalSnowOnDesc')
                    : t('settings.seasonalSnowOffDesc')}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                  (settings.seasonalSnowEnabled ?? true)
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'bg-[#2b251e] text-[#cfc3ae]'
                }`}
              >
                {(settings.seasonalSnowEnabled ?? true) ? t('common.on') : t('common.off')}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-border-glow-btn"
              aria-pressed={settings.borderGlowEnabled ?? true}
              onClick={() => {
                sound.playClick();
                onUpdateSettings({
                  borderGlowEnabled: !(settings.borderGlowEnabled ?? true),
                });
              }}
              className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                (settings.borderGlowEnabled ?? true)
                  ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                  : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                  <Map className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                  <span>{t('settings.borderGlowTitle')}</span>
                </div>
                <div className="text-[11px] text-[#b2a58f] mt-0.5">
                  {(settings.borderGlowEnabled ?? true)
                    ? t('settings.borderGlowOnDesc')
                    : t('settings.borderGlowOffDesc')}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                  (settings.borderGlowEnabled ?? true)
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'bg-[#2b251e] text-[#cfc3ae]'
                }`}
              >
                {(settings.borderGlowEnabled ?? true) ? t('common.on') : t('common.off')}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-annual-newspaper-btn"
              aria-pressed={settings.autoOpenAnnualNewspaper ?? false}
              onClick={() => {
                sound.playClick();
                onUpdateSettings({
                  autoOpenAnnualNewspaper: !(settings.autoOpenAnnualNewspaper ?? false),
                });
              }}
              className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                (settings.autoOpenAnnualNewspaper ?? false)
                  ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                  : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                  <Gamepad2 className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                  <span>{t('settings.annualNewspaperTitle')}</span>
                </div>
                <div className="text-[11px] text-[#b2a58f] mt-0.5">
                  {(settings.autoOpenAnnualNewspaper ?? false)
                    ? t('settings.annualNewspaperOnDesc')
                    : t('settings.annualNewspaperOffDesc')}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                  (settings.autoOpenAnnualNewspaper ?? false)
                    ? 'bg-[#c89d54] text-[#110f0d]'
                    : 'bg-[#2b251e] text-[#cfc3ae]'
                }`}
              >
                {(settings.autoOpenAnnualNewspaper ?? false)
                  ? t('common.on')
                  : t('common.off')}
              </span>
            </button>

            <div className="pt-2 border-t border-[#2a241d] space-y-2">
              <div>
                <div className="text-xs font-bold text-[#e0bc78]">
                  {t('settings.uiScaleTitle')}
                </div>
                <p className="text-[11px] text-[#b2a58f] mt-0.5">
                  {t('settings.uiScaleDesc')}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {UI_SCALE_OPTIONS.map((opt) => {
                  const active = (settings.uiScale || 'STANDARD') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      title={t(`settings.uiScale.${opt.value}.desc` as TranslationKey)}
                      onClick={() => {
                        sound.playClick();
                        onUpdateSettings({ uiScale: opt.value });
                      }}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                          : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      {t(`settings.uiScale.${opt.value}.label` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 2. MAP & APPEARANCE */}
      {activeCategory === 'MAP' && (
        <div className="space-y-4">
          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
                {t('settings.borderThicknessTitle')}
              </h3>
              <p className="text-[11px] text-[#b2a58f] mt-0.5">
                {t('settings.borderThicknessDesc')}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BORDER_THICKNESS_OPTIONS.map((opt) => {
                const active = (settings.borderThickness || 'NORMAL') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    title={opt.desc}
                    onClick={() => {
                      sound.playClick();
                      onUpdateSettings({ borderThickness: opt.value });
                    }}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                        : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                    }`}
                  >
                    {t(`settings.border.${opt.value}.label` as TranslationKey)}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <div className="space-y-2">
              <div>
                <div className="text-xs font-bold text-[#e0bc78]">
                  {t('settings.mapLabelScaleTitle')}
                </div>
                <p className="text-[11px] text-[#b2a58f] mt-0.5">
                  {t('settings.mapLabelScaleDesc')}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MAP_LABEL_SCALE_OPTIONS.map((opt) => {
                  const active = (settings.mapLabelScale || 'NORMAL') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      title={opt.desc}
                      onClick={() => {
                        sound.playClick();
                        onUpdateSettings({ mapLabelScale: opt.value });
                      }}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                          : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      {t(`settings.mapScale.${opt.value}.label` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#2a241d] space-y-2">
              <div>
                <div className="text-xs font-bold text-[#e0bc78]">
                  {t('settings.mapLabelDensityTitle')}
                </div>
                <p className="text-[11px] text-[#b2a58f] mt-0.5">
                  {t('settings.mapLabelDensityDesc')}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MAP_LABEL_DENSITY_OPTIONS.map((opt) => {
                  const active = settings.mapLabelDensity === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      title={opt.desc}
                      onClick={() => {
                        sound.playClick();
                        onUpdateSettings({ mapLabelDensity: opt.value });
                      }}
                      className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                          : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      {t(`settings.mapDensity.${opt.value}.label` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#2a241d]">
              <button
                type="button"
                aria-pressed={settings.fogOfWarEnabled}
                onClick={() => {
                  sound.playClick();
                  onUpdateSettings({ fogOfWarEnabled: !settings.fogOfWarEnabled });
                }}
                className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  settings.fogOfWarEnabled
                    ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                    {settings.fogOfWarEnabled ? (
                      <Eye className="w-4 h-4 text-[#c89d54] shrink-0" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-[#9e927d] shrink-0" />
                    )}
                    <span>{t('settings.fogTitle')}</span>
                  </div>
                  <div className="text-[11px] text-[#b2a58f] mt-0.5">
                    {settings.fogOfWarEnabled
                      ? t('settings.fogOnDesc')
                      : t('settings.fogOffDesc')}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    settings.fogOfWarEnabled
                      ? 'bg-[#c89d54] text-[#110f0d]'
                      : 'bg-[#2b251e] text-[#cfc3ae]'
                  }`}
                >
                  {settings.fogOfWarEnabled ? t('common.on') : t('common.off')}
                </span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#2a241d]">
              <button
                type="button"
                aria-pressed={settings.showZoomControls}
                onClick={() => {
                  sound.playClick();
                  onUpdateSettings({
                    showZoomControls: !settings.showZoomControls,
                  });
                }}
                className={`w-full min-h-[50px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  settings.showZoomControls
                    ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f0e6d2] flex items-center gap-1.5">
                    <ZoomIn className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span>{t('settings.zoomControlsTitle')}</span>
                  </div>
                  <div className="text-[11px] text-[#b2a58f] mt-0.5">
                    {settings.showZoomControls
                      ? t('settings.zoomControlsOnDesc')
                      : t('settings.zoomControlsOffDesc')}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    settings.showZoomControls
                      ? 'bg-[#c89d54] text-[#110f0d]'
                      : 'bg-[#2b251e] text-[#cfc3ae]'
                  }`}
                >
                  {settings.showZoomControls ? t('common.on') : t('common.off')}
                </span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* 3. AUDIO & MUSIC */}
      {activeCategory === 'AUDIO' && (
        <div className="space-y-4">
        <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2a241d]">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
                {t('settings.audioTitle')}
              </h3>
              <p className="text-[11px] text-[#b2a58f] mt-0.5">
                {t('settings.audioDesc')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSound}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                <span>{isSoundEnabled ? t('settings.sfxToggleOn') : t('settings.sfxToggleOff')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playTreaty();
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#211d18] hover:bg-[#2b251e] border border-[#c89d54]/40 text-xs font-semibold text-[#e0bc78] transition-colors cursor-pointer"
              >
                {t('settings.sfxTest')}
              </button>
            </div>
          </div>

          <div className="space-y-3.5">
            {/* Master Volume */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#f0e6d2]">{t('settings.masterVolume')}</span>
                <span className="font-mono-num font-bold text-[#e0bc78]">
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
                className="w-full h-2 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
              />
            </label>

            {/* Music Volume */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#f0e6d2]">{t('settings.musicVolume')}</span>
                <span className="font-mono-num font-bold text-[#e0bc78]">
                  %{settings.musicVolume ?? 65}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                data-testid="slider-music-volume"
                value={settings.musicVolume ?? 65}
                onChange={(e) =>
                  onUpdateSettings({ musicVolume: Number(e.target.value) })
                }
                className="w-full h-2 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
              />
            </label>

            {/* SFX Volume */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#f0e6d2]">{t('settings.sfxVolume')}</span>
                <span className="font-mono-num font-bold text-[#e0bc78]">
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
                className="w-full h-2 rounded-lg appearance-none bg-[#2b251e] accent-[#c89d54] cursor-pointer"
              />
            </label>

            {/* Dynamic Peace / War Music Toggle */}
            <div className="pt-3 border-t border-[#2a241d]">
              <button
                type="button"
                aria-pressed={settings.dynamicWarMusic ?? true}
                data-testid="toggle-dynamic-war-music"
                onClick={() => {
                  sound.playClick();
                  onUpdateSettings({
                    dynamicWarMusic: !(settings.dynamicWarMusic ?? true),
                  });
                }}
                className={`w-full min-h-[48px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  (settings.dynamicWarMusic ?? true)
                    ? 'bg-[#26211a] border-[#c89d54]/60 text-[#f0e6d2]'
                    : 'bg-[#1c1814] border-[#342d24] text-[#b2a58f]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f0e6d2]">
                    {t('settings.dynamicWarMusicTitle')}
                  </div>
                  <div className="text-[11px] text-[#b2a58f] mt-0.5">
                    {(settings.dynamicWarMusic ?? true)
                      ? t('settings.dynamicWarMusicOnDesc')
                      : t('settings.dynamicWarMusicOffDesc')}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                    (settings.dynamicWarMusic ?? true)
                      ? 'bg-[#c89d54] text-[#110f0d]'
                      : 'bg-[#2b251e] text-[#cfc3ae]'
                  }`}
                >
                  {(settings.dynamicWarMusic ?? true) ? t('common.on') : t('common.off')}
                </span>
              </button>
            </div>

            {/* SFX Preview Strip */}
            <div className="pt-2 border-t border-[#2a241d] space-y-1.5">
              <div className="text-[11px] font-semibold text-[#b2a58f]">
                {t('settings.sfxPaletteTitle')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: t('settings.sfxCue.treaty'), fn: () => sound.playTreaty() },
                  { label: t('settings.sfxCue.warDrum'), fn: () => sound.playWarDrum() },
                  { label: t('settings.sfxCue.warHorn'), fn: () => sound.playWarHorn() },
                  { label: t('settings.sfxCue.battleClash'), fn: () => sound.playBattleClash() },
                  { label: t('settings.sfxCue.siegeFall'), fn: () => sound.playSiegeFall() },
                  { label: t('settings.sfxCue.coin'), fn: () => sound.playCoin() },
                ].map((cue) => (
                  <button
                    key={cue.label}
                    type="button"
                    onClick={cue.fn}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1c1814] hover:bg-[#2a241c] border border-[#3a3228] text-[11px] font-semibold text-[#e0bc78] transition-colors cursor-pointer"
                  >
                    {cue.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
        {audioExtraSlot}
        </div>
      )}

      {/* 4. GAMEPLAY & AI */}
      {activeCategory === 'GAMEPLAY' && (
        <div className="space-y-4">
          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#e0bc78]">
                {t('settings.aiAggressivenessTitle')}
              </h3>
              <p className="text-[11px] text-[#b2a58f] mt-0.5">
                {t('settings.aiAggressivenessDesc')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AI_AGGRESSIVENESS_OPTIONS.map((opt) => {
                const active = settings.aiAggressiveness === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      sound.playClick();
                      onUpdateSettings({ aiAggressiveness: opt.value });
                    }}
                    className={`min-h-[46px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#c89d54]/20 border-[#c89d54] text-[#f0e6d2]'
                        : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#e0bc78]">
                      {t(`settings.ai.${opt.value}.label` as TranslationKey)}
                    </div>
                    <div className="text-[11px] text-[#b2a58f] mt-0.5 leading-snug">
                      {t(`settings.ai.${opt.value}.desc` as TranslationKey)}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 sm:p-4 space-y-3">
            <div className="space-y-2">
              <div className="text-xs sm:text-sm font-bold text-[#e0bc78]">
                {t('settings.crisisFrequencyTitle')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CRISIS_FREQUENCY_OPTIONS.map((opt) => {
                  const active = settings.crisisFrequencyDays === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        sound.playClick();
                        onUpdateSettings({ crisisFrequencyDays: opt.value });
                      }}
                      className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                          : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      {t(`settings.crisis.${opt.value}` as TranslationKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#2a241d] space-y-2">
              <div className="text-xs font-bold text-[#e0bc78]">
                {t('settings.autoSaveTitle')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AUTO_SAVE_OPTIONS.map((opt) => {
                  const active = settings.autoSaveIntervalDays === opt.value;
                  const label = t(`settings.autoSave.${opt.value}.label` as TranslationKey);
                  const desc = t(`settings.autoSave.${opt.value}.desc` as TranslationKey);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      title={desc}
                      onClick={() => {
                        sound.playClick();
                        onUpdateSettings({ autoSaveIntervalDays: opt.value });
                      }}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#45825c]/30 border-[#66a67d] text-[#f0e6d2]'
                          : 'bg-[#1c1814] border-[#342d24] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#e0bc78]">{label}</div>
                      <div className="text-[10px] text-[#b2a58f] truncate">{desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 5. KEYBOARD SHORTCUTS */}
      {activeCategory === 'SHORTCUTS' && (
        <div className="space-y-3">
          {SHORTCUT_GROUPS.map((group) => {
            const entries = KEYBOARD_SHORTCUTS_LIST.filter(
              (item) => item.category === group.key
            );
            return (
              <section
                key={group.key}
                className="rounded-xl bg-[#13110e] border border-[#342d24] p-3.5 space-y-2"
              >
                <h3 className="text-xs font-bold text-[#e0bc78]">{t(group.labelKey)}</h3>
                <div className="divide-y divide-[#241f19]">
                  {entries.map((entry) => (
                    <div
                      key={entry.keys}
                      className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[#ded3bf]">{entry.action}</span>
                      <kbd className="px-2 py-1 rounded-md bg-[#231f1a] border border-[#c89d54]/40 font-mono-num text-[11px] font-bold text-[#e0bc78] whitespace-nowrap shrink-0">
                        {entry.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
