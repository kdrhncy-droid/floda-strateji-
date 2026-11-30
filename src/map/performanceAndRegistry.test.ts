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
import {
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  shouldRenderProductionQueueBadge,
} from './mapLabelsAndUnitsRenderer';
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

test('productionBadgeRenderer centers badges squarely on city coordinates and resolves distinct building and soldier art', async () => {
  const {
    computeProductionBadgeLayout,
    resolveBuildingProductionImageUrl,
    resolveRecruitProductionImageUrl,
  } = await import('./productionBadgeRenderer');

  const bareCity = computeProductionBadgeLayout({
    sx: 400,
    sy: 300,
    count: 1,
    zoomK: 1.8,
    nameBox: null,
    armyBox: null,
  });
  assert.equal(
    Math.round(bareCity.startX + bareCity.totalW / 2),
    400,
    'Single badge must center squarely on city sx'
  );
  assert.equal(
    Math.round(bareCity.y + bareCity.totalH / 2),
    300,
    'Bare city badge must center directly on city sy'
  );

  const cityWithNameAndArmy = computeProductionBadgeLayout({
    sx: 500,
    sy: 250,
    count: 2,
    zoomK: 2.5,
    nameBox: { y1: 232, y2: 246 },
    armyBox: { y1: 250, y2: 268 },
  });
  assert.equal(
    Math.round(cityWithNameAndArmy.startX + cityWithNameAndArmy.totalW / 2),
    500,
    'Dual build+recruit badges must remain horizontally centered on city sx'
  );
  assert.ok(
    cityWithNameAndArmy.y + cityWithNameAndArmy.totalH <= 232,
    'Badge stack must sit directly above the city label without overlapping'
  );

  const barracksUrl = resolveBuildingProductionImageUrl('barracks');
  const shipyardUrl = resolveBuildingProductionImageUrl('shipyard');
  const fortressUrl = resolveBuildingProductionImageUrl('fortress');
  const infantryUrl = resolveRecruitProductionImageUrl({ unitMode: 'infantry' }, 'EMPIRES_1440', 0);
  const armorUrl = resolveRecruitProductionImageUrl({ unitMode: 'armor' }, 'WW2_1934', 4);

  assert.notEqual(barracksUrl, shipyardUrl);
  assert.notEqual(barracksUrl, fortressUrl);
  assert.ok(infantryUrl.includes('hud_icon_army'), 'Infantry recruitment uses painted AoH3 soldier emblem');
  assert.ok(armorUrl.includes('tank'), 'WW2 armor recruitment uses tank artwork');
});

test('shouldRenderProductionQueueBadge hides BUILD and RECRUIT badges at zoomed-out macro country overview and shows them when zoomed into cities', () => {
  const desktopLabels = getMapLabelThresholds('BALANCED', false);
  const desktopArmy = getArmyVisibilityZoomThresholds(desktopLabels, 'POLITICAL');
  // Desktop BALANCED threshold = 2.15: zoomed-out country overview (< 2.15) hides BUILD & RECRUIT badges
  assert.equal(shouldRenderProductionQueueBadge(1.0, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(1.4, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(2.14, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(2.15, desktopLabels, desktopArmy), true);
  assert.equal(shouldRenderProductionQueueBadge(3.2, desktopLabels, desktopArmy), true);

  // DETAILED density threshold = 1.85: hidden at macro overview (< 1.85), shown at city/province zoom (>= 1.85)
  const detailedLabels = getMapLabelThresholds('DETAILED', false);
  const detailedArmy = getArmyVisibilityZoomThresholds(detailedLabels, 'POLITICAL');
  assert.equal(shouldRenderProductionQueueBadge(1.1, detailedLabels, detailedArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(1.84, detailedLabels, detailedArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(1.85, detailedLabels, detailedArmy), true);
});

