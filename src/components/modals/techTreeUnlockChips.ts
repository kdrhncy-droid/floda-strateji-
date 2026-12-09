import { BUILDINGS } from '../../data/world2026Data';
import { getLandUnitStats, LAND_UNIT_CATALOG } from '../../data/landUnitCatalog';
import { CONSTRUCTION_CAPACITY_TECH_BONUSES } from '../../engine/energyAndConstructionEngine';
import { NAVAL_SHIP_CATALOG } from '../../engine/navalFleetEngine';

export interface TechNodeUnlockChip {
  label: string;
  title: string;
  cls: string;
}

const ARMY_TIER_TECHS = new Set([
  'mil_1',
  'mil_2',
  'mil_3',
  'mil_4',
  'mil_7',
  'mil_8',
  'mil_10',
]);

const CHIP_CACHE = new Map<string, TechNodeUnlockChip[]>();

/**
 * Returns up to 2 compact unlock chips for a Tech Tree node card so players
 * immediately see which technologies unlock tangible buildings, elite units,
 * warships, construction capacity, or army generations without opening every card individually.
 */
export function getTechNodeUnlockChips(techId: string): TechNodeUnlockChip[] {
  const cached = CHIP_CACHE.get(techId);
  if (cached) return cached;

  const chips: TechNodeUnlockChip[] = [];

  const unlockedBuildings = BUILDINGS.filter((b) => b.requiredTechId === techId);
  if (unlockedBuildings.length > 0) {
    const names = unlockedBuildings.map((b) => b.name).join(', ');
    chips.push({
      label: unlockedBuildings.length > 1 ? `+${unlockedBuildings.length} Bina` : '+Bina',
      title: `Bina açar: ${names}`,
      cls: 'bg-amber-950/90 border-amber-400/70 text-amber-200',
    });
  }

  const unlockedUnits = LAND_UNIT_CATALOG.filter((u) => u.requiredTechId === techId);
  if (unlockedUnits.length > 0) {
    const names = unlockedUnits.map((u) => getLandUnitStats(u.id, 1, 'STANDARD_2026').shortName).join(', ');
    chips.push({
      label: unlockedUnits.length > 1 ? `+${unlockedUnits.length} Birlik` : '+Birlik',
      title: `Özel birlik açar: ${names}`,
      cls: 'bg-rose-950/90 border-rose-400/70 text-rose-200',
    });
  }

  const unlockedShips = NAVAL_SHIP_CATALOG.filter((s) => s.requiredTechId === techId);
  if (unlockedShips.length > 0 && chips.length < 2) {
    const names = unlockedShips.map((s) => s.shortName).join(', ');
    chips.push({
      label: '+Gemi',
      title: `Donanma sınıfı açar: ${names}`,
      cls: 'bg-sky-950/90 border-sky-400/70 text-sky-200',
    });
  }

  if (ARMY_TIER_TECHS.has(techId) && chips.length < 2) {
    chips.push({
      label: 'Nesil',
      title: 'Yeni ordu nesli / modernizasyon seviyesi açar',
      cls: 'bg-emerald-950/90 border-emerald-400/70 text-emerald-200',
    });
  }

  const siteBonus = CONSTRUCTION_CAPACITY_TECH_BONUSES[techId] ?? 0;
  if (siteBonus > 0 && chips.length < 2) {
    chips.push({
      label: `+${siteBonus} Şantiye`,
      title: `Ulusal eşzamanlı şantiye kapasitesini +${siteBonus} artırır`,
      cls: 'bg-teal-950/90 border-teal-400/70 text-teal-200',
    });
  }

  const result = chips.slice(0, 2);
  CHIP_CACHE.set(techId, result);
  return result;
}
