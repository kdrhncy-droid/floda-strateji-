import {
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
  UnitComposition,
  WarAnnouncement,
  WarJustification,
  WorldNewsEvent,
} from '../../types/game';
import {
  CRISIS_EVENTS,
} from '../../data/world2026Data';
import {
  formatGameDate,
  getOrCreateRelation,
  isAtWar,
} from '../simulationEngine';
import { computeArmyCombatQualityProfile } from '../core/combatAndNavalCalc';
import { REBEL_RECAPTURE_UNREST } from '../core/rebelHelpers';
import { appendOwnArmyStackToTerritory } from '../core/separateArmiesHelpers';
import { GameSettings } from '../gameSettings';
import { normalizeCampaignDifficulty } from '../campaignDifficulty';

export type TickSoundCue =
  | 'SELECT_TERRITORY'
  | 'MARCH'
  | 'BUILD'
  | 'RECRUIT'
  | 'TREATY'
  | 'TAX_COIN'
  | 'COMBAT_CLASH'
  | 'SIEGE_FALL'
  | 'VICTORY'
  | 'DEFEAT'
  | 'WAR_DRUM'
  | 'WAR_HORN';

export interface GameTickInput {
  tick: number;
  hour?: number;
  hoursStep?: number;
  speed: SpeedLevel;
  gameMode: GameModeId;
  playerNationId: string;
  spectatorMode?: boolean;
  humanNationIds?: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  newsEvents: WorldNewsEvent[];
  settings: GameSettings;
  aiCommanderEnabled?: boolean;
  aiCommanderStance?: AiCommanderStance;
  aiCommanderScope?: AiCommanderDomainScope;
  activeIncomingOffer?: IncomingDiplomaticOffer | null;
  activeIncomingOffers?: IncomingDiplomaticOffer[];
  activeEnemyPeaceDictate?: EnemyPeaceDictateOffer | null;
  diplomaticEnvoys?: DiplomaticEnvoy[];
  warJustifications?: WarJustification[];
  previousAnnualNewspaper?: AnnualNewspaperEdition | null;
  worldSeed?: number;
  campaignDifficulty?: CampaignDifficulty;
}

export interface GameTickOutput {
  nextTick: number;
  nextHour: number;
  dayWrapped: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  navalBlockadeDisasterAlert?: NavalBlockadeDisasterAlert | null;
  blockadeDamageNotice?: BlockadeDamageNotice | null;
  supplyOverflowAlert?: SupplyOverflowAlert | null;
  enemyWarJustificationAlert?: EnemyWarJustificationAlert | null;
  newsEvents: WorldNewsEvent[];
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
  diplomaticEnvoys?: DiplomaticEnvoy[];
  warJustifications?: WarJustification[];
  warAnnouncements?: WarAnnouncement[];
  shouldPause: boolean;
  toasts: string[];
  sounds: TickSoundCue[];
}

export function computeUnitWeightedPower(
  units: UnitComposition | undefined,
  totalTroops: number,
  nation: Nation | undefined,
  options?: {
    territory?: Territory;
    isDefender?: boolean;
    morale?: number;
  }
): number {
  const inf = units?.infantry ?? totalTroops;
  const arm = units?.armor ?? 0;
  const air = units?.airDrone ?? 0;
  const sumUnits = inf + arm + air;
  const baseWeighted =
    sumUnits > 0
      ? inf * 1.0 + arm * 1.55 + air * 1.85
      : Math.max(100, totalTroops);
  const scaleFactor = sumUnits > 0 ? totalTroops / sumUnits : 1;
  const quality = computeArmyCombatQualityProfile({
    nation,
    units,
    territory: options?.territory,
    isDefender: options?.isDefender,
    morale: options?.morale ?? 100,
  });
  return Math.max(
    100,
    baseWeighted * scaleFactor * quality.totalQualityMultiplier
  );
}

/**
 * Checks whether a conquered territory is the core homeland of an active ally / war co-belligerent
 * fighting on the same side as `conquerorId` against `previousOwnerId`.
 * If so, returns that ally's nationId so the liberated land immediately returns to the ally's color!
 */
export function findAlliedLiberationBeneficiary(params: {
  target: Territory;
  conquerorId: string;
  previousOwnerId: string;
  wars: ActiveWar[];
  relations: Record<string, DiplomaticRelation>;
  nations: Record<string, Nation>;
}): string | null {
  const { target, conquerorId, previousOwnerId, wars, relations, nations } = params;
  if (!target.isOccupied) return null;
  const coreId = target.occupiedFromId ?? target.coreOwnerId;
  if (!coreId || coreId === conquerorId || coreId === previousOwnerId) return null;
  if (!nations[coreId]) return null;
  if (isAtWar(wars, conquerorId, coreId)) return null;

  const sameWarSide = wars.some(
    (w) =>
      (w.attackers.includes(conquerorId) &&
        w.attackers.includes(coreId) &&
        w.defenders.includes(previousOwnerId)) ||
      (w.defenders.includes(conquerorId) &&
        w.defenders.includes(coreId) &&
        w.attackers.includes(previousOwnerId))
  );
  if (sameWarSide) return coreId;

  const rel = getOrCreateRelation(relations, conquerorId, coreId);
  const coreNat = nations[coreId];
  const conqNat = nations[conquerorId];
  if (
    rel.isAllied ||
    Boolean(rel.allianceType) ||
    coreNat?.vassalOf === conquerorId ||
    conqNat?.vassalOf === coreId
  ) {
    return coreId;
  }

  return null;
}

export function pickEligibleCrisisEvent(
  gameMode: GameModeId
): CrisisEventDefinition {
  const is1440 = gameMode === 'EMPIRES_1440';
  const is1512 = gameMode === 'EMPIRES_1512';
  const is1683 = gameMode === 'EMPIRES_1683';
  const is1876 = gameMode === 'SICK_MAN_1876';
  const is1934 = gameMode === 'WW2_1934';
  const is1440Id = (id: string) =>
    id.startsWith('crisis_1440_') ||
    id.startsWith('crisis_yeniceri') ||
    id.startsWith('crisis_silk_road') ||
    id.startsWith('crisis_sahi') ||
    id.startsWith('crisis_timar');
  const is1512Id = (id: string) =>
    id.startsWith('crisis_1512_') ||
    id.startsWith('crisis_silk_road') ||
    id.startsWith('crisis_timar');
  const is1683Id = (id: string) => id.startsWith('crisis_1683_') || id.startsWith('crisis_timar');
  const is1876Id = (id: string) => id.startsWith('crisis_1876_');
  const is1934Id = (id: string) => id.startsWith('crisis_1934_');

  const eligibleEvents = CRISIS_EVENTS.filter((ev) =>
    is1440
      ? is1440Id(ev.id)
      : is1512
      ? is1512Id(ev.id)
      : is1683
      ? is1683Id(ev.id)
      : is1876
      ? is1876Id(ev.id)
      : is1934
      ? is1934Id(ev.id)
      : !is1440Id(ev.id) && !is1512Id(ev.id) && !is1683Id(ev.id) && !is1876Id(ev.id) && !is1934Id(ev.id)
  );
  const pool = eligibleEvents.length > 0 ? eligibleEvents : CRISIS_EVENTS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface TickContext {
  readonly input: GameTickInput;
  readonly isSubDayMode: boolean;
  readonly hoursStep: number;
  readonly prevHour: number;
  readonly nextHour: number;
  readonly dayWrapped: boolean;
  readonly nextTick: number;
  readonly gameMode: GameModeId;
  readonly playerNationId: string;
  readonly humanNationIds: string[];
  readonly humanNationIdSet: Set<string>;
  readonly relations: Record<string, DiplomaticRelation>;
  readonly settings: GameSettings;
  readonly campaignDifficulty: CampaignDifficulty;

  nationsCloned: boolean;
  territoriesCloned: boolean;
  nextNations: Record<string, Nation>;
  nextTerritories: Record<string, Territory>;
  nextRelations: Record<string, DiplomaticRelation>;
  nextWars: ActiveWar[];
  nextMovements: ArmyMovement[];
  nextSeaArmies: SeaArmy[];
  nextNavalFleets: NavalFleet[];
  nextNavalBattles: ActiveNavalBattle[];
  navalBlockadeDisasterAlert: NavalBlockadeDisasterAlert | null;
  blockadeDamageNotice: BlockadeDamageNotice | null;
  supplyOverflowAlert: SupplyOverflowAlert | null;
  enemyWarJustificationAlert: EnemyWarJustificationAlert | null;
  nextNewsEvents: WorldNewsEvent[];
  nextBattles: ActiveBattle[];
  nextEnvoys: DiplomaticEnvoy[] | undefined;
  nextWarJustifications: WarJustification[] | undefined;

  readonly warAnnouncements: WarAnnouncement[];
  readonly toasts: string[];
  readonly sounds: TickSoundCue[];
  readonly triggeredTacticalBattle: TacticalBattleState | null;
  triggeredCrisis: CrisisEventDefinition | null;
  triggeredSuccession: SuccessionEvent | null;
  triggeredAnnualNewspaper: AnnualNewspaperEdition | null;
  triggeredEnemyPeaceDictate: EnemyPeaceDictateOffer | null;
  incomingDiplomaticOffer: IncomingDiplomaticOffer | null | undefined;
  nextIncomingOffers: IncomingDiplomaticOffer[];
  pendingMilitaryAidOffers: PendingMilitaryAidOffer[];
  clearIncomingOffer: boolean;
  enqueueIncomingOffer(offer: IncomingDiplomaticOffer): boolean;
  removeIncomingOffersFromNation(nationId: string): void;
  postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | undefined;
  shouldPause: boolean;

  writeNation(id: string, nat: Nation): void;
  writeTerritory(id: string, terr: Territory): void;
  appendNews(
    title: string,
    description: string,
    type: WorldNewsEvent['type'],
    diplomaticIncident?: WorldNewsEvent['diplomaticIncident'],
    buildingCompletion?: WorldNewsEvent['buildingCompletion']
  ): void;
  applyTerritoryCaptureOrLiberation(args: {
    target: Territory;
    conquerorId: string;
    survivors: number;
    survivingUnits: UnitComposition;
    recoverTargetTroops?: number;
    techMultiplierOverride?: number;
    originTerritoryId?: string;
    unrestSpike: number;
    wallHp?: number;
    clearSiege?: boolean;
  }): { liberatedAllyId: string | null; returnProvName: string | null };
  returnAttackerTroopsHome(args: {
    attackerId: string;
    troops: number;
    units: UnitComposition | undefined;
    fromTerritoryId?: string;
    nearTerritoryId?: string;
  }): string | null;
}

export function createTickContext(input: GameTickInput): TickContext {
  const isSubDayMode =
    typeof input.hoursStep === 'number' && input.hoursStep < 24;
  const hoursStep = input.hoursStep ?? 24;
  const prevHour = input.hour ?? 8;
  const totalHours = prevHour + hoursStep;
  const dayWrapped = !isSubDayMode || totalHours >= 24;
  const nextHour = isSubDayMode ? ((totalHours % 24) + 24) % 24 : prevHour;
  const nextTick = dayWrapped ? input.tick + 1 : input.tick;

  const isSpectator = Boolean(input.spectatorMode || input.playerNationId === '__SPECTATOR__');
  const humanNationIds = isSpectator
    ? []
    : Array.from(
        new Set(
          [input.playerNationId, ...(input.humanNationIds ?? [])].filter(
            (id): id is string => Boolean(id)
          )
        )
      );
  const humanNationIdSet = new Set(humanNationIds);

  const ctx: TickContext = {
    input,
    isSubDayMode,
    hoursStep,
    prevHour,
    nextHour,
    dayWrapped,
    nextTick,
    gameMode: input.gameMode,
    playerNationId: input.playerNationId,
    humanNationIds,
    humanNationIdSet,
    relations: input.relations,
    settings: input.settings,
    campaignDifficulty: normalizeCampaignDifficulty(input.campaignDifficulty),

    nationsCloned: false,
    territoriesCloned: false,
    nextNations: input.nations,
    nextTerritories: input.territories,
    nextRelations: input.relations,
    nextWars: input.wars,
    nextMovements: [],
    nextSeaArmies: input.seaArmies ? [...input.seaArmies] : [],
    nextNavalFleets: input.navalFleets ? [...input.navalFleets] : [],
    nextNavalBattles: input.navalBattles ? [...input.navalBattles] : [],
    navalBlockadeDisasterAlert: null,
    blockadeDamageNotice: null,
    supplyOverflowAlert: null,
    enemyWarJustificationAlert: null,
    nextNewsEvents: input.newsEvents,
    nextBattles: [...input.battles],
    nextEnvoys: input.diplomaticEnvoys ? [...input.diplomaticEnvoys] : undefined,
    nextWarJustifications: input.warJustifications
      ? [...input.warJustifications]
      : undefined,

    warAnnouncements: [],
    toasts: [],
    sounds: [],
    triggeredTacticalBattle: null,
    triggeredCrisis: null,
    triggeredSuccession: null,
    triggeredAnnualNewspaper: null,
    triggeredEnemyPeaceDictate: null,
    incomingDiplomaticOffer: undefined,
    nextIncomingOffers:
      input.activeIncomingOffers && input.activeIncomingOffers.length > 0
        ? [...input.activeIncomingOffers]
        : input.activeIncomingOffer
        ? [input.activeIncomingOffer]
        : [],
    pendingMilitaryAidOffers: [],
    clearIncomingOffer: false,
    postPeaceAssimilationPrompt: undefined,
    shouldPause: false,

    enqueueIncomingOffer(offer: IncomingDiplomaticOffer): boolean {
      if (ctx.nextIncomingOffers.length >= 6) return false;
      const dupIdx = ctx.nextIncomingOffers.findIndex(
        (o) => o.fromNationId === offer.fromNationId
      );
      if (dupIdx !== -1) {
        return false;
      }
      ctx.nextIncomingOffers.push(offer);
      ctx.incomingDiplomaticOffer = ctx.nextIncomingOffers[0] ?? offer;
      ctx.clearIncomingOffer = false;
      return true;
    },

    removeIncomingOffersFromNation(nationId: string) {
      const before = ctx.nextIncomingOffers.length;
      if (before === 0) return;
      ctx.nextIncomingOffers = ctx.nextIncomingOffers.filter(
        (o) => o.fromNationId !== nationId
      );
      if (ctx.nextIncomingOffers.length !== before) {
        if (ctx.nextIncomingOffers.length === 0) {
          ctx.incomingDiplomaticOffer = null;
          ctx.clearIncomingOffer = true;
        } else {
          ctx.incomingDiplomaticOffer = ctx.nextIncomingOffers[0];
        }
      }
    },

    writeNation(id: string, nat: Nation) {
      if (!ctx.nationsCloned) {
        ctx.nextNations = { ...ctx.nextNations };
        ctx.nationsCloned = true;
      }
      ctx.nextNations[id] = nat;
    },

    writeTerritory(id: string, terr: Territory) {
      if (!ctx.territoriesCloned) {
        ctx.nextTerritories = { ...ctx.nextTerritories };
        ctx.territoriesCloned = true;
      }
      ctx.nextTerritories[id] = terr;
    },

    appendNews(
      title: string,
      description: string,
      type: WorldNewsEvent['type'],
      diplomaticIncident?: WorldNewsEvent['diplomaticIncident'],
      buildingCompletion?: WorldNewsEvent['buildingCompletion']
    ) {
      ctx.nextNewsEvents = [
        {
          id: `news_${ctx.nextTick}_${Math.random().toString(36).slice(2, 8)}`,
          tick: ctx.nextTick,
          dateStr: formatGameDate(ctx.nextTick, ctx.gameMode),
          title,
          description,
          type,
          ...(diplomaticIncident ? { diplomaticIncident } : {}),
          ...(buildingCompletion ? { buildingCompletion } : {}),
        },
        ...ctx.nextNewsEvents.filter((event) => {
          const previous = event.diplomaticIncident;
          return !diplomaticIncident || !previous ||
            previous.actorId !== diplomaticIncident.actorId ||
            previous.targetId !== diplomaticIncident.targetId ||
            previous.kind !== diplomaticIncident.kind ||
            ctx.nextTick - event.tick > 60;
        }).slice(0, 45),
      ];
    },

    applyTerritoryCaptureOrLiberation(args) {
      const {
        target,
        conquerorId,
        survivors,
        survivingUnits,
        recoverTargetTroops,
        techMultiplierOverride,
        originTerritoryId,
        unrestSpike,
        wallHp,
        clearSiege,
      } = args;

      const previousOwnerId = target.ownerId;
      const liberatedAllyId = findAlliedLiberationBeneficiary({
        target,
        conquerorId,
        previousOwnerId,
        wars: ctx.nextWars,
        relations: ctx.nextRelations,
        nations: ctx.nextNations,
      });

      if (liberatedAllyId) {
        const allyNation = ctx.nextNations[liberatedAllyId];
        const localMilitia = Math.max(
          600,
          Math.min(1500, Math.round(survivors * 0.15))
        );
        const wasEliminated = Boolean(allyNation?.isEliminated);

        ctx.writeTerritory(target.id, {
          ...target,
          ownerId: liberatedAllyId,
          isCapital: wasEliminated ? true : target.isCapital,
          garrison: localMilitia,
          ownArmies: undefined,
          units: { infantry: localMilitia, armor: 0, airDrone: 0 },
          unrest: Math.max(0, target.unrest - 15),
          assimilation: 100,
          isAssimilating: false,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          ...(typeof wallHp === 'number' ? { castleWallHp: wallHp } : {}),
          ...(clearSiege ? { siege: null } : {}),
        });

        if (allyNation && wasEliminated) {
          ctx.writeNation(liberatedAllyId, {
            ...allyNation,
            isEliminated: false,
            capitalTerritoryId: target.id,
          });
        }

        // Return conqueror's surviving army intact to origin, adjacent friendly province, or capital
        const originTerr = originTerritoryId
          ? ctx.nextTerritories[originTerritoryId]
          : undefined;
        const adjacentOwned = target.neighbors
          .map((nId) => ctx.nextTerritories[nId])
          .find((t) => t && t.ownerId === conquerorId);
        const conqNation = ctx.nextNations[conquerorId];
        const capTerr = conqNation?.capitalTerritoryId
          ? ctx.nextTerritories[conqNation.capitalTerritoryId]
          : undefined;
        const fallbackOwned =
          (originTerr && originTerr.ownerId === conquerorId && originTerr) ||
          adjacentOwned ||
          (capTerr && capTerr.ownerId === conquerorId && capTerr) ||
          Object.values(ctx.nextTerritories).find(
            (t) => t && t.ownerId === conquerorId
          );

        if (fallbackOwned) {
          ctx.writeTerritory(fallbackOwned.id, appendOwnArmyStackToTerritory(fallbackOwned, {
            troops: survivors, units: survivingUnits, techMultiplierOverride, recoverTargetTroops,
          }));
        }

        return {
          liberatedAllyId,
          returnProvName: fallbackOwned?.name || null,
        };
      }

      const preOccupationOwnerId =
        target.isOccupied && target.occupiedFromId
          ? target.occupiedFromId
          : previousOwnerId;
      const isCoreForConqueror = target.coreOwnerId === conquerorId;
      const isRightfulOwner =
        (Boolean(target.isOccupied) &&
          (preOccupationOwnerId === conquerorId || isCoreForConqueror)) ||
        (Boolean(target.rebelHeld) && previousOwnerId === conquerorId) ||
        target.rebelledFromOwnerId === conquerorId;
      // v1.7.0 Ülkesiz isyan: whoever takes the province ends the insurgency (militia is destroyed)
      const wasRebelHeld = Boolean(target.rebelHeld);
      const rebelRecapture = wasRebelHeld && previousOwnerId === conquerorId;
      ctx.writeTerritory(target.id, {
        ...target,
        ownerId: conquerorId,
        isCapital: isRightfulOwner && ctx.nextNations[conquerorId]?.capitalTerritoryId === target.id,
        rebelHeld: undefined,
        rebelHeldSinceTick: undefined,
        garrison: survivors,
        ownArmies:
          survivors > 0 && ((typeof techMultiplierOverride === 'number' && techMultiplierOverride > 0) ||
            (recoverTargetTroops ?? 0) > survivors)
            ? [
                {
                  id: `arm_${target.id}_conq`,
                  troops: survivors,
                  units: survivingUnits,
                  ...(techMultiplierOverride ? { techMultiplierOverride } : {}),
                  ...((recoverTargetTroops ?? 0) > survivors ? { recoverTargetTroops } : {}),
                },
              ]
            : undefined,
        units: survivingUnits,
        unrest: rebelRecapture
          ? REBEL_RECAPTURE_UNREST
          : isRightfulOwner
          ? Math.max(0, target.unrest - 10)
          : Math.min(80, target.unrest + unrestSpike),
        assimilation: isCoreForConqueror
          ? 100
          : isRightfulOwner
          ? Math.max(30, target.assimilation ?? 45)
          : 25,
        isAssimilating: false,
        isOccupied: !isRightfulOwner,
        occupiedById: isRightfulOwner ? undefined : conquerorId,
        occupiedFromId: isRightfulOwner ? undefined : preOccupationOwnerId,
        rebelledFromOwnerId: isRightfulOwner
          ? undefined
          : target.rebelledFromOwnerId,
        ...(typeof wallHp === 'number' ? { castleWallHp: wallHp } : {}),
        ...(clearSiege ? { siege: null } : {}),
      });

      return { liberatedAllyId: null, returnProvName: null };
    },

    returnAttackerTroopsHome(args) {
      const { attackerId, troops, units, fromTerritoryId, nearTerritoryId } = args;
      if (troops <= 0) return null;
      const attackerNation = ctx.nextNations[attackerId];
      if (!attackerNation) return null;

      const nearTerr = nearTerritoryId
        ? ctx.nextTerritories[nearTerritoryId]
        : undefined;
      const adjacentOwned = nearTerr?.neighbors
        ?.map((nId) => ctx.nextTerritories[nId])
        .find((t) => t && t.ownerId === attackerId);
      const capTerr = attackerNation.capitalTerritoryId
        ? ctx.nextTerritories[attackerNation.capitalTerritoryId]
        : undefined;

      const returnProv =
        (fromTerritoryId &&
          ctx.nextTerritories[fromTerritoryId]?.ownerId === attackerId &&
          ctx.nextTerritories[fromTerritoryId]) ||
        adjacentOwned ||
        (capTerr && capTerr.ownerId === attackerId && capTerr) ||
        Object.values(ctx.nextTerritories).find((t) => t && t.ownerId === attackerId);

      if (!returnProv) return null;
      const prevU = returnProv.units || {
        infantry: returnProv.garrison,
        armor: 0,
        airDrone: 0,
      };
      const retU = units || {
        infantry: troops,
        armor: 0,
        airDrone: 0,
      };
      ctx.writeTerritory(returnProv.id, {
        ...returnProv,
        garrison: returnProv.garrison + troops,
        units: {
          infantry: prevU.infantry + (retU.infantry || 0),
          armor: prevU.armor + (retU.armor || 0),
          airDrone: prevU.airDrone + (retU.airDrone || 0),
        },
      });
      return returnProv.name;
    },
  };

  return ctx;
}

export function finalizeTickOutput(ctx: TickContext): GameTickOutput {
  return {
    nextTick: ctx.nextTick,
    nextHour: ctx.nextHour,
    dayWrapped: ctx.dayWrapped,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    battles: ctx.nextBattles,
    movements: ctx.nextMovements.length === 0 && ctx.input.movements.length === 0 ? ctx.input.movements : ctx.nextMovements,
    seaArmies: ctx.nextSeaArmies,
    navalFleets: ctx.nextNavalFleets,
    navalBattles: ctx.nextNavalBattles,
    ...(ctx.navalBlockadeDisasterAlert
      ? { navalBlockadeDisasterAlert: ctx.navalBlockadeDisasterAlert }
      : {}),
    ...(ctx.blockadeDamageNotice
      ? { blockadeDamageNotice: ctx.blockadeDamageNotice }
      : {}),
    ...(ctx.supplyOverflowAlert
      ? { supplyOverflowAlert: ctx.supplyOverflowAlert }
      : {}),
    ...(ctx.enemyWarJustificationAlert
      ? { enemyWarJustificationAlert: ctx.enemyWarJustificationAlert }
      : {}),
    newsEvents: ctx.nextNewsEvents,
    triggeredTacticalBattle: ctx.triggeredTacticalBattle,
    triggeredCrisis: ctx.triggeredCrisis,
    triggeredSuccession: ctx.triggeredSuccession,
    ...(ctx.triggeredAnnualNewspaper
      ? { triggeredAnnualNewspaper: ctx.triggeredAnnualNewspaper }
      : {}),
    ...(ctx.triggeredEnemyPeaceDictate
      ? { triggeredEnemyPeaceDictate: ctx.triggeredEnemyPeaceDictate }
      : {}),
    ...(ctx.incomingDiplomaticOffer !== undefined
      ? { incomingDiplomaticOffer: ctx.incomingDiplomaticOffer }
      : {}),
    incomingDiplomaticOffers: ctx.nextIncomingOffers,
    ...(ctx.pendingMilitaryAidOffers.length > 0
      ? { pendingMilitaryAidOffers: ctx.pendingMilitaryAidOffers }
      : {}),
    ...(ctx.clearIncomingOffer ? { clearIncomingOffer: ctx.clearIncomingOffer } : {}),
    ...(ctx.postPeaceAssimilationPrompt !== undefined
      ? { postPeaceAssimilationPrompt: ctx.postPeaceAssimilationPrompt }
      : {}),
    ...(ctx.nextEnvoys !== undefined ? { diplomaticEnvoys: ctx.nextEnvoys } : {}),
    ...(ctx.nextWarJustifications !== undefined
      ? { warJustifications: ctx.nextWarJustifications }
      : {}),
    ...(ctx.warAnnouncements.length > 0
      ? { warAnnouncements: ctx.warAnnouncements }
      : {}),
    shouldPause: ctx.shouldPause,
    toasts: ctx.toasts,
    sounds: ctx.sounds,
  };
}
