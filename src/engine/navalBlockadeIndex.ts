import type { ActiveWar, NavalFleet, Territory } from '../types/game';
import { computeFleetStats } from './navalFleetEngine';
import { isAtWar } from './core/diplomacyHelpers';
import { isTerritoryCoastal } from './worldBuilder';

/**
 * v1.7.17 — Deniz ablukası hesabının uzamsal indeksli sürümü.
 *
 * Eski `computeNavalFleetBlockadedTerritoryIds` her filo için **tüm** vilayetleri
 * gezip her biri üzerinde `isTerritoryCoastal` + `isAtWar` çağırıyordu. 2026
 * dünyasında 128 filo × 3.153 vilayet = ~400.000 yineleme **çağrı başına**;
 * territories her tick yeni referans aldığı için memo da tutmuyordu. CPU
 * profili: savaş hâlinde toplam örneklerin ~%30'u burada.
 *
 * Bu sürüm:
 *   1) Savaşa dâhil olmayan filoları tamamen atlar (çoğu filo barışta bekler).
 *   2) Kıyı vilayetlerini 4°'lik hücrelere böler (tek geçiş).
 *   3) Her filo için yalnızca yarıçapına düşen hücreleri tarar.
 *
 * Sonuç kümesi referans uygulamayla birebir aynıdır; `navalBlockadeIndex.test.ts`
 * bunu rastgele dünyalarda karşılaştırarak doğrular.
 */

const BUCKET_STEP_DEG = 4;

export interface CoastalIndex {
  buckets: Map<string, Territory[]>;
  coastalCount: number;
}

const bucketKey = (lon: number, lat: number): string =>
  `${Math.floor(lon / BUCKET_STEP_DEG)}:${Math.floor(lat / BUCKET_STEP_DEG)}`;

/** Kıyı vilayetlerini uzamsal hücrelere böler (tek geçiş, O(vilayet)). */
export function buildCoastalIndex(territories: Record<string, Territory>): CoastalIndex {
  const buckets = new Map<string, Territory[]>();
  let coastalCount = 0;
  for (const id in territories) {
    const t = territories[id];
    if (!t || !t.centroid) continue;
    if (!isTerritoryCoastal(t)) continue;
    coastalCount += 1;
    const key = bucketKey(t.centroid[0], t.centroid[1]);
    const list = buckets.get(key);
    if (list) list.push(t);
    else buckets.set(key, [t]);
  }
  return { buckets, coastalCount };
}

/** Bir savaşta yer alan tüm ulus kimlikleri (filosu olmayanlar dâhil). */
function collectWarParticipants(wars: ActiveWar[]): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i];
    if (!w) continue;
    const attackers = w.attackers ?? [];
    const defenders = w.defenders ?? [];
    for (let a = 0; a < attackers.length; a++) ids.add(attackers[a]);
    for (let d = 0; d < defenders.length; d++) ids.add(defenders[d]);
    if (w.attackerId) ids.add(w.attackerId);
    if (w.defenderId) ids.add(w.defenderId);
  }
  return ids;
}

interface CachedCoastalGrid {
  sampleIds: string[];
  sampleCentroids: Array<[number, number] | undefined>;
  sampleCoastal: Array<boolean | undefined>;
  buckets: Map<number, string[]>;
}

let cachedCoastalGrid: CachedCoastalGrid | null = null;

const numericCellKey = (cx: number, cy: number): number =>
  (cx + 180) * 512 + (cy + 90);

function getCachedCoastalGrid(
  territories: Record<string, Territory>
): Map<number, string[]> {
  if (cachedCoastalGrid) {
    const { sampleIds, sampleCentroids, sampleCoastal } = cachedCoastalGrid;
    let matches = sampleIds.length > 0;
    for (let i = 0; i < sampleIds.length; i++) {
      const t = territories[sampleIds[i]];
      if (
        !t ||
        t.centroid !== sampleCentroids[i] ||
        t.isCoastal !== sampleCoastal[i]
      ) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return cachedCoastalGrid.buckets;
    }
  }

  const buckets = new Map<number, string[]>();
  const allIds: string[] = [];
  for (const id in territories) {
    allIds.push(id);
    const t = territories[id];
    if (!t || !t.centroid) continue;
    if (!isTerritoryCoastal(t)) continue;
    const cx = Math.floor(t.centroid[0] / BUCKET_STEP_DEG);
    const cy = Math.floor(t.centroid[1] / BUCKET_STEP_DEG);
    const key = numericCellKey(cx, cy);
    const list = buckets.get(key);
    if (list) list.push(id);
    else buckets.set(key, [id]);
  }

  if (allIds.length > 0) {
    const sampleIds = [
      allIds[0],
      allIds[allIds.length >> 1],
      allIds[allIds.length - 1],
    ];
    cachedCoastalGrid = {
      sampleIds,
      sampleCentroids: sampleIds.map((id) => territories[id]?.centroid),
      sampleCoastal: sampleIds.map((id) => territories[id]?.isCoastal),
      buckets,
    };
  }
  return buckets;
}

/**
 * `computeNavalFleetBlockadedTerritoryIds` ile aynı sonucu, uzamsal indeks ve
 * savaş filtresiyle üretir.
 */
export function computeBlockadesWithIndex(
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  navalFleets: NavalFleet[] = []
): Set<string> {
  const blockaded = new Set<string>();
  if (!navalFleets || navalFleets.length === 0 || !wars || wars.length === 0) {
    return blockaded;
  }

  const warParticipants = collectWarParticipants(wars);
  let coastalBuckets: Map<number, string[]> | null = null;

  for (let f = 0; f < navalFleets.length; f++) {
    const fleet = navalFleets[f];
    if (!fleet || !fleet.coords) continue;
    // Savaşta olmayan filonun abluka üretmesi mümkün değil.
    if (!warParticipants.has(fleet.ownerId)) continue;

    const stats = computeFleetStats(fleet, 1);
    if (stats.totalShips <= 0) continue;
    const radius = stats.blockadeRadiusDeg;
    if (!(radius > 0)) continue;

    if (!coastalBuckets) coastalBuckets = getCachedCoastalGrid(territories);

    const [fleetLon, fleetLat] = fleet.coords;
    const minLonCell = Math.floor((fleetLon - radius) / BUCKET_STEP_DEG);
    const maxLonCell = Math.floor((fleetLon + radius) / BUCKET_STEP_DEG);
    const minLatCell = Math.floor((fleetLat - radius) / BUCKET_STEP_DEG);
    const maxLatCell = Math.floor((fleetLat + radius) / BUCKET_STEP_DEG);
    const radiusSq = radius * radius;

    for (let cx = minLonCell; cx <= maxLonCell; cx++) {
      for (let cy = minLatCell; cy <= maxLatCell; cy++) {
        const items = coastalBuckets.get(numericCellKey(cx, cy));
        if (!items) continue;
        for (let i = 0; i < items.length; i++) {
          const terr = territories[items[i]];
          if (!terr || terr.ownerId === fleet.ownerId || !terr.centroid) continue;
          const dLon = fleetLon - terr.centroid[0];
          const dLat = fleetLat - terr.centroid[1];
          const distSq = dLon * dLon + dLat * dLat;
          if (distSq > radiusSq) continue;
          if (!isAtWar(wars, fleet.ownerId, terr.ownerId)) continue;
          blockaded.add(terr.id);
        }
      }
    }
  }

  return blockaded;
}
