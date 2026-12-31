import type { GameModeId, UnitEraGroup, UnitTemplateCategory } from '../types/game';
import { resolveUnitEraGroup } from './unitEquipmentCatalog';

export interface UnitVisualEntry {
  id: string;
  category: UnitTemplateCategory;
  era: UnitEraGroup;
  label: string;
  fileName: string;
  objectPosition: string;
  fallbackGradient: string;
}

/**
 * Era-spanning oil-painting ("yağlı boya") unit visual registry (pure metadata — no image imports).
 * - Infantry (`Asker`): 15 distinct visuals
 * - Tank (`Tank`): 13 distinct visuals
 * - Naval (`Deniz`): 12 distinct visuals
 * Total: 40 unique oil-painting portraits/illustrations.
 */
export const UNIT_VISUAL_ENTRIES: readonly UnitVisualEntry[] = [
  // =========================================================================
  // INFANTRY (`Asker`) — 15 Visuals (Early -> Industrial -> Interwar -> Modern)
  // =========================================================================
  {
    id: 'inf_early_medieval',
    category: 'infantry',
    era: 'EARLY',
    label: 'Orta Çağ Piyadesi',
    fileName: 'unit_era1_medieval_infantry_1795830738797.jpg',
    objectPosition: '50% 25%',
    fallbackGradient: 'linear-gradient(135deg, #2d2016 0%, #5a3c22 50%, #1c130d 100%)',
  },
  {
    id: 'inf_early_vanguard_1440',
    category: 'infantry',
    era: 'EARLY',
    label: 'Nizami Yaya Birliği (1440)',
    fileName: 'floda_loading_siege_bastion_1795459892243.jpg',
    objectPosition: '50% 35%',
    fallbackGradient: 'linear-gradient(135deg, #322419 0%, #63442a 55%, #1d150e 100%)',
  },
  {
    id: 'inf_early_halberd',
    category: 'infantry',
    era: 'EARLY',
    label: 'Mızraklı Teber Muhafızı',
    fileName: 'units/unit_pikeguard_halberd.jpg',
    objectPosition: '50% 22%',
    fallbackGradient: 'linear-gradient(135deg, #2b2119 0%, #4e3b29 55%, #18120d 100%)',
  },
  {
    id: 'inf_early_archers',
    category: 'infantry',
    era: 'EARLY',
    label: 'Akıncı Okçu Mangası',
    fileName: 'units/unit_skirmisher_archers.jpg',
    objectPosition: '50% 25%',
    fallbackGradient: 'linear-gradient(135deg, #242118 0%, #4c4327 55%, #14120c 100%)',
  },
  {
    id: 'inf_early_musket_1683',
    category: 'infantry',
    era: 'EARLY',
    label: 'Tüfekli Hat Askeri (1683)',
    fileName: 'tech_siege_artillery_1795539777331.jpg',
    objectPosition: '50% 35%',
    fallbackGradient: 'linear-gradient(135deg, #2c1e16 0%, #5b3824 55%, #1a110c 100%)',
  },
  {
    id: 'inf_ind_line_ranks',
    category: 'infantry',
    era: 'INDUSTRIAL',
    label: 'Sıralı Hat Piyadesi',
    fileName: 'tech_infantry_ranks_1795539777334.jpg',
    objectPosition: '50% 35%',
    fallbackGradient: 'linear-gradient(135deg, #261f1a 0%, #4f4134 55%, #16120e 100%)',
  },
  {
    id: 'inf_ind_line_1876',
    category: 'infantry',
    era: 'INDUSTRIAL',
    label: 'Mavzerli Piyade (1876)',
    fileName: 'unit_era3_field_artillery_1795830744154.jpg',
    objectPosition: '50% 32%',
    fallbackGradient: 'linear-gradient(135deg, #23221d 0%, #494738 55%, #13120f 100%)',
  },
  {
    id: 'inf_ind_trench',
    category: 'infantry',
    era: 'INDUSTRIAL',
    label: 'Sanayi Çağı Siper Piyadesi',
    fileName: 'unit_era3_industrial_infantry_1795830743151.jpg',
    objectPosition: '50% 25%',
    fallbackGradient: 'linear-gradient(135deg, #22211b 0%, #454132 55%, #12110d 100%)',
  },
  {
    id: 'inf_int_ww2_1934',
    category: 'infantry',
    era: 'INTERWAR',
    label: 'Dönem Piyadesi (1934)',
    fileName: 'legacy_branch_military_1796002574598.jpg',
    objectPosition: '50% 30%',
    fallbackGradient: 'linear-gradient(135deg, #1f221b 0%, #3d4433 55%, #11130e 100%)',
  },
  {
    id: 'inf_int_sniper',
    category: 'infantry',
    era: 'INTERWAR',
    label: 'Keskin Nişancı Birliği',
    fileName: 'unit_sniper_ww2_oil_1798673268034.jpg',
    objectPosition: '50% 28%',
    fallbackGradient: 'linear-gradient(135deg, #1d211a 0%, #3a4232 55%, #10120e 100%)',
  },
  {
    id: 'inf_int_antitank',
    category: 'infantry',
    era: 'INTERWAR',
    label: 'Tanksavar Piyade Timi',
    fileName: 'units/unit_pikeguard_antitank.jpg',
    objectPosition: '50% 25%',
    fallbackGradient: 'linear-gradient(135deg, #23201b 0%, #4b4032 55%, #13110e 100%)',
  },
  {
    id: 'inf_int_logistics',
    category: 'infantry',
    era: 'INTERWAR',
    label: 'Sıhhiye ve Destek Birliği',
    fileName: 'units/unit_field_medic_logistics.jpg',
    objectPosition: '50% 25%',
    fallbackGradient: 'linear-gradient(135deg, #24211c 0%, #4a4337 55%, #14120f 100%)',
  },
  {
    id: 'inf_mod_commando',
    category: 'infantry',
    era: 'MODERN',
    label: 'Modern Özel Kuvvetler',
    fileName: 'unit_era4_modern_commando_clean_1795830770768.jpg',
    objectPosition: '50% 22%',
    fallbackGradient: 'linear-gradient(135deg, #181e1d 0%, #2d3c39 55%, #0d1110 100%)',
  },
  {
    id: 'inf_mod_rifleman_2026',
    category: 'infantry',
    era: 'MODERN',
    label: 'Modern Taarruz Piyadesi',
    fileName: 'equip_balanced_1798485920970.jpg',
    objectPosition: '50% 30%',
    fallbackGradient: 'linear-gradient(135deg, #1a1f1c 0%, #344038 55%, #0f1210 100%)',
  },
  {
    id: 'inf_mod_spec_gear',
    category: 'infantry',
    era: 'MODERN',
    label: 'İleri Teçhizatlı Piyade',
    fileName: 'equip_infantry_1798485924334.jpg',
    objectPosition: '50% 30%',
    fallbackGradient: 'linear-gradient(135deg, #1c1f1a 0%, #394035 55%, #10120f 100%)',
  },

  // =========================================================================
  // TANK / ARMORED (`Tank`) — 13 Visuals (Cavalry/Early -> WW1 -> WW2 -> Cold War -> Modern)
  // =========================================================================
  {
    id: 'tnk_early_charge',
    category: 'tank',
    era: 'EARLY',
    label: 'Ağır Süvari Hücumu',
    fileName: 'floda_loading_cavalry_charge_1795459893299.jpg',
    objectPosition: '50% 42%',
    fallbackGradient: 'linear-gradient(135deg, #322116 0%, #664229 55%, #1b110b 100%)',
  },
  {
    id: 'tnk_early_akinci',
    category: 'tank',
    era: 'EARLY',
    label: 'Akıncı Hafif Süvari',
    fileName: 'units/unit_light_cavalry_akinci.jpg',
    objectPosition: '50% 32%',
    fallbackGradient: 'linear-gradient(135deg, #2d2117 0%, #5c422a 55%, #18110c 100%)',
  },
  {
    id: 'tnk_early_cuirassier',
    category: 'tank',
    era: 'EARLY',
    label: 'Zırhlı Ağır Süvari',
    fileName: 'units/unit_heavy_cavalry_cuirassier.jpg',
    objectPosition: '50% 30%',
    fallbackGradient: 'linear-gradient(135deg, #28201a 0%, #524132 55%, #15100c 100%)',
  },
  {
    id: 'tnk_early_sipahi',
    category: 'tank',
    era: 'EARLY',
    label: 'Barutlu Sipahi Birliği',
    fileName: 'unit_era2_gunpowder_sipahi_1795830740837.jpg',
    objectPosition: '50% 28%',
    fallbackGradient: 'linear-gradient(135deg, #2f2015 0%, #5d3d26 55%, #19100a 100%)',
  },
  {
    id: 'tnk_ind_ww1_landship',
    category: 'tank',
    era: 'INDUSTRIAL',
    label: 'I. Dünya Savaşı Tankı',
    fileName: 'unit_ww1_tank_oil_1798673267692.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #24211b 0%, #4b4335 55%, #14120e 100%)',
  },
  {
    id: 'tnk_ind_light_recon',
    category: 'tank',
    era: 'INDUSTRIAL',
    label: 'Hafif Zırhlı Keşif',
    fileName: 'units/unit_light_armor_recon.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #22231e 0%, #45473c 55%, #121310 100%)',
  },
  {
    id: 'tnk_int_medium',
    category: 'tank',
    era: 'INTERWAR',
    label: 'Mekanize Orta Tank',
    fileName: 'unit_era3_mechanized_tank_1795830742883.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #1f221d 0%, #3f453a 55%, #10120f 100%)',
  },
  {
    id: 'tnk_int_heavy_breakthrough',
    category: 'tank',
    era: 'INTERWAR',
    label: 'Ağır Yarma Tankı',
    fileName: 'units/unit_heavy_armor_breakthrough.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #22201d 0%, #474139 55%, #12100e 100%)',
  },
  {
    id: 'tnk_int_armor_plate',
    category: 'tank',
    era: 'INTERWAR',
    label: 'Zırhlı Tümen Çekirdeği',
    fileName: 'equip_armor_1798485921260.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #1e201f 0%, #3b403d 55%, #101110 100%)',
  },
  {
    id: 'tnk_mod_coldwar',
    category: 'tank',
    era: 'MODERN',
    label: 'Soğuk Savaş Tankı',
    fileName: 'unit_coldwar_tank_oil_1798673269457.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #1d211d 0%, #3a4439 55%, #0f120f 100%)',
  },
  {
    id: 'tnk_mod_armor_25d',
    category: 'tank',
    era: 'MODERN',
    label: 'Hızlı Taarruz Tankı',
    fileName: 'units/unit_siege_rocket_mlrs.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #1d201c 0%, #3c4237 55%, #0f110e 100%)',
  },
  {
    id: 'tnk_mod_mbt',
    category: 'tank',
    era: 'MODERN',
    label: 'Modern Ana Muharebe Tankı',
    fileName: 'unit_era4_modern_mbt_1795830746627.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #1b1f1c 0%, #364038 55%, #0d100e 100%)',
  },
  {
    id: 'tnk_mod_tank_destroyer',
    category: 'tank',
    era: 'MODERN',
    label: 'Zırh Delici Avcı Tank',
    fileName: 'equip_anti_armor_1798485924486.jpg',
    objectPosition: '50% 46%',
    fallbackGradient: 'linear-gradient(135deg, #211f1b 0%, #453f34 55%, #11100d 100%)',
  },

  // =========================================================================
  // NAVAL (`Deniz`) — 12 Visuals (Galley/Galleon -> Ironclad -> Dreadnought -> Sub -> Carrier)
  // =========================================================================
  {
    id: 'nav_early_fast_galley',
    category: 'naval',
    era: 'EARLY',
    label: 'Hızlı Kadırga',
    fileName: 'ship_era1_fast_1796091543555.jpg',
    objectPosition: '50% 50%',
    fallbackGradient: 'linear-gradient(135deg, #14222c 0%, #274457 55%, #0a1218 100%)',
  },
  {
    id: 'nav_early_heavy_galleon',
    category: 'naval',
    era: 'EARLY',
    label: 'Ağır Kalyon',
    fileName: 'ship_era1_heavy_1796091539756.jpg',
    objectPosition: '50% 46%',
    fallbackGradient: 'linear-gradient(135deg, #192228 0%, #334550 55%, #0c1216 100%)',
  },
  {
    id: 'nav_early_ranged_frigate',
    category: 'naval',
    era: 'EARLY',
    label: 'Topçu Fırkateyni',
    fileName: 'ship_era1_ranged_1796091541203.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #15212a 0%, #2b4252 55%, #0a1116 100%)',
  },
  {
    id: 'nav_early_armada',
    category: 'naval',
    era: 'EARLY',
    label: 'İmparatorluk Armadası',
    fileName: 'floda_loading_naval_armada_1795459893134.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #1b2228 0%, #3a4752 55%, #0d1216 100%)',
  },
  {
    id: 'nav_ind_sail_line',
    category: 'naval',
    era: 'INDUSTRIAL',
    label: 'Hat Donanması',
    fileName: 'tech_naval_armada_1795539777741.jpg',
    objectPosition: '50% 45%',
    fallbackGradient: 'linear-gradient(135deg, #162129 0%, #2d4250 55%, #0b1116 100%)',
  },
  {
    id: 'nav_ind_ironclad',
    category: 'naval',
    era: 'INDUSTRIAL',
    label: 'Zırhlı Çelik Fırkateyn',
    fileName: 'unit_ironclad_oil_1798673269187.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #182026 0%, #32404a 55%, #0b1014 100%)',
  },
  {
    id: 'nav_int_dreadnought',
    category: 'naval',
    era: 'INTERWAR',
    label: 'Dretnot Zırhlısı',
    fileName: 'ship_era3_heavy_1796091544283.jpg',
    objectPosition: '50% 50%',
    fallbackGradient: 'linear-gradient(135deg, #161d24 0%, #2d3b48 55%, #0a0f14 100%)',
  },
  {
    id: 'nav_int_cruiser',
    category: 'naval',
    era: 'INTERWAR',
    label: 'Ağır Kruvazör',
    fileName: 'ship_era3_ranged_1796091545486.jpg',
    objectPosition: '50% 50%',
    fallbackGradient: 'linear-gradient(135deg, #141f26 0%, #2a3e4b 55%, #090f14 100%)',
  },
  {
    id: 'nav_int_sub_destroyer',
    category: 'naval',
    era: 'INTERWAR',
    label: 'Denizaltı ve Muhrip',
    fileName: 'unit_submarine_destroyer_oil_1798673270036.jpg',
    objectPosition: '50% 50%',
    fallbackGradient: 'linear-gradient(135deg, #111c22 0%, #223845 55%, #080f14 100%)',
  },
  {
    id: 'nav_mod_missile_frigate',
    category: 'naval',
    era: 'MODERN',
    label: 'Modern Füze Fırkateyni',
    fileName: 'ship_era4_heavy_1796091545072.jpg',
    objectPosition: '50% 48%',
    fallbackGradient: 'linear-gradient(135deg, #131c24 0%, #263848 55%, #080d12 100%)',
  },
  {
    id: 'nav_mod_carrier',
    category: 'naval',
    era: 'MODERN',
    label: 'Modern Uçak Gemisi',
    fileName: 'unit_modern_carrier_oil_1798673268826.jpg',
    objectPosition: '50% 46%',
    fallbackGradient: 'linear-gradient(135deg, #141e27 0%, #283c4e 55%, #090e14 100%)',
  },
  {
    id: 'nav_mod_naval_air',
    category: 'naval',
    era: 'MODERN',
    label: 'Deniz Hava Görev Grubu',
    fileName: 'focus_emblem_naval_air_1796989254036.jpg',
    objectPosition: '50% 44%',
    fallbackGradient: 'linear-gradient(135deg, #161f29 0%, #2d3e52 55%, #0a1016 100%)',
  },
];

export const UNIT_VISUAL_BY_ID: Record<string, UnitVisualEntry> = Object.fromEntries(
  UNIT_VISUAL_ENTRIES.map((entry) => [entry.id, entry])
);

export function getUnitVisualsByCategory(category: UnitTemplateCategory): UnitVisualEntry[] {
  return UNIT_VISUAL_ENTRIES.filter((entry) => entry.category === category);
}

export function getUnitVisualMeta(visualId?: string | null): UnitVisualEntry | undefined {
  if (!visualId) return undefined;
  return UNIT_VISUAL_BY_ID[visualId];
}

const DEFAULT_VISUAL_BY_CATEGORY_AND_ERA: Record<
  UnitTemplateCategory,
  Record<UnitEraGroup, string>
> = {
  infantry: {
    EARLY: 'inf_early_vanguard_1440',
    INDUSTRIAL: 'inf_ind_line_1876',
    INTERWAR: 'inf_int_ww2_1934',
    MODERN: 'inf_mod_rifleman_2026',
  },
  tank: {
    EARLY: 'tnk_early_cuirassier',
    INDUSTRIAL: 'tnk_ind_light_recon',
    INTERWAR: 'tnk_int_medium',
    MODERN: 'tnk_mod_mbt',
  },
  naval: {
    EARLY: 'nav_early_heavy_galleon',
    INDUSTRIAL: 'nav_ind_ironclad',
    INTERWAR: 'nav_int_dreadnought',
    MODERN: 'nav_mod_missile_frigate',
  },
};

export function getDefaultUnitVisualId(
  category: UnitTemplateCategory,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): string {
  const era = resolveUnitEraGroup(gameMode);
  return DEFAULT_VISUAL_BY_CATEGORY_AND_ERA[category][era];
}

/**
 * Resolves legacy Part 1 `iconKey` values (e.g. `infantry_early`) or custom visual IDs
 * cleanly into a valid oil-painting visual entry ID.
 */
export function resolveUnitVisualId(
  iconKey: string | undefined | null,
  category: UnitTemplateCategory,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): string {
  if (iconKey && UNIT_VISUAL_BY_ID[iconKey]) {
    return iconKey;
  }
  if (iconKey) {
    const legacyMatch = iconKey.toLowerCase();
    if (legacyMatch.endsWith('_early')) {
      return DEFAULT_VISUAL_BY_CATEGORY_AND_ERA[category].EARLY;
    }
    if (legacyMatch.endsWith('_industrial')) {
      return DEFAULT_VISUAL_BY_CATEGORY_AND_ERA[category].INDUSTRIAL;
    }
    if (legacyMatch.endsWith('_interwar')) {
      return DEFAULT_VISUAL_BY_CATEGORY_AND_ERA[category].INTERWAR;
    }
    if (legacyMatch.endsWith('_modern')) {
      return DEFAULT_VISUAL_BY_CATEGORY_AND_ERA[category].MODERN;
    }
  }
  return getDefaultUnitVisualId(category, gameMode);
}
