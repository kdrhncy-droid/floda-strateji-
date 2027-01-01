import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  ResolvedUnitTemplateStats,
  ResourceBundle,
  Territory,
  UnitTemplate,
} from '../types/game';
import {
  createEmptyResourceBundle,
  getNationResourceSnapshot,
  normalizeResourceBundle,
  type StrategicResourceKey,
} from './strategicEquipmentEconomy';
import {
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
  resolveUnitTemplateStats,
} from './unitTemplates';

export interface ResourceLabelMeta {
  key: StrategicResourceKey;
  label: string;
  shortLabel: string;
}

export const RESOURCE_META_ORDER: readonly ResourceLabelMeta[] = [
  { key: 'gold', label: 'Altın', shortLabel: 'Altın' },
  { key: 'manpower', label: 'İnsan Gücü', shortLabel: 'İG' },
  { key: 'weapons', label: 'Silah Teçhizatı', shortLabel: 'Silah' },
  { key: 'oil', label: 'Petrol', shortLabel: 'Petrol' },
  { key: 'tankParts', label: 'Tank Parçası', shortLabel: 'Tank P.' },
  { key: 'navalParts', label: 'Deniz Parçası', shortLabel: 'Deniz P.' },
];

export const RESOURCE_META_BY_KEY: Record<StrategicResourceKey, ResourceLabelMeta> =
  RESOURCE_META_ORDER.reduce((acc, item) => {
    acc[item.key] = item;
    return acc;
  }, {} as Record<StrategicResourceKey, ResourceLabelMeta>);

export interface ResourceRequirementRow {
  key: StrategicResourceKey;
  label: string;
  shortLabel: string;
  required: number;
  available: number;
  isSufficient: boolean;
  deficit: number;
}

export interface MaxAffordableTemplateResult {
  perBatchCost: ResourceBundle;
  available: ResourceBundle;
  maxBatches: number;
  goldAllowsBatches: number;
  limitingResourceKey: StrategicResourceKey | null;
  limitingResourceLabel: string | null;
  bottleneckNoteTr: string | null;
}

export interface BatchTemplatePlanEntry {
  template: UnitTemplate;
  stats: ResolvedUnitTemplateStats;
  batches: number;
  troops: number;
  cost: ResourceBundle;
  days: number;
}

export interface BatchTemplateBottleneckInfo {
  limitingResourceKey: StrategicResourceKey;
  limitingResourceLabel: string;
  requestedBatches: number;
  maxAffordableBatches: number;
  goldAllowsBatches: number;
  cappedTemplateCounts: Record<string, number>;
  noteTr: string;
}

export interface BatchTemplatePlan {
  entries: BatchTemplatePlanEntry[];
  totalBatches: number;
  totalTroops: number;
  maxDays: number;
  totalCost: ResourceBundle;
  available: ResourceBundle;
  resourceRows: ResourceRequirementRow[];
  canAffordAll: boolean;
  hasLockedTemplates: boolean;
  bottleneck: BatchTemplateBottleneckInfo | null;
}

export interface DynamicBulkPreset {
  id: string;
  presetKind: 'MIXED' | 'TEMPLATE';
  label: string;
  subtitle: string;
  iconKey: string;
  category: 'mixed' | 'infantry' | 'tank';
  templateCountsPerCity: Record<string, number>;
}

export function scaleResourceBundleSafe(
  unitCost: ResourceBundle,
  multiplier: number
): ResourceBundle {
  const safeMult = Math.max(0, Number.isFinite(multiplier) ? multiplier : 0);
  return normalizeResourceBundle({
    gold: Math.round(unitCost.gold * safeMult),
    manpower: Math.round(unitCost.manpower * safeMult),
    weapons: Math.round(unitCost.weapons * safeMult),
    oil: Math.round(unitCost.oil * safeMult),
    tankParts: Math.round(unitCost.tankParts * safeMult),
    navalParts: Math.round(unitCost.navalParts * safeMult),
  });
}

export function addResourceBundles(
  a: ResourceBundle,
  b: ResourceBundle
): ResourceBundle {
  return normalizeResourceBundle({
    gold: a.gold + b.gold,
    manpower: a.manpower + b.manpower,
    weapons: a.weapons + b.weapons,
    oil: a.oil + b.oil,
    tankParts: a.tankParts + b.tankParts,
    navalParts: a.navalParts + b.navalParts,
  });
}

export function getNationAvailableResourceBundle(params: {
  nation: Nation;
  territories?: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId;
}): ResourceBundle {
  const { nation, territories = {}, relations, wars, gameMode = 'EMPIRES_1440' } = params;
  return getNationResourceSnapshot({
    nation,
    territories,
    relations,
    wars,
    gameMode,
  });
}

export function buildResourceRequirementRows(
  cost: ResourceBundle,
  available: ResourceBundle
): ResourceRequirementRow[] {
  const rows: ResourceRequirementRow[] = [];
  for (const meta of RESOURCE_META_ORDER) {
    const req = Math.max(0, Math.round(cost[meta.key] || 0));
    if (req <= 0) continue;
    const avail = Math.max(0, Math.floor(available[meta.key] || 0));
    rows.push({
      key: meta.key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      required: req,
      available: avail,
      isSufficient: avail >= req,
      deficit: Math.max(0, req - avail),
    });
  }
  return rows;
}

/**
 * Computes active recruitable land templates (infantry + tank) for a nation.
 */
export function getActiveLandTemplatesForNation(
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'> | null | undefined,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): UnitTemplate[] {
  const inf = getRecruitableTemplatesForCategory(nation, 'infantry', gameMode);
  const tanks = getRecruitableTemplatesForCategory(nation, 'tank', gameMode);
  return [...inf, ...tanks];
}

/**
 * Computes the exact maximum number of batches affordable for a single template,
 * explicitly identifying the exact bottleneck resource (e.g. Oil limits Tanks to 3 even if Gold allows 10).
 */
export function computeMaxAffordableTemplateBatches(params: {
  template: UnitTemplate;
  nation: Nation;
  territory?: Pick<Territory, 'buildings'> | null;
  territories?: Record<string, Territory> | Territory[];
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId;
  maxCap?: number;
  precomputedAvailable?: ResourceBundle;
}): MaxAffordableTemplateResult {
  const {
    template,
    nation,
    territory,
    territories,
    relations,
    wars,
    gameMode = 'EMPIRES_1440',
    maxCap = 50,
    precomputedAvailable,
  } = params;

  const stats = resolveUnitTemplateStats(template, nation, gameMode, territory);
  const perBatchCost = stats.unitCost;
  const available =
    precomputedAvailable ??
    getNationAvailableResourceBundle({
      nation,
      territories,
      relations,
      wars,
      gameMode,
    });

  let maxBatches = maxCap;
  let limitingResourceKey: StrategicResourceKey | null = null;
  const goldAllowsBatches =
    perBatchCost.gold > 0
      ? Math.min(maxCap, Math.floor(available.gold / perBatchCost.gold))
      : maxCap;

  for (const meta of RESOURCE_META_ORDER) {
    const req = perBatchCost[meta.key] || 0;
    if (req <= 0) continue;
    const allows = Math.floor((available[meta.key] || 0) / req);
    if (allows < maxBatches) {
      maxBatches = allows;
      limitingResourceKey = meta.key;
    }
  }

  maxBatches = Math.max(0, Math.min(maxCap, maxBatches));
  const limitingResourceLabel = limitingResourceKey
    ? RESOURCE_META_BY_KEY[limitingResourceKey].label
    : null;

  let bottleneckNoteTr: string | null = null;
  if (limitingResourceKey && maxBatches < maxCap) {
    if (limitingResourceKey !== 'gold' && goldAllowsBatches > maxBatches) {
      bottleneckNoteTr = `${limitingResourceLabel} sınırı: en fazla ${maxBatches} adet (Altın ${goldAllowsBatches} adede yetiyor)`;
    } else if (maxBatches === 0) {
      bottleneckNoteTr = `${limitingResourceLabel} yetersiz`;
    } else {
      bottleneckNoteTr = `${limitingResourceLabel} sınırı: en fazla ${maxBatches} adet`;
    }
  }

  return {
    perBatchCost,
    available,
    maxBatches,
    goldAllowsBatches,
    limitingResourceKey,
    limitingResourceLabel,
    bottleneckNoteTr,
  };
}

/**
 * Evaluates a multi-template batch plan (Bulk Recruit or Army Builder composition):
 * calculates combined multi-resource cost, per-resource Required vs. Available rows,
 * and exact bottleneck capping when the player can only afford a partial batch.
 */
export function computeBatchTemplatePlan(params: {
  templateCounts: Record<string, number>;
  nation: Nation;
  territory?: Pick<Territory, 'buildings'> | null;
  territories?: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  gameMode?: GameModeId;
}): BatchTemplatePlan {
  const {
    templateCounts,
    nation,
    territory,
    territories,
    relations,
    wars,
    gameMode = 'EMPIRES_1440',
  } = params;

  const allTemplates = ensureNationUnitTemplates(nation, gameMode);
  const byId = new Map<string, UnitTemplate>(allTemplates.map((t) => [t.id, t]));
  const available = getNationAvailableResourceBundle({
    nation,
    territories,
    relations,
    wars,
    gameMode,
  });

  const entries: BatchTemplatePlanEntry[] = [];
  let totalCost = createEmptyResourceBundle();
  let totalBatches = 0;
  let totalTroops = 0;
  let maxDays = 0;
  let hasLockedTemplates = false;

  for (const [templateId, rawCount] of Object.entries(templateCounts)) {
    const batches = Math.max(0, Math.min(50, Math.floor(Number(rawCount) || 0)));
    if (batches <= 0) continue;
    const tpl = byId.get(templateId);
    if (!tpl || tpl.category === 'naval') continue;
    const stats = resolveUnitTemplateStats(tpl, nation, gameMode, territory);
    if (!stats.isFullyUnlocked) hasLockedTemplates = true;
    const cost = scaleResourceBundleSafe(stats.unitCost, batches);
    const days = Math.max(
      1,
      stats.buildDays * (batches > 1 ? Math.ceil(Math.sqrt(batches)) : 1)
    );
    const troops = batches * 1000;

    entries.push({
      template: tpl,
      stats,
      batches,
      troops,
      cost,
      days,
    });
    totalCost = addResourceBundles(totalCost, cost);
    totalBatches += batches;
    totalTroops += troops;
    if (days > maxDays) maxDays = days;
  }

  const resourceRows = buildResourceRequirementRows(totalCost, available);
  const canAffordAll =
    entries.length > 0 &&
    !hasLockedTemplates &&
    resourceRows.every((r) => r.isSufficient);

  let bottleneck: BatchTemplateBottleneckInfo | null = null;
  if (entries.length > 0 && !canAffordAll) {
    // Identify tightest ratio among required resources
    let tightestRatio = 1;
    let limitingKey: StrategicResourceKey = 'gold';
    for (const row of resourceRows) {
      if (row.required <= 0) continue;
      const ratio = row.available / row.required;
      if (ratio < tightestRatio) {
        tightestRatio = ratio;
        limitingKey = row.key;
      }
    }

    // Compute exact integer capped counts affordable with current stockpiles
    const cappedCounts: Record<string, number> = {};
    const remaining: ResourceBundle = { ...available };
    let maxAffordableBatches = 0;

    // First try proportional scaling for multi-unit mixes
    const ratioForCap = Math.max(0, Math.min(1, tightestRatio));
    for (const entry of entries) {
      let target = Math.floor(entry.batches * ratioForCap);
      while (target > 0) {
        const testCost = scaleResourceBundleSafe(entry.stats.unitCost, target);
        const fits = RESOURCE_META_ORDER.every(
          (m) => remaining[m.key] >= testCost[m.key]
        );
        if (fits) break;
        target -= 1;
      }
      if (target > 0) {
        const usedCost = scaleResourceBundleSafe(entry.stats.unitCost, target);
        for (const m of RESOURCE_META_ORDER) {
          remaining[m.key] = Math.max(0, remaining[m.key] - usedCost[m.key]);
        }
        cappedCounts[entry.template.id] = target;
        maxAffordableBatches += target;
      }
    }

    // Greedily fill any leftover unit-by-unit up to requested count
    for (const entry of entries) {
      let cur = cappedCounts[entry.template.id] || 0;
      while (cur < entry.batches) {
        const unitCost = entry.stats.unitCost;
        const fits = RESOURCE_META_ORDER.every(
          (m) => remaining[m.key] >= unitCost[m.key]
        );
        if (!fits) break;
        for (const m of RESOURCE_META_ORDER) {
          remaining[m.key] = Math.max(0, remaining[m.key] - unitCost[m.key]);
        }
        cur += 1;
        cappedCounts[entry.template.id] = cur;
        maxAffordableBatches += 1;
      }
    }

    const avgGoldPerBatch = totalBatches > 0 ? totalCost.gold / totalBatches : 0;
    const goldAllowsBatches =
      avgGoldPerBatch > 0
        ? Math.min(totalBatches, Math.floor(available.gold / avgGoldPerBatch))
        : totalBatches;

    const limitingLabel = RESOURCE_META_BY_KEY[limitingKey].label;
    const noteTr =
      limitingKey !== 'gold' && goldAllowsBatches > maxAffordableBatches
        ? `${limitingLabel} sınırı: en fazla ${maxAffordableBatches}/${totalBatches} birlik basılabilir (Altın ${goldAllowsBatches} birliğe yetiyor)`
        : `${limitingLabel} sınırı: en fazla ${maxAffordableBatches}/${totalBatches} birlik karşılanabilir`;

    bottleneck = {
      limitingResourceKey: limitingKey,
      limitingResourceLabel: limitingLabel,
      requestedBatches: totalBatches,
      maxAffordableBatches,
      goldAllowsBatches,
      cappedTemplateCounts: cappedCounts,
      noteTr,
    };
  }

  return {
    entries,
    totalBatches,
    totalTroops,
    maxDays,
    totalCost,
    available,
    resourceRows,
    canAffordAll,
    hasLockedTemplates,
    bottleneck,
  };
}

/**
 * Builds dynamic Bulk Recruitment presets directly from the player's active custom templates
 * (e.g. showing "Pro Tank" + its chosen oil-painting icon instead of generic "Tank").
 */
export function resolveBulkPresetsForNation(
  nation: Pick<Nation, 'unlockedTechs' | 'unitTemplates'> | null | undefined,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): DynamicBulkPreset[] {
  const infTemplates = getRecruitableTemplatesForCategory(nation, 'infantry', gameMode);
  const tankTemplates = getRecruitableTemplatesForCategory(nation, 'tank', gameMode);
  const primaryInf = infTemplates[0];
  const primaryTank = tankTemplates[0];

  const presets: DynamicBulkPreset[] = [];

  if (primaryInf && primaryTank) {
    presets.push({
      id: 'MIXED',
      presetKind: 'MIXED',
      label: 'Karma Ordu',
      subtitle: `${primaryInf.name} + ${primaryTank.name}`,
      iconKey: primaryTank.iconKey || primaryInf.iconKey || '',
      category: 'mixed',
      templateCountsPerCity: {
        [primaryInf.id]: 2,
        [primaryTank.id]: 1,
      },
    });
  }

  for (const tpl of infTemplates) {
    presets.push({
      id: tpl.id,
      presetKind: 'TEMPLATE',
      label: tpl.name,
      subtitle: 'Piyade / Asker',
      iconKey: tpl.iconKey || '',
      category: 'infantry',
      templateCountsPerCity: { [tpl.id]: 1 },
    });
  }

  for (const tpl of tankTemplates) {
    presets.push({
      id: tpl.id,
      presetKind: 'TEMPLATE',
      label: tpl.name,
      subtitle: 'Zırhlı / Tank',
      iconKey: tpl.iconKey || '',
      category: 'tank',
      templateCountsPerCity: { [tpl.id]: 1 },
    });
  }

  return presets;
}

export type CustomBatchRecruitScope = 'SINGLE_CITY' | 'ALL' | 'BORDER' | 'BARRACKS';
