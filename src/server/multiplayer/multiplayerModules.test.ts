import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRateLimit,
  clampSpeedForOnline,
  constantTimeTokenMatch,
  diffRecord,
  resolveValidNationForMode,
} from './roomTypes';
import { validateAndPrepareOnlineSave } from './preparedSaveValidator';

test('roomTypes pure helpers: rate limit, token match, speed clamp, diffRecord', () => {
  const bucket: number[] = [];
  assert.equal(checkRateLimit(bucket, 1000, 5000, 2), true);
  assert.equal(checkRateLimit(bucket, 2000, 5000, 2), true);
  assert.equal(checkRateLimit(bucket, 3000, 5000, 2), false);
  // After window slides past 1000 + 5000 = 6000
  assert.equal(checkRateLimit(bucket, 6500, 5000, 2), true);

  assert.equal(constantTimeTokenMatch('abc123', 'abc123'), true);
  assert.equal(constantTimeTokenMatch('abc123', 'abc124'), false);
  assert.equal(constantTimeTokenMatch('abc123', 'short'), false);

  assert.equal(clampSpeedForOnline(0), 0);
  assert.equal(clampSpeedForOnline(2), 2);
  assert.equal(clampSpeedForOnline(5), 4);

  const shared = { v: 1 };
  const prev = { a: shared, b: { v: 2 } };
  const next = { a: shared, b: { v: 3 }, c: { v: 4 } };
  assert.equal(diffRecord(prev, prev), undefined);
  const diff = diffRecord(prev, next);
  assert.ok(diff);
  assert.equal('a' in diff, false);
  assert.deepEqual(diff.b, { v: 3 });
  assert.deepEqual(diff.c, { v: 4 });

  const resolvedHost = resolveValidNationForMode('EMPIRES_1440', 'INVALID_ID');
  assert.equal(resolvedHost, '792');
  const resolvedGuest = resolveValidNationForMode('EMPIRES_1440', '792', '792');
  assert.notEqual(resolvedGuest, '792');
});

test('validateAndPrepareOnlineSave rejects invalid payloads and clamps tampered values', () => {
  const badNull = validateAndPrepareOnlineSave(null);
  assert.equal(badNull.ok, false);

  const badVer = validateAndPrepareOnlineSave({ version: 99, gameMode: 'EMPIRES_1440' });
  assert.equal(badVer.ok, false);

  const badMode = validateAndPrepareOnlineSave({ version: 1, gameMode: 'UNKNOWN_MODE' });
  assert.equal(badMode.ok, false);

  const badHost = validateAndPrepareOnlineSave({
    version: 1,
    gameMode: 'EMPIRES_1440',
    hostNationId: '999999',
    guestNationId: '250',
    nations: {},
    territories: {},
  });
  assert.equal(badHost.ok, false);

  const sameNation = validateAndPrepareOnlineSave({
    version: 1,
    gameMode: 'EMPIRES_1440',
    hostNationId: '792',
    guestNationId: '792',
    nations: {},
    territories: {},
  });
  assert.equal(sameNation.ok, false);

  // Valid minimal payload with extreme values that must be clamped safely
  const okRes = validateAndPrepareOnlineSave({
    version: 1,
    gameMode: 'EMPIRES_1440',
    tick: 120,
    hour: 99,
    worldSeed: 123456,
    hostNationId: '792',
    guestNationId: '250',
    label: '  Test Seferi  ',
    nations: {
      '792': {
        treasury: 9_999_999_999,
        stability: 500,
        taxRate: 999,
      },
    },
    territories: {},
    relations: {},
  });

  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.summary.label, 'Test Seferi');
    assert.equal(okRes.data.tick, 120);
    assert.equal(okRes.data.hour, 23);
    assert.equal(okRes.data.nations['792'].treasury, 1_000_000_000);
    assert.equal(okRes.data.nations['792'].stability, 100);
    assert.equal(okRes.data.nations['792'].taxRate, 65);
    assert.ok(Object.keys(okRes.data.territories).length > 50);
  }
});
