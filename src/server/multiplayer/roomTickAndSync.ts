import crypto from 'node:crypto';
import { DiplomaticRelation, WorldNewsEvent } from '../../types/game';
import { SyncedWorldDelta } from '../../multiplayer/protocol';
import { initializeWorld2026 } from '../../engine/worldBuilder';
import { generateStartingNavalFleets } from '../../engine/navalFleetEngine';
import { ensureAllNationsHaveRulers } from '../../engine/dynastyAndSuccessionEngine';
import { computeGameTick } from '../../engine/tickEngine';
import { detectPlayerSupplyOverflowTransition } from '../../engine/supplyOverflowAlert';
import {
  DEFAULT_GAME_SETTINGS,
  getClockSpeedProfile,
} from '../../engine/gameSettings';
import {
  formatGameDate,
  getOrCreateRelation,
  relationKey,
} from '../../engine/simulationEngine';
import { RoomRecord, RoomWorldState, diffRecord } from './roomTypes';

/**
 * Builds the authoritative starting world state for a multiplayer match, either
 * resuming from a validated PreparedSaveWorld or initializing a fresh world.
 */
export function createRoomWorldForStart(room: RoomRecord): RoomWorldState {
  const guest = room.guest!;
  if (room.preparedSave) {
    const saved = room.preparedSave;
    const hostNationName = saved.nations[room.host.nationId]?.name || 'Ev Sahibi';
    const guestNationName = saved.nations[guest.nationId]?.name || 'Misafir';
    const resumeNews: WorldNewsEvent = {
      id: `mp_resume_${Date.now()}`,
      tick: saved.tick,
      dateStr: formatGameDate(saved.tick, room.gameMode),
      title: `Kayıtlı Online Sefer Devam Ediyor: ${hostNationName} & ${guestNationName}`,
      description: `${room.host.playerName} (${hostNationName}) ile ${guest.playerName} (${guestNationName}) kayıtlı seferi kaldığı günden devraldı.`,
      type: 'REFORM',
    };
    return {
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
  const guestNationName = nationsWithRulers[guest.nationId]?.name || 'Misafir';

  const newsEvents: WorldNewsEvent[] = [
    {
      id: `mp_start_${Date.now()}`,
      tick: 0,
      dateStr: formatGameDate(0, room.gameMode),
      title: room.coopAlliedStart
        ? `Tarihi İttifak Kuruldu: ${hostNationName} & ${guestNationName}`
        : `2 Kişilik Online Sefer Başladı: ${hostNationName} & ${guestNationName}`,
      description: room.coopAlliedStart
        ? `${room.host.playerName} (${hostNationName}) ile ${guest.playerName} (${guestNationName}) omuz omuza stratejik ittifakla dünyaya açıldı!`
        : `${room.host.playerName} (${hostNationName}) ve ${guest.playerName} (${guestNationName}) ortak canlı dünyada liderliği devraldı.`,
      type: 'REFORM',
    },
  ];

  if (room.coopAlliedStart) {
    const k = relationKey(room.host.nationId, guest.nationId);
    const baseRel = getOrCreateRelation(
      relations,
      room.host.nationId,
      guest.nationId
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

  return {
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

/**
 * Advances a playing room's authoritative simulation by one clock tick, enforces
 * auto-pause guards (supply overflow or hostile war justification), expires stale
 * partner offers, and returns the minimal SyncedWorldDelta to broadcast.
 */
export function executeAuthoritativeRoomTick(
  room: RoomRecord
): SyncedWorldDelta | null {
  const w = room.world;
  if (!w || room.phase !== 'PLAYING' || w.speed === 0) return null;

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

  return {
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
}
