/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useMemo, useState } from 'react';
import { TopHudBar } from './components/hud/TopHudBar';
import { WorldEventToastStack } from './components/hud/WorldEventToastStack';
import { CompactLiveEventTicker } from './components/hud/CompactLiveEventTicker';
import { FullTextTooltipOverlay } from './components/hud/FullTextTooltipOverlay';
import { GameErrorBoundary } from './components/GameErrorBoundary';
import { LandscapeGate } from './components/LandscapeGate';
import { CampaignMenuAndModals } from './components/hud/CampaignMenuAndModals';
import { CampaignMapViewport } from './components/hud/CampaignMapViewport';
import { PlayingHudOverlayLayer } from './components/hud/PlayingHudOverlayLayer';
import { PlayingUnlockNotificationsOverlay } from './components/hud/UnlockNotificationBanner';
import { CampaignBottomDock } from './components/hud/CampaignBottomDock';
import { useTimelapsePlayback } from './hooks/useTimelapsePlayback';
import { useMapMacroController } from './hooks/useMapMacroController';
import { useArmyInspection } from './hooks/useArmyInspection';
import { useDiplomacyNotifications } from './hooks/useDiplomacyNotifications';
import { useCampaignBootstrap } from './hooks/useCampaignBootstrap';
import { useGameHudNavigation } from './hooks/useGameHudNavigation';
import { useCampaignAudioAndLifecycle } from './hooks/useCampaignAudioAndLifecycle';
import { useCampaignSessionState } from './hooks/useCampaignSessionState';
import { useCampaignRuntimeLoops } from './hooks/useCampaignRuntimeLoops';
import { useLiveMapPeaceSelection } from './hooks/useLiveMapPeaceSelection';
import { useMultiplayerStore } from './store/useMultiplayerStore';
import { useApplyActiveModTheme } from './hooks/useModProfiles';

function GameAppInner({ portraitBlocked }: { portraitBlocked: boolean }) {
  const [showBootSplash, setShowBootSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1' && !params.get('room');
  });
  useApplyActiveModTheme();
  const mpFocusCoordsSignal = useMultiplayerStore((s) => s.focusCoordsSignal);
  const isLobbyModalOpen = useMultiplayerStore((s) => s.isLobbyModalOpen);
  const isInOnlineMatch = useMultiplayerStore((s) => s.isInOnlineMatch);
  const openMultiplayerLobby = useMultiplayerStore((s) => s.openLobbyModal);
  const { idbReadyVersion, setIdbReadyVersion } =
    useCampaignBootstrap(openMultiplayerLobby);

  const [dismissedIncidents, setDismissedIncidents] = useState<Record<string, number>>({});
  const {
    actions,
    state,
    mostRecentSaveMeta,
    hasSavedGame,
    playerNation,
    playerEconomy,
    playerManpowerCap,
    worldRankings,
    playerWorldRank,
    notificationContext,
    selectedTerritory,
    selectedSeaArmy,
    selectedNavalFleet,
    selectedNavalFleetBattle,
    parchmentAlertSummary,
  } = useCampaignSessionState({
    idbReadyVersion,
    showBootSplash,
    dismissedIncidents,
  });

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

  const {
    redirectMovementId,
    setRedirectMovementId,
    setSelectedArmyInspect,
    inspectedLandArmy,
    handleMapSelectTerritoryWithArmyClear,
    handleSelectMarchingArmy,
    handleSelectProvinceArmy,
    handleSelectSeaArmyWithArmyClear,
    handleSelectNavalFleetWithArmyClear,
  } = useArmyInspection({
    movements: state.movements,
    territories: state.territories,
    activeTab: state.activeTab,
    macroMode,
    setMacroMode,
    handleMapSelectTerritory,
    actions,
  });

  const {
    openAdvantagesSignal,
    showParchmentHub,
    setShowParchmentHub,
    activeConstructionSelection,
    setActiveConstructionSelection,
    zoomCommand,
    handleZoomIn,
    handleZoomOut,
    focusCapitalSignal,
    setFocusCapitalSignal,
    handleFocusCapital,
    focusCoordsSignal,
    focusCoords,
    inspectedNationId,
    setInspectedNationId,
    inspectedNationInitialTab,
    inspectedNationIdRef,
    showLegacyModal,
    setShowLegacyModal,
    showTechTreeModal,
    setShowTechTreeModal,
    showWorldRankingsModal,
    setShowWorldRankingsModal,
    showCouncilModal,
    setShowCouncilModal,
    councilInitialTab,
    setCouncilInitialTab,
    handleSetActiveTab,
    handleSelectScenarioMode,
    handleOpenSystemModal,
    handleOpenNewsDrawer,
    handleInspectNation,
    handleOpenCouncil,
    handleOpenPlayerInvestments,
    handleOpenFormableCivilizations,
    handleShowFormableOnMap,
    handleOpenLegacyModal,
    handleOpenTechTreeModal,
    handleOpenWorldRankings,
    handleOpenAdvantages,
    handleCancelArmyOrder,
    handleDismissToast,
    handleNoop,
    handleQuickBuildTerritory,
  } = useGameHudNavigation({
    screenState: state.screenState,
    activeTab: state.activeTab,
    playerNationId: state.playerNationId,
    territories: state.territories,
    incidentWorldSeed: state.worldSeed,
    pendingWarDeclarationTargetId: state.pendingWarDeclarationTargetId,
    setSelectedArmyInspect,
    setDismissedIncidents,
    actions,
  });

  const { playerWars, diplomacyUnreadCount } = useDiplomacyNotifications({
    wars: state.wars,
    playerNationId: state.playerNationId,
    screenState: state.screenState,
    gameMode: state.gameMode,
    tick: state.tick,
    activeTab: state.activeTab,
    incomingDiplomaticOffer: state.incomingDiplomaticOffer,
    incomingDiplomaticOffers: state.incomingDiplomaticOffers,
  });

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
    screenState: state.screenState,
    gameMode: state.gameMode,
    speed: state.speed,
    features: state.features,
    nations: state.nations,
    territories: state.territories,
    setSpeed: actions.setSpeed,
    showToast: actions.showToast,
    clearInspectedNation: () => setInspectedNationId(null),
  });

  const { isMusicPlaying } = useCampaignAudioAndLifecycle({
    screenState: state.screenState,
    gameMode: state.gameMode,
    speed: state.speed,
    wars: state.wars,
    playerNationId: state.playerNationId,
    settings: state.settings,
    toastMessage: state.toastMessage,
    showToast: actions.showToast,
    isInOnlineMatch,
    mpFocusCoordsSignal,
    focusCoords,
  });

  const { isAutoSaving, autoSaveVerified, saveSplashMode, saveSplashLabel } = useCampaignRuntimeLoops({
    portraitBlocked,
    state,
    actions,
    macroMode,
    setMacroMode,
    setBatchMarchTargetPicking,
    setFocusCapitalSignal,
    inspectedNationId,
    setInspectedNationId,
    inspectedNationIdRef,
    onSetActiveTab: handleSetActiveTab,
  });

  const {
    peaceLiveMapMode,
    setPeaceLiveMapMode,
    peaceMapSelectedIds,
    setPeaceMapSelectedIds,
    isPeaceMapActive,
    handleTogglePeaceMapProvince,
  } = useLiveMapPeaceSelection({
    activeWarModalId: state.activeWarModalId,
    wars: state.wars,
    playerNationId: state.playerNationId,
    nations: state.nations,
    territories: state.territories,
    gameMode: state.gameMode,
    allowEnemyAllianceLand: state.settings.allowEnemyAllianceLand ?? true,
    showToast: actions.showToast,
  });

  const closeParchmentHub = useCallback(() => {
    setShowParchmentHub(false);
    actions.markNewsAsRead();
    const completedBuildingKeys = parchmentAlertSummary.items
      .filter((item) => item.kind === 'BUILDING_COMPLETED')
      .map((item) => item.id.slice('building:'.length));
    if (completedBuildingKeys.length > 0) {
      setDismissedIncidents((prev) => {
        const next = { ...prev };
        for (const key of completedBuildingKeys) {
          next[key] = state.tick;
        }
        return next;
      });
    }
  }, [actions, parchmentAlertSummary.items, setShowParchmentHub, state.tick]);

  const minimapTopSlot = useMemo(
    () =>
      state.screenState !== 'TITLE_MENU' ? (
        <div className="flex flex-col items-end gap-1.5 pointer-events-none">
          <WorldEventToastStack
            key={`${state.worldSeed}:${state.playerNationId}:${state.gameMode}`}
            newsEvents={state.newsEvents} notificationContext={notificationContext}
            toastMessage={state.toastMessage} isDrawerOpen={state.activeTab !== 'NONE'}
            onDismissToast={handleDismissToast} onOpenNewsFeed={handleOpenNewsDrawer}
            unreadNewspaperCount={state.unreadAnnualNewspapers.length}
            latestNewspaperYear={state.unreadAnnualNewspapers[state.unreadAnnualNewspapers.length - 1]?.year ?? state.latestAnnualNewspaper?.year}
            onOpenAnnualNewspaper={actions.openAnnualNewspaperModal}
          />
          {(state.settings.showLiveEventTicker ?? true) && state.activeTab === 'NONE' && (
            <CompactLiveEventTicker
              newsEvents={state.newsEvents} battles={state.battles} navalBattles={state.navalBattles}
              territories={state.territories} nations={state.nations}
              playerNationId={state.playerNationId} tick={state.tick} gameMode={state.gameMode}
              onFocusProvince={(tid, coords) => { actions.setSelectedTerritoryId(tid); if (coords) focusCoords(coords); }}
              onOpenNewsFeed={handleOpenNewsDrawer}
            />
          )}
        </div>
      ) : null,
    [
      state.screenState, state.worldSeed, state.playerNationId, state.gameMode, state.newsEvents,
      state.battles, state.navalBattles, state.territories, state.nations, state.tick,
      state.settings.showLiveEventTicker, notificationContext, state.toastMessage, state.activeTab,
      handleDismissToast, handleOpenNewsDrawer, state.unreadAnnualNewspapers, state.latestAnnualNewspaper,
      actions.openAnnualNewspaperModal, actions.setSelectedTerritoryId, focusCoords,
    ]
  );

  const isPlayingChromeVisible =
    !showBootSplash && !isTimelapseActive && state.screenState !== 'TITLE_MENU';

  return (
    <div
      data-ui-scale={state.settings.uiScale || 'STANDARD'}
      className={`relative w-screen h-[100dvh] overflow-hidden bg-[#060B16] select-none flex flex-col${
        state.activeTab !== 'NONE' ? ' hud-app-drawer-open' : ''
      }${showCouncilModal ? ' hud-council-open' : ''}${
        inspectedNationId ? ' hud-nation-open' : ''
      }`}
    >
      <CampaignMenuAndModals
        showBootSplash={showBootSplash}
        onFinishBootSplash={() => {
          setIdbReadyVersion((v) => v + 1);
          setShowBootSplash(false);
        }}
        isTimelapseActive={isTimelapseActive}
        screenState={state.screenState}
        features={state.features}
        nations={state.nations}
        territories={state.territories}
        gameMode={state.gameMode}
        playerNationId={state.playerNationId}
        campaignDifficulty={state.campaignDifficulty}
        hasSavedGame={hasSavedGame}
        mostRecentSaveMeta={mostRecentSaveMeta}
        settings={state.settings}
        campaignOutcome={state.campaignOutcome}
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        relations={state.relations}
        wars={state.wars}
        playerWars={playerWars}
        movements={state.movements}
        battles={state.battles}
        seaArmies={state.seaArmies}
        tick={state.tick}
        soundEnabled={state.soundEnabled}
        aiCommanderEnabled={state.aiCommanderEnabled}
        aiCommanderStance={state.aiCommanderStance}
        aiCommanderScope={state.aiCommanderScope}
        activeCrisis={state.activeCrisis}
        showNewsDrawer={state.showNewsDrawer}
        latestAnnualNewspaper={state.latestAnnualNewspaper}
        viewingAnnualNewspapers={state.viewingAnnualNewspapers}
        showAnnualNewspaperModal={state.showAnnualNewspaperModal}
        newsEvents={state.newsEvents}
        activeSuccession={state.activeSuccession}
        showSystemModal={state.showSystemModal}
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
        activeWarModalId={state.activeWarModalId}
        peaceLiveMapMode={peaceLiveMapMode}
        peaceMapSelectedIds={peaceMapSelectedIds}
        onPeaceMapSelectedIdsChange={setPeaceMapSelectedIds}
        onTogglePeaceLiveMapMode={setPeaceLiveMapMode}
        pendingWarDeclarationTargetId={state.pendingWarDeclarationTargetId}
        warJustifications={state.warJustifications}
        activeCasusBelliJustificationId={state.activeCasusBelliJustificationId}
        activeWarAnnouncement={state.activeWarAnnouncement}
        pendingWarMove={state.pendingWarMove}
        pendingEnemyPeaceDictate={state.pendingEnemyPeaceDictate}
        toastMessage={state.toastMessage}
        actions={actions}
        onSelectMode={handleSelectScenarioMode}
        onOpenMultiplayer={() => openMultiplayerLobby()}
        onStartTimelapsePlayback={startTimelapsePlayback}
        onInspectNation={handleInspectNation}
        onOpenPlayerInvestments={handleOpenPlayerInvestments}
        onOpenLegacyModal={handleOpenLegacyModal}
        onOpenAdvantages={handleOpenAdvantages}
        onSetActiveTab={handleSetActiveTab}
        onOpenFormableCivilizations={handleOpenFormableCivilizations}
        onShowFormableOnMap={handleShowFormableOnMap}
        onFocusCoords={focusCoords}
        onDismissToast={handleDismissToast}
      />

      {isPlayingChromeVisible && (
        <TopHudBar
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          playerManpowerCap={playerManpowerCap}
          recentRecruitFeedback={state.recentRecruitFeedback}
          activeTab={state.activeTab}
          tick={state.tick}
          hour={state.hour}
          speed={state.speed}
          gameMode={state.gameMode}
          newsCount={0}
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
                    playerWorldRank={playerWorldRank}
          onOpenWorldRankings={handleOpenWorldRankings}
          parchmentAlertCount={parchmentAlertSummary.notificationCount}
          parchmentHasUrgent={parchmentAlertSummary.hasUrgent}
          isParchmentOpen={showParchmentHub}
          onToggleParchment={() => {
            if (showParchmentHub) {
              closeParchmentHub();
            } else {
              setShowParchmentHub(true);
            }
          }}
          showZoomControls={state.settings.showZoomControls}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
        />
      )}

      <CampaignMapViewport
        showBootSplash={showBootSplash}
        isTimelapseActive={isTimelapseActive}
        screenState={state.screenState}
        isLobbyModalOpen={isLobbyModalOpen}
        gameMode={state.gameMode}
        speed={state.speed}
        tick={state.tick}
        settings={state.settings}
        features={state.features}
        territories={state.territories}
        nations={state.nations}
        relations={state.relations}
        wars={state.wars}
        battles={state.battles}
        movements={state.movements}
        pendingWarMove={state.pendingWarMove}
        seaArmies={state.seaArmies}
        navalFleets={state.navalFleets}
        navalBattles={state.navalBattles}
        playerNationId={state.playerNationId}
        selectedTerritoryId={state.selectedTerritoryId}
        selectedArmyStackId={state.selectedArmyStackId}
        selectedMovementId={
          inspectedLandArmy?.kind === 'MARCHING'
            ? inspectedLandArmy.movement.id
            : null
        }
        selectedSeaArmyId={state.selectedSeaArmyId}
        selectedNavalFleetId={state.selectedNavalFleetId}
        multiSelectedTerritoryIds={isPeaceMapActive ? peaceMapSelectedIds : multiSelectedIds}
        highlightTerritoryIds={state.mapHighlightTerritoryIds}
        armyOrderSourceId={state.armyOrderSourceId}
        seaArmyOrderSourceId={state.seaArmyOrderSourceId}
        navalFleetOrderSourceId={state.navalFleetOrderSourceId}
        mapMode={state.mapMode}
        zoomCommand={zoomCommand}
        focusCapitalSignal={focusCapitalSignal}
        focusCoordsSignal={focusCoordsSignal}
        hasBottomSelection={Boolean(
          !isPeaceMapActive &&
            (inspectedLandArmy ||
              selectedTerritory ||
              selectedSeaArmy ||
              selectedNavalFleet) &&
            state.activeTab === 'NONE' &&
            macroMode === 'NONE'
        )}
        minimapTopSlot={minimapTopSlot}
        showConstructionBadgesOnMap={state.activeTab === 'CONSTRUCTION'}
        showRecruitmentBadgesOnMap={
          state.activeTab === 'MILITARY' || macroMode === 'RECRUIT_INFANTRY'
        }
        redirectMovementId={
          inspectedLandArmy?.kind === 'MARCHING' &&
          inspectedLandArmy.movement.id === redirectMovementId
            ? redirectMovementId
            : null
        }
        activeTimelapsePlayback={activeTimelapsePlayback}
        timelapseBaselineBundle={timelapseBaselineBundle}
        projectedTimelapseState={projectedTimelapseState}
        timelapsePlaying={timelapsePlaying}
        timelapseSpeed={timelapseSpeed}
        onToggleTimelapsePlay={toggleTimelapsePlay}
        onRestartTimelapsePlayback={restartTimelapsePlayback}
        onSetTimelapseSpeed={setTimelapseSpeed}
        onSeekTimelapseFrame={seekTimelapseFrame}
        onCloseTimelapsePlayback={closeTimelapsePlayback}
        onQuickBuildTerritory={handleQuickBuildTerritory}
        onSelectTerritory={(id) => {
          if (id && handleTogglePeaceMapProvince(id)) return;
          handleMapSelectTerritoryWithArmyClear(id);
        }}
        onClearRedirectMovement={() => setRedirectMovementId(null)}
        onSelectMarchingArmy={handleSelectMarchingArmy}
        onSelectProvinceArmy={handleSelectProvinceArmy}
        onSelectSeaArmy={handleSelectSeaArmyWithArmyClear}
        onSelectNavalFleet={handleSelectNavalFleetWithArmyClear}
        onCancelArmyOrder={handleCancelArmyOrder}
        onNoop={handleNoop}
        actions={actions}
      >
        {isPlayingChromeVisible && (
          <PlayingHudOverlayLayer
            screenState={state.screenState}
            showBootSplash={showBootSplash}
            isTimelapseActive={isTimelapseActive}
            gameMode={state.gameMode}
            campaignDifficulty={state.campaignDifficulty}
            tick={state.tick}
            settings={state.settings}
            playerNation={playerNation}
            playerNationId={state.playerNationId}
            playerEconomy={playerEconomy}
            playerManpowerCap={playerManpowerCap}
            worldRankings={worldRankings}
            playerWorldRank={playerWorldRank}
            nations={state.nations}
            territories={state.territories} relations={state.relations} wars={state.wars}
            battles={state.battles} movements={state.movements} seaArmies={state.seaArmies}
            navalFleets={state.navalFleets} activeTab={state.activeTab} mapMode={state.mapMode}
            macroMode={macroMode} macroRecruitUnitMode={macroRecruitUnitMode}
            toastMessage={state.toastMessage} multiSelectedIds={multiSelectedIds}
            batchMarchSourceIds={batchMarchSourceIds} batchMarchTargetPicking={batchMarchTargetPicking}
            batchMarchRatio={batchMarchRatio} mapHighlightTerritoryIds={state.mapHighlightTerritoryIds}
            mapHighlightLabel={state.mapHighlightLabel} diplomaticEnvoys={state.diplomaticEnvoys}
            activeCrisis={state.activeCrisis} activeSuccession={state.activeSuccession}
            showSystemModal={state.showSystemModal} showLegacyModal={showLegacyModal}
            showTechTreeModal={showTechTreeModal} activeWarModalId={state.activeWarModalId}
            inspectedNationId={inspectedNationId} pendingWarMove={state.pendingWarMove}
            pendingWarDeclarationTargetId={state.pendingWarDeclarationTargetId}
            showAssimilationModal={state.showAssimilationModal}
            postPeaceAssimilationPrompt={state.postPeaceAssimilationPrompt}
            showParchmentHub={showParchmentHub}
            parchmentAlertSummary={parchmentAlertSummary} isAutoSaving={isAutoSaving}
            autoSaveVerified={autoSaveVerified} saveSplashMode={saveSplashMode}
            saveSplashLabel={saveSplashLabel} inspectedLandArmy={inspectedLandArmy}
            selectedTerritory={selectedTerritory} selectedSeaArmy={selectedSeaArmy}
            selectedNavalFleet={selectedNavalFleet} selectedNavalFleetBattle={selectedNavalFleetBattle}
            selectedSeaArmyId={state.selectedSeaArmyId} selectedNavalFleetId={state.selectedNavalFleetId}
            selectedArmyStackId={state.selectedArmyStackId} armyOrderSourceId={state.armyOrderSourceId}
            seaArmyOrderSourceId={state.seaArmyOrderSourceId} navalFleetOrderSourceId={state.navalFleetOrderSourceId}
            redirectMovementId={redirectMovementId} moveRatio={state.moveRatio}
            aiCommanderEnabled={state.aiCommanderEnabled} aiCommanderStance={state.aiCommanderStance}
            aiCommanderScope={state.aiCommanderScope}
            activeBattleOverviewTerritoryId={state.activeBattleOverviewTerritoryId}
            openAdvantagesSignal={openAdvantagesSignal}
            activeConstructionSelection={activeConstructionSelection}
            onSetShowParchmentHub={setShowParchmentHub}
            onCloseParchmentHub={closeParchmentHub}
            onSetDismissedIncidents={setDismissedIncidents}
            onSetCouncilInitialTab={setCouncilInitialTab}
            onSetShowCouncilModal={setShowCouncilModal}
            onSetActiveConstructionSelection={setActiveConstructionSelection}
            onSetRedirectMovementId={setRedirectMovementId}
            onClearInspectedArmy={() => setSelectedArmyInspect(null)}
            onSetActiveTab={handleSetActiveTab} onFocusCoords={focusCoords}
            onInspectNation={handleInspectNation} onOpenLegacyModal={handleOpenLegacyModal}
            onOpenAdvantages={handleOpenAdvantages} onOpenTechTreeModal={handleOpenTechTreeModal}
            onOpenFormableCivilizations={handleOpenFormableCivilizations}
            onOpenPlayerInvestments={handleOpenPlayerInvestments}
            onActivateMacroMode={activateMacroMode}
            onSetMacroRecruitUnitMode={setMacroRecruitUnitMode}
            onToggleBatchCity={toggleBatchCity} onSetBatchMarchSourceIds={setBatchMarchSourceIds}
            onSelectAllBatchCities={selectAllBatchCities} onSelectReadyBatchCities={selectReadyBatchCities}
            onSelectBorderBatchCities={selectBorderBatchCities} onClearBatchCities={clearBatchCities}
            onSetBatchMarchTargetPicking={setBatchMarchTargetPicking}
            onSetBatchMarchRatio={setBatchMarchRatio} onStartBatchMarch={startBatchMarchFromDrawer}
            onDismissToast={handleDismissToast} actions={actions}
          />
        )}
      </CampaignMapViewport>

      {isPlayingChromeVisible && (
        <CampaignBottomDock
          screenState={state.screenState} activeTab={state.activeTab} macroMode={macroMode}
          playerNation={playerNation} playerNationId={state.playerNationId} territories={state.territories}
          wars={state.wars} movements={state.movements} speed={state.speed}
          diplomacyUnreadCount={diplomacyUnreadCount} inspectedLandArmy={inspectedLandArmy}
          selectedTerritory={selectedTerritory} selectedSeaArmy={selectedSeaArmy}
          selectedNavalFleet={selectedNavalFleet} inspectedNationId={inspectedNationId}
          supplyOveragePct={playerEconomy.nationalSupply?.overagePct ?? 0} supplyActiveTroops={playerEconomy.nationalSupply?.activeTroops ?? 0} supplyCapacity={playerEconomy.nationalSupply?.totalCapacity ?? 0}
          supplyUpkeepSurchargePct={playerEconomy.nationalSupply?.upkeepSurchargePct ?? 0} isInOnlineMatch={isInOnlineMatch}
          showSystemModal={state.showSystemModal} showTechTreeModal={showTechTreeModal}
          showWorldRankingsModal={showWorldRankingsModal} showCouncilModal={showCouncilModal}
          activeCrisis={state.activeCrisis} activeSuccession={state.activeSuccession}
          pendingWarMove={state.pendingWarMove} dynamicWarMusic={state.settings.dynamicWarMusic ?? true}
          onUpdateSettings={actions.updateSettings} onSetActiveTab={handleSetActiveTab}
          onSelectTerritory={handleMapSelectTerritoryWithArmyClear} onFocusCapital={handleFocusCapital}
          onSetSpeed={actions.setSpeed}
        />
      )}
      {isPlayingChromeVisible && <PlayingUnlockNotificationsOverlay />}
    </div>
  );
}

export default function App() {
  return (
    <GameErrorBoundary>
      <LandscapeGate>
        {(portraitBlocked) => (
          <>
            <GameAppInner portraitBlocked={portraitBlocked} />
            <FullTextTooltipOverlay />
          </>
        )}
      </LandscapeGate>
    </GameErrorBoundary>
  );
}
