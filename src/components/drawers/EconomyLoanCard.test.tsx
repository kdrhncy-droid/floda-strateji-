import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Nation } from '../../types/game';
import { computeLoanOffer } from '../../engine/loanEngine';

function installAssetLoaderHook(): void {
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (
          url: string,
          context: unknown,
          nextLoad: (u: string, c: unknown) => unknown
        ) => unknown;
      }) => void;
    }
  ).registerHooks;
  if (!regHooks) return;
  regHooks({
    load(url, context, nextLoad) {
      if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
        return { format: 'module', shortCircuit: true, source: 'export default "";' };
      }
      return nextLoad(url, context);
    },
  });
}

installAssetLoaderHook();
const { EconomyLoanCard } = await import('./EconomyLoanCard');

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TST',
    name: 'Test Devleti',
    flagCode: 'TR',
    color: '#c1272d',
    capitalTerritoryId: 't1',
    ideology: 'MONARCHY',
    treasury: 400,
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

test('kredi kartı borçsuz ülkede limit ve kredi çekme düğmesini gösterir', () => {
  const nation = makeNation();
  const html = renderToStaticMarkup(
    <EconomyLoanCard nation={nation} dailyGrossIncome={10} onTakeLoan={() => {}} onRepayLoan={() => {}} />
  );
  assert.match(html, /Banka &amp; Kredi/);
  assert.match(html, /Not 70 · İyi/);
  assert.match(html, /Kredi Çek/);
  assert.match(html, /Borç yok/, 'borç yokken ödeme düğmesi bunu yazmalı');
  assert.match(html, /data-testid="economy-take-loan-btn"/);
  assert.doesNotMatch(html, /Günlük Taksit/, 'borç yokken taksit satırı çizilmez');
});

test('kredi kartı borçlu ülkede toplam borcu ve günlük taksiti yazar', () => {
  const base = makeNation({ treasury: 900 });
  const offer = computeLoanOffer(base, 3650);
  const nation = makeNation({
    treasury: 900,
    loans: [
      {
        id: 'loan_1',
        principal: offer.principal,
        outstanding: offer.totalRepayment,
        dailyRatePct: offer.dailyRatePct,
        dailyInstallment: offer.dailyInstallment,
        takenTick: 0,
        missedDays: 0,
      },
    ],
  });
  const html = renderToStaticMarkup(
    <EconomyLoanCard nation={nation} dailyGrossIncome={10} onTakeLoan={() => {}} onRepayLoan={() => {}} />
  );
  assert.match(html, /Günlük Taksit/);
  assert.match(html, new RegExp(`-${Math.round(offer.dailyInstallment)} A/gün`));
  assert.match(html, /data-testid="economy-loan-outstanding"/);
  assert.match(html, /Borç Öde/);
});

test('kredi kartı notu düşük ülkede kredi çekmeyi kapatır', () => {
  const nation = makeNation({ creditScore: 12 });
  const html = renderToStaticMarkup(
    <EconomyLoanCard nation={nation} dailyGrossIncome={10} onTakeLoan={() => {}} onRepayLoan={() => {}} />
  );
  assert.match(html, /Not 12 · Kredi Kapalı/);
  assert.match(html, /Not düşük/);
  assert.match(html, /data-testid="economy-take-loan-btn"[^>]*disabled/);
});
