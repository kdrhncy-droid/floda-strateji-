import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  SeaArmy,
  StationedArmy,
  Territory,
} from '../types/game';
import { computeNavalBlockadedTerritoryIds } from './core/combatAndNavalCalc';
import { getOrCreateRelation, isAtWar } from './core/diplomacyHelpers';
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

  if (territory.isOccupied && territory.occupiedById) {
    if (territory.occupiedById === nationId) return true;
    if (isAtWar(wars, nationId, territory.occupiedById)) return false;
    const occRel = getOrCreateRelation(relations, nationId, territory.occupiedById);
    const occNat = nations[territory.occupiedById];
    const myNat = nations[nationId];
    return Boolean(
      occRel.isAllied ||
        occRel.allianceType ||
        occRel.hasMilitaryAccess ||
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
    rel.isAllied ||
      rel.allianceType ||
      rel.hasMilitaryAccess ||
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
  for (const p of ownedProvs) {
    if (p.isOccupied && p.occupiedById && p.occupiedById !== nationId) continue;
    const isCap = Boolean(
      p.isCapital || (nation?.capitalTerritoryId && p.id === nation.capitalTerritoryId)
    );
    const isUnblockadedPort =
      (p.isCoastal || isTerritoryCoastal(p)) && !blockadedPortIds.has(p.id);
    if (isCap || isUnblockadedPort) {
      supplyRootIds.push(p.id);
      suppliedTerritoryIds.add(p.id);
      parentMap[p.id] = null;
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

  // 3. Multi-source BFS across friendly / corridor / controlled territory
  const controllerAllowedCache = new Map<string, boolean>();
  controllerAllowedCache.set(nationId, true);
  const queue = [...supplyRootIds];
  let head = 0;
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
        parentMap[nbId] = curId;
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
}): DailySupplyAdvanceResult {
  const {
    territories,
    nations,
    relations,
    wars,
    seaArmies = [],
    playerNationId,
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
  const allTerritoriesList = Object.values(territories);
  for (const t of allTerritoriesList) {
    if (!t || !t.ownerId) continue;
    let list = ownedProvsByNation.get(t.ownerId);
    if (!list) {
      list = [];
      ownedProvsByNation.set(t.ownerId, list);
    }
    list.push(t);
  }

  const networkCache = new Map<string, NationSupplyNetwork>();
  const getNetwork = (nationId: string): NationSupplyNetwork => {
    let net = networkCache.get(nationId);
    if (!net) {
      net = computeNationSupplyNetwork({
        nationId,
        territories,
        nations,
        relations,
        wars,
        seaArmies,
        precomputedBlockadedIds: blockadedPortIds,
        precomputedOwnedProvs: ownedProvsByNation.get(nationId) ?? [],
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

  for (const t of allTerritoriesList) {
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
        const stSupplied = stNet.suppliedTerritoryIds.has(t.id);
        const prevDays = st.unsuppliedDays || 0;

        if (stSupplied) {
          if (prevDays === 0) return st;
          stationedChanged = true;
          return { ...st, unsuppliedDays: 0 };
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
