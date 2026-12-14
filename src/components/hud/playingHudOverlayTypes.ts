import type { Dispatch, SetStateAction } from 'react';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  ArmyMovement,
  BottomDrawerTab,
  BuildingType,
  CampaignDifficulty,
  CrisisEventDefinition,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  GameScreenState,
  MapMode,
  Nation,
  NavalFleet,
  PendingWarMoveRequest,
  PostPeaceAssimilationPrompt,
  SeaArmy,
  SuccessionEvent,
  Territory,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import type { NationPowerRankingEntry } from '../../engine/worldRankings';
import type { BatchRecruitUnitMode } from '../../engine/empireAndArmyActions';
import type { GameSettings } from '../../engine/gameSettings';
import type { GameStoreState } from '../../store/storeTypes';
import type { ConstructionSelectionTarget } from '../drawers/drawerTypes';
import type { ParchmentAlertSummary } from './parchmentAlertBuilders';
import type { MapMacroMode } from './MapModePillBar';
import type { InspectedLandArmy } from './SelectedArmyHudBar';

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
  onCloseParchmentHub?: () => void;
  onSetDismissedIncidents: Dispatch<SetStateAction<Record<string, number>>>;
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
