import React, { Suspense, lazy } from 'react';
import { GameStoreState } from '../../store/storeTypes';
import {
  ActiveBattle,
  ActiveWar,
  AiCommanderStance,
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
  WorldNewsEvent,
} from '../../types/game';
import { GameSettings } from '../../engine/gameSettings';
import { WarAnnouncementBanner } from '../hud/WarAnnouncementBanner';
import { WarMoveConfirmationModal } from './WarMoveConfirmationModal';
import { EnemyPeaceDictateModal } from './EnemyPeaceDictateModal';

const CrisisAndNewsModal = lazy(() =>
  import('../CrisisAndNewsModal').then((m) => ({
    default: m.CrisisAndNewsModal,
  }))
);
const SystemAndSaveModal = lazy(() =>
  import('../SystemAndSaveModal').then((m) => ({
    default: m.SystemAndSaveModal,
  }))
);
const UnifiedWarAndPeaceModal = lazy(() =>
  import('./UnifiedWarAndPeaceModal').then((m) => ({
    default: m.UnifiedWarAndPeaceModal,
  }))
);
const CampaignOutcomeModal = lazy(() =>
  import('./CampaignOutcomeModal').then((m) => ({
    default: m.CampaignOutcomeModal,
  }))
);
const NationDiplomacyModal = lazy(() =>
  import('./NationDiplomacyModal').then((m) => ({
    default: m.NationDiplomacyModal,
  }))
);
const WarDeclarationModal = lazy(() =>
  import('./WarDeclarationModal').then((m) => ({
    default: m.WarDeclarationModal,
  }))
);
const SuccessionModal = lazy(() =>
  import('./SuccessionModal').then((m) => ({
    default: m.SuccessionModal,
  }))
);
const TimelapseArchiveModal = lazy(() =>
  import('./TimelapseArchiveModal').then((m) => ({
    default: m.TimelapseArchiveModal,
  }))
);

interface GameModalsLayerProps {
  showBootSplash: boolean;
  isTimelapseActive: boolean;
  screenState: GameScreenState;
  campaignOutcome: 'VICTORY' | 'DEFEAT' | null;
  playerNation: Nation | undefined;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerWars: ActiveWar[];
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  seaArmies: SeaArmy[];
  tick: number;
  gameMode: GameModeId;
  campaignDifficulty: CampaignDifficulty;
  settings: GameSettings;
  soundEnabled: boolean;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  activeCrisis: CrisisEventDefinition | null;
  showNewsDrawer: boolean;
  newsEvents: WorldNewsEvent[];
  activeSuccession: SuccessionEvent | null;
  showSystemModal: boolean;
  showTimelapseArchiveModal: boolean;
  setShowTimelapseArchiveModal: (show: boolean) => void;
  inspectedNationId: string | null;
  setInspectedNationId: (id: string | null) => void;
  activeWarModalId: string | null;
  pendingWarDeclarationTargetId: string | null;
  activeWarAnnouncement: WarAnnouncement | null;
  pendingWarMove: PendingWarMoveRequest | null;
  pendingEnemyPeaceDictate: EnemyPeaceDictateOffer | null;
  actions: GameStoreState;
  onStartTimelapsePlayback: (
    timelapse: CampaignTimelapse,
    title?: string
  ) => void;
  onInspectNation: (nationId: string) => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

export const GameModalsLayer: React.FC<GameModalsLayerProps> = ({
  showBootSplash,
  isTimelapseActive,
  screenState,
  campaignOutcome,
  playerNation,
  playerNationId,
  nations,
  territories,
  relations,
  wars,
  playerWars,
  movements,
  battles,
  seaArmies,
  tick,
  gameMode,
  campaignDifficulty,
  settings,
  soundEnabled,
  aiCommanderEnabled,
  aiCommanderStance,
  activeCrisis,
  showNewsDrawer,
  newsEvents,
  activeSuccession,
  showSystemModal,
  showTimelapseArchiveModal,
  setShowTimelapseArchiveModal,
  inspectedNationId,
  setInspectedNationId,
  activeWarModalId,
  pendingWarDeclarationTargetId,
  activeWarAnnouncement,
  pendingWarMove,
  pendingEnemyPeaceDictate,
  actions,
  onStartTimelapsePlayback,
  onInspectNation,
  onSetActiveTab,
}) => {
  const handleReturnToTitleMenu = () => {
    actions.setSpeed(0);
    setInspectedNationId(null);
    setShowTimelapseArchiveModal(false);
    actions.setScreenState('TITLE_MENU');
  };

  const inActiveCampaignView =
    !showBootSplash && !isTimelapseActive && screenState !== 'TITLE_MENU';

  return (
    <>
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
                onStartTimelapsePlayback(actions.getLiveTimelapseSnapshot())
              }
              onReturnToTitleMenu={handleReturnToTitleMenu}
            />
          )}

        {inActiveCampaignView && (activeCrisis || showNewsDrawer) && (
          <CrisisAndNewsModal
            activeCrisis={activeCrisis}
            onResolveCrisis={actions.resolveCrisis}
            showNewsDrawer={showNewsDrawer}
            onCloseNewsDrawer={() => actions.setShowNewsDrawer(false)}
            newsEvents={newsEvents}
            gameMode={gameMode}
          />
        )}

        {inActiveCampaignView && activeSuccession && (
          <SuccessionModal
            activeSuccession={activeSuccession}
            playerNation={playerNation}
            playerTreasury={playerNation?.treasury ?? 0}
            gameMode={gameMode}
            onResolveChoice={actions.resolveSuccessionChoice}
          />
        )}

        {inActiveCampaignView && showSystemModal && (
          <SystemAndSaveModal
            isOpen={showSystemModal}
            onClose={() => actions.setShowSystemModal(false)}
            settings={settings}
            onUpdateSettings={actions.updateSettings}
            campaignDifficulty={campaignDifficulty}
            soundEnabled={soundEnabled}
            onToggleSound={actions.toggleSound}
            onReturnToTitleMenu={handleReturnToTitleMenu}
            onSaveToSlot={actions.saveToSlot}
            onLoadRecord={actions.loadRecord}
            onWatchCurrentTimelapse={() =>
              onStartTimelapsePlayback(actions.getLiveTimelapseSnapshot())
            }
            onOpenTimelapseArchive={() => setShowTimelapseArchiveModal(true)}
            onPlayTimelapse={onStartTimelapsePlayback}
            onShowToast={actions.showToast}
          />
        )}

        {!showBootSplash && !isTimelapseActive && showTimelapseArchiveModal && (
          <TimelapseArchiveModal
            isOpen={showTimelapseArchiveModal}
            onClose={() => setShowTimelapseArchiveModal(false)}
            onPlayTimelapse={onStartTimelapsePlayback}
            currentCampaignTimelapse={actions.getLiveTimelapseSnapshot()}
            currentCampaignHasLiveSession={screenState !== 'TITLE_MENU'}
            onShowToast={actions.showToast}
          />
        )}

        {inActiveCampaignView && inspectedNationId && (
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
            onSelectInspectedNation={onInspectNation}
            onSelectTerritory={actions.selectTerritory}
            onSetActiveTab={onSetActiveTab}
            onDiplomaticAction={actions.diplomaticAction}
            onPeaceDeal={actions.peaceDeal}
            onOpenWarModal={actions.setActiveWarModalId}
            seaArmies={seaArmies}
          />
        )}

        {inActiveCampaignView &&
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

        {inActiveCampaignView && pendingWarDeclarationTargetId && (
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

      {inActiveCampaignView && (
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

      {inActiveCampaignView && pendingEnemyPeaceDictate && (
        <EnemyPeaceDictateModal
          offer={pendingEnemyPeaceDictate}
          nations={nations}
          territories={territories}
          gameMode={gameMode}
          tick={tick}
          onAccept={actions.acceptEnemyPeaceDictate}
        />
      )}
    </>
  );
};
