import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForeignMercenaryOffers,
  computeTechScaledForeignMercenaryPrice,
  FOREIGN_MERCENARY_COOLDOWN_DAYS,
  hireForeignNationMercenaryDomain,
  runAiMercenaryHiringPass,
} from './mercenaryMarketEngine';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';
import { relationKey } from './simulationEngine';

function makeNation(id: string, name: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name,
    flagCode: id === '792' ? 'TUR' : id === '250' ? 'FRA' : 'GBR',
    color: '#b91c1c',
    isEliminated: false,
    capitalTerritoryId: `${id}_1`,
    treasury: 15000,
    manpower: 12000,
    stability: 80,
    warExhaustion: 0,
    inflation: 0,
    aggressiveExpansion: 0,
    researchPoints: 0,
    unlockedTechs: [],
    modernizedArmyTier: 0,
    taxRate: 0.2,
    ideology: 'MONARCHY',
    religion: 'SUNNI',
    enactedReforms: [],
    advisors: [],
    generals: [],
    ...overrides,
  } as unknown as Nation;
}

function makeTerritory(
  id: string,
  ownerId: string,
  garrison = 5000,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: `Şehir ${id}`,
    ownerId,
    isCapital: id.endsWith('_1'),
    isCoastal: false,
    isOccupied: false,
    rebelHeld: false,
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    population: 45000,
    baseGdp: 50,
    unrest: 0,
    assimilation: 100,
    coreOwnerId: ownerId,
    buildings: { barracks: 1, armyHearth: 0 },
    neighbors: [],
    centroid: [29, 41],
    ...overrides,
  } as unknown as Territory;
}

test('computeTechScaledForeignMercenaryPrice scales up with seller military tier and technologies', () => {
  const lowTechSeller = makeNation('100', 'Düşük Tek', {
    unlockedTechs: [],
    modernizedArmyTier: 0,
  });
  const highTechSeller = makeNation('250', 'Fransa', {
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_4', 'mil_5'],
    modernizedArmyTier: 4,
  });

  const lowPrice = computeTechScaledForeignMercenaryPrice({
    troops: 3000,
    sellerNation: lowTechSeller,
    relationScore: 10,
  });
  const highPrice = computeTechScaledForeignMercenaryPrice({
    troops: 3000,
    sellerNation: highTechSeller,
    relationScore: 10,
  });

  assert.ok(highPrice.goldCost > lowPrice.goldCost);
  assert.ok(highPrice.sellerRevenue > lowPrice.sellerRevenue);
  assert.ok(highPrice.composition.armor > lowPrice.composition.armor);
  assert.equal(
    highPrice.composition.infantry + highPrice.composition.armor + highPrice.composition.airDrone,
    3000
  );
});

test('hireForeignNationMercenaryDomain credits seller gold without reducing seller troops or manpower and enforces cooldown', () => {
  const buyer = makeNation('792', 'Osmanlı', { treasury: 10000, manpower: 2000 });
  const seller = makeNation('250', 'Fransa', {
    treasury: 3000,
    manpower: 9000,
    unlockedTechs: ['mil_1', 'mil_2'],
    modernizedArmyTier: 2,
  });

  const territories: Record<string, Territory> = {
    '792_1': makeTerritory('792_1', '792', 4000),
    '250_1': makeTerritory('250_1', '250', 6500),
  };
  const nations = { '792': buyer, '250': seller };
  const relKey = relationKey('792', '250');
  const relations: Record<string, DiplomaticRelation> = {
    [relKey]: {
      nationA: '250',
      nationB: '792',
      score: 15,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      hasEmbargo: false,
      truceUntilTick: 0,
      embargoingNationIds: [],
    },
  };

  const patch = hireForeignNationMercenaryDomain({
    territoryId: '792_1',
    sellerNationId: '250',
    customTroops: 3000,
    territories,
    nations,
    relations,
    wars: [],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
    tick: 50,
  });

  assert.ok(patch.nations);
  const nextBuyer = patch.nations!['792'];
  const nextSeller = patch.nations!['250'];
  assert.ok(nextBuyer.treasury < buyer.treasury);
  assert.equal(nextBuyer.manpower, buyer.manpower, 'Buyer should spend gold, not manpower');
  assert.ok(nextSeller.treasury > seller.treasury, 'Seller receives gold commission');
  assert.equal(nextSeller.manpower, seller.manpower, 'Seller loses 0 manpower');
  assert.equal(patch.territories?.['250_1'].garrison, 6500, 'Seller garrisons are untouched');
  assert.equal(patch.territories?.['792_1'].recruitmentQueue?.length, 1);
  assert.equal(patch.territories?.['792_1'].recruitmentQueue?.[0].troops, 3000);

  // Cooldown blocks immediate second contract
  const cooldownOffers = buildForeignMercenaryOffers({
    buyerNation: nextBuyer,
    nations: patch.nations!,
    territories: { ...territories, ...(patch.territories || {}) },
    relations: patch.relations || relations,
    wars: [],
    gameMode: 'EMPIRES_1440',
    tick: 52,
    requestedTroops: 3000,
  });
  assert.equal(cooldownOffers[0].canHire, false);
  assert.equal(cooldownOffers[0].cooldownRemainingDays, FOREIGN_MERCENARY_COOLDOWN_DAYS - 2);
});

test('hireForeignNationMercenaryDomain rejects war, embargo, and low relation offers', () => {
  const buyer = makeNation('792', 'Osmanlı', { treasury: 12000 });
  const seller = makeNation('250', 'Fransa');
  const territories = {
    '792_1': makeTerritory('792_1', '792'),
    '250_1': makeTerritory('250_1', '250'),
  };
  const nations = { '792': buyer, '250': seller };

  const warRes = hireForeignNationMercenaryDomain({
    territoryId: '792_1',
    sellerNationId: '250',
    territories,
    nations,
    relations: {},
    wars: [{ id: 'w1', attackerId: '792', defenderId: '250', attackers: ['792'], defenders: ['250'] } as ActiveWar],
    playerNationId: '792',
    tick: 20,
  });
  assert.equal(warRes.nations, undefined);

  const relKey = relationKey('792', '250');
  const embRes = hireForeignNationMercenaryDomain({
    territoryId: '792_1',
    sellerNationId: '250',
    territories,
    nations,
    relations: {
      [relKey]: {
        nationA: '250',
        nationB: '792',
        score: 20,
        hasEmbargo: true,
      } as DiplomaticRelation,
    },
    wars: [],
    playerNationId: '792',
    tick: 20,
  });
  assert.equal(embRes.nations, undefined);
});

test('runAiMercenaryHiringPass hires foreign mercenaries for besieged or manpower-starved wartime AI without costing seller troops', () => {
  const actor = makeNation('300', 'Bizans', {
    treasury: 5000,
    manpower: 1200,
  });
  const enemy = makeNation('792', 'Osmanlı');
  const seller = makeNation('250', 'Venedik', {
    treasury: 2000,
    manpower: 7500,
    unlockedTechs: ['mil_1', 'mil_2'],
    modernizedArmyTier: 2,
  });

  const actorCity = makeTerritory('300_1', '300', 1200, { neighbors: ['300_2'] });
  const actorRear = makeTerritory('300_2', '300', 1800, { isCapital: false, neighbors: ['300_1'] });
  const enemyCity = makeTerritory('792_1', '792', 9000, { neighbors: ['300_1'] });
  const sellerCity = makeTerritory('250_1', '250', 5000);

  const nextNations: Record<string, Nation> = { '300': actor, '792': enemy, '250': seller };
  const nextTerritories: Record<string, Territory> = {
    '300_1': actorCity,
    '300_2': actorRear,
    '792_1': enemyCity,
    '250_1': sellerCity,
  };

  const war = {
    id: 'w_ai',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
  } as ActiveWar;

  const updatedActor = runAiMercenaryHiringPass({
    actorNation: actor,
    nextTick: 40,
    nextNations,
    nextTerritories,
    nextRelations: {},
    wars: [war],
    aiAggressiveness: 'REALISTIC',
    ownedProvs: [actorCity, actorRear],
    threatenedProvs: [actorCity],
    actorEnemies: new Set(['792']),
    gameMode: 'EMPIRES_1440',
    writeNation: (id, n) => {
      nextNations[id] = n;
    },
    writeTerritory: (id, t) => {
      nextTerritories[id] = t;
    },
  });

  assert.ok(updatedActor.treasury < actor.treasury, 'AI spent treasury gold on mercenaries');
  assert.equal(updatedActor.manpower, actor.manpower, 'AI mercenaries did not drain low manpower');
  assert.ok(nextNations['250'].treasury > seller.treasury, 'Foreign AI seller received mercenary gold');
  assert.equal(nextTerritories['250_1'].garrison, 5000, 'Foreign AI seller lost 0 soldiers');
  assert.equal(
    (nextTerritories['300_1'].recruitmentQueue?.length || 0) +
      (nextTerritories['300_2'].recruitmentQueue?.length || 0),
    1,
    'AI province queued mercenary muster'
  );
});
