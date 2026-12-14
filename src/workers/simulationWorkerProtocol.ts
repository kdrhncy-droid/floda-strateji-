import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  AiCommanderDomainScope,
  AiCommanderStance,
  AnnualNewspaperEdition,
  ArmyMovement,
  BlockadeDamageNotice,
  CampaignDifficulty,
  CrisisEventDefinition,
  DiplomaticEnvoy,
  DiplomaticRelation,
  EnemyPeaceDictateOffer,
  EnemyWarJustificationAlert,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  NavalBlockadeDisasterAlert,
  NavalFleet,
  PendingMilitaryAidOffer,
  PostPeaceAssimilationPrompt,
  SeaArmy,
  SpeedLevel,
  SuccessionEvent,
  SupplyOverflowAlert,
  TacticalBattleState,
  Territory,
  WarAnnouncement,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import type { GameSettings } from '../engine/gameSettings';
import type {
  GameTickInput,
  GameTickOutput,
  TickSoundCue,
} from '../engine/tickEngine';

export interface RecordDelta<T> {
  upsert?: Record<string, T>;
  remove?: string[];
}

/**
 * Computes a minimal delta between two keyed dictionaries using referential equality.
 * Because `computeGameTick` preserves object references for unchanged nations/territories,
 * hourly ticks typically diff 1,341+ provinces in <0.1ms and emit only 0-10 changed entries.
 */
export function diffRecordByReference<T>(
  prev: Record<string, T>,
  next: Record<string, T>
): RecordDelta<T> | null {
  if (prev === next) return null;

  let upsert: Record<string, T> | undefined;
  let remove: string[] | undefined;

  for (const key in next) {
    if (!Object.prototype.hasOwnProperty.call(next, key)) continue;
    if (prev[key] !== next[key]) {
      if (!upsert) upsert = {};
      upsert[key] = next[key];
    }
  }

  for (const key in prev) {
    if (!Object.prototype.hasOwnProperty.call(prev, key)) continue;
    if (!Object.prototype.hasOwnProperty.call(next, key)) {
      if (!remove) remove = [];
      remove.push(key);
    }
  }

  if (!upsert && !remove) return null;
  return {
    ...(upsert ? { upsert } : {}),
    ...(remove ? { remove } : {}),
  };
}

/**
 * Reconstructs the next dictionary by applying a `RecordDelta` onto `base`,
 * preserving referential equality for `base` when `delta` is null and for every untouched key.
 */
export function applyRecordDelta<T>(
  base: Record<string, T>,
  delta: RecordDelta<T> | null | undefined
): Record<string, T> {
  if (!delta) return base;
  const hasUpsert = Boolean(delta.upsert && Object.keys(delta.upsert).length > 0);
  const hasRemove = Boolean(delta.remove && delta.remove.length > 0);
  if (!hasUpsert && !hasRemove) return base;

  const next: Record<string, T> = { ...base };
  if (delta.remove) {
    for (let i = 0; i < delta.remove.length; i++) {
      delete next[delta.remove[i]];
    }
  }
  if (delta.upsert) {
    for (const key in delta.upsert) {
      if (Object.prototype.hasOwnProperty.call(delta.upsert, key)) {
        next[key] = delta.upsert[key];
      }
    }
  }
  return next;
}

export interface SimulationWorkerMirrorState {
  gameMode: GameModeId;
  playerNationId: string;
  humanNationIds?: string[];
  worldSeed?: number;
  campaignDifficulty?: CampaignDifficulty;
  settings: GameSettings;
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

export interface SimulationWorkerDeltaPatch {
  playerNationId?: string;
  humanNationIds?: string[];
  campaignDifficulty?: CampaignDifficulty;
  settings?: GameSettings;
  nationsDelta?: RecordDelta<Nation> | null;
  territoriesDelta?: RecordDelta<Territory> | null;
  relationsDelta?: RecordDelta<DiplomaticRelation> | null;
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

export interface SimulationTickStepParams {
  tick: number;
  hour?: number;
  hoursStep?: number;
  speed: SpeedLevel;
  aiCommanderEnabled?: boolean;
  aiCommanderStance?: AiCommanderStance;
  aiCommanderScope?: AiCommanderDomainScope;
  activeIncomingOffer?: IncomingDiplomaticOffer | null;
  activeIncomingOffers?: IncomingDiplomaticOffer[];
  activeEnemyPeaceDictate?: EnemyPeaceDictateOffer | null;
  previousAnnualNewspaper?: AnnualNewspaperEdition | null;
}

export interface SimulationWorkerTickRequest {
  type: 'COMPUTE_TICK';
  requestId: number;
  epoch: number;
  syncMode: 'FULL' | 'DELTA';
  fullState?: SimulationWorkerMirrorState;
  deltaPatch?: SimulationWorkerDeltaPatch;
  stepParams: SimulationTickStepParams;
}

export interface SimulationWorkerResetRequest {
  type: 'RESET';
  epoch: number;
}

export type SimulationWorkerRequest =
  | SimulationWorkerTickRequest
  | SimulationWorkerResetRequest;

export interface SimulationWorkerOutputDelta {
  nextTick: number;
  nextHour: number;
  dayWrapped: boolean;
  nationsDelta: RecordDelta<Nation> | null;
  territoriesDelta: RecordDelta<Territory> | null;
  relationsDelta: RecordDelta<DiplomaticRelation> | null;
  wars?: ActiveWar[];
  battles?: ActiveBattle[];
  movements?: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  newsEvents?: WorldNewsEvent[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  warJustifications?: WarJustification[];
  navalBlockadeDisasterAlert?: NavalBlockadeDisasterAlert | null;
  blockadeDamageNotice?: BlockadeDamageNotice | null;
  supplyOverflowAlert?: SupplyOverflowAlert | null;
  enemyWarJustificationAlert?: EnemyWarJustificationAlert | null;
  triggeredTacticalBattle: TacticalBattleState | null;
  triggeredCrisis: CrisisEventDefinition | null;
  triggeredSuccession: SuccessionEvent | null;
  triggeredAnnualNewspaper?: AnnualNewspaperEdition | null;
  triggeredEnemyPeaceDictate?: EnemyPeaceDictateOffer | null;
  incomingDiplomaticOffer?: IncomingDiplomaticOffer | null;
  incomingDiplomaticOffers?: IncomingDiplomaticOffer[];
  pendingMilitaryAidOffers?: PendingMilitaryAidOffer[];
  clearIncomingOffer?: boolean;
  postPeaceAssimilationPrompt?: PostPeaceAssimilationPrompt;
  warAnnouncements?: WarAnnouncement[];
  shouldPause: boolean;
  toasts: string[];
  sounds: TickSoundCue[];
}

export type SimulationWorkerResponse =
  | {
      type: 'TICK_RESULT';
      requestId: number;
      epoch: number;
      ok: true;
      outputDelta: SimulationWorkerOutputDelta;
    }
  | {
      type: 'TICK_RESULT';
      requestId: number;
      epoch: number;
      ok: false;
      error: string;
    };

export function extractMirrorStateFromInput(
  input: GameTickInput
): SimulationWorkerMirrorState {
  return {
    gameMode: input.gameMode,
    playerNationId: input.playerNationId,
    humanNationIds: input.humanNationIds,
    worldSeed: input.worldSeed,
    campaignDifficulty: input.campaignDifficulty,
    settings: input.settings,
    nations: input.nations,
    territories: input.territories,
    relations: input.relations,
    wars: input.wars,
    battles: input.battles,
    movements: input.movements,
    seaArmies: input.seaArmies ?? [],
    navalFleets: input.navalFleets ?? [],
    navalBattles: input.navalBattles ?? [],
    newsEvents: input.newsEvents,
    diplomaticEnvoys: input.diplomaticEnvoys ?? [],
    warJustifications: input.warJustifications ?? [],
  };
}

export function buildMirrorDeltaPatch(
  prev: SimulationWorkerMirrorState,
  next: SimulationWorkerMirrorState
): SimulationWorkerDeltaPatch {
  const patch: SimulationWorkerDeltaPatch = {};
  if (prev.playerNationId !== next.playerNationId) {
    patch.playerNationId = next.playerNationId;
  }
  if (prev.humanNationIds !== next.humanNationIds) {
    patch.humanNationIds = next.humanNationIds;
  }
  if (prev.campaignDifficulty !== next.campaignDifficulty) {
    patch.campaignDifficulty = next.campaignDifficulty;
  }
  if (prev.settings !== next.settings) {
    patch.settings = next.settings;
  }
  const nationsDelta = diffRecordByReference(prev.nations, next.nations);
  if (nationsDelta) patch.nationsDelta = nationsDelta;

  const territoriesDelta = diffRecordByReference(prev.territories, next.territories);
  if (territoriesDelta) patch.territoriesDelta = territoriesDelta;

  const relationsDelta = diffRecordByReference(prev.relations, next.relations);
  if (relationsDelta) patch.relationsDelta = relationsDelta;

  if (prev.wars !== next.wars) patch.wars = next.wars;
  if (prev.battles !== next.battles) patch.battles = next.battles;
  if (prev.movements !== next.movements) patch.movements = next.movements;
  if (prev.seaArmies !== next.seaArmies) patch.seaArmies = next.seaArmies;
  if (prev.navalFleets !== next.navalFleets) patch.navalFleets = next.navalFleets;
  if (prev.navalBattles !== next.navalBattles) patch.navalBattles = next.navalBattles;
  if (prev.newsEvents !== next.newsEvents) patch.newsEvents = next.newsEvents;
  if (prev.diplomaticEnvoys !== next.diplomaticEnvoys) {
    patch.diplomaticEnvoys = next.diplomaticEnvoys;
  }
  if (prev.warJustifications !== next.warJustifications) {
    patch.warJustifications = next.warJustifications;
  }
  return patch;
}

export function applyMirrorDeltaPatch(
  base: SimulationWorkerMirrorState,
  patch: SimulationWorkerDeltaPatch
): SimulationWorkerMirrorState {
  return {
    gameMode: base.gameMode,
    worldSeed: base.worldSeed,
    playerNationId: patch.playerNationId ?? base.playerNationId,
    humanNationIds:
      patch.humanNationIds !== undefined
        ? patch.humanNationIds
        : base.humanNationIds,
    campaignDifficulty:
      patch.campaignDifficulty !== undefined
        ? patch.campaignDifficulty
        : base.campaignDifficulty,
    settings: patch.settings ?? base.settings,
    nations: applyRecordDelta(base.nations, patch.nationsDelta),
    territories: applyRecordDelta(base.territories, patch.territoriesDelta),
    relations: applyRecordDelta(base.relations, patch.relationsDelta),
    wars: patch.wars ?? base.wars,
    battles: patch.battles ?? base.battles,
    movements: patch.movements ?? base.movements,
    seaArmies: patch.seaArmies ?? base.seaArmies,
    navalFleets: patch.navalFleets ?? base.navalFleets,
    navalBattles: patch.navalBattles ?? base.navalBattles,
    newsEvents: patch.newsEvents ?? base.newsEvents,
    diplomaticEnvoys: patch.diplomaticEnvoys ?? base.diplomaticEnvoys,
    warJustifications: patch.warJustifications ?? base.warJustifications,
  };
}

export function buildTickOutputDelta(
  prevState: SimulationWorkerMirrorState,
  out: GameTickOutput
): SimulationWorkerOutputDelta {
  return {
    nextTick: out.nextTick,
    nextHour: out.nextHour,
    dayWrapped: out.dayWrapped,
    nationsDelta: diffRecordByReference(prevState.nations, out.nations),
    territoriesDelta: diffRecordByReference(prevState.territories, out.territories),
    relationsDelta: diffRecordByReference(prevState.relations, out.relations),
    ...(out.wars !== prevState.wars ? { wars: out.wars } : {}),
    ...(out.battles !== prevState.battles ? { battles: out.battles } : {}),
    ...(out.movements !== prevState.movements ? { movements: out.movements } : {}),
    ...(out.seaArmies !== prevState.seaArmies ? { seaArmies: out.seaArmies } : {}),
    ...(out.navalFleets !== prevState.navalFleets
      ? { navalFleets: out.navalFleets }
      : {}),
    ...(out.navalBattles !== prevState.navalBattles
      ? { navalBattles: out.navalBattles }
      : {}),
    ...(out.newsEvents !== prevState.newsEvents
      ? { newsEvents: out.newsEvents }
      : {}),
    ...(out.diplomaticEnvoys !== undefined &&
    out.diplomaticEnvoys !== prevState.diplomaticEnvoys
      ? { diplomaticEnvoys: out.diplomaticEnvoys }
      : {}),
    ...(out.warJustifications !== undefined &&
    out.warJustifications !== prevState.warJustifications
      ? { warJustifications: out.warJustifications }
      : {}),
    ...(out.navalBlockadeDisasterAlert !== undefined
      ? { navalBlockadeDisasterAlert: out.navalBlockadeDisasterAlert }
      : {}),
    ...(out.blockadeDamageNotice !== undefined
      ? { blockadeDamageNotice: out.blockadeDamageNotice }
      : {}),
    ...(out.supplyOverflowAlert !== undefined
      ? { supplyOverflowAlert: out.supplyOverflowAlert }
      : {}),
    ...(out.enemyWarJustificationAlert !== undefined
      ? { enemyWarJustificationAlert: out.enemyWarJustificationAlert }
      : {}),
    triggeredTacticalBattle: out.triggeredTacticalBattle,
    triggeredCrisis: out.triggeredCrisis,
    triggeredSuccession: out.triggeredSuccession,
    ...(out.triggeredAnnualNewspaper !== undefined
      ? { triggeredAnnualNewspaper: out.triggeredAnnualNewspaper }
      : {}),
    ...(out.triggeredEnemyPeaceDictate !== undefined
      ? { triggeredEnemyPeaceDictate: out.triggeredEnemyPeaceDictate }
      : {}),
    ...(out.incomingDiplomaticOffer !== undefined
      ? { incomingDiplomaticOffer: out.incomingDiplomaticOffer }
      : {}),
    ...(out.incomingDiplomaticOffers !== undefined
      ? { incomingDiplomaticOffers: out.incomingDiplomaticOffers }
      : {}),
    ...(out.pendingMilitaryAidOffers !== undefined
      ? { pendingMilitaryAidOffers: out.pendingMilitaryAidOffers }
      : {}),
    ...(out.clearIncomingOffer !== undefined
      ? { clearIncomingOffer: out.clearIncomingOffer }
      : {}),
    ...(out.postPeaceAssimilationPrompt !== undefined
      ? { postPeaceAssimilationPrompt: out.postPeaceAssimilationPrompt }
      : {}),
    ...(out.warAnnouncements !== undefined
      ? { warAnnouncements: out.warAnnouncements }
      : {}),
    shouldPause: out.shouldPause,
    toasts: out.toasts,
    sounds: out.sounds,
  };
}

export function reconstructTickOutput(
  baseInput: GameTickInput,
  outputDelta: SimulationWorkerOutputDelta
): GameTickOutput {
  return {
    nextTick: outputDelta.nextTick,
    nextHour: outputDelta.nextHour,
    dayWrapped: outputDelta.dayWrapped,
    nations: applyRecordDelta(baseInput.nations, outputDelta.nationsDelta),
    territories: applyRecordDelta(
      baseInput.territories,
      outputDelta.territoriesDelta
    ),
    relations: applyRecordDelta(
      baseInput.relations,
      outputDelta.relationsDelta
    ),
    wars: outputDelta.wars ?? baseInput.wars,
    battles: outputDelta.battles ?? baseInput.battles,
    movements: outputDelta.movements ?? baseInput.movements,
    seaArmies: outputDelta.seaArmies ?? baseInput.seaArmies ?? [],
    navalFleets: outputDelta.navalFleets ?? baseInput.navalFleets ?? [],
    navalBattles: outputDelta.navalBattles ?? baseInput.navalBattles ?? [],
    newsEvents: outputDelta.newsEvents ?? baseInput.newsEvents,
    ...(outputDelta.diplomaticEnvoys !== undefined
      ? { diplomaticEnvoys: outputDelta.diplomaticEnvoys }
      : {}),
    ...(outputDelta.warJustifications !== undefined
      ? { warJustifications: outputDelta.warJustifications }
      : {}),
    ...(outputDelta.navalBlockadeDisasterAlert !== undefined
      ? { navalBlockadeDisasterAlert: outputDelta.navalBlockadeDisasterAlert }
      : {}),
    ...(outputDelta.blockadeDamageNotice !== undefined
      ? { blockadeDamageNotice: outputDelta.blockadeDamageNotice }
      : {}),
    ...(outputDelta.supplyOverflowAlert !== undefined
      ? { supplyOverflowAlert: outputDelta.supplyOverflowAlert }
      : {}),
    ...(outputDelta.enemyWarJustificationAlert !== undefined
      ? { enemyWarJustificationAlert: outputDelta.enemyWarJustificationAlert }
      : {}),
    triggeredTacticalBattle: outputDelta.triggeredTacticalBattle,
    triggeredCrisis: outputDelta.triggeredCrisis,
    triggeredSuccession: outputDelta.triggeredSuccession,
    ...(outputDelta.triggeredAnnualNewspaper !== undefined
      ? { triggeredAnnualNewspaper: outputDelta.triggeredAnnualNewspaper }
      : {}),
    ...(outputDelta.triggeredEnemyPeaceDictate !== undefined
      ? { triggeredEnemyPeaceDictate: outputDelta.triggeredEnemyPeaceDictate }
      : {}),
    ...(outputDelta.incomingDiplomaticOffer !== undefined
      ? { incomingDiplomaticOffer: outputDelta.incomingDiplomaticOffer }
      : {}),
    ...(outputDelta.incomingDiplomaticOffers !== undefined
      ? { incomingDiplomaticOffers: outputDelta.incomingDiplomaticOffers }
      : {}),
    ...(outputDelta.pendingMilitaryAidOffers !== undefined
      ? { pendingMilitaryAidOffers: outputDelta.pendingMilitaryAidOffers }
      : {}),
    ...(outputDelta.clearIncomingOffer !== undefined
      ? { clearIncomingOffer: outputDelta.clearIncomingOffer }
      : {}),
    ...(outputDelta.postPeaceAssimilationPrompt !== undefined
      ? { postPeaceAssimilationPrompt: outputDelta.postPeaceAssimilationPrompt }
      : {}),
    ...(outputDelta.warAnnouncements !== undefined
      ? { warAnnouncements: outputDelta.warAnnouncements }
      : {}),
    shouldPause: outputDelta.shouldPause,
    toasts: outputDelta.toasts,
    sounds: outputDelta.sounds,
  };
}
