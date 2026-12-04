import { StateCreator } from 'zustand';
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
  EnemyPeaceDictateOffer,
  EnemyWarJustificationAlert,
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
  PendingWarMoveRequest,
  PostPeaceAssimilationPrompt,
  RecruitFeedbackEvent,
  ReligionId,
  SeaArmy,
  SpeedLevel,
  SuccessionChoiceOption,
  SuccessionEvent,
  SupplyOverflowAlert,
  TacticalBattleState,
  TechAdvantageId,
  Territory,
  UnitType,
  WarAnnouncement,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import { GeoCountryFeature } from '../engine/worldBuilder';
import { SaveSlotId, SaveSlotMetadata, SaveSlotRecord } from '../engine/saveManager';
import { GameSettings } from '../engine/gameSettings';
import {
  BatchRecruitScope,
  BatchRecruitUnitMode,
  SpecialtyProductionId,
} from '../engine/empireAndArmyActions';
import { PeaceConferenceRequest } from '../engine/diplomacyAndWarActions';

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
  activeSupplyOverflowAlert: SupplyOverflowAlert | null;
  activeEnemyWarJustificationAlert: EnemyWarJustificationAlert | null;
  pendingWarMove: PendingWarMoveRequest | null;
  moveRatio: number;
  aiCommanderEnabled: boolean;
  aiCommanderStance: AiCommanderStance;
  aiCommanderScope: AiCommanderDomainScope;
  soundEnabled: boolean;
  settings: GameSettings;
  toastMessage: string | null;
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
  recentRecruitFeedback: RecruitFeedbackEvent | null;
  showNewsDrawer: boolean;
  latestAnnualNewspaper: AnnualNewspaperEdition | null;
  unreadAnnualNewspapers: AnnualNewspaperEdition[];
  viewingAnnualNewspapers: AnnualNewspaperEdition[];
  showAnnualNewspaperModal: boolean;
  showSystemModal: boolean;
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
    roundsPerCity?: number
  ) => void;
  startMissionary: (territoryId: string) => void;
  formEmpire: (empireId: string) => void;
  formCivilization: (civId: string) => void;
  executeArmyMove: (fromId: string, toId: string) => void;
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
  updateBudget: (key: keyof Nation['budget'], value: number) => void;
  centralBankIntervention: () => void;
  issueWarBonds: () => void;
  changeIdeology: (newIdeology: IdeologyId) => void;
  startResearch: (techId: string) => void;
  startResearchRoute: (techId: string) => void;
  clearResearchQueue: () => void;
  cancelResearch: () => void;
  toggleAutoResearch: () => void;
  unlockTech: (techId: string) => void;
  upgradeTechAdvantage: (advantageId: TechAdvantageId) => void;
  unlockCivilizationLegacy: (legacyId: CivilizationLegacyId) => void;
  investInProvinceEconomy: (territoryId?: string) => void;
  investInProvinceManpower: (territoryId?: string) => void;
  upgradeNationalTaxInfrastructure: () => void;
  investInResearchAcademy: () => void;
  investInMilitaryAcademy: () => void;
  investInLogisticsMobilization: () => void;
  investInCapitalDevelopment: () => void;
  investInJusticePalace: () => void;
  enactReform: (reformId: string) => void;
  hireCourtAdvisor: (advisor: CourtAdvisor) => void;
  promoteCourtAdvisor: (slot: AdvisorSlotId) => void;
  dismissCourtAdvisor: (slot: AdvisorSlotId) => void;
  setBattleDoctrine: (doctrineId: BattleDoctrineId) => void;
  changeStateReligion: (newReligion: ReligionId) => void;
  setShowAssimilationModal: (open: boolean) => void;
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
  offerLandPurchase: (territoryId: string) => void;
  issueProvinceUltimatum: (territoryId: string) => void;
  applyBattleOutcome: (finalBattle: TacticalBattleState) => void;
  setPlayerNationColor: (color: string | null) => void;
  peaceDeal: (warId: string, dealType: PeaceDealType) => void;
  callAllyToWar: (warId: string, allyNationId: string) => void;
  resolvePeaceConference: (request: PeaceConferenceRequest) => void;
  acceptEnemyPeaceDictate: () => void;
}

export type GameStoreSlice<T> = StateCreator<GameStoreState, [], [], T>;

export function generateWorldSeed(): number {
  return (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0 || 1337;
}

export function evaluateCampaignOutcome(
  territories: Record<string, Territory>,
  playerNationId: string,
  dismissedVictoryBanner: boolean,
  options?: {
    hasPendingEnemyPeaceDictate?: boolean;
    activeWars?: ActiveWar[];
  }
): 'VICTORY' | 'DEFEAT' | null {
  const all = Object.values(territories);
  if (all.length === 0) return null;
  let ownedCount = 0;
  let occupiedPlayerHomelandCount = 0;
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    if (t.ownerId === playerNationId) {
      ownedCount++;
    } else if (
      t.isOccupied &&
      (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
    ) {
      occupiedPlayerHomelandCount++;
    }
  }
  if (ownedCount === 0) {
    // Defer DEFEAT while Enemy Peace Dictate modal is pending OR player homeland is wartime-occupied in an active war
    const hasActivePlayerWar = Boolean(
      options?.activeWars?.some(
        (w) =>
          w.attackerId === playerNationId ||
          w.defenderId === playerNationId ||
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      )
    );
    if (
      options?.hasPendingEnemyPeaceDictate ||
      (occupiedPlayerHomelandCount > 0 && hasActivePlayerWar)
    ) {
      return null;
    }
    return 'DEFEAT';
  }
  if (!dismissedVictoryBanner && ownedCount >= Math.ceil(all.length * 0.45)) {
    return 'VICTORY';
  }
  return null;
}
