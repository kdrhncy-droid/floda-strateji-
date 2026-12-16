import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNationBudgetLedger,
  computeMonthlyManpowerGrowth,
  computeNationDebtSummary,
  formatMonthlyManpowerGrowthLabel,
  getUnifiedActiveTroops,
} from './menuStatsLedger';
import { calculateNationEconomy, computeNationRegimentStats } from '../simulationEngine';
import { initializeWorld2026 } from '../worldBuilder';

test('buildNationBudgetLedger reconciles income & expenses without double-counting straits, caravans, or pre-deducted losses', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nation = Object.values(world.nations).find((n) => n && !n.isEliminated)!;
  const econ = calculateNationEconomy(
    nation,
    world.territories,
    world.nations,
    world.relations,
    [],
    [],
    'EMPIRES_1440',
    [],
    { tick: 10, isPlayer: true, battles: [] }
  );

  const ledger = buildNationBudgetLedger(econ, nation);

  // Sum of itemized income rows MUST equal grossDailyIncome (no double-counting trade sub-items)
  const incomeRowSum =
    ledger.taxIncome +
    ledger.productionIncome +
    ledger.domesticTradeIncome +
    ledger.straitTollIncome +
    ledger.caravanTradeIncome +
    ledger.seizedBlockadeIncome +
    ledger.vassalIncome;
  assert.equal(incomeRowSum, ledger.grossDailyIncome);

  // Operating identity: grossDailyIncome - totalOperatingExpense === econ.netDailyGold
  assert.equal(
    ledger.grossDailyIncome - ledger.totalOperatingExpense,
    econ.netDailyGold
  );

  // Military sub-components reconcile cleanly without double-counting
  assert.equal(
    ledger.landArmyUpkeep + ledger.overextensionUpkeep + ledger.navalUpkeep,
    ledger.militaryUpkeep
  );

  // Monthly operating total equals Math.round(netDailyGold * 30)
  assert.equal(ledger.monthly.netOperatingGold, Math.round(econ.netDailyGold * 30));
});

test('buildNationBudgetLedger reflects active bank loan installments separately from operating budget', () => {
  const world = initializeWorld2026('WW2_1934');
  const baseNation = Object.values(world.nations).find((n) => n && !n.isEliminated)!;
  const nationWithLoan = {
    ...baseNation,
    loans: [
      {
        id: 'loan_1',
        principal: 1000,
        outstanding: 1050,
        dailyRatePct: 0.02,
        dailyInstallment: 12,
        takenTick: 1,
        missedDays: 0,
      },
    ],
  };
  const econ = calculateNationEconomy(
    nationWithLoan,
    world.territories,
    world.nations,
    world.relations,
    [],
    [],
    'WW2_1934',
    [],
    { tick: 5, isPlayer: true, battles: [] }
  );

  const ledger = buildNationBudgetLedger(econ, nationWithLoan);
  assert.equal(ledger.dailyLoanInstallment, 12);
  assert.equal(ledger.netDailyCashflow, econ.netDailyGold - 12);
  assert.equal(ledger.monthly.loanInstallment, 360);
  assert.equal(ledger.monthly.netCashflow, Math.round((econ.netDailyGold - 12) * 30));
});

test('computeMonthlyManpowerGrowth and label use 30x dailyManpower (matching /ay unit)', () => {
  assert.equal(computeMonthlyManpowerGrowth(120), 3600);
  assert.equal(formatMonthlyManpowerGrowthLabel(120), '3.6B');
  assert.equal(formatMonthlyManpowerGrowthLabel(25), '750');
  assert.equal(computeMonthlyManpowerGrowth(-10), 0);
});

test('computeNationDebtSummary returns 0 for positive treasury with no loans, and exact total for loans or negative treasury', () => {
  assert.deepEqual(computeNationDebtSummary({ treasury: 4500, loans: [] }), {
    loanDebt: 0,
    dailyInstallment: 0,
    treasuryDeficit: 0,
    totalDebt: 0,
  });

  const indebted = computeNationDebtSummary({
    treasury: -300,
    loans: [
      {
        id: 'l1',
        principal: 800,
        outstanding: 640,
        dailyRatePct: 0.02,
        dailyInstallment: 9,
        takenTick: 1,
        missedDays: 0,
      },
    ],
  });
  assert.equal(indebted.loanDebt, 640);
  assert.equal(indebted.dailyInstallment, 9);
  assert.equal(indebted.treasuryDeficit, 300);
  assert.equal(indebted.totalDebt, 940);
});

test('getUnifiedActiveTroops prefers nationalSupply.activeTroops and matches regiment calculation', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nation = Object.values(world.nations).find((n) => n && !n.isEliminated)!;
  const econ = calculateNationEconomy(
    nation,
    world.territories,
    world.nations,
    world.relations,
    [],
    [],
    'EMPIRES_1440',
    [],
    { tick: 1, isPlayer: true, battles: [] }
  );

  const unified = getUnifiedActiveTroops(econ, 0);
  assert.equal(unified, econ.nationalSupply?.activeTroops ?? econ.totalGarrison);

  const regStats = computeNationRegimentStats(
    nation,
    world.territories,
    unified,
    'EMPIRES_1440'
  );
  assert.ok(regStats.regimentLimit >= 15);
  assert.equal(regStats.currentRegiments, Math.round(unified / 1000));
});
