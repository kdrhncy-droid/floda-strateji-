import { ActiveWar, Nation, Territory } from "../../types/game";
import { computeCivilizationLegacyModifiers } from "../civilizationLegacyEngine";
import { calculateProvinceDevelopment } from "../simulationEngine";

export type PeaceConferenceMode =
  | 'PEACE_DEMANDS'
  | 'WHITE_PEACE'
  | 'SURRENDER'
  | 'SEPARATE_PEACE';

/**
 * Minimum territory-based war balance percentage required before ANY nation
 * (player or AI) may demand territory in a peace treaty.
 */
export const PEACE_TERRITORY_DEMAND_MIN_SCORE = 90;

export interface PeaceConferenceRequest {
  warId: string;
  mode: PeaceConferenceMode;
  demandedTerritoryIds?: string[];
  fullAnnexation?: boolean;
  demandVassal?: boolean;
  vassalizeEnemy?: boolean;
  demandTribute?: boolean;
  demandReparations?: boolean;
  /**
   * Optional explicit per-province recipient override (territoryId -> recipientNationId on player's side).
   * When omitted and `grantAllyOccupationsToAllies` is false/undefined, conquered provinces go to the
   * winning player rather than silently defaulting to occupying allies.
   */
  recipientByTerritoryId?: Record<string, string>;
  /**
   * When true, provinces personally occupied by an ally default to that ally (unless overridden
   * in `recipientByTerritoryId`). Defaults to `false` so the player controls ally rewards.
   */
  grantAllyOccupationsToAllies?: boolean;
}

export interface PeaceScoreCostContext {
  victorNation?: Nation;
  victorProvinceCount?: number;
  defeatedProvinceCount?: number;
}

/**
 * AoH3 `GV_Peace`-inspired Province Peace Score Cost:
 * - Scales with local province development & urbanization (`dev.developmentScore`)
 * - Scales with defeated nation's sovereign size vs victor's size so medium/large countries
 *   (like 11-province Greece) CANNOT be 100% annexed in a single war even at 100/100 warscore,
 *   while 1–3 province microstates still fit within 100 points.
 * - Discounts reconquest of Core (`Öz Vatan`) provinces (-30%) and `CONQUEST_CLAIMS` Civilization Legacy (-6%..-18%).
 */
export function calculateProvincePeaceScoreCost(
  territory: Territory,
  ownerNation: Nation | undefined,
  isOccupiedByUs: boolean,
  context?: PeaceScoreCostContext
): number {
  const dev = calculateProvinceDevelopment(territory, ownerNation);
  const baseDevCost = Math.round(
    Math.max(13, Math.min(38, 12 + dev.developmentScore * 0.28))
  );

  const defeatedProvs = Math.max(1, context?.defeatedProvinceCount ?? 5);
  const victorProvs = Math.max(1, context?.victorProvinceCount ?? 10);
  const sizeRatio = victorProvs / defeatedProvs;

  const capitalBonus = territory.isCapital
    ? defeatedProvs <= 3
      ? 8
      : defeatedProvs <= 7
      ? 15
      : 22
    : 0;

  let sovereigntyScale = 1.0;
  if (defeatedProvs <= 3) {
    sovereigntyScale = sizeRatio >= 4 ? 0.84 : 0.9;
  } else if (defeatedProvs <= 6) {
    sovereigntyScale = sizeRatio >= 5 ? 0.96 : 1.08;
  } else {
    sovereigntyScale = sizeRatio >= 6 ? 1.1 : 1.22;
  }

  const rawCost = (baseDevCost + capitalBonus) * sovereigntyScale;
  let adjusted = isOccupiedByUs ? rawCost * 0.76 : rawCost * 1.12;

  if (context?.victorNation && territory.coreOwnerId === context.victorNation.id) {
    adjusted *= 0.7;
  }

  if (context?.victorNation) {
    const legMods = computeCivilizationLegacyModifiers(context.victorNation);
    adjusted *= legMods.peaceWarScoreCostMult;
    if (context.victorNation.unlockedTechs?.includes('adm_9')) {
      adjusted *= 0.9;
    }
  }

  return Math.max(6, Math.min(48, Math.round(adjusted)));
}

export interface ProvinceBorderProximity {
  hopDist: number;
  minGeoDist: number;
}

/**
 * Computes shortest topological hop distance (BFS through `territory.neighbors`) and minimum
 * geographic centroid distance from `anchorIds` (player's homeland provinces) to every reachable province.
 */
export function computeBorderProximities(
  anchorIds: string[],
  territories: Record<string, Territory>
): Map<string, ProvinceBorderProximity> {
  const hopMap = new Map<string, number>();
  const queue: string[] = [];
  const anchorCoords: [number, number][] = [];

  for (const id of anchorIds) {
    const t = territories[id];
    if (!t) continue;
    hopMap.set(id, 0);
    queue.push(id);
    if (Array.isArray(t.centroid) && t.centroid.length >= 2) {
      anchorCoords.push(t.centroid);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curId = queue[head++];
    const curHop = hopMap.get(curId)!;
    const neighbors = territories[curId]?.neighbors || [];
    for (const nId of neighbors) {
      if (!territories[nId] || hopMap.has(nId)) continue;
      hopMap.set(nId, curHop + 1);
      queue.push(nId);
    }
  }

  const result = new Map<string, ProvinceBorderProximity>();
  for (const [id, terr] of Object.entries(territories)) {
    if (!terr) continue;
    const hopDist = hopMap.get(id) ?? Number.POSITIVE_INFINITY;
    let minGeoDist = Number.POSITIVE_INFINITY;
    if (Array.isArray(terr.centroid) && terr.centroid.length >= 2 && anchorCoords.length > 0) {
      const [lon, lat] = terr.centroid;
      const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
      for (const [aLon, aLat] of anchorCoords) {
        let dLon = Math.abs(lon - aLon);
        if (dLon > 180) dLon = 360 - dLon;
        const dLat = lat - aLat;
        const dist = Math.hypot(dLon * cosLat, dLat);
        if (dist < minGeoDist) minGeoDist = dist;
      }
    }
    result.set(id, { hopDist, minGeoDist });
  }
  return result;
}

/**
 * Picks provinces closest to `victorNation`'s borders using iterative frontier expansion:
 * prefers provinces directly bordering the player's homeland (or already-picked frontier tiles),
 * then shortest BFS hop distance and physical border proximity, while staying within `availableBudget`.
 */
export function suggestBorderNearestPeaceProvinces(params: {
  claimableEnemyProvinces: Territory[];
  allTerritories: Record<string, Territory>;
  playerNationId: string;
  playerSideIds: string[];
  victorNation?: Nation;
  enemyNation?: Nation;
  availableBudget: number;
  victorProvinceCount?: number;
  onlyOccupied?: boolean;
}): string[] {
  const {
    claimableEnemyProvinces,
    allTerritories,
    playerNationId,
    playerSideIds,
    victorNation,
    enemyNation,
    availableBudget,
    victorProvinceCount,
    onlyOccupied = false,
  } = params;

  const anchorIds = Object.values(allTerritories)
    .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
    .map((t) => t.id);
  const fallbackAnchors =
    anchorIds.length > 0
      ? anchorIds
      : Object.values(allTerritories)
          .filter(
            (t) =>
              t &&
              (t.ownerId === playerNationId ||
                t.coreOwnerId === playerNationId ||
                t.occupiedFromId === playerNationId)
          )
          .map((t) => t.id);

  const proximities = computeBorderProximities(fallbackAnchors, allTerritories);
  const frontierSet = new Set<string>(fallbackAnchors);
  const defeatedProvinceCount = claimableEnemyProvinces.length;

  const pool = claimableEnemyProvinces
    .map((terr) => {
      const isOccupiedByUs =
        playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
      const isOccupiedByPlayer =
        terr.ownerId === playerNationId && Boolean(terr.isOccupied);
      const isCore = Boolean(
        victorNation && terr.coreOwnerId === victorNation.id
      );
      const cost = calculateProvincePeaceScoreCost(
        terr,
        enemyNation,
        isOccupiedByUs,
        {
          victorNation,
          victorProvinceCount,
          defeatedProvinceCount,
        }
      );
      const prox = proximities.get(terr.id) ?? {
        hopDist: Number.POSITIVE_INFINITY,
        minGeoDist: Number.POSITIVE_INFINITY,
      };
      return {
        terr,
        isOccupiedByUs,
        isOccupiedByPlayer,
        isCore,
        cost,
        hopDist: prox.hopDist,
        minGeoDist: prox.minGeoDist,
      };
    })
    .filter((item) => (!onlyOccupied ? true : item.isOccupiedByUs));

  const picked: string[] = [];
  const pickedSet = new Set<string>();
  let remainingBudget = Math.max(0, availableBudget);

  while (true) {
    const candidates = pool.filter(
      (item) => !pickedSet.has(item.terr.id) && item.cost <= remainingBudget
    );
    if (candidates.length === 0) break;

    candidates.sort((a, b) => {
      const aAdj = a.terr.neighbors?.some((n) => frontierSet.has(n)) ? 1 : 0;
      const bAdj = b.terr.neighbors?.some((n) => frontierSet.has(n)) ? 1 : 0;
      if (aAdj !== bAdj) return bAdj - aAdj;

      if (a.hopDist !== b.hopDist) return a.hopDist - b.hopDist;

      if (Math.abs(a.minGeoDist - b.minGeoDist) > 1e-4) {
        return a.minGeoDist - b.minGeoDist;
      }

      if (a.isOccupiedByPlayer !== b.isOccupiedByPlayer) {
        return a.isOccupiedByPlayer ? -1 : 1;
      }
      if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
      if (Boolean(a.terr.isCapital) !== Boolean(b.terr.isCapital)) {
        return a.terr.isCapital ? 1 : -1;
      }
      return a.cost - b.cost;
    });

    const best = candidates[0];
    picked.push(best.terr.id);
    pickedSet.add(best.terr.id);
    frontierSet.add(best.terr.id);
    remainingBudget -= best.cost;
  }

  return picked;
}

/**
 * Greedily selects the highest-priority claimable provinces (occupied player cores first,
 * then occupied non-capitals, then occupied capital) that fit strictly within `availableBudget`.
 */
export function pickBudgetFittingPeaceProvinces(params: {
  claimableEnemyProvinces: Territory[];
  playerSideIds: string[];
  victorNation?: Nation;
  enemyNation?: Nation;
  availableBudget: number;
  victorProvinceCount?: number;
  onlyOccupied?: boolean;
}): string[] {
  const {
    claimableEnemyProvinces,
    playerSideIds,
    victorNation,
    enemyNation,
    availableBudget,
    victorProvinceCount,
    onlyOccupied = true,
  } = params;

  const defeatedProvinceCount = claimableEnemyProvinces.length;
  const scored = claimableEnemyProvinces
    .map((terr) => {
      const isOccupiedByUs =
        playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
      const isOccupiedByPlayer =
        Boolean(victorNation && terr.ownerId === victorNation.id) &&
        Boolean(terr.isOccupied);
      const isCore = Boolean(
        victorNation && terr.coreOwnerId === victorNation.id
      );
      const cost = calculateProvincePeaceScoreCost(
        terr,
        enemyNation,
        isOccupiedByUs,
        {
          victorNation,
          victorProvinceCount,
          defeatedProvinceCount,
        }
      );
      return { terr, isOccupiedByUs, isOccupiedByPlayer, isCore, cost };
    })
    .filter((item) => (!onlyOccupied ? true : item.isOccupiedByUs))
    .sort((a, b) => {
      if (a.isOccupiedByPlayer !== b.isOccupiedByPlayer) {
        return a.isOccupiedByPlayer ? -1 : 1;
      }
      if (a.isOccupiedByUs !== b.isOccupiedByUs) {
        return a.isOccupiedByUs ? -1 : 1;
      }
      if (a.isCore !== b.isCore) {
        return a.isCore ? -1 : 1;
      }
      if (Boolean(a.terr.isCapital) !== Boolean(b.terr.isCapital)) {
        return a.terr.isCapital ? 1 : -1;
      }
      return a.cost - b.cost;
    });

  const picked: string[] = [];
  let spent = 0;
  for (const item of scored) {
    if (spent + item.cost <= availableBudget) {
      picked.push(item.terr.id);
      spent += item.cost;
    }
  }
  return picked;
}

export interface WarPeaceBudgetInfo {
  signedWarScore: number;
  /** Strictly territory-occupation-based symmetric balance percentage (-100 to +100) */
  warBalanceScore: number;
  occupiedEnemyProvinces: Territory[];
  playerOccupiedEnemyProvinces: Territory[];
  allyOccupiedEnemyProvinces: Territory[];
  claimableEnemyProvinces: Territory[];
  occupiedPlayerProvinces: Territory[];
  availableBudget: number;
  enemyNationId: string;
  isPlayerAttackerSide: boolean;
  isPlayerWarLeader: boolean;
  allyWarLeaderId?: string;
}

export function calculateWarPeaceBudget(
  war: ActiveWar,
  playerNationId: string,
  territories: Record<string, Territory>,
  explicitEnemyId?: string
): WarPeaceBudgetInfo {
  const isPlayerAttackerSide =
    war.attackerId === playerNationId || war.attackers.includes(playerNationId);
  const isPlayerWarLeader =
    war.attackerId === playerNationId || war.defenderId === playerNationId;
  const allyWarLeaderId = isPlayerWarLeader
    ? undefined
    : isPlayerAttackerSide
    ? war.attackerId
    : war.defenderId;
  const enemyNationId =
    explicitEnemyId || (isPlayerAttackerSide ? war.defenderId : war.attackerId);
  const playerSideIds = Array.from(
    new Set([
      playerNationId,
      ...(isPlayerAttackerSide ? war.attackers : war.defenders),
    ])
  );
  const enemySideIds = Array.from(
    new Set([
      enemyNationId,
      ...(isPlayerAttackerSide ? war.defenders : war.attackers),
    ])
  );

  const signedWarScore = isPlayerAttackerSide
    ? war.attackerWarScore
    : -war.attackerWarScore;

  // Claimable enemy provinces: STRICTLY homeland/owned provinces of the primary war opponent (`enemyNationId`).
  // NEVER include allied or player cities temporarily occupied by `enemyNationId` (`t.isOccupied === true`)!
  const allPrimaryEnemyProvinces = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (!t.isOccupied && t.ownerId === enemyNationId) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (
      playerSideIds.includes(t.ownerId) &&
      t.isOccupied &&
      preOccOwner === enemyNationId
    ) {
      return true;
    }
    return false;
  });

  // When player is a junior war partner (an AI ally is war leader), player can only claim provinces
  // that `playerNationId` personally occupied — never the AI war leader's conquests!
  const claimableEnemyProvinces = isPlayerWarLeader
    ? allPrimaryEnemyProvinces
    : allPrimaryEnemyProvinces.filter(
        (t) => t.isOccupied && t.ownerId === playerNationId
      );

  const occupiedEnemyProvinces = allPrimaryEnemyProvinces.filter(
    (t) => playerSideIds.includes(t.ownerId) && Boolean(t.isOccupied)
  );
  const playerOccupiedEnemyProvinces = occupiedEnemyProvinces.filter(
    (t) => t.ownerId === playerNationId
  );
  const allyOccupiedEnemyProvinces = occupiedEnemyProvinces.filter(
    (t) => t.ownerId !== playerNationId
  );

  // Player's own homeland provinces (owned or currently occupied by enemy coalition) for symmetric war balance
  const playerOriginalProvinces = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (t.ownerId === playerNationId && !t.isOccupied) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (
      enemySideIds.includes(t.ownerId) &&
      t.isOccupied &&
      preOccOwner === playerNationId
    ) {
      return true;
    }
    return false;
  });

  const occupiedPlayerProvinces = playerOriginalProvinces.filter(
    (t) => enemySideIds.includes(t.ownerId) && Boolean(t.isOccupied)
  );

  const totalEnemyOriginalCount = Math.max(1, allPrimaryEnemyProvinces.length);
  const totalPlayerOriginalCount = Math.max(1, playerOriginalProvinces.length);
  const allEnemyOccupied =
    allPrimaryEnemyProvinces.length > 0 &&
    occupiedEnemyProvinces.length >= allPrimaryEnemyProvinces.length;
  const allPlayerOccupied =
    playerOriginalProvinces.length > 0 &&
    occupiedPlayerProvinces.length >= playerOriginalProvinces.length;

  const enemyOccRatio =
    allPrimaryEnemyProvinces.length > 0
      ? occupiedEnemyProvinces.length / totalEnemyOriginalCount
      : 0;
  const playerOccRatio =
    playerOriginalProvinces.length > 0
      ? occupiedPlayerProvinces.length / totalPlayerOriginalCount
      : 0;

  // Strictly territory-based symmetric war balance percentage (-100..+100):
  // Changes ONLY when primary enemy vs player territories are captured/occupied.
  let warBalanceScore = 0;
  if (allEnemyOccupied && !allPlayerOccupied) {
    warBalanceScore = 100;
  } else if (allPlayerOccupied && !allEnemyOccupied) {
    warBalanceScore = -100;
  } else {
    const rawPct = Math.round((enemyOccRatio - playerOccRatio) * 100);
    warBalanceScore = Math.max(-99, Math.min(99, rawPct));
  }

  const availableBudget = allEnemyOccupied
    ? 100
    : Math.max(0, Math.min(100, warBalanceScore));

  return {
    signedWarScore,
    warBalanceScore,
    occupiedEnemyProvinces,
    playerOccupiedEnemyProvinces,
    allyOccupiedEnemyProvinces,
    claimableEnemyProvinces,
    occupiedPlayerProvinces,
    availableBudget,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  };
}
