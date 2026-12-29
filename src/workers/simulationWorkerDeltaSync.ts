import type { GameTickInput, GameTickOutput } from '../engine/tickEngine';
import type { DiplomaticRelation, Nation, Territory } from '../types/game';

export type RecordDelta<T> =
  | { mode: 'SAME' }
  | { mode: 'FULL'; value: Record<string, T> }
  | { mode: 'PATCH'; patches: Record<string, T>; removedKeys?: string[] };

export type RefOrSame<T> = { same: true } | { same: false; value: T };

export interface WorkerTickInputEnvelope {
  tick: number;
  hour?: number;
  hoursStep?: number;
  speed: GameTickInput['speed'];
  gameMode: GameTickInput['gameMode'];
  playerNationId: string;
  spectatorMode?: boolean;
  humanNationIds?: string[];
  worldSeed?: number;
  campaignDifficulty?: GameTickInput['campaignDifficulty'];
  aiCommanderEnabled?: boolean;
  aiCommanderStance?: GameTickInput['aiCommanderStance'];
  aiCommanderScope?: GameTickInput['aiCommanderScope'];

  nations: RecordDelta<Nation>;
  territories: RecordDelta<Territory>;
  relations: RecordDelta<DiplomaticRelation>;
  wars: RefOrSame<GameTickInput['wars']>;
  battles: RefOrSame<GameTickInput['battles']>;
  movements: RefOrSame<GameTickInput['movements']>;
  seaArmies: RefOrSame<GameTickInput['seaArmies']>;
  navalFleets: RefOrSame<GameTickInput['navalFleets']>;
  navalBattles: RefOrSame<GameTickInput['navalBattles']>;
  newsEvents: RefOrSame<GameTickInput['newsEvents']>;
  settings: RefOrSame<GameTickInput['settings']>;
  activeIncomingOffer: RefOrSame<GameTickInput['activeIncomingOffer']>;
  activeIncomingOffers: RefOrSame<GameTickInput['activeIncomingOffers']>;
  activeEnemyPeaceDictate: RefOrSame<GameTickInput['activeEnemyPeaceDictate']>;
  diplomaticEnvoys: RefOrSame<GameTickInput['diplomaticEnvoys']>;
  warJustifications: RefOrSame<GameTickInput['warJustifications']>;
  previousAnnualNewspaper: RefOrSame<GameTickInput['previousAnnualNewspaper']>;
}

export interface WorkerTickOutputEnvelope {
  nextTick: number;
  nextHour: number;
  dayWrapped: boolean;

  nations: RecordDelta<Nation>;
  territories: RecordDelta<Territory>;
  relations: RecordDelta<DiplomaticRelation>;
  wars: RefOrSame<GameTickOutput['wars']>;
  battles: RefOrSame<GameTickOutput['battles']>;
  movements: RefOrSame<GameTickOutput['movements']>;
  seaArmies: RefOrSame<GameTickOutput['seaArmies']>;
  navalFleets: RefOrSame<GameTickOutput['navalFleets']>;
  navalBattles: RefOrSame<GameTickOutput['navalBattles']>;
  newsEvents: RefOrSame<GameTickOutput['newsEvents']>;

  navalBlockadeDisasterAlert?: GameTickOutput['navalBlockadeDisasterAlert'];
  blockadeDamageNotice?: GameTickOutput['blockadeDamageNotice'];
  supplyOverflowAlert?: GameTickOutput['supplyOverflowAlert'];
  enemyWarJustificationAlert?: GameTickOutput['enemyWarJustificationAlert'];
  triggeredTacticalBattle: GameTickOutput['triggeredTacticalBattle'];
  triggeredCrisis: GameTickOutput['triggeredCrisis'];
  triggeredSuccession: GameTickOutput['triggeredSuccession'];
  triggeredAnnualNewspaper?: GameTickOutput['triggeredAnnualNewspaper'];
  triggeredEnemyPeaceDictate?: GameTickOutput['triggeredEnemyPeaceDictate'];
  incomingDiplomaticOffer?: GameTickOutput['incomingDiplomaticOffer'];
  incomingDiplomaticOffers?: GameTickOutput['incomingDiplomaticOffers'];
  pendingMilitaryAidOffers?: GameTickOutput['pendingMilitaryAidOffers'];
  clearIncomingOffer?: boolean;
  postPeaceAssimilationPrompt?: GameTickOutput['postPeaceAssimilationPrompt'];
  diplomaticEnvoys?: GameTickOutput['diplomaticEnvoys'];
  warJustifications?: GameTickOutput['warJustifications'];
  warAnnouncements?: GameTickOutput['warAnnouncements'];
  shouldPause: boolean;
  toasts: string[];
  sounds: GameTickOutput['sounds'];
}

export interface WorkerSyncSnapshot {
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: GameTickInput['wars'];
  battles?: GameTickInput['battles'];
  movements?: GameTickInput['movements'];
  seaArmies?: GameTickInput['seaArmies'];
  navalFleets?: GameTickInput['navalFleets'];
  navalBattles?: GameTickInput['navalBattles'];
  newsEvents?: GameTickInput['newsEvents'];
  settings?: GameTickInput['settings'];
  activeIncomingOffer?: GameTickInput['activeIncomingOffer'];
  activeIncomingOffers?: GameTickInput['activeIncomingOffers'];
  activeEnemyPeaceDictate?: GameTickInput['activeEnemyPeaceDictate'];
  diplomaticEnvoys?: GameTickInput['diplomaticEnvoys'];
  warJustifications?: GameTickInput['warJustifications'];
  previousAnnualNewspaper?: GameTickInput['previousAnnualNewspaper'];
}

const PATCH_RATIO_THRESHOLD = 0.45;

export function encodeRecordDelta<T>(
  prev: Record<string, T> | undefined,
  next: Record<string, T>
): RecordDelta<T> {
  if (prev === next) {
    return { mode: 'SAME' };
  }
  if (!prev) {
    return { mode: 'FULL', value: next };
  }

  let prevCount = 0;
  for (const _k in prev) prevCount += 1;
  if (prevCount === 0) {
    return { mode: 'FULL', value: next };
  }

  const maxPatchCount = Math.max(24, Math.floor(prevCount * PATCH_RATIO_THRESHOLD));
  const patches: Record<string, T> = {};
  let patchCount = 0;
  let nextCount = 0;

  for (const k in next) {
    nextCount += 1;
    const val = next[k];
    if (prev[k] !== val) {
      patches[k] = val;
      patchCount += 1;
      if (patchCount > maxPatchCount) {
        return { mode: 'FULL', value: next };
      }
    }
  }

  let removedKeys: string[] | undefined;
  // Only scan prev for deletions if key counts differ or patches alone don't explain prevCount
  if (nextCount - patchCount !== prevCount || nextCount < prevCount) {
    for (const k in prev) {
      if (!(k in next)) {
        (removedKeys ??= []).push(k);
        if (removedKeys.length + patchCount > maxPatchCount) {
          return { mode: 'FULL', value: next };
        }
      }
    }
  } else {
    // Also verify when counts are equal but a key might have been renamed/replaced cleanly
    for (const k in patches) {
      if (!(k in prev)) {
        for (const pk in prev) {
          if (!(pk in next)) {
            (removedKeys ??= []).push(pk);
          }
        }
        break;
      }
    }
  }

  if (patchCount === 0 && (!removedKeys || removedKeys.length === 0)) {
    return { mode: 'SAME' };
  }

  return removedKeys && removedKeys.length > 0
    ? { mode: 'PATCH', patches, removedKeys }
    : { mode: 'PATCH', patches };
}

export function applyRecordDelta<T>(
  base: Record<string, T> | undefined,
  delta: RecordDelta<T>,
  options?: { cloneShallowOnFull?: boolean }
): Record<string, T> {
  if (delta.mode === 'SAME') {
    if (!base) {
      throw new Error('Worker delta sync expected cached record for SAME mode');
    }
    return base;
  }
  if (delta.mode === 'FULL') {
    return options?.cloneShallowOnFull ? { ...delta.value } : delta.value;
  }
  if (!base) {
    throw new Error('Worker delta sync expected cached record for PATCH mode');
  }
  const merged: Record<string, T> = { ...base, ...delta.patches };
  if (delta.removedKeys) {
    for (let i = 0; i < delta.removedKeys.length; i++) {
      delete merged[delta.removedKeys[i]];
    }
  }
  return merged;
}

function encodeRef<T>(hasPrev: boolean, prevVal: T | undefined, nextVal: T): RefOrSame<T> {
  if (hasPrev && prevVal === nextVal) {
    return { same: true };
  }
  return { same: false, value: nextVal };
}

function decodeRef<T>(prevVal: T, box: RefOrSame<T>): T {
  return box.same ? prevVal : box.value;
}

export function encodeWorkerTickInput(
  input: GameTickInput,
  snapshot: WorkerSyncSnapshot
): { envelope: WorkerTickInputEnvelope; nextSnapshot: WorkerSyncSnapshot } {
  const hasSnapshot = snapshot.territories !== undefined && snapshot.nations !== undefined;

  const envelope: WorkerTickInputEnvelope = {
    tick: input.tick,
    hour: input.hour,
    hoursStep: input.hoursStep,
    speed: input.speed,
    gameMode: input.gameMode,
    playerNationId: input.playerNationId,
    spectatorMode: input.spectatorMode,
    humanNationIds: input.humanNationIds,
    worldSeed: input.worldSeed,
    campaignDifficulty: input.campaignDifficulty,
    aiCommanderEnabled: input.aiCommanderEnabled,
    aiCommanderStance: input.aiCommanderStance,
    aiCommanderScope: input.aiCommanderScope,

    nations: encodeRecordDelta(snapshot.nations, input.nations),
    territories: encodeRecordDelta(snapshot.territories, input.territories),
    relations: encodeRecordDelta(snapshot.relations, input.relations),
    wars: encodeRef(hasSnapshot, snapshot.wars, input.wars),
    battles: encodeRef(hasSnapshot, snapshot.battles, input.battles),
    movements: encodeRef(hasSnapshot, snapshot.movements, input.movements),
    seaArmies: encodeRef(hasSnapshot, snapshot.seaArmies, input.seaArmies),
    navalFleets: encodeRef(hasSnapshot, snapshot.navalFleets, input.navalFleets),
    navalBattles: encodeRef(hasSnapshot, snapshot.navalBattles, input.navalBattles),
    newsEvents: encodeRef(hasSnapshot, snapshot.newsEvents, input.newsEvents),
    settings: encodeRef(hasSnapshot, snapshot.settings, input.settings),
    activeIncomingOffer: encodeRef(
      hasSnapshot,
      snapshot.activeIncomingOffer,
      input.activeIncomingOffer
    ),
    activeIncomingOffers: encodeRef(
      hasSnapshot,
      snapshot.activeIncomingOffers,
      input.activeIncomingOffers
    ),
    activeEnemyPeaceDictate: encodeRef(
      hasSnapshot,
      snapshot.activeEnemyPeaceDictate,
      input.activeEnemyPeaceDictate
    ),
    diplomaticEnvoys: encodeRef(
      hasSnapshot,
      snapshot.diplomaticEnvoys,
      input.diplomaticEnvoys
    ),
    warJustifications: encodeRef(
      hasSnapshot,
      snapshot.warJustifications,
      input.warJustifications
    ),
    previousAnnualNewspaper: encodeRef(
      hasSnapshot,
      snapshot.previousAnnualNewspaper,
      input.previousAnnualNewspaper
    ),
  };

  const nextSnapshot: WorkerSyncSnapshot = {
    nations: input.nations,
    territories: input.territories,
    relations: input.relations,
    wars: input.wars,
    battles: input.battles,
    movements: input.movements,
    seaArmies: input.seaArmies,
    navalFleets: input.navalFleets,
    navalBattles: input.navalBattles,
    newsEvents: input.newsEvents,
    settings: input.settings,
    activeIncomingOffer: input.activeIncomingOffer,
    activeIncomingOffers: input.activeIncomingOffers,
    activeEnemyPeaceDictate: input.activeEnemyPeaceDictate,
    diplomaticEnvoys: input.diplomaticEnvoys,
    warJustifications: input.warJustifications,
    previousAnnualNewspaper: input.previousAnnualNewspaper,
  };

  return { envelope, nextSnapshot };
}

export function decodeWorkerTickInput(
  envelope: WorkerTickInputEnvelope,
  snapshot: WorkerSyncSnapshot
): GameTickInput {
  return {
    tick: envelope.tick,
    hour: envelope.hour,
    hoursStep: envelope.hoursStep,
    speed: envelope.speed,
    gameMode: envelope.gameMode,
    playerNationId: envelope.playerNationId,
    spectatorMode: envelope.spectatorMode,
    humanNationIds: envelope.humanNationIds,
    worldSeed: envelope.worldSeed,
    campaignDifficulty: envelope.campaignDifficulty,
    aiCommanderEnabled: envelope.aiCommanderEnabled,
    aiCommanderStance: envelope.aiCommanderStance,
    aiCommanderScope: envelope.aiCommanderScope,

    nations: applyRecordDelta(snapshot.nations, envelope.nations),
    territories: applyRecordDelta(snapshot.territories, envelope.territories),
    relations: applyRecordDelta(snapshot.relations, envelope.relations),
    wars: decodeRef(snapshot.wars!, envelope.wars),
    battles: decodeRef(snapshot.battles!, envelope.battles),
    movements: decodeRef(snapshot.movements!, envelope.movements),
    seaArmies: decodeRef(snapshot.seaArmies, envelope.seaArmies),
    navalFleets: decodeRef(snapshot.navalFleets, envelope.navalFleets),
    navalBattles: decodeRef(snapshot.navalBattles, envelope.navalBattles),
    newsEvents: decodeRef(snapshot.newsEvents!, envelope.newsEvents),
    settings: decodeRef(snapshot.settings!, envelope.settings),
    activeIncomingOffer: decodeRef(
      snapshot.activeIncomingOffer,
      envelope.activeIncomingOffer
    ),
    activeIncomingOffers: decodeRef(
      snapshot.activeIncomingOffers,
      envelope.activeIncomingOffers
    ),
    activeEnemyPeaceDictate: decodeRef(
      snapshot.activeEnemyPeaceDictate,
      envelope.activeEnemyPeaceDictate
    ),
    diplomaticEnvoys: decodeRef(
      snapshot.diplomaticEnvoys,
      envelope.diplomaticEnvoys
    ),
    warJustifications: decodeRef(
      snapshot.warJustifications,
      envelope.warJustifications
    ),
    previousAnnualNewspaper: decodeRef(
      snapshot.previousAnnualNewspaper,
      envelope.previousAnnualNewspaper
    ),
  };
}

export function encodeWorkerTickOutput(
  input: GameTickInput,
  output: GameTickOutput
): WorkerTickOutputEnvelope {
  return {
    nextTick: output.nextTick,
    nextHour: output.nextHour,
    dayWrapped: output.dayWrapped,

    nations: encodeRecordDelta(input.nations, output.nations),
    territories: encodeRecordDelta(input.territories, output.territories),
    relations: encodeRecordDelta(input.relations, output.relations),
    wars: encodeRef(true, input.wars, output.wars),
    battles: encodeRef(true, input.battles, output.battles),
    movements: encodeRef(true, input.movements, output.movements),
    seaArmies: encodeRef(true, input.seaArmies ?? [], output.seaArmies),
    navalFleets: encodeRef(true, input.navalFleets ?? [], output.navalFleets),
    navalBattles: encodeRef(true, input.navalBattles ?? [], output.navalBattles),
    newsEvents: encodeRef(true, input.newsEvents, output.newsEvents),

    navalBlockadeDisasterAlert: output.navalBlockadeDisasterAlert,
    blockadeDamageNotice: output.blockadeDamageNotice,
    supplyOverflowAlert: output.supplyOverflowAlert,
    enemyWarJustificationAlert: output.enemyWarJustificationAlert,
    triggeredTacticalBattle: output.triggeredTacticalBattle,
    triggeredCrisis: output.triggeredCrisis,
    triggeredSuccession: output.triggeredSuccession,
    triggeredAnnualNewspaper: output.triggeredAnnualNewspaper,
    triggeredEnemyPeaceDictate: output.triggeredEnemyPeaceDictate,
    incomingDiplomaticOffer: output.incomingDiplomaticOffer,
    incomingDiplomaticOffers: output.incomingDiplomaticOffers,
    pendingMilitaryAidOffers: output.pendingMilitaryAidOffers,
    clearIncomingOffer: output.clearIncomingOffer,
    postPeaceAssimilationPrompt: output.postPeaceAssimilationPrompt,
    diplomaticEnvoys: output.diplomaticEnvoys,
    warJustifications: output.warJustifications,
    warAnnouncements: output.warAnnouncements,
    shouldPause: output.shouldPause,
    toasts: output.toasts,
    sounds: output.sounds,
  };
}

export function decodeWorkerTickOutput(
  baseInput: GameTickInput,
  envelope: WorkerTickOutputEnvelope
): GameTickOutput {
  return {
    nextTick: envelope.nextTick,
    nextHour: envelope.nextHour,
    dayWrapped: envelope.dayWrapped,

    nations: applyRecordDelta(baseInput.nations, envelope.nations),
    territories: applyRecordDelta(baseInput.territories, envelope.territories),
    relations: applyRecordDelta(baseInput.relations, envelope.relations),
    wars: decodeRef(baseInput.wars, envelope.wars),
    battles: decodeRef(baseInput.battles, envelope.battles),
    movements: decodeRef(baseInput.movements, envelope.movements),
    seaArmies: decodeRef(baseInput.seaArmies ?? [], envelope.seaArmies),
    navalFleets: decodeRef(baseInput.navalFleets ?? [], envelope.navalFleets),
    navalBattles: decodeRef(baseInput.navalBattles ?? [], envelope.navalBattles),
    newsEvents: decodeRef(baseInput.newsEvents, envelope.newsEvents),

    navalBlockadeDisasterAlert: envelope.navalBlockadeDisasterAlert,
    blockadeDamageNotice: envelope.blockadeDamageNotice,
    supplyOverflowAlert: envelope.supplyOverflowAlert,
    enemyWarJustificationAlert: envelope.enemyWarJustificationAlert,
    triggeredTacticalBattle: envelope.triggeredTacticalBattle,
    triggeredCrisis: envelope.triggeredCrisis,
    triggeredSuccession: envelope.triggeredSuccession,
    triggeredAnnualNewspaper: envelope.triggeredAnnualNewspaper,
    triggeredEnemyPeaceDictate: envelope.triggeredEnemyPeaceDictate,
    incomingDiplomaticOffer: envelope.incomingDiplomaticOffer,
    incomingDiplomaticOffers: envelope.incomingDiplomaticOffers,
    pendingMilitaryAidOffers: envelope.pendingMilitaryAidOffers,
    clearIncomingOffer: envelope.clearIncomingOffer,
    postPeaceAssimilationPrompt: envelope.postPeaceAssimilationPrompt,
    diplomaticEnvoys: envelope.diplomaticEnvoys,
    warJustifications: envelope.warJustifications,
    warAnnouncements: envelope.warAnnouncements,
    shouldPause: envelope.shouldPause,
    toasts: envelope.toasts,
    sounds: envelope.sounds,
  };
}

export function buildWorkerSnapshotFromTickOutput(
  input: GameTickInput,
  output: GameTickOutput
): WorkerSyncSnapshot {
  return {
    nations: output.nations,
    territories: output.territories,
    relations: output.relations,
    wars: output.wars,
    battles: output.battles,
    movements: output.movements,
    seaArmies: output.seaArmies,
    navalFleets: output.navalFleets,
    navalBattles: output.navalBattles,
    newsEvents: output.newsEvents,
    settings: input.settings,
    activeIncomingOffer: input.activeIncomingOffer,
    activeIncomingOffers:
      output.incomingDiplomaticOffers ?? input.activeIncomingOffers,
    activeEnemyPeaceDictate: input.activeEnemyPeaceDictate,
    diplomaticEnvoys: output.diplomaticEnvoys ?? input.diplomaticEnvoys,
    warJustifications: output.warJustifications ?? input.warJustifications,
    previousAnnualNewspaper: input.previousAnnualNewspaper,
  };
}
