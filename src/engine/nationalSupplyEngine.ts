import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  SeaArmy,
  Territory,
} from '../types/game';
import { computeNavalBlockadedTerritoryIds } from './core/combatAndNavalCalc';
import { canTraverseSupplyThroughTerritory } from './supplyLineEngine';
import { isTerritoryCoastal } from './worldBuilder';
import { computeNationFocusModifiers } from './nationalFocusEngine';

export type NationalSupplyStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';

export interface NationalSupplyBreakdown {
  capitalHqBase: number;
  populationAndCities: number;
  granaries: number;
  supplyDepots: number;
  foodResources: number;
  logisticsInvestmentFlat: number;
  logisticsMultiplierPct: number;
}

export interface CapitalSupplyConnectivityResult {
  nationId: string;
  capitalTerritoryId: string | null;
  capitalFallen: boolean;
  capitalHasSeaAccess: boolean;
  connectedProvinceIds: Set<string>;
  disconnectedOwnedProvinces: Territory[];
  blockadedPortIds: Set<string>;
}

export interface ProvinceSupplyContribution {
  populationAndCity: number;
  granary: number;
  supplyDepot: number;
  foodResource: number;
  rawTotal: number;
}

export interface NationalSupplyCapacityProfile {
  nationId: string;
  capitalTerritoryId: string | null;
  capitalFallen: boolean;
  capitalHasSeaAccess: boolean;
  connectedProvinceIds: Set<string>;
  connectedProvinceCount: number;
  disconnectedProvinceIds: string[];
  disconnectedProvinceCount: number;
  severedPotentialCapacity: number;
  totalCapacity: number;
  activeTroops: number;
  utilizationRatio: number;
  utilizationPct: number;
  overageTroops: number;
  overageRatio: number;
  overagePct: number;
  status: NationalSupplyStatus;
  upkeepSurchargeMult: number;
  upkeepSurchargePct: number;
  overCapacityMoraleCap: number;
  overCapacityCombatMultiplier: number;
  breakdown: NationalSupplyBreakdown;
}

// More accessible recruitment permits larger armies, but over-cap penalties still apply.
export const NATIONAL_SUPPLY_CAPACITY_MULTIPLIER = 1.25;
export const NATIONAL_SUPPLY_CAPITAL_HQ_BASE = 12_000;
export const NATIONAL_SUPPLY_PROVISIONAL_HQ_BASE = 4_000;
export const NATIONAL_SUPPLY_CAPITAL_DEPOT_HUB_BONUS = 5_500;
export const NATIONAL_SUPPLY_DEPOT_PER_LEVEL = 2_000;
export const NATIONAL_SUPPLY_GRANARY_PER_LEVEL = 2_400;
export const NATIONAL_SUPPLY_LOGISTICS_TIER_FLAT = 5_000;
export const NATIONAL_SUPPLY_LOGISTICS_TIER_PCT = 0.05;

export function getFoodResourceSupplyLabel(
  resource: Territory['resource'] | undefined
): string | null {
  if (resource === 'TAHIL') return 'Tahıl';
  if (resource === 'SIGIR') return 'Sığır';
  if (resource === 'BALIK_DENIZ') return 'Balık';
  return null;
}

/**
 * Computes raw (pre-multiplier) food & logistics supply produced by a single province
 * to send to the Capital's national supply pool.
 */
export function computeProvinceSupplyContribution(
  territory: Territory,
  options?: {
    isCapitalRoot?: boolean;
    isBlockaded?: boolean;
  }
): ProvinceSupplyContribution {
  const isCapitalRoot = Boolean(options?.isCapitalRoot);
  const isBlockaded = Boolean(options?.isBlockaded);
  const bld = territory.buildings || {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    shipyard: 0,
    mint: 0,
    granary: 0,
  };

  const pop = Math.max(50, territory.population || 100);
  const normalizedPop = pop > 50_000 ? pop / 1000 : pop;
  const baseCity = territory.isDenseSubDistrict ? 250 : 800;
  const popYield = Math.min(
    2_600,
    Math.round(Math.pow(normalizedPop, 0.55) * 15)
  );
  const populationAndCity = baseCity + popYield;

  const granary = Math.max(0, bld.granary || 0) * NATIONAL_SUPPLY_GRANARY_PER_LEVEL;
  const depotLevels = Math.max(0, bld.supplyDepot || 0);
  const supplyDepot =
    depotLevels * NATIONAL_SUPPLY_DEPOT_PER_LEVEL +
    (isCapitalRoot && depotLevels > 0 ? NATIONAL_SUPPLY_CAPITAL_DEPOT_HUB_BONUS : 0);

  let foodResource = 0;
  if (territory.resource === 'TAHIL') {
    foodResource = territory.isDenseSubDistrict ? 950 : 1_650;
  } else if (territory.resource === 'SIGIR') {
    foodResource = territory.isDenseSubDistrict ? 750 : 1_350;
  } else if (territory.resource === 'BALIK_DENIZ') {
    const baseFish = territory.isDenseSubDistrict ? 650 : 1_150;
    foodResource = Math.round(baseFish * (isBlockaded ? 0.5 : 1.0));
  }

  return {
    populationAndCity,
    granary,
    supplyDepot,
    foodResource,
    rawTotal: populationAndCity + granary + supplyDepot + foodResource,
  };
}

/**
 * Resolves which owned, un-occupied, non-rebel cities are connected to the nation's Capital
 * via an unbroken land corridor or via friendly/unblockaded port-to-port sea lanes linked to
 * a Capital-connected port. Disconnected pockets immediately stop feeding the Capital pool.
 */
export function computeCapitalSupplyConnectivity(params: {
  nationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
  precomputedBlockadedIds?: Set<string>;
  precomputedOwnedProvs?: Territory[];
}): CapitalSupplyConnectivityResult {
  const {
    nationId,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
    precomputedBlockadedIds,
    precomputedOwnedProvs,
  } = params;

  const blockadedPortIds =
    precomputedBlockadedIds ??
    computeNavalBlockadedTerritoryIds(territories, wars, seaArmies);

  const nation = nations[nationId];
  const heldProvs: Territory[] = [];
  if (precomputedOwnedProvs) {
    for (const p of precomputedOwnedProvs) {
      if (p && p.ownerId === nationId) heldProvs.push(p);
    }
  } else {
    for (const t of Object.values(territories)) {
      if (t && t.ownerId === nationId) heldProvs.push(t);
    }
  }

  const eligibleProvs = heldProvs.filter(
    (p) => !p.rebelHeld && (!p.isOccupied || p.occupiedById === nationId)
  );

  if (eligibleProvs.length === 0) {
    return {
      nationId,
      capitalTerritoryId: nation?.capitalTerritoryId ?? null,
      capitalFallen: true,
      capitalHasSeaAccess: false,
      connectedProvinceIds: new Set<string>(),
      disconnectedOwnedProvinces: heldProvs,
      blockadedPortIds,
    };
  }

  // Resolve primary Capital (must be owned, non-occupied, non-rebel)
  let capitalRoot: Territory | null = null;
  if (nation?.capitalTerritoryId) {
    const capT = territories[nation.capitalTerritoryId];
    if (
      capT &&
      capT.ownerId === nationId &&
      !capT.rebelHeld &&
      (!capT.isOccupied || capT.occupiedById === nationId)
    ) {
      capitalRoot = capT;
    }
  }
  if (!capitalRoot) {
    capitalRoot = eligibleProvs.find((p) => p.isCapital) ?? null;
  }

  const capitalFallen = !capitalRoot;
  if (!capitalRoot) {
    capitalRoot = [...eligibleProvs].sort((a, b) => b.garrison - a.garrison)[0] ?? null;
  }

  if (!capitalRoot) {
    return {
      nationId,
      capitalTerritoryId: null,
      capitalFallen: true,
      capitalHasSeaAccess: false,
      connectedProvinceIds: new Set<string>(),
      disconnectedOwnedProvinces: heldProvs,
      blockadedPortIds,
    };
  }

  const canPassCache = new Map<string, boolean>();
  const canPass = (t: Territory): boolean => {
    if (t.rebelHeld && t.ownerId === nationId) return false;
    const key = `${t.ownerId}|${t.isOccupied ? t.occupiedById || '1' : '0'}|${t.rebelHeld ? 'R' : 'N'}`;
    let allowed = canPassCache.get(key);
    if (allowed === undefined) {
      allowed = canTraverseSupplyThroughTerritory({
        nationId,
        territory: t,
        nations,
        relations,
        wars,
      });
      canPassCache.set(key, allowed);
    }
    return allowed;
  };

  // Phase 1a: Fast internal land BFS across the nation's own eligible provinces first
  const visited = new Set<string>([capitalRoot.id]);
  const queue: string[] = [capitalRoot.id];
  const foreignBoundaryQueue: string[] = [];
  let head = 0;
  let capitalHasSeaAccess = false;
  let visitedEligibleOwnCount = 1;

  while (head < queue.length) {
    const curId = queue[head++];
    const cur = territories[curId];
    if (!cur) continue;

    if (
      (cur.isCoastal || isTerritoryCoastal(cur)) &&
      !blockadedPortIds.has(cur.id)
    ) {
      capitalHasSeaAccess = true;
    }

    let hasUnvisitedNeighbor = false;
    for (const nbId of cur.neighbors) {
      if (visited.has(nbId)) continue;
      const nb = territories[nbId];
      if (!nb) continue;
      if (
        nb.ownerId === nationId &&
        !nb.rebelHeld &&
        (!nb.isOccupied || nb.occupiedById === nationId)
      ) {
        visited.add(nbId);
        queue.push(nbId);
        visitedEligibleOwnCount += 1;
      } else {
        hasUnvisitedNeighbor = true;
      }
    }
    if (hasUnvisitedNeighbor) {
      foreignBoundaryQueue.push(curId);
    }
  }

  // Phase 1b & Phase 2: Only expand through allied/corridor territories or sea lanes
  // if the nation actually has owned eligible provinces not reached by contiguous homeland land!
  if (visitedEligibleOwnCount < eligibleProvs.length) {
    for (const boundaryId of foreignBoundaryQueue) {
      const cur = territories[boundaryId];
      if (!cur) continue;
      for (const nbId of cur.neighbors) {
        if (visited.has(nbId)) continue;
        const nb = territories[nbId];
        if (!nb || !canPass(nb)) continue;
        visited.add(nbId);
        queue.push(nbId);
      }
    }

    while (head < queue.length) {
      const curId = queue[head++];
      const cur = territories[curId];
      if (!cur) continue;

      if (
        cur.ownerId === nationId &&
        !cur.rebelHeld &&
        (!cur.isOccupied || cur.occupiedById === nationId) &&
        (cur.isCoastal || isTerritoryCoastal(cur)) &&
        !blockadedPortIds.has(cur.id)
      ) {
        capitalHasSeaAccess = true;
      }

      for (const nbId of cur.neighbors) {
        if (visited.has(nbId)) continue;
        const nb = territories[nbId];
        if (!nb || !canPass(nb)) continue;
        visited.add(nbId);
        queue.push(nbId);
      }
    }

    if (capitalHasSeaAccess) {
      const seaSeedStart = queue.length;
      for (const p of eligibleProvs) {
        if (visited.has(p.id)) continue;
        if ((p.isCoastal || isTerritoryCoastal(p)) && !blockadedPortIds.has(p.id)) {
          visited.add(p.id);
          queue.push(p.id);
        }
      }
      head = seaSeedStart;
      while (head < queue.length) {
        const curId = queue[head++];
        const cur = territories[curId];
        if (!cur) continue;
        for (const nbId of cur.neighbors) {
          if (visited.has(nbId)) continue;
          const nb = territories[nbId];
          if (!nb || !canPass(nb)) continue;
          visited.add(nbId);
          queue.push(nbId);
        }
      }
    }
  }

  const connectedProvinceIds = new Set<string>();
  const disconnectedOwnedProvinces: Territory[] = [];
  for (const p of heldProvs) {
    const isEligible = !p.rebelHeld && (!p.isOccupied || p.occupiedById === nationId);
    if (isEligible && visited.has(p.id)) {
      connectedProvinceIds.add(p.id);
    } else {
      disconnectedOwnedProvinces.push(p);
    }
  }

  return {
    nationId,
    capitalTerritoryId: capitalRoot.id,
    capitalFallen,
    capitalHasSeaAccess,
    connectedProvinceIds,
    disconnectedOwnedProvinces,
    blockadedPortIds,
  };
}

/**
 * Computes active troops for a nation across garrisons (excluding rebel-held militias),
 * stationed detachments inside allied/occupied territory, active marches, and embarked sea armies.
 */
export function computeBattleAndSiegeTroops(
  nationId: string,
  territories: Record<string, Territory>,
  battles: ActiveBattle[] = []
): number {
  let total = 0;
  const activeAttackerTerrIds = new Set<string>();
  for (const btl of battles) {
    if (!btl) continue;
    if (btl.attackerId === nationId && btl.attackerTroops > 0) {
      total += btl.attackerTroops;
      activeAttackerTerrIds.add(btl.territoryId);
    }
    const target = territories[btl.territoryId];
    const hasForeignRelief = Boolean(
      btl.defenderReliefOwnerId &&
        btl.defenderReliefOwnerId !== target?.ownerId &&
        (btl.defenderReliefInitialTroops || 0) > 0
    );
    const reliefShare = hasForeignRelief
      ? Math.min(1, (btl.defenderReliefInitialTroops || 0) / Math.max(1, btl.defenderInitialTroops || btl.defenderTroops))
      : 0;
    const reliefTroops = hasForeignRelief && btl.defenderTroops > 0 ? Math.round(btl.defenderTroops * reliefShare) : 0;
    if (btl.defenderId === nationId && btl.defenderTroops > 0 && (!target || target.ownerId !== nationId || target.rebelHeld)) {
      total += Math.max(0, btl.defenderTroops - (btl.defenderReliefOwnerId !== nationId ? reliefTroops : 0));
    } else if (hasForeignRelief && btl.defenderReliefOwnerId === nationId && reliefTroops > 0) {
      total += reliefTroops;
    }
  }
  for (const t of Object.values(territories)) {
    if (t?.siege && t.siege.attackerId === nationId && t.siege.attackerTroops > 0 && !activeAttackerTerrIds.has(t.id)) {
      total += t.siege.attackerTroops;
    }
  }
  return total;
}

export function computeNationActiveTroops(params: {
  nationId: string;
  territories: Record<string, Territory>;
  movements?: ArmyMovement[];
  seaArmies?: SeaArmy[];
  battles?: ActiveBattle[];
}): number {
  const { nationId, territories, movements = [], seaArmies = [], battles = [] } = params;
  let total = 0;
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (t.ownerId === nationId && !t.rebelHeld) total += t.garrison || 0;
    if (t.stationedArmies?.length) {
      for (const st of t.stationedArmies) {
        if (st && st.ownerId === nationId && st.troops > 0) total += st.troops;
      }
    }
  }
  for (const mv of movements) {
    if (mv && mv.ownerId === nationId && mv.troops > 0) total += mv.troops;
  }
  for (const fleet of seaArmies) {
    if (fleet && fleet.ownerId === nationId && fleet.troops > 0) total += fleet.troops;
  }
  return total + computeBattleAndSiegeTroops(nationId, territories, battles);
}

/**
 * Computes the Capital-Centered National Supply Pool ("Başkent Merkezli Ulusal İkmal Kapasitesi"):
 * - Aggregates population, Granaries, Supply Depots, food resources (Grain/Cattle/Fish),
 *   and national Logistics Investments from all owned cities connected to the Capital.
 * - Severed/occupied cities immediately stop feeding the Capital pool.
 * - Never pauses or alerts when troops are stacked in one province within capacity.
 * - Exceeding capacity applies proportional upkeep surcharge (+%) and gradual combat/morale drag.
 */
export function computeNationalSupplyCapacity(params: {
  nation: Nation;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  seaArmies?: SeaArmy[];
  movements?: ArmyMovement[];
  battles?: ActiveBattle[];
  totalActiveTroops?: number;
  precomputedBlockadedIds?: Set<string>;
  precomputedOwnedProvs?: Territory[];
  gameMode?: GameModeId;
}): NationalSupplyCapacityProfile {
  const {
    nation,
    territories,
    nations,
    relations = {},
    wars = [],
    seaArmies = [],
    movements = [],
    battles = [],
    totalActiveTroops,
    precomputedBlockadedIds,
    precomputedOwnedProvs,
    gameMode = 'STANDARD_2026',
  } = params;

  const connectivity = computeCapitalSupplyConnectivity({
    nationId: nation.id,
    territories,
    nations,
    relations,
    wars,
    seaArmies,
    precomputedBlockadedIds,
    precomputedOwnedProvs,
  });

  const hasAnyConnected = connectivity.connectedProvinceIds.size > 0;
  const capitalHqBase = !hasAnyConnected
    ? 0
    : connectivity.capitalFallen
    ? NATIONAL_SUPPLY_PROVISIONAL_HQ_BASE
    : NATIONAL_SUPPLY_CAPITAL_HQ_BASE;

  let populationAndCities = 0;
  let granaries = 0;
  let supplyDepots = 0;
  let foodResources = 0;

  for (const provId of connectivity.connectedProvinceIds) {
    const prov = territories[provId];
    if (!prov) continue;
    const contrib = computeProvinceSupplyContribution(prov, {
      isCapitalRoot: prov.id === connectivity.capitalTerritoryId && !connectivity.capitalFallen,
      isBlockaded: connectivity.blockadedPortIds.has(prov.id),
    });
    populationAndCities += contrib.populationAndCity;
    granaries += contrib.granary;
    supplyDepots += contrib.supplyDepot;
    foodResources += contrib.foodResource;
  }

  const logisticsTier = Math.max(0, Math.floor(nation.logisticsInvestmentTier ?? 0));
  const logisticsInvestmentFlat = hasAnyConnected
    ? logisticsTier * NATIONAL_SUPPLY_LOGISTICS_TIER_FLAT
    : 0;

  const unlockedTechs = nation.unlockedTechs || [];
  let techMult = 1.0 + logisticsTier * NATIONAL_SUPPLY_LOGISTICS_TIER_PCT;
  if (unlockedTechs.includes('adm_4')) techMult += 0.1;
  if (unlockedTechs.includes('mil_5')) techMult += 0.1;
  if (unlockedTechs.includes('mil_4b')) techMult += 0.12;
  if (unlockedTechs.includes('mil_6b')) techMult += 0.1;
  if (unlockedTechs.includes('eco_4b')) techMult += 0.08;
  if (unlockedTechs.includes('mil_12')) techMult += 0.15;

  techMult *= NATIONAL_SUPPLY_CAPACITY_MULTIPLIER * computeNationFocusModifiers(nation, gameMode).supplyCapMult;

  const rawPool =
    capitalHqBase +
    populationAndCities +
    granaries +
    supplyDepots +
    foodResources +
    logisticsInvestmentFlat;

  const totalCapacity = hasAnyConnected
    ? Math.max(8_000, Math.round((rawPool * techMult) / 500) * 500)
    : 0;

  let disconnectedRaw = 0;
  const disconnectedProvinceIds: string[] = [];
  for (const dp of connectivity.disconnectedOwnedProvinces) {
    disconnectedProvinceIds.push(dp.id);
    const contrib = computeProvinceSupplyContribution(dp, {
      isCapitalRoot: false,
      isBlockaded: connectivity.blockadedPortIds.has(dp.id),
    });
    disconnectedRaw += contrib.rawTotal;
  }
  const severedPotentialCapacity =
    disconnectedRaw > 0 ? Math.round((disconnectedRaw * techMult) / 500) * 500 : 0;

  const activeTroops =
    typeof totalActiveTroops === 'number'
      ? Math.max(0, totalActiveTroops)
      : computeNationActiveTroops({
          nationId: nation.id,
          territories,
          movements,
          seaArmies,
          battles,
        });

  const utilizationRatio =
    totalCapacity > 0 ? activeTroops / totalCapacity : activeTroops > 0 ? 2 : 0;
  const utilizationPct = Math.round(utilizationRatio * 100);

  const overageTroops = Math.max(0, activeTroops - totalCapacity);
  const overageRatio =
    totalCapacity > 0 && overageTroops > 0
      ? overageTroops / totalCapacity
      : overageTroops > 0
      ? 1
      : 0;
  const overagePct = Math.round(overageRatio * 100);

  const status: NationalSupplyStatus =
    overageTroops <= 0
      ? 'HEALTHY'
      : overageRatio <= 0.25
      ? 'WARNING'
      : 'CRITICAL';

  // Proportional gold upkeep surcharge (+% matching overage ratio, capped at +250%)
  const upkeepSurchargeMult =
    overageRatio > 0 ? Number((1 + Math.min(2.5, overageRatio)).toFixed(3)) : 1.0;
  const upkeepSurchargePct = Math.round((upkeepSurchargeMult - 1) * 100);

  // Gradual wartime morale & combat organization reduction when over national supply cap
  const overCapacityMoraleCap =
    overageRatio > 0
      ? Math.max(30, Math.round(100 - Math.min(55, overageRatio * 75)))
      : 100;
  const overCapacityCombatMultiplier =
    overageRatio > 0
      ? Number(Math.max(0.55, 1 - Math.min(0.45, overageRatio * 0.55)).toFixed(3))
      : 1.0;

  return {
    nationId: nation.id,
    capitalTerritoryId: connectivity.capitalTerritoryId,
    capitalFallen: connectivity.capitalFallen,
    capitalHasSeaAccess: connectivity.capitalHasSeaAccess,
    connectedProvinceIds: connectivity.connectedProvinceIds,
    connectedProvinceCount: connectivity.connectedProvinceIds.size,
    disconnectedProvinceIds,
    disconnectedProvinceCount: disconnectedProvinceIds.length,
    severedPotentialCapacity,
    totalCapacity,
    activeTroops,
    utilizationRatio,
    utilizationPct,
    overageTroops,
    overageRatio,
    overagePct,
    status,
    upkeepSurchargeMult,
    upkeepSurchargePct,
    overCapacityMoraleCap,
    overCapacityCombatMultiplier,
    breakdown: {
      capitalHqBase: Math.round(capitalHqBase * techMult),
      populationAndCities: Math.round(populationAndCities * techMult),
      granaries: Math.round(granaries * techMult),
      supplyDepots: Math.round(supplyDepots * techMult),
      foodResources: Math.round(foodResources * techMult),
      logisticsInvestmentFlat: Math.round(logisticsInvestmentFlat * techMult),
      logisticsMultiplierPct: Math.round((techMult - 1) * 100),
    },
  };
}
