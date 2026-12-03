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
/** Share of the remaining recovery gap refilled per day (plus a flat share of the target). */
export const RETREAT_RECOVER_GAP_RATE_PER_DAY = 0.34;
export const RETREAT_RECOVER_FLAT_RATE_PER_DAY = 0.05;
/** Zero troops means annihilation; any positive survivor can retreat. */
export const RETREAT_MIN_SURVIVORS = 1;
/** Fraction of the nation's manpower pool a single retreating stack may drain per day at most. */
export const RETREAT_MAX_MANPOWER_SHARE_PER_DAY = 0.08;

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

/**
 * Picks the friendly province a beaten army retreats to: the origin if still ours, then an
 * owned neighbour of the origin / battle province, then the capital, then the closest own soil.
 * Besieged and occupied provinces are skipped so the remnants never march into a trap.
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
  const isSafeOwn = (t: Territory | undefined): t is Territory =>
    Boolean(t && t.ownerId === ownerId && !t.isOccupied && !t.siege);
  const centroidOf = (t: Territory): [number, number] =>
    Array.isArray(t?.centroid) && t.centroid.length >= 2
      ? [t.centroid[0], t.centroid[1]]
      : [0, 0];
  const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const closestTo = (anchor: Territory | undefined, pool: Territory[]): Territory =>
    pool.length === 1
      ? pool[0]
      : (() => {
          const ac = centroidOf(anchor as Territory);
          return [...pool].sort((a, b) => dist(centroidOf(a), ac) - dist(centroidOf(b), ac))[0];
        })();

  const origin = fromTerritoryId ? territories[fromTerritoryId] : undefined;
  if (isSafeOwn(origin)) return origin;

  const battle = battleTerritoryId ? territories[battleTerritoryId] : undefined;
  const anchor = battle ?? origin;
  const candidates: Territory[] = [];
  for (const nbId of anchor?.neighbors ?? []) {
    const nb = territories[nbId];
    if (isSafeOwn(nb)) candidates.push(nb);
  }
  if (candidates.length > 0) return closestTo(anchor, candidates);

  const capital = nation?.capitalTerritoryId ? territories[nation.capitalTerritoryId] : undefined;
  if (isSafeOwn(capital)) return capital;

  const own = Object.values(territories).filter(isSafeOwn);
  if (own.length === 0) return null;
  return closestTo(anchor, own);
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
}): ArmyMovement | null {
  const { beaten, destination, fromTerritoryId, id } = params;
  const survivors = Math.max(0, Math.round(beaten.troops));
  if (survivors < RETREAT_MIN_SURVIVORS) return null;
  return {
    id,
    ownerId: beaten.ownerId,
    fromTerritoryId,
    toTerritoryId: destination.id,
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
 * Applies one day of regiment recovery: returns the reinforced stack + the manpower it consumed
 * (0 when the stack is already at its ceiling or the nation has no manpower left).
 */
export function applyRegimentRecoveryDay(params: {
  troops: number;
  units: UnitComposition;
  recoverTarget: number;
  nation: Nation | undefined;
}): { troops: number; units: UnitComposition; consumedManpower: number; recovered: boolean } {
  const { troops, units, recoverTarget, nation } = params;
  const gap = Math.max(0, recoverTarget - troops);
  if (gap <= 0 || !nation) {
    return { troops, units, consumedManpower: 0, recovered: false };
  }
  const availableManpower = Math.floor(Math.max(0, nation.manpower || 0));
  const dailyManpowerCap = availableManpower > 0
    ? Math.max(1, Math.floor(availableManpower * RETREAT_MAX_MANPOWER_SHARE_PER_DAY))
    : 0;
  let reinforcement = Math.round(
    Math.max(gap * RETREAT_RECOVER_GAP_RATE_PER_DAY, recoverTarget * RETREAT_RECOVER_FLAT_RATE_PER_DAY)
  );
  reinforcement = Math.min(gap, reinforcement, dailyManpowerCap);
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
