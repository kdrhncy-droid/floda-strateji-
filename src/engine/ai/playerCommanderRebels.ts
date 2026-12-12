import type {
  ActiveBattle,
  ActiveWar,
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
import { checkStraitMilitaryBlockade } from '../straitsAndTradeEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import { computeTerrainDefenseMultiplier } from './playerCommanderCombatHelpers';

export interface PlayerCommanderRebelInput {
  playerNationId: string;
  playerTerrIds: string[];
  rebelHeldPlayerProvinces: Territory[];
  workingTerritories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  maxTotalMoves: number;
  minSendable: number;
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
 * Priority 1b (Ülkesiz/Barışsız İsyan Bastırma): Crushes rebel-held home provinces
 * in both peacetime and wartime via adjacent strike, pincer, multi-hop inland A*,
 * or coastal/amphibious expedition.
 */
export function runPlayerCommanderRebelSuppression(
  input: PlayerCommanderRebelInput
): void {
  const {
    playerNationId,
    playerTerrIds,
    rebelHeldPlayerProvinces,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    maxTotalMoves,
    minSendable,
    busyOriginIds,
    battleMap,
    incomingPlayerTroopsByTarget,
    newMovements,
    summaryLabels,
    getReserveForProvince,
    dispatchMovement,
  } = input;

  if (
    rebelHeldPlayerProvinces.length === 0 ||
    newMovements.length >= maxTotalMoves
  ) {
    return;
  }

  const sortedRebels = [...rebelHeldPlayerProvinces].sort(
    (a, b) => (a.garrison || 0) - (b.garrison || 0)
  );

  for (const rebelTerr of sortedRebels) {
    if (newMovements.length >= maxTotalMoves) break;
    const rebelId = rebelTerr.id;
    const currentIncoming = incomingPlayerTroopsByTarget[rebelId] || 0;

    // Skip if our suppression siege is already wrapping up an empty garrison
    if (
      rebelTerr.siege?.attackerId === playerNationId &&
      rebelTerr.garrison <= 350 &&
      rebelTerr.siege.attackerTroops >= 600
    ) {
      continue;
    }
    // Skip if we are already fighting an advantageous battle against the rebels
    const activeRebelBattle = battleMap.get(rebelId);
    if (
      activeRebelBattle &&
      activeRebelBattle.attackerId === playerNationId &&
      activeRebelBattle.attackerTroops + currentIncoming >=
        Math.max(1200, activeRebelBattle.defenderTroops * 1.15)
    ) {
      continue;
    }

    // Rebels fight at 0.72 quality vs regular troops; ensure decisive edge
    const rebelEffDef =
      Math.max(400, rebelTerr.garrison) *
      computeTerrainDefenseMultiplier(rebelTerr) *
      0.78;
    const desiredTotal = Math.max(2000, Math.round(rebelEffDef * 1.2));
    if (currentIncoming >= desiredTotal) {
      continue;
    }

    // 1b-A: Check adjacent non-rebel player provinces first (single decisive strike or coordinated pincer)
    const adjDonors = rebelTerr.neighbors
      .map((nId) => workingTerritories[nId])
      .filter((src): src is Territory => {
        if (
          !src ||
          src.ownerId !== playerNationId ||
          src.rebelHeld ||
          busyOriginIds.has(src.id) ||
          src.siege ||
          battleMap.has(src.id)
        ) {
          return false;
        }
        const straitCheck = checkStraitMilitaryBlockade({
          fromId: src.id,
          toId: rebelId,
          moverNationId: playerNationId,
          territories: workingTerritories,
          wars,
        });
        return !straitCheck.blocked;
      })
      .map((src) => ({
        terr: src,
        sendable: Math.floor(src.garrison - getReserveForProvince(src, rebelId)),
      }))
      .filter((d) => d.sendable >= Math.max(500, minSendable))
      .sort((a, b) => b.sendable - a.sendable);

    const bestSingleAdj = adjDonors[0];
    if (
      bestSingleAdj &&
      bestSingleAdj.sendable + currentIncoming >=
        Math.max(1200, Math.round(rebelEffDef * 1.05))
    ) {
      dispatchMovement({
        fromId: bestSingleAdj.terr.id,
        toId: rebelId,
        troops: bestSingleAdj.sendable,
        hops: [rebelId],
        isAttack: true,
      });
      summaryLabels.push(`${rebelTerr.name} isyan bastırma`);
      continue;
    }

    const adjCombined = adjDonors.reduce((sum, d) => sum + d.sendable, 0);
    if (
      adjDonors.length >= 2 &&
      adjCombined + currentIncoming >=
        Math.max(1200, Math.round(rebelEffDef * 1.0))
    ) {
      let dispatched = 0;
      for (const donor of adjDonors) {
        if (newMovements.length >= maxTotalMoves) break;
        if ((incomingPlayerTroopsByTarget[rebelId] || 0) >= desiredTotal) break;
        dispatchMovement({
          fromId: donor.terr.id,
          toId: rebelId,
          troops: donor.sendable,
          hops: [rebelId],
          isAttack: true,
        });
        dispatched++;
      }
      if (dispatched > 0) {
        summaryLabels.push(`${rebelTerr.name} kıskaçla isyan bastırma`);
        continue;
      }
    }

    // 1b-B: Multi-hop inland reinforcement via A* from nearest idle non-rebel player armies
    const inlandDonors = playerTerrIds
      .filter((id) => id !== rebelId)
      .map((id) => workingTerritories[id])
      .filter((src): src is Territory => {
        if (
          !src ||
          src.rebelHeld ||
          busyOriginIds.has(src.id) ||
          src.siege ||
          battleMap.has(src.id)
        ) {
          return false;
        }
        return (
          Math.floor(src.garrison - getReserveForProvince(src)) >=
          Math.max(500, minSendable)
        );
      })
      .map((src) => ({
        terr: src,
        sendable: Math.floor(src.garrison - getReserveForProvince(src)),
        dist: sphericalDegDist(src.centroid, rebelTerr.centroid),
      }))
      .sort((a, b) => a.dist - b.dist || b.sendable - a.sendable);

    const reachableInland: Array<{
      terr: Territory;
      sendable: number;
      hops: string[];
    }> = [];
    let reachablePoolTroops = incomingPlayerTroopsByTarget[rebelId] || 0;
    const minRequiredPool = Math.max(1200, Math.round(rebelEffDef * 1.0));

    for (const d of inlandDonors.slice(0, 8)) {
      const route = findArmyRouteAStar({
        fromId: d.terr.id,
        toId: rebelId,
        moverNationId: playerNationId,
        territories: workingTerritories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration: false,
      });
      if (!route.reachable || route.hops.length === 0) continue;
      reachableInland.push({
        terr: d.terr,
        sendable: d.sendable,
        hops: route.hops,
      });
      reachablePoolTroops += d.sendable;
      if (d.sendable >= minRequiredPool || reachablePoolTroops >= desiredTotal) {
        break;
      }
    }

    if (reachableInland.length > 0 && reachablePoolTroops >= minRequiredPool) {
      let dispatched = 0;
      for (const donor of reachableInland) {
        if (newMovements.length >= maxTotalMoves) break;
        if ((incomingPlayerTroopsByTarget[rebelId] || 0) >= desiredTotal) break;
        dispatchMovement({
          fromId: donor.terr.id,
          toId: rebelId,
          troops: donor.sendable,
          hops: donor.hops,
          isAttack: true,
        });
        dispatched++;
      }
      if (dispatched > 0) {
        summaryLabels.push(`${rebelTerr.name} isyan seferi`);
        continue;
      }
    }

    // 1b-C: Coastal / Overseas rebel suppression if rebel province is coastal & land-unreachable
    if (isTerritoryCoastal(rebelTerr)) {
      const coastalDonor = playerTerrIds
        .filter((id) => id !== rebelId)
        .map((id) => workingTerritories[id])
        .filter((src): src is Territory => {
          if (
            !src ||
            src.rebelHeld ||
            busyOriginIds.has(src.id) ||
            src.siege ||
            battleMap.has(src.id) ||
            !isTerritoryCoastal(src)
          ) {
            return false;
          }
          const sendable = Math.floor(src.garrison - getReserveForProvince(src));
          if (sendable + currentIncoming < minRequiredPool) return false;
          return canCrossBySeaWithoutViolatingNeutralLand({
            fromCoords: src.centroid,
            toCoords: rebelTerr.centroid,
            fromId: src.id,
            toId: rebelId,
            moverNationId: playerNationId,
            territories: workingTerritories,
            nations,
            relations,
            wars,
            navalFleets,
          });
        })
        .map((src) => ({
          terr: src,
          sendable: Math.floor(src.garrison - getReserveForProvince(src)),
          dist: sphericalDegDist(src.centroid, rebelTerr.centroid),
        }))
        .sort((a, b) => a.dist - b.dist || b.sendable - a.sendable)[0];

      if (coastalDonor) {
        dispatchMovement({
          fromId: coastalDonor.terr.id,
          toId: rebelId,
          troops: coastalDonor.sendable,
          hops: [rebelId],
          isAttack: true,
          isNaval: true,
          fromCoords: coastalDonor.terr.centroid,
        });
        summaryLabels.push(`${rebelTerr.name} denizden isyan bastırma`);
      }
    }
  }
}
