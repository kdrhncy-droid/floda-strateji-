import type {
  DiplomaticRelation,
  Nation,
  ResourceType,
  TerrainType,
  Territory,
} from '../../types/game';
import type { GeoCountryFeature } from '../core/worldTypes';
import { relationKey } from '../core/diplomacyHelpers';
import { STRATEGIC_STRAITS } from '../straitsAndTradeEngine';
import { buildPolygonAdjacencyNeighbors } from './worldGeometryHelpers';
import { computeCoastalGeography } from './coastalGeography';
import { STRATEGIC_WORLD_ISLANDS } from './strategicIslandsInjector';

export function diversifyProvinceResource(
  provId: string,
  baseResource: ResourceType,
  terrain: TerrainType,
  isCapital: boolean,
  lon: number,
  lat: number,
  isCuratedSubSeed: boolean
): ResourceType {
  // Keep explicitly curated sub-province resources for Türkiye/Balkans or special hubs
  if (
    isCuratedSubSeed &&
    (baseResource === 'KERESTE' ||
      baseResource === 'SIGIR' ||
      baseResource === 'PAMUK' ||
      baseResource === 'ALTIN' ||
      baseResource === 'TICARET_BOGAZI' ||
      baseResource === 'FINANS_MERKEZI' ||
      baseResource === 'YARI_ILETKEN' ||
      baseResource === 'PETROL')
  ) {
    return baseResource;
  }

  let hash = 0;
  for (let i = 0; i < provId.length; i++) {
    hash = (hash * 31 + provId.charCodeAt(i)) >>> 0;
  }

  if (terrain === 'ORMAN') {
    const forestPool: ResourceType[] = ['KERESTE', 'KERESTE', 'SIGIR', 'PAMUK'];
    return forestPool[hash % forestPool.length];
  }
  if (terrain === 'DAGLIK') {
    const mountainPool: ResourceType[] = [
      'DEMIR_CELIK',
      'ALTIN',
      'SIGIR',
      'DEMIR_CELIK',
      'NADIR_TOPRAK',
    ];
    return mountainPool[hash % mountainPool.length];
  }
  if (terrain === 'COL') {
    const desertPool: ResourceType[] = [
      'PETROL',
      'PETROL',
      'DOGALGAZ',
      'ALTIN',
      'PAMUK',
    ];
    return desertPool[hash % desertPool.length];
  }
  if (terrain === 'METROPOL' || isCapital) {
    if (
      baseResource === 'FINANS_MERKEZI' ||
      baseResource === 'TICARET_BOGAZI' ||
      baseResource === 'YARI_ILETKEN' ||
      baseResource === 'PETROL'
    ) {
      return baseResource;
    }
  }

  // OVA (Plains): mix of Grain, Cotton (warmer latitudes), Livestock, and Timber
  const isWarmBelt = Math.abs(lat) < 40 || (lon > 25 && lon < 95 && lat < 44);
  const plainsPool: ResourceType[] = isWarmBelt
    ? ['PAMUK', 'TAHIL', 'SIGIR', 'PAMUK', 'KERESTE', 'ALTIN']
    : ['TAHIL', 'SIGIR', 'KERESTE', 'TAHIL', 'DEMIR_CELIK', 'SIGIR'];
  return plainsPool[hash % plainsPool.length];
}

/**
 * Links province neighbor graph across 4 stages:
 * 1) Physical polygon boundary adjacency + open-ocean coastline/portAnchor assignment
 * 2) Sister-province connectivity for countries with detached islands/exclaves
 * 3) TopoJSON 110m country-pair fallback for sparse borders
 * 4) Strategic straits, injected island sea corridors, and isolated-province fallback
 */
export function linkWorldProvinceGraph(params: {
  provinceFeatures: GeoCountryFeature[];
  countryFeatures: GeoCountryFeature[];
  territories: Record<string, Territory>;
  countryToProvinces: Record<string, string[]>;
  indexMap: number[];
  topoNeighbors: number[][];
  rawIdxToCountryId: Record<number, string>;
  injectedIslandMaritimeLinks: [string, string][];
}): void {
  const {
    provinceFeatures,
    countryFeatures,
    territories,
    countryToProvinces,
    indexMap,
    topoNeighbors,
    rawIdxToCountryId,
    injectedIslandMaritimeLinks,
  } = params;

  const linkProvinces = (idA: string, idB: string) => {
    if (!idA || !idB || idA === idB) return;
    if (!territories[idA] || !territories[idB]) return;
    if (!territories[idA].neighbors.includes(idB)) {
      territories[idA].neighbors.push(idB);
    }
    if (!territories[idB].neighbors.includes(idA)) {
      territories[idB].neighbors.push(idA);
    }
  };

  // 1. Link ALL physically touching sister & cross-border province polygons
  const linkedCountryPairs = buildPolygonAdjacencyNeighbors(
    provinceFeatures,
    territories,
    linkProvinces
  );

  // 1B. Mark geometric open-sea coastlines & verified shoreline portAnchors so only true ocean-coastal
  // provinces can construct harbors/shipyards and fleets anchor strictly on open water right beside the coast
  const coastalGeo = computeCoastalGeography(provinceFeatures, territories);
  Object.keys(territories).forEach((tId) => {
    const isOpenCoast = coastalGeo.coastalIds.has(tId);
    territories[tId].isCoastal = isOpenCoast;
    territories[tId].portAnchor = isOpenCoast
      ? coastalGeo.portAnchors.get(tId)
      : undefined;
    if (!isOpenCoast && territories[tId].buildings?.shipyard) {
      territories[tId].buildings = {
        ...territories[tId].buildings,
        shipyard: 0,
      };
    }
  });

  // 2. Ensure internal sister-province connectivity if a country has island/detached sub-provinces
  Object.values(countryToProvinces).forEach((provList) => {
    if (provList.length <= 1) return;
    const provSet = new Set(provList);
    const visited = new Set<string>([provList[0]]);
    const queue = [provList[0]];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nb of territories[cur]?.neighbors || []) {
        if (provSet.has(nb) && !visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    while (visited.size < provList.length) {
      let bestA = '';
      let bestB = '';
      let bestDistSq = Infinity;
      for (const pA of provList) {
        if (visited.has(pA)) continue;
        const cA = territories[pA].centroid;
        for (const pB of visited) {
          const cB = territories[pB].centroid;
          const distSq = (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestA = pA;
            bestB = pB;
          }
        }
      }
      if (!bestA || !bestB) break;
      linkProvinces(bestA, bestB);
      visited.add(bestA);
      const q2 = [bestA];
      while (q2.length > 0) {
        const cur = q2.shift()!;
        for (const nb of territories[cur]?.neighbors || []) {
          if (provSet.has(nb) && !visited.has(nb)) {
            visited.add(nb);
            q2.push(nb);
          }
        }
      }
    }
  });

  // 3. Fallback for any TopoJSON country pair whose boundaries lacked shared points at 110m scale
  countryFeatures.forEach((cf, idx) => {
    const rawIdx = indexMap[idx];
    const neighborCountryIds = (topoNeighbors[rawIdx] || [])
      .map((nRaw) => rawIdxToCountryId[nRaw])
      .filter((id): id is string => Boolean(id && id !== cf.id));

    const provsA = countryToProvinces[cf.id] || [cf.id];
    neighborCountryIds.forEach((otherCountryId) => {
      if (linkedCountryPairs.has(relationKey(cf.id, otherCountryId))) return;
      const provsB = countryToProvinces[otherCountryId] || [otherCountryId];
      let bestPair: { a: string; b: string; distSq: number } | null = null;
      for (const pA of provsA) {
        const cA = territories[pA].centroid;
        for (const pB of provsB) {
          const cB = territories[pB].centroid;
          const distSq = (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2;
          if (!bestPair || distSq < bestPair.distSq) {
            bestPair = { a: pA, b: pB, distSq };
          }
        }
      }
      if (bestPair) {
        linkProvinces(bestPair.a, bestPair.b);
      }
    });
  });

  // 4. Explicit Strategic World Straits + Injected Island Sea Corridors + Maritime fallback
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => linkProvinces(a, b));
  });
  injectedIslandMaritimeLinks.forEach(([a, b]) => linkProvinces(a, b));
  for (const isl of STRATEGIC_WORLD_ISLANDS) {
    if (territories[isl.id]) {
      territories[isl.id].isCoastal = true;
    }
  }

  const allProvIds = Object.keys(territories);
  allProvIds.forEach((pId) => {
    if (territories[pId].neighbors.length < 2) {
      const cA = territories[pId].centroid;
      allProvIds
        .filter((otherId) => otherId !== pId)
        .map((otherId) => {
          const cB = territories[otherId].centroid;
          return {
            otherId,
            distSq: (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2,
          };
        })
        .sort((a, b) => a.distSq - b.distSq)
        .slice(0, 3)
        .forEach((item) => linkProvinces(pId, item.otherId));
    }
  });
}

/**
 * Builds the default baseline 2026 preset diplomatic relations.
 */
export function buildDefault2026Relations(
  nations: Record<string, Nation>
): Record<string, DiplomaticRelation> {
  const relations: Record<string, DiplomaticRelation> = {};
  const setPresetRelation = (
    a: string,
    b: string,
    partial: Partial<DiplomaticRelation>
  ) => {
    if (!nations[a] || !nations[b]) return;
    const key = relationKey(a, b);
    const nationA = a < b ? a : b;
    const nationB = a < b ? b : a;
    const embargoingNationIds =
      partial.embargoingNationIds ?? (partial.hasEmbargo ? [nationA] : []);
    relations[key] = {
      nationA,
      nationB,
      score: partial.score ?? 0,
      isAllied: partial.isAllied ?? false,
      allianceType:
        partial.allianceType ?? (partial.isAllied ? 'DEFENSIVE' : null),
      hasNonAggression: partial.hasNonAggression ?? false,
      hasTradeAgreement: partial.hasTradeAgreement ?? false,
      hasEmbargo: embargoingNationIds.length > 0,
      embargoingNationIds,
      hasMilitaryAccess: partial.hasMilitaryAccess ?? false,
      truceUntilTick: 0,
    };
  };

  setPresetRelation('792', '031', {
    score: 90,
    isAllied: true,
    allianceType: 'OFFENSIVE',
    hasTradeAgreement: true,
    hasMilitaryAccess: true,
  });
  setPresetRelation('840', '826', {
    score: 85,
    isAllied: true,
    allianceType: 'DEFENSIVE',
    hasTradeAgreement: true,
  });
  setPresetRelation('276', '250', {
    score: 80,
    isAllied: true,
    allianceType: 'DEFENSIVE',
    hasTradeAgreement: true,
  });
  setPresetRelation('643', '156', {
    score: 70,
    hasNonAggression: true,
    hasTradeAgreement: true,
  });

  return relations;
}
