import type { GameModeId, Nation, Territory, UnitType } from '../types/game';
import {
  ALL_LAND_UNIT_TYPES,
  getLandUnitStats,
  isLandUnitUnlocked,
} from '../data/landUnitCatalog';
import { getNationModernizedTier } from '../data/world2026Data';
import {
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
} from './actions/recruitmentActions';
import {
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
} from './unitTemplates';

export interface ArmyTemplate {
  id: string;
  name: string;
  /** Legacy number of 1,000-troop regiments per unit type (kept for backward compatibility) */
  counts: Partial<Record<UnitType, number>>;
  /** Custom UnitTemplate ID -> number of 1,000-troop battalions */
  templateCounts?: Record<string, number>;
  isStarter?: boolean;
  createdAt: number;
}

export interface ArmyTemplateUnitEntry {
  unitType: UnitType;
  regiments: number;
  troops: number;
  goldCost: number;
  days: number;
  label: string;
}

export interface ArmyTemplateSummary {
  totalRegiments: number;
  totalTroops: number;
  totalGold: number;
  maxDays: number;
  entries: ArmyTemplateUnitEntry[];
}

export const STARTER_ARMY_TEMPLATES: readonly ArmyTemplate[] = [
  {
    id: 'starter_balanced_corps',
    name: 'Dengeli Kolordu',
    counts: { infantry: 4, armor: 2, airDrone: 1 },
    isStarter: true,
    createdAt: 1,
  },
  {
    id: 'starter_assault_division',
    name: 'Hücum Tümeni',
    counts: { infantry: 3, armor: 3, airDrone: 2 },
    isStarter: true,
    createdAt: 2,
  },
  {
    id: 'starter_border_garrison',
    name: 'Sınır Garnizonu',
    counts: { infantry: 5, airDrone: 1 },
    isStarter: true,
    createdAt: 3,
  },
];

export function normalizeArmyTemplateCounts(
  counts: Partial<Record<UnitType, number>>,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): Partial<Record<UnitType, number>> {
  const clean: Partial<Record<UnitType, number>> = {};
  for (const unitType of ALL_LAND_UNIT_TYPES) {
    const raw = counts[unitType];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    const regiments = Math.max(0, Math.min(50, Math.floor(raw)));
    if (regiments <= 0) continue;
    if (nation && !isLandUnitUnlocked(unitType, nation)) continue;
    clean[unitType] = regiments;
  }
  return clean;
}

export function normalizeCustomTemplateCounts(
  templateCounts: Record<string, number> | undefined | null
): Record<string, number> {
  if (!templateCounts || typeof templateCounts !== 'object') return {};
  const clean: Record<string, number> = {};
  for (const [id, raw] of Object.entries(templateCounts)) {
    if (typeof id !== 'string' || !id.trim()) continue;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue;
    const count = Math.max(0, Math.min(50, Math.floor(raw)));
    if (count > 0) clean[id] = count;
  }
  return clean;
}

/**
 * Resolves any ArmyTemplate (custom templateCounts OR legacy starter/saved counts)
 * into active UnitTemplate IDs for the given nation.
 */
export function resolveArmyTemplateToCustomCounts(
  armyTemplate: ArmyTemplate,
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>,
  gameMode: GameModeId = 'EMPIRES_1440'
): Record<string, number> {
  const allTemplates = ensureNationUnitTemplates(nation, gameMode);
  const byId = new Map(allTemplates.map((t) => [t.id, t]));
  const infTemplates = getRecruitableTemplatesForCategory(nation, 'infantry', gameMode);
  const tankTemplates = getRecruitableTemplatesForCategory(nation, 'tank', gameMode);
  const defaultInfId = infTemplates[0]?.id;
  const defaultTankId = tankTemplates[0]?.id;

  const resolved: Record<string, number> = {};

  if (armyTemplate.templateCounts && Object.keys(armyTemplate.templateCounts).length > 0) {
    for (const [tplId, rawCount] of Object.entries(armyTemplate.templateCounts)) {
      const count = Math.max(0, Math.min(50, Math.floor(Number(rawCount) || 0)));
      if (count <= 0) continue;
      const found = byId.get(tplId);
      if (found && found.category !== 'naval') {
        resolved[found.id] = (resolved[found.id] || 0) + count;
      } else {
        const fallbackId = tplId.includes('tank') ? defaultTankId : defaultInfId;
        if (fallbackId) {
          resolved[fallbackId] = (resolved[fallbackId] || 0) + count;
        }
      }
    }
    if (Object.keys(resolved).length > 0) return resolved;
  }

  // Fallback / Starter conversion: map legacy unit types to active custom templates
  for (const [unitType, rawCount] of Object.entries(armyTemplate.counts || {})) {
    const count = Math.max(0, Math.min(50, Math.floor(Number(rawCount) || 0)));
    if (count <= 0) continue;
    const isTankBucket = unitType === 'armor' || unitType === 'heavyTank' || unitType === 'cavalry';
    const targetId = isTankBucket ? defaultTankId || defaultInfId : defaultInfId || defaultTankId;
    if (targetId) {
      resolved[targetId] = (resolved[targetId] || 0) + count;
    }
  }

  return resolved;
}

export function computeArmyTemplateSummary(params: {
  counts: Partial<Record<UnitType, number>>;
  nation: Nation;
  territory?: Pick<Territory, 'buildings'> | null;
  gameMode: GameModeId;
}): ArmyTemplateSummary {
  const { counts, nation, territory, gameMode } = params;
  const clean = normalizeArmyTemplateCounts(counts, nation);
  const modernizedTier = getNationModernizedTier(nation);

  const entries: ArmyTemplateUnitEntry[] = [];
  let totalRegiments = 0;
  let totalTroops = 0;
  let totalGold = 0;
  let maxDays = 0;

  for (const unitType of ALL_LAND_UNIT_TYPES) {
    const regiments = clean[unitType] || 0;
    if (regiments <= 0) continue;
    const troops = regiments * 1000;
    const goldCost = calculateRecruitGoldCost(unitType, troops, nation);
    const days = calculateRecruitmentDurationDays(troops, unitType, territory, nation);
    const stats = getLandUnitStats(unitType, modernizedTier, gameMode);

    entries.push({
      unitType,
      regiments,
      troops,
      goldCost,
      days,
      label: stats.shortName || stats.name,
    });
    totalRegiments += regiments;
    totalTroops += troops;
    totalGold += goldCost;
    if (days > maxDays) maxDays = days;
  }

  return {
    totalRegiments,
    totalTroops,
    totalGold,
    maxDays,
    entries,
  };
}

export function createArmyTemplate(
  name: string,
  counts: Partial<Record<UnitType, number>>,
  nowMs = Date.now()
): ArmyTemplate | null {
  const trimmed = name.trim().slice(0, 36);
  if (!trimmed) return null;
  const clean = normalizeArmyTemplateCounts(counts);
  if (Object.keys(clean).length === 0) return null;
  return {
    id: `tpl_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    counts: clean,
    isStarter: false,
    createdAt: nowMs,
  };
}

/**
 * Creates a custom Army Composition referencing exact custom UnitTemplate IDs
 * while also storing derived legacy `counts` for backward compatibility.
 */
export function createCustomArmyTemplate(params: {
  name: string;
  templateCounts: Record<string, number>;
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'>;
  gameMode?: GameModeId;
  nowMs?: number;
}): ArmyTemplate | null {
  const { name, templateCounts, nation, gameMode = 'EMPIRES_1440', nowMs = Date.now() } = params;
  const trimmed = name.trim().slice(0, 36);
  if (!trimmed) return null;

  const cleanTemplateCounts = normalizeCustomTemplateCounts(templateCounts);
  const allTemplates = ensureNationUnitTemplates(nation, gameMode);
  const byId = new Map(allTemplates.map((t) => [t.id, t]));

  const derivedCounts: Partial<Record<UnitType, number>> = {};
  const validTemplateCounts: Record<string, number> = {};

  for (const [tplId, count] of Object.entries(cleanTemplateCounts)) {
    const tpl = byId.get(tplId);
    if (!tpl || tpl.category === 'naval') continue;
    validTemplateCounts[tpl.id] = count;
    const legacyKey: UnitType =
      tpl.legacyUnitType || (tpl.category === 'tank' ? 'armor' : 'infantry');
    derivedCounts[legacyKey] = (derivedCounts[legacyKey] || 0) + count;
  }

  if (Object.keys(validTemplateCounts).length === 0) return null;

  return {
    id: `tpl_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    counts: derivedCounts,
    templateCounts: validTemplateCounts,
    isStarter: false,
    createdAt: nowMs,
  };
}

export function sanitizeStoredArmyTemplates(raw: unknown): ArmyTemplate[] {
  if (!Array.isArray(raw)) return [];
  const valid: ArmyTemplate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
    const name = rec.name.trim().slice(0, 36);
    if (!name) continue;
    const counts =
      rec.counts && typeof rec.counts === 'object'
        ? normalizeArmyTemplateCounts(rec.counts as Partial<Record<UnitType, number>>)
        : {};
    const templateCounts =
      rec.templateCounts && typeof rec.templateCounts === 'object'
        ? normalizeCustomTemplateCounts(rec.templateCounts as Record<string, number>)
        : undefined;
    const hasTemplateCounts = Boolean(templateCounts && Object.keys(templateCounts).length > 0);
    if (Object.keys(counts).length === 0 && !hasTemplateCounts) continue;
    valid.push({
      id: rec.id,
      name,
      counts,
      ...(hasTemplateCounts ? { templateCounts } : {}),
      isStarter: false,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
    });
  }
  return valid.slice(0, 24);
}
