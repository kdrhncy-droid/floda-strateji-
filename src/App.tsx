/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from './store/useGameStore';
import {
  calculateNationEconomy,
  computeNationManpowerCap,
} from './engine/simulationEngine';
import {
  getMostRecentSaveRecord,
  initSaveStorage,
} from './engine/saveManager';
import { initTimelapseArchiveStorage } from './engine/timelapseArchive';
import { music } from './engine/musicEngine';
import { sound } from './utils/soundEngine';
import { TopHudBar } from './components/hud/TopHudBar';
import { computeWorldPowerRankings } from './engine/worldRankings';
import { countUnreadNewsEvents } from './engine/newsNotifications';
import { AoH3SelectionChips } from './components/hud/AoH3SelectionChips';
import { DiplomaticOfferBanner } from './components/hud/DiplomaticOfferBanner';
import { MapModePillBar } from './components/hud/MapModePillBar';
import { SelectedProvinceBar } from './components/hud/SelectedProvinceBar';
import { SelectedSeaArmyBar } from './components/hud/SelectedSeaArmyBar';
import { BottomNavBar } from './components/hud/BottomNavBar';
import { LiveWarHudBadges } from './components/hud/AoH3OutlinerWidget';
import { EnvoyHudOverlay } from './components/hud/EnvoyHudOverlay';
import { ProductionQueueHudWidget } from './components/hud/ProductionQueueHudWidget';
import { WarAnnouncementBanner } from './components/hud/WarAnnouncementBanner';
import { MehterhaneDock } from './components/hud/MehterhaneDock';
import { QuickOnboardingOverlay } from './components/hud/QuickOnboardingOverlay';
import { TitleMenuModal } from './components/TitleMenuModal';
import { WorldMapCanvas } from './components/WorldMapCanvas';
import { TimelapsePlayerOverlay } from './components/hud/TimelapsePlayerOverlay';
import { GameErrorBoundary } from './components/GameErrorBoundary';
import { WarMoveConfirmationModal } from './components/modals/WarMoveConfirmationModal';
import { EnemyPeaceDictateModal } from './components/modals/EnemyPeaceDictateModal';
import { ConstructionSelectionTarget } from './components/drawers/drawerTypes';
import {
  AssimilationManagementModal,
  PostPeaceAssimilationBanner,
} from './components/modals/PostPeaceAssimilationModal';
import { useTimelapsePlayback } from './hooks/useTimelapsePlayback';
import { useGameKeyboardShortcuts } from './hooks/useGameKeyboardShortcuts';
import { useSimulationLoop } from './hooks/useSimulationLoop';
import { useMapMacroController } from './hooks/useMapMacroController';
import { BottomDrawerTab, GameModeId } from './types/game';

const CommandDrawers = lazy(() =>
  import('./components/CommandDrawers').then((m) => ({ default: m.CommandDrawers }))
);
const CrisisAndNewsModal = lazy(() =>
  import('./components/CrisisAndNewsModal').then((m) => ({ default: m.CrisisAndNewsModal }))
);
const SystemAndSaveModal = lazy(() =>
  import('./components/SystemAndSaveModal').then((m) => ({ default: m.SystemAndSaveModal }))
);
const AoH3BattleOverviewModal = lazy(() =>
  import('./components/AoH3BattleOverviewModal').then((m) => ({
    default: m.AoH3BattleOverviewModal,
  }))
);
const UnifiedWarAndPeaceModal = lazy(() =>
  import('./components/modals/UnifiedWarAndPeaceModal').then((m) => ({
    default: m.UnifiedWarAndPeaceModal,
  }))
);
const CampaignOutcomeModal = lazy(() =>
  import('./components/modals/CampaignOutcomeModal').then((m) => ({
    default: m.CampaignOutcomeModal,
  }))
);
const NationDiplomacyModal = lazy(() =>
  import('./components/modals/NationDiplomacyModal').then((m) => ({
    default: m.NationDiplomacyModal,
  }))
);
const WarDeclarationModal = lazy(() =>
  import('./components/modals/WarDeclarationModal').then((m) => ({
    default: m.WarDeclarationModal,
  }))
);
const SuccessionModal = lazy(() =>
  import('./components/modals/SuccessionModal').then((m) => ({
    default: m.SuccessionModal,
  }))
);
const TimelapseArchiveModal = lazy(() =>
  import('./components/modals/TimelapseArchiveModal').then((m) => ({
    default: m.TimelapseArchiveModal,
  }))
);
import { WorldEventToastStack } from './components/hud/WorldEventToastStack';
import { FullTextTooltipOverlay } from './components/hud/FullTextTooltipOverlay';
import { LoadingSplashScreen } from './components/LoadingSplashScreen';

function GameAppInner() {
  // Stable action references read once without subscribing to state changes
  const actions = useMemo(() => useGameStore.getState(), []);

  // Scoped shallow state subscription (avoids re-rendering on non-UI store fields like timelapse snapshots)
  const {
    screenState,
    gameMode,
    campaignDifficulty,
    playerNationId,
    features,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    seaArmies,
    newsEvents,
    lastSeenNewsId,
    tick,
    hour,
    speed,
    mapMode,
    activeTab,
    selectedTerritoryId,
    selectedSeaArmyId,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    moveRatio,
    soundEnabled,
    settings,
    toastMessage,
    activeCrisis,
    activeSuccession,
    incomingDiplomaticOffer,
    postPeaceAssimilationPrompt,
    showAssimilationModal,
    activeBattleOverviewTerritoryId,
    activeWarModalId,
    pendingWarMove,
    pendingWarDeclarationTargetId,
    diplomaticEnvoys,
    activeWarAnnouncement,
    recentRecruitFeedback,
    showNewsDrawer,
    showSystemModal,
    campaignOutcome,
    pendingEnemyPeaceDictate,
    aiCommanderEnabled,
    aiCommanderStance,
  } = useGameStore(
    useShallow((s) => ({
      screenState: s.screenState,
      gameMode: s.gameMode,
      campaignDifficulty: s.campaignDifficulty,
      playerNationId: s.playerNationId,
      features: s.features,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      movements: s.movements,
      seaArmies: s.seaArmies,
      newsEvents: s.newsEvents,
      lastSeenNewsId: s.lastSeenNewsId,
      tick: s.tick,
      hour: s.hour,
      speed: s.speed,
      mapMode: s.mapMode,
      activeTab: s.activeTab,
      selectedTerritoryId: s.selectedTerritoryId,
      selectedSeaArmyId: s.selectedSeaArmyId,
      armyOrderSourceId: s.armyOrderSourceId,
      seaArmyOrderSourceId: s.seaArmyOrderSourceId,
      moveRatio: s.moveRatio,
      soundEnabled: s.soundEnabled,
      settings: s.settings,
      toastMessage: s.toastMessage,
      activeCrisis: s.activeCrisis,
      activeSuccession: s.activeSuccession,
      incomingDiplomaticOffer: s.incomingDiplomaticOffer,
      postPeaceAssimilationPrompt: s.postPeaceAssimilationPrompt,
      showAssimilationModal: s.showAssimilationModal,
      activeBattleOverviewTerritoryId: s.activeBattleOverviewTerritoryId,
      activeWarModalId: s.activeWarModalId,
      pendingWarMove: s.pendingWarMove,
      pendingWarDeclarationTargetId: s.pendingWarDeclarationTargetId,
      diplomaticEnvoys: s.diplomaticEnvoys,
      activeWarAnnouncement: s.activeWarAnnouncement,
      recentRecruitFeedback: s.recentRecruitFeedback,
      showNewsDrawer: s.showNewsDrawer,
      showSystemModal: s.showSystemModal,
      campaignOutcome: s.campaignOutcome,
      pendingEnemyPeaceDictate: s.pendingEnemyPeaceDictate,
      aiCommanderEnabled: s.aiCommanderEnabled,
      aiCommanderStance: s.aiCommanderStance,
    }))
  );

  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(
    music.isPlaying
  );
  const [idbReadyVersion, setIdbReadyVersion] = useState<number>(0);
  const [openRankingsSignal, setOpenRankingsSignal] = useState<number>(0);
  const [activeConstructionSelection, setActiveConstructionSelection] =
    useState<ConstructionSelectionTarget>(null);
  const [acknowledgedPlayerWarIds, setAcknowledgedPlayerWarIds] = useState<
    string[]
  >([]);
  const [acknowledgedOfferId, setAcknowledgedOfferId] = useState<string | null>(
    null
  );
  const [showBootSplash, setShowBootSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });
  // AoH3 top-bar `-` / `+` plaque -> imperative zoom command for the world map.
  const [zoomCommand, setZoomCommand] = useState<{
    factor: number;
    seq: number;
  } | null>(null);
  const handleMapZoom = useCallback(
    (factor: number) =>
      setZoomCommand((prev) => ({ factor, seq: (prev?.seq ?? 0) + 1 })),
    []
  );
  const handleZoomIn = useCallback(() => handleMapZoom(1.3), [handleMapZoom]);
  const handleZoomOut = useCallback(() => handleMapZoom(0.77), [handleMapZoom]);
  const [focusCapitalSignal, setFocusCapitalSignal] = useState<number>(0);
  const [focusCoordsSignal, setFocusCoordsSignal] = useState<{
    coords: [number, number];
    seq: number;
  } | null>(null);
  const [inspectedNationId, setInspectedNationId] = useState<string | null>(
    null
  );
  const inspectedNationIdRef = useRef<string | null>(null);
  inspectedNationIdRef.current = inspectedNationId;

  const {
    macroMode,
    setMacroMode,
    activateMacroMode,
    startBatchMarchFromDrawer,
    macroRecruitUnitMode,
    setMacroRecruitUnitMode,
    batchMarchSourceIds,
    setBatchMarchSourceIds,
    batchMarchTargetPicking,
    setBatchMarchTargetPicking,
    batchMarchRatio,
    setBatchMarchRatio,
    multiSelectedIds,
    toggleBatchCity,
    selectReadyBatchCities,
    selectBorderBatchCities,
    clearBatchCities,
    handleMapSelectTerritory,
  } = useMapMacroController();

  const handleSetActiveTab = useCallback(
    (tab: BottomDrawerTab) => {
      startTransition(() => {
        actions.setActiveTab(tab);
      });
    },
    [actions]
  );

  const handleSelectScenarioMode = useCallback(
    (mode: GameModeId) => {
      startTransition(() => {
        actions.selectScenarioMode(mode);
      });
    },
    [actions]
  );

  const handleOpenSystemModal = useCallback(
    () => actions.setShowSystemModal(true),
    [actions]
  );
  const handleOpenNewsDrawer = useCallback(
    () => actions.setShowNewsDrawer(true),
    [actions]
  );
  const handleFocusCapital = useCallback(
    () => setFocusCapitalSignal((v) => v + 1),
    []
  );
  const handleInspectNation = useCallback(
    (nId: string) => setInspectedNationId(nId),
    []
  );
  const handleOpenWorldRankings = useCallback(() => {
    setOpenRankingsSignal((v) => v + 1);
    startTransition(() => {
      actions.setActiveTab('MILITARY');
    });
  }, [actions]);
  const handleCancelArmyOrder = useCallback(() => {
    actions.setArmyOrderSourceId(null);
    actions.setSeaArmyOrderSourceId(null);
  }, [actions]);
  const handleDismissToast = useCallback(
    () => actions.showToast(null),
    [actions]
  );
  const handleNoop = useCallback(() => {}, []);

  const playerWars = useMemo(
    () =>
      wars.filter(
        (w) =>
          w.attackerId === playerNationId ||
          w.defenderId === playerNationId ||
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      ),
    [wars, playerNationId]
  );

  // Reset diplomacy unread acknowledgment when switching campaigns or returning to title menu
  useEffect(() => {
    if (screenState === 'TITLE_MENU' || tick === 0) {
      setAcknowledgedPlayerWarIds([]);
      setAcknowledgedOfferId(null);
    }
  }, [screenState, playerNationId, gameMode, tick]);

  // Clear unread Diplomacy badge when player opens the Diplomacy drawer
  useEffect(() => {
    if (activeTab === 'DIPLOMACY') {
      if (playerWars.length > 0) {
        setAcknowledgedPlayerWarIds((prev) => {
          const merged = new Set(prev);
          let changed = false;
          for (const w of playerWars) {
            if (!merged.has(w.id)) {
              merged.add(w.id);
              changed = true;
            }
          }
          return changed ? Array.from(merged) : prev;
        });
      }
      if (incomingDiplomaticOffer?.id) {
        setAcknowledgedOfferId(incomingDiplomaticOffer.id);
      }
    }
  }, [activeTab, playerWars, incomingDiplomaticOffer]);

  // Clear open-map construction cursor when leaving Construction drawer
  useEffect(() => {
    if (activeTab !== 'CONSTRUCTION') {
      setActiveConstructionSelection(null);
    }
  }, [activeTab]);

  const diplomacyUnreadCount = useMemo(() => {
    const ackSet = new Set(acknowledgedPlayerWarIds);
    const unseenWars = playerWars.filter((w) => !ackSet.has(w.id)).length;
    const unseenOffer =
      incomingDiplomaticOffer &&
      incomingDiplomaticOffer.id !== acknowledgedOfferId
        ? 1
        : 0;
    return unseenWars + unseenOffer;
  }, [
    playerWars,
    acknowledgedPlayerWarIds,
    incomingDiplomaticOffer,
    acknowledgedOfferId,
  ]);

  const {
    activeTimelapsePlayback,
    isTimelapseActive,
    timelapsePlaying,
    timelapseSpeed,
    showTimelapseArchiveModal,
    setShowTimelapseArchiveModal,
    setTimelapseSpeed,
    startTimelapsePlayback,
    toggleTimelapsePlay,
    restartTimelapsePlayback,
    seekTimelapseFrame,
    closeTimelapsePlayback,
    timelapseBaselineBundle,
    projectedTimelapseState,
  } = useTimelapsePlayback({
    screenState,
    gameMode,
    speed,
    features,
    nations,
    territories,
    setSpeed: actions.setSpeed,
    showToast: actions.showToast,
    clearInspectedNation: () => setInspectedNationId(null),
  });

  const unreadNewsCount = useMemo(
    () => countUnreadNewsEvents(newsEvents, lastSeenNewsId),
    [newsEvents, lastSeenNewsId]
  );

  // Warm up IndexedDB (idb-keyval) save payloads & timelapse archives once on boot
  useEffect(() => {
    Promise.all([initSaveStorage(), initTimelapseArchiveStorage()]).then(() => {
      setIdbReadyVersion((v) => v + 1);
    });
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      useGameStore.getState().startNewGame();
    }
  }, []);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    if (screenState === 'TITLE_MENU') {
      document.body.dataset.state = 'title';
    } else if (speed === 0) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [screenState, speed]);

  useEffect(() => {
    return music.subscribe(() => {
      setIsMusicPlaying(music.isPlaying);
    });
  }, []);

  // Ensure NationDiplomacyModal yields cleanly when WarDeclarationModal opens
  useEffect(() => {
    if (pendingWarDeclarationTargetId) {
      setInspectedNationId(null);
    }
  }, [pendingWarDeclarationTargetId]);

  // Auto-dismiss floating toast banner in ~3.4s (AoH3 brisk notification style)
  useEffect(() => {
    if (!toastMessage) return;
    const durationMs = Math.min(5_200, Math.max(3_200, toastMessage.length * 36));
    const t = setTimeout(() => actions.showToast(null), durationMs);
    return () => clearTimeout(t);
  }, [toastMessage, actions]);

  // Automatic Save to IndexedDB at user-configured interval (only once when day tick changes)
  useEffect(() => {
    if (
      screenState === 'PLAYING' &&
      settings.autoSaveIntervalDays > 0 &&
      tick > 0 &&
      tick % settings.autoSaveIntervalDays === 0
    ) {
      actions.saveToSlot('AUTOSAVE');
    }
  }, [screenState, tick, settings.autoSaveIntervalDays, actions]);

  useEffect(() => {
    sound.setVolumes(settings.masterVolume, settings.sfxVolume);
    music.setVolumes(settings.masterVolume, settings.musicVolume);
  }, [settings.masterVolume, settings.musicVolume, settings.sfxVolume]);

  useEffect(() => {
    const dynamicEnabled = settings.dynamicWarMusic ?? true;
    music.setDynamicMoodEnabled(dynamicEnabled);
    const playerInWar = wars.some(
      (w) =>
        w.attackers.includes(playerNationId) ||
        w.defenders.includes(playerNationId)
    );
    music.syncCampaignMood({
      isAtWar: playerInWar,
      gameMode,
      screenState,
    });
  }, [screenState, gameMode, wars, playerNationId, settings.dynamicWarMusic]);

  useGameKeyboardShortcuts({
    screenState,
    showSystemModal,
    activeCrisis,
    activeSuccession,
    pendingWarMove,
    pendingWarDeclarationTargetId,
    pendingEnemyPeaceDictate,
    incomingDiplomaticOffer,
    showAssimilationModal,
    campaignOutcome,
    activeWarModalId,
    inspectedNationId,
    inspectedNationIdRef,
    showNewsDrawer,
    activeBattleOverviewTerritoryId,
    macroMode,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    activeTab,
    selectedTerritoryId,
    selectedSeaArmyId,
    setMacroMode,
    setBatchMarchTargetPicking,
    setFocusCapitalSignal,
    setInspectedNationId,
    togglePause: actions.togglePause,
    setSpeed: actions.setSpeed,
    setMapMode: actions.setMapMode,
    setArmyOrderSourceId: actions.setArmyOrderSourceId,
    setSeaArmyOrderSourceId: actions.setSeaArmyOrderSourceId,
    setActiveTab: handleSetActiveTab,
    selectTerritoryOnMap: actions.selectTerritoryOnMap,
    setSelectedSeaArmyId: actions.setSelectedSeaArmyId,
  });

  useSimulationLoop({
    screenState,
    speed,
    isPausedByModal: Boolean(
      activeCrisis ||
        activeSuccession ||
        pendingWarMove ||
        pendingEnemyPeaceDictate
    ),
  });



  const mostRecentSaveMeta = useMemo(() => {
    return getMostRecentSaveRecord()?.metadata ?? null;
  }, [screenState, showSystemModal, idbReadyVersion, showBootSplash]);
  const hasSavedGame = Boolean(mostRecentSaveMeta);

  const playerNation = nations[playerNationId] || Object.values(nations)[0];

  const playerEconomy = useMemo(
    () =>
      calculateNationEconomy(
        playerNation,
        territories,
        nations,
        relations,
        movements,
        wars,
        gameMode,
        seaArmies,
        { tick, campaignDifficulty, isPlayer: true }
      ),
    [
      playerNation,
      territories,
      nations,
      relations,
      movements,
      wars,
      gameMode,
      seaArmies,
      tick,
      campaignDifficulty,
    ]
  );

  const playerManpowerCap = useMemo(
    () => computeNationManpowerCap(playerNation, territories),
    [playerNation, territories]
  );

  // Daily-throttled world power rank (avoids sorting all nations on hourly movement ticks)
  const playerWorldRank = useMemo(() => {
    const s = useGameStore.getState();
    const list = computeWorldPowerRankings(
      s.nations,
      s.territories,
      s.movements,
      gameMode,
      'SCORE'
    );
    const idx = list.findIndex((r) => r.nation.id === playerNation.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [tick, gameMode, playerNation.id, wars.length, screenState]);

  const selectedTerritory = selectedTerritoryId
    ? territories[selectedTerritoryId] || null
    : null;

  const selectedSeaArmy = useMemo(
    () =>
      selectedSeaArmyId
        ? seaArmies.find((s) => s.id === selectedSeaArmyId) || null
        : null,
    [seaArmies, selectedSeaArmyId]
  );

  const handleQuickBuildTerritory = useMemo(() => {
    if (activeTab !== 'CONSTRUCTION' || !activeConstructionSelection) {
      return null;
    }
    return (terrId: string) => {
      const s = useGameStore.getState();
      const terr = s.territories[terrId];
      if (!terr || terr.ownerId !== s.playerNationId) {
        s.showToast(
          'İnşaat yalnızca kendi kontrolünüzdeki eyaletlerde yapılabilir.'
        );
        return true;
      }
      if (activeConstructionSelection.kind === 'BUILDING') {
        s.upgradeBuilding(terrId, activeConstructionSelection.building);
        return true;
      }
      if (activeConstructionSelection.kind === 'SPECIALTY') {
        s.investSpecialtyProduction(
          [terrId],
          activeConstructionSelection.specialtyId
        );
        return true;
      }
      return false;
    };
  }, [activeTab, activeConstructionSelection]);

  const minimapTopSlot = useMemo(
    () =>
      screenState !== 'TITLE_MENU' ? (
        <WorldEventToastStack
          newsEvents={newsEvents}
          toastMessage={toastMessage}
          isDrawerOpen={activeTab !== 'NONE'}
          onDismissToast={handleDismissToast}
          onOpenNewsFeed={handleOpenNewsDrawer}
        />
      ) : null,
    [
      screenState,
      newsEvents,
      toastMessage,
      activeTab,
      handleDismissToast,
      handleOpenNewsDrawer,
    ]
  );

  return (
    <div
      data-ui-scale={settings.uiScale || 'STANDARD'}
      className={`relative w-screen h-[100dvh] overflow-hidden bg-[#060B16] select-none flex flex-col${
        activeTab !== 'NONE' ? ' hud-app-drawer-open' : ''
      }`}
    >
      {showBootSplash && (
        <LoadingSplashScreen
          features={features}
          nations={nations}
          onComplete={() => {
            setIdbReadyVersion((v) => v + 1);
            setShowBootSplash(false);
          }}
        />
      )}

      {!showBootSplash && !isTimelapseActive && screenState === 'TITLE_MENU' && (
        <TitleMenuModal
          nations={nations}
          territories={territories}
          selectedMode={gameMode}
          selectedNationId={playerNationId}
          campaignDifficulty={campaignDifficulty}
          hasSavedGame={hasSavedGame}
          mostRecentSaveMeta={mostRecentSaveMeta}
          settings={settings}
          onUpdateSettings={actions.updateSettings}
          onSelectMode={handleSelectScenarioMode}
          onSelectNation={actions.selectPlayerNation}
          onSelectDifficulty={actions.setCampaignDifficulty}
          onStartNewGame={actions.startNewGame}
          onLoadSavedGame={actions.loadMostRecentSave}
          onLoadSaveRecord={actions.loadRecord}
          onPlayTimelapse={startTimelapsePlayback}
          onShowToast={actions.showToast}
        />
      )}

      <Suspense fallback={null}>
        {!isTimelapseActive &&
          screenState === 'VICTORY_SUMMARY' &&
          campaignOutcome &&
          playerNation && (
            <CampaignOutcomeModal
              outcome={campaignOutcome}
              playerNation={playerNation}
              territories={territories}
              tick={tick}
              gameMode={gameMode}
              onContinueAfterVictory={actions.continueAfterVictory}
              onRestartCampaign={actions.startNewGame}
              onWatchTimelapse={() =>
                startTimelapsePlayback(actions.getLiveTimelapseSnapshot())
              }
              onReturnToTitleMenu={() => {
                actions.setSpeed(0);
                setInspectedNationId(null);
                setShowTimelapseArchiveModal(false);
                actions.setScreenState('TITLE_MENU');
              }}
            />
          )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && (activeCrisis || showNewsDrawer) && (
          <CrisisAndNewsModal
            activeCrisis={activeCrisis}
            onResolveCrisis={actions.resolveCrisis}
            showNewsDrawer={showNewsDrawer}
            onCloseNewsDrawer={() => actions.setShowNewsDrawer(false)}
            newsEvents={newsEvents}
            gameMode={gameMode}
          />
        )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && activeSuccession && (
          <SuccessionModal
            activeSuccession={activeSuccession}
            playerNation={playerNation}
            playerTreasury={playerNation?.treasury ?? 0}
            gameMode={gameMode}
            onResolveChoice={actions.resolveSuccessionChoice}
          />
        )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && showSystemModal && (
          <SystemAndSaveModal
            isOpen={showSystemModal}
            onClose={() => actions.setShowSystemModal(false)}
            settings={settings}
            onUpdateSettings={actions.updateSettings}
            campaignDifficulty={campaignDifficulty}
            soundEnabled={soundEnabled}
            onToggleSound={actions.toggleSound}
            onReturnToTitleMenu={() => {
              actions.setSpeed(0);
              setInspectedNationId(null);
              setShowTimelapseArchiveModal(false);
              actions.setScreenState('TITLE_MENU');
            }}
            onSaveToSlot={actions.saveToSlot}
            onLoadRecord={actions.loadRecord}
            onWatchCurrentTimelapse={() =>
              startTimelapsePlayback(actions.getLiveTimelapseSnapshot())
            }
            onOpenTimelapseArchive={() => setShowTimelapseArchiveModal(true)}
            onPlayTimelapse={startTimelapsePlayback}
            onShowToast={actions.showToast}
          />
        )}

        {!showBootSplash && !isTimelapseActive && showTimelapseArchiveModal && (
          <TimelapseArchiveModal
            isOpen={showTimelapseArchiveModal}
            onClose={() => setShowTimelapseArchiveModal(false)}
            onPlayTimelapse={startTimelapsePlayback}
            currentCampaignTimelapse={actions.getLiveTimelapseSnapshot()}
            currentCampaignHasLiveSession={screenState !== 'TITLE_MENU'}
            onShowToast={actions.showToast}
          />
        )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && inspectedNationId && (
          <NationDiplomacyModal
            isOpen={Boolean(inspectedNationId)}
            inspectedNationId={inspectedNationId}
            playerNationId={playerNationId}
            nations={nations}
            territories={territories}
            relations={relations}
            wars={wars}
            movements={movements}
            tick={tick}
            gameMode={gameMode}
            campaignDifficulty={campaignDifficulty}
            aiCommanderEnabled={aiCommanderEnabled}
            aiCommanderStance={aiCommanderStance}
            isPlayerAtWar={playerWars.length > 0}
            onToggleAiCommander={actions.toggleAiCommander}
            onSetAiCommanderStance={actions.setAiCommanderStance}
            onClose={() => setInspectedNationId(null)}
            onSelectInspectedNation={handleInspectNation}
            onSelectTerritory={actions.selectTerritory}
            onSetActiveTab={handleSetActiveTab}
            onDiplomaticAction={actions.diplomaticAction}
            onPeaceDeal={actions.peaceDeal}
            onOpenWarModal={actions.setActiveWarModalId}
            seaArmies={seaArmies}
          />
        )}

        {!showBootSplash &&
          !isTimelapseActive &&
          screenState !== 'TITLE_MENU' &&
          activeWarModalId &&
          wars.some((w) => w.id === activeWarModalId) && (
            <UnifiedWarAndPeaceModal
              key={activeWarModalId}
              war={wars.find((w) => w.id === activeWarModalId)!}
              playerWars={playerWars}
              playerNationId={playerNationId}
              nations={nations}
              territories={territories}
              relations={relations}
              movements={movements}
              battles={battles}
              seaArmies={seaArmies}
              tick={tick}
              onSelectWar={actions.setActiveWarModalId}
              onClose={() => actions.setActiveWarModalId(null)}
              onCallAllyToWar={actions.callAllyToWar}
              onResolvePeaceConference={actions.resolvePeaceConference}
            />
          )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && pendingWarDeclarationTargetId && (
          <WarDeclarationModal
            targetNationId={pendingWarDeclarationTargetId}
            playerNationId={playerNationId}
            nations={nations}
            territories={territories}
            relations={relations}
            wars={wars}
            tick={tick}
            onClose={() => actions.openWarDeclarationModal(null)}
            onConfirmWar={actions.confirmWarDeclaration}
            onQuickAction={actions.diplomaticAction}
          />
        )}
      </Suspense>

      {!showBootSplash && !isTimelapseActive && screenState === 'PLAYING' && (
        <WarAnnouncementBanner
          announcement={activeWarAnnouncement}
          playerNationId={playerNationId}
          nations={nations}
          onDismiss={actions.dismissWarAnnouncement}
        />
      )}

      {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && (
        <WarMoveConfirmationModal
          pendingWarMove={pendingWarMove}
          nations={nations}
          territories={territories}
          seaArmies={seaArmies}
          hidden={isTimelapseActive}
          onConfirmWarMove={actions.confirmPendingWarMove}
          onRequestMilitaryAccess={actions.diplomaticAction}
          onDismiss={() => actions.setPendingWarMove(null)}
        />
      )}

      {!showBootSplash &&
        !isTimelapseActive &&
        screenState !== 'TITLE_MENU' &&
        pendingEnemyPeaceDictate && (
          <EnemyPeaceDictateModal
            offer={pendingEnemyPeaceDictate}
            nations={nations}
            territories={territories}
            gameMode={gameMode}
            tick={tick}
            onAccept={actions.acceptEnemyPeaceDictate}
          />
        )}

      {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && (
        <TopHudBar
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          playerManpowerCap={playerManpowerCap}
          recentRecruitFeedback={recentRecruitFeedback}
          activeTab={activeTab}
          tick={tick}
          hour={hour}
          speed={speed}
          gameMode={gameMode}
          newsCount={unreadNewsCount}
          isMusicPlaying={isMusicPlaying}
          onSetActiveTab={handleSetActiveTab}
          onSetSpeed={actions.setSpeed}
          onTogglePause={actions.togglePause}
          onOpenSystemModal={handleOpenSystemModal}
          onOpenNewsDrawer={handleOpenNewsDrawer}
          onFocusCapital={handleFocusCapital}
          onInspectNation={handleInspectNation}
          playerWorldRank={playerWorldRank}
          onOpenWorldRankings={handleOpenWorldRankings}
          showZoomControls={settings.showZoomControls}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
        />
      )}

      <div className="relative flex-1 w-full overflow-hidden">
        {!showBootSplash &&
          (isTimelapseActive && projectedTimelapseState && timelapseBaselineBundle && activeTimelapsePlayback ? (
            <WorldMapCanvas
              features={timelapseBaselineBundle.features}
              territories={projectedTimelapseState.territories}
              nations={projectedTimelapseState.nations}
              relations={{}}
              wars={[]}
              battles={[]}
              movements={[]}
              seaArmies={[]}
              playerNationId={activeTimelapsePlayback.timelapse.playerNationId}
              selectedTerritoryId={null}
              selectedSeaArmyId={null}
              armyOrderSourceId={null}
              seaArmyOrderSourceId={null}
              mapMode="POLITICAL"
              mapLabelDensity={settings.mapLabelDensity}
              zoomCommand={zoomCommand}
              fogOfWarEnabled={false}
              graphicsQuality={settings.graphicsQuality}
              smoothArmyAnimations={false}
              borderThickness={settings.borderThickness}
              mapLabelScale={settings.mapLabelScale}
              speed={0}
              tick={projectedTimelapseState.frame.tick}
              gameMode={activeTimelapsePlayback.timelapse.gameMode}
              focusCapitalSignal={focusCapitalSignal}
              focusCoordsSignal={focusCoordsSignal}
              showMinimap={false}
              timelapseMode={true}
              onSelectTerritory={handleNoop}
              onExecuteArmyMove={handleNoop}
              onCancelArmyOrder={handleNoop}
            />
          ) : (
            <WorldMapCanvas
              features={features}
              territories={territories}
              nations={nations}
              relations={relations}
              wars={wars}
              battles={battles}
              movements={movements}
              seaArmies={seaArmies}
              playerNationId={playerNationId}
              selectedTerritoryId={selectedTerritoryId}
              selectedSeaArmyId={selectedSeaArmyId}
              multiSelectedTerritoryIds={multiSelectedIds}
              armyOrderSourceId={armyOrderSourceId}
              seaArmyOrderSourceId={seaArmyOrderSourceId}
              mapMode={mapMode}
              mapLabelDensity={settings.mapLabelDensity}
              zoomCommand={zoomCommand}
              fogOfWarEnabled={settings.fogOfWarEnabled}
              graphicsQuality={settings.graphicsQuality}
              smoothArmyAnimations={settings.smoothArmyAnimations}
              borderThickness={settings.borderThickness}
              mapLabelScale={settings.mapLabelScale}
              speed={speed}
              tick={tick}
              gameMode={gameMode}
              focusCapitalSignal={focusCapitalSignal}
              focusCoordsSignal={focusCoordsSignal}
              onSetMapMode={actions.setMapMode}
              showMinimap={screenState !== 'TITLE_MENU'}
              hasBottomSelection={Boolean(
                (selectedTerritory || selectedSeaArmy) &&
                  activeTab === 'NONE' &&
                  macroMode === 'NONE'
              )}
              minimapTopSlot={minimapTopSlot}
              onQuickBuildTerritory={handleQuickBuildTerritory}
              onSelectTerritory={handleMapSelectTerritory}
              onSelectSeaArmy={actions.setSelectedSeaArmyId}
              onExecuteArmyMove={actions.executeArmyMove}
              onEmbarkToSea={actions.executeEmbarkToSea}
              onDisembarkFromSea={actions.executeDisembarkFromSea}
              onCancelArmyOrder={handleCancelArmyOrder}
            />
          ))}

        {isTimelapseActive && projectedTimelapseState && activeTimelapsePlayback && (
          <TimelapsePlayerOverlay
            timelapse={activeTimelapsePlayback.timelapse}
            title={activeTimelapsePlayback.title}
            frameIndex={projectedTimelapseState.frameIndex}
            currentFrame={projectedTimelapseState.frame}
            latestMilestone={projectedTimelapseState.latestMilestone}
            activeMilestones={projectedTimelapseState.activeMilestones}
            isPlaying={timelapsePlaying}
            playbackSpeed={timelapseSpeed}
            exitLabel={
              activeTimelapsePlayback.source === 'TITLE_MENU'
                ? 'Ana Menüye Dön'
                : 'Oyuna Dön'
            }
            onTogglePlay={toggleTimelapsePlay}
            onRestart={restartTimelapsePlayback}
            onSetSpeed={setTimelapseSpeed}
            onSeekFrame={seekTimelapseFrame}
            onClose={closeTimelapsePlayback}
          />
        )}

        {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && (
          <>
            <EnvoyHudOverlay
              envoys={diplomaticEnvoys}
              playerNationId={playerNationId}
              nations={nations}
              relations={relations}
              hasActiveToast={false}
              hidden={Boolean(
                screenState !== 'PLAYING' ||
                  activeTab !== 'NONE' ||
                  activeCrisis ||
                  activeSuccession ||
                  showSystemModal ||
                  activeWarModalId ||
                  inspectedNationId ||
                  pendingWarMove ||
                  pendingWarDeclarationTargetId
              )}
              onCancelEnvoy={actions.cancelDiplomaticEnvoy}
              onInspectNation={handleInspectNation}
            />

            <DiplomaticOfferBanner
              offer={incomingDiplomaticOffer}
              nations={nations}
              territories={territories}
              tick={tick}
              hidden={Boolean(
                screenState !== 'PLAYING' ||
                  activeTab !== 'NONE' ||
                  activeCrisis ||
                  activeSuccession ||
                  showSystemModal ||
                  showAssimilationModal ||
                  activeWarModalId ||
                  inspectedNationId ||
                  pendingWarMove ||
                  pendingWarDeclarationTargetId
              )}
              onRespond={actions.respondToDiplomaticOffer}
            />

            <PostPeaceAssimilationBanner
              prompt={postPeaceAssimilationPrompt}
              territories={territories}
              playerNation={nations[playerNationId]}
              hidden={Boolean(
                screenState !== 'PLAYING' ||
                  showAssimilationModal ||
                  activeCrisis ||
                  activeSuccession ||
                  showSystemModal ||
                  activeWarModalId ||
                  pendingWarMove ||
                  pendingWarDeclarationTargetId
              )}
              onOpenAssimilationScreen={actions.openPostPeaceAssimilationScreen}
              onBatchAssimilateNow={actions.batchAssimilate}
              onDismiss={actions.dismissPostPeaceAssimilationPrompt}
            />

            <AssimilationManagementModal
              open={showAssimilationModal && screenState === 'PLAYING'}
              playerNation={nations[playerNationId]}
              territories={territories}
              highlightedTerritoryIds={postPeaceAssimilationPrompt?.territoryIds}
              onClose={() => actions.setShowAssimilationModal(false)}
              onAssimilateTerritory={actions.assimilateTerritory}
              onBatchAssimilate={actions.batchAssimilate}
              onSelectTerritory={actions.selectTerritory}
            />

            <MapModePillBar
          mapMode={mapMode}
          macroMode={macroMode}
          macroRecruitUnitMode={macroRecruitUnitMode}
          toastMessage={toastMessage}
          batchMarchSourceIds={batchMarchSourceIds}
          batchMarchTargetPicking={batchMarchTargetPicking}
          batchMarchRatio={batchMarchRatio}
          territories={territories}
          hasBottomCard={Boolean(
            (selectedTerritory || selectedSeaArmy) &&
              activeTab === 'NONE' &&
              macroMode === 'NONE'
          )}
          hideWhenDrawerOpen={activeTab !== 'NONE'}
          selectionChipsSlot={
            screenState === 'PLAYING' && multiSelectedIds && multiSelectedIds.length > 0 ? (
              <AoH3SelectionChips
                territoryIds={multiSelectedIds}
                territories={territories}
                nations={nations}
                playerNationId={playerNationId}
                label="SEVK"
                onRemove={toggleBatchCity}
                onClear={() => setBatchMarchSourceIds([])}
              />
            ) : null
          }
          belowTraySlot={
            screenState === 'PLAYING' ? (
              <div className="flex flex-col items-start gap-1.5 pointer-events-none max-w-full">
                <LiveWarHudBadges
                  playerNationId={playerNationId}
                  nations={nations}
                  territories={territories}
                  wars={wars}
                  onSetActiveTab={handleSetActiveTab}
                  onOpenWarModal={actions.setActiveWarModalId}
                />
              </div>
            ) : null
          }
          onSetMapMode={actions.setMapMode}
          onSetMacroMode={activateMacroMode}
          onSetMacroRecruitUnitMode={setMacroRecruitUnitMode}
          onBatchRecruitUnits={actions.batchRecruitUnits}
          onToggleBatchCity={toggleBatchCity}
          onSelectReadyBatchCities={selectReadyBatchCities}
          onSelectBorderBatchCities={selectBorderBatchCities}
          onClearBatchCities={clearBatchCities}
          onSetBatchTargetPicking={setBatchMarchTargetPicking}
          onSetBatchMarchRatio={setBatchMarchRatio}
          onDismissToast={handleDismissToast}
        />

        {screenState === 'PLAYING' &&
          (activeTab === 'CONSTRUCTION' || activeTab === 'MILITARY') && (
            <div className="absolute top-2 right-2 lg:left-[calc(84px+min(396px,42vw)+12px)] lg:right-auto z-[19] pointer-events-none">
              <ProductionQueueHudWidget
                playerNationId={playerNationId}
                territories={territories}
                gameMode={gameMode}
                modernizedTier={playerNation?.modernizedArmyTier ?? 0}
                onSelectTerritory={actions.selectTerritoryOnMap}
              />
            </div>
          )}

        {selectedTerritory && activeTab === 'NONE' && macroMode === 'NONE' && (
          <SelectedProvinceBar
            territory={selectedTerritory}
            playerNationId={playerNationId}
            nations={nations}
            territories={territories}
            relations={relations}
            wars={wars}
            battles={battles}
            tick={tick}
            gameMode={gameMode}
            fogOfWarEnabled={settings.fogOfWarEnabled}
            armyOrderSourceId={armyOrderSourceId}
            moveRatio={moveRatio}
            onSetMoveRatio={actions.setMoveRatio}
            onStartArmyOrder={actions.setArmyOrderSourceId}
            onQuickRecruitInfantry={(tId) =>
              actions.recruitUnit(tId, 'infantry', 1000, 280)
            }
            onRecruitUnit={actions.recruitUnit}
            onBatchRecruitUnits={actions.batchRecruitUnits}
            onAssimilateTerritory={actions.assimilateTerritory}
            onMergeArmies={actions.mergeNeighborArmies}
            onDisbandArmy={actions.disbandArmy}
            onLaunchNuclearStrike={actions.launchNuclearStrike}
            onSelectTerritory={actions.selectTerritory}
            onOpenFullDrawer={() => handleSetActiveTab('TERRITORY')}
            onInspectNation={handleInspectNation}
            onOpenBattleOverview={() =>
              actions.setActiveBattleOverviewTerritoryId(selectedTerritory.id)
            }
            onClear={() => actions.selectTerritoryOnMap(null)}
          />
        )}

        {!selectedTerritory &&
          selectedSeaArmy &&
          activeTab === 'NONE' &&
          macroMode === 'NONE' && (
            <SelectedSeaArmyBar
              seaArmy={selectedSeaArmy}
              playerNationId={playerNationId}
              nations={nations}
              gameMode={gameMode}
              seaArmyOrderSourceId={seaArmyOrderSourceId}
              moveRatio={moveRatio}
              onSetMoveRatio={actions.setMoveRatio}
              onStartSeaArmyOrder={actions.setSeaArmyOrderSourceId}
              onDisbandSeaArmy={actions.disbandSeaArmy}
              onClear={() => actions.setSelectedSeaArmyId(null)}
            />
          )}

        <Suspense fallback={null}>
          {activeBattleOverviewTerritoryId &&
            territories[activeBattleOverviewTerritoryId] && (
              <AoH3BattleOverviewModal
                battle={battles.find(
                  (b) => b.territoryId === activeBattleOverviewTerritoryId
                )}
                siege={territories[activeBattleOverviewTerritoryId]?.siege}
                territory={territories[activeBattleOverviewTerritoryId]}
                playerNationId={playerNationId}
                nations={nations}
                tick={tick}
                gameMode={gameMode}
                onClose={() => actions.setActiveBattleOverviewTerritoryId(null)}
                onApplyTacticalOrder={(tactic) =>
                  actions.applyTacticalOrder(activeBattleOverviewTerritoryId, tactic)
                }
              />
            )}

          {activeTab !== 'NONE' && (
            <CommandDrawers
              activeTab={activeTab}
              onClose={() => handleSetActiveTab('NONE')}
              openRankingsSignal={openRankingsSignal}
              playerNation={playerNation}
              playerEconomy={playerEconomy}
              playerWorldRank={playerWorldRank}
              selectedTerritory={selectedTerritory}
              territories={territories}
              nations={nations}
              relations={relations}
              wars={wars}
              battles={battles}
              movements={movements}
              seaArmies={seaArmies}
              selectedSeaArmyId={selectedSeaArmyId}
              aiCommanderEnabled={aiCommanderEnabled}
              aiCommanderStance={aiCommanderStance}
              moveRatio={moveRatio}
              onSetMoveRatio={actions.setMoveRatio}
              onStartArmyOrderMode={actions.setArmyOrderSourceId}
              onSelectSeaArmy={(id) => {
                actions.setSelectedSeaArmyId(id);
                const fleet = seaArmies.find((s) => s.id === id);
                if (fleet) {
                  setFocusCoordsSignal((prev) => ({
                    coords: fleet.coords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
              onStartSeaArmyOrder={(id) => {
                actions.setSelectedSeaArmyId(id);
                actions.setSeaArmyOrderSourceId(id);
                const fleet = seaArmies.find((s) => s.id === id);
                if (fleet) {
                  setFocusCoordsSignal((prev) => ({
                    coords: fleet.coords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
              onStartBatchMarch={startBatchMarchFromDrawer}
              onToggleAiCommander={actions.toggleAiCommander}
              onSetAiCommanderStance={actions.setAiCommanderStance}
              onExecuteArmyMove={actions.executeArmyMove}
              onRecruitUnit={actions.recruitUnit}
              onBatchRecruitUnits={actions.batchRecruitUnits}
              onHireMercenary={actions.hireMercenary}
              onRecruitOrAssignGeneral={actions.recruitOrAssignGeneral}
              onUpgradeBuilding={actions.upgradeBuilding}
              onInvestSpecialtyProduction={actions.investSpecialtyProduction}
              activeConstructionSelection={activeConstructionSelection}
              onChangeConstructionSelection={setActiveConstructionSelection}
              onAssimilateTerritory={actions.assimilateTerritory}
              onBatchAssimilate={actions.batchAssimilate}
              onBatchStabilityFestival={actions.batchStabilityFestival}
              onBatchUpgradeBuilding={actions.batchUpgradeBuilding}
              onBatchBorderMobilization={actions.batchBorderMobilization}
              onStartMissionary={actions.startMissionary}
              onFormEmpire={actions.formEmpire}
              onUpdateTaxRate={actions.updateTaxRate}
              onUpdateBudget={actions.updateBudget}
              onCentralBankIntervention={actions.centralBankIntervention}
              onIssueWarBonds={actions.issueWarBonds}
              onChangeIdeology={actions.changeIdeology}
              onStartResearch={actions.startResearch}
              onCancelResearch={actions.cancelResearch}
              onToggleAutoResearch={actions.toggleAutoResearch}
              onUpgradeTechAdvantage={actions.upgradeTechAdvantage}
              onOpenAssimilationModal={() => actions.setShowAssimilationModal(true)}
              onUnlockTech={actions.unlockTech}
              onEnactReform={actions.enactReform}
              onDiplomaticAction={actions.diplomaticAction}
              onOfferLandPurchase={actions.offerLandPurchase}
              onIssueProvinceUltimatum={actions.issueProvinceUltimatum}
              onPeaceDeal={actions.peaceDeal}
              onSelectTerritory={actions.selectTerritory}
              onInspectNation={handleInspectNation}
              onOpenWarModal={actions.setActiveWarModalId}
              onCallAllyToWar={actions.callAllyToWar}
              fogOfWarEnabled={settings.fogOfWarEnabled}
              onModernizeNationalArmy={actions.modernizeNationalArmy}
              onAssignFiefLord={actions.assignFiefLord}
              onBestowFavorOnLord={actions.bestowFavorOnLord}
              onToggleCallLordToBanner={actions.toggleCallLordToBanner}
              onRaidEnemyTradeRoutes={actions.raidEnemyTradeRoutes}
              onSiegeBombardment={actions.siegeBombardment}
              onLaunchNuclearStrike={actions.launchNuclearStrike}
              tick={tick}
              gameMode={gameMode}
              campaignDifficulty={campaignDifficulty}
            />
          )}
          </Suspense>
          </>
        )}
      </div>

      {!showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU' && (
        <>
          <MehterhaneDock
            hideCompactOnMobile={Boolean(
              activeTab !== 'NONE' ||
                (selectedTerritory && activeTab === 'NONE' && macroMode === 'NONE') ||
                macroMode !== 'NONE'
            )}
            dynamicWarMusic={settings.dynamicWarMusic ?? true}
            onToggleDynamicWarMusic={() => {
              const next = !(settings.dynamicWarMusic ?? true);
              actions.updateSettings({ dynamicWarMusic: next });
            }}
          />

          <QuickOnboardingOverlay
            visible={
              screenState === 'PLAYING' &&
              activeTab === 'NONE' &&
              macroMode === 'NONE' &&
              !selectedTerritory &&
              !showSystemModal &&
              !activeCrisis &&
              !activeSuccession &&
              !pendingWarMove
            }
          />

          <BottomNavBar
            activeTab={activeTab}
            activeWarCount={diplomacyUnreadCount}
            techAdvantagePoints={playerNation?.techAdvantagePoints ?? 0}
            onSetActiveTab={handleSetActiveTab}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <GameErrorBoundary>
      <GameAppInner />
      <FullTextTooltipOverlay />
    </GameErrorBoundary>
  );
}
