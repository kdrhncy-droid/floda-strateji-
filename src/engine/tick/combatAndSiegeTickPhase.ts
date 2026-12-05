import type { TickContext } from './tickContext';
import { runOnMapBattlesPhase } from './combat/battleResolutionPhase';
import { runSiegeProgressionPhase } from './combat/siegeProgressionPhase';
import { runWartimeTacticalAiPhase } from './combat/wartimeTacticalAiPhase';

/**
 * Phase 1A, 1B, 1C:
 * - Real-time on-map battles (frontline vs backline, combat width, morale, encirclement supply penalty, peacetime cease-fire).
 * - Real-time city siege progression (0/100 -> 100/100 bar, peacetime lift, relief battle trigger, capture/liberation).
 * - Mid-day (14:00) and daily wartime tactical AI + Player AI Commander operations.
 */
export function runCombatAndSiegeTickPhase(ctx: TickContext): void {
  runOnMapBattlesPhase(ctx);
  runSiegeProgressionPhase(ctx);
  runWartimeTacticalAiPhase(ctx);
}
