import type {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  IncomingDiplomaticOffer,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import { getOrCreateRelation, relationKey } from '../core/diplomacyHelpers';
import { MILITARY_ACCESS_DURATION_TICKS } from '../diplomaticRealismEngine';
import {
  sphericalDegDist,
  type findArmyRouteAStar,
  type findCorridorTransitNationsAStar,
} from '../pathfindingEngine';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../seasonSupplyAndAiProfile';
import type { WartimeAiBatchResult } from './aiSharedUtils';

export interface AiWartimeRearMarchInput {
  actorId: string;
  actorNation: Nation;
  actorTotalGarrison: number;
  nextTick: number;
  playerNationId: string;
  isPlayerWarAlly: boolean;
  isEnemyMopUp: boolean;
  aggressiveCleanupMode: boolean;
  hasActiveIncomingOffer: boolean;
  existingIncomingOffer: IncomingDiplomaticOffer | undefined;
  refreshedOwned: Territory[];
  frontlineProvs: Territory[];
  threatenedProvs: Territory[];
  strategicEnemyWarProvs: Territory[];
  actorEnemies: Set<string>;
  actorPrimaryEnemies: Set<string>;
  lostCoreOwnerIds: Set<string>;
  provsByOwner: Map<string, Territory[]>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  movements: ArmyMovement[];
  newMovements: ArmyMovement[];
  marchingFromKeys: Set<string>;
  targetedKeys: Set<string>;
  newsItems: WartimeAiBatchResult['newsItems'];
  playerAlerts: string[];
  getNations: () => Record<string, Nation>;
  getTerritories: () => Record<string, Territory>;
  getRelations: () => Record<string, DiplomaticRelation>;
  writeNation: (id: string, nat: Nation) => void;
  writeTerritory: (id: string, terr: Territory) => void;
  writeRelation: (key: string, rel: DiplomaticRelation) => void;
  recordNewMovement: (mv: ArmyMovement) => void;
  scoreEnemyTarget: (enemyTerr: Territory, fromCoords?: [number, number]) => number;
  getCachedArmyRoute: (
    params: Parameters<typeof findArmyRouteAStar>[0]
  ) => ReturnType<typeof findArmyRouteAStar>;
  getCachedCorridorRoute: (
    params: Parameters<typeof findCorridorTransitNationsAStar>[0]
  ) => ReturnType<typeof findCorridorTransitNationsAStar>;
}

export interface AiWartimeRearMarchResult {
  acted: boolean;
  actorNation: Nation;
  incomingOffer?: IncomingDiplomaticOffer;
}

/**
 * Step 3 & 3B: Multi-hop frontline concentration, allied war expedition,
 * undefended mop-up march, and borderless military-access corridor negotiation
 * (diplomatic access, gold transit pact, or ultimatum).
 */
export function runAiWartimeRearMarch(
  input: AiWartimeRearMarchInput
): AiWartimeRearMarchResult {
  const {
    actorId,
    actorTotalGarrison,
    nextTick,
    playerNationId,
    isPlayerWarAlly,
    isEnemyMopUp,
    aggressiveCleanupMode,
    hasActiveIncomingOffer,
    existingIncomingOffer,
    refreshedOwned,
    frontlineProvs,
    threatenedProvs,
    strategicEnemyWarProvs,
    actorEnemies,
    actorPrimaryEnemies,
    lostCoreOwnerIds,
    provsByOwner,
    wars,
    navalFleets,
    movements,
    newMovements,
    marchingFromKeys,
    targetedKeys,
    newsItems,
    playerAlerts,
    getNations,
    getTerritories,
    getRelations,
    writeNation,
    writeTerritory,
    writeRelation,
    recordNewMovement,
    scoreEnemyTarget,
    getCachedArmyRoute,
    getCachedCorridorRoute,
  } = input;

  let actorNation = input.actorNation;

  const aiMinRearStack = isEnemyMopUp
    ? 1400
    : actorTotalGarrison >= 60_000
    ? 5000
    : actorTotalGarrison >= 20_000
    ? 3200
    : actorTotalGarrison >= 6_000
    ? 2200
    : Math.max(1200, Math.round(actorTotalGarrison * 0.45));

  const rearMinGarrison = isPlayerWarAlly
    ? Math.max(aiMinRearStack, 1800)
    : isEnemyMopUp
    ? Math.max(aiMinRearStack, 1600)
    : Math.max(aiMinRearStack, aggressiveCleanupMode ? 3200 : 6000);
  const rearStrongProvs = refreshedOwned
    .filter(
      (p) =>
        p.garrison >= rearMinGarrison &&
        !marchingFromKeys.has(`${actorId}|${p.id}`) &&
        !p.neighbors.some((nbId) => {
          const nb = getTerritories()[nbId];
          return Boolean(
            nb && nb.ownerId !== actorId && actorEnemies.has(nb.ownerId)
          );
        })
    )
    .sort((a, b) => b.garrison - a.garrison);

  if (rearStrongProvs.length === 0) {
    return { acted: false, actorNation };
  }

  const srcRear = rearStrongProvs[0];
  const primaryFrontlineProvs = frontlineProvs.filter((p) =>
    p.neighbors.some((nbId) => {
      const nb = getTerritories()[nbId];
      return Boolean(nb && actorPrimaryEnemies.has(nb.ownerId));
    })
  );
  const preferredFrontline =
    primaryFrontlineProvs.length > 0 ? primaryFrontlineProvs : frontlineProvs;
  const enemyTerritories = [...strategicEnemyWarProvs].sort(
    (a, b) =>
      scoreEnemyTarget(b, srcRear.centroid) -
      scoreEnemyTarget(a, srcRear.centroid)
  );
  const minUndefendedSnipeTroops =
    isEnemyMopUp || actorTotalGarrison < 6_000
      ? 1800
      : Math.max(aiMinRearStack, 3200);
  const undefendedEnemyProv = enemyTerritories.find(
    (et) =>
      et.garrison <= 800 &&
      !et.siege &&
      !targetedKeys.has(`${actorId}|${et.id}`) &&
      (isEnemyMopUp ||
        !srcRear.centroid ||
        !et.centroid ||
        sphericalDegDist(srcRear.centroid, et.centroid) <= 10)
  );
  const targetDest =
    threatenedProvs[0] ||
    (isPlayerWarAlly && enemyTerritories[0] ? enemyTerritories[0] : null) ||
    (undefendedEnemyProv && srcRear.garrison >= minUndefendedSnipeTroops
      ? undefendedEnemyProv
      : null) ||
    (isEnemyMopUp && enemyTerritories[0] ? enemyTerritories[0] : null) ||
    [...preferredFrontline].sort((a, b) => {
      const distA =
        srcRear.centroid && a.centroid
          ? sphericalDegDist(srcRear.centroid, a.centroid)
          : 0;
      const distB =
        srcRear.centroid && b.centroid
          ? sphericalDegDist(srcRear.centroid, b.centroid)
          : 0;
      const effA = Math.max(0, a.garrison - (a.isOccupied ? 4500 : 0));
      const effB = Math.max(0, b.garrison - (b.isOccupied ? 4500 : 0));
      return (
        distA +
        Math.min(4.0, effA / 15_000) -
        (distB + Math.min(4.0, effB / 15_000))
      );
    })[0] ||
    enemyTerritories[0];

  if (!targetDest || targetDest.id === srcRear.id) {
    return { acted: false, actorNation };
  }

  let route = getCachedArmyRoute({
    fromId: srcRear.id,
    toId: targetDest.id,
    moverNationId: actorId,
    territories: getTerritories(),
    nations: getNations(),
    relations: getRelations(),
    wars,
    navalFleets,
    allowTargetWarDeclaration: false,
  });

  // Step 3B: Borderless Warring Nations — Obtain Military Access via Diplomacy, Gold Offer, or Ultimatum
  if (!route.reachable && frontlineProvs.length === 0) {
    const corridor = getCachedCorridorRoute({
      fromId: srcRear.id,
      toId: targetDest.id,
      moverNationId: actorId,
      territories: getTerritories(),
      nations: getNations(),
      relations: getRelations(),
      wars,
    });
    const bufferId = corridor.firstBlockingNationId;
    const bufferNation = bufferId ? getNations()[bufferId] : undefined;
    const alliedToActorEnemy = Boolean(
      bufferId &&
        Array.from(actorEnemies).some((eId) => {
          const r = getOrCreateRelation(getRelations(), bufferId, eId);
          return r.isAllied || Boolean(r.allianceType);
        })
    );

    if (
      bufferId &&
      bufferNation &&
      !bufferNation.isEliminated &&
      !actorEnemies.has(bufferId) &&
      !alliedToActorEnemy
    ) {
      const relBuf = getOrCreateRelation(getRelations(), actorId, bufferId);
      const rKeyBuf = relationKey(actorId, bufferId);
      const bufProvs = provsByOwner.get(bufferId) || [];
      const offerGold = Math.max(
        120,
        Math.min(
          380,
          Math.round(
            ((110 + Math.min(8, Math.max(1, bufProvs.length)) * 22) *
              (relBuf.score < -15 ? 1.35 : relBuf.score < 0 ? 1.15 : 1.0)) /
              10
          ) * 10
        )
      );

      if (bufferId === playerNationId) {
        const accessCooldownUntil =
          relBuf.militaryAccessOfferCooldownUntilTick ?? 0;
        if (
          corridor.transitNationIds.length <= 1 &&
          !hasActiveIncomingOffer &&
          !existingIncomingOffer &&
          !relBuf.hasMilitaryAccess &&
          !relBuf.hasEmbargo &&
          relBuf.score >= -15 &&
          nextTick >= accessCooldownUntil &&
          actorNation.treasury >= offerGold + 180
        ) {
          writeRelation(rKeyBuf, {
            ...relBuf,
            militaryAccessOfferCooldownUntilTick: nextTick + 180,
          });
          return {
            acted: true,
            actorNation,
            incomingOffer: {
              id: `offer_acc_${nextTick}_${actorId}`,
              fromNationId: actorId,
              kind: 'MILITARY_ACCESS',
              goldGift: offerGold,
              createdTick: nextTick,
              expiresTick: nextTick + 22,
              message: `${actorNation.name}, ortak kara sınırı olmayan düşman cephesine ulaşabilmek için topraklarınızdan geçici Kara Geçiş İzni talep ediyor.`,
            },
          };
        }
      } else if (!relBuf.hasMilitaryAccess) {
        let accessSecured = false;
        const liveTerrs = getTerritories();
        const liveNations = getNations();
        const liveRels = getRelations();
        const bufArmy = bufProvs.reduce(
          (s, p) => s + (liveTerrs[p.id]?.garrison || 0),
          0
        );
        let bufAllyArmy = 0;
        for (const other of Object.values(liveNations)) {
          if (
            !other ||
            other.isEliminated ||
            other.id === actorId ||
            other.id === bufferId
          ) {
            continue;
          }
          const r = getOrCreateRelation(liveRels, bufferId, other.id);
          if (r.isAllied || Boolean(r.allianceType)) {
            const oProvs = provsByOwner.get(other.id) || [];
            bufAllyArmy += oProvs.reduce(
              (s, p) => s + (liveTerrs[p.id]?.garrison || 0),
              0
            );
          }
        }
        const effectiveBufStrength = Math.max(
          2500,
          bufArmy + Math.round(bufAllyArmy * 0.3)
        );
        const bufPers = resolveNationAiPersonality(
          bufferNation,
          liveTerrs,
          lostCoreOwnerIds
        );
        const reqUltRatio = Number(
          (1.35 * AI_PERSONALITY_META[bufPers].ultimatumResistance).toFixed(2)
        );

        if (relBuf.score >= 5 && !relBuf.hasEmbargo) {
          writeRelation(rKeyBuf, {
            ...relBuf,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick:
              nextTick + MILITARY_ACCESS_DURATION_TICKS,
            score: Math.min(100, relBuf.score + 6),
          });
          accessSecured = true;
        } else if (
          !relBuf.isAllied &&
          !relBuf.allianceType &&
          !relBuf.hasNonAggression &&
          actorTotalGarrison >= effectiveBufStrength * reqUltRatio
        ) {
          writeRelation(rKeyBuf, {
            ...relBuf,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick:
              nextTick + MILITARY_ACCESS_DURATION_TICKS,
            score: Math.max(-100, relBuf.score - 20),
          });
          newsItems.push({
            title: `Geçiş Ültimatomu: ${actorNation.name} → ${bufferNation.name}`,
            description: `${actorNation.name}, askeri üstünlüğünü kullanarak aradaki ${bufferNation.name} devletine ültimatom gönderdi ve cepheye yürümek için Kara Geçiş İzni aldı.`,
            type: 'WAR',
          });
          accessSecured = true;
        } else if (
          !relBuf.hasEmbargo &&
          relBuf.score >= -35 &&
          actorNation.treasury >= offerGold + 180
        ) {
          actorNation = {
            ...actorNation,
            treasury: Math.max(0, actorNation.treasury - offerGold),
          };
          writeNation(actorId, actorNation);
          writeNation(bufferId, {
            ...bufferNation,
            treasury: (bufferNation.treasury || 0) + offerGold,
          });
          writeRelation(rKeyBuf, {
            ...relBuf,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick:
              nextTick + MILITARY_ACCESS_DURATION_TICKS,
            score: Math.min(100, relBuf.score + 10),
          });
          newsItems.push({
            title: `Geçiş Antlaşması: ${actorNation.name} & ${bufferNation.name}`,
            description: `${actorNation.name}, cepheye ulaşabilmek için ${offerGold} Altın ödeyerek ${bufferNation.name} topraklarından geçici Kara Geçiş İzni aldı.`,
            type: 'PEACE',
          });
          accessSecured = true;
        }

        if (accessSecured) {
          route = getCachedArmyRoute({
            fromId: srcRear.id,
            toId: targetDest.id,
            moverNationId: actorId,
            territories: getTerritories(),
            nations: getNations(),
            relations: getRelations(),
            wars,
            navalFleets,
            allowTargetWarDeclaration: false,
          });
          if (!route.reachable) {
            return { acted: true, actorNation };
          }
        }
      }
    }
  }

  if (route.reachable && route.hops.length > 0) {
    const liveTerrs = getTerritories();
    const firstHopId = route.hops[0];
    const firstHopTerr = liveTerrs[firstHopId];
    const moveTroops = Math.max(0, Math.floor(srcRear.garrison));

    writeTerritory(srcRear.id, {
      ...srcRear,
      garrison: 0,
      ownArmies: undefined,
      units: { infantry: 0, armor: 0, airDrone: 0 },
    });

    const isFinalEnemy = Boolean(
      targetDest.ownerId !== actorId && actorEnemies.has(targetDest.ownerId)
    );
    const isFirstHopAttack = Boolean(
      isFinalEnemy ||
        (firstHopTerr &&
          firstHopTerr.ownerId !== actorId &&
          actorEnemies.has(firstHopTerr.ownerId))
    );

    recordNewMovement({
      id: `ai_war_march_${nextTick}_${srcRear.id}`,
      ownerId: actorId,
      fromTerritoryId: srcRear.id,
      toTerritoryId: firstHopId,
      finalDestinationId: targetDest.id,
      routeQueue: route.hops.slice(1),
      troops: moveTroops,
      units: { ...srcRear.units },
      progress: 0,
      isAttack: isFirstHopAttack,
    });

    if (isFirstHopAttack && firstHopTerr?.ownerId === playerNationId) {
      playerAlerts.push(
        `DÜŞMAN TAARRUZU: ${actorNation.name} ordusu (${moveTroops.toLocaleString('tr-TR')} asker) ${firstHopTerr.name} eyaletimize yürüyor!`
      );
    }

    return { acted: true, actorNation };
  }

  return { acted: false, actorNation };
}
