import type {
  GameModeId,
  Nation,
  NavalShipClass,
  UnitTemplate,
  UnitTemplateCategory,
  UnitType,
} from '../types/game';
import {
  UNIT_CATEGORY_META,
  UNIT_EQUIPMENT_MODULE_BY_ID,
  getModulesForCategoryAndSlot,
  isEquipmentModuleUnlocked,
} from '../data/unitEquipmentCatalog';

export const UNIT_TEMPLATE_CATEGORIES: ReadonlyArray<UnitTemplateCategory> = [
  'infantry',
  'tank',
  'naval',
] as const;

export const MAX_TEMPLATES_PER_CATEGORY = 12;
export const UNIT_TEMPLATE_NAME_MIN_LENGTH = 2;
export const UNIT_TEMPLATE_NAME_MAX_LENGTH = 32;

const INVALID_NAME_CHARS = /[<>{}[\]\\^`~|$#@*]/g;

/**
 * Sanitizes custom unit template names while preserving full Turkish characters
 * (ğ, ü, ş, ı, İ, ö, ç, Ğ, Ü, Ş, İ, Ö, Ç), digits, spaces, and simple punctuation (- . /).
 */
export function sanitizeUnitTemplateName(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(INVALID_NAME_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, UNIT_TEMPLATE_NAME_MAX_LENGTH)
    .trim();
}

export function validateUnitTemplateName(raw: string): {
  ok: boolean;
  name: string;
  errorMessage?: string;
} {
  const cleaned = sanitizeUnitTemplateName(raw);
  if (cleaned.length < UNIT_TEMPLATE_NAME_MIN_LENGTH) {
    return {
      ok: false,
      name: cleaned,
      errorMessage: `Şablon adı en az ${UNIT_TEMPLATE_NAME_MIN_LENGTH} karakter olmalıdır.`,
    };
  }
  return { ok: true, name: cleaned };
}

export function pickBestUnlockedModuleId(
  category: UnitTemplateCategory,
  slot: string,
  nation?: Pick<Nation, 'unlockedTechs'> | null,
  gameMode?: GameModeId | string,
  maxPreferredTier = 4
): string {
  const candidates = getModulesForCategoryAndSlot(
    category,
    slot as Parameters<typeof getModulesForCategoryAndSlot>[1]
  );
  if (candidates.length === 0) return '';
  const unlocked = candidates.filter(
    (m) =>
      m.tier <= maxPreferredTier &&
      isEquipmentModuleUnlocked(m, nation, gameMode)
  );
  if (unlocked.length > 0) {
    return unlocked[unlocked.length - 1].id;
  }
  return candidates[0].id;
}

export function resolveDefaultLegacyUnitType(
  category: UnitTemplateCategory,
  slots: Record<string, string>
): UnitType | undefined {
  if (category === 'infantry') return 'infantry';
  if (category === 'tank') {
    const chs = slots.chassis;
    if (chs === 'tnk_chs_light') return 'lightCavalry';
    if (chs === 'tnk_chs_heavy' || chs === 'tnk_chs_active') return 'heavyCavalry';
    return 'armor';
  }
  return undefined;
}

export function resolveDefaultNavalClass(
  slots: Record<string, string>
): NavalShipClass {
  const hull = slots.hull;
  const arm = slots.armament;
  if (hull === 'nav_hul_dreadnought' || hull === 'nav_hul_stealth') return 'heavy';
  if (arm === 'nav_arm_vls_missile' || arm === 'nav_arm_heavy_battery') return 'ranged';
  if (hull === 'nav_hul_galley' && slots.propulsion === 'nav_pro_sail') return 'fast';
  return 'ranged';
}

export function normalizeSlotsForCategory(
  category: UnitTemplateCategory,
  rawSlots: Record<string, string> | undefined,
  nation?: Pick<Nation, 'unlockedTechs'> | null,
  gameMode?: GameModeId | string
): Record<string, string> {
  const meta = UNIT_CATEGORY_META[category];
  const clean: Record<string, string> = {};
  for (const slot of meta.slots) {
    const requestedId = rawSlots?.[slot];
    const mod = requestedId ? UNIT_EQUIPMENT_MODULE_BY_ID[requestedId] : undefined;
    if (mod && mod.category === category && mod.slot === slot) {
      clean[slot] = mod.id;
    } else {
      clean[slot] = pickBestUnlockedModuleId(category, slot, nation, gameMode);
    }
  }
  return clean;
}

/**
 * Sanitizes serialized unit templates on save/load hydration with full backward compatibility.
 */
export function sanitizeStoredUnitTemplates(
  raw: unknown,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): UnitTemplate[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const valid: UnitTemplate[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
    const cat = rec.category as UnitTemplateCategory;
    if (!UNIT_TEMPLATE_CATEGORIES.includes(cat)) continue;
    const nameCheck = validateUnitTemplateName(
      typeof rec.name === 'string' ? rec.name : ''
    );
    if (!nameCheck.ok) continue;
    if (seenIds.has(rec.id)) continue;

    const rawSlots =
      rec.slots && typeof rec.slots === 'object'
        ? (rec.slots as Record<string, string>)
        : {};
    const cleanSlots = normalizeSlotsForCategory(cat, rawSlots, null, gameMode);
    const version =
      typeof rec.version === 'number' && Number.isFinite(rec.version)
        ? Math.max(1, Math.floor(rec.version))
        : 1;

    seenIds.add(rec.id);
    valid.push({
      id: rec.id,
      category: cat,
      name: nameCheck.name,
      slots: cleanSlots,
      version,
      isDefault: Boolean(rec.isDefault),
      isBuiltIn: Boolean(rec.isBuiltIn),
      iconKey: typeof rec.iconKey === 'string' ? rec.iconKey : undefined,
      legacyUnitType: resolveDefaultLegacyUnitType(cat, cleanSlots),
      navalShipClass:
        cat === 'naval' ? resolveDefaultNavalClass(cleanSlots) : undefined,
      updatedAtTick:
        typeof rec.updatedAtTick === 'number' && Number.isFinite(rec.updatedAtTick)
          ? Math.max(0, Math.floor(rec.updatedAtTick))
          : undefined,
    });
  }

  // Enforce per-category default uniqueness & cap
  const byCat: Record<UnitTemplateCategory, UnitTemplate[]> = {
    infantry: [],
    tank: [],
    naval: [],
  };
  for (const tpl of valid) {
    if (byCat[tpl.category].length < MAX_TEMPLATES_PER_CATEGORY) {
      byCat[tpl.category].push(tpl);
    }
  }
  const normalized: UnitTemplate[] = [];
  for (const cat of UNIT_TEMPLATE_CATEGORIES) {
    const list = byCat[cat];
    if (list.length === 0) continue;
    let foundDefault = false;
    for (const tpl of list) {
      if (tpl.isDefault && !foundDefault) {
        foundDefault = true;
        normalized.push({ ...tpl, isDefault: true });
      } else {
        normalized.push({ ...tpl, isDefault: false });
      }
    }
    if (!foundDefault) {
      const idx = normalized.findIndex((t) => t.id === list[0].id);
      if (idx !== -1) normalized[idx] = { ...normalized[idx], isDefault: true };
    }
  }
  return normalized;
}
