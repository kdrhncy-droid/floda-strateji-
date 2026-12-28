import React, { Suspense } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { GameStoreState } from '../../store/storeTypes';
import {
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
import type { GeoCountryFeature } from '../../engine/core/worldTypes';
import { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { GameSettings } from '../../engine/gameSettings';
import { WarAnnouncementBanner } from '../hud/WarAnnouncementBanner';
import { WarMoveConfirmationModal } from './WarMoveConfirmationModal';
import { EnemyPeaceDictateModal } from './EnemyPeaceDictateModal';
import { useGameStore } from '../../store/useGameStore';
import { CasusBelliChoiceModal } from './CasusBelliChoiceModal';
import { PeaceConquestSummaryModal } from './PeaceConquestSummaryModal';

import { CrisisAndNewsModal } from '../CrisisAndNewsModal';
import { AnnualNewspaperModal } from './AnnualNewspaperModal';
import { SystemAndSaveModal } from '../SystemAndSaveModal';
import { UnifiedWarAndPeaceModal } from './UnifiedWarAndPeaceModal';
import { NationDiplomacyModal } from './NationDiplomacyModal';
import { WarDeclarationModal } from './WarDeclarationModal';
import { LegacyFullscreenModal } from './LegacyFullscreenModal';
import { FullScreenTechTreeModal } from './FullScreenTechTreeModal';
import { WorldRankingsModal } from './WorldRankingsModal';
import { AoH3CouncilModal } from './AoH3CouncilModal';
import { NationalFocusTreeModal } from './NationalFocusTreeModal';
import { IncomingMilitaryAidModal } from './IncomingMilitaryAidModal';

const CampaignOutcomeModal = lazyWithRetry(() =>
  import('./CampaignOutcomeModal').then((m) => ({
    default: m.CampaignOutcomeModal,
  }))
);
const SuccessionModal = lazyWithRetry(() =>
  import('./SuccessionModal').then((m) => ({
    default: m.SuccessionModal,
  }))
);
const TimelapseArchiveModal = lazyWithRetry(() =>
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
  playerEconomy: NationEconomyBreakdown;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  features?: GeoCountryFeature[];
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
  aiCommanderScope?: AiCommanderDomainScope;
  activeCrisis: CrisisEventDefinition | null;
  showNewsDrawer: boolean;
  latestAnnualNewspaper?: AnnualNewspaperEdition | null;
  viewingAnnualNewspapers?: AnnualNewspaperEdition[];
  showAnnualNewspaperModal?: boolean;
  newsEvents: WorldNewsEvent[];
  activeSuccession: SuccessionEvent | null;
  showSystemModal: boolean;
  showTimelapseArchiveModal: boolean;
  setShowTimelapseArchiveModal: (show: boolean) => void;
  inspectedNationId: string | null;
  inspectedNationInitialTab?:
    | 'INVESTMENTS'
    | 'OVERVIEW'
    | 'DIPLOMACY'
    | 'ECONOMY'
    | 'FORMABLES';
  setInspectedNationId: (id: string | null) => void;
  showLegacyModal: boolean;
  setShowLegacyModal: (show: boolean) => void;
  showTechTreeModal: boolean;
  setShowTechTreeModal: (show: boolean) => void;
  showWorldRankingsModal?: boolean;
  setShowWorldRankingsModal?: (show: boolean) => void;
  showCouncilModal?: boolean;
  councilInitialTab?: 'COUNCIL' | 'INVESTMENTS' | 'MORE';
  setShowCouncilModal?: (show: boolean) => void;
  playerWorldRank?: number;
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
  actions: GameStoreState;
  onStartTimelapsePlayback: (
    timelapse: CampaignTimelapse,
    title?: string
  ) => void;
  onInspectNation: (nationId: string) => void;
  onOpenPlayerInvestments: () => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages?: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onOpenFormableCivilizations?: () => void;
  onShowFormableOnMap?: (
    territoryIds: string[],
    label: string,
    focusTerritoryId?: string
  ) => void;
  toastMessage?: string | null;
  onDismissToast?: () => void;
}

export const GameModalsLayer: React.FC<GameModalsLayerProps> = ({
  showBootSplash,
  isTimelapseActive,
  screenState,
  campaignOutcome,
  playerNation,
  playerEconomy,
  playerNationId,
  nations,
  territories,
  features = [],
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
  aiCommanderScope = 'BOTH',
  activeCrisis,
  showNewsDrawer,
  latestAnnualNewspaper = null,
  viewingAnnualNewspapers = [],
  showAnnualNewspaperModal = false,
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
  showWorldRankingsModal = false,
  setShowWorldRankingsModal,
  showCouncilModal = false,
  councilInitialTab = 'COUNCIL',
  setShowCouncilModal,
  playerWorldRank = 1,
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
  actions,
  onStartTimelapsePlayback,
  onInspectNation,
  onOpenPlayerInvestments,
  onOpenLegacyModal,
  onOpenAdvantages,
  onSetActiveTab,
  onOpenFormableCivilizations,
  onShowFormableOnMap,
  toastMessage,
  onDismissToast,
}) => {
  const handleReturnToTitleMenu = () => {
    actions.setSpeed(0);
    setInspectedNationId(null);
    setShowLegacyModal(false);
    setShowTechTreeModal(false);
    setShowWorldRankingsModal?.(false);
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
            onOpenAnnualNewspaper={actions.openAnnualNewspaperModal}
            newsEvents={newsEvents}
            gameMode={gameMode}
          />
        )}

        {inActiveCampaignView &&
          showAnnualNewspaperModal &&
          latestAnnualNewspaper && (
            <AnnualNewspaperModal
              edition={latestAnnualNewspaper}
              editions={viewingAnnualNewspapers}
              isOpen={showAnnualNewspaperModal}
              playerNationId={playerNationId}
              nations={nations}
              onClose={actions.closeAnnualNewspaperModal}
              onInspectNation={onInspectNation}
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

        {inActiveCampaignView && showCouncilModal && playerNation && (
          <AoH3CouncilModal
            playerNation={playerNation}
            nations={nations}
            territories={territories}
            relations={relations}
            wars={wars}
            movements={movements}
            playerEconomy={playerEconomy}
            tick={tick}
            gameMode={gameMode}
            playerWorldRank={playerWorldRank}
            initialTab={councilInitialTab}
            onClose={() => setShowCouncilModal?.(false)}
            onHireCourtAdvisor={actions.hireCourtAdvisor}
            onPromoteCourtAdvisor={actions.promoteCourtAdvisor}
            onDismissCourtAdvisor={actions.dismissCourtAdvisor}
            onSetBattleDoctrine={actions.setBattleDoctrine}
            onChangeStateReligion={actions.changeStateReligion}
            onChangeIdeology={actions.changeIdeology}
            onStartMissionary={actions.startMissionary}
            onEnactReform={actions.enactReform}
            onFormEmpire={actions.formEmpire}
            onUpgradeNationalTaxInfrastructure={
              actions.upgradeNationalTaxInfrastructure
            }
            onInvestInResearchAcademy={actions.investInResearchAcademy}
            onInvestInMilitaryAcademy={actions.investInMilitaryAcademy}
            onInvestInLogisticsMobilization={
              actions.investInLogisticsMobilization
            }
            onInvestInCapitalDevelopment={actions.investInCapitalDevelopment}
            onInvestInJusticePalace={actions.investInJusticePalace}
            onInvestInConstructionOffice={actions.investInConstructionOffice}
            onOpenTechTree={() => setShowTechTreeModal(true)}
            onOpenLegacyModal={onOpenLegacyModal}
            onOpenAdvantages={() => {
              if (onOpenAdvantages) {
                onOpenAdvantages();
              } else {
                onSetActiveTab('GOVERNMENT');
              }
            }}
            onOpenReformsDrawer={() => onSetActiveTab('GOVERNMENT')}
            onOpenWorldRankings={() => setShowWorldRankingsModal?.(true)}
            onFocusTerritory={(tid) => {
              setShowCouncilModal?.(false);
              actions.selectTerritory(tid);
            }}
            onInspectNation={onInspectNation}
            onOpenWarModal={actions.setActiveWarModalId}
            onOpenDiplomacyDrawer={() => onSetActiveTab('DIPLOMACY')}
            onOpenPlayerDiplomacyModal={() => {
              setShowCouncilModal?.(false);
              setInspectedNationId(playerNation.id);
            }}
            onOpenFormableCivilizations={onOpenFormableCivilizations}
          />
        )}

        {inActiveCampaignView && inspectedNationId && (
          <NationDiplomacyModal
            isOpen={Boolean(inspectedNationId)}
            inspectedNationId={inspectedNationId}
            initialTab={inspectedNationInitialTab}
            playerNationId={playerNationId}
            nations={nations}
            territories={territories}
            relations={relations}
            wars={wars}
            battles={battles}
            movements={movements}
            tick={tick}
            gameMode={gameMode}
            campaignDifficulty={campaignDifficulty}
            aiCommanderEnabled={aiCommanderEnabled}
            aiCommanderStance={aiCommanderStance}
            aiCommanderScope={aiCommanderScope}
            isPlayerAtWar={playerWars.length > 0}
            onToggleAiCommander={actions.toggleAiCommander}
            onSetAiCommanderStance={actions.setAiCommanderStance}
            onSetAiCommanderScope={actions.setAiCommanderScope}
            onClose={() => setInspectedNationId(null)}
            onSelectInspectedNation={onInspectNation}
            onSelectTerritory={actions.selectTerritory}
            onSetActiveTab={onSetActiveTab}
            onDiplomaticAction={actions.diplomaticAction}
            onSendMilitaryAid={actions.sendMilitaryAid}
            onPeaceDeal={actions.peaceDeal}
            onOpenWarModal={actions.setActiveWarModalId}
            onUpgradeNationalTaxInfrastructure={
              actions.upgradeNationalTaxInfrastructure
            }
            onInvestInResearchAcademy={actions.investInResearchAcademy}
            onInvestInMilitaryAcademy={actions.investInMilitaryAcademy}
            onInvestInLogisticsMobilization={
              actions.investInLogisticsMobilization
            }
            onInvestInCapitalDevelopment={actions.investInCapitalDevelopment}
            onInvestInJusticePalace={actions.investInJusticePalace}
            onInvestInConstructionOffice={actions.investInConstructionOffice}
            onOpenLegacyModal={onOpenLegacyModal}
            onFormCivilization={actions.formCivilization}
            onShowFormableOnMap={onShowFormableOnMap}
            seaArmies={seaArmies}
            landscapeLayout={settings.inspectedNationLandscapeLayout || 'HALF'}
            onChangeLandscapeLayout={(layout) =>
              actions.updateSettings({ inspectedNationLandscapeLayout: layout })
            }
            toastMessage={toastMessage}
            onDismissToast={onDismissToast}
          />
        )}

        {inActiveCampaignView && showLegacyModal && (
          <LegacyFullscreenModal
            isOpen={showLegacyModal}
            playerNation={playerNation}
            territories={territories}
            onClose={() => setShowLegacyModal(false)}
            onUnlockCivilizationLegacy={actions.unlockCivilizationLegacy}
            onOpenPermanentInvestments={onOpenPlayerInvestments}
          />
        )}

        {inActiveCampaignView && showTechTreeModal && (
          <FullScreenTechTreeModal
            isOpen={showTechTreeModal}
            playerNation={playerNation}
            playerEconomy={playerEconomy}
            gameMode={gameMode}
            tick={tick}
            onClose={() => setShowTechTreeModal(false)}
            onStartResearch={actions.startResearch}
            onStartResearchRoute={actions.startResearchRoute}
            onClearResearchQueue={actions.clearResearchQueue}
            onCancelResearch={actions.cancelResearch}
            onToggleAutoResearch={actions.toggleAutoResearch}
            onUpdateBudget={actions.updateBudget}
            onOpenAdvantages={() => {
              setShowTechTreeModal(false);
              if (onOpenAdvantages) {
                onOpenAdvantages();
              } else {
                onSetActiveTab('GOVERNMENT');
              }
            }}
          />
        )}

        {inActiveCampaignView && showWorldRankingsModal && playerNation && (
          <WorldRankingsModal
            isOpen={showWorldRankingsModal}
            playerNation={playerNation}
            nations={nations}
            territories={territories}
            movements={movements}
            gameMode={gameMode}
            onClose={() => setShowWorldRankingsModal?.(false)}
            onInspectNation={onInspectNation}
            onSelectTerritory={actions.selectTerritory}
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
              features={features}
              relations={relations}
              movements={movements}
              battles={battles}
              seaArmies={seaArmies}
              tick={tick}
              gameMode={gameMode}
              settings={settings}
              onSelectWar={actions.setActiveWarModalId}
              onClose={() => actions.setActiveWarModalId(null)}
              onCallAllyToWar={actions.callAllyToWar}
              onResolvePeaceConference={actions.resolvePeaceConference}
              liveMapMode={peaceLiveMapMode}
              externalSelectedIds={peaceMapSelectedIds}
              onExternalSelectedIdsChange={onPeaceMapSelectedIdsChange}
              onToggleLiveMapMode={onTogglePeaceLiveMapMode}
              toastMessage={toastMessage}
              onDismissToast={onDismissToast}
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
            warJustifications={warJustifications}
            tick={tick}
            onClose={() => actions.openWarDeclarationModal(null)}
            onStartWarJustification={actions.startWarJustification}
            onOpenCasusBelliChoice={actions.openCasusBelliChoice}
            onCancelWarJustification={actions.cancelWarJustification}
            onInsultTarget={(nationId) => actions.diplomaticAction(nationId, 'INSULT')}
          />
        )}
      </Suspense>

      {inActiveCampaignView && activeCasusBelliJustificationId && (
        <CasusBelliChoiceModal
          justification={
            warJustifications.find(
              (j) =>
                j.id === activeCasusBelliJustificationId &&
                j.attackerId === playerNationId
            ) ?? null
          }
          nations={nations}
          relations={relations}
          territories={territories}
          onSelectOption={actions.executeJustifiedWarDeclaration}
          onDefer={() => actions.openCasusBelliChoice(null)}
          onCancelJustification={actions.cancelWarJustification}
        />
      )}

      {!showBootSplash && !isTimelapseActive && screenState === 'PLAYING' && activeWarAnnouncement && (
        <WarAnnouncementBanner
          announcement={activeWarAnnouncement}
          playerNationId={playerNationId}
          nations={nations}
          onDismiss={actions.dismissWarAnnouncement}
        />
      )}

      {inActiveCampaignView && pendingWarMove && (
        <WarMoveConfirmationModal
          pendingWarMove={pendingWarMove}
          playerNationId={playerNationId}
          nations={nations}
          territories={territories}
          relations={relations}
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

export function PeaceConquestSummaryHost({
  onOpenAssimilation,
  onOpenDiplomacy,
}: {
  onOpenAssimilation: () => void;
  onOpenDiplomacy: () => void;
}) {
  const summary = useGameStore((s) => s.peaceConquestSummary);
  const dismiss = useGameStore((s) => s.dismissPeaceConquestSummary);
  return (
    <PeaceConquestSummaryModal
      summary={summary}
      onClose={dismiss}
      onOpenAssimilation={onOpenAssimilation}
      onOpenDiplomacy={onOpenDiplomacy}
    />
  );
}

export function FocusTreeModalHost() {
  const isOpen = useGameStore((s) => s.showFocusTreeModal);
  const setOpen = useGameStore((s) => s.setShowFocusTreeModal);
  const playerNationId = useGameStore((s) => s.playerNationId);
  const playerNation = useGameStore((s) => s.nations[playerNationId]);
  const gameMode = useGameStore((s) => s.gameMode);
  const startNationalFocus = useGameStore((s) => s.startNationalFocus);

  return (
    <NationalFocusTreeModal
      isOpen={isOpen}
      playerNation={playerNation}
      gameMode={gameMode}
      onClose={() => setOpen(false)}
      onStartNationalFocus={startNationalFocus}
    />
  );
}

export function IncomingMilitaryAidHost() {
  const offers = useGameStore((s) => s.pendingMilitaryAidOffers);
  const respond = useGameStore((s) => s.respondToMilitaryAidOffer);
  const current = offers[0] ?? null;
  if (!current) return null;
  return (
    <IncomingMilitaryAidModal
      offer={current}
      queueLength={offers.length}
      onRespond={respond}
    />
  );
}
