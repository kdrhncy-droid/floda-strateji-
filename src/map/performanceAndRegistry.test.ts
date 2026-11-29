import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../engine/worldBuilder';
import {
  SCENARIO_CONFIGS,
  getScenarioCampaignLabel,
  getScenarioEraBucket,
  getScenarioRankingsTitle,
  getScenarioStartYear,
} from '../data/scenarioRegistry';
import {
  OwnershipRevisionTracker,
  computeBaseLayerVisualHash,
} from './mapVisualRevisions';
import {
  clearFlagSpriteCache,
  drawCachedNationFlagOnCanvas,
  getFlagSpriteCacheStats,
} from './flagSpriteCache';
import { GameModeId } from '../types/game';

test('OwnershipRevisionTracker skips increments on garrison/economy ticks and bumps on ownerId change', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const tracker = new OwnershipRevisionTracker();

  const rev0 = tracker.getRevision(world.territories);
  assert.equal(rev0, 1);

  // Same reference returns cached revision immediately
  assert.equal(tracker.getRevision(world.territories), 1);

  // New object reference with only garrison/economy changed keeps same revision
  const firstId = Object.keys(world.territories)[0];
  const mutatedStats = {
    ...world.territories,
    [firstId]: {
      ...world.territories[firstId],
      garrison: world.territories[firstId].garrison + 1500,
      baseGdp: world.territories[firstId].baseGdp + 5,
    },
  };
  assert.equal(tracker.getRevision(mutatedStats), 1);

  // Changing ownerId bumps revision immediately
  const conquered = {
    ...mutatedStats,
    [firstId]: {
      ...mutatedStats[firstId],
      ownerId: mutatedStats[firstId].ownerId === '792' ? '300' : '792',
    },
  };
  assert.equal(tracker.getRevision(conquered), 2);
});

test('computeBaseLayerVisualHash stays stable across treasury/garrison ticks in POLITICAL mode and reacts to visual changes', () => {
  const world = initializeWorld2026('WW2_1934');
  const visibleAll = new Set(Object.keys(world.territories));

  const baseHash = computeBaseLayerVisualHash({
    mapMode: 'POLITICAL',
    territories: world.territories,
    nations: world.nations,
    relations: world.relations,
    wars: [],
    playerNationId: '792',
    fogOfWarEnabled: false,
    visibleTerritoryIds: visibleAll,
  });

  // Daily treasury / manpower / garrison tick should NOT invalidate POLITICAL baseCanvas
  const capId = world.nations['792'].capitalTerritoryId;
  const nextNations = {
    ...world.nations,
    '792': {
      ...world.nations['792'],
      treasury: world.nations['792'].treasury + 420,
      manpower: world.nations['792'].manpower + 1200,
    },
  };
  const nextTerrs = {
    ...world.territories,
    [capId]: {
      ...world.territories[capId],
      garrison: world.territories[capId].garrison + 2000,
    },
  };
  const afterEconTickHash = computeBaseLayerVisualHash({
    mapMode: 'POLITICAL',
    territories: nextTerrs,
    nations: nextNations,
    relations: world.relations,
    wars: [],
    playerNationId: '792',
    fogOfWarEnabled: false,
    visibleTerritoryIds: visibleAll,
  });
  assert.equal(
    afterEconTickHash,
    baseHash,
    'POLITICAL baseCanvas visual hash must remain unchanged on treasury/manpower/garrison ticks'
  );

  // Occupation change MUST invalidate baseCanvas hash
  const occupiedTerrs = {
    ...nextTerrs,
    [capId]: {
      ...nextTerrs[capId],
      isOccupied: true,
      occupiedById: '276',
    },
  };
  const afterOccupationHash = computeBaseLayerVisualHash({
    mapMode: 'POLITICAL',
    territories: occupiedTerrs,
    nations: nextNations,
    relations: world.relations,
    wars: [],
    playerNationId: '792',
    fogOfWarEnabled: false,
    visibleTerritoryIds: visibleAll,
  });
  assert.notEqual(
    afterOccupationHash,
    baseHash,
    'Occupation change must invalidate baseCanvas visual hash'
  );
});

test('drawCachedNationFlagOnCanvas falls back safely in headless Node without throwing', () => {
  clearFlagSpriteCache();
  const noop = () => {};
  const stubGrad = { addColorStop: noop };
  const stubCtx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'canvas') return { width: 64, height: 48 };
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => stubGrad;
        }
        return noop;
      },
      set: () => true,
    }
  ) as unknown as CanvasRenderingContext2D;

  assert.doesNotThrow(() => {
    drawCachedNationFlagOnCanvas(stubCtx, 0, 0, 22, 14, '792', 'TR', '#E30A17');
    drawCachedNationFlagOnCanvas(stubCtx, 0, 0, 22, 14, '276', 'DE34', '#4B5563');
  });
  const stats = getFlagSpriteCacheStats();
  assert.equal(typeof stats.size, 'number');
});

test('scenarioRegistry covers every GameModeId with period-authentic metadata', () => {
  const allModes: GameModeId[] = [
    'EMPIRES_1440',
    'WW2_1934',
    'STANDARD_2026',
    'GLOBAL_COALITION_CRISIS',
    'ECONOMIC_HEGEMONY',
    'SANDBOX_EMPIRE',
  ];

  for (const mode of allModes) {
    assert.ok(SCENARIO_CONFIGS[mode], `Missing scenario config for ${mode}`);
  }

  assert.equal(getScenarioStartYear('EMPIRES_1440'), 1440);
  assert.equal(getScenarioStartYear('WW2_1934'), 1934);
  assert.equal(getScenarioStartYear('STANDARD_2026'), 2026);
  assert.equal(getScenarioEraBucket('WW2_1934'), '1934');
  assert.equal(getScenarioRankingsTitle('WW2_1934'), '1934 Küresel Güç Sıralaması');
  assert.equal(getScenarioCampaignLabel('WW2_1934'), '1934: Fırtına Öncesi Sessizlik');
});
