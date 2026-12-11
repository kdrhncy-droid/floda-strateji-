import {
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
  UnitComposition,
  UnitType,
} from '../../types/game';
import {
  getArmyGenerationInfo,
  getNationModernizedTier,
  getTechTreeForMode,
} from '../../data/world2026Data';
import {
  ALL_LAND_UNIT_TYPES,
  LAND_UNIT_BY_ID,
  getLandUnitStats,
  isLandUnitUnlocked,
} from '../../data/landUnitCatalog';
import { createSingleUnitComposition } from '../core/unitHelpers';

export type BatchCustomUnitCounts = Partial<Record<UnitType, number>>;

export interface BatchUnitPackage {
  troops: number;
  label: string;
  buildUnits: (mult: number) => UnitComposition;
}

export function getModernizedUnitLabel(
  unitType: UnitType,
  nation: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'>,
  gameMode: GameModeId
): string {
  const modTier = getNationModernizedTier(nation);
  return getLandUnitStats(unitType, modTier, gameMode).shortName;
}

export function buildModernizedBatchUnitPackage(
  mode: UnitType | 'MIXED',
  nation: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'>,
  gameMode: GameModeId
): BatchUnitPackage {
  const modTier = getNationModernizedTier(nation);
  if (mode === 'MIXED') {
    const gen = getArmyGenerationInfo(gameMode, modTier);
    return {
      troops: 2000,
      label: `Karma (${gen.infantryShort} + ${gen.armorShort} + ${gen.airArtilleryShort})`,
      buildUnits: (mult: number) => ({
        infantry: 1200 * mult,
        armor: 500 * mult,
        airDrone: 300 * mult,
      }),
    };
  }
  const stats = getLandUnitStats(mode, modTier, gameMode);
  return {
    troops: 1000,
    label: stats.shortName,
    buildUnits: (mult: number) => createSingleUnitComposition(mode, 1000 * mult),
  };
}

export function refreshQueuedRecruitmentLabelsForTier(
  queue: QueuedArmyRecruitment[] | undefined,
  nation: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'>,
  gameMode: GameModeId
): QueuedArmyRecruitment[] | undefined {
  if (!queue || queue.length === 0) return queue;
  const modTier = getNationModernizedTier(nation);
  const gen = getArmyGenerationInfo(gameMode, modTier);
  return queue.map((job) => {
    const mode = job.unitMode ?? job.unitType;
    if (!mode) return job;
    if (mode === 'MIXED') {
      return {
        ...job,
        label: `Karma (${gen.infantryShort} + ${gen.armorShort} + ${gen.airArtilleryShort})`,
      };
    }
    return {
      ...job,
      label: getLandUnitStats(mode, modTier, gameMode).shortName,
    };
  });
}

export function resolveValidSpawnTerritory(
  spawnTerritoryId: string | undefined,
  territories: Record<string, Territory>,
  playerNationId: string
): Territory | null {
  if (!spawnTerritoryId) return null;
  const terr = territories[spawnTerritoryId];
  if (
    !terr ||
    terr.ownerId !== playerNationId ||
    terr.isOccupied ||
    terr.rebelHeld
  ) {
    return null;
  }
  return terr;
}

export function selectBatchTargetCities(params: {
  scope: 'BORDER' | 'ALL' | 'BARRACKS' | 'SINGLE_MAX';
  ownedCities: Territory[];
  territories: Record<string, Territory>;
  playerNationId: string;
  territoryId?: string;
  capitalTerritoryId: string;
}): Territory[] {
  const { scope, ownedCities, territories, playerNationId, territoryId, capitalTerritoryId } = params;
  const eligibleCities = ownedCities.filter(
    (t) => t && t.ownerId === playerNationId && !t.isOccupied && !t.rebelHeld
  );
  if (scope === 'SINGLE_MAX') {
    const single = resolveValidSpawnTerritory(
      territoryId || capitalTerritoryId,
      territories,
      playerNationId
    );
    return single ? [single] : [...eligibleCities];
  }
  if (scope === 'BORDER') {
    const border = eligibleCities
      .filter((t) =>
        t.neighbors.some((nbId) => {
          const nb = territories[nbId];
          return Boolean(nb && nb.ownerId !== playerNationId);
        })
      )
      .sort((a, b) => (a.garrison || 0) - (b.garrison || 0));
    return border.length > 0
      ? border
      : [...eligibleCities].sort((a, b) => (a.garrison || 0) - (b.garrison || 0));
  }
  if (scope === 'BARRACKS') {
    const barracks = eligibleCities
      .filter(
        (t) =>
          Boolean(t.isCapital) ||
          (t.buildings?.barracks || 0) > 0 ||
          (t.buildings?.armyHearth || 0) > 0
      )
      .sort(
        (a, b) =>
          Number(b.isCapital) - Number(a.isCapital) ||
          (b.buildings?.armyHearth || 0) + (b.buildings?.barracks || 0) -
            ((a.buildings?.armyHearth || 0) + (a.buildings?.barracks || 0))
      );
    return barracks.length > 0
      ? barracks
      : [...eligibleCities].sort((a, b) => Number(b.isCapital) - Number(a.isCapital));
  }
  return [...eligibleCities].sort(
    (a, b) =>
      Number(b.isCapital) - Number(a.isCapital) ||
      (a.garrison || 0) - (b.garrison || 0)
  );
}

export function normalizeCustomUnitCounts(
  raw: BatchCustomUnitCounts | undefined
): Array<{ unitType: UnitType; troops: number }> {
  if (!raw) return [];
  const entries: Array<{ unitType: UnitType; troops: number }> = [];
  for (const unitType of ALL_LAND_UNIT_TYPES) {
    const count = Math.floor(Number(raw[unitType] || 0));
    if (count >= 500) {
      entries.push({ unitType, troops: count });
    }
  }
  return entries;
}

function estimateProvinceQueueLoadDays(t: Territory): number {
  return (t.recruitmentQueue || []).reduce(
    (sum, job) => sum + Math.max(0, job.totalDays - job.progressDays),
    0
  );
}

export interface CustomEmpireMobilizationResult {
  errorToast?: string;
  nextTerritories: Record<string, Territory>;
  remainingGold: number;
  remainingManpower: number;
  totalTroops: number;
  totalGold: number;
  citiesUsed: number;
  maxDays: number;
  summaryLabel: string;
}

/**
 * Distributes a custom multi-unit recruitment plan across all eligible provinces
 * in parallel (picking the least-loaded province for each regiment) and tags each
 * queued job with optional `spawnTerritoryId` so troops rally directly at the chosen city.
 */
export function planCustomEmpireMobilization(params: {
  customUnitCounts: BatchCustomUnitCounts;
  targetCities: Territory[];
  territories: Record<string, Territory>;
  playerNation: Nation;
  gameMode: GameModeId;
  spawnTerritory: Territory | null;
  tick: number;
  calculateGoldCost: (
    unitType: UnitType,
    amount: number,
    nation: Nation
  ) => number;
  calculateDurationDays: (
    amount: number,
    unitType: UnitType,
    territory: Territory,
    nation: Nation
  ) => number;
}): CustomEmpireMobilizationResult {
  const {
    customUnitCounts,
    targetCities,
    territories,
    playerNation,
    gameMode,
    spawnTerritory,
    tick,
    calculateGoldCost,
    calculateDurationDays,
  } = params;

  const normalized = normalizeCustomUnitCounts(customUnitCounts);
  if (normalized.length === 0) {
    return {
      errorToast: 'Toplu basım için en az bir birlik seçin.',
      nextTerritories: territories,
      remainingGold: playerNation.treasury,
      remainingManpower: playerNation.manpower,
      totalTroops: 0,
      totalGold: 0,
      citiesUsed: 0,
      maxDays: 0,
      summaryLabel: '',
    };
  }

  const modTier = getNationModernizedTier(playerNation);
  for (const item of normalized) {
    if (!isLandUnitUnlocked(item.unitType, playerNation)) {
      const unitDef = LAND_UNIT_BY_ID[item.unitType];
      const reqTech = unitDef?.requiredTechId
        ? getTechTreeForMode(gameMode).find((tc) => tc.id === unitDef.requiredTechId)
        : null;
      const stats = getLandUnitStats(item.unitType, modTier, gameMode);
      return {
        errorToast: `${stats.name} basımı için önce "${reqTech?.shortTitle || reqTech?.name || unitDef?.requiredTechId}" teknolojisini araştırmalısınız!`,
        nextTerritories: territories,
        remainingGold: playerNation.treasury,
        remainingManpower: playerNation.manpower,
        totalTroops: 0,
        totalGold: 0,
        citiesUsed: 0,
        maxDays: 0,
        summaryLabel: '',
      };
    }
  }

  // Split requested totals into 1,000-troop (or remainder >= 500) regiment tasks
  const regimentTasks: Array<{ unitType: UnitType; troops: number }> = [];
  for (const item of normalized) {
    let rem = item.troops;
    while (rem >= 1000) {
      regimentTasks.push({ unitType: item.unitType, troops: 1000 });
      rem -= 1000;
    }
    if (rem >= 500) {
      regimentTasks.push({ unitType: item.unitType, troops: rem });
    }
  }

  const nextTerritories: Record<string, Territory> = { ...territories };
  const projectedLoad = new Map<string, number>();
  for (const city of targetCities) {
    projectedLoad.set(city.id, estimateProvinceQueueLoadDays(city));
  }

  const sortedCities = [...targetCities];
  const usedCityIds = new Set<string>();
  const recruitedByUnit = new Map<UnitType, number>();
  let remainingGold = playerNation.treasury;
  let remainingManpower = playerNation.manpower;
  let totalTroops = 0;
  let totalGold = 0;
  let maxDays = 0;

  for (let i = 0; i < regimentTasks.length; i++) {
    const task = regimentTasks[i];
    const goldCost = calculateGoldCost(task.unitType, task.troops, playerNation);
    if (remainingGold < goldCost || remainingManpower < task.troops) {
      continue;
    }

    // Pick the province with the shortest projected training backlog (tie-break by barracks/hearth/capital)
    sortedCities.sort((a, b) => {
      const loadDiff =
        (projectedLoad.get(a.id) ?? 0) - (projectedLoad.get(b.id) ?? 0);
      if (loadDiff !== 0) return loadDiff;
      const facilityB =
        (b.buildings?.armyHearth || 0) + (b.buildings?.barracks || 0);
      const facilityA =
        (a.buildings?.armyHearth || 0) + (a.buildings?.barracks || 0);
      if (facilityB !== facilityA) return facilityB - facilityA;
      return Number(b.isCapital) - Number(a.isCapital);
    });

    const chosenCity = nextTerritories[sortedCities[0].id];
    if (!chosenCity) continue;

    const jobDays = calculateDurationDays(
      task.troops,
      task.unitType,
      chosenCity,
      playerNation
    );
    const unitLabel = getLandUnitStats(task.unitType, modTier, gameMode).shortName;
    const queuedItem: QueuedArmyRecruitment = {
      id: `recq_${Date.now()}_${chosenCity.id}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      unitType: task.unitType,
      unitMode: task.unitType,
      troops: task.troops,
      units: createSingleUnitComposition(task.unitType, task.troops),
      label: unitLabel,
      startedTick: tick,
      progressDays: 0,
      totalDays: jobDays,
      goldCost,
      ...(spawnTerritory && spawnTerritory.id !== chosenCity.id
        ? { spawnTerritoryId: spawnTerritory.id }
        : {}),
    };

    nextTerritories[chosenCity.id] = {
      ...chosenCity,
      recruitmentQueue: [...(chosenCity.recruitmentQueue || []), queuedItem],
    };
    const newCityLoad = (projectedLoad.get(chosenCity.id) ?? 0) + jobDays;
    projectedLoad.set(chosenCity.id, newCityLoad);
    if (newCityLoad > maxDays) maxDays = newCityLoad;

    remainingGold -= goldCost;
    remainingManpower -= task.troops;
    totalTroops += task.troops;
    totalGold += goldCost;
    usedCityIds.add(chosenCity.id);
    recruitedByUnit.set(
      task.unitType,
      (recruitedByUnit.get(task.unitType) || 0) + task.troops
    );
  }

  if (totalTroops <= 0) {
    const first = regimentTasks[0];
    const minGold = first
      ? calculateGoldCost(first.unitType, first.troops, playerNation)
      : 0;
    return {
      errorToast: `Seçili birlikleri basmak için yetersiz kaynak (en az ${minGold.toLocaleString('tr-TR')} Altın ve ${first?.troops.toLocaleString('tr-TR') || '1.000'} İG gerekli).`,
      nextTerritories: territories,
      remainingGold: playerNation.treasury,
      remainingManpower: playerNation.manpower,
      totalTroops: 0,
      totalGold: 0,
      citiesUsed: 0,
      maxDays: 0,
      summaryLabel: '',
    };
  }

  const parts: string[] = [];
  recruitedByUnit.forEach((troops, uType) => {
    const shortName = getLandUnitStats(uType, modTier, gameMode).shortName;
    parts.push(`${shortName} (${(troops / 1000).toFixed(troops % 1000 === 0 ? 0 : 1)}B)`);
  });

  return {
    nextTerritories,
    remainingGold,
    remainingManpower,
    totalTroops,
    totalGold,
    citiesUsed: usedCityIds.size,
    maxDays,
    summaryLabel: parts.join(' + '),
  };
}
