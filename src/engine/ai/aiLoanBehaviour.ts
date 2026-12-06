import type { Nation } from '../../types/game';
import {
  applyLoan,
  applyManualRepayment,
  computeLoanOffer,
  getTotalOutstanding,
  refineLoanOffer,
} from '../loanEngine';

/**
 * v1.7.19 — YZ kredi davranışı.
 *
 * Kural (tek bakışta):
 *  - YZ yalnızca **savaşta** ve hazinesi bir haftalık giderini karşılayamıyorsa
 *    kredi çeker (hedef: iki haftalık gider, kredi limitiyle sınırlı).
 *  - Borcu varsa ve hazinesi iki haftalık gideri aştıysa erken ödeme yapar;
 *    yani barışta borç birikmez.
 *  - Borç taksitleri her gün ayrı bir fazda kesilir (bkz. `dailyAiLoanServicingPhase`),
 *    böylece haftalık YZ turu borç servisini atlamaz.
 *
 * Karar fonksiyonu saf: aynı girdi aynı kararı verir, bu yüzden test edilebilir.
 */

export type AiLoanDecision =
  | { kind: 'NONE' }
  | { kind: 'TAKE'; amount: number }
  | { kind: 'REPAY'; amount: number };

/** Borç almak için gereken minimum haftalık gider çarpanı. */
const WAR_LOAN_WEEKS_OF_UPKEEP = 2;
/** Erken ödeme için hazinede bırakılacak güvenlik payı (haftalık gider). */
const REPAY_RESERVE_WEEKS = 2;
/** Ödemenin anlamlı sayılması için gereken minimum tutar. */
const MIN_MEANINGFUL_ACTION = 200;

export function decideAiLoanAction(
  nation: Nation,
  annualIncome: number,
  weeklyUpkeep: number,
  atWar: boolean
): AiLoanDecision {
  if (!Number.isFinite(annualIncome) || annualIncome <= 0) return { kind: 'NONE' };
  const upkeep = Math.max(0, weeklyUpkeep);
  const outstanding = getTotalOutstanding(nation);

  // 1) Borç varsa ve hazine rahatsa erken ödeme
  if (outstanding > 0) {
    const reserve = upkeep * REPAY_RESERVE_WEEKS;
    const spare = Math.floor(nation.treasury - reserve);
    if (spare >= Math.max(MIN_MEANINGFUL_ACTION, outstanding * 0.25)) {
      return { kind: 'REPAY', amount: Math.min(spare, outstanding) };
    }
    return { kind: 'NONE' };
  }

  // 2) Savaşta hazine bir haftalık gideri bile karşılamıyorsa kredi çek
  if (!atWar || upkeep <= 0) return { kind: 'NONE' };
  if (nation.treasury >= upkeep) return { kind: 'NONE' };

  const offer = computeLoanOffer(nation, annualIncome);
  if (!offer.eligible) return { kind: 'NONE' };

  const target = Math.round(upkeep * WAR_LOAN_WEEKS_OF_UPKEEP);
  const requested = Math.min(offer.available, Math.max(target, MIN_MEANINGFUL_ACTION));
  const refined = refineLoanOffer(offer, requested);
  if (!refined.eligible || refined.principal <= 0) return { kind: 'NONE' };
  return { kind: 'TAKE', amount: refined.principal };
}

/**
 * Kararı uygular ve yazılacak ülke alanlarını döndürür. Saf: girdiyi değiştirmez.
 */
export function applyAiLoanDecision(
  nation: Nation,
  decision: AiLoanDecision,
  annualIncome: number
): { treasury: number; loans?: Nation['loans']; creditScore?: number; action: 'NONE' | 'TAKE' | 'REPAY'; amount: number } {
  if (decision.kind === 'NONE') {
    return { treasury: nation.treasury, action: 'NONE', amount: 0 };
  }

  if (decision.kind === 'TAKE') {
    const offer = refineLoanOffer(computeLoanOffer(nation, annualIncome), decision.amount);
    if (!offer.eligible) return { treasury: nation.treasury, action: 'NONE', amount: 0 };
    const applied = applyLoan(nation, offer, nation.loans?.length ?? 0);
    if (!applied.loan) return { treasury: nation.treasury, action: 'NONE', amount: 0 };
    return {
      treasury: applied.nation.treasury,
      loans: applied.nation.loans,
      creditScore: applied.nation.creditScore,
      action: 'TAKE',
      amount: offer.principal,
    };
  }

  const repaid = applyManualRepayment(nation, decision.amount);
  if (repaid.paid <= 0) return { treasury: nation.treasury, action: 'NONE', amount: 0 };
  return {
    treasury: repaid.nation.treasury,
    loans: repaid.nation.loans,
    creditScore: repaid.nation.creditScore,
    action: 'REPAY',
    amount: repaid.paid,
  };
}
