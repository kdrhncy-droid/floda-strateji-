import type { EpidemicPolicy, NationLoan, NationStrategyFields, ResourceType, SpyNetworkState } from './economy';
import type { UnitComposition, UnitType } from './navalAndAidTypes';
import type { QueuedTemplateFields, UnitTemplateRefFields } from './unitDesigner';
export type { ResourceType };
export * from './navalAndAidTypes';
export * from './unitDesigner';
export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'VICTORY_SUMMARY';

export type CampaignDifficulty = 'EASY' | 'NORMAL' | 'REALISTIC' | 'HARD' | 'LEGENDARY';

export type EquipmentDoctrineId = 'BALANCED' | 'ARMOR_SPEARHEAD' | 'INFANTRY_FIREPOWER' | 'AIR_ARTILLERY_DOMINANCE' | 'ANTI_ARMOR_DEFENSE';
export type TechAdvantageId =
  | 'TAX_PRODUCTION' | 'ARMY_DISCIPLINE' | 'SIEGE_SPEED' | 'CONSTRUCTION_EFFICIENCY'
  | 'MANPOWER_GROWTH' | 'ASSIMILATION_SPEED' | 'DIPLOMATIC_REPUTATION' | 'RESEARCH_CAP'
  | 'MAX_CAPITAL_LEVEL' | 'MAX_MILITARY_ACADEMY_LEVEL' | 'MAX_LOGISTICS_LEVEL'
  | 'MAX_JUSTICE_PALACE_LEVEL' | 'MAX_CONSTRUCTION_OFFICE_LEVEL'
  | 'DIPLOMATIC_CAPACITY' | 'ENERGY_GRID_MASTERY' | 'ARMY_LOGISTICS_UPKEEP' | 'CONSTRUCTION_CAPACITY' | 'RESEARCH_ACCELERATION' | 'OIL_STORAGE_LOGISTICS';

export interface TechAdvantageDefinition {
  id: TechAdvantageId;
  name: string;
  shortLabel: string;
  category: 'ECONOMY' | 'MILITARY' | 'ADMINISTRATION' | 'SCIENCE';
  maxTier: number;
  perTierSummary: string;
  description: string;
  iconKey:
    | 'coins'
    | 'sword'
    | 'castle'
    | 'hammer'
    | 'users'
    | 'flag'
    | 'diplomacy'
    | 'flask'
    | 'crown'
    | 'scale'
    | 'truck'
    | 'handshake' | 'zap' | 'sparkles';
}

export type GameModeId =
  | 'EMPIRES_1440' | 'EMPIRES_1512' | 'EMPIRES_1683'
  | 'VICTORIA_1836' | 'SICK_MAN_1876' | 'GREAT_WAR_1914'
  | 'WW2_1934' | 'WW2_1939' | 'COLD_WAR_1950'
  | 'POST_SOVIET_1991' | 'STANDARD_2026';

export type MapMode =
  | 'POLITICAL'
  | 'ECONOMIC'
  | 'ECONOMIC_EFFICIENCY'
  | 'POPULATION_DENSITY'
  | 'RESOURCES'
  | 'WARS'
  | 'DIPLOMATIC'
  | 'MILITARY'
  | 'RELIGION'
  | 'CULTURE'
  | 'ASSIMILATION'
  | 'TERRAIN'
  | 'WEATHER'
  | 'IDEOLOGY';

export type TerrainType = 'OVA' | 'DAGLIK' | 'ORMAN' | 'COL' | 'METROPOL';

export type SpeedLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type IdeologyId =
  | 'DEMOCRACY'
  | 'AUTHORITARIAN'
  | 'MONARCHY'
  | 'CONSTITUTIONAL_MONARCHY'
  | 'SOCIALIST'
  | 'MILITARY_JUNTA'
  | 'TECHNO_CORPORATISM';

export type BuildingType =
  | 'factory'
  | 'barracks'
  | 'fortress'
  | 'university'
  | 'tradeHub'
  | 'supplyDepot'
  | 'shipyard'
  | 'mint'
  | 'granary'
  | 'school'
  | 'highSchool'
  | 'capitalPalace'
  | 'armyHearth'
  | 'artilleryFoundry'
  | 'courthouse'
  | 'roadNetwork'
  | 'observatory'
  | 'monument' | 'nationalMuseum' | 'powerPlant' | 'hospital' | 'policeStation' | 'fusionReactor' | 'airDefenseComplex' | 'militaryAcademy' | 'industrialComplex' | 'centralBankBranch' | 'researchCenter' | 'diplomaticEmbassy' | 'weaponsFactory' | 'tankFactory' | 'oilRefinery';

export type CivilizationLegacyBranch =
  | 'ADMINISTRATION'
  | 'ECONOMY'
  | 'MILITARY'
  | 'DIPLOMACY';

export type CivilizationLegacyId =
  | 'EFFICIENT_INFRASTRUCTURE'
  | 'EFFICIENT_TAXATION'
  | 'UNIFIED_BUREAUCRACY'
  | 'IMPERIAL_PROSPERITY'
  | 'INNOVATION_HUBS'
  | 'MERCHANT_COUNCIL'
  | 'AGRICULTURAL_REVOLUTION'
  | 'ECONOMIC_BOOM'
  | 'CENTRALIZED_COMMAND'
  | 'IMPERIAL_DOCTRINE'
  | 'VETERAN_GENERALS'
  | 'ARMY_TRADITION'
  | 'CONQUEST_CLAIMS'
  | 'DIPLOMATIC_CORPS'
  | 'ALLIANCE_HEGEMONY'
  | 'DIPLOMATIC_DETENTE'
  | 'ENERGY_SOVEREIGNTY'
  | 'INDUSTRIAL_SYNERGY'
  | 'ELITE_CORPS_TRADITION'
  | 'CULTURAL_SOFT_POWER'
  | 'GOVERNORATE_CHARTERS'
  | 'MARITIME_CHARTERS'
  | 'FORTRESS_ENGINEERING'
  | 'CHANCERY_NETWORK' | 'STRATEGIC_OIL_RESERVES';

export interface CivilizationLegacyDefinition {
  id: CivilizationLegacyId;
  branch: CivilizationLegacyBranch;
  name: string;
  description: string;
  maxTier: 5;
  tierCosts: [number, number, number, number, number];
  tierSummaries: [string, string, string, string, string];
}

export type NavalShipClass = 'heavy' | 'ranged' | 'fast';

/** 4 naval eras x 3 classes = 12 distinct warships across campaigns & tech progression */
export type NavalEraTier = 0 | 1 | 2 | 3;

export interface NavalShipComposition {
  heavy: number;
  ranged: number;
  fast: number;
}

export interface NavalShipDefinition {
  id: string;
  eraTier: NavalEraTier;
  shipClass: NavalShipClass;
  name: string;
  shortName: string;
  roleLabel: string;
  description: string;
  attack: number;
  defense: number;
  hullHp: number;
  /** Movement speed multiplier across open sea (Fast > Ranged > Heavy) */
  speedMult: number;
  /** Coastal blockade radius in spherical degrees (Ranged widest, Heavy medium, Fast narrow) */
  blockadeRadiusDeg: number;
  /** Expensive gold construction cost compared to land regiments */
  goldCost: number;
  /** High daily gold maintenance cost per warship */
  dailyUpkeepGold: number;
  buildDays: number;
  requiredTechId?: string;
}

export interface NavalFleet extends UnitTemplateRefFields {
  id: string;
  ownerId: string;
  name: string;
  /** Open-sea coordinates [lon, lat]; fleets can NEVER enter land */
  coords: [number, number];
  /** Coastal province belonging to owner where this fleet is based/anchored */
  homePortTerritoryId: string;
  /** Ship generation tier; upgrades ONLY when the nation modernizes its navy */
  eraTier: NavalEraTier;
  ships: NavalShipComposition;
  morale: number; // 0..100
  hpPct: number; // 0..100
  movingToCoords?: [number, number];
  moveFromCoords?: [number, number];
  moveProgress?: number; // 0..100
  targetSeaName?: string;
  /** Remaining maritime sea-lane waypoints after movingToCoords completes */
  seaWaypoints?: [number, number][];
  /** True while a defeated fleet is actively disengaging back to a safe port/waters */
  isRetreating?: boolean;
  /** Tick until which hostile fleets cannot re-engage this fleet after defeat/retreat */
  retreatImmunityUntilTick?: number;
  admiralId?: string;
}

import type { NavalAdmiral, RefugeePolicy } from './grandSystems';
export type { GreatCanalId, NavalAdmiral, NavalAdmiralPortraitKey, RefugeePolicy } from './grandSystems';

export interface ActiveNavalBattle {
  id: string;
  seaZoneName: string;
  coords: [number, number];
  attackerId: string;
  defenderId: string;
  attackerFleetId: string;
  defenderFleetId: string;
  attackerShips: NavalShipComposition;
  defenderShips: NavalShipComposition;
  attackerInitialShips: number;
  defenderInitialShips: number;
  attackerEraTier: NavalEraTier;
  defenderEraTier: NavalEraTier;
  attackerMorale: number; // 0..100
  defenderMorale: number; // 0..100
  attackerDamageCarry?: number;
  defenderDamageCarry?: number;
  round: number;
  startedTick: number;
}

export interface SupplyBuildingUpgradeOption {
  buildingId: 'supplyDepot' | 'granary' | 'shipyard' | 'barracks' | 'fortress';
  name: string;
  currentLevel: number;
  supplyBonusPerLevel: number;
  capitalBonusNote?: string;
  recommended: boolean;
}

export interface SupplyOverflowAlert {
  id: string;
  territoryId: string;
  territoryName: string;
  coords: [number, number];
  currentTroops: number;
  supplyLimit: number;
  excessTroops: number;
  weatherLabel: string;
  isCapital: boolean;
  isCoastal: boolean;
  upgradeOptions: SupplyBuildingUpgradeOption[];
  createdAtMs: number;
}

export interface QueuedNavalShipConstruction extends QueuedTemplateFields {
  id: string;
  shipClass: NavalShipClass;
  eraTier: NavalEraTier;
  count: number;
  progressDays: number;
  totalDays: number;
  goldCost: number;
  label: string;
}

export interface Commander {
  id: string;
  name: string;
  title: string;
  specialty: string;
  costGold: number;
  attackBonus: number; // %
  defenseBonus: number; // %
  casualtyReduction: number; // %
}

export interface BuildingDefinition {
  id: BuildingType;
  name: string;
  eraName1440?: string;
  eraName1512?: string;
  eraName1876?: string;
  eraName1934?: string;
  description: string;
  baseCost: number;
  baseBuildDays?: number;
  maxLevel: number;
  effectSummary: string;
  requiresCoastal?: boolean;
  requiresCapital?: boolean;
  requiredTechId?: string;
  artKey?: TechArtKey;
  legacyMonthly?: number;
}

export interface IdeologyDefinition {
  id: IdeologyId;
  name: string;
  description: string;
  color: string;
  taxBonus: number; // %
  militaryAttackBonus: number; // %
  manpowerGrowthBonus: number; // %
  researchBonus: number; // %
  unrestReduction: number;
  diplomacyModifier: number;
}

export type TechBranch = 'MILITARY' | 'ECONOMY' | 'ADMINISTRATION' | 'SCIENCE';

export type TechArtKey =
  | 'INFANTRY'
  | 'ARTILLERY'
  | 'NAVAL'
  | 'FORTRESS'
  | 'TREASURY'
  | 'TRADE'
  | 'AGRICULTURE'
  | 'COURT'
  | 'OBSERVATORY'
  | 'ENGINEERING';

export interface TechDefinition {
  id: string;
  name: string;
  shortTitle?: string;
  branch: TechBranch;
  tier: number;
  subRow?: 0 | 1;
  artKey?: TechArtKey;
  cost: number;
  prerequisite?: string;
  linkedPrerequisites?: string[];
  /** Repeatable capstone research; completion grants points without adding a duplicate unlock. */
  repeatable?: boolean;
  description: string;
  effectLabel: string;
}

export interface ReformDefinition {
  id: string;
  name: string;
  category: string;
  costGold: number;
  costResearch: number;
  description: string;
  effectLabel: string;
}

export interface FormableEmpireDefinition {
  id: string;
  name: string;
  eraTitle1440?: string;
  eraTitle1876?: string;
  eraTitle1934?: string;
  eraTitle2026?: string;
  regionLabel?: string;
  capitalTerritoryId?: string;
  capitalName?: string;
  requiresPeace?: boolean;
  stage?: 1 | 2 | 3;
  prerequisiteEmpireId?: string;
  keepIdentity?: boolean;
  newFlagCode: string;
  newColor: string;
  ideologyOnFormation?: IdeologyId;
  requiredProvinces: number;
  requiredCountryPrefixes?: string[];
  excludedTerritoryIds?: string[];
  requiredTerritoryIds?: string[];
  requiredTerritoryNames?: string[];
  requiredTechCount?: number;
  requiredStability?: number;
  goldCost?: number;
  allowedNationIds?: string[];
  description: string;
  bonusSummary: string;
  treasuryReward: number;
  manpowerReward: number;
  stabilityReward: number;
  permanentTaxBonusPct?: number;
  permanentMilitaryBonusPct?: number;
  permanentResearchBonusPct?: number;
  permanentAssimilationBonusPct?: number;
  category?: 'RISE_ERA' | 'CONQUEST_DECISION';
  prestigeReward?: number;
  imperialTitleReward?: string;
}

export type AiCommanderStance = 'BALANCED' | 'AGGRESSIVE' | 'DEFENSIVE';

export type AiCommanderDomainScope = 'LAND_ONLY' | 'NAVAL_ONLY' | 'BOTH';

export type AiPersonality =
  | 'CONQUEROR'
  | 'MERCHANT'
  | 'DEFENDER'
  | 'REVANCHIST';

export type SeasonId = 'WINTER' | 'SPRING' | 'SUMMER' | 'AUTUMN';

export type ClimateZoneId =
  | 'SUBARCTIC'
  | 'MONSOON'
  | 'ARID'
  | 'ALPINE'
  | 'TEMPERATE';

export type WeatherConditionId =
  | 'CLEAR'
  | 'MILD_WINTER'
  | 'SEVERE_WINTER'
  | 'MONSOON'
  | 'MUD_THAW'
  | 'HEATWAVE';

export type DiplomaticOfferKind =
  | 'TRADE'
  | 'NON_AGGRESSION'
  | 'DEFENSIVE_PACT'
  | 'OFFENSIVE_PACT'
  | 'MILITARY_ACCESS'
  | 'TRIBUTE_GIFT'
  | 'CALL_TO_ARMS_DEFENSIVE'
  | 'CALL_TO_ARMS_OFFENSIVE'
  | 'TERRITORIAL_DEMAND';

export interface IncomingDiplomaticOffer {
  id: string;
  fromNationId: string;
  kind: DiplomaticOfferKind;
  goldGift?: number;
  warId?: string;
  targetNationId?: string;
  demandedTerritoryIds?: string[];
  grantCoreOnTransfer?: boolean;
  warOnRefusal?: boolean;
  regionLabel?: string;
  createdTick: number;
  expiresTick: number;
  message: string;
}

export interface PostPeaceAssimilationPrompt {
  id: string;
  enemyName: string;
  territoryIds: string[];
  territoryNames: string[];
  createdTick: number;
}

export interface EnemyPeaceDictateOffer {
  id: string; warId: string; warName: string; winnerNationId: string;
  annexedTerritoryIds: string[]; annexedTerritoryNames: string[];
  goldReparations: number; vassalizePlayer: boolean;
  playerRemainingProvincesAfter: number; createdTick: number;
  isCoalitionLiberation?: boolean; liberatedNationNames?: string[];
}

export interface TerritoryExplorationOrder {
  nationId: string; progressDays: number; totalDays: number; expeditionTroops?: number;
}

export interface TerritoryColonizationOrder {
  nationId: string; progressDays: number; totalDays: number; expeditionTroops: number;
}

export interface StationedArmy {
  id: string;
  ownerId: string;
  troops: number;
  units: UnitComposition;
  /** Consecutive days this stationed detachment has been cut off from its owner's supply network */
  unsuppliedDays?: number;
  /** Source recorded during the latest daily supply check. */
  supplySource?: 'NAVAL';
  /** Donor nation ID when received via Military Aid */
  donorNationId?: string;
  /** Preserved military technology multiplier from donor nation */
  techMultiplierOverride?: number;
  /** Preserved modernized army tier from donor nation */
  modernizedTierOverride?: number;
}

export interface ProvinceArmyStack extends UnitTemplateRefFields {
  id: string;
  name?: string;
  troops: number;
  units: UnitComposition;
  /**
   * v1.7.0 AoH3 Alay Toparlanması: when set, this regrouping stack refills from national
   * manpower every day until it reaches this size (set after a retreat), then the marker clears.
   */
  recoverTargetTroops?: number;
  /** Donor nation ID when received via Military Aid */
  donorNationId?: string;
  /** Preserved military technology multiplier from donor nation */
  techMultiplierOverride?: number;
  modernizedTierOverride?: number;
}

export interface PendingWarMoveRequest {
  fromId: string;
  sourceTerritoryIds?: string[];
  sourceSeaArmyId?: string;
  armyStackId?: string | null;
  moveRatio?: number;
  toId: string;
  targetNationId: string;
  /** When targetNationId is already an active war enemy but a neutral country blocks the land corridor */
  corridorBlockingNationId?: string;
}

export interface TerritoryBuildings {
  factory: number;
  barracks: number;
  fortress: number;
  university: number;
  tradeHub: number;
  supplyDepot: number;
  shipyard?: number;
  mint?: number;
  granary?: number;
  school?: number;
  highSchool?: number;
  capitalPalace?: number;
  armyHearth?: number;
  artilleryFoundry?: number;
  courthouse?: number;
  roadNetwork?: number;
  observatory?: number;
  monument?: number; nationalMuseum?: number;
  powerPlant?: number; hospital?: number; policeStation?: number; fusionReactor?: number; airDefenseComplex?: number; militaryAcademy?: number; industrialComplex?: number; centralBankBranch?: number; researchCenter?: number; diplomaticEmbassy?: number; weaponsFactory?: number; tankFactory?: number; oilRefinery?: number;
}

export interface Territory {
  id: string;
  name: string;
  ownerId: string;
  coreOwnerId: string;
  isCapital?: boolean;
  /** Unclaimed frontier province available for colonization ("Sahipsiz Toprak") */
  isUnclaimed?: boolean;
  /** Terra Incognita veiled province requiring an exploration expedition ("Keşfedilmemiş Toprak") */
  isUnexplored?: boolean;
  /** Active army/expedition exploration order */
  explorationProgress?: TerritoryExplorationOrder | null;
  /** Active colonial settlement order */
  colonizationProgress?: TerritoryColonizationOrder | null;
  /**
   * Tier-3 admin unit (ilçe / sancak) added in the expanded map.
   * Undefined/false keeps legacy save compatibility.
   */
  isDistrict?: boolean;
  /**
   * High-density AoH3 sub-district added on top of the 918-province baseline.
   * Preserves calibrated macro-economic empireScale and starting manpower caps.
   */
  isDenseSubDistrict?: boolean;
  isCoastal?: boolean;
  /** Verified open-water anchorage coordinate right off this coastal territory's shoreline */
  portAnchor?: [number, number];
  terrain?: TerrainType;
  fiefLordId?: string | null;
  fiefRetinueGranted?: boolean;
  castleWallHp?: number; // 0-100
  population: number; // in thousands
  baseGdp: number; // daily base economic output
  /** Cumulative AoH3-style "Invest in Economy" bonus added to this province (bounded by urban/population cap) */
  economyInvested?: number;
  /** Cumulative province Manpower Investment levels boosting monthly manpower & pool cap */
  manpowerInvested?: number;
  /** Cumulative province Population Growth Rate Investment levels boosting monthly population growth */
  populationGrowthInvested?: number;
  /** Cumulative province Tax Efficiency Investment levels boosting local tax revenue */
  taxEfficiencyInvested?: number;
  resource: ResourceType;
  buildings: TerritoryBuildings;
  garrison: number; // total stationed troops in this territory
  units: UnitComposition;
  /** Consecutive days this province's garrison has been cut off from its owner's supply network */
  unsuppliedDays?: number;
  /** Separate non-merged army stacks belonging to the province owner (sum of troops === garrison) */
  ownArmies?: ProvinceArmyStack[];
  /** Allied or friendly military-access armies stationed inside this province */
  stationedArmies?: StationedArmy[];
  unrest: number; // 0-100
  isOccupied: boolean;
  occupiedById?: string;
  /** Pre-war / pre-occupation owner id so co-belligerent ally provinces return to their actual owner at peace */
  occupiedFromId?: string;
  /** Nation from which this province seceded in a domestic rebellion so reconquest restores ownership cleanly */
  rebelledFromOwnerId?: string;
  /**
   * v1.7.0 nation-less rebellion (Ülkesiz / Barışsız İsyan): insurgents hold this province. The legal owner
   * (`ownerId`) never changes — no old state is restored, no war is declared and no peace conference exists.
   * The garrison is the rebel militia; the sovereign's army marching in starts a suppression siege.
   */
  rebelHeld?: boolean;
  /** Game day (tick) the insurgents took over, for "X gündür isyanda" readouts and rebel growth. */
  rebelHeldSinceTick?: number;
  /** Most recent uprising/spread/crushed event, scoped to its sovereign for cooldown and saves. */
  lastRebellionTick?: number;
  lastRebellionOwnerId?: string;
  centroid: [number, number]; // [lon, lat]
  neighbors: string[]; // adjacent territory IDs
  siege?: ActiveSiege | null;
  assimilation?: number; // 0 to 100% (Core status)
  isAssimilating?: boolean; // active assimilation ongoing
  constructionQueue?: QueuedBuildingConstruction[]; // ongoing building construction projects
  recruitmentQueue?: QueuedArmyRecruitment[]; // ongoing troop training orders
  navalBuildQueue?: QueuedNavalShipConstruction[]; // ongoing warship construction orders
  religion?: ReligionId;
  culture?: CultureId;
  missionary?: ActiveMissionaryConversion | null;
}

export type ReligionId =
  | 'ISLAM_SUNNI'
  | 'ISLAM_SHIA'
  | 'CHRISTIAN_ORTHODOX'
  | 'CHRISTIAN_CATHOLIC'
  | 'TENGERISM_STEPPE'
  | 'BUDDHISM_EAST'
  | 'HINDUISM_VEDIC'
  | 'INDIGENOUS_AMERICAN';

export interface ReligionDefinition {
  id: ReligionId;
  name: string;
  symbol: string;
  color: string;
  description: string;
  moralBonus: number;
  stabilityBonus: number;
}

export type CultureId =
  | 'TURKIC_OGHUZ'
  | 'GREEK_BYZANTINE'
  | 'ARABIC_LEVANT'
  | 'PERSIAN_IRANIC'
  | 'SLAVIC_EAST_SOUTH'
  | 'GERMANIC_CENTRAL'
  | 'ROMANCE_LATIN'
  | 'MONGOL_STEPPE'
  | 'SINIC_HAN'
  | 'JAPANESE_YAMATO'
  | 'AMERINDIAN';

export interface CultureDefinition {
  id: CultureId;
  name: string;
  color: string;
  description: string;
}

export interface ActiveMissionaryConversion {
  targetReligion: ReligionId;
  progressDays: number;
  totalDays: number;
}

export interface ActiveResearchProject {
  techId: string;
  progress: number; // accumulated research points
  totalCost: number; // required research points
  startedTick: number;
}

export interface QueuedBuildingConstruction {
  id: string;
  building: keyof TerritoryBuildings;
  targetLevel: number;
  progressDays: number;
  totalDays: number;
  goldCost: number;
  gdpBonus?: number;
  specialtyName?: string;
}

export interface QueuedArmyRecruitment extends QueuedTemplateFields {
  id: string;
  unitType?: UnitType | 'MIXED';
  unitMode?: UnitType | 'MIXED';
  troops: number;
  units: UnitComposition;
  progressDays: number;
  totalDays: number;
  startedTick?: number;
  goldCost?: number;
  label: string;
  spawnTerritoryId?: string;
}

export interface ActiveSiege {
  territoryId: string;
  fromTerritoryId?: string;
  attackerId: string;
  defenderId: string;
  attackerTroops: number;
  attackerUnits?: UnitComposition;
  /** Post-battle recovery entitlement, applied after the siege ends. */
  attackerRecoverTargetTroops?: number;
  attackerTechMultiplierOverride?: number;
  progress: number; // 0 to 100%
  wallIntegrity: number; // 0 to 100
  startedTick: number;
  lastBombardTick?: number;
  continueRouteQueue?: string[];
  continueFinalDestinationId?: string;
}

export interface BudgetAllocation {
  military: number; // 0-100
  economy: number; // 0-100
  research: number; // 0-100
  welfare: number; // 0-100
}

export type RulerTraitId =
  | 'CONQUEROR'
  | 'JUST_LAWGIVER'
  | 'MERCHANT_PRINCE'
  | 'SIEGE_MASTER'
  | 'MASTER_DIPLOMAT'
  | 'REFORMER'
  | 'IRON_WILL'
  | 'SCHOLAR'
  | 'AMBITIOUS'
  | 'CAUTIOUS';

export type RulerDeathCause =
  | 'NATURAL_AGE'
  | 'ILLNESS'
  | 'CAMPAIGN_WOUNDS'
  | 'PALACE_COUP'
  | 'HUNTING_ACCIDENT'
  | 'TERM_ENDED'
  | 'ELECTION_LOST';

export interface NationRuler {
  id: string;
  name: string;
  title: string;
  dynastyName: string;
  birthYear: number;
  reignStartYear: number;
  reignStartTick: number;
  admin: number; // 1-6 (İdare)
  diplomacy: number; // 1-6 (Diplomasi)
  military: number; // 1-6 (Askerlik)
  traitId: RulerTraitId;
  isElected?: boolean;
  termLimitYears?: number;
}

export interface RulerHeir {
  name: string;
  title: string;
  dynastyName: string;
  birthYear: number;
  admin: number; // 1-6
  diplomacy: number; // 1-6
  military: number; // 1-6
  traitId: RulerTraitId;
  isHistorical?: boolean;
}

export interface PastRulerRecord {
  name: string;
  title: string;
  dynastyName: string;
  reignStartYear: number;
  reignEndYear: number;
  ageAtEnd: number;
  cause: RulerDeathCause;
  admin: number;
  diplomacy: number;
  military: number;
  traitId: RulerTraitId;
}

export interface SuccessionChoiceOption {
  id:
    | 'CORONATION_DONATIVE'
    | 'FRUGAL_TRANSITION'
    | 'REELECT_INCUMBENT'
    | 'NEW_MANDATE';
  label: string;
  subtitle: string;
  effectSummary: string;
  goldCost: number;
  stabilityDelta: number;
  prestigeDelta: number;
}

export interface SuccessionEvent {
  id: string;
  nationId: string;
  nationName: string;
  isElection: boolean;
  eventYear: number;
  previousRuler: PastRulerRecord;
  incomingRuler: NationRuler;
  nextHeir: RulerHeir | null;
  headline: string;
  description: string;
  options: SuccessionChoiceOption[];
}

export type AdvisorSlotId =
  | 'ADMINISTRATIVE'
  | 'ECONOMIC'
  | 'INNOVATION'
  | 'MILITARY';

export type AdvisorBonusKind =
  | 'CONSTRUCTION_COST'
  | 'CONSTRUCTION_SPEED'
  | 'ASSIMILATION_SPEED'
  | 'TAX_EFFICIENCY'
  | 'PRODUCTION_INCOME'
  | 'ECONOMY_INVEST_COST'
  | 'MONTHLY_RESEARCH'
  | 'MONTHLY_LEGACY'
  | 'RESEARCH_SPEED'
  | 'ARMY_ATTACK'
  | 'ARMY_DEFENSE'
  | 'ARMY_UPKEEP'
  | 'MANPOWER_RECOVERY';

export interface CourtAdvisorBonus {
  kind: AdvisorBonusKind;
  /** Base magnitude at Skill Level 1 (scales with skillLevel 1..3) */
  baseValue: number;
}

export interface CourtAdvisor {
  id: string;
  slot: AdvisorSlotId;
  name: string;
  birthYear: number;
  hiredYear: number;
  skillLevel: number; // 1..maxSkill
  maxSkill: number;
  portraitVariant: number; // 0..2 deterministic art variation
  bonuses: [CourtAdvisorBonus, CourtAdvisorBonus];
}

export type BattleDoctrineId =
  | 'CAREFUL_ADVANCE'
  | 'SHOCK_ASSAULT'
  | 'IRON_DEFENSE';

export interface Nation extends NationStrategyFields {
  id: string;
  tag?: string;
  name: string;
  flagCode: string;
  color: string;
  /** Identity color before player customization, stored in saves. */
  defaultMapColor?: string;
  capitalTerritoryId: string;
  ideology: IdeologyId;
  treasury: number;
  diplomacyPoints?: number; // 0-100; replenishes daily and fuels diplomatic actions
  manpower: number;
  stability: number; // 0-100
  inflation: number; // 0-100%
  researchPoints: number;
  activeResearch?: ActiveResearchProject | null;
  researchQueue?: string[];
  autoResearch?: boolean;
  researchProgressByTech?: Record<string, number>;
  stateReligion?: ReligionId;
  primaryCulture?: CultureId;
  taxRate: number; // 10 - 60%
  budget: BudgetAllocation;
  aggressiveExpansion: number; // 0-100 (triggers coalitions > 50)
  unlockedTechs: string[];
  techAdvantagePoints?: number; // Unspent civilization/technology advantage points (+1 per completed tech, +1 extra at every fifth unlocked tech)
  techAdvantages?: Partial<Record<TechAdvantageId, number>>; // 0..5 tier per advantage
  /** AoH3 Civilization Legacy Points (Medeniyet Mirası Puanı) accumulated monthly from monuments, museums, palace & prestige */
  legacyPoints?: number;
  /** Unlocked tiers (0..3) in the 4-branch Civilization Legacy tree */
  civilizationLegacies?: Partial<Record<CivilizationLegacyId, number>>;
  /** National AoH3 Tax & Infrastructure investment tier (0..10) */
  economyInvestmentTier?: number;
  /** National AoH3 Academy & Research investment tier (0..10) */
  researchInvestmentTier?: number;
  /** National Military Academy permanent investment tier (0..20 with Tech Advantage) */
  militaryAcademyTier?: number;
  logisticsInvestmentTier?: number; // National Logistics & Mobilization permanent investment tier (0..20 with Tech Advantage)
  constructionOfficeTier?: number; // National Construction Office level 0..10 (up to 20 with Tech Advantage); one additional simultaneous site per level.
  /** National Capital permanent development tier (0..20 with Tech Advantage) */
  capitalInvestmentTier?: number;
  /** National Palace of Justice (Adalet Sarayı) investment tier reducing national Crime Rate (0..20 with Tech Advantage) */
  justicePalaceTier?: number;
  startingResearchCapBonus?: number; // Scenario & power-tier starting research ceiling offset
  enactedReforms: string[];
  recruitedGeneralIds: string[];
  activeGeneralId: string | null;
  clanInfluence?: number; // Bannerlord-style Clan Influence
  modernizedArmyTier?: number; // 0..4 National Army Modernization Tier synced with Military Tech Tree
  modernizedNavalTier?: NavalEraTier; // 0..3 National Naval Modernization Tier synced with Naval Techs
  lordLoyalties?: Record<string, number>; // 0..100 Loyalty score per recruited Pasha / Clan Lord
  armyXp?: number; // Legacy field kept optional for old save compatibility
  bannerCalledLordIds?: string[]; // Lords currently summoned to the Ruler's Banner Army
  formedEmpireId?: string | null;
  completedRiseEraIds?: string[]; // Completed country-specific historical rise eras
  formedCivilizationId?: string | null;
  completedCivilizationIds?: string[]; // Formed historical civilizations (AoH3-style)
  imperialTitle?: string;
  vassalOf?: string | null;
  warReparationsTo?: string | null;
  warReparationsUntilTick?: number;
  treatyArmyCapUntilTick?: number;
  treatyMaxTroops?: number;
  aiPersonality?: AiPersonality;
  prestige?: number;
  lastInsultTickByNation?: Record<string, number>;
  lastMilitaryAidSentTick?: number;
  warExhaustion?: number; // 0-100 wartime economic/military fatigue
  loans?: NationLoan[]; // v1.7.18 — banka kredisi dilimleri (oyuncu + YZ ortak)
  creditScore?: number; // 0-100 kredi notu: limit ve faiz oranını belirler (varsayılan 70)
  lastNuclearStrikeTick?: number;
  ruler?: NationRuler;
  heir?: RulerHeir | null;
  dynastyHistory?: PastRulerRecord[];
  dynastyQueueIndex?: number;
  /** AoH3 Council: 4 court advisor slots (Administrative, Economic, Innovation, Military) */
  advisors?: Partial<Record<AdvisorSlotId, CourtAdvisor>>;
  /** AoH3 Council: National Battle Tactics doctrine */
  battleTacticId?: BattleDoctrineId;
  /** National Equipment & Military Industry specialization doctrine */
  equipmentDoctrine?: EquipmentDoctrineId;
  /** Last game tick a nation leased mercenaries to a given buyer nation (anti-spam cooldown) */
  lastMercenarySaleTickByBuyer?: Record<string, number>;
  /** Last game tick an AI nation hired wartime mercenaries */
  lastAiMercenaryTick?: number;
  /** Active intelligence-gathering spy networks keyed by targetNationId */
  spyNetworks?: Record<string, SpyNetworkState>;
  /** Hired portraited naval admirals available to command NavalFleets */
  hiredAdmirals?: NavalAdmiral[];
  /** Wartime refugee reception stance: Open Doors vs Border Control */
  refugeePolicy?: RefugeePolicy;
  /** Cumulative civilians admitted during recent wartime refugee flows */
  recentRefugeesReceived?: number;
  isEliminated: boolean;
}

export type SpyNetworkAssignment = SpyNetworkState;

export type AllianceType = 'DEFENSIVE' | 'OFFENSIVE';

export interface DiplomaticRelation {
  nationA: string;
  nationB: string;
  score: number; // -100 to +100
  isAllied: boolean; // Backwards compatible: true if has offensive or defensive pact
  allianceType?: AllianceType | null; // 'DEFENSIVE' (Savunma Paktı) | 'OFFENSIVE' (Saldırı Paktı)
  allianceExpiresAtTick?: number; // 5-year (1825-day) alliance expiration tick
  hasNonAggression: boolean;
  hasTradeAgreement: boolean;
  hasEmbargo: boolean;
  embargoingNationIds?: string[];
  hasMilitaryAccess: boolean;
  /** Optional expiration tick for temporary/wartime Military Access agreements */
  militaryAccessExpiresAtTick?: number;
  /** Cooldown tick until which AI must not send another MILITARY_ACCESS request after sending or being rejected */
  militaryAccessOfferCooldownUntilTick?: number;
  /** Active 5-year overseas/allied Military Base lease agreement */
  hasMilitaryBase?: boolean;
  /** Nation operating the active military base on the peer nation's territory */
  militaryBaseHolderId?: string;
  /** Expiration tick for the 5-year military base lease */
  militaryBaseExpiresAtTick?: number;
  /** Host province ID where the active military base is situated */
  militaryBaseTerritoryId?: string;
  /** Tick until which normal IMPROVE relations is locked because an AI nation sent a diplomatic insult or geopolitical breach (gifts still allowed) */
  improveLockedUntilTick?: number;
  /** Nation that triggered the temporary IMPROVE relations lock */
  improveLockedByNationId?: string;
  /** Tick until which an AI nation is actively running a continuous Damage Relations envoy (-1 every 2 days) */
  aiDamageRelationsUntilTick?: number;
  /** AI nation currently running Damage Relations on this pair */
  aiDamageRelationsActorId?: string;
  truceUntilTick: number; oilTradeDeal?: { buyerId: string; sellerId: string; monthlyAmount: number; monthlyGoldCost: number; startedTick: number; lastClampedWarningTick?: number; };
}

export interface ActiveWar {
  id: string;
  name: string;
  attackerId: string;
  defenderId: string;
  attackers: string[];
  defenders: string[];
  startedTick: number;
  /** Capital before a wartime relocation, per nation. */
  originalCapitalIds?: Record<string, string>;
  attackerWarScore: number; // -100 to +100
  casualtiesAttacker: number;
  casualtiesDefender: number;
  isCoalitionWar?: boolean;
  isRebellionWar?: boolean;
}

export interface ActiveBattle {
  id: string;
  territoryId: string;
  fromTerritoryId?: string;
  attackerId: string;
  defenderId: string;
  attackerTroops: number;
  attackerInitialTroops?: number;
  attackerUnits: UnitComposition;
  defenderTroops: number;
  defenderInitialTroops?: number;
  defenderUnits: UnitComposition;
  round: number;
  combatWidth?: number; // Savaş Genişliği
  attackerMorale?: number; // 0 to 100%
  defenderMorale?: number; // 0 to 100%
  attackerTuranPowerBonus?: number; // One-round combat power bonus in percentage points
  defenderTuranPowerBonus?: number;
  attackerTuranUsed?: boolean;
  defenderTuranUsed?: boolean;
  attackerBombardUsed?: boolean;
  defenderBombardUsed?: boolean;
  /** Allied relief force defending a city owned by another nation so survivors stay in stationedArmies */
  defenderReliefOwnerId?: string;
  defenderReliefInitialTroops?: number;
  attackerFrontline?: number;
  attackerBackline?: number;
  defenderFrontline?: number;
  defenderBackline?: number;
  attackerCommanderName?: string;
  defenderCommanderName?: string;
  attackerTechMultiplierOverride?: number;
  defenderTechMultiplierOverride?: number;
  /** Fraction (0..1) of initial defender troops still recovering from a previous retreat */
  defenderRecoveringFraction?: number;
  continueRouteQueue?: string[];
  continueFinalDestinationId?: string;
}

export interface SeaArmy {
  id: string;
  ownerId: string;
  name: string;
  coords: [number, number]; // [lon, lat] on open water
  troops: number;
  units: UnitComposition;
  anchorCoastId?: string;
}

export interface ArmyMovement {
  id: string;
  ownerId: string;
  fromTerritoryId: string;
  toTerritoryId: string;
  routeQueue?: string[]; // Remaining multi-hop A* territory IDs after reaching toTerritoryId
  finalDestinationId?: string;
  troops: number;
  units: UnitComposition;
  progress: number; // 0 to 100
  isAttack: boolean;
  isNaval?: boolean;
  fromCoords?: [number, number];
  toCoords?: [number, number];
  targetSeaName?: string;
  /** Remaining open-water points for a port-to-port land army expedition. */
  expeditionWaypoints?: [number, number][];
  sourceSeaArmyId?: string;
  targetSeaArmyId?: string;
  /** Only true for explicit merge/gather actions; normal movements stay as separate stacks on arrival */
  mergeOnArrival?: boolean;
  /** Automated movements may consolidate a small, unmarked local stack. */
  aiConsolidateSmallOnArrival?: boolean;
  /**
   * AoH3 Ana Ordu sistemi: true ise bu yürüyüş bir "MERGING" emridir — ordu kendi Ana Ordusuna
   * katılmak için yürüyor. Savaş AI'ı bu hareketi devralmaz, kuşatma yardımına çevirmez.
   */
  aiMergeIntent?: boolean;
  /** AI-owned arrivals can merge ordinary stacks; player automation preserves manually separated stacks. */
  aiConsolidateOnArrival?: 'single' | 'all';
  /** Recovery target earned by combat; applied when this movement reaches owned soil. */
  recoverTargetTroops?: number;
  /** Preserved donor nation ID if this army originated from Military Aid */
  donorNationId?: string;
  /** Preserved military technology multiplier from donor nation */
  techMultiplierOverride?: number;
  /** Preserved modernized army tier from donor nation */
  modernizedTierOverride?: number;
  /** v1.7.0 AoH3 Geri Çekilme: beaten army retreating to friendly soil. */
  isRetreating?: boolean;
  /** Pre-battle strength of a retreating army (regiment recovery target = 55-60% of it). */
  retreatOriginalTroops?: number;
  /** Reinforcement ceiling refilled from national manpower while retreating / regrouping. */
  retreatRecoverTarget?: number;
  /** Inland-to-port sea embarkation coordinates queued upon arriving at a friendly coastal port. */
  pendingSeaEmbarkCoords?: [number, number];
  pendingTargetSeaArmyId?: string;
  /** Prevents double blockade casualty rolls across multi-segment sea hops on the same crossing. */
  blockadeHitApplied?: boolean;
}

export interface DiplomaticIncident {
  kind: 'RELATION_DAMAGE' | 'INSULT';
  actorId: string;
  targetId: string;
  /** Actual score change from this incident; absent in older saves. */
  relationDelta?: number;
}

export interface WorldNewsEvent {
  id: string;
  tick: number;
  dateStr: string;
  title: string;
  description: string;
  type: 'WAR' | 'PEACE' | 'COALITION' | 'ECONOMY' | 'REFORM';
  artworkSrc?: string;
  diplomaticIncident?: DiplomaticIncident;
  buildingCompletion?: { territoryId: string; building: BuildingType; level: number; nationId: string; facilityLabel: string };
}

export interface CrisisOptionEffect {
  treasuryDelta?: number;
  manpowerDelta?: number;
  stabilityDelta?: number;
  inflationDelta?: number;
  researchDelta?: number;
  aeDelta?: number;
  garrisonBonus?: number;
  epidemicPolicy?: EpidemicPolicy;
}

export interface CrisisEventOption {
  id: string;
  label: string;
  effectSummary: string;
  effects: CrisisOptionEffect;
}

export interface CrisisEventDefinition {
  id: string;
  title: string;
  category: 'JEOPOLITIK' | 'EKONOMI' | 'ASKERI' | 'TEKNOLOJI';
  description: string;
  options: CrisisEventOption[];
  artworkSrc?: string;
  historicalNote?: string;
  sourceUrl?: string;
}

export interface DiplomaticEnvoy {
  id: string;
  targetNationId: string;
  mission: 'IMPROVE' | 'DAMAGE';
  dailyDelta: number;
  daysRemaining: number;
  totalDays: number;
  startScore: number;
  startedTick: number;
}

export interface WarAnnouncement {
  id: string;
  warId?: string;
  warName?: string;
  attackerId: string;
  defenderId: string;
  attackerName: string;
  defenderName: string;
  attackerFlagCode?: string;
  attackerColor?: string;
  defenderFlagCode?: string;
  defenderColor?: string;
  isPlayerAttacker?: boolean;
  isPlayerDefender: boolean;
  alliesJoinedNames?: string[];
  casusBelliTitle?: string;
  createdAtMs: number;
}

export type CasusBelliKind = 'LEGITIMATE' | 'ABSURD';

export interface CasusBelliOption {
  id: string;
  title: string;
  description: string;
  kind: CasusBelliKind;
  /** Relation penalty applied to third-party nations (neighbors, great powers, target friends) when chosen */
  thirdPartyRelationPenalty: number;
  /** Aggressive expansion modifier applied on top of base war AE */
  aeDelta: number;
  /** Diplomacy point cost override (0 for absurd pretext, standard cost for legitimate) */
  dpCostOverride?: number;
  /** Short classification label shown on the choice card */
  tagLabel: string;
}

export interface WarJustification {
  id: string;
  attackerId: string;
  targetNationId: string;
  startedTick: number;
  durationDays: number;
  readyTick: number;
  calledAllyIds: string[];
  status: 'PREPARING' | 'READY';
  /** Two dynamically generated war reasons presented to the player once readyTick is reached */
  options?: [CasusBelliOption, CasusBelliOption];
}

export interface EnemyWarJustificationAlert {
  id: string;
  justificationId: string;
  attackerNationId: string;
  attackerNationName: string;
  attackerFlagCode: string;
  attackerColor: string;
  targetNationId: string;
  startedTick: number;
  readyTick: number;
  durationDays: number;
  createdAtMs: number;
}

export interface RecruitFeedbackEvent {
  id: string;
  troopsAdded: number;
  goldSpent: number;
  label: string;
  timestamp: number;
}

export type { EconomyCapWarningNotice, UnlockBannerNotification } from './notifications';

export type BottomDrawerTab =
  | 'NONE'
  | 'TERRITORY'
  | 'CONSTRUCTION'
  | 'ECONOMY'
  | 'ECONOMY_INVEST'
  | 'POPULATION_GROWTH'
  | 'TAX_EFFICIENCY'
  | 'MANPOWER_INVEST'
  | 'DIPLOMACY'
  | 'GOVERNMENT'
  | 'MILITARY';

export type TacticalFormationId = 'HILAL_TURAN' | 'FLANK_PENETRATION' | 'ARTILLERY_PREP' | 'IRON_PORCUPINE' | 'ALL_OUT_CHARGE' | 'BALANCED_LINE';

export interface TacticalFormationCard {
  id: TacticalFormationId;
  name: string;
  badge: string;
  attackBonusPct: number;
  defenseBonusPct: number;
  moraleDamagePct: number;
  casualtyReductionPct: number;
  description: string;
  historyNote: string;
}

export interface TacticalBattleState {
  battleId: string;
  territoryId: string;
  territoryName: string;
  terrain: TerrainType;
  castleWallHp: number;
  attackerNationId: string;
  defenderNationId: string;
  attackerTroops: number;
  defenderTroops: number;
  attackerMaxTroops: number;
  defenderMaxTroops: number;
  attackerMorale: number; // 0 to 100
  defenderMorale: number; // 0 to 100
  attackerUnits: UnitComposition;
  defenderUnits: UnitComposition;
  attackerCommanderId: string | null;
  defenderCommanderId: string | null;
  selectedPlayerTactic: TacticalFormationId;
  selectedAiTactic: TacticalFormationId;
  round: number;
  maxRounds: number;
  combatLog: string[];
  status: 'PREPARATION' | 'ENGAGING' | 'VICTORY' | 'DEFEAT';
  outcome?: {
    winnerId: string;
    loserId: string;
    attackerSurvivingTroops: number;
    defenderSurvivingTroops: number;
    attackerTotalLosses: number;
    defenderTotalLosses: number;
    territoryConquered: boolean;
    earnedResearch: number;
    earnedInfluence: number;
  };
}

export type DiplomaticActionType =
  | 'IMPROVE'
  | 'DAMAGE'
  | 'INSULT'
  | 'ALLIANCE'
  | 'DEFENSIVE_PACT'
  | 'OFFENSIVE_PACT'
  | 'RENEW_ALLIANCE'
  | 'KICK_ALLY'
  | 'NON_AGGRESSION'
  | 'MILITARY_ACCESS'
  | 'OFFER_MILITARY_ACCESS'
  | 'ULTIMATUM_MILITARY_ACCESS'
  | 'MILITARY_BASE'
  | 'TRADE'
  | 'EMBARGO'
  | 'ULTIMATUM_VASSAL'
  | 'ANNEX_VASSAL'
  | 'DECLARE_WAR'
  | 'SEND_SPY'
  | 'RECALL_SPY'
  | 'INCITE_REBELLION';

export type PeaceDealType =
  | 'ANNEX_OCCUPIED'
  | 'VASSALIZE'
  | 'REPARATIONS'
  | 'WHITE_PEACE'
  | 'SEPARATE_PEACE';

export type TimelapseMilestoneType =
  | 'START'
  | 'WAR'
  | 'PEACE'
  | 'COALITION'
  | 'EMPIRE'
  | 'SUCCESSION'
  | 'REBELLION';

export interface TimelapseMilestone {
  id: string;
  tick: number;
  year: number;
  dateStr: string;
  title: string;
  type: TimelapseMilestoneType;
}

export interface TimelapseNationSnapshot {
  id: string;
  name: string;
  color: string;
  flagCode: string;
  capitalTerritoryId?: string;
}

export interface TimelapseDeltaFrame {
  index: number;
  tick: number;
  year: number;
  dateStr: string;
  ownerDeltas: Record<string, string>;
  nationUpdates?: Record<string, Partial<TimelapseNationSnapshot>>;
  playerProvinceCount: number;
  topNationId?: string;
  topNationProvinceCount?: number;
}

export interface CampaignTimelapse {
  version: 1;
  id: string;
  gameMode: GameModeId;
  playerNationId: string;
  playerNationName: string;
  startYear: number;
  lastRecordedTick: number;
  lastRecordedYear: number;
  initialOwners: Record<string, string>;
  nationSnapshots: Record<string, TimelapseNationSnapshot>;
  frames: TimelapseDeltaFrame[];
  milestones: TimelapseMilestone[];
}

export interface TimelapseArchiveMetadata {
  id: string;
  title: string;
  gameMode: GameModeId;
  playerNationId: string;
  playerNationName: string;
  flagCode: string;
  nationColor: string;
  startYear: number;
  endYear: number;
  frameCount: number;
  milestoneCount: number;
  finalProvinceCount: number;
  savedAtIso: string;
  savedAtDisplay: string;
  sourceLabel?: string;
}

export interface TimelapseArchiveRecord {
  schemaVersion: 1;
  metadata: TimelapseArchiveMetadata;
  timelapse: CampaignTimelapse;
}

export interface AnnualNewspaperTopPower {
  rank: number;
  prevRank: number | null;
  rankDelta: number;
  nationId: string;
  nationName: string;
  flagCode: string;
  color: string;
  score: number;
  army: number;
  provinces: number;
  gdp: number;
}

export interface AnnualNewspaperWorldStory {
  id: string; category: 'SUPERPOWER' | 'WORLD_WAR' | 'CONQUEST' | 'ECONOMY';
  title: string; body: string; focusNationId?: string;
}
export interface AnnualNewspaperLocalStory {
  id: string; category: 'BORDER_WAR' | 'ALLIANCE' | 'THREAT_AE' | 'MILITARY_BUILDUP' | 'PROSPERITY';
  title: string; body: string; neighborNationId?: string;
}
export interface AnnualNewspaperEdition {
  id: string; year: number; tick: number; issuedTick?: number; expiresAtTick?: number;
  dateStr: string; gameMode: GameModeId;
  topPowers: AnnualNewspaperTopPower[];
  worldHeadlines: AnnualNewspaperWorldStory[];
  localHeadlines: AnnualNewspaperLocalStory[];
}
export type { NationLoan } from './economy';
