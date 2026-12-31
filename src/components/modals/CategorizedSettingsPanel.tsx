import React, { useState } from 'react';
import {
  Cpu, Eye, EyeOff, Gamepad2, Keyboard, Languages, Map, Sparkles, Volume2, ZoomIn,
} from 'lucide-react';
import { CampaignDifficulty } from '../../types/game';
import {
  AUTO_SAVE_OPTIONS, BORDER_THICKNESS_OPTIONS, GameSettings, GRAPHICS_QUALITY_OPTIONS,
  KEYBOARD_SHORTCUTS_LIST, MAP_LABEL_DENSITY_OPTIONS, MAP_LABEL_SCALE_OPTIONS, UI_SCALE_OPTIONS,
} from '../../engine/gameSettings';
import { SUPPORTED_LANGUAGES, TranslationKey } from '../../i18n/translations';
import { useTranslation } from '../../i18n/useTranslation';
import { sound } from '../../utils/soundEngine';
import { setMountainReliefEnabled } from '../../map/terrainCartographyRenderer';
import { resetAllTutorialProgress } from '../../hooks/useGuidedTutorial';
import { MapZoomVisibilitySettingsSection } from './MapZoomVisibilitySettingsSection';
import {
  DisplayLayoutSettingsSection,
  MapColorThemeSettingsSection,
} from './DisplayLayoutSettingsSection';
import {
  SettingsSection,
  SettingsSegmentedRow,
  SettingsToggleRow,
} from './SettingsRowPrimitives';
import { ModernSettingsStudioCard } from './ModernSettingsStudioCard';
import { SettingsAudioSection } from './SettingsAudioSection';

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
    if (next) sound.playClick();
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[178px_minmax(0,1fr)] [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-[154px_minmax(0,1fr)] gap-3 sm:gap-4 h-full min-h-0">
      {/* Left Navigation Sidebar + Compact Language Toggle */}
      <aside className="flex flex-col justify-between gap-2.5 sm:border-r [@media(max-height:540px)_and_(orientation:landscape)]:border-r border-[#caa15a]/20 sm:pr-3 [@media(max-height:540px)_and_(orientation:landscape)]:pr-2.5 min-h-0">
        <nav
          role="tablist"
          aria-label={t('settings.categoriesAria')}
          className="flex sm:flex-col [@media(max-height:540px)_and_(orientation:landscape)]:flex-col gap-1 overflow-x-auto sm:overflow-y-auto [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto no-scrollbar pb-0.5 sm:pb-0"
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
                className={`min-h-[38px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-[#c89d54] text-[#110f0d] shadow-sm'
                    : 'bg-transparent text-[#cfc3ae] hover:bg-[#1e1913] hover:text-[#f3ead7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t(tab.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        {/* Compact Language Switcher inside Sidebar */}
        <div
          data-testid="language-selector"
          className="pt-2 border-t border-[#caa15a]/20 space-y-1.5 shrink-0"
        >
          <div className="flex items-center gap-1.5 px-1 text-[10.5px] font-bold text-[#b8a990]">
            <Languages className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
            <span className="truncate">{t('settings.languageTitle')}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0e0b08] border border-[#322a20]">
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
                  className={`min-h-[30px] px-1.5 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#c89d54] text-[#110f0d]'
                      : 'text-[#cfc3ae] hover:text-[#f3ead7]'
                  }`}
                >
                  <span className="truncate">{langOpt.code}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right Scrollable Settings Content Pane */}
      <div className="min-w-0 min-h-0 overflow-y-auto pr-0.5 space-y-3">
        {/* 1. GRAPHICS & PERFORMANCE */}
        {activeCategory === 'GRAPHICS' && (
          <>
            <ModernSettingsStudioCard />
            <SettingsSection
              title={t('settings.graphicsQualityTitle')}
              description={t('settings.graphicsQualityDesc')}
            >
              <div className="p-3 grid grid-cols-3 gap-2">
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
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#c89d54]/18 border-[#c89d54] text-[#f3ead7]'
                          : 'bg-[#1a1510] border-[#30281f] text-[#cfc3ae] hover:border-[#7a5e2f]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#e5c27b]">
                        {t(`settings.graphics.${opt.value}.label` as TranslationKey)}
                      </div>
                      <div className="text-[10.5px] text-[#a79a84] mt-0.5 leading-snug">
                        {t(`settings.graphics.${opt.value}.desc` as TranslationKey)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <SettingsToggleRow
                testId="toggle-auto-quality-balance-btn"
                icon={<Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                title="Otomatik Performans Dengesi (FPS)"
                description={
                  (settings.autoQualityBalanceEnabled ?? true)
                    ? 'Uzun savaşlarda çizim süresi yükselirse kaliteyi geçici düşürür; seçtiğin ayarın üstüne çıkmaz.'
                    : 'Seçtiğin grafik kalitesi sabit kalır; otomatik FPS koruması kapalıdır.'
                }
                checked={settings.autoQualityBalanceEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    autoQualityBalanceEnabled: !(settings.autoQualityBalanceEnabled ?? true),
                  })
                }
              />
            </SettingsSection>

            <SettingsSection title="Görsel Efektler & Arayüz">
              <SettingsToggleRow
                icon={<Sparkles className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title={t('settings.smoothArmyTitle')}
                description={
                  (settings.smoothArmyAnimations ?? true)
                    ? t('settings.smoothArmyOnDesc')
                    : t('settings.smoothArmyOffDesc')
                }
                checked={settings.smoothArmyAnimations ?? true}
                onChange={() =>
                  onUpdateSettings({
                    smoothArmyAnimations: !(settings.smoothArmyAnimations ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-seasonal-snow-btn"
                icon={<Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                title={t('settings.seasonalSnowTitle')}
                description={
                  (settings.seasonalSnowEnabled ?? true)
                    ? t('settings.seasonalSnowOnDesc')
                    : t('settings.seasonalSnowOffDesc')
                }
                checked={settings.seasonalSnowEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    seasonalSnowEnabled: !(settings.seasonalSnowEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-border-glow-btn"
                icon={<Map className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title={t('settings.borderGlowTitle')}
                description={
                  (settings.borderGlowEnabled ?? true)
                    ? t('settings.borderGlowOnDesc')
                    : t('settings.borderGlowOffDesc')
                }
                checked={settings.borderGlowEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    borderGlowEnabled: !(settings.borderGlowEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-ocean-sun-glint-btn"
                icon={<Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />}
                title={t('settings.oceanSunGlintTitle')}
                description={
                  (settings.oceanSunGlintEnabled ?? true)
                    ? t('settings.oceanSunGlintOnDesc')
                    : t('settings.oceanSunGlintOffDesc')
                }
                checked={settings.oceanSunGlintEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    oceanSunGlintEnabled: !(settings.oceanSunGlintEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-annual-newspaper-btn"
                icon={<Gamepad2 className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title={t('settings.annualNewspaperTitle')}
                description={
                  (settings.autoOpenAnnualNewspaper ?? false)
                    ? t('settings.annualNewspaperOnDesc')
                    : t('settings.annualNewspaperOffDesc')
                }
                checked={settings.autoOpenAnnualNewspaper ?? false}
                onChange={() =>
                  onUpdateSettings({
                    autoOpenAnnualNewspaper: !(settings.autoOpenAnnualNewspaper ?? false),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-simple-hud-btn"
                title="Sade Arayüz (Mobil Öncelikli)"
                description={
                  (settings.simpleHudEnabled ?? false)
                    ? 'Üst çubuktaki ikincil kısayollar (sıralama, başkent, grafik) gizlenir; harita daha ferah görünür.'
                    : 'Tüm hızlı kısayol butonları üst çubukta görünür.'
                }
                checked={settings.simpleHudEnabled ?? false}
                onChange={() =>
                  onUpdateSettings({
                    simpleHudEnabled: !(settings.simpleHudEnabled ?? false),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-compact-single-topbar-btn"
                title="Kompakt Tek-Üst-Bar (Harita +%90)"
                description={
                  (settings.compactSingleTopBarEnabled ?? false)
                    ? 'Üst bar tek ince satıra sıkıştırılır; yatay telefonda ekranın %90’ından fazlası haritaya açılır.'
                    : 'Standart üst bar görünümü kullanılır ve kaynakların alt artış değerleri gösterilir.'
                }
                checked={settings.compactSingleTopBarEnabled ?? false}
                onChange={() =>
                  onUpdateSettings({
                    compactSingleTopBarEnabled: !(settings.compactSingleTopBarEnabled ?? false),
                  })
                }
              />
              <SettingsSegmentedRow
                title={t('settings.uiScaleTitle')}
                description={t('settings.uiScaleDesc')}
                value={settings.uiScale || 'STANDARD'}
                options={UI_SCALE_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: t(`settings.uiScale.${opt.value}.label` as TranslationKey),
                  title: t(`settings.uiScale.${opt.value}.desc` as TranslationKey),
                }))}
                onChange={(uiScale) => onUpdateSettings({ uiScale })}
              />
            </SettingsSection>

            <DisplayLayoutSettingsSection
              settings={settings}
              onUpdateSettings={onUpdateSettings}
            />
          </>
        )}

        {/* 2. MAP & APPEARANCE */}
        {activeCategory === 'MAP' && (
          <>
            <MapColorThemeSettingsSection
              settings={settings}
              onUpdateSettings={onUpdateSettings}
            />

            <SettingsSection title="Harita Görünümü & Etiketler">
              <SettingsSegmentedRow
                title={t('settings.borderThicknessTitle')}
                description={t('settings.borderThicknessDesc')}
                value={settings.borderThickness || 'NORMAL'}
                options={BORDER_THICKNESS_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: t(`settings.border.${opt.value}.label` as TranslationKey),
                  title: opt.desc,
                }))}
                onChange={(borderThickness) => onUpdateSettings({ borderThickness })}
              />
              <SettingsSegmentedRow
                title={t('settings.mapLabelScaleTitle')}
                description={t('settings.mapLabelScaleDesc')}
                value={settings.mapLabelScale || 'NORMAL'}
                options={MAP_LABEL_SCALE_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: t(`settings.mapScale.${opt.value}.label` as TranslationKey),
                  title: opt.desc,
                }))}
                onChange={(mapLabelScale) => onUpdateSettings({ mapLabelScale })}
              />
              <SettingsSegmentedRow
                title={t('settings.mapLabelDensityTitle')}
                description={t('settings.mapLabelDensityDesc')}
                value={settings.mapLabelDensity}
                options={MAP_LABEL_DENSITY_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: t(`settings.mapDensity.${opt.value}.label` as TranslationKey),
                  title: opt.desc,
                }))}
                onChange={(mapLabelDensity) => onUpdateSettings({ mapLabelDensity })}
              />
              <SettingsToggleRow
                icon={
                  settings.fogOfWarEnabled ? (
                    <Eye className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[#9e927d] shrink-0" />
                  )
                }
                title={t('settings.fogTitle')}
                description={
                  settings.fogOfWarEnabled
                    ? t('settings.fogOnDesc')
                    : t('settings.fogOffDesc')
                }
                checked={settings.fogOfWarEnabled}
                onChange={() =>
                  onUpdateSettings({ fogOfWarEnabled: !settings.fogOfWarEnabled })
                }
              />
              <SettingsToggleRow
                testId="toggle-25d-soldiers-btn"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title="2.5D Dönem Asker Figürleri"
                description={
                  (settings.map25DSoldiersEnabled ?? true)
                    ? 'Haritada yakınlaşınca döneme özgü animasyonlu 2.5D asker ve tank minyatürleri görünür.'
                    : 'Haritada yalnızca klasik ordu sayaç plakaları çizilir (pil ve FPS dostu).'
                }
                checked={settings.map25DSoldiersEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    map25DSoldiersEnabled: !(settings.map25DSoldiersEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-25d-capitals-btn"
                icon={<Map className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
                title="2.5D Başkent Siluetleri"
                description={
                  (settings.map25DCapitalsEnabled ?? true)
                    ? 'Başkentlerde medeniyete ve çağa özgü 2.5D kubbe, kale veya modern siluet çizilir.'
                    : 'Başkentlerde ek mimari siluet gizlenir; yalnızca başkent adı ve yıldızı kalır.'
                }
                checked={settings.map25DCapitalsEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    map25DCapitalsEnabled: !(settings.map25DCapitalsEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                testId="toggle-mountain-relief-btn"
                icon={<Map className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                title="Dağ Kabartması & Arazi Dokusu"
                description={
                  (settings.mountainReliefEnabled ?? true)
                    ? 'Siyasi harita üzerinde keskin dağ sırtları ve topoğrafik kabartma gölgeleri çizilir.'
                    : 'Kabartma gölgeleri kapatılır; tamamen düz, en yüksek FPS veren harita görünümü kullanılır.'
                }
                checked={settings.mountainReliefEnabled ?? true}
                onChange={() => {
                  const next = !(settings.mountainReliefEnabled ?? true);
                  setMountainReliefEnabled(next);
                  onUpdateSettings({ mountainReliefEnabled: next });
                }}
              />
              <SettingsToggleRow
                testId="toggle-fortification-chains-btn"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title="Kale & Sur Zincirleri"
                description={
                  (settings.fortificationChainsEnabled ?? true)
                    ? 'Komşu tahkimatları birleştiren taş sur hatları ve yıldız tabyalar haritada görünür.'
                    : 'Haritadaki sur zincirleri gizlenir (pil ve geç oyun FPS tasarrufu).'
                }
                checked={settings.fortificationChainsEnabled ?? true}
                onChange={() =>
                  onUpdateSettings({
                    fortificationChainsEnabled: !(settings.fortificationChainsEnabled ?? true),
                  })
                }
              />
              <SettingsToggleRow
                icon={<ZoomIn className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />}
                title={t('settings.zoomControlsTitle')}
                description={
                  settings.showZoomControls
                    ? t('settings.zoomControlsOnDesc')
                    : t('settings.zoomControlsOffDesc')
                }
                checked={settings.showZoomControls}
                onChange={() =>
                  onUpdateSettings({ showZoomControls: !settings.showZoomControls })
                }
              />
            </SettingsSection>

            <MapZoomVisibilitySettingsSection
              settings={settings}
              onUpdateSettings={onUpdateSettings}
            />
          </>
        )}

        {/* 3. AUDIO & MUSIC */}
        {activeCategory === 'AUDIO' && (
          <SettingsAudioSection
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            isSoundEnabled={isSoundEnabled}
            onToggleSound={handleToggleSound}
            audioExtraSlot={audioExtraSlot}
          />
        )}

        {/* 4. GAMEPLAY */}
        {activeCategory === 'GAMEPLAY' && (
          <SettingsSection
            title={t('settings.autoSaveTitle')}
            description="Otomatik kayıt sırasında oyun güvenli biçimde duraklatılır ve bir önceki kayıt Oto-Kayıt 2 yedeğine aktarılır."
          >
            <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#45825c]/30 border-[#66a67d] text-[#f3ead7]'
                        : 'bg-[#1a1510] border-[#30281f] text-[#cfc3ae] hover:border-[#7a5e2f]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#e5c27b]">{label}</div>
                    <div className="text-[10px] text-[#a79a84] truncate">{desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#f3ead7]">
                  Etkileşimli Başlangıç Rehberi
                </div>
                <div className="text-[11px] text-[#a79a84]">
                  5 adımlı görev rehberini ve ilk sefer ipuçlarını yeniden başlatır.
                </div>
              </div>
              <button
                type="button"
                data-testid="reset-guided-tutorial-btn"
                onClick={() => {
                  sound.playClick();
                  resetAllTutorialProgress();
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#231f1a] hover:bg-[#2f2820] border border-[#c89d54]/45 text-xs font-bold text-[#e0bc78] cursor-pointer shrink-0"
              >
                Rehberi Başlat
              </button>
            </div>

            <SettingsToggleRow
              testId="toggle-enemy-alliance-land"
              title="Düşman ittifakından toprak al"
              description={
                (settings.allowEnemyAllianceLand ?? true)
                  ? 'Barış konferansında karşı koalisyonun müttefik toprakları da talep edilebilir.'
                  : 'Barış talepleri yalnızca doğrudan savaş ilan edilen ülkenin topraklarıyla sınırlıdır.'
              }
              checked={settings.allowEnemyAllianceLand ?? true}
              onChange={() =>
                onUpdateSettings({ allowEnemyAllianceLand: !settings.allowEnemyAllianceLand })
              }
            />
            <SettingsToggleRow
              testId="toggle-battle-hud"
              title="Çatışmalar HUD’ı"
              description={
                (settings.showBattleHud ?? true)
                  ? 'Haritadaki savaş özetleri ve çatışma paneli gösterilir.'
                  : 'Çatışma özet paneli ve savaş HUD’ı gizlenir.'
              }
              checked={settings.showBattleHud ?? true}
              onChange={() => onUpdateSettings({ showBattleHud: !settings.showBattleHud })}
            />

            <div
              data-testid="settings-campaign-rules-locked-note"
              className="px-3.5 py-2.5 text-[11px] text-[#b9aa90] bg-[#16120e]/60"
            >
              Sefer zorluğu, yapay zekâ saldırganlığı ve kriz kuralları yalnızca{' '}
              <strong>Yeni Sefer Oluştur</strong> ekranında başlangıçta belirlenir.
            </div>
          </SettingsSection>
        )}

        {/* 5. KEYBOARD SHORTCUTS */}
        {activeCategory === 'SHORTCUTS' && (
          <>
            {SHORTCUT_GROUPS.map((group) => {
              const entries = KEYBOARD_SHORTCUTS_LIST.filter(
                (item) => item.category === group.key
              );
              return (
                <SettingsSection key={group.key} title={t(group.labelKey)}>
                  {entries.map((entry) => (
                    <div
                      key={entry.keys}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[#ded3bf]">{entry.action}</span>
                      <kbd className="px-2 py-0.5 rounded-md bg-[#231f1a] border border-[#c89d54]/40 font-mono-num text-[11px] font-bold text-[#e0bc78] whitespace-nowrap shrink-0">
                        {entry.keys}
                      </kbd>
                    </div>
                  ))}
                </SettingsSection>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
};
