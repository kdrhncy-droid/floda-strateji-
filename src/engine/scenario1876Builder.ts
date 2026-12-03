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
  getHistoricProvinceNames,
} from './polygonSubdivider';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import { getNationTag } from '../data/nationTagRegistry';
import scenario1876Data from '../data/json/scenario1876.json';

interface Scenario1876StateDef {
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

interface Scenario1876DiplomacyDef {
  a: string;
  b: string;
  score: number;
  isAllied?: boolean;
  hasNonAggression?: boolean;
  hasTradeAgreement?: boolean;
  hasMilitaryAccess?: boolean;
  hasEmbargo?: boolean;
}

const STATES_1876 = scenario1876Data.states as Scenario1876StateDef[];
const PROVINCE_OVERRIDES_1876 =
  scenario1876Data.provinceOwnerOverrides as Record<string, string>;
const CORE_OVERRIDES_1876 =
  scenario1876Data.coreOwnerOverrides as Record<string, string>;
const DIPLOMACY_1876 =
  scenario1876Data.diplomacy as Scenario1876DiplomacyDef[];

const GREAT_POWERS_1876 = new Set([
  '826', // British Empire
  '276', // German Empire
  '250', // French Third Republic
  '040', // Austria-Hungary
  '643', // Russian Empire
  '840', // United States
  '380', // Kingdom of Italy
]);

const OVERSEAS_COLONIAL_EMPIRES_1876 = new Set([
  '826',
  '250',
  '528',
  '724',
  '620',
]);

const REGIONAL_POWERS_1876 = new Set([
  '792', // Ottoman Empire ("Sick Man" — vast borders, high debt, modernization race)
  '392', // Meiji Japan
  '156', // Qing China
  '356', // British Raj
  '076', // Empire of Brazil
  '528', // Netherlands
  '056', // Belgium
  '724', // Spain
  '752', // Sweden-Norway
  '124', // Canada
  '036', // Australia
]);

const INDUSTRIAL_POWERS_1876: Record<
  string,
  {
    homelandFactories: number;
    legacyPts: number;
    econTier: number;
    resTier: number;
    unlockedTechs: string[];
    armyTier: number;
  }
> = {
  '826': { homelandFactories: 12, legacyPts: 62, econTier: 3, resTier: 3, unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'adm_1', 'sci_1', 'sci_2'], armyTier: 2 },
  '276': { homelandFactories: 11, legacyPts: 58, econTier: 3, resTier: 3, unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'mil_2', 'adm_1', 'sci_1', 'sci_2'], armyTier: 2 },
  '840': { homelandFactories: 11, legacyPts: 54, econTier: 3, resTier: 2, unlockedTechs: ['eco_1', 'eco_2', 'mil_1', 'sci_1'], armyTier: 2 },
  '250': { homelandFactories: 9, legacyPts: 52, econTier: 2, resTier: 2, unlockedTechs: ['eco_1', 'mil_1', 'adm_1', 'sci_1'], armyTier: 2 },
  '040': { homelandFactories: 7, legacyPts: 46, econTier: 2, resTier: 2, unlockedTechs: ['eco_1', 'mil_1', 'adm_1', 'sci_1'], armyTier: 1 },
  '643': { homelandFactories: 7, legacyPts: 44, econTier: 1, resTier: 1, unlockedTechs: ['eco_1', 'mil_1', 'adm_1'], armyTier: 1 },
  '380': { homelandFactories: 5, legacyPts: 38, econTier: 1, resTier: 1, unlockedTechs: ['eco_1', 'mil_1', 'sci_1'], armyTier: 1 },
  '792': { homelandFactories: 3, legacyPts: 36, econTier: 1, resTier: 1, unlockedTechs: ['eco_1', 'mil_1', 'adm_1'], armyTier: 1 },
  '392': { homelandFactories: 4, legacyPts: 38, econTier: 1, resTier: 2, unlockedTechs: ['eco_1', 'mil_1', 'sci_1'], armyTier: 1 },
};

const OTTOMAN_BALKAN_UNREST_COUNTRIES_1876 = new Set([
  '100',
  '807',
  '070',
  '383',
  '90174',
  '008',
]);

export function transformBundleTo1876Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const historicNames = getHistoricProvinceNames();
  const stateDefById: Record<string, Scenario1876StateDef> = {};
  const countryTo1876Owner: Record<string, string> = {};
  const allExplicitRenames: Record<string, string> = {};

  for (const st of STATES_1876) {
    stateDefById[st.id] = st;
    for (const cid of st.absorbedCountryIds) {
      countryTo1876Owner[cid] = st.id;
    }
    if (st.provinceRenames) {
      Object.assign(allExplicitRenames, st.provinceRenames);
    }
  }

  const legacySiblingsByCountry1876: Record<string, Territory[]> = {};
  const partitionedCountries1876 = new Set<string>();
  Object.keys(PROVINCE_OVERRIDES_1876).forEach((pid) => {
    partitionedCountries1876.add(pid.split('_')[0]);
  });
  const isolatedEnclaveIds1876 = new Set(['300_RHO', '887_ADE', '268_BUS', '440_KLP']);
  Object.values(baseBundle.territories).forEach((t) => {
    if (t.isDenseSubDistrict || isolatedEnclaveIds1876.has(t.id)) return;
    const cid = t.id.split('_')[0];
    if (!legacySiblingsByCountry1876[cid]) legacySiblingsByCountry1876[cid] = [];
    legacySiblingsByCountry1876[cid].push(t);
  });

  const features: GeoCountryFeature[] = [];
  const territories: Record<string, Territory> = {};
  const activeOwnerIds = new Set<string>();

  for (const feat of baseBundle.features) {
    const baseT = baseBundle.territories[feat.id];
    if (!baseT) continue;
    const baseCountryId = feat.id.split('_')[0];

    let ownerId = PROVINCE_OVERRIDES_1876[feat.id];
    let resolvedCoreOverride = CORE_OVERRIDES_1876[feat.id];
    if (
      !ownerId &&
      baseT.isDenseSubDistrict &&
      partitionedCountries1876.has(baseCountryId)
    ) {
      const siblings = legacySiblingsByCountry1876[baseCountryId] || [];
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
          PROVINCE_OVERRIDES_1876[nearestSibling.id] ||
          countryTo1876Owner[baseCountryId] ||
          baseCountryId;
        if (!resolvedCoreOverride && CORE_OVERRIDES_1876[nearestSibling.id]) {
          resolvedCoreOverride = CORE_OVERRIDES_1876[nearestSibling.id];
        }
      }
    }
    if (!ownerId) {
      ownerId = countryTo1876Owner[baseCountryId] || baseCountryId;
    }

    activeOwnerIds.add(ownerId);

    const stDef = stateDefById[ownerId];
    const resolvedCapId = stDef?.capitalTerritoryId || ownerId;
    const isCapital = feat.id === resolvedCapId;

    const cleanBaseName = (historicNames[feat.id] || baseT.name).replace(/^★\s*/, '');
    const customName =
      allExplicitRenames[feat.id] ||
      (isCapital ? `★ ${cleanBaseName}` : cleanBaseName);

    const coreOwnerId = resolvedCoreOverride || ownerId;
    const isOverseasColony =
      OVERSEAS_COLONIAL_EMPIRES_1876.has(ownerId) &&
      baseCountryId !== ownerId &&
      !CORE_OVERRIDES_1876[feat.id];

    const isOttomanBalkanHotspot =
      ownerId === '792' &&
      (OTTOMAN_BALKAN_UNREST_COUNTRIES_1876.has(baseCountryId) ||
        feat.id.startsWith('300_') ||
        feat.id.startsWith('688_'));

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
      assimilation: isOverseasColony ? 50 : coreOwnerId === ownerId ? 100 : 66,
      isCapital,
      buildings: inheritedBuildings,
      unrest: isOttomanBalkanHotspot
        ? 18
        : isOverseasColony
        ? 8
        : coreOwnerId === ownerId
        ? 4
        : 10,
    };
  }

  const nations: Record<string, Nation> = {};
  for (const ownerId of activeOwnerIds) {
    const stDef = stateDefById[ownerId];
    const baseN = baseBundle.nations[ownerId];
    const ind = INDUSTRIAL_POWERS_1876[ownerId];
    const isGreatPower = GREAT_POWERS_1876.has(ownerId);
    const isRegionalPower = REGIONAL_POWERS_1876.has(ownerId);
    const isOttoman = ownerId === '792';

    const startingTechs = ind
      ? ind.unlockedTechs
      : isRegionalPower
      ? ['eco_1', 'mil_1']
      : ['eco_1'];
    const startingCapBonus = isGreatPower
      ? 14
      : isOttoman || ownerId === '392'
      ? 8
      : isRegionalPower
      ? 4
      : -4;

    if (stDef) {
      const resolvedCapId = territories[stDef.capitalTerritoryId]
        ? stDef.capitalTerritoryId
        : ownerId;
      nations[ownerId] = {
        ...(baseN || {
          id: ownerId,
          capitalTerritoryId: resolvedCapId,
          stability: 78,
          inflation: 2.8,
          researchPoints: 30,
          taxRate: 25,
          budget: { military: 35, economy: 30, research: 15, welfare: 20 },
          aggressiveExpansion: 6,
          unlockedTechs: startingTechs,
          modernizedArmyTier: ind?.armyTier ?? 0,
          enactedReforms: [],
          recruitedGeneralIds: [],
          activeGeneralId: null,
          clanInfluence: 120,
          bannerCalledLordIds: [],
          formedEmpireId: null,
          vassalOf: null,
          isEliminated: false,
          stateReligion: 'CHRISTIAN_PROTESTANT',
          primaryCulture: 'GERMANIC',
        }),
        id: stDef.id,
        tag: stDef.tag,
        name: stDef.name,
        flagCode: stDef.flagCode,
        color: stDef.color,
        ideology: stDef.ideology,
        capitalTerritoryId: resolvedCapId,
        vassalOf: stDef.vassalOf ?? null,
        stability: isOttoman ? 58 : ownerId === '156' ? 62 : isGreatPower ? 82 : 76,
        inflation: isOttoman ? 9.5 : ownerId === '156' ? 6.2 : isGreatPower ? 2.4 : 3.2,
        treasury: Math.round(stDef.treasury * 0.45),
        manpower: Math.round(stDef.manpower * 0.55),
        researchPoints: isGreatPower ? 26 : isOttoman || ownerId === '392' ? 20 : 14,
        legacyPoints: ind?.legacyPts ?? (isRegionalPower ? 30 : 20),
        civilizationLegacies: isGreatPower
          ? { EFFICIENT_INFRASTRUCTURE: 2, INNOVATION_HUBS: 1, EFFICIENT_TAXATION: 1 }
          : isOttoman
          ? { ARMY_TRADITION: 1, EFFICIENT_TAXATION: 1 }
          : {},
        economyInvestmentTier: ind?.econTier ?? (isRegionalPower ? 1 : 0),
        researchInvestmentTier: ind?.resTier ?? (isRegionalPower ? 1 : 0),
        researchProgressByTech: {},
        techAdvantagePoints: 0,
        techAdvantages: {},
        startingResearchCapBonus: startingCapBonus,
        unlockedTechs: startingTechs,
        modernizedArmyTier: ind?.armyTier ?? (isRegionalPower ? 1 : 0),
        recruitedGeneralIds: stDef.startingCommanderId ? [stDef.startingCommanderId] : [],
        activeGeneralId: stDef.startingCommanderId ?? null,
        isEliminated: false,
      };
    } else if (baseN) {
      nations[ownerId] = {
        ...baseN,
        tag: baseN.tag || getNationTag(ownerId, '1876'),
        vassalOf: null,
        treasury: Math.max(380, Math.round(baseN.treasury * 0.45)),
        manpower: Math.max(22000, Math.round(baseN.manpower * 0.52)),
        researchPoints: 12,
        legacyPoints: 18,
        civilizationLegacies: {},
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
      if (nations[ownerId]) nations[ownerId].capitalTerritoryId = capitalProv.id;
    }

    const currentGdp = provs.reduce((s, p) => s + p.baseGdp, 0) || 1;
    const capitalArmy = stDef
      ? Math.max(4500, Math.round(stDef.targetArmy * 0.18))
      : Math.max(3500, Math.round(capitalProv.garrison * 0.85 || 4500));

    const target1876Gdp = stDef ? stDef.targetGdp : Math.round(currentGdp * 0.8);
    const apportioned1876Gdps = apportionIntegerTotals(
      provs.map((p) => p.baseGdp),
      target1876Gdp,
      provs.map((p) =>
        p.id === capitalProv!.id ? 26 : p.isDenseSubDistrict ? 1 : 2
      )
    );

    provs.forEach((p, idx) => {
      if (p.id === capitalProv!.id) {
        const armor = Math.round(capitalArmy * 0.2);
        const airDrone = Math.round(capitalArmy * 0.08);
        const infantry = Math.max(1000, capitalArmy - armor - airDrone);
        p.garrison = infantry + armor + airDrone;
        p.units = { infantry, armor, airDrone };
      } else {
        p.garrison = 0;
        p.units = { infantry: 0, armor: 0, airDrone: 0 };
      }
      p.baseGdp = apportioned1876Gdps[idx];
    });

    const isGP = GREAT_POWERS_1876.has(ownerId);
    const isRP = REGIONAL_POWERS_1876.has(ownerId);
    if (isGP || isRP) {
      capitalProv.buildings = {
        ...capitalProv.buildings,
        capitalPalace: isGP || ownerId === '792' ? 2 : 1,
        nationalMuseum: isGP ? 1 : 0,
        monument: 1,
        university: Math.max(capitalProv.buildings.university || 0, isGP ? 2 : 1),
        factory: Math.max(capitalProv.buildings.factory || 0, isGP ? 3 : 1),
      };
      const homelandUrban = provs
        .filter((p) => !p.isCapital && !p.isDenseSubDistrict && p.id.split('_')[0] === ownerId)
        .sort((a, b) => b.baseGdp - a.baseGdp);
      const extraFactoryBudget = INDUSTRIAL_POWERS_1876[ownerId]?.homelandFactories ?? (isRP ? 2 : 0);
      for (let i = 0; i < Math.min(extraFactoryBudget, homelandUrban.length); i++) {
        const city = homelandUrban[i];
        city.buildings = {
          ...city.buildings,
          factory: Math.min(5, (city.buildings.factory || 0) + (i < 4 && isGP ? 2 : 1)),
          ...(i < 2 ? { monument: 1 } : {}),
        };
      }
    }
  }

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

  const relations: Record<string, DiplomaticRelation> = {};
  for (const rel of DIPLOMACY_1876) {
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
