import type {
  ActiveWar,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import type { ActiveNationalFocus } from '../types/economy';
import {
  getHistoricalFocusesForNation,
  getUniversalFocusCatalog,
  type NationalFocusBranch,
  type NationalFocusDef,
  type NationalFocusReward,
} from '../data/nationalFocusCatalog';

export interface ComputedNationFocusModifiers {
  productionMult: number;
  taxMult: number;
  tradeMult: number;
  militaryProdMult: number;
  constructionSpeedMult: number;
  buildDurationMult: number;
  supplyCapMult: number;
  combatPowerBonus: number;
  manpowerCapMult: number;
  researchMult: number;
  armyUpkeepMult: number;
}

const FOCUS_CATALOG_CACHE = new Map<string, NationalFocusDef[]>();

export function getNationalFocusCatalogForNation(
  nationId: string,
  gameMode: GameModeId = 'STANDARD_2026'
): NationalFocusDef[] {
  const cacheKey = `${gameMode}:${nationId}`;
  const cached = FOCUS_CATALOG_CACHE.get(cacheKey);
  if (cached) return cached;

  const historical = getHistoricalFocusesForNation(nationId, gameMode);
  const universal = getUniversalFocusCatalog(gameMode);

  let resolved: NationalFocusDef[];
  if (historical.length > 0) {
    const referencedByHist = new Set<string>();
    for (const h of historical) {
      for (const pid of h.prerequisites) referencedByHist.add(pid);
      if (h.prerequisiteGroups) {
        for (const grp of h.prerequisiteGroups) {
          for (const pid of grp) referencedByHist.add(pid);
        }
      }
    }
    const histTerminals = historical
      .filter((h) => !referencedByHist.has(h.id))
      .map((h) => h.id);
    const terminalIds =
      histTerminals.length > 0
        ? histTerminals
        : [historical[historical.length - 1].id];
    resolved = [
      ...historical,
      ...universal.map((f): NationalFocusDef => {
        if (f.id !== 'focus_grand_hegemony_apex' || !f.prerequisiteGroups) {
          return f;
        }
        const mergedSources: NationalFocusBranch[] = [
          'HISTORICAL',
          ...(f.crossBranchSources ?? []),
        ];
        return {
          ...f,
          prerequisites: [...terminalIds, ...f.prerequisites],
          prerequisiteGroups: [
            [...terminalIds, ...f.prerequisiteGroups[0]],
            ...f.prerequisiteGroups.slice(1),
          ],
          crossBranchSources: mergedSources,
        };
      }),
    ];
  } else {
    resolved = [...universal];
  }

  FOCUS_CATALOG_CACHE.set(cacheKey, resolved);
  return resolved;
}

export function findNationalFocusDef(
  nationId: string,
  focusId: string,
  gameMode: GameModeId = 'STANDARD_2026'
): NationalFocusDef | undefined {
  return getNationalFocusCatalogForNation(nationId, gameMode).find(
    (f) => f.id === focusId
  );
}

/**
 * Checks whether a focus is unlocked via prerequisites (supporting cross-branch
 * `prerequisiteGroups` conjunction-of-disjunctions), treasury cost, and
 * mutually-exclusive sibling choices.
 */
export function canStartNationalFocus(
  nation: Pick<Nation, 'id' | 'activeNationalFocus' | 'completedFocusIds'> & { treasury?: number },
  focusId: string,
  gameMode: GameModeId = 'STANDARD_2026',
  precomputedCatalog?: readonly NationalFocusDef[]
): { ok: boolean; reason?: string } {
  const catalog = precomputedCatalog ?? getNationalFocusCatalogForNation(nation.id, gameMode);
  const def = catalog.find((f) => f.id === focusId);
  if (!def) {
    return { ok: false, reason: 'Odak tanımı bulunamadı.' };
  }

  const completed = nation.completedFocusIds ?? [];
  if (completed.includes(focusId)) {
    return { ok: false, reason: 'Bu odak zaten tamamlandı.' };
  }

  if (nation.activeNationalFocus?.focusId === focusId) {
    return { ok: false, reason: 'Bu odak şu anda yürütülüyor.' };
  }

  if (nation.activeNationalFocus) {
    return { ok: false, reason: 'Önce aktif odak tamamlanmalıdır.' };
  }

  if (def.mutuallyExclusiveGroup) {
    const exclusiveCompleted = catalog.find(
      (other) =>
        other.id !== focusId &&
        other.mutuallyExclusiveGroup === def.mutuallyExclusiveGroup &&
        completed.includes(other.id)
    );
    if (exclusiveCompleted) {
      return {
        ok: false,
        reason: `"${exclusiveCompleted.title}" seçildiği için kilitlendi.`,
      };
    }
  }

  if (def.prerequisiteGroups && def.prerequisiteGroups.length > 0) {
    const missingGroups = def.prerequisiteGroups.filter(
      (group) => group.length > 0 && !group.some((pid) => completed.includes(pid))
    );
    if (missingGroups.length > 0) {
      const desc = missingGroups
        .map((group) =>
          group
            .map((pid) => catalog.find((f) => f.id === pid)?.title ?? pid)
            .slice(0, 2)
            .join(' veya ')
        )
        .join(' + ');
      return {
        ok: false,
        reason: `Ortak ön koşul gerekli: ${desc}`,
      };
    }
  } else if (def.prerequisites.length > 0) {
    const prereqDefs = def.prerequisites
      .map((pid) => catalog.find((f) => f.id === pid))
      .filter((x): x is NationalFocusDef => Boolean(x));
    const sharesExclusiveBranch =
      prereqDefs.length > 1 &&
      prereqDefs.every(
        (p) =>
          p.mutuallyExclusiveGroup &&
          p.mutuallyExclusiveGroup === prereqDefs[0].mutuallyExclusiveGroup
      );
    const useOrRule = Boolean(def.anyPrerequisite) || sharesExclusiveBranch;

    const satisfied = useOrRule
      ? def.prerequisites.some((pid) => completed.includes(pid))
      : def.prerequisites.every((pid) => completed.includes(pid));

    if (!satisfied) {
      const names = prereqDefs.map((p) => p.title).join(' / ');
      return {
        ok: false,
        reason: `Ön koşul gerekli: ${names}`,
      };
    }
  }

  if (
    def.upfrontTreasuryCost &&
    nation.treasury !== undefined &&
    nation.treasury < def.upfrontTreasuryCost
  ) {
    return {
      ok: false,
      reason: `Yetersiz hazine: ${def.upfrontTreasuryCost} Altın gerekli.`,
    };
  }

  return { ok: true };
}

/**
 * Returns true when the nation has no active National Focus running AND at least
 * one focus in its catalog is currently selectable (prerequisites, exclusions,
 * and upfront treasury cost satisfied).
 */
export function hasIdleAvailableNationalFocus(
  nation: (Pick<Nation, 'id' | 'activeNationalFocus' | 'completedFocusIds'> & { isEliminated?: boolean; treasury?: number }) | null | undefined,
  gameMode: GameModeId = 'STANDARD_2026'
): boolean {
  if (!nation || nation.isEliminated || nation.activeNationalFocus) return false;
  const catalog = getNationalFocusCatalogForNation(nation.id, gameMode);
  for (let i = 0; i < catalog.length; i++) {
    if (canStartNationalFocus(nation, catalog[i].id, gameMode, catalog).ok) return true;
  }
  return false;
}

export function startNationalFocusDomain(params: {
  nation: Nation;
  focusId: string;
  gameMode: GameModeId;
  tick: number;
}): { ok: boolean; reason?: string; nation: Nation; def?: NationalFocusDef } {
  const { nation, focusId, gameMode, tick } = params;
  const check = canStartNationalFocus(nation, focusId, gameMode);
  if (!check.ok) {
    return { ok: false, reason: check.reason, nation };
  }
  const def = findNationalFocusDef(nation.id, focusId, gameMode);
  if (!def) {
    return { ok: false, reason: 'Odak bulunamadı.', nation };
  }
  const nextActive: ActiveNationalFocus = {
    focusId: def.id,
    startedTick: Math.max(0, Math.floor(tick)),
    durationDays: def.durationDays,
    progressDays: 0,
  };
  const nextTreasury = def.upfrontTreasuryCost
    ? Math.max(0, Math.round(nation.treasury - def.upfrontTreasuryCost))
    : nation.treasury;

  return {
    ok: true,
    nation: {
      ...nation,
      treasury: nextTreasury,
      activeNationalFocus: nextActive,
    },
    def,
  };
}

/**
 * Computes aggregated passive modifiers from all completed focuses for a nation.
 */
export function computeNationFocusModifiers(
  nation: Pick<Nation, 'id' | 'completedFocusIds'> | null | undefined,
  gameMode: GameModeId = 'STANDARD_2026'
): ComputedNationFocusModifiers {
  const base: ComputedNationFocusModifiers = {
    productionMult: 1,
    taxMult: 1,
    tradeMult: 1,
    militaryProdMult: 1,
    constructionSpeedMult: 1,
    buildDurationMult: 1,
    supplyCapMult: 1,
    combatPowerBonus: 0,
    manpowerCapMult: 1,
    researchMult: 1,
    armyUpkeepMult: 1,
  };
  if (!nation || !nation.completedFocusIds || nation.completedFocusIds.length === 0) {
    return base;
  }

  const catalog = getNationalFocusCatalogForNation(nation.id, gameMode);
  let prodPct = 0;
  let taxPct = 0;
  let tradePct = 0;
  let milProdPct = 0;
  let constrPct = 0;
  let supplyPct = 0;
  let combatPct = 0;
  let mpCapPct = 0;
  let researchPct = 0;
  let upkeepRedPct = 0;

  for (const fid of nation.completedFocusIds) {
    const def = catalog.find((f) => f.id === fid);
    if (!def) continue;
    const b = def.passiveBonus;
    prodPct += b.productionPct ?? 0;
    taxPct += b.taxPct ?? 0;
    tradePct += b.tradePct ?? 0;
    milProdPct += b.militaryProdPct ?? 0;
    constrPct += b.constructionSpeedPct ?? 0;
    supplyPct += b.supplyCapPct ?? 0;
    combatPct += b.combatPowerPct ?? 0;
    mpCapPct += b.manpowerCapPct ?? 0;
    researchPct += b.researchPct ?? 0;
    upkeepRedPct += b.armyUpkeepReductionPct ?? 0;
  }

  return {
    productionMult: Number(Math.max(0.65, 1 + prodPct / 100).toFixed(3)),
    taxMult: Number(Math.max(0.65, 1 + taxPct / 100).toFixed(3)),
    tradeMult: Number(Math.max(0.65, 1 + tradePct / 100).toFixed(3)),
    militaryProdMult: Number(Math.max(0.65, 1 + milProdPct / 100).toFixed(3)),
    constructionSpeedMult: Number(Math.max(0.7, 1 + constrPct / 100).toFixed(3)),
    // Construction speed focuses already multiply the DAILY queue progress
    // (`dailyProvinceQueuesPhase`: civShareMult × constructionSpeedMult).
    // Applying the same pct again here as a duration multiplier would double
    // count it (totalDays ÷ (1+c) at queue time, then progress ×(1+c) each day).
    buildDurationMult: 1,
    supplyCapMult: Number(Math.max(0.7, 1 + supplyPct / 100).toFixed(3)),
    combatPowerBonus: Number(Math.max(-0.25, combatPct / 100).toFixed(3)),
    manpowerCapMult: Number(Math.max(0.75, 1 + mpCapPct / 100).toFixed(3)),
    researchMult: Number(Math.max(0.7, 1 + researchPct / 100).toFixed(3)),
    armyUpkeepMult: Number(
      Math.max(0.75, Math.min(1.25, 1 - upkeepRedPct / 100)).toFixed(3)
    ),
  };
}

/**
 * Selects a sensible next National Focus for an AI nation based on current
 * war state, equipment readiness, and personality.
 */
export function pickAiDesiredNationalFocus(params: {
  nation: Nation;
  isAtWar: boolean;
  readinessPct: number;
  gameMode: GameModeId;
  tick?: number;
}): NationalFocusDef | null {
  const { nation, isAtWar, readinessPct, gameMode, tick } = params;
  const catalog = getNationalFocusCatalogForNation(nation.id, gameMode);
  const eligible = catalog.filter(
    (f) =>
      canStartNationalFocus(nation, f.id, gameMode, catalog).ok &&
      // Historical WW2 focuses are date-gated, not merely score-penalized.
      (gameMode !== 'WW2_1934' ||
        tick === undefined ||
        f.aiPreferredMinTick === undefined ||
        tick >= f.aiPreferredMinTick)
  );
  if (eligible.length === 0) return null;

  const isWeakOrUnstable = nation.stability < 50 || nation.manpower < 5000;

  const scored = eligible.map((f) => {
    let score = 10 + (f.aiWeightBoost ?? 0);
    if (f.branch === 'HISTORICAL') score += 8;
    if (f.crossBranchSources && f.crossBranchSources.length > 0) score += 5;

    if (
      tick !== undefined &&
      f.aiPreferredMinTick !== undefined &&
      tick < f.aiPreferredMinTick
    ) {
      score -= 22;
    }

    const triggersWar = Boolean(
      f.geopolitics?.declareWarOnNationIds?.length ||
        f.geopolitics?.territorialDemands?.some((d) => d.warOnRefusal)
    );
    if ((isAtWar || isWeakOrUnstable) && (f.aiAvoidWhileAtWar || triggersWar)) {
      score -= 25;
    }

    if (isAtWar || readinessPct < 65) {
      if (f.branch === 'DOCTRINE') score += 7;
      if (f.id === 'focus_ind_arsenals' || f.branch === 'INDUSTRIAL') score += 6;
    } else if (
      nation.aiPersonality === 'CONQUEROR' ||
      nation.aiPersonality === 'REVANCHIST'
    ) {
      if (f.branch === 'DOCTRINE') score += 5;
      if (f.id === 'focus_ind_arsenals') score += 5;
      if (triggersWar && !isAtWar) score += 4;
    } else if (
      nation.aiPersonality === 'MERCHANT' ||
      nation.aiPersonality === 'DEFENDER'
    ) {
      if (
        f.branch === 'STATECRAFT' ||
        f.branch === 'NAVAL_AIR' ||
        f.id === 'focus_ind_civil_boom'
      ) {
        score += 6;
      }
      if (f.geopolitics?.signNonAggressionWithNationIds?.length) score += 4;
    } else {
      if (f.branch === 'INDUSTRIAL' || f.branch === 'NAVAL_AIR') score += 4;
    }
    const tie = (nation.id.charCodeAt(0) + f.id.length) % 3;
    return { focus: f, score: score + tie * 0.1 };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.focus ?? null;
}

export function deterministicFocusRiskRoll(
  tick: number,
  nationId: string,
  focusId: string
): number {
  let hash = (Math.floor(tick) * 2654435761) >>> 0;
  for (let i = 0; i < nationId.length; i++) {
    hash = ((hash * 31) ^ nationId.charCodeAt(i)) >>> 0;
  }
  for (let i = 0; i < focusId.length; i++) {
    hash = ((hash * 33) ^ focusId.charCodeAt(i)) >>> 0;
  }
  return hash % 100;
}

function applyRewardDelta(nation: Nation, r: Partial<NationalFocusReward>): Nation {
  return {
    ...nation,
    treasury: Math.max(0, Math.round(nation.treasury + (r.treasuryGold ?? 0))),
    equipmentLight: r.equipmentLight !== undefined ? Math.max(0, Math.round((nation.equipmentLight ?? 0) + r.equipmentLight)) : nation.equipmentLight,
    equipmentHeavy: r.equipmentHeavy !== undefined ? Math.max(0, Math.round((nation.equipmentHeavy ?? 0) + r.equipmentHeavy)) : nation.equipmentHeavy,
    manpower: Math.max(500, Math.round(nation.manpower + (r.manpower ?? 0))),
    stability: Math.max(5, Math.min(100, Math.round(nation.stability + (r.stability ?? 0)))),
    inflation: Math.max(0, Number(((nation.inflation || 0) + (r.inflationDelta ?? 0)).toFixed(2))),
    legacyPoints: Math.max(0, Number(((nation.legacyPoints ?? 0) + (r.legacyPoints ?? 0)).toFixed(2))),
    diplomacyPoints: Math.max(0, Math.min(120, Math.round((nation.diplomacyPoints || 0) + (r.diplomaticPoints ?? 0)))),
    techAdvantagePoints: (nation.techAdvantagePoints ?? 0) + (r.techAdvantagePoints ?? 0),
    aggressiveExpansion: Math.max(0, Math.round((nation.aggressiveExpansion || 0) + (r.aggressiveExpansionDelta ?? 0))),
    warExhaustion: Math.max(0, Math.min(100, Math.round((nation.warExhaustion || 0) + (r.warExhaustionDelta ?? 0)))),
    militaryAcademyTier: (nation.militaryAcademyTier ?? 0) + (r.militaryAcademyTierDelta ?? 0),
  };
}

/**
 * Advances daily progress on active National Focus for a nation, completing it
 * cleanly when `progressDays >= durationDays`, applying rewards/costs, and
 * evaluating probabilistic crisis risks.
 */
export function advanceNationDailyNationalFocus(params: {
  nation: Nation;
  ownedTerritories: Territory[];
  wars?: ActiveWar[];
  isHuman: boolean;
  gameMode: GameModeId;
  tick: number;
  riskRollOverride?: number;
}): {
  nation: Nation;
  updatedTerritory?: Territory;
  completedFocus?: NationalFocusDef;
  triggeredRisk?: { title: string; summary: string };
  changed: boolean;
} {
  const {
    nation,
    ownedTerritories,
    wars = [],
    isHuman,
    gameMode,
    tick,
    riskRollOverride,
  } = params;

  let workingNation = nation;
  let changed = false;

  // AI picks a focus automatically if idle
  if (!isHuman && !workingNation.activeNationalFocus) {
    const atWar = wars.some(
      (w) =>
        w &&
        (w.attackerId === nation.id ||
          w.defenderId === nation.id ||
          w.attackers.includes(nation.id) ||
          w.defenders.includes(nation.id))
    );
    const desired = pickAiDesiredNationalFocus({
      nation: workingNation,
      isAtWar: atWar,
      readinessPct: 80,
      gameMode,
      tick,
    });
    if (desired) {
      const started = startNationalFocusDomain({
        nation: workingNation,
        focusId: desired.id,
        gameMode,
        tick,
      });
      if (started.ok) {
        workingNation = started.nation;
        changed = true;
      }
    }
  }

  const active = workingNation.activeNationalFocus;
  if (!active) {
    return { nation: workingNation, changed };
  }

  const def = findNationalFocusDef(workingNation.id, active.focusId, gameMode);
  if (!def) {
    return {
      nation: { ...workingNation, activeNationalFocus: null },
      changed: true,
    };
  }

  const nextProgress = active.progressDays + 1;
  if (nextProgress < active.durationDays) {
    return {
      nation: {
        ...workingNation,
        activeNationalFocus: {
          ...active,
          progressDays: nextProgress,
        },
      },
      changed: true,
    };
  }

  // Complete Focus!
  const r = def.instantReward;
  const nextCompleted = Array.from(
    new Set([...(workingNation.completedFocusIds ?? []), def.id])
  );

  let updatedTerritory: Territory | undefined;
  if (r.grantBuilding && ownedTerritories.length > 0) {
    const targetBld = r.grantBuilding.building;
    const candidates = [...ownedTerritories]
      .filter((t) => !t.isOccupied && !t.rebelHeld)
      .sort(
        (a, b) =>
          (targetBld === 'shipyard'
            ? Number(Boolean(b.isCoastal)) - Number(Boolean(a.isCoastal))
            : 0) ||
          Number(b.id === workingNation.capitalTerritoryId || b.isCapital) -
            Number(a.id === workingNation.capitalTerritoryId || a.isCapital) ||
          (a.buildings?.[targetBld] ?? 0) - (b.buildings?.[targetBld] ?? 0) ||
          (b.baseGdp || 0) - (a.baseGdp || 0)
      );
    const chosen = candidates.find((t) => (t.buildings?.[targetBld] ?? 0) < 5);
    if (chosen) {
      const curLvl = chosen.buildings?.[targetBld] ?? 0;
      const nextLvl = Math.min(5, curLvl + r.grantBuilding.levels);
      updatedTerritory = {
        ...chosen,
        buildings: {
          ...chosen.buildings,
          [targetBld]: nextLvl,
        },
      };
    }
  }

  let nextNation = applyRewardDelta(
    {
      ...workingNation,
      activeNationalFocus: null,
      completedFocusIds: nextCompleted,
    },
    r
  );

  let triggeredRisk: { title: string; summary: string } | undefined;
  if (def.riskWarning) {
    const roll =
      riskRollOverride !== undefined
        ? riskRollOverride
        : deterministicFocusRiskRoll(tick, workingNation.id, def.id);
    if (roll < def.riskWarning.chancePct) {
      nextNation = applyRewardDelta(nextNation, def.riskWarning.penalty);
      triggeredRisk = {
        title: def.riskWarning.title,
        summary: def.riskWarning.penaltySummary,
      };
    }
  }

  return {
    nation: nextNation,
    updatedTerritory,
    completedFocus: def,
    triggeredRisk,
    changed: true,
  };
}

export { formatFocusRewardDetails, type FormattedFocusEffectItem } from './focusRewardFormatter';
