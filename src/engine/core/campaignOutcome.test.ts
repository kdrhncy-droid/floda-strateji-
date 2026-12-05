import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCampaignOutcome } from './campaignOutcome';
import type { ActiveWar, Territory } from '../../types/game';

function makeTerritory(
  id: string,
  ownerId: string,
  extra?: Partial<Territory>
): Territory {
  return {
    id,
    ownerId,
    coreOwnerId: ownerId,
    ...extra,
  } as Territory;
}

test('evaluateCampaignOutcome returns VICTORY at >=45% territory control unless dismissed', () => {
  const territories: Record<string, Territory> = {};
  for (let i = 0; i < 10; i++) {
    territories[`t${i}`] = makeTerritory(`t${i}`, i < 5 ? 'PLAYER' : 'AI');
  }
  assert.equal(evaluateCampaignOutcome(territories, 'PLAYER', false), 'VICTORY');
  assert.equal(evaluateCampaignOutcome(territories, 'PLAYER', true), null);
});

test('evaluateCampaignOutcome returns DEFEAT at 0 owned territories unless deferred by active wartime occupation or peace dictate', () => {
  const territories: Record<string, Territory> = {
    t1: makeTerritory('t1', 'AI', {
      isOccupied: true,
      occupiedFromId: 'PLAYER',
      coreOwnerId: 'PLAYER',
    }),
    t2: makeTerritory('t2', 'AI'),
  };

  assert.equal(evaluateCampaignOutcome(territories, 'PLAYER', false), 'DEFEAT');
  assert.equal(
    evaluateCampaignOutcome(territories, 'PLAYER', false, {
      hasPendingEnemyPeaceDictate: true,
    }),
    null
  );

  const activeWar = {
    id: 'w1',
    attackerId: 'AI',
    defenderId: 'PLAYER',
    attackers: ['AI'],
    defenders: ['PLAYER'],
  } as ActiveWar;

  assert.equal(
    evaluateCampaignOutcome(territories, 'PLAYER', false, {
      activeWars: [activeWar],
    }),
    null
  );
});
