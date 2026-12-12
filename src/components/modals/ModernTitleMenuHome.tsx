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
import type { TranslationKey } from '../../i18n/translations';
import { sound } from '../../utils/soundEngine';
import { PWAInstallButton } from '../PWAInstallButton';

interface ModernTitleMenuHomeProps {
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
 * Pure Carbon-Graphite & Titanium Obsidian modern visual card-tile Main Menu.
 * Strictly active ONLY when the Modern Tactical Overhaul Mod is enabled
 * from the Mod Manager; FLODA Original remains 100% untouched.
 */
export const ModernTitleMenuHome: React.FC<ModernTitleMenuHomeProps> = ({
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
  return (
    <div
      data-testid="aoh3-home-menu"
      data-modern-home-menu="true"
      className="modern-home-shell relative flex-1 w-full h-full overflow-hidden flex flex-col landscape:flex-row landscape:items-stretch portrait:justify-between bg-[#0b0c0e] text-[#f3f4f6]"
    >
      {/* Full-bleed atmospheric matte charcoal backdrop */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {!backdropBroken ? (
          <picture className="block w-full h-full">
            <source media="(orientation: portrait)" srcSet={menuPortraitArt} />
            <img
              src={menuLandscapeArt}
              alt=""
              referrerPolicy="no-referrer"
              onError={onBackdropError}
              className="w-full h-full object-cover object-center scale-[1.03] saturate-[0.58] brightness-[0.62] contrast-[1.1]"
            />
          </picture>
        ) : (
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at 68% 34%, #26282e 0%, #141518 52%, #0a0b0d 100%)',
            }}
          />
        )}

        {/* Neutral matte-carbon scrims — zero blue cast, zero sepia cast */}
        <div className="hidden landscape:block absolute inset-0 bg-gradient-to-r from-[#0a0b0d]/96 via-[#101114]/74 via-38% to-[#0b0c0e]/22" />
        <div className="hidden landscape:block absolute inset-0 bg-gradient-to-t from-[#090a0c]/82 via-transparent to-[#0a0b0d]/55" />
        <div className="hidden portrait:block absolute inset-0 bg-gradient-to-b from-[#0a0b0d]/84 via-[#0d0e11]/30 to-[#0a0b0d]/96" />
      </div>

      {/* Far-left slim carbon-graphite utility icon rail (Landscape) */}
      <aside
        aria-label="Hızlı araç çubuğu"
        className="hidden landscape:flex relative z-20 w-[56px] shrink-0 flex-col items-center justify-between py-3.5 pl-[max(0.25rem,env(safe-area-inset-left,0px))] bg-[#0e0f12]/96 border-r border-white/10"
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
            className="modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-transparent hover:border-white/15 transition-colors cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-[#d8b97a]" />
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
            className="modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-transparent hover:border-white/15 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#c2c6ce]" />
            <span className="text-[8px] font-semibold tracking-tight leading-none">Rehber</span>
          </button>

          <button
            type="button"
            data-testid="menu-mods-btn"
            onClick={() => {
              sound.playClick();
              onOpenMods();
            }}
            title="Mod Kütüphanesi"
            aria-label="Modlar"
            className="modern-rail-btn relative w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 bg-[#1e2025] text-[#f5efe0] border border-[#d8b97a]/55 hover:border-[#ebd08c] transition-colors cursor-pointer"
          >
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#d8b97a]" />
            <Puzzle className="w-4 h-4 text-[#d8b97a]" />
            <span className="text-[8px] font-bold tracking-tight leading-none">Modlar</span>
          </button>

          <button
            type="button"
            data-testid="open-feedback-btn"
            onClick={() => {
              sound.playClick();
              onOpenFeedback();
            }}
            title={t('title.feedback')}
            aria-label={t('title.feedback')}
            className="modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-transparent hover:border-white/15 transition-colors cursor-pointer"
          >
            <MessageSquareWarning className="w-4 h-4 text-[#c2c6ce]" />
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
            aria-label={t('title.info')}
            className="modern-rail-btn w-10 h-10 rounded-md flex flex-col items-center justify-center gap-0.5 text-[#a8adb8] hover:text-[#f5f6f8] hover:bg-[#1e2025] border border-white/12 hover:border-[#d8b97a]/45 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-[#d8b97a]" />
            <span className="font-mono-num text-[8px] font-bold text-[#e5e7eb] leading-none">
              v{APP_VERSION}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Left Visual Card-Tile Command Column */}
      <section className="relative z-10 w-full landscape:w-[348px] sm:landscape:w-[388px] lg:landscape:w-[416px] landscape:h-full portrait:flex-1 portrait:max-w-md portrait:mx-auto px-3.5 sm:px-5 py-3.5 sm:py-5 [@media(max-height:540px)_and_(orientation:landscape)]:py-2 flex flex-col justify-between landscape:justify-center overflow-y-auto no-scrollbar">
        <div className="flex flex-col gap-2.5 sm:gap-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5">
          {/* Sleek Matte Carbon & Champagne-Gold Command Header */}
          <header className="relative overflow-hidden rounded-md border border-white/14 bg-gradient-to-r from-[#241619] via-[#19191d] to-[#121316] px-4 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.58)]">
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#d8b97a]/80 to-transparent" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-[0.26em] text-[#d8b97a]">
                  CARBON COMMAND UI
                </div>
                <h1
                  id="title-menu-heading"
                  className="text-xl sm:text-2xl [@media(max-height:540px)_and_(orientation:landscape)]:text-lg font-extrabold tracking-[0.16em] text-[#f5f6f8] leading-tight"
                >
                  FLODA
                </h1>
              </div>
              <div className="shrink-0 flex flex-col items-end text-right">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#b4b9c4]">
                  {t('title.subtitle')}
                </span>
                <span className="font-mono-num text-[10px] font-semibold text-[#d8b97a]">
                  MOD v2.1
                </span>
              </div>
            </div>
          </header>

          {/* Prominent DEVAM ET Card with Flag + Crisp Ivory-Gold Play Button */}
          {hasSavedGame && mostRecentSaveMeta && (
            <button
              type="button"
              data-testid="menu-continue-btn"
              aria-label={`${t('title.continue')}: ${mostRecentSaveMeta.nationName} · ${mostRecentSaveMeta.gameDateStr}`}
              onClick={() => {
                sound.playClick();
                onLoadSavedGame();
              }}
              className="group relative w-full overflow-hidden rounded-md border border-[#d8b97a]/60 bg-gradient-to-r from-[#1d1f24]/96 via-[#16171b]/96 to-[#21191a]/96 px-3.5 py-2.5 text-left shadow-[0_12px_28px_rgba(0,0,0,0.5)] hover:border-[#efe2c2] transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {activeNation ? (
                    <div className="shrink-0 rounded-sm overflow-hidden border border-white/20 shadow">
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
                    <span className="block text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#d8b97a]">
                      {t('title.continueShort')}
                    </span>
                    <span className="block text-sm font-bold text-[#f6f7f9] truncate leading-snug">
                      {mostRecentSaveMeta.nationName}
                    </span>
                    <span className="block font-mono-num text-[11px] text-[#9ea3ae] truncate">
                      {mostRecentSaveMeta.gameDateStr}
                    </span>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-full bg-[#f0eadc] text-[#0c0d0f] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(216,185,122,0.3)] group-hover:scale-105 transition-transform">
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
              className="group relative w-full h-[94px] sm:h-[108px] [@media(max-height:540px)_and_(orientation:landscape)]:h-[68px] overflow-hidden rounded-md border border-[#d8b97a]/55 hover:border-[#f0eadc] bg-[#141518] text-left shadow-[0_14px_32px_rgba(0,0,0,0.56)] transition-all cursor-pointer"
            >
              <img
                src={warRoomArt}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-60 saturate-[0.68] group-hover:scale-[1.04] group-hover:opacity-75 transition-all duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0b0c0e]/95 via-[#111215]/74 to-[#0d0e10]/28" />
              <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#d8b97a]/85 via-[#f0eadc]/45 to-transparent" />
              <div className="relative z-10 h-full px-4 py-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e5c988]">
                    <Swords className="w-3.5 h-3.5" /> SEFER BAŞLAT
                  </span>
                  <span className="w-7 h-7 rounded-full border border-[#d8b97a]/55 bg-[#121316]/85 text-[#f0eadc] flex items-center justify-center group-hover:bg-[#f0eadc] group-hover:text-[#0c0d0f] transition-colors">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </div>
                <div>
                  <div className="text-base sm:text-lg font-extrabold tracking-wide text-[#f7f8fa] leading-tight">
                    {t('title.newGame')}
                  </div>
                  <div className="text-[11px] text-[#aeb3be] truncate">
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
                className="group relative min-h-[70px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[52px] overflow-hidden rounded-md border border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#1b1d21]/96 to-[#111215]/98 px-3 py-2.5 text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <FolderOpen className="w-4 h-4 text-[#d8b97a] shrink-0" />
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#8e94a0]">
                    {t('title.saves')}
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-xs sm:text-[13px] font-bold text-[#f3f4f6] leading-tight">
                    {t('title.loadGame')}
                  </div>
                  <div className="text-[10px] text-[#8f95a1] truncate">Kayıtlı seferler</div>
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
                  className="group relative min-h-[70px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[52px] overflow-hidden rounded-md border border-[#d8b97a]/32 hover:border-[#f0eadc]/80 bg-gradient-to-br from-[#1f2126]/96 to-[#131417]/98 px-3 py-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Users className="w-4 h-4 text-[#e5c988] shrink-0" />
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#d8b97a]">
                      Özel Oda
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs sm:text-[13px] font-bold text-[#f6f7f9] leading-tight">
                      2 Kişilik Online
                    </div>
                    <div className="text-[10px] text-[#989da8] truncate">Çok oyunculu lobi</div>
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
                  className="group relative min-h-[70px] overflow-hidden rounded-md border border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#1b1d21]/96 to-[#111215]/98 px-3 py-2.5 text-left transition-all cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#d8b97a]" />
                  <div className="mt-2 text-xs sm:text-[13px] font-bold text-[#f3f4f6]">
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
                  className="group relative min-h-[64px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[48px] overflow-hidden rounded-md border border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#191b1f]/96 to-[#101114]/98 px-3 py-2 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <MapPin className="w-4 h-4 text-[#d1d5db] shrink-0" />
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-[#888e9a]">
                      {t('title.liveMap')}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs sm:text-[13px] font-bold text-[#eef0f3] leading-tight">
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
                className={`group relative min-h-[64px] [@media(max-height:540px)_and_(orientation:landscape)]:min-h-[48px] overflow-hidden rounded-md border border-white/12 hover:border-[#d8b97a]/65 bg-gradient-to-br from-[#191b1f]/96 to-[#101114]/98 px-3 py-2 text-left transition-all cursor-pointer ${
                  !onOpenMultiplayer ? 'col-span-2' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Film className="w-4 h-4 text-[#d1d5db] shrink-0" />
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-[#888e9a]">
                    {t('common.offline')}
                  </span>
                </div>
                <div className="mt-1.5 text-xs sm:text-[13px] font-bold text-[#eef0f3] leading-tight">
                  {t('title.timelapseArchive')}
                </div>
              </button>
            </div>

            {/* Portrait-only compact utility row */}
            <div className="landscape:hidden grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenSettings();
                }}
                className="min-h-[40px] rounded-md border border-white/12 bg-[#141518]/96 text-[#e5e7eb] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#d8b97a]" />
                <span>{t('title.settings')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenTips();
                }}
                className="min-h-[40px] rounded-md border border-white/12 bg-[#141518]/96 text-[#e5e7eb] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#c2c6ce]" />
                <span>{t('title.tipsShort')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenMods();
                }}
                className="min-h-[40px] rounded-md border border-[#d8b97a]/55 bg-[#1e2025]/96 text-[#f5efe0] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer"
              >
                <Puzzle className="w-3.5 h-3.5 text-[#d8b97a]" />
                <span>Modlar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenVersionInfo();
                }}
                className="min-h-[40px] rounded-md border border-white/12 bg-[#141518]/96 text-[#e5e7eb] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-[#d8b97a]" />
                <span className="font-mono-num">v{APP_VERSION}</span>
              </button>
            </div>
          </nav>

          {/* Compact Modern Footer Strip */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px] text-[#8f95a1]">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onOpenMods();
              }}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#d8b97a] hover:text-[#f0eadc] transition-colors cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#d8b97a]" />
              <span>Modern Taktik Arayüz Aktif</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate hidden sm:inline text-[#c9cdd6]">
                {activeNation?.name || 'Osmanlı Devleti'}
              </span>
              <PWAInstallButton compact />
            </div>
          </div>
        </div>
      </section>

      {/* Landscape Bottom-Right Sleek Carbon Scenario Plaque */}
      <div className="hidden lg:landscape:flex relative z-10 mt-auto ml-auto p-6 flex-col items-end text-right pointer-events-none">
        <div className="rounded-md border border-white/14 bg-[#111215]/92 px-3.5 py-2 shadow-xl">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d8b97a]">
            {activeScenarioName}
          </div>
          <div className="text-xs font-medium text-[#d5d8df] mt-0.5">
            {activeScenarioSubtitle}
          </div>
        </div>
      </div>
    </div>
  );
};
