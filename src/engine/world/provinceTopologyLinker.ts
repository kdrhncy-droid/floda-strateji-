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

const CURATED_CITY_RESOURCE_BY_PROV_ID: Record<string, ResourceType> = {
  // Türkiye — District & Dense3000 Yeni Eklenen Şehirler (Gerçek Coğrafi Kaynaklar)
  '792_BUR': 'IPEK_BAHARAT',
  '792_KAY': 'DEMIR_CELIK',
  '792_MAN': 'ZEYTIN_MEYVE',
  '792_BAL': 'ZEYTIN_MEYVE',
  '792_KOC': 'DEMIR_CELIK',
  '792_HTY': 'ZEYTIN_MEYVE',
  '792_URF': 'PAMUK',
  '792_MRD': 'MERMER_TAS',
  '792_AFY': 'MERMER_TAS',
  '792_DNZ': 'PAMUK',
  '792_ESK': 'NADIR_TOPRAK',
  '792_AYD': 'ZEYTIN_MEYVE',
  '792_ORD': 'BALIK_DENIZ',
  '792_ELZ': 'BAKIR',
  '792_COR': 'TAHIL',
  '792_ISP': 'ZEYTIN_MEYVE',
  '792_MER': 'ZEYTIN_MEYVE',
  '792_KAR': 'SIGIR',
  '792_SNP': 'BALIK_DENIZ',
  '792_KRK': 'TAHIL',
  '792_SAK': 'KERESTE',
  '792_YLV': 'ZEYTIN_MEYVE',
  '792_BLC': 'MERMER_TAS',
  '792_DUZ': 'KERESTE',
  '792_BRT': 'KOMUR',
  '792_KRB': 'KOMUR',
  '792_USK': 'ALTIN',
  '792_BRD': 'MERMER_TAS',
  '792_KRK2': 'DEMIR_CELIK',
  '792_KRS': 'TAHIL',
  '792_NEV': 'MERMER_TAS',
  '792_AKS': 'TAHIL',
  '792_NGD': 'TAHIL',
  '792_KRM': 'TAHIL',
  '792_YOZ': 'TAHIL',
  '792_TOK': 'ZEYTIN_MEYVE',
  '792_GIR': 'BALIK_DENIZ',
  '792_GMS': 'ALTIN',
  '792_BYB': 'MERMER_TAS',
  '792_RIZ': 'BALIK_DENIZ',
  '792_ART': 'BAKIR',
  '792_ARD': 'SIGIR',
  '792_IGD': 'PAMUK',
  '792_TNC': 'SIGIR',
  '792_BNG': 'SIGIR',
  '792_MUS': 'TAHIL',
  '792_HKR': 'BAKIR',
  '792_ADY': 'PETROL',
  '792_KMR': 'PAMUK',
  '792_OSM': 'ZEYTIN_MEYVE',
  '792_KLS': 'ZEYTIN_MEYVE',
  '792_BTM': 'PETROL',
  '792_SRT': 'PETROL',
  '792_SRN': 'KOMUR',
  '792_ZNG': 'KOMUR',
  // Dünya İkonik Kaynak Merkezleri
  '300_CRT': 'ZEYTIN_MEYVE',
  '196': 'BAKIR',
  '840_PIT': 'KOMUR',
  '643_MUR': 'BALIK_DENIZ',
  '643_KAM': 'BALIK_DENIZ',
  '643_CHL': 'BAKIR',
  '364_TBZ': 'IPEK_BAHARAT',
};

export function diversifyProvinceResource(
  provId: string,
  baseResource: ResourceType,
  terrain: TerrainType,
  isCapital: boolean,
  lon: number,
  lat: number,
  isCuratedSubSeed: boolean
): ResourceType {
  const explicitOverride = CURATED_CITY_RESOURCE_BY_PROV_ID[provId];
  if (explicitOverride) {
    return explicitOverride;
  }

  // Keep explicitly curated sub-province resources for curated hubs
  if (isCuratedSubSeed && baseResource) {
    return baseResource;
  }

  let hash = 0;
  for (let i = 0; i < provId.length; i++) {
    hash = (hash * 31 + provId.charCodeAt(i)) >>> 0;
  }

  const isMediterraneanBelt =
    lon >= -10 && lon <= 38 && lat >= 30 && lat <= 45;
  const isSilkRoadOrIndies =
    (lon >= 44 && lon <= 122 && lat >= 18 && lat <= 43) ||
    (lon >= 95 && lon <= 130 && lat >= -10 && lat <= 18);
  const isCoalIndustrialBelt =
    (lon >= -5 && lon <= 42 && lat >= 46 && lat <= 57) ||
    (lon >= -86 && lon <= -75 && lat >= 36 && lat <= 43) ||
    (lon >= 108 && lon <= 126 && lat >= 34 && lat <= 44);
  const isMaritimeFisheryBelt =
    Math.abs(lat) >= 54 ||
    (lon >= -25 && lon <= 15 && lat >= 52) ||
    (lon >= 128 && lon <= 150 && lat >= 31 && lat <= 46);

  if (terrain === 'ORMAN') {
    const forestPool: ResourceType[] = isMaritimeFisheryBelt
      ? ['KERESTE', 'BALIK_DENIZ', 'KERESTE', 'BAKIR', 'SIGIR']
      : isSilkRoadOrIndies
      ? ['KERESTE', 'IPEK_BAHARAT', 'PAMUK', 'KERESTE', 'ZEYTIN_MEYVE']
      : ['KERESTE', 'KERESTE', 'SIGIR', 'KOMUR', 'PAMUK'];
    return forestPool[hash % forestPool.length];
  }
  if (terrain === 'DAGLIK') {
    const mountainPool: ResourceType[] = isMediterraneanBelt
      ? ['MERMER_TAS', 'BAKIR', 'DEMIR_CELIK', 'ALTIN', 'ZEYTIN_MEYVE', 'SIGIR']
      : isCoalIndustrialBelt
      ? ['KOMUR', 'DEMIR_CELIK', 'BAKIR', 'KOMUR', 'MERMER_TAS']
      : [
          'DEMIR_CELIK',
          'BAKIR',
          'KOMUR',
          'ALTIN',
          'MERMER_TAS',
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
      baseResource === 'PETROL' ||
      baseResource === 'IPEK_BAHARAT'
    ) {
      return baseResource;
    }
    if (isSilkRoadOrIndies && hash % 3 === 0) {
      return 'IPEK_BAHARAT';
    }
  }

  if (isMediterraneanBelt) {
    const medPool: ResourceType[] = [
      'ZEYTIN_MEYVE',
      'TAHIL',
      'PAMUK',
      'MERMER_TAS',
      'BALIK_DENIZ',
      'IPEK_BAHARAT',
    ];
    return medPool[hash % medPool.length];
  }

  if (isSilkRoadOrIndies) {
    const silkPool: ResourceType[] = [
      'IPEK_BAHARAT',
      'PAMUK',
      'TAHIL',
      'IPEK_BAHARAT',
      'BAKIR',
      'ZEYTIN_MEYVE',
    ];
    return silkPool[hash % silkPool.length];
  }

  if (isCoalIndustrialBelt) {
    const indPool: ResourceType[] = [
      'KOMUR',
      'TAHIL',
      'DEMIR_CELIK',
      'SIGIR',
      'KOMUR',
      'KERESTE',
    ];
    return indPool[hash % indPool.length];
  }

  if (isMaritimeFisheryBelt) {
    const northPool: ResourceType[] = [
      'BALIK_DENIZ',
      'KERESTE',
      'DEMIR_CELIK',
      'BALIK_DENIZ',
      'SIGIR',
      'DOGALGAZ',
    ];
    return northPool[hash % northPool.length];
  }

  // OVA (Plains): mix of Grain, Cotton, Livestock, Copper, Coal, Olive/Fruit, and Timber
  const isWarmBelt = Math.abs(lat) < 40 || (lon > 25 && lon < 95 && lat < 44);
  const plainsPool: ResourceType[] = isWarmBelt
    ? ['PAMUK', 'TAHIL', 'ZEYTIN_MEYVE', 'SIGIR', 'BAKIR', 'IPEK_BAHARAT']
    : ['TAHIL', 'SIGIR', 'KOMUR', 'TAHIL', 'DEMIR_CELIK', 'BALIK_DENIZ'];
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

  // 4. Explicit Strategic World Straits + Injected Island Sea Corridors + Major Island Maritime Bridges
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => linkProvinces(a, b));
  });
  injectedIslandMaritimeLinks.forEach(([a, b]) => linkProvinces(a, b));
  for (const isl of STRATEGIC_WORLD_ISLANDS) {
    if (territories[isl.id]) {
      territories[isl.id].isCoastal = true;
    }
  }

  // Explicit maritime sea corridors for multi-province islands that have >= 2 internal neighbors
  // (Cyprus, Iceland, Australia, New Zealand, Hispaniola, Jamaica, Puerto Rico)
  const MAJOR_ISLAND_MARITIME_BRIDGES: ReadonlyArray<[string, string]> = [
    // Cyprus <-> Anatolia, Rhodes, Levant
    ['90160', '792_MER'],
    ['90160', '792_ANT'],
    ['196_LMS', '300_RHO'],
    ['196', '760_LTK'],
    // Iceland <-> Faroe Islands & Greenland
    ['352_EGS', '208_TOR'],
    ['352_ISA', '304_ITQ'],
    // Australia <-> Papua New Guinea, Timor, New Zealand
    ['036_WEI', '598_DAR3'],
    ['036_WEI', '598'],
    ['036_DRW', '626_LOS'],
    ['036_DRW', '626'],
    ['036', '554_AKL'],
    // New Zealand <-> New Caledonia & Australia
    ['554_WHG', '540'],
    ['554_WHG', '036'],
    // Caribbean: Hispaniola, Jamaica, Puerto Rico <-> Cuba & South America
    ['332_JER', '192_GAO'],
    ['332_JER', '388'],
    ['388', '192_GRM'],
    ['388_OCJ', '192_SCU'],
    ['630_MAY', '214_LRM'],
    ['630_MAY', '214'],
    ['630_PSE', '862_COR2'],
  ];
  MAJOR_ISLAND_MARITIME_BRIDGES.forEach(([a, b]) => linkProvinces(a, b));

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

  // 5. Final connected-component guarantee: ensure zero disconnected island clusters remain anywhere on the map
  const visitedAll = new Set<string>();
  const components: string[][] = [];
  for (const pId of allProvIds) {
    if (visitedAll.has(pId)) continue;
    const comp: string[] = [];
    const q = [pId];
    visitedAll.add(pId);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const nb of territories[cur]?.neighbors || []) {
        if (territories[nb] && !visitedAll.has(nb)) {
          visitedAll.add(nb);
          q.push(nb);
        }
      }
    }
    components.push(comp);
  }
  if (components.length > 1) {
    components.sort((a, b) => b.length - a.length);
    const mainSet = new Set(components[0]);
    const mainCoastal = components[0].filter((id) => territories[id]?.isCoastal);
    const mainPool = mainCoastal.length > 0 ? mainCoastal : components[0];
    for (let i = 1; i < components.length; i++) {
      const comp = components[i];
      const compCoastal = comp.filter((id) => territories[id]?.isCoastal);
      const compPool = compCoastal.length > 0 ? compCoastal : comp;
      let bestA = '';
      let bestB = '';
      let bestDistSq = Infinity;
      for (const a of compPool) {
        const cA = territories[a].centroid;
        for (const b of mainPool) {
          if (mainSet.has(a)) continue;
          const cB = territories[b].centroid;
          const dSq = (cA[0] - cB[0]) ** 2 + (cA[1] - cB[1]) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestA = a;
            bestB = b;
          }
        }
      }
      if (bestA && bestB) {
        linkProvinces(bestA, bestB);
        for (const id of comp) {
          mainSet.add(id);
          if (territories[id]?.isCoastal) mainPool.push(id);
        }
      }
    }
  }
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
