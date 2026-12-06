import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOAN_DEFAULT_CREDIT_SCORE,
  LOAN_MAX_PRINCIPAL,
  LOAN_MIN_CREDIT_SCORE,
  annualizeIncome,
  applyLoan,
  applyManualRepayment,
  computeAnnualRatePct,
  computeCreditLimit,
  computeLoanOffer,
  getCreditScoreLabel,
  getDailyInstallmentTotal,
  getTotalOutstanding,
  serviceLoans,
} from './loanEngine';
import type { Nation } from '../types/game';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TST',
    name: 'Test Devleti',
    flagCode: 'TR',
    color: '#c1272d',
    capitalTerritoryId: 't1',
    ideology: 'MONARCHY',
    treasury: 100,
    manpower: 1000,
    stability: 60,
    inflation: 5,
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

test('kredi notu düştükçe faiz yükselir, yüksek notta taban oran korunur', () => {
  const best = computeAnnualRatePct(100, 0);
  const mid = computeAnnualRatePct(60, 0);
  const worst = computeAnnualRatePct(0, 0);
  assert.ok(best < mid, 'not 100 not 60’tan düşük faiz almalı');
  assert.ok(mid < worst, 'not 60 not 0’dan düşük faiz almalı');
  assert.equal(best, 6, 'not 100 + enflasyon 0 → taban oran %6');
  // Enflasyon primi faizi artırır
  assert.ok(computeAnnualRatePct(70, 40) > computeAnnualRatePct(70, 0));
});

test('kredi limiti yıllık gelirle ve kredi notuyla ölçeklenir', () => {
  assert.equal(computeCreditLimit(0, 70), 0, 'gelir yoksa limit yok');
  const low = computeCreditLimit(1000, 30);
  const high = computeCreditLimit(1000, 95);
  assert.ok(high > low, 'yüksek not daha yüksek limit almalı');
  assert.ok(
    computeCreditLimit(1_000_000, 100) <= LOAN_MAX_PRINCIPAL,
    'limit üst sınırı aşmamalı'
  );
});

test('teklif: uygun ülkede anapara, taksit ve toplam geri ödeme tutarlı', () => {
  const nation = makeNation();
  const offer = computeLoanOffer(nation, 3650);
  assert.equal(offer.eligible, true);
  assert.ok(offer.principal > 0);
  assert.ok(offer.totalRepayment > offer.principal, 'vade faizi toplamı anaparadan büyük olmalı');
  assert.equal(
    offer.dailyInstallment,
    Math.max(1, Math.round(offer.totalRepayment / offer.termDays)),
    'günlük taksit toplam/vade olmalı'
  );
});

test('teklif: düşük kredi notu ve dolu limit kredi vermez', () => {
  const lowCredit = computeLoanOffer(
    makeNation({ creditScore: LOAN_MIN_CREDIT_SCORE - 1 }),
    3650
  );
  assert.equal(lowCredit.eligible, false);
  assert.equal(lowCredit.reason, 'LOW_CREDIT');
  assert.equal(lowCredit.principal, 0);

  const full = computeLoanOffer(
    makeNation({ loans: [{ id: 'l1', principal: 500, outstanding: 500, dailyRatePct: 0.02, dailyInstallment: 6, takenTick: 0, missedDays: 0 }] }),
    400
  );
  assert.equal(full.eligible, false);
  assert.equal(full.reason, 'LIMIT_REACHED');

  const noIncome = computeLoanOffer(makeNation(), 0);
  assert.equal(noIncome.reason, 'NO_INCOME');
  assert.equal(noIncome.eligible, false);
});

test('kredi çekmek hazineyi artırır, borç ve notu günceller', () => {
  const nation = makeNation({ treasury: 100 });
  const offer = computeLoanOffer(nation, 3650);
  const { nation: after, loan } = applyLoan(nation, offer, 42);

  assert.ok(loan, 'borç kaydı oluşmalı');
  assert.equal(after.treasury, 100 + offer.principal);
  assert.equal(getTotalOutstanding(after), offer.totalRepayment);
  assert.equal(getDailyInstallmentTotal(after), offer.dailyInstallment);
  assert.equal(after.creditScore, LOAN_DEFAULT_CREDIT_SCORE - 2, 'yeni borç notu 2 puan düşürür');
  assert.ok((after.inflation ?? 0) > (nation.inflation ?? 0), 'borç enflasyonu hafifçe artırır');
  assert.equal(loan.takenTick, 42);
});

test('günlük servis: faiz işler, taksit kesilir, borç küçülür', () => {
  let nation = makeNation({ treasury: 0 });
  const offer = computeLoanOffer(nation, 3650);
  nation = applyLoan(nation, offer, 0).nation;
  nation = { ...nation, treasury: 500 };

  const day1 = serviceLoans(nation, 24);
  assert.ok(day1.paid > 0, 'taksit ödenmeli');
  assert.equal(day1.shortfall, 0);
  assert.equal(day1.nation.treasury, Math.round((500 - day1.paid) * 100) / 100);
  assert.ok(
    getTotalOutstanding(day1.nation) < getTotalOutstanding(nation),
    'taksit ödendikçe kalan borç azalmalı'
  );
  assert.equal(day1.defaulted, false);

  // Ödeme gücü yettiği sürece borç 90 günden önce kapanır
  let current = day1.nation;
  let daysUntilClosed = 0;
  for (let d = 0; d < 200 && getTotalOutstanding(current) > 0; d++) {
    current = { ...current, treasury: Math.max(current.treasury, 500) };
    current = serviceLoans(current, 48 + d * 24).nation;
    daysUntilClosed += 1;
  }
  assert.ok(daysUntilClosed <= 120, `borç makul sürede kapanmalı (kapandı: ${daysUntilClosed} gün)`);
  assert.ok(
    (current.creditScore ?? 0) > (day1.nation.creditScore ?? 0),
    'kapanan kredi notu toparlar'
  );
});

test('ödeme gücü yoksa taksit kaçar, 5 günde temerrüt olur ve not düşer', () => {
  let nation = makeNation({ treasury: 0 });
  const offer = computeLoanOffer(nation, 3650);
  nation = applyLoan(nation, offer, 0).nation;
  nation = { ...nation, treasury: 0 };
  const creditBefore = nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE;

  let defaultedAt = -1;
  for (let day = 0; day < 8; day++) {
    const result = serviceLoans({ ...nation, treasury: 0 }, day * 24);
    nation = { ...result.nation, treasury: 0 };
    if (result.defaulted && defaultedAt < 0) defaultedAt = day;
  }

  assert.ok(defaultedAt >= 4, `temerrüt 5. günde gelmeli (geldi: ${defaultedAt}. gün)`);
  assert.ok(defaultedAt <= 6, 'temerrüt 5 günü aşmadan gelmeli');
  assert.ok(
    (nation.creditScore ?? 0) <= creditBefore - 8,
    'temerrüt kredi notunu ciddi düşürmeli'
  );
  assert.ok(getTotalOutstanding(nation) > 0, 'yapılandırma borcun bir kısmını siler ama sıfırlamaz');
});

test('temerrüt sonrası taksit hafifler, böylece ödeme gücü gelince borç kapanabilir', () => {
  let nation = makeNation({ treasury: 0 });
  const offer = computeLoanOffer(nation, 3650);
  nation = { ...nation, ...applyLoan(nation, offer, 0).nation };
  const installmentBefore = nation.loans?.[0]?.dailyInstallment ?? 0;

  // 5 gün boyunca hiç ödeme yapamıyor → temerrüt
  for (let day = 0; day < 5; day++) {
    nation = { ...serviceLoans({ ...nation, treasury: 0 }, day * 24).nation, treasury: 0 };
  }
  const installmentAfter = nation.loans?.[0]?.dailyInstallment ?? 0;
  assert.ok(
    installmentAfter < installmentBefore,
    `temerrüt sonrası taksit düşmeli (${installmentBefore} → ${installmentAfter})`
  );

  // Gelir gelince borç bu hafif taksitle kapanır
  let current = { ...nation, treasury: 2000 };
  for (let day = 0; day < 400 && getTotalOutstanding(current) > 0; day++) {
    current = { ...serviceLoans(current, 10_000 + day * 24).nation, treasury: 2000 };
  }
  assert.equal(getTotalOutstanding(current), 0, 'yapılandırılmış borç ödenebilir kalmalı');
});

test('elle erken ödeme borcu kapatır ve notu yükseltir', () => {
  let nation = makeNation({ treasury: 5000 });
  const offer = computeLoanOffer(nation, 3650);
  nation = applyLoan(nation, offer, 0).nation;
  const outstanding = getTotalOutstanding(nation);
  const creditBefore = nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE;

  const result = applyManualRepayment(nation, outstanding);
  assert.equal(result.paid, outstanding);
  assert.equal(result.closedLoans, 1);
  assert.equal(getTotalOutstanding(result.nation), 0);
  assert.equal(result.nation.loans?.length, 0);
  assert.ok((result.nation.creditScore ?? 0) > creditBefore, 'kapanan borç notu yükseltir');
  assert.equal(result.nation.treasury, 5000 + offer.principal - outstanding);

  // Hazine borcu karşılamıyorsa yalnızca hazine kadar ödenir
  const poor = { ...nation, treasury: 10 };
  const partial = applyManualRepayment(poor, outstanding);
  assert.equal(partial.paid, 10);
  assert.ok(getTotalOutstanding(partial.nation) > 0);
});

test('yardımcılar: gelir yıllıklandırma ve not etiketi', () => {
  assert.equal(annualizeIncome(1.5), 548);
  assert.equal(annualizeIncome(-3), 0);
  assert.equal(getCreditScoreLabel(90), 'Çok İyi');
  assert.equal(getCreditScoreLabel(10), 'Kredi Kapalı');
});
