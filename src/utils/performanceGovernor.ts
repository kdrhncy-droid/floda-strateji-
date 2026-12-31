import type { GraphicsQualityOption } from '../engine/gameSettings';

const TIER_ORDER: readonly GraphicsQualityOption[] = ['LOW', 'BALANCED', 'HIGH'];

export interface PerformanceGovernorState {
  currentTier: GraphicsQualityOption;
  avgDrawMs: number;
  slowAccumMs: number;
  fastAccumMs: number;
  lastChangeAtMs: number;
}

export interface FrameSampleResult {
  state: PerformanceGovernorState;
  changed: boolean;
}

/**
 * Thresholds are based on actual composite frame draw time (not capped RAF interval),
 * so deliberate 30 FPS throttling never causes false quality downgrades.
 */
const SLOW_DRAW_MS = 26;
const FAST_DRAW_MS = 9;
const DOWNGRADE_HOLD_MS = 4000;
const UPGRADE_HOLD_MS = 18000;
const DOWNGRADE_COOLDOWN_MS = 12000;
const UPGRADE_COOLDOWN_MS = 20000;
const EMA_ALPHA = 0.16;

function tierRank(tier: GraphicsQualityOption): number {
  const idx = TIER_ORDER.indexOf(tier);
  return idx >= 0 ? idx : 2;
}

export function createPerformanceGovernorState(
  ceiling: GraphicsQualityOption = 'HIGH',
  nowMs = 0
): PerformanceGovernorState {
  return {
    currentTier: ceiling,
    avgDrawMs: 8,
    slowAccumMs: 0,
    fastAccumMs: 0,
    lastChangeAtMs: nowMs,
  };
}

export function resolveEffectiveGraphicsQuality(
  userCeiling: GraphicsQualityOption,
  autoTier: GraphicsQualityOption,
  enabled: boolean
): GraphicsQualityOption {
  if (!enabled) return userCeiling;
  return tierRank(autoTier) < tierRank(userCeiling) ? autoTier : userCeiling;
}

export function recordDrawTimeSample(
  state: PerformanceGovernorState,
  drawDurationMs: number,
  elapsedSinceLastSampleMs: number,
  nowMs: number,
  userCeiling: GraphicsQualityOption
): FrameSampleResult {
  // Ignore invalid samples or tab-hidden pauses.
  if (
    !Number.isFinite(drawDurationMs) ||
    drawDurationMs < 0 ||
    drawDurationMs > 600 ||
    !Number.isFinite(elapsedSinceLastSampleMs) ||
    elapsedSinceLastSampleMs <= 0 ||
    elapsedSinceLastSampleMs > 2000
  ) {
    return { state, changed: false };
  }

  const ceilingRank = tierRank(userCeiling);
  const clampedCurrentRank = Math.min(tierRank(state.currentTier), ceilingRank);
  let nextTier = TIER_ORDER[clampedCurrentRank];
  const avgDrawMs = state.avgDrawMs * (1 - EMA_ALPHA) + drawDurationMs * EMA_ALPHA;
  let slowAccumMs = state.slowAccumMs;
  let fastAccumMs = state.fastAccumMs;
  let lastChangeAtMs = state.lastChangeAtMs;
  let changed = clampedCurrentRank !== tierRank(state.currentTier);

  if (avgDrawMs >= SLOW_DRAW_MS) {
    slowAccumMs += elapsedSinceLastSampleMs;
    fastAccumMs = 0;
    if (
      clampedCurrentRank > 0 &&
      slowAccumMs >= DOWNGRADE_HOLD_MS &&
      nowMs - lastChangeAtMs >= DOWNGRADE_COOLDOWN_MS
    ) {
      nextTier = TIER_ORDER[clampedCurrentRank - 1];
      slowAccumMs = 0;
      fastAccumMs = 0;
      lastChangeAtMs = nowMs;
      changed = true;
    }
  } else if (avgDrawMs <= FAST_DRAW_MS && clampedCurrentRank < ceilingRank) {
    fastAccumMs += elapsedSinceLastSampleMs;
    slowAccumMs = 0;
    if (
      fastAccumMs >= UPGRADE_HOLD_MS &&
      nowMs - lastChangeAtMs >= UPGRADE_COOLDOWN_MS
    ) {
      nextTier = TIER_ORDER[clampedCurrentRank + 1];
      slowAccumMs = 0;
      fastAccumMs = 0;
      lastChangeAtMs = nowMs;
      changed = true;
    }
  } else {
    slowAccumMs = Math.max(0, slowAccumMs - elapsedSinceLastSampleMs * 0.5);
    fastAccumMs = Math.max(0, fastAccumMs - elapsedSinceLastSampleMs * 0.5);
  }

  return {
    state: {
      currentTier: nextTier,
      avgDrawMs,
      slowAccumMs,
      fastAccumMs,
      lastChangeAtMs,
    },
    changed,
  };
}
