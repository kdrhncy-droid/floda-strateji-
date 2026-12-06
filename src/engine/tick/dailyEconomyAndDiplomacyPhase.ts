import type { TickContext } from './tickContext';
import { runDailyHumanEconomyAndResearchPhase } from './dailyHumanEconomyAndResearchPhase';
import { runDailyAiLoanServicingPhase } from './dailyAiLoanServicingPhase';
import { runDailyProvinceQueuesPhase } from './dailyProvinceQueuesPhase';
import { runWeeklyAiAndAttritionPhase } from './weeklyAiAndAttritionPhase';
import { runDailyDiplomacyAndAiTurnsPhase } from './dailyDiplomacyAndAiTurnsPhase';
import { runDailyWarsSupplyAndEventsPhase } from './dailyWarsSupplyAndEventsPhase';
import { runRegimentRecoveryPhase } from './regimentRecoveryPhase';

/**
 * Phases 2, 3, and 4 (runs once per completed 24-hour game day):
 * 0. `regimentRecoveryPhase` — AoH3 retreating / regrouping stacks refill from national manpower.
 * 1. `dailyHumanEconomyAndResearchPhase` — naval blockade unrest, player economy, research, WE & AE decay.
 * 2. `dailyProvinceQueuesPhase` — province growth, unrest drift, FIFO construction/recruitment queues, assimilation & missionaries.
 * 3. `weeklyAiAndAttritionPhase` — weekly AI growth/investments, rebellions, supply/weather attrition & bi-weekly coalitions.
 * 4. `dailyDiplomacyAndAiTurnsPhase` — envoys, alliance/access expirations, strategic AI turns & war justifications.
 * 5. `dailyWarsSupplyAndEventsPhase` — 100-AE coalitions, zombie war pruning, peace dictates, supply counters, annual press, succession & crises.
 */
export function runDailyEconomyAndDiplomacyPhase(ctx: TickContext): void {
  if (!ctx.dayWrapped) return;

  runRegimentRecoveryPhase(ctx);
  runDailyHumanEconomyAndResearchPhase(ctx);
  runDailyAiLoanServicingPhase(ctx);
  runDailyProvinceQueuesPhase(ctx);
  runWeeklyAiAndAttritionPhase(ctx);
  runDailyDiplomacyAndAiTurnsPhase(ctx);
  runDailyWarsSupplyAndEventsPhase(ctx);
}
