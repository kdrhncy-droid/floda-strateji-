import type { Nation, ResourceType, Territory } from '../../types/game';
import type { GeoCountryFeature } from '../core/worldTypes';
import { sanitizeGeoGeometry } from '../polygonSubdivider';

export interface StrategicIslandSpec {
  id: string;
  ownerId: string;
  name: string;
  lon: number;
  lat: number;
  rx: number;
  ry: number;
  tilt?: number;
  population: number;
  baseGdp: number;
  resource: ResourceType;
  seaNeighbors: string[];
  newNation?: {
    name: string;
    tag: string;
    flagCode: string;
    color: string;
    ideology: Nation['ideology'];
    treasury: number;
    manpower: number;
    garrison: number;
  };
}

export const STRATEGIC_WORLD_ISLANDS: StrategicIslandSpec[] = [
  {
    id: '300_RHO',
    ownerId: '300',
    name: 'Rodos',
    lon: 27.95,
    lat: 35.92,
    rx: 0.36,
    ry: 0.24,
    tilt: 0.35,
    population: 145,
    baseGdp: 12,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['792_MUG', '300_CRT', '300_CYC', '300_CHI'],
  },
  {
    id: '300_LES',
    ownerId: '300',
    name: 'Midilli',
    lon: 25.55,
    lat: 39.22,
    rx: 0.34,
    ry: 0.21,
    tilt: -0.2,
    population: 115,
    baseGdp: 9,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['792_GLB', '792_IZM', '300_CHI', '300_AXD', '300_KVA'],
  },
  {
    id: '300_CHI',
    ownerId: '300',
    name: 'Sakız',
    lon: 25.72,
    lat: 38.18,
    rx: 0.28,
    ry: 0.22,
    tilt: 0.15,
    population: 95,
    baseGdp: 9,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['792_IZM', '300_LES', '300_CYC', '300', '300_RHO'],
  },
  {
    id: '300_CYC',
    ownerId: '300',
    name: 'Kiklad Adaları',
    lon: 25.0,
    lat: 36.9,
    rx: 0.38,
    ry: 0.25,
    tilt: -0.3,
    population: 125,
    baseGdp: 11,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['300', '300_CRT', '300_CHI', '300_RHO'],
  },
  {
    id: '724_PMI',
    ownerId: '724',
    name: 'Palma',
    lon: 3.0,
    lat: 39.6,
    rx: 0.48,
    ry: 0.28,
    tilt: 0.25,
    population: 980,
    baseGdp: 18,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['724_BCN', '724_VLC', '012', '380_CAG'],
  },
  {
    id: '470',
    ownerId: '470',
    name: 'Malta',
    lon: 14.42,
    lat: 35.88,
    rx: 0.32,
    ry: 0.21,
    tilt: -0.25,
    population: 540,
    baseGdp: 24,
    resource: 'FINANS_MERKEZI',
    seaNeighbors: ['380_PMO', '380_CTA', '788', '434'],
    newNation: {
      name: 'Malta',
      tag: 'MLT',
      flagCode: 'MT',
      color: '#D64550',
      ideology: 'DEMOCRACY',
      treasury: 1450,
      manpower: 16000,
      garrison: 8000,
    },
  },
  {
    id: '702',
    ownerId: '702',
    name: 'Singapur',
    lon: 103.85,
    lat: 0.92,
    rx: 0.3,
    ry: 0.2,
    tilt: 0.1,
    population: 5900,
    baseGdp: 115,
    resource: 'FINANS_MERKEZI',
    seaNeighbors: ['458_JHB', '458', '360'],
    newNation: {
      name: 'Singapur',
      tag: 'SGP',
      flagCode: 'SG',
      color: '#E03E52',
      ideology: 'TECHNO_CORPORATISM',
      treasury: 3600,
      manpower: 45000,
      garrison: 24000,
    },
  },
  {
    id: '048',
    ownerId: '048',
    name: 'Bahreyn',
    lon: 50.57,
    lat: 26.11,
    rx: 0.24,
    ry: 0.2,
    tilt: 0.05,
    population: 1500,
    baseGdp: 36,
    resource: 'PETROL',
    seaNeighbors: ['682_DMM', '634', '364'],
    newNation: {
      name: 'Bahreyn',
      tag: 'BHR',
      flagCode: 'BH',
      color: '#C93B4B',
      ideology: 'MONARCHY',
      treasury: 1900,
      manpower: 18000,
      garrison: 10000,
    },
  },
  {
    id: '292',
    ownerId: '826',
    name: 'Cebelitarık',
    lon: -5.35,
    lat: 35.8,
    rx: 0.24,
    ry: 0.17,
    tilt: 0,
    population: 38,
    baseGdp: 14,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['724_AGP', '504', '504_FEZ'],
  },
];

export function makeIslandRing(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt = 0
): [number, number][] {
  const pts: [number, number][] = [];
  const steps = 10;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  for (let i = 0; i < steps; i++) {
    // d3-geo spherical exterior ring winding (clockwise in lon/lat for < hemisphere polygons)
    const a = -(i * Math.PI * 2) / steps;
    const wobble = 1 + 0.08 * Math.sin(i * 3) + 0.05 * Math.cos(i * 2);
    const lx = Math.cos(a) * rx * wobble;
    const ly = Math.sin(a) * ry * wobble;
    pts.push([
      Number((cx + lx * cosT - ly * sinT).toFixed(4)),
      Number((cy + lx * sinT + ly * cosT).toFixed(4)),
    ]);
  }
  pts.push([...pts[0]]);
  return pts;
}

/**
 * Injects strategic world islands omitted by 110m TopoJSON (Aegean Islands, Balearics,
 * Malta, Singapore, Bahrain, Gibraltar) and returns their maritime corridor pairs.
 */
export function injectStrategicWorldIslands(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  provinceFeatures: GeoCountryFeature[];
  countryToProvinces: Record<string, string[]>;
}): [string, string][] {
  const { nations, territories, provinceFeatures, countryToProvinces } = params;
  const injectedIslandMaritimeLinks: [string, string][] = [];

  for (const isl of STRATEGIC_WORLD_ISLANDS) {
    if (territories[isl.id]) continue;
    const ownerExists = Boolean(nations[isl.ownerId]);
    if (!ownerExists && isl.newNation) {
      nations[isl.ownerId] = {
        id: isl.ownerId,
        tag: isl.newNation.tag,
        name: isl.newNation.name,
        flagCode: isl.newNation.flagCode,
        color: isl.newNation.color,
        ideology: isl.newNation.ideology,
        capitalTerritoryId: isl.id,
        treasury: isl.newNation.treasury,
        manpower: isl.newNation.manpower,
        stability: 80,
        inflation: 2.0,
        warExhaustion: 0,
        taxRate: 25,
        budget: { military: 30, economy: 30, research: 20, welfare: 20 },
        researchPoints: 24,
        researchProgressByTech: {},
        techAdvantagePoints: 0,
        techAdvantages: {},
        unlockedTechs: ['eco_1', 'mil_1'],
        modernizedArmyTier: 0,
        enactedReforms: [],
        activeGeneralId: null,
        recruitedGeneralIds: [],
        clanInfluence: 90,
        bannerCalledLordIds: [],
        formedEmpireId: null,
        aiPersonality: 'MERCHANT',
        aggressiveExpansion: 0,
        isEliminated: false,
        vassalOf: null,
        legacyPoints: 24,
        civilizationLegacies: {},
        economyInvestmentTier: 0,
        researchInvestmentTier: 0,
        militaryAcademyTier: 0,
        logisticsInvestmentTier: 0,
        capitalInvestmentTier: 0,
        justicePalaceTier: 0,
        startingResearchCapBonus: 0,
      };
    }

    const ring = makeIslandRing(isl.lon, isl.lat, isl.rx, isl.ry, isl.tilt || 0);
    const feat: GeoCountryFeature = {
      type: 'Feature',
      id: isl.id,
      properties: { name: isl.name },
      geometry: sanitizeGeoGeometry({
        type: 'Polygon',
        coordinates: [ring],
      }),
    };
    provinceFeatures.push(feat);
    if (!countryToProvinces[isl.ownerId]) {
      countryToProvinces[isl.ownerId] = [];
    }
    countryToProvinces[isl.ownerId].push(isl.id);

    const isCap = Boolean(isl.newNation);
    const garrison = isl.newNation ? isl.newNation.garrison : 0;
    const armorCount = Math.round(garrison * 0.15);
    const airCount = Math.round(garrison * 0.05);
    const infCount = Math.max(0, garrison - armorCount - airCount);

    territories[isl.id] = {
      id: isl.id,
      name: isl.name,
      ownerId: isl.ownerId,
      coreOwnerId: isl.ownerId,
      isCapital: isCap,
      isDistrict: false,
      isCoastal: true,
      terrain: 'OVA',
      fiefLordId: null,
      castleWallHp: 100,
      population: isl.population,
      baseGdp: isl.baseGdp,
      resource: isl.resource,
      buildings: {
        factory: isCap ? 2 : 1,
        barracks: 1,
        fortress: 1,
        university: isCap ? 1 : 0,
        tradeHub: 1,
        supplyDepot: 1,
        shipyard: 1,
        mint: 0,
        granary: 0,
        armyHearth: 0,
        capitalPalace: isCap ? 1 : 0,
        nationalMuseum: 0,
        monument: isCap ? 1 : 0,
      },
      garrison,
      units: {
        infantry: infCount,
        armor: armorCount,
        airDrone: airCount,
      },
      unrest: 2,
      isOccupied: false,
      centroid: [isl.lon, isl.lat],
      neighbors: [],
    };
    for (const nb of isl.seaNeighbors) {
      injectedIslandMaritimeLinks.push([isl.id, nb]);
    }
  }

  return injectedIslandMaritimeLinks;
}
