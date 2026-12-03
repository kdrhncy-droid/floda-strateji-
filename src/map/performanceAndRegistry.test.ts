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
  shouldRenderConstructionBadgeOnMap,
  shouldRenderProductionQueueBadge,
  shouldRenderRecruitmentBadgeOnMap,
} from './mapLabelsAndUnitsRenderer';
import {
  buildSmoothSphereSvgPath,
  getBaseProjectionScale,
  isProjectedPointInsideSphere,
} from './spatialIndex';
import {
  getSnowfallIntensityAtCoords,
  isSnowfallSeasonActive,
} from './snowEffectRenderer';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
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
  const infantryUrl = resolveRecruitProductionImageUrl({ unitType: 'infantry', unitMode: 'infantry' }, 'EMPIRES_1440', 0);
  const pikeUrl = resolveRecruitProductionImageUrl({ unitType: 'pikeGuard', unitMode: 'infantry' }, 'EMPIRES_1440', 0);
  const lightCavUrl = resolveRecruitProductionImageUrl({ unitType: 'lightCavalry', unitMode: 'armor' }, 'EMPIRES_1440', 0);
  const siegeUrl = resolveRecruitProductionImageUrl({ unitType: 'siegeEngine', unitMode: 'airDrone' }, 'EMPIRES_1440', 0);
  const armorUrl = resolveRecruitProductionImageUrl({ unitMode: 'armor' }, 'WW2_1934', 4);

  assert.notEqual(barracksUrl, shipyardUrl);
  assert.notEqual(barracksUrl, fortressUrl);
  assert.ok(!infantryUrl.includes('hud_icon_army'), 'Recruitment badge must use exact unit oil painting instead of generic hud_icon_army emblem');
  assert.ok(infantryUrl.includes('unit_era1_medieval_infantry'), '1440 infantry recruitment uses medieval infantry portrait');
  assert.ok(pikeUrl.includes('unit_pikeguard_halberd'), 'PikeGuard recruitment uses halberdier portrait');
  assert.ok(lightCavUrl.includes('unit_light_cavalry_akinci'), 'LightCavalry recruitment uses Akinci portrait');
  assert.ok(siegeUrl.includes('unit_siege_cannon_sahi'), 'SiegeEngine recruitment uses Shahi cannon portrait');
  assert.ok(armorUrl.includes('tank'), 'WW2 armor recruitment uses tank artwork');
});

test('shouldRenderProductionQueueBadge & army thresholds hide armies/badges across zoomed-out and regional views and show them only when zoomed in closer', () => {
  const desktopLabels = getMapLabelThresholds('BALANCED', false);
  const desktopArmy = getArmyVisibilityZoomThresholds(desktopLabels, 'POLITICAL');

  // Regional/country overview (e.g. 1.0x..4.24x) keeps country names ON and armies/badges OFF until zoomed in closer (>= 4.25x)
  assert.ok(desktopLabels.nationNameMaxZoom >= 4.2);
  assert.equal(desktopArmy.playerArmyMinZoom, desktopLabels.nationNameMaxZoom);
  assert.equal(shouldRenderProductionQueueBadge(1.0, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(2.45, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(3.8, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(4.2, desktopLabels, desktopArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(4.25, desktopLabels, desktopArmy), true);
  assert.equal(shouldRenderProductionQueueBadge(4.8, desktopLabels, desktopArmy), true);

  // DETAILED density threshold = 3.85: hidden at country/regional overview (< 3.85), shown at tactical zoom (>= 3.85)
  const detailedLabels = getMapLabelThresholds('DETAILED', false);
  const detailedArmy = getArmyVisibilityZoomThresholds(detailedLabels, 'POLITICAL');
  assert.equal(shouldRenderProductionQueueBadge(2.45, detailedLabels, detailedArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(3.84, detailedLabels, detailedArmy), false);
  assert.equal(shouldRenderProductionQueueBadge(3.85, detailedLabels, detailedArmy), true);

  // Construction badges on cities are visible ONLY while the Construction Menu is open and disappear when exiting
  assert.equal(shouldRenderConstructionBadgeOnMap(1.2, true), true);
  assert.equal(shouldRenderConstructionBadgeOnMap(3.5, true), true);
  assert.equal(shouldRenderConstructionBadgeOnMap(5.0, true), true);
  assert.equal(shouldRenderConstructionBadgeOnMap(1.2, false), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(5.0, false), false);

  // Recruitment badges on cities are visible ONLY while Military/Recruitment mode is open and disappear when exiting
  assert.equal(shouldRenderRecruitmentBadgeOnMap(1.2, true), true);
  assert.equal(shouldRenderRecruitmentBadgeOnMap(3.5, true), true);
  assert.equal(shouldRenderRecruitmentBadgeOnMap(5.0, true), true);
  assert.equal(shouldRenderRecruitmentBadgeOnMap(1.2, false), false);
  assert.equal(shouldRenderRecruitmentBadgeOnMap(5.0, false), false);
});

test('snowEffectRenderer activates realistic winter snowfall over cold/alpine latitudes and excludes deserts & summer hemispheres', () => {
  // January (tick 10): active season, Moscow & Erzurum snow, Sahara & Singapore stay at 0
  assert.equal(isSnowfallSeasonActive(10, 'STANDARD_2026'), true);
  assert.ok(getSnowfallIntensityAtCoords(37.6, 55.75, 10, 'STANDARD_2026') > 0.75);
  assert.ok(getSnowfallIntensityAtCoords(41.27, 39.9, 10, 'STANDARD_2026') > 0.45);
  assert.equal(getSnowfallIntensityAtCoords(15.0, 24.0, 10, 'STANDARD_2026'), 0);
  assert.equal(getSnowfallIntensityAtCoords(103.8, 1.35, 10, 'STANDARD_2026'), 0);

  // July (tick 195): Moscow has 0 snowfall, Patagonia & Southern Andes receive austral winter snow
  assert.equal(isSnowfallSeasonActive(195, 'STANDARD_2026'), true);
  assert.equal(getSnowfallIntensityAtCoords(37.6, 55.75, 195, 'STANDARD_2026'), 0);
  assert.ok(getSnowfallIntensityAtCoords(-70.5, -45.5, 195, 'STANDARD_2026') > 0.5);

  // October (tick 285): transitional autumn month before winter snowfall season
  assert.equal(isSnowfallSeasonActive(285, 'STANDARD_2026'), false);
});

test('buildSmoothSphereSvgPath & antimeridian clipping keep 100% of all 1,341 province polygons strictly inside the Earth globe', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const width = 1280;
  const height = 800;
  const proj = geoNaturalEarth1()
    .scale(getBaseProjectionScale(width, height))
    .translate([width / 2, height / 2]);
  const pathGen = geoPath(proj);

  const sphereSvg = buildSmoothSphereSvgPath(proj);
  assert.ok(sphereSvg.startsWith('M') && sphereSvg.endsWith('Z'));

  const sphereRing: [number, number][] = [];
  const re = /[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(sphereSvg)) !== null) {
    sphereRing.push([Number(match[1]), Number(match[2])]);
  }
  assert.ok(sphereRing.length > 360);

  const inPoly = (x: number, y: number) => {
    let inside = false;
    for (let i = 0, j = sphereRing.length - 1; i < sphereRing.length; j = i++) {
      const xi = sphereRing[i][0];
      const yi = sphereRing[i][1];
      const xj = sphereRing[j][0];
      const yj = sphereRing[j][1];
      if (
        yi > y !== yj > y &&
        x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi
      ) {
        inside = !inside;
      }
    }
    return inside;
  };

  for (const feat of world.features) {
    const svg = pathGen(feat) || '';
    const ptRe = /[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
    let pm: RegExpExecArray | null;
    while ((pm = ptRe.exec(svg)) !== null) {
      assert.equal(
        inPoly(Number(pm[1]), Number(pm[2])),
        true,
        `Province ${feat.id} protruded outside Earth globe at (${pm[1]}, ${pm[2]})`
      );
    }
  }

  // Points far outside the globe are rejected by isProjectedPointInsideSphere
  assert.equal(isProjectedPointInsideSphere(proj, -500, -500), false);
  const ankaraPt = proj([32.85, 39.92])!;
  assert.equal(isProjectedPointInsideSphere(proj, ankaraPt[0], ankaraPt[1]), true);
});


