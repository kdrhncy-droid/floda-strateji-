import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAP_UNIT_MAX_SCALE,
  MAP_UNIT_MIN_SCALE,
  boxesCollide,
  buildWarEnemySet,
  computeInternalProvinceBorderAlpha,
  computeMapUnitScale,
  computeWorldLockedCityLabelStyle,
  formatProvinceMapLabel,
  formatTroopBadgeNumber,
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
  sanitizeCityLabelName,
  shouldRenderCapitalFlag,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderProductionQueueBadge,
  shouldRenderProvinceLabel,
} from './mapLabelPolicy';
import {
  computeNationCapitalFlagLayouts,
  resolvePlacedNationCapitalFlags,
} from './nationCapitalFlagRenderer';
import { computeNationRealmTypography, drawNationRealmTypography } from './nationRealmTypography';
import type { ActiveWar } from '../../types/game';

test('formatTroopBadgeNumber formats zero, small garrisons, and thousands accurately', () => {
  assert.equal(formatTroopBadgeNumber(0, 2.0), '0');
  assert.equal(formatTroopBadgeNumber(340, 2.0), '0.3');
  assert.equal(formatTroopBadgeNumber(360, 2.0), '0.4');
  assert.equal(formatTroopBadgeNumber(50, 2.0), '0.1');
  assert.equal(formatTroopBadgeNumber(4200, 1.8), '4.2');
  assert.equal(formatTroopBadgeNumber(14600, 1.8), '15');
  assert.equal(formatTroopBadgeNumber(14600, 2.6), '14.6');
});

test('getMapLabelThresholds orders COMPACT > BALANCED > DETAILED and mobile > desktop', () => {
  const compactDesk = getMapLabelThresholds('COMPACT', false);
  const balancedDesk = getMapLabelThresholds('BALANCED', false);
  const detailedDesk = getMapLabelThresholds('DETAILED', false);
  const balancedMob = getMapLabelThresholds('BALANCED', true);

  assert.ok(compactDesk.capitalNameMinZoom > balancedDesk.capitalNameMinZoom);
  assert.ok(balancedDesk.capitalNameMinZoom > detailedDesk.capitalNameMinZoom);
  assert.ok(balancedMob.capitalNameMinZoom > balancedDesk.capitalNameMinZoom);
  assert.ok(balancedDesk.districtNameMinZoom > balancedDesk.provinceNameMinZoom);
  assert.ok(balancedDesk.provinceNameMinZoom > balancedDesk.capitalNameMinZoom);
  assert.equal(balancedDesk.capitalFlagMaxZoom, balancedDesk.capitalNameMinZoom);
  assert.ok(
    balancedDesk.nationNameMaxZoom < balancedDesk.capitalFlagMaxZoom,
    'Country names must appear further out than where city names vanish and capital flags appear'
  );
  assert.ok(balancedDesk.capitalFlagMinZoom < balancedDesk.nationNameMaxZoom);
});

test('getArmyVisibilityZoomThresholds reveals armies earlier in MILITARY lens than POLITICAL lens', () => {
  const labelTh = getMapLabelThresholds('BALANCED', false);
  const pol = getArmyVisibilityZoomThresholds(labelTh, 'POLITICAL');
  const mil = getArmyVisibilityZoomThresholds(labelTh, 'MILITARY');

  assert.equal(pol.playerArmyMinZoom, labelTh.nationNameMaxZoom);
  assert.equal(pol.foreignArmyMinZoom, labelTh.provinceNameMinZoom);
  assert.ok(mil.playerArmyMinZoom < pol.playerArmyMinZoom);
  assert.equal(mil.foreignArmyMinZoom, labelTh.nationNameMaxZoom);

  // Internal province/city lines disappear below playerArmyMinZoom (where armies vanish)
  assert.equal(computeInternalProvinceBorderAlpha(1.0, pol.playerArmyMinZoom), 0);
  assert.equal(computeInternalProvinceBorderAlpha(2.45, pol.playerArmyMinZoom), 0);
  assert.equal(computeInternalProvinceBorderAlpha(pol.playerArmyMinZoom - 0.01, pol.playerArmyMinZoom), 0);
  assert.ok(computeInternalProvinceBorderAlpha(pol.playerArmyMinZoom, pol.playerArmyMinZoom) > 0);
  assert.equal(computeInternalProvinceBorderAlpha(pol.playerArmyMinZoom + 0.6, pol.playerArmyMinZoom), 0.18);
});

test('production & construction badge gates respect zoom and construction menu flag', () => {
  const labelTh = getMapLabelThresholds('BALANCED', false);
  const armyTh = getArmyVisibilityZoomThresholds(labelTh, 'POLITICAL');

  assert.equal(shouldRenderProductionQueueBadge(2.0, labelTh, armyTh), false);
  assert.equal(shouldRenderProductionQueueBadge(4.2, labelTh, armyTh), false);
  assert.equal(shouldRenderProductionQueueBadge(4.5, labelTh, armyTh), true);

  // New thresholds require closer zoom for cities/flags and hide armies & internal borders sooner on zoom-out
  assert.ok(labelTh.nationNameMaxZoom >= 4.4);
  assert.ok(labelTh.capitalFlagMinZoom >= 3.85);
  assert.ok(labelTh.capitalNameMinZoom >= 5.75);
  assert.ok(labelTh.provinceNameMinZoom >= 6.35);
  assert.ok(labelTh.districtNameMinZoom >= 7.15);

  assert.equal(shouldRenderConstructionBadgeOnMap(3.0, false), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(0.6, true), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(1.2, true), true);
});

test('sanitizeCityLabelName and formatProvinceMapLabel strip dynasty suffixes and wrap cleanly', () => {
  assert.equal(sanitizeCityLabelName('Candaroğulları Sancağı'), 'Kastamonu');
  assert.equal(sanitizeCityLabelName('★ Erzurum Eyaleti (1440)'), 'Erzurum');

  const capHigh = formatProvinceMapLabel('Kostantiniyye', true, false, 4.0, false);
  assert.deepEqual(capHigh, { lines: ['★ Kostantiniyye'], isFull: true });

  const longSelected = formatProvinceMapLabel(
    'Kuzeydoğu Anadolu Serhat Kalesi Merkezi',
    false,
    true,
    3.5,
    false
  );
  assert.equal(longSelected.isFull, true);
  assert.equal(longSelected.lines.length, 2);

  const overviewTruncated = formatProvinceMapLabel(
    'Çok Uzun Bir Tarihi Vilayet Merkezi Adı',
    false,
    false,
    2.0,
    true
  );
  assert.equal(overviewTruncated.isFull, false);
  assert.ok(overviewTruncated.lines[0].endsWith('…'));
});

test('shouldRenderProvinceLabel and shouldRenderCapitalFlag implement 4-stage zoom-out progression', () => {
  const th = getMapLabelThresholds('BALANCED', false);
  // Selected province is always labelled regardless of zoom
  assert.equal(shouldRenderProvinceLabel('district', 1.0, th, true), true);

  // Close zoom: districts, cities, and capitals all visible; capital flags OFF
  assert.equal(shouldRenderProvinceLabel('district', th.districtNameMinZoom + 0.05, th, false), true);
  assert.equal(shouldRenderProvinceLabel('city', th.districtNameMinZoom + 0.05, th, false), true);
  assert.equal(shouldRenderProvinceLabel('capital', th.districtNameMinZoom + 0.05, th, false), true);
  assert.equal(shouldRenderCapitalFlag(th.districtNameMinZoom + 0.05, th), false);

  // Early zoom-out: districts vanish first, then major cities, then capital names
  assert.equal(shouldRenderProvinceLabel('district', th.provinceNameMinZoom + 0.05, th, false), false);
  assert.equal(shouldRenderProvinceLabel('city', th.provinceNameMinZoom + 0.05, th, false), true);
  assert.equal(shouldRenderProvinceLabel('city', th.capitalNameMinZoom + 0.05, th, false), false);
  assert.equal(shouldRenderProvinceLabel('capital', th.capitalNameMinZoom + 0.05, th, false), true);
  assert.equal(shouldRenderCapitalFlag(th.capitalNameMinZoom + 0.05, th), false);

  // Mid zoom-out band (city names gone, before country names take over): capital flags ON, city names OFF
  const midBandZoom = (th.nationNameMaxZoom + th.capitalNameMinZoom) * 0.5;
  assert.equal(shouldRenderProvinceLabel('capital', midBandZoom, th, false), false);
  assert.equal(shouldRenderCapitalFlag(midBandZoom, th), true);
  assert.ok(midBandZoom >= th.nationNameMaxZoom, 'Country names must still be hidden in the mid capital-flag band');

  // Further zoom-out: capital flags disappear completely so ONLY country names remain
  assert.equal(shouldRenderCapitalFlag(th.capitalFlagMinZoom - 0.05, th), false);
  assert.equal(shouldRenderCapitalFlag(2.45, th), false);
  assert.equal(shouldRenderCapitalFlag(1.4, th), false);
});

test('computeNationCapitalFlagLayouts anchors every living country capital and prioritizes player first', async () => {
  const { geoNaturalEarth1 } = await import('d3-geo');
  const projection = geoNaturalEarth1().scale(220).translate([500, 300]);
  const nations = {
    TUR: { id: 'TUR', name: 'Osmanlı', color: '#b91c1c', flagCode: 'TR', capitalTerritoryId: 'P_IST' },
    VEN: { id: 'VEN', name: 'Venedik', color: '#2563eb', flagCode: 'IT', capitalTerritoryId: 'P_VEN' },
    DEAD: { id: 'DEAD', name: 'Yok', color: '#000', flagCode: 'XX', capitalTerritoryId: 'P_NONE' },
  } as unknown as Record<string, import('../../types/game').Nation>;
  const territories = {
    P_IST: { id: 'P_IST', name: 'İstanbul', ownerId: 'TUR', isCapital: true, centroid: [28.97, 41.01], neighbors: [] },
    P_VEN: { id: 'P_VEN', name: 'Venedik', ownerId: 'VEN', isCapital: true, centroid: [12.33, 45.44], neighbors: [] },
    P_VEN2: { id: 'P_VEN2', name: 'Padova', ownerId: 'VEN', isCapital: false, centroid: [11.88, 45.41], neighbors: [] },
  } as unknown as Record<string, import('../../types/game').Territory>;

  const layouts = computeNationCapitalFlagLayouts({
    territories,
    nations,
    projection,
    playerNationId: 'TUR',
  });
  assert.equal(layouts.length, 2, 'Only living nations receive capital flags');
  assert.equal(layouts[0].nationId, 'TUR', 'Player nation capital flag must be prioritized first');
  assert.equal(layouts[0].capitalTerritoryId, 'P_IST');
  assert.equal(layouts[1].nationId, 'VEN');
  assert.equal(layouts[1].capitalTerritoryId, 'P_VEN');
  assert.equal(layouts[1].coreCount, 2);

  // Pan-invariant placement depends strictly on zoomK (never on viewport pan offsets)
  const placedA = resolvePlacedNationCapitalFlags({
    layouts,
    zoomK: 4.1,
    flagW: 12,
    flagH: 8,
  });
  const placedB = resolvePlacedNationCapitalFlags({
    layouts,
    zoomK: 4.1,
    flagW: 12,
    flagH: 8,
  });
  assert.deepEqual(
    placedA.map((p) => p.layout.nationId),
    placedB.map((p) => p.layout.nationId)
  );
  assert.deepEqual(
    placedA.map((p) => p.layout.nationId),
    ['TUR', 'VEN']
  );

  // Oversized province city labels stay capped to refined readable sizes
  const hugeCityStyle = computeWorldLockedCityLabelStyle({
    rawName: 'Konya',
    isCapital: false,
    isDistrictTier: false,
    isSelected: false,
    zoomK: 14.0,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
    worldBounds: { width: 80, height: 60 },
  });
  assert.ok(
    hugeCityStyle.fontSize <= 13.0,
    `Expected oversized city fontSize <= 13.0, got ${hugeCityStyle.fontSize}`
  );
  const hugeCapitalStyle = computeWorldLockedCityLabelStyle({
    rawName: 'Kostantiniyye',
    isCapital: true,
    isDistrictTier: false,
    isSelected: false,
    zoomK: 14.0,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
    worldBounds: { width: 80, height: 60 },
  });
  assert.ok(
    hugeCapitalStyle.fontSize <= 14.5,
    `Expected oversized capital fontSize <= 14.5, got ${hugeCapitalStyle.fontSize}`
  );
});

test('boxesCollide and buildWarEnemySet detect overlaps and enemy nations accurately', () => {
  const placed = [{ x1: 10, y1: 10, x2: 50, y2: 30 }];
  assert.equal(boxesCollide({ x1: 45, y1: 20, x2: 70, y2: 40 }, placed), true);
  assert.equal(boxesCollide({ x1: 60, y1: 10, x2: 90, y2: 30 }, placed), false);

  const wars = [
    { attackers: ['TUR', 'CRI'], defenders: ['HUN', 'VEN'] },
    { attackers: ['POL'], defenders: ['TUR'] },
  ] as unknown as ActiveWar[];
  const enemies = buildWarEnemySet(wars, 'TUR');
  assert.deepEqual([...enemies].sort(), ['HUN', 'POL', 'VEN']);
});

test('computeMapUnitScale keeps army and fleet plaques proportional across mid zoom and gently shrinks on deep close-up', () => {
  // Across normal/mid tactical zoom (4.25x -> 11.5x), scale/zoomK stays constant (world-anchored)
  const midZooms = [4.25, 5.5, 7.0, 9.0, 11.5];
  const baseRatio = computeMapUnitScale(midZooms[0]) / midZooms[0];
  for (const z of midZooms) {
    const ratio = computeMapUnitScale(z) / z;
    assert.ok(
      Math.abs(ratio - baseRatio) < 1e-9,
      `Expected constant world-space size ratio at zoom ${z}, got ${ratio} vs ${baseRatio}`
    );
  }

  // Deep close-up zoom (> 11.5x) gently shrinks slightly instead of bloating, and returns seamlessly on zoom-out
  const scaleAtKnee = computeMapUnitScale(11.5);
  const scaleAt16 = computeMapUnitScale(16.0);
  const scaleAt24 = computeMapUnitScale(24.0);
  assert.ok(scaleAt16 < scaleAtKnee, `Expected gentle shrink at 16x (${scaleAt16}) vs 11.5x (${scaleAtKnee})`);
  assert.ok(scaleAt24 < scaleAt16, `Expected slightly smaller plaque at 24x (${scaleAt24}) vs 16x (${scaleAt16})`);
  assert.ok(scaleAt24 >= 0.45, `Deep zoom scale (${scaleAt24}) must remain crisp and legible`);

  // Extremes clamp cleanly and invalid zoom falls back safely
  assert.equal(computeMapUnitScale(1.0), MAP_UNIT_MIN_SCALE);
  assert.ok(computeMapUnitScale(100) <= MAP_UNIT_MAX_SCALE);
  assert.ok(Number.isFinite(computeMapUnitScale(Number.NaN)));
});

test('findMarchingArmyAtScreenPoint and findProvinceArmyPlateAtScreenPoint detect direct clicks on armies without needing a province polygon beneath', async () => {
  const { geoNaturalEarth1 } = await import('d3-geo');
  const { findMarchingArmyAtScreenPoint, findProvinceArmyPlateAtScreenPoint } =
    await import('../armyHitTest');
  const projection = geoNaturalEarth1().scale(220).translate([500, 300]);
  const transform = { k: 6.6, x: -1200, y: -700 };

  const fromCoords: [number, number] = [28.0, 41.0];
  const toCoords: [number, number] = [30.0, 41.0];
  const p1 = projection(fromCoords)!;
  const p2 = projection(toCoords)!;
  const midX = (p1[0] + (p2[0] - p1[0]) * 0.5) * transform.k + transform.x;
  const midY = (p1[1] + (p2[1] - p1[1]) * 0.5) * transform.k + transform.y;

  const nations = {
    TUR: { id: 'TUR', name: 'Osmanlı', color: '#b91c1c', flagCode: 'TR', capitalTerritoryId: 'P1' },
  } as unknown as Record<string, import('../../types/game').Nation>;
  const territories = {
    P1: {
      id: 'P1',
      name: 'İstanbul',
      ownerId: 'TUR',
      garrison: 25000,
      units: { infantry: 25000, armor: 0, airDrone: 0 },
      ownArmies: [
        { id: 'st1', troops: 15000, units: { infantry: 15000, armor: 0, airDrone: 0 } },
        { id: 'st2', troops: 10000, units: { infantry: 10000, armor: 0, airDrone: 0 } },
      ],
      centroid: fromCoords,
      neighbors: ['P2'],
    },
    P2: {
      id: 'P2',
      name: 'İzmit',
      ownerId: 'TUR',
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      centroid: toCoords,
      neighbors: ['P1'],
    },
  } as unknown as Record<string, import('../../types/game').Territory>;

  const hitMv = findMarchingArmyAtScreenPoint({
    clickX: midX,
    clickY: midY,
    movements: [
      {
        id: 'mv-1',
        ownerId: 'TUR',
        fromTerritoryId: 'P1',
        toTerritoryId: 'P2',
        fromCoords,
        toCoords,
        troops: 12000,
        units: { infantry: 12000, armor: 0, airDrone: 0 },
        progress: 50,
        isAttack: false,
      },
    ],
    territories,
    nations,
    relations: {},
    projection,
    transform,
    playerNationId: 'TUR',
    fogOfWarEnabled: false,
    minArmyZoom: 4.25,
  });
  assert.equal(hitMv?.id, 'mv-1', 'Direct tap on a marching army mid-route must select it');

  // Stationary vertically stacked upper plate (st2) positioned above centroid
  const unitScale = computeMapUnitScale(transform.k);
  const p1ScreenX = p1[0] * transform.k + transform.x;
  const p1ScreenY = p1[1] * transform.k + transform.y;
  const baseBadgeY = p1ScreenY + Math.max(8, (18 * 0.5 + 1.5) * unitScale);
  const lowerPlateY = baseBadgeY + (18 + 2.5) * unitScale;

  const th = getMapLabelThresholds('BALANCED', false);
  const armyTh = { playerArmyMinZoom: 4.25, enemyBorderArmyMinZoom: 4.25, foreignArmyMinZoom: 4.65 };
  const hitLower = findProvinceArmyPlateAtScreenPoint({
    clickX: p1ScreenX,
    clickY: lowerPlateY,
    territories,
    nations,
    relations: {},
    warEnemySet: new Set(),
    projection,
    transform,
    playerNationId: 'TUR',
    selectedTerritoryId: null,
    mapMode: 'POLITICAL',
    fogOfWarEnabled: false,
    labelThresholds: th,
    armyThresholds: armyTh,
  });
  assert.equal(hitLower?.territoryId, 'P1');
  assert.equal(hitLower?.stackId, 'st2', 'Clicking lower downward-stacked plate must target st2 directly');

  // Enlarged unit scale remains crisp across tactical zoom
  assert.ok(computeMapUnitScale(6.0) >= 0.45, 'Mid-zoom army scale should be comfortably larger');
  assert.ok(computeMapUnitScale(11.5) > 0.85, 'Close-zoom knee army scale should be prominent');

  // Rebel-held province plate reports REBEL_DEFENDER_ID ('rebels') rather than the legal sovereign
  const { REBEL_DEFENDER_ID } = await import('../../engine/core/rebelHelpers');
  const rebelTerrs = {
    ...territories,
    P2: {
      ...territories.P2,
      rebelHeld: true,
      garrison: 6000,
      units: { infantry: 4800, armor: 1200, airDrone: 0 },
    },
  } as unknown as Record<string, import('../../types/game').Territory>;
  const p2ScreenX = p2[0] * transform.k + transform.x;
  const p2ScreenY = p2[1] * transform.k + transform.y;
  const p2PlateY = p2ScreenY + Math.max(8, (18 * 0.5 + 1.5) * unitScale);
  const hitRebel = findProvinceArmyPlateAtScreenPoint({
    clickX: p2ScreenX,
    clickY: p2PlateY,
    territories: rebelTerrs,
    nations,
    relations: {},
    warEnemySet: new Set(),
    projection,
    transform,
    playerNationId: 'TUR',
    selectedTerritoryId: null,
    mapMode: 'POLITICAL',
    fogOfWarEnabled: false,
    labelThresholds: th,
    armyThresholds: armyTh,
  });
  assert.equal(hitRebel?.territoryId, 'P2');
  assert.equal(hitRebel?.ownerId, REBEL_DEFENDER_ID, 'Rebel army plate must belong to REBEL_DEFENDER_ID');
  assert.equal(hitRebel?.troops, 6000);
});

test('computePolygonPoleOfInaccessibility finds thickest interior lobe of L-shaped polygon and drawProvinceNameLabel stays locked to sx with zero drift', async () => {
  const { computePolygonPoleOfInaccessibility } = await import('../../engine/world/polylabel');
  const { drawProvinceNameLabel } = await import('./provinceUnitPlatesRenderer');

  // L-shaped polygon: thick main square [0..4, 0..4] + thin horizontal arm [4..10, 0..0.6]
  const lShapeRing: number[][][] = [
    [
      [0, 0],
      [10, 0],
      [10, 0.6],
      [4, 0.6],
      [4, 4],
      [0, 4],
      [0, 0],
    ],
  ];
  const pole = computePolygonPoleOfInaccessibility(lShapeRing);
  assert.ok(pole !== null, 'Polylabel must return a valid interior point');
  assert.ok(
    pole.point[0] > 1.2 && pole.point[0] < 2.8 && pole.point[1] > 1.2 && pole.point[1] < 2.8,
    `Expected Polylabel inside the thick [0..4, 0..4] belly, got [${pole.point[0]}, ${pole.point[1]}]`
  );
  assert.ok(pole.radius > 1.2, `Expected inscribed circle radius > 1.2, got ${pole.radius}`);

  // 1. Horizontal overlap with vertical room inside polygon: keeps exact sx (zero horizontal drift)
  //    and clears the higher-priority label cleanly without overlapping.
  const drawnCoords: { text: string; x: number; y: number }[] = [];
  const fakeCtx = {
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    lineJoin: 'round',
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: '',
    measureText: (txt: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(String(fakeCtx.font || '10px'));
      const px = match ? parseFloat(match[1]) : 10;
      return { width: txt.length * px * 0.54 };
    },
    strokeText: () => {},
    fillText: (text: string, x: number, y: number) => {
      drawnCoords.push({ text, x, y });
    },
  } as unknown as CanvasRenderingContext2D;

  const placedBoxes = [{ x1: 280, y1: 192, x2: 340, y2: 204 }];
  const clearedRes = drawProvinceNameLabel({
    ctx: fakeCtx,
    territory: { id: 'T1', name: 'Tekfurdağı' } as unknown as import('../../types/game').Territory,
    sx: 300,
    sy: 200,
    zoomK: 8.0,
    isSelected: false,
    isPlayerTerritory: true,
    isEnemy: false,
    isCapital: false,
    isDistrictTier: true,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
    worldBounds: { width: 4.7, height: 5.6 },
    placedBoxes,
  });

  assert.equal(clearedRes.namePlaced, true, 'Province with vertical polygon room clears higher-priority neighbor');
  assert.equal(drawnCoords.length, 1);
  assert.equal(drawnCoords[0].x, 300, 'Province name must never drift horizontally off its Polylabel sx');
  assert.ok(
    fakeCtx.fillStyle === '#05070B' || fakeCtx.fillStyle === '#0D1117',
    `Expected black cartographic ink fill for city names, got ${String(fakeCtx.fillStyle)}`
  );
  assert.ok(
    clearedRes.placedNameBox !== null &&
      (clearedRes.placedNameBox.y1 >= 204 || clearedRes.placedNameBox.y2 <= 192),
    'Placed box must not vertically overlap the higher-priority box'
  );

  // 2. Total overlap with zero room inside a tiny polygon: yields gracefully instead of drawing on top
  const blockedBoxes = [{ x1: 260, y1: 160, x2: 340, y2: 240 }];
  const yieldedRes = drawProvinceNameLabel({
    ctx: fakeCtx,
    territory: { id: 'T2', name: 'Kütahya' } as unknown as import('../../types/game').Territory,
    sx: 300,
    sy: 200,
    zoomK: 5.0,
    isSelected: false,
    isPlayerTerritory: true,
    isEnemy: false,
    isCapital: false,
    isDistrictTier: true,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
    worldBounds: { width: 3.0, height: 2.0 },
    placedBoxes: blockedBoxes,
  });
  assert.equal(yieldedRes.namePlaced, false, 'Lower-priority label must never draw on top of an existing city label');

  // 3. Real 1440 Marmara geometry (Konstantinopolis + neighbors): zero overlapping boxes across zooms
  const { initializeWorld2026 } = await import('../../engine/worldBuilder');
  const { geoNaturalEarth1, geoPath } = await import('d3-geo');
  const world = initializeWorld2026('EMPIRES_1440');
  const projection = geoNaturalEarth1().scale(220).translate([500, 300]);
  const pathGen = geoPath().projection(projection);
  const featMap = new Map(world.features.map((f) => [f.id, f]));
  const marmaraIds = ['792_IST', '792_EDR', '792_BUR', '792_TKD', '792_KRK', '792_KOC', '792_YLV', '792_SAK'];

  for (const zoomK of [4.6, 7.0, 11.0, 16.0]) {
    const boxes: import('./mapLabelPolicy').PlacedBox[] = [];
    let istPlaced = false;
    for (const id of marmaraIds) {
      const t = world.territories[id];
      const f = featMap.get(id)!;
      const b = pathGen.bounds(f as unknown as import('d3-geo').GeoPermissibleObjects);
      const p = projection(t.centroid)!;
      const r = drawProvinceNameLabel({
        ctx: fakeCtx,
        territory: t,
        sx: p[0] * zoomK,
        sy: p[1] * zoomK,
        zoomK,
        isSelected: false,
        isPlayerTerritory: t.ownerId === 'TUR',
        isEnemy: false,
        isCapital: Boolean(t.isCapital),
        isDistrictTier: Boolean(t.isDistrict) && !t.isCapital,
        isMobileViewport: false,
        mapLabelScaleMultiplier: 1.0,
        worldBounds: { width: b[1][0] - b[0][0], height: b[1][1] - b[0][1] },
        placedBoxes: boxes,
      });
      if (id === '792_IST') istPlaced = r.namePlaced;
    }
    assert.equal(istPlaced, true, `Konstantinopolis must always be placed at zoom ${zoomK}`);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlaps = a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
        assert.equal(overlaps, false, `Marmara city boxes ${i} and ${j} must never overlap at zoom ${zoomK}`);
      }
    }
  }
});

test('computeNationRealmTypography scales country names proportionally to realm size, wraps compact multi-word titles, and spreads wide empires', () => {
  const fakeCtx = {
    font: '',
    measureText: (txt: string) => {
      const match = /(\d+(?:\.\d+)?)px/.exec(String(fakeCtx.font || '10px'));
      const px = match ? parseFloat(match[1]) : 10;
      return { width: txt.length * px * 0.56 };
    },
  } as unknown as CanvasRenderingContext2D;

  const empire = computeNationRealmTypography({
    ctx: fakeCtx,
    spanW: 760,
    spanH: 380,
    worldSpanW: 220,
    solidWorldArea: 14000,
    coreCount: 45,
    shortNameUpper: 'OSMANLI',
    ultraShortNameUpper: 'OSMANLI',
    isPlayer: true,
    zoomK: 3.4,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
  });
  const medium = computeNationRealmTypography({
    ctx: fakeCtx,
    spanW: 165,
    spanH: 105,
    worldSpanW: 50,
    solidWorldArea: 950,
    coreCount: 8,
    shortNameUpper: 'MACARİSTAN',
    ultraShortNameUpper: 'MACARİSTAN',
    isPlayer: false,
    zoomK: 3.4,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
  });
  const small = computeNationRealmTypography({
    ctx: fakeCtx,
    spanW: 54,
    spanH: 47,
    worldSpanW: 15.8,
    solidWorldArea: 97,
    coreCount: 13,
    shortNameUpper: 'DANİMARKA',
    ultraShortNameUpper: 'DANİMARKA',
    isPlayer: false,
    zoomK: 3.4,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
  });
  const compactMultiWord = computeNationRealmTypography({
    ctx: fakeCtx,
    spanW: 115,
    spanH: 135,
    worldSpanW: 34,
    solidWorldArea: 1200,
    coreCount: 10,
    shortNameUpper: 'BÜYÜK ORDA',
    ultraShortNameUpper: 'BÜYÜK ORDA',
    isPlayer: false,
    zoomK: 3.4,
    isMobileViewport: false,
    mapLabelScaleMultiplier: 1.0,
  });

  assert.ok(empire !== null && medium !== null && small !== null && compactMultiWord !== null);
  assert.ok(
    empire!.fontSize > 17 && empire!.fontSize > medium!.fontSize,
    `Giant empire fontSize (${empire!.fontSize}) should exceed old 12.5px cap and medium (${medium!.fontSize})`
  );
  assert.ok(
    medium!.fontSize > small!.fontSize && small!.fontSize <= 8.5,
    `Medium realm (${medium!.fontSize}) must exceed small coastal realm (${small!.fontSize}) contained inside borders`
  );
  assert.deepEqual(
    empire!.lines,
    ['O S M A N L I'],
    'Wide empire earns cartographic letter spacing'
  );
  assert.deepEqual(
    compactMultiWord!.lines,
    ['BÜYÜK', 'ORDA'],
    'Compact/tall multi-word country stacks into 2 balanced lines to fit its territory shape'
  );

  // Verify ALL country names (player + non-player) use semi-transparent blackish ink
  const drawnFills: string[] = [];
  const spyCtx = {
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    lineJoin: 'round',
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: '',
    globalAlpha: 1,
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    strokeText: () => {},
    fillText: () => { drawnFills.push(String(spyCtx.fillStyle)); },
  } as unknown as CanvasRenderingContext2D;

  drawNationRealmTypography({
    ctx: spyCtx, typography: empire!, x: 100, y: 100, angleRad: 0, alpha: 1, isPlayer: true, isAtWarWithPlayer: false,
  });
  drawNationRealmTypography({
    ctx: spyCtx, typography: small!, x: 200, y: 200, angleRad: 0, alpha: 1, isPlayer: false, isAtWarWithPlayer: true,
  });
  assert.equal(drawnFills.length, 2);
  assert.ok(/^rgba\((?:[0-9]|1[0-9]),\s*(?:[0-9]|1[0-9]),\s*(?:[0-9]|1[0-9]),\s*0\.[789][0-9]\)$/.test(drawnFills[0]), `Expected high-contrast blackish fill for player, got ${drawnFills[0]}`);
  assert.ok(/^rgba\((?:[0-9]|1[0-9]),\s*(?:[0-9]|1[0-9]),\s*(?:[0-9]|1[0-9]),\s*0\.[789][0-9]\)$/.test(drawnFills[1]), `Expected high-contrast blackish fill for non-player, got ${drawnFills[1]}`);
});

