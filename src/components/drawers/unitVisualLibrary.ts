import {
  UNIT_VISUAL_BY_ID,
  UNIT_VISUAL_ENTRIES,
  getDefaultUnitVisualId,
  getUnitVisualsByCategory,
  resolveUnitVisualId,
  type UnitVisualEntry,
} from '../../data/unitVisualMeta';
import type { GameModeId, UnitTemplateCategory } from '../../types/game';

/**
 * Client-side Vite-bundled asset URLs for all 40 oil-painting unit visuals.
 * Kept separate from `src/data/unitVisualMeta.ts` so pure engine tests stay free of `.jpg` imports.
 * Uses `new URL(..., import.meta.url).href` so assets are resolved on demand and never eagerly decoded.
 */
const UNIT_VISUAL_URLS: Record<string, string> = {
  // Infantry (15)
  inf_early_medieval: new URL('../../assets/images/unit_era1_medieval_infantry_1795830738797.jpg', import.meta.url).href,
  inf_early_vanguard_1440: new URL('../../assets/images/floda_loading_siege_bastion_1795459892243.jpg', import.meta.url).href,
  inf_early_halberd: new URL('../../assets/images/units/unit_pikeguard_halberd.jpg', import.meta.url).href,
  inf_early_archers: new URL('../../assets/images/units/unit_skirmisher_archers.jpg', import.meta.url).href,
  inf_early_musket_1683: new URL('../../assets/images/tech_siege_artillery_1795539777331.jpg', import.meta.url).href,
  inf_ind_line_ranks: new URL('../../assets/images/tech_infantry_ranks_1795539777334.jpg', import.meta.url).href,
  inf_ind_line_1876: new URL('../../assets/images/unit_era3_field_artillery_1795830744154.jpg', import.meta.url).href,
  inf_ind_trench: new URL('../../assets/images/unit_era3_industrial_infantry_1795830743151.jpg', import.meta.url).href,
  inf_int_ww2_1934: new URL('../../assets/images/legacy_branch_military_1796002574598.jpg', import.meta.url).href,
  inf_int_sniper: new URL('../../assets/images/unit_sniper_ww2_oil_1798673268034.jpg', import.meta.url).href,
  inf_int_antitank: new URL('../../assets/images/units/unit_pikeguard_antitank.jpg', import.meta.url).href,
  inf_int_logistics: new URL('../../assets/images/units/unit_field_medic_logistics.jpg', import.meta.url).href,
  inf_mod_commando: new URL('../../assets/images/unit_era4_modern_commando_clean_1795830770768.jpg', import.meta.url).href,
  inf_mod_rifleman_2026: new URL('../../assets/images/equip_balanced_1798485920970.jpg', import.meta.url).href,
  inf_mod_spec_gear: new URL('../../assets/images/equip_infantry_1798485924334.jpg', import.meta.url).href,

  // Tank / Armored (13)
  tnk_early_charge: new URL('../../assets/images/floda_loading_cavalry_charge_1795459893299.jpg', import.meta.url).href,
  tnk_early_akinci: new URL('../../assets/images/units/unit_light_cavalry_akinci.jpg', import.meta.url).href,
  tnk_early_cuirassier: new URL('../../assets/images/units/unit_heavy_cavalry_cuirassier.jpg', import.meta.url).href,
  tnk_early_sipahi: new URL('../../assets/images/unit_era2_gunpowder_sipahi_1795830740837.jpg', import.meta.url).href,
  tnk_ind_ww1_landship: new URL('../../assets/images/unit_ww1_tank_oil_1798673267692.jpg', import.meta.url).href,
  tnk_ind_light_recon: new URL('../../assets/images/units/unit_light_armor_recon.jpg', import.meta.url).href,
  tnk_int_medium: new URL('../../assets/images/unit_era3_mechanized_tank_1795830742883.jpg', import.meta.url).href,
  tnk_int_heavy_breakthrough: new URL('../../assets/images/units/unit_heavy_armor_breakthrough.jpg', import.meta.url).href,
  tnk_int_armor_plate: new URL('../../assets/images/equip_armor_1798485921260.jpg', import.meta.url).href,
  tnk_mod_coldwar: new URL('../../assets/images/unit_coldwar_tank_oil_1798673269457.jpg', import.meta.url).href,
  tnk_mod_armor_25d: new URL('../../assets/images/units/unit_siege_rocket_mlrs.jpg', import.meta.url).href,
  tnk_mod_mbt: new URL('../../assets/images/unit_era4_modern_mbt_1795830746627.jpg', import.meta.url).href,
  tnk_mod_tank_destroyer: new URL('../../assets/images/equip_anti_armor_1798485924486.jpg', import.meta.url).href,

  // Naval (12)
  nav_early_fast_galley: new URL('../../assets/images/ship_era1_fast_1796091543555.jpg', import.meta.url).href,
  nav_early_heavy_galleon: new URL('../../assets/images/ship_era1_heavy_1796091539756.jpg', import.meta.url).href,
  nav_early_ranged_frigate: new URL('../../assets/images/ship_era1_ranged_1796091541203.jpg', import.meta.url).href,
  nav_early_armada: new URL('../../assets/images/floda_loading_naval_armada_1795459893134.jpg', import.meta.url).href,
  nav_ind_sail_line: new URL('../../assets/images/tech_naval_armada_1795539777741.jpg', import.meta.url).href,
  nav_ind_ironclad: new URL('../../assets/images/unit_ironclad_oil_1798673269187.jpg', import.meta.url).href,
  nav_int_dreadnought: new URL('../../assets/images/ship_era3_heavy_1796091544283.jpg', import.meta.url).href,
  nav_int_cruiser: new URL('../../assets/images/ship_era3_ranged_1796091545486.jpg', import.meta.url).href,
  nav_int_sub_destroyer: new URL('../../assets/images/unit_submarine_destroyer_oil_1798673270036.jpg', import.meta.url).href,
  nav_mod_missile_frigate: new URL('../../assets/images/ship_era4_heavy_1796091545072.jpg', import.meta.url).href,
  nav_mod_carrier: new URL('../../assets/images/unit_modern_carrier_oil_1798673268826.jpg', import.meta.url).href,
  nav_mod_naval_air: new URL('../../assets/images/focus_emblem_naval_air_1796989254036.jpg', import.meta.url).href,
};

export interface ResolvedUnitVisualAsset extends UnitVisualEntry {
  src: string;
}

export function getUnitVisualAsset(
  visualId: string | undefined | null,
  category: UnitTemplateCategory,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): ResolvedUnitVisualAsset {
  const resolvedId = resolveUnitVisualId(visualId, category, gameMode);
  const entry =
    UNIT_VISUAL_BY_ID[resolvedId] ??
    UNIT_VISUAL_BY_ID[getDefaultUnitVisualId(category, gameMode)] ??
    UNIT_VISUAL_ENTRIES[0];
  return {
    ...entry,
    src: UNIT_VISUAL_URLS[entry.id] ?? '',
  };
}

export function getUnitVisualAssetsByCategory(
  category: UnitTemplateCategory
): ResolvedUnitVisualAsset[] {
  return getUnitVisualsByCategory(category).map((entry) => ({
    ...entry,
    src: UNIT_VISUAL_URLS[entry.id] ?? '',
  }));
}

export { getDefaultUnitVisualId, getUnitVisualsByCategory, resolveUnitVisualId };
