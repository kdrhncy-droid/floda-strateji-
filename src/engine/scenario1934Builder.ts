import {
  DiplomaticRelation,
  IdeologyId,
  Nation,
  Territory,
} from '../types/game';
import { GeoCountryFeature, InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import { deconflictNeighborColors } from './core/nationColorUtils';
import {
  apportionIntegerTotals,
  get1934ProvinceNames,
} from './polygonSubdivider';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import { getNationTag } from '../data/nationTagRegistry';
import scenario1934Data from '../data/json/scenario1934.json';

interface Scenario1934StateDef {
  id: string;
  tag: string;
  name: string;
  flagCode: string;
  color: string;
  ideology: IdeologyId;
  capitalTerritoryId: string;
  vassalOf?: string | null;
  treasury: number;
  manpower: number;
  targetArmy: number;
  targetGdp: number;
  startingCommanderId?: string;
  absorbedCountryIds: string[];
  provinceRenames?: Record<string, string>;
}

interface Scenario1934DiplomacyDef {
  a: string;
  b: string;
  score: number;
  isAllied?: boolean;
  hasNonAggression?: boolean;
  hasTradeAgreement?: boolean;
  hasMilitaryAccess?: boolean;
  hasEmbargo?: boolean;
}

const STATES_1934 = scenario1934Data.states as Scenario1934StateDef[];
const PROVINCE_OVERRIDES_1934 =
  scenario1934Data.provinceOwnerOverrides as Record<string, string>;
const CORE_OVERRIDES_1934 =
  scenario1934Data.coreOwnerOverrides as Record<string, string>;
const DIPLOMACY_1934 =
  scenario1934Data.diplomacy as Scenario1934DiplomacyDef[];

const VALID_IDEOLOGIES_1934 = new Set<IdeologyId>([
  'DEMOCRACY',
  'AUTHORITARIAN',
  'MONARCHY',
  'SOCIALIST',
  'MILITARY_JUNTA',
  'TECHNO_CORPORATISM',
]);

const GREAT_POWERS_1934 = new Set([
  '840',
  '826',
  '643',
  '276',
  '250',
  '392',
  '380',
]);

const OVERSEAS_COLONIAL_EMPIRES_1934 = new Set([
  '826',
  '250',
  '380',
  '528',
  '056',
  '724',
  '620',
  '392',
]);

const INDUSTRIAL_GIANTS_1934: Record<
  string,
  {
    homelandFactories: number;
    legacyPts: number;
    econTier: number;
    resTier: number;
  }
> = {
  '840': { homelandFactories: 14, legacyPts: 68, econTier: 3, resTier: 3 }, // USA
  '276': { homelandFactories: 11, legacyPts: 62, econTier: 3, resTier: 3 }, // Germany
  '826': { homelandFactories: 9, legacyPts: 64, econTier: 2, resTier: 2 },  // UK
  '643': { homelandFactories: 9, legacyPts: 54, econTier: 2, resTier: 2 },  // USSR
  '250': { homelandFactories: 7, legacyPts: 56, econTier: 2, resTier: 2 },  // France
  '392': { homelandFactories: 7, legacyPts: 52, econTier: 2, resTier: 2 },  // Japan
  '380': { homelandFactories: 5, legacyPts: 46, econTier: 1, resTier: 1 },  // Italy
};

const REGIONAL_POWERS_1934 = new Set([
  '792',
  '156',
  '616',
  '724',
  '356',
  '124',
  '036',
  '203',
  '642',
  '688',
  '528',
  '056',
  '076',
  '032',
]);

export function transformBundleTo1934Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const names1934FromSeeds = get1934ProvinceNames();
  const stateDefById: Record<string, Scenario1934StateDef> = {};
  const countryTo1934Owner: Record<string, string> = {};
  const allExplicitRenames: Record<string, string> = {};

  for (const st of STATES_1934) {
    stateDefById[st.id] = st;
    for (const cid of st.absorbedCountryIds) {
      countryTo1934Owner[cid] = st.id;
    }
    if (st.provinceRenames) {
      Object.assign(allExplicitRenames, st.provinceRenames);
    }
  }

  // Group legacy (non-dense) provinces by country so new dense sub-provinces inside partitioned 1934 countries
  // (Poland/Germany Pomerania-Silesia, Ukraine/Poland Galicia, Manchuria, Hatay/Cilicia, Dalmatia) inherit their nearest sibling's 1934 border!
  const legacySiblingsByCountry1934: Record<string, Territory[]> = {};
  const partitionedCountries1934 = new Set<string>();
  Object.keys(PROVINCE_OVERRIDES_1934).forEach((pid) => {
    partitionedCountries1934.add(pid.split('_')[0]);
  });
  const isolatedEnclaveIds1934 = new Set(['792_HTY', '300_RHO']);
  Object.values(baseBundle.territories).forEach((t) => {
    if (t.isDenseSubDistrict || isolatedEnclaveIds1934.has(t.id)) return;
    const cid = t.id.split('_')[0];
    if (!legacySiblingsByCountry1934[cid]) legacySiblingsByCountry1934[cid] = [];
    legacySiblingsByCountry1934[cid].push(t);
  });

  // 1. Determine final owner for every province in the world
  const features: GeoCountryFeature[] = [];
  const territories: Record<string, Territory> = {};
  const activeOwnerIds = new Set<string>();

  for (const feat of baseBundle.features) {
    const baseT = baseBundle.territories[feat.id];
    if (!baseT) continue;
    const baseCountryId = feat.id.split('_')[0];

    let ownerId = PROVINCE_OVERRIDES_1934[feat.id];
    let resolvedCoreOverride = CORE_OVERRIDES_1934[feat.id];
    if (
      !ownerId &&
      baseT.isDenseSubDistrict &&
      partitionedCountries1934.has(baseCountryId)
    ) {
      const siblings = legacySiblingsByCountry1934[baseCountryId] || [];
      let nearestSibling: Territory | null = null;
      let nearestDist = Infinity;
      for (const sib of siblings) {
        const d =
          (baseT.centroid[0] - sib.centroid[0]) ** 2 +
          (baseT.centroid[1] - sib.centroid[1]) ** 2;
        if (d < nearestDist) {
          nearestDist = d;
          nearestSibling = sib;
        }
      }
      if (nearestSibling) {
        ownerId =
          PROVINCE_OVERRIDES_1934[nearestSibling.id] ||
          countryTo1934Owner[baseCountryId] ||
          baseCountryId;
        if (!resolvedCoreOverride && CORE_OVERRIDES_1934[nearestSibling.id]) {
          resolvedCoreOverride = CORE_OVERRIDES_1934[nearestSibling.id];
        }
      }
    }
    if (!ownerId) {
      ownerId = countryTo1934Owner[baseCountryId] || baseCountryId;
    }

    activeOwnerIds.add(ownerId);

    const stDef = stateDefById[ownerId];
    const resolvedCapId = stDef?.capitalTerritoryId || ownerId;
    const isCapital = feat.id === resolvedCapId;

    const cleanBaseName = baseT.name.replace(/^★\s*/, '');
    const customName =
      allExplicitRenames[feat.id] ||
      names1934FromSeeds[feat.id] ||
      (isCapital ? `★ ${cleanBaseName}` : cleanBaseName);

    const coreOwnerId = resolvedCoreOverride || ownerId;
    const isOverseasColony =
      OVERSEAS_COLONIAL_EMPIRES_1934.has(ownerId) &&
      baseCountryId !== ownerId &&
      !CORE_OVERRIDES_1934[feat.id];

    features.push({
      ...feat,
      properties: {
        ...feat.properties,
        name: customName,
      },
    });

    const inheritedBuildings = {
      ...baseT.buildings,
      ...(isOverseasColony && !isCapital
        ? {
            factory: Math.min(baseT.isDistrict ? 0 : 1, baseT.buildings.factory || 0),
            capitalPalace: 0,
            nationalMuseum: 0,
            monument: 0,
            university: 0,
          }
        : {}),
    };

    territories[feat.id] = {
      ...baseT,
      name: customName,
      ownerId,
      coreOwnerId: isOverseasColony ? baseCountryId : coreOwnerId,
      assimilation: isOverseasColony ? 52 : coreOwnerId === ownerId ? 100 : 72,
      isCapital,
      buildings: inheritedBuildings,
      unrest: isOverseasColony ? 7 : coreOwnerId === ownerId ? 3 : 8,
    };
  }

  // 2. Build active 1934 Nations table (curated 1934 states + surviving sovereign nations in Latin America / Scandinavia / Baltics / Asia)
  const nations: Record<string, Nation> = {};

  for (const ownerId of activeOwnerIds) {
    const stDef = stateDefById[ownerId];
    const baseN = baseBundle.nations[ownerId];
    const isGreatPower = GREAT_POWERS_1934.has(ownerId);
    const isRegionalPower = REGIONAL_POWERS_1934.has(ownerId);
    const startingTechs = isGreatPower
      ? ['eco_1', 'sci_1']
      : isRegionalPower
      ? ['eco_1']
      : [];
    const startingCapBonus = isGreatPower
      ? 14
      : isRegionalPower
      ? 6
      : -4;

    if (stDef) {
      const resolvedCapId = territories[stDef.capitalTerritoryId]
        ? stDef.capitalTerritoryId
        : ownerId;
      nations[ownerId] = {
        ...(baseN || {
          id: ownerId,
          capitalTerritoryId: resolvedCapId,
          stability: 80,
          inflation: 2.2,
          researchPoints: 35,
          taxRate: 25,
          budget: { military: 35, economy: 30, research: 15, welfare: 20 },
          aggressiveExpansion: 8,
          unlockedTechs: startingTechs,
          modernizedArmyTier: 0,
          enactedReforms: [],
          recruitedGeneralIds: [],
          activeGeneralId: null,
          clanInfluence: 130,
          bannerCalledLordIds: [],
          formedEmpireId: null,
          vassalOf: null,
          isEliminated: false,
          stateReligion: 'BUDDHISM_EAST',
          primaryCulture: 'SINIC_HAN',
        }),
        id: stDef.id,
        tag: stDef.tag,
        name: stDef.name,
        flagCode: stDef.flagCode,
        color: stDef.color,
        ideology: VALID_IDEOLOGIES_1934.has(stDef.ideology)
          ? stDef.ideology
          : 'AUTHORITARIAN',
        capitalTerritoryId: resolvedCapId,
        vassalOf: stDef.vassalOf ?? null,
        treasury: Math.round(stDef.treasury * 0.45),
        manpower: Math.round(stDef.manpower * 0.55),
        researchPoints: isGreatPower ? 26 : isRegionalPower ? 18 : 12,
        legacyPoints:
          INDUSTRIAL_GIANTS_1934[ownerId]?.legacyPts ??
          (isRegionalPower ? 34 : 22),
        civilizationLegacies: isGreatPower
          ? {
              EFFICIENT_INFRASTRUCTURE: 2,
              EFFICIENT_TAXATION: 1,
              INNOVATION_HUBS: 1,
              DIPLOMATIC_CORPS: 5,
              ALLIANCE_HEGEMONY: 5,
              MERCHANT_COUNCIL: 4,
            }
          : isRegionalPower
          ? {
              EFFICIENT_INFRASTRUCTURE: 1,
              DIPLOMATIC_CORPS: 4,
              ALLIANCE_HEGEMONY: 3,
              MERCHANT_COUNCIL: 2,
            }
          : {
              DIPLOMATIC_CORPS: 2,
            },
        economyInvestmentTier:
          INDUSTRIAL_GIANTS_1934[ownerId]?.econTier ??
          (isRegionalPower ? 1 : 0),
        researchInvestmentTier:
          INDUSTRIAL_GIANTS_1934[ownerId]?.resTier ??
          (isRegionalPower ? 1 : 0),
        researchProgressByTech: {},
        techAdvantagePoints: 0,
        techAdvantages: {},
        startingResearchCapBonus: startingCapBonus,
        unlockedTechs: startingTechs,
        modernizedArmyTier: 0,
        recruitedGeneralIds: stDef.startingCommanderId
          ? [stDef.startingCommanderId]
          : [],
        activeGeneralId: stDef.startingCommanderId ?? null,
        isEliminated: false,
      };
    } else if (baseN) {
      nations[ownerId] = {
        ...baseN,
        tag: baseN.tag || getNationTag(ownerId, '1934'),
        vassalOf: null,
        treasury: Math.max(380, Math.round(baseN.treasury * 0.5)),
        manpower: Math.max(22000, Math.round(baseN.manpower * 0.55)),
        researchPoints: 12,
        legacyPoints: isRegionalPower ? 30 : 20,
        civilizationLegacies: isRegionalPower
          ? {
              EFFICIENT_INFRASTRUCTURE: 1,
              DIPLOMATIC_CORPS: 4,
              ALLIANCE_HEGEMONY: 3,
              MERCHANT_COUNCIL: 2,
            }
          : {
              DIPLOMATIC_CORPS: 2,
            },
        economyInvestmentTier: 0,
        researchInvestmentTier: 0,
        researchProgressByTech: {},
        techAdvantagePoints: 0,
        techAdvantages: {},
        startingResearchCapBonus: startingCapBonus,
        unlockedTechs: startingTechs,
        modernizedArmyTier: 0,
        recruitedGeneralIds: [],
        activeGeneralId: null,
        isEliminated: false,
      };
    }
  }

  // 3. Calibrate 1934 GDP & standing capital armies (all non-capital provinces start at 0 garrison per Floda invariant)
  const provsByOwner: Record<string, Territory[]> = {};
  for (const t of Object.values(territories)) {
    if (!provsByOwner[t.ownerId]) provsByOwner[t.ownerId] = [];
    provsByOwner[t.ownerId].push(t);
  }

  for (const [ownerId, provs] of Object.entries(provsByOwner)) {
    if (provs.length === 0) continue;
    const stDef = stateDefById[ownerId];
    let capitalProv = provs.find((p) => p.isCapital);
    if (!capitalProv) {
      capitalProv = provs[0];
      capitalProv.isCapital = true;
      if (nations[ownerId]) {
        nations[ownerId].capitalTerritoryId = capitalProv.id;
      }
    }

    const currentGdp = provs.reduce((s, p) => s + p.baseGdp, 0) || 1;
    const capitalArmy = stDef
      ? Math.max(4500, Math.round(stDef.targetArmy * 0.18))
      : Math.max(3500, Math.round(capitalProv.garrison * 0.85 || 4500));

    const target1934Gdp = stDef ? stDef.targetGdp : Math.round(currentGdp * 0.85);
    const apportioned1934Gdps = apportionIntegerTotals(
      provs.map((p) => p.baseGdp),
      target1934Gdp,
      provs.map((p) =>
        p.id === capitalProv!.id ? 25 : p.isDenseSubDistrict ? 1 : 2
      )
    );

    provs.forEach((p, idx) => {
      if (p.id === capitalProv.id) {
        const armor = Math.round(capitalArmy * 0.2);
        const airDrone = Math.round(capitalArmy * 0.1);
        const infantry = Math.max(1000, capitalArmy - armor - airDrone);
        p.garrison = infantry + armor + airDrone;
        p.units = { infantry, armor, airDrone };
      } else {
        p.garrison = 0;
        p.units = { infantry: 0, armor: 0, airDrone: 0 };
      }

      p.baseGdp = apportioned1934Gdps[idx];
    });

    // Seed authentic 1934 industrial & Civilization Legacy buildings for Great & Regional Powers
    const isGP = GREAT_POWERS_1934.has(ownerId);
    const isRP = REGIONAL_POWERS_1934.has(ownerId);
    if (isGP || isRP) {
      capitalProv.buildings = {
        ...capitalProv.buildings,
        capitalPalace: isGP ? 2 : 1,
        nationalMuseum: isGP ? 1 : 0,
        monument: 1,
        university: Math.max(capitalProv.buildings.university || 0, isGP ? 2 : 1),
        factory: Math.max(capitalProv.buildings.factory || 0, isGP ? 3 : 2),
      };

      const homelandUrban = provs
        .filter(
          (p) =>
            !p.isCapital &&
            !p.isDenseSubDistrict &&
            p.id.split('_')[0] === ownerId
        )
        .sort((a, b) => b.baseGdp - a.baseGdp);

      const extraFactoryBudget =
        INDUSTRIAL_GIANTS_1934[ownerId]?.homelandFactories ?? (isRP ? 2 : 0);
      for (let i = 0; i < Math.min(extraFactoryBudget, homelandUrban.length); i++) {
        const city = homelandUrban[i];
        city.buildings = {
          ...city.buildings,
          factory: Math.min(5, (city.buildings.factory || 0) + (i < 4 && isGP ? 2 : 1)),
          ...(i < 2 ? { monument: 1 } : {}),
          ...(i === 0 && isGP ? { university: Math.max(1, city.buildings.university || 0) } : {}),
        };
      }
    }
  }

  // 4. Validate neighbor links & strategic strait crossings
  const validSet = new Set(Object.keys(territories));
  for (const p of Object.values(territories)) {
    p.neighbors = p.neighbors.filter((nid) => validSet.has(nid));
  }
  const link = (a: string, b: string) => {
    if (!a || !b || a === b || !territories[a] || !territories[b]) return;
    if (!territories[a].neighbors.includes(b)) territories[a].neighbors.push(b);
    if (!territories[b].neighbors.includes(a)) territories[b].neighbors.push(a);
  };
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => link(a, b));
  });

  // 5. Build 1934 Interwar Diplomatic Relations
  const relations: Record<string, DiplomaticRelation> = {};
  for (const rel of DIPLOMACY_1934) {
    if (!nations[rel.a] || !nations[rel.b]) continue;
    const key = relationKey(rel.a, rel.b);
    const nationA = rel.a < rel.b ? rel.a : rel.b;
    const nationB = rel.a < rel.b ? rel.b : rel.a;
    const embargoingNationIds = rel.hasEmbargo ? [nationA] : [];
    relations[key] = {
      nationA,
      nationB,
      score: rel.score,
      isAllied: Boolean(rel.isAllied),
      allianceType: rel.isAllied ? 'DEFENSIVE' : null,
      hasNonAggression: Boolean(rel.hasNonAggression),
      hasTradeAgreement: Boolean(rel.hasTradeAgreement),
      hasEmbargo: embargoingNationIds.length > 0,
      embargoingNationIds,
      hasMilitaryAccess: Boolean(rel.hasMilitaryAccess),
      truceUntilTick: 0,
    };
  }

  deconflictNeighborColors(nations, territories, 54);

  return {
    features,
    nations,
    territories,
    relations,
  };
}
