import test from 'node:test';
import assert from 'node:assert/strict';
import { orderNavalFleetMoveDomain } from './actions/navalFleetActions';
import {
  buildNavalRouteTransitSummary,
  retaliateStraitBlockDomain,
} from './straitDiplomacyActions';
import { computeNavalStraitTransitFee } from './straitTransitToll';
import { STRATEGIC_STRAITS } from './straitsAndTradeEngine';
import { isNationEmbargoed, relationKey } from './core/diplomacyHelpers';
import type {
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';

function makeNation(
  overrides: Partial<Nation> & { id: string; name: string }
): Nation {
  return {
    flagCode: overrides.id,
    color: '#c9a25e',
    ideology: 'MONARCHY',
    treasury: 1200,
    manpower: 50000,
    diplomacyPoints: 50,
    stability: 75,
    inflation: 2,
    taxRate: 25,
    aggressiveExpansion: 0,
    unlockedTechs: ['eco_1'],
    enactedReforms: [],
    capitalTerritoryId: `${overrides.id}_cap`,
    budget: { military: 40, science: 20, administration: 20, social: 20 },
    aiPersonality: 'BALANCED',
    isEliminated: false,
    ...overrides,
  } as Nation;
}

function makeTerritory(
  overrides: Partial<Territory> & { id: string; ownerId: string }
): Territory {
  return {
    name: overrides.id,
    coreOwnerId: overrides.ownerId,
    population: 300000,
    baseGdp: 50,
    garrison: 5000,
    unrest: 5,
    assimilation: 100,
    resource: 'TAHIL',
    terrain: 'PLAINS',
    centroid: [29, 41],
    neighbors: [],
    isCoastal: true,
    isCapital: false,
    isOccupied: false,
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
    ...overrides,
  } as Territory;
}

function makeRel(
  a: string,
  b: string,
  overrides: Partial<DiplomaticRelation> = {}
): Record<string, DiplomaticRelation> {
  const key = relationKey(a, b);
  return {
    [key]: {
      nationA: a,
      nationB: b,
      score: 10,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      hasEmbargo: false,
      truceUntilTick: 0,
      ...overrides,
    },
  };
}

test('v1.8.2: orderNavalFleetMoveDomain pauses with pendingStraitTransit HUD order when requireTransitConfirmation is true', () => {
  const tr = makeNation({ id: '792', name: 'Türkiye', color: '#dc2626' });
  const gr = makeNation({ id: '300', name: 'Yunanistan', color: '#2563eb' });

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
  };
  const nations: Record<string, Nation> = { '792': tr, '300': gr };
  const relations = makeRel('792', '300', { hasTradeAgreement: true });

  const fleet: NavalFleet = {
    id: 'fleet_gr_1',
    ownerId: '300',
    name: 'Ege Filosu',
    coords: [29.15, 41.55],
    homePortTerritoryId: '300_cap',
    eraTier: 2,
    ships: { heavy: 2, ranged: 2, fast: 2 },
    morale: 100,
    hpPct: 100,
  };

  // Direct transit summary across Bosporus must calculate Trade -35% discounted toll
  const bosporusDef = STRATEGIC_STRAITS.find((s) => s.id === 'strait_bosporus')!;
  const expectedFee = computeNavalStraitTransitFee({
    baseDailyToll: bosporusDef.baseDailyToll,
    shipCount: 6,
    controllerPolicy: 'OPEN',
    isAllied: false,
    isVassalPair: false,
    hasTradeAgreement: true,
  });
  const directSummary = buildNavalRouteTransitSummary({
    startCoords: [29.15, 41.55],
    route: [[28.9, 40.75]],
    shipCount: 6,
    moverNationId: '300',
    territories,
    nations,
    relations,
    wars: [],
  });
  assert.equal(directSummary.straits.length, 1);
  assert.equal(directSummary.straits[0].straitId, 'strait_bosporus');
  assert.equal(directSummary.totalTollGold, expectedFee.tollGold);
  assert.equal(directSummary.straits[0].discountLabel, 'Ticaret -%35');

  // Step 1: With requireTransitConfirmation: true, fleet waits for HUD confirmation
  const pendingPatch = orderNavalFleetMoveDomain({
    fleetId: fleet.id,
    targetCoords: [28.9, 40.75],
    territories,
    nations,
    relations,
    wars: [],
    navalFleets: [fleet],
    playerNationId: '300',
    speed: 1,
    requireTransitConfirmation: true,
  });
  assert.ok(pendingPatch.pendingStraitTransit, 'Expected pendingStraitTransit HUD order');
  assert.equal(pendingPatch.navalFleets, undefined, 'Fleet must not start moving before confirmation');
  assert.equal(pendingPatch.pendingStraitTransit?.fleetId, fleet.id);
  assert.equal(pendingPatch.pendingStraitTransit?.shipCount, 6);
  assert.ok((pendingPatch.pendingStraitTransit?.totalTollGold ?? 0) > 0);
  assert.equal(pendingPatch.pendingStraitTransit?.straits[0]?.straitId, 'strait_bosporus');
  assert.equal(pendingPatch.pendingStraitTransit?.straits[0]?.controllerId, '792');

  // Step 2: Confirming (requireTransitConfirmation: false) moves the fleet and clears pendingStraitTransit
  const confirmedPatch = orderNavalFleetMoveDomain({
    fleetId: fleet.id,
    targetCoords: [28.9, 40.75],
    territories,
    nations,
    relations,
    wars: [],
    navalFleets: [fleet],
    playerNationId: '300',
    speed: 1,
    requireTransitConfirmation: false,
  });
  assert.equal(confirmedPatch.pendingStraitTransit, null);
  assert.ok(confirmedPatch.navalFleets, 'Confirmed order must update navalFleets');
  assert.ok(confirmedPatch.navalFleets![0].movingToCoords, 'Fleet should now be sailing');
});

test('v1.8.2: retaliateStraitBlockDomain enacts reciprocal DENY, embargo, relation penalty, and READY Free Passage Casus Belli', () => {
  const blocker = makeNation({
    id: '792',
    name: 'Türkiye',
    straitPolicies: { strait_bosporus: 'OPEN' },
    straitNationAccess: { strait_bosporus: { '300': 'DENY' } },
  });
  const player = makeNation({ id: '300', name: 'Yunanistan' });

  // Blocker owns Bosporus; Player owns Dardanelles -> retaliation should DENY blocker on Dardanelles
  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
    '792_GLB': makeTerritory({ id: '792_GLB', ownerId: '300', name: 'Gelibolu' }),
    '792_BUR': makeTerritory({ id: '792_BUR', ownerId: '300', name: 'Çanakkale' }),
  };

  const nations: Record<string, Nation> = { '792': blocker, '300': player };
  const relations = makeRel('792', '300', { score: 20, hasTradeAgreement: true });

  const res = retaliateStraitBlockDomain({
    nationId: '300',
    straitId: 'strait_bosporus',
    nations,
    territories,
    relations,
    wars: [],
    warJustifications: [],
    newsEvents: [],
    currentTick: 120,
    gameMode: 'STANDARD_2026',
  });

  assert.equal(res.ok, true);
  assert.equal(res.soundCue, 'warHorn');
  assert.equal(
    res.nations?.['300'].straitNationAccess?.strait_dardanelles?.['792'],
    'DENY',
    'Player must reciprocally DENY blocker on own controlled straits'
  );

  const rel = res.relations?.[relationKey('792', '300')];
  assert.ok(rel);
  assert.equal(rel!.hasEmbargo, true);
  assert.equal(rel!.hasTradeAgreement, false);
  assert.equal(rel!.score, 8, 'Relation must drop by -12');
  assert.equal(isNationEmbargoed(rel!, '792'), true);

  assert.equal(res.warJustifications?.length, 1);
  const wj = res.warJustifications![0];
  assert.equal(wj.status, 'READY');
  assert.equal(wj.attackerId, '300');
  assert.equal(wj.targetNationId, '792');
  assert.equal(res.activeCasusBelliJustificationId, wj.id);
  assert.ok(wj.options?.[0].title.includes('Serbest Geçiş Hakkı'));
  assert.equal(wj.options?.[0].dpCostOverride, 0);
  assert.equal(res.newsEvents?.length, 1);

  // Retaliating on an unblocked strait must fail cleanly
  const openNations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Türkiye', straitPolicies: { strait_bosporus: 'OPEN' } }),
    '300': player,
  };
  const rejected = retaliateStraitBlockDomain({
    nationId: '300',
    straitId: 'strait_bosporus',
    nations: openNations,
    territories,
    relations: makeRel('792', '300', { score: 20 }),
    wars: [],
    warJustifications: [],
    newsEvents: [],
    currentTick: 121,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(rejected.ok, false);
});
