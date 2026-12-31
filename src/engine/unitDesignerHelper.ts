import type {
  GameModeId,
  Nation,
  ResourceBundle,
  ResolvedUnitTemplateStats,
  UnitEquipmentModuleDef,
  UnitEquipmentSlotKey,
  UnitEraGroup,
  UnitTemplate,
  UnitTemplateCategory,
} from '../types/game';
import {
  UNIT_CATEGORY_META,
  UNIT_RESOURCE_LABELS,
  getModuleDisplayName,
  getModulesForCategoryAndSlot,
  isEquipmentModuleUnlocked,
} from '../data/unitEquipmentCatalog';
import { getTechTreeForMode } from '../data/tech/armyTiersAndReforms';

export interface DesignerEquipmentOption {
  module: UnitEquipmentModuleDef;
  displayName: string;
  shortName: string;
  unlocked: boolean;
  requiredTechId?: string;
  requiredTechName?: string;
  requiredTechTier?: number;
  statBadges: string[];
  costBadges: string[];
}

export interface DesignerResourceCostRow {
  key: keyof ResourceBundle;
  label: string;
  required: number;
  available: number;
  sufficient: boolean;
}

export interface DesignerStatDiff {
  attack: number;
  defense: number;
  speed: number;
  armor: number;
  piercing: number;
  hullHp: number;
  buildDays: number;
  powerScore: number;
}

export const UNIT_ERA_LABELS_TR: Record<UnitEraGroup, string> = {
  EARLY: 'Erken Çağ',
  INDUSTRIAL: 'Sanayi Çağı',
  INTERWAR: 'Dünya Savaşı',
  MODERN: 'Modern Çağ',
};

export function formatEraLabelTr(era: UnitEraGroup): string {
  return UNIT_ERA_LABELS_TR[era] ?? 'Dönem';
}

export function buildTechLookupForMode(
  gameMode?: GameModeId | string
): Record<string, { name: string; tier: number }> {
  const tree = getTechTreeForMode(gameMode);
  const map: Record<string, { name: string; tier: number }> = {};
  for (let i = 0; i < tree.length; i++) {
    const node = tree[i];
    map[node.id] = { name: node.name, tier: node.tier };
  }
  return map;
}

export function formatModuleStatHighlights(mod: UnitEquipmentModuleDef): string[] {
  const out: string[] = [];
  const s = mod.statMods;
  if (s.attack) out.push(`${s.attack > 0 ? '+' : ''}${s.attack} Sld`);
  if (s.defense) out.push(`${s.defense > 0 ? '+' : ''}${s.defense} Svn`);
  if (s.speed) out.push(`${s.speed > 0 ? '+' : ''}${s.speed} Hız`);
  if (s.armor) out.push(`${s.armor > 0 ? '+' : ''}${s.armor} Zırh`);
  if (s.piercing) out.push(`${s.piercing > 0 ? '+' : ''}${s.piercing} Delme`);
  if (s.hullHp) out.push(`${s.hullHp > 0 ? '+' : ''}${s.hullHp} Gövde`);
  if (s.siegeBonusPct) out.push(`+%${s.siegeBonusPct} Kuşatma`);
  if (s.blockadeRadiusDeg) out.push(`+${s.blockadeRadiusDeg} Abluka`);
  return out;
}

export function formatModuleCostHighlights(mod: UnitEquipmentModuleDef): string[] {
  const out: string[] = [];
  const c = mod.costMods;
  if (c.gold) out.push(`+${c.gold} Altın`);
  if (c.weapons) out.push(`+${c.weapons} Silah`);
  if (c.oil) out.push(`+${c.oil} Petrol`);
  if (c.tankParts) out.push(`+${c.tankParts} Tank Prç.`);
  if (c.navalParts) out.push(`+${c.navalParts} Deniz Prç.`);
  if (c.buildDays) out.push(`+${c.buildDays} gün`);
  return out;
}

/**
 * Builds the ordered list of equipment options for a single slot, cleanly distinguishing
 * unlocked modules from locked future-era modules with required tech node labels.
 */
export function buildEquipmentSlotOptions(params: {
  category: UnitTemplateCategory;
  slot: UnitEquipmentSlotKey;
  nation?: Pick<Nation, 'unlockedTechs'> | null;
  gameMode?: GameModeId | string;
  techLookup?: Record<string, { name: string; tier: number }>;
}): DesignerEquipmentOption[] {
  const { category, slot, nation, gameMode, techLookup } = params;
  const resolvedTechs = techLookup ?? buildTechLookupForMode(gameMode);
  const modules = getModulesForCategoryAndSlot(category, slot);

  return modules.map((mod) => {
    const names = getModuleDisplayName(mod, gameMode);
    const unlocked = isEquipmentModuleUnlocked(mod, nation, gameMode);
    const techInfo = mod.requiredTechId ? resolvedTechs[mod.requiredTechId] : undefined;
    return {
      module: mod,
      displayName: names.name,
      shortName: names.shortName,
      unlocked,
      requiredTechId: mod.requiredTechId,
      requiredTechName: techInfo?.name,
      requiredTechTier: techInfo?.tier,
      statBadges: formatModuleStatHighlights(mod),
      costBadges: formatModuleCostHighlights(mod),
    };
  });
}

/**
 * Computes category-pure multi-resource cost rows compared against live nation stockpiles.
 */
export function buildUnitCostBreakdownRows(
  category: UnitTemplateCategory,
  unitCost: ResourceBundle,
  available: Partial<ResourceBundle>
): DesignerResourceCostRow[] {
  const keys = UNIT_CATEGORY_META[category].requiredResources;
  return keys.map((key) => {
    const required = Math.max(0, Math.round(unitCost[key] ?? 0));
    const avail = Math.max(0, Math.floor(available[key] ?? 0));
    return {
      key,
      label: UNIT_RESOURCE_LABELS[key],
      required,
      available: avail,
      sufficient: avail >= required,
    };
  });
}

/**
 * Computes numeric differences between a draft design and an existing baseline template
 * during in-place upgrades (`Geliştir / Düzenle`).
 */
export function computeTemplateStatDiff(
  draftStats: ResolvedUnitTemplateStats,
  baselineStats?: ResolvedUnitTemplateStats | null
): DesignerStatDiff {
  if (!baselineStats) {
    return {
      attack: 0,
      defense: 0,
      speed: 0,
      armor: 0,
      piercing: 0,
      hullHp: 0,
      buildDays: 0,
      powerScore: 0,
    };
  }
  return {
    attack: draftStats.attack - baselineStats.attack,
    defense: draftStats.defense - baselineStats.defense,
    speed: Number((draftStats.speed - baselineStats.speed).toFixed(2)),
    armor: draftStats.armor - baselineStats.armor,
    piercing: draftStats.piercing - baselineStats.piercing,
    hullHp: draftStats.hullHp - baselineStats.hullHp,
    buildDays: draftStats.buildDays - baselineStats.buildDays,
    powerScore: draftStats.powerScore - baselineStats.powerScore,
  };
}

/**
 * Guards whether a template can be deleted safely (never allows deleting the last valid template in a category).
 */
export function canDeleteUnitTemplate(
  templates: ReadonlyArray<UnitTemplate>,
  templateId: string
): { allowed: boolean; reason?: string } {
  const target = templates.find((t) => t.id === templateId);
  if (!target) {
    return { allowed: false, reason: 'Şablon bulunamadı.' };
  }
  const sameCategoryCount = templates.filter((t) => t.category === target.category).length;
  if (sameCategoryCount <= 1) {
    return {
      allowed: false,
      reason: 'Bu kategorideki son şablon silinemez.',
    };
  }
  return { allowed: true };
}
