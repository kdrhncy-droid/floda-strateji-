import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCrisisDomain } from './buildingUpgradeActions';
import { resolveSuccessionChoiceDomain } from '../../dynastyAndSuccessionEngine';
import { initializeWorld2026 } from '../../worldBuilder';
import type { CrisisEventDefinition, CrisisEventOption, SuccessionEvent } from '../../../types/game';

describe('Negative treasury preservation on random & dynasty events', () => {
  it('keeps negative treasury negative (never resets to 0) when resolving a random crisis event', () => {
    const world = initializeWorld2026('EMPIRES_1512');
    const playerNationId = '792';
    const player = world.nations[playerNationId];
    const startDebt = -480;
    const nationsWithDebt = {
      ...world.nations,
      [playerNationId]: { ...player, treasury: startDebt },
    };

    const optZero: CrisisEventOption = {
      id: 'opt_zero',
      label: 'Sadece istikrar',
      effectSummary: '+2 İstikrar',
      effects: { stabilityDelta: 2 },
    };
    const optCost: CrisisEventOption = {
      id: 'opt_cost',
      label: 'Harcama yap',
      effectSummary: '-120 Altın',
      effects: { treasuryDelta: -120 },
    };
    const optGain: CrisisEventOption = {
      id: 'opt_gain',
      label: 'Küçük gelir',
      effectSummary: '+150 Altın',
      effects: { treasuryDelta: 150 },
    };
    const activeCrisis: CrisisEventDefinition = {
      id: 'test-crisis',
      title: 'Test Olayı',
      description: 'Test',
      category: 'EKONOMI',
      options: [optZero, optCost, optGain],
    };

    const baseParams = {
      nations: nationsWithDebt,
      territories: world.territories,
      playerNationId,
      activeCrisis,
      tick: 100,
      gameMode: 'EMPIRES_1512' as const,
      newsEvents: [],
    };

    const resZero = resolveCrisisDomain({ ...baseParams, option: optZero });
    assert.equal(resZero.nations?.[playerNationId].treasury, startDebt);

    const resCost = resolveCrisisDomain({ ...baseParams, option: optCost });
    assert.equal(resCost.nations?.[playerNationId].treasury, startDebt - 120);

    const resGain = resolveCrisisDomain({ ...baseParams, option: optGain });
    assert.equal(resGain.nations?.[playerNationId].treasury, startDebt + 150);
  });

  it('keeps negative treasury negative (never snaps to 0) on dynasty succession choices', () => {
    const world = initializeWorld2026('EMPIRES_1512');
    const playerNationId = '792';
    const player = world.nations[playerNationId];
    const startDebt = -350;
    const nationsWithDebt = {
      ...world.nations,
      [playerNationId]: { ...player, treasury: startDebt },
    };

    const activeSuccession = {
      id: 'succ_test',
      nationId: playerNationId,
      isElection: false,
      previousRuler: player.ruler,
      incomingRuler: {
        ...player.ruler,
        fullName: 'Kanuni Sultan Süleyman',
      },
      nextHeir: player.heir,
      options: [],
    } as unknown as SuccessionEvent;

    const next = resolveSuccessionChoiceDomain({
      nations: nationsWithDebt,
      playerNationId,
      activeSuccession,
      option: {
        id: 'CORONATION_DONATIVE',
        label: 'Görkemli Cülus',
        subtitle: 'Tören',
        effectSummary: '-100 Altın',
        goldCost: 100,
        stabilityDelta: 5,
        prestigeDelta: 10,
      },
      tick: 120,
      gameMode: 'EMPIRES_1512' as const,
      newsEvents: [],
      dateStr: '1520',
    });

    assert.equal(next.nations[playerNationId].treasury, startDebt - 100);
  });
});
