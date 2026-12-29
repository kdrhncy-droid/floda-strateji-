import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCrashReport,
  clearLastCrashReport,
  formatCrashReportText,
  getRecentCrashReports,
  isStorageQuotaError,
  recordCrashReport,
} from './crashDiagnostics';

test('buildCrashReport generates deterministic short crash code and bounds stack lines', () => {
  const err = new Error('Cannot read properties of undefined (reading ownerId)');
  err.stack = Array.from({ length: 12 }, (_, i) => `at fn${i} (file.ts:${i}:1)`).join('\n');

  const report = buildCrashReport({
    source: 'REACT_BOUNDARY',
    error: err,
    componentStack: '\n  in ProvinceDrawer\n  in PlayingHudOverlayLayer',
    context: {
      appVersion: '1.14.0',
      screenState: 'PLAYING',
      gameMode: 'STANDARD_2026',
      tick: 412,
      activeTab: 'TERRITORY',
      playerNationId: '792',
      selectedTerritoryId: 'tr_ist',
    },
    timestampMs: 1_700_000_000_000,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  });

  assert.match(report.code, /^FL-UI-[A-Z0-9]{3}-[A-Z0-9]{3}$/);
  assert.equal(report.stackLines.length, 6);
  assert.equal(report.componentStackLines?.length, 2);

  const formatted = formatCrashReportText(report);
  assert.match(formatted, /FLODA Hata Raporu \[FL-UI-/);
  assert.match(formatted, /eyalet=tr_ist/);
  assert.match(formatted, /gun=412/);
  assert.match(formatted, /iPhone/);
});

test('recordCrashReport maintains a bounded ring buffer of 10 recent errors', () => {
  clearLastCrashReport();
  for (let i = 0; i < 14; i++) {
    recordCrashReport(
      buildCrashReport({
        source: 'WINDOW_ERROR',
        error: new Error(`err-${i}`),
        context: { appVersion: '1.14.0' },
        timestampMs: 1_000 + i,
      })
    );
  }
  const recent = getRecentCrashReports();
  assert.equal(recent.length, 10);
  assert.equal(recent[0].message, 'err-13');
  assert.equal(recent[9].message, 'err-4');
  clearLastCrashReport();
});

test('isStorageQuotaError recognizes iOS Safari and Android Chrome quota exceptions', () => {
  assert.equal(isStorageQuotaError({ name: 'QuotaExceededError', message: 'Quota exceeded' }), true);
  assert.equal(isStorageQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED', code: 1014 }), true);
  assert.equal(isStorageQuotaError({ code: 22 }), true);
  assert.equal(isStorageQuotaError('Local storage full'), true);
  assert.equal(isStorageQuotaError(new Error('Network offline')), false);
  assert.equal(isStorageQuotaError(null), false);
});
