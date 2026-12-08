import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  collectWartimeFrameCache,
  computeEffectiveMapDpr,
  computeMapAnimationFrameIntervalMs,
  PULSE_LABEL_REFRESH_INTERVAL_MS,
} from './wartimeRenderPerfHelpers';
import type { Territory } from '../types/game';

describe('wartimeRenderPerfHelpers', () => {
  it('caps DPR on 3x mobile Retina viewports to prevent thermal throttling', () => {
    assert.equal(computeEffectiveMapDpr(3, 'HIGH', true), 1.5);
    assert.equal(computeEffectiveMapDpr(3, 'BALANCED', true), 1.5);
    assert.equal(computeEffectiveMapDpr(3, 'LOW', true), 1.0);
    assert.equal(computeEffectiveMapDpr(1.25, 'HIGH', true), 1.25);
    assert.equal(computeEffectiveMapDpr(2, 'HIGH', false), 2);
  });

  it('caps wartime RAF intervals to ~30fps on mobile and ~60fps on desktop (never 0ms)', () => {
    const mobileWar = computeMapAnimationFrameIntervalMs({
      speed: 2,
      isMobileViewport: true,
      graphicsQuality: 'HIGH',
      hasSmoothMarch: true,
      stillPulsing: false,
      hasActiveCombatVfx: true,
      hasActiveSnowfall: false,
    });
    assert.ok(mobileWar >= 33, `Expected mobile war interval >= 33ms, got ${mobileWar}`);

    const mobileFast = computeMapAnimationFrameIntervalMs({
      speed: 4,
      isMobileViewport: true,
      graphicsQuality: 'HIGH',
      hasSmoothMarch: true,
      stillPulsing: true,
      hasActiveCombatVfx: true,
      hasActiveSnowfall: false,
    });
    assert.ok(mobileFast >= 42, `Expected mobile speed 4 interval >= 42ms, got ${mobileFast}`);

    const desktopWar = computeMapAnimationFrameIntervalMs({
      speed: 2,
      isMobileViewport: false,
      graphicsQuality: 'HIGH',
      hasSmoothMarch: true,
      stillPulsing: false,
      hasActiveCombatVfx: true,
      hasActiveSnowfall: false,
    });
    assert.equal(desktopWar, 16);
    assert.ok(PULSE_LABEL_REFRESH_INTERVAL_MS >= 100);
  });

  it('collects besieged territories and local theater context once per state snapshot', () => {
    const t1 = {
      id: 't1',
      ownerId: '792',
      centroid: [29, 41],
      neighbors: ['t2'],
    } as unknown as Territory;
    const t2 = {
      id: 't2',
      ownerId: '300',
      centroid: [24, 38],
      neighbors: ['t1'],
      siege: { attackerId: '792', defenderId: '300', progress: 35 },
    } as unknown as Territory;

    const cache = collectWartimeFrameCache({
      territories: { t1, t2 },
      playerNationId: '792',
      movements: [],
      battles: [],
      navalFleets: [],
      seaArmies: [],
      navalBattles: [],
    });

    assert.equal(cache.besiegedTerritories.length, 1);
    assert.equal(cache.besiegedTerritories[0].id, 't2');
    assert.ok(cache.theaterContext.localTerritoryIds.has('t1'));
    assert.ok(cache.theaterContext.localTerritoryIds.has('t2'));
  });
});
