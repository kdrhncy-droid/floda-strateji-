import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPerformanceGovernorState,
  recordDrawTimeSample,
  resolveEffectiveGraphicsQuality,
} from './performanceGovernor';

test('performanceGovernor steps down under sustained slow draw times and respects cooldown', () => {
  let state = createPerformanceGovernorState('HIGH', 0);
  let changedTo: string | null = null;
  // Sustained 38ms draws over 16s so both hold (4s) and cooldown (12s) are satisfied
  for (let t = 500; t <= 16000; t += 500) {
    const res = recordDrawTimeSample(state, 38, 500, t, 'HIGH');
    state = res.state;
    if (res.changed) changedTo = state.currentTier;
  }
  assert.equal(changedTo, 'BALANCED');
  assert.equal(state.currentTier, 'BALANCED');

  // Continue slow draws until second downgrade to LOW
  for (let t = 16500; t <= 32000; t += 500) {
    const res = recordDrawTimeSample(state, 42, 500, t, 'HIGH');
    state = res.state;
  }
  assert.equal(state.currentTier, 'LOW');
});

test('performanceGovernor recovers gracefully when frame times stay fast and never exceeds user ceiling', () => {
  let state = createPerformanceGovernorState('BALANCED', 0);
  state = { ...state, currentTier: 'LOW', avgDrawMs: 5, lastChangeAtMs: 0 };

  for (let t = 1000; t <= 22000; t += 1000) {
    const res = recordDrawTimeSample(state, 4, 1000, t, 'BALANCED');
    state = res.state;
  }
  assert.equal(state.currentTier, 'BALANCED');

  // Fast frames past cooldown must never exceed BALANCED ceiling
  for (let t = 23000; t <= 60000; t += 1000) {
    const res = recordDrawTimeSample(state, 3, 1000, t, 'BALANCED');
    state = res.state;
  }
  assert.equal(state.currentTier, 'BALANCED');
  assert.equal(resolveEffectiveGraphicsQuality('BALANCED', 'HIGH', true), 'BALANCED');
  assert.equal(resolveEffectiveGraphicsQuality('HIGH', 'LOW', true), 'LOW');
  assert.equal(resolveEffectiveGraphicsQuality('HIGH', 'LOW', false), 'HIGH');
});

test('performanceGovernor ignores background tab pauses and invalid samples', () => {
  const initial = createPerformanceGovernorState('HIGH', 1000);
  const paused = recordDrawTimeSample(initial, 900, 10000, 11000, 'HIGH');
  assert.equal(paused.changed, false);
  assert.equal(paused.state.currentTier, 'HIGH');
  assert.equal(paused.state.slowAccumMs, 0);
});
