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
} from '../../types/game';
import {
  MultiplayerChatMessage,
  MultiplayerPauseReason,
  MultiplayerRoomPhase,
  MultiplayerRoomSummary,
  MultiplayerSeat,
  MultiplayerSeatInfo,
  PartnerDiplomacyOffer,
  ServerToClientMessage,
  SyncedWorldSnapshot,
} from '../../multiplayer/protocol';
import { initializeWorld2026 } from '../../engine/worldBuilder';

export interface ClientConnection {
  readonly id: string;
  send(msg: ServerToClientMessage): void;
}

export interface SeatRecord {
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

export interface RoomWorldState {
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

export interface PreparedSaveWorld {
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

export interface PreparedSaveSummary {
  label: string;
  gameMode: GameModeId;
  tick: number;
  hostNationId: string;
  guestNationId: string;
  coopAlliedStart: boolean;
  hostOnlySpeedControl: boolean;
}

export interface PreparedSaveEntry {
  saveId: string;
  expiresAt: number;
  data: PreparedSaveWorld;
}

export interface RoomRecord {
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

export const MAX_ROOMS = 20;
export const MAX_PREPARED_SAVES = 20;
export const PREPARED_SAVE_TTL_MS = 10 * 60 * 1000;
export const LOBBY_IDLE_TTL_MS = 30 * 60 * 1000;
export const DISCONNECT_HOLD_TTL_MS = 10 * 60 * 1000;
export const PLAYING_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
export const MAX_CHAT_HISTORY = 50;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_NATIONS_BY_MODE: Record<GameModeId, [string, string]> = {
  EMPIRES_1440: ['792', '250'], // Osmanlı / Fransa
  EMPIRES_1512: ['792', '031'], // Osmanlı / Safevi
  EMPIRES_1683: ['792', '040'], // Osmanlı / Habsburg Avusturya
  VICTORIA_1836: ['792', '826'], // Osmanlı / Britanya
  SICK_MAN_1876: ['792', '643'], // Osmanlı / Rus İmparatorluğu
  GREAT_WAR_1914: ['792', '276'], // Osmanlı / Alman İmparatorluğu
  WW2_1934: ['792', '826'], // Türkiye / Birleşik Krallık
  WW2_1939: ['792', '276'], // Türkiye / III. Reich
  COLD_WAR_1950: ['840', '643'], // ABD / SSCB
  POST_SOVIET_1991: ['792', '643'], // Türkiye / Rusya
  STANDARD_2026: ['792', '276'], // Türkiye / Almanya
};

const VALID_NATION_IDS_CACHE = new Map<GameModeId, Set<string>>();

export function getValidNationIdsForMode(gameMode: GameModeId): Set<string> {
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

export function resolveValidNationForMode(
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

export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function constantTimeTokenMatch(expected: string, provided: string): boolean {
  if (typeof provided !== 'string' || expected.length !== provided.length) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function checkRateLimit(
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

export function diffRecord<T>(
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

export function clampSpeedForOnline(speed: SpeedLevel): SpeedLevel {
  if (!Number.isFinite(speed) || speed <= 0) return 0;
  if (speed >= 4) return 4;
  return Math.round(speed) as SpeedLevel;
}

export function toSeatInfo(seat: SeatRecord): MultiplayerSeatInfo {
  return {
    seat: seat.seat,
    playerName: seat.playerName,
    nationId: seat.nationId,
    ready: seat.ready,
    connected: Boolean(seat.connection),
    disconnectedAt: seat.disconnectedAt,
  };
}

export function toRoomSummary(room: RoomRecord): MultiplayerRoomSummary {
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
    host: toSeatInfo(room.host),
    guest: room.guest ? toSeatInfo(room.guest) : null,
    createdAt: room.createdAt,
  };
}

export function toWorldSnapshot(room: RoomRecord): SyncedWorldSnapshot {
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
