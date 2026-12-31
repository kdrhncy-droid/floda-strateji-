import {
  ActiveBattle,
  ActiveWar,
  AdvisorSlotId,
  AiCommanderDomainScope,
  AiCommanderStance,
  ArmyMovement,
  BattleDoctrineId,
  BottomDrawerTab,
  BuildingType,
  CampaignDifficulty,
  CivilizationLegacyId,
  CourtAdvisor,
  DiplomaticActionType,
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  NavalFleet,
  NavalShipClass,
  PeaceDealType,
  ReligionId,
  SeaArmy,
  TechAdvantageId,
  Territory,
  UnitType,
} from '../../types/game';
import type {
  StraitNationAccessRule,
  StraitPolicyMode,
  VassalAutonomyLevel,
  VassalTributeRate,
} from '../../types/economy';
import { NationEconomyBreakdown } from '../../engine/simulationEngine';
import {
  BatchCustomUnitCounts,
  BatchRecruitScope,
  BatchRecruitUnitMode,
  SpecialtyProductionId,
} from '../../engine/empireAndArmyActions';

export type { DiplomaticActionType, PeaceDealType };

export type ConstructionSelectionTarget =
  | { kind: 'BUILDING'; building: BuildingType }
  | { kind: 'SPECIALTY'; specialtyId: SpecialtyProductionId }
  | null;

export interface CommandDrawersProps {
  activeTab: BottomDrawerTab;
  onSetActiveTab?: (tab: BottomDrawerTab) => void;
  onClose: () => void;
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank?: number;
  selectedTerritory: Territory | null;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies?: SeaArmy[];
  selectedSeaArmyId?: string | null;
  navalFleets?: NavalFleet[];
  selectedNavalFleetId?: string | null;
  aiCommanderEnabled?: boolean;
  aiCommanderStance?: AiCommanderStance;
  aiCommanderScope?: AiCommanderDomainScope;
  selectedArmyStackId?: string | null;
  onSelectArmyStack?: (stackId: string | null) => void;
  onMergeProvinceArmies?: (territoryId: string) => void;
  onSplitProvinceArmy?: (
    territoryId: string,
    armyStackId?: string | null
  ) => void;
  moveRatio: number;
  onSetMoveRatio: (ratio: number) => void;
  onStartArmyOrderMode: (sourceTerritoryId: string) => void;
  onSelectSeaArmy?: (id: string) => void;
  onStartSeaArmyOrder?: (id: string) => void;
  onSelectNavalFleet?: (id: string) => void;
  onStartNavalFleetOrder?: (id: string) => void;
  onBuildNavalShip?: (
    territoryId: string,
    shipClass: NavalShipClass,
    count?: number
  ) => void;
  onModernizeNationalNavy?: () => void;
  onStartBatchMarch?: () => void;
  onGatherAllArmies?: (territoryId: string, moveRatio?: number) => void;
  onToggleAiCommander?: () => void;
  onSetAiCommanderStance?: (stance: AiCommanderStance) => void;
  onSetAiCommanderScope?: (scope: AiCommanderDomainScope) => void;
  onExecuteArmyMove: (fromId: string, toId: string) => void;
  onRecruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    goldCost: number
  ) => void;
  onBatchRecruitUnits?: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number,
    spawnTerritoryId?: string,
    customUnitCounts?: BatchCustomUnitCounts
  ) => void;
  onHireMercenary?: (
    territoryId: string,
    companyId: string,
    customTroops?: number
  ) => void;
  onHireForeignMercenary?: (
    territoryId: string,
    sellerNationId: string,
    customTroops?: number
  ) => void;
  onRecruitOrAssignGeneral: (generalId: string) => void;
  onUpgradeBuilding: (territoryId: string, building: BuildingType) => void;
  onInvestSpecialtyProduction?: (
    territoryIds: string[],
    specialtyId: SpecialtyProductionId
  ) => void;
  activeConstructionSelection?: ConstructionSelectionTarget;
  onChangeConstructionSelection?: (selection: ConstructionSelectionTarget) => void;
  onAssimilateTerritory: (territoryId: string) => void;
  onBatchAssimilate?: () => void;
  onBatchStabilityFestival?: () => void;
  onBatchUpgradeBuilding?: (
    building: BuildingType,
    territoryIds?: string[]
  ) => void;
  onBatchBorderMobilization?: () => void;
  onStartMissionary?: (territoryId: string) => void;
  onFormEmpire: (empireId: string) => void;
  onUpdateTaxRate: (newRate: number) => void;
  onUpdateMilitaryFactoryShare?: (share: number) => void;
  onUpdateBudget: (key: keyof Nation['budget'], value: number) => void;
  onCentralBankIntervention: () => void;
  onIssueWarBonds: () => void;
  /** v1.7.18 — banka kredisi çek; yıllık gelir tahmini geçilir */
  onTakeLoan?: (annualIncome: number) => void;
  /** v1.7.18 — borcu erken kapat */
  onRepayLoan?: () => void;
  onChangeIdeology: (newIdeology: IdeologyId) => void;
  onStartResearch?: (techId: string) => void;
  onStartResearchRoute?: (techId: string) => void;
  onClearResearchQueue?: () => void;
  onCancelResearch?: () => void;
  onToggleAutoResearch?: () => void;
  onOpenAssimilationModal?: () => void;
  onUnlockTech: (techId: string) => void;
  onStartNationalFocus?: (focusId: string) => void;
  onUpgradeTechAdvantage?: (advantageId: TechAdvantageId) => void;
  onUnlockCivilizationLegacy?: (legacyId: CivilizationLegacyId) => void;
  onInvestInProvinceEconomy?: (territoryId?: string, times?: number) => void;
  onExploitProvinceEconomy?: (territoryId?: string, times?: number) => void;
  onInvestInProvinceManpower?: (territoryId?: string, times?: number) => void;
  onInvestInProvincePopGrowth?: (territoryId?: string, times?: number) => void;
  onInvestInProvinceTaxEfficiency?: (territoryId?: string, times?: number) => void;
  onUpgradeNationalTaxInfrastructure?: () => void;
  onInvestInResearchAcademy?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenFullScreenTechTree?: () => void;
  onOpenFocusTreeModal?: () => void;
  onOpenPlayerInvestments?: () => void;
  onEnactReform: (reformId: string) => void;
  onDiplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
  onOfferLandPurchase?: (territoryId: string) => void;
  onIssueProvinceUltimatum?: (territoryId: string) => void;
  onPeaceDeal: (warId: string, dealType: PeaceDealType) => void;
  onSelectTerritory: (territoryId: string) => void;
  onInspectNation?: (nationId: string) => void;
  onOpenWarModal?: (warId: string) => void;
  onCallAllyToWar?: (warId: string, allyNationId: string) => void;
  onModernizeNationalArmy: () => void;
  onRaidEnemyTradeRoutes?: () => void;
  onSiegeBombardment: (
    territoryId: string,
    method: 'ARTILLERY' | 'DRONE_RAID'
  ) => void;
  onLaunchNuclearStrike?: (territoryId: string) => void;
  onRelocateCapital?: (territoryId: string) => void;
  onSetVassalPolicy?: (
    vassalId: string,
    policy: { tributeRate?: VassalTributeRate; autonomy?: VassalAutonomyLevel }
  ) => void;
  onPacifyVassal?: (vassalId: string) => void;
  onReleaseVassal?: (vassalId: string) => void;
  onSetStraitPolicy?: (straitId: string, policy: StraitPolicyMode) => void;
  onSetStraitNationAccess?: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) => void;
  onRequestStraitPassage?: (straitId: string) => void;
  onRetaliateStraitBlock?: (straitId: string) => void;
  tick?: number;
  gameMode?: GameModeId;
  campaignDifficulty?: CampaignDifficulty;
  fogOfWarEnabled?: boolean;
  openAdvantagesSignal?: number;
  onOpenMilitaryEquipment?: () => void;
  requestedMilitaryTab?: {
    tab: 'RECRUIT' | 'INDUSTRY';
    seq: number;
    unitType?: UnitType;
    territoryId?: string;
  } | null;
  onHireCourtAdvisor?: (advisor: CourtAdvisor) => void;
  onPromoteCourtAdvisor?: (slot: AdvisorSlotId) => void;
  onDismissCourtAdvisor?: (slot: AdvisorSlotId) => void;
  onSetBattleDoctrine?: (doctrineId: BattleDoctrineId) => void;
  onChangeStateReligion?: (newReligion: ReligionId) => void;
}
