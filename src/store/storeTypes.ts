import { StateCreator } from 'zustand';
import type { PeaceConquestSummary } from '../engine/gameplayFeelAndAlerts';
import type { UndoableArmyOrderRecord } from '../engine/actions/undoArmyMove';
import type { CustomBatchRecruitScope } from '../engine/customRecruitmentEngine';
import {
  AdvisorSlotId,
  AiCommanderDomainScope,
  AiCommanderStance,
  AnnualNewspaperEdition,
  ArmyMovement,
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  BattleDoctrineId,
  BlockadeDamageNotice,
  BottomDrawerTab,
  BuildingType,
  CampaignDifficulty,
  CampaignTimelapse,
  CivilizationLegacyId,
  CourtAdvisor,
  CrisisEventDefinition,
  CrisisEventOption,
  DiplomaticActionType,
  DiplomaticEnvoy,
  DiplomaticRelation,
  EconomyCapWarningNotice,
  EnemyPeaceDictateOffer,
  EnemyWarJustificationAlert,
  EquipmentDoctrineId,
  GameModeId,
  GameScreenState,
  IdeologyId,
  IncomingDiplomaticOffer,
  MapMode,
  Nation,
  NavalBlockadeDisasterAlert,
  NavalFleet,
  NavalShipClass,
  PeaceDealType,
  PendingMilitaryAidOffer,
  PendingWarMoveRequest,
  PostPeaceAssimilationPrompt,
  RecruitFeedbackEvent,
  RefugeePolicy,
  ReligionId,
  ResourceType,
  SeaArmy,
  SpeedLevel,
  SuccessionChoiceOption,
  SuccessionEvent,
  SupplyOverflowAlert,
  TacticalBattleState,
  TechAdvantageId,
  Territory,
  UnitTemplateCategory,
  UnitType,
  UnlockBannerNotification,
  WarAnnouncement,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import type {
  PendingStraitTransitOrder,
  StraitNationAccessRule,
  StraitPolicyMode,
  TradeConcessionDirection,
  VassalAutonomyLevel,
  VassalTributeRate,
} from '../types/economy';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { SaveSlotId, SaveSlotMetadata, SaveSlotRecord } from '../services/saveManager';
import { GameSettings } from '../engine/gameSettings';
import {
  BatchCustomUnitCounts,
  BatchRecruitScope,
  BatchRecruitUnitMode,
  SpecialtyProductionId,
} from '../engine/empireAndArmyActions';
import { PeaceConferenceRequest } from '../engine/diplomacyAndWarActions';
import type {
  SandboxCustomResourceMode,
  SandboxCustomResourceType,
  SandboxDiplomacyOverride,
  SandboxPaintMode,
  SandboxResourcePreset,
} from '../engine/sandboxEngine';
import type { CustomNationDraft } from '../engine/world/customNationBuilder';
import type { CommunityScenarioDefinition } from '../engine/customScenarioEditorEngine';

export interface GameStoreState {
  screenState: GameScreenState;
  gameMode: GameModeId;
  campaignDifficulty: CampaignDifficulty;
  playerNationId: string;
  features: GeoCountryFeature[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  newsEvents: WorldNewsEvent[];
  lastSeenNewsId: string | null;
  tick: number;
  hour: number;
  speed: SpeedLevel;
  worldSeed: number;

  mapMode: MapMode;
  activeTab: BottomDrawerTab;
  selectedTerritoryId: string | null;
  selectedArmyStackId: string | null;
  selectedSeaArmyId: string | null;
  selectedNavalFleetId: string | null;
  mapHighlightTerritoryIds: string[];
  mapHighlightLabel: string | null;
  armyOrderSourceId: string | null;
  seaArmyOrderSourceId: string | null;
  navalFleetOrderSourceId: string | null;
  activeNavalBlockadeAlert: NavalBlockadeDisasterAlert | null;
  activeBlockadeDamageNotice: BlockadeDamageNotice | null;
  activeSupplyOverflowAlert: SupplyOverflowAlert | null;
  activeEnemyWarJustificationAlert: EnemyWarJustificationAlert | null;
  pendingWarMove: PendingWarMoveRequest | null;
  pendingStraitTransit: PendingStraitTransitOrder | null;
  pendingMilitaryAidOffers: PendingMilitaryAidOffer[];
  moveRatio: number;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope: AiCommanderDomainScope;
  soundEnabled: boolean;
  settings: GameSettings;
  toastMessage: string | null;
  activeUnlockBanner: UnlockBannerNotification | null;
  economyCapWarning: EconomyCapWarningNotice | null;
  activeCrisis: CrisisEventDefinition | null;
  activeSuccession: SuccessionEvent | null;
  incomingDiplomaticOffer: IncomingDiplomaticOffer | null;
  incomingDiplomaticOffers: IncomingDiplomaticOffer[];
  pendingEnemyPeaceDictate: EnemyPeaceDictateOffer | null;
  postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | null;
  showAssimilationModal: boolean;
  activeTacticalBattle: TacticalBattleState | null;
  activeBattleOverviewTerritoryId: string | null;
  activeWarModalId: string | null;
  pendingWarDeclarationTargetId: string | null;
  diplomaticEnvoys: DiplomaticEnvoy[];
  warJustifications: WarJustification[];
  activeCasusBelliJustificationId: string | null;
  activeWarAnnouncement: WarAnnouncement | null;
  peaceConquestSummary: PeaceConquestSummary | null;
  recentRecruitFeedback: RecruitFeedbackEvent | null;
  lastUndoableArmyOrder: UndoableArmyOrderRecord | null;
  showNewsDrawer: boolean;
  latestAnnualNewspaper: AnnualNewspaperEdition | null;
  unreadAnnualNewspapers: AnnualNewspaperEdition[];
  viewingAnnualNewspapers: AnnualNewspaperEdition[];
  showAnnualNewspaperModal: boolean;
  showSystemModal: boolean;
  showFocusTreeModal: boolean;
  showUnitDesignerModal: boolean;
  unitDesignerInitialCategory: UnitTemplateCategory;
  campaignOutcome: 'VICTORY' | 'DEFEAT' | null;
  dismissedVictoryBanner: boolean;
  timelapse: CampaignTimelapse | null;

  setScreenState: (screen: GameScreenState) => void;
  continueAfterVictory: () => void;
  setSpeed: (speed: SpeedLevel) => void;
  togglePause: () => void;
  setMapMode: (mode: MapMode) => void;
  setActiveTab: (tab: BottomDrawerTab) => void;
  setMapHighlightTerritoryIds: (ids: string[], label?: string | null) => void;
  setSelectedTerritoryId: (id: string | null) => void;
  setSelectedArmyStackId: (stackId: string | null) => void;
  setSelectedSeaArmyId: (id: string | null) => void;
  setSelectedNavalFleetId: (id: string | null) => void;
  setArmyOrderSourceId: (id: string | null) => void;
  setSeaArmyOrderSourceId: (id: string | null) => void;
  setNavalFleetOrderSourceId: (id: string | null) => void;
  dismissNavalBlockadeAlert: () => void;
  dismissBlockadeDamageNotice: () => void;
  dismissSupplyOverflowAlert: () => void;
  dismissEnemyWarJustificationAlert: () => void;
  setPendingWarMove: (req: PendingWarMoveRequest | null) => void;
  confirmPendingWarMove: () => void;
  setMoveRatio: (ratio: number) => void;
  toggleAiCommander: () => void;
  setAiCommanderStance: (stance: AiCommanderStance) => void;
  setAiCommanderScope: (scope: AiCommanderDomainScope) => void;
  toggleSound: () => void;
  updateSettings: (partial: Partial<GameSettings>) => void;
  showToast: (msg: string | null) => void;
  dismissUnlockBanner: () => void;
  dismissEconomyCapWarning: () => void;
  setShowNewsDrawer: (open: boolean) => void;
  openAnnualNewspaperModal: () => void;
  closeAnnualNewspaperModal: () => void;
  markNewsAsRead: () => void;
  setShowSystemModal: (open: boolean) => void;
  setActiveBattleOverviewTerritoryId: (id: string | null) => void;
  setActiveWarModalId: (id: string | null) => void;
  openWarDeclarationModal: (targetNationId: string | null) => void;
  confirmWarDeclaration: (targetNationId: string, calledAllyIds: string[]) => void;
  startWarJustification: (targetNationId: string, calledAllyIds: string[]) => void;
  cancelWarJustification: (justificationId: string) => void;
  openCasusBelliChoice: (justificationId: string | null) => void;
  executeJustifiedWarDeclaration: (justificationId: string, optionId: string) => void;
  cancelDiplomaticEnvoy: (envoyId: string) => void;
  dismissWarAnnouncement: () => void;
  applyTacticalOrder: (
    territoryId: string,
    tactic: 'TURAN' | 'BOMBARD' | 'RETREAT'
  ) => void;

  selectScenarioMode: (nextMode: GameModeId) => void;
  selectScenarioModeAsync: (nextMode: GameModeId) => Promise<void>;
  setCampaignDifficulty: (difficulty: CampaignDifficulty) => void;
  selectPlayerNation: (nationId: string) => void;
  startNewGame: () => void;
  saveToSlot: (slotId: SaveSlotId) => SaveSlotMetadata | null;
  getLiveTimelapseSnapshot: () => CampaignTimelapse;
  loadRecord: (record: SaveSlotRecord) => void;
  loadMostRecentSave: () => void;
  advanceGameTick: () => void;
  advanceGameTickAsync: () => Promise<'APPLIED' | 'SKIPPED' | 'STALE'>;

  selectTerritory: (territoryId: string) => void;
  selectTerritoryOnMap: (territoryId: string | null) => void;
  resolveCrisis: (option: CrisisEventOption) => void;
  resolveSuccessionChoice: (option: SuccessionChoiceOption) => void;
  triggerManualCabinetDecision: () => void;
  recruitUnit: (
    territoryId: string,
    unitType: UnitType,
    amount: number,
    baseGoldCost: number
  ) => void;
  hireMercenary: (
    territoryId: string,
    companyId: string,
    customTroops?: number
  ) => void;
  hireForeignNationMercenary: (
    territoryId: string,
    sellerNationId: string,
    customTroops?: number
  ) => void;
  recruitOrAssignGeneral: (generalId: string) => void;
  upgradeBuilding: (territoryId: string, building: BuildingType) => void;
  investSpecialtyProduction: (
    territoryIds: string[],
    specialtyId: SpecialtyProductionId
  ) => void;
  assimilateTerritory: (territoryId: string) => void;
  batchAssimilate: () => void;
  batchStabilityFestival: () => void;
  batchUpgradeBuilding: (
    building: BuildingType,
    territoryIds?: string[]
  ) => void;
  batchBorderMobilization: () => void;
  batchRecruitUnits: (
    scope: BatchRecruitScope,
    unitMode?: BatchRecruitUnitMode,
    territoryId?: string,
    roundsPerCity?: number,
    spawnTerritoryId?: string,
    customUnitCounts?: BatchCustomUnitCounts
  ) => void;
  recruitFromTemplate: (
    territoryId: string,
    templateId: string,
    batches?: number
  ) => void;
  recruitBatchTemplates: (params: {
    templateCounts: Record<string, number>;
    scope: CustomBatchRecruitScope;
    targetTerritoryId?: string;
    spawnTerritoryId?: string;
    capToAffordable?: boolean;
  }) => void;
  cancelQueuedArmyRecruitment: (territoryId: string, queueItemId: string) => void;
  cancelQueuedNavalConstruction: (territoryId: string, queueItemId: string) => void;
  buyOilBulkFromNation: (
    sellerNationId: string,
    requestedAmount: number
  ) => { ok: boolean; reasonTr: string };
  createMonthlyOilDealWithNation: (
    sellerNationId: string,
    monthlyAmount: number
  ) => { ok: boolean; reasonTr: string };
  cancelMonthlyOilDealWithNation: (
    counterpartyNationId: string
  ) => { ok: boolean; reasonTr: string };
  startMissionary: (territoryId: string) => void;
  formEmpire: (empireId: string) => void;
  formCivilization: (civId: string) => void;
  executeArmyMove: (fromId: string, toId: string) => void;
  undoLastArmyOrder: () => boolean;
  redirectMarchingArmy: (movementId: string, targetId: string) => void;
  executeEmbarkToSea: (
    targetCoords: [number, number],
    targetSeaArmyId?: string | null
  ) => void;
  executeDisembarkFromSea: (
    sourceSeaArmyId: string,
    toTerritoryId: string
  ) => void;
  disbandSeaArmy: (seaArmyId: string, ratio: 0.5 | 1) => void;
  buildNavalShip: (
    territoryId: string,
    shipClass: NavalShipClass,
    count?: number
  ) => void;
  orderNavalFleetMove: (
    fleetId: string,
    targetCoords: [number, number],
    isTargetLand?: boolean,
    targetTerritoryId?: string | null
  ) => void;
  returnNavalFleetToHomePort: (fleetId: string) => void;
  disbandNavalFleet: (fleetId: string, ratio: 0.5 | 1) => void;
  modernizeNationalNavy: () => void;
  executeBatchArmyMove: (
    sourceIds: string[],
    toId: string,
    ratioOverride?: number
  ) => void;
  mergeNeighborArmies: (targetTerritoryId: string) => void;
  mergeProvinceArmies: (territoryId: string) => void;
  splitProvinceArmy: (territoryId: string, armyStackId?: string | null) => void;
  gatherAllArmies: (targetTerritoryId: string, moveRatio?: number) => void;
  disbandArmy: (territoryId: string, ratio: 0.5 | 1) => void;
  modernizeNationalArmy: () => void;
  raidEnemyTradeRoutes: () => void;
  siegeBombardment: (
    territoryId: string,
    method: 'ARTILLERY' | 'DRONE_RAID'
  ) => void;
  launchNuclearStrike: (territoryId: string) => void;
  updateTaxRate: (newRate: number) => void;
  updateMilitaryFactoryShare: (share: number) => void;
  updateEquipmentDoctrine: (doctrine: EquipmentDoctrineId) => void;
  updateBudget: (key: keyof Nation['budget'], value: number) => void;
  centralBankIntervention: () => void;
  issueWarBonds: () => void;
  /** v1.7.18 — Kredi çek (yıllık gelir tahmini verilir, teklif motorda yeniden hesaplanır) */
  takeLoan: (annualIncome: number, requestedAmount?: number) => void;
  /** v1.7.18 — Borcu erken kapat (hazine yettiği kadar) */
  repayLoan: () => void;
  changeIdeology: (newIdeology: IdeologyId) => void;
  startResearch: (techId: string) => void;
  startResearchRoute: (techId: string) => void;
  clearResearchQueue: () => void;
  cancelResearch: () => void;
  toggleAutoResearch: () => void;
  unlockTech: (techId: string) => void;
  startNationalFocus: (focusId: string) => void;
  upgradeTechAdvantage: (advantageId: TechAdvantageId) => void;
  unlockCivilizationLegacy: (legacyId: CivilizationLegacyId) => void;
  investInProvinceEconomy: (territoryId?: string, times?: number) => void;
  exploitProvinceEconomy: (territoryId?: string, times?: number) => void;
  investInProvinceManpower: (territoryId?: string, times?: number) => void;
  investInProvincePopGrowth: (territoryId?: string, times?: number) => void;
  investInProvinceTaxEfficiency: (territoryId?: string, times?: number) => void;
  upgradeNationalTaxInfrastructure: () => void;
  investInResearchAcademy: () => void;
  investInMilitaryAcademy: () => void;
  investInLogisticsMobilization: () => void;
  investInCapitalDevelopment: () => void;
  investInJusticePalace: () => void;
  investInConstructionOffice: () => void;
  enactReform: (reformId: string) => void;
  hireCourtAdvisor: (advisor: CourtAdvisor) => void;
  promoteCourtAdvisor: (slot: AdvisorSlotId) => void;
  dismissCourtAdvisor: (slot: AdvisorSlotId) => void;
  setBattleDoctrine: (doctrineId: BattleDoctrineId) => void;
  changeStateReligion: (newReligion: ReligionId) => void;
  setShowAssimilationModal: (open: boolean) => void;
  setShowFocusTreeModal: (open: boolean) => void;
  openUnitDesignerModal: (category?: UnitTemplateCategory) => void;
  closeUnitDesignerModal: () => void;
  createPlayerUnitTemplate: (params: {
    category: UnitTemplateCategory;
    name: string;
    slots: Record<string, string>;
    iconKey?: string;
    setAsDefault?: boolean;
  }) => { ok: boolean; errorMessage?: string; templateId?: string };
  upgradePlayerUnitTemplate: (params: {
    templateId: string;
    name?: string;
    slots: Record<string, string>;
    iconKey?: string;
    setAsDefault?: boolean;
  }) => { ok: boolean; errorMessage?: string };
  setDefaultPlayerUnitTemplate: (templateId: string) => {
    ok: boolean;
    errorMessage?: string;
  };
  deletePlayerUnitTemplate: (templateId: string) => {
    ok: boolean;
    errorMessage?: string;
  };
  dismissPostPeaceAssimilationPrompt: () => void;
  openPostPeaceAssimilationScreen: () => void;
  diplomaticAction: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
  sendMilitaryAid: (params: {
    targetNationId: string;
    sourceTerritoryId: string;
    armyStackId?: string | null;
    troopsToSend: number;
  }) => void;
  respondToDiplomaticOffer: (accept: boolean, offerId?: string) => void;
  respondToMilitaryAidOffer: (offerId: string, accept: boolean) => void;
  offerLandPurchase: (territoryId: string) => void;
  issueProvinceUltimatum: (territoryId: string) => void;
  applyBattleOutcome: (finalBattle: TacticalBattleState) => void;
  setPlayerNationColor: (color: string | null) => void;
  peaceDeal: (warId: string, dealType: PeaceDealType) => void;
  callAllyToWar: (warId: string, allyNationId: string) => void;
  resolvePeaceConference: (request: PeaceConferenceRequest) => void;
  dismissPeaceConquestSummary: () => void;
  acceptEnemyPeaceDictate: () => void;
  relocateCapital: (territoryId: string) => void;
  setVassalPolicy: (
    vassalId: string,
    policy: { tributeRate?: VassalTributeRate; autonomy?: VassalAutonomyLevel }
  ) => void;
  pacifyVassal: (vassalId: string) => void;
  releaseVassal: (vassalId: string) => void;
  setStraitPolicy: (straitId: string, policy: StraitPolicyMode) => void;
  setStraitNationAccess: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) => void;
  requestStraitPassage: (straitId: string) => void;
  retaliateStraitBlock: (straitId: string) => void;
  confirmPendingStraitTransit: () => void;
  dismissPendingStraitTransit: () => void;
  proposeTradeConcession: (params: {
    direction: TradeConcessionDirection;
    resource: ResourceType;
    targetNationId: string;
    durationYears: 5 | 10;
    offerMultiplier: number;
  }) => boolean;
  cancelTradeConcession: (concessionId: string) => void;
  deployOneClickFrontline: (targetEnemyNationId?: string | null) => void;
  hireNavalAdmiral: (admiralId: string) => void;
  assignAdmiralToFleet: (fleetId: string, admiralId: string | null) => void;
  setRefugeePolicy: (policy: RefugeePolicy) => void;

  sandboxEnabled: boolean;
  isSpectatorMode: boolean;
  showSandboxModal: boolean;
  sandboxPaintMode: SandboxPaintMode;
  sandboxTargetNationId: string | null;
  setSandboxEnabled: (enabled: boolean) => void;
  setSpectatorMode: (enabled: boolean) => void;
  setShowSandboxModal: (open: boolean) => void;
  setSandboxPaintMode: (mode: SandboxPaintMode) => void;
  setSandboxTargetNationId: (nationId: string | null) => void;
  exploreTerritory: (territoryId: string) => void;
  colonizeTerritory: (territoryId: string) => void;
  sandboxPaintTerritory: (territoryId: string) => boolean;
  sandboxSwitchPlayerNation: (targetNationId: string) => void;
  sandboxInjectResources: (
    targetNationId: string,
    preset: SandboxResourcePreset
  ) => void;
  sandboxApplyCustomResource: (params: {
    targetNationId?: string;
    territoryId?: string | null;
    resourceType: SandboxCustomResourceType;
    mode: SandboxCustomResourceMode;
    amount: number;
  }) => void;
  sandboxInstantCompleteQueues: (targetNationId: string) => void;
  sandboxRevealAllWorld: () => void;
  sandboxDiplomacyOverride: (
    actorNationId: string,
    targetNationId: string,
    override: SandboxDiplomacyOverride
  ) => void;

  isCustomNationPickerActive: boolean;
  customNationDraft: CustomNationDraft;
  openCustomNationCreator: () => void;
  closeCustomNationCreator: () => void;
  updateCustomNationDraft: (partial: Partial<CustomNationDraft>) => void;
  toggleCustomNationProvince: (territoryId: string) => void;
  setCustomNationCapital: (territoryId: string) => void;
  clearCustomNationProvinces: () => void;
  resetCustomNationDraft: () => void;
  activeCommunityScenario: CommunityScenarioDefinition | null;
  loadCommunityScenarioForSetup: (scenario: CommunityScenarioDefinition) => void;
  clearCommunityScenario: () => void;
}

export type GameStoreSlice<T> = StateCreator<GameStoreState, [], [], T>;

export function generateWorldSeed(): number {
  return (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0 || 1337;
}

export { evaluateCampaignOutcome } from '../engine/core/campaignOutcome';
