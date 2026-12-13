import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { geoNaturalEarth1 } from 'd3-geo';
import { computeWorldLockedCityLabelStyle, getArmyVisibilityZoomThresholds, getMapLabelThresholds } from './labels/mapLabelPolicy';
import { renderArmyMovementsLayer, renderSeaArmiesLayer } from './mapPolygonRenderer';
import { findMarchingArmyAtScreenPoint, findProvinceArmyPlateAtScreenPoint } from './armyHitTest';
import type { GeoCountryFeature } from '../engine/worldBuilder';
import type { ActiveBattle, ActiveNavalBattle, ActiveWar, ArmyMovement, DiplomaticRelation, Nation, NavalFleet, SeaArmy, Territory } from '../types/game';

const regHooks = (
  nodeModule as unknown as {
    registerHooks?: (hooks: {
      load: (url: string, context: unknown, nextLoad: (u: string, c: unknown) => unknown) => unknown;
    }) => void;
  }
).registerHooks;
if (regHooks) {
  regHooks({
    load(url, context, nextLoad) {
      if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
        return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
      }
      return nextLoad(url, context);
    },
  });
}

function createSpyCanvas() {
  const texts: string[] = [];
  const fills: string[] = [];
  const strokes: string[] = [];
  const moveTos: Array<[number, number]> = [];
  let roundRectCount = 0;
  let fillRectCount = 0;
  const state: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000' };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, prop: string) {
      if (prop === 'save') return () => stack.push({ ...target });
      if (prop === 'restore') return () => Object.assign(target, stack.pop() || {});
      if (prop === 'moveTo') return (x: number, y: number) => moveTos.push([x, y]);
      if (prop === 'fill') return () => fills.push(String(target.fillStyle));
      if (prop === 'stroke') return () => strokes.push(String(target.strokeStyle));
      if (prop === 'fillText') return (txt: string) => texts.push(String(txt));
      if (prop === 'roundRect') return () => { roundRectCount += 1; };
      if (prop === 'fillRect') return () => { fillRectCount += 1; };
      if (prop === 'measureText') {
        return (txt: string) => {
          const match = /(\d+(?:\.\d+)?)px/.exec(String(target.font || '10px'));
          const px = match ? parseFloat(match[1]) : 10;
          return { width: String(txt).length * px * 0.52 };
        };
      }
      if (prop === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop: string, val) {
      target[prop] = val;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    getTexts: () => texts,
    getFills: () => fills,
    getStrokes: () => strokes,
    getMoveTos: () => moveTos,
    getRoundRectCount: () => roundRectCount,
    getFillRectCount: () => fillRectCount,
  };
}

function buildTheaterFixture() {
  const nations = {
    TUR: { id: 'TUR', name: 'Osmanlı', flagCode: 'TUR', color: '#b91c1c', capitalTerritoryId: 'T_IST' },
    FRA: { id: 'FRA', name: 'Fransa', flagCode: 'FRA', color: '#2563eb', capitalTerritoryId: 'T_PAR' },
    CAS: { id: 'CAS', name: 'Kastilya', flagCode: 'CAS', color: '#eab308', capitalTerritoryId: 'T_MAD' },
    MING: { id: 'MING', name: 'Ming', flagCode: 'MNG', color: '#f97316', capitalTerritoryId: 'T_BEJ' },
  } as unknown as Record<string, Nation>;

  const territories = {
    T_IST: {
      id: 'T_IST', name: 'İstanbul', ownerId: 'TUR', garrison: 12000,
      units: { infantry: 12000, armor: 0, airDrone: 0 },
      centroid: [29.0, 41.0], neighbors: ['T_ED'], isCoastal: true, isCapital: true,
    },
    T_ED: {
      id: 'T_ED', name: 'Edirne', ownerId: 'TUR', garrison: 8000,
      units: { infantry: 8000, armor: 0, airDrone: 0 },
      centroid: [26.5, 41.6], neighbors: ['T_IST', 'T_FIL'], isCoastal: false,
    },
    T_FIL: {
      id: 'T_FIL', name: 'Filibe', ownerId: 'CAS', garrison: 7000,
      units: { infantry: 7000, armor: 0, airDrone: 0 },
      centroid: [24.7, 42.1], neighbors: ['T_ED'], isCoastal: false,
    },
    T_PAR: {
      id: 'T_PAR', name: 'Paris', ownerId: 'FRA', garrison: 22000,
      units: { infantry: 22000, armor: 0, airDrone: 0 },
      centroid: [2.3, 48.8], neighbors: ['T_MAD'], isCoastal: false, isCapital: true,
    },
    T_MAD: {
      id: 'T_MAD', name: 'Madrid', ownerId: 'CAS', garrison: 18000,
      units: { infantry: 18000, armor: 0, airDrone: 0 },
      centroid: [-3.7, 40.4], neighbors: ['T_PAR'], isCoastal: false, isCapital: true,
    },
    T_BEJ: {
      id: 'T_BEJ', name: 'Pekin', ownerId: 'MING', garrison: 45000,
      units: { infantry: 45000, armor: 0, airDrone: 0 },
      centroid: [116.4, 39.9], neighbors: [], isCoastal: false, isCapital: true,
    },
  } as unknown as Record<string, Territory>;

  const features = Object.values(territories).map((t) => ({
    id: t.id,
    type: 'Feature',
    properties: { name: t.name },
    geometry: { type: 'Polygon', coordinates: [[[t.centroid[0] - 0.5, t.centroid[1] - 0.5], [t.centroid[0] + 0.5, t.centroid[1] - 0.5], [t.centroid[0] + 0.5, t.centroid[1] + 0.5], [t.centroid[0] - 0.5, t.centroid[1] + 0.5], [t.centroid[0] - 0.5, t.centroid[1] - 0.5]]] },
  })) as unknown as GeoCountryFeature[];

  return { nations, territories, features };
}

test('computeWorldLockedCityLabelStyle scales city fontSize 1:1 with zoomK and preserves line wrapping', () => {
  const zooms = [5.8, 7.8, 11.0];
  const styles = zooms.map((zoomK) =>
    computeWorldLockedCityLabelStyle({
      rawName: 'Bursa Sancağı',
      isCapital: false,
      isDistrictTier: false,
      isSelected: false,
      zoomK,
      isMobileViewport: false,
      mapLabelScaleMultiplier: 1.0,
      worldBounds: { width: 12, height: 10 },
    })
  );

  assert.deepEqual(styles[0].lines, ['Bursa']);
  assert.deepEqual(styles[1].lines, styles[0].lines);
  assert.deepEqual(styles[2].lines, styles[0].lines);
  assert.equal(styles[0].worldFontSize, styles[1].worldFontSize);
  assert.equal(styles[1].worldFontSize, styles[2].worldFontSize);

  const ratio0 = styles[0].fontSize / zooms[0];
  const ratio1 = styles[1].fontSize / zooms[1];
  const ratio2 = styles[2].fontSize / zooms[2];
  assert.ok(Math.abs(ratio0 - ratio1) < 1e-6);
  assert.ok(Math.abs(ratio1 - ratio2) < 1e-6);
});

test('distant naval battles, fleets, sea armies, allied movements, land battles, and troop shields remain hidden even with fogOfWarEnabled=false', async () => {
  const { isNavalFleetVisible, renderNavalFleetsLayer } = await import('./navalFleetsRenderer');
  const { renderMapLabelsAndBattles } = await import('./mapLabelsAndUnitsRenderer');
  const { nations, territories, features } = buildTheaterFixture();
  const projection = geoNaturalEarth1().scale(220).translate([500, 300]);
  const labelThresholds = getMapLabelThresholds('BALANCED', false);
  const armyThresholds = getArmyVisibilityZoomThresholds(labelThresholds, 'POLITICAL');
  const allVisibleIds = new Set(Object.keys(territories));
  const relations: Record<string, DiplomaticRelation> = {
    FRA_TUR: {
      nationA: 'FRA',
      nationB: 'TUR',
      score: 80,
      isAllied: true,
      allianceType: 'DEFENSIVE',
      truceUntilTick: 0,
      hasNonAggression: false,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: true,
    },
  };

  // 1. Distant naval fleet vs nearby enemy naval fleet
  const distantFleet: NavalFleet = {
    id: 'nf_pac', name: 'Pasifik Filosu', ownerId: 'MING', homePortTerritoryId: 'T_BEJ',
    coords: [130, 30], eraTier: 1, ships: { heavy: 8, ranged: 4, fast: 4 }, morale: 100, hpPct: 100,
  };
  const nearbyFleet: NavalFleet = {
    id: 'nf_aegean', name: 'Ege Filosu', ownerId: 'CAS', homePortTerritoryId: 'T_FIL',
    coords: [25.5, 39.0], eraTier: 1, ships: { heavy: 4, ranged: 4, fast: 2 }, morale: 100, hpPct: 100,
  };

  assert.equal(
    isNavalFleetVisible({
      fleet: distantFleet, playerNationId: 'TUR', territories, fogOfWarEnabled: false,
      visibleTerritoryIds: allVisibleIds, zoomK: 6.0,
      minPlayerZoom: armyThresholds.playerArmyMinZoom,
      minForeignZoom: armyThresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    false,
    'Distant Pacific fleet must remain hidden even when fogOfWarEnabled is false'
  );
  assert.equal(
    isNavalFleetVisible({
      fleet: nearbyFleet, playerNationId: 'TUR', territories, fogOfWarEnabled: false,
      visibleTerritoryIds: allVisibleIds, zoomK: 6.6,
      minPlayerZoom: armyThresholds.playerArmyMinZoom,
      minForeignZoom: armyThresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    true,
    'Fleet near Turkish theater must remain visible'
  );

  // 2. Distant active naval battle (DENİZ R1 in East China Sea) must not draw
  const distantNavalBattle: ActiveNavalBattle = {
    id: 'nb_far', seaZoneName: 'Doğu Çin Denizi', coords: [125, 30],
    attackerId: 'CAS', defenderId: 'MING', attackerFleetId: 'nf_1', defenderFleetId: 'nf_2',
    attackerShips: { heavy: 5, ranged: 3, fast: 2 }, defenderShips: { heavy: 5, ranged: 3, fast: 2 },
    attackerInitialShips: 10, defenderInitialShips: 10, attackerEraTier: 1, defenderEraTier: 1,
    attackerMorale: 90, defenderMorale: 90, round: 3, startedTick: 1,
  };
  const distantNavalCenter = projection([125, 30])!;
  const distantNavalSpy = createSpyCanvas();
  renderNavalFleetsLayer({
    ctx: distantNavalSpy.ctx,
    width: 1400,
    height: 900,
    transform: {
      k: 6.0,
      x: 700 - distantNavalCenter[0] * 6.0,
      y: 450 - distantNavalCenter[1] * 6.0,
    },
    navalFleets: [],
    navalBattles: [distantNavalBattle],
    territories,
    nations,
    wars: [],
    projection,
    playerNationId: 'TUR',
    selectedNavalFleetId: null,
    navalFleetOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: allVisibleIds,
    minPlayerZoom: armyThresholds.playerArmyMinZoom,
    minForeignZoom: armyThresholds.foreignArmyMinZoom,
  });
  assert.equal(
    distantNavalSpy.getTexts().some((t) => t.includes('DENİZ R')),
    false,
    'Distant DENİZ R3 naval battle badge outside player theater must not render'
  );

  // 3. Distant embarked SeaArmy (allied France in Bay of Biscay) hidden even with FoW off
  const biscayPt = projection([-4, 46])!;
  const seaArmySpy = createSpyCanvas();
  const distantAllySeaArmy: SeaArmy = {
    id: 'sa_fra', ownerId: 'FRA', name: 'Atlantik Ordusu', troops: 14000,
    units: { infantry: 14000, armor: 0, airDrone: 0 }, coords: [-4, 46],
  };
  renderSeaArmiesLayer({
    ctx: seaArmySpy.ctx,
    width: 1400,
    height: 900,
    transform: { k: 6.0, x: 700 - biscayPt[0] * 6.0, y: 450 - biscayPt[1] * 6.0 },
    seaArmies: [distantAllySeaArmy],
    territories,
    nations,
    relations,
    wars: [],
    projection,
    playerNationId: 'TUR',
    selectedSeaArmyId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: allVisibleIds,
    minArmyZoom: armyThresholds.playerArmyMinZoom,
    foreignArmyMinZoom: armyThresholds.foreignArmyMinZoom,
  });
  assert.equal(seaArmySpy.getRoundRectCount(), 0, 'Distant allied sea armies must be hidden outside local theater');

  // 4. Distant allied movement (FRA -> CAS in Iberia) is neither rendered nor clickable
  const distantMv: ArmyMovement = {
    id: 'mv_iberia', ownerId: 'FRA', fromTerritoryId: 'T_PAR', toTerritoryId: 'T_MAD',
    fromCoords: [2.3, 48.8], toCoords: [-3.7, 40.4],
    troops: 15000, units: { infantry: 15000, armor: 0, airDrone: 0 }, progress: 50, isAttack: true,
  };
  const midIberia = projection([-0.7, 44.6])!;
  const mvTransform = { k: 6.0, x: 700 - midIberia[0] * 6.0, y: 450 - midIberia[1] * 6.0 };
  const mvSpy = createSpyCanvas();
  renderArmyMovementsLayer({
    ctx: mvSpy.ctx, transform: mvTransform, territories, nations, relations,
    movements: [distantMv], projection, playerNationId: 'TUR', fogOfWarEnabled: false,
    visibleTerritoryIds: allVisibleIds, minArmyZoom: armyThresholds.playerArmyMinZoom,
  });
  assert.equal(mvSpy.getTexts().length, 0, 'Distant allied war movements in Iberia must not render');
  assert.equal(
    findMarchingArmyAtScreenPoint({
      clickX: 700, clickY: 450, movements: [distantMv], territories, nations, relations,
      projection, transform: mvTransform, playerNationId: 'TUR', fogOfWarEnabled: false,
      visibleTerritoryIds: allVisibleIds, minArmyZoom: armyThresholds.playerArmyMinZoom,
    }),
    null,
    'Hidden distant marching movement must not intercept clicks'
  );

  // 5. Distant land battle (FRA vs CAS in Madrid) & distant stationary garrison shields (Beijing) are hidden
  const madridPt = projection([-3.7, 40.4])!;
  const distantBattle: ActiveBattle = {
    id: 'btl_mad', territoryId: 'T_MAD', attackerId: 'FRA', defenderId: 'CAS',
    attackerTroops: 15000, defenderTroops: 12000,
    attackerUnits: { infantry: 15000, armor: 0, airDrone: 0 },
    defenderUnits: { infantry: 12000, armor: 0, airDrone: 0 },
    attackerInitialTroops: 15000, defenderInitialTroops: 12000,
    attackerMorale: 100, defenderMorale: 100, round: 2,
  };
  const madridTransform = { k: 6.0, x: 700 - madridPt[0] * 6.0, y: 450 - madridPt[1] * 6.0 };
  const landSpy = createSpyCanvas();
  renderMapLabelsAndBattles({
    ctx: landSpy.ctx, width: 1400, height: 900, transform: madridTransform,
    visibleFeatures: features.filter((f) => f.id === 'T_MAD' || f.id === 'T_PAR'),
    territories, nations, relations, wars: [], battles: [distantBattle],
    projection, mapMode: 'POLITICAL', playerNationId: 'TUR', selectedTerritoryId: 'T_MAD',
    fogOfWarEnabled: false, visibleTerritoryIds: allVisibleIds, skipNationNames: true,
  });
  assert.equal(
    landSpy.getTexts().some((t) => /\d+/.test(t) || t.includes('MUHAREBE')),
    false,
    'Distant land battle and foreign stationary troop counts must remain hidden even when selected & FoW off'
  );
  assert.equal(
    findProvinceArmyPlateAtScreenPoint({
      clickX: 700, clickY: 450, territories, nations, relations, warEnemySet: new Set(),
      projection, transform: madridTransform, playerNationId: 'TUR', selectedTerritoryId: 'T_MAD',
      mapMode: 'POLITICAL', fogOfWarEnabled: false, visibleTerritoryIds: allVisibleIds,
      labelThresholds, armyThresholds,
    }),
    null,
    'Distant foreign province army plate must not be clickable'
  );
});

test('Distant country realm labels stay compact (<=18px) and text-variant stable across distant zoom levels', async () => {
  const { renderDynamicNationRealmLabels } = await import('./labels/nationRealmLabelRenderer');
  const { mkFaz3Nation, mkFaz3Territory } = await import('../testHelpers/mockWorldFactories');
  const labelThresholds = getMapLabelThresholds('BALANCED', false);
  const projection = geoNaturalEarth1().scale(220).translate([700, 450]);

  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı İmparatorluğu', capitalTerritoryId: 'T_1' }),
  };
  const territories: Record<string, Territory> = {};
  const featurePixelPoints: Record<string, [number, number]> = {};
  for (let i = 0; i < 12; i++) {
    const id = `T_${i + 1}`;
    const lon = 27 + (i % 4) * 2.2;
    const lat = 38 + Math.floor(i / 4) * 1.6;
    const neighbors: string[] = [];
    if (i > 0) neighbors.push(`T_${i}`);
    if (i < 11) neighbors.push(`T_${i + 2}`);
    territories[id] = mkFaz3Territory(id, {
      name: `Şehir-${i + 1}`,
      ownerId: 'TUR',
      coreOwnerId: 'TUR',
      isCapital: i === 0,
      centroid: [lon, lat],
      neighbors,
    });
    featurePixelPoints[id] = projection([lon, lat]) as [number, number];
  }

  const spyK09 = createSpyCanvas();
  renderDynamicNationRealmLabels({
    ctx: spyK09.ctx,
    width: 1400,
    height: 900,
    transform: { k: 0.9, x: 0, y: 0 },
    territories,
    nations,
    playerNationId: 'TUR',
    warEnemySet: new Set<string>(),
    labelThresholds,
    mapLabelScaleMultiplier: 1.0,
    isMobileViewport: false,
    nationNamesOnly: true,
    getProjPt: (t) => featurePixelPoints[t.id] || null,
    placedBoxes: [],
  });

  const spyK15 = createSpyCanvas();
  renderDynamicNationRealmLabels({
    ctx: spyK15.ctx,
    width: 1400,
    height: 900,
    transform: { k: 1.5, x: 0, y: 0 },
    territories,
    nations,
    playerNationId: 'TUR',
    warEnemySet: new Set<string>(),
    labelThresholds,
    mapLabelScaleMultiplier: 1.0,
    isMobileViewport: false,
    nationNamesOnly: true,
    getProjPt: (t) => featurePixelPoints[t.id] || null,
    placedBoxes: [],
  });

  assert.equal(spyK09.getTexts().length, 1);
  assert.equal(spyK15.getTexts().length, 1);
  assert.equal(
    spyK09.getTexts()[0],
    spyK15.getTexts()[0],
    'Country realm label text variant must never jump or flip between short/raw/spaced while zooming'
  );
});

test('Enemy ally occupying Ankara never keeps player territory when player wins peace or when enemy ally is expelled mid-war', async () => {
  const { mkFaz3Nation, mkFaz3Territory } = await import('../testHelpers/mockWorldFactories');
  const { findAlliedLiberationBeneficiary } = await import('../engine/tick/tickContext');
  const { evaluateAiAllyExpulsion } = await import('../engine/ai/aiPeaceAndDiplomacy');
  const { resolvePeaceDealDomain } = await import('../engine/actions/peaceQuickDealAction');
  const { resolvePeaceConferenceDomain } = await import('../engine/actions/peaceConferenceAction');
  const { relationKey } = await import('../engine/core/diplomacyHelpers');

  const nations: Record<string, Nation> = {
    TUR: mkFaz3Nation('TUR', { name: 'Osmanlı', capitalTerritoryId: 'TUR_IST' }),
    ENM: mkFaz3Nation('ENM', { name: 'Bizans', capitalTerritoryId: 'ENM_1' }),
    E_ALLY: mkFaz3Nation('E_ALLY', { name: 'Karamanoğulları', capitalTerritoryId: 'EA_1' }),
  };

  // 1. Even if E_ALLY has coreOwnerId on player's permanently owned province (!isOccupied),
  // findAlliedLiberationBeneficiary must NEVER gift permanent un-occupied ownership mid-war!
  const ankaraUnoccupied = mkFaz3Territory('TUR_ANK', {
    name: 'Ankara',
    ownerId: 'TUR',
    coreOwnerId: 'E_ALLY',
    isOccupied: false,
  });
  const activeWar: ActiveWar = {
    id: 'war_tur_enm',
    name: 'Osmanlı - Bizans Harbi',
    attackerId: 'TUR',
    defenderId: 'ENM',
    attackers: ['TUR'],
    defenders: ['ENM', 'E_ALLY'],
    startedTick: 1,
    attackerWarScore: 95,
    casualtiesAttacker: 500,
    casualtiesDefender: 8000,
  };
  assert.equal(
    findAlliedLiberationBeneficiary({
      target: ankaraUnoccupied,
      conquerorId: 'ENM',
      previousOwnerId: 'TUR',
      wars: [activeWar],
      relations: {},
      nations,
    }),
    null,
    'Capturing a permanently owned (!isOccupied) player province must always be a wartime occupation, never instant allied liberation'
  );

  // 2. Suppose E_ALLY occupied Ankara during the war, and then ENM expelled E_ALLY from its alliance mid-war:
  // evaluateAiAllyExpulsion must immediately restore Ankara to TUR!
  const territoriesWithOccupiedAnkara: Record<string, Territory> = {
    TUR_IST: mkFaz3Territory('TUR_IST', {
      name: 'İstanbul',
      ownerId: 'TUR',
      coreOwnerId: 'TUR',
      isCapital: true,
      garrison: 8000,
      neighbors: ['TUR_ANK', 'ENM_1'],
    }),
    TUR_ANK: mkFaz3Territory('TUR_ANK', {
      name: 'Ankara',
      ownerId: 'E_ALLY',
      coreOwnerId: 'TUR',
      isOccupied: true,
      occupiedById: 'E_ALLY',
      occupiedFromId: 'TUR',
      garrison: 3000,
      neighbors: ['TUR_IST', 'EA_1'],
    }),
    ENM_1: mkFaz3Territory('ENM_1', {
      name: 'Mora',
      ownerId: 'TUR',
      coreOwnerId: 'ENM',
      isOccupied: true,
      occupiedById: 'TUR',
      occupiedFromId: 'ENM',
      isCapital: true,
      garrison: 6000,
      neighbors: ['TUR_IST'],
    }),
    EA_1: mkFaz3Territory('EA_1', {
      name: 'Konya',
      ownerId: 'E_ALLY',
      coreOwnerId: 'E_ALLY',
      isCapital: true,
      garrison: 4000,
      neighbors: ['TUR_ANK'],
    }),
  };

  const rKey = relationKey('ENM', 'E_ALLY');
  const expulsionRes = evaluateAiAllyExpulsion({
    actorId: 'ENM',
    actorNation: nations.ENM,
    playerNationId: 'TUR',
    activeTerrs: territoriesWithOccupiedAnkara,
    nations,
    relations: {
      [rKey]: {
        nationA: 'ENM',
        nationB: 'E_ALLY',
        score: -45,
        isAllied: true,
        allianceType: 'DEFENSIVE',
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasEmbargo: true,
        embargoingNationIds: ['E_ALLY'],
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      },
    },
    wars: [activeWar],
    nextTick: 40,
  });
  assert.ok(expulsionRes?.updatedTerritories, 'Expelling war ally must settle its occupations');
  assert.equal(expulsionRes?.updatedTerritories?.TUR_ANK.ownerId, 'TUR');
  assert.equal(expulsionRes?.updatedTerritories?.TUR_ANK.isOccupied, false);

  // 3. Even if E_ALLY had already been removed from war.defenders before peace, signing peace restores Ankara to TUR!
  const warAfterAllyLeft: ActiveWar = {
    ...activeWar,
    defenders: ['ENM'],
  };
  const peaceRes = resolvePeaceDealDomain({
    warId: warAfterAllyLeft.id,
    dealType: 'ANNEX_OCCUPIED',
    playerNationId: 'TUR',
    tick: 50,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: territoriesWithOccupiedAnkara,
    relations: {},
    wars: [warAfterAllyLeft],
    newsEvents: [],
  });
  assert.equal(peaceRes.territories?.ENM_1.ownerId, 'TUR', 'Player annexes conquered enemy territory');
  assert.equal(peaceRes.territories?.TUR_ANK.ownerId, 'TUR', 'Ankara occupied by enemy ally MUST be restored to player on victory peace');
  assert.equal(peaceRes.territories?.TUR_ANK.isOccupied, false);

  const confPeaceRes = resolvePeaceConferenceDomain({
    request: {
      warId: activeWar.id,
      mode: 'PEACE_DEMANDS',
      fullAnnexation: true,
      demandedTerritoryIds: ['ENM_1'],
    },
    playerNationId: 'TUR',
    tick: 50,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: territoriesWithOccupiedAnkara,
    relations: {},
    wars: [activeWar],
    newsEvents: [],
  });
  assert.equal(confPeaceRes.territories?.TUR_ANK.ownerId, 'TUR');
  assert.equal(confPeaceRes.territories?.TUR_ANK.isOccupied, false);
});

test('moving naval fleets draw a nation-colored route ending with an arrowhead at the destination', async () => {
  const { renderNavalFleetsLayer } = await import('./navalFleetsRenderer');
  const { nations, territories } = buildTheaterFixture();
  const spy = createSpyCanvas();
  const fleet: NavalFleet = {
    id: 'nf_tur',
    name: 'Marmara Filosu',
    ownerId: 'TUR',
    homePortTerritoryId: 'T_IST',
    coords: [28, 39],
    movingToCoords: [26, 38],
    eraTier: 1,
    ships: { heavy: 4, ranged: 4, fast: 2 },
    morale: 100,
    hpPct: 100,
  };
  renderNavalFleetsLayer({
    ctx: spy.ctx,
    width: 1200,
    height: 800,
    transform: { x: 0, y: 0, k: 6 },
    navalFleets: [fleet],
    navalBattles: [],
    territories,
    nations,
    wars: [],
    projection: ((p: [number, number]) => p) as unknown as ReturnType<typeof geoNaturalEarth1>,
    playerNationId: 'TUR',
    selectedNavalFleetId: 'nf_tur',
    navalFleetOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(Object.keys(territories)),
    minPlayerZoom: 1,
    minForeignZoom: 1,
  });
  assert.ok(
    spy.getMoveTos().some(([mx, my]) => Math.abs(mx - 26 * 6) < 0.01 && Math.abs(my - 38 * 6) < 0.01),
    'Naval fleet sailing route must end with an arrowhead tip at movingToCoords'
  );
  assert.ok(
    spy.getStrokes().some((c) => c.startsWith('rgb(')) && spy.getFills().some((c) => c.startsWith('rgb(')),
    'Naval fleet sailing route and arrowhead must use brightened nation color'
  );
});

