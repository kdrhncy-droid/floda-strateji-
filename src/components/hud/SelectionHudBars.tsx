import type { Dispatch, SetStateAction } from 'react';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  BottomDrawerTab,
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
import type { MapMacroMode } from './MapModePillBar';
import { SelectedArmyHudBar, type InspectedLandArmy } from './SelectedArmyHudBar';
import { SelectedProvinceBar } from './SelectedProvinceBar';
import { SelectedSeaArmyBar } from './SelectedSeaArmyBar';
import { SelectedNavalFleetBar } from './SelectedNavalFleetBar';
import { getRecruitableTemplatesForCategory } from '../../engine/unitTemplates';

export interface SelectionHudBarsProps {
  activeTab: BottomDrawerTab;
  macroMode: MapMacroMode;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  tick: number;
  gameMode: GameModeId;
  fogOfWarEnabled: boolean;
  inspectedLandArmy: InspectedLandArmy | null;
  selectedTerritory: Territory | null;
  selectedSeaArmy: SeaArmy | null;
  selectedNavalFleet: NavalFleet | null;
  selectedNavalFleetBattle: ActiveNavalBattle | null;
  selectedArmyStackId: string | null;
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  redirectMovementId: string | null;
  moveRatio: number;
  onSetRedirectMovementId: Dispatch<SetStateAction<string | null>>;
  onClearInspectedArmy: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onOpenRecruitForUnit?: (territoryId: string | undefined, unitType: UnitType) => void;
  onFocusCoords: (coords: [number, number]) => void;
  onInspectNation: (nationId: string) => void;
  actions: GameStoreState;
}

/** Renders the contextual bottom selection bar for inspected land army, province, sea army, or naval fleet. */
export function SelectionHudBars({
  activeTab,
  macroMode,
  playerNationId,
  playerEconomy,
  nations,
  territories,
  relations,
  wars,
  battles,
  tick,
  gameMode,
  fogOfWarEnabled,
  inspectedLandArmy,
  selectedTerritory,
  selectedSeaArmy,
  selectedNavalFleet,
  selectedNavalFleetBattle,
  selectedArmyStackId,
  armyOrderSourceId,
  seaArmyOrderSourceId,
  navalFleetOrderSourceId,
  redirectMovementId,
  moveRatio,
  onSetRedirectMovementId,
  onClearInspectedArmy,
  onSetActiveTab,
  onOpenRecruitForUnit,
  onFocusCoords,
  onInspectNation,
  actions,
}: SelectionHudBarsProps) {
  if (activeTab !== 'NONE' || macroMode !== 'NONE') {
    return null;
  }

  if (inspectedLandArmy) {
    return (
      <SelectedArmyHudBar
        inspected={inspectedLandArmy}
        playerNationId={playerNationId}
        nations={nations}
        territories={territories}
        battles={battles}
        gameMode={gameMode}
        armyOrderSourceId={armyOrderSourceId}
        redirectOrderActive={
          inspectedLandArmy.kind === 'MARCHING' &&
          redirectMovementId === inspectedLandArmy.movement.id
        }
        onToggleRedirect={() =>
          onSetRedirectMovementId(
            inspectedLandArmy.kind === 'MARCHING' &&
              redirectMovementId !== inspectedLandArmy.movement.id
              ? inspectedLandArmy.movement.id
              : null
          )
        }
        onStartArmyOrder={(tId, stackId) => {
          if (stackId !== undefined) {
            actions.setSelectedArmyStackId(stackId);
          }
          actions.setArmyOrderSourceId(tId);
        }}
        onSplitProvinceArmy={actions.splitProvinceArmy}
        onMergeProvinceArmies={actions.mergeProvinceArmies}
        onOpenRecruitForUnit={onOpenRecruitForUnit}
        onInspectNation={onInspectNation}
        onFocusCoords={onFocusCoords}
        onClear={() => {
          onClearInspectedArmy();
          onSetRedirectMovementId(null);
          actions.setArmyOrderSourceId(null);
        }}
      />
    );
  }

  if (selectedTerritory) {
    return (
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
        fogOfWarEnabled={fogOfWarEnabled}
        armyOrderSourceId={armyOrderSourceId}
        selectedArmyStackId={selectedArmyStackId}
        moveRatio={moveRatio}
        onSetMoveRatio={actions.setMoveRatio}
        onSelectArmyStack={actions.setSelectedArmyStackId}
        onStartArmyOrder={actions.setArmyOrderSourceId}
        onQuickRecruitInfantry={(tId) => {
          const pNation = nations[playerNationId];
          const infTpl = pNation
            ? getRecruitableTemplatesForCategory(pNation, 'infantry', gameMode)[0]
            : null;
          if (infTpl) {
            actions.recruitFromTemplate(tId, infTpl.id, 1);
          } else {
            actions.recruitUnit(tId, 'infantry', 1000, 280);
          }
        }}
        onRecruitUnit={actions.recruitUnit}
        onBatchRecruitUnits={actions.batchRecruitUnits}
        onAssimilateTerritory={actions.assimilateTerritory}
        onInvestInProvinceEconomy={actions.investInProvinceEconomy}
        onMergeArmies={actions.mergeNeighborArmies}
        onMergeProvinceArmies={actions.mergeProvinceArmies}
        onSplitProvinceArmy={actions.splitProvinceArmy}
        onGatherAllArmies={actions.gatherAllArmies}
        onDisbandArmy={actions.disbandArmy}
        onLaunchNuclearStrike={actions.launchNuclearStrike}
        onSelectTerritory={actions.selectTerritory}
        onOpenFullDrawer={() => onSetActiveTab('TERRITORY')}
        onOpenRecruitForUnit={onOpenRecruitForUnit}
        onInspectNation={onInspectNation}
        onOpenBattleOverview={() =>
          actions.setActiveBattleOverviewTerritoryId(selectedTerritory.id)
        }
        onClear={() => actions.selectTerritoryOnMap(null)}
      />
    );
  }

  if (selectedSeaArmy) {
    return (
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
    );
  }

  if (selectedNavalFleet) {
    return (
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
    );
  }

  return null;
}
