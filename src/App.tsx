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
  finalizeVerifiedAutoSave,
  getMostRecentSaveRecord,
  initSaveStorage,
} from './engine/saveManager';
import { initTimelapseArchiveStorage } from './engine/timelapseArchive';
import { music } from './engine/musicEngine';
import { sound } from './utils/soundEngine';
import { TopHudBar } from './components/hud/TopHudBar';
import { computeWorldPowerRankings } from './engine/worldRankings';
import { countUnreadNewsEvents } from './engine/newsNotifications';
import { detectThreatenedPlayerSupplyChokepoint } from './engine/supplyLineEngine';
import { AoH3SelectionChips } from './components/hud/AoH3SelectionChips';
import {
  buildImperialParchmentAlerts,
  ImperialParchmentHub,
} from './components/hud/ImperialParchmentHub';
import { MapModePillBar } from './components/hud/MapModePillBar';
import { SelectedProvinceBar } from './components/hud/SelectedProvinceBar';
import {
  InspectedLandArmy,
  SelectedArmyHudBar,
} from './components/hud/SelectedArmyHudBar';
import { SelectedSeaArmyBar } from './components/hud/SelectedSeaArmyBar';
import { SelectedNavalFleetBar } from './components/hud/SelectedNavalFleetBar';
import { BottomNavBar } from './components/hud/BottomNavBar';
import { LiveWarHudBadges } from './components/hud/AoH3OutlinerWidget';
import { EnvoyHudOverlay } from './components/hud/EnvoyHudOverlay';
import { ProductionQueueHudWidget } from './components/hud/ProductionQueueHudWidget';
import { ManpowerInvestmentModal } from './components/modals/ManpowerInvestmentModal';
import { AutoSaveSplashOverlay } from './components/modals/AutoSaveSplashOverlay';
import { MehterhaneDock } from './components/hud/MehterhaneDock';
import { QuickOnboardingOverlay } from './components/hud/QuickOnboardingOverlay';
import { TitleMenuModal } from './components/TitleMenuModal';
import { WorldMapCanvas } from './components/WorldMapCanvas';
import { TimelapsePlayerOverlay } from './components/hud/TimelapsePlayerOverlay';
import { GameErrorBoundary } from './components/GameErrorBoundary';
import { GameModalsLayer } from './components/modals/GameModalsLayer';
import { ConstructionSelectionTarget } from './components/drawers/drawerTypes';
import { AssimilationManagementModal } from './components/modals/PostPeaceAssimilationModal';
import { useTimelapsePlayback } from './hooks/useTimelapsePlayback';
import { useGameKeyboardShortcuts } from './hooks/useGameKeyboardShortcuts';
import { useSimulationLoop } from './hooks/useSimulationLoop';
import { useMapMacroController } from './hooks/useMapMacroController';
import { BottomDrawerTab, GameModeId } from './types/game';

import { CommandDrawers } from './components/CommandDrawers';
const AoH3BattleOverviewModal = lazy(() =>
  import('./components/AoH3BattleOverviewModal').then((m) => ({
    default: m.AoH3BattleOverviewModal,
  }))
);
import { WorldEventToastStack } from './components/hud/WorldEventToastStack';
import { ActiveBattleList } from './components/hud/ActiveBattleList';
import { FullTextTooltipOverlay } from './components/hud/FullTextTooltipOverlay';
import { LoadingSplashScreen } from './components/LoadingSplashScreen';
import { MultiplayerLobbyModal } from './components/modals/MultiplayerLobbyModal';
import { MultiplayerPartnerHud } from './components/hud/MultiplayerPartnerHud';
import { useMultiplayerStore } from './store/useMultiplayerStore';
import { normalizeRoomCode } from './multiplayer/protocol';
import { prewarmScenarioWorldsInWorker } from './workers/worldWorkerClient';

function GameAppInner({ portraitBlocked }: { portraitBlocked: boolean }) {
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
    navalFleets,
    navalBattles,
    newsEvents,
    lastSeenNewsId,
    tick,
    hour,
    speed,
    mapMode,
    activeTab,
    selectedTerritoryId,
    selectedArmyStackId,
    selectedSeaArmyId,
    selectedNavalFleetId,
    mapHighlightTerritoryIds,
    mapHighlightLabel,
    armyOrderSourceId,
    seaArmyOrderSourceId,
    navalFleetOrderSourceId,
    activeNavalBlockadeAlert,
    activeSupplyOverflowAlert,
    activeEnemyWarJustificationAlert,
    moveRatio,
    soundEnabled,
    settings,
    toastMessage,
    activeCrisis,
    activeSuccession,
    incomingDiplomaticOffer,
    incomingDiplomaticOffers,
    postPeaceAssimilationPrompt,
    showAssimilationModal,
    activeBattleOverviewTerritoryId,
    activeWarModalId,
    pendingWarMove,
    pendingWarDeclarationTargetId,
    warJustifications,
    activeCasusBelliJustificationId,
    diplomaticEnvoys,
    activeWarAnnouncement,
    recentRecruitFeedback,
    showNewsDrawer,
    latestAnnualNewspaper,
    unreadAnnualNewspapers,
    viewingAnnualNewspapers,
    showAnnualNewspaperModal,
    showSystemModal,
    campaignOutcome,
    pendingEnemyPeaceDictate,
    aiCommanderEnabled,
    aiCommanderStance,
    aiCommanderScope,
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
      navalFleets: s.navalFleets,
      navalBattles: s.navalBattles,
      newsEvents: s.newsEvents,
      lastSeenNewsId: s.lastSeenNewsId,
      tick: s.tick,
      hour: s.hour,
      speed: s.speed,
      mapMode: s.mapMode,
      activeTab: s.activeTab,
      selectedTerritoryId: s.selectedTerritoryId,
      selectedArmyStackId: s.selectedArmyStackId,
      selectedSeaArmyId: s.selectedSeaArmyId,
      selectedNavalFleetId: s.selectedNavalFleetId,
      mapHighlightTerritoryIds: s.mapHighlightTerritoryIds,
      mapHighlightLabel: s.mapHighlightLabel,
      armyOrderSourceId: s.armyOrderSourceId,
      seaArmyOrderSourceId: s.seaArmyOrderSourceId,
      navalFleetOrderSourceId: s.navalFleetOrderSourceId,
      activeNavalBlockadeAlert: s.activeNavalBlockadeAlert,
      activeSupplyOverflowAlert: s.activeSupplyOverflowAlert,
      activeEnemyWarJustificationAlert: s.activeEnemyWarJustificationAlert,
      moveRatio: s.moveRatio,
      soundEnabled: s.soundEnabled,
      settings: s.settings,
      toastMessage: s.toastMessage,
      activeCrisis: s.activeCrisis,
      activeSuccession: s.activeSuccession,
      incomingDiplomaticOffer: s.incomingDiplomaticOffer,
      incomingDiplomaticOffers: s.incomingDiplomaticOffers,
      postPeaceAssimilationPrompt: s.postPeaceAssimilationPrompt,
      showAssimilationModal: s.showAssimilationModal,
      activeBattleOverviewTerritoryId: s.activeBattleOverviewTerritoryId,
      activeWarModalId: s.activeWarModalId,
      pendingWarMove: s.pendingWarMove,
      pendingWarDeclarationTargetId: s.pendingWarDeclarationTargetId,
      warJustifications: s.warJustifications,
      activeCasusBelliJustificationId: s.activeCasusBelliJustificationId,
      diplomaticEnvoys: s.diplomaticEnvoys,
      activeWarAnnouncement: s.activeWarAnnouncement,
      recentRecruitFeedback: s.recentRecruitFeedback,
      showNewsDrawer: s.showNewsDrawer,
      latestAnnualNewspaper: s.latestAnnualNewspaper,
      unreadAnnualNewspapers: s.unreadAnnualNewspapers,
      viewingAnnualNewspapers: s.viewingAnnualNewspapers,
      showAnnualNewspaperModal: s.showAnnualNewspaperModal,
      showSystemModal: s.showSystemModal,
      campaignOutcome: s.campaignOutcome,
      pendingEnemyPeaceDictate: s.pendingEnemyPeaceDictate,
      aiCommanderEnabled: s.aiCommanderEnabled,
      aiCommanderStance: s.aiCommanderStance,
      aiCommanderScope: s.aiCommanderScope,
    }))
  );

  const [isMusicPlaying, setIsMusicPlaying] = useState<boolean>(
    music.isPlaying
  );
  const [idbReadyVersion, setIdbReadyVersion] = useState<number>(0);
  const [openAdvantagesSignal, setOpenAdvantagesSignal] = useState<number>(0);
  const [showParchmentHub, setShowParchmentHub] = useState<boolean>(false);
  const [dismissedIncidents, setDismissedIncidents] = useState<Record<string, number>>({});
  const incidentWorldSeed = useGameStore((state) => state.worldSeed);
  useEffect(() => { setDismissedIncidents({}); }, [incidentWorldSeed, playerNationId]);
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
    return params.get('autostart') !== '1' && !params.get('room');
  });
  const mpFocusCoordsSignal = useMultiplayerStore((s) => s.focusCoordsSignal);
  const isLobbyModalOpen = useMultiplayerStore((s) => s.isLobbyModalOpen);
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);
  const openMultiplayerLobby = useMultiplayerStore((s) => s.openLobbyModal);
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
  const [inspectedNationInitialTab, setInspectedNationInitialTab] = useState<
    'INVESTMENTS' | 'OVERVIEW' | 'FORMABLES'
  >('OVERVIEW');
  const [showLegacyModal, setShowLegacyModal] = useState<boolean>(false);
  const [showTechTreeModal, setShowTechTreeModal] = useState<boolean>(false);
  const [showWorldRankingsModal, setShowWorldRankingsModal] =
    useState<boolean>(false);
  const [showManpowerModal, setShowManpowerModal] = useState<boolean>(false);
  const [isAutoSaving, setIsAutoSaving] = useState<boolean>(false);
  const [autoSaveVerified, setAutoSaveVerified] = useState<boolean>(false);
  const lastAutoSavedTickRef = useRef<number>(0);
  const [showCouncilModal, setShowCouncilModal] = useState<boolean>(false);
  const [councilInitialTab, setCouncilInitialTab] = useState<
    'COUNCIL' | 'INVESTMENTS' | 'MORE'
  >('COUNCIL');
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
    selectAllBatchCities,
    selectReadyBatchCities,
    selectBorderBatchCities,
    clearBatchCities,
    handleMapSelectTerritory,
  } = useMapMacroController();

  const [redirectMovementId, setRedirectMovementId] = useState<string | null>(null);
  const [selectedArmyInspect, setSelectedArmyInspect] = useState<
    | { kind: 'MARCHING'; movementId: string }
    | { kind: 'PROVINCE_STACK'; territoryId: string; stackId: string | null }
    | null
  >(null);

  const inspectedLandArmy = useMemo<InspectedLandArmy | null>(() => {
    if (!selectedArmyInspect) return null;
    if (selectedArmyInspect.kind === 'MARCHING') {
      const mv = movements.find((m) => m.id === selectedArmyInspect.movementId);
      if (!mv || mv.troops <= 0) return null;
      return { kind: 'MARCHING', movement: mv };
    }
    const terr = territories[selectedArmyInspect.territoryId];
    if (!terr) return null;
    const hasStationed = Boolean(
      selectedArmyInspect.stackId &&
        (terr.stationedArmies || []).some(
          (s) => s.id === selectedArmyInspect.stackId && s.troops > 0
        )
    );
    if ((terr.garrison || 0) <= 0 && !hasStationed) return null;
    return {
      kind: 'PROVINCE_STACK',
      territory: terr,
      stackId: selectedArmyInspect.stackId,
    };
  }, [selectedArmyInspect, movements, territories]);

  const handleSetActiveTab = useCallback(
    (tab: BottomDrawerTab) => {
      if (tab !== 'NONE') {
        setShowCouncilModal(false);
        setSelectedArmyInspect(null);
      }
      actions.setActiveTab(tab);
    },
    [actions]
  );

  const handleMapSelectTerritoryWithArmyClear = useCallback(
    (territoryId: string | null) => {
      setSelectedArmyInspect(null);
      handleMapSelectTerritory(territoryId);
    },
    [handleMapSelectTerritory]
  );

  const handleSelectMarchingArmy = useCallback(
    (movementId: string | null) => {
      setRedirectMovementId(null);
      if (!movementId) {
        setSelectedArmyInspect(null);
        return;
      }
      if (activeTab !== 'NONE' || macroMode !== 'NONE') {
        actions.setActiveTab('NONE');
        setMacroMode('NONE');
      }
      actions.setSelectedSeaArmyId(null);
      actions.setSelectedNavalFleetId(null);
      actions.selectTerritoryOnMap(null);
      setSelectedArmyInspect({ kind: 'MARCHING', movementId });
    },
    [activeTab, macroMode, actions, setMacroMode]
  );

  const handleSelectProvinceArmy = useCallback(
    (territoryId: string, stackId: string | null) => {
      // Keep macro recruit/build/batch-march map taps working normally over cities with armies
      if (activeTab !== 'NONE' || macroMode !== 'NONE') {
        handleMapSelectTerritory(territoryId);
        return;
      }
      actions.setSelectedSeaArmyId(null);
      actions.setSelectedNavalFleetId(null);
      actions.selectTerritoryOnMap(territoryId);
      actions.setSelectedArmyStackId(stackId);
      setSelectedArmyInspect({
        kind: 'PROVINCE_STACK',
        territoryId,
        stackId,
      });
    },
    [activeTab, macroMode, actions, handleMapSelectTerritory]
  );

  const handleSelectSeaArmyWithArmyClear = useCallback(
    (seaArmyId: string | null) => {
      setSelectedArmyInspect(null);
      actions.setSelectedSeaArmyId(seaArmyId);
    },
    [actions]
  );

  const handleSelectNavalFleetWithArmyClear = useCallback(
    (fleetId: string | null) => {
      setSelectedArmyInspect(null);
      actions.setSelectedNavalFleetId(fleetId);
    },
    [actions]
  );

  const handleSelectScenarioMode = useCallback(
    (mode: GameModeId) => {
      startTransition(() => {
        void actions.selectScenarioModeAsync(mode);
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
    (nId: string) => {
      setShowLegacyModal(false);
      setShowTechTreeModal(false);
      setShowWorldRankingsModal(false);
      if (
        nId === playerNationId &&
        activeTab !== 'DIPLOMACY' &&
        inspectedNationId === null
      ) {
        setInspectedNationId(null);
        setCouncilInitialTab('COUNCIL');
        setShowCouncilModal(true);
        actions.setActiveTab('NONE');
        return;
      }
      setShowCouncilModal(false);
      setInspectedNationInitialTab('OVERVIEW');
      setInspectedNationId(nId);
    },
    [playerNationId, activeTab, inspectedNationId, actions]
  );
  const handleOpenCouncil = useCallback(() => {
    setInspectedNationId(null);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setCouncilInitialTab('COUNCIL');
    setShowCouncilModal((prev) => !prev);
  }, [actions]);
  const handleOpenPlayerInvestments = useCallback(() => {
    setInspectedNationId(null);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setCouncilInitialTab('INVESTMENTS');
    setShowCouncilModal(true);
  }, [actions]);
  const handleOpenFormableCivilizations = useCallback(() => {
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    actions.setActiveTab('NONE');
    setInspectedNationInitialTab('FORMABLES');
    setInspectedNationId(playerNationId);
  }, [actions, playerNationId]);
  const handleShowFormableOnMap = useCallback(
    (territoryIds: string[], label: string, focusTerritoryId?: string) => {
      actions.setMapHighlightTerritoryIds(territoryIds, label);
      setInspectedNationId(null);
      setShowCouncilModal(false);
      actions.setActiveTab('NONE');
      const targetId = focusTerritoryId || territoryIds[0];
      const terr = targetId ? territories[targetId] : undefined;
      if (terr?.centroid) {
        setFocusCoordsSignal((prev) => ({
          coords: terr.centroid,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    [actions, territories]
  );
  const handleOpenLegacyModal = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(false);
    setShowLegacyModal(true);
  }, []);
  const handleOpenTechTreeModal = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowWorldRankingsModal(false);
    setShowTechTreeModal(true);
  }, []);
  const handleOpenWorldRankings = useCallback(() => {
    setInspectedNationId(null);
    setShowCouncilModal(false);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal(true);
  }, []);
  const handleOpenAdvantages = useCallback(() => {
    setShowCouncilModal(false);
    setOpenAdvantagesSignal((v) => v + 1);
    startTransition(() => {
      actions.setActiveTab('GOVERNMENT');
    });
  }, [actions]);

  useEffect(() => {
    if (screenState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        handleOpenCouncil();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenState, handleOpenCouncil]);
  const handleCancelArmyOrder = useCallback(() => {
    actions.setArmyOrderSourceId(null);
    actions.setSeaArmyOrderSourceId(null);
    actions.setNavalFleetOrderSourceId(null);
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
    const queuedCount =
      incomingDiplomaticOffers.length > 0
        ? incomingDiplomaticOffers.filter((o) => o.id !== acknowledgedOfferId).length
        : incomingDiplomaticOffer &&
          incomingDiplomaticOffer.id !== acknowledgedOfferId
        ? 1
        : 0;
    return unseenWars + queuedCount;
  }, [
    playerWars,
    acknowledgedPlayerWarIds,
    incomingDiplomaticOffer,
    incomingDiplomaticOffers,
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
    const roomParam = params.get('room');
    if (roomParam) {
      const normalized = normalizeRoomCode(roomParam);
      openMultiplayerLobby(normalized || roomParam.trim().toUpperCase());
    } else if (params.get('autostart') === '1') {
      const modeParam = params.get('mode');
      if (
        modeParam === 'EMPIRES_1440' ||
        modeParam === 'EMPIRES_1512' ||
        modeParam === 'SICK_MAN_1876' ||
        modeParam === 'WW2_1934' ||
        modeParam === 'STANDARD_2026'
      ) {
        if (useGameStore.getState().gameMode !== modeParam) {
          useGameStore.getState().selectScenarioMode(modeParam);
        }
      }
      const nationParam = params.get('nation');
      if (nationParam && useGameStore.getState().nations[nationParam]) {
        useGameStore.getState().selectPlayerNation(nationParam);
      }
      useGameStore.getState().startNewGame();
      if (params.get('paused') === '1') {
        useGameStore.getState().setSpeed(0);
      }
    }
  }, [openMultiplayerLobby]);

  useEffect(() => {
    if (!mpFocusCoordsSignal) return;
    setFocusCoordsSignal((prev) => ({
      coords: mpFocusCoordsSignal.coords,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, [mpFocusCoordsSignal]);

  useEffect(() => {
    if (!isInOnlineMatch) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue =
        'Online oyun oturumunuz aktif. Sayfayı yenilerseniz veya kapatırsanız odadaki bağlantınız kesilecektir.';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isInOnlineMatch]);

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

  // Automatic Save to IndexedDB at user-configured interval with ~3.8s oil-painting screen & verified dual backup
  useEffect(() => {
    if (screenState !== 'PLAYING' || tick === 0) {
      lastAutoSavedTickRef.current = 0;
      return;
    }
    if (
      settings.autoSaveIntervalDays > 0 &&
      tick > 0 &&
      tick % settings.autoSaveIntervalDays === 0 &&
      lastAutoSavedTickRef.current !== tick
    ) {
      lastAutoSavedTickRef.current = tick;
      setIsAutoSaving(true);
      setAutoSaveVerified(false);
      const meta = actions.saveToSlot('AUTOSAVE');
      let cancelled = false;
      const minDisplayPromise = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 3800);
      });
      const verifyPromise = finalizeVerifiedAutoSave(meta).then((ok) => {
        if (!cancelled) {
          setAutoSaveVerified(ok);
        }
      });
      Promise.all([minDisplayPromise, verifyPromise]).finally(() => {
        if (!cancelled) {
          setIsAutoSaving(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [screenState, tick, settings.autoSaveIntervalDays, actions]);

  useEffect(() => {
    sound.setVolumes(settings.masterVolume, settings.sfxVolume);
  }, [settings.masterVolume, settings.sfxVolume]);

  useEffect(() => {
    music.setVolumes(settings.masterVolume, settings.musicVolume);
  }, [settings.masterVolume, settings.musicVolume]);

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
      portraitBlocked ||
        isAutoSaving ||
        activeCrisis ||
        activeSuccession ||
        showAnnualNewspaperModal ||
        pendingWarMove ||
        pendingEnemyPeaceDictate ||
        activeCasusBelliJustificationId
    ),
  });



  const mostRecentSaveMeta = useMemo(() => {
    return getMostRecentSaveRecord()?.metadata ?? null;
  }, [screenState, showSystemModal, idbReadyVersion, showBootSplash]);
  const hasSavedGame = Boolean(mostRecentSaveMeta);

  const playerNation = nations[playerNationId] || Object.values(nations)[0];

  const playerMovementCount = movements.length;
  const playerSeaArmyCount = seaArmies.length;
  const playerNavalFleetCount = navalFleets.length;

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
        { tick, campaignDifficulty, isPlayer: true, navalFleets }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      playerNation,
      territories,
      nations,
      relations,
      playerMovementCount,
      wars,
      gameMode,
      playerSeaArmyCount,
      playerNavalFleetCount,
      tick,
      campaignDifficulty,
    ]
  );

  const playerManpowerCap = useMemo(
    () => computeNationManpowerCap(playerNation, territories),
    [playerNation, territories]
  );

  // Weekly-throttled world power rank (avoids sorting all 77 nations & 3,095 provinces 10x/sec at 5x speed)
  const rankWeekBucket = Math.floor(tick / 7);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rankWeekBucket, gameMode, playerNation.id, wars.length, screenState]);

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

  const selectedNavalFleet = useMemo(
    () =>
      selectedNavalFleetId
        ? navalFleets.find((f) => f.id === selectedNavalFleetId) || null
        : null,
    [navalFleets, selectedNavalFleetId]
  );

  const selectedNavalFleetBattle = useMemo(
    () =>
      selectedNavalFleet
        ? navalBattles.find(
            (b) =>
              b.attackerFleetId === selectedNavalFleet.id ||
              b.defenderFleetId === selectedNavalFleet.id
          ) || null
        : null,
    [navalBattles, selectedNavalFleet]
  );

  const supplyLineThreat = useMemo(() => {
    if (screenState !== 'PLAYING' || wars.length === 0) return null;
    return detectThreatenedPlayerSupplyChokepoint({
      playerNationId,
      territories,
      nations,
      relations,
      wars,
      movements,
      battles,
      seaArmies,
    });
  }, [
    screenState,
    playerNationId,
    territories,
    nations,
    relations,
    wars,
    movements,
    battles,
    seaArmies,
  ]);

  const parchmentAlertSummary = useMemo(() => {
    if (screenState !== 'PLAYING') {
      return { items: [], totalCount: 0, urgentCount: 0, hasUrgent: false };
    }
    const mergedOffers =
      incomingDiplomaticOffers.length > 0
        ? incomingDiplomaticOffers
        : incomingDiplomaticOffer
        ? [incomingDiplomaticOffer]
        : [];
    return buildImperialParchmentAlerts({
      playerNation,
      playerNationId,
      playerEconomy,
      nations,
      territories,
      relations,
      wars,
      navalFleets,
      gameMode,
      tick,
      supplyLineThreat,
      activeNavalBlockadeAlert,
      activeSupplyOverflowAlert,
      activeEnemyWarJustificationAlert,
      incomingOffers: mergedOffers,
      warJustifications,
      postPeaceAssimilationPrompt,
      newsEvents,
      dismissedIncidents,
    });
  }, [
    screenState,
    playerNation,
    playerNationId,
    playerEconomy,
    nations,
    territories,
    relations,
    wars,
    navalFleets,
    gameMode,
    tick,
    supplyLineThreat,
    activeNavalBlockadeAlert,
    activeSupplyOverflowAlert,
    activeEnemyWarJustificationAlert,
    incomingDiplomaticOffers,
    incomingDiplomaticOffer,
    warJustifications,
    postPeaceAssimilationPrompt,
    newsEvents,
    dismissedIncidents,
  ]);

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
          key={`${incidentWorldSeed}:${playerNationId}:${gameMode}`}
          newsEvents={newsEvents}
          toastMessage={toastMessage}
          isDrawerOpen={activeTab !== 'NONE'}
          onDismissToast={handleDismissToast}
          onOpenNewsFeed={handleOpenNewsDrawer}
          unreadNewspaperCount={unreadAnnualNewspapers.length}
          latestNewspaperYear={
            unreadAnnualNewspapers[unreadAnnualNewspapers.length - 1]?.year ??
            latestAnnualNewspaper?.year
          }
          onOpenAnnualNewspaper={actions.openAnnualNewspaperModal}
        />
      ) : null,
    [
      screenState,
      incidentWorldSeed,
      playerNationId,
      gameMode,
      newsEvents,
      toastMessage,
      activeTab,
      handleDismissToast,
      handleOpenNewsDrawer,
      unreadAnnualNewspapers,
      latestAnnualNewspaper,
      actions.openAnnualNewspaperModal,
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
            prewarmScenarioWorldsInWorker([
              'EMPIRES_1512',
              'SICK_MAN_1876',
              'WW2_1934',
              'STANDARD_2026',
            ]);
          }}
        />
      )}

      {!showBootSplash && !isTimelapseActive && screenState === 'TITLE_MENU' && (
        <TitleMenuModal
          features={features}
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
          onOpenMultiplayer={() => openMultiplayerLobby()}
        />
      )}

      <MultiplayerLobbyModal />

      <GameModalsLayer
        showBootSplash={showBootSplash}
        isTimelapseActive={isTimelapseActive}
        screenState={screenState}
        campaignOutcome={campaignOutcome}
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        playerNationId={playerNationId}
        nations={nations}
        territories={territories}
        features={features}
        relations={relations}
        wars={wars}
        playerWars={playerWars}
        movements={movements}
        battles={battles}
        seaArmies={seaArmies}
        tick={tick}
        gameMode={gameMode}
        campaignDifficulty={campaignDifficulty}
        settings={settings}
        soundEnabled={soundEnabled}
        aiCommanderEnabled={aiCommanderEnabled}
        aiCommanderStance={aiCommanderStance}
        aiCommanderScope={aiCommanderScope}
        activeCrisis={activeCrisis}
        showNewsDrawer={showNewsDrawer}
        latestAnnualNewspaper={latestAnnualNewspaper}
        viewingAnnualNewspapers={viewingAnnualNewspapers}
        showAnnualNewspaperModal={showAnnualNewspaperModal}
        newsEvents={newsEvents}
        activeSuccession={activeSuccession}
        showSystemModal={showSystemModal}
        showTimelapseArchiveModal={showTimelapseArchiveModal}
        setShowTimelapseArchiveModal={setShowTimelapseArchiveModal}
        inspectedNationId={inspectedNationId}
        inspectedNationInitialTab={inspectedNationInitialTab}
        setInspectedNationId={setInspectedNationId}
        showLegacyModal={showLegacyModal}
        setShowLegacyModal={setShowLegacyModal}
        showTechTreeModal={showTechTreeModal}
        setShowTechTreeModal={setShowTechTreeModal}
        showWorldRankingsModal={showWorldRankingsModal}
        setShowWorldRankingsModal={setShowWorldRankingsModal}
        showCouncilModal={showCouncilModal}
        councilInitialTab={councilInitialTab}
        setShowCouncilModal={setShowCouncilModal}
        playerWorldRank={playerWorldRank}
        activeWarModalId={activeWarModalId}
        pendingWarDeclarationTargetId={pendingWarDeclarationTargetId}
        warJustifications={warJustifications}
        activeCasusBelliJustificationId={activeCasusBelliJustificationId}
        activeWarAnnouncement={activeWarAnnouncement}
        pendingWarMove={pendingWarMove}
        pendingEnemyPeaceDictate={pendingEnemyPeaceDictate}
        actions={actions}
        onStartTimelapsePlayback={startTimelapsePlayback}
        onInspectNation={handleInspectNation}
        onOpenPlayerInvestments={handleOpenPlayerInvestments}
        onOpenLegacyModal={handleOpenLegacyModal}
        onOpenAdvantages={handleOpenAdvantages}
        onSetActiveTab={handleSetActiveTab}
        onOpenFormableCivilizations={handleOpenFormableCivilizations}
        onShowFormableOnMap={handleShowFormableOnMap}
        toastMessage={toastMessage}
        onDismissToast={handleDismissToast}
      />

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
          onOpenCouncil={handleOpenCouncil}
          onOpenPlayerInvestments={handleOpenPlayerInvestments}
          onOpenLegacyModal={handleOpenLegacyModal}
          onOpenTechTree={handleOpenTechTreeModal}
          onOpenManpowerModal={() => setShowManpowerModal(true)}
          playerWorldRank={playerWorldRank}
          onOpenWorldRankings={handleOpenWorldRankings}
          parchmentAlertCount={parchmentAlertSummary.totalCount}
          parchmentHasUrgent={parchmentAlertSummary.hasUrgent}
          isParchmentOpen={showParchmentHub}
          onToggleParchment={() => setShowParchmentHub((prev) => !prev)}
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
              seasonalSnowEnabled={settings.seasonalSnowEnabled}
              borderGlowEnabled={settings.borderGlowEnabled}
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
              pendingWarMove={pendingWarMove}
              seaArmies={seaArmies}
              navalFleets={navalFleets}
              navalBattles={navalBattles}
              playerNationId={playerNationId}
              selectedTerritoryId={selectedTerritoryId}
              selectedArmyStackId={selectedArmyStackId}
              selectedMovementId={
                inspectedLandArmy?.kind === 'MARCHING'
                  ? inspectedLandArmy.movement.id
                  : null
              }
              selectedSeaArmyId={selectedSeaArmyId}
              selectedNavalFleetId={selectedNavalFleetId}
              multiSelectedTerritoryIds={multiSelectedIds}
              highlightTerritoryIds={mapHighlightTerritoryIds}
              armyOrderSourceId={armyOrderSourceId}
              seaArmyOrderSourceId={seaArmyOrderSourceId}
              navalFleetOrderSourceId={navalFleetOrderSourceId}
              mapMode={mapMode}
              mapLabelDensity={settings.mapLabelDensity}
              zoomCommand={zoomCommand}
              fogOfWarEnabled={settings.fogOfWarEnabled}
              graphicsQuality={settings.graphicsQuality}
              smoothArmyAnimations={settings.smoothArmyAnimations}
              seasonalSnowEnabled={
                settings.seasonalSnowEnabled &&
                screenState === 'PLAYING' &&
                !isLobbyModalOpen
              }
              borderGlowEnabled={settings.borderGlowEnabled}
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
                (inspectedLandArmy ||
                  selectedTerritory ||
                  selectedSeaArmy ||
                  selectedNavalFleet) &&
                  activeTab === 'NONE' &&
                  macroMode === 'NONE'
              )}
              minimapTopSlot={minimapTopSlot}
              onQuickBuildTerritory={handleQuickBuildTerritory}
              showConstructionBadgesOnMap={activeTab === 'CONSTRUCTION'}
              showRecruitmentBadgesOnMap={
                activeTab === 'MILITARY' || macroMode === 'RECRUIT_INFANTRY'
              }
              onSelectTerritory={handleMapSelectTerritoryWithArmyClear}
              redirectMovementId={inspectedLandArmy?.kind === 'MARCHING' && inspectedLandArmy.movement.id === redirectMovementId ? redirectMovementId : null}
              onRedirectMarchingArmy={(movementId, targetId) => {
                actions.redirectMarchingArmy(movementId, targetId);
                setRedirectMovementId(null);
              }}
              onSelectMarchingArmy={handleSelectMarchingArmy}
              onSelectProvinceArmy={handleSelectProvinceArmy}
              onSelectSeaArmy={handleSelectSeaArmyWithArmyClear}
              onSelectNavalFleet={handleSelectNavalFleetWithArmyClear}
              onOrderNavalFleetMove={actions.orderNavalFleetMove}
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
            <ImperialParchmentHub
              open={showParchmentHub && screenState === 'PLAYING'}
              summary={parchmentAlertSummary}
              territoryCount={playerEconomy.territoryCount}
              nations={nations}
              onClose={() => setShowParchmentHub(false)}
              onFocusTerritory={(territoryId, coords) => {
                actions.selectTerritory(territoryId);
                const resolvedCoords = coords || territories[territoryId]?.centroid;
                if (resolvedCoords) {
                  setFocusCoordsSignal((prev) => ({
                    coords: resolvedCoords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
              onOpenConstructionForProvince={(territoryId, building, coords) => {
                actions.selectTerritory(territoryId);
                const resolvedCoords = coords || territories[territoryId]?.centroid;
                if (resolvedCoords) {
                  setFocusCoordsSignal((prev) => ({
                    coords: resolvedCoords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
                setActiveConstructionSelection({ kind: 'BUILDING', building });
                handleSetActiveTab('CONSTRUCTION');
                actions.dismissSupplyOverflowAlert();
              }}
              onDismissNavalBlockade={actions.dismissNavalBlockadeAlert}
              onDismissSupplyOverflow={actions.dismissSupplyOverflowAlert}
              onDismissEnemyWarJustification={
                actions.dismissEnemyWarJustificationAlert
              }
              onInspectNation={handleInspectNation}
              onOpenWarForIncident={(nationId) => actions.openWarDeclarationModal(nationId)}
              onDismissIncident={(key) => setDismissedIncidents((prev) => ({ ...prev, [key]: tick }))}
              onRespondOffer={actions.respondToDiplomaticOffer}
              onOpenCasusBelliChoice={actions.openCasusBelliChoice}
              onCancelWarJustification={actions.cancelWarJustification}
              onOpenAssimilationScreen={actions.openPostPeaceAssimilationScreen}
              onBatchAssimilateNow={actions.batchAssimilate}
              onOpenCouncilAdvisors={() => {
                setCouncilInitialTab('COUNCIL');
                setShowCouncilModal(true);
              }}
              onOpenLegacyModal={handleOpenLegacyModal}
              onOpenAdvantages={handleOpenAdvantages}
              onOpenTechTree={handleOpenTechTreeModal}
              onOpenFormables={handleOpenFormableCivilizations}
              onOpenPlayerInvestments={handleOpenPlayerInvestments}
              onOpenManpowerModal={() => setShowManpowerModal(true)}
              onSetActiveTab={handleSetActiveTab}
            />

            {mapHighlightTerritoryIds.length > 0 &&
              screenState === 'PLAYING' &&
              !inspectedNationId &&
              !activeWarModalId && (
                <div
                  data-testid="formable-map-highlight-banner"
                  className="fixed top-[58px] left-1/2 -translate-x-1/2 z-30 pointer-events-auto px-2 max-w-[94vw]"
                >
                  <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#16120d]/95 border border-[#e0b86e]/75 text-[#faf1de] shadow-xl text-[11px]">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                    <span className="font-bold text-[#e0b86e] truncate">
                      {mapHighlightLabel || 'Medeniyet Sınırları'}
                    </span>
                    <span className="text-[#c5b79e] font-mono-num shrink-0">
                      ·{' '}
                      {
                        mapHighlightTerritoryIds.filter((id) => {
                          const t = territories[id];
                          return t && t.ownerId === playerNationId && !t.isOccupied;
                        }).length
                      }
                      /{mapHighlightTerritoryIds.length} Şehir
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        handleOpenFormableCivilizations();
                      }}
                      className="px-2 py-0.5 rounded-md bg-[#2a2115] hover:bg-[#382c1b] border border-[#caa15a]/50 text-[#e0b86e] font-bold cursor-pointer shrink-0"
                    >
                      Menü
                    </button>
                    <button
                      type="button"
                      data-testid="clear-formable-map-highlight-btn"
                      onClick={() => {
                        sound.playClick();
                        actions.setMapHighlightTerritoryIds([], null);
                      }}
                      className="px-2 py-0.5 rounded-md bg-[#231914] hover:bg-rose-950/80 border border-rose-500/40 text-rose-200 font-bold cursor-pointer shrink-0"
                    >
                      Kapat
                    </button>
                  </div>
                </div>
              )}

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
                  showLegacyModal ||
                  showTechTreeModal ||
                  activeWarModalId ||
                  inspectedNationId ||
                  pendingWarMove ||
                  pendingWarDeclarationTargetId
              )}
              onCancelEnvoy={actions.cancelDiplomaticEnvoy}
              onInspectNation={handleInspectNation}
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

            {playerNation && (
              <ManpowerInvestmentModal
                open={showManpowerModal && screenState === 'PLAYING'}
                playerNation={playerNation}
                playerEconomy={playerEconomy}
                playerManpowerCap={playerManpowerCap}
                territories={territories}
                onClose={() => setShowManpowerModal(false)}
                onInvestInProvinceManpower={actions.investInProvinceManpower}
                onFocusTerritory={(territoryId) => {
                  const t = territories[territoryId];
                  actions.selectTerritory(territoryId);
                  if (t?.centroid) {
                    setFocusCoordsSignal((prev) => ({
                      coords: t.centroid,
                      seq: (prev?.seq ?? 0) + 1,
                    }));
                  }
                  setShowManpowerModal(false);
                }}
              />
            )}

            {playerNation && (
              <AutoSaveSplashOverlay
                open={isAutoSaving && screenState === 'PLAYING'}
                playerNation={playerNation}
                tick={tick}
                gameMode={gameMode}
                durationMs={3800}
                verified={autoSaveVerified}
              />
            )}

            <MapModePillBar
          mapMode={mapMode}
          gameMode={gameMode}
          playerNation={playerNation}
          macroMode={macroMode}
          macroRecruitUnitMode={macroRecruitUnitMode}
          toastMessage={toastMessage}
          batchMarchSourceIds={batchMarchSourceIds}
          batchMarchTargetPicking={batchMarchTargetPicking}
          batchMarchRatio={batchMarchRatio}
          territories={territories}
          hasBottomCard={Boolean(
            (inspectedLandArmy ||
              selectedTerritory ||
              selectedSeaArmy ||
              selectedNavalFleet) &&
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
                {!showBootSplash && !isTimelapseActive && activeTab === 'NONE' && macroMode === 'NONE' && (
                  <ActiveBattleList battles={battles} territories={territories} nations={nations} playerNationId={playerNationId} onOpen={(territoryId) => {
                    const territory = territories[territoryId];
                    if (!territory) return;
                    actions.selectTerritory(territoryId);
                    if (territory.centroid) setFocusCoordsSignal((prev) => ({ coords: territory.centroid, seq: (prev?.seq ?? 0) + 1 }));
                    actions.setActiveBattleOverviewTerritoryId(territoryId);
                  }} />
                )}
              </div>
            ) : null
          }
          onSetMapMode={actions.setMapMode}
          onSetMacroMode={activateMacroMode}
          onSetMacroRecruitUnitMode={setMacroRecruitUnitMode}
          onBatchRecruitUnits={actions.batchRecruitUnits}
          onToggleBatchCity={toggleBatchCity}
          onSelectAllBatchCities={selectAllBatchCities}
          onSelectReadyBatchCities={selectReadyBatchCities}
          onSelectBorderBatchCities={selectBorderBatchCities}
          onClearBatchCities={clearBatchCities}
          onSetBatchTargetPicking={setBatchMarchTargetPicking}
          onSetBatchMarchRatio={setBatchMarchRatio}
          onDismissToast={handleDismissToast}
        />

        {screenState === 'PLAYING' &&
          (activeTab === 'CONSTRUCTION' || activeTab === 'MILITARY') && (
            <div className="absolute top-2 right-2 lg:left-[calc(84px+min(436px,42vw)+12px)] lg:right-auto z-[19] pointer-events-none">
              <ProductionQueueHudWidget
                playerNationId={playerNationId}
                territories={territories}
                gameMode={gameMode}
                modernizedTier={playerNation?.modernizedArmyTier ?? 0}
                onSelectTerritory={actions.selectTerritoryOnMap}
              />
            </div>
          )}

        {inspectedLandArmy && activeTab === 'NONE' && macroMode === 'NONE' && (
          <SelectedArmyHudBar
            inspected={inspectedLandArmy}
            playerNationId={playerNationId}
            nations={nations}
            territories={territories}
            gameMode={gameMode}
            armyOrderSourceId={armyOrderSourceId}
            redirectOrderActive={inspectedLandArmy.kind === 'MARCHING' && redirectMovementId === inspectedLandArmy.movement.id}
            onToggleRedirect={() => setRedirectMovementId(inspectedLandArmy.kind === 'MARCHING' && redirectMovementId !== inspectedLandArmy.movement.id ? inspectedLandArmy.movement.id : null)}
            onStartArmyOrder={(tId, stackId) => {
              if (stackId !== undefined) {
                actions.setSelectedArmyStackId(stackId);
              }
              actions.setArmyOrderSourceId(tId);
            }}
            onSplitProvinceArmy={actions.splitProvinceArmy}
            onMergeProvinceArmies={actions.mergeProvinceArmies}
            onOpenProvinceBar={(tId) => {
              setSelectedArmyInspect(null);
              actions.selectTerritoryOnMap(tId);
            }}
            onFocusCoords={(coords) =>
              setFocusCoordsSignal((prev) => ({
                coords,
                seq: (prev?.seq ?? 0) + 1,
              }))
            }
            onClear={() => {
              setSelectedArmyInspect(null);
              setRedirectMovementId(null);
              actions.setArmyOrderSourceId(null);
            }}
          />
        )}

        {!inspectedLandArmy &&
          selectedTerritory &&
          activeTab === 'NONE' &&
          macroMode === 'NONE' && (
            <SelectedProvinceBar
              territory={selectedTerritory}
              playerNationId={playerNationId}
              playerEconomy={playerEconomy}
              nations={nations}
              territories={territories}
              relations={relations}
              wars={wars}
              battles={battles}
              tick={tick}
              gameMode={gameMode}
              fogOfWarEnabled={settings.fogOfWarEnabled}
              armyOrderSourceId={armyOrderSourceId}
              selectedArmyStackId={selectedArmyStackId}
              moveRatio={moveRatio}
              onSetMoveRatio={actions.setMoveRatio}
              onSelectArmyStack={actions.setSelectedArmyStackId}
              onStartArmyOrder={actions.setArmyOrderSourceId}
              onQuickRecruitInfantry={(tId) =>
                actions.recruitUnit(tId, 'infantry', 1000, 280)
              }
              onRecruitUnit={actions.recruitUnit}
              onBatchRecruitUnits={actions.batchRecruitUnits}
              onAssimilateTerritory={actions.assimilateTerritory}
              onMergeArmies={actions.mergeNeighborArmies}
              onMergeProvinceArmies={actions.mergeProvinceArmies}
              onSplitProvinceArmy={actions.splitProvinceArmy}
              onGatherAllArmies={actions.gatherAllArmies}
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

        {!inspectedLandArmy &&
          !selectedTerritory &&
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

        {!inspectedLandArmy &&
          !selectedTerritory &&
          !selectedSeaArmy &&
          selectedNavalFleet &&
          activeTab === 'NONE' &&
          macroMode === 'NONE' && (
            <SelectedNavalFleetBar
              fleet={selectedNavalFleet}
              activeBattle={selectedNavalFleetBattle}
              playerNationId={playerNationId}
              nations={nations}
              territories={territories}
              navalFleetOrderSourceId={navalFleetOrderSourceId}
              onStartNavalFleetOrder={actions.setNavalFleetOrderSourceId}
              onReturnToHomePort={actions.returnNavalFleetToHomePort}
              onDisbandNavalFleet={actions.disbandNavalFleet}
              onClear={() => actions.setSelectedNavalFleetId(null)}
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
              onSetActiveTab={handleSetActiveTab}
              onClose={() => handleSetActiveTab('NONE')}
              openAdvantagesSignal={openAdvantagesSignal}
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
              navalFleets={navalFleets}
              selectedNavalFleetId={selectedNavalFleetId}
              aiCommanderEnabled={aiCommanderEnabled}
              aiCommanderStance={aiCommanderStance}
              aiCommanderScope={aiCommanderScope}
              selectedArmyStackId={selectedArmyStackId}
              onSelectArmyStack={actions.setSelectedArmyStackId}
              onMergeProvinceArmies={actions.mergeProvinceArmies}
              onSplitProvinceArmy={actions.splitProvinceArmy}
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
              onSelectNavalFleet={(id) => {
                actions.setSelectedNavalFleetId(id);
                const fleet = navalFleets.find((f) => f.id === id);
                if (fleet) {
                  setFocusCoordsSignal((prev) => ({
                    coords: fleet.coords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
              onStartNavalFleetOrder={(id) => {
                actions.setSelectedNavalFleetId(id);
                actions.setNavalFleetOrderSourceId(id);
                const fleet = navalFleets.find((f) => f.id === id);
                if (fleet) {
                  setFocusCoordsSignal((prev) => ({
                    coords: fleet.coords,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }
              }}
              onBuildNavalShip={actions.buildNavalShip}
              onModernizeNationalNavy={actions.modernizeNationalNavy}
              onStartBatchMarch={startBatchMarchFromDrawer}
              onGatherAllArmies={actions.gatherAllArmies}
              onToggleAiCommander={actions.toggleAiCommander}
              onSetAiCommanderStance={actions.setAiCommanderStance}
              onSetAiCommanderScope={actions.setAiCommanderScope}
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
              onStartResearchRoute={actions.startResearchRoute}
              onClearResearchQueue={actions.clearResearchQueue}
              onCancelResearch={actions.cancelResearch}
              onToggleAutoResearch={actions.toggleAutoResearch}
              onUpgradeTechAdvantage={actions.upgradeTechAdvantage}
              onUnlockCivilizationLegacy={actions.unlockCivilizationLegacy}
              onInvestInProvinceEconomy={actions.investInProvinceEconomy}
              onUpgradeNationalTaxInfrastructure={
                actions.upgradeNationalTaxInfrastructure
              }
              onInvestInResearchAcademy={actions.investInResearchAcademy}
              onOpenLegacyModal={handleOpenLegacyModal}
              onOpenFullScreenTechTree={handleOpenTechTreeModal}
              onOpenPlayerInvestments={handleOpenPlayerInvestments}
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
            yieldToArmyHud={Boolean(inspectedLandArmy && activeTab === 'NONE' && macroMode === 'NONE')}
            hideCompactOnMobile={Boolean(
              activeTab !== 'NONE' ||
                ((selectedTerritory || selectedSeaArmy || selectedNavalFleet) &&
                  activeTab === 'NONE' &&
                  macroMode === 'NONE') ||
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
              !selectedSeaArmy &&
              !selectedNavalFleet &&
              !showSystemModal &&
              !showTechTreeModal &&
              !showWorldRankingsModal &&
              !showCouncilModal &&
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

          <MultiplayerPartnerHud />
        </>
      )}
    </div>
  );
}

const PORTRAIT_TOUCH_QUERY = '(orientation: portrait) and (pointer: coarse)';

export default function App() {
  const [portraitBlocked, setPortraitBlocked] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PORTRAIT_TOUCH_QUERY).matches
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(PORTRAIT_TOUCH_QUERY);
    const update = () => setPortraitBlocked(query.matches);
    update();
    if (query.addEventListener) {
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  return (
    <GameErrorBoundary>
      <div inert={portraitBlocked} aria-hidden={portraitBlocked || undefined}>
        <GameAppInner portraitBlocked={portraitBlocked} />
        <FullTextTooltipOverlay />
      </div>
      {portraitBlocked && (
        <div role="alert" data-testid="rotate-device-screen" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-4 bg-[#100d09] px-8 text-center text-[#fbf4e4]">
          <span aria-hidden="true" className="text-5xl">↻</span>
          <h1 className="font-display text-xl font-bold text-[#e0b86e]">Telefonunuzu yatay çevirin</h1>
          <p className="max-w-xs text-sm leading-relaxed">Floda yatay ekran için tasarlandı. Devam etmek için cihazınızı yan çevirin ve gerekirse ekran döndürme kilidini kapatın.</p>
          <p className="max-w-xs text-xs text-[#b8a990]">Tek oyunculu oyun bu ekranda duraklar. Çevrim içi oyun devam eder.</p>
        </div>
      )}
    </GameErrorBoundary>
  );
}
