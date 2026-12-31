import type {
  GameModeId,
  Nation,
  ResolvedUnitTemplateStats,
  UnitComposition,
  UnitTemplate,
  UnitTemplateCategory,
} from '../types/game';
import {
  UNIT_CATEGORY_META,
  UNIT_EQUIPMENT_MODULE_BY_ID,
  getModuleDisplayName,
} from '../data/unitEquipmentCatalog';
import {
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
} from './unitTemplates';

export type UnitRoleTone = 'emerald' | 'amber' | 'rose' | 'sky';

export interface UnitTacticalRoleBadge {
  id: string;
  labelTr: string;
  detailTr: string;
  tone: UnitRoleTone;
}

export interface BattleUnitShowcaseEntry {
  templateId: string;
  category: 'infantry' | 'tank';
  name: string;
  iconKey?: string;
  troops: number;
  version: number;
  role: UnitTacticalRoleBadge;
  attack: number;
  defense: number;
  armor: number;
  speed: number;
}

export interface EnemyUnitTemplateIntelEntry {
  templateId: string;
  category: UnitTemplateCategory;
  categoryLabelTr: string;
  name: string;
  iconKey?: string;
  version: number;
  isDefault: boolean;
  roleLabelTr: string;
  roleTone: UnitRoleTone;
  /** Detailed combat metrics & module loadouts unlocked at Spy Intel Tier >= 2 */
  details?: {
    attack: number;
    defense: number;
    armor: number;
    speed: number;
    oilCost: number;
    slotSummaryTr: string;
  };
}

/**
 * Classifies a custom or default unit template into a clear Turkish tactical role
 * so Light vs. Heavy Tank trade-offs and Infantry/Naval specializations are legible at a glance.
 */
export function classifyUnitTemplateRole(
  template: Pick<UnitTemplate, 'category' | 'slots'>,
  stats: Pick<ResolvedUnitTemplateStats, 'attack' | 'defense' | 'speed' | 'armor' | 'hullHp'>
): UnitTacticalRoleBadge {
  if (template.category === 'tank') {
    const chassis = template.slots.chassis;
    if (chassis === 'tnk_chs_light' || (stats.speed >= 8.2 && stats.armor < 24)) {
      return {
        id: 'LIGHT_RAID_TANK',
        labelTr: 'Hızlı Baskın Tankı',
        detailTr: 'Düşük petrol tüketimi · yüksek hız ve kanat manevrası',
        tone: 'emerald',
      };
    }
    if (
      chassis === 'tnk_chs_heavy' ||
      chassis === 'tnk_chs_reactive' ||
      chassis === 'tnk_chs_active' ||
      stats.armor >= 36
    ) {
      return {
        id: 'HEAVY_BREAKTHROUGH_TANK',
        labelTr: 'Ağır Yarma Tankı',
        detailTr: 'Yüksek zırh ve cephe yarma · yüksek petrol ve parça tüketimi',
        tone: 'rose',
      };
    }
    return {
      id: 'MEDIUM_LINE_TANK',
      labelTr: 'Dengeli Ana Tank',
      detailTr: 'Hız, zırh ve ateş gücü arasında dengeli cephe birliği',
      tone: 'amber',
    };
  }

  if (template.category === 'naval') {
    if (stats.hullHp >= 125 || template.slots.hull === 'nav_hull_battleship') {
      return {
        id: 'HEAVY_CAPITAL_SHIP',
        labelTr: 'Ağır Hat Gemisi',
        detailTr: 'Üstün ateş gücü ve deniz ablukası dayanıklılığı',
        tone: 'rose',
      };
    }
    if (stats.speed >= 0.95) {
      return {
        id: 'FAST_RAIDER_FLEET',
        labelTr: 'Hızlı Baskın Filosu',
        detailTr: 'Yüksek seyir hızı ve çevik deniz kontrolü',
        tone: 'emerald',
      };
    }
    return {
      id: 'MULTIROLE_FLEET',
      labelTr: 'Çok Maksatlı Savaş Gemisi',
      detailTr: 'Dengeli filo gücü ve kıyı savunması',
      tone: 'sky',
    };
  }

  // Infantry
  if (template.slots.supportGear === 'inf_sup_anti_tank') {
    return {
      id: 'ANTITANK_INFANTRY',
      labelTr: 'Zırhsavar Piyade',
      detailTr: 'Düşman tanklarına karşı yüksek zırh delme gücü',
      tone: 'sky',
    };
  }
  if (
    template.slots.primaryWeapon === 'inf_wpn_sniper' ||
    template.slots.primaryWeapon === 'inf_wpn_advanced_sniper' ||
    template.slots.primaryWeapon === 'inf_wpn_modern_rifle'
  ) {
    return {
      id: 'ELITE_MARKSMAN_INFANTRY',
      labelTr: 'Seçkin Ateş Piyadesi',
      detailTr: 'Yüksek isabetli uzun menzil ateş üstünlüğü',
      tone: 'amber',
    };
  }
  if (stats.armor >= 4 || stats.defense >= 24) {
    return {
      id: 'HEAVY_DEFENSE_INFANTRY',
      labelTr: 'Tahkimat Piyadesi',
      detailTr: 'Siper ve savunma hattı direnci yüksek',
      tone: 'emerald',
    };
  }
  return {
    id: 'LINE_INFANTRY',
    labelTr: 'Hat Piyadesi',
    detailTr: 'Petrol tüketmeyen ekonomik temel kara birliği',
    tone: 'amber',
  };
}

/**
 * Resolves a nation's active custom Infantry & Tank unit templates participating in a
 * battle or stationed in a province so Battle Overview & Army cards display custom
 * nicknames, oil-painting artwork, and live stats instead of generic placeholders.
 */
export function resolveNationBattleUnitShowcase(params: {
  nation: Nation | undefined;
  units?: UnitComposition;
  totalTroops?: number;
  gameMode?: GameModeId | string;
}): BattleUnitShowcaseEntry[] {
  const { nation, units, totalTroops = 0, gameMode = 'WW2_1939' } = params;
  if (!nation || nation.id === 'REBEL') return [];

  const infCount = Math.max(0, Math.round(units?.infantry ?? totalTroops));
  const tankCount = Math.max(0, Math.round(units?.armor ?? 0));
  const entries: BattleUnitShowcaseEntry[] = [];

  if (infCount > 0 || (tankCount === 0 && totalTroops > 0)) {
    const infList = getRecruitableTemplatesForCategory(nation, 'infantry', gameMode);
    const tpl = infList[0];
    if (tpl) {
      const stats = resolveUnitTemplateStats(tpl, nation, gameMode);
      entries.push({
        templateId: tpl.id,
        category: 'infantry',
        name: tpl.name,
        iconKey: tpl.iconKey,
        troops: infCount > 0 ? infCount : Math.round(totalTroops),
        version: tpl.version,
        role: classifyUnitTemplateRole(tpl, stats),
        attack: stats.attack,
        defense: stats.defense,
        armor: stats.armor,
        speed: stats.speed,
      });
    }
  }

  if (tankCount > 0) {
    const tankList = getRecruitableTemplatesForCategory(nation, 'tank', gameMode);
    const tpl = tankList[0];
    if (tpl) {
      const stats = resolveUnitTemplateStats(tpl, nation, gameMode);
      entries.push({
        templateId: tpl.id,
        category: 'tank',
        name: tpl.name,
        iconKey: tpl.iconKey,
        troops: tankCount,
        version: tpl.version,
        role: classifyUnitTemplateRole(tpl, stats),
        attack: stats.attack,
        defense: stats.defense,
        armor: stats.armor,
        speed: stats.speed,
      });
    }
  }

  return entries;
}

/**
 * Builds Spy/Diplomacy intelligence entries for a foreign/AI nation's custom unit designs:
 * - Tier 0: returns empty array (classified until spy reaches >= 25% infiltration)
 * - Tier 1: reveals active Infantry, Tank, and Naval custom nicknames, artwork & tactical role
 * - Tier 2+: additionally reveals full combat stats (Attack, Defense, Armor, Speed, Oil cost) and modules
 */
export function buildEnemyUnitTemplatesIntel(params: {
  targetNation: Nation;
  gameMode?: GameModeId | string;
  spyTier: 0 | 1 | 2 | 3;
}): EnemyUnitTemplateIntelEntry[] {
  const { targetNation, gameMode = 'WW2_1939', spyTier } = params;
  if (spyTier < 1) return [];

  const categories: UnitTemplateCategory[] = ['infantry', 'tank', 'naval'];
  const result: EnemyUnitTemplateIntelEntry[] = [];

  for (const cat of categories) {
    const active = getRecruitableTemplatesForCategory(targetNation, cat, gameMode).slice(0, 2);
    const meta = UNIT_CATEGORY_META[cat];
    for (const tpl of active) {
      const stats = resolveUnitTemplateStats(tpl, targetNation, gameMode);
      const role = classifyUnitTemplateRole(tpl, stats);
      const slotSummaryTr = meta.slots
        .map((slotKey) => {
          const modId = tpl.slots[slotKey];
          const mod = modId ? UNIT_EQUIPMENT_MODULE_BY_ID[modId] : undefined;
          return mod ? getModuleDisplayName(mod, gameMode).shortName : null;
        })
        .filter(Boolean)
        .join(' · ');

      result.push({
        templateId: tpl.id,
        category: cat,
        categoryLabelTr: meta.shortName,
        name: tpl.name,
        iconKey: tpl.iconKey,
        version: tpl.version,
        isDefault: tpl.isDefault,
        roleLabelTr: role.labelTr,
        roleTone: role.tone,
        ...(spyTier >= 2
          ? {
              details: {
                attack: stats.attack,
                defense: stats.defense,
                armor: stats.armor,
                speed: stats.speed,
                oilCost: stats.unitCost.oil,
                slotSummaryTr,
              },
            }
          : {}),
      });
    }
  }

  return result;
}
