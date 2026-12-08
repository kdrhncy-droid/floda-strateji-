import { serviceLoans } from '../loanEngine';
import type { TickContext } from './tickContext';
import { runDailyHumanEconomyAndResearchPhase } from './dailyHumanEconomyAndResearchPhase';
import { runDailyProvinceQueuesPhase } from './dailyProvinceQueuesPhase';
import { runWeeklyAiAndAttritionPhase } from './weeklyAiAndAttritionPhase';
import { runDailyDiplomacyAndAiTurnsPhase } from './dailyDiplomacyAndAiTurnsPhase';
import { runDailyWarsSupplyAndEventsPhase } from './dailyWarsSupplyAndEventsPhase';
import { runRegimentRecoveryPhase } from './regimentRecoveryPhase';

/**
 * YZ ülkelerinin günlük kredi servisi — yalnızca aktif borcu olan YZ ülkelerini işler.
 */
export function runDailyAiLoanServicingPhase(ctx: TickContext): void {
  const { nextTick } = ctx;
  for (const nationId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nationId)) continue;
    const nation = ctx.nextNations[nationId];
    if (!nation || nation.isEliminated) continue;
    if (!nation.loans || nation.loans.length === 0) continue;

    const result = serviceLoans(nation, nextTick);
    const changed =
      result.paid > 0 ||
      result.closedLoans > 0 ||
      result.defaulted ||
      (result.nation.loans?.length ?? 0) !== nation.loans.length;
    if (!changed && result.shortfall === 0) continue;

    ctx.writeNation(nationId, result.nation);
  }
}

/**
 * Phases 2, 3, and 4 (runs once per completed 24-hour game day).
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
