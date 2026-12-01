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

interface RoomRecord {
  roomCode: string;
  phase: MultiplayerRoomPhase;
  gameMode: GameModeId;
  coopAlliedStart: boolean;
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
    this.connectionToRoom.clear();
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

    const gameMode: GameModeId = isValidGameMode(msg.gameMode)
      ? msg.gameMode
      : 'EMPIRES_1440';
    const playerName = sanitizePlayerName(msg.playerName, 'Ev Sahibi');
    const nationId = this.resolveValidNation(gameMode, msg.nationId);
    const roomCode = this.generateUniqueRoomCode();
    const now = Date.now();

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
      coopAlliedStart: msg.coopAlliedStart !== false,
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
    const nationId = this.resolveValidNation(
      room.gameMode,
      msg.nationId,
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
        w.relations = {
          ...w.relations,
          [key]: {
            ...curRel,
            score: Math.min(100, curRel.score + 25),
            isAllied: true,
            allianceType: 'DEFENSIVE',
            allianceExpiresAtTick: w.tick + 1825,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick: w.tick + 1825,
          },
        };
        summary = `${fromNation.name} ile ${toNation.name} arasında İttifak kuruldu!`;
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

    // Clock actions (either player can pause/resume/adjust speed while both connected)
    if (action.type === 'SET_SPEED') {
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

    // Intercept Partner-to-Partner diplomatic proposals so the human partner gets a live Accept/Decline dialog!
    if (
      action.type === 'DIPLOMATIC_ACTION' &&
      partner &&
      action.targetNationId === partner.nationId
    ) {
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
      const mappedOfferType = offerMap[action.action];
      if (mappedOfferType) {
        const senderNation = w.nations[playerNationId];
        const offer: PartnerDiplomacyOffer = {
          id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
          fromSeat: seat.seat,
          fromNationId: playerNationId,
          fromNationName: senderNation?.name || seat.playerName,
          toNationId: partner.nationId,
          type: mappedOfferType,
          goldAmount: mappedOfferType === 'GIFT' ? 400 : undefined,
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
