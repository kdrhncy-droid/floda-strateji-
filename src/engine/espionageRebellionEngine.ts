import {
  REBELLION_CRUSH_GARRISON,
  applyRebelTakeover,
  isRebelHeld,
} from './core/rebelHelpers';
import { INCITE_REBELLION_ENABLED, rebellionRoll } from './ai/rebellionEngine';
import type { DiplomaticRelation, Nation, Territory } from '../types/game';

export const INCITE_REBEL_MIN_SPY_PROGRESS = 60;
export const INCITE_REBEL_PROGRESS_COST = 45;
export const INCITE_REBEL_GOLD_COST = 350;
export const INCITE_REBEL_DP_COST = 20;
export const INCITE_REBEL_COOLDOWN_DAYS = 180;
export const INCITE_REBEL_UPRISING_UNREST = 65;
export const INCITE_REBEL_AGITATION_GAIN = 28;
export const INCITE_REBEL_EXPOSURE_CHANCE = 0.35;
export const INCITE_REBEL_EXPOSED_SCORE_PENALTY = 20;

export type InciteRebellionMode = 'UPRISING' | 'AGITATE' | 'NONE';

export interface InciteRebellionTargetPreview {
  province: Territory;
  mode: InciteRebellionMode;
}

export interface InciteRebellionReadiness {
  enabled: boolean;
  ready: boolean;
  reason: string | null;
  cooldownRemaining: number;
  target: InciteRebellionTargetPreview | null;
}

/** Finds the best cooldown reference for the last espionage/rebellion incident in `targetNationId`. */
export function getInciteRebellionCooldownRemaining(
  targetNationId: string,
  territories: Record<string, Territory>,
  tick: number
): number {
  let latestTick = -Infinity;
  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== targetNationId) continue;
    if (
      t.lastRebellionOwnerId === targetNationId &&
      typeof t.lastRebellionTick === 'number' &&
      t.lastRebellionTick <= tick
    ) {
      latestTick = Math.max(latestTick, t.lastRebellionTick);
    }
  }
  if (!Number.isFinite(latestTick)) return 0;
  return Math.max(0, INCITE_REBEL_COOLDOWN_DAYS - (tick - latestTick));
}

/**
 * Selects the best non-capital, non-occupied, non-rebel province to agitate or spark an uprising.
 * Non-core high-unrest provinces with weak garrisons can immediately revolt; otherwise agitation builds unrest.
 */
export function findInciteRebellionTarget(
  targetNationId: string,
  territories: Record<string, Territory>
): InciteRebellionTargetPreview | null {
  const candidates = Object.values(territories).filter(
    (t) =>
      t &&
      t.ownerId === targetNationId &&
      !t.isCapital &&
      !t.isOccupied &&
      !isRebelHeld(t) &&
      !t.siege &&
      !(t.stationedArmies || []).some((a) => a.troops > 0)
  );
  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => {
    const aNonCore = Number(a.coreOwnerId !== a.ownerId);
    const bNonCore = Number(b.coreOwnerId !== b.ownerId);
    const aCanSpark = Number(
      aNonCore &&
        (a.unrest || 0) >= INCITE_REBEL_UPRISING_UNREST &&
        (a.garrison || 0) < REBELLION_CRUSH_GARRISON
    );
    const bCanSpark = Number(
      bNonCore &&
        (b.unrest || 0) >= INCITE_REBEL_UPRISING_UNREST &&
        (b.garrison || 0) < REBELLION_CRUSH_GARRISON
    );
    if (bCanSpark !== aCanSpark) return bCanSpark - aCanSpark;
    const unrestDiff = (b.unrest || 0) - (a.unrest || 0);
    if (unrestDiff !== 0) return unrestDiff;
    if (bNonCore !== aNonCore) return bNonCore - aNonCore;
    return (a.garrison || 0) - (b.garrison || 0);
  });

  const best = sorted[0];
  const isNonCore = best.coreOwnerId !== best.ownerId;
  const canSpark =
    isNonCore &&
    (best.unrest || 0) >= INCITE_REBEL_UPRISING_UNREST &&
    (best.garrison || 0) < REBELLION_CRUSH_GARRISON;

  return {
    province: best,
    mode: canSpark ? 'UPRISING' : 'AGITATE',
  };
}

export function evaluateInciteRebellionReadiness(params: {
  actor: Nation;
  target: Nation;
  rel: DiplomaticRelation;
  territories: Record<string, Territory>;
  tick: number;
}): InciteRebellionReadiness {
  const { actor, target, rel, territories, tick } = params;
  const cooldownRemaining = getInciteRebellionCooldownRemaining(
    target.id,
    territories,
    tick
  );
  const targetPreview = findInciteRebellionTarget(target.id, territories);

  if (!INCITE_REBELLION_ENABLED) {
    return {
      enabled: false,
      ready: false,
      reason: 'İsyan kışkırtma geçici olarak kapalı.',
      cooldownRemaining,
      target: targetPreview,
    };
  }
  if (rel.isAllied || Boolean(rel.allianceType) || target.vassalOf === actor.id) {
    return {
      enabled: true,
      ready: false,
      reason: 'Müttefik veya vasal devlette isyan kışkırtılamaz.',
      cooldownRemaining,
      target: targetPreview,
    };
  }
  const spy = actor.spyNetworks?.[target.id];
  if (!spy || (spy.progress || 0) < INCITE_REBEL_MIN_SPY_PROGRESS) {
    const pct = Math.round(spy?.progress || 0);
    return {
      enabled: true,
      ready: false,
      reason: `En az %${INCITE_REBEL_MIN_SPY_PROGRESS} sızma gerekli (Mevcut: %${pct}).`,
      cooldownRemaining,
      target: targetPreview,
    };
  }
  if (cooldownRemaining > 0) {
    return {
      enabled: true,
      ready: false,
      reason: `Bölge alarma geçmiş (${cooldownRemaining} gün bekleme).`,
      cooldownRemaining,
      target: targetPreview,
    };
  }
  if (!targetPreview) {
    return {
      enabled: true,
      ready: false,
      reason: 'Hedef ülkede kışkırtmaya uygun başkent dışı eyalet yok.',
      cooldownRemaining,
      target: null,
    };
  }
  if (actor.treasury < INCITE_REBEL_GOLD_COST) {
    return {
      enabled: true,
      ready: false,
      reason: `${INCITE_REBEL_GOLD_COST} Altın gerekli (Mevcut: ${Math.floor(actor.treasury)}).`,
      cooldownRemaining,
      target: targetPreview,
    };
  }
  if ((actor.diplomacyPoints ?? 100) < INCITE_REBEL_DP_COST) {
    return {
      enabled: true,
      ready: false,
      reason: `${INCITE_REBEL_DP_COST} DP gerekli (Mevcut: ${Math.floor(actor.diplomacyPoints ?? 100)}).`,
      cooldownRemaining,
      target: targetPreview,
    };
  }

  return {
    enabled: true,
    ready: true,
    reason: null,
    cooldownRemaining: 0,
    target: targetPreview,
  };
}

export interface InciteRebellionExecutionResult {
  province: Territory;
  mode: 'UPRISING' | 'AGITATE';
  exposed: boolean;
  nextSpyProgress: number;
  nextUnrest: number;
}

/**
 * Pure execution step returning the updated target province, whether counter-intelligence
 * exposed the sponsor, and the remaining spy progress after burning operational cover.
 */
export function resolveInciteRebellionOutcome(params: {
  actor: Nation;
  targetNationId: string;
  preview: InciteRebellionTargetPreview;
  tick: number;
}): InciteRebellionExecutionResult {
  const { actor, targetNationId, preview, tick } = params;
  const spy = actor.spyNetworks?.[targetNationId];
  const nextSpyProgress = Math.max(
    10,
    Number(((spy?.progress || 0) - INCITE_REBEL_PROGRESS_COST).toFixed(1))
  );
  const exposed =
    rebellionRoll(actor.id, preview.province.id, tick, 'uprising') <
    INCITE_REBEL_EXPOSURE_CHANCE;

  if (preview.mode === 'UPRISING') {
    const taken = applyRebelTakeover(preview.province, tick);
    return {
      province: {
        ...taken,
        lastRebellionTick: tick,
        lastRebellionOwnerId: targetNationId,
      },
      mode: 'UPRISING',
      exposed,
      nextSpyProgress,
      nextUnrest: taken.unrest,
    };
  }

  const nextUnrest = Math.min(
    95,
    Math.round((preview.province.unrest || 0) + INCITE_REBEL_AGITATION_GAIN)
  );
  return {
    province: {
      ...preview.province,
      unrest: nextUnrest,
      lastRebellionTick: tick,
      lastRebellionOwnerId: targetNationId,
    },
    mode: 'AGITATE',
    exposed,
    nextSpyProgress,
    nextUnrest,
  };
}
