import { AoH3PaintedEmblem } from './common/AoH3PaintedEmblem';
import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Film,
  FlaskConical,
  FolderOpen,
  Info,
  List,
  Map as MapIcon,
  MapPin,
  MessageSquareWarning,
  Play,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Swords,
  Users,
} from 'lucide-react';
import {
  GAME_MODES,
  IDEOLOGIES,
  PRESET_COUNTRIES_2026,
  RESOURCE_INFO,
} from '../data/world2026Data';
import type { GeoCountryFeature } from '../engine/core/worldTypes';
import {
  CampaignDifficulty,
  CampaignTimelapse,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import { ScenarioNationMapSelector } from './modals/ScenarioNationMapSelector';
import { RecommendedStarterNationsRow } from './modals/RecommendedStarterNationsRow';
import { formatTroopsShort } from '../utils/formatters';
import {
  applyCampaignDifficultyToWorld,
  CAMPAIGN_DIFFICULTY_ORDER,
  getCampaignDifficultyProfile,
} from '../engine/campaignDifficulty';
import { computeWorldPowerRankings } from '../engine/worldRankings';
import {
  AI_AGGRESSIVENESS_OPTIONS,
  CRISIS_FREQUENCY_OPTIONS,
  GameSettings,
  MAP_COLOR_THEME_OPTIONS,
} from '../engine/gameSettings';
import { setActiveMapColorTheme } from '../map/terrainCartographyRenderer';
import { SaveSlotMetadata, SaveSlotRecord } from '../services/saveManager';
import { NationFlagCanvasBadge } from '../map/nationFlagRenderer';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { TranslationKey } from '../i18n/translations';
import { useTranslation } from '../i18n/useTranslation';
import { sound } from '../utils/soundEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { TerrainPanoramaSvg } from './illustrations/AoH3Illustrations';
import { APP_VERSION } from '../data/versionAndChangelog';

const VersionAndRoadmapModal = lazy(() =>
  import('./modals/VersionAndRoadmapModal').then((m) => ({
    default: m.VersionAndRoadmapModal,
  }))
);

const FeedbackModal = lazy(() =>
  import('./modals/FeedbackModal').then((m) => ({ default: m.FeedbackModal }))
);
const SaveManagerModal = lazy(() =>
  import('./modals/SaveManagerModal').then((m) => ({ default: m.SaveManagerModal }))
);
const StrategyTipsModal = lazy(() =>
  import('./modals/StrategyTipsModal').then((m) => ({ default: m.StrategyTipsModal }))
);
const MainMenuSettingsModal = lazy(() =>
  import('./modals/MainMenuSettingsModal').then((m) => ({
    default: m.MainMenuSettingsModal,
  }))
);
const TimelapseArchiveModal = lazy(() =>
  import('./modals/TimelapseArchiveModal').then((m) => ({
    default: m.TimelapseArchiveModal,
  }))
);

import menuLandscapeArt from '../assets/images/floda_menu_landscape_1795461163428.jpg';
import menuPortraitArt from '../assets/images/floda_menu_portrait_1795461162475.jpg';
import warRoomArt from '../assets/images/floda_main_menu_war_room_1795459892773.jpg';

type TitleMenuView = 'HOME' | 'NEW_GAME' | 'MAP_PICKER';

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
  onSelectDifficulty?: (difficulty: CampaignDifficulty) => void;
  onStartNewGame: () => void;
  onLoadSavedGame: () => void;
  onLoadSaveRecord?: (record: SaveSlotRecord) => void;
  onPlayTimelapse?: (timelapse: CampaignTimelapse, title?: string) => void;
  onShowToast?: (msg: string) => void;
  onOpenMultiplayer?: () => void;
}

export const TitleMenuModal: React.FC<TitleMenuModalProps> = ({
  features = [],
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
  onSelectDifficulty,
  onStartNewGame,
  onLoadSavedGame,
  onLoadSaveRecord,
  onPlayTimelapse,
  onShowToast,
  onOpenMultiplayer,
}) => {
  const { t, intlLocale } = useTranslation(settings.language);
  const [menuView, setMenuView] = useState<TitleMenuView>('HOME');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'MAJOR' | 'ALL'>('MAJOR');
  const [selectorViewMode, setSelectorViewMode] = useState<'LIST' | 'MAP'>('MAP');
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

  const nationList = useMemo(() => {
    const list = Object.values(nations).sort((a, b) => {
      const gdpA = nationStatsMap[a.id]?.totalGdp || 0;
      const gdpB = nationStatsMap[b.id]?.totalGdp || 0;
      return gdpB - gdpA;
    });

    return list.filter((n) => {
      if (
        filterTab === 'MAJOR' &&
        selectedMode === 'STANDARD_2026' &&
        !PRESET_COUNTRIES_2026[n.id]
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        return n.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      }
      return true;
    });
  }, [nations, nationStatsMap, filterTab, searchQuery, selectedMode]);

  const searchMatchedNationIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return new Set<string>();
    const set = new Set<string>();
    for (const n of Object.values(nations)) {
      if (n && !n.isEliminated && n.name.toLowerCase().includes(q)) {
        set.add(n.id);
      }
    }
    return set;
  }, [nations, searchQuery]);

  const activeNation = nations[selectedNationId];
  const activeCapId = activeNation?.capitalTerritoryId || selectedNationId;
  const activeTerritory =
    territories[activeCapId] || territories[selectedNationId];
  const activeStats = nationStatsMap[selectedNationId] || {
    provinces: 1,
    totalGarrison: activeTerritory?.garrison || 15000,
    totalGdp: activeTerritory?.baseGdp || 80,
  };
  const activeIdeology = activeNation ? IDEOLOGIES[activeNation.ideology] : null;
  const activeResource = activeTerritory
    ? RESOURCE_INFO[activeTerritory.resource]
    : null;
  const activeScenarioDef =
    GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];

  const activeDifficultyProfile = getCampaignDifficultyProfile(campaignDifficulty);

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

  const dialogRef = useAccessibleDialog(
    menuView !== 'MAP_PICKER' && !anySubModalOpen,
    () => undefined,
    { closeOnEscape: false }
  );

  return (
    <div
      ref={dialogRef}
      role={menuView === 'MAP_PICKER' ? undefined : 'dialog'}
      aria-modal={menuView === 'MAP_PICKER' ? undefined : 'true'}
      aria-labelledby={
        menuView === 'MAP_PICKER' ? undefined : 'title-menu-heading'
      }
      tabIndex={menuView === 'MAP_PICKER' ? undefined : -1}
      className={`fixed inset-0 z-40 flex flex-col text-[#f0e6d2] ${
        menuView === 'MAP_PICKER'
          ? 'pointer-events-none bg-transparent'
          : 'bg-[#110f0d] overflow-hidden'
      }`}
    >
      {/* ====================================================================
          STAGE 1: AGE OF HISTORY 3 INSPIRED DUAL-ORIENTATION MAIN MENU
         ==================================================================== */}
      {menuView === 'HOME' && (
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
          <aside className="relative z-10 w-full landscape:w-[300px] sm:landscape:w-[345px] lg:landscape:w-[390px] landscape:h-full portrait:mt-auto portrait:max-w-md portrait:mx-auto p-3 sm:p-5 landscape:p-2.5 sm:landscape:p-4 lg:landscape:p-7 pb-[max(0.85rem,env(safe-area-inset-bottom,0px))] flex flex-col justify-center">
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
                    onClick={() => {
                      sound.playClick();
                      onLoadSavedGame();
                    }}
                    className="aoh3-menu-btn-primary w-full min-h-[48px] px-4 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-display text-sm font-bold tracking-wide leading-tight">
                          {t('title.continue')}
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
                    setMenuView('NEW_GAME');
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
                  <span
                    className={`text-[11px] font-medium ${
                      hasSavedGame ? 'text-[#b2a58f]' : 'text-[#2c2112]'
                    }`}
                  >
                    {activeScenarioDef.id === 'EMPIRES_1440'
                      ? '1440'
                      : activeScenarioDef.id === 'EMPIRES_1512'
                      ? '1512'
                      : activeScenarioDef.id === 'EMPIRES_1683'
                      ? '1683'
                      : activeScenarioDef.id === 'SICK_MAN_1876'
                      ? '1876'
                      : activeScenarioDef.id === 'WW2_1934'
                      ? '1934'
                      : '2026'}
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

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="menu-settings-btn"
                    onClick={() => {
                      sound.playClick();
                      setShowSettingsModal(true);
                    }}
                    className="aoh3-menu-btn min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
                      {t('title.settings')}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="menu-tips-btn"
                    onClick={() => {
                      sound.playClick();
                      setShowTipsModal(true);
                    }}
                    className="aoh3-menu-btn min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#c89d54] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
                      {t('title.tips')}
                    </span>
                  </button>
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

      {/* ====================================================================
          STAGE 2: LIVE MAP PICKER OVERLAY (AoH3 Warm Bronze Theme)
         ==================================================================== */}
      {menuView === 'MAP_PICKER' && (
        <div className="flex-1 flex flex-col justify-between p-3 sm:p-5 pointer-events-none">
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
          STAGE 3: NEW GAME — SCENARIO & NATION SETUP (AoH3 Warm Bronze Theme)
         ==================================================================== */}
      {menuView === 'NEW_GAME' && (
        <div
          data-testid="aoh3-new-game-setup"
          className="relative flex-1 flex flex-col overflow-y-auto"
        >
          {/* Subtle War Room Historical Backdrop */}
          <div
            aria-hidden="true"
            className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
          >
            {!backdropBroken && (
              <img
                src={warRoomArt}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setBackdropBroken(true)}
                className="w-full h-full object-cover opacity-35"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-[#110f0d]/92 via-[#15120f]/82 to-[#110f0d]/96" />
          </div>

          {/* Clean 3-Zone Setup Header */}
          <header className="title-menu-header sticky top-0 z-20 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8 px-3 sm:px-6 py-2.5 sm:py-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 border-b border-[#c89d54]/35 bg-[#13110e]/95 backdrop-blur-md shadow-xl shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                data-testid="back-to-home-btn"
                onClick={() => {
                  sound.playClick();
                  setMenuView('HOME');
                }}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#231f1a] hover:bg-[#2d2720] border border-[#c89d54]/30 text-xs font-semibold text-[#e0bc78] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('common.mainMenu')}</span>
              </button>
              <span className="title-menu-brand font-display text-xs sm:text-lg font-bold tracking-wider text-[#f0e6d2] whitespace-nowrap truncate">
                {t('title.setupHeader')}
              </span>
            </div>

            <nav
              aria-label={t('title.setupLinksAria')}
              className="hidden md:flex items-center gap-6 text-sm font-medium text-[#cfc3ae]"
            >
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setMenuView('MAP_PICKER');
                }}
                className="hover:text-[#e0bc78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('title.mapPicker')}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setShowSettingsModal(true);
                }}
                className="hover:text-[#e0bc78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('title.settings')}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setShowSaveManager(true);
                }}
                className="hover:text-[#e0bc78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('title.loadGame')}
              </button>
            </nav>

            <div className="title-menu-primary flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  sound.playClick();
                  onStartNewGame();
                }}
                className="aoh3-menu-btn-primary px-3.5 sm:px-5 py-2 sm:py-2.5 text-[11px] sm:text-xs font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[42px] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{t('title.startCampaign')}</span>
              </button>
            </div>
          </header>

          {/* Setup Content Grid (AoH3 Map-First Layout) */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-4 space-y-3.5">
            <div className="grid grid-cols-1 md:grid-cols-12 landscape:grid-cols-12 gap-4 items-stretch">
              {/* Left Column: Scenario, Difficulty, Map Color Theme & Nation Dossier */}
              <div className="md:col-span-5 landscape:col-span-5 order-2 md:order-1 landscape:order-1 flex flex-col gap-3.5">
                <section className="aoh3-menu-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
                  <div>
                    <h1
                      id="title-menu-heading"
                      className="font-display text-lg sm:text-xl font-bold text-[#f0e6d2]"
                      style={{ textWrap: 'balance' }}
                    >
                      {t('title.step1Title')}
                    </h1>
                    <p className="text-xs text-[#b2a58f] mt-0.5">
                      {t('title.step1Desc')}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {GAME_MODES.map((mode) => {
                      const isSelected = selectedMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onSelectMode(mode.id);
                          }}
                          className={`text-left p-3 rounded-lg border transition-all flex flex-col justify-between min-h-[76px] cursor-pointer ${
                            isSelected
                              ? 'bg-[#c89d54]/18 border-[#e0bc78] text-[#f5ecd9] shadow-md'
                              : 'bg-[#15120f]/90 border-[#3a3228] text-[#cfc3ae] hover:border-[#7a5e2f]'
                          }`}
                        >
                          <div>
                            <div className="text-xs sm:text-sm font-bold text-[#f0e6d2]">
                              {mode.name}
                            </div>
                            <div className="text-[11px] text-[#e0bc78] mt-0.5">
                              {mode.subtitle}
                            </div>
                          </div>
                          <p className="text-[10px] text-[#a89b86] mt-1 line-clamp-2">
                            {mode.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Pre-Campaign Difficulty Selector (Per-Campaign, Locked on Start) */}
                <section
                  data-testid="campaign-difficulty-selector"
                  className="aoh3-menu-panel rounded-xl p-4 sm:p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base sm:text-lg font-bold text-[#f0e6d2]">
                        {t('title.step2Title')}
                      </h2>
                      <p className="text-[11px] text-[#b2a58f] mt-0.5">
                        {t('title.step2Desc')}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#c89d54]/20 border border-[#c89d54]/45 text-[10px] font-bold text-[#e0bc78] whitespace-nowrap shrink-0">
                      {activeDifficultyProfile.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CAMPAIGN_DIFFICULTY_ORDER.map((diffId) => {
                      const prof = getCampaignDifficultyProfile(diffId);
                      const isSel = campaignDifficulty === diffId;
                      return (
                        <button
                          key={diffId}
                          type="button"
                          aria-pressed={isSel}
                          data-testid={`campaign-difficulty-${diffId.toLowerCase()}`}
                          onClick={() => {
                            sound.playClick();
                            onSelectDifficulty?.(diffId);
                          }}
                          className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-center transition-all cursor-pointer ${
                            isSel
                              ? 'bg-[#c89d54] text-[#110f0d] border-[#f0d9a6] font-extrabold shadow-md'
                              : 'bg-[#15120f]/90 border-[#3a3228] text-[#cfc3ae] hover:border-[#7a5e2f] font-semibold'
                          }`}
                        >
                          <div className="text-xs leading-tight">{prof.label}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-lg bg-[#14110e] border border-[#3a3228] p-2.5 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#e0bc78]">
                      {activeDifficultyProfile.tagline}
                    </p>
                    <ul className="space-y-1 text-[11px] text-[#cfc3ae]">
                      {activeDifficultyProfile.effectsSummary.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-1.5 leading-snug">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#c89d54] mt-1.5 shrink-0" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Pre-Campaign AI Aggressiveness, Crisis & Map Color Theme Rules */}
                  <div className="pt-2 border-t border-[#2d261d] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-[#e0bc78]">
                          {t('settings.aiAggressivenessTitle')}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {AI_AGGRESSIVENESS_OPTIONS.map((opt) => {
                            const active = settings.aiAggressiveness === opt.value;
                            return (
                              <button key={opt.value} type="button" aria-pressed={active} onClick={() => { sound.playClick(); onUpdateSettings({ aiAggressiveness: opt.value }); }} className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${active ? 'bg-[#c89d54]/25 border-[#c89d54] text-[#f5ead4]' : 'bg-[#15120f] border-[#342d24] text-[#b9aa90] hover:border-[#7a5e2f]'}`}>
                                {t(`settings.ai.${opt.value}.label` as TranslationKey)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-[#e0bc78]">
                          {t('settings.crisisFrequencyTitle')}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CRISIS_FREQUENCY_OPTIONS.map((opt) => {
                            const active = settings.crisisFrequencyDays === opt.value;
                            return (
                              <button key={opt.value} type="button" aria-pressed={active} onClick={() => { sound.playClick(); onUpdateSettings({ crisisFrequencyDays: opt.value }); }} className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${active ? 'bg-[#c89d54]/25 border-[#c89d54] text-[#f5ead4]' : 'bg-[#15120f] border-[#342d24] text-[#b9aa90] hover:border-[#7a5e2f]'}`}>
                                {t(`settings.crisis.${opt.value}` as TranslationKey)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1" data-testid="pregame-map-color-theme-selector">
                      <div className="text-[11px] font-bold text-[#e0bc78]">Harita Renk Teması</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {MAP_COLOR_THEME_OPTIONS.map((opt) => {
                          const active = (settings.mapColorTheme || 'CLASSIC_AOH3') === opt.value;
                          return (
                            <button key={opt.value} type="button" data-testid={`map-color-theme-${opt.value.toLowerCase()}`} aria-pressed={active} onClick={() => { sound.playClick(); setActiveMapColorTheme(opt.value); onUpdateSettings({ mapColorTheme: opt.value }); }} className={`min-h-[34px] px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-colors cursor-pointer ${active ? 'bg-[#c89d54] border-[#f0d9a6] text-[#110f0d]' : 'bg-[#15120f] border-[#342d24] text-[#b9aa90] hover:border-[#7a5e2f]'}`}>
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Selected Nation Dossier Card */}
                {activeNation && activeTerritory && (
                  <section className="aoh3-menu-panel rounded-xl overflow-hidden flex-1 flex flex-col justify-between">
                    <div>
                      <div className="relative h-24 w-full border-b border-[#c89d54]/30">
                        <TerrainPanoramaSvg
                          terrain={activeTerritory.terrain || 'METROPOL'}
                          fortLevel={activeTerritory.buildings.fortress}
                          isCapital
                          className="w-full h-full"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#191612] via-[#191612]/45 to-transparent" />
                        <div className="absolute bottom-2 left-4 right-4 flex items-end justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <NationFlagCanvasBadge
                              nationId={activeNation.id}
                              flagCode={activeNation.flagCode}
                              color={activeNation.color}
                              width={46}
                              height={32}
                            />
                            <div className="min-w-0">
                              <h2 className="font-display text-lg sm:text-xl font-bold text-[#f0e6d2] truncate">
                                {activeNation.name}
                              </h2>
                              <div className="flex items-center gap-2 text-xs text-[#e0bc78] truncate">
                                <span>{activeIdeology?.name}</span>
                                <span aria-hidden="true">·</span>
                                <span>{activeStats.provinces} {t('common.provinces')}</span>
                                <span aria-hidden="true">·</span>
                                <span>{activeResource?.name}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 space-y-3">
                        <p className="text-xs text-[#cfc3ae] leading-relaxed">
                          {activeIdeology?.description}
                        </p>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-[#14110e] border border-[#3a3228] rounded-lg p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9e927d]">
                              <AoH3PaintedEmblem id="gold" size="2xs" />
                              <span>{t('title.startingTreasury')}</span>
                            </div>
                            <div className="font-mono-num tabular-nums text-base font-bold text-[#e0bc78] mt-0.5">
                              {difficultyPreview.treasury.toLocaleString(intlLocale)} {t('common.gold')}
                            </div>
                          </div>

                          <div className="bg-[#14110e] border border-[#3a3228] rounded-lg p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9e927d]">
                              <Shield className="w-3.5 h-3.5 text-[#c95858]" />
                              <span>{t('title.totalArmy')}</span>
                            </div>
                            <div className="font-mono-num tabular-nums text-base font-bold text-[#d47272] mt-0.5">
                              {activeStats.totalGarrison.toLocaleString(intlLocale)}{' '}
                              {t('common.soldiers')}
                            </div>
                          </div>

                          <div className="bg-[#14110e] border border-[#3a3228] rounded-lg p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9e927d]">
                              <Users className="w-3.5 h-3.5 text-[#59a373]" />
                              <span>{t('title.manpower')}</span>
                            </div>
                            <div className="font-mono-num tabular-nums text-base font-bold text-[#6eb887] mt-0.5">
                              {difficultyPreview.manpower.toLocaleString(intlLocale)}
                            </div>
                          </div>

                          <div className="bg-[#14110e] border border-[#3a3228] rounded-lg p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9e927d]">
                              <Award className="w-3.5 h-3.5 text-[#6fa3bd]" />
                              <span>{t('title.worldRankAndTech')}</span>
                            </div>
                            <div className="font-mono-num tabular-nums text-sm font-bold text-[#7ab3cf] mt-0.5 flex items-center gap-1.5">
                              <span>#{difficultyPreview.worldRank}</span>
                              <span className="text-[#5d5243]">·</span>
                              <span className="inline-flex items-center gap-1 text-[#e0bc78]">
                                <FlaskConical className="w-3 h-3" />
                                {difficultyPreview.techCount} {t('common.techShort')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 pt-0">
                      <button
                        type="button"
                        data-start="true"
                        onClick={() => {
                          sound.playClick();
                          onStartNewGame();
                        }}
                        className="aoh3-menu-btn-primary w-full h-12 rounded-lg font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>{t('title.startCampaignWithNation', { nation: activeNation.name })}</span>
                      </button>
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column: Nation Roster & Interactive World Map Selector */}
              <section className="md:col-span-7 landscape:col-span-7 order-1 md:order-2 landscape:order-2 aoh3-menu-panel rounded-xl p-3.5 sm:p-5 flex flex-col gap-3 max-h-[82vh] md:max-h-none landscape:max-h-none">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#f0e6d2]">
                      {t('title.step3Title')}
                    </h2>
                    <p className="text-xs text-[#b2a58f] mt-0.5">
                      {t('title.step3Desc')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 self-start">
                    {/* Map / List Switcher */}
                    <div
                      role="group"
                      aria-label="Ülke Seçici Görünümü"
                      className="flex items-center gap-1 p-1 bg-[#14110e] rounded-lg border border-[#c89d54]/45"
                    >
                      <button
                        type="button"
                        data-testid="new-game-view-map"
                        aria-pressed={selectorViewMode === 'MAP'}
                        onClick={() => {
                          sound.playClick();
                          setSelectorViewMode('MAP');
                        }}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          selectorViewMode === 'MAP'
                            ? 'bg-[#c89d54] text-[#110f0d] font-bold shadow'
                            : 'text-[#b2a58f] hover:text-[#f0e6d2]'
                        }`}
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        <span>Harita</span>
                      </button>
                      <button
                        type="button"
                        data-testid="new-game-view-list"
                        aria-pressed={selectorViewMode === 'LIST'}
                        onClick={() => {
                          sound.playClick();
                          setSelectorViewMode('LIST');
                        }}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          selectorViewMode === 'LIST'
                            ? 'bg-[#c89d54] text-[#110f0d] font-bold shadow'
                            : 'text-[#b2a58f] hover:text-[#f0e6d2]'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>Liste</span>
                      </button>
                    </div>

                    {selectorViewMode === 'LIST' && (
                      <div className="flex items-center gap-1 p-1 bg-[#14110e] rounded-lg border border-[#3a3228]">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setFilterTab('MAJOR');
                          }}
                          className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            filterTab === 'MAJOR'
                              ? 'bg-[#c89d54] text-[#110f0d] font-bold'
                              : 'text-[#b2a58f] hover:text-[#f0e6d2]'
                          }`}
                        >
                          {t('title.filterMajor')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setFilterTab('ALL');
                          }}
                          className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            filterTab === 'ALL'
                              ? 'bg-[#c89d54] text-[#110f0d] font-bold'
                              : 'text-[#b2a58f] hover:text-[#f0e6d2]'
                          }`}
                        >
                          {t('title.filterAll', { count: Object.keys(nations).length })}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#9e927d] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label={t('title.searchAria')}
                    placeholder={t('title.searchPlaceholder')}
                    className="w-full h-11 pl-10 pr-4 rounded-lg bg-[#14110e] border border-[#3a3228] text-sm text-[#f0e6d2] placeholder:text-[#7f7463] focus:outline-none focus:border-[#c89d54]"
                  />
                </div>

                {selectorViewMode === 'MAP' ? (
                  <ScenarioNationMapSelector
                    features={features}
                    nations={nations}
                    territories={territories}
                    selectedNationId={selectedNationId}
                    searchQuery={searchQuery}
                    matchedNationIds={searchMatchedNationIds}
                    nationStatsMap={nationStatsMap}
                    mapColorTheme={settings.mapColorTheme}
                    onSelectNation={onSelectNation}
                    onOpenFullMapPicker={() => setMenuView('MAP_PICKER')}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1 flex-1 min-h-0 max-h-[480px] lg:max-h-none content-start">
                    {nationList.map((nation) => {
                      const nStats = nationStatsMap[nation.id] || {
                        provinces: 1,
                        totalGarrison: 15000,
                        totalGdp: 70,
                      };
                      const isSelected = nation.id === selectedNationId;
                      const ideo = IDEOLOGIES[nation.ideology] || IDEOLOGIES.MONARCHY;
                      return (
                        <button
                          key={nation.id}
                          type="button"
                          onClick={() => {
                            sound.playSelectTerritory();
                            onSelectNation(nation.id);
                          }}
                          className={`flex items-center justify-between gap-3 p-3 rounded-lg border text-left transition-all min-h-[64px] cursor-pointer ${
                            isSelected
                              ? 'bg-[#c89d54]/18 border-[#e0bc78] text-[#f5ecd9] shadow-md'
                              : 'bg-[#15120f]/90 border-[#3a3228] text-[#cfc3ae] hover:border-[#7a5e2f]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <NationFlagCanvasBadge
                              nationId={nation.id}
                              flagCode={nation.flagCode}
                              color={nation.color}
                              width={38}
                              height={26}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#f0e6d2] truncate">
                                {nation.name}
                              </div>
                              <div className="text-[11px] text-[#a89b86] truncate">
                                {ideo.name} · {nStats.provinces} {t('common.provinces')}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono-num tabular-nums text-xs font-semibold text-[#e0bc78]">
                              {nStats.totalGdp} {t('common.gdp')}
                            </div>
                            <div className="font-mono-num tabular-nums text-[11px] text-[#6eb887]">
                              {formatTroopsShort(nStats.totalGarrison)} {t('common.soldiers')}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
            <RecommendedStarterNationsRow
              selectedMode={selectedMode}
              selectedNationId={selectedNationId}
              nations={nations}
              nationStatsMap={nationStatsMap}
              language={settings.language}
              onSelectNation={onSelectNation}
            />
          </main>
        </div>
      )}

      <Suspense fallback={null}>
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
      </Suspense>
    </div>
  );
};
