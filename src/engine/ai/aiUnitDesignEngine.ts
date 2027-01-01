import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
  UnitEquipmentModuleDef,
  UnitEquipmentSlotKey,
  UnitTemplate,
  UnitTemplateCategory,
  UnitEraGroup,
} from '../../types/game';
import {
  UNIT_CATEGORY_META,
  getModulesForCategoryAndSlot,
  isEquipmentModuleUnlocked,
  resolveUnitEraGroup,
} from '../../data/unitEquipmentCatalog';
import { UNIT_VISUAL_ENTRIES, getDefaultUnitVisualId } from '../../data/unitVisualMeta';
import { createSingleUnitComposition } from '../core/unitHelpers';
import {
  deductResourcesAtomic,
  getNationResourceSnapshot,
} from '../strategicEquipmentEconomy';
import {
  createUnitTemplateSnapshot,
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
} from '../unitTemplates';
import {
  resolveDefaultLegacyUnitType,
  resolveDefaultNavalClass,
} from '../unitTemplateSanitizer';
import {
  computeMaxAffordableTemplateBatches,
  scaleResourceBundleSafe,
} from '../customRecruitmentEngine';

/** Mobile CPU/RAM guardrail: max templates per category for AI nations */
export const AI_MAX_TEMPLATES_PER_CATEGORY = 2;
/** Throttle interval (ticks) between periodic AI design passes when no new tech unlocked */
export const AI_UNIT_DESIGN_INTERVAL_TICKS = 35;

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getShortNationPrefix(nationName: string): string {
  const clean = (nationName || 'Devlet')
    .replace(/^★\s*/, '')
    .replace(/\b(İmparatorluğu|Krallığı|Cumhuriyeti|Devleti|Prensliği|Hanlığı|Sultanlığı|Federasyonu|Birliği)\b/gi, '')
    .trim();
  const firstWord = (clean.split(/\s+/)[0] || clean || 'Ulusal').slice(0, 14);
  return firstWord || 'Ulusal';
}

const INFANTRY_ERA_TITLES: Record<UnitEraGroup, readonly [string, string]> = {
  EARLY: ['Yeniçeri Piyadesi', 'Muhafız Alayı'],
  INDUSTRIAL: ['Nizami Tüfekçi', 'Hücum Piyadesi'],
  INTERWAR: ['Hat Piyadesi', 'Taarruz Piyadesi'],
  MODERN: ['Mekanize Piyade', 'Komando Tugayı'],
};

const TANK_ERA_TITLES: Record<UnitEraGroup, readonly [string, string]> = {
  EARLY: ['Ağır Süvari', 'Zırhlı Akıncı'],
  INDUSTRIAL: ['Zırhlı Keşif', 'Ağır Zırhlı'],
  INTERWAR: ['Orta Tank', 'Ağır Taarruz Tankı'],
  MODERN: ['Ana Muharebe Tankı', 'Ağır Zırhlı Tank'],
};

const NAVAL_ERA_TITLES: Record<UnitEraGroup, readonly [string, string]> = {
  EARLY: ['Kalyon Filosu', 'Kadırga Akıncısı'],
  INDUSTRIAL: ['Zırhlı Fırkateyn', 'Kruvazör Filosu'],
  INTERWAR: ['Dretnot Zırhlısı', 'Muhrip Filosu'],
  MODERN: ['Füze Fırkateyni', 'Hücum Destroyeri'],
};

export function generateAiTemplateName(params: {
  nation: Pick<Nation, 'id' | 'name'>;
  category: UnitTemplateCategory;
  eraGroup: UnitEraGroup;
  variantIndex: 0 | 1;
}): string {
  const { nation, category, eraGroup, variantIndex } = params;
  const prefix = getShortNationPrefix(nation.name);
  const table =
    category === 'infantry'
      ? INFANTRY_ERA_TITLES
      : category === 'tank'
      ? TANK_ERA_TITLES
      : NAVAL_ERA_TITLES;
  const roleName = table[eraGroup][variantIndex];
  const full = `${prefix} ${roleName}`.trim();
  return full.length <= 32 ? full : roleName;
}

/**
 * Picks an era-appropriate oil-painting visual ID for an AI nation's custom template.
 */
export function pickAiEraOilPaintingVisual(params: {
  nationId: string;
  category: UnitTemplateCategory;
  eraGroup: UnitEraGroup;
  variantIndex: 0 | 1;
}): string {
  const { nationId, category, eraGroup, variantIndex } = params;
  const matchingEra = UNIT_VISUAL_ENTRIES.filter(
    (v) => v.category === category && v.era === eraGroup
  );
  const pool =
    matchingEra.length > 0
      ? matchingEra
      : UNIT_VISUAL_ENTRIES.filter((v) => v.category === category);
  if (pool.length === 0) return getDefaultUnitVisualId(category, 'EMPIRES_1440');
  const idx = (stableHash(`${nationId}:${category}:${eraGroup}`) + variantIndex * 2) % pool.length;
  return pool[idx].id;
}

function pickBestUnlockedModuleForSlot(params: {
  category: UnitTemplateCategory;
  slot: UnitEquipmentSlotKey;
  nation: Pick<Nation, 'unlockedTechs'>;
  gameMode: GameModeId | string;
  preferHeavy: boolean;
}): UnitEquipmentModuleDef | undefined {
  const { category, slot, nation, gameMode, preferHeavy } = params;
  const all = getModulesForCategoryAndSlot(category, slot);
  const unlocked = all.filter((m) => isEquipmentModuleUnlocked(m, nation, gameMode));
  const candidates = unlocked.length > 0 ? unlocked : all;
  if (candidates.length === 0) return undefined;

  return [...candidates].sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier;
    if (preferHeavy) {
      const heavyScoreA = (a.statMods.attack || 0) + (a.statMods.armor || 0) + (a.statMods.hullHp || 0) * 0.2;
      const heavyScoreB = (b.statMods.attack || 0) + (b.statMods.armor || 0) + (b.statMods.hullHp || 0) * 0.2;
      if (heavyScoreB !== heavyScoreA) return heavyScoreB - heavyScoreA;
    } else {
      const costA = (a.costMods.gold || 0) + (a.costMods.oil || 0) * 4 + (a.costMods.tankParts || 0) * 3;
      const costB = (b.costMods.gold || 0) + (b.costMods.oil || 0) * 4 + (b.costMods.tankParts || 0) * 3;
      if (costA !== costB) return costA - costB;
    }
    return a.id.localeCompare(b.id);
  })[0];
}

function buildBestSlotsForCategory(params: {
  category: UnitTemplateCategory;
  nation: Pick<Nation, 'unlockedTechs'>;
  gameMode: GameModeId | string;
  preferHeavy: boolean;
}): Record<string, string> {
  const { category, nation, gameMode, preferHeavy } = params;
  const meta = UNIT_CATEGORY_META[category];
  const slots: Record<string, string> = {};
  for (const slot of meta.slots) {
    const picked = pickBestUnlockedModuleForSlot({
      category,
      slot,
      nation,
      gameMode,
      preferHeavy,
    });
    if (picked) slots[slot] = picked.id;
  }
  return slots;
}

function areSlotsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function inferEffectiveEraGroup(
  nation: Pick<Nation, 'unlockedTechs'>,
  gameMode: GameModeId | string
): UnitEraGroup {
  const baseEra = resolveUnitEraGroup(gameMode);
  const techCount = (nation.unlockedTechs || []).length;
  if (baseEra === 'MODERN' || techCount >= 22) return 'MODERN';
  if (baseEra === 'INTERWAR' || techCount >= 14) return 'INTERWAR';
  if (baseEra === 'INDUSTRIAL' || techCount >= 7) return 'INDUSTRIAL';
  return 'EARLY';
}

export interface AiUnitDesignResult {
  nation: Nation;
  changed: boolean;
}

/**
 * Throttled autonomous AI unit designer.
 * - Triggers ONLY on tech unlock, initial setup, or once per `AI_UNIT_DESIGN_INTERVAL_TICKS`.
 * - Generates country/era-fitting Turkish custom template names & era-appropriate oil-painting visuals.
 * - Upgrades existing AI templates in-place when better tech unlocks.
 * - Enforces strict template cap (`AI_MAX_TEMPLATES_PER_CATEGORY = 2`) for mobile CPU/RAM performance.
 */
export function runAiAutonomousUnitDesignPass(params: {
  nation: Nation;
  gameMode: GameModeId;
  tick: number;
  forceOnTechUnlock?: boolean;
}): AiUnitDesignResult {
  const { nation, gameMode, tick, forceOnTechUnlock = false } = params;
  if (nation.isEliminated) return { nation, changed: false };

  const existingRaw = Array.isArray(nation.unitTemplates) ? nation.unitTemplates : [];
  const hasAnyCustom = existingRaw.some((t) => !t.isBuiltIn);
  const lastUpdatedTick = existingRaw.reduce(
    (maxT, t) => Math.max(maxT, t.updatedAtTick || 0),
    0
  );

  // Throttle check for mobile performance
  if (
    hasAnyCustom &&
    !forceOnTechUnlock &&
    tick > 0 &&
    tick - lastUpdatedTick < AI_UNIT_DESIGN_INTERVAL_TICKS
  ) {
    return { nation, changed: false };
  }

  const eraGroup = inferEffectiveEraGroup(nation, gameMode);
  const current = ensureNationUnitTemplates(nation, gameMode);
  const isAggressive =
    nation.aiPersonality === 'CONQUEROR' || nation.aiPersonality === 'REVANCHIST';
  const stock = getNationResourceSnapshot({
    nation,
    territories: {},
    gameMode,
  });

  const nextTemplates: UnitTemplate[] = [];
  let changed = !hasAnyCustom;

  const categories: UnitTemplateCategory[] = ['infantry', 'tank', 'naval'];
  for (const cat of categories) {
    const catList = current.filter((t) => t.category === cat);
    const primaryExisting =
      catList.find((t) => !t.isBuiltIn && t.isDefault) ||
      catList.find((t) => !t.isBuiltIn) ||
      catList.find((t) => t.isDefault) ||
      catList[0];

    const bestPrimarySlots = buildBestSlotsForCategory({
      category: cat,
      nation,
      gameMode,
      preferHeavy: cat === 'tank' && isAggressive,
    });
    const desiredName = generateAiTemplateName({
      nation,
      category: cat,
      eraGroup,
      variantIndex: 0,
    });
    const desiredVisual = pickAiEraOilPaintingVisual({
      nationId: nation.id,
      category: cat,
      eraGroup,
      variantIndex: 0,
    });

    if (primaryExisting && !primaryExisting.isBuiltIn) {
      const needsUpgrade =
        !areSlotsEqual(primaryExisting.slots, bestPrimarySlots) ||
        primaryExisting.iconKey !== desiredVisual;
      if (needsUpgrade) {
        changed = true;
        nextTemplates.push({
          ...primaryExisting,
          name: desiredName,
          slots: bestPrimarySlots,
          version: (primaryExisting.version || 1) + 1,
          isDefault: true,
          isBuiltIn: false,
          iconKey: desiredVisual,
          legacyUnitType: resolveDefaultLegacyUnitType(cat, bestPrimarySlots),
          navalShipClass:
            cat === 'naval' ? resolveDefaultNavalClass(bestPrimarySlots) : undefined,
          updatedAtTick: tick,
        });
      } else {
        nextTemplates.push({ ...primaryExisting, isDefault: true });
      }
    } else {
      changed = true;
      nextTemplates.push({
        id: `ai_tpl_${nation.id}_${cat}_v1`,
        category: cat,
        name: desiredName,
        slots: bestPrimarySlots,
        version: 1,
        isDefault: true,
        isBuiltIn: false,
        iconKey: desiredVisual,
        legacyUnitType: resolveDefaultLegacyUnitType(cat, bestPrimarySlots),
        navalShipClass:
          cat === 'naval' ? resolveDefaultNavalClass(bestPrimarySlots) : undefined,
        updatedAtTick: tick,
      });
    }

    // Optional specialized second template (capped at AI_MAX_TEMPLATES_PER_CATEGORY = 2)
    const shouldHaveHeavyVariant =
      AI_MAX_TEMPLATES_PER_CATEGORY >= 2 &&
      cat === 'tank' &&
      isAggressive &&
      (stock.oil >= 25 || (nation.unlockedTechs?.length || 0) >= 8);

    if (shouldHaveHeavyVariant) {
      const secondaryExisting = catList.find(
        (t) => !t.isBuiltIn && t.id !== nextTemplates[nextTemplates.length - 1].id
      );
      const heavySlots = buildBestSlotsForCategory({
        category: 'tank',
        nation,
        gameMode,
        preferHeavy: true,
      });
      const heavyName = generateAiTemplateName({
        nation,
        category: 'tank',
        eraGroup,
        variantIndex: 1,
      });
      const heavyVisual = pickAiEraOilPaintingVisual({
        nationId: nation.id,
        category: 'tank',
        eraGroup,
        variantIndex: 1,
      });
      if (secondaryExisting) {
        const needsUp =
          !areSlotsEqual(secondaryExisting.slots, heavySlots) ||
          secondaryExisting.iconKey !== heavyVisual;
        if (needsUp) {
          changed = true;
          nextTemplates.push({
            ...secondaryExisting,
            name: heavyName,
            slots: heavySlots,
            version: (secondaryExisting.version || 1) + 1,
            isDefault: false,
            isBuiltIn: false,
            iconKey: heavyVisual,
            legacyUnitType: resolveDefaultLegacyUnitType('tank', heavySlots),
            updatedAtTick: tick,
          });
        } else {
          nextTemplates.push({ ...secondaryExisting, isDefault: false });
        }
      } else {
        changed = true;
        nextTemplates.push({
          id: `ai_tpl_${nation.id}_tank_heavy`,
          category: 'tank',
          name: heavyName,
          slots: heavySlots,
          version: 1,
          isDefault: false,
          isBuiltIn: false,
          iconKey: heavyVisual,
          legacyUnitType: resolveDefaultLegacyUnitType('tank', heavySlots),
          updatedAtTick: tick,
        });
      }
    }
  }

  if (!changed) return { nation, changed: false };
  return {
    nation: {
      ...nation,
      unitTemplates: nextTemplates,
    },
    changed: true,
  };
}

export interface AiTemplateRecruitmentOutcome {
  ok: boolean;
  nextNation: Nation;
  queuedItem?: QueuedArmyRecruitment;
  usedFallbackToInfantry: boolean;
  templateUsed?: UnitTemplate;
  batchesRecruited: number;
}

/**
 * Selects and atomically recruits an AI nation's custom unit template following the
 * EXACT same multi-resource cost rules as the player (`deductResourcesAtomic`).
 * Safe fallback: if the AI prefers Tank but lacks Oil or Tank Parts, it automatically
 * falls back to an affordable Infantry template instead of stalling or crashing.
 */
export function recruitAiCustomLandTemplate(params: {
  nation: Nation;
  targetProvince: Territory;
  desiredBatches: number;
  preferTank: boolean;
  spendableTreasuryLimit?: number;
  territories: Record<string, Territory>;
  ownedTerritories?: Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  queueIdPrefix: string;
}): AiTemplateRecruitmentOutcome {
  const {
    nation,
    targetProvince,
    desiredBatches,
    preferTank,
    spendableTreasuryLimit,
    territories,
    ownedTerritories,
    relations,
    wars,
    gameMode,
    tick,
    queueIdPrefix,
  } = params;

  const safeDesired = Math.max(1, Math.min(8, Math.floor(desiredBatches)));
  const tankTemplates = getRecruitableTemplatesForCategory(nation, 'tank', gameMode);
  const infTemplates = getRecruitableTemplatesForCategory(nation, 'infantry', gameMode);

  const orderedCandidates: Array<{ tpl: UnitTemplate; isFallback: boolean }> = [];
  if (preferTank) {
    for (const t of tankTemplates) orderedCandidates.push({ tpl: t, isFallback: false });
    for (const t of infTemplates) orderedCandidates.push({ tpl: t, isFallback: true });
  } else {
    for (const t of infTemplates) orderedCandidates.push({ tpl: t, isFallback: false });
    for (const t of tankTemplates) orderedCandidates.push({ tpl: t, isFallback: false });
  }

  const terrScope = ownedTerritories ?? territories;
  const fullAvailable = getNationResourceSnapshot({
    nation,
    territories: terrScope,
    wars,
    gameMode,
  });

  // Respect spendable treasury reserve if provided (AI keeps money for buildings/research)
  const hasSpendCap =
    typeof spendableTreasuryLimit === 'number' && Number.isFinite(spendableTreasuryLimit);
  const budgetNation: Nation = hasSpendCap
    ? { ...nation, treasury: Math.max(0, Math.min(nation.treasury, spendableTreasuryLimit)) }
    : nation;
  const budgetAvailable = hasSpendCap
    ? { ...fullAvailable, gold: Math.max(0, Math.min(fullAvailable.gold, Math.round(spendableTreasuryLimit))) }
    : fullAvailable;

  for (const cand of orderedCandidates) {
    const stats = resolveUnitTemplateStats(cand.tpl, nation, gameMode, targetProvince);
    if (!stats.isFullyUnlocked) continue;

    const affordability = computeMaxAffordableTemplateBatches({
      template: cand.tpl,
      nation: budgetNation,
      territory: targetProvince,
      territories: terrScope,
      relations,
      wars,
      gameMode,
      maxCap: safeDesired,
      precomputedAvailable: budgetAvailable,
    });
    const batches = Math.min(safeDesired, affordability.maxBatches);
    if (batches < 1) continue;

    const totalCost = scaleResourceBundleSafe(stats.unitCost, batches);
    const deduction = deductResourcesAtomic({
      nation,
      cost: totalCost,
      territories: terrScope,
      relations,
      wars,
      gameMode,
      precomputedAvailable: fullAvailable,
    });
    if (!deduction.ok || !deduction.nextNation) continue;

    const legacyType =
      cand.tpl.legacyUnitType || (cand.tpl.category === 'tank' ? 'armor' : 'infantry');
    const troops = batches * 1000;
    const totalDays = Math.max(
      1,
      stats.buildDays * (batches > 1 ? Math.ceil(Math.sqrt(batches)) : 1)
    );
    const snapshot = createUnitTemplateSnapshot(cand.tpl, stats);
    const queuedItem: QueuedArmyRecruitment = {
      id: `${queueIdPrefix}_${tick}_${targetProvince.id}`,
      unitType: legacyType,
      unitMode: legacyType,
      label: cand.tpl.name,
      troops,
      units: createSingleUnitComposition(legacyType, troops),
      progressDays: 0,
      totalDays,
      startedTick: tick,
      goldCost: deduction.deducted.gold,
      paidResources: deduction.deducted,
      templateId: cand.tpl.id,
      templateVersion: cand.tpl.version,
      templateSnapshot: snapshot,
    };

    return {
      ok: true,
      nextNation: deduction.nextNation,
      queuedItem,
      usedFallbackToInfantry: cand.isFallback && cand.tpl.category === 'infantry',
      templateUsed: cand.tpl,
      batchesRecruited: batches,
    };
  }

  return {
    ok: false,
    nextNation: nation,
    usedFallbackToInfantry: false,
    batchesRecruited: 0,
  };
}
