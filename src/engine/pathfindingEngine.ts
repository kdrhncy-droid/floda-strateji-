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
  /** Warships sail freely past neutral coastlines & islands and navigate narrow straits */
  isNavalWarship?: boolean;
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
    isNavalWarship = false,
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
  if (segLen < (isNavalWarship ? 0.9 : 1.35)) {
    return true;
  }

  const inlandClearance = isNavalWarship ? 0.62 : 1.35;

  for (const t of Object.values(territories)) {
    if (!t || !t.centroid || t.id === fromId || t.id === toId) continue;

    let pLon = t.centroid[0] - fromCoords[0];
    if (pLon > 180) pLon -= 360;
    if (pLon < -180) pLon += 360;
    const px = pLon * cosLat;
    const py = t.centroid[1] - fromCoords[1];

    const u = (px * vx + py * vy) / lenSq;
    if (u < (isNavalWarship ? 0.08 : 0.18) || u > (isNavalWarship ? 0.92 : 0.82)) {
      continue;
    }

    const cx = u * vx;
    const cy = u * vy;
    const dx = px - cx;
    const dy = py - cy;
    const perpDistSq = dx * dx + dy * dy;
    const maxCheckDist = Math.max(inlandClearance, isNavalWarship ? 0 : 1.15);
    if (perpDistSq > maxCheckDist * maxCheckDist) {
      continue;
    }
    const perpDist = Math.sqrt(perpDistSq);

    const isStrictlyInland =
      t.isCoastal === false && t.resource !== 'TICARET_BOGAZI';
    if (isStrictlyInland && perpDist <= inlandClearance) {
      return false;
    }

    // Embarked land convoys cannot skim neutral non-allied coastlines; warships navigate open waters freely.
    if (!isNavalWarship && perpDist <= 1.15) {
      const traversal = classifyTerritoryTraversal({
        terr: t,
        toId: toId || '',
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration: false,
      });
      if (traversal === 'BLOCKED') {
        return false;
      }
    }
  }

  return true;
}

const MARITIME_WAYPOINT_NODES: Array<{
  id: string;
  coords: [number, number];
}> = [
  { id: 'bosphorus_n', coords: [29.1, 41.45] },
  { id: 'bosphorus_strait', coords: [28.98, 41.05] },
  { id: 'marmara_w', coords: [27.6, 40.68] },
  { id: 'dardanelles', coords: [26.15, 39.96] },
  { id: 'blacksea_w', coords: [29.8, 42.75] },
  { id: 'blacksea_c', coords: [33.5, 43.2] },
  { id: 'blacksea_e', coords: [38.5, 42.6] },
  { id: 'aegean_n', coords: [25.05, 39.35] },
  { id: 'aegean_s', coords: [25.45, 36.8] },
  { id: 'east_med', coords: [30.8, 34.8] },
  { id: 'levant', coords: [34.2, 34.1] },
  { id: 'suez_n', coords: [32.55, 31.45] },
  { id: 'crete_w', coords: [22.6, 35.6] },
  { id: 'ionian', coords: [20.4, 36.9] },
  { id: 'adriatic_s', coords: [18.8, 39.8] },
  { id: 'adriatic_c', coords: [15.8, 42.4] },
  { id: 'adriatic_n', coords: [13.5, 44.5] },
  { id: 'sicily_strait', coords: [12.3, 37.0] },
  { id: 'tyrrhenian', coords: [11.8, 40.3] },
  { id: 'west_med', coords: [4.5, 39.5] },
  { id: 'gibraltar', coords: [-5.6, 35.95] },
  { id: 'portugal_w', coords: [-10.5, 39.5] },
  { id: 'biscay', coords: [-5.2, 45.8] },
  { id: 'channel', coords: [-1.8, 49.8] },
  { id: 'dover', coords: [1.5, 51.1] },
  { id: 'north_sea', coords: [3.2, 55.2] },
  { id: 'skagerrak', coords: [9.8, 57.9] },
  { id: 'baltic_w', coords: [14.8, 55.3] },
  { id: 'baltic_e', coords: [20.5, 59.0] },
  { id: 'finland_gulf', coords: [28.2, 60.05] },
  { id: 'red_sea_n', coords: [34.6, 26.5] },
  { id: 'red_sea_s', coords: [41.5, 15.0] },
  { id: 'aden', coords: [46.0, 12.6] },
  { id: 'hormuz', coords: [56.5, 26.3] },
  { id: 'arabian_sea', coords: [62.0, 16.0] },
  { id: 'indian_ocean', coords: [75.0, 5.0] },
  { id: 'bengal', coords: [87.0, 13.5] },
  { id: 'malacca', coords: [100.5, 3.2] },
  { id: 'south_china', coords: [113.0, 14.5] },
  { id: 'east_china', coords: [124.5, 29.0] },
  { id: 'japan_sea', coords: [134.0, 39.0] },
  { id: 'north_atlantic', coords: [-30.0, 38.0] },
  { id: 'caribbean', coords: [-72.0, 17.0] },
  { id: 'cape_good_hope', coords: [18.0, -35.8] },
  { id: 'south_atlantic', coords: [-25.0, -22.0] },
  { id: 'cape_horn', coords: [-67.0, -56.5] },
  { id: 'pacific_w', coords: [152.0, 24.0] },
  { id: 'pacific_c', coords: [-155.0, 20.0] },
  { id: 'pacific_e', coords: [-105.0, 14.0] },
];

const MARITIME_WAYPOINT_EDGES: Array<[string, string]> = [
  ['blacksea_w', 'bosphorus_n'],
  ['blacksea_w', 'blacksea_c'],
  ['blacksea_c', 'blacksea_e'],
  ['blacksea_c', 'bosphorus_n'],
  ['bosphorus_n', 'bosphorus_strait'],
  ['bosphorus_strait', 'marmara_w'],
  ['marmara_w', 'dardanelles'],
  ['dardanelles', 'aegean_n'],
  ['aegean_n', 'aegean_s'],
  ['aegean_s', 'east_med'],
  ['aegean_s', 'crete_w'],
  ['east_med', 'levant'],
  ['east_med', 'suez_n'],
  ['east_med', 'crete_w'],
  ['crete_w', 'ionian'],
  ['ionian', 'adriatic_s'],
  ['adriatic_s', 'adriatic_c'],
  ['adriatic_c', 'adriatic_n'],
  ['ionian', 'sicily_strait'],
  ['sicily_strait', 'tyrrhenian'],
  ['sicily_strait', 'west_med'],
  ['tyrrhenian', 'west_med'],
  ['west_med', 'gibraltar'],
  ['gibraltar', 'portugal_w'],
  ['portugal_w', 'biscay'],
  ['portugal_w', 'north_atlantic'],
  ['biscay', 'channel'],
  ['biscay', 'north_atlantic'],
  ['channel', 'dover'],
  ['dover', 'north_sea'],
  ['north_sea', 'skagerrak'],
  ['north_sea', 'north_atlantic'],
  ['skagerrak', 'baltic_w'],
  ['baltic_w', 'baltic_e'],
  ['baltic_e', 'finland_gulf'],
  ['suez_n', 'red_sea_n'],
  ['red_sea_n', 'red_sea_s'],
  ['red_sea_s', 'aden'],
  ['aden', 'arabian_sea'],
  ['arabian_sea', 'hormuz'],
  ['arabian_sea', 'indian_ocean'],
  ['indian_ocean', 'bengal'],
  ['indian_ocean', 'cape_good_hope'],
  ['bengal', 'malacca'],
  ['malacca', 'south_china'],
  ['south_china', 'east_china'],
  ['east_china', 'japan_sea'],
  ['east_china', 'pacific_w'],
  ['japan_sea', 'pacific_w'],
  ['pacific_w', 'pacific_c'],
  ['pacific_c', 'pacific_e'],
  ['pacific_e', 'caribbean'],
  ['pacific_e', 'cape_horn'],
  ['north_atlantic', 'caribbean'],
  ['north_atlantic', 'south_atlantic'],
  ['caribbean', 'south_atlantic'],
  ['south_atlantic', 'cape_good_hope'],
  ['south_atlantic', 'cape_horn'],
];

const MARITIME_NODE_BY_ID = new Map(
  MARITIME_WAYPOINT_NODES.map((n) => [n.id, n.coords])
);

const MARITIME_ADJACENCY = (() => {
  const adj = new Map<string, string[]>();
  for (const n of MARITIME_WAYPOINT_NODES) adj.set(n.id, []);
  for (const [a, b] of MARITIME_WAYPOINT_EDGES) {
    adj.get(a)?.push(b);
    adj.get(b)?.push(a);
  }
  return adj;
})();

/**
 * Computes a water-only route `[...waypoints, toCoords]` for NavalFleets:
 * - Direct straight leg when unobstructed over open water.
 * - Automatic A* maritime sea-lane routing through straits (Bosphorus/Dardanelles/Gibraltar/Suez/Malacca)
 *   and around peninsulas (Greece/Italy/Iberia/Anatolia) when a direct line crosses dry land.
 * Returns null only if no sea path is reachable without crossing inland landmass.
 */
export function findNavalSeaRoute(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  toId?: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): [number, number][] | null {
  const {
    fromCoords,
    toCoords,
    toId,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
  } = params;

  const isLegClearStrictInland = (
    a: [number, number],
    b: [number, number],
    destId?: string
  ) =>
    canCrossBySeaWithoutViolatingNeutralLand({
      fromCoords: a,
      toCoords: b,
      toId: destId,
      moverNationId,
      territories,
      nations,
      relations,
      wars,
      isNavalWarship: true,
    });

  // For legs > 3.6°, also avoid cutting across coastal peninsulas (e.g. Thrace, Peloponnese, Calabria)
  // so ships visibly steer through Bosphorus -> Marmara -> Dardanelles and around Greece/Italy.
  const isLegClearOpenWater = (
    a: [number, number],
    b: [number, number],
    destId?: string
  ): boolean => {
    if (!isLegClearStrictInland(a, b, destId)) return false;
    const dist = sphericalDegDist(a, b);
    if (dist <= 3.6) return true;

    let dLon = b[0] - a[0];
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLat = b[1] - a[1];
    const avgLatRad = ((a[1] + b[1]) * 0.5 * Math.PI) / 180;
    const cosLat = Math.max(0.15, Math.cos(avgLatRad));
    const vx = dLon * cosLat;
    const vy = dLat;
    const lenSq = vx * vx + vy * vy;
    if (lenSq <= 0.01) return true;

    for (const t of Object.values(territories)) {
      if (!t || !t.centroid || t.id === destId) continue;
      let pLon = t.centroid[0] - a[0];
      if (pLon > 180) pLon -= 360;
      if (pLon < -180) pLon += 360;
      const px = pLon * cosLat;
      const py = t.centroid[1] - a[1];
      const u = (px * vx + py * vy) / lenSq;
      if (u < 0.16 || u > 0.84) continue;
      const perpDist = Math.hypot(px - u * vx, py - u * vy);
      if (perpDist <= 0.48) {
        return false;
      }
    }
    return true;
  };

  if (isLegClearOpenWater(fromCoords, toCoords, toId)) {
    return [toCoords];
  }

  // Connect start & end to the closest water-clear maritime hub nodes (or closest coastal sea hub within 6.5° if starting tight in a port/strait)
  const rankedFrom = MARITIME_WAYPOINT_NODES.map((n) => ({
    id: n.id,
    coords: n.coords,
    dist: sphericalDegDist(fromCoords, n.coords),
  })).sort((a, b) => a.dist - b.dist);

  const rankedTo = MARITIME_WAYPOINT_NODES.map((n) => ({
    id: n.id,
    coords: n.coords,
    dist: sphericalDegDist(toCoords, n.coords),
  })).sort((a, b) => a.dist - b.dist);

  let startLinks = rankedFrom
    .filter((n) => isLegClearOpenWater(fromCoords, n.coords))
    .slice(0, 4);
  if (startLinks.length === 0) {
    startLinks = rankedFrom
      .filter((n) => isLegClearStrictInland(fromCoords, n.coords))
      .slice(0, 4);
  }
  if (startLinks.length === 0) {
    startLinks = rankedFrom.filter((n) => n.dist <= 6.5).slice(0, 2);
  }

  let endLinks = rankedTo
    .filter((n) => isLegClearOpenWater(n.coords, toCoords, toId))
    .slice(0, 4);
  if (endLinks.length === 0) {
    endLinks = rankedTo
      .filter((n) => isLegClearStrictInland(n.coords, toCoords, toId))
      .slice(0, 4);
  }
  if (endLinks.length === 0) {
    endLinks = rankedTo.filter((n) => n.dist <= 6.5).slice(0, 2);
  }

  if (startLinks.length === 0 || endLinks.length === 0) {
    return isLegClearStrictInland(fromCoords, toCoords, toId) ? [toCoords] : null;
  }

  const endCosts = new Map<string, number>();
  for (const e of endLinks) endCosts.set(e.id, e.dist);

  const distMap = new Map<string, number>();
  const prevMap = new Map<string, string | null>();
  const open = new Set<string>();

  for (const s of startLinks) {
    distMap.set(s.id, s.dist);
    prevMap.set(s.id, null);
    open.add(s.id);
  }

  let bestGoalId: string | null = null;
  let bestTotalCost = Infinity;

  while (open.size > 0) {
    let curId: string | null = null;
    let bestG = Infinity;
    for (const id of open) {
      const g = distMap.get(id) ?? Infinity;
      if (g < bestG) {
        bestG = g;
        curId = id;
      }
    }
    if (!curId || bestG >= bestTotalCost) break;
    open.delete(curId);

    const endCost = endCosts.get(curId);
    if (endCost !== undefined && bestG + endCost < bestTotalCost) {
      bestTotalCost = bestG + endCost;
      bestGoalId = curId;
    }

    const curCoords = MARITIME_NODE_BY_ID.get(curId);
    if (!curCoords) continue;

    for (const nbId of MARITIME_ADJACENCY.get(curId) || []) {
      const nbCoords = MARITIME_NODE_BY_ID.get(nbId);
      if (!nbCoords) continue;
      const alt = bestG + sphericalDegDist(curCoords, nbCoords);
      if (alt < (distMap.get(nbId) ?? Infinity)) {
        distMap.set(nbId, alt);
        prevMap.set(nbId, curId);
        open.add(nbId);
      }
    }
  }

  if (!bestGoalId) {
    return isLegClearStrictInland(fromCoords, toCoords, toId) ? [toCoords] : null;
  }

  const nodePath: [number, number][] = [];
  let cursor: string | null = bestGoalId;
  while (cursor) {
    const c = MARITIME_NODE_BY_ID.get(cursor);
    if (c) nodePath.push(c);
    cursor = prevMap.get(cursor) ?? null;
  }
  nodePath.reverse();
  nodePath.push(toCoords);

  // Smooth redundant waypoints using open-water line-of-sight (never skips straits/peninsulas)
  const smoothed: [number, number][] = [];
  let anchor = fromCoords;
  let i = 0;
  while (i < nodePath.length) {
    let furthest = i;
    for (let j = nodePath.length - 1; j > i; j--) {
      const isLast = j === nodePath.length - 1;
      if (isLegClearOpenWater(anchor, nodePath[j], isLast ? toId : undefined)) {
        furthest = j;
        break;
      }
    }
    const chosen = nodePath[furthest];
    if (sphericalDegDist(anchor, chosen) > 0.08 || furthest === nodePath.length - 1) {
      smoothed.push(chosen);
      anchor = chosen;
    }
    i = furthest + 1;
  }

  return smoothed.length > 0 ? smoothed : [toCoords];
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
  const ownerTraversalCache = new Map<
    string,
    ReturnType<typeof classifyTerritoryTraversal>
  >();
  const getCachedAccess = (terr: Territory) => {
    if (terr.id === toId) {
      return classifyTerritoryTraversal({
        terr,
        toId,
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration: true,
      });
    }
    const cacheKey =
      terr.isOccupied && terr.occupiedById
        ? `${terr.ownerId}|${terr.occupiedById}`
        : terr.ownerId;
    let cached = ownerTraversalCache.get(cacheKey);
    if (!cached) {
      cached = classifyTerritoryTraversal({
        terr,
        toId,
        moverNationId,
        nations,
        relations,
        wars,
        allowTargetWarDeclaration: true,
      });
      ownerTraversalCache.set(cacheKey, cached);
    }
    return cached;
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

      const access = getCachedAccess(nbTerr);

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


