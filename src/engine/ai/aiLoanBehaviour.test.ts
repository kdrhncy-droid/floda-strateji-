import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAiLoanDecision, decideAiLoanAction } from './aiLoanBehaviour';
import { getTotalOutstanding } from '../loanEngine';
import type { Nation } from '../../types/game';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'AI1',
    name: 'Yapay Devlet',
    flagCode: 'DE',
    color: '#345',
    capitalTerritoryId: 't1',
    ideology: 'MONARCHY',
    treasury: 100,
    manpower: 5000,
    stability: 60,
    inflation: 6,
    researchPoints: 0,
    taxRate: 30,
    budget: { army: 30, infrastructure: 30, research: 20, welfare: 20 },
    aggressiveExpansion: 0,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
    ...overrides,
  } as unknown as Nation;
}

const ANNUAL_INCOME = 4000; // ~77/hafta brüt
const WEEKLY_UPKEEP = 120;

test('savaşta hazinesi bir haftalık gideri karşılamayan YZ kredi çeker', () => {
  const nation = makeNation({ treasury: 40 });
  const decision = decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, true);
  assert.equal(decision.kind, 'TAKE');
  if (decision.kind !== 'TAKE') return;
  assert.ok(decision.amount > 0);
  // Hedef iki haftalık gider; elde edilebilir limitin altında kalır
  assert.ok(decision.amount >= 200, 'anlamlı bir tutar çekmeli');
});

test('barışta YZ borçlanmaz', () => {
  const nation = makeNation({ treasury: 0 });
  assert.equal(decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, false).kind, 'NONE');
});

test('hazinesi bir haftalık gideri karşılayan YZ savaşta da borçlanmaz', () => {
  const nation = makeNation({ treasury: WEEKLY_UPKEEP + 5 });
  assert.equal(decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, true).kind, 'NONE');
});

test('hazine rahatsa YZ borcunu erken kapatır', () => {
  const nation = makeNation({
    treasury: 2000,
    loans: [
      {
        id: 'l1',
        principal: 600,
        outstanding: 620,
        dailyRatePct: 0.03,
        dailyInstallment: 7,
        takenTick: 0,
        missedDays: 0,
      },
    ],
  });
  const decision = decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, true);
  assert.equal(decision.kind, 'REPAY');
  if (decision.kind !== 'REPAY') return;
  assert.ok(decision.amount > 0);
  assert.ok(decision.amount <= 620);
});

test('borçlu ama hazinesi zayıf YZ ne öder ne yeniden borçlanır', () => {
  const nation = makeNation({
    treasury: 10,
    loans: [
      {
        id: 'l1',
        principal: 600,
        outstanding: 620,
        dailyRatePct: 0.03,
        dailyInstallment: 7,
        takenTick: 0,
        missedDays: 0,
      },
    ],
  });
  assert.equal(decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, true).kind, 'NONE');
});

test('kredi kararı uygulandığında hazine artar ve borç kaydı oluşur', () => {
  const nation = makeNation({ treasury: 40 });
  const decision = decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, true);
  const outcome = applyAiLoanDecision(nation, decision, ANNUAL_INCOME);
  assert.equal(outcome.action, 'TAKE');
  assert.ok(outcome.treasury > nation.treasury, 'hazine krediyle artmalı');
  assert.equal(outcome.loans?.length, 1);
  assert.ok((outcome.creditScore ?? 70) < 70, 'yeni borç kredi notunu düşürmeli');
  const outstanding = getTotalOutstanding({ loans: outcome.loans } as Pick<Nation, 'loans'>);
  assert.ok(outstanding >= outcome.amount, 'kalan borç anaparadan küçük olmamalı (vade faizi)');
});

test('erken ödeme kararı hazineyi azaltır ve borcu kapatır', () => {
  const nation = makeNation({
    treasury: 5000,
    loans: [
      {
        id: 'l1',
        principal: 600,
        outstanding: 620,
        dailyRatePct: 0.03,
        dailyInstallment: 7,
        takenTick: 0,
        missedDays: 0,
      },
    ],
  });
  const decision = decideAiLoanAction(nation, ANNUAL_INCOME, WEEKLY_UPKEEP, false);
  const outcome = applyAiLoanDecision(nation, decision, ANNUAL_INCOME);
  assert.equal(outcome.action, 'REPAY');
  assert.equal(getTotalOutstanding({ loans: outcome.loans } as Pick<Nation, 'loans'>), 0);
  assert.ok(outcome.treasury < nation.treasury);
});

test('gelirsiz ülke için karar NONE döner', () => {
  const nation = makeNation({ treasury: 0 });
  assert.equal(decideAiLoanAction(nation, 0, WEEKLY_UPKEEP, true).kind, 'NONE');
  assert.equal(decideAiLoanAction(nation, ANNUAL_INCOME, 0, true).kind, 'NONE');
});
