import type { ArmyMovement, Nation, Territory, UnitComposition } from '../../types/game';

/**
 * v1.7.0 — AoH3 Geri Çekilme & İnsan Gücüyle Alay Toparlanması
 *
 * A beaten land army no longer teleports home. It turns into a *retreating* stack that
 * physically marches back to the nearest friendly province while being rebuilt from the
 * nation's Manpower pool:
 *   - survivors after the defeat ........ the actual remaining combat troops
 *   - regiment recovery ceiling .......... 55–60% of the pre-battle strength
 *   - caught while retreating (field) .... a further battle causes casualties
 *   - destination lost before arrival .... complete destruction
 */
export const RETREAT_SURVIVOR_RATIO_MIN = 0.2;
export const RETREAT_SURVIVOR_RATIO_MAX = 0.25;
export const RETREAT_RECOVER_TARGET_RATIO = 0.575; // mid of 55–60%
/** Share of the remaining recovery gap refilled per day on homeland soil (gradual pacing). */
export const RETREAT_RECOVER_GAP_RATE_PER_DAY = 0.14;
export const RETREAT_RECOVER_FLAT_RATE_PER_DAY = 0.02;
/** Minimum 5 surviving soldiers required to form a retreating stack; fewer than 5 are annihilated. */
export const RETREAT_MIN_SURVIVORS = 5;
/** Fraction of the nation's manpower pool a single retreating stack may drain per day at most. */
export const RETREAT_MAX_MANPOWER_SHARE_PER_DAY = 0.04;
/** Share of daily manpower generation (monthlyManpower / 30) channeled per day into homeland regiment recovery. */
export const RETREAT_MONTHLY_MANPOWER_PACE_MULT = 1.25;

/** The weaker the loser was relative to the winner, the closer survivors are to 20%. */
export function computeRetreatSurvivorRatio(loserPower: number, winnerPower: number): number {
  const ratio = loserPower / Math.max(1, winnerPower);
  // ratio 0 → 0.20, ratio 1 → 0.25 (clamped)
  const t = Math.max(0, Math.min(1, ratio));
  return RETREAT_SURVIVOR_RATIO_MIN + (RETREAT_SURVIVOR_RATIO_MAX - RETREAT_SURVIVOR_RATIO_MIN) * t;
}

export function computeRetreatRecoverTarget(originalTroops: number): number {
  // A surviving regiment can rebuild to 1,000, but never beyond its original size.
  return Math.max(RETREAT_MIN_SURVIVORS, Math.min(Math.round(originalTroops),
    Math.max(1000, Math.round(originalTroops * RETREAT_RECOVER_TARGET_RATIO))));
}

const isLandRetreatStep = (aId: string, bId: string): boolean =>
  aId.startsWith('isl_') === bId.startsWith('isl_');

/**
 * Picks the nearest safe friendly rear province a beaten army retreats to:
 * 1) Origin province if safe homeland
 * 2) Immediate safe homeland neighbor of the battle/origin (preferring rear non-frontline)
 * 3) Nearest land-connected safe homeland province via BFS (preferring rear provinces behind the front)
 * 4) Nearest land-connected safe controlled rear province (including safely occupied rear cities)
 * 5) Capital if safe homeland (when completely land-disconnected)
 * 6) Closest safe homeland / controlled soil anywhere
 */
export function findRetreatDestination(params: {
  ownerId: string;
  territories: Record<string, Territory>;
  nation: Nation | undefined;
  fromTerritoryId?: string;
  battleTerritoryId?: string;
}): Territory | null {
  const { ownerId, territories, nation, fromTerritoryId, battleTerritoryId } = params;
  if (!ownerId) return null;
  const isSafeHome = (t: Territory | undefined): t is Territory =>
    Boolean(t && t.ownerId === ownerId && !t.isOccupied && !t.siege && !t.rebelHeld);
  const isSafeControlled = (t: Territory | undefined): t is Territory =>
    Boolean(t && t.ownerId === ownerId && !t.siege && !t.rebelHeld);
  const hasForeignNeighbor = (t: Territory): boolean =>
    (t.neighbors ?? []).some((nId) => {
      const nb = territories[nId];
      return Boolean(nb && nb.ownerId !== ownerId);
    });
  const centroidOf = (t: Territory): [number, number] =>
    Array.isArray(t?.centroid) && t.centroid.length >= 2
      ? [t.centroid[0], t.centroid[1]]
      : [0, 0];
  const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const pickBest = (anchor: Territory | undefined, pool: Territory[]): Territory => {
    if (pool.length === 1) return pool[0];
    const ac = centroidOf(anchor as Territory);
    const rear = pool.filter((t) => !hasForeignNeighbor(t));
    const preferred = rear.length > 0 ? rear : pool;
    return [...preferred].sort((a, b) => dist(centroidOf(a), ac) - dist(centroidOf(b), ac))[0];
  };

  const origin = fromTerritoryId ? territories[fromTerritoryId] : undefined;
  if (isSafeHome(origin)) return origin;

  const battle = battleTerritoryId ? territories[battleTerritoryId] : undefined;
  const anchor = battle ?? origin;
  const immediateHome: Territory[] = [];
  for (const nbId of anchor?.neighbors ?? []) {
    const nb = territories[nbId];
    if (isSafeHome(nb)) immediateHome.push(nb);
  }
  if (immediateHome.length > 0) return pickBest(anchor, immediateHome);

  // Land-connected BFS through safe controlled provinces (e.g., Syria/Lebanon -> Adana/Ayintab)
  if (anchor) {
    const MAX_BFS_DEPTH = 8;
    const visited = new Set<string>([anchor.id]);
    const queue: Array<{ terr: Territory; depth: number }> = [];
    for (const nbId of anchor.neighbors ?? []) {
      const nb = territories[nbId];
      if (!nb || visited.has(nb.id) || !isLandRetreatStep(anchor.id, nb.id)) continue;
      if (isSafeControlled(nb)) {
        visited.add(nb.id);
        queue.push({ terr: nb, depth: 1 });
      }
    }
    const homeReached: Array<{ terr: Territory; depth: number }> = [];
    const rearControlled: Array<{ terr: Territory; depth: number }> = [];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (isSafeHome(cur.terr)) homeReached.push(cur);
      else rearControlled.push(cur);
      if (cur.depth >= MAX_BFS_DEPTH) continue;
      for (const nbId of cur.terr.neighbors ?? []) {
        const nb = territories[nbId];
        if (!nb || visited.has(nb.id) || !isLandRetreatStep(cur.terr.id, nb.id)) continue;
        if (isSafeControlled(nb)) {
          visited.add(nb.id);
          queue.push({ terr: nb, depth: cur.depth + 1 });
        }
      }
    }
    if (homeReached.length > 0) {
      const minDepth = homeReached[0].depth;
      const nearby = homeReached.filter((h) => h.depth <= minDepth + 1).map((h) => h.terr);
      return pickBest(anchor, nearby);
    }
    if (rearControlled.length > 0) {
      const safeBehindFront = rearControlled.filter((c) => !hasForeignNeighbor(c.terr));
      if (safeBehindFront.length > 0) {
        const minRearDepth = safeBehindFront[0].depth;
        const nearbyRear = safeBehindFront
          .filter((c) => c.depth <= minRearDepth + 1)
          .map((c) => c.terr);
        return pickBest(anchor, nearbyRear);
      }
      return pickBest(anchor, rearControlled.slice(0, 4).map((c) => c.terr));
    }
  }

  const capital = nation?.capitalTerritoryId ? territories[nation.capitalTerritoryId] : undefined;
  if (isSafeHome(capital)) return capital;

  const ownHome = Object.values(territories).filter(isSafeHome);
  if (ownHome.length > 0) return pickBest(anchor, ownHome);

  const ownControlled = Object.values(territories).filter(
    (t) => isSafeControlled(t) && t.id !== battleTerritoryId
  );
  if (ownControlled.length === 0) return null;
  return pickBest(anchor, ownControlled);
}

/** Finds a physical land-only hop path through safe controlled provinces for a retreating stack. */
export function findRetreatLandRoute(params: {
  fromTerritoryId: string;
  destinationId: string;
  ownerId: string;
  territories: Record<string, Territory>;
}): string[] | null {
  const { fromTerritoryId, destinationId, ownerId, territories } = params;
  if (!fromTerritoryId || !destinationId || fromTerritoryId === destinationId) return null;
  const start = territories[fromTerritoryId];
  const dest = territories[destinationId];
  if (!start || !dest) return null;
  if ((start.neighbors ?? []).includes(destinationId) && isLandRetreatStep(fromTerritoryId, destinationId)) {
    return [destinationId];
  }

  const visited = new Set<string>([fromTerritoryId]);
  const parent: Record<string, string> = {};
  const queue: string[] = [fromTerritoryId];
  let head = 0;
  while (head < queue.length && visited.size < 200) {
    const curId = queue[head++];
    const cur = territories[curId];
    if (!cur) continue;
    for (const nbId of cur.neighbors ?? []) {
      if (visited.has(nbId) || !isLandRetreatStep(curId, nbId)) continue;
      const nb = territories[nbId];
      if (!nb) continue;
      const traversable =
        nbId === destinationId || (nb.ownerId === ownerId && !nb.siege && !nb.rebelHeld);
      if (!traversable) continue;
      visited.add(nbId);
      parent[nbId] = curId;
      if (nbId === destinationId) {
        const hops: string[] = [];
        let node = destinationId;
        while (node && node !== fromTerritoryId) {
          hops.push(node);
          node = parent[node];
        }
        hops.reverse();
        return hops;
      }
      queue.push(nbId);
    }
  }
  return null;
}

export interface RetreatStackDraft {
  ownerId: string;
  troops: number;
  units: UnitComposition;
  originalTroops: number;
}

/** Builds the retreating ArmyMovement for a beaten stack (returns null when nothing survives). */
export function createRetreatMovement(params: {
  beaten: RetreatStackDraft;
  destination: Territory;
  fromTerritoryId: string;
  id: string;
  territories?: Record<string, Territory>;
}): ArmyMovement | null {
  const { beaten, destination, fromTerritoryId, id, territories } = params;
  const survivors = Math.max(0, Math.round(beaten.troops));
  if (survivors < RETREAT_MIN_SURVIVORS) return null;
  const landHops = territories
    ? findRetreatLandRoute({
        fromTerritoryId,
        destinationId: destination.id,
        ownerId: beaten.ownerId,
        territories,
      })
    : null;
  const firstHopId = landHops && landHops.length > 0 ? landHops[0] : destination.id;
  const remainingQueue = landHops && landHops.length > 1 ? landHops.slice(1) : undefined;
  return {
    id,
    ownerId: beaten.ownerId,
    fromTerritoryId,
    toTerritoryId: firstHopId,
    ...(remainingQueue ? { routeQueue: remainingQueue, finalDestinationId: destination.id } : {}),
    troops: survivors,
    units: beaten.units,
    progress: 0,
    isAttack: false,
    isRetreating: true,
    retreatOriginalTroops: Math.round(beaten.originalTroops),
    retreatRecoverTarget: computeRetreatRecoverTarget(beaten.originalTroops),
  };
}

/**
 * Applies one day of homeland regiment recovery: returns the reinforced stack + the manpower it consumed
 * (0 when the stack is already at its ceiling or the nation has no manpower left).
 * When `monthlyManpower` (or `dailyManpower`) is provided, daily refill speed is paced by the nation's
 * monthly manpower generation rate so armies recover gradually on friendly territory.
 */
export function applyRegimentRecoveryDay(params: {
  troops: number;
  units: UnitComposition;
  recoverTarget: number;
  nation: Nation | undefined;
  dailyManpower?: number;
  dailyBudgetRemaining?: number;
}): { troops: number; units: UnitComposition; consumedManpower: number; recovered: boolean } {
  const { troops, units, recoverTarget, nation, dailyManpower, dailyBudgetRemaining } = params;
  const gap = Math.max(0, recoverTarget - troops);
  if (gap <= 0 || !nation) {
    return { troops, units, consumedManpower: 0, recovered: false };
  }
  const availableManpower = Math.floor(Math.max(0, nation.manpower || 0));
  const reservePoolCap = availableManpower > 0
    ? Math.max(1, Math.floor(availableManpower * RETREAT_MAX_MANPOWER_SHARE_PER_DAY))
    : 0;
  const monthlyPaceCap =
    typeof dailyManpower === 'number'
      ? dailyManpower > 0
        ? Math.max(1, Math.round(dailyManpower * RETREAT_MONTHLY_MANPOWER_PACE_MULT))
        : availableManpower > 0
        ? Math.max(1, Math.floor(availableManpower * 0.005))
        : 0
      : Infinity;
  const budgetCap =
    typeof dailyBudgetRemaining === 'number'
      ? Math.max(0, Math.floor(dailyBudgetRemaining))
      : Infinity;
  const effectiveDailyCap = Math.min(reservePoolCap, monthlyPaceCap, budgetCap);
  let reinforcement = Math.round(
    Math.max(gap * RETREAT_RECOVER_GAP_RATE_PER_DAY, recoverTarget * RETREAT_RECOVER_FLAT_RATE_PER_DAY)
  );
  reinforcement = Math.min(gap, reinforcement, effectiveDailyCap);
  if (reinforcement <= 0) {
    return { troops, units, consumedManpower: 0, recovered: false };
  }
  // Manpower is raw recruit stock: every replacement soldier joins as infantry, so the unit
  // composition keeps summing up to the stack size (armour / air frames are preserved).
  return {
    troops: troops + reinforcement,
    units: {
      ...units,
      infantry: Math.max(0, units.infantry || 0) + reinforcement,
      armor: units.armor || 0,
      airDrone: units.airDrone || 0,
    },
    consumedManpower: reinforcement,
    recovered: true,
  };
}
