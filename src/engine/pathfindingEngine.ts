import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import { getOrCreateRelation, isAtWar } from './simulationEngine';
import {
  checkStraitMilitaryBlockade,
  findStraitForCrossingEdge,
} from './straitsAndTradeEngine';
import { findHostileSeaControlFleet } from './navalFleetEngine';

function isMaritimeNeighborHop(fromId: string, toId: string): boolean {
  if (findStraitForCrossingEdge(fromId, toId)) return true;
  return fromId.startsWith('isl_') !== toId.startsWith('isl_');
}

export interface PathfindingResult {
  reachable: boolean;
  /** Ordered list of territory IDs AFTER fromId, ending at toId (e.g. [step1, step2, ..., toId]) */
  hops: string[];
  blockedReason?: string;
}

export interface CorridorTransitPlan {
  reachableWithAccess: boolean;
  /** Ordered unique neutral nation IDs along the shortest corridor that currently block passage */
  transitNationIds: string[];
  /** First neutral country encountered on the corridor whose Military Access is needed immediately */
  firstBlockingNationId: string | null;
  hops: string[];
}

export function sphericalDegDist(a: [number, number], b: [number, number]): number {
  let dLon = Math.abs(a[0] - b[0]);
  if (dLon > 180) dLon = 360 - dLon;
  const dLat = a[1] - b[1];
  const avgLatRad = ((a[1] + b[1]) * 0.5 * Math.PI) / 180;
  const cosLat = Math.max(0.15, Math.cos(avgLatRad));
  return Math.hypot(dLon * cosLat, dLat);
}

/**
 * Checks whether `moverNationId` can legally enter `terr` during a multi-province march.
 * - Friendly / Allied / Vassal / Military Access provinces: traversable & can continue further.
 * - Hostile (at war) provinces, OR explicit target `toId` when initiating war: enterable as a terminal attack step (Zone of Control stops further pass-through until conquered).
 */
export function classifyTerritoryTraversal(params: {
  terr: Territory;
  toId: string;
  moverNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  allowTargetWarDeclaration?: boolean;
}): 'FRIENDLY_PASS' | 'HOSTILE_STOP' | 'BLOCKED' {
  const {
    terr,
    toId,
    moverNationId,
    nations,
    relations,
    wars,
    allowTargetWarDeclaration = true,
  } = params;

  if (terr.ownerId === moverNationId) {
    return 'FRIENDLY_PASS';
  }

  const owner = nations[terr.ownerId];
  const mover = nations[moverNationId];
  if (
    owner?.vassalOf === moverNationId ||
    mover?.vassalOf === terr.ownerId
  ) {
    return 'FRIENDLY_PASS';
  }

  if (isAtWar(wars, moverNationId, terr.ownerId)) {
    return 'HOSTILE_STOP';
  }

  const rel = getOrCreateRelation(relations, moverNationId, terr.ownerId);
  if (rel.isAllied || rel.hasMilitaryAccess) {
    return 'FRIENDLY_PASS';
  }

  if (allowTargetWarDeclaration && terr.id === toId) {
    return 'HOSTILE_STOP';
  }

  return 'BLOCKED';
}

function terrainCostMultiplier(terrain?: Territory['terrain']): number {
  switch (terrain) {
    case 'DAGLIK':
      return 1.45;
    case 'COL':
      return 1.3;
    case 'ORMAN':
      return 1.2;
    default:
      return 1.0;
  }
}

/**
 * Pure A* shortest-path route planner across the Territory neighbor graph.
 * Eliminates the single-neighbor march limitation while enforcing Military Access & Zone of Control.
 */
export function findArmyRouteAStar(params: {
  fromId: string;
  toId: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets?: NavalFleet[];
  allowTargetWarDeclaration?: boolean;
}): PathfindingResult {
  const {
    fromId,
    toId,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
    allowTargetWarDeclaration = true,
  } = params;

  if (fromId === toId) {
    return { reachable: false, hops: [], blockedReason: 'Aynı eyalet seçildi.' };
  }

  const start = territories[fromId];
  const goal = territories[toId];
  if (!start || !goal) {
    return { reachable: false, hops: [], blockedReason: 'Bölge bulunamadı.' };
  }

  let lastStraitBlockReason: string | undefined;

  // Direct neighbor fast-path if legal and not blocked by hostile naval blockade
  if (start.neighbors.includes(toId)) {
    const directAccess = classifyTerritoryTraversal({
      terr: goal,
      toId,
      moverNationId,
      nations,
      relations,
      wars,
      allowTargetWarDeclaration,
    });
    if (directAccess !== 'BLOCKED') {
      const straitCheck = checkStraitMilitaryBlockade({
        fromId,
        toId,
        moverNationId,
        territories,
        wars,
      });
      const seaFleetBlocker =
        navalFleets && navalFleets.length > 0 && isMaritimeNeighborHop(fromId, toId)
          ? findHostileSeaControlFleet({
              fromCoords: start.centroid,
              toCoords: goal.centroid,
              fromTerritory: start,
              moverNationId,
              navalFleets,
              wars,
            })
          : null;
      if (!straitCheck.blocked && !seaFleetBlocker) {
        return { reachable: true, hops: [toId] };
      }
      lastStraitBlockReason = seaFleetBlocker
        ? `${seaFleetBlocker.name} deniz hâkimiyetini tutuyor! Önce kendi donanmanızı gönderip düşman gemilerini yok etmeden bu deniz geçidinden asker çıkaramazsınız.`
        : straitCheck.reason;
    }
  }

  const openSet = new Set<string>([fromId]);
  const cameFrom: Record<string, string> = {};
  const gScore: Record<string, number> = { [fromId]: 0 };
  const fScore: Record<string, number> = {
    [fromId]: sphericalDegDist(start.centroid, goal.centroid),
  };

  let visitedCount = 0;
  const MAX_VISITED = 1500;

  while (openSet.size > 0 && visitedCount < MAX_VISITED) {
    visitedCount++;

    let currentId: string | null = null;
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore[id] ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentId = id;
      }
    }

    if (!currentId) break;
    if (currentId === toId) {
      const hops: string[] = [];
      let cur = toId;
      while (cur !== fromId) {
        hops.push(cur);
        cur = cameFrom[cur];
        if (!cur) break;
      }
      hops.reverse();
      return { reachable: true, hops };
    }

    openSet.delete(currentId);
    const curTerr = territories[currentId];
    if (!curTerr) continue;

    // Zone of Control (ZoC): If currentId is a hostile enemy territory (and not the start),
    // the army must conquer it before marching past it into deeper enemy provinces.
    if (currentId !== fromId) {
      const curClass = classifyTerritoryTraversal({
        terr: curTerr,
        toId,
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration,
      });
      if (curClass === 'HOSTILE_STOP') {
        continue;
      }
    }

    for (const nbId of curTerr.neighbors) {
      const nbTerr = territories[nbId];
      if (!nbTerr) continue;

      const access = classifyTerritoryTraversal({
        terr: nbTerr,
        toId,
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration,
      });

      if (access === 'BLOCKED') continue;
      // Cannot use an intermediate hostile province as a transit corridor unless it IS the destination
      if (access === 'HOSTILE_STOP' && nbId !== toId) continue;

      const straitCheck = checkStraitMilitaryBlockade({
        fromId: currentId,
        toId: nbId,
        moverNationId,
        territories,
        wars,
      });
      if (straitCheck.blocked) {
        lastStraitBlockReason = straitCheck.reason;
        continue;
      }

      if (navalFleets && navalFleets.length > 0 && isMaritimeNeighborHop(currentId, nbId)) {
        const seaFleetBlocker = findHostileSeaControlFleet({
          fromCoords: curTerr.centroid,
          toCoords: nbTerr.centroid,
          fromTerritory: curTerr,
          moverNationId,
          navalFleets,
          wars,
        });
        if (seaFleetBlocker) {
          lastStraitBlockReason = `${seaFleetBlocker.name} deniz hâkimiyetini tutuyor! Önce kendi donanmanızı gönderip düşman gemilerini yok etmeden bu deniz geçidinden asker çıkaramazsınız.`;
          continue;
        }
      }

      const stepDist = Math.max(
        0.05,
        sphericalDegDist(curTerr.centroid, nbTerr.centroid) *
          terrainCostMultiplier(nbTerr.terrain)
      );
      const tentativeG = (gScore[currentId] ?? Infinity) + stepDist;

      if (tentativeG < (gScore[nbId] ?? Infinity)) {
        cameFrom[nbId] = currentId;
        gScore[nbId] = tentativeG;
        fScore[nbId] =
          tentativeG + sphericalDegDist(nbTerr.centroid, goal.centroid);
        openSet.add(nbId);
      }
    }
  }

  return {
    reachable: false,
    hops: [],
    blockedReason:
      lastStraitBlockReason ||
      'Hedefe ulaşılabilir kara/deniz koridoru yok! (Aradaki tarafsız ülkelerden Askeri Geçiş İzni alın veya sınır kalelerini önce fethedin.)',
  };
}

/**
 * Verifies that a direct naval/amphibious movement (`fromCoords -> toCoords`) crosses open water
 * without flying straight over dry inland provinces or third-party neutral countries' territory.
 */
export function canCrossBySeaWithoutViolatingNeutralLand(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  fromId?: string;
  toId?: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets?: NavalFleet[];
}): boolean {
  const {
    fromCoords,
    toCoords,
    fromId,
    toId,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
  } = params;

  if (navalFleets && navalFleets.length > 0) {
    const seaBlocker = findHostileSeaControlFleet({
      fromCoords,
      toCoords,
      fromTerritory: fromId ? territories[fromId] : null,
      moverNationId,
      navalFleets,
      wars,
    });
    if (seaBlocker) {
      return false;
    }
  }

  let dLon = toCoords[0] - fromCoords[0];
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  const dLat = toCoords[1] - fromCoords[1];
  const avgLatRad = ((fromCoords[1] + toCoords[1]) * 0.5 * Math.PI) / 180;
  const cosLat = Math.max(0.15, Math.cos(avgLatRad));

  const vx = dLon * cosLat;
  const vy = dLat;
  const lenSq = vx * vx + vy * vy;
  const segLen = Math.sqrt(lenSq);
  if (segLen < 1.35) {
    return true;
  }

  for (const t of Object.values(territories)) {
    if (!t || !t.centroid || t.id === fromId || t.id === toId) continue;

    let pLon = t.centroid[0] - fromCoords[0];
    if (pLon > 180) pLon -= 360;
    if (pLon < -180) pLon += 360;
    const px = pLon * cosLat;
    const py = t.centroid[1] - fromCoords[1];

    const u = (px * vx + py * vy) / lenSq;
    if (u < 0.18 || u > 0.82) continue;

    const cx = u * vx;
    const cy = u * vy;
    const perpDist = Math.hypot(px - cx, py - cy);

    const isStrictlyInland =
      t.isCoastal === false && t.resource !== 'TICARET_BOGAZI';
    if (isStrictlyInland && perpDist <= 1.35) {
      return false;
    }

    const traversal = classifyTerritoryTraversal({
      terr: t,
      toId: toId || '',
      moverNationId,
      nations,
      relations,
      wars,
      allowTargetWarDeclaration: false,
    });
    if (traversal === 'BLOCKED' && perpDist <= 1.15) {
      return false;
    }
  }

  return true;
}

/**
 * Finds the best overland corridor between `fromId` and `toId` when neutral buffer nations
 * currently block `findArmyRouteAStar`. Returns the ordered neutral nation IDs whose
 * Military Access (via diplomacy, gold offer, or ultimatum) is required to open the front.
 */
export function findCorridorTransitNationsAStar(params: {
  fromId: string;
  toId: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): CorridorTransitPlan {
  const {
    fromId,
    toId,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
  } = params;

  const empty: CorridorTransitPlan = {
    reachableWithAccess: false,
    transitNationIds: [],
    firstBlockingNationId: null,
    hops: [],
  };

  if (fromId === toId) return empty;
  const start = territories[fromId];
  const goal = territories[toId];
  if (!start || !goal) return empty;

  const goalOwnerId = goal.ownerId;
  const openSet = new Set<string>([fromId]);
  const cameFrom: Record<string, string> = {};
  const gScore: Record<string, number> = { [fromId]: 0 };
  const fScore: Record<string, number> = {
    [fromId]: sphericalDegDist(start.centroid, goal.centroid),
  };

  let visitedCount = 0;
  const MAX_VISITED = 1500;

  while (openSet.size > 0 && visitedCount < MAX_VISITED) {
    visitedCount++;

    let currentId: string | null = null;
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore[id] ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentId = id;
      }
    }
    if (!currentId) break;

    const curTerr = territories[currentId];
    if (!curTerr) {
      openSet.delete(currentId);
      continue;
    }

    if (
      currentId === toId ||
      (currentId !== fromId &&
        goalOwnerId !== moverNationId &&
        curTerr.ownerId === goalOwnerId)
    ) {
      const hops: string[] = [];
      let cur: string | undefined = currentId;
      while (cur && cur !== fromId) {
        hops.push(cur);
        cur = cameFrom[cur];
      }
      hops.reverse();

      const transitNationIds: string[] = [];
      const seen = new Set<string>();
      for (const hId of hops) {
        const hTerr = territories[hId];
        if (!hTerr) continue;
        const access = classifyTerritoryTraversal({
          terr: hTerr,
          toId,
          moverNationId,
          nations,
          relations,
          wars,
          allowTargetWarDeclaration: true,
        });
        if (
          access === 'BLOCKED' &&
          hTerr.ownerId !== moverNationId &&
          hTerr.ownerId !== goalOwnerId &&
          !seen.has(hTerr.ownerId)
        ) {
          seen.add(hTerr.ownerId);
          transitNationIds.push(hTerr.ownerId);
        }
      }

      return {
        reachableWithAccess: transitNationIds.length > 0,
        transitNationIds,
        firstBlockingNationId: transitNationIds[0] || null,
        hops,
      };
    }

    openSet.delete(currentId);

    for (const nbId of curTerr.neighbors) {
      const nbTerr = territories[nbId];
      if (!nbTerr) continue;

      const straitCheck = checkStraitMilitaryBlockade({
        fromId: currentId,
        toId: nbId,
        moverNationId,
        territories,
        wars,
      });
      if (straitCheck.blocked) continue;

      const access = classifyTerritoryTraversal({
        terr: nbTerr,
        toId,
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration: true,
      });

      // Cannot march through unrelated hostile war enemies unless they ARE the goal nation
      if (
        access === 'HOSTILE_STOP' &&
        nbId !== toId &&
        nbTerr.ownerId !== goalOwnerId
      ) {
        continue;
      }

      let stepCost = Math.max(
        0.05,
        sphericalDegDist(curTerr.centroid, nbTerr.centroid) *
          terrainCostMultiplier(nbTerr.terrain)
      );

      if (access === 'BLOCKED') {
        const nbOwner = nations[nbTerr.ownerId];
        if (!nbOwner || nbOwner.isEliminated) continue;
        const relToMover = getOrCreateRelation(
          relations,
          moverNationId,
          nbTerr.ownerId
        );
        const relToGoal =
          goalOwnerId && goalOwnerId !== nbTerr.ownerId
            ? getOrCreateRelation(relations, nbTerr.ownerId, goalOwnerId)
            : null;
        const enteringNewNeutral = curTerr.ownerId !== nbTerr.ownerId;
        let diploPenalty = enteringNewNeutral ? 14 : 0;
        if (relToMover.hasEmbargo || relToMover.score < -35) {
          diploPenalty += enteringNewNeutral ? 12 : 1.5;
        }
        if (relToGoal?.isAllied || Boolean(relToGoal?.allianceType)) {
          diploPenalty += enteringNewNeutral ? 24 : 2.5;
        }
        stepCost = stepCost * 1.3 + diploPenalty;
      }

      const tentativeG = (gScore[currentId] ?? Infinity) + stepCost;
      if (tentativeG < (gScore[nbId] ?? Infinity)) {
        cameFrom[nbId] = currentId;
        gScore[nbId] = tentativeG;
        fScore[nbId] =
          tentativeG + sphericalDegDist(nbTerr.centroid, goal.centroid);
        openSet.add(nbId);
      }
    }
  }

  return empty;
}


