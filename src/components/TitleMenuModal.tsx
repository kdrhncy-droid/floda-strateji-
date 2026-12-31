import React, { Suspense, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Play,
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
import { NewGameScenarioSelectView } from './modals/NewGameScenarioSelectView';
import { NewGameMapSetupOverlay } from './modals/NewGameMapSetupOverlay';
import { ModManagerView } from './modals/ModManagerView';
import { VersionAndRoadmapModal } from './modals/VersionAndRoadmapModal';
import { FeedbackModal } from './modals/FeedbackModal';
import { SaveManagerModal } from './modals/SaveManagerModal';
import { StrategyTipsModal } from './modals/StrategyTipsModal';
import { MainMenuSettingsModal } from './modals/MainMenuSettingsModal';
import { ModernTitleMenuHome } from './modals/ModernTitleMenuHome';
import { CommunityScenarioEditorModal } from './modals/CommunityScenarioEditorModal';
import type { CommunityScenarioDefinition } from '../engine/customScenarioEditorEngine';
import {
  deleteCommunityScenario,
  loadSavedCommunityScenarios,
  saveCommunityScenario,
} from '../services/communityScenarioStorage';
import { MODERN_UI_PROFILE_ID, UI_MODS_ENABLED } from '../data/modProfiles';
import { useModProfiles } from '../hooks/useModProfiles';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const TimelapseArchiveModal = lazyWithRetry(() =>
  import('./modals/TimelapseArchiveModal').then((m) => ({
    default: m.TimelapseArchiveModal,
  }))
);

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
  const [showCommunityEditor, setShowCommunityEditor] = useState(false);
  const [editingCommunityScenario, setEditingCommunityScenario] =
    useState<CommunityScenarioDefinition | null>(null);
  const [communityScenarios, setCommunityScenarios] = useState<
    CommunityScenarioDefinition[]
  >(() => loadSavedCommunityScenarios());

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
      {/* STAGE 1: MAIN MENU (Unified Card-Tile Layout for both FLODA Original and Modern Mod) */}
      {menuView === 'HOME' && (
        <ModernTitleMenuHome
          visualStyle={isModernOverhaulActive ? 'modern' : 'original'}
          t={t} backdropBroken={backdropBroken} onBackdropError={() => setBackdropBroken(true)}
          menuLandscapeArt={menuLandscapeArt} menuPortraitArt={menuPortraitArt} warRoomArt={warRoomArt}
          hasSavedGame={hasSavedGame} mostRecentSaveMeta={mostRecentSaveMeta} activeNation={activeNation}
          activeScenarioName={activeScenarioDef.name} activeScenarioSubtitle={activeScenarioDef.subtitle}
          onLoadSavedGame={onLoadSavedGame} onOpenNewGame={() => setMenuView('SCENARIO_SELECT')}
          onOpenMultiplayer={onOpenMultiplayer} onOpenSaveManager={() => setShowSaveManager(true)}
          onOpenMapPicker={() => setMenuView('MAP_PICKER')} onOpenTimelapse={() => setShowTimelapseArchive(true)}
          onOpenSettings={() => setShowSettingsModal(true)} onOpenTips={() => setShowTipsModal(true)}
          onOpenMods={() => {
            if (UI_MODS_ENABLED) setMenuView('MODS');
          }} onOpenFeedback={() => setShowFeedbackModal(true)}
          onOpenVersionInfo={() => setShowVersionModal(true)}
        />
      )}

      {UI_MODS_ENABLED && menuView === 'MODS' && <ModManagerView onBack={() => setMenuView('HOME')} />}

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
            useGameStore.getState().clearCommunityScenario();
            onSelectMode(modeId);
            setMenuView('NEW_GAME_MAP');
          }}
          communityScenarios={communityScenarios}
          onOpenCommunityEditor={(existing) => {
            setEditingCommunityScenario(existing ?? null);
            setShowCommunityEditor(true);
          }}
          onPlayCommunityScenario={(scenario) => {
            useGameStore.getState().loadCommunityScenarioForSetup(scenario);
            setMenuView('NEW_GAME_MAP');
          }}
          onDeleteCommunityScenario={(scenarioId) => {
            setCommunityScenarios(deleteCommunityScenario(scenarioId));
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
        <Suspense fallback={null}>
          <TimelapseArchiveModal
            isOpen={showTimelapseArchive}
            onClose={() => setShowTimelapseArchive(false)}
            onPlayTimelapse={(tl, title) => {
              onPlayTimelapse?.(tl, title);
            }}
            onShowToast={onShowToast}
          />
        </Suspense>
      )}

      {showCommunityEditor && (
        <CommunityScenarioEditorModal
          isOpen={showCommunityEditor}
          initialScenario={editingCommunityScenario}
          onClose={() => setShowCommunityEditor(false)}
          onSaveOnly={(scenario) => {
            setCommunityScenarios(saveCommunityScenario(scenario));
            setShowCommunityEditor(false);
            onShowToast?.(`"${scenario.name}" kaydedildi.`);
          }}
          onSaveAndLaunch={(scenario) => {
            setCommunityScenarios(saveCommunityScenario(scenario));
            setShowCommunityEditor(false);
            useGameStore.getState().loadCommunityScenarioForSetup(scenario);
            setMenuView('NEW_GAME_MAP');
          }}
        />
      )}
    </div>
  );
};
