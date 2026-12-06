import type { ActiveWar, NavalFleet, Territory } from '../types/game';
import { computeBlockadesWithIndex } from './navalBlockadeIndex';
import { isTerritoryCoastal } from './worldBuilder';

/**
 * v1.7.17 — Deniz ablukası hesabı için kimlik tabanlı memo.
 *
 * `computeNavalFleetBlockadedTerritoryIds` her çağrıda filo × vilayet döngüsü
 * kuruyor ve her vilayet için `isTerritoryCoastal` (geometri) + `isAtWar` (savaş
 * listesi) sorguluyordu. Bu fonksiyon `calculateNationEconomy` içinden
 * çağrıldığı için **ulus başına** tekrar tekrar çalışıyordu: CPU profili savaş
 * hâlinde toplam örneklerin ~%11'ini burada gösterdi — hâlbuki girdiler
 * (territories / wars / navalFleets) aynı tick içinde hiç değişmiyor.
 *
 * Çözüm: kimlik (referans) eşitliğine dayalı iki katmanlı memo.
 *   1) Kıyı vilayet listesi — territories referansı değişmedikçe yeniden taranmaz.
 *   2) Abluka kümesi — (territories, wars, fleets) üçlüsü aynıysa doğrudan döner.
 * Store dilimleri immutable olduğu için referans değişimi gerçek değişim demek;
 * yanlış pozitif riski yok.
 */

interface CoastalCacheEntry {
  territories: Record<string, Territory>;
  coastal: Territory[];
}

let coastalCache: CoastalCacheEntry | null = null;

/** Kıyı vilayetlerini territories referansına göre bir kez hesaplar. */
export function getCoastalTerritories(territories: Record<string, Territory>): Territory[] {
  if (coastalCache && coastalCache.territories === territories) {
    return coastalCache.coastal;
  }
  const coastal: Territory[] = [];
  for (const id in territories) {
    const t = territories[id];
    if (!t || !t.centroid) continue;
    if (isTerritoryCoastal(t)) coastal.push(t);
  }
  coastalCache = { territories, coastal };
  return coastal;
}

interface BlockadeCacheEntry {
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  fleets: NavalFleet[];
  value: Set<string>;
}

let blockadeCache: BlockadeCacheEntry | null = null;

/**
 * `computeNavalFleetBlockadedTerritoryIds` sonucunu aynı girdi üçlüsü için
 * tekrar hesaplamadan döndürür.
 */
export function getNavalFleetBlockadedTerritoryIds(
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  navalFleets: NavalFleet[] = []
): Set<string> {
  if (!navalFleets || navalFleets.length === 0 || !wars || wars.length === 0) {
    // Erken çıkış: abluka yok. Boş küme paylaşılabilir, kimse mutasyona uğratmıyor.
    return EMPTY_BLOCKADE;
  }
  if (
    blockadeCache &&
    blockadeCache.territories === territories &&
    blockadeCache.wars === wars &&
    blockadeCache.fleets === navalFleets
  ) {
    return blockadeCache.value;
  }
  const value = computeBlockadesWithIndex(territories, wars, navalFleets);
  blockadeCache = { territories, wars, fleets: navalFleets, value };
  return value;
}

const EMPTY_BLOCKADE: Set<string> = new Set();

/** Testler ve sefer değişimi için memo temizliği. */
export function clearNavalBlockadeMemo(): void {
  coastalCache = null;
  blockadeCache = null;
}
