import assert from 'node:assert/strict';
import test from 'node:test';
import { AdminLabAuthManager } from './adminLabAuth';

test('first-run setup claims passcode once, issues valid Bearer token, and rejects second claim', () => {
  const manager = new AdminLabAuthManager({
    getEnvPasscode: () => undefined,
    sessionSecret: 'unit-test-secret-key',
  });

  const initialStatus = manager.getStatus(undefined);
  assert.equal(initialStatus.configured, false);
  assert.equal(initialStatus.requiresFirstRunSetup, true);
  assert.equal(initialStatus.unlocked, false);

  const tooShort = manager.claimFirstRunPasscode('123');
  assert.equal(tooShort.ok, false);
  if (!tooShort.ok) assert.equal(tooShort.code, 'INVALID_PASSCODE_FORMAT');

  const claimed = manager.claimFirstRunPasscode('dev-lab-2026');
  assert.equal(claimed.ok, true);
  if (!claimed.ok) return;

  assert.equal(manager.verifyAuthorizationHeader(`Bearer ${claimed.token}`), true);
  assert.equal(manager.verifyAuthorizationHeader(undefined), false);

  const secondClaim = manager.claimFirstRunPasscode('another-pass');
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) {
    assert.equal(secondClaim.status, 409);
    assert.equal(secondClaim.code, 'ALREADY_CONFIGURED');
  }
});

test('unlock rejects wrong passcodes, accepts valid passcode, and lock revokes token server-side', () => {
  const manager = new AdminLabAuthManager({
    getEnvPasscode: () => 'top-secret-admin',
    sessionSecret: 'unit-test-secret-key',
  });

  const status = manager.getStatus(undefined);
  assert.equal(status.configured, true);
  assert.equal(status.requiresFirstRunSetup, false);

  const badAttempt = manager.unlockWithPasscode('wrong-pass', '10.0.0.1');
  assert.equal(badAttempt.ok, false);
  if (!badAttempt.ok) assert.equal(badAttempt.status, 403);

  const goodAttempt = manager.unlockWithPasscode('top-secret-admin', '10.0.0.1');
  assert.equal(goodAttempt.ok, true);
  if (!goodAttempt.ok) return;

  const authHeader = `Bearer ${goodAttempt.token}`;
  assert.equal(manager.verifyAuthorizationHeader(authHeader), true);

  manager.revokeAuthorizationHeader(authHeader);
  assert.equal(manager.verifyAuthorizationHeader(authHeader), false);
});

test('expired tokens are rejected and repeated bad attempts trigger rate limit', () => {
  let fakeNow = 1_000_000;
  const manager = new AdminLabAuthManager({
    getEnvPasscode: () => 'valid-secret',
    sessionSecret: 'unit-test-secret-key',
    tokenTtlMs: 5_000,
    now: () => fakeNow,
  });

  const unlocked = manager.unlockWithPasscode('valid-secret', '127.0.0.1');
  assert.equal(unlocked.ok, true);
  if (!unlocked.ok) return;

  assert.equal(manager.verifyAuthorizationHeader(`Bearer ${unlocked.token}`), true);

  fakeNow += 6_000;
  assert.equal(manager.verifyAuthorizationHeader(`Bearer ${unlocked.token}`), false);

  for (let i = 0; i < 8; i += 1) {
    const res = manager.unlockWithPasscode('bad-guess', '192.168.1.9');
    assert.equal(res.ok, false);
  }
  const throttled = manager.unlockWithPasscode('valid-secret', '192.168.1.9');
  assert.equal(throttled.ok, false);
  if (!throttled.ok) {
    assert.equal(throttled.status, 429);
    assert.equal(throttled.code, 'RATE_LIMITED');
  }
});
