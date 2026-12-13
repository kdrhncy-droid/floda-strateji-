import type { Dispatch, SetStateAction } from 'react';
import type {
  ActiveBattle, ActiveNavalBattle, ActiveWar, AiCommanderDomainScope, AiCommanderStance,
  ArmyMovement, BottomDrawerTab, BuildingType, CampaignDifficulty, CrisisEventDefinition,
  DiplomaticEnvoy, DiplomaticRelation, GameModeId, GameScreenState, MapMode, Nation,
  NavalFleet, PendingWarMoveRequest, PostPeaceAssimilationPrompt, SeaArmy, SuccessionEvent, Territory,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { NationPowerRankingEntry } from '../../engine/worldRankings';
import type { BatchRecruitUnitMode } from '../../engine/empireAndArmyActions';
import type { GameSettings } from '../../engine/gameSettings';
import type { GameStoreState } from '../../store/storeTypes';
import type { ConstructionSelectionTarget } from '../drawers/drawerTypes';
import { useGameStore } from '../../store/useGameStore';
import { sound } from '../../utils/soundEngine';
import { AoH3SelectionChips } from './AoH3SelectionChips';
import {
  ImperialParchmentHub,
  type ParchmentAlertSummary,
} from './ImperialParchmentHub';
import { MapModePillBar, type MapMacroMode } from './MapModePillBar';
import type { InspectedLandArmy } from './SelectedArmyHudBar';
import { LiveWarHudBadges } from './AoH3OutlinerWidget';
import { CompactRightAlertTray } from './CompactRightAlertTray';
import { ProductionQueueHudWidget } from './ProductionQueueHudWidget';
import { ActiveBattleList } from './ActiveBattleList';
import { ManpowerInvestmentModal } from '../modals/ManpowerInvestmentModal';
import { AutoSaveSplashOverlay } from '../modals/AutoSaveSplashOverlay';
import { AssimilationManagementModal } from '../modals/PostPeaceAssimilationModal';
import { SelectionHudBars } from './SelectionHudBars';
import { CampaignDrawersHost } from './CampaignDrawersHost';
import { HOI4_HYBRID_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { AoH3TopLeftFlagNotifications } from './AoH3TopLeftFlagNotifications';
import { ModernHudFeaturesLayer } from './ModernHudFeaturesLayer';
import { Hoi4HybridHudLayer } from './hoi4/Hoi4HybridHudLayer';
import { PlayingUnlockNotificationsOverlay } from './UnlockNotificationBanner';

export interface PlayingHudOverlayLayerProps {
  screenState: GameScreenState;
  showBootSplash: boolean;
  isTimelapseActive: boolean;
  gameMode: GameModeId;
  campaignDifficulty: CampaignDifficulty;
  tick: number;
  settings: GameSettings;
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap: number;
  worldRankings?: NationPowerRankingEntry[];
  playerWorldRank: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  activeTab: BottomDrawerTab;
  mapMode: MapMode;
  macroMode: MapMacroMode;
  macroRecruitUnitMode: BatchRecruitUnitMode;
  toastMessage: string | null;
  multiSelectedIds?: string[];
  batchMarchSourceIds: string[];
  batchMarchTargetPicking: boolean;
  batchMarchRatio: number;
  mapHighlightTerritoryIds: string[];
  mapHighlightLabel: string | null;
  diplomaticEnvoys: DiplomaticEnvoy[];
  activeCrisis: CrisisEventDefinition | null;
  activeSuccession: SuccessionEvent | null;
  showSystemModal: boolean;
  showLegacyModal: boolean;
  showTechTreeModal: boolean;
  activeWarModalId: string | null;
  inspectedNationId: string | null;
  pendingWarMove: PendingWarMoveRequest | null;
  pendingWarDeclarationTargetId: string | null;
  showAssimilationModal: boolean;
  postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | null;
  showManpowerModal: boolean;
  showParchmentHub: boolean;
  parchmentAlertSummary: ParchmentAlertSummary;
  isAutoSaving: boolean;
  autoSaveVerified: boolean;
  saveSplashMode?: 'AUTO' | 'MANUAL';
  saveSplashLabel?: string | null;
  inspectedLandArmy: InspectedLandArmy | null;
  selectedTerritory: Territory | null;
  selectedSeaArmy: SeaArmy | null;
  selectedNavalFleet: NavalFleet | null;
  selectedNavalFleetBattle: ActiveNavalBattle | null;
  selectedSeaArmyId: string | null;
  selectedNavalFleetId: string | null;
  selectedArmyStackId: string | null;
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  redirectMovementId: string | null;
  moveRatio: number;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope: AiCommanderDomainScope;
  activeBattleOverviewTerritoryId: string | null;
  openAdvantagesSignal: number;
  activeConstructionSelection: ConstructionSelectionTarget;
  onSetShowParchmentHub: Dispatch<SetStateAction<boolean>>;
  onSetDismissedIncidents: Dispatch<SetStateAction<Record<string, number>>>;
  onSetShowManpowerModal: Dispatch<SetStateAction<boolean>>;
  onSetCouncilInitialTab: Dispatch<
    SetStateAction<'COUNCIL' | 'INVESTMENTS' | 'MORE'>
  >;
  onSetShowCouncilModal: Dispatch<SetStateAction<boolean>>;
  onSetActiveConstructionSelection: Dispatch<
    SetStateAction<ConstructionSelectionTarget>
  >;
  onSetRedirectMovementId: Dispatch<SetStateAction<string | null>>;
  onClearInspectedArmy: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onFocusCoords: (coords: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages: () => void;
  onOpenTechTreeModal: () => void;
  onOpenFormableCivilizations: () => void;
  onOpenPlayerInvestments: () => void;
  onActivateMacroMode: (mode: MapMacroMode) => void;
  onSetMacroRecruitUnitMode: Dispatch<SetStateAction<BatchRecruitUnitMode>>;
  onToggleBatchCity: (territoryId: string) => void;
  onSetBatchMarchSourceIds: Dispatch<SetStateAction<string[]>>;
  onSelectAllBatchCities: () => void;
  onSelectReadyBatchCities: () => void;
  onSelectBorderBatchCities: () => void;
  onClearBatchCities: () => void;
  onSetBatchMarchTargetPicking: Dispatch<SetStateAction<boolean>>;
  onSetBatchMarchRatio: Dispatch<SetStateAction<number>>;
  onStartBatchMarch: () => void;
  onDismissToast: () => void;
  actions: GameStoreState;
}

/** Renders all in-viewport HUD overlays, selection bars, alert hubs, and command drawers during active gameplay. */
export function PlayingHudOverlayLayer({
  screenState,
  showBootSplash,
  isTimelapseActive,
  gameMode,
  campaignDifficulty,
  tick,
  settings,
  playerNation,
  playerNationId,
  playerEconomy,
  playerManpowerCap,
  worldRankings,
  playerWorldRank,
  nations,
  territories,
  relations,
  wars,
  battles,
  movements,
  seaArmies,
  navalFleets,
  activeTab,
  mapMode,
  macroMode,
  macroRecruitUnitMode,
  toastMessage,
  multiSelectedIds,
  batchMarchSourceIds,
  batchMarchTargetPicking,
  batchMarchRatio,
  mapHighlightTerritoryIds,
  mapHighlightLabel,
  diplomaticEnvoys,
  activeCrisis,
  activeSuccession,
  showSystemModal,
  showLegacyModal,
  showTechTreeModal,
  activeWarModalId,
  inspectedNationId,
  pendingWarMove,
  pendingWarDeclarationTargetId,
  showAssimilationModal,
  postPeaceAssimilationPrompt,
  showManpowerModal,
  showParchmentHub,
  parchmentAlertSummary,
  isAutoSaving,
  autoSaveVerified,
  saveSplashMode = 'AUTO',
  saveSplashLabel = null,
  inspectedLandArmy,
  selectedTerritory,
  selectedSeaArmy,
  selectedNavalFleet,
  selectedNavalFleetBattle,
  selectedSeaArmyId,
  selectedNavalFleetId,
  selectedArmyStackId,
  armyOrderSourceId,
  seaArmyOrderSourceId,
  navalFleetOrderSourceId,
  redirectMovementId,
  moveRatio,
  aiCommanderEnabled,
  aiCommanderStance,
  aiCommanderScope,
  activeBattleOverviewTerritoryId,
  openAdvantagesSignal,
  activeConstructionSelection,
  onSetShowParchmentHub,
  onSetDismissedIncidents,
  onSetShowManpowerModal,
  onSetCouncilInitialTab,
  onSetShowCouncilModal,
  onSetActiveConstructionSelection,
  onSetRedirectMovementId,
  onClearInspectedArmy,
  onSetActiveTab,
  onFocusCoords,
  onInspectNation,
  onOpenLegacyModal,
  onOpenAdvantages,
  onOpenTechTreeModal,
  onOpenFormableCivilizations,
  onOpenPlayerInvestments,
  onActivateMacroMode,
  onSetMacroRecruitUnitMode,
  onToggleBatchCity,
  onSetBatchMarchSourceIds,
  onSelectAllBatchCities,
  onSelectReadyBatchCities,
  onSelectBorderBatchCities,
  onClearBatchCities,
  onSetBatchMarchTargetPicking,
  onSetBatchMarchRatio,
  onStartBatchMarch,
  onDismissToast,
  actions,
}: PlayingHudOverlayLayerProps) {
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const isHoi4Hybrid = useModProfiles().activeProfile.id === HOI4_HYBRID_PROFILE_ID;
  const parchmentOpen = !isSpectatorMode && showParchmentHub && screenState === 'PLAYING';
  return (
    <>
      {screenState === 'PLAYING' && !showBootSplash && !isTimelapseActive && (
        <PlayingUnlockNotificationsOverlay />
      )}
      {parchmentOpen && (
      <ImperialParchmentHub
        open={parchmentOpen}
        summary={parchmentAlertSummary}
        territoryCount={playerEconomy.territoryCount}
        nations={nations}
        onClose={() => onSetShowParchmentHub(false)}
        onFocusTerritory={(territoryId, coords) => {
          actions.selectTerritory(territoryId);
          const resolvedCoords = coords || territories[territoryId]?.centroid;
          if (resolvedCoords) {
            onFocusCoords(resolvedCoords);
          }
        }}
        onOpenConstructionForProvince={(territoryId, building: BuildingType, coords) => {
          actions.selectTerritory(territoryId);
          const resolvedCoords = coords || territories[territoryId]?.centroid;
          if (resolvedCoords) {
            onFocusCoords(resolvedCoords);
          }
          onSetActiveConstructionSelection({ kind: 'BUILDING', building });
          onSetActiveTab('CONSTRUCTION');
          actions.dismissSupplyOverflowAlert();
        }}
        onDismissNavalBlockade={actions.dismissNavalBlockadeAlert}
        onDismissSupplyOverflow={actions.dismissSupplyOverflowAlert}
        onDismissEnemyWarJustification={actions.dismissEnemyWarJustificationAlert}
        onInspectNation={onInspectNation}
        onOpenWarForIncident={(nationId) => actions.openWarDeclarationModal(nationId)}
        onDismissIncident={(key) =>
          onSetDismissedIncidents((prev) => ({ ...prev, [key]: tick }))
        }
        onRespondOffer={actions.respondToDiplomaticOffer}
        onOpenCasusBelliChoice={actions.openCasusBelliChoice}
        onCancelWarJustification={actions.cancelWarJustification}
        onOpenAssimilationScreen={actions.openPostPeaceAssimilationScreen}
        onBatchAssimilateNow={actions.batchAssimilate}
        onOpenCouncilAdvisors={() => {
          onSetCouncilInitialTab('COUNCIL');
          onSetShowCouncilModal(true);
        }}
        onOpenLegacyModal={onOpenLegacyModal}
        onOpenAdvantages={onOpenAdvantages}
        onOpenTechTree={onOpenTechTreeModal}
        onOpenFormables={onOpenFormableCivilizations}
        onOpenPlayerInvestments={onOpenPlayerInvestments}
        onOpenManpowerModal={() => onSetShowManpowerModal(true)}
        onSetActiveTab={onSetActiveTab}
      />
      )}

      <AoH3TopLeftFlagNotifications
        open={
          !isHoi4Hybrid && !isSpectatorMode && screenState === 'PLAYING' &&
          !showBootSplash && !isTimelapseActive && !inspectedNationId && !activeWarModalId
        }
        hasActiveWar={wars.some(
          (w) =>
            w.attackerId === playerNationId ||
            w.defenderId === playerNationId ||
            w.attackers.includes(playerNationId) ||
            w.defenders.includes(playerNationId)
        )}
        summary={parchmentAlertSummary}
        playerNation={playerNation}
        playerNationId={playerNationId}
        nations={nations}
        territories={territories}
        relations={relations}
        gameMode={gameMode}
        tick={tick}
        onRespondOffer={actions.respondToDiplomaticOffer}
        onDismissIncident={(key) =>
          onSetDismissedIncidents((prev) => ({ ...prev, [key]: tick }))
        }
        onDismissEnemyWarJustification={actions.dismissEnemyWarJustificationAlert}
        onInspectNation={onInspectNation}
        onOpenCasusBelliChoice={actions.openCasusBelliChoice}
      />

      <CompactRightAlertTray
        visible={Boolean(
          !isHoi4Hybrid && !isSpectatorMode && screenState === 'PLAYING' &&
            !showBootSplash && !isTimelapseActive && activeTab === 'NONE' &&
            !activeCrisis &&
            !activeSuccession &&
            !showSystemModal &&
            !showLegacyModal &&
            !showTechTreeModal &&
            !activeWarModalId &&
            !inspectedNationId &&
            !pendingWarMove &&
            !pendingWarDeclarationTargetId &&
            !showParchmentHub &&
            !showManpowerModal &&
            !showAssimilationModal
        )}
        playerNation={playerNation}
        playerNationId={playerNationId}
        nations={nations}
        territories={territories}
        relations={relations}
        wars={wars}
        diplomaticEnvoys={diplomaticEnvoys}
        gameMode={gameMode}
        tick={tick}
        worldRankings={worldRankings}
        onOpenWarModal={actions.setActiveWarModalId}
        onOpenTechTree={onOpenTechTreeModal}
        onSetActiveTab={onSetActiveTab}
        onInspectNation={onInspectNation}
        onCancelEnvoy={actions.cancelDiplomaticEnvoy}
      />

      <ModernHudFeaturesLayer
        visible={Boolean(!isHoi4Hybrid && !isSpectatorMode && screenState === 'PLAYING' && !showBootSplash && !isTimelapseActive)}
        canShowOutliner={Boolean(activeTab === 'NONE' && !activeCrisis && !activeSuccession && !showSystemModal && !showLegacyModal && !showTechTreeModal && !activeWarModalId && !inspectedNationId && !pendingWarMove && !pendingWarDeclarationTargetId && !showParchmentHub && !showManpowerModal && !showAssimilationModal)}
        gameMode={gameMode}
        playerNation={playerNation}
        playerNationId={playerNationId}
        playerEconomy={playerEconomy}
        playerWorldRank={playerWorldRank}
        nations={nations}
        territories={territories}
        wars={wars}
        movements={movements}
        onFocusTerritory={(tid, coords) => { actions.selectTerritoryOnMap(tid); if (coords) onFocusCoords(coords); }}
        onInspectNation={onInspectNation}
        onOpenWarModal={actions.setActiveWarModalId}
        onSetActiveTab={onSetActiveTab}
      />

      {mapHighlightTerritoryIds.length > 0 &&
        screenState === 'PLAYING' &&
        !inspectedNationId &&
        !activeWarModalId && (
          <div
            data-testid="formable-map-highlight-banner"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+6.35rem)] sm:top-[58px] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+3.05rem)] left-1/2 -translate-x-1/2 z-30 pointer-events-auto px-2 max-w-[94vw]"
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
                  onOpenFormableCivilizations();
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
      <Hoi4HybridHudLayer
        screenState={screenState} showBootSplash={showBootSplash} isTimelapseActive={isTimelapseActive}
        isSpectatorMode={isSpectatorMode} playerNation={playerNation} playerNationId={playerNationId}
        playerEconomy={playerEconomy} playerWorldRank={playerWorldRank} nations={nations}
        territories={territories} wars={wars} movements={movements} activeTab={activeTab}
        macroMode={macroMode} selectedTerritory={selectedTerritory} inspectedLandArmy={inspectedLandArmy}
        armyOrderSourceId={armyOrderSourceId} onSetActiveTab={onSetActiveTab}
        onActivateMacroMode={onActivateMacroMode} onOpenTechTreeModal={onOpenTechTreeModal}
        onFocusCoords={onFocusCoords} onInspectNation={onInspectNation} actions={actions}
      />
      {!isSpectatorMode && showAssimilationModal && screenState === 'PLAYING' && (
        <AssimilationManagementModal
          open playerNation={nations[playerNationId]} territories={territories}
          highlightedTerritoryIds={postPeaceAssimilationPrompt?.territoryIds}
          onClose={() => actions.setShowAssimilationModal(false)}
          onAssimilateTerritory={actions.assimilateTerritory}
          onBatchAssimilate={actions.batchAssimilate}
          onSelectTerritory={actions.selectTerritory}
        />
      )}

      {playerNation && !isSpectatorMode && showManpowerModal && screenState === 'PLAYING' && (
        <ManpowerInvestmentModal
          open playerNation={playerNation} playerEconomy={playerEconomy} playerManpowerCap={playerManpowerCap} territories={territories}
          onClose={() => onSetShowManpowerModal(false)} onInvestInProvinceManpower={actions.investInProvinceManpower}
          onFocusTerritory={(territoryId) => {
            const t = territories[territoryId];
            actions.selectTerritory(territoryId);
            if (t?.centroid) onFocusCoords(t.centroid);
            onSetShowManpowerModal(false);
          }}
        />
      )}

      {playerNation && isAutoSaving && screenState === 'PLAYING' && (
        <AutoSaveSplashOverlay
          open playerNation={playerNation} tick={tick} gameMode={gameMode} durationMs={3800}
          verified={autoSaveVerified} saveMode={saveSplashMode} saveLabel={saveSplashLabel}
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
              onRemove={onToggleBatchCity}
              onClear={() => onSetBatchMarchSourceIds([])}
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
                onSetActiveTab={onSetActiveTab}
                onOpenWarModal={actions.setActiveWarModalId}
              />
              {!showBootSplash &&
                !isTimelapseActive &&
                activeTab === 'NONE' &&
                macroMode === 'NONE' && (
                  <ActiveBattleList
                    battles={battles}
                    territories={territories}
                    nations={nations}
                    playerNationId={playerNationId}
                    onOpen={(territoryId) => {
                      const territory = territories[territoryId];
                      if (!territory) return;
                      actions.selectTerritory(territoryId);
                      if (territory.centroid) onFocusCoords(territory.centroid);
                      actions.setActiveBattleOverviewTerritoryId(territoryId);
                    }}
                  />
                )}
            </div>
          ) : null
        }
        onSetMapMode={actions.setMapMode}
        onSetMacroMode={onActivateMacroMode}
        onSetMacroRecruitUnitMode={onSetMacroRecruitUnitMode}
        onBatchRecruitUnits={actions.batchRecruitUnits}
        onToggleBatchCity={onToggleBatchCity}
        onSelectAllBatchCities={onSelectAllBatchCities}
        onSelectReadyBatchCities={onSelectReadyBatchCities}
        onSelectBorderBatchCities={onSelectBorderBatchCities}
        onClearBatchCities={onClearBatchCities}
        onSetBatchTargetPicking={onSetBatchMarchTargetPicking}
        onSetBatchMarchRatio={onSetBatchMarchRatio}
        onDismissToast={onDismissToast}
      />

      {screenState === 'PLAYING' && !showBootSplash && !isTimelapseActive && activeTab === 'CONSTRUCTION' && (
        <div className="absolute right-[max(0.5rem,env(safe-area-inset-right,0px))] top-[max(0.5rem,env(safe-area-inset-top,0px))] lg:left-[calc(84px+min(436px,42vw)+12px)] lg:right-auto z-[39] pointer-events-none">
          <ProductionQueueHudWidget
            playerNationId={playerNationId}
            territories={territories}
            gameMode={gameMode}
            modernizedTier={playerNation?.modernizedArmyTier ?? 0}
            onSelectTerritory={actions.selectTerritoryOnMap}
          />
        </div>
      )}

      {!isHoi4Hybrid && activeTab === 'NONE' && macroMode === 'NONE' &&
        Boolean(inspectedLandArmy || selectedTerritory || selectedSeaArmy || selectedNavalFleet) && (
          <SelectionHudBars
            activeTab={activeTab}
            macroMode={macroMode}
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
            inspectedLandArmy={inspectedLandArmy}
            selectedTerritory={selectedTerritory}
            selectedSeaArmy={selectedSeaArmy}
            selectedNavalFleet={selectedNavalFleet}
            selectedNavalFleetBattle={selectedNavalFleetBattle}
            selectedArmyStackId={selectedArmyStackId}
            armyOrderSourceId={armyOrderSourceId}
            seaArmyOrderSourceId={seaArmyOrderSourceId}
            navalFleetOrderSourceId={navalFleetOrderSourceId}
            redirectMovementId={redirectMovementId}
            moveRatio={moveRatio}
            onSetRedirectMovementId={onSetRedirectMovementId}
            onClearInspectedArmy={onClearInspectedArmy}
            onSetActiveTab={onSetActiveTab}
            onFocusCoords={onFocusCoords}
            onInspectNation={onInspectNation}
            actions={actions}
          />
        )}

      {playerNation &&
        !isSpectatorMode &&
        (activeTab !== 'NONE' || (settings.showBattleHud ?? true) && Boolean(activeBattleOverviewTerritoryId)) && (
          <CampaignDrawersHost
          activeBattleOverviewTerritoryId={activeBattleOverviewTerritoryId}
          activeTab={activeTab}
          openAdvantagesSignal={openAdvantagesSignal}
          playerNation={playerNation}
          playerNationId={playerNationId}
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
          moveRatio={moveRatio}
          activeConstructionSelection={activeConstructionSelection}
          fogOfWarEnabled={settings.fogOfWarEnabled}
          showBattleHud={settings.showBattleHud ?? true}
          tick={tick}
          gameMode={gameMode}
          campaignDifficulty={campaignDifficulty}
          onSetActiveTab={onSetActiveTab}
          onChangeConstructionSelection={onSetActiveConstructionSelection}
          onStartBatchMarch={onStartBatchMarch}
          onFocusCoords={onFocusCoords}
          onInspectNation={onInspectNation}
          onOpenLegacyModal={onOpenLegacyModal}
          onOpenTechTreeModal={onOpenTechTreeModal}
          onOpenPlayerInvestments={onOpenPlayerInvestments}
          actions={actions}
        />
      )}
    </>
  );
}
