import React from 'react';
import {
  BookOpen,
  Film,
  FolderOpen,
  Info,
  MapPin,
  MessageSquareWarning,
  Play,
  Puzzle,
  Sliders,
  Swords,
  Users,
} from 'lucide-react';
import { Nation } from '../../types/game';
import { SaveSlotMetadata } from '../../services/saveManager';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { APP_VERSION } from '../../data/versionAndChangelog';
import { UI_MODS_ENABLED } from '../../data/modProfiles';
import type { TranslationKey } from '../../i18n/translations';
import { sound } from '../../utils/soundEngine';
import { PWAInstallButton } from '../PWAInstallButton';

interface ModernTitleMenuHomeProps {
  visualStyle?: 'original' | 'modern';
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  backdropBroken: boolean;
  onBackdropError: () => void;
  menuLandscapeArt: string;
  menuPortraitArt: string;
  warRoomArt: string;
  hasSavedGame: boolean;
  mostRecentSaveMeta: SaveSlotMetadata | null;
  activeNation?: Nation;
  activeScenarioName: string;
  activeScenarioSubtitle: string;
  onLoadSavedGame: () => void;
  onOpenNewGame: () => void;
  onOpenMultiplayer?: () => void;
  onOpenSaveManager: () => void;
  onOpenMapPicker: () => void;
  onOpenTimelapse: () => void;
  onOpenSettings: () => void;
  onOpenTips: () => void;
  onOpenMods: () => void;
  onOpenFeedback: () => void;
  onOpenVersionInfo: () => void;
}

/**
 * Unified Visual Card-Tile Main Menu shared by both FLODA Original
 * (warm obsidian & bronze-gold historical palette) and Modern Tactical
 * Overhaul Mod (pure matte carbon-graphite & champagne-gold palette).
 */
export const ModernTitleMenuHome: React.FC<ModernTitleMenuHomeProps> = ({
  visualStyle = 'modern',
  t,
  backdropBroken,
  onBackdropError,
  menuLandscapeArt,
  menuPortraitArt,
  warRoomArt,
  hasSavedGame,
  mostRecentSaveMeta,
  activeNation,
  activeScenarioName,
  activeScenarioSubtitle,
  onLoadSavedGame,
  onOpenNewGame,
  onOpenMultiplayer,
  onOpenSaveManager,
  onOpenMapPicker,
  onOpenTimelapse,
  onOpenSettings,
  onOpenTips,
  onOpenMods,
  onOpenFeedback,
  onOpenVersionInfo,
}) => {
  const isModern = visualStyle === 'modern';

  const shellCls = isModern
    ? 'bg-[#0b0c0e] text-[#f3f4f6]'
    : 'bg-[#110f0d] text-[#f3ead7]';
  const railCls = isModern
    ? 'bg-[#0e0f12]/96 border-r border-white/10'
    : 'bg-[#14100c]/95 border-r border-[#caa15a]/30';
  const railBtnIdle = isModern
    ? 'text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-transparent hover:border-white/15'
    : 'text-[#c2b299] hover:text-[#faf2e0] hover:bg-[#241b12] border border-transparent hover:border-[#caa15a]/40';
  const railModBtn = isModern
    ? 'bg-[#1e2025] text-[#f5efe0] border border-[#d8b97a]/55 hover:border-[#ebd08c]'
    : 'bg-[#1c150e] text-[#f3ead7] border border-[#caa15a]/45 hover:border-[#e0b86e]';
  const accentText = isModern ? 'text-[#d8b97a]' : 'text-[#e0b86e]';
  const mutedIconText = isModern ? 'text-[#c2c6ce]' : 'text-[#d6c5a5]';
  const mutedText = isModern ? 'text-[#8f95a1]' : 'text-[#b5a48a]';
  const subText = isModern ? 'text-[#b4b9c4]' : 'text-[#cfc0a6]';
  const headerPlaqueCls = isModern
    ? 'border-white/14 bg-gradient-to-r from-[#241619] via-[#19191d] to-[#121316]'
    : 'border-[#caa15a]/45 bg-gradient-to-r from-[#261c11] via-[#1a140d] to-[#130f0a]';
  const continueCardCls = isModern
    ? 'border-[#d8b97a]/60 bg-gradient-to-r from-[#1d1f24]/96 via-[#16171b]/96 to-[#21191a]/96 hover:border-[#efe2c2]'
    : 'border-[#caa15a]/65 bg-gradient-to-r from-[#241b11]/96 via-[#19130c]/96 to-[#261c12]/96 hover:border-[#f0cf80]';
  const playCircleCls = isModern
    ? 'bg-[#f0eadc] text-[#0c0d0f] shadow-[0_4px_14px_rgba(216,185,122,0.3)]'
    : 'bg-gradient-to-br from-[#caa15a] to-[#e5c27b] text-[#14100c] shadow-[0_4px_14px_rgba(202,161,90,0.35)]';
  const heroCardCls = isModern
    ? 'border-[#d8b97a]/55 hover:border-[#f0eadc] bg-[#141518]'
    : 'border-[#caa15a]/60 hover:border-[#f0cf80] bg-[#17120c]';
  const heroOverlayCls = isModern
    ? 'from-[#0b0c0e]/95 via-[#111215]/74 to-[#0d0e10]/28'
    : 'from-[#120e09]/92 via-[#18120c]/66 to-[#140f0a]/22';
  const tileCardCls = isModern
    ? 'border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#1b1d21]/96 to-[#111215]/98'
    : 'border-[#caa15a]/32 hover:border-[#e0b86e]/80 bg-gradient-to-br from-[#201810]/96 to-[#14100b]/98';
  const tileHighlightCls = isModern
    ? 'border-[#d8b97a]/32 hover:border-[#f0eadc]/80 bg-gradient-to-br from-[#1f2126]/96 to-[#131417]/98'
    : 'border-[#caa15a]/45 hover:border-[#f0cf80]/85 bg-gradient-to-br from-[#261d12]/96 to-[#16110b]/98';
  const tileSubCardCls = isModern
    ? 'border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#191b1f]/96 to-[#101114]/98'
    : 'border-[#caa15a]/28 hover:border-[#e0b86e]/75 bg-gradient-to-br from-[#1d160e]/96 to-[#130f0a]/98';
  const portraitBtnCls = isModern
    ? 'border-white/12 bg-[#141518]/96 text-[#e5e7eb]'
    : 'border-[#caa15a]/35 bg-[#17120c]/96 text-[#f3ead7]';
  const scenarioPlaqueCls = isModern
    ? 'border-white/14 bg-[#111215]/92'
    : 'border-[#caa15a]/40 bg-[#15110c]/92';

  return (
    <div
      data-testid="aoh3-home-menu"
      data-modern-home-menu="true"
      data-menu-visual-style={visualStyle}
      className={`modern-home-shell relative flex-1 w-full h-full overflow-hidden flex flex-col landscape:flex-row landscape:items-stretch portrait:justify-between ${shellCls}`}
    >
      {/* Full-bleed atmospheric backdrop */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {!backdropBroken ? (
          <picture className="block w-full h-full">
            <source media="(orientation: portrait)" srcSet={menuPortraitArt} />
            <img
              src={menuLandscapeArt}
              alt=""
              referrerPolicy="no-referrer"
              onError={onBackdropError}
              className={
                isModern
                  ? 'w-full h-full object-cover object-center scale-[1.03] saturate-[0.58] brightness-[0.62] contrast-[1.1]'
                  : 'w-full h-full object-cover object-center scale-[1.02] brightness-[0.86] contrast-[1.04]'
              }
            />
          </picture>
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: isModern
                ? 'radial-gradient(circle at 68% 34%, #26282e 0%, #141518 52%, #0a0b0d 100%)'
                : 'radial-gradient(circle at 65% 35%, #3a2d1c 0%, #1d1812 52%, #110f0d 100%)',
            }}
          />
        )}

        {isModern ? (
          <>
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-r from-[#0a0b0d]/96 via-[#101114]/74 via-38% to-[#0b0c0e]/22" />
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-t from-[#090a0c]/82 via-transparent to-[#0a0b0d]/55" />
            <div className="hidden portrait:block absolute inset-0 bg-gradient-to-b from-[#0a0b0d]/84 via-[#0d0e11]/30 to-[#0a0b0d]/96" />
          </>
        ) : (
          <>
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-r from-[#110e0a]/94 via-[#15110c]/64 via-38% to-[#110e0a]/16" />
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-t from-[#100d09]/76 via-transparent to-[#110e0a]/42" />
            <div className="hidden portrait:block absolute inset-0 bg-gradient-to-b from-[#110e0a]/78 via-[#15110c]/24 to-[#110e0a]/95" />
          </>
        )}
      </div>

      {/* Far-left slim utility icon rail (Landscape) */}
      <aside
        aria-label="Hızlı araç çubuğu"
        className={`hidden landscape:flex relative z-20 w-[56px] shrink-0 flex-col items-center justify-between py-3.5 pl-[max(0.25rem,env(safe-area-inset-left,0px))] ${railCls}`}
      >
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            data-testid="menu-settings-btn"
            onClick={() => {
              sound.playClick();
              onOpenSettings();
            }}
            title={t('title.settings')}
            aria-label={t('title.settings')}
            className={`modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${railBtnIdle}`}
          >
            <Sliders className={`w-4 h-4 ${accentText}`} />
            <span className="text-[8px] font-semibold tracking-tight leading-none">Ayar</span>
          </button>

          <button
            type="button"
            data-testid="menu-tips-btn"
            onClick={() => {
              sound.playClick();
              onOpenTips();
            }}
            title={t('title.tips')}
            aria-label={t('title.tips')}
            className={`modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${railBtnIdle}`}
          >
            <BookOpen className={`w-4 h-4 ${mutedIconText}`} />
            <span className="text-[8px] font-semibold tracking-tight leading-none">Rehber</span>
          </button>

          {UI_MODS_ENABLED && (
            <button
              type="button"
              data-testid="menu-mods-btn"
              onClick={() => {
                sound.playClick();
                onOpenMods();
              }}
              title="Mod Kütüphanesi"
              aria-label="Modlar"
              className={`modern-rail-btn relative w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${railModBtn}`}
            >
              {isModern && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#d8b97a]" />}
              <Puzzle className={`w-4 h-4 ${accentText}`} />
              <span className="text-[8px] font-bold tracking-tight leading-none">Modlar</span>
            </button>
          )}

          <button
            type="button"
            data-testid="open-feedback-btn"
            onClick={() => {
              sound.playClick();
              onOpenFeedback();
            }}
            title={t('title.feedback')}
            aria-label={t('title.feedback')}
            className={`modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${railBtnIdle}`}
          >
            <MessageSquareWarning className={`w-4 h-4 ${mutedIconText}`} />
            <span className="text-[8px] font-semibold tracking-tight leading-none">Destek</span>
          </button>
        </div>


        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            data-testid="open-version-info-btn"
            onClick={() => {
              sound.playClick();
              onOpenVersionInfo();
            }}
            title={t('title.versionTooltip')}
            aria-label={`${t('title.info')} v${APP_VERSION}`}
            className={`modern-rail-btn w-11 min-h-[44px] rounded-md flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              isModern
                ? 'text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-white/12 hover:border-[#d8b97a]/45'
                : 'text-[#c2b299] hover:text-[#faf2e0] hover:bg-[#241b12] border border-[#caa15a]/30 hover:border-[#e0b86e]/70'
            }`}
          >
            <Info className={`w-3.5 h-3.5 ${accentText}`} />
            <span className="font-mono-num text-[8px] font-bold text-[#f3ead7] leading-none">
              v{APP_VERSION}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Left Visual Card-Tile Command Column */}
      <section className="relative z-10 w-full landscape:w-[348px] sm:landscape:w-[388px] lg:landscape:w-[416px] landscape:h-full portrait:flex-1 portrait:max-w-md portrait:mx-auto px-3.5 sm:px-5 py-3.5 sm:py-5 [@media(max-height:540px)_and_(orientation:landscape)]:py-2 flex flex-col justify-between landscape:justify-center overflow-y-auto no-scrollbar">
        <div className="flex flex-col gap-2.5 sm:gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5">
          {/* Sleek Command Header */}
          <header className={`relative overflow-hidden rounded-md border px-4 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.58)] ${headerPlaqueCls}`}>
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#e0b86e]/85 to-transparent" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className={`text-[9px] font-bold uppercase tracking-[0.26em] ${accentText}`}>
                  {isModern ? 'CARBON COMMAND UI' : 'GRAND STRATEGY'}
                </div>
                <h1
                  id="title-menu-heading"
                  className={`text-xl sm:text-2xl [@media(max-height:540px)_and_(orientation:landscape)]:text-lg font-extrabold tracking-[0.16em] leading-tight ${
                    isModern ? 'text-[#f5f6f8]' : 'font-display text-[#faf2e0]'
                  }`}
                >
                  FLODA REIGNOF
                </h1>
              </div>
              <div className="shrink-0 flex flex-col items-end text-right">
                <span lang="en" className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${subText}`}>
                  {t('title.subtitle')}
                </span>
                <span className={`font-mono-num text-[10px] font-semibold ${accentText}`}>
                  {isModern ? 'MOD v2.1' : `v${APP_VERSION}`}
                </span>
              </div>
            </div>
          </header>

          {/* Prominent DEVAM ET Card with Flag + Play Button */}
          {hasSavedGame && mostRecentSaveMeta && (
            <button
              type="button"
              data-testid="menu-continue-btn"
              aria-label={`${t('title.continue')}: ${mostRecentSaveMeta.nationName} · ${mostRecentSaveMeta.gameDateStr}`}
              onClick={() => {
                sound.playClick();
                onLoadSavedGame();
              }}
              className={`group relative w-full overflow-hidden rounded-md border px-3.5 py-2.5 text-left shadow-[0_12px_28px_rgba(0,0,0,0.5)] transition-all cursor-pointer ${continueCardCls}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {activeNation ? (
                    <div className="shrink-0 rounded-sm overflow-hidden border border-[#caa15a]/45 shadow">
                      <NationFlagCanvasBadge
                        nationId={activeNation.id}
                        flagCode={activeNation.flagCode}
                        color={activeNation.color}
                        width={42}
                        height={28}
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <span className={`block text-[9px] font-extrabold uppercase tracking-[0.2em] ${accentText}`}>
                      {t('title.continueShort')}
                    </span>
                    <span className="block text-sm font-bold text-[#faf2e0] truncate leading-snug">
                      {mostRecentSaveMeta.nationName}
                    </span>
                    <span className={`block font-mono-num text-[11px] truncate ${mutedText}`}>
                      {mostRecentSaveMeta.gameDateStr}
                    </span>
                  </div>
                </div>
                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${playCircleCls}`}>
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </span>
              </div>
            </button>
          )}

          {/* Hero Visual Art-Banner Card: Yeni Oyun */}
          <nav aria-label={t('title.navAria')} className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="menu-new-game-btn"
              onClick={() => {
                sound.playClick();
                onOpenNewGame();
              }}
              className={`group relative w-full h-[94px] sm:h-[108px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[68px] overflow-hidden rounded-md border text-left shadow-[0_14px_32px_rgba(0,0,0,0.56)] transition-all cursor-pointer ${heroCardCls}`}
            >
              <img
                src={warRoomArt}
                alt=""
                aria-hidden="true"
                className={
                  isModern
                    ? 'absolute inset-0 w-full h-full object-cover object-center opacity-60 saturate-[0.68] group-hover:scale-[1.04] group-hover:opacity-75 transition-all duration-300'
                    : 'absolute inset-0 w-full h-full object-cover object-center opacity-75 group-hover:scale-[1.04] group-hover:opacity-90 transition-all duration-300'
                }
              />
              <div className={`absolute inset-0 bg-gradient-to-r ${heroOverlayCls}`} />
              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#e0b86e]/90 via-[#f3ead7]/45 to-transparent" />
              <div className="relative z-10 h-full px-4 py-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-2 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e5c988]">
                    <Swords className="w-3.5 h-3.5" /> SEFER BAŞLAT
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors ${
                      isModern
                        ? 'border-[#d8b97a]/55 bg-[#121316]/85 text-[#f0eadc] group-hover:bg-[#f0eadc] group-hover:text-[#0c0d0f]'
                        : 'border-[#e0b86e]/70 bg-[#18120c]/85 text-[#f3ead7] group-hover:bg-[#e0b86e] group-hover:text-[#14100c]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </div>
                <div>
                  <div className="text-base sm:text-lg font-extrabold tracking-wide text-[#faf2e0] leading-tight">
                    {t('title.newGame')}
                  </div>
                  <div className={`text-[11px] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden ${subText}`}>
                    Ülke seç, dönem belirle ve stratejini kur
                  </div>
                </div>
              </div>
            </button>

            {/* Two-Column Visual Command Cards: Oyunu Yükle & 2 Kişilik Online */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="menu-load-game-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenSaveManager();
                }}
                className={`group relative min-h-[70px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[52px] overflow-hidden rounded-md border px-3 py-2.5 text-left transition-all cursor-pointer ${tileCardCls}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <FolderOpen className={`w-4 h-4 shrink-0 ${accentText}`} />
                  <span className={`text-[9px] font-bold uppercase tracking-wider ${mutedText}`}>
                    {t('title.saves')}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-xs sm:text-[13px] font-bold text-[#f3ead7] leading-tight">
                    {t('title.loadGame')}
                  </div>
                  <div className={`text-[10px] truncate ${mutedText}`}>Kayıtlı seferler</div>
                </div>
              </button>

              {onOpenMultiplayer ? (
                <button
                  type="button"
                  data-testid="menu-multiplayer-btn"
                  onClick={() => {
                    sound.playClick();
                    onOpenMultiplayer();
                  }}
                  className={`group relative min-h-[70px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[52px] overflow-hidden rounded-md border px-3 py-2.5 text-left transition-all cursor-pointer ${tileHighlightCls}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Users className="w-4 h-4 text-[#e5c988] shrink-0" />
                    <span className={`text-[9px] font-bold uppercase tracking-wider ${accentText}`}>
                      Özel Oda
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs sm:text-[13px] font-bold text-[#faf2e0] leading-tight">
                      2 Kişilik Online
                    </div>
                    <div className={`text-[10px] truncate ${mutedText}`}>Çok oyunculu lobi</div>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="menu-map-picker-btn"
                  onClick={() => {
                    sound.playClick();
                    onOpenMapPicker();
                  }}
                  className={`group relative min-h-[70px] overflow-hidden rounded-md border px-3 py-2.5 text-left transition-all cursor-pointer ${tileCardCls}`}
                >
                  <MapPin className={`w-4 h-4 ${accentText}`} />
                  <div className="mt-2 text-xs sm:text-[13px] font-bold text-[#f3ead7]">
                    {t('title.mapPicker')}
                  </div>
                </button>
              )}
            </div>

            {/* Two-Column Visual Command Cards: Haritadan Seç & Timelapse */}
            <div className="grid grid-cols-2 gap-2">
              {onOpenMultiplayer && (
                <button
                  type="button"
                  data-testid="menu-map-picker-btn"
                  onClick={() => {
                    sound.playClick();
                    onOpenMapPicker();
                  }}
                  className={`group relative min-h-[64px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[48px] overflow-hidden rounded-md border px-3 py-2 text-left transition-all cursor-pointer ${tileSubCardCls}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <MapPin className={`w-4 h-4 shrink-0 ${mutedIconText}`} />
                    <span className={`text-[9px] font-semibold uppercase tracking-wider ${mutedText}`}>
                      {t('title.liveMap')}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs sm:text-[13px] font-bold text-[#f3ead7] leading-tight">
                    {t('title.mapPicker')}
                  </div>
                </button>
              )}

              <button
                type="button"
                data-testid="menu-timelapse-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenTimelapse();
                }}
                className={`group relative min-h-[64px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[48px] overflow-hidden rounded-md border px-3 py-2 text-left transition-all cursor-pointer ${tileSubCardCls} ${
                  !onOpenMultiplayer ? 'col-span-2' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Film className={`w-4 h-4 shrink-0 ${mutedIconText}`} />
                  <span className={`text-[9px] font-semibold uppercase tracking-wider ${mutedText}`}>
                    {t('common.offline')}
                  </span>
                </div>
                <div className="mt-1.5 text-xs sm:text-[13px] font-bold text-[#f3ead7] leading-tight">
                  {t('title.timelapseArchive')}
                </div>
              </button>
            </div>

            {/* Portrait-only compact utility row */}
            <div className={`landscape:hidden grid ${UI_MODS_ENABLED ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5 pt-1`}>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenSettings();
                }}
                className={`min-h-[40px] rounded-md border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${portraitBtnCls}`}
              >
                <Sliders className={`w-3.5 h-3.5 ${accentText}`} />
                <span>{t('title.settings')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenTips();
                }}
                className={`min-h-[40px] rounded-md border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${portraitBtnCls}`}
              >
                <BookOpen className={`w-3.5 h-3.5 ${mutedIconText}`} />
                <span>{t('title.tipsShort')}</span>
              </button>
              {UI_MODS_ENABLED && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onOpenMods();
                  }}
                  className={`min-h-[40px] rounded-md border flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${railModBtn}`}
                >
                  <Puzzle className={`w-3.5 h-3.5 ${accentText}`} />
                  <span>Modlar</span>
                </button>
              )}
              <button
                type="button"
                data-testid="open-version-info-portrait-btn"
                aria-label={`${t('title.info')} v${APP_VERSION}`}
                onClick={() => {
                  sound.playClick();
                  onOpenVersionInfo();
                }}
                className={`min-h-[44px] rounded-md border flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${portraitBtnCls}`}
              >
                <Info className={`w-3.5 h-3.5 ${accentText}`} />
                <span className="font-mono-num">v{APP_VERSION}</span>
              </button>

            </div>
          </nav>

          {/* Compact Footer Strip */}
          <div className={`flex items-center justify-between gap-2 pt-1.5 border-t text-[11px] ${isModern ? 'border-white/10 text-[#8f95a1]' : 'border-[#caa15a]/25 text-[#b5a48a]'}`}>
            {UI_MODS_ENABLED ? (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenMods();
                }}
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${accentText} hover:text-[#faf2e0]`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isModern ? 'bg-[#d8b97a]' : 'bg-[#caa15a]'}`} />
                <span>{isModern ? 'Modern Taktik Arayüz Aktif' : 'FLODA Orijinal · Modlar'}</span>
              </button>
            ) : (
              <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${accentText}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-[#caa15a]" />
                <span>FLODA Orijinal</span>
              </span>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <span className={`truncate hidden sm:inline ${subText}`}>
                {activeNation?.name || 'Osmanlı Devleti'}
              </span>
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </section>

      {/* Landscape Bottom-Right Scenario Plaque */}
      <div className="hidden lg:landscape:flex relative z-10 mt-auto ml-auto p-6 flex-col items-end text-right pointer-events-none">
        <div className={`rounded-md border px-3.5 py-2 shadow-xl ${scenarioPlaqueCls}`}>
          <div className={`text-[10px] font-bold uppercase tracking-[0.2em] ${accentText}`}>
            {activeScenarioName}
          </div>
          <div className={`text-xs font-medium mt-0.5 ${subText}`}>
            {activeScenarioSubtitle}
          </div>
        </div>
      </div>
    </div>
  );
};
