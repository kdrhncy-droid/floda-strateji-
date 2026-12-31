import type {
  GameModeId,
  Nation,
  ResourceBundle,
  ResolvedUnitTemplateStats,
  Territory,
  UnitTemplate,
  UnitTemplateCategory,
  UnitTemplateSnapshot,
} from '../types/game';
import {
  UNIT_CATEGORY_META,
  UNIT_EQUIPMENT_MODULE_BY_ID,
  isEquipmentModuleUnlocked,
  resolveUnitEraGroup,
} from '../data/unitEquipmentCatalog';
import { UNIT_VISUAL_BY_ID, getDefaultUnitVisualId } from '../data/unitVisualMeta';
import { createEmptyResourceBundle } from './strategicEquipmentEconomy';
import {
  MAX_TEMPLATES_PER_CATEGORY,
  UNIT_TEMPLATE_CATEGORIES,
  UNIT_TEMPLATE_NAME_MAX_LENGTH,
  UNIT_TEMPLATE_NAME_MIN_LENGTH,
  normalizeSlotsForCategory,
  resolveDefaultLegacyUnitType,
  resolveDefaultNavalClass,
  sanitizeStoredUnitTemplates,
  sanitizeUnitTemplateName,
  validateUnitTemplateName,
} from './unitTemplateSanitizer';

export {
  MAX_TEMPLATES_PER_CATEGORY,
  UNIT_TEMPLATE_CATEGORIES,
  UNIT_TEMPLATE_NAME_MAX_LENGTH,
  UNIT_TEMPLATE_NAME_MIN_LENGTH,
  sanitizeStoredUnitTemplates,
  sanitizeUnitTemplateName,
  validateUnitTemplateName,
};

/**
 * Generates era-appropriate default unit templates across all extensible categories
 * (infantry, tank, naval) so every nation begins with ready-to-recruit templates.
 */
export function getDefaultTemplatesForNation(
  nation?: Pick<Nation, 'unlockedTechs'> | null,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): UnitTemplate[] {
  const era = resolveUnitEraGroup(gameMode);

  const infSlots = normalizeSlotsForCategory('infantry', undefined, nation, gameMode);
  const tnkSlots = normalizeSlotsForCategory('tank', undefined, nation, gameMode);
  const navSlots = normalizeSlotsForCategory('naval', undefined, nation, gameMode);

  const infName =
    era === 'EARLY'
      ? 'Nizami Piyade'
      : era === 'INDUSTRIAL'
      ? 'Mavzerli Piyade'
      : era === 'INTERWAR'
      ? 'Hat Piyadesi'
      : 'Modern Piyade';
  const tankName =
    era === 'EARLY'
      ? 'Ağır Akıncı Süvari'
      : era === 'INDUSTRIAL'
      ? 'Zırhlı Keşif Aracı'
      : era === 'INTERWAR'
      ? 'Orta Tank'
      : 'Ana Muharebe Tankı';
  const navalName =
    era === 'EARLY'
      ? 'Kalyon Filosu'
      : era === 'INDUSTRIAL'
      ? 'Zırhlı Fırkateyn'
      : era === 'INTERWAR'
      ? 'Dretnot Kruvazör'
      : 'Füze Fırkateyni';

  return [
    {
      id: 'default_infantry',
      category: 'infantry',
      name: infName,
      slots: infSlots,
      version: 1,
      isDefault: true,
      isBuiltIn: true,
      iconKey: getDefaultUnitVisualId('infantry', gameMode),
      legacyUnitType: 'infantry',
    },
    {
      id: 'default_tank',
      category: 'tank',
      name: tankName,
      slots: tnkSlots,
      version: 1,
      isDefault: true,
      isBuiltIn: true,
      iconKey: getDefaultUnitVisualId('tank', gameMode),
      legacyUnitType: resolveDefaultLegacyUnitType('tank', tnkSlots),
    },
    {
      id: 'default_naval',
      category: 'naval',
      name: navalName,
      slots: navSlots,
      version: 1,
      isDefault: true,
      isBuiltIn: true,
      iconKey: getDefaultUnitVisualId('naval', gameMode),
      navalShipClass: resolveDefaultNavalClass(navSlots),
    },
  ];
}

/**
 * Guarantees a valid, non-empty list of templates with at least one default per category.
 */
export function ensureNationUnitTemplates(
  nation?: Pick<Nation, 'unlockedTechs' | 'unitTemplates'> | null,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): UnitTemplate[] {
  const existing = Array.isArray(nation?.unitTemplates)
    ? sanitizeStoredUnitTemplates(nation.unitTemplates, gameMode)
    : [];
  const defaults = getDefaultTemplatesForNation(nation, gameMode);
  const result: UnitTemplate[] = [...existing];

  for (const cat of UNIT_TEMPLATE_CATEGORIES) {
    const catList = result.filter((t) => t.category === cat);
    if (catList.length === 0) {
      const def = defaults.find((d) => d.category === cat);
      if (def) result.push(def);
    } else if (!catList.some((t) => t.isDefault)) {
      const idx = result.findIndex((t) => t.id === catList[0].id);
      if (idx !== -1) {
        result[idx] = { ...result[idx], isDefault: true };
      }
    }
  }
  return result;
}

/**
 * Returns ONLY the active recruitable templates for a given category.
 * In-place upgrades keep the same ID so old versions never clutter the recruitment list.
 */
export function getRecruitableTemplatesForCategory(
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'> | null | undefined,
  category: UnitTemplateCategory,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): UnitTemplate[] {
  const all = ensureNationUnitTemplates(nation, gameMode);
  const inCat = all.filter((t) => t.category === category);
  const hasCustom = inCat.some((t) => !t.isBuiltIn);
  const activeOnly = hasCustom
    ? inCat.filter((t) => !(t.isBuiltIn && !t.isDefault && (t.version || 1) <= 1))
    : inCat;
  const list = activeOnly.length > 0 ? activeOnly : inCat;
  return list.sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name, 'tr')
  );
}

/**
 * Resolves full combat statistics & strict category-specific ResourceBundle costs:
 * - Infantry (`Asker`): Gold + Manpower + Weapons (`Silah Teçhizatı`)
 * - Tank (`Tank`): Manpower + Oil (`Petrol`) + Tank Parts (`Tank Parçası`) + Gold
 * - Naval (`Deniz`): Manpower + Oil (`Petrol`) + Naval Parts (`Deniz Parçası`) + Gold
 */
export function resolveUnitTemplateStats(
  template: UnitTemplate,
  nation?: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'warExhaustion'> | null,
  gameMode: GameModeId | string = 'EMPIRES_1440',
  territory?: Pick<Territory, 'buildings'> | null
): ResolvedUnitTemplateStats {
  const eraGroup = resolveUnitEraGroup(gameMode);
  const meta = UNIT_CATEGORY_META[template.category];

  // Base stats and base costs per category
  let attack = template.category === 'infantry' ? 12 : template.category === 'tank' ? 18 : 28;
  let defense = template.category === 'infantry' ? 14 : template.category === 'tank' ? 12 : 24;
  let speed = template.category === 'infantry' ? 4.4 : template.category === 'tank' ? 5.8 : 0.7;
  let armor = template.category === 'tank' ? 10 : template.category === 'naval' ? 15 : 0;
  let piercing = template.category === 'tank' ? 10 : template.category === 'infantry' ? 2 : 8;
  let hullHp = template.category === 'naval' ? 75 : 0;
  let blockadeRadiusDeg = template.category === 'naval' ? 2.4 : 0;
  let siegeBonusPct = template.category === 'tank' ? 8 : 0;
  let buildDays = template.category === 'infantry' ? 2 : template.category === 'tank' ? 3 : 10;
  let dailyUpkeepGold = template.category === 'infantry' ? 0.9 : template.category === 'tank' ? 1.4 : 2.5;

  let gold = template.category === 'infantry' ? 70 : template.category === 'tank' ? 110 : 850;
  let manpower = template.category === 'naval' ? 250 : 1000;
  let weapons = template.category === 'infantry' ? 10 : 0;
  let oil = template.category === 'tank' ? 6 : template.category === 'naval' ? 10 : 0;
  let tankParts = template.category === 'tank' ? 8 : 0;
  let navalParts = template.category === 'naval' ? 8 : 0;

  const lockedModuleIds: string[] = [];
  let highestTier = 0;

  for (const slot of meta.slots) {
    const modId = template.slots[slot];
    const mod = modId ? UNIT_EQUIPMENT_MODULE_BY_ID[modId] : undefined;
    if (!mod || mod.category !== template.category) continue;
    if (mod.tier > highestTier) highestTier = mod.tier;
    if (nation && !isEquipmentModuleUnlocked(mod, nation, gameMode)) {
      lockedModuleIds.push(mod.id);
    }

    attack += mod.statMods.attack ?? 0;
    defense += mod.statMods.defense ?? 0;
    speed += mod.statMods.speed ?? 0;
    armor += mod.statMods.armor ?? 0;
    piercing += mod.statMods.piercing ?? 0;
    hullHp += mod.statMods.hullHp ?? 0;
    blockadeRadiusDeg += mod.statMods.blockadeRadiusDeg ?? 0;
    siegeBonusPct += mod.statMods.siegeBonusPct ?? 0;

    gold += mod.costMods.gold ?? 0;
    manpower += mod.costMods.manpower ?? 0;
    weapons += mod.costMods.weapons ?? 0;
    oil += mod.costMods.oil ?? 0;
    tankParts += mod.costMods.tankParts ?? 0;
    navalParts += mod.costMods.navalParts ?? 0;
    buildDays += mod.costMods.buildDays ?? 0;
    dailyUpkeepGold += mod.costMods.dailyUpkeepGold ?? 0;
  }

  // Apply building speedups safely
  const barracksLvl = territory?.buildings?.barracks ?? 0;
  const hearthLvl = territory?.buildings?.armyHearth ?? 0;
  const shipyardLvl = territory?.buildings?.shipyard ?? 0;
  if (template.category === 'naval') {
    const navDiscount = Math.max(0.85, 1 - shipyardLvl * 0.03);
    gold = Math.round(gold * navDiscount);
    buildDays = Math.max(4, Math.round(buildDays * Math.max(0.65, 1 - shipyardLvl * 0.08)));
  } else {
    const reformMult = nation?.enactedReforms?.includes('ref_national_defense_industry')
      ? 0.8
      : 1.0;
    const warExMult = 1 + Math.max(0, Math.min(100, nation?.warExhaustion ?? 0)) * 0.008;
    gold = Math.max(15, Math.round(gold * reformMult * warExMult));
    const speedMult = Math.max(0.45, 1 - barracksLvl * 0.05 - hearthLvl * 0.12);
    buildDays = Math.max(1, Math.round(buildDays * speedMult));
  }

  // Enforce strict per-category resource purity (no leaked unrelated resources)
  const unitCost: ResourceBundle = createEmptyResourceBundle();
  unitCost.gold = Math.max(1, Math.round(gold));
  unitCost.manpower = Math.max(50, Math.round(manpower));
  if (template.category === 'infantry') {
    unitCost.weapons = Math.max(1, Math.round(weapons));
  } else if (template.category === 'tank') {
    unitCost.oil = Math.max(1, Math.round(oil));
    unitCost.tankParts = Math.max(1, Math.round(tankParts));
  } else if (template.category === 'naval') {
    unitCost.oil = Math.max(0, Math.round(oil));
    unitCost.navalParts = Math.max(1, Math.round(navalParts));
  }

  const finalAttack = Math.max(1, Math.round(attack));
  const finalDefense = Math.max(1, Math.round(defense));
  const finalSpeed = Number(Math.max(0.4, speed).toFixed(2));
  const finalArmor = Math.max(0, Math.round(armor));
  const finalPiercing = Math.max(0, Math.round(piercing));
  const finalHullHp = Math.max(0, Math.round(hullHp));
  const finalBlockade = Number(Math.max(0, blockadeRadiusDeg).toFixed(2));
  const finalSiege = Math.max(0, Math.round(siegeBonusPct));
  const powerScore = Math.round(
    finalAttack * 1.35 +
      finalDefense * 1.2 +
      finalArmor * 0.55 +
      finalPiercing * 0.5 +
      finalHullHp * 0.18 +
      finalSpeed * 2
  );

  return {
    category: template.category,
    eraGroup,
    attack: finalAttack,
    defense: finalDefense,
    speed: finalSpeed,
    armor: finalArmor,
    piercing: finalPiercing,
    hullHp: finalHullHp,
    blockadeRadiusDeg: finalBlockade,
    siegeBonusPct: finalSiege,
    buildDays,
    dailyUpkeepGold: Number(Math.max(0.1, dailyUpkeepGold).toFixed(2)),
    powerScore,
    unitCost,
    isFullyUnlocked: lockedModuleIds.length === 0,
    lockedModuleIds,
    highestTier,
  };
}

export function createUnitTemplateSnapshot(
  template: UnitTemplate,
  stats: ResolvedUnitTemplateStats
): UnitTemplateSnapshot {
  return {
    templateId: template.id,
    category: template.category,
    name: template.name,
    version: template.version,
    slots: { ...template.slots },
    attack: stats.attack,
    defense: stats.defense,
    speed: stats.speed,
    armor: stats.armor,
    piercing: stats.piercing,
    hullHp: stats.hullHp,
    blockadeRadiusDeg: stats.blockadeRadiusDeg,
    siegeBonusPct: stats.siegeBonusPct,
    dailyUpkeepGold: stats.dailyUpkeepGold,
    legacyUnitType: template.legacyUnitType,
    navalShipClass: template.navalShipClass,
    iconKey: template.iconKey,
  };
}

export interface TemplateMutationResult {
  ok: boolean;
  templates: UnitTemplate[];
  template?: UnitTemplate;
  errorMessage?: string;
}

function validateRequestedSlots(
  category: UnitTemplateCategory,
  slots: Record<string, string>,
  nation: Pick<Nation, 'unlockedTechs'>,
  gameMode: GameModeId | string
): { ok: boolean; slots: Record<string, string>; errorMessage?: string } {
  const meta = UNIT_CATEGORY_META[category];
  const resolved: Record<string, string> = {};
  for (const slot of meta.slots) {
    const modId = slots[slot];
    const mod = modId ? UNIT_EQUIPMENT_MODULE_BY_ID[modId] : undefined;
    if (!mod || mod.category !== category || mod.slot !== slot) {
      return {
        ok: false,
        slots: {},
        errorMessage: `Geçersiz ekipman yuvası seçimi: ${meta.slotLabels[slot] || slot}.`,
      };
    }
    if (!isEquipmentModuleUnlocked(mod, nation, gameMode)) {
      return {
        ok: false,
        slots: {},
        errorMessage: `"${mod.name}" ekipmanı henüz teknoloji ağacında açılmadı.`,
      };
    }
    resolved[slot] = mod.id;
  }
  return { ok: true, slots: resolved };
}

/**
 * Creates a new custom template inside a category (e.g. "Hafif Tank", "Ağır Tank").
 */
export function createCustomUnitTemplate(params: {
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>;
  category: UnitTemplateCategory;
  name: string;
  slots: Record<string, string>;
  setAsDefault?: boolean;
  iconKey?: string;
  gameMode?: GameModeId | string;
  tick?: number;
  nowMs?: number;
}): TemplateMutationResult {
  const {
    nation,
    category,
    name,
    slots,
    setAsDefault = false,
    iconKey,
    gameMode = 'EMPIRES_1440',
    tick = 0,
    nowMs = Date.now(),
  } = params;

  const current = ensureNationUnitTemplates(nation, gameMode);
  const nameCheck = validateUnitTemplateName(name);
  if (!nameCheck.ok) {
    return { ok: false, templates: current, errorMessage: nameCheck.errorMessage };
  }

  const catCount = current.filter((t) => t.category === category).length;
  if (catCount >= MAX_TEMPLATES_PER_CATEGORY) {
    return {
      ok: false,
      templates: current,
      errorMessage: `Bu kategoride en fazla ${MAX_TEMPLATES_PER_CATEGORY} şablon oluşturabilirsiniz.`,
    };
  }

  const slotCheck = validateRequestedSlots(category, slots, nation, gameMode);
  if (!slotCheck.ok) {
    return { ok: false, templates: current, errorMessage: slotCheck.errorMessage };
  }

  const id = `utpl_${category}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const newTemplate: UnitTemplate = {
    id,
    category,
    name: nameCheck.name,
    slots: slotCheck.slots,
    version: 1,
    isDefault: setAsDefault,
    isBuiltIn: false,
    iconKey:
      iconKey && UNIT_VISUAL_BY_ID[iconKey]?.category === category
        ? iconKey
        : getDefaultUnitVisualId(category, gameMode),
    legacyUnitType: resolveDefaultLegacyUnitType(category, slotCheck.slots),
    navalShipClass:
      category === 'naval' ? resolveDefaultNavalClass(slotCheck.slots) : undefined,
    updatedAtTick: tick,
  };

  const nextTemplates = current.map((t) =>
    setAsDefault && t.category === category ? { ...t, isDefault: false } : t
  );
  nextTemplates.push(newTemplate);

  return { ok: true, templates: nextTemplates, template: newTemplate };
}

/**
 * Clean Upgrade Rule:
 * Updates/replaces an existing template IN-PLACE (keeps `id`, increments `version`)
 * so ONLY the newly developed version appears for recruitment — zero clutter!
 * Already-deployed map units and queued orders retain their immutable snapshots safely.
 */
export function upgradeUnitTemplateInPlace(params: {
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>;
  templateId: string;
  slots: Record<string, string>;
  name?: string;
  setAsDefault?: boolean;
  iconKey?: string;
  gameMode?: GameModeId | string;
  tick?: number;
}): TemplateMutationResult {
  const {
    nation,
    templateId,
    slots,
    name,
    setAsDefault,
    iconKey,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;

  const current = ensureNationUnitTemplates(nation, gameMode);
  const idx = current.findIndex((t) => t.id === templateId);
  if (idx === -1) {
    return {
      ok: false,
      templates: current,
      errorMessage: 'Güncellenecek birlik şablonu bulunamadı.',
    };
  }

  const target = current[idx];
  const nextName =
    name !== undefined ? validateUnitTemplateName(name) : { ok: true, name: target.name };
  if (!nextName.ok) {
    return { ok: false, templates: current, errorMessage: nextName.errorMessage };
  }

  const slotCheck = validateRequestedSlots(target.category, slots, nation, gameMode);
  if (!slotCheck.ok) {
    return { ok: false, templates: current, errorMessage: slotCheck.errorMessage };
  }

  const makeDefault = setAsDefault === undefined ? target.isDefault : setAsDefault;
  const upgraded: UnitTemplate = {
    ...target,
    name: nextName.name,
    slots: slotCheck.slots,
    version: Math.max(1, target.version) + 1,
    isDefault: makeDefault,
    iconKey:
      iconKey && UNIT_VISUAL_BY_ID[iconKey]?.category === target.category
        ? iconKey
        : target.iconKey,
    legacyUnitType: resolveDefaultLegacyUnitType(target.category, slotCheck.slots),
    navalShipClass:
      target.category === 'naval'
        ? resolveDefaultNavalClass(slotCheck.slots)
        : undefined,
    updatedAtTick: tick,
  };

  const nextTemplates = current.map((t, i) => {
    if (i === idx) return upgraded;
    if (makeDefault && t.category === target.category) {
      return { ...t, isDefault: false };
    }
    return t;
  });

  return { ok: true, templates: nextTemplates, template: upgraded };
}

/**
 * Replaces the active default template for a category.
 */
export function setDefaultUnitTemplate(params: {
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>;
  templateId: string;
  gameMode?: GameModeId | string;
}): TemplateMutationResult {
  const current = ensureNationUnitTemplates(params.nation, params.gameMode);
  const target = current.find((t) => t.id === params.templateId);
  if (!target) {
    return {
      ok: false,
      templates: current,
      errorMessage: 'Varsayılan yapılacak şablon bulunamadı.',
    };
  }
  const nextTemplates = current.map((t) =>
    t.category === target.category ? { ...t, isDefault: t.id === target.id } : t
  );
  return {
    ok: true,
    templates: nextTemplates,
    template: { ...target, isDefault: true },
  };
}

/**
 * Safe Deletion Logic:
 * - Prevents deleting the last valid template in a category (preserves safe fallback).
 * - If deleting the default template, cleanly promotes another valid template in that category.
 * - Never mutates or invalidates existing map units, queues, or army references.
 */
export function deleteUnitTemplateSafe(params: {
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>;
  templateId: string;
  gameMode?: GameModeId | string;
}): TemplateMutationResult {
  const current = ensureNationUnitTemplates(params.nation, params.gameMode);
  const target = current.find((t) => t.id === params.templateId);
  if (!target) {
    return {
      ok: false,
      templates: current,
      errorMessage: 'Silinecek birlik şablonu bulunamadı.',
    };
  }

  const sameCat = current.filter((t) => t.category === target.category);
  if (sameCat.length <= 1) {
    return {
      ok: false,
      templates: current,
      errorMessage: 'Bu kategorideki son geçerli şablon silinemez.',
    };
  }

  const remaining = current.filter((t) => t.id !== target.id);
  if (target.isDefault) {
    const fallbackIdx = remaining.findIndex((t) => t.category === target.category);
    if (fallbackIdx !== -1) {
      remaining[fallbackIdx] = { ...remaining[fallbackIdx], isDefault: true };
    }
  }

  return { ok: true, templates: remaining };
}

