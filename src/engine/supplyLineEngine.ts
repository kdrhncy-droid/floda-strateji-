import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  SeaArmy,
  StationedArmy,
  Territory,
} from '../types/game';
import { computeNavalBlockadedTerritoryIds } from './core/combatAndNavalCalc';
import { getOrCreateRelation, isAtWar } from './core/diplomacyHelpers';
import { findGraphArticulationPoints } from './core/graphArticulation';
import { scaleUnits } from './core/unitHelpers';
import { isTerritoryCoastal } from './worldBuilder';

export const BASE_SUPPLY_GRACE_DAYS = 5;
export const SUPPLY_DEPOT_BONUS_GRACE_DAYS = 2;

export type SupplyLineStatus = 'SUPPLIED' | 'GRACE_PERIOD' | 'STARVING';

export interface SupplyMoraleCombatProfile {
  status: SupplyLineStatus;
  unsuppliedDays: number;
  graceDays: number;
  overGraceDays: number;
  /** Maximum organization/morale ceiling (15..100) */
  moraleCap: number;
  /** Combat attack/defense multiplier (0.45..1.0) */
  combatMultiplier: number;
  /** Daily starvation attrition fraction applied once grace period is exhausted during war */
  dailyStarvationRate: number;
}

export interface NationSupplyNetwork {
  nationId: string;
  suppliedTerritoryIds: Set<string>;
  supplyRootIds: string[];
  parentMap: Record<string, string | null>;
  blockadedPortIds: Set<string>;
}

export interface SupplyLineRouteTrace {
  isSupplied: boolean;
  status: SupplyLineStatus;
  /** Ordered province IDs from supply root (or nearest supplied anchor when severed) to targetTerritoryId */
  hops: string[];
  unsuppliedDays: number;
  graceDays: number;
  moraleCap: number;
  combatMultiplier: number;
}

/**
 * Returns total ration tolerance days before an encircled / cut-off province suffers combat collapse.
 * Base is 5 days; each Supply Depot (`supplyDepot`) level extends tolerance by +2 days.
 */
export function getTerritorySupplyGraceDays(
  territory: Pick<Territory, 'buildings'> | undefined
): number {
  const depotLevel = Math.max(0, territory?.buildings?.supplyDepot || 0);
  return BASE_SUPPLY_GRACE_DAYS + depotLevel * SUPPLY_DEPOT_BONUS_GRACE_DAYS;
}

/**
 * Computes morale cap and combat effectiveness multiplier from consecutive unsupplied days.
 * - Days 1..graceDays: rations hold (combatMultiplier = 1.0, slight morale tension).
 * - Days > graceDays: supply line collapse (combatMultiplier drops from 0.85 down to 0.45; moraleCap drops toward 15).
 */
export function computeSupplyMoraleAndCombatPenalty(
  unsuppliedDaysRaw: number | undefined,
  graceDaysRaw: number = BASE_SUPPLY_GRACE_DAYS
): SupplyMoraleCombatProfile {
  const unsuppliedDays = Math.max(0, Math.floor(unsuppliedDaysRaw || 0));
  const graceDays = Math.max(1, Math.floor(graceDaysRaw));

  if (unsuppliedDays <= 0) {
    return {
      status: 'SUPPLIED',
      unsuppliedDays: 0,
      graceDays,
      overGraceDays: 0,
      moraleCap: 100,
      combatMultiplier: 1.0,
      dailyStarvationRate: 0,
    };
  }

  if (unsuppliedDays <= graceDays) {
    const graceRatio = unsuppliedDays / graceDays;
    return {
      status: 'GRACE_PERIOD',
      unsuppliedDays,
      graceDays,
      overGraceDays: 0,
      moraleCap: Math.max(76, Math.round(100 - graceRatio * 20)),
      combatMultiplier: 1.0,
      dailyStarvationRate: 0,
    };
  }

  const overGraceDays = unsuppliedDays - graceDays;
  const moraleCap = Math.max(15, 76 - overGraceDays * 9);
  const combatPenalty = Math.min(0.4, (overGraceDays - 1) * 0.06);
  const combatMultiplier = Number(Math.max(0.45, 0.85 - combatPenalty).toFixed(3));
  const dailyStarvationRate = Math.min(0.045, 0.012 + overGraceDays * 0.004);

  return {
    status: 'STARVING',
    unsuppliedDays,
    graceDays,
    overGraceDays,
    moraleCap,
    combatMultiplier,
    dailyStarvationRate,
  };
}

/**
 * Determines whether `nationId`'s supply wagons can pass through `territory`.
 * Allowed through:
 * 1) Own territory that is NOT occupied by an enemy,
 * 2) Foreign territory currently occupied by `nationId`,
 * 3) Territory of an ally, vassal, overlord, or Military-Access partner (unless occupied by an enemy of `nationId`).
 */
export function canTraverseSupplyThroughTerritory(params: {
  nationId: string;
  territory: Territory;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): boolean {
  const { nationId, territory, nations, relations, wars } = params;

  if (territory.rebelHeld) return false;

  const coBelligerent = (otherId: string) => wars.some((w) =>
    (w.attackers.includes(nationId) && w.attackers.includes(otherId)) ||
    (w.defenders.includes(nationId) && w.defenders.includes(otherId))
  );
  if (territory.isOccupied && territory.occupiedById) {
    if (territory.occupiedById === nationId) return true;
    if (isAtWar(wars, nationId, territory.occupiedById)) return false;
    const occRel = getOrCreateRelation(relations, nationId, territory.occupiedById);
    const occNat = nations[territory.occupiedById];
    const myNat = nations[nationId];
    return Boolean(
      coBelligerent(territory.occupiedById) ||
        occRel.isAllied ||
        occRel.allianceType ||
        occRel.hasMilitaryAccess ||
        occRel.hasMilitaryBase ||
        occNat?.vassalOf === nationId ||
        myNat?.vassalOf === territory.occupiedById
    );
  }

  if (territory.ownerId === nationId) return true;
  if (isAtWar(wars, nationId, territory.ownerId)) return false;

  const rel = getOrCreateRelation(relations, nationId, territory.ownerId);
  const ownerNat = nations[territory.ownerId];
  const myNat = nations[nationId];
  return Boolean(
    coBelligerent(territory.ownerId) ||
      rel.isAllied ||
      rel.allianceType ||
      rel.hasMilitaryAccess ||
      rel.hasMilitaryBase ||
      ownerNat?.vassalOf === nationId ||
      myNat?.vassalOf === territory.ownerId
  );
}

/**
 * Builds the live BFS supply network for `nationId` starting from its owned non-occupied Capital
 * and any owned non-occupied coastal ports that are NOT under hostile naval blockade.
 */
export function computeNationSupplyNetwork(params: {
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
  precomputedBlockadedIds?: Set<string>;
  precomputedOwnedProvs?: Territory[];
  onlyNeedOwnProvinces?: boolean;
  skipParentMap?: boolean;
}): NationSupplyNetwork {
  const {
    nationId,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
    precomputedBlockadedIds,
    precomputedOwnedProvs,
    onlyNeedOwnProvinces = false,
    skipParentMap = false,
  } = params;

  const blockadedPortIds =
    precomputedBlockadedIds ??
    computeNavalBlockadedTerritoryIds(territories, wars, seaArmies);

  const nation = nations[nationId];
  let ownedProvs: Territory[];
  if (precomputedOwnedProvs) {
    ownedProvs = precomputedOwnedProvs;
  } else {
    ownedProvs = [];
    for (const t of Object.values(territories)) {
      if (t && t.ownerId === nationId) {
        ownedProvs.push(t);
      }
    }
  }

  const suppliedTerritoryIds = new Set<string>();
  const parentMap: Record<string, string | null> = {};
  const supplyRootIds: string[] = [];

  if (ownedProvs.length === 0) {
    return {
      nationId,
      suppliedTerritoryIds,
      supplyRootIds,
      parentMap,
      blockadedPortIds,
    };
  }

  // Single-province state is self-supplied unless occupied by an enemy
  if (ownedProvs.length === 1) {
    const single = ownedProvs[0];
    if (!single.isOccupied || single.occupiedById === nationId) {
      suppliedTerritoryIds.add(single.id);
      supplyRootIds.push(single.id);
      parentMap[single.id] = null;
    }
    return {
      nationId,
      suppliedTerritoryIds,
      supplyRootIds,
      parentMap,
      blockadedPortIds,
    };
  }

  // 1. Primary Supply Roots: Owned & un-occupied Capital + Owned, un-occupied & UNBLOCKADED coastal ports
  let eligibleOwnCount = 0;
  for (const p of ownedProvs) {
    if (p.isOccupied && p.occupiedById && p.occupiedById !== nationId) continue;
    eligibleOwnCount += 1;
    const isCap = Boolean(
      p.isCapital || (nation?.capitalTerritoryId && p.id === nation.capitalTerritoryId)
    );
    const isUnblockadedPort =
      (p.isCoastal || isTerritoryCoastal(p)) && !blockadedPortIds.has(p.id);
    if (isCap || isUnblockadedPort) {
      supplyRootIds.push(p.id);
      suppliedTerritoryIds.add(p.id);
      if (!skipParentMap) parentMap[p.id] = null;
    }
  }

  // 2. Emergency HQ Fallback: if capital fell and every coastal port is lost/blockaded,
  // the highest-garrison un-occupied homeland province acts as emergency supply HQ.
  if (supplyRootIds.length === 0) {
    let fallbackHQ: Territory | null = null;
    for (const p of ownedProvs) {
      if (p.isOccupied && p.occupiedById && p.occupiedById !== nationId) continue;
      if (!fallbackHQ || p.garrison > fallbackHQ.garrison) {
        fallbackHQ = p;
      }
    }
    if (fallbackHQ) {
      supplyRootIds.push(fallbackHQ.id);
      suppliedTerritoryIds.add(fallbackHQ.id);
      parentMap[fallbackHQ.id] = null;
    }
  }

  // 3a. Fast internal BFS across the nation's own non-enemy-occupied provinces
  const queue = [...supplyRootIds];
  const foreignBoundaryQueue: string[] = [];
  let head = 0;
  let suppliedOwnCount = supplyRootIds.length;

  while (head < queue.length) {
    const curId = queue[head++];
    const curTerr = territories[curId];
    if (!curTerr) continue;

    let hasForeignNeighbor = false;
    for (const nbId of curTerr.neighbors) {
      if (suppliedTerritoryIds.has(nbId)) continue;
      const nbTerr = territories[nbId];
      if (!nbTerr) continue;
      if (
        nbTerr.ownerId === nationId &&
        (!nbTerr.isOccupied || nbTerr.occupiedById === nationId)
      ) {
        suppliedTerritoryIds.add(nbId);
        if (!skipParentMap) parentMap[nbId] = curId;
        queue.push(nbId);
        suppliedOwnCount += 1;
      } else {
        hasForeignNeighbor = true;
      }
    }
    if (hasForeignNeighbor) {
      foreignBoundaryQueue.push(curId);
    }
  }

  // If the caller only needs to know whether own provinces are supplied and all own provinces are already supplied, skip foreign traversal!
  if (onlyNeedOwnProvinces && suppliedOwnCount >= eligibleOwnCount) {
    return {
      nationId,
      suppliedTerritoryIds,
      supplyRootIds,
      parentMap,
      blockadedPortIds,
    };
  }

  // 3b. Multi-source BFS across friendly / corridor / controlled territory
  const controllerAllowedCache = new Map<string, boolean>();
  controllerAllowedCache.set(nationId, true);
  for (const boundaryId of foreignBoundaryQueue) {
    const curTerr = territories[boundaryId];
    if (!curTerr) continue;
    for (const nbId of curTerr.neighbors) {
      if (suppliedTerritoryIds.has(nbId)) continue;
      const nbTerr = territories[nbId];
      if (!nbTerr) continue;

      const controllerId =
        nbTerr.isOccupied && nbTerr.occupiedById
          ? nbTerr.occupiedById
          : nbTerr.ownerId;
      let canPass = controllerAllowedCache.get(controllerId);
      if (canPass === undefined) {
        canPass = canTraverseSupplyThroughTerritory({
          nationId,
          territory: nbTerr,
          nations,
          relations,
          wars,
        });
        controllerAllowedCache.set(controllerId, canPass);
      }

      if (canPass) {
        suppliedTerritoryIds.add(nbId);
        if (!skipParentMap) parentMap[nbId] = boundaryId;
        queue.push(nbId);
      }
    }
  }

  while (head < queue.length) {
    const curId = queue[head++];
    const curTerr = territories[curId];
    if (!curTerr) continue;

    for (const nbId of curTerr.neighbors) {
      if (suppliedTerritoryIds.has(nbId)) continue;
      const nbTerr = territories[nbId];
      if (!nbTerr) continue;

      const controllerId =
        nbTerr.isOccupied && nbTerr.occupiedById
          ? nbTerr.occupiedById
          : nbTerr.ownerId;
      let canPass = controllerAllowedCache.get(controllerId);
      if (canPass === undefined) {
        canPass = canTraverseSupplyThroughTerritory({
          nationId,
          territory: nbTerr,
          nations,
          relations,
          wars,
        });
        controllerAllowedCache.set(controllerId, canPass);
      }

      if (canPass) {
        suppliedTerritoryIds.add(nbId);
        if (!skipParentMap) parentMap[nbId] = curId;
        queue.push(nbId);
      }
    }
  }

  return {
    nationId,
    suppliedTerritoryIds,
    supplyRootIds,
    parentMap,
    blockadedPortIds,
  };
}

/**
 * Reconstructs the supply line trace for map visualization & HUD tooltips on `targetTerritoryId`.
 * - When supplied: returns the exact province hop chain `[rootId, ..., targetTerritoryId]`.
 * - When severed: returns `[nearestSuppliedId, targetTerritoryId]` so the UI draws a red broken logistics arrow!
 */
export function reconstructSupplyLinePath(params: {
  targetTerritoryId: string;
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
}): SupplyLineRouteTrace | null {
  const {
    targetTerritoryId,
    nationId,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
  } = params;

  const target = territories[targetTerritoryId];
  if (!target) return null;

  const network = computeNationSupplyNetwork({
    nationId,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
  });

  const stationed = (target.stationedArmies || []).find(
    (s) => s.ownerId === nationId
  );
  const rawUnsupplied =
    target.ownerId === nationId
      ? target.unsuppliedDays || 0
      : stationed?.unsuppliedDays || 0;
  const graceDays = getTerritorySupplyGraceDays(target);

  if (stationed?.supplySource === 'NAVAL' && rawUnsupplied === 0 && !network.suppliedTerritoryIds.has(targetTerritoryId)) {
    const profile = computeSupplyMoraleAndCombatPenalty(0, graceDays);
    // No fake straight-line land route is drawn for a sea lane.
    return { isSupplied: true, status: profile.status, hops: [targetTerritoryId], unsuppliedDays: 0, graceDays, moraleCap: profile.moraleCap, combatMultiplier: profile.combatMultiplier };
  }

  if (network.suppliedTerritoryIds.has(targetTerritoryId)) {
    const hops: string[] = [];
    let cur: string | null | undefined = targetTerritoryId;
    let guard = 0;
    while (cur && guard < 250) {
      guard++;
      hops.push(cur);
      cur = network.parentMap[cur];
    }
    hops.reverse();
    const profile = computeSupplyMoraleAndCombatPenalty(0, graceDays);
    return {
      isSupplied: true,
      status: profile.status,
      hops,
      unsuppliedDays: 0,
      graceDays,
      moraleCap: profile.moraleCap,
      combatMultiplier: profile.combatMultiplier,
    };
  }

  // Cut-off! Locate nearest supplied territory of `nationId` to visualize the severed gap
  let nearestSuppliedId: string | null = null;
  let bestDistSq = Infinity;
  for (const supId of network.suppliedTerritoryIds) {
    const supT = territories[supId];
    if (!supT) continue;
    const dx = supT.centroid[0] - target.centroid[0];
    const dy = supT.centroid[1] - target.centroid[1];
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      nearestSuppliedId = supId;
    }
  }

  const effectiveDays = Math.max(1, rawUnsupplied);
  const profile = computeSupplyMoraleAndCombatPenalty(effectiveDays, graceDays);
  return {
    isSupplied: false,
    status: profile.status,
    hops: nearestSuppliedId
      ? [nearestSuppliedId, targetTerritoryId]
      : [targetTerritoryId],
    unsuppliedDays: effectiveDays,
    graceDays,
    moraleCap: profile.moraleCap,
    combatMultiplier: profile.combatMultiplier,
  };
}

export interface DailySupplyAdvanceResult {
  territories: Record<string, Territory>;
  changed: boolean;
  playerCutOffCount: number;
  playerStarvingCount: number;
  playerStarvationLosses: number;
}

/**
 * Advances daily `unsuppliedDays` counters for all garrisons and stationed armies across the map,
 * resetting immediately to 0 when supply lines reconnect and applying daily starvation attrition
 * once a wartime pocket exceeds its `graceDays` (5 + 2 * supplyDepot).
 */
export function advanceDailySupplyLineCounters(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  seaArmies?: SeaArmy[];
  playerNationId: string;
  isNavalExpeditionSupplied?: (nationId: string, territoryId: string) => boolean;
}): DailySupplyAdvanceResult {
  const {
    territories,
    nations,
    relations,
    wars,
    seaArmies = [],
    playerNationId,
    isNavalExpeditionSupplied,
  } = params;

  const blockadedPortIds = computeNavalBlockadedTerritoryIds(
    territories,
    wars,
    seaArmies
  );

  const warNationIds = new Set<string>();
  for (const w of wars) {
    warNationIds.add(w.attackerId);
    warNationIds.add(w.defenderId);
    for (const id of w.attackers) warNationIds.add(id);
    for (const id of w.defenders) warNationIds.add(id);
  }

  const ownedProvsByNation = new Map<string, Territory[]>();
  const nationsWithStationedArmies = new Set<string>();
  for (const tid in territories) {
    const t = territories[tid];
    if (!t || !t.ownerId) continue;
    let list = ownedProvsByNation.get(t.ownerId);
    if (!list) {
      list = [];
      ownedProvsByNation.set(t.ownerId, list);
    }
    list.push(t);
    const sa = t.stationedArmies;
    if (sa && sa.length > 0) {
      for (let i = 0; i < sa.length; i++) {
        const st = sa[i];
        if (st && st.ownerId && st.troops > 0) nationsWithStationedArmies.add(st.ownerId);
      }
    }
  }

  const networkCache = new Map<string, NationSupplyNetwork>();
  const getNetwork = (nationId: string): NationSupplyNetwork => {
    let net = networkCache.get(nationId);
    if (!net) {
      // Peacetime nations without foreign stationed armies cannot create daily
      // starvation or alter a wartime corridor. Treat their own provinces as
      // supplied and avoid building a full BFS network for every neutral state.
      if (
        !warNationIds.has(nationId) &&
        nationId !== playerNationId &&
        !nationsWithStationedArmies.has(nationId)
      ) {
        const owned = ownedProvsByNation.get(nationId) ?? [];
        net = {
          nationId,
          suppliedTerritoryIds: new Set(owned.map((p) => p.id)),
          supplyRootIds: [],
          parentMap: {},
          blockadedPortIds,
        };
        networkCache.set(nationId, net);
        return net;
      }
      net = computeNationSupplyNetwork({
        nationId,
        territories,
        nations,
        relations,
        wars,
        seaArmies,
        precomputedBlockadedIds: blockadedPortIds,
        precomputedOwnedProvs: ownedProvsByNation.get(nationId) ?? [],
        onlyNeedOwnProvinces: !nationsWithStationedArmies.has(nationId),
        skipParentMap: true,
      });
      networkCache.set(nationId, net);
    }
    return net;
  };

  let nextTerritories = territories;
  let cloned = false;
  let playerCutOffCount = 0;
  let playerStarvingCount = 0;
  let playerStarvationLosses = 0;

  const writeTerr = (id: string, terr: Territory) => {
    if (!cloned) {
      nextTerritories = { ...territories };
      cloned = true;
    }
    nextTerritories[id] = terr;
  };

  for (const tid in territories) {
    const t = territories[tid];
    if (!t || !t.ownerId) continue;

    let terrModified = false;
    let nextUnsuppliedDays = t.unsuppliedDays || 0;
    let nextGarrison = t.garrison;
    let nextUnits = t.units;
    const graceDays = getTerritorySupplyGraceDays(t);

    // 1. Evaluate province garrison supply status
    if (t.garrison > 0) {
      const ownerNet = getNetwork(t.ownerId);
      const isSupplied = ownerNet.suppliedTerritoryIds.has(t.id);

      if (isSupplied) {
        if (nextUnsuppliedDays !== 0) {
          nextUnsuppliedDays = 0;
          terrModified = true;
        }
      } else {
        nextUnsuppliedDays = (t.unsuppliedDays || 0) + 1;
        terrModified = true;
        const profile = computeSupplyMoraleAndCombatPenalty(
          nextUnsuppliedDays,
          graceDays
        );

        if (t.ownerId === playerNationId) {
          playerCutOffCount++;
          if (profile.status === 'STARVING') {
            playerStarvingCount++;
          }
        }

        // Apply daily starvation attrition when at war and past the 5+2*depot day grace period
        if (
          profile.dailyStarvationRate > 0 &&
          warNationIds.has(t.ownerId) &&
          nextGarrison > 350
        ) {
          const loss = Math.min(
            nextGarrison - 350,
            Math.max(40, Math.round(nextGarrison * profile.dailyStarvationRate))
          );
          if (loss > 0) {
            const nextCount = nextGarrison - loss;
            const ratio = nextCount / Math.max(1, nextGarrison);
            nextUnits = scaleUnits(nextUnits, ratio);
            nextGarrison = nextCount;
            if (t.ownerId === playerNationId) {
              playerStarvationLosses += loss;
            }
          }
        }
      }
    } else if (nextUnsuppliedDays !== 0) {
      nextUnsuppliedDays = 0;
      terrModified = true;
    }

    // 2. Evaluate stationed friendly/corridor detachments inside this province
    let nextStationed: StationedArmy[] | undefined = t.stationedArmies;
    if (t.stationedArmies && t.stationedArmies.length > 0) {
      let stationedChanged = false;
      const updatedList = t.stationedArmies.map((st) => {
        if (!st || st.troops <= 0) return st;
        const stNet = getNetwork(st.ownerId);
        const landSupplied = stNet.suppliedTerritoryIds.has(t.id);
        const navalSupplied = !landSupplied && Boolean(isNavalExpeditionSupplied?.(st.ownerId, t.id));
        const stSupplied = landSupplied || navalSupplied;
        const prevDays = st.unsuppliedDays || 0;

        if (stSupplied) {
          const source = navalSupplied ? 'NAVAL' as const : undefined;
          if (prevDays === 0 && st.supplySource === source) return st;
          stationedChanged = true;
          return { ...st, unsuppliedDays: 0, supplySource: source };
        }

        const newDays = prevDays + 1;
        stationedChanged = true;
        const stProfile = computeSupplyMoraleAndCombatPenalty(newDays, graceDays);
        if (st.ownerId === playerNationId) {
          playerCutOffCount++;
          if (stProfile.status === 'STARVING') playerStarvingCount++;
        }

        let stTroops = st.troops;
        let stUnits = st.units;
        if (
          stProfile.dailyStarvationRate > 0 &&
          warNationIds.has(st.ownerId) &&
          stTroops > 350
        ) {
          const stLoss = Math.min(
            stTroops - 350,
            Math.max(35, Math.round(stTroops * stProfile.dailyStarvationRate))
          );
          if (stLoss > 0) {
            const nextStCount = stTroops - stLoss;
            stUnits = scaleUnits(stUnits, nextStCount / Math.max(1, stTroops));
            stTroops = nextStCount;
            if (st.ownerId === playerNationId) {
              playerStarvationLosses += stLoss;
            }
          }
        }

        return {
          ...st,
          troops: stTroops,
          units: stUnits,
          unsuppliedDays: newDays,
          supplySource: undefined,
        };
      });

      if (stationedChanged) {
        nextStationed = updatedList;
        terrModified = true;
      }
    }

    if (terrModified) {
      writeTerr(t.id, {
        ...t,
        garrison: nextGarrison,
        units: nextUnits,
        unsuppliedDays: nextUnsuppliedDays > 0 ? nextUnsuppliedDays : undefined,
        ...(nextStationed !== t.stationedArmies
          ? { stationedArmies: nextStationed }
          : {}),
      });
    }
  }

  return {
    territories: nextTerritories,
    changed: cloned,
    playerCutOffCount,
    playerStarvingCount,
    playerStarvationLosses,
  };
}

export interface SupplyChokepointImpact {
  territoryId: string;
  /** Number of friendly provinces that completely lose ALL supply roots if this province falls */
  severedSupplyProvinces: number;
  /** Friendly troops that enter true supply starvation if this province falls */
  severedSupplyTroops: number;
  /** Number of friendly provinces severed from the overland Capital corridor if this province falls */
  severedCapitalLandProvinces: number;
  /** Friendly troops severed from the overland Capital corridor if this province falls */
  severedCapitalLandTroops: number;
}

/**
 * Identifies strategic supply-corridor bottleneck provinces (`İkmal Boğazı / Koridoru`) for `nationId`.
 * Evaluates both complete supply-network severance (immediate starvation) and overland Capital-corridor severance.
 */
export function computeSupplyChokepointImpactMap(params: {
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
  precomputedOwnedProvs?: Territory[];
  precomputedBlockadedIds?: Set<string>;
  frontlineOnly?: boolean;
}): Record<string, SupplyChokepointImpact> {
  const {
    nationId,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
    precomputedOwnedProvs,
    precomputedBlockadedIds,
    frontlineOnly = false,
  } = params;

  const result: Record<string, SupplyChokepointImpact> = {};
  const nation = nations[nationId];
  if (!nation || nation.isEliminated) return result;

  const controlledProvs: Territory[] = [];
  const ownedProvs: Territory[] = [];
  if (precomputedOwnedProvs) {
    for (const rawP of precomputedOwnedProvs) {
      const t = territories[rawP.id] || rawP;
      if (!t || t.ownerId !== nationId) continue;
      const isEnemyOccupied = Boolean(
        t.isOccupied && t.occupiedById && t.occupiedById !== nationId
      );
      if (!isEnemyOccupied) {
        ownedProvs.push(t);
        controlledProvs.push(t);
      }
    }
  } else {
    for (const t of Object.values(territories)) {
      if (!t) continue;
      const isEnemyOccupied = Boolean(
        t.isOccupied && t.occupiedById && t.occupiedById !== nationId
      );
      if (t.ownerId === nationId && !isEnemyOccupied) {
        ownedProvs.push(t);
        controlledProvs.push(t);
      } else if (t.isOccupied && t.occupiedById === nationId) {
        controlledProvs.push(t);
      }
    }
  }

  if (controlledProvs.length <= 2) return result;

  const countFriendlyTroopsOn = (t: Territory): number => {
    let sum = t.ownerId === nationId && (!t.isOccupied || t.occupiedById === nationId)
      ? t.garrison || 0
      : 0;
    if (t.stationedArmies) {
      for (const st of t.stationedArmies) {
        if (st.ownerId === nationId) sum += st.troops || 0;
      }
    }
    return sum;
  };

  // Resolve primary Capital root
  let capitalRoot: Territory | null = null;
  if (nation.capitalTerritoryId) {
    const capT = territories[nation.capitalTerritoryId];
    if (
      capT &&
      capT.ownerId === nationId &&
      (!capT.isOccupied || capT.occupiedById === nationId)
    ) {
      capitalRoot = capT;
    }
  }
  if (!capitalRoot) {
    capitalRoot =
      ownedProvs.find((p) => p.isCapital) ||
      [...ownedProvs].sort((a, b) => b.garrison - a.garrison)[0] ||
      null;
  }
  if (!capitalRoot) return result;

  const canPassCache = new Map<string, boolean>();
  const canPass = (t: Territory): boolean => {
    const key = `${t.ownerId}|${t.isOccupied ? t.occupiedById || '1' : '0'}|${t.rebelHeld ? 'R' : 'N'}`;
    let allowed = canPassCache.get(key);
    if (allowed === undefined) {
      allowed = canTraverseSupplyThroughTerritory({ nationId, territory: t, nations, relations, wars });
      canPassCache.set(key, allowed);
    }
    return allowed;
  };

  const runBfsFromRoots = (roots: string[], blockedId?: string): Set<string> => {
    const visited = new Set<string>();
    const queue: string[] = [];
    for (const rId of roots) {
      if (rId === blockedId || visited.has(rId)) continue;
      visited.add(rId);
      queue.push(rId);
    }
    let head = 0;
    while (head < queue.length) {
      const curr = territories[queue[head++]];
      if (!curr) continue;
      for (const nbId of curr.neighbors) {
        if (nbId === blockedId || visited.has(nbId)) continue;
        const nb = territories[nbId];
        if (!nb || !canPass(nb)) continue;
        visited.add(nbId);
        queue.push(nbId);
      }
    }
    return visited;
  };

  const baselineCapReachable = runBfsFromRoots([capitalRoot.id]);
  const blockadedPortIds =
    precomputedBlockadedIds ??
    computeNavalBlockadedTerritoryIds(territories, wars, seaArmies);
  const baselineSupply = computeNationSupplyNetwork({
    nationId,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    precomputedBlockadedIds: blockadedPortIds,
    precomputedOwnedProvs: ownedProvs,
  });

  // Compute exact cut-vertices once in O(V+E): non-articulation vertices cannot sever
  // any remaining territory from the capital or from the supply-root set.
  const getNeighbors = (id: string) => territories[id]?.neighbors ?? [];
  const capArticulations = findGraphArticulationPoints([capitalRoot.id], baselineCapReachable, getNeighbors);
  const supplyRoots = baselineSupply.supplyRootIds;
  const supplyArticulations = findGraphArticulationPoints(
    supplyRoots,
    baselineSupply.suppliedTerritoryIds,
    getNeighbors
  );
  const singleSupplyRootId = supplyRoots.length === 1 ? supplyRoots[0] : null;

  const runSupplyReachableWithout = (blockedId: string): Set<string> => {
    const roots = supplyRoots.filter((id) => id !== blockedId);
    if (roots.length === 0) {
      let fallback: Territory | null = null;
      for (const p of ownedProvs) {
        if (p.id !== blockedId && (!fallback || p.garrison > fallback.garrison)) fallback = p;
      }
      if (fallback) roots.push(fallback.id);
    }
    return runBfsFromRoots(roots, blockedId);
  };

  let evaluatedCount = 0;
  for (const cand of controlledProvs) {
    if (cand.id === capitalRoot.id) continue;
    if (frontlineOnly) {
      const touchesForeign = cand.neighbors.some((nbId) => {
        const nb = territories[nbId];
        return Boolean(nb && nb.ownerId !== nationId);
      });
      if (!touchesForeign) continue;
      if (++evaluatedCount > 24) break;
    }

    // Quick degree filter: leaf province with <= 1 friendly-passable neighbor cannot be a corridor bridge
    let passableDegree = 0;
    for (const nbId of cand.neighbors) {
      const nb = territories[nbId];
      if (nb && canPass(nb)) passableDegree++;
    }
    if (passableDegree < 2) continue;

    const canSeverCap = capArticulations.has(cand.id);
    const canSeverSupply =
      supplyArticulations.has(cand.id) || cand.id === singleSupplyRootId;
    if (!canSeverCap && !canSeverSupply) continue;

    let severedCapCount = 0;
    let severedCapTroops = 0;
    if (canSeverCap) {
      const afterCap = runBfsFromRoots([capitalRoot.id], cand.id);
      for (const p of controlledProvs) {
        if (p.id === cand.id) continue;
        if (baselineCapReachable.has(p.id) && !afterCap.has(p.id)) {
          severedCapCount++;
          severedCapTroops += countFriendlyTroopsOn(p);
        }
      }
    }

    let severedSupCount = 0;
    let severedSupTroops = 0;
    if (canSeverSupply) {
      const afterSupply = runSupplyReachableWithout(cand.id);
      for (const p of controlledProvs) {
        if (p.id === cand.id) continue;
        if (baselineSupply.suppliedTerritoryIds.has(p.id) && !afterSupply.has(p.id)) {
          severedSupCount++;
          severedSupTroops += countFriendlyTroopsOn(p);
        }
      }
    }

    if (severedCapCount > 0 || severedSupCount > 0) {
      result[cand.id] = {
        territoryId: cand.id,
        severedSupplyProvinces: severedSupCount,
        severedSupplyTroops: severedSupTroops,
        severedCapitalLandProvinces: severedCapCount,
        severedCapitalLandTroops: severedCapTroops,
      };
    }
  }

  return result;
}

export interface SupplyLineThreatWarning {
  territoryId: string;
  territoryName: string;
  severedProvincesCount: number;
  severedTroops: number;
  isTrueSupplyCut: boolean;
  warningText: string;
}

/**
 * Detects whether an active enemy movement, siege, or battle is currently threatening
 * a player supply-corridor bottleneck (`İkmal Hattı Tehlikede!`).
 */
export function detectThreatenedPlayerSupplyChokepoint(params: {
  playerNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  battles?: ActiveBattle[];
  seaArmies?: SeaArmy[];
}): SupplyLineThreatWarning | null {
  const {
    playerNationId,
    territories,
    nations,
    relations,
    wars,
    movements,
    battles = [],
    seaArmies = [],
  } = params;

  const activeEnemyIds = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(playerNationId)) {
      w.defenders.forEach((id) => activeEnemyIds.add(id));
    } else if (w.defenders.includes(playerNationId)) {
      w.attackers.forEach((id) => activeEnemyIds.add(id));
    }
  }
  if (activeEnemyIds.size === 0) return null;

  const impactMap = computeSupplyChokepointImpactMap({
    nationId: playerNationId,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
  });
  const candidateIds = Object.keys(impactMap);
  if (candidateIds.length === 0) return null;

  const threatenedSet = new Set<string>();
  for (const mv of movements) {
    if (!activeEnemyIds.has(mv.ownerId)) continue;
    if (impactMap[mv.toTerritoryId]) threatenedSet.add(mv.toTerritoryId);
    if (mv.finalDestinationId && impactMap[mv.finalDestinationId]) {
      threatenedSet.add(mv.finalDestinationId);
    }
    if (mv.routeQueue) {
      for (const hId of mv.routeQueue) {
        if (impactMap[hId]) threatenedSet.add(hId);
      }
    }
  }

  for (const b of battles) {
    if (
      impactMap[b.territoryId] &&
      (activeEnemyIds.has(b.attackerId) ||
        activeEnemyIds.has(b.defenderId))
    ) {
      threatenedSet.add(b.territoryId);
    }
  }

  for (const id of candidateIds) {
    const t = territories[id];
    if (t?.siege && activeEnemyIds.has(t.siege.attackerId)) {
      threatenedSet.add(id);
    }
  }

  if (threatenedSet.size === 0) return null;

  let best: SupplyChokepointImpact | null = null;
  let bestScore = -1;
  for (const id of threatenedSet) {
    const imp = impactMap[id];
    const score =
      imp.severedSupplyProvinces * 3000 +
      imp.severedSupplyTroops * 0.5 +
      imp.severedCapitalLandProvinces * 1200 +
      imp.severedCapitalLandTroops * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = imp;
    }
  }
  if (!best) return null;

  const terr = territories[best.territoryId];
  const terrName = terr?.name || best.territoryId;
  const severedCount = Math.max(
    best.severedSupplyProvinces,
    best.severedCapitalLandProvinces
  );
  const severedTroops = Math.max(
    best.severedSupplyTroops,
    best.severedCapitalLandTroops
  );
  const isTrueSupplyCut = best.severedSupplyProvinces > 0;

  return {
    territoryId: best.territoryId,
    territoryName: terrName,
    severedProvincesCount: severedCount,
    severedTroops,
    isTrueSupplyCut,
    warningText: isTrueSupplyCut
      ? `İkmal Hattı Tehlikede! ${terrName} düşerse ${severedCount} eyaletimiz tamamen kuşatılıp açlığa düşecek!`
      : `İkmal Hattı Tehlikede! ${terrName} düşerse ${severedCount} eyaletimizin başkent kara bağlantısı kesilecek!`,
  };
}
