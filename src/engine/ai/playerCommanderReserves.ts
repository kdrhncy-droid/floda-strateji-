import type {
  ActiveBattle,
  ActiveWar,
  AiCommanderStance,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import {
  canCrossBySeaWithoutViolatingNeutralLand,
  findArmyRouteAStar,
  sphericalDegDist,
} from '../pathfindingEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  planMegaStackTheaterColumns,
  type PlayerTheaterPlan,
} from './playerCommanderTheaters';

export interface PlayerCommanderReserveInput {
  tick: number;
  playerNationId: string;
  playerTerrIds: string[];
  workingTerritories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  enemyIds: Set<string>;
  primaryEnemyIds: Set<string>;
  primaryEnemyRemainingProvinces: Territory[];
  strategicEnemyProvinces: Territory[];
  allEnemyRemainingProvinces: Territory[];
  stance: AiCommanderStance;
  isMopUpPhase: boolean;
  maxTotalMoves: number;
  rearThreshold: number;
  attackRatioThreshold: number;
  minAiMarchTroops: number;
  busyOriginIds: Set<string>;
  battleMap: Map<string, ActiveBattle>;
  incomingPlayerTroopsByTarget: Record<string, number>;
  newMovements: ArmyMovement[];
  summaryLabels: string[];
  theaterPlan?: PlayerTheaterPlan | null;
  getReserveForProvince: (terr: Territory, targetToExcludeId?: string) => number;
  dispatchMovement: (params: {
    fromId: string;
    toId: string;
    troops: number;
    hops: string[];
    isAttack: boolean;
    isNaval?: boolean;
    fromCoords?: [number, number];
    allowSplit?: boolean;
  }) => void;
}

/**
 * Priority 4 & 4B: Advances idle interior reserves toward the active frontline
 * (or coastal staging ports for overseas theaters) and mobilizes player armies
 * stationed inside allied cities (`stationedArmies`).
 * Returns whether the player currently has any active primary land front.
 */
export function runPlayerCommanderReserveAdvance(
  input: PlayerCommanderReserveInput
): { hasActivePrimaryLandFront: boolean } {
  const {
    tick,
    playerNationId,
    playerTerrIds,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    enemyIds,
    primaryEnemyIds,
    primaryEnemyRemainingProvinces,
    strategicEnemyProvinces,
    allEnemyRemainingProvinces,
    stance,
    isMopUpPhase,
    maxTotalMoves,
    rearThreshold,
    attackRatioThreshold,
    minAiMarchTroops,
    busyOriginIds,
    battleMap,
    incomingPlayerTroopsByTarget,
    newMovements,
    summaryLabels,
    theaterPlan = null,
    getReserveForProvince,
    dispatchMovement,
  } = input;

  // =========================================================================
  // PRIORITY 4: March Idle Interior Reserves & Fresh Recruits to Their Active Theater Front
  // =========================================================================
  const primaryFrontTargets = playerTerrIds
    .map((id) => workingTerritories[id])
    .filter((t): t is Territory => {
      if (!t) return false;
      return t.neighbors.some((nId) => {
        const nb = workingTerritories[nId];
        return Boolean(
          nb && nb.ownerId !== playerNationId && primaryEnemyIds.has(nb.ownerId)
        );
      });
    })
    .sort((a, b) => a.garrison - b.garrison);

  // Include both primary war fronts AND any secondary war-ally border with active troops
  // so a multi-front coalition war never leaves one entire border undefended!
  const activeFrontTargetMap = new Map<string, Territory>();
  for (const t of primaryFrontTargets) {
    activeFrontTargetMap.set(t.id, t);
  }
  for (const id of playerTerrIds) {
    const t = workingTerritories[id];
    if (!t || activeFrontTargetMap.has(t.id)) continue;
    const facesArmedEnemy =
      Boolean(t.siege) ||
      t.neighbors.some((nId) => {
        const nb = workingTerritories[nId];
        return Boolean(
          nb &&
            nb.ownerId !== playerNationId &&
            enemyIds.has(nb.ownerId) &&
            (nb.garrison > 0 || primaryFrontTargets.length === 0)
        );
      });
    if (facesArmedEnemy) {
      activeFrontTargetMap.set(t.id, t);
    }
  }
  const fallbackFrontTargets = Array.from(activeFrontTargetMap.values()).sort(
    (a, b) => a.garrison - b.garrison
  );

  const hasMultiTheaters = Boolean(theaterPlan && theaterPlan.theaters.length >= 2);
  const totalTheaterFriendlyPool = hasMultiTheaters
    ? theaterPlan!.theaters.reduce((s, th) => s + th.friendlyStrength, 0)
    : 0;
  const desiredTheaterShares = hasMultiTheaters
    ? theaterPlan!.computeTheaterDesiredShares(totalTheaterFriendlyPool)
    : new Map<number, number>();

  /**
   * Picks the best reachable frontline province within `candidateFronts`, using
   * bounded incoming-aware load scoring so geographic distance is never swamped
   * by garrison size (eliminates East <-> West oscillation).
   */
  const pickBestFrontForRear = (
    rear: Territory,
    candidateFronts: Territory[]
  ): { front: Territory; hops: string[] } | null => {
    const sortedFronts = [...candidateFronts]
      .filter((f) => f && f.id !== rear.id)
      .sort((a, b) => {
        const distA = sphericalDegDist(rear.centroid, a.centroid);
        const distB = sphericalDegDist(rear.centroid, b.centroid);
        const effA = a.garrison + (incomingPlayerTroopsByTarget[a.id] || 0);
        const effB = b.garrison + (incomingPlayerTroopsByTarget[b.id] || 0);
        // Bounded load penalty (max 4 deg) spreads armies across local front tiles without cross-empire ping-pong
        const loadA = Math.min(4.0, effA / 18_000);
        const loadB = Math.min(4.0, effB / 18_000);
        return distA + loadA - (distB + loadB);
      });

    for (const bestFront of sortedFronts.slice(0, 3)) {
      const route = findArmyRouteAStar({
        fromId: rear.id,
        toId: bestFront.id,
        moverNationId: playerNationId,
        territories: workingTerritories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration: false,
      });
      if (route.reachable && route.hops.length > 0) {
        return { front: bestFront, hops: route.hops };
      }
    }
    return null;
  };

  if (newMovements.length < maxTotalMoves) {
    const idleInteriorReserves = playerTerrIds
      .map((id) => workingTerritories[id])
      .filter((t): t is Territory => {
        if (
          !t ||
          t.rebelHeld ||
          busyOriginIds.has(t.id) ||
          t.siege ||
          battleMap.has(t.id)
        ) {
          return false;
        }
        const touchesRelevantEnemy = t.neighbors.some((nId) => {
          const nb = workingTerritories[nId];
          if (!nb || nb.ownerId === playerNationId || !enemyIds.has(nb.ownerId)) {
            return false;
          }
          if (primaryEnemyIds.has(nb.ownerId)) return true;
          return nb.garrison > 0 || primaryEnemyRemainingProvinces.length === 0;
        });
        return (
          !touchesRelevantEnemy &&
          t.garrison - getReserveForProvince(t) >= rearThreshold
        );
      })
      .sort((a, b) => b.garrison - a.garrison);

    const maxRearDispatches =
      (stance === 'AGGRESSIVE' ? 5 : 4) + (hasMultiTheaters ? 3 : 0);

    for (const rear of idleInteriorReserves.slice(0, maxRearDispatches)) {
      if (newMovements.length >= maxTotalMoves) break;
      const liveRearStart = workingTerritories[rear.id] || rear;
      const moveTroops = Math.floor(
        liveRearStart.garrison - getReserveForProvince(liveRearStart)
      );
      if (moveTroops < minAiMarchTroops) continue;

      const rearTheaterId = theaterPlan?.getTheaterId(rear.id);

      // Step 4.0: Multi-Theater Mega-Stack Split (e.g. player hands a 400K stack to AI during a West+East war)
      if (hasMultiTheaters && moveTroops >= 20_000 && theaterPlan) {
        const splitOrders = planMegaStackTheaterColumns({
          theaterPlan,
          rearTheaterId,
          moveTroops,
          desiredShares: desiredTheaterShares,
        });
        if (splitOrders.length > 0) {
          let remainingToSplit = moveTroops;
          let splitDispatched = false;
          for (const ord of splitOrders) {
            if (newMovements.length >= maxTotalMoves || remainingToSplit < 4_000) break;
            const th = theaterPlan.getTheaterById(ord.theaterId);
            if (!th) continue;
            const thFronts = fallbackFrontTargets.filter((f) =>
              th.frontPlayerIds.has(f.id)
            );
            const best = pickBestFrontForRear(liveRearStart, thFronts);
            if (!best) continue;
            const sendQty = Math.min(remainingToSplit, ord.troops);
            const keepMore = remainingToSplit - sendQty >= 4_000;
            dispatchMovement({
              fromId: rear.id,
              toId: best.front.id,
              troops: keepMore ? sendQty : remainingToSplit,
              hops: best.hops,
              isAttack: false,
              allowSplit: keepMore,
            });
            remainingToSplit = Math.max(
              0,
              Math.floor(
                (workingTerritories[rear.id]?.garrison || 0) -
                  getReserveForProvince(workingTerritories[rear.id] || liveRearStart)
              )
            );
            summaryLabels.push(`${best.front.name} cephe bölünmesi`);
            splitDispatched = true;
          }
          if (splitDispatched) {
            if (remainingToSplit >= minAiMarchTroops && newMovements.length < maxTotalMoves) {
              const homeFronts =
                rearTheaterId !== undefined
                  ? fallbackFrontTargets.filter(
                      (f) => theaterPlan.getTheaterId(f.id) === rearTheaterId
                    )
                  : fallbackFrontTargets;
              const bestHome = pickBestFrontForRear(
                workingTerritories[rear.id] || liveRearStart,
                homeFronts.length > 0 ? homeFronts : fallbackFrontTargets
              );
              if (bestHome) {
                dispatchMovement({
                  fromId: rear.id,
                  toId: bestHome.front.id,
                  troops: remainingToSplit,
                  hops: bestHome.hops,
                  isAttack: false,
                });
                summaryLabels.push(`${bestHome.front.name} ana cephe sevk`);
              }
            }
            continue;
          }
        }
      }

      // Decide which theater this rear army serves: home theater by default, only crossing over
      // when home theater dominates its own enemies AND another theater is genuinely starved.
      let assignedTheaterId = rearTheaterId;
      if (hasMultiTheaters && theaterPlan && rearTheaterId !== undefined) {
        const homeTh = theaterPlan.getTheaterById(rearTheaterId);
        const homeDesired = desiredTheaterShares.get(rearTheaterId) || 0;
        const homeDominanceFloor = homeTh
          ? Math.max(homeDesired * 1.1, homeTh.enemyStrength * 1.5, 14_000)
          : 0;
        if (homeTh && homeTh.friendlyStrength - moveTroops >= homeDominanceFloor) {
          const starvedOther = theaterPlan.theaters
            .filter(
              (th) =>
                th.id !== rearTheaterId &&
                th.friendlyStrength < (desiredTheaterShares.get(th.id) || 0) * 0.7 &&
                th.friendlyStrength < Math.max(8_000, th.enemyStrength * 0.85)
            )
            .sort(
              (a, b) =>
                ((desiredTheaterShares.get(b.id) || 0) - b.friendlyStrength) -
                ((desiredTheaterShares.get(a.id) || 0) - a.friendlyStrength)
            )[0];
          if (starvedOther) {
            assignedTheaterId = starvedOther.id;
          }
        }
      }

      // First try: during Mop-Up or when rear army is strong, route directly onto an uncrowded PRIMARY enemy province in its theater via A*
      let dispatchedDirect = false;
      if (
        primaryEnemyRemainingProvinces.length > 0 &&
        (isMopUpPhase || liveRearStart.garrison >= 3500)
      ) {
        const theaterEnemies =
          hasMultiTheaters && assignedTheaterId !== undefined && theaterPlan
            ? primaryEnemyRemainingProvinces.filter(
                (ep) => theaterPlan.getTheaterId(ep.id) === assignedTheaterId
              )
            : primaryEnemyRemainingProvinces;
        const candidateEnemies =
          theaterEnemies.length > 0 ? theaterEnemies : primaryEnemyRemainingProvinces;

        const sortedPrimaryTargets = [...candidateEnemies]
          .filter((et) => {
            const alreadyIncoming = incomingPlayerTroopsByTarget[et.id] || 0;
            // Prevent 10 rear stacks from all piling onto the exact same enemy province
            return alreadyIncoming < Math.max(4_000, et.garrison * 1.8);
          })
          .sort(
            (a, b) =>
              sphericalDegDist(liveRearStart.centroid, a.centroid) -
              sphericalDegDist(liveRearStart.centroid, b.centroid)
          );
        for (const enemyTarget of sortedPrimaryTargets.slice(0, 3)) {
          if (
            liveRearStart.garrison <
            Math.max(minAiMarchTroops, enemyTarget.garrison * 0.85)
          ) {
            continue;
          }
          const routeToEnemy = findArmyRouteAStar({
            fromId: rear.id,
            toId: enemyTarget.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
            allowTargetWarDeclaration: false,
          });
          if (routeToEnemy.reachable && routeToEnemy.hops.length > 0) {
            dispatchMovement({
              fromId: rear.id,
              toId: enemyTarget.id,
              troops: moveTroops,
              hops: routeToEnemy.hops,
              isAttack: true,
            });
            summaryLabels.push(`${enemyTarget.name} cephe yürüyüşü`);
            dispatchedDirect = true;
            break;
          }
        }
      }
      if (dispatchedDirect) continue;

      // Second try: route rear reserve to the nearest under-saturated frontline province in its assigned theater
      let routedToFront = false;
      if (fallbackFrontTargets.length > 0) {
        const theaterFronts =
          hasMultiTheaters && assignedTheaterId !== undefined && theaterPlan
            ? fallbackFrontTargets.filter(
                (f) => theaterPlan.getTheaterId(f.id) === assignedTheaterId
              )
            : fallbackFrontTargets;
        const bestFront =
          pickBestFrontForRear(
            liveRearStart,
            theaterFronts.length > 0 ? theaterFronts : fallbackFrontTargets
          ) ||
          (theaterFronts.length > 0 && theaterFronts.length < fallbackFrontTargets.length
            ? pickBestFrontForRear(liveRearStart, fallbackFrontTargets)
            : null);
        if (bestFront) {
          dispatchMovement({
            fromId: rear.id,
            toId: bestFront.front.id,
            troops: moveTroops,
            hops: bestFront.hops,
            isAttack: false,
          });
          summaryLabels.push(`${bestFront.front.name} cephe ikmali`);
          routedToFront = true;
        }
      }
      if (routedToFront) continue;

      // Third try: Overseas/island enemy OR army stranded in a land-disconnected owned exclave
      const playerCoastalPorts = playerTerrIds
        .map((id) => workingTerritories[id])
        .filter((t): t is Territory =>
          Boolean(t && isTerritoryCoastal(t) && t.centroid)
        );

      if (isTerritoryCoastal(rear) && fallbackFrontTargets.length > 0) {
        const coastalFrontPort = playerCoastalPorts
          .filter(
            (p) =>
              p.id !== rear.id &&
              fallbackFrontTargets.some((f) => f.id === p.id) &&
              canCrossBySeaWithoutViolatingNeutralLand({
                fromCoords: rear.centroid,
                toCoords: p.centroid,
                fromId: rear.id,
                toId: p.id,
                moverNationId: playerNationId,
                territories: workingTerritories,
                nations,
                relations,
                wars,
                navalFleets,
              })
          )
          .sort(
            (a, b) =>
              sphericalDegDist(rear.centroid, a.centroid) -
              sphericalDegDist(rear.centroid, b.centroid)
          )[0];
        if (coastalFrontPort) {
          dispatchMovement({
            fromId: rear.id,
            toId: coastalFrontPort.id,
            troops: moveTroops,
            hops: [coastalFrontPort.id],
            isAttack: false,
            isNaval: true,
            fromCoords: rear.centroid,
          });
          summaryLabels.push(`${coastalFrontPort.name} deniz ikmali`);
          continue;
        }
      }

      if (!isTerritoryCoastal(rear) && playerCoastalPorts.length > 0) {
        const enemyRefCentroid =
          primaryEnemyRemainingProvinces[0]?.centroid ||
          strategicEnemyProvinces[0]?.centroid ||
          rear.centroid;
        const sortedPorts = [...playerCoastalPorts]
          .filter((p) => p.id !== rear.id)
          .sort(
            (a, b) =>
              sphericalDegDist(a.centroid, enemyRefCentroid) +
              sphericalDegDist(rear.centroid, a.centroid) * 0.5 -
              (sphericalDegDist(b.centroid, enemyRefCentroid) +
                sphericalDegDist(rear.centroid, b.centroid) * 0.5)
          );
        for (const port of sortedPorts.slice(0, 3)) {
          const portRoute = findArmyRouteAStar({
            fromId: rear.id,
            toId: port.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
            allowTargetWarDeclaration: false,
          });
          if (portRoute.reachable && portRoute.hops.length > 0) {
            dispatchMovement({
              fromId: rear.id,
              toId: port.id,
              troops: moveTroops,
              hops: portRoute.hops,
              isAttack: false,
            });
            summaryLabels.push(`${port.name} liman sevkiyatı`);
            break;
          }
        }
      }
    }
  }

  // =========================================================================
  // PRIORITY 4B: Mobilize Player Armies Stationed Inside Allied Cities (`stationedArmies`)
  // =========================================================================
  if (newMovements.length < maxTotalMoves) {
    for (const hostTerr of Object.values(workingTerritories)) {
      if (newMovements.length >= maxTotalMoves) break;
      if (
        !hostTerr ||
        hostTerr.ownerId === playerNationId ||
        busyOriginIds.has(hostTerr.id) ||
        !hostTerr.stationedArmies ||
        hostTerr.stationedArmies.length === 0
      ) {
        continue;
      }
      const playerStationed = hostTerr.stationedArmies.find(
        (st) => st.ownerId === playerNationId && st.troops >= minAiMarchTroops
      );
      if (!playerStationed) continue;

      const sendTroops = Math.floor(playerStationed.troops);
      const srcUnits = playerStationed.units || {
        infantry: sendTroops,
        armor: 0,
        airDrone: 0,
      };

      const candidateTargets = [
        ...strategicEnemyProvinces,
        ...allEnemyRemainingProvinces,
      ];
      const sortedEnemyTargets = [
        ...new Map(candidateTargets.map((t) => [t.id, t])).values(),
      ]
        .filter((et) => {
          const inc = incomingPlayerTroopsByTarget[et.id] || 0;
          return (
            sendTroops + inc >=
            Math.max(800, et.garrison * attackRatioThreshold)
          );
        })
        .sort(
          (a, b) =>
            sphericalDegDist(hostTerr.centroid, a.centroid) -
            sphericalDegDist(hostTerr.centroid, b.centroid)
        );

      let chosenRouteHops: string[] | null = null;
      let chosenTarget: Territory | null = null;
      let chosenIsAttack = false;

      for (const et of sortedEnemyTargets.slice(0, 6)) {
        const rt = findArmyRouteAStar({
          fromId: hostTerr.id,
          toId: et.id,
          moverNationId: playerNationId,
          territories: workingTerritories,
          nations,
          relations,
          wars,
          navalFleets,
          allowTargetWarDeclaration: false,
        });
        if (rt.reachable && rt.hops.length > 0) {
          chosenRouteHops = rt.hops;
          chosenTarget = et;
          chosenIsAttack = true;
          break;
        }
      }

      if (!chosenTarget && primaryFrontTargets.length > 0) {
        const nearestFront = [...primaryFrontTargets].sort(
          (a, b) =>
            sphericalDegDist(hostTerr.centroid, a.centroid) -
            sphericalDegDist(hostTerr.centroid, b.centroid)
        )[0];
        if (nearestFront) {
          const rt = findArmyRouteAStar({
            fromId: hostTerr.id,
            toId: nearestFront.id,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
            allowTargetWarDeclaration: false,
          });
          if (rt.reachable && rt.hops.length > 0) {
            chosenRouteHops = rt.hops;
            chosenTarget = nearestFront;
            chosenIsAttack = false;
          }
        }
      }

      if (chosenTarget && chosenRouteHops && chosenRouteHops.length > 0) {
        const nextStationed = hostTerr.stationedArmies.filter(
          (st) => st.ownerId !== playerNationId
        );
        workingTerritories[hostTerr.id] = {
          ...hostTerr,
          stationedArmies: nextStationed.length > 0 ? nextStationed : undefined,
        };
        busyOriginIds.add(hostTerr.id);
        incomingPlayerTroopsByTarget[chosenTarget.id] =
          (incomingPlayerTroopsByTarget[chosenTarget.id] || 0) + sendTroops;
        const firstHop = chosenRouteHops[0];
        const firstHopTerr = workingTerritories[firstHop];
        newMovements.push({
          id: `mv_ai_stn_${tick}_${hostTerr.id}_${chosenTarget.id}_${newMovements.length}`,
          ownerId: playerNationId,
          fromTerritoryId: hostTerr.id,
          toTerritoryId: firstHop,
          routeQueue: chosenRouteHops.slice(1),
          finalDestinationId: chosenTarget.id,
          troops: sendTroops,
          units: srcUnits,
          progress: 0,
          isAttack:
            chosenIsAttack &&
            Boolean(
              firstHopTerr &&
                firstHopTerr.ownerId !== playerNationId &&
                enemyIds.has(firstHopTerr.ownerId)
            ),
        });
        summaryLabels.push(`${chosenTarget.name} müttefik üs sevkiyatı`);
      }
    }
  }

  return { hasActivePrimaryLandFront: primaryFrontTargets.length > 0 };
}
