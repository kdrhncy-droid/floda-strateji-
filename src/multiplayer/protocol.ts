import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  AdvisorSlotId,
  ArmyMovement,
  BattleDoctrineId,
  BudgetAllocation,
  BuildingType,
  CivilizationLegacyId,
  DiplomaticActionType,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  NavalFleet,
  NavalShipClass,
  PeaceDealType,
  ReligionId,
  SeaArmy,
  SpeedLevel,
  TechAdvantageId,
  Territory,
  UnitTemplateCategory,
  UnitType,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import type { PeaceConferenceRequest } from '../engine/actions/peaceBudgetCalculator';
import type {
  BatchCustomUnitCounts,
  BatchRecruitScope,
} from '../engine/actions/recruitmentActions';
import type { CustomBatchRecruitScope } from '../engine/actions/recruitment/batchTemplateRecruitmentActions';
import type { SpecialtyProductionId } from '../engine/actions/provinceDevelopmentActions';

export type MultiplayerSeat = 'HOST' | 'GUEST';
export type MultiplayerRoomPhase = 'LOBBY' | 'PLAYING';
export type MultiplayerPauseReason = 'MANUAL' | 'PARTNER_DISCONNECTED' | null;

export interface MultiplayerSeatInfo {
  seat: MultiplayerSeat;
  playerName: string;
  nationId: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
}

export interface MultiplayerRoomSummary {
  roomCode: string;
  phase: MultiplayerRoomPhase;
  gameMode: GameModeId;
  coopAlliedStart: boolean;
  hostOnlySpeedControl: boolean;
  resumedFromSave?: boolean;
  speed: SpeedLevel;
  pausedReason: MultiplayerPauseReason;
  tick: number;
  hour: number;
  host: MultiplayerSeatInfo;
  guest: MultiplayerSeatInfo | null;
  createdAt: number;
}

export type PartnerDiplomacyOfferType =
  | 'ALLIANCE'
  | 'TRADE'
  | 'MILITARY_ACCESS'
  | 'NON_AGGRESSION'
  | 'PEACE'
  | 'GIFT';

export interface PartnerDiplomacyOffer {
  id: string;
  fromSeat: MultiplayerSeat;
  fromNationId: string;
  fromNationName: string;
  toNationId: string;
  type: PartnerDiplomacyOfferType;
  allianceType?: 'DEFENSIVE' | 'OFFENSIVE';
  goldAmount?: number;
  createdAt: number;
}

export interface MultiplayerChatMessage {
  id: string;
  seat: MultiplayerSeat;
  senderName: string;
  nationId: string;
  text: string;
  timestamp: number;
}

export interface MultiplayerMapPing {
  id: string;
  seat: MultiplayerSeat;
  senderName: string;
  nationId: string;
  coords: [number, number];
  label?: string;
  timestamp: number;
}

export interface SyncedWorldSnapshot {
  tick: number;
  hour: number;
  speed: SpeedLevel;
  pausedReason: MultiplayerPauseReason;
  gameMode: GameModeId;
  worldSeed: number;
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
  diplomaticEnvoys: DiplomaticEnvoy[];
  warJustifications: WarJustification[];
}

export interface OnlineCampaignSaveFile {
  version: 1;
  id: string;
  label: string;
  savedAt: number;
  gameMode: GameModeId;
  worldSeed: number;
  tick: number;
  hour: number;
  coopAlliedStart: boolean;
  hostOnlySpeedControl: boolean;
  hostNationId: string;
  guestNationId: string;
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
  diplomaticEnvoys: DiplomaticEnvoy[];
  warJustifications: WarJustification[];
}

export interface SyncedWorldDelta {
  tick: number;
  hour: number;
  speed: SpeedLevel;
  pausedReason: MultiplayerPauseReason;
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  battles?: ActiveBattle[];
  movements?: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  newsEvents?: WorldNewsEvent[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  warJustifications?: WarJustification[];
}

export type OnlineGameAction =
  | { type: 'SET_PLAYER_COLOR'; color: string | null }
  | { type: 'REDIRECT_MARCH'; movementId: string; targetId: string }
  | { type: 'SET_SPEED'; speed: SpeedLevel }
  | { type: 'TOGGLE_PAUSE' }
  | {
      type: 'ARMY_MOVE';
      fromId: string;
      toId: string;
      moveRatio: number;
      forceDeclareWar?: boolean;
    }
  | {
      type: 'BATCH_ARMY_MOVE';
      sourceIds: string[];
      toId: string;
      moveRatio: number;
      forceDeclareWar?: boolean;
    }
  | {
      type: 'EMBARK_TO_SEA';
      sourceTerritoryId?: string | null;
      sourceSeaArmyId?: string | null;
      targetCoords: [number, number];
      targetSeaArmyId?: string | null;
      moveRatio: number;
    }
  | {
      type: 'DISEMBARK_FROM_SEA';
      sourceSeaArmyId: string;
      toTerritoryId: string;
      moveRatio: number;
      forceDeclareWar?: boolean;
    }
  | { type: 'DISBAND_SEA_ARMY'; seaArmyId: string; ratio: 0.5 | 1 }
  | {
      type: 'BUILD_NAVAL_SHIP';
      territoryId: string;
      shipClass: NavalShipClass;
      count?: number;
    }
  | {
      type: 'ORDER_NAVAL_FLEET_MOVE';
      fleetId: string;
      targetCoords: [number, number];
      isTargetLand?: boolean;
      targetTerritoryId?: string | null;
    }
  | { type: 'RETURN_NAVAL_FLEET'; fleetId: string }
  | { type: 'DISBAND_NAVAL_FLEET'; fleetId: string; ratio: 0.5 | 1 }
  | { type: 'MODERNIZE_NAVY' }
  | {
      type: 'RECRUIT_UNIT';
      territoryId: string;
      unitType: UnitType;
      amount: number;
      baseGoldCost: number;
    }
  | {
      type: 'BATCH_RECRUIT';
      scope: BatchRecruitScope;
      unitMode?: UnitType | 'MIXED';
      territoryId?: string;
      roundsPerCity?: number;
      spawnTerritoryId?: string;
      customUnitCounts?: BatchCustomUnitCounts;
    }
  | { type: 'BATCH_BORDER_MOBILIZATION' }
  | {
      type: 'HIRE_MERCENARY';
      territoryId: string;
      companyId: string;
      customTroops?: number;
    }
  | { type: 'MODERNIZE_ARMY' }
  | { type: 'MERGE_NEIGHBOR_ARMIES'; targetTerritoryId: string }
  | { type: 'GATHER_ALL_ARMIES'; targetTerritoryId: string; moveRatio?: number }
  | { type: 'DISBAND_ARMY'; territoryId: string; ratio: 0.5 | 1 }
  | {
      type: 'SIEGE_BOMBARDMENT';
      territoryId: string;
      method: 'ARTILLERY' | 'DRONE_RAID';
    }
  | { type: 'UPGRADE_BUILDING'; territoryId: string; building: BuildingType }
  | {
      type: 'BATCH_UPGRADE_BUILDING';
      building: BuildingType;
      territoryIds?: string[];
    }
  | {
      type: 'INVEST_SPECIALTY';
      territoryIds: string[];
      specialtyId: SpecialtyProductionId;
    }
  | { type: 'ASSIMILATE_TERRITORY'; territoryId: string }
  | { type: 'BATCH_ASSIMILATE' }
  | { type: 'BATCH_STABILITY_FESTIVAL' }
  | { type: 'START_MISSIONARY'; territoryId: string }
  | { type: 'INVEST_PROVINCE_ECONOMY'; territoryId?: string; times?: number }
  | { type: 'INVEST_PROVINCE_MANPOWER'; territoryId?: string; times?: number }
  | { type: 'INVEST_PROVINCE_POP_GROWTH'; territoryId?: string; times?: number }
  | { type: 'INVEST_PROVINCE_TAX_EFFICIENCY'; territoryId?: string; times?: number }
  | { type: 'UPGRADE_TAX_INFRA' }
  | { type: 'INVEST_RESEARCH_ACADEMY' }
  | { type: 'INVEST_MILITARY_ACADEMY' }
  | { type: 'INVEST_LOGISTICS' }
  | { type: 'INVEST_CAPITAL' }
  | { type: 'INVEST_JUSTICE' }
  | { type: 'INVEST_CONSTRUCTION_OFFICE' }
  | { type: 'UPDATE_TAX_RATE'; rate: number }
  | {
      type: 'UPDATE_BUDGET';
      key: keyof BudgetAllocation;
      value: number;
    }
  | { type: 'CENTRAL_BANK_INTERVENTION' }
  | { type: 'ISSUE_WAR_BONDS' }
  | { type: 'CHANGE_IDEOLOGY'; ideologyId: IdeologyId }
  | { type: 'START_RESEARCH'; techId: string }
  | { type: 'START_RESEARCH_ROUTE'; techId: string }
  | { type: 'CLEAR_RESEARCH_QUEUE' }
  | { type: 'CANCEL_RESEARCH' }
  | { type: 'TOGGLE_AUTO_RESEARCH' }
  | { type: 'UNLOCK_TECH'; techId: string }
  | { type: 'UPGRADE_TECH_ADVANTAGE'; advantageId: TechAdvantageId }
  | { type: 'UNLOCK_LEGACY'; legacyId: CivilizationLegacyId }
  | { type: 'ENACT_REFORM'; reformId: string }
  | { type: 'FORM_EMPIRE'; empireId: string }
  | { type: 'PROMOTE_ADVISOR'; slot: AdvisorSlotId }
  | { type: 'DISMISS_ADVISOR'; slot: AdvisorSlotId }
  | { type: 'SET_BATTLE_DOCTRINE'; doctrineId: BattleDoctrineId }
  | { type: 'CHANGE_STATE_RELIGION'; religionId: ReligionId }
  | {
      type: 'DIPLOMATIC_ACTION';
      targetNationId: string;
      action: DiplomaticActionType;
      calledAllyIds?: string[];
    }
  | {
      type: 'CONFIRM_WAR_DECLARATION';
      targetNationId: string;
      calledAllyIds?: string[];
    }
  | {
      type: 'PEACE_DEAL';
      warId: string;
      dealType: PeaceDealType;
    }
  | { type: 'PEACE_CONFERENCE'; request: PeaceConferenceRequest }
  | { type: 'CALL_ALLY_TO_WAR'; warId: string; allyId: string }
  | { type: 'OFFER_LAND_PURCHASE'; territoryId: string }
  | { type: 'ISSUE_ULTIMATUM'; territoryId: string }
  | { type: 'SEND_PARTNER_GIFT'; goldAmount: number }
  | { type: 'LAUNCH_NUCLEAR_STRIKE'; territoryId: string }
  | { type: 'RAID_ENEMY_TRADE_ROUTES' }
  | {
      type: 'APPLY_TACTICAL_ORDER';
      territoryId: string;
      tactic: 'TURAN' | 'BOMBARD' | 'RETREAT';
    }
  | {
      type: 'CREATE_UNIT_TEMPLATE';
      category: UnitTemplateCategory;
      name: string;
      slots: Record<string, string>;
      iconKey?: string;
      setAsDefault?: boolean;
    }
  | {
      type: 'UPGRADE_UNIT_TEMPLATE';
      templateId: string;
      name?: string;
      slots: Record<string, string>;
      iconKey?: string;
      setAsDefault?: boolean;
    }
  | { type: 'SET_DEFAULT_UNIT_TEMPLATE'; templateId: string }
  | { type: 'DELETE_UNIT_TEMPLATE'; templateId: string }
  | {
      type: 'RECRUIT_FROM_TEMPLATE';
      territoryId: string;
      templateId: string;
      batches?: number;
    }
  | {
      type: 'RECRUIT_BATCH_TEMPLATES';
      templateCounts: Record<string, number>;
      scope: CustomBatchRecruitScope;
      targetTerritoryId?: string;
      spawnTerritoryId?: string;
      capToAffordable?: boolean;
    }
  | {
      type: 'CANCEL_QUEUED_ARMY_RECRUITMENT';
      territoryId: string;
      queueItemId: string;
    }
  | {
      type: 'CANCEL_QUEUED_NAVAL_CONSTRUCTION';
      territoryId: string;
      queueItemId: string;
    }
  | {
      type: 'OIL_BULK_TRADE';
      sellerNationId: string;
      requestedAmount: number;
    }
  | {
      type: 'OIL_MONTHLY_DEAL';
      sellerNationId: string;
      monthlyAmount: number;
    }
  | {
      type: 'OIL_CANCEL_DEAL';
      counterpartyNationId: string;
    };

export type ClientToServerMessage =
  | {
      type: 'room:create';
      playerName: string;
      gameMode: GameModeId;
      nationId: string;
      coopAlliedStart: boolean;
      hostOnlySpeedControl?: boolean;
      resumeSaveId?: string;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      nationId?: string;
    }
  | {
      type: 'room:reconnect';
      roomCode: string;
      sessionToken: string;
    }
  | {
      type: 'room:update_lobby';
      gameMode?: GameModeId;
      coopAlliedStart?: boolean;
      hostOnlySpeedControl?: boolean;
      nationId?: string;
      ready?: boolean;
      playerName?: string;
    }
  | { type: 'room:start' }
  | { type: 'room:leave' }
  | { type: 'game:action'; action: OnlineGameAction }
  | { type: 'game:request_snapshot' }
  | {
      type: 'partner:offer_respond';
      offerId: string;
      accept: boolean;
    }
  | { type: 'chat:send'; text: string }
  | { type: 'map:ping'; coords: [number, number]; label?: string }
  | { type: 'ping'; clientTime: number };

export type ServerToClientMessage =
  | {
      type: 'room:joined';
      seat: MultiplayerSeat;
      sessionToken: string;
      room: MultiplayerRoomSummary;
      chatHistory: MultiplayerChatMessage[];
    }
  | {
      type: 'room:state';
      room: MultiplayerRoomSummary;
    }
  | {
      type: 'room:closed';
      reason: string;
    }
  | {
      type: 'game:init';
      room: MultiplayerRoomSummary;
      yourNationId: string;
      partnerNationId: string;
      snapshot: SyncedWorldSnapshot;
    }
  | {
      type: 'game:snapshot';
      room: MultiplayerRoomSummary;
      snapshot: SyncedWorldSnapshot;
    }
  | {
      type: 'game:delta';
      delta: SyncedWorldDelta;
    }
  | {
      type: 'action:feedback';
      toast?: string;
      error?: string;
    }
  | {
      type: 'partner:offer';
      offer: PartnerDiplomacyOffer;
    }
  | {
      type: 'partner:offer_resolved';
      offerId: string;
      accepted: boolean;
      summary: string;
    }
  | {
      type: 'chat:message';
      message: MultiplayerChatMessage;
    }
  | {
      type: 'map:ping';
      ping: MultiplayerMapPing;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      clientTime: number;
      serverTime: number;
    };

export const VALID_GAME_MODES: readonly GameModeId[] = [
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'VICTORIA_1836',
  'SICK_MAN_1876',
  'GREAT_WAR_1914',
  'WW2_1934',
  'WW2_1939',
  'COLD_WAR_1950',
  'POST_SOVIET_1991',
  'STANDARD_2026',
] as const;

export function isValidGameMode(value: unknown): value is GameModeId {
  return (
    typeof value === 'string' &&
    (VALID_GAME_MODES as readonly string[]).includes(value)
  );
}

export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (/^[A-Z0-9]{4}$/.test(cleaned)) {
    return `FL-${cleaned}`;
  }
  if (/^FL-[A-Z0-9]{4}$/.test(cleaned)) {
    return cleaned;
  }
  return '';
}

export function sanitizePlayerName(raw: unknown, fallback = 'Komutan'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 22);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}
