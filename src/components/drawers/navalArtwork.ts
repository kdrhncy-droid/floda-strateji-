import shipEra1Heavy from '../../assets/images/ship_era1_heavy_1796091539756.jpg';
import shipEra1Ranged from '../../assets/images/ship_era1_ranged_1796091541203.jpg';
import shipEra1Fast from '../../assets/images/ship_era1_fast_1796091543555.jpg';
import shipEra3Heavy from '../../assets/images/ship_era3_heavy_1796091544283.jpg';
import shipEra3Ranged from '../../assets/images/ship_era3_ranged_1796091545486.jpg';
import shipEra4Heavy from '../../assets/images/ship_era4_heavy_1796091545072.jpg';
import navalArmadaClassic from '../../assets/images/floda_loading_naval_armada_1795459893134.jpg';
import navalArmadaTech from '../../assets/images/tech_naval_armada_1795539777741.jpg';
import navalShipyardArt from '../../assets/images/bld_shipyard_harbor_1795623065246.jpg';
import { NavalEraTier, NavalFleet, NavalShipClass } from '../../types/game';
import { computeFleetStats } from '../../engine/navalFleetEngine';

/**
 * Maps every (eraTier, shipClass) pair (12 warships total) to a rich oil-painted
 * maritime portrait. 6 bespoke ship portraits are already wired here; the remaining
 * 6 slots use existing maritime oil paintings until Step 2 delivers their bespoke paintings.
 */
export const NAVAL_SHIP_ARTWORK_BY_KEY: Record<string, string> = {
  // Era 0 — Klasik / 1440 Yelkenli Donanma
  '0_heavy': shipEra1Heavy,
  '0_ranged': shipEra1Ranged,
  '0_fast': shipEra1Fast,

  // Era 1 — Hat Gemileri & Fırkateynler (1650–1850)
  '1_heavy': navalArmadaClassic,
  '1_ranged': navalArmadaTech,
  '1_fast': shipEra1Fast,

  // Era 2 — Endüstriyel / 1934 Dretnot Çağı
  '2_heavy': shipEra3Heavy,
  '2_ranged': shipEra3Ranged,
  '2_fast': navalShipyardArt,

  // Era 3 — Modern / 2026 Füze & Uçak Gemisi Çağı
  '3_heavy': shipEra4Heavy,
  '3_ranged': shipEra3Ranged,
  '3_fast': shipEra3Heavy,
};

export function getNavalShipArtworkUrl(
  eraTier: NavalEraTier,
  shipClass: NavalShipClass
): string {
  return (
    NAVAL_SHIP_ARTWORK_BY_KEY[`${eraTier}_${shipClass}`] ||
    shipEra1Heavy
  );
}

export function getFleetFlagshipArtworkUrl(fleet: NavalFleet): string {
  const flagshipClass = computeFleetStats(fleet, 1).dominantClass;
  return getNavalShipArtworkUrl(fleet.eraTier, flagshipClass);
}
