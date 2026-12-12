import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  Film,
  FolderOpen,
  Info,
  MapPin,
  MessageSquareWarning,
  Play,
  RotateCcw,
  Sliders,
  Swords,
  Users,
  Wand2,
} from 'lucide-react';
import { GAME_MODES } from '../data/world2026Data';
import type { GeoCountryFeature } from '../engine/core/worldTypes';
import {
  CampaignDifficulty,
  CampaignTimelapse,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import { formatTroopsShort } from '../utils/formatters';
import {
  applyCampaignDifficultyToWorld,
  CAMPAIGN_DIFFICULTY_ORDER,
  getCampaignDifficultyProfile,
} from '../engine/campaignDifficulty';
import { computeWorldPowerRankings } from '../engine/worldRankings';
import { GameSettings } from '../engine/gameSettings';
import { SaveSlotMetadata, SaveSlotRecord } from '../services/saveManager';
import { NationFlagCanvasBadge } from '../map/nationFlagRenderer';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { useTranslation } from '../i18n/useTranslation';
import { useGameStore } from '../store/useGameStore';
import { sound } from '../utils/soundEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { APP_VERSION } from '../data/versionAndChangelog';
import { NewGameScenarioSelectView } from './modals/NewGameScenarioSelectView';
import { NewGameMapSetupOverlay } from './modals/NewGameMapSetupOverlay';
import { ModManagerShortcut, ModManagerView } from './modals/ModManagerView';
import { VersionAndRoadmapModal } from './modals/VersionAndRoadmapModal';
import { FeedbackModal } from './modals/FeedbackModal';
import { SaveManagerModal } from './modals/SaveManagerModal';
import { StrategyTipsModal } from './modals/StrategyTipsModal';
import { MainMenuSettingsModal } from './modals/MainMenuSettingsModal';
import { TimelapseArchiveModal } from './modals/TimelapseArchiveModal';
import { ModernTitleMenuHome } from './modals/ModernTitleMenuHome';
import { MODERN_UI_PROFILE_ID } from '../data/modProfiles';
import { useModProfiles } from '../hooks/useModProfiles';

import menuLandscapeArt from '../assets/images/floda_menu_landscape_1795461163428.jpg';
import menuPortraitArt from '../assets/images/floda_menu_portrait_1795461162475.jpg';
import warRoomArt from '../assets/images/floda_main_menu_war_room_1795459892773.jpg';

type TitleMenuView = 'HOME' | 'SCENARIO_SELECT' | 'NEW_GAME_MAP' | 'MAP_PICKER' | 'MODS';

interface TitleMenuModalProps {
  features?: GeoCountryFeature[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  selectedMode: GameModeId;
  selectedNationId: string;
  campaignDifficulty?: CampaignDifficulty;
  hasSavedGame: boolean;
  mostRecentSaveMeta?: SaveSlotMetadata | null;
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectNation: (nationId: string) => void;
  onFocusCoords?: (coords: [number, number]) => void;
  onSelectDifficulty?: (difficulty: CampaignDifficulty) => void;
  onStartNewGame: () => void;
  onLoadSavedGame: () => void;
  onLoadSaveRecord?: (record: SaveSlotRecord) => void;
  onPlayTimelapse?: (timelapse: CampaignTimelapse, title?: string) => void;
  onShowToast?: (msg: string) => void;
  onOpenMultiplayer?: () => void;
}

export const TitleMenuModal: React.FC<TitleMenuModalProps> = ({
  nations,
  territories,
  selectedMode,
  selectedNationId,
  campaignDifficulty = 'NORMAL',
  hasSavedGame,
  mostRecentSaveMeta = null,
  settings,
  onUpdateSettings,
  onSelectMode,
  onSelectNation,
  onFocusCoords,
  onSelectDifficulty,
  onStartNewGame,
  onLoadSavedGame,
  onLoadSaveRecord,
  onPlayTimelapse,
  onShowToast,
  onOpenMultiplayer,
}) => {
  const { t, intlLocale } = useTranslation(settings.language);
  const { activeProfile } = useModProfiles();
  const isModernOverhaulActive = activeProfile.id === MODERN_UI_PROFILE_ID;
  const sandboxEnabled = useGameStore((s) => s.sandboxEnabled);
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const [menuView, setMenuView] = useState<TitleMenuView>('HOME');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showTipsModal, setShowTipsModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [showSaveManager, setShowSaveManager] = useState(false);
  const [showTimelapseArchive, setShowTimelapseArchive] = useState(false);
  const [backdropBroken, setBackdropBroken] = useState(false);

  const nationStatsMap = useMemo(() => {
    const stats: Record<
      string,
      { provinces: number; totalGarrison: number; totalGdp: number }
    > = {};
    for (const nId of Object.keys(nations)) {
      stats[nId] = { provinces: 0, totalGarrison: 0, totalGdp: 0 };
    }
    for (const terr of Object.values(territories)) {
      if (!stats[terr.ownerId]) {
        stats[terr.ownerId] = { provinces: 0, totalGarrison: 0, totalGdp: 0 };
      }
      stats[terr.ownerId].provinces += 1;
      stats[terr.ownerId].totalGarrison += terr.garrison;
      stats[terr.ownerId].totalGdp += terr.baseGdp;
    }
    return stats;
  }, [nations, territories]);

  const activeNation = nations[selectedNationId];
  const activeCapId = activeNation?.capitalTerritoryId || selectedNationId;
  const activeTerritory =
    territories[activeCapId] || territories[selectedNationId];
  const activeStats = nationStatsMap[selectedNationId] || {
    provinces: 1,
    totalGarrison: activeTerritory?.garrison || 15000,
    totalGdp: activeTerritory?.baseGdp || 80,
  };
  const activeScenarioDef =
    GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];

  const difficultyPreview = useMemo(() => {
    if (!activeNation) {
      return {
        treasury: 0,
        manpower: 0,
        techCount: 0,
        worldRank: 1,
      };
    }
    const { nations: scaledNations } = applyCampaignDifficultyToWorld({
      nations,
      territories,
      playerNationId: selectedNationId,
      gameMode: selectedMode,
      difficulty: campaignDifficulty,
    });
    const previewNation = scaledNations[selectedNationId] || activeNation;
    const rankings = computeWorldPowerRankings(
      scaledNations,
      territories,
      [],
      selectedMode,
      'SCORE'
    );
    const rankIdx = rankings.findIndex((r) => r.nation.id === selectedNationId);
    return {
      treasury: previewNation.treasury,
      manpower: previewNation.manpower,
      techCount: previewNation.unlockedTechs.length,
      worldRank: rankIdx >= 0 ? rankIdx + 1 : 1,
    };
  }, [activeNation, nations, territories, selectedNationId, campaignDifficulty, selectedMode]);

  const anySubModalOpen =
    showFeedbackModal || showVersionModal || showSaveManager || showSettingsModal ||
    showTipsModal || showTimelapseArchive;

  const isTransparentLiveMapView =
    menuView === 'MAP_PICKER' || menuView === 'NEW_GAME_MAP';

  const dialogRef = useAccessibleDialog(
    !isTransparentLiveMapView && !anySubModalOpen,
    () => undefined,
    { closeOnEscape: false }
  );

  return (
    <div
      ref={dialogRef}
      role={isTransparentLiveMapView ? undefined : 'dialog'}
      aria-modal={isTransparentLiveMapView ? undefined : 'true'}
      aria-labelledby={isTransparentLiveMapView ? undefined : menuView === 'MODS' ? 'mod-manager-heading' : 'title-menu-heading'}
      tabIndex={isTransparentLiveMapView ? undefined : -1}
      className={`title-menu-root fixed inset-0 z-40 flex flex-col text-[#f0e6d2] ${
        isTransparentLiveMapView
          ? 'pointer-events-none bg-transparent'
          : 'bg-[#110f0d] overflow-hidden'
      }`}
    >
      {/* STAGE 1: MAIN MENU (Modern Overhaul Mod vs FLODA Original) */}
      {menuView === 'HOME' && isModernOverhaulActive && (
        <ModernTitleMenuHome
          t={t} backdropBroken={backdropBroken} onBackdropError={() => setBackdropBroken(true)}
          menuLandscapeArt={menuLandscapeArt} menuPortraitArt={menuPortraitArt} warRoomArt={warRoomArt}
          hasSavedGame={hasSavedGame} mostRecentSaveMeta={mostRecentSaveMeta} activeNation={activeNation}
          activeScenarioName={activeScenarioDef.name} activeScenarioSubtitle={activeScenarioDef.subtitle}
          onLoadSavedGame={onLoadSavedGame} onOpenNewGame={() => setMenuView('SCENARIO_SELECT')}
          onOpenMultiplayer={onOpenMultiplayer} onOpenSaveManager={() => setShowSaveManager(true)}
          onOpenMapPicker={() => setMenuView('MAP_PICKER')} onOpenTimelapse={() => setShowTimelapseArchive(true)}
          onOpenSettings={() => setShowSettingsModal(true)} onOpenTips={() => setShowTipsModal(true)}
          onOpenMods={() => setMenuView('MODS')} onOpenFeedback={() => setShowFeedbackModal(true)}
          onOpenVersionInfo={() => setShowVersionModal(true)}
        />
      )}

      {menuView === 'HOME' && !isModernOverhaulActive && (
        <div
          data-testid="aoh3-home-menu"
          className="relative flex-1 w-full h-full overflow-hidden flex flex-col landscape:flex-row landscape:items-stretch portrait:justify-between"
        >
          {/* Dedicated Orientation-Aware Classical Historical Oil Paintings */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden"
          >
            {!backdropBroken ? (
              <picture className="block w-full h-full">
                <source
                  media="(orientation: portrait)"
                  srcSet={menuPortraitArt}
                />
                <img
                  src={menuLandscapeArt}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setBackdropBroken(true)}
                  className="w-full h-full object-cover object-center"
                />
              </picture>
            ) : (
              <div
                className="w-full h-full"
                style={{
                  background:
                    'radial-gradient(circle at 65% 35%, #3a2d1c 0%, #1d1812 52%, #110f0d 100%)',
                }}
              />
            )}

            {/* Landscape Scrim: Keeps right 65% of painting bright & atmospheric */}
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-r from-[#110f0d]/92 via-[#110f0d]/38 to-[#110f0d]/15" />
            <div className="hidden landscape:block absolute inset-0 bg-gradient-to-t from-[#110f0d]/65 via-transparent to-[#110f0d]/35" />

            {/* Portrait Scrim: Showcases soaring citadel & commander while ensuring bottom button contrast */}
            <div className="hidden portrait:block absolute inset-0 bg-gradient-to-b from-[#110f0d]/72 via-transparent via-45% to-[#110f0d]/95" />
          </div>

          {/* Portrait Top Brand Emblem (Only visible in vertical orientation) */}
          <div className="hidden portrait:flex relative z-10 flex-col items-center text-center px-6 pt-[max(1.75rem,env(safe-area-inset-top,0px))] pb-2 pointer-events-none">
            <h1
              id="title-menu-heading"
              className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.14em] text-[#f5ecd9] drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)]"
            >
              FLODA
            </h1>
            <div className="mt-1.5 flex items-center gap-3 text-[11px] font-semibold tracking-[0.22em] text-[#e0bc78] uppercase drop-shadow">
              <span className="w-8 h-px bg-[#c89d54]/70" />
              <span>{t('title.subtitle')}</span>
              <span className="w-8 h-px bg-[#c89d54]/70" />
            </div>
          </div>

          {/* AoH3 Framed Vertical Menu Rail (Left side on Landscape, Bottom-centered on Portrait) */}
          <aside className="relative z-10 w-full landscape:w-[300px] sm:landscape:w-[345px] lg:landscape:w-[390px] landscape:h-full portrait:mt-auto portrait:max-w-md portrait:mx-auto p-3 sm:p-5 landscape:p-2.5 sm:landscape:p-4 lg:landscape:p-7 landscape:pl-[max(0.65rem,env(safe-area-inset-left,0px))] sm:landscape:pl-[max(1rem,env(safe-area-inset-left,0px))] landscape:pt-[max(0.65rem,env(safe-area-inset-top,0px))] pb-[max(0.85rem,env(safe-area-inset-bottom,0px))] flex flex-col justify-center">
            <div className="aoh3-menu-panel rounded-xl px-4 py-4 sm:px-6 sm:py-6 [@media(max-height:540px)_and_(orientation:landscape)]:px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-2.5 landscape:max-h-full landscape:overflow-y-auto flex flex-col gap-3 sm:gap-4 [@media(max-height:540px)_and_(orientation:landscape)]:gap-2">
              {/* Landscape Brand Plaque (Hidden on portrait where top emblem shows) */}
              <div className="hidden landscape:block shrink-0 text-center pb-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:pb-1.5 border-b border-[#c89d54]/30">
                <h1
                  id="title-menu-heading"
                  className="font-display text-2xl sm:text-3xl lg:text-4xl [@media(max-height:540px)_and_(orientation:landscape)]:text-xl font-extrabold tracking-[0.14em] text-[#f5ecd9] drop-shadow"
                >
                  FLODA
                </h1>
                <div className="mt-1 [@media(max-height:540px)_and_(orientation:landscape)]:mt-0.5 flex items-center justify-center gap-2.5 text-[10px] sm:text-[11px] font-semibold tracking-[0.2em] text-[#d8b26e] uppercase">
                  <span className="w-6 h-px bg-[#c89d54]/60" />
                  <span>{t('title.subtitle')}</span>
                  <span className="w-6 h-px bg-[#c89d54]/60" />
                </div>
              </div>

              {/* AoH3 Classic Vertical Command Button Stack */}
              <nav
                aria-label={t('title.navAria')}
                className="flex flex-col gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5 landscape:flex-1 landscape:min-h-0 landscape:overflow-y-auto no-scrollbar pr-0.5"
              >
                {hasSavedGame && mostRecentSaveMeta && (
                  <button
                    type="button"
                    data-testid="menu-continue-btn"
                    aria-label={`${t('title.continue')}: ${mostRecentSaveMeta.nationName} · ${mostRecentSaveMeta.gameDateStr}`}
                    onClick={() => {
                      sound.playClick();
                      onLoadSavedGame();
                    }}
                    className="aoh3-menu-btn-primary w-full min-h-[48px] px-4 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block whitespace-nowrap font-display text-sm font-bold tracking-wide leading-tight">
                          {t('title.continueShort')}
                        </span>
                        <span className="block text-[11px] font-medium text-[#2c2112] truncate">
                          {mostRecentSaveMeta.nationName} ·{' '}
                          {mostRecentSaveMeta.gameDateStr}
                        </span>
                      </span>
                    </span>
                    <Play className="w-4 h-4 fill-current shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  data-testid="menu-new-game-btn"
                  onClick={() => {
                    sound.playClick();
                    setMenuView('SCENARIO_SELECT');
                  }}
                  className={`${
                    hasSavedGame ? 'aoh3-menu-btn' : 'aoh3-menu-btn-primary'
                  } w-full min-h-[46px] px-4 py-2.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer`}
                >
                  <span className="flex items-center gap-2.5">
                    <Swords
                      className={`w-4 h-4 shrink-0 ${
                        hasSavedGame ? 'text-[#c89d54]' : 'text-[#15110c]'
                      }`}
                    />
                    <span className="font-display text-sm font-bold tracking-wide">
                      {t('title.newGame')}
                    </span>
                  </span>
                </button>

                {onOpenMultiplayer && (
                  <button
                    type="button"
                    data-testid="menu-multiplayer-btn"
                    onClick={() => {
                      sound.playClick();
                      onOpenMultiplayer();
                    }}
                    className="aoh3-menu-btn w-full min-h-[44px] px-4 py-2 rounded-lg flex items-center justify-between gap-2 border-[#e0bc78]/45 hover:border-[#e0bc78]/80 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-[#e0bc78] shrink-0" />
                      <span className="text-sm font-bold text-[#f6e6c3]">
                        2 Kişilik Online
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#e0bc78]">
                      Özel Oda
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="menu-load-game-btn"
                  onClick={() => {
                    sound.playClick();
                    setShowSaveManager(true);
                  }}
                  className="aoh3-menu-btn w-full min-h-[44px] px-4 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderOpen className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span className="text-sm font-semibold">{t('title.loadGame')}</span>
                  </span>
                  <span className="text-[11px] text-[#9e927d]">{t('title.saves')}</span>
                </button>

                <button
                  type="button"
                  data-testid="menu-map-picker-btn"
                  onClick={() => {
                    sound.playClick();
                    setMenuView('MAP_PICKER');
                  }}
                  className="aoh3-menu-btn w-full min-h-[44px] px-4 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span className="text-sm font-semibold">{t('title.mapPicker')}</span>
                  </span>
                  <span className="text-[11px] text-[#9e927d]">{t('title.liveMap')}</span>
                </button>

                <button
                  type="button"
                  data-testid="menu-timelapse-btn"
                  onClick={() => {
                    sound.playClick();
                    setShowTimelapseArchive(true);
                  }}
                  className="aoh3-menu-btn w-full min-h-[44px] px-4 py-2 rounded-lg flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Film className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span className="text-sm font-semibold">{t('title.timelapseArchive')}</span>
                  </span>
                  <span className="text-[11px] text-[#9e927d]">{t('common.offline')}</span>
                </button>

                <div data-testid="title-menu-utility-actions" className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-testid="menu-settings-btn"
                    onClick={() => {
                      sound.playClick();
                      setShowSettingsModal(true);
                    }}
                    className="aoh3-menu-btn min-h-[40px] min-w-0 px-1 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                    <span className="min-w-0 text-center text-[9px] sm:text-xs font-semibold leading-[10px]">
                      {t('title.settings')}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="menu-tips-btn"
                    aria-label={t('title.tips')}
                    onClick={() => {
                      sound.playClick();
                      setShowTipsModal(true);
                    }}
                    className="aoh3-menu-btn min-h-[40px] min-w-0 px-1 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#c89d54] shrink-0" />
                    <span className="min-w-0 text-center text-[9px] sm:text-xs font-semibold leading-[10px]">
                      {t('title.tipsShort')}
                    </span>
                  </button>

                  <ModManagerShortcut
                    onClick={() => {
                      sound.playClick();
                      setMenuView('MODS');
                    }}
                  />
                </div>

                <button
                  type="button"
                  data-testid="open-feedback-btn"
                  onClick={() => {
                    sound.playClick();
                    setShowFeedbackModal(true);
                  }}
                  className="aoh3-menu-btn w-full min-h-[42px] px-4 py-2 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquareWarning className="w-4 h-4 text-[#c89d54] shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold">
                    {t('title.feedback')}
                  </span>
                </button>
              </nav>

              {/* Quiet Utility Footer with (i) Version & Roadmap Trigger */}
              <div className="shrink-0 pt-2 [@media(max-height:540px)_and_(orientation:landscape)]:pt-1.5 border-t border-[#c89d54]/20 flex items-center justify-between gap-2 text-[11px] text-[#9e927d]">
                <button
                  type="button"
                  data-testid="open-version-info-btn"
                  onClick={() => {
                    sound.playClick();
                    setShowVersionModal(true);
                  }}
                  title={t('title.versionTooltip')}
                  className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#221a12] hover:bg-[#2f2418] border border-[#caa15a]/55 text-[#f5ecd9] inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-sm"
                >
                  <Info className="w-4 h-4 text-[#e0b86e] shrink-0" />
                  <span className="font-mono-num text-xs font-bold text-[#e0b86e]">
                    v{APP_VERSION}
                  </span>
                  <span className="text-xs font-semibold text-[#e6dac4]">{t('title.info')}</span>
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate hidden sm:inline [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                    {activeNation?.name || 'Osmanlı Devleti'}
                  </span>
                  <PWAInstallButton compact />
                </div>
              </div>
            </div>
          </aside>

          {/* Landscape Bottom-Right Subtle Historical Caption */}
          <div className="hidden lg:landscape:flex relative z-10 mt-auto ml-auto p-7 flex-col items-end text-right pointer-events-none">
            <div className="font-display text-sm font-bold tracking-wider text-[#f0e6d2]/90 drop-shadow">
              {activeScenarioDef.name}
            </div>
            <div className="text-xs text-[#d6cbb8]/80 drop-shadow">
              {activeScenarioDef.subtitle}
            </div>
          </div>
        </div>
      )}

      {menuView === 'MODS' && <ModManagerView onBack={() => setMenuView('HOME')} />}

      {/* ====================================================================
          STAGE 2: LIVE MAP PICKER OVERLAY (AoH3 Warm Bronze Theme)
         ==================================================================== */}
      {menuView === 'MAP_PICKER' && (
        <div className="flex-1 flex flex-col justify-between p-3 sm:p-5 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                setMenuView('HOME');
              }}
              className="aoh3-menu-btn min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xl cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#c89d54]" />
              <span>{t('common.mainMenu')}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5 bg-[#191612]/95 border border-[#c89d54]/40 rounded-xl p-1.5 shadow-2xl">
              {GAME_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSelectMode(mode.id);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    selectedMode === mode.id
                      ? 'bg-[#c89d54] text-[#110f0d]'
                      : 'bg-[#231f1a] text-[#cfc3ae] hover:text-[#f0e6d2]'
                  }`}
                >
                  {mode.name}
                </button>
              ))}
            </div>
          </div>

          {activeNation && activeTerritory && (
            <div className="pointer-events-auto max-w-xl w-full mx-auto aoh3-menu-panel rounded-xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={activeNation.id}
                    flagCode={activeNation.flagCode}
                    color={activeNation.color}
                    width={46}
                    height={32}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#e0bc78]">
                      {t('title.mapSelectedHeader', { count: activeStats.provinces })}
                    </div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#f0e6d2] truncate">
                      {activeNation.name}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  data-start="true"
                  onClick={() => {
                    sound.playClick();
                    onStartNewGame();
                  }}
                  className="aoh3-menu-btn-primary min-h-[42px] px-4 py-2 rounded-lg font-bold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t('title.startCampaign')}</span>
                </button>
              </div>

              {/* Compact Pre-Campaign Difficulty Strip inside Map Picker */}
              {onSelectDifficulty && (
                <div className="space-y-1.5 pt-1 border-t border-[#3a3228]/80">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#e0bc78]">{t('title.campaignDifficulty')}</span>
                    <span className="font-mono-num text-[#cfc3ae]">
                      {t('title.startRankAndTech', {
                        rank: difficultyPreview.worldRank,
                        count: difficultyPreview.techCount,
                      })}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CAMPAIGN_DIFFICULTY_ORDER.map((diffId) => {
                      const prof = getCampaignDifficultyProfile(diffId);
                      const isSel = campaignDifficulty === diffId;
                      return (
                        <button
                          key={diffId}
                          type="button"
                          data-testid={`map-picker-difficulty-${diffId.toLowerCase()}`}
                          onClick={() => {
                            sound.playClick();
                            onSelectDifficulty(diffId);
                          }}
                          className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#c89d54] text-[#110f0d] border-[#e0bc78]'
                              : 'bg-[#14110e] text-[#cfc3ae] border-[#3a3228] hover:border-[#7a5e2f]'
                          }`}
                        >
                          {prof.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#3a3228]/80">
                <button
                  type="button"
                  data-testid="map-picker-sandbox-toggle"
                  onClick={() => {
                    sound.playClick();
                    useGameStore.getState().setSandboxEnabled(!sandboxEnabled);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                    sandboxEnabled
                      ? 'bg-[#2c2010] border-amber-400/65 text-amber-200'
                      : 'bg-[#14110e] border-[#3a3228] text-[#cfc3ae]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Sandbox Modu</span>
                  </span>
                  <span>{sandboxEnabled ? 'Açık' : 'Kapalı'}</span>
                </button>

                <button
                  type="button"
                  data-testid="map-picker-spectator-toggle"
                  onClick={() => {
                    sound.playClick();
                    useGameStore.getState().setSpectatorMode(!isSpectatorMode);
                  }}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                    isSpectatorMode
                      ? 'bg-[#132533] border-sky-400/70 text-sky-200'
                      : 'bg-[#14110e] border-[#3a3228] text-[#cfc3ae]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>İzleyici Modu</span>
                  </span>
                  <span>{isSpectatorMode ? 'Açık' : 'Kapalı'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-lg bg-[#14110e] border border-[#3a3228]">
                  <div className="text-[10px] text-[#9e927d]">{t('title.treasury')}</div>
                  <div className="font-mono-num tabular-nums text-xs sm:text-sm font-bold text-[#e0bc78]">
                    {difficultyPreview.treasury.toLocaleString(intlLocale)} {t('common.gold')}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-[#14110e] border border-[#3a3228]">
                  <div className="text-[10px] text-[#9e927d]">{t('title.totalArmy')}</div>
                  <div className="font-mono-num tabular-nums text-xs sm:text-sm font-bold text-[#d47272]">
                    {formatTroopsShort(activeStats.totalGarrison)}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-[#14110e] border border-[#3a3228]">
                  <div className="text-[10px] text-[#9e927d]">{t('title.worldRank')}</div>
                  <div className="font-mono-num tabular-nums text-xs sm:text-sm font-bold text-[#7ab3cf]">
                    #{difficultyPreview.worldRank} · {activeStats.totalGdp} {t('common.gdp')}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          STAGE 3A: STEP 1 — SCENARIO PICKER
         ==================================================================== */}
      {menuView === 'SCENARIO_SELECT' && (
        <NewGameScenarioSelectView
          selectedMode={selectedMode}
          warRoomArt={warRoomArt}
          backdropBroken={backdropBroken}
          onBackdropError={() => setBackdropBroken(true)}
          onBackToHome={() => setMenuView('HOME')}
          onPickScenario={(modeId) => {
            onSelectMode(modeId);
            setMenuView('NEW_GAME_MAP');
          }}
        />
      )}

      {/* ====================================================================
          STAGE 3B: STEP 2 — FULL-SCREEN INTERACTIVE MAP NATION & SETTINGS SETUP
         ==================================================================== */}
      {menuView === 'NEW_GAME_MAP' && (
        <NewGameMapSetupOverlay
          nations={nations}
          territories={territories}
          selectedMode={selectedMode}
          selectedNationId={selectedNationId}
          campaignDifficulty={campaignDifficulty}
          settings={settings}
          nationStatsMap={nationStatsMap}
          difficultyPreview={difficultyPreview}
          onUpdateSettings={onUpdateSettings}
          onSelectMode={onSelectMode}
          onSelectNation={onSelectNation}
          onFocusCoords={onFocusCoords}
          onSelectDifficulty={onSelectDifficulty}
          onBackToScenarios={() => setMenuView('SCENARIO_SELECT')}
          onStartNewGame={onStartNewGame}
        />
      )}

      {showSettingsModal && (
        <MainMenuSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
        />
      )}

      {showTipsModal && (
        <StrategyTipsModal
          isOpen={showTipsModal}
          onClose={() => setShowTipsModal(false)}
        />
      )}

      {showFeedbackModal && (
        <FeedbackModal
          isOpen={showFeedbackModal}
          onClose={() => setShowFeedbackModal(false)}
          activeScenarioName={activeScenarioDef.name}
          uiScale={settings.uiScale || 'STANDARD'}
        />
      )}

      {showVersionModal && (
        <VersionAndRoadmapModal
          isOpen={showVersionModal}
          onClose={() => setShowVersionModal(false)}
        />
      )}

      {showSaveManager && (
        <SaveManagerModal
          isOpen={showSaveManager}
          onClose={() => setShowSaveManager(false)}
          onLoadRecord={(rec) => {
            if (onLoadSaveRecord) {
              onLoadSaveRecord(rec);
            } else {
              onLoadSavedGame();
            }
          }}
          onPlayTimelapse={onPlayTimelapse}
          onShowToast={onShowToast}
        />
      )}

      {showTimelapseArchive && (
        <TimelapseArchiveModal
          isOpen={showTimelapseArchive}
          onClose={() => setShowTimelapseArchive(false)}
          onPlayTimelapse={(tl, title) => {
            onPlayTimelapse?.(tl, title);
          }}
          onShowToast={onShowToast}
        />
      )}
    </div>
  );
};
