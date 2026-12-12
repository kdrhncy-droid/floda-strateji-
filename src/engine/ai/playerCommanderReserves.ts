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
  getReserveForProvince: (terr: Territory, targetToExcludeId?: string) => number;
  dispatchMovement: (params: {
    fromId: string;
    toId: string;
    troops: number;
    hops: string[];
    isAttack: boolean;
    isNaval?: boolean;
    fromCoords?: [number, number];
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
    getReserveForProvince,
    dispatchMovement,
  } = input;

  // =========================================================================
  // PRIORITY 4: March 100% of Idle Interior Reserves & Fresh Recruits to the Active Frontline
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

  const fallbackFrontTargets =
    primaryFrontTargets.length > 0
      ? primaryFrontTargets
      : playerTerrIds
          .map((id) => workingTerritories[id])
          .filter((t): t is Territory => {
            if (!t) return false;
            return t.neighbors.some((nId) => {
              const nb = workingTerritories[nId];
              return Boolean(
                nb &&
                  nb.ownerId !== playerNationId &&
                  enemyIds.has(nb.ownerId) &&
                  nb.garrison > 0
              );
            });
          })
          .sort((a, b) => a.garrison - b.garrison);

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

    for (const rear of idleInteriorReserves.slice(
      0,
      stance === 'AGGRESSIVE' ? 5 : 4
    )) {
      if (newMovements.length >= maxTotalMoves) break;
      const moveTroops = Math.floor(rear.garrison - getReserveForProvince(rear));
      if (moveTroops < minAiMarchTroops) continue;

      // First try: during Mop-Up or when rear army is strong, route directly onto the nearest PRIMARY enemy province via A*
      let dispatchedDirect = false;
      if (
        primaryEnemyRemainingProvinces.length > 0 &&
        (isMopUpPhase || rear.garrison >= 3500)
      ) {
        const sortedPrimaryTargets = [...primaryEnemyRemainingProvinces].sort(
          (a, b) =>
            sphericalDegDist(rear.centroid, a.centroid) -
            sphericalDegDist(rear.centroid, b.centroid)
        );
        for (const enemyTarget of sortedPrimaryTargets.slice(0, 3)) {
          if (
            rear.garrison <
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

      // Second try: route 100% of rear reserve to the nearest active frontline province
      let routedToFront = false;
      if (fallbackFrontTargets.length > 0) {
        const sortedFronts = [...fallbackFrontTargets].sort((a, b) => {
          const distA = sphericalDegDist(rear.centroid, a.centroid);
          const distB = sphericalDegDist(rear.centroid, b.centroid);
          return distA - distB + (a.garrison - b.garrison) * 0.0002;
        });
        for (const bestFront of sortedFronts.slice(0, 3)) {
          if (!bestFront || bestFront.id === rear.id) continue;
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
            dispatchMovement({
              fromId: rear.id,
              toId: bestFront.id,
              troops: moveTroops,
              hops: route.hops,
              isAttack: false,
            });
            summaryLabels.push(`${bestFront.name} cephe ikmali`);
            routedToFront = true;
            break;
          }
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
