import type {
  GameModeId,
  Nation,
  UnitEquipmentModuleDef,
  UnitEquipmentSlotKey,
  UnitEraGroup,
  UnitTemplateCategory,
} from '../types/game';

export const UNIT_CATEGORY_META: Record<
  UnitTemplateCategory,
  {
    id: UnitTemplateCategory;
    name: string;
    shortName: string;
    description: string;
    slots: UnitEquipmentSlotKey[];
    slotLabels: Record<string, string>;
    requiredResources: Array<'gold' | 'manpower' | 'weapons' | 'oil' | 'tankParts' | 'navalParts'>;
  }
> = {
  infantry: {
    id: 'infantry',
    name: 'Asker (Piyade)',
    shortName: 'Asker',
    description: 'Ana cephe piyadesi; Altın, İnsan Gücü ve Silah Teçhizatı gerektirir.',
    slots: ['primaryWeapon', 'supportGear', 'protection'],
    slotLabels: {
      primaryWeapon: 'Ana Silah',
      supportGear: 'Destek Teçhizatı',
      protection: 'Zırh & Koruma',
    },
    requiredResources: ['gold', 'manpower', 'weapons'],
  },
  tank: {
    id: 'tank',
    name: 'Tank (Zırhlı)',
    shortName: 'Tank',
    description: 'Yüksek zırh ve yarma gücü; İnsan Gücü, Petrol, Tank Parçası ve Altın gerektirir.',
    slots: ['chassis', 'mainCannon', 'engineOptics'],
    slotLabels: {
      chassis: 'Şasi & Zırh',
      mainCannon: 'Ana Top',
      engineOptics: 'Motor & Optik',
    },
    requiredResources: ['manpower', 'oil', 'tankParts', 'gold'],
  },
  naval: {
    id: 'naval',
    name: 'Deniz (Donanma)',
    shortName: 'Deniz',
    description: 'Açık deniz ve abluka kuvveti; İnsan Gücü, Petrol, Deniz Parçası ve Altın gerektirir.',
    slots: ['hull', 'armament', 'propulsion'],
    slotLabels: {
      hull: 'Gövde & Zırh',
      armament: 'Silahlandırma',
      propulsion: 'Tahrik & Motor',
    },
    requiredResources: ['manpower', 'oil', 'navalParts', 'gold'],
  },
};

export const UNIT_RESOURCE_LABELS: Record<
  'gold' | 'manpower' | 'weapons' | 'oil' | 'tankParts' | 'navalParts',
  string
> = {
  gold: 'Altın',
  manpower: 'İnsan Gücü',
  weapons: 'Silah Teçhizatı',
  oil: 'Petrol',
  tankParts: 'Tank Parçası',
  navalParts: 'Deniz Parçası',
};

export function resolveUnitEraGroup(gameMode?: GameModeId | string): UnitEraGroup {
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return 'EARLY';
  }
  if (
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'GREAT_WAR_1914'
  ) {
    return 'INDUSTRIAL';
  }
  if (gameMode === 'WW2_1934' || gameMode === 'WW2_1939') {
    return 'INTERWAR';
  }
  return 'MODERN';
}

export const UNIT_EQUIPMENT_MODULES: ReadonlyArray<UnitEquipmentModuleDef> = [
  // ================= INFANTRY: PRIMARY WEAPON =================
  {
    id: 'inf_wpn_pike_bow',
    category: 'infantry',
    slot: 'primaryWeapon',
    tier: 0,
    name: 'Mızrak & Yay / Erken Tüfek',
    shortName: 'Temel Silah',
    eraNames: {
      EARLY: { name: 'Mızrak, Yay & Arkebüz', shortName: 'Mızrak/Yay' },
      INDUSTRIAL: { name: 'Tek Atışlı Tüfek & Süngü', shortName: 'Tekli Tüfek' },
      INTERWAR: { name: 'Eski Nesil Piyade Tüfeği', shortName: 'Eski Tüfek' },
      MODERN: { name: 'Standart Milis Tüfeği', shortName: 'Milis Tüfeği' },
    },
    description: 'Düşük maliyetli, temel hat tutma silahı.',
    minEraGroup: 'EARLY',
    statMods: { attack: 2, defense: 3 },
    costMods: { gold: 0, weapons: 0, buildDays: 0 },
  },
  {
    id: 'inf_wpn_bolt_action',
    category: 'infantry',
    slot: 'primaryWeapon',
    tier: 1,
    name: 'Mekanizmalı Tüfek (Bolt-Action)',
    shortName: 'Mekanizmalı',
    eraNames: {
      EARLY: { name: 'Fitilli & Çakmaklı Tüfek', shortName: 'Çakmaklı' },
      INDUSTRIAL: { name: 'Mavzer Mekanizmalı Tüfek', shortName: 'Mavzer' },
      INTERWAR: { name: 'Mekanizmalı Tüfek (Bolt-Action)', shortName: 'Bolt-Action' },
      MODERN: { name: 'Yarı Otomatik Piyade Tüfeği', shortName: 'Yarı Oto.' },
    },
    description: 'Yivli namlusuyla isabetli ve güvenilir piyade ana silahı.',
    requiredTechId: 'mil_1',
    minEraGroup: 'INDUSTRIAL',
    statMods: { attack: 6, defense: 5, piercing: 1 },
    costMods: { gold: 12, weapons: 2, buildDays: 0, dailyUpkeepGold: 0.1 },
  },
  {
    id: 'inf_wpn_sniper',
    category: 'infantry',
    slot: 'primaryWeapon',
    tier: 2,
    name: 'Keskin Nişancı Tüfeği',
    shortName: 'Keskin Nişancı',
    eraNames: {
      EARLY: { name: 'Şeşhaneli Nişancı Tüfeği', shortName: 'Şeşhane' },
      INDUSTRIAL: { name: 'Dürbünlü Keskin Nişancı Tüfeği', shortName: 'Nişancı' },
      INTERWAR: { name: 'Keskin Nişancı Tüfeği', shortName: 'Keskin Nişancı' },
      MODERN: { name: 'Taktik Keskin Nişancı Tüfeği', shortName: 'Keskin Nişancı' },
    },
    description: 'Uzun menzilli nokta atışlarıyla düşman subay ve mevzilerini etkisizleştirir.',
    requiredTechId: 'mil_2',
    minEraGroup: 'INTERWAR',
    statMods: { attack: 11, defense: 6, piercing: 2, speed: 0.2 },
    costMods: { gold: 24, weapons: 4, buildDays: 1, dailyUpkeepGold: 0.2 },
  },
  {
    id: 'inf_wpn_advanced_sniper',
    category: 'infantry',
    slot: 'primaryWeapon',
    tier: 3,
    name: 'Gelişmiş Keskin Nişancı Sistemi',
    shortName: 'Gelişmiş Nişancı',
    description: 'Yüksek kalibre dürbünlü sistem; zırhsız hedeflerde yıkıcı isabet ve yüksek savunma baskısı.',
    requiredTechId: 'mil_4',
    minEraGroup: 'MODERN',
    statMods: { attack: 16, defense: 9, piercing: 4, speed: 0.3 },
    costMods: { gold: 38, weapons: 6, buildDays: 1, dailyUpkeepGold: 0.35 },
  },
  {
    id: 'inf_wpn_modern_rifle',
    category: 'infantry',
    slot: 'primaryWeapon',
    tier: 4,
    name: 'Modern Taarruz Tüfeği & Akıllı Optik',
    shortName: 'Modern Tüfek',
    description: 'Gece görüşlü, yüksek ateş hızlı modern piyade silah sistemi.',
    requiredTechId: 'mil_7',
    minEraGroup: 'MODERN',
    statMods: { attack: 22, defense: 13, piercing: 6, speed: 0.5 },
    costMods: { gold: 52, weapons: 8, buildDays: 1, dailyUpkeepGold: 0.45 },
  },

  // ================= INFANTRY: SUPPORT GEAR =================
  {
    id: 'inf_sup_none',
    category: 'infantry',
    slot: 'supportGear',
    tier: 0,
    name: 'Temel İstihkâm Donatımı',
    shortName: 'Temel',
    description: 'Ek ağırlık ve maliyet yaratmayan standart bölük teçhizatı.',
    minEraGroup: 'EARLY',
    statMods: { attack: 0, defense: 1 },
    costMods: { gold: 0, weapons: 0 },
  },
  {
    id: 'inf_sup_mortar',
    category: 'infantry',
    slot: 'supportGear',
    tier: 1,
    name: 'Havan & Ağır Makineli Destek',
    shortName: 'Havan Destek',
    eraNames: {
      EARLY: { name: 'Humbaracı & El Bombacısı', shortName: 'Humbaracı' },
      INDUSTRIAL: { name: 'Sahra Havanı & Makineli', shortName: 'Havan/Makineli' },
      INTERWAR: { name: 'Havan & Ağır Makineli Destek', shortName: 'Havan Destek' },
      MODERN: { name: 'Havan & Otomatik Bombaatar', shortName: 'Havan/Bombaatar' },
    },
    description: 'Yakın ateş desteği ve tahkimat baskısı sağlar.',
    requiredTechId: 'mil_1',
    statMods: { attack: 4, defense: 4, siegeBonusPct: 10 },
    costMods: { gold: 14, weapons: 3, buildDays: 0, dailyUpkeepGold: 0.15 },
  },
  {
    id: 'inf_sup_anti_tank',
    category: 'infantry',
    slot: 'supportGear',
    tier: 2,
    name: 'Tanksavar Destek Timi',
    shortName: 'Tanksavar',
    eraNames: {
      EARLY: { name: 'Zırh Delici Kargı & Lağımcı', shortName: 'Zırh Delici' },
      INDUSTRIAL: { name: 'İstihkâm & Zırhsavar Taburu', shortName: 'Zırhsavar' },
      INTERWAR: { name: 'Tanksavar Tüfeği & Roket Timi', shortName: 'Tanksavar' },
      MODERN: { name: 'Güdümlü Tanksavar Füze Timi', shortName: 'ATGM Timi' },
    },
    description: 'Düşman tank ve ağır zırhlılarına karşı yüksek delme gücü kazandırır.',
    requiredTechId: 'mil_3',
    statMods: { attack: 5, defense: 7, piercing: 8, siegeBonusPct: 12 },
    costMods: { gold: 24, weapons: 4, buildDays: 1, dailyUpkeepGold: 0.2 },
  },
  {
    id: 'inf_sup_recon_drone',
    category: 'infantry',
    slot: 'supportGear',
    tier: 3,
    name: 'Keşif, Telsiz & Taktik İHA',
    shortName: 'Keşif İHA',
    description: 'Gerçek zamanlı keşif ve isabetli ateş koordinasyonuyla piyadeyi güçlendirir.',
    requiredTechId: 'mil_8',
    statMods: { attack: 9, defense: 7, piercing: 6, speed: 0.6, siegeBonusPct: 18 },
    costMods: { gold: 36, weapons: 5, buildDays: 1, dailyUpkeepGold: 0.35 },
  },

  // ================= INFANTRY: PROTECTION =================
  {
    id: 'inf_pro_standard',
    category: 'infantry',
    slot: 'protection',
    tier: 0,
    name: 'Standart Üniforma',
    shortName: 'Standart',
    description: 'Hafif ve hareketli temel asker donanımı.',
    minEraGroup: 'EARLY',
    statMods: { defense: 1, speed: 0.1 },
    costMods: { gold: 0, weapons: 0 },
  },
  {
    id: 'inf_pro_steel_helm',
    category: 'infantry',
    slot: 'protection',
    tier: 1,
    name: 'Çelik Miğfer & Siper Teçhizatı',
    shortName: 'Çelik Miğfer',
    eraNames: {
      EARLY: { name: 'Tolga Miğfer & Örme Zırh', shortName: 'Tolga Zırh' },
      INDUSTRIAL: { name: 'Çelik Miğfer & İstihkâm Küreği', shortName: 'Çelik Miğfer' },
      INTERWAR: { name: 'Çelik Miğfer & Siper Teçhizatı', shortName: 'Çelik Miğfer' },
      MODERN: { name: 'Kevlar Kask & Koruyucu Teçhizat', shortName: 'Kevlar Kask' },
    },
    description: 'Topçu ve şarapnel kayıplarını azaltır, savunma hattını sağlamlaştırır.',
    requiredTechId: 'mil_1',
    statMods: { defense: 4, armor: 2 },
    costMods: { gold: 10, weapons: 2, dailyUpkeepGold: 0.08 },
  },
  {
    id: 'inf_pro_tactical_vest',
    category: 'infantry',
    slot: 'protection',
    tier: 2,
    name: 'Balistik Yelek & Kalkan',
    shortName: 'Balistik Yelek',
    description: 'Piyade birliklerinin hayatta kalma ve savunma dayanıklılığını yükseltir.',
    requiredTechId: 'mil_4',
    statMods: { defense: 8, armor: 4, speed: -0.1 },
    costMods: { gold: 22, weapons: 3, dailyUpkeepGold: 0.18 },
  },
  {
    id: 'inf_pro_composite',
    category: 'infantry',
    slot: 'protection',
    tier: 3,
    name: 'Kompozit Modern Zırh Takımı',
    shortName: 'Kompozit Zırh',
    description: 'Hafif kompozit plakalarla hız kaybetmeden üstün koruma sağlar.',
    requiredTechId: 'mil_9',
    statMods: { defense: 13, armor: 7, speed: 0.1 },
    costMods: { gold: 34, weapons: 5, dailyUpkeepGold: 0.28 },
  },

  // ================= TANK: CHASSIS =================
  {
    id: 'tnk_chs_light',
    category: 'tank',
    slot: 'chassis',
    tier: 0,
    name: 'Hafif Zırhlı Şasi',
    shortName: 'Hafif Şasi',
    eraNames: {
      EARLY: { name: 'Hafif Akıncı & Süvari Gövdesi', shortName: 'Hafif Gövde' },
      INDUSTRIAL: { name: 'Hafif Zırhlı Araba Şasisi', shortName: 'Hafif Şasi' },
      INTERWAR: { name: 'Hafif Tank Şasisi', shortName: 'Hafif Şasi' },
      MODERN: { name: 'Hafif Zırhlı Keşif Şasisi', shortName: 'Hafif Şasi' },
    },
    description: 'Çok hızlı ve düşük petrol tüketimli; keşif, kuşatma önleme ve ani kanat baskınları için ideal.',
    minEraGroup: 'EARLY',
    statMods: { attack: 4, defense: 3, speed: 3.2, armor: 7 },
    costMods: { gold: 15, oil: 2, tankParts: 4, buildDays: 0 },
  },
  {
    id: 'tnk_chs_medium',
    category: 'tank',
    slot: 'chassis',
    tier: 1,
    name: 'Orta Zırhlı Şasi',
    shortName: 'Orta Şasi',
    eraNames: {
      EARLY: { name: 'Zırhlı Sipahi Gövdesi', shortName: 'Orta Gövde' },
      INDUSTRIAL: { name: 'Eğimli Çelik Zırhlı Şasi', shortName: 'Orta Şasi' },
      INTERWAR: { name: 'Orta Tank Şasisi', shortName: 'Orta Şasi' },
      MODERN: { name: 'Modüler Zırhlı Muharebe Şasisi', shortName: 'Orta Şasi' },
    },
    description: 'Hız, ateş gücü ve zırh arasında dengeli ana muharebe şasisi.',
    requiredTechId: 'mil_1',
    minEraGroup: 'INDUSTRIAL',
    statMods: { attack: 9, defense: 9, speed: 1.5, armor: 16 },
    costMods: { gold: 45, oil: 6, tankParts: 10, buildDays: 1, dailyUpkeepGold: 0.35 },
  },
  {
    id: 'tnk_chs_heavy',
    category: 'tank',
    slot: 'chassis',
    tier: 2,
    name: 'Ağır Yarma Şasisi',
    shortName: 'Ağır Şasi',
    eraNames: {
      EARLY: { name: 'Ağır Kapıkulu Zırh Gövdesi', shortName: 'Ağır Gövde' },
      INDUSTRIAL: { name: 'Ağır Çelik Kuşatma Şasisi', shortName: 'Ağır Şasi' },
      INTERWAR: { name: 'Ağır Tank Şasisi', shortName: 'Ağır Şasi' },
      MODERN: { name: 'Ağır Ana Muharebe Şasisi', shortName: 'Ağır Şasi' },
    },
    description: 'Çok yüksek zırh ve cephe yarma gücü sunar; ancak ağırdır ve yüksek petrol ile tank parçası tüketir.',
    requiredTechId: 'mil_2',
    minEraGroup: 'INTERWAR',
    statMods: { attack: 16, defense: 20, speed: -0.6, armor: 34, siegeBonusPct: 18 },
    costMods: { gold: 90, oil: 11, tankParts: 18, buildDays: 2, dailyUpkeepGold: 0.7 },
  },
  {
    id: 'tnk_chs_reactive',
    category: 'tank',
    slot: 'chassis',
    tier: 3,
    name: 'Reaktif Zırhlı Modern Şasi',
    shortName: 'Reaktif Şasi',
    description: 'Patlayıcı reaktif plakalar tanksavar roketlerini yüksek oranda sönümler.',
    requiredTechId: 'mil_8',
    minEraGroup: 'MODERN',
    statMods: { attack: 18, defense: 22, speed: 1.1, armor: 38, siegeBonusPct: 16 },
    costMods: { gold: 115, oil: 11, tankParts: 22, buildDays: 2, dailyUpkeepGold: 0.9 },
  },
  {
    id: 'tnk_chs_active',
    category: 'tank',
    slot: 'chassis',
    tier: 4,
    name: 'Aktif Korumalı (AKT) Süper Şasi',
    shortName: 'AKT Şasi',
    description: 'Gelen mühimmatı havada imha eden modern aktif koruma sistemi.',
    requiredTechId: 'mil_10',
    minEraGroup: 'MODERN',
    statMods: { attack: 24, defense: 30, speed: 1.5, armor: 52, siegeBonusPct: 22 },
    costMods: { gold: 155, oil: 13, tankParts: 28, buildDays: 3, dailyUpkeepGold: 1.2 },
  },

  // ================= TANK: MAIN CANNON =================
  {
    id: 'tnk_gun_37mm',
    category: 'tank',
    slot: 'mainCannon',
    tier: 0,
    name: '37mm Hafif Tank Topu',
    shortName: '37mm Top',
    eraNames: {
      EARLY: { name: 'Kısa Kargı & Hafif Darbzen', shortName: 'Hafif Darbzen' },
      INDUSTRIAL: { name: '37mm Seri Ateşli Top', shortName: '37mm Top' },
      INTERWAR: { name: '37mm Hafif Tank Topu', shortName: '37mm Top' },
      MODERN: { name: '30mm Otomatik ZMA Topu', shortName: '30mm Top' },
    },
    description: 'Piyade destek ve hafif araçlara karşı hızlı ateş eden temel top.',
    minEraGroup: 'EARLY',
    statMods: { attack: 5, piercing: 8 },
    costMods: { gold: 10, tankParts: 3 },
  },
  {
    id: 'tnk_gun_75mm',
    category: 'tank',
    slot: 'mainCannon',
    tier: 1,
    name: '75mm Yivli Tank Topu',
    shortName: '75mm Top',
    description: 'Orta sınıf zırhlara ve tahkimatlara karşı dengeli ateş gücü.',
    requiredTechId: 'mil_1',
    statMods: { attack: 11, piercing: 16, siegeBonusPct: 8 },
    costMods: { gold: 28, tankParts: 6, oil: 1, buildDays: 1, dailyUpkeepGold: 0.25 },
  },
  {
    id: 'tnk_gun_88mm',
    category: 'tank',
    slot: 'mainCannon',
    tier: 2,
    name: '88mm Ağır Zırh Delici Top',
    shortName: '88mm Top',
    description: 'Yüksek namlu çıkış hızıyla ağır zırhları uzun menzilden deler.',
    requiredTechId: 'mil_3',
    statMods: { attack: 19, piercing: 28, siegeBonusPct: 14 },
    costMods: { gold: 52, tankParts: 11, oil: 2, buildDays: 1, dailyUpkeepGold: 0.45 },
  },
  {
    id: 'tnk_gun_120mm',
    category: 'tank',
    slot: 'mainCannon',
    tier: 3,
    name: '120mm Yivsiz Ana Muharebe Topu',
    shortName: '120mm Top',
    description: 'Modern tanksavar mühimmatıyla üstün zırh delme ve yarma gücü.',
    requiredTechId: 'mil_8',
    statMods: { attack: 28, piercing: 42, siegeBonusPct: 22 },
    costMods: { gold: 82, tankParts: 16, oil: 3, buildDays: 2, dailyUpkeepGold: 0.7 },
  },

  // ================= TANK: ENGINE & OPTICS =================
  {
    id: 'tnk_eng_basic',
    category: 'tank',
    slot: 'engineOptics',
    tier: 0,
    name: 'Temel Motor & Mekanik Dürbün',
    shortName: 'Temel Motor',
    description: 'Standart güvenilirlikte motor ve görüş düzeneği.',
    minEraGroup: 'EARLY',
    statMods: { speed: 0.3, attack: 1 },
    costMods: { gold: 0, oil: 2, tankParts: 2 },
  },
  {
    id: 'tnk_eng_diesel',
    category: 'tank',
    slot: 'engineOptics',
    tier: 1,
    name: 'Dizel Motor & Telsiz Grubu',
    shortName: 'Dizel/Telsiz',
    description: 'Menzil ve filo koordinasyonunu artırır.',
    requiredTechId: 'mil_2',
    statMods: { speed: 1.0, attack: 3, defense: 3 },
    costMods: { gold: 22, oil: 4, tankParts: 4, dailyUpkeepGold: 0.2 },
  },
  {
    id: 'tnk_eng_stabilizer',
    category: 'tank',
    slot: 'engineOptics',
    tier: 2,
    name: 'Termal Optik & Top Stabilizatörü',
    shortName: 'Termal/Stab.',
    description: 'Hareket halindeyken ve gece muharebelerinde yüksek isabet sağlar.',
    requiredTechId: 'mil_4',
    statMods: { speed: 1.4, attack: 8, defense: 5, piercing: 6 },
    costMods: { gold: 42, oil: 5, tankParts: 7, dailyUpkeepGold: 0.35 },
  },
  {
    id: 'tnk_eng_hybrid',
    category: 'tank',
    slot: 'engineOptics',
    tier: 3,
    name: 'Hibrit Türbin & Dijital Atış Kontrolü',
    shortName: 'Hibrit/Dijital',
    description: 'Yüksek hız, yakıt tasarrufu ve lazer güdümlü hedef takibi.',
    requiredTechId: 'mil_9',
    statMods: { speed: 2.0, attack: 13, defense: 8, piercing: 10 },
    costMods: { gold: 65, oil: 3, tankParts: 11, dailyUpkeepGold: 0.5 },
  },

  // ================= NAVAL: HULL =================
  {
    id: 'nav_hul_galley',
    category: 'naval',
    slot: 'hull',
    tier: 0,
    name: 'Ahşap Kadırga / Kalyon Gövdesi',
    shortName: 'Ahşap Gövde',
    description: 'Kıyı ve iç denizler için hızlı üretilen klasik ahşap gövde.',
    minEraGroup: 'EARLY',
    statMods: { defense: 18, hullHp: 75, speed: 0.1 },
    costMods: { gold: 0, oil: 0, navalParts: 4, buildDays: 0 },
  },
  {
    id: 'nav_hul_ironclad',
    category: 'naval',
    slot: 'hull',
    tier: 1,
    name: 'Zırhlı Çelik Gövde',
    shortName: 'Çelik Gövde',
    description: 'Ahşap gövdelere göre çok daha dayanıklı perçinli çelik zırh.',
    requiredTechId: 'mil_3b',
    minEraGroup: 'INDUSTRIAL',
    statMods: { defense: 38, hullHp: 130, speed: -0.05 },
    costMods: { gold: 320, oil: 6, navalParts: 10, buildDays: 2, dailyUpkeepGold: 0.8 },
  },
  {
    id: 'nav_hul_dreadnought',
    category: 'naval',
    slot: 'hull',
    tier: 2,
    name: 'Dretnot Çift Zırhlı Gövde',
    shortName: 'Dretnot Gövde',
    description: 'Ağır deniz topçuluğuna ve torpidolara dayanıklı çift cidarlı gövde.',
    requiredTechId: 'mil_7b',
    minEraGroup: 'INTERWAR',
    statMods: { defense: 72, hullHp: 210, blockadeRadiusDeg: 0.8, speed: -0.1 },
    costMods: { gold: 720, oil: 12, navalParts: 18, buildDays: 4, dailyUpkeepGold: 1.8 },
  },
  {
    id: 'nav_hul_stealth',
    category: 'naval',
    slot: 'hull',
    tier: 3,
    name: 'Gizli Kompozit Gövde (Stealth)',
    shortName: 'Gizli Gövde',
    description: 'Düşük radar izli modern kompozit zırh ve yüksek denize dayanıklılık.',
    requiredTechId: 'mil_9b',
    minEraGroup: 'MODERN',
    statMods: { defense: 108, hullHp: 280, blockadeRadiusDeg: 1.2, speed: 0.2 },
    costMods: { gold: 1250, oil: 14, navalParts: 26, buildDays: 5, dailyUpkeepGold: 2.5 },
  },

  // ================= NAVAL: ARMAMENT =================
  {
    id: 'nav_arm_broadside',
    category: 'naval',
    slot: 'armament',
    tier: 0,
    name: 'Borda Top Bataryaları',
    shortName: 'Borda Top',
    description: 'Kısa ve orta mesafede klasik gemi topçuluğu.',
    minEraGroup: 'EARLY',
    statMods: { attack: 22, blockadeRadiusDeg: 2.6 },
    costMods: { gold: 0, navalParts: 3 },
  },
  {
    id: 'nav_arm_turret',
    category: 'naval',
    slot: 'armament',
    tier: 1,
    name: 'Döner Çelik Taret',
    shortName: 'Çelik Taret',
    description: 'Geniş atış açılı zırhlı taretlerle çok yönlü deniz ateş gücü.',
    requiredTechId: 'mil_3b',
    statMods: { attack: 48, blockadeRadiusDeg: 3.8 },
    costMods: { gold: 280, navalParts: 8, buildDays: 2, dailyUpkeepGold: 0.7 },
  },
  {
    id: 'nav_arm_heavy_battery',
    category: 'naval',
    slot: 'armament',
    tier: 2,
    name: 'Ağır Deniz & Kıyı Bataryası',
    shortName: 'Ağır Batarya',
    description: 'Büyük kalibreli ana bataryalarla filo ve kıyı tahkimatı bombardımanı.',
    requiredTechId: 'mil_7b',
    statMods: { attack: 88, blockadeRadiusDeg: 5.2 },
    costMods: { gold: 640, navalParts: 16, buildDays: 3, dailyUpkeepGold: 1.6 },
  },
  {
    id: 'nav_arm_vls_missile',
    category: 'naval',
    slot: 'armament',
    tier: 3,
    name: 'Seyir & Gemi Savar Füze (VLS)',
    shortName: 'VLS Füze',
    description: 'Dikey fırlatma sistemleriyle ufuk ötesi hassas füze saldırısı.',
    requiredTechId: 'mil_10',
    statMods: { attack: 145, blockadeRadiusDeg: 7.4 },
    costMods: { gold: 1180, navalParts: 24, buildDays: 4, dailyUpkeepGold: 2.4 },
  },

  // ================= NAVAL: PROPULSION =================
  {
    id: 'nav_pro_sail',
    category: 'naval',
    slot: 'propulsion',
    tier: 0,
    name: 'Yelken & Kürek Tahriki',
    shortName: 'Yelken',
    description: 'Petrol tüketmeyen klasik deniz tahriki.',
    minEraGroup: 'EARLY',
    statMods: { speed: 0.85 },
    costMods: { gold: 0, oil: 0, navalParts: 1 },
  },
  {
    id: 'nav_pro_steam',
    category: 'naval',
    slot: 'propulsion',
    tier: 1,
    name: 'Buharlı Türbin',
    shortName: 'Buharlı',
    description: 'Rüzgârdan bağımsız yüksek seyir hızı sağlayan buhar tahriki.',
    requiredTechId: 'mil_3b',
    statMods: { speed: 1.15 },
    costMods: { gold: 190, oil: 8, navalParts: 6, dailyUpkeepGold: 0.6 },
  },
  {
    id: 'nav_pro_diesel',
    category: 'naval',
    slot: 'propulsion',
    tier: 2,
    name: 'Dizel-Elektrik Pervane',
    shortName: 'Dizel-Elektrik',
    description: 'Sessiz, uzun menzilli ve güvenilir modern deniz tahriki.',
    requiredTechId: 'mil_7b',
    statMods: { speed: 1.48 },
    costMods: { gold: 410, oil: 12, navalParts: 11, dailyUpkeepGold: 1.1 },
  },
  {
    id: 'nav_pro_nuclear',
    category: 'naval',
    slot: 'propulsion',
    tier: 3,
    name: 'Nükleer Reaktör Tahriki',
    shortName: 'Nükleer',
    description: 'Neredeyse sınırsız menzil ve düşük yakıt bağımlılığı sağlayan reaktör.',
    requiredTechId: 'mil_10',
    statMods: { speed: 1.88, hullHp: 45 },
    costMods: { gold: 880, oil: 4, navalParts: 18, buildDays: 3, dailyUpkeepGold: 2.0 },
  },
];

export const UNIT_EQUIPMENT_MODULE_BY_ID: Record<string, UnitEquipmentModuleDef> =
  UNIT_EQUIPMENT_MODULES.reduce(
    (acc, mod) => {
      acc[mod.id] = mod;
      return acc;
    },
    {} as Record<string, UnitEquipmentModuleDef>
  );

export function getModulesForCategoryAndSlot(
  category: UnitTemplateCategory,
  slot: UnitEquipmentSlotKey
): UnitEquipmentModuleDef[] {
  return UNIT_EQUIPMENT_MODULES.filter(
    (m) => m.category === category && m.slot === slot
  ).sort((a, b) => a.tier - b.tier);
}

export function getModuleDisplayName(
  mod: UnitEquipmentModuleDef,
  gameMode?: GameModeId | string
): { name: string; shortName: string } {
  const era = resolveUnitEraGroup(gameMode);
  const override = mod.eraNames?.[era];
  if (override) return override;
  return { name: mod.name, shortName: mod.shortName };
}

export function isEquipmentModuleUnlocked(
  mod: UnitEquipmentModuleDef,
  nation?: Pick<Nation, 'unlockedTechs'> | null,
  gameMode?: GameModeId | string
): boolean {
  if (!mod.requiredTechId) return true;
  if (nation?.unlockedTechs?.includes(mod.requiredTechId)) return true;
  // Era baseline: starting modules at or below the campaign's era group are unlocked by default
  const eraOrder: Record<UnitEraGroup, number> = {
    EARLY: 0,
    INDUSTRIAL: 1,
    INTERWAR: 2,
    MODERN: 3,
  };
  if (
    mod.minEraGroup &&
    mod.tier <= 1 &&
    eraOrder[resolveUnitEraGroup(gameMode)] >= eraOrder[mod.minEraGroup]
  ) {
    return true;
  }
  return false;
}
