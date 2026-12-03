import { scaleUnits } from './core/unitHelpers';
import {
  createTickContext,
  finalizeTickOutput,
  findAlliedLiberationBeneficiary,
  GameTickInput,
  GameTickOutput,
  pickEligibleCrisisEvent,
  TickSoundCue,
} from './tick/tickContext';
import { runMovementTickPhase } from './tick/movementTickPhase';
import { runNavalTickPhase } from './tick/navalTickPhase';
import { runCombatAndSiegeTickPhase } from './tick/combatAndSiegeTickPhase';
import { runDailyEconomyAndDiplomacyPhase } from './tick/dailyEconomyAndDiplomacyPhase';
import { detectPlayerSupplyOverflowTransition } from './supplyOverflowAlert';

export {
  scaleUnits,
  findAlliedLiberationBeneficiary,
  pickEligibleCrisisEvent,
};
export type { TickSoundCue, GameTickInput, GameTickOutput };

/**
 * Pure, single-pass atomic tick engine supporting both hourly steps (1..6 hours) and full-day ticks (24 hours).
 * - Preserves reference equality for `nations` and `territories` on hourly ticks when no territory/nation mutates,
 *   preventing unnecessary React re-renders and canvas polygon rebuilds (eliminating FPS drops during AI army movements).
 * - Simulates all battles directly on the World Map in real time (Age of History 3 style) without freezing gameplay.
 *
 * Orchestrates four focused phase modules under `./tick/`:
 * 1. `movementTickPhase` — army marching, coastal blockade landing devastation, strait blockades, arrivals.
 * 2. `navalTickPhase` — dedicated warship fleet movement, prolonged multi-day naval battles, AI naval deployment.
 * 3. `combatAndSiegeTickPhase` — real-time on-map battles, city siege progression, wartime tactical AI & AI Commander.
 * 4. `dailyEconomyAndDiplomacyPhase` — daily economy (incl. naval upkeep), research, queues, weekly AI/rebellions/attrition, envoys & crises.
 */
export function computeGameTick(input: GameTickInput): GameTickOutput {
  const ctx = createTickContext(input);
  runMovementTickPhase(ctx);
  runNavalTickPhase(ctx);
  runCombatAndSiegeTickPhase(ctx);
  if (ctx.dayWrapped) {
    runDailyEconomyAndDiplomacyPhase(ctx);
  }
  if (ctx.territoriesCloned) {
    const overflowAlert = detectPlayerSupplyOverflowTransition({
      prevTerritories: input.territories,
      nextTerritories: ctx.nextTerritories,
      playerNationId: ctx.playerNationId,
      nations: ctx.nextNations,
      tick: ctx.nextTick,
      gameMode: ctx.gameMode,
    });
    if (overflowAlert) {
      ctx.supplyOverflowAlert = overflowAlert;
      ctx.shouldPause = true;
    }
  }
  return finalizeTickOutput(ctx);
}
