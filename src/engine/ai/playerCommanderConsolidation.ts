import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  ProvinceArmyStack,
  Territory,
  UnitComposition,
} from '../../types/game';
import {
  deductFromProvinceOwnArmy,
  mergeProvinceArmiesInPlace,
} from '../core/separateArmiesHelpers';
import { findArmyRouteAStar, sphericalDegDist } from '../pathfindingEngine';
import { isAiMergeableStack } from './armyConsolidation';

/** Minimum remnant size worth marching to consolidate (1 soldier — sub-5 fragments were never cleaned up). */
export const PLAYER_AI_CONSOLIDATE_MIN_TROOPS = 1;

/**
 * Any idle player army strictly below 1,000 soldiers (e.g. 0.1, 0.2, 0.5 stacks)
 * is treated as a scattered remnant that the AI Commander should gather & merge.
 */
export const PLAYER_AI_REMNANT_MAX_TROOPS = 999;

/**
 * Tiny battered retreat remnants (< 350 troops) that cannot refill because national
 * manpower is nearly exhausted (< 1,500) are unlocked to merge into a main army
 * instead of staying frozen forever.
 */
export const PLAYER_AI_STUCK_RECOVERY_TROOPS = 350;
export const PLAYER_AI_LOW_MANPOWER_UNLOCK = 1_500;

const MAX_CONSOLIDATION_ORDERS_PER_TICK = 4;
const NEAREST_ANCHOR_CANDIDATES = 4;

/**
 * Checks whether a province's recovering stack is healthy/actively refilling and
 * should therefore remain resting rather than being pulled into a merge march.
 */
export function isLockedRecoveringStack(
  stack: ProvinceArmyStack,
  nationManpower: number
): boolean {
  const target = stack.recoverTargetTroops ?? 0;
  if (target <= stack.troops) return false;
  const isTinyStuckRemnant =
    stack.troops < PLAYER_AI_STUCK_RECOVERY_TROOPS &&
    nationManpower < PLAYER_AI_LOW_MANPOWER_UNLOCK;
  return !isTinyStuckRemnant;
}

export interface PlayerRemnantConsolidationInput {
  tick: number;
  playerNationId: string;
  playerNation: Nation;
  playerTerrIds: string[];
  workingTerritories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  movements: ArmyMovement[];
  newMovements: ArmyMovement[];
  busyOriginIds: Set<string>;
  battleMap: Map<string, ActiveBattle>;
  enemyIds: Set<string>;
  maxRemainingMoves: number;
}

export interface PlayerRemnantConsolidationResult {
  mergedInPlaceCount: number;
  dispatchedMovements: ArmyMovement[];
  summaryLabels: string[];
}

/**
 * Gathers & merges scattered small player remnants (0.1–0.9K, including 0.2K stacks)
 * when the Player AI Commander ("Yapay Zekâya Devret") is active — both at war and at peace:
 *  1) Merges multiple mergeable stacks standing in the same province in place.
 *  2) Marches scattered < 1,000-troop remnants to the nearest reachable main/frontline
 *     army with `mergeOnArrival: true` so they combine cleanly into one fighting stack.
 */
export function consolidatePlayerCommanderRemnants(
  input: PlayerRemnantConsolidationInput
): PlayerRemnantConsolidationResult {
  const {
    tick,
    playerNationId,
    playerNation,
    playerTerrIds,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    movements,
    newMovements,
    busyOriginIds,
    battleMap,
    enemyIds,
    maxRemainingMoves,
  } = input;

  const nationManpower = Math.max(0, playerNation.manpower || 0);
  let mergedInPlaceCount = 0;
  const dispatchedMovements: ArmyMovement[] = [];
  const summaryLabels: string[] = [];

  const canConsolidateProvince = (terr: Territory | undefined): terr is Territory => {
    if (!terr || terr.ownerId !== playerNationId) return false;
    if (terr.rebelHeld || terr.siege || battleMap.has(terr.id)) return false;
    return true;
  };

  const hasOnlyConsolidatableStacks = (terr: Territory): boolean => {
    const stacks = terr.ownArmies;
    if (!stacks || stacks.length === 0) return true;
    return stacks.every(
      (st) =>
        Boolean(st) &&
        isAiMergeableStack(st) &&
        !isLockedRecoveringStack(st, nationManpower)
    );
  };

  // Step 1: Merge multiple mergeable stacks standing in the same province in place.
  for (const tid of playerTerrIds) {
    const terr = workingTerritories[tid];
    if (!canConsolidateProvince(terr)) continue;
    const stacks = terr.ownArmies;
    if (!stacks || stacks.length < 2) continue;
    if (!hasOnlyConsolidatableStacks(terr)) continue;

    const before = stacks.length;
    const merged = mergeProvinceArmiesInPlace(terr);
    if (merged.mergedCount > 1) {
      workingTerritories[tid] = merged.updatedTerritory;
      mergedInPlaceCount += before - 1;
    }
  }

  if (maxRemainingMoves <= 0) {
    return { mergedInPlaceCount, dispatchedMovements, summaryLabels };
  }

  // Track provinces already receiving a consolidation march so we don't march them away.
  const incomingMergeTargets = new Set<string>();
  for (const mv of [...movements, ...newMovements]) {
    if (mv.ownerId !== playerNationId || mv.isNaval) continue;
    if (mv.aiMergeIntent || mv.mergeOnArrival) {
      incomingMergeTargets.add(mv.finalDestinationId || mv.toTerritoryId);
    }
  }

  // Collect provinces with troops and classify into main anchors vs tiny scattered remnants.
  const atWar = enemyIds.size > 0;
  const touchesWarEnemy = (terr: Territory): boolean =>
    atWar &&
    terr.neighbors.some((nId) => {
      const nb = workingTerritories[nId];
      return Boolean(nb && nb.ownerId !== playerNationId && enemyIds.has(nb.ownerId));
    });

  const armedProvinces: Territory[] = [];
  for (const tid of playerTerrIds) {
    const terr = workingTerritories[tid];
    if (!canConsolidateProvince(terr)) continue;
    const troops = Math.floor(terr.garrison || 0);
    if (troops < PLAYER_AI_CONSOLIDATE_MIN_TROOPS) continue;
    armedProvinces.push(terr);
  }

  if (armedProvinces.length <= 1) {
    return { mergedInPlaceCount, dispatchedMovements, summaryLabels };
  }

  const mainAnchors = armedProvinces
    .filter((t) => Math.floor(t.garrison || 0) > PLAYER_AI_REMNANT_MAX_TROOPS)
    .sort((a, b) => {
      // At war, prefer rallying tiny remnants onto frontline main stacks first, then largest.
      const frontDiff = Number(touchesWarEnemy(b)) - Number(touchesWarEnemy(a));
      if (frontDiff !== 0) return frontDiff;
      return (b.garrison || 0) - (a.garrison || 0) || a.id.localeCompare(b.id);
    });

  // If every single player army is < 1,000 (e.g. multiple 0.2 stacks after heavy fighting),
  // promote the single largest / capital-closest stack as the rally anchor so they combine!
  const anchors: Territory[] =
    mainAnchors.length > 0
      ? mainAnchors
      : [
          [...armedProvinces].sort((a, b) => {
            const frontDiff = Number(touchesWarEnemy(b)) - Number(touchesWarEnemy(a));
            if (frontDiff !== 0) return frontDiff;
            const capDiff =
              Number(b.isCapital || b.id === playerNation.capitalTerritoryId) -
              Number(a.isCapital || a.id === playerNation.capitalTerritoryId);
            if (capDiff !== 0) return capDiff;
            return (b.garrison || 0) - (a.garrison || 0) || a.id.localeCompare(b.id);
          })[0],
        ];

  const anchorIds = new Set(anchors.map((a) => a.id));

  // Step 2: Gather scattered tiny remnants (5..999 troops) toward the nearest reachable anchor.
  const remnants = armedProvinces
    .filter((t) => {
      if (anchorIds.has(t.id)) return false;
      if (busyOriginIds.has(t.id)) return false;
      if (incomingMergeTargets.has(t.id)) return false;
      const troops = Math.floor(t.garrison || 0);
      if (
        troops < PLAYER_AI_CONSOLIDATE_MIN_TROOPS ||
        troops > PLAYER_AI_REMNANT_MAX_TROOPS
      ) {
        return false;
      }
      return hasOnlyConsolidatableStacks(t);
    })
    .sort((a, b) => (a.garrison || 0) - (b.garrison || 0) || a.id.localeCompare(b.id));

  const maxOrders = Math.min(MAX_CONSOLIDATION_ORDERS_PER_TICK, maxRemainingMoves);

  for (const src of remnants) {
    if (dispatchedMovements.length >= maxOrders) break;
    const liveSrc = workingTerritories[src.id];
    if (!liveSrc) continue;
    const sendTroops = Math.floor(liveSrc.garrison || 0);
    if (sendTroops < PLAYER_AI_CONSOLIDATE_MIN_TROOPS) continue;

    const candidateAnchors = [...anchors]
      .filter((a) => a.id !== src.id)
      .sort(
        (a, b) =>
          sphericalDegDist(liveSrc.centroid, a.centroid) -
          sphericalDegDist(liveSrc.centroid, b.centroid)
      )
      .slice(0, NEAREST_ANCHOR_CANDIDATES);

    for (const anchor of candidateAnchors) {
      const route = findArmyRouteAStar({
        fromId: liveSrc.id,
        toId: anchor.id,
        moverNationId: playerNationId,
        territories: workingTerritories,
        nations,
        relations,
        wars,
        navalFleets,
        allowTargetWarDeclaration: false,
      });
      if (!route.reachable || route.hops.length === 0) continue;

      const detachment = deductFromProvinceOwnArmy(liveSrc, sendTroops);
      if (detachment.movedTroops < PLAYER_AI_CONSOLIDATE_MIN_TROOPS) break;

      workingTerritories[liveSrc.id] = detachment.updatedTerritory;
      busyOriginIds.add(liveSrc.id);
      incomingMergeTargets.add(anchor.id);

      const firstHop = route.hops[0];
      const movement: ArmyMovement = {
        id: `mv_ai_merge_${tick}_${liveSrc.id}_${anchor.id}_${dispatchedMovements.length}`,
        ownerId: playerNationId,
        fromTerritoryId: liveSrc.id,
        toTerritoryId: firstHop,
        routeQueue: route.hops.slice(1),
        finalDestinationId: anchor.id,
        troops: detachment.movedTroops,
        units: detachment.sentUnits as UnitComposition,
        progress: 0,
        isAttack: false,
        aiMergeIntent: true,
        mergeOnArrival: true,
        aiConsolidateOnArrival: 'all',
      };
      dispatchedMovements.push(movement);
      summaryLabels.push(`${anchor.name} ordu birleştirme`);
      break;
    }
  }

  return { mergedInPlaceCount, dispatchedMovements, summaryLabels };
}

export interface PeacetimePlayerConsolidationInput {
  tick: number;
  playerNationId: string;
  playerNation: Nation;
  playerTerrIds: string[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  navalFleets: NavalFleet[];
  enemyIds: Set<string>;
}

/**
 * Peacetime fast-path check and remnant consolidation for Player AI Commander.
 * Returns null if the player has no split stacks or <1,000 remnants to merge.
 */
export function evaluatePeacetimePlayerConsolidation(
  input: PeacetimePlayerConsolidationInput
): {
  updatedTerritories: Record<string, Territory>;
  dispatchedMovements: ArmyMovement[];
  mergedInPlaceCount: number;
} | null {
  const {
    tick,
    playerNationId,
    playerNation,
    playerTerrIds,
    territories,
    nations,
    relations,
    wars,
    battles,
    movements,
    navalFleets,
    enemyIds,
  } = input;

  const hasSplitOrTinyRemnant = playerTerrIds.some((id) => {
    const t = territories[id];
    if (!t || t.rebelHeld || t.siege) return false;
    if (t.ownArmies && t.ownArmies.length >= 2) return true;
    const g = Math.floor(t.garrison || 0);
    return g >= PLAYER_AI_CONSOLIDATE_MIN_TROOPS && g <= PLAYER_AI_REMNANT_MAX_TROOPS;
  });
  if (!hasSplitOrTinyRemnant) return null;

  const workingTerritories: Record<string, Territory> = { ...territories };
  const busyOriginIds = new Set<string>();
  for (const mv of movements) {
    if (mv.ownerId === playerNationId) busyOriginIds.add(mv.fromTerritoryId);
  }
  const battleMap = new Map<string, ActiveBattle>();
  for (const b of battles) battleMap.set(b.territoryId, b);

  const res = consolidatePlayerCommanderRemnants({
    tick,
    playerNationId,
    playerNation,
    playerTerrIds,
    workingTerritories,
    nations,
    relations,
    wars,
    navalFleets,
    movements,
    newMovements: [],
    busyOriginIds,
    battleMap,
    enemyIds,
    maxRemainingMoves: 4,
  });

  if (res.dispatchedMovements.length === 0 && res.mergedInPlaceCount === 0) {
    return null;
  }
  return {
    updatedTerritories: workingTerritories,
    dispatchedMovements: res.dispatchedMovements,
    mergedInPlaceCount: res.mergedInPlaceCount,
  };
}

