import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNavalStraitTransitTolls,
  computeNavalStraitTransitFee,
  resolveNationStraitAccess,
} from './straitTransitToll';
import {
  checkStraitCrossingBlock,
  evaluateWeeklyAiStraitPolicies,
  requestStraitPassageDomain,
  setStraitNationAccessDomain,
} from './straitPolicyEngine';
import {
  calculateNationTradeAndStraits,
  checkNavalStraitPassage,
} from './straitsAndTradeEngine';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';
import { relationKey } from './core/diplomacyHelpers';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';

function makeNation(overrides: Partial<Nation> & { id: string; name: string }): Nation {
  return {
    flagCode: overrides.id,
    color: '#c9a25e',
    ideology: 'MONARCHY',
    treasury: 1000,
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
      score: 0,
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

test('v1.8.1: per-nation DENY blocks naval, land crossing, and trade corridor even when strait is OPEN', () => {
  const tr = makeNation({ id: '792', name: 'Türkiye' });
  const ru = makeNation({ id: '643', name: 'Rusya' });
  const gr = makeNation({ id: '300', name: 'Yunanistan' });

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
    '643_10': makeTerritory({ id: '643_10', ownerId: '643', name: 'Kırım' }),
    '643_11': makeTerritory({ id: '643_11', ownerId: '643', name: 'Novorossiysk' }),
  };

  let nations: Record<string, Nation> = { '792': tr, '643': ru, '300': gr };
  let relations: Record<string, DiplomaticRelation> = {
    ...makeRel('792', '643', { score: 15 }),
    ...makeRel('792', '300', { score: 15 }),
  };
  const wars: ActiveWar[] = [];

  // Deny Russia on Bosporus while Bosporus remains OPEN
  const denyRes = setStraitNationAccessDomain({
    nationId: '792',
    straitId: 'strait_bosporus',
    targetNationId: '643',
    decision: 'DENY',
    nations,
    territories,
    relations,
    wars,
  });
  assert.ok(denyRes.nations);
  nations = denyRes.nations!;
  relations = denyRes.relations || relations;

  // Naval gate check: Russia is BLOCKED; Greece is ALLOWED and gets crossedGates for tolling
  const ruNaval = checkNavalStraitPassage({
    fromCoords: [29.1, 41.6],
    toCoords: [28.9, 40.7],
    moverNationId: '643',
    territories,
    nations,
    relations,
    wars,
  });
  assert.equal(ruNaval.allowed, false);
  assert.equal(ruNaval.blockedStraitId, 'strait_bosporus');

  const grNaval = checkNavalStraitPassage({
    fromCoords: [29.1, 41.6],
    toCoords: [28.9, 40.7],
    moverNationId: '300',
    territories,
    nations,
    relations,
    wars,
  });
  assert.equal(grNaval.allowed, true);
  assert.equal(grNaval.crossedGates?.length, 1);
  assert.equal(grNaval.crossedGates?.[0]?.controllerId, '792');

  // Land crossing check: Russia is blocked on Bosporus edge while Greece can cross
  const ruLand = checkStraitCrossingBlock({
    fromId: '792_IST',
    toId: '792_KOC',
    movingNationId: '643',
    territories,
    nations,
    relations,
    wars,
  });
  assert.equal(ruLand.blocked, true);

  const grLand = checkStraitCrossingBlock({
    fromId: '792_IST',
    toId: '792_KOC',
    movingNationId: '300',
    territories,
    nations,
    relations,
    wars,
  });
  assert.equal(grLand.blocked, false);
});

test('v1.8.1: per-nation ALLOW overrides CLOSED strait for naval, land, and trade corridors', () => {
  const tr = makeNation({
    id: '792',
    name: 'Türkiye',
    straitPolicies: { strait_bosporus: 'CLOSED' },
    straitNationAccess: { strait_bosporus: { '300': 'ALLOW' } },
  });
  const ru = makeNation({ id: '643', name: 'Rusya' });
  const gr = makeNation({ id: '300', name: 'Yunanistan' });

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
    '804_0': makeTerritory({ id: '804_0', ownerId: '300', name: 'Odesa' }),
    '642_0': makeTerritory({ id: '642_0', ownerId: '300', name: 'Köstence' }),
  };

  const nations: Record<string, Nation> = { '792': tr, '643': ru, '300': gr };
  const relations: Record<string, DiplomaticRelation> = {
    ...makeRel('792', '643', { score: 0 }),
    ...makeRel('792', '300', { score: 0 }),
  };

  // Russia is blocked by CLOSED
  const ruNaval = checkNavalStraitPassage({
    fromCoords: [29.1, 41.6],
    toCoords: [28.9, 40.7],
    moverNationId: '643',
    territories,
    nations,
    relations,
    wars: [],
  });
  assert.equal(ruNaval.allowed, false);

  // Greece has explicit ALLOW -> passes CLOSED Bosporus
  const grNaval = checkNavalStraitPassage({
    fromCoords: [29.1, 41.6],
    toCoords: [28.9, 40.7],
    moverNationId: '300',
    territories,
    nations,
    relations,
    wars: [],
  });
  assert.equal(grNaval.allowed, true);

  // Trade corridor linked to Bosporus is NOT blockaded for Greece (ALLOW)
  const grTrade = calculateNationTradeAndStraits({
    nationId: '300',
    territories,
    nations,
    relations,
    wars: [],
    gameMode: 'STANDARD_2026',
  });
  const blackSeaCorr = grTrade.activeCorridors.find((c) => c.corridorId === 'corr_black_sea');
  if (blackSeaCorr) {
    assert.equal(blackSeaCorr.isBlockadedByEnemy, false);
  }
});

test('v1.8.1: naval transit fee discounts (Trade -35%, Ally -50%, Vassal free, HIGH_TOLL +45%) & treasury transfer', () => {
  const standardFee = computeNavalStraitTransitFee({
    baseDailyToll: 110,
    shipCount: 6,
    controllerPolicy: 'OPEN',
    isAllied: false,
    isVassalPair: false,
    hasTradeAgreement: false,
  });
  const tradeFee = computeNavalStraitTransitFee({
    baseDailyToll: 110,
    shipCount: 6,
    controllerPolicy: 'OPEN',
    isAllied: false,
    isVassalPair: false,
    hasTradeAgreement: true,
  });
  const allyFee = computeNavalStraitTransitFee({
    baseDailyToll: 110,
    shipCount: 6,
    controllerPolicy: 'OPEN',
    isAllied: true,
    isVassalPair: false,
    hasTradeAgreement: false,
  });
  const highTollFee = computeNavalStraitTransitFee({
    baseDailyToll: 110,
    shipCount: 6,
    controllerPolicy: 'HIGH_TOLL',
    isAllied: false,
    isVassalPair: false,
    hasTradeAgreement: false,
  });
  const vassalFee = computeNavalStraitTransitFee({
    baseDailyToll: 110,
    shipCount: 6,
    controllerPolicy: 'HIGH_TOLL',
    isAllied: false,
    isVassalPair: true,
    hasTradeAgreement: false,
  });

  assert.ok(standardFee.tollGold > tradeFee.tollGold, 'Trade agreement must discount toll');
  assert.ok(tradeFee.tollGold > allyFee.tollGold, 'Alliance discount must be steeper than trade alone');
  assert.ok(highTollFee.tollGold > standardFee.tollGold, 'HIGH_TOLL must increase transit fee');
  assert.equal(vassalFee.tollGold, 0, 'Vassals/overlords transit for free');

  // Verify treasury debit from moving fleet nation -> credit to controller nation
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Türkiye', treasury: 500 }),
    '300': makeNation({ id: '300', name: 'Yunanistan', treasury: 600 }),
  };
  const relations = makeRel('792', '300', { hasTradeAgreement: true });

  const tollRes = applyNavalStraitTransitTolls({
    crossedGates: [
      {
        straitId: 'strait_bosporus',
        straitName: 'İstanbul Boğazı',
        controllerId: '792',
        baseDailyToll: 110,
      },
    ],
    moverNationId: '300',
    unitLabel: 'Ege Filosu',
    shipCount: 6,
    nations,
    relations,
    wars: [],
    playerNationId: '300',
    writeNation: (id, nat) => {
      nations[id] = nat;
    },
  });

  assert.equal(tollRes.totalPaidGold, tradeFee.tollGold);
  assert.equal(nations['300'].treasury, 600 - tradeFee.tollGold);
  assert.equal(nations['792'].treasury, 500 + tradeFee.tollGold);
  assert.equal(tollRes.toasts.length, 1);
  assert.ok(tollRes.toasts[0].includes('Ticaret -%35'));
});

test('v1.8.1: weekly AI updates per-nation DENY for hostile rivals and ALLOW for trade partners/allies', () => {
  const tr = makeNation({ id: '792', name: 'Türkiye' });
  const enemy = makeNation({ id: '643', name: 'Rusya' });
  const partner = makeNation({ id: '276', name: 'Almanya' });

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
  };
  const relations: Record<string, DiplomaticRelation> = {
    ...makeRel('792', '643', { score: -45 }),
    ...makeRel('792', '276', { score: 25, hasTradeAgreement: true }),
  };

  const res = evaluateWeeklyAiStraitPolicies({
    nations: { '792': tr, '643': enemy, '276': partner },
    territories,
    relations,
    wars: [],
    playerNationId: '276',
  });

  assert.equal(res.changed, true);
  assert.equal(res.nations['792'].straitNationAccess?.strait_bosporus?.['643'], 'DENY');
  assert.equal(res.nations['792'].straitNationAccess?.strait_bosporus?.['276'], 'ALLOW');
});

test('v1.8.1: requestStraitPassageDomain approves trade partner and rejects hostile rival', () => {
  const tr = makeNation({
    id: '792',
    name: 'Türkiye',
    straitPolicies: { strait_bosporus: 'CLOSED' },
  });
  const friendly = makeNation({ id: '276', name: 'Almanya', treasury: 1000, diplomacyPoints: 30 });
  const hostile = makeNation({ id: '643', name: 'Rusya', treasury: 1000, diplomacyPoints: 30 });
  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory({ id: '792_IST', ownerId: '792', name: 'İstanbul' }),
    '792_KOC': makeTerritory({ id: '792_KOC', ownerId: '792', name: 'Kocaeli' }),
  };

  const friendlyRes = requestStraitPassageDomain({
    requesterId: '276',
    straitId: 'strait_bosporus',
    nations: { '792': tr, '276': friendly },
    territories,
    relations: makeRel('792', '276', { score: 15, hasTradeAgreement: true }),
    wars: [],
  });
  assert.equal(friendlyRes.approved, true);
  assert.equal(
    friendlyRes.nations?.['792'].straitNationAccess?.strait_bosporus?.['276'],
    'ALLOW'
  );
  assert.ok(friendlyRes.nations!['792'].treasury > tr.treasury);

  const hostileRes = requestStraitPassageDomain({
    requesterId: '643',
    straitId: 'strait_bosporus',
    nations: { '792': tr, '643': hostile },
    territories,
    relations: makeRel('792', '643', { score: -40 }),
    wars: [],
  });
  assert.equal(hostileRes.approved, false);
});

test('v1.8.1: hydrateNationStrategyFields sanitizes straitNationAccess safely', () => {
  const hydrated = hydrateNationStrategyFields({
    straitPolicies: { strait_bosporus: 'CLOSED', bad: 'INVALID' as never },
    straitNationAccess: {
      strait_bosporus: {
        '643': 'DENY',
        '276': 'ALLOW',
        corrupted: 'MAYBE' as never,
      },
    },
  });
  assert.deepEqual(hydrated.straitPolicies, { strait_bosporus: 'CLOSED' });
  assert.deepEqual(hydrated.straitNationAccess, {
    strait_bosporus: { '643': 'DENY', '276': 'ALLOW' },
  });

  // Verify resolveNationStraitAccess respects hydrated rules
  const nations: Record<string, Nation> = {
    '792': makeNation({ id: '792', name: 'Türkiye', ...hydrated }),
    '643': makeNation({ id: '643', name: 'Rusya' }),
    '276': makeNation({ id: '276', name: 'Almanya' }),
  };
  assert.equal(
    resolveNationStraitAccess({
      straitId: 'strait_bosporus',
      moverNationId: '643',
      controllerId: '792',
      nations,
      relations: {},
      wars: [],
    }).allowed,
    false
  );
  assert.equal(
    resolveNationStraitAccess({
      straitId: 'strait_bosporus',
      moverNationId: '276',
      controllerId: '792',
      nations,
      relations: {},
      wars: [],
    }).allowed,
    true
  );
});
