import type {
  ActiveBattle,
  ArmyMovement,
  Territory,
} from '../../types/game';
import { sphericalDegDist } from '../pathfindingEngine';

/**
 * Maximum geographic gap (in degrees) between two active frontline provinces
 * that still belong to the same operational theater (~550-600 km).
 * Keeps e.g. West Front (Thrace/Aegean) and East Front (Caucasus/Mesopotamia)
 * strictly separated so armies fight simultaneously instead of oscillating.
 */
export const THEATER_CLUSTER_DEG = 5.5;

/** Cross-theater relief distance below which nearby armies may still assist. */
export const LOCAL_CROSS_THEATER_ASSIST_DEG = 5.5;

export interface FrontTheater {
  id: number;
  frontPlayerIds: Set<string>;
  enemyTargetIds: Set<string>;
  centroid: [number, number];
  enemyStrength: number;
  friendlyStrength: number;
  hasPrimaryEnemy: boolean;
  hasActiveCrisis: boolean;
}

export interface PlayerTheaterPlan {
  theaters: FrontTheater[];
  provinceToTheaterId: Map<string, number>;
  getTheaterId: (territoryId: string) => number | undefined;
  getTheaterById: (theaterId: number) => FrontTheater | undefined;
  /**
   * Returns true if `donorId` belongs to a different active theater than `targetId`
   * and must stay on its own front rather than marching across the empire.
   */
  isTheaterLockedOut: (
    donorId: string,
    targetId: string,
    distDeg: number,
    donorIsFrontline: boolean
  ) => boolean;
  /**
   * Computes proportional target troop share per active theater based on enemy
   * presence, front width, and active crises (with a minimum floor per theater).
   */
  computeTheaterDesiredShares: (totalFriendlyPool: number) => Map<number, number>;
  /**
   * Updates live theater troop accounting when an order is dispatched mid-pass,
   * preventing multiple armies from all flooding one theater on the same tick.
   */
  recordTheaterDispatch: (fromId: string, toId: string, troops: number) => void;
}

function minDistToSet(
  coords: [number, number] | undefined,
  ids: Set<string>,
  territories: Record<string, Territory>
): number {
  if (!coords) return Infinity;
  let best = Infinity;
  for (const id of ids) {
    const t = territories[id];
    if (!t?.centroid) continue;
    const d = sphericalDegDist(coords, t.centroid);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Partitions all active war fronts into distinct geographic theaters (e.g. West Front,
 * East Front) and assigns every player and enemy province to its nearest theater.
 */
export function computePlayerFrontTheaters(params: {
  playerNationId: string;
  playerTerrIds: string[];
  workingTerritories: Record<string, Territory>;
  enemyIds: Set<string>;
  primaryEnemyIds: Set<string>;
  hasPrimaryEnemiesRemaining: boolean;
  battleMap: Map<string, ActiveBattle>;
  movements: ArmyMovement[];
}): PlayerTheaterPlan {
  const {
    playerNationId,
    playerTerrIds,
    workingTerritories,
    enemyIds,
    primaryEnemyIds,
    hasPrimaryEnemiesRemaining,
    battleMap,
    movements,
  } = params;

  const isRelevantEnemyProvince = (nb: Territory | undefined): nb is Territory => {
    if (!nb || nb.ownerId === playerNationId || !enemyIds.has(nb.ownerId)) {
      return false;
    }
    if (primaryEnemyIds.has(nb.ownerId)) return true;
    if (!hasPrimaryEnemiesRemaining) return true;
    // Secondary war allies with troops on our border or occupying our cores are active threats!
    return nb.garrison > 0 || nb.coreOwnerId === playerNationId || nb.rebelledFromOwnerId === playerNationId;
  };

  // 1. Collect active front player provinces (bordering active enemies, besieged, or in battle)
  const frontProvs: Territory[] = [];
  const frontSet = new Set<string>();
  for (const pId of playerTerrIds) {
    const t = workingTerritories[pId];
    if (!t || t.rebelHeld) continue;
    const hasCrisis = Boolean(t.siege || battleMap.has(pId));
    const bordersEnemy = t.neighbors.some((nId) =>
      isRelevantEnemyProvince(workingTerritories[nId])
    );
    if (hasCrisis || bordersEnemy) {
      frontProvs.push(t);
      frontSet.add(pId);
    }
  }

  // Build quick neighbor-of-neighbor bridge check for clustering
  const sameFrontCluster = (a: Territory, b: Territory): boolean => {
    if (a.id === b.id) return true;
    if (a.neighbors.includes(b.id)) return true;
    // 1-province bridge (share any neighbor, friendly or enemy)
    for (const nId of a.neighbors) {
      if (b.neighbors.includes(nId)) return true;
    }
    if (a.centroid && b.centroid) {
      return sphericalDegDist(a.centroid, b.centroid) <= THEATER_CLUSTER_DEG;
    }
    return false;
  };

  // 2. Connected-component clustering into distinct FrontTheaters
  const visited = new Set<string>();
  const theaters: FrontTheater[] = [];
  const sortedFronts = [...frontProvs].sort((a, b) => a.id.localeCompare(b.id));

  for (const seed of sortedFronts) {
    if (visited.has(seed.id)) continue;
    const cluster: Territory[] = [];
    const queue: Territory[] = [seed];
    visited.add(seed.id);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      cluster.push(cur);
      for (const other of sortedFronts) {
        if (visited.has(other.id)) continue;
        if (sameFrontCluster(cur, other)) {
          visited.add(other.id);
          queue.push(other);
        }
      }
    }

    const frontPlayerIds = new Set<string>();
    const enemyTargetIds = new Set<string>();
    let sumLon = 0;
    let sumLat = 0;
    let coordCount = 0;
    let hasPrimaryEnemy = false;
    let hasActiveCrisis = false;

    for (const p of cluster) {
      frontPlayerIds.add(p.id);
      if (p.siege || battleMap.has(p.id)) {
        hasActiveCrisis = true;
      }
      if (p.centroid) {
        sumLon += p.centroid[0];
        sumLat += p.centroid[1];
        coordCount++;
      }
      for (const nId of p.neighbors) {
        const nb = workingTerritories[nId];
        if (isRelevantEnemyProvince(nb)) {
          enemyTargetIds.add(nb.id);
          if (primaryEnemyIds.has(nb.ownerId)) {
            hasPrimaryEnemy = true;
          }
        }
      }
    }

    let enemyStrength = 0;
    for (const eId of enemyTargetIds) {
      enemyStrength += workingTerritories[eId]?.garrison || 0;
    }
    for (const p of cluster) {
      if (p.siege && enemyIds.has(p.siege.attackerId)) {
        enemyStrength += p.siege.attackerTroops || 0;
      }
      const b = battleMap.get(p.id);
      if (b && b.defenderId === playerNationId) {
        enemyStrength += b.attackerTroops || 0;
      }
    }

    theaters.push({
      id: theaters.length,
      frontPlayerIds,
      enemyTargetIds,
      centroid:
        coordCount > 0 ? [sumLon / coordCount, sumLat / coordCount] : [0, 0],
      enemyStrength,
      friendlyStrength: 0,
      hasPrimaryEnemy,
      hasActiveCrisis,
    });
  }

  // 3. Assign every player province and enemy province to its nearest theater
  const provinceToTheaterId = new Map<string, number>();
  const theaterById = new Map<number, FrontTheater>();
  for (const th of theaters) {
    theaterById.set(th.id, th);
    for (const pId of th.frontPlayerIds) {
      provinceToTheaterId.set(pId, th.id);
    }
    for (const eId of th.enemyTargetIds) {
      if (!provinceToTheaterId.has(eId)) {
        provinceToTheaterId.set(eId, th.id);
      }
    }
  }

  if (theaters.length > 0) {
    const assignNearest = (t: Territory) => {
      if (provinceToTheaterId.has(t.id)) return;
      let bestId = theaters[0].id;
      let bestDist = Infinity;
      for (const th of theaters) {
        const d = minDistToSet(t.centroid, th.frontPlayerIds, workingTerritories);
        if (d < bestDist) {
          bestDist = d;
          bestId = th.id;
        }
      }
      provinceToTheaterId.set(t.id, bestId);
    };

    for (const pId of playerTerrIds) {
      const t = workingTerritories[pId];
      if (t) assignNearest(t);
    }
    for (const t of Object.values(workingTerritories)) {
      if (t && enemyIds.has(t.ownerId)) {
        assignNearest(t);
      }
    }

    // 4. Tally current friendly garrisons + active incoming movements per theater
    for (const pId of playerTerrIds) {
      const t = workingTerritories[pId];
      if (!t || t.rebelHeld || t.garrison <= 0) continue;
      const thId = provinceToTheaterId.get(pId);
      const th = thId !== undefined ? theaterById.get(thId) : undefined;
      if (th) th.friendlyStrength += t.garrison;
    }
    for (const mv of movements) {
      if (mv.ownerId !== playerNationId || mv.troops <= 0) continue;
      const destId = mv.finalDestinationId || mv.toTerritoryId;
      const thId = provinceToTheaterId.get(destId);
      const th = thId !== undefined ? theaterById.get(thId) : undefined;
      if (th) th.friendlyStrength += mv.troops;
    }
  }

  const getTheaterId = (territoryId: string): number | undefined =>
    provinceToTheaterId.get(territoryId);

  const getTheaterById = (theaterId: number): FrontTheater | undefined =>
    theaterById.get(theaterId);

  const isTheaterLockedOut = (
    donorId: string,
    targetId: string,
    distDeg: number,
    donorIsFrontline: boolean
  ): boolean => {
    if (theaters.length <= 1) return false;
    const donorThId = provinceToTheaterId.get(donorId);
    const targetThId = provinceToTheaterId.get(targetId);
    if (donorThId === undefined || targetThId === undefined || donorThId === targetThId) {
      return false;
    }
    if (distDeg <= LOCAL_CROSS_THEATER_ASSIST_DEG) {
      return false;
    }
    const donorTh = theaterById.get(donorThId);
    const targetTh = theaterById.get(targetThId);
    if (!donorTh || !targetTh) return false;

    // If donor's theater has no enemies and no crises left, armies are free to redeploy
    const donorHasActiveFront =
      donorTh.enemyTargetIds.size > 0 || donorTh.hasActiveCrisis;
    if (!donorHasActiveFront) return false;

    // NEVER pull an active frontline army from West to East while West still has enemies!
    if (donorIsFrontline) return true;

    // Interior reserves in a theater only cross over if their own theater has overwhelming surplus
    // AND the destination theater is genuinely under-strength.
    const donorNeed = Math.max(12_000, donorTh.enemyStrength * 1.6);
    const targetNeed = Math.max(10_000, targetTh.enemyStrength * 1.25);
    const donorHasHugeSurplus = donorTh.friendlyStrength > donorNeed * 1.5;
    const targetIsStarved = targetTh.friendlyStrength < targetNeed;
    return !(donorHasHugeSurplus && targetIsStarved);
  };

  const computeTheaterDesiredShares = (
    totalFriendlyPool: number
  ): Map<number, number> => {
    const shares = new Map<number, number>();
    if (theaters.length === 0 || totalFriendlyPool <= 0) return shares;

    const rawWeights = theaters.map((th) => {
      const baseEnemy = Math.max(4_000, th.enemyStrength);
      const frontWidthWeight = th.frontPlayerIds.size * 2_500;
      const primaryMult = th.hasPrimaryEnemy ? 1.2 : 0.85;
      const crisisBonus = th.hasActiveCrisis ? 5_000 : 0;
      return (baseEnemy + frontWidthWeight + crisisBonus) * primaryMult;
    });
    const totalWeight = rawWeights.reduce((s, w) => s + w, 0) || 1;

    // Enforce a minimum 22% floor per active theater (scaled if >4 theaters) so no front is starved
    const minShareRatio = Math.min(0.22, 0.8 / theaters.length);
    const adjusted = rawWeights.map((w) => Math.max(minShareRatio, w / totalWeight));
    const adjSum = adjusted.reduce((s, r) => s + r, 0) || 1;

    for (let i = 0; i < theaters.length; i++) {
      shares.set(
        theaters[i].id,
        Math.round((adjusted[i] / adjSum) * totalFriendlyPool)
      );
    }
    return shares;
  };

  const recordTheaterDispatch = (fromId: string, toId: string, troops: number) => {
    if (troops <= 0 || theaters.length === 0) return;
    const fromThId = provinceToTheaterId.get(fromId);
    const toThId = provinceToTheaterId.get(toId);
    if (fromThId === toThId) return;
    if (fromThId !== undefined) {
      const fTh = theaterById.get(fromThId);
      if (fTh) fTh.friendlyStrength = Math.max(0, fTh.friendlyStrength - troops);
    }
    if (toThId !== undefined) {
      const tTh = theaterById.get(toThId);
      if (tTh) tTh.friendlyStrength += troops;
    }
  };

  return {
    theaters,
    provinceToTheaterId,
    getTheaterId,
    getTheaterById,
    isTheaterLockedOut,
    computeTheaterDesiredShares,
    recordTheaterDispatch,
  };
}

export interface MegaStackSplitOrder {
  theaterId: number;
  troops: number;
}

/**
 * Computes proportional theater detachments when a large interior stack (>= 20K)
 * must reinforce multiple active fronts (e.g. a 400K army in central Anatolia
 * during a simultaneous West + East war).
 */
export function planMegaStackTheaterColumns(params: {
  theaterPlan: PlayerTheaterPlan;
  rearTheaterId: number | undefined;
  moveTroops: number;
  desiredShares: Map<number, number>;
}): MegaStackSplitOrder[] {
  const { theaterPlan, rearTheaterId, moveTroops, desiredShares } = params;
  if (theaterPlan.theaters.length < 2 || moveTroops < 20_000) return [];

  const homeTh =
    rearTheaterId !== undefined
      ? theaterPlan.getTheaterById(rearTheaterId)
      : undefined;
  const homeDesired =
    rearTheaterId !== undefined ? desiredShares.get(rearTheaterId) || 0 : 0;
  // Never strip a home theater that does not yet enjoy comfortable advantage over its own enemies
  const homeFloor = homeTh
    ? Math.max(homeDesired * 0.85, homeTh.enemyStrength * 1.35, 10_000)
    : 0;
  if (homeTh && homeTh.friendlyStrength <= homeFloor + 4_000) return [];

  // Only split into another theater if that theater is genuinely under-defended against
  // its enemies (or nearly empty) as well as below its proportional share.
  const needyTheaters = theaterPlan.theaters
    .filter((th) => {
      const desired = desiredShares.get(th.id) || 0;
      const underProportional = th.friendlyStrength < desired * 0.72;
      const underEnemyDemand =
        th.friendlyStrength < Math.max(10_000, th.enemyStrength * 1.35);
      return underProportional && (th.id === rearTheaterId || underEnemyDemand);
    })
    .sort((a, b) => {
      const defA = (desiredShares.get(a.id) || 0) - a.friendlyStrength;
      const defB = (desiredShares.get(b.id) || 0) - b.friendlyStrength;
      return defB - defA;
    });

  if (!needyTheaters.some((th) => th.id !== rearTheaterId)) return [];

  const orders: MegaStackSplitOrder[] = [];
  let remaining = moveTroops;

  for (const th of needyTheaters) {
    if (remaining < 8_000) break;
    const desired = desiredShares.get(th.id) || 0;
    const deficit = Math.max(0, desired - th.friendlyStrength);
    if (deficit < 3_000) continue;

    const maxSafeTransfer =
      th.id !== rearTheaterId && homeTh
        ? Math.max(
            0,
            Math.min(remaining, Math.round(homeTh.friendlyStrength - homeFloor))
          )
        : remaining;

    const columnTroops = Math.min(
      remaining,
      Math.min(deficit, maxSafeTransfer)
    );
    if (columnTroops < 4_000) continue;
    orders.push({ theaterId: th.id, troops: columnTroops });
    remaining -= columnTroops;
  }

  return orders;
}

