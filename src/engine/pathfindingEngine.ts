import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import { getOrCreateRelation, isAtWar } from './simulationEngine';
import {
  checkNavalStraitPassage,
  checkStraitMilitaryBlockade,
  findStraitForCrossingEdge,
} from './straitsAndTradeEngine';
import { findHostileSeaControlFleet } from './navalFleetEngine';

export function isMaritimeNeighborHop(fromId: string, toId: string): boolean {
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

  if (terr.isUnclaimed || terr.ownerId === 'UNCLAIMED') {
    return 'FRIENDLY_PASS';
  }
  if (terr.ownerId === moverNationId) {
    if (terr.rebelHeld) {
      return 'HOSTILE_STOP';
    }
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
              toTerritory: goal,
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
          toTerritory: nbTerr,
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

  if (!isNavalWarship && navalFleets && navalFleets.length > 0) {
    const seaBlocker = findHostileSeaControlFleet({
      fromCoords,
      toCoords,
      fromTerritory: fromId ? territories[fromId] : null,
      toTerritory: toId ? territories[toId] : null,
      moverNationId,
      navalFleets,
      wars,
    });
    if (seaBlocker) {
      return false;
    }
  }

  // Landlocked Caspian basin cannot connect across dry land to open oceans/seas
  if (isInsideCaspianBasin(fromCoords) !== isInsideCaspianBasin(toCoords)) {
    return false;
  }

  // Enforce strategic strait sovereignty (Bosphorus/Dardanelles, Gibraltar, Suez, Hormuz, Sund, etc.)
  const straitCheck = checkNavalStraitPassage({
    fromCoords,
    toCoords,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
  });
  if (!straitCheck.allowed) {
    return false;
  }

  // Reject any straight line cutting across continental spines or major peninsulas
  // (for warships unconditionally, and for embarked land convoys on full world maps)
  if (
    (isNavalWarship || Object.keys(territories).length >= 50) &&
    doesSeaLegIntersectLandMassBarrier(fromCoords, toCoords)
  ) {
    return false;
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
  if (segLen < (isNavalWarship ? 0.72 : 1.15)) {
    return true;
  }

  const inlandClearance = isNavalWarship ? 0.72 : 1.35;

  for (const t of Object.values(territories)) {
    if (!t || !t.centroid || t.id === fromId || t.id === toId) continue;

    let pLon = t.centroid[0] - fromCoords[0];
    if (pLon > 180) pLon -= 360;
    if (pLon < -180) pLon += 360;
    const px = pLon * cosLat;
    const py = t.centroid[1] - fromCoords[1];

    const u = (px * vx + py * vy) / lenSq;
    if (u < (isNavalWarship ? 0.1 : 0.16) || u > (isNavalWarship ? 0.9 : 0.84)) {
      continue;
    }

    const cx = u * vx;
    const cy = u * vy;
    const dx = px - cx;
    const dy = py - cy;
    const perpDistSq = dx * dx + dy * dy;
    const maxCheckDist = Math.max(inlandClearance, isNavalWarship ? 0.5 : 1.15);
    if (perpDistSq > maxCheckDist * maxCheckDist) {
      continue;
    }
    const perpDist = Math.sqrt(perpDistSq);

    const isStrictlyInland =
      t.isCoastal === false && t.resource !== 'TICARET_BOGAZI';
    if (isStrictlyInland && perpDist <= inlandClearance) {
      return false;
    }

    // Coastal mainland provinces also block straight-line cuts directly through their land interior
    if (isNavalWarship && !t.id.startsWith('isl_') && perpDist <= 0.44) {
      return false;
    }

    // Embarked land convoys cannot cut through neutral mainland territory,
    // but narrow seas past small islands or distant coasts remain navigable.
    if (!isNavalWarship && !t.id.startsWith('isl_') && perpDist <= 0.62) {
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

function isInsideCaspianBasin(coords: [number, number]): boolean {
  const [lon, lat] = coords;
  return lon >= 46.6 && lon <= 54.8 && lat >= 36.45 && lat <= 47.25;
}

/**
 * Interior landmass & peninsula spine segments `[lon1, lat1, lon2, lat2]` that NO direct
 * sea leg may ever cross (prevents ships from flying over Anatolia, Greece, Italy, Iberia,
 * Jutland, Sinai/Arabia, Crimea, Caucasus, Britain, India, Malaya, Korea, or Panama).
 */
const LAND_MASS_BARRIER_SEGMENTS: ReadonlyArray<[number, number, number, number]> = [
  // Anatolia interior spines (W-E and N-S)
  [26.55, 39.55, 36.2, 39.75],
  [36.2, 39.75, 43.8, 40.15],
  [30.4, 36.95, 31.3, 41.15],
  [35.2, 36.95, 35.6, 41.65],
  // Thrace & Balkan mainland (forces Bosphorus -> Marmara -> Dardanelles)
  [21.2, 41.45, 28.45, 41.55],
  [26.45, 40.62, 27.2, 41.65],
  // Peloponnese, Greek & Dinaric-Balkan peninsula spine (forces rounding Cape Matapan into Adriatic)
  [14.2, 46.2, 16.8, 44.8],
  [16.8, 44.8, 19.7, 42.3],
  [19.7, 42.3, 20.6, 40.15],
  [20.6, 40.15, 22.35, 38.45],
  [22.35, 38.45, 22.52, 36.68],
  // Italian peninsula spine (forces rounding Calabria / Otranto)
  [8.9, 44.55, 12.65, 42.45],
  [12.65, 42.45, 16.25, 39.15],
  [16.25, 39.15, 15.78, 38.12],
  // Iberian peninsula interior (forces rounding Gibraltar & Finisterre)
  [-8.55, 42.35, -3.65, 40.35],
  [-3.65, 40.35, -0.45, 38.9],
  [-6.1, 37.25, -1.85, 43.15],
  // France / Western Europe (blocks Biscay <-> Med overland)
  [-1.35, 43.45, 3.05, 43.12],
  [-1.5, 47.2, 7.6, 48.5],
  // Jutland / Denmark neck (forces rounding Skagerrak)
  [8.55, 54.45, 9.55, 57.05],
  // Great Britain mainland spine
  [-5.05, 50.25, -2.35, 53.55],
  [-2.35, 53.55, -4.25, 57.45],
  // Crimean neck & Caucasus mountains (blocks Black Sea <-> Caspian)
  [33.55, 46.18, 35.15, 45.35],
  [39.1, 44.15, 49.6, 40.55],
  // Egypt Nile Delta, Suez Isthmus, Sinai Peninsula & Red Sea west coast (strictly forbids Med <-> Red Sea overland crossing)
  [28.0, 30.2, 33.4, 30.8],
  [31.8, 31.05, 34.7, 29.7],
  [33.15, 30.85, 34.25, 28.05],
  [30.5, 29.5, 33.6, 24.5],
  // Major Mediterranean island spines (blocks sailing across Cyprus, Crete, Sicily, Sardinia)
  [32.45, 34.95, 33.75, 35.25],
  [23.65, 35.42, 26.15, 35.15],
  [12.75, 37.85, 15.25, 37.9],
  [8.65, 39.25, 9.45, 40.85],
  // Levant, Sinai east & Arabian peninsula (blocks Med <-> Persian Gulf & Red Sea <-> Gulf overland)
  [34.55, 31.25, 38.2, 29.4],
  [38.2, 29.4, 47.6, 29.85],
  [39.8, 24.4, 55.1, 23.6],
  // Indian subcontinent spine (forces rounding Cape Comorin / Sri Lanka)
  [73.5, 21.5, 77.55, 8.35],
  // Malay peninsula spine (forces rounding Malacca)
  [98.6, 13.6, 101.8, 4.6],
  [101.8, 4.6, 103.65, 1.55],
  // Korean peninsula spine
  [125.6, 39.8, 128.65, 35.25],
  // African continent interior barriers
  [-14.5, 15.0, 32.5, 15.0],
  [12.0, 4.5, 42.5, 2.5],
  [14.5, -18.0, 35.5, -18.0],
  // Scandinavia (Norway & Sweden interior spine — blocks North Sea <-> Baltic overland)
  [6.8, 60.6, 16.5, 66.4],
  [13.4, 57.1, 17.6, 61.2],
  // Ireland interior spine
  [-9.5, 52.1, -6.5, 54.7],
  // Horn of Africa & Southern Arabia (blocks Red Sea/Aden <-> Indian Ocean overland)
  [41.5, 4.5, 50.2, 11.2],
  [44.6, 14.5, 58.1, 22.4],
  // Madagascar interior spine
  [44.5, -24.4, 49.3, -13.3],
  // Sri Lanka, Sumatra & Java interior spines
  [80.1, 6.25, 81.2, 9.35],
  [96.0, 4.8, 105.0, -5.5],
  [106.2, -6.9, 113.8, -8.1],
  // Taiwan, Japan Honshu & Kamchatka interior spines
  [120.45, 22.55, 121.55, 24.85],
  [131.6, 34.4, 139.2, 36.2],
  [139.2, 36.2, 140.9, 40.5],
  [157.5, 52.2, 161.4, 59.3],
  // Australia & New Zealand interior spines
  [116.0, -24.0, 150.0, -26.0],
  [132.0, -14.2, 144.0, -36.0],
  [174.6, -36.2, 175.8, -40.7],
  [172.8, -41.6, 168.0, -45.6],
  // Cuba, Yucatan & Baja California interior spines
  [-83.7, 22.4, -75.1, 20.3],
  [-90.1, 18.9, -87.5, 21.0],
  [-115.8, 31.6, -110.3, 23.5],
  // North & Central America / Florida / South America spines
  [-120.0, 38.0, -78.0, 38.0],
  [-82.4, 30.5, -80.35, 25.45],
  [-95.2, 17.6, -84.0, 10.2],
  [-84.0, 10.2, -77.4, 7.85],
  [-76.0, 4.0, -50.0, -15.0],
  [-70.8, -20.0, -69.2, -52.0],
];

function segmentsIntersectLonLat(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  if (Math.abs(bx - ax) > 170) return false;
  const orient = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number
  ) => (qx - px) * (ry - py) - (qy - py) * (rx - px);

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

export function doesSeaLegIntersectLandMassBarrier(
  fromCoords: [number, number],
  toCoords: [number, number]
): boolean {
  if (isInsideCaspianBasin(fromCoords) !== isInsideCaspianBasin(toCoords)) {
    return true;
  }
  const [ax, ay] = fromCoords;
  const [bx, by] = toCoords;
  for (const [cx, cy, dx, dy] of LAND_MASS_BARRIER_SEGMENTS) {
    if (segmentsIntersectLonLat(ax, ay, bx, by, cx, cy, dx, dy)) {
      return true;
    }
  }
  return false;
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
  { id: 'blacksea_n_odessa', coords: [31.2, 45.6] },
  { id: 'blacksea_s_sinop', coords: [35.15, 42.35] },
  { id: 'blacksea_c', coords: [33.5, 43.2] },
  { id: 'blacksea_e', coords: [38.5, 42.6] },
  { id: 'azov_s', coords: [36.6, 45.0] },
  { id: 'aegean_n', coords: [25.05, 39.35] },
  { id: 'aegean_s', coords: [25.45, 36.8] },
  { id: 'rhodes_s', coords: [28.2, 35.75] },
  { id: 'east_med', coords: [30.8, 34.8] },
  { id: 'cyprus_n', coords: [33.4, 36.15] },
  { id: 'levant', coords: [34.8, 34.3] },
  { id: 'suez_n', coords: [32.55, 31.65] },
  { id: 'crete_s', coords: [25.0, 34.35] },
  { id: 'crete_w', coords: [22.6, 35.6] },
  { id: 'ionian', coords: [20.4, 36.9] },
  { id: 'adriatic_s', coords: [18.8, 39.8] },
  { id: 'adriatic_c', coords: [15.8, 42.4] },
  { id: 'adriatic_n', coords: [13.5, 44.5] },
  { id: 'sicily_strait', coords: [12.3, 37.0] },
  { id: 'libya_n', coords: [18.5, 33.4] },
  { id: 'tyrrhenian', coords: [11.8, 40.3] },
  { id: 'ligurian', coords: [8.8, 43.4] },
  { id: 'sardinia_s', coords: [8.9, 38.3] },
  { id: 'west_med', coords: [4.5, 39.5] },
  { id: 'alboran', coords: [-2.2, 36.1] },
  { id: 'gibraltar', coords: [-5.6, 35.95] },
  { id: 'cadiz_w', coords: [-7.4, 36.4] },
  { id: 'portugal_w', coords: [-10.5, 39.5] },
  { id: 'finisterre', coords: [-9.8, 43.6] },
  { id: 'biscay', coords: [-5.2, 45.8] },
  { id: 'channel', coords: [-1.8, 49.8] },
  { id: 'irish_sea', coords: [-5.5, 53.2] },
  { id: 'scotland_n', coords: [-4.2, 59.2] },
  { id: 'dover', coords: [1.5, 51.1] },
  { id: 'north_sea', coords: [3.2, 55.2] },
  { id: 'norway_w', coords: [4.2, 62.5] },
  { id: 'skagerrak', coords: [9.8, 57.9] },
  { id: 'kattegat', coords: [11.7, 56.2] },
  { id: 'baltic_w', coords: [14.8, 55.3] },
  { id: 'baltic_e', coords: [20.5, 59.0] },
  { id: 'finland_gulf', coords: [28.2, 60.05] },
  { id: 'red_sea_n', coords: [35.1, 26.5] },
  { id: 'red_sea_c', coords: [38.5, 20.5] },
  { id: 'red_sea_s', coords: [41.6, 15.0] },
  { id: 'aden', coords: [46.0, 12.6] },
  { id: 'guardafui', coords: [52.2, 11.8] },
  { id: 'persian_gulf_n', coords: [50.8, 27.8] },
  { id: 'hormuz', coords: [56.5, 26.3] },
  { id: 'arabian_sea', coords: [62.0, 16.0] },
  { id: 'east_africa', coords: [44.5, -4.0] },
  { id: 'mozambique_ch', coords: [40.5, -18.5] },
  { id: 'madagascar_s', coords: [47.0, -27.2] },
  { id: 'comorin', coords: [77.8, 6.8] },
  { id: 'sri_lanka_s', coords: [80.8, 5.2] },
  { id: 'indian_ocean', coords: [75.0, 4.2] },
  { id: 'bengal', coords: [87.0, 13.5] },
  { id: 'malacca', coords: [100.5, 3.2] },
  { id: 'singapore_strait', coords: [104.2, 1.15] },
  { id: 'sunda_sw', coords: [104.0, -7.4] },
  { id: 'java_sea', coords: [110.0, -5.2] },
  { id: 'australia_n', coords: [130.0, -10.5] },
  { id: 'australia_e', coords: [154.5, -28.0] },
  { id: 'south_china', coords: [113.0, 14.5] },
  { id: 'east_china', coords: [124.5, 29.0] },
  { id: 'yellow_sea', coords: [123.0, 35.5] },
  { id: 'korea_strait', coords: [129.2, 34.2] },
  { id: 'japan_sea', coords: [134.0, 39.0] },
  { id: 'tsugaru', coords: [142.2, 41.4] },
  { id: 'north_atlantic', coords: [-30.0, 38.0] },
  { id: 'us_east', coords: [-73.5, 35.5] },
  { id: 'florida_strait', coords: [-80.2, 24.2] },
  { id: 'bahamas_e', coords: [-74.6, 23.6] },
  { id: 'windward_passage', coords: [-73.8, 20.1] },
  { id: 'yucatan_ch', coords: [-85.6, 21.8] },
  { id: 'mexico_gulf', coords: [-90.0, 25.0] },
  { id: 'caribbean', coords: [-72.0, 17.0] },
  { id: 'west_africa', coords: [-18.5, 12.0] },
  { id: 'guinea_gulf', coords: [1.5, 2.5] },
  { id: 'cape_good_hope', coords: [18.0, -35.8] },
  { id: 'brazil_e', coords: [-33.5, -10.0] },
  { id: 'south_atlantic', coords: [-25.0, -22.0] },
  { id: 'chile_w', coords: [-77.0, -36.0] },
  { id: 'magellan_w', coords: [-77.5, -52.5] },
  { id: 'cape_horn', coords: [-67.0, -56.5] },
  { id: 'peru_w', coords: [-80.0, -14.0] },
  { id: 'pacific_w', coords: [152.0, 24.0] },
  { id: 'pacific_c', coords: [-155.0, 20.0] },
  { id: 'pacific_e', coords: [-105.0, 14.0] },
  { id: 'us_west', coords: [-125.5, 36.5] },
  // Self-contained Caspian Sea water lane (strictly isolated from outside oceans)
  { id: 'caspian_n', coords: [49.8, 44.5] },
  { id: 'caspian_c', coords: [50.8, 41.2] },
  { id: 'caspian_s', coords: [51.4, 38.2] },
];

const MARITIME_WAYPOINT_EDGES: Array<[string, string]> = [
  ['blacksea_w', 'bosphorus_n'],
  ['blacksea_w', 'blacksea_n_odessa'],
  ['blacksea_n_odessa', 'blacksea_c'],
  ['blacksea_w', 'blacksea_c'],
  ['blacksea_c', 'blacksea_s_sinop'],
  ['blacksea_s_sinop', 'bosphorus_n'],
  ['blacksea_s_sinop', 'blacksea_e'],
  ['blacksea_c', 'blacksea_e'],
  ['blacksea_c', 'azov_s'],
  ['blacksea_e', 'azov_s'],
  ['blacksea_c', 'bosphorus_n'],
  ['bosphorus_n', 'bosphorus_strait'],
  ['bosphorus_strait', 'marmara_w'],
  ['marmara_w', 'dardanelles'],
  ['dardanelles', 'aegean_n'],
  ['aegean_n', 'aegean_s'],
  ['aegean_s', 'rhodes_s'],
  ['rhodes_s', 'east_med'],
  ['aegean_s', 'east_med'],
  ['aegean_s', 'crete_w'],
  ['east_med', 'cyprus_n'],
  ['cyprus_n', 'levant'],
  ['east_med', 'levant'],
  ['levant', 'suez_n'],
  ['east_med', 'suez_n'],
  ['east_med', 'crete_s'],
  ['crete_s', 'crete_w'],
  ['crete_s', 'libya_n'],
  ['crete_w', 'libya_n'],
  ['libya_n', 'sicily_strait'],
  ['crete_w', 'ionian'],
  ['ionian', 'adriatic_s'],
  ['adriatic_s', 'adriatic_c'],
  ['adriatic_c', 'adriatic_n'],
  ['ionian', 'sicily_strait'],
  ['sicily_strait', 'tyrrhenian'],
  ['sicily_strait', 'sardinia_s'],
  ['tyrrhenian', 'sardinia_s'],
  ['sardinia_s', 'west_med'],
  ['sardinia_s', 'alboran'],
  ['tyrrhenian', 'ligurian'],
  ['ligurian', 'west_med'],
  ['west_med', 'alboran'],
  ['alboran', 'gibraltar'],
  ['west_med', 'gibraltar'],
  ['gibraltar', 'cadiz_w'],
  ['cadiz_w', 'portugal_w'],
  ['gibraltar', 'portugal_w'],
  ['portugal_w', 'finisterre'],
  ['finisterre', 'biscay'],
  ['portugal_w', 'north_atlantic'],
  ['portugal_w', 'west_africa'],
  ['biscay', 'channel'],
  ['biscay', 'irish_sea'],
  ['irish_sea', 'scotland_n'],
  ['scotland_n', 'north_sea'],
  ['scotland_n', 'norway_w'],
  ['scotland_n', 'north_atlantic'],
  ['biscay', 'north_atlantic'],
  ['channel', 'dover'],
  ['dover', 'north_sea'],
  ['north_sea', 'norway_w'],
  ['north_sea', 'skagerrak'],
  ['skagerrak', 'kattegat'],
  ['kattegat', 'baltic_w'],
  ['baltic_w', 'baltic_e'],
  ['baltic_e', 'finland_gulf'],
  // Red Sea stays strictly connected via Bab-el-Mandeb -> Guardafui -> Indian Ocean (no dry-land Suez overland shortcut!)
  ['red_sea_n', 'red_sea_c'],
  ['red_sea_c', 'red_sea_s'],
  ['red_sea_s', 'aden'],
  ['aden', 'arabian_sea'],
  ['aden', 'guardafui'],
  ['guardafui', 'east_africa'],
  ['guardafui', 'arabian_sea'],
  ['east_africa', 'mozambique_ch'],
  ['mozambique_ch', 'cape_good_hope'],
  ['persian_gulf_n', 'hormuz'],
  ['arabian_sea', 'hormuz'],
  ['arabian_sea', 'comorin'],
  ['arabian_sea', 'indian_ocean'],
  ['comorin', 'indian_ocean'],
  ['comorin', 'sri_lanka_s'],
  ['indian_ocean', 'sri_lanka_s'],
  ['sri_lanka_s', 'bengal'],
  ['indian_ocean', 'madagascar_s'],
  ['madagascar_s', 'cape_good_hope'],
  ['indian_ocean', 'sunda_sw'],
  ['sunda_sw', 'java_sea'],
  ['bengal', 'malacca'],
  ['malacca', 'singapore_strait'],
  ['singapore_strait', 'java_sea'],
  ['singapore_strait', 'south_china'],
  ['java_sea', 'australia_n'],
  ['australia_n', 'australia_e'],
  ['java_sea', 'south_china'],
  ['south_china', 'east_china'],
  ['east_china', 'yellow_sea'],
  ['east_china', 'korea_strait'],
  ['korea_strait', 'japan_sea'],
  ['east_china', 'pacific_w'],
  ['japan_sea', 'tsugaru'],
  ['tsugaru', 'pacific_w'],
  ['australia_e', 'pacific_w'],
  ['pacific_w', 'pacific_c'],
  ['pacific_c', 'pacific_e'],
  ['pacific_c', 'us_west'],
  ['us_west', 'pacific_e'],
  ['pacific_e', 'peru_w'],
  ['peru_w', 'chile_w'],
  ['chile_w', 'magellan_w'],
  ['magellan_w', 'cape_horn'],
  ['north_atlantic', 'us_east'],
  ['us_east', 'florida_strait'],
  ['florida_strait', 'mexico_gulf'],
  ['florida_strait', 'bahamas_e'],
  ['bahamas_e', 'windward_passage'],
  ['windward_passage', 'caribbean'],
  ['mexico_gulf', 'yucatan_ch'],
  ['yucatan_ch', 'caribbean'],
  ['north_atlantic', 'caribbean'],
  ['north_atlantic', 'west_africa'],
  ['west_africa', 'guinea_gulf'],
  ['guinea_gulf', 'cape_good_hope'],
  ['west_africa', 'brazil_e'],
  ['brazil_e', 'south_atlantic'],
  ['north_atlantic', 'south_atlantic'],
  ['caribbean', 'brazil_e'],
  ['south_atlantic', 'cape_good_hope'],
  ['south_atlantic', 'cape_horn'],
  // Isolated Caspian water lane
  ['caspian_n', 'caspian_c'],
  ['caspian_c', 'caspian_s'],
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
 * - Direct straight leg ONLY when unobstructed over open water AND allowed through any strategic straits.
 * - Automatic A* maritime sea-lane routing through straits (Bosphorus/Dardanelles/Gibraltar/Suez/Hormuz/Sund/Malacca)
 *   and around peninsulas (Greece/Italy/Iberia/Anatolia/Sinai/Jutland) when a direct line crosses dry land.
 * - Strictly blocks hostile controlled straits (`checkNavalStraitPassage`) and never falls back to overland straight lines.
 */
export function findNavalSeaRoute(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  fromId?: string;
  toId?: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  ignoreHostileStraits?: boolean;
}): [number, number][] | null {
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
    ignoreHostileStraits = false,
  } = params;

  if (isInsideCaspianBasin(fromCoords) !== isInsideCaspianBasin(toCoords)) {
    return null;
  }

  const effectiveWars = ignoreHostileStraits ? [] : wars;
  const effectiveRelations = ignoreHostileStraits ? {} : relations;

  const isLegClearStrictInland = (
    a: [number, number],
    b: [number, number],
    origId?: string,
    destId?: string
  ) =>
    canCrossBySeaWithoutViolatingNeutralLand({
      fromCoords: a,
      toCoords: b,
      fromId: origId,
      toId: destId,
      moverNationId,
      territories,
      nations,
      relations: effectiveRelations,
      wars: effectiveWars,
      isNavalWarship: true,
    });

  // Strict open-water check for ALL segment lengths > 0.72° (never skips peninsula checks at <= 3.6°)
  const isLegClearOpenWater = (
    a: [number, number],
    b: [number, number],
    origId?: string,
    destId?: string
  ): boolean => {
    if (!isLegClearStrictInland(a, b, origId, destId)) return false;
    const dist = sphericalDegDist(a, b);
    if (dist <= 0.72) return true;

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
      if (!t || !t.centroid || t.id === origId || t.id === destId) continue;
      if (t.id.startsWith('isl_')) continue;
      let pLon = t.centroid[0] - a[0];
      if (pLon > 180) pLon -= 360;
      if (pLon < -180) pLon += 360;
      const px = pLon * cosLat;
      const py = t.centroid[1] - a[1];
      const u = (px * vx + py * vy) / lenSq;
      if (u < 0.14 || u > 0.86) continue;
      const perpDist = Math.hypot(px - u * vx, py - u * vy);
      if (perpDist <= 0.48) {
        return false;
      }
    }
    return true;
  };

  // Safe short coastal approach from a tight harbor anchor into the nearest same-basin water hub (never crosses barriers or straits)
  const isShortHarborApproachClear = (
    a: [number, number],
    b: [number, number],
    origId?: string,
    destId?: string
  ): boolean => {
    if (sphericalDegDist(a, b) > 2.85) return false;
    if (doesSeaLegIntersectLandMassBarrier(a, b)) return false;
    const straitRes = checkNavalStraitPassage({
      fromCoords: a,
      toCoords: b,
      moverNationId,
      territories,
      nations,
      relations: effectiveRelations,
      wars: effectiveWars,
    });
    if (!straitRes.allowed) return false;

    // Still forbid crossing strictly inland provinces even on short harbor approaches
    let dLon = b[0] - a[0];
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLat = b[1] - a[1];
    const avgLatRad = ((a[1] + b[1]) * 0.5 * Math.PI) / 180;
    const cosLat = Math.max(0.15, Math.cos(avgLatRad));
    const vx = dLon * cosLat;
    const vy = dLat;
    const lenSq = vx * vx + vy * vy;
    if (lenSq > 0.04) {
      for (const t of Object.values(territories)) {
        if (!t || !t.centroid || t.id === origId || t.id === destId) continue;
        const isStrictlyInland =
          t.isCoastal === false && t.resource !== 'TICARET_BOGAZI';
        if (!isStrictlyInland) continue;
        let pLon = t.centroid[0] - a[0];
        if (pLon > 180) pLon -= 360;
        if (pLon < -180) pLon += 360;
        const px = pLon * cosLat;
        const py = t.centroid[1] - a[1];
        const u = (px * vx + py * vy) / lenSq;
        if (u < 0.12 || u > 0.88) continue;
        if (Math.hypot(px - u * vx, py - u * vy) <= 0.65) {
          return false;
        }
      }
    }
    return true;
  };

  if (isLegClearOpenWater(fromCoords, toCoords, fromId, toId)) {
    return [toCoords];
  }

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
    .filter((n) => isLegClearOpenWater(fromCoords, n.coords, fromId, undefined))
    .slice(0, 5);
  if (startLinks.length === 0) {
    startLinks = rankedFrom
      .filter((n) =>
        isShortHarborApproachClear(fromCoords, n.coords, fromId, undefined)
      )
      .slice(0, 3);
  }

  let endLinks = rankedTo
    .filter((n) => isLegClearOpenWater(n.coords, toCoords, undefined, toId))
    .slice(0, 5);
  if (endLinks.length === 0) {
    endLinks = rankedTo
      .filter((n) =>
        isShortHarborApproachClear(n.coords, toCoords, undefined, toId)
      )
      .slice(0, 3);
  }

  if (startLinks.length === 0 || endLinks.length === 0) {
    return null;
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

      if (!ignoreHostileStraits) {
        const edgeStrait = checkNavalStraitPassage({
          fromCoords: curCoords,
          toCoords: nbCoords,
          fromNodeId: curId,
          toNodeId: nbId,
          moverNationId,
          territories,
          nations,
          relations: effectiveRelations,
          wars: effectiveWars,
        });
        if (!edgeStrait.allowed) continue;
      }

      const alt = bestG + sphericalDegDist(curCoords, nbCoords);
      if (alt < (distMap.get(nbId) ?? Infinity)) {
        distMap.set(nbId, alt);
        prevMap.set(nbId, curId);
        open.add(nbId);
      }
    }
  }

  if (!bestGoalId) {
    return null;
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

  // Smooth redundant waypoints ONLY when strict open-water + strait passage holds (never smooths across peninsulas or straits)
  const smoothed: [number, number][] = [];
  let anchor = fromCoords;
  let anchorOrigId: string | undefined = fromId;
  let i = 0;
  while (i < nodePath.length) {
    let furthest = i;
    for (let j = nodePath.length - 1; j > i; j--) {
      const isLast = j === nodePath.length - 1;
      if (
        isLegClearOpenWater(
          anchor,
          nodePath[j],
          anchorOrigId,
          isLast ? toId : undefined
        )
      ) {
        furthest = j;
        break;
      }
    }
    const chosen = nodePath[furthest];
    if (
      sphericalDegDist(anchor, chosen) > 0.08 ||
      furthest === nodePath.length - 1
    ) {
      smoothed.push(chosen);
      anchor = chosen;
      anchorOrigId = undefined;
    }
    i = furthest + 1;
  }

  return smoothed.length > 0 ? smoothed : [toCoords];
}

/**
 * Explains why `findNavalSeaRoute` returned `null` (distinguishing hostile Strait Control
 * from enclosed landlocked seas or overland targets).
 */
export function explainNavalRouteBlockReason(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  fromId?: string;
  toId?: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): string {
  if (
    isInsideCaspianBasin(params.fromCoords) !==
    isInsideCaspianBasin(params.toCoords)
  ) {
    return 'Hazar Denizi kapalı bir iç havzadır; donanmalar karadan açık denizlere geçemez!';
  }

  const routeWithoutHostileStraits = findNavalSeaRoute({
    ...params,
    ignoreHostileStraits: true,
  });

  if (routeWithoutHostileStraits && routeWithoutHostileStraits.length > 0) {
    let prev = params.fromCoords;
    for (const wp of routeWithoutHostileStraits) {
      const check = checkNavalStraitPassage({
        fromCoords: prev,
        toCoords: wp,
        moverNationId: params.moverNationId,
        territories: params.territories,
        nations: params.nations,
        relations: params.relations,
        wars: params.wars,
      });
      if (!check.allowed && check.reason) {
        return check.reason;
      }
      prev = wp;
    }
    return 'Boğaz Kontrolü: Düşman kıyı kaleleri boğaz geçişini kapattığı için donanma bu denize geçemez!';
  }

  return 'Bu hedefe karadan geçmeden ulaşılabilecek açık bir deniz rotası yok!';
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


