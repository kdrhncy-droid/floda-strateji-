import { GameModeId, Nation, Territory } from '../../types/game';
import type { InitialWorldBundle } from '../core/worldTypes';

export const UNCLAIMED_OWNER_ID = 'UNCLAIMED';

/**
 * Frontier / tribal / colonial-wilderness realms per historical scenario, mapped to the number
 * of connected core homeland provinces (`coreKeepCount`) they retain around their capital.
 * All remaining outer provinces of these realms start as Unclaimed (`isUnclaimed: true`,
 * `ownerId: 'UNCLAIMED'`) and Unexplored (`isUnexplored: true`) so both the player and AI
 * nations can explore and colonize them.
 *
 * Choosing the retained core via BFS from `capitalTerritoryId` guarantees that every
 * indigenous realm remains a single contiguous connected component on the map.
 */
const SCENARIO_FRONTIER_CORE_KEEP: Partial<
  Record<GameModeId, Record<string, number>>
> = {
  EMPIRES_1440: {
    '124': 6,  // Huron & Algonkin core around St. Lawrence; rest of Canada unclaimed
    '840': 8,  // Iroquois Confederacy core; rest of Eastern NA unclaimed
    '906': 6,  // Great Plains & Apache core; rest of Western/Central NA unclaimed
    '907': 6,  // Tupinambá coastal core; rest of Brazil/Amazon unclaimed
    '032': 5,  // Guaraní core; rest of Patagonia/Pampas unclaimed
    '192': 5,  // Taíno core in Hispaniola/Cuba; outer Caribbean islands unclaimed
    '170': 4,  // Muisca Bogota highland core; Guiana/Orinoco frontier unclaimed
    '076': 14, // Inca Empire Andean heartland; southern/eastern periphery unclaimed
    '484': 16, // Aztec & Maya central Mexican heartland; northern frontier unclaimed
    '903': 10, // Sibir Khanate western core; eastern/far Siberia unclaimed
    '710': 5,  // Khoisan core; rest of Southern Africa unclaimed
    '180': 8,  // Kingdom of Kongo coastal core; deep Congo basin unclaimed
    '834': 10, // Kilwa Sultanate Swahili coast core; interior East Africa unclaimed
    '716': 8,  // Great Zimbabwe & Mutapa core; outer Zambezi frontier unclaimed
    '466': 16, // Mali Empire Niger bend heartland; outer rainforest frontier unclaimed
    '566': 16, // Songhai & Bornu heartland; outer Central African frontier unclaimed
    '036': 4,  // Oceania / Australia indigenous core; rest of continent unclaimed
  },
  EMPIRES_1512: {
    '124': 6,
    '840': 8,
    '906': 6,
    '907': 6,
    '032': 5,
    '170': 5,
    '076': 16,
    '484': 16,
    '903': 12,
    '710': 6,
    '180': 8,
    '834': 10,
    '716': 8,
    '466': 18,
    '566': 18,
    '036': 4,
  },
  EMPIRES_1683: {
    '124': 10, // New France St. Lawrence core; deep Canadian north/west unclaimed
    '840': 14, // Atlantic colonies core; western interior unclaimed
    '906': 8,
    '032': 8,  // Río de la Plata core; deep Patagonia unclaimed
    '710': 6,  // Cape colony core; interior Southern Africa unclaimed
    '180': 10,
    '036': 4,  // Australia & Pacific largely unclaimed/unexplored in 1683
  },
  VICTORIA_1836: {
    '180': 10, // Pre-Scramble interior Congo basin unclaimed
    '716': 10, // Interior Zambezi/Central Africa unclaimed
    '036': 14, // Early Australian coastal colonies settled; interior unclaimed
  },
  SICK_MAN_1876: {
    '180': 12, // Pre-Scramble interior Congo basin unclaimed
    '716': 12, // Interior Zambezi/Central Africa unclaimed
    '036': 18, // Coastal Australia settled; deep outback/Papua unclaimed
  },
};

/**
 * Computes the set of connected core territory IDs to retain for each frontier realm
 * using a breadth-first search (BFS) from its capital territory.
 */
function computeRetainedFrontierCores(
  bundle: InitialWorldBundle,
  modeId: GameModeId
): Set<string> {
  const retained = new Set<string>();
  const keepMap = SCENARIO_FRONTIER_CORE_KEEP[modeId];
  if (!keepMap) return retained;

  const byOwner: Record<string, Territory[]> = {};
  for (const t of Object.values(bundle.territories)) {
    if (!t) continue;
    if (!byOwner[t.ownerId]) byOwner[t.ownerId] = [];
    byOwner[t.ownerId].push(t);
  }

  for (const [ownerId, keepCount] of Object.entries(keepMap)) {
    const ownedList = byOwner[ownerId];
    if (!ownedList || ownedList.length === 0) continue;

    const ownedSet = new Set(ownedList.map((t) => t.id));
    const nat = bundle.nations[ownerId];
    const startTerr =
      ownedList.find((t) => t.id === nat?.capitalTerritoryId) ||
      ownedList.find((t) => t.isCapital) ||
      ownedList.find((t) => t.id === ownerId) ||
      ownedList[0];

    const queue: string[] = [startTerr.id];
    const visited = new Set<string>([startTerr.id]);

    while (queue.length > 0 && visited.size < keepCount) {
      const currId = queue.shift()!;
      const curr = bundle.territories[currId];
      if (!curr) continue;
      for (const nbId of curr.neighbors) {
        if (visited.size >= keepCount) break;
        if (ownedSet.has(nbId) && !visited.has(nbId)) {
          visited.add(nbId);
          queue.push(nbId);
        }
      }
    }

    for (const id of visited) {
      retained.add(id);
    }
  }

  return retained;
}

/**
 * Determines whether an unclaimed territory starts as Unexplored (`isUnexplored: true`)
 * or as an already-charted colonial frontier (`isUnexplored: false`).
 */
export function evaluateScenarioFrontierStatus(
  territory: Territory,
  modeId: GameModeId
): { isUnclaimed: boolean; isUnexplored: boolean } {
  const keepMap = SCENARIO_FRONTIER_CORE_KEEP[modeId];
  if (!keepMap || !(territory.ownerId in keepMap)) {
    return { isUnclaimed: false, isUnexplored: false };
  }

  const [lon, lat] = territory.centroid;
  // Coastal edges bordering the Atlantic/Indian Ocean or close to Europe/MENA start charted;
  // deep continental interiors and Oceania start as Terra Incognita (`isUnexplored: true`).
  const isChartedEdge =
    Boolean(territory.isCoastal) &&
    ((modeId === 'EMPIRES_1440' && lon > -25 && lon < 55 && lat > -12) ||
      (modeId === 'EMPIRES_1512' && lon > -82 && lon < 60 && lat > -28) ||
      (modeId === 'EMPIRES_1683' && lon > -95 && lon < 120 && lat > -36) ||
      modeId === 'SICK_MAN_1876');

  return {
    isUnclaimed: true,
    isUnexplored: !isChartedEdge,
  };
}

/**
 * Applies historical Unclaimed & Unexplored status to outer frontier territories during scenario setup,
 * preserving each indigenous realm's contiguous capital core and disambiguating any duplicate
 * province names within `UNCLAIMED`.
 */
export function applyScenarioColonizationFrontiers(
  bundle: InitialWorldBundle,
  modeId: GameModeId
): InitialWorldBundle {
  const keepMap = SCENARIO_FRONTIER_CORE_KEEP[modeId];
  if (!keepMap) {
    return bundle;
  }

  const retainedCoreIds = computeRetainedFrontierCores(bundle, modeId);
  const nextTerritories: Record<string, Territory> = {};
  const seenUnclaimedNames = new Set<string>();

  for (const [id, terr] of Object.entries(bundle.territories)) {
    const isFrontierOwner = terr.ownerId in keepMap;
    const shouldBeUnclaimed = isFrontierOwner && !retainedCoreIds.has(id);

    if (shouldBeUnclaimed) {
      const status = evaluateScenarioFrontierStatus(terr, modeId);
      let cleanName = terr.name.replace(/^★\s*/, '');
      if (seenUnclaimedNames.has(cleanName)) {
        cleanName = `${cleanName} (${id})`;
      }
      seenUnclaimedNames.add(cleanName);

      nextTerritories[id] = {
        ...terr,
        name: cleanName,
        ownerId: UNCLAIMED_OWNER_ID,
        coreOwnerId: UNCLAIMED_OWNER_ID,
        isCapital: false,
        isUnclaimed: true,
        isUnexplored: status.isUnexplored,
        explorationProgress: null,
        colonizationProgress: null,
        garrison: 0,
        units: { infantry: 0, armor: 0, airDrone: 0 },
        ownArmies: undefined,
        stationedArmies: undefined,
        unrest: 0,
        assimilation: 100,
      };
    } else {
      nextTerritories[id] = {
        ...terr,
        isUnclaimed: false,
        isUnexplored: false,
        explorationProgress: null,
        colonizationProgress: null,
      };
    }
  }

  // Ensure every nation's capital and reasonable garrison balance are preserved
  const nextNations: Record<string, Nation> = { ...bundle.nations };
  for (const ownerId of Object.keys(keepMap)) {
    const nat = nextNations[ownerId];
    if (!nat) continue;
    const provs = Object.values(nextTerritories).filter(
      (t) => t && t.ownerId === ownerId
    );
    if (provs.length === 0) continue;

    const capProv =
      provs.find((p) => p.id === nat.capitalTerritoryId) ||
      provs.find((p) => p.isCapital) ||
      provs[0];
    for (const p of provs) {
      const isCap = p.id === capProv.id;
      if (Boolean(p.isCapital) !== isCap) {
        nextTerritories[p.id] = { ...p, isCapital: isCap };
      }
    }
    nextNations[ownerId] = {
      ...nat,
      capitalTerritoryId: capProv.id,
      isEliminated: false,
    };
  }

  return {
    ...bundle,
    nations: nextNations,
    territories: nextTerritories,
  };
}
