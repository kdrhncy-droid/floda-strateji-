import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import { computeOffshorePortAnchor } from '../navalFleetEngine';
import { resolveSeaRegionName } from '../core/combatAndNavalCalc';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  doesSeaLegIntersectLandMassBarrier,
  findNavalSeaRoute,
} from '../pathfindingEngine';

export const NAVAL_ENGAGEMENT_RANGE_DEG = 4.2;
export const NAVAL_SAFE_RETREAT_CLEARANCE_DEG = 5.2;
export const NAVAL_RETREAT_IMMUNITY_DAYS = 14;
export const NAVAL_POST_ARRIVAL_GRACE_DAYS = 4;

/**
 * Returns true while a defeated fleet is actively retreating to safety or still
 * inside its post-battle disengagement grace window, preventing instant re-engagement ping-pong.
 */
export function isFleetProtectedFromNavalEngagement(
  fleet: NavalFleet | undefined | null,
  currentTick: number
): boolean {
  if (!fleet) return true;
  if (fleet.isRetreating && Boolean(fleet.movingToCoords)) return true;
  return (fleet.retreatImmunityUntilTick ?? 0) > currentTick;
}

/**
 * Computes a water-routed safe retreat plan for a fleet defeated in a naval battle.
 * Prefers friendly coastal ports outside the enemy fleet's engagement radius, falling back
 * to open-water disengagement away from the victor if all owned ports are under enemy guns.
 */
export function planDefeatedFleetRetreat(params: {
  loserFleet: NavalFleet;
  winnerCoords: [number, number];
  nextTick: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): NavalFleet {
  const {
    loserFleet,
    winnerCoords,
    nextTick,
    territories,
    nations,
    relations,
    wars,
  } = params;

  const immunityUntil = nextTick + NAVAL_RETREAT_IMMUNITY_DAYS;
  const ralliedMorale = Math.max(18, loserFleet.morale);

  const ownedPorts = Object.values(territories)
    .filter(
      (t): t is Territory =>
        Boolean(t && t.ownerId === loserFleet.ownerId && !t.isOccupied && isTerritoryCoastal(t))
    )
    .map((port) => {
      const anchor = computeOffshorePortAnchor(port, territories);
      const enemyDist = Math.hypot(
        anchor[0] - winnerCoords[0],
        anchor[1] - winnerCoords[1]
      );
      const selfDist = Math.hypot(
        anchor[0] - loserFleet.coords[0],
        anchor[1] - loserFleet.coords[1]
      );
      return {
        port,
        anchor,
        enemyDist,
        selfDist,
        isSafe: enemyDist >= NAVAL_SAFE_RETREAT_CLEARANCE_DEG,
        isHome: port.id === loserFleet.homePortTerritoryId,
        hasShipyard: (port.buildings?.shipyard || 0) >= 1,
      };
    });

  // 1. Prioritize coastal ports outside enemy engagement range; prefer home port if safe, then nearest shipyard/port
  ownedPorts.sort((a, b) => {
    if (a.isSafe !== b.isSafe) return a.isSafe ? -1 : 1;
    if (a.isSafe && a.isHome !== b.isHome) return a.isHome ? -1 : 1;
    if (a.hasShipyard !== b.hasShipyard) return a.hasShipyard ? -1 : 1;
    return a.selfDist - b.selfDist;
  });

  for (const cand of ownedPorts) {
    if (!cand.isSafe) break;
    if (cand.selfDist <= 0.35) {
      return {
        ...loserFleet,
        homePortTerritoryId: cand.port.id,
        morale: ralliedMorale,
        movingToCoords: undefined,
        moveFromCoords: undefined,
        seaWaypoints: undefined,
        moveProgress: undefined,
        targetSeaName: undefined,
        isRetreating: undefined,
        retreatImmunityUntilTick: immunityUntil,
      };
    }
    const route = findNavalSeaRoute({
      fromCoords: loserFleet.coords,
      toCoords: cand.anchor,
      fromId: loserFleet.homePortTerritoryId,
      toId: cand.port.id,
      moverNationId: loserFleet.ownerId,
      territories,
      nations,
      relations,
      wars,
    });
    if (route && route.length > 0) {
      const [firstLeg, ...rest] = route;
      return {
        ...loserFleet,
        homePortTerritoryId: cand.port.id,
        morale: ralliedMorale,
        moveFromCoords: [...loserFleet.coords] as [number, number],
        movingToCoords: [...firstLeg] as [number, number],
        seaWaypoints: rest.length > 0 ? rest : undefined,
        moveProgress: 0,
        targetSeaName: `${resolveSeaRegionName(cand.anchor)} (${cand.port.name})`,
        isRetreating: true,
        retreatImmunityUntilTick: immunityUntil,
      };
    }
  }

  // 2. If all owned ports sit inside enemy engagement range or are strait-blocked, disengage to open water away from enemy
  const dx = loserFleet.coords[0] - winnerCoords[0];
  const dy = loserFleet.coords[1] - winnerCoords[1];
  const baseAngle =
    dx * dx + dy * dy > 1e-4 ? Math.atan2(dy, dx) : Math.PI * 0.75;
  const escapeOffsets = [0, 0.55, -0.55, 1.15, -1.15, 1.8, -1.8, Math.PI];

  for (const offset of escapeOffsets) {
    const angle = baseAngle + offset;
    const candLon = Math.max(
      -177,
      Math.min(177, Number((winnerCoords[0] + Math.cos(angle) * 6.0).toFixed(3)))
    );
    const candLat = Math.max(
      -66,
      Math.min(74, Number((winnerCoords[1] + Math.sin(angle) * 6.0).toFixed(3)))
    );
    const escapePt: [number, number] = [candLon, candLat];
    if (doesSeaLegIntersectLandMassBarrier(loserFleet.coords, escapePt)) continue;
    const route = findNavalSeaRoute({
      fromCoords: loserFleet.coords,
      toCoords: escapePt,
      fromId: loserFleet.homePortTerritoryId,
      moverNationId: loserFleet.ownerId,
      territories,
      nations,
      relations,
      wars,
    });
    if (route && route.length > 0) {
      const [firstLeg, ...rest] = route;
      return {
        ...loserFleet,
        morale: ralliedMorale,
        moveFromCoords: [...loserFleet.coords] as [number, number],
        movingToCoords: [...firstLeg] as [number, number],
        seaWaypoints: rest.length > 0 ? rest : undefined,
        moveProgress: 0,
        targetSeaName: `${resolveSeaRegionName(escapePt)} (Ricat)`,
        isRetreating: true,
        retreatImmunityUntilTick: immunityUntil,
      };
    }
  }

  // 3. Last resort fallback: sail toward any reachable owned port with immunity window
  for (const cand of ownedPorts) {
    const route = findNavalSeaRoute({
      fromCoords: loserFleet.coords,
      toCoords: cand.anchor,
      fromId: loserFleet.homePortTerritoryId,
      toId: cand.port.id,
      moverNationId: loserFleet.ownerId,
      territories,
      nations,
      relations,
      wars,
    });
    if (route && route.length > 0) {
      const [firstLeg, ...rest] = route;
      return {
        ...loserFleet,
        homePortTerritoryId: cand.port.id,
        morale: ralliedMorale,
        moveFromCoords: [...loserFleet.coords] as [number, number],
        movingToCoords: [...firstLeg] as [number, number],
        seaWaypoints: rest.length > 0 ? rest : undefined,
        moveProgress: 0,
        targetSeaName: `${resolveSeaRegionName(cand.anchor)} (${cand.port.name})`,
        isRetreating: true,
        retreatImmunityUntilTick: immunityUntil,
      };
    }
  }

  return {
    ...loserFleet,
    morale: ralliedMorale,
    isRetreating: undefined,
    retreatImmunityUntilTick: nextTick + 6,
  };
}
