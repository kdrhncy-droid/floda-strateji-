import { Suspense } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import type {
  ActiveBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  ArmyMovement,
  BottomDrawerTab,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  UnitType,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { GameStoreState } from '../../store/storeTypes';
import type { ConstructionSelectionTarget } from '../drawers/drawerTypes';
import { CommandDrawers } from '../CommandDrawers';

const AoH3BattleOverviewModal = lazyWithRetry(() =>
  import('../AoH3BattleOverviewModal').then((m) => ({
    default: m.AoH3BattleOverviewModal,
  }))
);

export interface CampaignDrawersHostProps {
  activeBattleOverviewTerritoryId: string | null;
  activeTab: BottomDrawerTab;
  openAdvantagesSignal: number;
  playerNation: Nation;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  selectedTerritory: Territory | null;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  selectedSeaArmyId: string | null;
  navalFleets: NavalFleet[];
  selectedNavalFleetId: string | null;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope: AiCommanderDomainScope;
  selectedArmyStackId: string | null;
  moveRatio: number;
  activeConstructionSelection: ConstructionSelectionTarget;
  fogOfWarEnabled: boolean;
  showBattleHud: boolean;
  tick: number;
  gameMode: GameModeId;
  campaignDifficulty: CampaignDifficulty;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onChangeConstructionSelection: (selection: ConstructionSelectionTarget) => void;
  onStartBatchMarch: () => void;
  onFocusCoords: (coords: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
  onOpenLegacyModal: () => void;
  onOpenTechTreeModal: () => void;
  onOpenPlayerInvestments: () => void;
  requestedMilitaryTab?: {
    tab: 'RECRUIT' | 'INDUSTRY';
    seq: number;
    unitType?: UnitType;
    territoryId?: string;
  } | null;
  actions: GameStoreState;
}

/** Lazy-mounts AoH3BattleOverviewModal and CommandDrawers inside a Suspense boundary. */
export function CampaignDrawersHost({
  activeBattleOverviewTerritoryId,
  activeTab,
  openAdvantagesSignal,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  selectedTerritory,
  territories,
  nations,
  relations,
  wars,
  battles,
  movements,
  seaArmies,
  selectedSeaArmyId,
  navalFleets,
  selectedNavalFleetId,
  aiCommanderEnabled,
  aiCommanderStance,
  aiCommanderScope,
  selectedArmyStackId,
  moveRatio,
  activeConstructionSelection,
  fogOfWarEnabled,
  showBattleHud,
  tick,
  gameMode,
  campaignDifficulty,
  onSetActiveTab,
  onChangeConstructionSelection,
  onStartBatchMarch,
  onFocusCoords,
  onInspectNation,
  onOpenLegacyModal,
  onOpenTechTreeModal,
  onOpenPlayerInvestments,
  requestedMilitaryTab,
  actions,
}: CampaignDrawersHostProps) {
  return (
    <Suspense fallback={null}>
      {showBattleHud && activeBattleOverviewTerritoryId &&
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
          onSetActiveTab={onSetActiveTab}
          onClose={() => onSetActiveTab('NONE')}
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
              onFocusCoords(fleet.coords);
            }
          }}
          onStartSeaArmyOrder={(id) => {
            actions.setSelectedSeaArmyId(id);
            actions.setSeaArmyOrderSourceId(id);
            const fleet = seaArmies.find((s) => s.id === id);
            if (fleet) {
              onFocusCoords(fleet.coords);
            }
          }}
          onSelectNavalFleet={(id) => {
            actions.setSelectedNavalFleetId(id);
            const fleet = navalFleets.find((f) => f.id === id);
            if (fleet) {
              onFocusCoords(fleet.coords);
            }
          }}
          onStartNavalFleetOrder={(id) => {
            actions.setSelectedNavalFleetId(id);
            actions.setNavalFleetOrderSourceId(id);
            const fleet = navalFleets.find((f) => f.id === id);
            if (fleet) {
              onFocusCoords(fleet.coords);
            }
          }}
          onBuildNavalShip={actions.buildNavalShip}
          onModernizeNationalNavy={actions.modernizeNationalNavy}
          onStartBatchMarch={onStartBatchMarch}
          onGatherAllArmies={actions.gatherAllArmies}
          onToggleAiCommander={actions.toggleAiCommander}
          onSetAiCommanderStance={actions.setAiCommanderStance}
          onSetAiCommanderScope={actions.setAiCommanderScope}
          onExecuteArmyMove={actions.executeArmyMove}
          onRecruitUnit={actions.recruitUnit}
          onBatchRecruitUnits={actions.batchRecruitUnits}
          onHireMercenary={actions.hireMercenary}
          onHireForeignMercenary={actions.hireForeignNationMercenary}
          onRecruitOrAssignGeneral={actions.recruitOrAssignGeneral}
          onUpgradeBuilding={actions.upgradeBuilding}
          onInvestSpecialtyProduction={actions.investSpecialtyProduction}
          activeConstructionSelection={activeConstructionSelection}
          onChangeConstructionSelection={onChangeConstructionSelection}
          onAssimilateTerritory={actions.assimilateTerritory}
          onBatchAssimilate={actions.batchAssimilate}
          onBatchStabilityFestival={actions.batchStabilityFestival}
          onBatchUpgradeBuilding={actions.batchUpgradeBuilding}
          onBatchBorderMobilization={actions.batchBorderMobilization}
          onStartMissionary={actions.startMissionary}
          onFormEmpire={actions.formEmpire}
          onUpdateTaxRate={actions.updateTaxRate}
          onUpdateMilitaryFactoryShare={actions.updateMilitaryFactoryShare}
          onUpdateBudget={actions.updateBudget}
          onCentralBankIntervention={actions.centralBankIntervention}
          onIssueWarBonds={actions.issueWarBonds}
          onTakeLoan={actions.takeLoan}
          onRepayLoan={actions.repayLoan}
          onChangeIdeology={actions.changeIdeology}
          onStartResearch={actions.startResearch}
          onStartResearchRoute={actions.startResearchRoute}
          onClearResearchQueue={actions.clearResearchQueue}
          onCancelResearch={actions.cancelResearch}
          onToggleAutoResearch={actions.toggleAutoResearch}
          onUpgradeTechAdvantage={actions.upgradeTechAdvantage}
          onUnlockCivilizationLegacy={actions.unlockCivilizationLegacy}
          onInvestInProvinceEconomy={actions.investInProvinceEconomy}
          onExploitProvinceEconomy={actions.exploitProvinceEconomy}
          onInvestInProvinceManpower={actions.investInProvinceManpower}
          onInvestInProvincePopGrowth={actions.investInProvincePopGrowth}
          onInvestInProvinceTaxEfficiency={actions.investInProvinceTaxEfficiency}
          onUpgradeNationalTaxInfrastructure={
            actions.upgradeNationalTaxInfrastructure
          }
          onInvestInResearchAcademy={actions.investInResearchAcademy}
          onOpenLegacyModal={onOpenLegacyModal}
          onOpenFullScreenTechTree={onOpenTechTreeModal}
          onOpenFocusTreeModal={() => actions.setShowFocusTreeModal(true)}
          onOpenPlayerInvestments={onOpenPlayerInvestments}
          onOpenAssimilationModal={() => actions.setShowAssimilationModal(true)}
          onUnlockTech={actions.unlockTech}
          onStartNationalFocus={actions.startNationalFocus}
          onEnactReform={actions.enactReform}
          onDiplomaticAction={actions.diplomaticAction}
          onOfferLandPurchase={actions.offerLandPurchase}
          onIssueProvinceUltimatum={actions.issueProvinceUltimatum}
          onPeaceDeal={actions.peaceDeal}
          onSelectTerritory={actions.selectTerritory}
          onInspectNation={onInspectNation}
          onOpenWarModal={actions.setActiveWarModalId}
          onCallAllyToWar={actions.callAllyToWar}
          fogOfWarEnabled={fogOfWarEnabled}
          onModernizeNationalArmy={actions.modernizeNationalArmy}
          onRaidEnemyTradeRoutes={actions.raidEnemyTradeRoutes}
          onSiegeBombardment={actions.siegeBombardment}
          onLaunchNuclearStrike={actions.launchNuclearStrike}
          onRelocateCapital={actions.relocateCapital}
          onSetVassalPolicy={actions.setVassalPolicy}
          onPacifyVassal={actions.pacifyVassal}
          onReleaseVassal={actions.releaseVassal}
          onSetStraitPolicy={actions.setStraitPolicy}
          onSetStraitNationAccess={actions.setStraitNationAccess}
          onRequestStraitPassage={actions.requestStraitPassage}
          onRetaliateStraitBlock={actions.retaliateStraitBlock}
          onChangeStateReligion={actions.changeStateReligion}
          onHireCourtAdvisor={actions.hireCourtAdvisor}
          onPromoteCourtAdvisor={actions.promoteCourtAdvisor}
          onDismissCourtAdvisor={actions.dismissCourtAdvisor}
          onSetBattleDoctrine={actions.setBattleDoctrine}
          tick={tick}
          gameMode={gameMode}
          campaignDifficulty={campaignDifficulty}
          requestedMilitaryTab={requestedMilitaryTab}
        />
      )}
    </Suspense>
  );
}
