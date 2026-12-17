import test from 'node:test';
import assert from 'node:assert/strict';
import type { GeoProjection } from 'd3-geo';
import { renderClosedStraitMarkers } from './closedStraitMarkerRenderer';
import type { Nation, Territory } from '../types/game';

function makeNation(id: string, name: string, straitPolicies?: Record<string, 'OPEN' | 'HIGH_TOLL' | 'CLOSED'>): Nation {
  return {
    id,
    name,
    flagCode: id,
    color: '#c9a25e',
    ideology: 'MONARCHY',
    treasury: 1000,
    manpower: 50000,
    diplomacyPoints: 50,
    researchPoints: 0,
    recruitedGeneralIds: [],
    activeGeneralId: null,
    stability: 75,
    inflation: 2,
    taxRate: 25,
    aggressiveExpansion: 0,
    unlockedTechs: ['eco_1'],
    enactedReforms: [],
    capitalTerritoryId: `${id}_cap`,
    budget: { economy: 25, military: 35, research: 20, welfare: 20 },
    aiPersonality: 'MERCHANT',
    isEliminated: false,
    straitPolicies,
  } as Nation;
}

function makeTerritory(id: string, ownerId: string): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    population: 300000,
    baseGdp: 50,
    garrison: 5000,
    unrest: 5,
    assimilation: 100,
    resource: 'TAHIL',
    terrain: 'OVA',
    centroid: [29, 41],
    neighbors: [],
    isCoastal: true,
    isCapital: false,
    isOccupied: false,
    units: { infantry: 0, armor: 0, artillery: 0, airDrone: 0 },
    buildings: {
      farm: 0,
      mine: 0,
      factory: 0,
      fortress: 0,
      university: 0,
      shipyard: 1,
      tradeHub: 0,
      roadNetwork: 0,
      supplyDepot: 0,
      barracks: 0,
      powerPlant: 0,
      hospital: 0,
      policeStation: 0,
    },
  } as Territory;
}

function createRecordingCanvasCtx() {
  const texts: string[] = [];
  let fillRectCalls = 0;
  let arcCalls = 0;
  const ctx = {
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    arc() {
      arcCalls += 1;
    },
    moveTo() {},
    lineTo() {},
    fill() {},
    stroke() {},
    fillRect() {
      fillRectCalls += 1;
    },
    strokeText(text: string) {
      texts.push(text);
    },
    fillText(text: string) {
      texts.push(text);
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;
  return { ctx, texts, getFillRectCalls: () => fillRectCalls, getArcCalls: () => arcCalls };
}

test('renderClosedStraitMarkers never renders KAPALI text or padlock icons on closed straits', () => {
  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory('792_IST', '792'),
    '792_KOC': makeTerritory('792_KOC', '792'),
  };
  const nations: Record<string, Nation> = {
    '792': makeNation('792', 'Türkiye', { strait_bosporus: 'CLOSED' }),
    '300': makeNation('300', 'Yunanistan'),
  };
  const projection = ((coords: [number, number]) => [coords[0] * 10, coords[1] * 10]) as unknown as GeoProjection;

  // 1. Political mode: draws zero strait markers when closed
  const polRec = createRecordingCanvasCtx();
  renderClosedStraitMarkers({
    ctx: polRec.ctx,
    projection,
    transform: { k: 3, x: 0, y: 0 },
    territories,
    nations,
    wars: [],
    playerNationId: '300',
    mapMode: 'POLITICAL',
  });
  assert.equal(polRec.getArcCalls(), 0);
  assert.equal(polRec.getFillRectCalls(), 0);
  assert.equal(polRec.texts.length, 0);

  // 2. Economic mode: still omits closed straits (zero KAPALI text, zero padlock fillRect)
  const ecoClosedRec = createRecordingCanvasCtx();
  renderClosedStraitMarkers({
    ctx: ecoClosedRec.ctx,
    projection,
    transform: { k: 3, x: 0, y: 0 },
    territories,
    nations,
    wars: [],
    playerNationId: '300',
    mapMode: 'ECONOMIC',
  });
  assert.equal(ecoClosedRec.getFillRectCalls(), 0);
  assert.equal(ecoClosedRec.texts.some((t) => t.includes('KAPALI')), false);
  assert.equal(ecoClosedRec.getArcCalls(), 0);

  // 3. Economic mode when strait is OPEN: renders estimated naval toll badge cleanly without padlock
  const openNations: Record<string, Nation> = {
    '792': makeNation('792', 'Türkiye', { strait_bosporus: 'OPEN' }),
    '300': makeNation('300', 'Yunanistan'),
  };
  const ecoOpenRec = createRecordingCanvasCtx();
  renderClosedStraitMarkers({
    ctx: ecoOpenRec.ctx,
    projection,
    transform: { k: 3, x: 0, y: 0 },
    territories,
    nations: openNations,
    wars: [],
    playerNationId: '300',
    mapMode: 'ECONOMIC',
  });
  assert.equal(ecoOpenRec.getFillRectCalls(), 0);
  assert.equal(ecoOpenRec.getArcCalls(), 1);
  assert.ok(ecoOpenRec.texts.some((t) => /~\d+A/.test(t)));
});

test('renderClosedStraitMarkers keeps strait text font compact across zoom levels', () => {
  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory('792_IST', '792'),
    '792_KOC': makeTerritory('792_KOC', '792'),
  };
  const nations: Record<string, Nation> = {
    '792': makeNation('792', 'Türkiye', { strait_bosporus: 'OPEN' }),
    '300': makeNation('300', 'Yunanistan'),
  };
  const projection = ((coords: [number, number]) => [coords[0] * 10, coords[1] * 10]) as unknown as GeoProjection;

  const fontsZoom3: string[] = [];
  const rec3 = createRecordingCanvasCtx();
  const origFill3 = rec3.ctx.fillText.bind(rec3.ctx);
  rec3.ctx.fillText = (text: string, x: number, y: number) => {
    fontsZoom3.push(rec3.ctx.font);
    origFill3(text, x, y);
  };
  renderClosedStraitMarkers({
    ctx: rec3.ctx,
    projection,
    transform: { k: 3, x: 0, y: 0 },
    territories,
    nations,
    wars: [],
    playerNationId: '300',
    mapMode: 'ECONOMIC',
  });
  const parsedPx3 = parseFloat(fontsZoom3[0]?.match(/([\d.]+)px/)?.[1] || '99');
  assert.ok(parsedPx3 < 3, `Expected compact world-space font at k=3, got ${parsedPx3}`);
  assert.ok(parsedPx3 * 3 < 7.5, `Expected compact screen-space font at k=3, got ${parsedPx3 * 3}`);
});

