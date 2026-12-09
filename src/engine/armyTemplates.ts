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

export interface ArmyTemplate {
  id: string;
  name: string;
  /** Number of 1,000-troop regiments per unit type */
  counts: Partial<Record<UnitType, number>>;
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
    if (Object.keys(counts).length === 0) continue;
    valid.push({
      id: rec.id,
      name,
      counts,
      isStarter: false,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
    });
  }
  return valid.slice(0, 24);
}
