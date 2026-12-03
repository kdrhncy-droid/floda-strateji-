import type { Nation, ResourceType, Territory } from '../../types/game';
import type { GeoCountryFeature } from '../core/worldTypes';
import { sanitizeGeoGeometry } from '../polygonSubdivider';
import { getStrategicIslandRealRing } from './worldCoastlineAndIslandsRefiner';
import { findGuaranteedInteriorPoint, isPointInGeometry } from './worldGeometryHelpers';

export interface StrategicIslandSpec {
  id: string;
  ownerId: string;
  name: string;
  /** Label / city anchor (also the fallback ellipse centre when no real ring exists). */
  lon: number;
  lat: number;
  rx: number;
  ry: number;
  tilt?: number;
  /**
   * When true the injector prefers the real Natural Earth coastline extracted into
   * `refinedWorldGeometry.json` (`getStrategicIslandRealRing`) over the hand-made ellipse.
   */
  realCoastline?: boolean;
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
    realCoastline: true,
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
    realCoastline: true,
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
    realCoastline: true,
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
    realCoastline: true,
    ownerId: '300',
    name: 'Kiklad Adaları',
    lon: 25.17,
    lat: 37.06,
    rx: 0.2,
    ry: 0.14,
    tilt: -0.3,
    population: 125,
    baseGdp: 11,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['300', '300_CRT', '300_CHI', '300_RHO'],
  },
  {
    id: '724_PMI',
    realCoastline: true,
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
    realCoastline: true,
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
    realCoastline: true,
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
    realCoastline: true,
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
    realCoastline: true,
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
  // ---- v1.7.0 Dünya Haritası Düzeltmeleri: missing Aegean & world islands (real coastlines) ----
  {
    id: '300_LMN',
    realCoastline: true,
    ownerId: '300',
    name: 'Limni',
    lon: 25.2,
    lat: 39.9,
    rx: 0.3,
    ry: 0.18,
    tilt: 0.1,
    population: 20,
    baseGdp: 3,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['792_GLB', '300_LES', '300_SKG', '792_TKD'],
  },
  {
    id: '300_SAM',
    realCoastline: true,
    ownerId: '300',
    name: 'Sisam',
    lon: 26.85,
    lat: 37.78,
    rx: 0.3,
    ry: 0.14,
    tilt: 0.35,
    population: 33,
    baseGdp: 4,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['300_CHI', '792_IZM', '300_LES', '300_KOS'],
  },
  {
    id: '300_KOS',
    realCoastline: true,
    ownerId: '300',
    name: 'İstanköy',
    lon: 27.22,
    lat: 36.88,
    rx: 0.28,
    ry: 0.1,
    tilt: 0.35,
    population: 36,
    baseGdp: 5,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['792_MUG', '300_RHO', '300_SAM', '792_ANT'],
  },
  {
    id: '724_TFN',
    realCoastline: true,
    ownerId: '724',
    name: 'Kanarya',
    lon: -16.55,
    lat: 28.25,
    rx: 0.45,
    ry: 0.3,
    tilt: 0.3,
    population: 900,
    baseGdp: 45,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['724_PMI', '724_VLC', '724_BCN', '504'],
  },
  {
    id: '620_PDL',
    realCoastline: true,
    ownerId: '620',
    name: 'Azorlar',
    lon: -25.45,
    lat: 37.77,
    rx: 0.3,
    ry: 0.18,
    tilt: 0.2,
    population: 130,
    baseGdp: 10,
    resource: 'BALIK_DENIZ',
    seaNeighbors: ['620_FNC', '620', '620_OPO'],
  },
  {
    id: '620_FNC',
    realCoastline: true,
    ownerId: '620',
    name: 'Madeira',
    lon: -16.9,
    lat: 32.75,
    rx: 0.25,
    ry: 0.14,
    tilt: 0.2,
    population: 250,
    baseGdp: 16,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['620_PDL', '620', '724_TFN'],
  },
  {
    id: '208_TOR',
    realCoastline: true,
    ownerId: '208',
    name: 'Faroe',
    lon: -6.9,
    lat: 62.05,
    rx: 0.25,
    ry: 0.14,
    tilt: 0.2,
    population: 52,
    baseGdp: 8,
    resource: 'BALIK_DENIZ',
    seaNeighbors: ['208', '578', '246_MHQ', '826_EDI'],
  },
  {
    id: '246_MHQ',
    realCoastline: true,
    ownerId: '246',
    name: 'Åland',
    lon: 20.0,
    lat: 60.25,
    rx: 0.28,
    ry: 0.16,
    tilt: 0.0,
    population: 30,
    baseGdp: 6,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['246', '752', '752_VIS', '208_TOR'],
  },
  {
    id: '887_SCT',
    realCoastline: true,
    ownerId: '887',
    name: 'Sokotra',
    lon: 53.95,
    lat: 12.5,
    rx: 0.35,
    ry: 0.14,
    tilt: 0.3,
    population: 60,
    baseGdp: 2,
    resource: 'IPEK_BAHARAT',
    seaNeighbors: ['887', '887_ADE', '706', '682'],
  },
  {
    id: '356_IXZ',
    realCoastline: true,
    ownerId: '356',
    name: 'Andaman',
    lon: 92.65,
    lat: 11.6,
    rx: 0.3,
    ry: 0.2,
    tilt: 0.3,
    population: 380,
    baseGdp: 8,
    resource: 'KERESTE',
    seaNeighbors: ['356', '356_CCU', '104', '458', '764'],
  },
  {
    id: '392_OKI',
    realCoastline: true,
    ownerId: '392',
    name: 'Okinawa',
    lon: 127.75,
    lat: 26.4,
    rx: 0.3,
    ry: 0.12,
    tilt: 0.3,
    population: 1200,
    baseGdp: 40,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['392', '392_FUK', '410_JEJ', '158', '608'],
  },
  {
    id: '218_GPS',
    realCoastline: true,
    ownerId: '218',
    name: 'Galapagos',
    lon: -91.0,
    lat: -0.5,
    rx: 0.35,
    ry: 0.25,
    tilt: 0.0,
    population: 30,
    baseGdp: 1,
    resource: 'BALIK_DENIZ',
    seaNeighbors: ['218', '218_GYE', '170', '152'],
  },
  {
    id: '462',
    realCoastline: false,
    ownerId: '462',
    name: 'Maldivler',
    lon: 73.5,
    lat: 4.17,
    rx: 0.22,
    ry: 0.1,
    tilt: 0.1,
    population: 150,
    baseGdp: 10,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['144', '144_CMB', '356', '356_CCU'],
    newNation: {
      name: 'Maldivler',
      tag: 'MDV',
      flagCode: 'MV',
      color: '#C8102E',
      ideology: 'DEMOCRACY',
      treasury: 900,
      manpower: 12000,
      garrison: 5000,
    },
  },
  {
    id: '480',
    realCoastline: true,
    ownerId: '480',
    name: 'Mauritius',
    lon: 57.55,
    lat: -20.25,
    rx: 0.25,
    ry: 0.14,
    tilt: 0.2,
    population: 1260,
    baseGdp: 14,
    resource: 'TICARET_BOGAZI',
    seaNeighbors: ['450', '450_NOS', '834', '710'],
    newNation: {
      name: 'Mauritius',
      tag: 'MUS',
      flagCode: 'MU',
      color: '#EA2839',
      ideology: 'DEMOCRACY',
      treasury: 1100,
      manpower: 14000,
      garrison: 4000,
    },
  },
  {
    id: '174',
    realCoastline: true,
    ownerId: '174',
    name: 'Komorlar',
    lon: 43.3,
    lat: -11.65,
    rx: 0.22,
    ry: 0.14,
    tilt: 0.2,
    population: 350,
    baseGdp: 3,
    resource: 'IPEK_BAHARAT',
    seaNeighbors: ['834', '834_ZNZ', '450', '706'],
    newNation: {
      name: 'Komorlar',
      tag: 'COM',
      flagCode: 'KM',
      color: '#FFD100',
      ideology: 'DEMOCRACY',
      treasury: 500,
      manpower: 9000,
      garrison: 2500,
    },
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
 * Malta, Singapore, Bahrain, Gibraltar + v1.7.0: Lemnos, Samos, Kos, Canary, Azores, Madeira,
 * Faroe, Åland, Socotra, Andaman, Okinawa, Galápagos, Maldives, Mauritius, Comoros) and returns
 * their maritime corridor pairs. Islands flagged `realCoastline` use the Natural Earth polygons
 * extracted into `refinedWorldGeometry.json` instead of the hand-made ellipse.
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

    // Real Natural Earth coastline when available (v1.7.0), otherwise the hand-made ellipse.
    const realRing = isl.realCoastline ? getStrategicIslandRealRing(isl.id) : undefined;
    const ring: [number, number][] =
      realRing && realRing.length >= 4
        ? realRing
        : makeIslandRing(isl.lon, isl.lat, isl.rx, isl.ry, isl.tilt || 0);
    const feat: GeoCountryFeature = {
      type: 'Feature',
      id: isl.id,
      properties: { name: isl.name },
      geometry: sanitizeGeoGeometry({
        type: 'Polygon',
        coordinates: [ring],
      }),
    };
    // Keep the label anchor strictly on the island (concave real coastlines may miss `lon/lat`).
    let anchorLon = isl.lon;
    let anchorLat = isl.lat;
    if (realRing && !isPointInGeometry(feat.geometry, anchorLon, anchorLat)) {
      const interior = findGuaranteedInteriorPoint(
        feat.geometry,
        anchorLon,
        anchorLat
      );
      if (Number.isFinite(interior[0]) && Number.isFinite(interior[1])) {
        anchorLon = interior[0];
        anchorLat = interior[1];
      }
    }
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
      centroid: [anchorLon, anchorLat],
      neighbors: [],
    };
    for (const nb of isl.seaNeighbors) {
      injectedIslandMaritimeLinks.push([isl.id, nb]);
    }
  }

  return injectedIslandMaritimeLinks;
}
