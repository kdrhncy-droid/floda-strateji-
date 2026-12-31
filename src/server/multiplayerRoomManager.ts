import crypto from 'node:crypto';
import { ActiveWar, GameModeId } from '../types/game';
import {
  ClientToServerMessage,
  MultiplayerChatMessage,
  MultiplayerMapPing,
  MultiplayerRoomSummary,
  MultiplayerSeat,
  OnlineGameAction,
  ServerToClientMessage,
  SyncedWorldDelta,
  SyncedWorldSnapshot,
  isValidGameMode,
  normalizeRoomCode,
  sanitizeChatText,
  sanitizePlayerName,
} from '../multiplayer/protocol';
import { getClockSpeedProfile } from '../engine/gameSettings';
import { isAtWar } from '../engine/simulationEngine';
import {
  ClientConnection,
  DISCONNECT_HOLD_TTL_MS,
  LOBBY_IDLE_TTL_MS,
  MAX_CHAT_HISTORY,
  MAX_PREPARED_SAVES,
  MAX_ROOMS,
  PLAYING_IDLE_TTL_MS,
  PREPARED_SAVE_TTL_MS,
  PreparedSaveEntry,
  PreparedSaveSummary,
  PreparedSaveWorld,
  ROOM_CODE_ALPHABET,
  RoomRecord,
  SeatRecord,
  checkRateLimit,
  clampSpeedForOnline,
  constantTimeTokenMatch,
  generateSessionToken,
  getValidNationIdsForMode,
  resolveValidNationForMode,
  toRoomSummary,
  toWorldSnapshot,
} from './multiplayer/roomTypes';
import { validateAndPrepareOnlineSave } from './multiplayer/preparedSaveValidator';
import {
  resolvePartnerDiplomacyOffer,
  tryInterceptPartnerDiplomacyAction,
} from './multiplayer/partnerDiplomacyHandler';
import { dispatchOnlineGameAction } from './multiplayer/roomActionDispatcher';
import {
  createRoomWorldForStart,
  executeAuthoritativeRoomTick,
} from './multiplayer/roomTickAndSync';

export type { ClientConnection } from './multiplayer/roomTypes';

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
    | { ok: true; saveId: string; summary: PreparedSaveSummary }
    | { ok: false; error: string } {
    this.pruneExpiredPreparedSaves();
    const result = validateAndPrepareOnlineSave(rawBody);
    if (!result.ok) {
      return result;
    }

    if (this.preparedSaves.size >= MAX_PREPARED_SAVES) {
      const oldestKey = this.preparedSaves.keys().next().value;
      if (oldestKey) this.preparedSaves.delete(oldestKey);
    }

    this.preparedSaves.set(result.saveId, {
      saveId: result.saveId,
      expiresAt: Date.now() + PREPARED_SAVE_TTL_MS,
      data: result.data,
    });

    return {
      ok: true,
      saveId: result.saveId,
      summary: result.summary,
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
    return room ? toRoomSummary(room) : null;
  }

  public getRoomWorldSnapshot(roomCode: string): SyncedWorldSnapshot | null {
    const room = this.rooms.get(roomCode);
    return room?.world ? toWorldSnapshot(room) : null;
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
    const nationId = resolveValidNationForMode(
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
      room: toRoomSummary(room),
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
    const requestedNation = msg.nationId || room.preparedSave?.guestNationId;
    const nationId = resolveValidNationForMode(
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
      room: toRoomSummary(room),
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
      room: toRoomSummary(room),
      chatHistory: room.chatHistory,
    });

    if (room.phase === 'PLAYING' && room.world) {
      const bothConnected = Boolean(room.host.connection && room.guest?.connection);
      if (bothConnected && room.world.pausedReason === 'PARTNER_DISCONNECTED') {
        room.world.pausedReason = null;
        room.world.speed = room.world.previousSpeedBeforeDisconnect || 1;
        this.scheduleRoomClock(room);
      }

      const partner = matchedSeat.seat === 'HOST' ? room.guest : room.host;
      conn.send({
        type: 'game:init',
        room: toRoomSummary(room),
        yourNationId: matchedSeat.nationId,
        partnerNationId: partner?.nationId ?? '',
        snapshot: toWorldSnapshot(room),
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
          room.host.nationId = resolveValidNationForMode(room.gameMode, room.host.nationId);
          if (room.guest) {
            room.guest.nationId = resolveValidNationForMode(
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

    room.world = createRoomWorldForStart(room);
    room.phase = 'PLAYING';
    room.lastActivityAt = Date.now();

    const summary = toRoomSummary(room);
    const snapshot = toWorldSnapshot(room);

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
      room: toRoomSummary(ctx.room),
      snapshot: toWorldSnapshot(ctx.room),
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
    const { room, seat, partner } = ctx;

    const res = resolvePartnerDiplomacyOffer({ room, seat, offerId, accept });
    if (!res.handled) return;

    this.broadcastToRoom(room, {
      type: 'partner:offer_resolved',
      offerId,
      accepted: res.accepted,
      summary: res.summary,
    });

    if (res.accepted && res.delta) {
      this.broadcastDelta(room, res.delta);
    } else if (!res.accepted && partner?.connection) {
      partner.connection.send({
        type: 'action:feedback',
        toast: res.summary,
      });
    }
  }

  private handleGameAction(conn: ClientConnection, action: OnlineGameAction): void {
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      conn.send({
        type: 'error',
        code: 'INVALID_PAYLOAD',
        message: 'Geçersiz oyun komutu.',
      });
      return;
    }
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

    // Partner-to-partner live diplomacy interception
    if (
      tryInterceptPartnerDiplomacyAction({
        room,
        seat,
        partner,
        conn,
        action,
        now,
      })
    ) {
      return;
    }

    // Authoritative gameplay command dispatch
    const result = dispatchOnlineGameAction({
      room,
      playerNationId,
      action,
    });

    if (result.error) {
      conn.send({ type: 'action:feedback', error: result.error });
      return;
    }
    if (result.toast) {
      conn.send({ type: 'action:feedback', toast: result.toast });
    }
    if (result.delta) {
      this.broadcastDelta(room, result.delta);
    }
  }

  private runAuthoritativeTick(room: RoomRecord): void {
    const delta = executeAuthoritativeRoomTick(room);
    if (delta) {
      this.broadcastDelta(room, delta);
    }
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

  private broadcastToRoom(room: RoomRecord, msg: ServerToClientMessage): void {
    room.host.connection?.send(msg);
    room.guest?.connection?.send(msg);
  }

  private broadcastRoomState(room: RoomRecord): void {
    this.broadcastToRoom(room, {
      type: 'room:state',
      room: toRoomSummary(room),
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
