import {
  ActiveWar,
  DiplomaticRelation,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { computeWarStructureSignature } from './baseLayerWarSignature';
import { isHoi4HybridMapActive } from './hoi4CartographyMode';
import { getActiveMapColorTheme } from './terrainCartographyRenderer';

/**
 * Tracks province ownership changes across immutable `territories` references
 * with zero per-tick string allocations when ownership has not changed.
 */
export class OwnershipRevisionTracker {
  private lastTerritoriesRef: Record<string, Territory> | null = null;
  private ownersById = new Map<string, string>();
  private rev = 0;

  getRevision(territories: Record<string, Territory>): number {
    if (territories === this.lastTerritoriesRef) {
      return this.rev;
    }

    let count = 0;
    let changed = false;
    for (const id in territories) {
      count += 1;
      const ownerId = territories[id].ownerId;
      if (this.ownersById.get(id) !== ownerId) {
        changed = true;
        break;
      }
    }
    if (!changed && count !== this.ownersById.size) {
      changed = true;
    }

    this.lastTerritoriesRef = territories;
    if (changed) {
      this.ownersById.clear();
      for (const id in territories) {
        this.ownersById.set(id, territories[id].ownerId);
      }
      this.rev += 1;
    }
    return this.rev;
  }
}

/**
 * Computes a lightweight visual hash of only the state that actually alters
 * the offscreen polygon `baseCanvas` for the active `mapMode`.
 *
 * This prevents redrawing all 1,300+ province polygons on daily simulation ticks
 * that only change treasury, manpower, garrisons, or unrelated diplomatic scores.
 */
let lastVisualHashInputs: {
  mapMode: MapMode;
  colorTheme: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  /** v1.7.16 — savaş skoru/kayıp tick'leri önbelleği boşuna düşürmesin diye yapısal imza. */
  warSignature: string;
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
  hash: number;
} | null = null;

const HASH_STR_IDS = new Map<string, number>();
let nextHashStrId = 1;
function internHashStr(s: string): number {
  let id = HASH_STR_IDS.get(s);
  if (id === undefined) {
    id = nextHashStrId++;
    HASH_STR_IDS.set(s, id);
  }
  return id;
}

export function computeBaseLayerVisualHash(params: {
  mapMode: MapMode;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
  fogOfWarEnabled: boolean;
  visibleTerritoryIds: Set<string>;
}): number {
  const {
    mapMode,
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
  } = params;

  const colorTheme = `${getActiveMapColorTheme()}${isHoi4HybridMapActive() ? '|HOI4' : ''}`;
  // Savaş dizisinin kimliği her tick değişebilir (skor/kayıp güncellemesi); hızlı yol
  // artık kimlik yerine yalnızca yapısal savaş imzasını karşılaştırır.
  const warSignature = computeWarStructureSignature(wars, mapMode, playerNationId);

  if (
    lastVisualHashInputs &&
    lastVisualHashInputs.mapMode === mapMode &&
    lastVisualHashInputs.colorTheme === colorTheme &&
    lastVisualHashInputs.territories === territories &&
    lastVisualHashInputs.nations === nations &&
    lastVisualHashInputs.relations === relations &&
    lastVisualHashInputs.warSignature === warSignature &&
    lastVisualHashInputs.playerNationId === playerNationId &&
    lastVisualHashInputs.fogOfWarEnabled === fogOfWarEnabled &&
    (!fogOfWarEnabled ||
      lastVisualHashInputs.visibleTerritoryIds === visibleTerritoryIds)
  ) {
    return lastVisualHashInputs.hash;
  }

  // FNV-1a 32-bit rolling hash (zero string allocation on hot path)
  let h = 2166136261;
  const mixInt = (v: number) => {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
  };
  const mixStr = (s: string) => {
    mixInt(internHashStr(s));
  };

  mixStr(mapMode);
  mixStr(colorTheme);
  mixStr(playerNationId);
  mixInt(fogOfWarEnabled ? 1 : 0);

  // Hash nation fill colors & ideology/religion if relevant to active mapMode
  for (const nId in nations) {
    const n = nations[nId];
    mixStr(nId);
    mixStr(n.color);
    if (mapMode === 'IDEOLOGY') {
      mixStr(n.ideology);
    } else if (mapMode === 'DIPLOMATIC') {
      if (n.vassalOf) mixStr(n.vassalOf);
    } else if (mapMode === 'ECONOMIC_EFFICIENCY') {
      mixInt(Math.round(n.stability));
      mixInt(Math.round(n.warExhaustion ?? 0));
      mixInt(n.unlockedTechs?.length ?? 0);
    }
  }

  // Hash per-territory visual properties relevant to the current mapMode
  const isEconomic = mapMode === 'ECONOMIC';
  const isEconomicEfficiency = mapMode === 'ECONOMIC_EFFICIENCY';
  const isPopulationDensity = mapMode === 'POPULATION_DENSITY';
  const isResources = mapMode === 'RESOURCES';
  const isMilitary = mapMode === 'MILITARY';
  const isReligion = mapMode === 'RELIGION';
  const isCulture = mapMode === 'CULTURE';
  const isAssimilation = mapMode === 'ASSIMILATION';
  const isTerrainOrWeather = mapMode === 'TERRAIN' || mapMode === 'WEATHER';

  for (const id in territories) {
    const t = territories[id];
    mixInt(internHashStr(t.ownerId));
    if (t.isOccupied) {
      mixInt(1);
      if (t.occupiedById) {
        mixInt(internHashStr(t.occupiedById));
      }
    } else {
      mixInt(0);
    }
    if (fogOfWarEnabled) {
      mixInt(visibleTerritoryIds.has(id) ? 1 : 0);
    }
    if (isEconomic) {
      mixInt(Math.round(t.baseGdp * 10));
      mixInt(Math.round((t.economyInvested ?? 0) * 10));
      mixInt(Math.round((t.populationGrowthInvested ?? 0) * 10));
      mixInt(Math.round((t.taxEfficiencyInvested ?? 0) * 10));
      mixInt(Math.round(t.population));
    } else if (isEconomicEfficiency) {
      const b = t.buildings;
      const fiscalSum =
        (b.mint ?? 0) +
        (b.centralBankBranch ?? 0) +
        (b.capitalPalace ?? 0) +
        (b.factory ?? 0) +
        (b.industrialComplex ?? 0) +
        (b.tradeHub ?? 0) +
        (b.roadNetwork ?? 0) +
        (b.shipyard ?? 0);
      mixInt(Math.round(t.baseGdp * 10));
      mixInt(Math.round((t.economyInvested ?? 0) * 10));
      mixInt(Math.round((t.taxEfficiencyInvested ?? 0) * 10));
      mixInt(Math.round(t.unrest ?? 0));
      mixInt(Math.round(t.assimilation ?? 100));
      mixInt(fiscalSum);
      mixInt(t.rebelHeld ? 1 : 0);
    } else if (isPopulationDensity) {
      mixInt(Math.round(t.population));
      mixInt(Math.round((t.populationGrowthInvested ?? 0) * 10));
    } else if (isResources) {
      mixInt(internHashStr(t.resource));
    } else if (isMilitary) {
      mixInt(Math.round(t.garrison / 100));
      mixInt(Math.round(t.unrest));
    } else if (isReligion) {
      mixInt(internHashStr(t.religion || ''));
      mixInt(t.missionary ? Math.round(t.missionary.progressDays) : 0);
    } else if (isCulture) {
      mixInt(internHashStr(t.culture || ''));
    } else if (isAssimilation) {
      mixInt(Math.round(t.assimilation ?? 100));
      mixInt(t.isAssimilating ? 1 : 0);
    } else if (isTerrainOrWeather) {
      mixInt(internHashStr(t.terrain || ''));
    }
  }

  // Wars affect border/occupation fills in WARS & DIPLOMATIC modes, and only player-involved wars tint enemies in POLITICAL/other modes.
  if (mapMode === 'WARS' || mapMode === 'DIPLOMATIC') {
    mixInt(wars.length);
    for (let i = 0; i < wars.length; i++) {
      const w = wars[i];
      mixStr(w.id);
      mixInt(w.attackers.length);
      mixInt(w.defenders.length);
      if (mapMode === 'WARS') {
        for (const a of w.attackers) mixStr(a);
        for (const d of w.defenders) mixStr(d);
      }
    }
  } else {
    let playerWarCount = 0;
    for (let i = 0; i < wars.length; i++) {
      const w = wars[i];
      if (
        !w.attackers.includes(playerNationId) &&
        !w.defenders.includes(playerNationId)
      ) {
        continue;
      }
      playerWarCount += 1;
      mixStr(w.id);
      mixInt(w.attackers.length);
      mixInt(w.defenders.length);
    }
    mixInt(playerWarCount);
  }

  // Diplomatic relations only change base fills in DIPLOMATIC mode
  if (mapMode === 'DIPLOMATIC') {
    for (const k in relations) {
      const r = relations[k];
      if (r.nationA !== playerNationId && r.nationB !== playerNationId) continue;
      mixStr(k);
      mixInt(r.isAllied ? 1 : 0);
      mixInt(r.hasNonAggression ? 1 : 0);
      mixInt(r.hasMilitaryAccess ? 1 : 0);
      mixInt(r.hasEmbargo ? 1 : 0);
      mixInt(Math.round(r.score / 10));
    }
  }

  const finalHash = h >>> 0;
  lastVisualHashInputs = {
    mapMode,
    colorTheme,
    territories,
    nations,
    relations,
    wars,
    warSignature,
    playerNationId,
    fogOfWarEnabled,
    visibleTerritoryIds,
    hash: finalHash,
  };
  return finalHash;
}
