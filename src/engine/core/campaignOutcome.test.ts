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

test('evaluateVictoryProgress computes continent dominance and triggers staged victory at Tier 3 on full maps', async () => {
  const { classifyTerritoryContinent, evaluateVictoryProgress } = await import(
    './victoryProgress'
  );

  assert.equal(classifyTerritoryContinent([13.4, 52.5]), 'EUROPE');
  assert.equal(classifyTerritoryContinent([32.8, 39.9]), 'ASIA'); // Anatolia
  assert.equal(classifyTerritoryContinent([29.0, 41.0]), 'ASIA');
  assert.equal(classifyTerritoryContinent([31.2, 30.0]), 'AFRICA');
  assert.equal(classifyTerritoryContinent([-77.0, 38.9]), 'NORTH_AMERICA');
  assert.equal(classifyTerritoryContinent([-47.9, -15.8]), 'SOUTH_AMERICA');
  assert.equal(classifyTerritoryContinent([151.2, -33.8]), 'OCEANIA');

  // Build a 100-province map across 2 continents (50 Europe, 50 Asia)
  const map: Record<string, Territory> = {};
  for (let i = 0; i < 50; i++) {
    map[`eu_${i}`] = makeTerritory(`eu_${i}`, i < 30 ? 'PLAYER' : 'AI_EU', {
      centroid: [10 + (i % 10), 46 + Math.floor(i / 10)],
      baseGdp: i < 30 ? 20 : 10,
      isCapital: i === 0,
    });
  }
  for (let i = 0; i < 50; i++) {
    map[`as_${i}`] = makeTerritory(`as_${i}`, 'AI_AS', {
      centroid: [80 + (i % 10), 30 + Math.floor(i / 10)],
      baseGdp: 10,
    });
  }

  // Player owns 30/100 (30% world, 60% Europe, 600/1300 = 46.2% GDP) -> Tier 3 GLOBAL_SUPERPOWER!
  const summary = evaluateVictoryProgress(map, 'PLAYER');
  assert.equal(summary.ownedCount, 30);
  assert.equal(summary.totalCount, 100);
  assert.equal(summary.bestContinent?.continentId, 'EUROPE');
  assert.equal(summary.bestContinent?.sharePct, 60);
  assert.equal(summary.currentTier, 'GLOBAL_SUPERPOWER');
  assert.equal(summary.isCampaignVictoryReached, true);
  assert.equal(summary.milestones.filter((m) => m.achieved).length, 3);
  assert.equal(evaluateCampaignOutcome(map, 'PLAYER', false), 'VICTORY');
  assert.equal(evaluateCampaignOutcome(map, 'PLAYER', true), null);
});

