import { DiplomaticRelation, IdeologyId, Nation, Territory } from '../types/game';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import { GeoCountryFeature, InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import {
  apportionIntegerTotals,
  getHistoricProvinceNames,
} from './polygonSubdivider';
import { deconflictNeighborColors } from './core/nationColorUtils';
import scenario1512Data from '../data/json/scenario1512.json';
import { resolveNationRuntimeId } from '../data/nationTagRegistry';

export interface Empire1512Def {
  id: string;
  tag: string;
  name: string;
  flagCode: string;
  color: string;
  ideology: IdeologyId;
  capitalName: string;
  capitalTerritoryId?: string;
  vassalOf?: string | null;
  treasury: number;
  manpower: number;
  absorbedCountryIds: string[];
  provinceRenames?: Record<string, string>;
}

export const EMPIRES_1512_DEFS: Empire1512Def[] =
  scenario1512Data.empires as unknown as Empire1512Def[];

const PROVINCE_OWNER_OVERRIDES_1512: Record<string, string> = Object.fromEntries(
  Object.entries(scenario1512Data.provinceOwnerOverridesByTag as Record<string, string>).map(
    ([provId, ownerTagOrId]) => [provId, resolveNationRuntimeId(ownerTagOrId, '1512')]
  )
);

const TARGET_1512_EMPIRE_SCALE: Record<
  string,
  { targetArmy: number; targetGdp: number }
> = Object.fromEntries(
  Object.entries(
    scenario1512Data.targetScaleByTag as Record<
      string,
      { targetArmy: number; targetGdp: number }
    >
  ).map(([tagOrId, val]) => [resolveNationRuntimeId(tagOrId, '1512'), val])
);

const HISTORICAL_STRAIT_LINKS_1512 =
  scenario1512Data.historicalStraitLinks as [string, string][];

const STARTING_RELATIONS_1512 =
  scenario1512Data.startingRelationsByTag as [string, string, Partial<DiplomaticRelation>][];

export function transformBundleTo1512Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const countryToEmpireId: Record<string, string> = {};
  const empireDefMap: Record<string, Empire1512Def> = {};

  EMPIRES_1512_DEFS.forEach((emp) => {
    empireDefMap[emp.id] = emp;
    emp.absorbedCountryIds.forEach((cId) => {
      countryToEmpireId[cId] = emp.id;
    });
  });

  const allRenames1512: Record<string, string> = {};
  EMPIRES_1512_DEFS.forEach((emp) => Object.assign(allRenames1512, emp.provinceRenames));
  const historicNames = getHistoricProvinceNames();
  const nations: Record<string, Nation> = {};
  const territories: Record<string, Territory> = {};
  const features: GeoCountryFeature[] = [];

  const RENAISSANCE_SCIENCE_LEADER_IDS = new Set([
    '792', // Ottoman Empire under Yavuz Sultan Selim
    '156', // Ming China
    '380', // Venice & Renaissance Italy
    '724', // Imperial Spain
    '276', // Holy Roman Empire
    '250', // Renaissance France
  ]);
  const MAJOR_EMPIRE_IDS = new Set([
    '364', // Safavid Empire
    '818', // Mamluk Sultanate
    '620', // Portuguese Empire
    '826', // Tudor England
    '616', // Poland
    '643', // Grand Duchy of Moscow
    '004', // Babur in Kabul
    '356', // Delhi Sultanate
    '904', // Vijayanagara
  ]);

  EMPIRES_1512_DEFS.forEach((emp) => {
    const baseN = baseBundle.nations[emp.id];
    const isOttoman = emp.id === '792';
    const isScienceLeader = RENAISSANCE_SCIENCE_LEADER_IDS.has(emp.id);
    const isMajorEmpire = MAJOR_EMPIRE_IDS.has(emp.id);
    const isMediumRealm = emp.treasury >= 2400;
    const startingTechs1512 = isOttoman
      ? ['eco_1', 'mil_1', 'adm_1', 'sci_1']
      : isScienceLeader
      ? ['eco_1', 'mil_1', 'sci_1']
      : isMajorEmpire || isMediumRealm
      ? ['eco_1', 'mil_1']
      : ['eco_1'];
    const startingCapBonus1512 = isOttoman || isScienceLeader
      ? 16
      : isMajorEmpire
      ? 10
      : isMediumRealm
      ? 4
      : -2;
    const resolvedCapId =
      emp.capitalTerritoryId && baseBundle.territories[emp.capitalTerritoryId]
        ? emp.capitalTerritoryId
        : emp.id;
    const startingCmd = isOttoman
      ? 'cmd_1512_hadim_sinan'
      : emp.id === '364'
      ? 'cmd_1512_sah_ismail'
      : emp.id === '004'
      ? 'cmd_1512_babur'
      : emp.id === '724'
      ? 'cmd_1512_cordoba'
      : null;

    nations[emp.id] = {
      ...(baseN || {
        id: emp.id,
        capitalTerritoryId: resolvedCapId,
        stability: 84,
        inflation: 2.2,
        researchPoints: 40,
        taxRate: 25,
        budget: { military: 36, economy: 29, research: 15, welfare: 20 },
        aggressiveExpansion: isOttoman ? 18 : 10,
        unlockedTechs: startingTechs1512,
        modernizedArmyTier: isOttoman || isScienceLeader || isMajorEmpire ? 1 : 0,
        enactedReforms: [],
        recruitedGeneralIds: [],
        activeGeneralId: null,
        clanInfluence: 135,
        bannerCalledLordIds: [],
        formedEmpireId: null,
        vassalOf: emp.vassalOf ?? null,
        isEliminated: false,
      }),
      id: emp.id,
      tag: emp.tag,
      name: emp.name,
      flagCode: emp.flagCode,
      color: emp.color,
      ideology: emp.ideology,
      capitalTerritoryId: resolvedCapId,
      vassalOf: emp.vassalOf ?? null,
      treasury: Math.round(emp.treasury * 0.36),
      manpower: Math.round(emp.manpower * 0.48),
      researchPoints: isOttoman ? 24 : isScienceLeader ? 22 : 14,
      legacyPoints: isOttoman ? 44 : isScienceLeader ? 40 : isMajorEmpire ? 30 : 20,
      civilizationLegacies: isOttoman
        ? { EFFICIENT_TAXATION: 2, ARMY_TRADITION: 1 }
        : isScienceLeader
        ? { EFFICIENT_INFRASTRUCTURE: 1, INNOVATION_HUBS: 1 }
        : {},
      researchProgressByTech: {},
      techAdvantagePoints: 0,
      techAdvantages: {},
      startingResearchCapBonus: startingCapBonus1512,
      unlockedTechs: startingTechs1512,
      modernizedArmyTier: isOttoman || isScienceLeader || isMajorEmpire ? 1 : 0,
      recruitedGeneralIds: startingCmd ? [startingCmd] : [],
      activeGeneralId: startingCmd,
      clanInfluence: 120,
      bannerCalledLordIds: [],
      isEliminated: false,
    };
  });

  const empireAnchorCoords: { id: string; lon: number; lat: number }[] =
    EMPIRES_1512_DEFS.map((emp) => {
      const capId =
        emp.capitalTerritoryId && baseBundle.territories[emp.capitalTerritoryId]
          ? emp.capitalTerritoryId
          : emp.id;
      const capT = baseBundle.territories[capId] ?? baseBundle.territories[emp.id];
      return {
        id: emp.id,
        lon: capT?.centroid[0] ?? 30,
        lat: capT?.centroid[1] ?? 40,
      };
    });

  const legacySiblingsByCountry: Record<string, Territory[]> = {};
  const partitionedCountries = new Set<string>();
  Object.keys(PROVINCE_OWNER_OVERRIDES_1512).forEach((pid) => {
    partitionedCountries.add(pid.split('_')[0]);
  });
  const isolatedEnclaveIds1512 = new Set(['300_RHO', '804_SVP']);
  Object.values(baseBundle.territories).forEach((t) => {
    if (t.isDenseSubDistrict || isolatedEnclaveIds1512.has(t.id)) return;
    const cid = t.id.split('_')[0];
    if (!legacySiblingsByCountry[cid]) legacySiblingsByCountry[cid] = [];
    legacySiblingsByCountry[cid].push(t);
  });

  baseBundle.features.forEach((feat) => {
    const baseCountryId = feat.id.split('_')[0];
    const baseT = baseBundle.territories[feat.id];
    if (!baseT) return;

    let targetEmpireId = PROVINCE_OWNER_OVERRIDES_1512[feat.id];
    if (!targetEmpireId && baseT.isDenseSubDistrict && partitionedCountries.has(baseCountryId)) {
      const siblings = legacySiblingsByCountry[baseCountryId] || [];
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
        targetEmpireId =
          PROVINCE_OWNER_OVERRIDES_1512[nearestSibling.id] ??
          countryToEmpireId[baseCountryId];
      }
    }
    if (!targetEmpireId) {
      targetEmpireId = countryToEmpireId[baseCountryId];
    }
    if (!targetEmpireId) {
      let bestId = '792';
      let bestDist = Infinity;
      for (const anc of empireAnchorCoords) {
        const d =
          (baseT.centroid[0] - anc.lon) ** 2 +
          (baseT.centroid[1] - anc.lat) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestId = anc.id;
        }
      }
      targetEmpireId = bestId;
    }

    const empDef = empireDefMap[targetEmpireId];
    const renames = { ...allRenames1512, ...(empDef?.provinceRenames || {}) };
    const customName =
      renames[feat.id] ||
      renames[feat.id.toLowerCase()] ||
      renames[feat.id.toUpperCase()] ||
      historicNames[feat.id] ||
      baseT.name;
    const resolvedCapId =
      empDef?.capitalTerritoryId &&
      baseBundle.territories[empDef.capitalTerritoryId]
        ? empDef.capitalTerritoryId
        : targetEmpireId;
    const isEmpireCapital = feat.id === resolvedCapId;

    features.push({
      ...feat,
      properties: {
        ...feat.properties,
        name: customName,
      },
    });

    territories[feat.id] = {
      ...baseT,
      name: customName,
      ownerId: targetEmpireId,
      coreOwnerId: targetEmpireId,
      isCapital: isEmpireCapital,
      unrest: 4,
    };
  });

  const provsByEmpire: Record<string, Territory[]> = {};
  Object.values(territories).forEach((t) => {
    if (!provsByEmpire[t.ownerId]) provsByEmpire[t.ownerId] = [];
    provsByEmpire[t.ownerId].push(t);
  });

  Object.entries(provsByEmpire).forEach(([empId, provs]) => {
    if (provs.length === 0) return;
    const scaleTarget = TARGET_1512_EMPIRE_SCALE[empId];

    let capitalProv = provs.find((p) => p.isCapital);
    if (!capitalProv) {
      capitalProv = provs[0];
      capitalProv.isCapital = true;
      if (nations[empId]) nations[empId].capitalTerritoryId = capitalProv.id;
    }
    const capitalArmy = scaleTarget
      ? Math.max(4500, Math.round(scaleTarget.targetArmy * 0.16))
      : Math.max(3800, Math.round(capitalProv.garrison || 5000));

    const apportioned1512Gdps = scaleTarget
      ? apportionIntegerTotals(
          provs.map((p) => p.baseGdp),
          scaleTarget.targetGdp,
          provs.map((p) =>
            p.id === capitalProv!.id ? 35 : p.isDenseSubDistrict ? 2 : 5
          )
        )
      : null;

    provs.forEach((p, idx) => {
      if (p.id === capitalProv!.id) {
        const armor = Math.round(capitalArmy * 0.18);
        const airDrone = Math.round(capitalArmy * 0.1);
        const infantry = Math.max(1000, capitalArmy - armor - airDrone);
        p.garrison = infantry + armor + airDrone;
        p.units = { infantry, armor, airDrone };
      } else {
        p.garrison = 0;
        p.units = { infantry: 0, armor: 0, airDrone: 0 };
      }
      if (apportioned1512Gdps) {
        p.baseGdp = apportioned1512Gdps[idx];
      }
    });
  });

  const validProvIds = Object.keys(territories);
  const validSet = new Set(validProvIds);

  validProvIds.forEach((pId) => {
    territories[pId].neighbors = territories[pId].neighbors.filter((nId) =>
      validSet.has(nId)
    );
  });

  const link1512 = (a: string, b: string) => {
    if (!a || !b || a === b || !territories[a] || !territories[b]) return;
    if (!territories[a].neighbors.includes(b)) territories[a].neighbors.push(b);
    if (!territories[b].neighbors.includes(a)) territories[b].neighbors.push(a);
  };

  HISTORICAL_STRAIT_LINKS_1512.forEach(([a, b]) => link1512(a, b));
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => link1512(a, b));
  });

  validProvIds.forEach((pId) => {
    if (territories[pId].neighbors.length < 2) {
      const cA = territories[pId].centroid;
      validProvIds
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
        .forEach((item) => link1512(pId, item.otherId));
    }
  });

  const relations: Record<string, DiplomaticRelation> = {};
  const setRel = (
    aTagOrId: string,
    bTagOrId: string,
    partial: Partial<DiplomaticRelation>
  ) => {
    const a = resolveNationRuntimeId(aTagOrId, '1512');
    const b = resolveNationRuntimeId(bTagOrId, '1512');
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

  STARTING_RELATIONS_1512.forEach(([aTag, bTag, opts]) =>
    setRel(aTag, bTag, opts)
  );

  deconflictNeighborColors(nations, territories, 58);

  return {
    features,
    nations,
    territories,
    relations,
  };
}
