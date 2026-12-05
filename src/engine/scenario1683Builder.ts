import { DiplomaticRelation, IdeologyId, Nation, Territory } from '../types/game';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import { GeoCountryFeature, InitialWorldBundle } from './core/worldTypes';
import { relationKey } from './core/diplomacyHelpers';
import {
  apportionIntegerTotals,
  getHistoricProvinceNames,
} from './polygonSubdivider';
import { deconflictNeighborColors } from './core/nationColorUtils';
import scenario1683Data from '../data/json/scenario1683.json';
import { resolveNationRuntimeId } from '../data/nationTagRegistry';

export interface Empire1683Def {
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

export const EMPIRES_1683_DEFS: Empire1683Def[] =
  scenario1683Data.empires as unknown as Empire1683Def[];

const PROVINCE_OWNER_OVERRIDES_1683: Record<string, string> = Object.fromEntries(
  Object.entries(
    scenario1683Data.provinceOwnerOverridesByTag as Record<string, string>
  ).map(([provId, ownerTagOrId]) => [
    provId,
    resolveNationRuntimeId(ownerTagOrId, '1683'),
  ])
);

const TARGET_1683_EMPIRE_SCALE: Record<
  string,
  { targetArmy: number; targetGdp: number }
> = Object.fromEntries(
  Object.entries(
    scenario1683Data.targetScaleByTag as Record<
      string,
      { targetArmy: number; targetGdp: number }
    >
  ).map(([tagOrId, val]) => [resolveNationRuntimeId(tagOrId, '1683'), val])
);

const HISTORICAL_STRAIT_LINKS_1683 =
  scenario1683Data.historicalStraitLinks as [string, string][];

const STARTING_RELATIONS_1683 =
  scenario1683Data.startingRelationsByTag as [
    string,
    string,
    Partial<DiplomaticRelation>
  ][];

export function transformBundleTo1683Scenario(
  baseBundle: InitialWorldBundle
): InitialWorldBundle {
  const countryToEmpireId: Record<string, string> = {};
  const empireDefMap: Record<string, Empire1683Def> = {};

  EMPIRES_1683_DEFS.forEach((emp) => {
    empireDefMap[emp.id] = emp;
    emp.absorbedCountryIds.forEach((cId) => {
      countryToEmpireId[cId] = emp.id;
    });
  });

  const allRenames1683: Record<string, string> = {};
  EMPIRES_1683_DEFS.forEach((emp) =>
    Object.assign(allRenames1683, emp.provinceRenames)
  );
  const historicNames = getHistoricProvinceNames();
  const nations: Record<string, Nation> = {};
  const territories: Record<string, Territory> = {};
  const features: GeoCountryFeature[] = [];

  const GREAT_BAROQUE_POWERS_IDS = new Set([
    '792', // Ottoman Empire
    '250', // France (Louis XIV)
    '156', // Qing China (Kangxi)
    '040', // Habsburg Austria (Leopold I)
    '826', // England
    '528', // Dutch Republic
    '356', // Mughal India (Aurangzeb)
    '643', // Tsardom of Russia
  ]);

  const REGIONAL_POWERS_1683_IDS = new Set([
    '616', // Polish-Lithuanian Commonwealth
    '724', // Spain
    '276', // Brandenburg-Prussia & HRE
    '752', // Swedish Empire
    '364', // Safavid Persia
    '380', // Venice & Italy
    '620', // Portugal
    '208', // Denmark-Norway
    '392', // Tokugawa Japan
    '904', // Maratha Confederacy
    '804', // Crimean Khanate
  ]);

  EMPIRES_1683_DEFS.forEach((emp) => {
    const baseN = baseBundle.nations[emp.id];
    const isOttoman = emp.id === '792';
    const isGreatPower = GREAT_BAROQUE_POWERS_IDS.has(emp.id);
    const isRegionalPower = REGIONAL_POWERS_1683_IDS.has(emp.id);
    const isMediumRealm = emp.treasury >= 2000;

    const startingTechs1683 = isGreatPower
      ? ['eco_1', 'mil_1', 'adm_1', 'sci_1', 'mil_2']
      : isRegionalPower
      ? ['eco_1', 'mil_1', 'adm_1', 'sci_1']
      : isMediumRealm
      ? ['eco_1', 'mil_1']
      : ['eco_1'];

    const startingCapBonus1683 = isGreatPower
      ? 22
      : isRegionalPower
      ? 14
      : isMediumRealm
      ? 6
      : 0;

    const resolvedCapId =
      emp.capitalTerritoryId && baseBundle.territories[emp.capitalTerritoryId]
        ? emp.capitalTerritoryId
        : emp.id;

    const startingCmd = isOttoman
      ? 'cmd_1683_kara_mustafa'
      : emp.id === '040'
      ? 'cmd_1683_karl_lorraine'
      : emp.id === '616'
      ? 'cmd_1683_sobieski_marshal'
      : emp.id === '250'
      ? 'cmd_1683_vauban'
      : null;

    nations[emp.id] = {
      ...(baseN || {
        id: emp.id,
        capitalTerritoryId: resolvedCapId,
        stability: 80,
        inflation: 2.6,
        researchPoints: 45,
        taxRate: 26,
        budget: { military: 36, economy: 29, research: 15, welfare: 20 },
        aggressiveExpansion: 0,
        unlockedTechs: startingTechs1683,
        modernizedArmyTier: isGreatPower ? 2 : isRegionalPower ? 1 : 0,
        enactedReforms: [],
        recruitedGeneralIds: [],
        activeGeneralId: null,
        clanInfluence: 130,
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
      treasury: Math.round(emp.treasury * 0.4),
      manpower: Math.round(emp.manpower * 0.5),
      researchPoints: isGreatPower ? 28 : isRegionalPower ? 20 : 14,
      legacyPoints: isOttoman ? 52 : isGreatPower ? 46 : isRegionalPower ? 34 : 22,
      civilizationLegacies: isOttoman
        ? { EFFICIENT_TAXATION: 2, ARMY_TRADITION: 2 }
        : isGreatPower
        ? { EFFICIENT_INFRASTRUCTURE: 1, INNOVATION_HUBS: 1, ARMY_TRADITION: 1 }
        : {},
      researchProgressByTech: {},
      techAdvantagePoints: 0,
      techAdvantages: {},
      startingResearchCapBonus: startingCapBonus1683,
      unlockedTechs: startingTechs1683,
      modernizedArmyTier: isGreatPower ? 2 : isRegionalPower ? 1 : 0,
      recruitedGeneralIds: startingCmd ? [startingCmd] : [],
      activeGeneralId: startingCmd,
      clanInfluence: 125,
      bannerCalledLordIds: [],
      isEliminated: false,
    };
  });

  const empireAnchorCoords: { id: string; lon: number; lat: number }[] =
    EMPIRES_1683_DEFS.map((emp) => {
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
  Object.keys(PROVINCE_OWNER_OVERRIDES_1683).forEach((pid) => {
    partitionedCountries.add(pid.split('_')[0]);
  });
  const isolatedEnclaveIds1683 = new Set(['300_RHO', '804_SVP', '356_MAA', '710_CPT']);
  Object.values(baseBundle.territories).forEach((t) => {
    if (t.isDenseSubDistrict || isolatedEnclaveIds1683.has(t.id)) return;
    const cid = t.id.split('_')[0];
    if (!legacySiblingsByCountry[cid]) legacySiblingsByCountry[cid] = [];
    legacySiblingsByCountry[cid].push(t);
  });

  baseBundle.features.forEach((feat) => {
    const baseCountryId = feat.id.split('_')[0];
    const baseT = baseBundle.territories[feat.id];
    if (!baseT) return;

    let targetEmpireId = PROVINCE_OWNER_OVERRIDES_1683[feat.id];
    if (
      !targetEmpireId &&
      baseT.isDenseSubDistrict &&
      partitionedCountries.has(baseCountryId)
    ) {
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
          PROVINCE_OWNER_OVERRIDES_1683[nearestSibling.id] ??
          countryToEmpireId[baseCountryId];
      }
    }
    if (!targetEmpireId) {
      targetEmpireId = countryToEmpireId[baseCountryId];
    }
    if (!targetEmpireId || !empireDefMap[targetEmpireId]) {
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
    const renames = { ...allRenames1683, ...(empDef?.provinceRenames || {}) };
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
    const scaleTarget = TARGET_1683_EMPIRE_SCALE[empId];

    let capitalProv = provs.find((p) => p.isCapital);
    if (!capitalProv) {
      capitalProv = provs[0];
      capitalProv.isCapital = true;
      if (nations[empId]) nations[empId].capitalTerritoryId = capitalProv.id;
    }
    const capitalArmy = scaleTarget
      ? Math.max(4800, Math.round(scaleTarget.targetArmy * 0.16))
      : Math.max(4000, Math.round(capitalProv.garrison || 5200));

    const apportioned1683Gdps = scaleTarget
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
        const armor = Math.round(capitalArmy * 0.19);
        const airDrone = Math.round(capitalArmy * 0.12);
        const infantry = Math.max(1000, capitalArmy - armor - airDrone);
        p.garrison = infantry + armor + airDrone;
        p.units = { infantry, armor, airDrone };
      } else {
        p.garrison = 0;
        p.units = { infantry: 0, armor: 0, airDrone: 0 };
      }
      if (apportioned1683Gdps) {
        p.baseGdp = apportioned1683Gdps[idx];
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

  const link1683 = (a: string, b: string) => {
    if (!a || !b || a === b || !territories[a] || !territories[b]) return;
    if (!territories[a].neighbors.includes(b)) territories[a].neighbors.push(b);
    if (!territories[b].neighbors.includes(a)) territories[b].neighbors.push(a);
  };

  HISTORICAL_STRAIT_LINKS_1683.forEach(([a, b]) => link1683(a, b));
  STRATEGIC_STRAITS.forEach((st) => {
    st.crossingEdges.forEach(([a, b]) => link1683(a, b));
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
        .forEach((item) => link1683(pId, item.otherId));
    }
  });

  const relations: Record<string, DiplomaticRelation> = {};
  const setRel = (
    aTagOrId: string,
    bTagOrId: string,
    partial: Partial<DiplomaticRelation>
  ) => {
    const a = resolveNationRuntimeId(aTagOrId, '1683');
    const b = resolveNationRuntimeId(bTagOrId, '1683');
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

  STARTING_RELATIONS_1683.forEach(([aTag, bTag, opts]) =>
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
