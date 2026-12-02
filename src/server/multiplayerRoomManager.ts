import crypto from 'node:crypto';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  SpeedLevel,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import {
  ClientToServerMessage,
  MultiplayerChatMessage,
  MultiplayerMapPing,
  MultiplayerPauseReason,
  MultiplayerRoomPhase,
  MultiplayerRoomSummary,
  MultiplayerSeat,
  MultiplayerSeatInfo,
  OnlineGameAction,
  PartnerDiplomacyOffer,
  PartnerDiplomacyOfferType,
  ServerToClientMessage,
  SyncedWorldDelta,
  SyncedWorldSnapshot,
  isValidGameMode,
  normalizeRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
} from '../multiplayer/protocol';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { generateStartingNavalFleets } from '../engine/navalFleetEngine';
import { ensureAllNationsHaveRulers } from '../engine/dynastyAndSuccessionEngine';
import { computeGameTick } from '../engine/tickEngine';
import { detectPlayerSupplyOverflowTransition } from '../engine/supplyOverflowAlert';
import {
  DEFAULT_GAME_SETTINGS,
  getClockSpeedProfile,
} from '../engine/gameSettings';
import {
  formatGameDate,
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../engine/simulationEngine';
import {
  assimilateTerritoryDomain,
  batchAssimilateDomain,
  batchBorderMobilizationDomain,
  batchRecruitUnitsDomain,
  batchStabilityFestivalDomain,
  batchUpgradeBuildingDomain,
  cancelResearchDomain,
  changeIdeologyDomain,
  clearResearchQueueDomain,
  disbandArmyDomain,
  disbandSeaArmyDomain,
  enactReformDomain,
  executeArmyMoveDomain,
  executeBatchArmyMoveDomain,
  executeDisembarkFromSeaDomain,
  executeEmbarkToSeaDomain,
  formEmpireDomain,
  gatherAllArmiesToTerritoryDomain,
  hireMercenaryDomain,
  investInCapitalDevelopmentDomain,
  investInJusticePalaceDomain,
  investInLogisticsMobilizationDomain,
  investInMilitaryAcademyDomain,
  investInProvinceEconomyDomain,
  investInResearchAcademyDomain,
  investSpecialtyProductionDomain,
  mergeNeighborArmiesDomain,
  modernizeNationalArmyDomain,
  recruitUnitDomain,
  siegeBombardmentDomain,
  startMissionaryDomain,
  startResearchDomain,
  startResearchRouteDomain,
  toggleAutoResearchDomain,
  unlockCivilizationLegacyDomain,
  unlockTechDomain,
  upgradeBuildingDomain,
  upgradeNationalTaxInfrastructureDomain,
  upgradeTechAdvantageDomain,
} from '../engine/empireAndArmyActions';
import {
  buildNavalShipDomain,
  disbandNavalFleetDomain,
  modernizeNationalNavyDomain,
  orderNavalFleetMoveDomain,
  returnNavalFleetToHomePortDomain,
} from '../engine/actions/navalFleetActions';
import {
  callAllyToWarDomain,
  evaluateLandPurchaseDomain,
  executeDiplomaticActionDomain,
  issueProvinceUltimatumDomain,
  resolvePeaceConferenceDomain,
  resolvePeaceDealDomain,
} from '../engine/diplomacyAndWarActions';
import {
  launchNuclearStrikeDomain,
} from '../engine/empireAndArmyActions';
import { executeWartimeTradeRaidDomain } from '../engine/straitsAndTradeEngine';
import { executeTacticalOrderDomain } from '../engine/actions/tacticalOrderActions';
import {
  changeStateReligionDomain,
  dismissCourtAdvisorDomain,
  promoteCourtAdvisorDomain,
  setBattleDoctrineDomain,
} from '../engine/courtAdvisorsEngine';

export interface ClientConnection {
  readonly id: string;
  send(msg: ServerToClientMessage): void;
}

interface SeatRecord {
  seat: MultiplayerSeat;
  playerName: string;
  nationId: string;
  ready: boolean;
  sessionToken: string;
  connection: ClientConnection | null;
  disconnectedAt: number | null;
  actionTimestamps: number[];
  chatTimestamps: number[];
  pingTimestamps: number[];
}

interface RoomWorldState {
  tick: number;
  hour: number;
  speed: SpeedLevel;
  previousSpeedBeforeDisconnect: SpeedLevel;
  pausedReason: MultiplayerPauseReason;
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

interface PreparedSaveWorld {
  label: string;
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

interface PreparedSaveEntry {
  saveId: string;
  expiresAt: number;
  data: PreparedSaveWorld;
}

interface RoomRecord {
  roomCode: string;
  phase: MultiplayerRoomPhase;
  gameMode: GameModeId;
  coopAlliedStart: boolean;
  hostOnlySpeedControl: boolean;
  preparedSave: PreparedSaveWorld | null;
  createdAt: number;
  lastActivityAt: number;
  host: SeatRecord;
  guest: SeatRecord | null;
  world: RoomWorldState | null;
  chatHistory: MultiplayerChatMessage[];
  pendingPartnerOffers: Map<string, PartnerDiplomacyOffer>;
  tickTimer: ReturnType<typeof setTimeout> | null;
}

const MAX_ROOMS = 20;
const MAX_PREPARED_SAVES = 20;
const PREPARED_SAVE_TTL_MS = 10 * 60 * 1000;
const LOBBY_IDLE_TTL_MS = 30 * 60 * 1000;
const DISCONNECT_HOLD_TTL_MS = 10 * 60 * 1000;
const PLAYING_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_CHAT_HISTORY = 50;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const DEFAULT_NATIONS_BY_MODE: Record<GameModeId, [string, string]> = {
  EMPIRES_1440: ['792', '250'], // Osmanlı / Fransa
  WW2_1934: ['792', '826'], // Türkiye / Birleşik Krallık
  STANDARD_2026: ['792', '276'], // Türkiye / Almanya
  GLOBAL_COALITION_CRISIS: ['792', '276'],
  ECONOMIC_HEGEMONY: ['792', '276'],
  SANDBOX_EMPIRE: ['792', '276'],
};

const VALID_NATION_IDS_CACHE = new Map<GameModeId, Set<string>>();

function getValidNationIdsForMode(gameMode: GameModeId): Set<string> {
  const cached = VALID_NATION_IDS_CACHE.get(gameMode);
  if (cached) return cached;
  const bundle = initializeWorld2026(gameMode);
  const ids = new Set<string>(
    Object.values(bundle.nations)
      .filter((n) => n && !n.isEliminated)
      .map((n) => n.id)
  );
  VALID_NATION_IDS_CACHE.set(gameMode, ids);
  return ids;
}

function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function constantTimeTokenMatch(expected: string, provided: string): boolean {
  if (typeof provided !== 'string' || expected.length !== provided.length) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function checkRateLimit(
  timestamps: number[],
  now: number,
  windowMs: number,
  maxCount: number
): boolean {
  while (timestamps.length > 0 && now - timestamps[0] > windowMs) {
    timestamps.shift();
  }
  if (timestamps.length >= maxCount) {
    return false;
  }
  timestamps.push(now);
  return true;
}

function diffRecord<T>(
  prev: Record<string, T>,
  next: Record<string, T>
): Record<string, T> | undefined {
  if (prev === next) return undefined;
  let changed: Record<string, T> | undefined;
  for (const key of Object.keys(next)) {
    if (prev[key] !== next[key]) {
      if (!changed) changed = {};
      changed[key] = next[key];
    }
  }
  return changed;
}

function clampSpeedForOnline(speed: SpeedLevel): SpeedLevel {
  if (speed <= 0) return 0;
  if (speed >= 4) return 4;
  return speed;
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, RoomRecord>();
  private preparedSaves = new Map<string, PreparedSaveEntry>();
  private connectionToRoom = new Map<
    string,
    { roomCode: string; seat: MultiplayerSeat }
  >();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;
  private autoTickEnabled: boolean;

  constructor(options?: { autoTickEnabled?: boolean; cleanupIntervalMs?: number }) {
    this.autoTickEnabled = options?.autoTickEnabled ?? true;
    const cleanupMs = options?.cleanupIntervalMs ?? 60_000;
    if (cleanupMs > 0) {
      this.cleanupInterval = setInterval(() => {
        this.pruneStaleRooms();
      }, cleanupMs);
      this.cleanupInterval.unref?.();
    }
  }

  public dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const room of this.rooms.values()) {
      this.stopRoomClock(room);
    }
    this.rooms.clear();
    this.preparedSaves.clear();
    this.connectionToRoom.clear();
  }

  public registerPreparedSave(
    rawBody: unknown
  ):
    | {
        ok: true;
        saveId: string;
        summary: {
          label: string;
          gameMode: GameModeId;
          tick: number;
          hostNationId: string;
          guestNationId: string;
          coopAlliedStart: boolean;
          hostOnlySpeedControl: boolean;
        };
      }
    | { ok: false; error: string } {
    this.pruneExpiredPreparedSaves();
    if (this.preparedSaves.size >= MAX_PREPARED_SAVES) {
      const oldestKey = this.preparedSaves.keys().next().value;
      if (oldestKey) this.preparedSaves.delete(oldestKey);
    }

    if (!rawBody || typeof rawBody !== 'object') {
      return { ok: false, error: 'Geçersiz kayıt verisi gönderildi.' };
    }
    const obj = rawBody as Record<string, unknown>;
    if (obj.version !== 1) {
      return { ok: false, error: 'Desteklenmeyen kayıt dosyası sürümü.' };
    }
    if (!isValidGameMode(obj.gameMode)) {
      return { ok: false, error: 'Kayıtta geçersiz senaryo modu belirtilmiş.' };
    }
    const gameMode = obj.gameMode;
    const tick =
      typeof obj.tick === 'number' && Number.isFinite(obj.tick)
        ? Math.max(0, Math.min(2_000_000, Math.floor(obj.tick)))
        : -1;
    const hour =
      typeof obj.hour === 'number' && Number.isFinite(obj.hour)
        ? Math.max(0, Math.min(23, Math.floor(obj.hour)))
        : -1;
    const worldSeed =
      typeof obj.worldSeed === 'number' && Number.isFinite(obj.worldSeed)
        ? Math.max(1, Math.floor(obj.worldSeed))
        : 0;
    if (tick < 0 || hour < 0 || worldSeed <= 0) {
      return { ok: false, error: 'Kayıt tarih veya tohum bilgileri geçersiz.' };
    }

    const hostNationId =
      typeof obj.hostNationId === 'string' ? obj.hostNationId : '';
    const guestNationId =
      typeof obj.guestNationId === 'string' ? obj.guestNationId : '';
    if (!hostNationId || !guestNationId || hostNationId === guestNationId) {
      return {
        ok: false,
        error: 'Kayıt dosyasında iki farklı oyuncu ülkesi bulunmalıdır.',
      };
    }

    const baseline = initializeWorld2026(gameMode);
    const baselineNations = ensureAllNationsHaveRulers(
      baseline.nations,
      gameMode,
      tick,
      worldSeed
    );
    if (!baselineNations[hostNationId] || !baselineNations[guestNationId]) {
      return {
        ok: false,
        error: 'Kayıtlı ülkeler seçilen senaryo haritasında bulunamadı.',
      };
    }

    const rawNations =
      obj.nations && typeof obj.nations === 'object'
        ? (obj.nations as Record<string, unknown>)
        : null;
    const rawTerritories =
      obj.territories && typeof obj.territories === 'object'
        ? (obj.territories as Record<string, unknown>)
        : null;
    const rawRelations =
      obj.relations && typeof obj.relations === 'object'
        ? (obj.relations as Record<string, unknown>)
        : null;

    if (!rawNations || !rawTerritories || !rawRelations) {
      return { ok: false, error: 'Kayıt dosyasındaki dünya verileri eksik.' };
    }

    const clampNum = (val: unknown, fallback: number, min: number, max: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(min, Math.min(max, val))
        : fallback;

    const territories: Record<string, Territory> = {};
    for (const [tid, baseTerr] of Object.entries(baseline.territories)) {
      const candidate = rawTerritories[tid];
      if (!candidate || typeof candidate !== 'object') {
        territories[tid] = baseTerr;
        continue;
      }
      const c = candidate as Record<string, unknown>;
      const ownerId =
        typeof c.ownerId === 'string' && baselineNations[c.ownerId]
          ? c.ownerId
          : baseTerr.ownerId;
      const garrison = Math.round(clampNum(c.garrison, baseTerr.garrison, 0, 50_000_000));
      const rawUnits =
        c.units && typeof c.units === 'object'
          ? (c.units as Record<string, unknown>)
          : null;
      const units = rawUnits
        ? {
            infantry: Math.round(clampNum(rawUnits.infantry, garrison, 0, 50_000_000)),
            armor: Math.round(clampNum(rawUnits.armor, 0, 0, 50_000_000)),
            airDrone: Math.round(clampNum(rawUnits.airDrone, 0, 0, 50_000_000)),
          }
        : baseTerr.units;

      const mergedBuildings = { ...baseTerr.buildings };
      if (c.buildings && typeof c.buildings === 'object') {
        for (const [bKey, bVal] of Object.entries(c.buildings as Record<string, unknown>)) {
          if (bKey in mergedBuildings && typeof bVal === 'number' && Number.isFinite(bVal)) {
            (mergedBuildings as Record<string, number>)[bKey] = Math.max(
              0,
              Math.min(50, Math.floor(bVal))
            );
          }
        }
      }

      territories[tid] = {
        ...baseTerr,
        ownerId,
        garrison,
        units,
        population: clampNum(c.population, baseTerr.population, 1, 2_000_000),
        baseGdp: clampNum(c.baseGdp, baseTerr.baseGdp, 0.1, 1_000_000),
        economyInvested:
          typeof c.economyInvested === 'number'
            ? clampNum(c.economyInvested, 0, 0, 1_000_000)
            : baseTerr.economyInvested,
        unrest: clampNum(c.unrest, baseTerr.unrest, 0, 100),
        assimilation:
          typeof c.assimilation === 'number'
            ? clampNum(c.assimilation, baseTerr.assimilation ?? 100, 0, 100)
            : baseTerr.assimilation,
        isAssimilating:
          typeof c.isAssimilating === 'boolean'
            ? c.isAssimilating
            : baseTerr.isAssimilating,
        castleWallHp:
          typeof c.castleWallHp === 'number'
            ? clampNum(c.castleWallHp, baseTerr.castleWallHp ?? 100, 0, 100)
            : baseTerr.castleWallHp,
        isCapital:
          typeof c.isCapital === 'boolean' ? c.isCapital : baseTerr.isCapital,
        isOccupied:
          typeof c.isOccupied === 'boolean' ? c.isOccupied : baseTerr.isOccupied,
        occupiedById:
          typeof c.occupiedById === 'string' && baselineNations[c.occupiedById]
            ? c.occupiedById
            : undefined,
        occupiedFromId:
          typeof c.occupiedFromId === 'string' && baselineNations[c.occupiedFromId]
            ? c.occupiedFromId
            : undefined,
        rebelledFromOwnerId:
          typeof c.rebelledFromOwnerId === 'string' &&
          baselineNations[c.rebelledFromOwnerId]
            ? c.rebelledFromOwnerId
            : undefined,
        fiefLordId:
          typeof c.fiefLordId === 'string' || c.fiefLordId === null
            ? (c.fiefLordId as string | null)
            : baseTerr.fiefLordId,
        fiefRetinueGranted:
          typeof c.fiefRetinueGranted === 'boolean'
            ? c.fiefRetinueGranted
            : baseTerr.fiefRetinueGranted,
        unsuppliedDays:
          typeof c.unsuppliedDays === 'number'
            ? clampNum(c.unsuppliedDays, 0, 0, 3650)
            : baseTerr.unsuppliedDays,
        buildings: mergedBuildings,
        constructionQueue: Array.isArray(c.constructionQueue)
          ? (c.constructionQueue as Territory['constructionQueue'])
          : baseTerr.constructionQueue,
        recruitmentQueue: Array.isArray(c.recruitmentQueue)
          ? (c.recruitmentQueue as Territory['recruitmentQueue'])
          : baseTerr.recruitmentQueue,
        navalBuildQueue: Array.isArray(c.navalBuildQueue)
          ? (c.navalBuildQueue as Territory['navalBuildQueue'])
          : baseTerr.navalBuildQueue,
        siege:
          c.siege && typeof c.siege === 'object'
            ? (c.siege as Territory['siege'])
            : undefined,
        stationedArmies: Array.isArray(c.stationedArmies)
          ? (c.stationedArmies as Territory['stationedArmies'])
          : baseTerr.stationedArmies,
        missionary:
          c.missionary && typeof c.missionary === 'object'
            ? (c.missionary as Territory['missionary'])
            : undefined,
        religion:
          typeof c.religion === 'string'
            ? (c.religion as Territory['religion'])
            : baseTerr.religion,
        culture:
          typeof c.culture === 'string'
            ? (c.culture as Territory['culture'])
            : baseTerr.culture,
      };
    }

    const nations: Record<string, Nation> = {};
    for (const [nid, baseNat] of Object.entries(baselineNations)) {
      const candidate = rawNations[nid];
      if (!candidate || typeof candidate !== 'object') {
        nations[nid] = baseNat;
        continue;
      }
      const c = candidate as Record<string, unknown>;
      nations[nid] = {
        ...baseNat,
        treasury: clampNum(c.treasury, baseNat.treasury, 0, 1_000_000_000),
        manpower: Math.round(clampNum(c.manpower, baseNat.manpower, 0, 1_000_000_000)),
        stability: clampNum(c.stability, baseNat.stability, 0, 100),
        taxRate: Math.round(clampNum(c.taxRate, baseNat.taxRate, 5, 65)),
        inflation: clampNum(c.inflation, baseNat.inflation, 0, 100),
        warExhaustion: clampNum(c.warExhaustion ?? 0, baseNat.warExhaustion ?? 0, 0, 100),
        aggressiveExpansion: clampNum(
          c.aggressiveExpansion ?? 0,
          baseNat.aggressiveExpansion ?? 0,
          0,
          300
        ),
        diplomacyPoints: clampNum(
          c.diplomacyPoints ?? 100,
          baseNat.diplomacyPoints ?? 100,
          0,
          10_000
        ),
        clanInfluence: clampNum(
          c.clanInfluence ?? 100,
          baseNat.clanInfluence ?? 100,
          0,
          10_000
        ),
        researchPoints: clampNum(
          c.researchPoints ?? 0,
          baseNat.researchPoints ?? 0,
          0,
          1_000_000
        ),
        isEliminated:
          typeof c.isEliminated === 'boolean'
            ? c.isEliminated
            : baseNat.isEliminated,
        capitalTerritoryId:
          typeof c.capitalTerritoryId === 'string' &&
          territories[c.capitalTerritoryId]
            ? c.capitalTerritoryId
            : baseNat.capitalTerritoryId,
        ideology:
          typeof c.ideology === 'string'
            ? (c.ideology as Nation['ideology'])
            : baseNat.ideology,
        stateReligion:
          typeof c.stateReligion === 'string'
            ? (c.stateReligion as Nation['stateReligion'])
            : baseNat.stateReligion,
        budget:
          c.budget && typeof c.budget === 'object'
            ? ({ ...baseNat.budget, ...(c.budget as object) } as Nation['budget'])
            : baseNat.budget,
        unlockedTechs: Array.isArray(c.unlockedTechs)
          ? (c.unlockedTechs.filter((x): x is string => typeof x === 'string'))
          : baseNat.unlockedTechs,
        activeResearch:
          c.activeResearch && typeof c.activeResearch === 'object'
            ? (c.activeResearch as Nation['activeResearch'])
            : baseNat.activeResearch,
        researchQueue: Array.isArray(c.researchQueue)
          ? (c.researchQueue.filter((x): x is string => typeof x === 'string'))
          : baseNat.researchQueue,
        autoResearch:
          typeof c.autoResearch === 'boolean'
            ? c.autoResearch
            : baseNat.autoResearch,
        techAdvantages:
          c.techAdvantages && typeof c.techAdvantages === 'object'
            ? (c.techAdvantages as Nation['techAdvantages'])
            : baseNat.techAdvantages,
        civilizationLegacies:
          c.civilizationLegacies && typeof c.civilizationLegacies === 'object'
            ? (c.civilizationLegacies as Nation['civilizationLegacies'])
            : baseNat.civilizationLegacies,
        enactedReforms: Array.isArray(c.enactedReforms)
          ? (c.enactedReforms.filter((x): x is string => typeof x === 'string'))
          : baseNat.enactedReforms,
        vassalOf:
          typeof c.vassalOf === 'string' && baselineNations[c.vassalOf]
            ? c.vassalOf
            : undefined,
        battleTacticId:
          typeof c.battleTacticId === 'string'
            ? (c.battleTacticId as Nation['battleTacticId'])
            : baseNat.battleTacticId,
        advisors:
          c.advisors && typeof c.advisors === 'object'
            ? (c.advisors as Nation['advisors'])
            : baseNat.advisors,
        economyInvestmentTier: clampNum(
          c.economyInvestmentTier ?? baseNat.economyInvestmentTier ?? 0,
          baseNat.economyInvestmentTier ?? 0,
          0,
          10
        ),
        researchInvestmentTier: clampNum(
          c.researchInvestmentTier ?? baseNat.researchInvestmentTier ?? 0,
          baseNat.researchInvestmentTier ?? 0,
          0,
          10
        ),
        militaryAcademyTier: clampNum(
          c.militaryAcademyTier ?? baseNat.militaryAcademyTier ?? 0,
          baseNat.militaryAcademyTier ?? 0,
          0,
          20
        ),
        logisticsInvestmentTier: clampNum(
          c.logisticsInvestmentTier ?? baseNat.logisticsInvestmentTier ?? 0,
          baseNat.logisticsInvestmentTier ?? 0,
          0,
          20
        ),
        capitalInvestmentTier: clampNum(
          c.capitalInvestmentTier ?? baseNat.capitalInvestmentTier ?? 0,
          baseNat.capitalInvestmentTier ?? 0,
          0,
          20
        ),
        justicePalaceTier: clampNum(
          c.justicePalaceTier ?? baseNat.justicePalaceTier ?? 0,
          baseNat.justicePalaceTier ?? 0,
          0,
          20
        ),
        lastNuclearStrikeTick:
          typeof c.lastNuclearStrikeTick === 'number' &&
          Number.isFinite(c.lastNuclearStrikeTick)
            ? c.lastNuclearStrikeTick
            : baseNat.lastNuclearStrikeTick,
        modernizedArmyTier:
          typeof c.modernizedArmyTier === 'number' &&
          [0, 1, 2, 3, 4].includes(c.modernizedArmyTier)
            ? c.modernizedArmyTier
            : baseNat.modernizedArmyTier,
        modernizedNavalTier:
          typeof c.modernizedNavalTier === 'number' &&
          [0, 1, 2, 3].includes(c.modernizedNavalTier)
            ? (c.modernizedNavalTier as Nation['modernizedNavalTier'])
            : baseNat.modernizedNavalTier,
        ruler:
          c.ruler && typeof c.ruler === 'object'
            ? (c.ruler as Nation['ruler'])
            : baseNat.ruler,
        heir:
          c.heir && typeof c.heir === 'object'
            ? (c.heir as Nation['heir'])
            : baseNat.heir,
        dynastyHistory: Array.isArray(c.dynastyHistory)
          ? (c.dynastyHistory as Nation['dynastyHistory'])
          : baseNat.dynastyHistory,
        dynastyQueueIndex:
          typeof c.dynastyQueueIndex === 'number' &&
          Number.isFinite(c.dynastyQueueIndex)
            ? c.dynastyQueueIndex
            : baseNat.dynastyQueueIndex,
        legacyPoints: clampNum(
          c.legacyPoints ?? baseNat.legacyPoints ?? 0,
          baseNat.legacyPoints ?? 0,
          0,
          1_000_000
        ),
        techAdvantagePoints: clampNum(
          c.techAdvantagePoints ?? baseNat.techAdvantagePoints ?? 0,
          baseNat.techAdvantagePoints ?? 0,
          0,
          1000
        ),
      };
    }

    const relations: Record<string, DiplomaticRelation> = { ...baseline.relations };
    for (const [rKey, rVal] of Object.entries(rawRelations)) {
      if (!rVal || typeof rVal !== 'object') continue;
      const rv = rVal as Record<string, unknown>;
      if (
        typeof rv.nationA === 'string' &&
        typeof rv.nationB === 'string' &&
        nations[rv.nationA] &&
        nations[rv.nationB]
      ) {
        relations[rKey] = rVal as DiplomaticRelation;
      }
    }

    const safeArray = <T>(val: unknown, maxLen: number): T[] =>
      Array.isArray(val)
        ? val
            .filter((x): x is T => Boolean(x && typeof x === 'object'))
            .slice(0, maxLen)
        : [];

    const navalFleets = Array.isArray(obj.navalFleets)
      ? safeArray<NavalFleet>(obj.navalFleets, 1000)
      : generateStartingNavalFleets(nations, territories, gameMode);

    const saveId = `mpsav_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 80)
        : `Kayıtlı Online Sefer · ${formatGameDate(tick, gameMode)}`;

    const prepared: PreparedSaveWorld = {
      label,
      gameMode,
      worldSeed,
      tick,
      hour,
      coopAlliedStart: Boolean(obj.coopAlliedStart),
      hostOnlySpeedControl: Boolean(obj.hostOnlySpeedControl),
      hostNationId,
      guestNationId,
      nations,
      territories,
      relations,
      wars: safeArray<ActiveWar>(obj.wars, 500),
      battles: safeArray<ActiveBattle>(obj.battles, 500),
      movements: safeArray<ArmyMovement>(obj.movements, 1000),
      seaArmies: safeArray<SeaArmy>(obj.seaArmies, 1000),
      navalFleets,
      navalBattles: safeArray<ActiveNavalBattle>(obj.navalBattles, 500),
      newsEvents: safeArray<WorldNewsEvent>(obj.newsEvents, 40),
      diplomaticEnvoys: safeArray<DiplomaticEnvoy>(obj.diplomaticEnvoys, 500),
      warJustifications: safeArray<WarJustification>(obj.warJustifications, 500),
    };

    this.preparedSaves.set(saveId, {
      saveId,
      expiresAt: Date.now() + PREPARED_SAVE_TTL_MS,
      data: prepared,
    });

    return {
      ok: true,
      saveId,
      summary: {
        label,
        gameMode,
        tick,
        hostNationId,
        guestNationId,
        coopAlliedStart: prepared.coopAlliedStart,
        hostOnlySpeedControl: prepared.hostOnlySpeedControl,
      },
    };
  }

  private pruneExpiredPreparedSaves(): void {
    const now = Date.now();
    for (const [id, entry] of this.preparedSaves.entries()) {
      if (entry.expiresAt <= now) {
        this.preparedSaves.delete(id);
      }
    }
  }

  public getStats(): {
    activeRooms: number;
    playingRooms: number;
    connectedPlayers: number;
  } {
    let playingRooms = 0;
    let connectedPlayers = 0;
    for (const room of this.rooms.values()) {
      if (room.phase === 'PLAYING') playingRooms += 1;
      if (room.host.connection) connectedPlayers += 1;
      if (room.guest?.connection) connectedPlayers += 1;
    }
    return {
      activeRooms: this.rooms.size,
      playingRooms,
      connectedPlayers,
    };
  }

  public handleMessage(conn: ClientConnection, msg: ClientToServerMessage): void {
    switch (msg.type) {
      case 'ping':
        conn.send({
          type: 'pong',
          clientTime: typeof msg.clientTime === 'number' ? msg.clientTime : Date.now(),
          serverTime: Date.now(),
        });
        return;

      case 'room:create':
        this.handleCreateRoom(conn, msg);
        return;

      case 'room:join':
        this.handleJoinRoom(conn, msg);
        return;

      case 'room:reconnect':
        this.handleReconnectRoom(conn, msg);
        return;

      case 'room:update_lobby':
        this.handleUpdateLobby(conn, msg);
        return;

      case 'room:start':
        this.handleStartRoom(conn);
        return;

      case 'room:leave':
        this.handleLeaveRoom(conn);
        return;

      case 'game:action':
        this.handleGameAction(conn, msg.action);
        return;

      case 'game:request_snapshot':
        this.handleRequestSnapshot(conn);
        return;

      case 'partner:offer_respond':
        this.handlePartnerOfferRespond(conn, msg.offerId, Boolean(msg.accept));
        return;

      case 'chat:send':
        this.handleChatSend(conn, msg.text);
        return;

      case 'map:ping':
        this.handleMapPing(conn, msg.coords, msg.label);
        return;

      default:
        conn.send({
          type: 'error',
          code: 'UNKNOWN_MESSAGE',
          message: 'Geçersiz istek türü.',
        });
    }
  }

  public handleDisconnect(conn: ClientConnection): void {
    const binding = this.connectionToRoom.get(conn.id);
    if (!binding) return;
    this.connectionToRoom.delete(conn.id);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    const seatRec = binding.seat === 'HOST' ? room.host : room.guest;
    if (!seatRec || seatRec.connection?.id !== conn.id) return;

    seatRec.connection = null;
    seatRec.disconnectedAt = Date.now();
    room.lastActivityAt = Date.now();

    if (room.phase === 'LOBBY') {
      if (binding.seat === 'GUEST') {
        room.guest = null;
        this.broadcastRoomState(room);
      } else if (!room.guest || !room.guest.connection) {
        this.closeRoom(room, 'Oda kurucusu ayrıldığı için oda kapatıldı.');
      } else {
        this.broadcastRoomState(room);
      }
      return;
    }

    // Active match: auto-pause immediately and hold seat for 10 minutes
    if (room.world) {
      if (room.world.speed > 0) {
        room.world.previousSpeedBeforeDisconnect = room.world.speed;
      }
      room.world.speed = 0;
      room.world.pausedReason = 'PARTNER_DISCONNECTED';
      this.stopRoomClock(room);
      this.broadcastRoomState(room);
      this.broadcastDelta(room, {
        tick: room.world.tick,
        hour: room.world.hour,
        speed: 0,
        pausedReason: 'PARTNER_DISCONNECTED',
      });
    }
  }

  /**
   * Deterministic manual tick helper (also used by unit tests and internal scheduler).
   */
  public stepRoomTick(roomCode: string): boolean {
    const room = this.rooms.get(roomCode);
    if (!room || room.phase !== 'PLAYING' || !room.world) return false;
    if (room.world.speed === 0) return false;
    this.runAuthoritativeTick(room);
    return true;
  }

  public getRoomSummary(roomCode: string): MultiplayerRoomSummary | null {
    const room = this.rooms.get(roomCode);
    return room ? this.toRoomSummary(room) : null;
  }

  public getRoomWorldSnapshot(roomCode: string): SyncedWorldSnapshot | null {
    const room = this.rooms.get(roomCode);
    return room?.world ? this.toWorldSnapshot(room) : null;
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      let suffix = '';
      for (let i = 0; i < 4; i += 1) {
        suffix += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
      }
      const code = `FL-${suffix}`;
      if (!this.rooms.has(code)) return code;
    }
    return `FL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }

  private resolveValidNation(
    gameMode: GameModeId,
    requestedNationId: unknown,
    forbiddenNationId?: string
  ): string {
    const validSet = getValidNationIdsForMode(gameMode);
    if (
      typeof requestedNationId === 'string' &&
      validSet.has(requestedNationId) &&
      requestedNationId !== forbiddenNationId
    ) {
      return requestedNationId;
    }
    const [defaultHost, defaultGuest] = DEFAULT_NATIONS_BY_MODE[gameMode];
    if (defaultHost !== forbiddenNationId && validSet.has(defaultHost)) {
      return defaultHost;
    }
    if (defaultGuest !== forbiddenNationId && validSet.has(defaultGuest)) {
      return defaultGuest;
    }
    for (const id of validSet) {
      if (id !== forbiddenNationId) return id;
    }
    return defaultHost;
  }

  private detachExistingBinding(conn: ClientConnection): void {
    const prev = this.connectionToRoom.get(conn.id);
    if (!prev) return;
    this.handleLeaveRoom(conn);
  }

  private handleCreateRoom(
    conn: ClientConnection,
    msg: Extract<ClientToServerMessage, { type: 'room:create' }>
  ): void {
    this.pruneStaleRooms();
    this.detachExistingBinding(conn);

    if (this.rooms.size >= MAX_ROOMS) {
      conn.send({
        type: 'error',
        code: 'SERVER_FULL',
        message: 'Şu anda aktif oda kapasitesi dolu. Lütfen kısa süre sonra tekrar deneyin.',
      });
      return;
    }

    let preparedSave: PreparedSaveWorld | null = null;
    if (typeof msg.resumeSaveId === 'string' && msg.resumeSaveId.trim()) {
      const saveId = msg.resumeSaveId.trim();
      const entry = this.preparedSaves.get(saveId);
      if (!entry || entry.expiresAt <= Date.now()) {
        this.preparedSaves.delete(saveId);
        conn.send({
          type: 'error',
          code: 'SAVE_NOT_FOUND',
          message:
            'Kayıtlı sefer sunucu önbelleğinde bulunamadı veya süresi doldu. Lütfen tekrar seçin.',
        });
        return;
      }
      preparedSave = entry.data;
      this.preparedSaves.delete(saveId);
    }

    const gameMode: GameModeId = preparedSave
      ? preparedSave.gameMode
      : isValidGameMode(msg.gameMode)
      ? msg.gameMode
      : 'EMPIRES_1440';
    const playerName = sanitizePlayerName(msg.playerName, 'Ev Sahibi');
    const nationId = this.resolveValidNation(
      gameMode,
      preparedSave ? preparedSave.hostNationId : msg.nationId
    );
    const roomCode = this.generateUniqueRoomCode();
    const now = Date.now();
    const hostOnlySpeedControl =
      typeof msg.hostOnlySpeedControl === 'boolean'
        ? msg.hostOnlySpeedControl
        : preparedSave
        ? preparedSave.hostOnlySpeedControl
        : false;
    const coopAlliedStart = preparedSave
      ? preparedSave.coopAlliedStart
      : msg.coopAlliedStart !== false;

    const host: SeatRecord = {
      seat: 'HOST',
      playerName,
      nationId,
      ready: true,
      sessionToken: generateSessionToken(),
      connection: conn,
      disconnectedAt: null,
      actionTimestamps: [],
      chatTimestamps: [],
      pingTimestamps: [],
    };

    const room: RoomRecord = {
      roomCode,
      phase: 'LOBBY',
      gameMode,
      coopAlliedStart,
      hostOnlySpeedControl,
      preparedSave,
      createdAt: now,
      lastActivityAt: now,
      host,
      guest: null,
      world: null,
      chatHistory: [],
      pendingPartnerOffers: new Map(),
      tickTimer: null,
    };

    this.rooms.set(roomCode, room);
    this.connectionToRoom.set(conn.id, { roomCode, seat: 'HOST' });

    conn.send({
      type: 'room:joined',
      seat: 'HOST',
      sessionToken: host.sessionToken,
      room: this.toRoomSummary(room),
      chatHistory: [],
    });
  }

  private handleJoinRoom(
    conn: ClientConnection,
    msg: Extract<ClientToServerMessage, { type: 'room:join' }>
  ): void {
    this.pruneStaleRooms();
    this.detachExistingBinding(conn);

    const code = normalizeRoomCode(msg.roomCode);
    if (!code) {
      conn.send({
        type: 'error',
        code: 'INVALID_CODE',
        message: 'Geçerli bir oda kodu girin (ör. FL-4K9M).',
      });
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      conn.send({
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: `${code} kodlu aktif bir oda bulunamadı.`,
      });
      return;
    }

    if (room.phase !== 'LOBBY') {
      conn.send({
        type: 'error',
        code: 'GAME_ALREADY_STARTED',
        message: 'Bu odada oyun zaten başlamış. Sadece mevcut oyuncular yeniden bağlanabilir.',
      });
      return;
    }

    if (room.guest && room.guest.connection) {
      conn.send({
        type: 'error',
        code: 'ROOM_FULL',
        message: 'Bu özel oda 2 kişiyle dolu.',
      });
      return;
    }

    const playerName = sanitizePlayerName(msg.playerName, 'Misafir');
    const requestedNation =
      msg.nationId || room.preparedSave?.guestNationId;
    const nationId = this.resolveValidNation(
      room.gameMode,
      requestedNation,
      room.host.nationId
    );

    const guest: SeatRecord = {
      seat: 'GUEST',
      playerName,
      nationId,
      ready: false,
      sessionToken: generateSessionToken(),
      connection: conn,
      disconnectedAt: null,
      actionTimestamps: [],
      chatTimestamps: [],
      pingTimestamps: [],
    };

    room.guest = guest;
    room.lastActivityAt = Date.now();
    this.connectionToRoom.set(conn.id, { roomCode: code, seat: 'GUEST' });

    conn.send({
      type: 'room:joined',
      seat: 'GUEST',
      sessionToken: guest.sessionToken,
      room: this.toRoomSummary(room),
      chatHistory: room.chatHistory,
    });
    this.broadcastRoomState(room);
  }

  private handleReconnectRoom(
    conn: ClientConnection,
    msg: Extract<ClientToServerMessage, { type: 'room:reconnect' }>
  ): void {
    const code = normalizeRoomCode(msg.roomCode);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) {
      conn.send({
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: 'Oda artık aktif değil.',
      });
      return;
    }

    let matchedSeat: SeatRecord | null = null;
    if (constantTimeTokenMatch(room.host.sessionToken, msg.sessionToken)) {
      matchedSeat = room.host;
    } else if (
      room.guest &&
      constantTimeTokenMatch(room.guest.sessionToken, msg.sessionToken)
    ) {
      matchedSeat = room.guest;
    }

    if (!matchedSeat) {
      conn.send({
        type: 'error',
        code: 'UNAUTHORIZED',
        message: 'Oturum doğrulaması başarısız oldu.',
      });
      return;
    }

    if (matchedSeat.connection && matchedSeat.connection.id !== conn.id) {
      this.connectionToRoom.delete(matchedSeat.connection.id);
    }

    matchedSeat.connection = conn;
    matchedSeat.disconnectedAt = null;
    room.lastActivityAt = Date.now();
    this.connectionToRoom.set(conn.id, {
      roomCode: room.roomCode,
      seat: matchedSeat.seat,
    });

    conn.send({
      type: 'room:joined',
      seat: matchedSeat.seat,
      sessionToken: matchedSeat.sessionToken,
      room: this.toRoomSummary(room),
      chatHistory: room.chatHistory,
    });

    if (room.phase === 'PLAYING' && room.world) {
      const bothConnected = Boolean(room.host.connection && room.guest?.connection);
      if (
        bothConnected &&
        room.world.pausedReason === 'PARTNER_DISCONNECTED'
      ) {
        room.world.pausedReason = null;
        room.world.speed = room.world.previousSpeedBeforeDisconnect || 1;
        this.scheduleRoomClock(room);
      }

      const partner = matchedSeat.seat === 'HOST' ? room.guest : room.host;
      conn.send({
        type: 'game:init',
        room: this.toRoomSummary(room),
        yourNationId: matchedSeat.nationId,
        partnerNationId: partner?.nationId ?? '',
        snapshot: this.toWorldSnapshot(room),
      });

      this.broadcastRoomState(room);
      this.broadcastDelta(room, {
        tick: room.world.tick,
        hour: room.world.hour,
        speed: room.world.speed,
        pausedReason: room.world.pausedReason,
      });

      // Re-deliver any pending partner diplomatic offer targeted at the reconnecting seat
      for (const offer of room.pendingPartnerOffers.values()) {
        if (offer.toNationId === matchedSeat.nationId) {
          conn.send({ type: 'partner:offer', offer });
        }
      }
    } else {
      this.broadcastRoomState(room);
    }
  }

  private getAuthenticatedSeat(
    conn: ClientConnection
  ): { room: RoomRecord; seat: SeatRecord; partner: SeatRecord | null } | null {
    const binding = this.connectionToRoom.get(conn.id);
    if (!binding) return null;
    const room = this.rooms.get(binding.roomCode);
    if (!room) return null;
    const seat = binding.seat === 'HOST' ? room.host : room.guest;
    if (!seat || seat.connection?.id !== conn.id) return null;
    const partner = binding.seat === 'HOST' ? room.guest : room.host;
    return { room, seat, partner };
  }

  private handleUpdateLobby(
    conn: ClientConnection,
    msg: Extract<ClientToServerMessage, { type: 'room:update_lobby' }>
  ): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx) return;
    const { room, seat, partner } = ctx;
    if (room.phase !== 'LOBBY') {
      conn.send({
        type: 'error',
        code: 'NOT_IN_LOBBY',
        message: 'Oyun başladıktan sonra lobi ayarları değiştirilemez.',
      });
      return;
    }

    if (seat.seat === 'HOST') {
      if (msg.gameMode !== undefined && isValidGameMode(msg.gameMode)) {
        if (room.gameMode !== msg.gameMode) {
          if (room.preparedSave) {
            conn.send({
              type: 'error',
              code: 'RESUME_LOCKED_MODE',
              message: 'Kayıtlı seferden devam edilirken senaryo dönemi değiştirilemez.',
            });
            return;
          }
          room.gameMode = msg.gameMode;
          room.host.nationId = this.resolveValidNation(room.gameMode, room.host.nationId);
          if (room.guest) {
            room.guest.nationId = this.resolveValidNation(
              room.gameMode,
              room.guest.nationId,
              room.host.nationId
            );
            room.guest.ready = false;
          }
        }
      }
      if (typeof msg.coopAlliedStart === 'boolean') {
        room.coopAlliedStart = msg.coopAlliedStart;
      }
      if (typeof msg.hostOnlySpeedControl === 'boolean') {
        room.hostOnlySpeedControl = msg.hostOnlySpeedControl;
      }
    }

    if (typeof msg.playerName === 'string') {
      seat.playerName = sanitizePlayerName(msg.playerName, seat.playerName);
    }

    if (typeof msg.nationId === 'string') {
      const validSet = getValidNationIdsForMode(room.gameMode);
      if (!validSet.has(msg.nationId)) {
        conn.send({
          type: 'error',
          code: 'INVALID_NATION',
          message: 'Seçilen ülke bu senaryoda mevcut değil.',
        });
        return;
      }
      if (partner && partner.nationId === msg.nationId) {
        conn.send({
          type: 'error',
          code: 'NATION_TAKEN',
          message: 'Bu ülkeyi partneriniz seçti; lütfen başka bir ülke seçin.',
        });
        return;
      }
      seat.nationId = msg.nationId;
    }

    if (typeof msg.ready === 'boolean') {
      seat.ready = msg.ready;
    }

    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  private handleStartRoom(conn: ClientConnection): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx) return;
    const { room, seat } = ctx;
    if (seat.seat !== 'HOST') {
      conn.send({
        type: 'error',
        code: 'HOST_ONLY',
        message: 'Oyunu yalnızca oda kurucusu başlatabilir.',
      });
      return;
    }
    if (room.phase !== 'LOBBY') return;
    if (!room.guest || !room.guest.connection) {
      conn.send({
        type: 'error',
        code: 'WAITING_FOR_PARTNER',
        message: 'Oyunu başlatmak için partnerinizin odaya katılmasını bekleyin.',
      });
      return;
    }
    if (!room.guest.ready) {
      conn.send({
        type: 'error',
        code: 'PARTNER_NOT_READY',
        message: 'Partneriniz henüz "Hazırım" butonuna basmadı.',
      });
      return;
    }
    if (room.host.nationId === room.guest.nationId) {
      conn.send({
        type: 'error',
        code: 'SAME_NATION',
        message: 'İki oyuncu aynı ülkeyi seçemez.',
      });
      return;
    }

    if (room.preparedSave) {
      const saved = room.preparedSave;
      const hostNationName = saved.nations[room.host.nationId]?.name || 'Ev Sahibi';
      const guestNationName = saved.nations[room.guest.nationId]?.name || 'Misafir';
      const resumeNews: WorldNewsEvent = {
        id: `mp_resume_${Date.now()}`,
        tick: saved.tick,
        dateStr: formatGameDate(saved.tick, room.gameMode),
        title: `Kayıtlı Online Sefer Devam Ediyor: ${hostNationName} & ${guestNationName}`,
        description: `${room.host.playerName} (${hostNationName}) ile ${room.guest.playerName} (${guestNationName}) kayıtlı seferi kaldığı günden devraldı.`,
        type: 'REFORM',
      };
      room.world = {
        tick: saved.tick,
        hour: saved.hour,
        speed: 1,
        previousSpeedBeforeDisconnect: 1,
        pausedReason: null,
        worldSeed: saved.worldSeed,
        nations: saved.nations,
        territories: saved.territories,
        relations: saved.relations,
        wars: saved.wars,
        battles: saved.battles,
        movements: saved.movements,
        seaArmies: saved.seaArmies,
        navalFleets: saved.navalFleets,
        navalBattles: saved.navalBattles,
        newsEvents: [resumeNews, ...saved.newsEvents.slice(0, 39)],
        diplomaticEnvoys: saved.diplomaticEnvoys,
        warJustifications: saved.warJustifications,
      };
    } else {
      // Build authoritative world cleanly in Node
      const bundle = initializeWorld2026(room.gameMode);
      const worldSeed = crypto.randomInt(100_000, 999_999_999);
      const nationsWithRulers = ensureAllNationsHaveRulers(
        bundle.nations,
        room.gameMode,
        0,
        worldSeed
      );
      const navalFleets = generateStartingNavalFleets(
        nationsWithRulers,
        bundle.territories,
        room.gameMode
      );
      const relations: Record<string, DiplomaticRelation> = { ...bundle.relations };

      const hostNationName = nationsWithRulers[room.host.nationId]?.name || 'Ev Sahibi';
      const guestNationName = nationsWithRulers[room.guest.nationId]?.name || 'Misafir';

      const newsEvents: WorldNewsEvent[] = [
        {
          id: `mp_start_${Date.now()}`,
          tick: 0,
          dateStr: formatGameDate(0, room.gameMode),
          title: room.coopAlliedStart
            ? `Tarihi İttifak Kuruldu: ${hostNationName} & ${guestNationName}`
            : `2 Kişilik Online Sefer Başladı: ${hostNationName} & ${guestNationName}`,
          description: room.coopAlliedStart
            ? `${room.host.playerName} (${hostNationName}) ile ${room.guest.playerName} (${guestNationName}) omuz omuza stratejik ittifakla dünyaya açıldı!`
            : `${room.host.playerName} (${hostNationName}) ve ${room.guest.playerName} (${guestNationName}) ortak canlı dünyada liderliği devraldı.`,
          type: 'REFORM',
        },
      ];

      if (room.coopAlliedStart) {
        const k = relationKey(room.host.nationId, room.guest.nationId);
        const baseRel = getOrCreateRelation(
          relations,
          room.host.nationId,
          room.guest.nationId
        );
        relations[k] = {
          ...baseRel,
          score: 90,
          isAllied: true,
          allianceType: 'DEFENSIVE',
          allianceExpiresAtTick: 3650,
          hasTradeAgreement: true,
          hasMilitaryAccess: true,
          militaryAccessExpiresAtTick: 3650,
          hasNonAggression: true,
        };
      }

      room.world = {
        tick: 0,
        hour: 8,
        speed: 1,
        previousSpeedBeforeDisconnect: 1,
        pausedReason: null,
        worldSeed,
        nations: nationsWithRulers,
        territories: bundle.territories,
        relations,
        wars: [],
        battles: [],
        movements: [],
        seaArmies: [],
        navalFleets,
        navalBattles: [],
        newsEvents,
        diplomaticEnvoys: [],
        warJustifications: [],
      };
    }
    room.phase = 'PLAYING';
    room.lastActivityAt = Date.now();

    const summary = this.toRoomSummary(room);
    const snapshot = this.toWorldSnapshot(room);

    room.host.connection?.send({
      type: 'game:init',
      room: summary,
      yourNationId: room.host.nationId,
      partnerNationId: room.guest.nationId,
      snapshot,
    });
    room.guest.connection?.send({
      type: 'game:init',
      room: summary,
      yourNationId: room.guest.nationId,
      partnerNationId: room.host.nationId,
      snapshot,
    });

    this.scheduleRoomClock(room);
  }

  private handleLeaveRoom(conn: ClientConnection): void {
    const binding = this.connectionToRoom.get(conn.id);
    if (!binding) return;
    this.connectionToRoom.delete(conn.id);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    if (room.phase === 'LOBBY') {
      if (binding.seat === 'HOST') {
        this.closeRoom(room, 'Oda kurucusu lobiden ayrıldığı için oda kapatıldı.');
      } else {
        room.guest = null;
        this.broadcastRoomState(room);
      }
      return;
    }

    // Active game: leaving cleanly notifies partner & closes room
    this.closeRoom(
      room,
      `${
        binding.seat === 'HOST' ? room.host.playerName : room.guest?.playerName || 'Partner'
      } odadan ayrıldığı için çevrimiçi oturum sonlandırıldı.`
    );
  }

  private handleRequestSnapshot(conn: ClientConnection): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx || ctx.room.phase !== 'PLAYING' || !ctx.room.world) return;
    conn.send({
      type: 'game:snapshot',
      room: this.toRoomSummary(ctx.room),
      snapshot: this.toWorldSnapshot(ctx.room),
    });
  }

  private handleChatSend(conn: ClientConnection, rawText: string): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx) return;
    const { room, seat } = ctx;
    const now = Date.now();
    if (!checkRateLimit(seat.chatTimestamps, now, 10_000, 6)) {
      conn.send({
        type: 'action:feedback',
        error: 'Çok hızlı mesaj gönderiyorsunuz; lütfen birkaç saniye bekleyin.',
      });
      return;
    }

    const text = sanitizeChatText(rawText);
    if (!text) return;

    const msg: MultiplayerChatMessage = {
      id: `chat_${now}_${crypto.randomBytes(3).toString('hex')}`,
      seat: seat.seat,
      senderName: seat.playerName,
      nationId: seat.nationId,
      text,
      timestamp: now,
    };

    room.chatHistory.push(msg);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.shift();
    }
    room.lastActivityAt = now;

    this.broadcastToRoom(room, { type: 'chat:message', message: msg });
  }

  private handleMapPing(
    conn: ClientConnection,
    coords: [number, number],
    label?: string
  ): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx || ctx.room.phase !== 'PLAYING') return;
    const { room, seat } = ctx;
    const now = Date.now();
    if (!checkRateLimit(seat.pingTimestamps, now, 10_000, 5)) return;
    if (
      !Array.isArray(coords) ||
      coords.length !== 2 ||
      !Number.isFinite(coords[0]) ||
      !Number.isFinite(coords[1]) ||
      coords[0] < -180 ||
      coords[0] > 180 ||
      coords[1] < -90 ||
      coords[1] > 90
    ) {
      return;
    }

    const ping: MultiplayerMapPing = {
      id: `ping_${now}_${crypto.randomBytes(3).toString('hex')}`,
      seat: seat.seat,
      senderName: seat.playerName,
      nationId: seat.nationId,
      coords: [Number(coords[0].toFixed(3)), Number(coords[1].toFixed(3))],
      label: typeof label === 'string' ? sanitizePlayerName(label, '') : undefined,
      timestamp: now,
    };
    room.lastActivityAt = now;
    this.broadcastToRoom(room, { type: 'map:ping', ping });
  }

  private handlePartnerOfferRespond(
    conn: ClientConnection,
    offerId: string,
    accept: boolean
  ): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx || ctx.room.phase !== 'PLAYING' || !ctx.room.world) return;
    const w = ctx.room.world;
    const { room, seat, partner } = ctx;
    const offer = room.pendingPartnerOffers.get(offerId);
    if (!offer || offer.toNationId !== seat.nationId) {
      return;
    }
    room.pendingPartnerOffers.delete(offerId);

    const prevNations = w.nations;
    const prevRelations = w.relations;
    const prevWars = w.wars;
    const fromNation = w.nations[offer.fromNationId];
    const toNation = w.nations[offer.toNationId];
    if (!fromNation || !toNation) return;

    let summary = `${toNation.name} teklifi reddetti.`;

    if (accept) {
      const key = relationKey(offer.fromNationId, offer.toNationId);
      const curRel = getOrCreateRelation(
        w.relations,
        offer.fromNationId,
        offer.toNationId
      );

      if (offer.type === 'ALLIANCE') {
        const allianceType =
          offer.allianceType === 'OFFENSIVE' ? 'OFFENSIVE' : 'DEFENSIVE';
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            score: Math.min(100, curRel.score + 25),
            isAllied: true,
            allianceType,
            allianceExpiresAtTick: w.tick + 1825,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick: w.tick + 1825,
          },
        };
        summary = `${fromNation.name} ile ${toNation.name} arasında ${
          allianceType === 'OFFENSIVE' ? 'Tam İttifak (Saldırı Paktı)' : 'Savunma İttifakı'
        } kuruldu!`;
      } else if (offer.type === 'TRADE') {
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            score: Math.min(100, curRel.score + 12),
            hasTradeAgreement: true,
          },
        };
        summary = `${fromNation.name} ile ${toNation.name} Ticaret Antlaşması imzaladı!`;
      } else if (offer.type === 'MILITARY_ACCESS') {
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            score: Math.min(100, curRel.score + 10),
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick: w.tick + 1095,
          },
        };
        summary = `${toNation.name}, ${fromNation.name} ordularına Askeri Geçiş Hakkı tanıdı!`;
      } else if (offer.type === 'NON_AGGRESSION') {
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            score: Math.min(100, curRel.score + 15),
            hasNonAggression: true,
          },
        };
        summary = `${fromNation.name} ve ${toNation.name} Saldırmazlık Paktı imzaladı!`;
      } else if (offer.type === 'GIFT') {
        const amount = Math.min(fromNation.treasury, offer.goldAmount ?? 400);
        if (amount > 0) {
          w.nations = {
            ...w.nations,
            [offer.fromNationId]: {
              ...fromNation,
              treasury: Math.max(0, fromNation.treasury - amount),
            },
            [offer.toNationId]: {
              ...toNation,
              treasury: toNation.treasury + amount,
            },
          };
          w.relations = {
            ...w.relations,
            [key]: {
              ...curRel,
              score: Math.min(100, curRel.score + 15),
            },
          };
          summary = `${fromNation.name}, ${toNation.name} hazinesine ${amount.toLocaleString('tr-TR')} Altın destek gönderdi!`;
        }
      } else if (offer.type === 'PEACE') {
        w.wars = w.wars.filter(
          (war) =>
            !(
              (war.attackers.includes(offer.fromNationId) &&
                war.defenders.includes(offer.toNationId)) ||
              (war.attackers.includes(offer.toNationId) &&
                war.defenders.includes(offer.fromNationId))
            )
        );
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            truceUntilTick: w.tick + 730,
          },
        };
        summary = `${fromNation.name} ile ${toNation.name} arasında Barış Antlaşması imzalandı!`;
      }

      w.newsEvents = [
        {
          id: `mp_dip_${Date.now()}`,
          tick: w.tick,
          dateStr: formatGameDate(w.tick, room.gameMode),
          title: 'Ortak Diplomasi Kararı',
          description: summary,
          type: offer.type === 'PEACE' ? 'PEACE' : 'REFORM',
        },
        ...w.newsEvents.slice(0, 39),
      ];
    }

    this.broadcastToRoom(room, {
      type: 'partner:offer_resolved',
      offerId,
      accepted: accept,
      summary,
    });

    if (accept) {
      this.broadcastDelta(room, {
        tick: w.tick,
        hour: w.hour,
        speed: w.speed,
        pausedReason: w.pausedReason,
        nations: diffRecord(prevNations, w.nations),
        relations: diffRecord(prevRelations, w.relations),
        wars: w.wars !== prevWars ? w.wars : undefined,
        newsEvents: w.newsEvents,
      });
    } else if (partner?.connection) {
      partner.connection.send({
        type: 'action:feedback',
        toast: summary,
      });
    }
  }

  private handleGameAction(conn: ClientConnection, action: OnlineGameAction): void {
    const ctx = this.getAuthenticatedSeat(conn);
    if (!ctx) {
      conn.send({
        type: 'error',
        code: 'UNAUTHORIZED',
        message: 'Geçersiz oturum.',
      });
      return;
    }
    const { room, seat, partner } = ctx;
    if (room.phase !== 'PLAYING' || !room.world) return;

    const now = Date.now();
    if (!checkRateLimit(seat.actionTimestamps, now, 5_000, 30)) {
      conn.send({
        type: 'action:feedback',
        error: 'Çok fazla komut gönderildi; lütfen kısa süre bekleyin.',
      });
      return;
    }

    room.lastActivityAt = now;
    const w = room.world;
    const playerNationId = seat.nationId; // AUTHORITATIVE: never trust client nationId

    // Clock actions (respects optional Host-only speed control lock)
    if (action.type === 'SET_SPEED') {
      if (room.hostOnlySpeedControl && seat.seat !== 'HOST') {
        conn.send({
          type: 'action:feedback',
          toast: 'Hız kontrolü oda kurucusuna kilitli.',
        });
        return;
      }
      if (w.pausedReason === 'PARTNER_DISCONNECTED') {
        conn.send({
          type: 'action:feedback',
          toast: 'Partner bağlantısı bekleniyor; oyun otomatik duraklatıldı.',
        });
        return;
      }
      const nextSpeed = clampSpeedForOnline(action.speed);
      w.speed = nextSpeed;
      w.pausedReason = nextSpeed === 0 ? 'MANUAL' : null;
      if (nextSpeed > 0) {
        w.previousSpeedBeforeDisconnect = nextSpeed;
        this.scheduleRoomClock(room);
      } else {
        this.stopRoomClock(room);
      }
      this.broadcastRoomState(room);
      this.broadcastDelta(room, {
        tick: w.tick,
        hour: w.hour,
        speed: w.speed,
        pausedReason: w.pausedReason,
      });
      return;
    }

    if (action.type === 'TOGGLE_PAUSE') {
      if (room.hostOnlySpeedControl && seat.seat !== 'HOST') {
        conn.send({
          type: 'action:feedback',
          toast: 'Hız kontrolü oda kurucusuna kilitli.',
        });
        return;
      }
      if (w.pausedReason === 'PARTNER_DISCONNECTED') {
        conn.send({
          type: 'action:feedback',
          toast: 'Partner bağlantısı geri gelene kadar oyun duraklatılmış durumda.',
        });
        return;
      }
      if (w.speed === 0) {
        w.speed = w.previousSpeedBeforeDisconnect || 1;
        w.pausedReason = null;
        this.scheduleRoomClock(room);
      } else {
        w.previousSpeedBeforeDisconnect = w.speed;
        w.speed = 0;
        w.pausedReason = 'MANUAL';
        this.stopRoomClock(room);
      }
      this.broadcastRoomState(room);
      this.broadcastDelta(room, {
        tick: w.tick,
        hour: w.hour,
        speed: w.speed,
        pausedReason: w.pausedReason,
      });
      return;
    }

    // Direct live Gold Gift offer to human partner
    if (action.type === 'SEND_PARTNER_GIFT') {
      if (!partner) {
        conn.send({
          type: 'action:feedback',
          error: 'Odada aktif partner bulunamadı.',
        });
        return;
      }
      const amount = Math.round(Number(action.goldAmount));
      if (!Number.isFinite(amount) || amount < 50 || amount > 25_000) {
        conn.send({
          type: 'action:feedback',
          error: 'Hazine desteği 50 ile 25.000 Altın arasında olmalıdır.',
        });
        return;
      }
      const senderNation = w.nations[playerNationId];
      if (!senderNation || senderNation.treasury < amount) {
        conn.send({
          type: 'action:feedback',
          error: `Bu destek için hazinenizde ${amount.toLocaleString('tr-TR')} Altın bulunmalıdır.`,
        });
        return;
      }
      const offer: PartnerDiplomacyOffer = {
        id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
        fromSeat: seat.seat,
        fromNationId: playerNationId,
        fromNationName: senderNation.name || seat.playerName,
        toNationId: partner.nationId,
        type: 'GIFT',
        goldAmount: amount,
        createdAt: now,
      };
      room.pendingPartnerOffers.set(offer.id, offer);
      partner.connection?.send({ type: 'partner:offer', offer });
      conn.send({
        type: 'action:feedback',
        toast: `${partner.playerName} oyuncusuna ${amount.toLocaleString('tr-TR')} Altın destek teklifi gönderildi!`,
      });
      return;
    }

    // Intercept Partner-to-Partner diplomatic proposals so the human partner gets a live Accept/Decline dialog!
    if (
      action.type === 'DIPLOMATIC_ACTION' &&
      partner &&
      action.targetNationId === partner.nationId
    ) {
      const curRel = getOrCreateRelation(w.relations, playerNationId, partner.nationId);
      const isCancellingActivePact =
        (action.action === 'TRADE' && curRel.hasTradeAgreement) ||
        (action.action === 'NON_AGGRESSION' && curRel.hasNonAggression) ||
        (action.action === 'MILITARY_ACCESS' && curRel.hasMilitaryAccess) ||
        (action.action === 'DEFENSIVE_PACT' && curRel.allianceType === 'DEFENSIVE') ||
        (action.action === 'OFFENSIVE_PACT' && curRel.allianceType === 'OFFENSIVE');

      const offerMap: Partial<Record<string, PartnerDiplomacyOfferType>> = {
        ALLIANCE: 'ALLIANCE',
        DEFENSIVE_PACT: 'ALLIANCE',
        OFFENSIVE_PACT: 'ALLIANCE',
        RENEW_ALLIANCE: 'ALLIANCE',
        TRADE: 'TRADE',
        MILITARY_ACCESS: 'MILITARY_ACCESS',
        OFFER_MILITARY_ACCESS: 'MILITARY_ACCESS',
        NON_AGGRESSION: 'NON_AGGRESSION',
      };
      const mappedOfferType = !isCancellingActivePact
        ? offerMap[action.action]
        : undefined;
      if (mappedOfferType) {
        const senderNation = w.nations[playerNationId];
        const allianceType =
          mappedOfferType === 'ALLIANCE'
            ? action.action === 'OFFENSIVE_PACT'
              ? 'OFFENSIVE'
              : 'DEFENSIVE'
            : undefined;
        const offer: PartnerDiplomacyOffer = {
          id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
          fromSeat: seat.seat,
          fromNationId: playerNationId,
          fromNationName: senderNation?.name || seat.playerName,
          toNationId: partner.nationId,
          type: mappedOfferType,
          allianceType,
          createdAt: now,
        };
        room.pendingPartnerOffers.set(offer.id, offer);
        partner.connection?.send({ type: 'partner:offer', offer });
        conn.send({
          type: 'action:feedback',
          toast: `${partner.playerName} oyuncusuna canlı diplomatik teklif gönderildi!`,
        });
        return;
      }
    }

    // Intercept Peace Deal if war is between the two human partners
    if (action.type === 'PEACE_DEAL' && partner) {
      const targetWar = w.wars.find((war) => war.id === action.warId);
      const isPartnerWar =
        targetWar &&
        ((targetWar.attackers.includes(playerNationId) &&
          targetWar.defenders.includes(partner.nationId)) ||
          (targetWar.attackers.includes(partner.nationId) &&
            targetWar.defenders.includes(playerNationId)));
      if (isPartnerWar) {
        const senderNation = w.nations[playerNationId];
        const offer: PartnerDiplomacyOffer = {
          id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
          fromSeat: seat.seat,
          fromNationId: playerNationId,
          fromNationName: senderNation?.name || seat.playerName,
          toNationId: partner.nationId,
          type: 'PEACE',
          createdAt: now,
        };
        room.pendingPartnerOffers.set(offer.id, offer);
        partner.connection?.send({ type: 'partner:offer', offer });
        conn.send({
          type: 'action:feedback',
          toast: `${partner.playerName} oyuncusuna canlı Barış Antlaşması teklifi gönderildi!`,
        });
        return;
      }
    }

    // Snapshot references before applying domain patch
    const prevNations = w.nations;
    const prevTerritories = w.territories;
    const prevRelations = w.relations;
    const prevWars = w.wars;
    const prevBattles = w.battles;
    const prevMovements = w.movements;
    const prevSeaArmies = w.seaArmies;
    const prevNavalFleets = w.navalFleets;
    const prevNews = w.newsEvents;

    let toast: string | undefined;

    const applyPatch = (patch: {
      nations?: Record<string, Nation>;
      territories?: Record<string, Territory>;
      relations?: Record<string, DiplomaticRelation>;
      wars?: ActiveWar[];
      battles?: ActiveBattle[];
      movements?: ArmyMovement[];
      seaArmies?: SeaArmy[];
      navalFleets?: NavalFleet[];
      newsEvents?: WorldNewsEvent[];
      toastMessage?: string;
      toast?: string;
    }) => {
      if (patch.nations) w.nations = patch.nations;
      if (patch.territories) w.territories = patch.territories;
      if (patch.relations) w.relations = patch.relations;
      if (patch.wars) w.wars = patch.wars;
      if (patch.battles) w.battles = patch.battles;
      if (patch.movements) w.movements = patch.movements;
      if (patch.seaArmies) w.seaArmies = patch.seaArmies;
      if (patch.navalFleets) w.navalFleets = patch.navalFleets;
      if (patch.newsEvents) w.newsEvents = patch.newsEvents;
      toast = patch.toastMessage ?? patch.toast ?? toast;
    };

    try {
      switch (action.type) {
        case 'ARMY_MOVE': {
          applyPatch(
            executeArmyMoveDomain({
              fromId: action.fromId,
              toId: action.toId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              navalFleets: w.navalFleets,
              playerNationId,
              moveRatio: action.moveRatio,
              tick: w.tick,
              gameMode: room.gameMode,
              newsEvents: w.newsEvents,
              speed: w.speed,
              forceDeclareWar: Boolean(action.forceDeclareWar),
            })
          );
          break;
        }
        case 'BATCH_ARMY_MOVE': {
          applyPatch(
            executeBatchArmyMoveDomain({
              sourceIds: Array.isArray(action.sourceIds)
                ? action.sourceIds.slice(0, 40)
                : [],
              toId: action.toId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              navalFleets: w.navalFleets,
              playerNationId,
              moveRatio: action.moveRatio,
              tick: w.tick,
              gameMode: room.gameMode,
              newsEvents: w.newsEvents,
              speed: w.speed,
              forceDeclareWar: Boolean(action.forceDeclareWar),
            })
          );
          break;
        }
        case 'EMBARK_TO_SEA': {
          applyPatch(
            executeEmbarkToSeaDomain({
              sourceTerritoryId: action.sourceTerritoryId,
              sourceSeaArmyId: action.sourceSeaArmyId,
              targetCoords: action.targetCoords,
              targetSeaArmyId: action.targetSeaArmyId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              seaArmies: w.seaArmies,
              navalFleets: w.navalFleets,
              playerNationId,
              moveRatio: action.moveRatio,
              speed: w.speed,
            })
          );
          break;
        }
        case 'DISEMBARK_FROM_SEA': {
          applyPatch(
            executeDisembarkFromSeaDomain({
              sourceSeaArmyId: action.sourceSeaArmyId,
              toTerritoryId: action.toTerritoryId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              seaArmies: w.seaArmies,
              playerNationId,
              moveRatio: action.moveRatio,
              tick: w.tick,
              gameMode: room.gameMode,
              newsEvents: w.newsEvents,
              speed: w.speed,
              forceDeclareWar: Boolean(action.forceDeclareWar),
            })
          );
          break;
        }
        case 'DISBAND_SEA_ARMY': {
          applyPatch(
            disbandSeaArmyDomain({
              seaArmyId: action.seaArmyId,
              ratio: action.ratio === 0.5 ? 0.5 : 1,
              seaArmies: w.seaArmies,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'BUILD_NAVAL_SHIP': {
          applyPatch(
            buildNavalShipDomain({
              territoryId: action.territoryId,
              shipClass: action.shipClass,
              count: action.count,
              territories: w.territories,
              nations: w.nations,
              navalFleets: w.navalFleets,
              playerNationId,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'ORDER_NAVAL_FLEET_MOVE': {
          applyPatch(
            orderNavalFleetMoveDomain({
              fleetId: action.fleetId,
              targetCoords: action.targetCoords,
              isTargetLand: Boolean(action.isTargetLand),
              targetTerritoryId: action.targetTerritoryId ?? null,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              navalFleets: w.navalFleets,
              playerNationId,
              speed: w.speed,
            })
          );
          break;
        }
        case 'RETURN_NAVAL_FLEET': {
          applyPatch(
            returnNavalFleetToHomePortDomain({
              fleetId: action.fleetId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              navalFleets: w.navalFleets,
              playerNationId,
              speed: w.speed,
            })
          );
          break;
        }
        case 'DISBAND_NAVAL_FLEET': {
          applyPatch(
            disbandNavalFleetDomain({
              fleetId: action.fleetId,
              ratio: action.ratio === 0.5 ? 0.5 : 1,
              navalFleets: w.navalFleets,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'MODERNIZE_NAVY': {
          applyPatch(
            modernizeNationalNavyDomain({
              nations: w.nations,
              navalFleets: w.navalFleets,
              playerNationId,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'RECRUIT_UNIT': {
          applyPatch(
            recruitUnitDomain({
              territoryId: action.territoryId,
              unitType: action.unitType,
              amount: action.amount,
              baseGoldCost: action.baseGoldCost,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'BATCH_RECRUIT': {
          applyPatch(
            batchRecruitUnitsDomain({
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              scope: action.scope,
              unitMode: action.unitMode ?? 'MIXED',
              territoryId: action.territoryId,
              roundsPerCity: action.roundsPerCity ?? 1,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'BATCH_BORDER_MOBILIZATION': {
          applyPatch(
            batchBorderMobilizationDomain({
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              tick: w.tick,
            })
          );
          break;
        }
        case 'HIRE_MERCENARY': {
          applyPatch(
            hireMercenaryDomain({
              territoryId: action.territoryId,
              companyId: action.companyId,
              customTroops: action.customTroops,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'MODERNIZE_ARMY': {
          applyPatch(
            modernizeNationalArmyDomain({
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              movements: w.movements,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'MERGE_NEIGHBOR_ARMIES': {
          applyPatch(
            mergeNeighborArmiesDomain({
              targetTerritoryId: action.targetTerritoryId,
              territories: w.territories,
              wars: w.wars,
              battles: w.battles,
              movements: w.movements,
              playerNationId,
              speed: w.speed,
            })
          );
          break;
        }
        case 'GATHER_ALL_ARMIES': {
          applyPatch(
            gatherAllArmiesToTerritoryDomain({
              targetTerritoryId: action.targetTerritoryId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              battles: w.battles,
              movements: w.movements,
              navalFleets: w.navalFleets,
              playerNationId,
              speed: w.speed,
              moveRatio: action.moveRatio ?? 1,
            })
          );
          break;
        }
        case 'DISBAND_ARMY': {
          applyPatch(
            disbandArmyDomain({
              territoryId: action.territoryId,
              ratio: action.ratio === 0.5 ? 0.5 : 1,
              territories: w.territories,
              nations: w.nations,
              battles: w.battles,
              playerNationId,
            })
          );
          break;
        }
        case 'SIEGE_BOMBARDMENT': {
          applyPatch(
            siegeBombardmentDomain({
              territoryId: action.territoryId,
              method: action.method,
              territories: w.territories,
              nations: w.nations,
              wars: w.wars,
              playerNationId,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'UPGRADE_BUILDING': {
          applyPatch(
            upgradeBuildingDomain({
              territoryId: action.territoryId,
              building: action.building,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'BATCH_UPGRADE_BUILDING': {
          applyPatch(
            batchUpgradeBuildingDomain({
              territories: w.territories,
              nations: w.nations,
              playerNationId,
              building: action.building,
              territoryIds: action.territoryIds,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'INVEST_SPECIALTY': {
          applyPatch(
            investSpecialtyProductionDomain({
              territoryIds: action.territoryIds,
              specialtyId: action.specialtyId,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'ASSIMILATE_TERRITORY': {
          applyPatch(
            assimilateTerritoryDomain({
              territoryId: action.territoryId,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'BATCH_ASSIMILATE': {
          applyPatch(
            batchAssimilateDomain({
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'BATCH_STABILITY_FESTIVAL': {
          applyPatch(
            batchStabilityFestivalDomain({
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'START_MISSIONARY': {
          applyPatch(
            startMissionaryDomain({
              territoryId: action.territoryId,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_PROVINCE_ECONOMY': {
          applyPatch(
            investInProvinceEconomyDomain({
              territoryId: action.territoryId,
              territories: w.territories,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'UPGRADE_TAX_INFRA': {
          applyPatch(
            upgradeNationalTaxInfrastructureDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_RESEARCH_ACADEMY': {
          applyPatch(
            investInResearchAcademyDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_MILITARY_ACADEMY': {
          applyPatch(
            investInMilitaryAcademyDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_LOGISTICS': {
          applyPatch(
            investInLogisticsMobilizationDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_CAPITAL': {
          applyPatch(
            investInCapitalDevelopmentDomain({
              nations: w.nations,
              territories: w.territories,
              playerNationId,
            })
          );
          break;
        }
        case 'INVEST_JUSTICE': {
          applyPatch(
            investInJusticePalaceDomain({
              nations: w.nations,
              territories: w.territories,
              playerNationId,
            })
          );
          break;
        }
        case 'UPDATE_TAX_RATE': {
          const p = w.nations[playerNationId];
          if (p && Number.isFinite(action.rate)) {
            const clamped = Math.max(5, Math.min(65, Math.round(action.rate)));
            w.nations = {
              ...w.nations,
              [playerNationId]: { ...p, taxRate: clamped },
            };
          }
          break;
        }
        case 'UPDATE_BUDGET': {
          const p = w.nations[playerNationId];
          if (p && Number.isFinite(action.value)) {
            const clamped = Math.max(0, Math.min(100, Math.round(action.value)));
            w.nations = {
              ...w.nations,
              [playerNationId]: {
                ...p,
                budget: { ...p.budget, [action.key]: clamped },
              },
            };
          }
          break;
        }
        case 'CENTRAL_BANK_INTERVENTION': {
          const p = w.nations[playerNationId];
          if (!p) break;
          if (p.inflation < 3.5) {
            toast = 'Enflasyon zaten kontrol altında (%3.5 altı)!';
          } else if (p.treasury < 800) {
            toast = 'Enflasyon müdahalesi için 800 Altın gerekli.';
          } else {
            w.nations = {
              ...w.nations,
              [playerNationId]: {
                ...p,
                treasury: p.treasury - 800,
                inflation: Math.max(0.5, Number((p.inflation - 2.5).toFixed(2))),
                stability: Math.min(100, p.stability + 2),
              },
            };
            toast = 'Para Reformu uygulandı: Enflasyon -%2.5 düşürüldü.';
          }
          break;
        }
        case 'ISSUE_WAR_BONDS': {
          const p = w.nations[playerNationId];
          if (!p) break;
          if (p.inflation >= 24) {
            toast = 'Yüksek enflasyon (%24+) nedeniyle yeni tahvil ihraç edilemez!';
          } else if (p.stability < 35) {
            toast = 'Düşük istikrar (%35 altı) nedeniyle borçlanma yapılamaz!';
          } else {
            w.nations = {
              ...w.nations,
              [playerNationId]: {
                ...p,
                treasury: p.treasury + 850,
                inflation: Math.min(60, Number((p.inflation + 4.5).toFixed(2))),
                stability: Math.max(0, p.stability - 6),
              },
            };
            toast = 'Tahvil ihraç edildi: +850 Altın hazineye eklendi.';
          }
          break;
        }
        case 'CHANGE_IDEOLOGY': {
          applyPatch(
            changeIdeologyDomain({
              newIdeology: action.ideologyId,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'START_RESEARCH': {
          applyPatch(
            startResearchDomain({
              techId: action.techId,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'START_RESEARCH_ROUTE': {
          applyPatch(
            startResearchRouteDomain({
              techId: action.techId,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'CLEAR_RESEARCH_QUEUE': {
          applyPatch(
            clearResearchQueueDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'CANCEL_RESEARCH': {
          applyPatch(
            cancelResearchDomain({
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'TOGGLE_AUTO_RESEARCH': {
          applyPatch(
            toggleAutoResearchDomain({
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'UNLOCK_TECH': {
          applyPatch(
            unlockTechDomain({
              techId: action.techId,
              nations: w.nations,
              playerNationId,
              gameMode: room.gameMode,
              tick: w.tick,
            })
          );
          break;
        }
        case 'UPGRADE_TECH_ADVANTAGE': {
          applyPatch(
            upgradeTechAdvantageDomain({
              advantageId: action.advantageId,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'UNLOCK_LEGACY': {
          applyPatch(
            unlockCivilizationLegacyDomain({
              legacyId: action.legacyId,
              nations: w.nations,
              playerNationId,
            })
          );
          break;
        }
        case 'ENACT_REFORM': {
          applyPatch(
            enactReformDomain({
              reformId: action.reformId,
              nations: w.nations,
              relations: w.relations,
              playerNationId,
              gameMode: room.gameMode,
            })
          );
          break;
        }
        case 'FORM_EMPIRE': {
          applyPatch(
            formEmpireDomain({
              empireId: action.empireId,
              nations: w.nations,
              territories: w.territories,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'PROMOTE_ADVISOR': {
          applyPatch(
            promoteCourtAdvisorDomain({
              nations: w.nations,
              playerNationId,
              slot: action.slot,
            })
          );
          break;
        }
        case 'DISMISS_ADVISOR': {
          applyPatch(
            dismissCourtAdvisorDomain({
              nations: w.nations,
              playerNationId,
              slot: action.slot,
            })
          );
          break;
        }
        case 'SET_BATTLE_DOCTRINE': {
          applyPatch(
            setBattleDoctrineDomain({
              nations: w.nations,
              playerNationId,
              doctrineId: action.doctrineId,
            })
          );
          break;
        }
        case 'CHANGE_STATE_RELIGION': {
          applyPatch(
            changeStateReligionDomain({
              nations: w.nations,
              territories: w.territories,
              playerNationId,
              newReligion: action.religionId,
            })
          );
          break;
        }
        case 'CONFIRM_WAR_DECLARATION':
        case 'DIPLOMATIC_ACTION': {
          const totalPlayerGarrison = Object.values(w.territories)
            .filter((t) => t && t.ownerId === playerNationId)
            .reduce((sum, t) => sum + (t.garrison || 0), 0);
          applyPatch(
            executeDiplomaticActionDomain({
              targetNationId: action.targetNationId,
              action:
                action.type === 'CONFIRM_WAR_DECLARATION'
                  ? 'DECLARE_WAR'
                  : action.action,
              playerNationId,
              totalPlayerGarrison,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              newsEvents: w.newsEvents,
              calledAllyIds: action.calledAllyIds,
            })
          );
          break;
        }
        case 'PEACE_DEAL': {
          applyPatch(
            resolvePeaceDealDomain({
              warId: action.warId,
              dealType: action.dealType,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              battles: w.battles,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'PEACE_CONFERENCE': {
          applyPatch(
            resolvePeaceConferenceDomain({
              request: action.request,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              wars: w.wars,
              movements: w.movements,
              battles: w.battles,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'CALL_ALLY_TO_WAR': {
          applyPatch(
            callAllyToWarDomain({
              warId: action.warId,
              allyNationId: action.allyId,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'OFFER_LAND_PURCHASE': {
          applyPatch(
            evaluateLandPurchaseDomain({
              territoryId: action.territoryId,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              wars: w.wars,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'ISSUE_ULTIMATUM': {
          applyPatch(
            issueProvinceUltimatumDomain({
              territoryId: action.territoryId,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              nations: w.nations,
              territories: w.territories,
              relations: w.relations,
              wars: w.wars,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'LAUNCH_NUCLEAR_STRIKE': {
          applyPatch(
            launchNuclearStrikeDomain({
              territoryId: action.territoryId,
              territories: w.territories,
              nations: w.nations,
              relations: w.relations,
              wars: w.wars,
              playerNationId,
              tick: w.tick,
              gameMode: room.gameMode,
              newsEvents: w.newsEvents,
            })
          );
          break;
        }
        case 'RAID_ENEMY_TRADE_ROUTES': {
          const raidRes = executeWartimeTradeRaidDomain({
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
            nations: w.nations,
            territories: w.territories,
            wars: w.wars,
          });
          if (!raidRes.ok) {
            toast = raidRes.toastMessage;
          } else {
            const raidNews: WorldNewsEvent = {
              id: `raid_${w.tick}_${crypto.randomBytes(3).toString('hex')}`,
              tick: w.tick,
              dateStr: formatGameDate(w.tick, room.gameMode),
              title: `Ticaret Hattı Baskını (+${raidRes.plunderedGold} Altın)`,
              description: `Akıncı ve donanma müfrezeleri ${raidRes.targetNationName} kontrolündeki (${raidRes.corridorName}) hattını vurarak +${raidRes.plunderedGold} Altın ganimet ele geçirdi!`,
              type: 'WAR',
            };
            applyPatch({
              nations: raidRes.nations,
              territories: raidRes.territories,
              newsEvents: [raidNews, ...w.newsEvents.slice(0, 39)],
              toastMessage: raidRes.toastMessage,
            });
          }
          break;
        }
        case 'APPLY_TACTICAL_ORDER': {
          if (
            action.tactic !== 'TURAN' &&
            action.tactic !== 'BOMBARD' &&
            action.tactic !== 'RETREAT'
          ) {
            break;
          }
          const tacticRes = executeTacticalOrderDomain({
            territoryId: action.territoryId,
            tactic: action.tactic,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            wars: w.wars,
            battles: w.battles,
          });
          applyPatch({
            battles: tacticRes.battles,
            wars: tacticRes.wars,
            nations: tacticRes.nations,
            territories: tacticRes.territories,
            toastMessage: tacticRes.toastMessage,
          });
          break;
        }
        default:
          break;
      }
    } catch {
      conn.send({
        type: 'action:feedback',
        error: 'Komut işlenirken bir sorun oluştu.',
      });
      return;
    }

    if (toast) {
      conn.send({ type: 'action:feedback', toast });
    }

    const delta: SyncedWorldDelta = {
      tick: w.tick,
      hour: w.hour,
      speed: w.speed,
      pausedReason: w.pausedReason,
      nations: diffRecord(prevNations, w.nations),
      territories: diffRecord(prevTerritories, w.territories),
      relations: diffRecord(prevRelations, w.relations),
      wars: w.wars !== prevWars ? w.wars : undefined,
      battles: w.battles !== prevBattles ? w.battles : undefined,
      movements: w.movements !== prevMovements ? w.movements : undefined,
      seaArmies: w.seaArmies !== prevSeaArmies ? w.seaArmies : undefined,
      navalFleets: w.navalFleets !== prevNavalFleets ? w.navalFleets : undefined,
      newsEvents: w.newsEvents !== prevNews ? w.newsEvents : undefined,
    };

    const hasStateChange =
      Boolean(delta.nations) ||
      Boolean(delta.territories) ||
      Boolean(delta.relations) ||
      delta.wars !== undefined ||
      delta.battles !== undefined ||
      delta.movements !== undefined ||
      delta.seaArmies !== undefined ||
      delta.navalFleets !== undefined ||
      delta.newsEvents !== undefined;

    if (hasStateChange) {
      this.broadcastDelta(room, delta);
    }
  }

  private runAuthoritativeTick(room: RoomRecord): void {
    const w = room.world;
    if (!w || room.phase !== 'PLAYING' || w.speed === 0) return;

    const humanNationIds = [
      room.host.nationId,
      ...(room.guest ? [room.guest.nationId] : []),
    ];

    const prevNations = w.nations;
    const prevTerritories = w.territories;
    const prevRelations = w.relations;
    const prevWars = w.wars;
    const prevBattles = w.battles;
    const prevMovements = w.movements;
    const prevSeaArmies = w.seaArmies;
    const prevNavalFleets = w.navalFleets;
    const prevNavalBattles = w.navalBattles;
    const prevNews = w.newsEvents;
    const prevEnvoys = w.diplomaticEnvoys;
    const prevJustifications = w.warJustifications;

    const { hoursStep } = getClockSpeedProfile(w.speed);
    const out = computeGameTick({
      tick: w.tick,
      hour: w.hour,
      hoursStep,
      speed: w.speed,
      gameMode: room.gameMode,
      playerNationId: room.host.nationId,
      humanNationIds,
      nations: w.nations,
      territories: w.territories,
      relations: w.relations,
      wars: w.wars,
      battles: w.battles,
      movements: w.movements,
      seaArmies: w.seaArmies,
      navalFleets: w.navalFleets,
      navalBattles: w.navalBattles,
      newsEvents: w.newsEvents,
      settings: DEFAULT_GAME_SETTINGS,
      diplomaticEnvoys: w.diplomaticEnvoys,
      warJustifications: w.warJustifications,
      worldSeed: w.worldSeed,
      campaignDifficulty: 'NORMAL',
    });

    w.tick = out.nextTick;
    w.hour = out.nextHour;
    w.nations = out.nations;
    w.territories = out.territories;
    w.relations = out.relations;
    w.wars = out.wars;
    w.battles = out.battles;
    w.movements = out.movements;
    w.seaArmies = out.seaArmies;
    w.navalFleets = out.navalFleets;
    w.navalBattles = out.navalBattles;
    w.newsEvents = out.newsEvents;
    if (out.diplomaticEnvoys) w.diplomaticEnvoys = out.diplomaticEnvoys;
    if (out.warJustifications) w.warJustifications = out.warJustifications;

    const prevJustIds = new Set((prevJustifications ?? []).map((j) => j.id));
    const anyHumanTargetedByNewJustification = (w.warJustifications ?? []).some(
      (j) =>
        j.status === 'PREPARING' &&
        humanNationIds.includes(j.targetNationId) &&
        !humanNationIds.includes(j.attackerId) &&
        !prevJustIds.has(j.id)
    );

    const anyHumanOverflow = humanNationIds.some((hid) =>
      Boolean(
        detectPlayerSupplyOverflowTransition({
          prevTerritories,
          nextTerritories: w.territories,
          playerNationId: hid,
          nations: w.nations,
          tick: w.tick,
          gameMode: room.gameMode,
        })
      )
    );
    if (anyHumanOverflow || anyHumanTargetedByNewJustification) {
      w.speed = 0;
    }

    // Clean up expired partner offers (> 90 seconds)
    const now = Date.now();
    for (const [offerId, offer] of room.pendingPartnerOffers.entries()) {
      if (now - offer.createdAt > 90_000) {
        room.pendingPartnerOffers.delete(offerId);
      }
    }

    const delta: SyncedWorldDelta = {
      tick: w.tick,
      hour: w.hour,
      speed: w.speed,
      pausedReason: w.pausedReason,
      nations: diffRecord(prevNations, w.nations),
      territories: diffRecord(prevTerritories, w.territories),
      relations: diffRecord(prevRelations, w.relations),
      wars: w.wars !== prevWars ? w.wars : undefined,
      battles: w.battles !== prevBattles ? w.battles : undefined,
      movements: w.movements !== prevMovements ? w.movements : undefined,
      seaArmies: w.seaArmies !== prevSeaArmies ? w.seaArmies : undefined,
      navalFleets: w.navalFleets !== prevNavalFleets ? w.navalFleets : undefined,
      navalBattles:
        w.navalBattles !== prevNavalBattles ? w.navalBattles : undefined,
      newsEvents: w.newsEvents !== prevNews ? w.newsEvents : undefined,
      diplomaticEnvoys:
        w.diplomaticEnvoys !== prevEnvoys ? w.diplomaticEnvoys : undefined,
      warJustifications:
        w.warJustifications !== prevJustifications
          ? w.warJustifications
          : undefined,
    };

    this.broadcastDelta(room, delta);
  }

  private scheduleRoomClock(room: RoomRecord): void {
    this.stopRoomClock(room);
    if (!this.autoTickEnabled || room.phase !== 'PLAYING' || !room.world) return;
    if (room.world.speed === 0) return;

    const { intervalMs } = getClockSpeedProfile(room.world.speed);
    if (intervalMs <= 0) return;

    const safeIntervalMs = Math.max(120, intervalMs);
    room.tickTimer = setTimeout(() => {
      room.tickTimer = null;
      if (!this.rooms.has(room.roomCode)) return;
      this.runAuthoritativeTick(room);
      this.scheduleRoomClock(room);
    }, safeIntervalMs);
  }

  private stopRoomClock(room: RoomRecord): void {
    if (room.tickTimer) {
      clearTimeout(room.tickTimer);
      room.tickTimer = null;
    }
  }

  private closeRoom(room: RoomRecord, reason: string): void {
    this.stopRoomClock(room);
    this.broadcastToRoom(room, { type: 'room:closed', reason });
    if (room.host.connection) {
      this.connectionToRoom.delete(room.host.connection.id);
    }
    if (room.guest?.connection) {
      this.connectionToRoom.delete(room.guest.connection.id);
    }
    this.rooms.delete(room.roomCode);
  }

  private pruneStaleRooms(): void {
    this.pruneExpiredPreparedSaves();
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const hostConnected = Boolean(room.host.connection);
      const guestConnected = Boolean(room.guest?.connection);
      if (!hostConnected && !guestConnected) {
        const lastDc = Math.max(
          room.host.disconnectedAt ?? room.lastActivityAt,
          room.guest?.disconnectedAt ?? 0
        );
        if (now - lastDc > DISCONNECT_HOLD_TTL_MS) {
          this.closeRoom(room, 'Oda zaman aşımına uğradı.');
          continue;
        }
      }
      if (room.phase === 'LOBBY' && now - room.lastActivityAt > LOBBY_IDLE_TTL_MS) {
        this.closeRoom(room, 'Lobi uzun süre hareketsiz kaldığı için kapatıldı.');
        continue;
      }
      if (room.phase === 'PLAYING' && now - room.lastActivityAt > PLAYING_IDLE_TTL_MS) {
        this.closeRoom(room, 'Oyun odası uzun süre hareketsiz kaldığı için kapatıldı.');
      }
    }
  }

  private toSeatInfo(seat: SeatRecord): MultiplayerSeatInfo {
    return {
      seat: seat.seat,
      playerName: seat.playerName,
      nationId: seat.nationId,
      ready: seat.ready,
      connected: Boolean(seat.connection),
      disconnectedAt: seat.disconnectedAt,
    };
  }

  private toRoomSummary(room: RoomRecord): MultiplayerRoomSummary {
    return {
      roomCode: room.roomCode,
      phase: room.phase,
      gameMode: room.gameMode,
      coopAlliedStart: room.coopAlliedStart,
      hostOnlySpeedControl: room.hostOnlySpeedControl,
      resumedFromSave: Boolean(room.preparedSave),
      speed: room.world?.speed ?? 0,
      pausedReason: room.world?.pausedReason ?? null,
      tick: room.world?.tick ?? 0,
      hour: room.world?.hour ?? 8,
      host: this.toSeatInfo(room.host),
      guest: room.guest ? this.toSeatInfo(room.guest) : null,
      createdAt: room.createdAt,
    };
  }

  private toWorldSnapshot(room: RoomRecord): SyncedWorldSnapshot {
    const w = room.world!;
    return {
      tick: w.tick,
      hour: w.hour,
      speed: w.speed,
      pausedReason: w.pausedReason,
      gameMode: room.gameMode,
      worldSeed: w.worldSeed,
      nations: w.nations,
      territories: w.territories,
      relations: w.relations,
      wars: w.wars,
      battles: w.battles,
      movements: w.movements,
      seaArmies: w.seaArmies,
      navalFleets: w.navalFleets,
      navalBattles: w.navalBattles,
      newsEvents: w.newsEvents,
      diplomaticEnvoys: w.diplomaticEnvoys,
      warJustifications: w.warJustifications,
    };
  }

  private broadcastToRoom(room: RoomRecord, msg: ServerToClientMessage): void {
    room.host.connection?.send(msg);
    room.guest?.connection?.send(msg);
  }

  private broadcastRoomState(room: RoomRecord): void {
    this.broadcastToRoom(room, {
      type: 'room:state',
      room: this.toRoomSummary(room),
    });
  }

  private broadcastDelta(room: RoomRecord, delta: SyncedWorldDelta): void {
    this.broadcastToRoom(room, { type: 'game:delta', delta });
  }
}

export function isHumanWarPair(
  wars: ActiveWar[],
  nationA: string,
  nationB: string
): boolean {
  return Boolean(isAtWar(wars, nationA, nationB));
}
