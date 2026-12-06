import { serviceLoans } from '../loanEngine';
import type { TickContext } from './tickContext';

/**
 * v1.7.19 — YZ ülkelerinin günlük kredi servisi.
 *
 * YZ ekonomisi haftalık turda güncelleniyor ama kredi taksitleri **günlük**
 * işliyor. Bu faz her oyun günü yalnızca borcu olan YZ ülkelerini geziyor
 * (borcu olmayan ülke tek bir `loans?.length` kontrolüyle atlanır), faizi işletip
 * taksiti hazineden kesiyor. Temerrüt kuralı oyuncuyla aynı motordan geliyor.
 */
export function runDailyAiLoanServicingPhase(ctx: TickContext): void {
  const { nextTick } = ctx;
  for (const nationId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nationId)) continue; // oyuncu kendi fazında işleniyor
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
