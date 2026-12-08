import { geoArea, geoCentroid } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import worldData from 'world-atlas/countries-110m.json';
import { buildSeedForFeature, GAME_MODES } from '../data/world2026Data';
import { powerTierForGameGdp } from '../data/powerProfiles2026';
import { getNationTag } from '../data/nationTagRegistry';
import { GameModeId, Nation, Territory } from '../types/game';
import {
  apportionIntegerTotals,
  COUNTRY_PROVINCE_SEEDS,
  getNormalizedProvinceShares,
  sanitizeGeoGeometry,
  subdivideCountryGeometry,
} from './polygonSubdivider';
import { determineProvinceTerrain } from './core/terrainAndRulerHelpers';
import type { GeoCountryFeature, InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import {
  deconflictNeighborColors,
  rgbColorDistance,
} from './core/nationColorUtils';
import {
  buildPolygonAdjacencyNeighbors,
  findGuaranteedInteriorPoint,
  isPointInGeometry,
  resolveProvinceCentroid,
} from './world/worldGeometryHelpers';
import {
  CoastalGeographyResult,
  assignStartingCoastalShipyards,
  computeCoastalGeography,
  computeCoastalTerritoryIds,
  isEnclosedInlandWater,
  isTerritoryCoastal,
} from './world/coastalGeography';
import { injectStrategicWorldIslands } from './world/strategicIslandsInjector';
import { refineWorldCoastlinesAndIslands } from './world/worldCoastlineAndIslandsRefiner';
import {
  buildDefault2026Relations,
  diversifyProvinceResource,
  linkWorldProvinceGraph,
} from './world/provinceTopologyLinker';
import { finalizeWorldForScenario } from './world/scenarioRegistry';

export type { GeoCountryFeature, InitialWorldBundle, CoastalGeographyResult };
export {
  relationKey,
  deconflictNeighborColors,
  rgbColorDistance,
  isTerritoryCoastal,
  buildPolygonAdjacencyNeighbors,
  isEnclosedInlandWater,
  computeCoastalGeography,
  computeCoastalTerritoryIds,
  assignStartingCoastalShipyards,
};

export function initializeWorld2026(modeId: GameModeId): InitialWorldBundle {
  const mode = GAME_MODES.find((m) => m.id === modeId) || GAME_MODES[0];

  type WorldAtlasTopology = Parameters<typeof feature>[0] & {
    objects: {
      countries: Parameters<typeof feature>[1] & {
        geometries?: Parameters<typeof neighbors>[0];
      };
    };
  };
  const topology = worldData as unknown as WorldAtlasTopology;
  const geoCollection = feature(
    topology,
    topology.objects.countries
  ) as unknown as FeatureCollection<Geometry, { name: string }>;

  const rawGeometries = topology.objects.countries.geometries || [];
  const topoNeighbors: number[][] = neighbors(rawGeometries);

  const countryFeatures: GeoCountryFeature[] = [];
  const indexMap: number[] = [];

  geoCollection.features.forEach((feat, rawIdx) => {
    const rawName = feat.properties?.name || '';
    if (rawName === 'Antarctica' || String(feat.id) === '010') {
      return;
    }
    const idStr = String(feat.id || `90${rawIdx}`).padStart(3, '0');
    countryFeatures.push({
      type: 'Feature',
      id: idStr,
      properties: { name: rawName },
      geometry: sanitizeGeoGeometry(feat.geometry),
    });
    indexMap.push(rawIdx);
  });

  const rawIdxToCountryId: Record<number, string> = {};
  countryFeatures.forEach((cf, idx) => {
    rawIdxToCountryId[indexMap[idx]] = cf.id;
  });

  // v1.7.0 Dünya Haritası Düzeltmeleri: patch coarse 110m country polygons (Türkiye coastline +
  // Marmara islands, snapped-island seeds, Crimea) with Natural Earth 10m detail BEFORE subdivision.
  refineWorldCoastlinesAndIslands(countryFeatures);

  const nations: Record<string, Nation> = {};
  const territories: Record<string, Territory> = {};
  const provinceFeatures: GeoCountryFeature[] = [];
  const countryToProvinces: Record<string, string[]> = {};

  countryFeatures.forEach((cf, idx) => {
    const seed = buildSeedForFeature(cf.id, cf.properties.name, idx);
    // v1.7.8: kademeler artık GSYH eşiklerinden tek bir yerden türetilir
    // (data/powerProfiles2026). Böylece 2026 güç profilleri değiştiğinde
    // başlangıç binaları/teknolojileri otomatik olarak tutarlı kalır.
    const powerTier = powerTierForGameGdp(seed.baseGdp);
    const isSuperPower = powerTier === 'SUPER';
    const isMajorPower = powerTier === 'SUPER' || powerTier === 'MAJOR';
    const isRegionalPower = powerTier === 'REGIONAL';
    const totalCountryGarrison = Math.round(seed.garrison);
    const startingUnlockedTechs = isSuperPower
      ? ['eco_1', 'sci_1']
      : isMajorPower || isRegionalPower
      ? ['eco_1']
      : [];
    const startingCapBonus = isSuperPower
      ? 16
      : isMajorPower
      ? 8
      : isRegionalPower
      ? 0
      : -6;

    nations[cf.id] = {
      id: cf.id,
      tag: seed.tag || getNationTag(cf.id, '2026'),
      name: seed.name,
      flagCode: seed.flagCode,
      color: seed.color,
      capitalTerritoryId: cf.id,
      ideology: seed.ideology,
      // v1.7.15 — Başlangıç kasası artık "birikmiş servet" değil, ~5 aylık işletme
      // sermayesi. Eski 0.72 çarpanı Türkiye'yi ~1.950 altınla (≈22 aylık net gelir)
      // başlatıyordu; oyuncu ilk turda ordu + inşaat alıp erken oyunu atlıyordu.
      // Tüm dünya aynı ölçekte küçültülüyor ki yapay zekâ da istiflemesin.
      treasury: Math.max(
        150,
        Math.round(seed.treasury * mode.startingGoldMultiplier * 0.18)
      ),
      manpower: Math.round(seed.manpower * 0.58),
      stability: 78,
      inflation: 4.2,
      researchPoints: isSuperPower ? 24 : isMajorPower ? 18 : 10,
      legacyPoints: isSuperPower ? 58 : isMajorPower ? 38 : 24,
      civilizationLegacies: isSuperPower
        ? { EFFICIENT_INFRASTRUCTURE: 2, INNOVATION_HUBS: 1 }
        : isMajorPower
        ? { EFFICIENT_INFRASTRUCTURE: 1 }
        : {},
      economyInvestmentTier: isSuperPower ? 2 : isMajorPower ? 1 : 0,
      researchInvestmentTier: isSuperPower ? 2 : isMajorPower ? 1 : 0,
      constructionOfficeTier: 0,
      researchProgressByTech: {},
      techAdvantagePoints: 0,
      techAdvantages: {},
      startingResearchCapBonus: startingCapBonus,
      taxRate: 25,
      budget: {
        military: 30,
        economy: 30,
        research: 20,
        welfare: 20,
      },
      aggressiveExpansion: 0,
      unlockedTechs: startingUnlockedTechs,
      modernizedArmyTier: 0,
      enactedReforms: [],
      recruitedGeneralIds: cf.id === '792' ? ['cmd_mete', 'cmd_selim'] : [],
      activeGeneralId: cf.id === '792' ? 'cmd_mete' : null,
      clanInfluence: isMajorPower ? 140 : 90,
      bannerCalledLordIds: [],
      formedEmpireId: null,
      vassalOf: null,
      warExhaustion: 0,
      isEliminated: false,
    };

    const subSeeds = COUNTRY_PROVINCE_SEEDS[cf.id];
    if (subSeeds && subSeeds.length > 1) {
      const pieces = subdivideCountryGeometry(cf.geometry, subSeeds);
      // Normalize shares to 1.00 so adding districts never changes the
      // country's total population, GDP or starting army.
      const normalizedShares = getNormalizedProvinceShares(subSeeds);
      const apportionedGdps = apportionIntegerTotals(
        pieces.map((_, idx) => normalizedShares[idx] ?? 1 / pieces.length),
        Math.round(seed.baseGdp * 1.15),
        pieces.map((p) => (p.seed.isDenseSubDistrict ? 1 : 2))
      );
      countryToProvinces[cf.id] = [];

      pieces.forEach((piece, pieceIndex) => {
        const isCapitalProvince = Boolean(piece.seed.isCapital);
        const provId = isCapitalProvince
          ? cf.id
          : `${cf.id}_${piece.seed.suffixId}`;
        countryToProvinces[cf.id].push(provId);

        const provFeature: GeoCountryFeature = {
          type: 'Feature',
          id: provId,
          properties: { name: piece.seed.name },
          geometry: piece.geometry,
        };
        provinceFeatures.push(provFeature);

        const share = normalizedShares[pieceIndex] ?? 1 / pieces.length;
        // Spawn starting national army ONLY in the capital province; all other cities start at 0 garrison
        const provGarrison = isCapitalProvince ? totalCountryGarrison : 0;
        const armorCount = isCapitalProvince
          ? Math.round(provGarrison * (isMajorPower ? 0.22 : 0.15))
          : 0;
        const airDroneCount = isCapitalProvince
          ? Math.round(provGarrison * (isMajorPower ? 0.1 : 0.05))
          : 0;
        const infantryCount = isCapitalProvince
          ? Math.max(300, provGarrison - armorCount - airDroneCount)
          : 0;

        const computedCentroid = resolveProvinceCentroid(
          provFeature,
          piece.seed.lon,
          piece.seed.lat
        );
        let validCentroid: [number, number] =
          Number.isFinite(computedCentroid[0]) &&
          Number.isFinite(computedCentroid[1])
            ? computedCentroid
            : [piece.seed.lon, piece.seed.lat];
        // Guarantee the label anchor sits strictly on land (never in a bay/ocean).
        if (!isPointInGeometry(provFeature.geometry, validCentroid[0], validCentroid[1])) {
          if (isPointInGeometry(provFeature.geometry, piece.seed.lon, piece.seed.lat)) {
            validCentroid = [piece.seed.lon, piece.seed.lat];
          } else {
            validCentroid = findGuaranteedInteriorPoint(
              provFeature.geometry,
              piece.seed.lon,
              piece.seed.lat
            );
          }
        }

        const provGdp = apportionedGdps[pieceIndex] ?? 1;
        const terrain = determineProvinceTerrain(
          provId,
          piece.seed.name,
          validCentroid[0],
          validCentroid[1],
          piece.seed.isCapital,
          provGdp
        );

        const resolvedResource = diversifyProvinceResource(
          provId,
          piece.seed.resource || seed.resource,
          terrain,
          isCapitalProvince,
          validCentroid[0],
          validCentroid[1],
          piece.seed.resource !== undefined
        );

        // Tier-3 districts are rural admin units: they hold no starting factories,
        // barracks or depots, so expanding province density preserves macro balance.
        const isDistrictProvince = Boolean(piece.seed.isDistrict) && !isCapitalProvince;
        const isDenseSubDistrict =
          Boolean(piece.seed.isDenseSubDistrict) && !isCapitalProvince;

        territories[provId] = {
          id: provId,
          name: piece.seed.name,
          ownerId: cf.id,
          coreOwnerId: cf.id,
          isCapital: isCapitalProvince,
          isDistrict: isDistrictProvince,
          ...(isDenseSubDistrict ? { isDenseSubDistrict: true } : {}),
          terrain,
          fiefLordId: null,
          castleWallHp: isDistrictProvince ? 45 : 100,
          population: Math.max(1, Math.round(seed.population * share)),
          baseGdp: provGdp,
          resource: resolvedResource,
          buildings: {
            factory: isDistrictProvince ? 0 : isCapitalProvince && isMajorPower ? 2 : 1,
            barracks: isDistrictProvince ? 0 : isCapitalProvince ? 2 : 1,
            fortress: isDistrictProvince ? 0 : 1,
            university:
              !isDistrictProvince && isCapitalProvince && isMajorPower ? 1 : 0,
            tradeHub: isDistrictProvince ? 0 : isCapitalProvince ? 1 : 0,
            supplyDepot: isDistrictProvince ? 0 : 1,
            shipyard: 0,
            mint: 0,
            granary: 0,
            armyHearth: isCapitalProvince && cf.id === '643' ? 2 : 0,
            capitalPalace: isCapitalProvince && isMajorPower ? 1 : 0,
            nationalMuseum: isCapitalProvince && isSuperPower ? 1 : 0,
            monument: isCapitalProvince ? 1 : 0,
          },
          garrison: infantryCount + armorCount + airDroneCount,
          units: {
            infantry: infantryCount,
            armor: armorCount,
            airDrone: airDroneCount,
          },
          unrest: 3,
          isOccupied: false,
          centroid: validCentroid,
          neighbors: [],
        };
      });
    } else {
      // Single-province country
      countryToProvinces[cf.id] = [cf.id];
      provinceFeatures.push(cf);

      const fallbackGeoC = geoCentroid(cf) as [number, number];
      let validCentroid: [number, number] = resolveProvinceCentroid(
        cf,
        Number.isFinite(fallbackGeoC[0]) ? fallbackGeoC[0] : 0,
        Number.isFinite(fallbackGeoC[1]) ? fallbackGeoC[1] : 0
      );
      if (
        !Number.isFinite(validCentroid[0]) ||
        !Number.isFinite(validCentroid[1]) ||
        !isPointInGeometry(cf.geometry, validCentroid[0], validCentroid[1])
      ) {
        if (cf.geometry.type === 'MultiPolygon' && cf.geometry.coordinates.length > 0) {
          let bestArea = -1;
          let bestC: [number, number] | null = null;
          for (const polyCoords of cf.geometry.coordinates) {
            if (!polyCoords[0]) continue;
            const subFeat: GeoCountryFeature = {
              type: 'Feature',
              id: cf.id,
              properties: cf.properties,
              geometry: { type: 'Polygon', coordinates: polyCoords },
            };
            const area = geoArea(subFeat);
            const c = geoCentroid(subFeat) as [number, number];
            if (area > bestArea && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
              bestArea = area;
              bestC = c;
            }
          }
          if (bestC) validCentroid = bestC;
        }
      }
      if (!Number.isFinite(validCentroid[0]) || !Number.isFinite(validCentroid[1])) {
        validCentroid = [0, 0];
      }
      const armorCount = Math.round(
        totalCountryGarrison * (isMajorPower ? 0.22 : 0.15)
      );
      const airDroneCount = Math.round(
        totalCountryGarrison * (isMajorPower ? 0.1 : 0.05)
      );
      const infantryCount = Math.max(
        1000,
        totalCountryGarrison - armorCount - airDroneCount
      );

      const terrain = determineProvinceTerrain(
        cf.id,
        seed.name,
        validCentroid[0],
        validCentroid[1],
        true,
        seed.baseGdp
      );

      const resolvedResource = diversifyProvinceResource(
        cf.id,
        seed.resource,
        terrain,
        true,
        validCentroid[0],
        validCentroid[1],
        false
      );

      const SINGLE_PROVINCE_CITY_NAME_OVERRIDES: Record<string, string> = {
        '90160': 'Girne',
        '442': 'Lüksemburg',
        '634': 'Doha',
        '048': 'Manama',
        '548': 'Port Vila',
        '238': 'Stanley',
        '260': 'Port-aux-Français',
      };
      territories[cf.id] = {
        id: cf.id,
        name: SINGLE_PROVINCE_CITY_NAME_OVERRIDES[cf.id] || seed.name,
        ownerId: cf.id,
        coreOwnerId: cf.id,
        isCapital: true,
        isDistrict: false,
        terrain,
        fiefLordId: null,
        castleWallHp: 100,
        population: seed.population,
        baseGdp: seed.baseGdp,
        resource: resolvedResource,
        buildings: {
          factory: isMajorPower ? 2 : 1,
          barracks: isMajorPower ? 2 : 1,
          fortress: 1,
          university: isMajorPower ? 1 : 0,
          tradeHub: isMajorPower ? 1 : 0,
          supplyDepot: 1,
          shipyard: 0,
          mint: 0,
          granary: 0,
          armyHearth: 0,
          capitalPalace: isMajorPower ? 1 : 0,
          nationalMuseum: isSuperPower ? 1 : 0,
          monument: isMajorPower ? 1 : 0,
        },
        garrison: infantryCount + armorCount + airDroneCount,
        units: {
          infantry: infantryCount,
          armor: armorCount,
          airDrone: airDroneCount,
        },
        unrest: 4,
        isOccupied: false,
        centroid: validCentroid,
        neighbors: [],
      };
    }
  });

  // Inject strategic world islands omitted by 110m TopoJSON
  const injectedIslandMaritimeLinks = injectStrategicWorldIslands({
    nations,
    territories,
    provinceFeatures,
    countryToProvinces,
  });

  // Build neighbor graph, open-ocean coastal flags, port anchors, and strait corridors
  linkWorldProvinceGraph({
    provinceFeatures,
    countryFeatures,
    territories,
    countryToProvinces,
    indexMap,
    topoNeighbors,
    rawIdxToCountryId,
    injectedIslandMaritimeLinks,
  });

  const relations = buildDefault2026Relations(nations);
  deconflictNeighborColors(nations, territories);

  const baseBundle: InitialWorldBundle = {
    features: provinceFeatures,
    nations,
    territories,
    relations,
  };

  return finalizeWorldForScenario(baseBundle, modeId);
}
