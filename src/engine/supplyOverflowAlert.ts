import {
  GameModeId,
  Nation,
  SupplyBuildingUpgradeOption,
  SupplyOverflowAlert,
  Territory,
} from '../types/game';
import {
  calculateProvinceSupplyLimit,
  getGameSeason,
} from './seasonSupplyAndAiProfile';
import { getProvinceWeather } from './seasonalWeatherEngine';
import { isTerritoryCoastal } from './worldBuilder';

export function buildSupplyBuildingUpgradeOptions(
  territory: Territory
): SupplyBuildingUpgradeOption[] {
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
  const coastal = isTerritoryCoastal(territory);
  const depotLevel = bld.supplyDepot || 0;

  const options: SupplyBuildingUpgradeOption[] = [
    {
      buildingId: 'supplyDepot',
      name: 'İkmal Deposu',
      currentLevel: depotLevel,
      supplyBonusPerLevel: 14_000,
      ...(territory.isCapital && depotLevel === 0
        ? { capitalBonusNote: 'Başkentte 1. seviyede ek +18.000 lojistik bonusu ve +2 gün erzak toleransı' }
        : { capitalBonusNote: 'Her seviyede ayrıca +2 gün erzak toleransı sağlar' }),
      recommended: true,
    },
    {
      buildingId: 'granary',
      name: 'Tahıl Ambarı',
      currentLevel: bld.granary || 0,
      supplyBonusPerLevel: 9_000,
      recommended: true,
    },
  ];

  if (coastal) {
    options.push({
      buildingId: 'shipyard',
      name: 'Tersane',
      currentLevel: bld.shipyard || 0,
      supplyBonusPerLevel: 4_500,
      recommended: false,
    });
  }

  options.push(
    {
      buildingId: 'barracks',
      name: 'Kışla',
      currentLevel: bld.barracks || 0,
      supplyBonusPerLevel: 3_500,
      recommended: false,
    },
    {
      buildingId: 'fortress',
      name: 'Kale',
      currentLevel: bld.fortress || 0,
      supplyBonusPerLevel: 2_500,
      recommended: false,
    }
  );

  return options;
}

export function buildSupplyOverflowAlert(params: {
  territory: Territory;
  ownerNation: Nation | undefined;
  tick: number;
  gameMode: GameModeId;
}): SupplyOverflowAlert {
  const { territory, ownerNation, tick, gameMode } = params;
  const season = getGameSeason(tick, gameMode);
  const supplyLimit = calculateProvinceSupplyLimit(
    territory,
    ownerNation,
    season,
    tick,
    gameMode
  );
  const weather = getProvinceWeather(territory, tick, gameMode);
  const currentTroops = Math.max(0, Math.round(territory.garrison || 0));
  const excessTroops = Math.max(0, currentTroops - supplyLimit);

  return {
    id: `sup_ovf_${territory.id}_${tick}_${currentTroops}`,
    territoryId: territory.id,
    territoryName: territory.name,
    coords: territory.centroid,
    currentTroops,
    supplyLimit,
    excessTroops,
    weatherLabel: weather.label,
    isCapital: Boolean(territory.isCapital),
    isCoastal: isTerritoryCoastal(territory),
    upgradeOptions: buildSupplyBuildingUpgradeOptions(territory),
    createdAtMs: Date.now(),
  };
}

/**
 * Detects when a player-owned province receives additional troops (e.g. march arrival,
 * recruitment completion, gather/merge, disembark) and ends up strictly above its supply limit.
 * Returns the alert for the province with the largest troop excess, or null if none.
 */
export function detectPlayerSupplyOverflowTransition(params: {
  prevTerritories: Record<string, Territory>;
  nextTerritories: Record<string, Territory>;
  playerNationId: string;
  nations: Record<string, Nation>;
  tick: number;
  gameMode: GameModeId;
}): SupplyOverflowAlert | null {
  const {
    prevTerritories,
    nextTerritories,
    playerNationId,
    nations,
    tick,
    gameMode,
  } = params;
  if (!playerNationId) return null;

  const ownerNation = nations[playerNationId];
  const season = getGameSeason(tick, gameMode);

  let worstTerritory: Territory | null = null;
  let worstExcess = 0;

  for (const nextT of Object.values(nextTerritories)) {
    if (!nextT || nextT.ownerId !== playerNationId) continue;
    const prevT = prevTerritories[nextT.id];
    const prevGarrison = prevT ? prevT.garrison || 0 : 0;
    const nextGarrison = nextT.garrison || 0;

    // Trigger only when new troops actually entered this province (prevents nagging every tick)
    if (nextGarrison <= prevGarrison) continue;

    const supplyLimit = calculateProvinceSupplyLimit(
      nextT,
      ownerNation,
      season,
      tick,
      gameMode
    );
    if (nextGarrison > supplyLimit) {
      const excess = nextGarrison - supplyLimit;
      if (excess > worstExcess) {
        worstExcess = excess;
        worstTerritory = nextT;
      }
    }
  }

  if (!worstTerritory) return null;

  return buildSupplyOverflowAlert({
    territory: worstTerritory,
    ownerNation,
    tick,
    gameMode,
  });
}
