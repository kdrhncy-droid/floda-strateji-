import type { Dispatch, SetStateAction } from 'react';
import type {
  ActiveBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  AnnualNewspaperEdition,
  ArmyMovement,
  BottomDrawerTab,
  CampaignDifficulty,
  CampaignTimelapse,
  CrisisEventDefinition,
  DiplomaticRelation,
  EnemyPeaceDictateOffer,
  GameModeId,
  GameScreenState,
  Nation,
  PendingWarMoveRequest,
  SeaArmy,
  SuccessionEvent,
  Territory,
  WarAnnouncement,
  WarJustification,
  WorldNewsEvent,
} from '../../types/game';
import type { GeoCountryFeature } from '../../engine/worldBuilder';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { GameSettings } from '../../engine/gameSettings';
import type { SaveSlotMetadata } from '../../services/saveManager';
import type { GameStoreState } from '../../store/storeTypes';
import { prewarmScenarioWorldsInWorker } from '../../workers/worldWorkerClient';
import { LoadingSplashScreen } from '../LoadingSplashScreen';
import { TitleMenuModal } from '../TitleMenuModal';
import { MultiplayerLobbyModal } from '../modals/MultiplayerLobbyModal';
import {
  GameModalsLayer,
  PeaceConquestSummaryHost,
  FocusTreeModalHost,
  IncomingMilitaryAidHost,
} from '../modals/GameModalsLayer';
import { SandboxToolkitModal } from '../modals/SandboxToolkitModal';
import { UnitDesignerModalHost } from '../modals/unitDesigner/UnitDesignerModal';
import { StraitTransitConfirmModal } from '../modals/StraitTransitConfirmModal';
import { AiInterventionAndSanctionModal } from '../modals/diplomacy/AiInterventionAndSanctionModal';

export interface CampaignMenuAndModalsProps {
  showBootSplash: boolean;
  onFinishBootSplash: () => void;
  isTimelapseActive: boolean;
  screenState: GameScreenState;
  features: GeoCountryFeature[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  playerNationId: string;
  campaignDifficulty: CampaignDifficulty;
  hasSavedGame: boolean;
  mostRecentSaveMeta: SaveSlotMetadata | null;
  settings: GameSettings;
  campaignOutcome: 'VICTORY' | 'DEFEAT' | null;
  playerNation: Nation | undefined;
  playerEconomy: NationEconomyBreakdown;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerWars: ActiveWar[];
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  seaArmies: SeaArmy[];
  tick: number;
  soundEnabled: boolean;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope: AiCommanderDomainScope;
  activeCrisis: CrisisEventDefinition | null;
  showNewsDrawer: boolean;
  latestAnnualNewspaper: AnnualNewspaperEdition | null;
  viewingAnnualNewspapers: AnnualNewspaperEdition[];
  showAnnualNewspaperModal: boolean;
  newsEvents: WorldNewsEvent[];
  activeSuccession: SuccessionEvent | null;
  showSystemModal: boolean;
  showTimelapseArchiveModal: boolean;
  setShowTimelapseArchiveModal: (show: boolean) => void;
  inspectedNationId: string | null;
  inspectedNationInitialTab: 'INVESTMENTS' | 'OVERVIEW' | 'FORMABLES';
  setInspectedNationId: Dispatch<SetStateAction<string | null>>;
  showLegacyModal: boolean;
  setShowLegacyModal: Dispatch<SetStateAction<boolean>>;
  showTechTreeModal: boolean;
  setShowTechTreeModal: Dispatch<SetStateAction<boolean>>;
  showWorldRankingsModal: boolean;
  setShowWorldRankingsModal: Dispatch<SetStateAction<boolean>>;
  showCouncilModal: boolean;
  councilInitialTab: 'COUNCIL' | 'INVESTMENTS' | 'MORE';
  setShowCouncilModal: Dispatch<SetStateAction<boolean>>;
  playerWorldRank: number;
  activeWarModalId: string | null;
  peaceLiveMapMode?: boolean;
  peaceMapSelectedIds?: string[];
  onPeaceMapSelectedIdsChange?: (ids: string[]) => void;
  onTogglePeaceLiveMapMode?: (live: boolean) => void;
  pendingWarDeclarationTargetId: string | null;
  warJustifications: WarJustification[];
  activeCasusBelliJustificationId: string | null;
  activeWarAnnouncement: WarAnnouncement | null;
  pendingWarMove: PendingWarMoveRequest | null;
  pendingEnemyPeaceDictate: EnemyPeaceDictateOffer | null;
  toastMessage: string | null;
  actions: GameStoreState;
  onSelectMode: (mode: GameModeId) => void;
  onOpenMultiplayer: () => void;
  onStartTimelapsePlayback: (timelapse: CampaignTimelapse, title?: string) => void;
  onInspectNation: (nationId: string) => void;
  onOpenPlayerInvestments: () => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onOpenFormableCivilizations: () => void;
  onShowFormableOnMap: (
    territoryIds: string[],
    label: string,
    focusTerritoryId?: string
  ) => void;
  onFocusCoords?: (coords: [number, number]) => void;
  onDismissToast: () => void;
}

/** Coordinates the boot splash, title menu, multiplayer lobby, and campaign modal stack. */
export function CampaignMenuAndModals({
  showBootSplash,
  onFinishBootSplash,
  isTimelapseActive,
  screenState,
  features,
  nations,
  territories,
  gameMode,
  playerNationId,
  campaignDifficulty,
  hasSavedGame,
  mostRecentSaveMeta,
  settings,
  campaignOutcome,
  playerNation,
  playerEconomy,
  relations,
  wars,
  playerWars,
  movements,
  battles,
  seaArmies,
  tick,
  soundEnabled,
  aiCommanderEnabled,
  aiCommanderStance,
  aiCommanderScope,
  activeCrisis,
  showNewsDrawer,
  latestAnnualNewspaper,
  viewingAnnualNewspapers,
  showAnnualNewspaperModal,
  newsEvents,
  activeSuccession,
  showSystemModal,
  showTimelapseArchiveModal,
  setShowTimelapseArchiveModal,
  inspectedNationId,
  inspectedNationInitialTab,
  setInspectedNationId,
  showLegacyModal,
  setShowLegacyModal,
  showTechTreeModal,
  setShowTechTreeModal,
  showWorldRankingsModal,
  setShowWorldRankingsModal,
  showCouncilModal,
  councilInitialTab,
  setShowCouncilModal,
  playerWorldRank,
  activeWarModalId,
  peaceLiveMapMode,
  peaceMapSelectedIds,
  onPeaceMapSelectedIdsChange,
  onTogglePeaceLiveMapMode,
  pendingWarDeclarationTargetId,
  warJustifications,
  activeCasusBelliJustificationId,
  activeWarAnnouncement,
  pendingWarMove,
  pendingEnemyPeaceDictate,
  toastMessage,
  actions,
  onSelectMode,
  onFocusCoords,
  onOpenMultiplayer,
  onStartTimelapsePlayback,
  onInspectNation,
  onOpenPlayerInvestments,
  onOpenLegacyModal,
  onOpenAdvantages,
  onSetActiveTab,
  onOpenFormableCivilizations,
  onShowFormableOnMap,
  onDismissToast,
}: CampaignMenuAndModalsProps) {
  const inActiveCampaignView =
    !showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU';
  const hasOpenPropModal = Boolean(
    (!isTimelapseActive && screenState === 'VICTORY_SUMMARY' && campaignOutcome && playerNation) ||
      (!showBootSplash && !isTimelapseActive && showTimelapseArchiveModal) ||
      (inActiveCampaignView &&
        (activeCrisis ||
          showNewsDrawer ||
          (showAnnualNewspaperModal && latestAnnualNewspaper) ||
          activeSuccession ||
          showSystemModal ||
          (showCouncilModal && playerNation) ||
          inspectedNationId ||
          showLegacyModal ||
          showTechTreeModal ||
          (showWorldRankingsModal && playerNation) ||
          activeWarModalId ||
          pendingWarDeclarationTargetId ||
          activeCasusBelliJustificationId ||
          activeWarAnnouncement ||
          pendingWarMove ||
          pendingEnemyPeaceDictate))
  );

  return (
    <>
      {showBootSplash && (
        <LoadingSplashScreen
          features={features}
          nations={nations}
          onComplete={() => {
            onFinishBootSplash();
            prewarmScenarioWorldsInWorker([
              'EMPIRES_1512',
              'EMPIRES_1683',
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
          onSelectMode={onSelectMode}
          onSelectNation={actions.selectPlayerNation}
          onFocusCoords={onFocusCoords}
          onSelectDifficulty={actions.setCampaignDifficulty}
          onStartNewGame={actions.startNewGame}
          onLoadSavedGame={actions.loadMostRecentSave}
          onLoadSaveRecord={actions.loadRecord}
          onPlayTimelapse={onStartTimelapsePlayback}
          onShowToast={actions.showToast}
          onOpenMultiplayer={onOpenMultiplayer}
        />
      )}

      <MultiplayerLobbyModal />
      <SandboxToolkitModal />

      {inActiveCampaignView && <StraitTransitConfirmModal hidden={isTimelapseActive} />}
      {inActiveCampaignView && <AiInterventionAndSanctionModal />}
      {inActiveCampaignView && (
        <PeaceConquestSummaryHost
          onOpenAssimilation={actions.openPostPeaceAssimilationScreen}
          onOpenDiplomacy={() => onSetActiveTab('DIPLOMACY')}
        />
      )}
      {inActiveCampaignView && <FocusTreeModalHost />}
      {inActiveCampaignView && <UnitDesignerModalHost />}
      {inActiveCampaignView && <IncomingMilitaryAidHost />}

      {hasOpenPropModal && (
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
        peaceLiveMapMode={peaceLiveMapMode}
        peaceMapSelectedIds={peaceMapSelectedIds}
        onPeaceMapSelectedIdsChange={onPeaceMapSelectedIdsChange}
        onTogglePeaceLiveMapMode={onTogglePeaceLiveMapMode}
        pendingWarDeclarationTargetId={pendingWarDeclarationTargetId}
        warJustifications={warJustifications}
        activeCasusBelliJustificationId={activeCasusBelliJustificationId}
        activeWarAnnouncement={activeWarAnnouncement}
        pendingWarMove={pendingWarMove}
        pendingEnemyPeaceDictate={pendingEnemyPeaceDictate}
        actions={actions}
        onStartTimelapsePlayback={onStartTimelapsePlayback}
        onInspectNation={onInspectNation}
        onOpenPlayerInvestments={onOpenPlayerInvestments}
        onOpenLegacyModal={onOpenLegacyModal}
        onOpenAdvantages={onOpenAdvantages}
        onSetActiveTab={onSetActiveTab}
        onOpenFormableCivilizations={onOpenFormableCivilizations}
        onShowFormableOnMap={onShowFormableOnMap}
        toastMessage={toastMessage}
        onDismissToast={onDismissToast}
      />
      )}
    </>
  );
}
