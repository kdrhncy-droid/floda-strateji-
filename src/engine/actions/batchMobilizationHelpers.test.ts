import test from 'node:test';
import assert from 'node:assert/strict';
import {
  batchRecruitUnitsDomain,
  modernizeNationalArmyDomain,
} from './recruitmentActions';
import { buildModernizedBatchUnitPackage } from './batchMobilizationHelpers';
import { runDailyProvinceQueuesPhase } from '../tick/dailyProvinceQueuesPhase';
import type { TickContext } from '../tick/tickContext';
import type { Nation, Territory } from '../../types/game';

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: '792',
    name: 'Osmanlı',
    flag: 'TR',
    color: '#b91c1c',
    isPlayer: true,
    isAI: false,
    capitalTerritoryId: 'P1',
    treasury: 25000,
    manpower: 80000,
    stability: 80,
    warExhaustion: 0,
    inflation: 0,
    aggressiveExpansion: 0,
    researchPoints: 0,
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_1b', 'mil_3b'],
    modernizedArmyTier: 3,
    taxRate: 0.2,
    ideology: 'MONARCHY',
    religion: 'SUNNI',
    enactedReforms: [],
    advisors: [],
    generals: [],
    ...overrides,
  } as unknown as Nation;
}

function makeTerritory(id: string, name: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name,
    ownerId: '792',
    isCapital: id === 'P1',
    isCoastal: false,
    isOccupied: false,
    rebelHeld: false,
    garrison: 2000,
    units: { infantry: 2000, armor: 0, airDrone: 0 },
    population: 40000,
    baseGdp: 50,
    unrest: 0,
    assimilation: 100,
    coreOwnerId: '792',
    buildings: {
      factory: 0,
      barracks: 1,
      armyHearth: 0,
      fortress: 0,
      university: 0,
      farm: 0,
      port: 0,
      airport: 0,
      radar: 0,
      hospital: 0,
      school: 0,
      courthouse: 0,
      monument: 0,
      supplyDepot: 0,
    },
    neighbors: [],
    centroid: [29, 41],
    ...overrides,
  } as unknown as Territory;
}

test('modernized batch unit packages reflect active army tier instead of Tier 0 Atlı Okçu / Mancınık', () => {
  const tier0Nation = makeNation({ unlockedTechs: [], modernizedArmyTier: 0 });
  const tier3Nation = makeNation({
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3'],
    modernizedArmyTier: 3,
  });

  const t0Armor = buildModernizedBatchUnitPackage('armor', tier0Nation, 'EMPIRES_1440');
  const t3Armor = buildModernizedBatchUnitPackage('armor', tier3Nation, 'EMPIRES_1440');
  const t3Artillery = buildModernizedBatchUnitPackage('airDrone', tier3Nation, 'EMPIRES_1440');
  const t3Mixed = buildModernizedBatchUnitPackage('MIXED', tier3Nation, 'EMPIRES_1440');

  assert.equal(t0Armor.label, 'Atlı Okçu');
  assert.equal(t3Armor.label, 'Kapıkulu Süvari');
  assert.equal(t3Artillery.label, 'Şahi Topu');
  assert.ok(t3Mixed.label.includes('Kapıkulu Süvari'));
  assert.ok(t3Mixed.label.includes('Şahi Topu'));
});

test('modernizeNationalArmyDomain preserves specialized units and refreshes queued labels', () => {
  const nation = makeNation({
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3'],
    modernizedArmyTier: 0,
  });
  const p1 = makeTerritory('P1', 'Edirne', {
    garrison: 5000,
    units: {
      infantry: 3000,
      armor: 1000,
      airDrone: 0,
      siegeEngine: 1000,
    },
    recruitmentQueue: [
      {
        id: 'q1',
        unitMode: 'airDrone',
        troops: 1000,
        units: { infantry: 0, armor: 0, airDrone: 1000 },
        progressDays: 0,
        totalDays: 3,
        label: 'Mancınık',
      },
    ],
  });

  const patch = modernizeNationalArmyDomain({
    nations: { '792': nation },
    territories: { P1: p1 },
    relations: {},
    movements: [],
    newsEvents: [],
    playerNationId: '792',
    tick: 10,
    gameMode: 'EMPIRES_1440',
  });

  assert.equal(patch.nations?.['792'].modernizedArmyTier, 3);
  assert.equal(patch.territories?.P1.units?.siegeEngine, 1000);
  assert.equal(patch.territories?.P1.recruitmentQueue?.[0].label, 'Şahi Topu');
});

test('custom multi-unit empire recruitment distributes across all provinces and spawns troops into chosen spawnTerritoryId', () => {
  const nation = makeNation();
  const territories: Record<string, Territory> = {
    P1: makeTerritory('P1', 'Edirne', { garrison: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 } }),
    P2: makeTerritory('P2', 'Bursa', { garrison: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 } }),
    P3: makeTerritory('P3', 'Konya', { garrison: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 } }),
  };

  const patch = batchRecruitUnitsDomain({
    scope: 'ALL',
    customUnitCounts: {
      infantry: 2000,
      armor: 1000,
      siegeEngine: 1000,
    },
    spawnTerritoryId: 'P1',
    territories,
    nations: { '792': nation },
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
    tick: 1,
  });

  assert.ok(patch.territories, 'Expected updated territories');
  const nextTerrs = { ...patch.territories! };
  const totalQueuedAcrossEmpire = Object.values(nextTerrs).reduce(
    (sum, t) => sum + (t.recruitmentQueue || []).reduce((s, j) => s + j.troops, 0),
    0
  );
  assert.equal(totalQueuedAcrossEmpire, 4000);

  // All 3 provinces must participate in parallel training
  const provincesTraining = Object.values(nextTerrs).filter(
    (t) => (t.recruitmentQueue || []).length > 0
  );
  assert.equal(provincesTraining.length, 3);

  // Jobs queued in P2 and P3 must target P1 as spawnTerritoryId
  for (const job of nextTerrs.P2.recruitmentQueue || []) {
    assert.equal(job.spawnTerritoryId, 'P1');
  }
  for (const job of nextTerrs.P3.recruitmentQueue || []) {
    assert.equal(job.spawnTerritoryId, 'P1');
  }

  // Advance daily province queues until all jobs finish
  const ctx = {
    nextTerritories: nextTerrs,
    nextNations: { '792': patch.nations!['792'] },
    humanNationIds: ['792'],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
    sounds: [] as string[],
    toasts: [] as string[],
    writeTerritory(id: string, terr: Territory) {
      ctx.nextTerritories[id] = terr;
    },
  } as unknown as TickContext;

  for (let day = 0; day < 25; day++) {
    runDailyProvinceQueuesPhase(ctx);
  }

  // P1 should have received ALL 4,000 newly trained troops (1,000 starting + 4,000 = 5,000)
  assert.equal(ctx.nextTerritories.P1.garrison, 5000);
  assert.equal(ctx.nextTerritories.P1.units?.infantry, 3000);
  assert.equal(ctx.nextTerritories.P1.units?.armor, 1000);
  assert.equal(ctx.nextTerritories.P1.units?.siegeEngine, 1000);

  // P2 and P3 trained the regiments but delivered them to P1, so their own garrisons remain 1,000
  assert.equal(ctx.nextTerritories.P2.garrison, 1000);
  assert.equal(ctx.nextTerritories.P3.garrison, 1000);
});

test('spawnTerritoryId safely falls back to training province if chosen spawn city is occupied', () => {
  const nation = makeNation();
  const nextTerrs: Record<string, Territory> = {
    P1: makeTerritory('P1', 'Edirne', { isOccupied: true, garrison: 0, units: { infantry: 0, armor: 0, airDrone: 0 } }),
    P2: makeTerritory('P2', 'Bursa', {
      garrison: 1000,
      units: { infantry: 1000, armor: 0, airDrone: 0 },
      recruitmentQueue: [
        {
          id: 'job_fallback',
          unitMode: 'armor',
          troops: 1000,
          units: { infantry: 0, armor: 1000, airDrone: 0 },
          progressDays: 0,
          totalDays: 1,
          label: 'Kapıkulu Süvari',
          spawnTerritoryId: 'P1',
        },
      ],
    }),
  };

  const ctx = {
    nextTerritories: nextTerrs,
    nextNations: { '792': nation },
    humanNationIds: ['792'],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
    sounds: [] as string[],
    toasts: [] as string[],
    writeTerritory(id: string, terr: Territory) {
      ctx.nextTerritories[id] = terr;
    },
  } as unknown as TickContext;

  runDailyProvinceQueuesPhase(ctx);

  assert.equal(ctx.nextTerritories.P1.garrison, 0);
  assert.equal(ctx.nextTerritories.P2.garrison, 2000);
  assert.equal(ctx.nextTerritories.P2.units?.armor, 1000);
});

test('spawnTerritoryId safely reroutes troops to capital/owned city if BOTH rally city and origin city are lost mid-training', () => {
  const nation = makeNation({ capitalTerritoryId: 'P3' });
  const nextTerrs: Record<string, Territory> = {
    P1: makeTerritory('P1', 'Edirne', { isOccupied: true, garrison: 0, units: { infantry: 0, armor: 0, airDrone: 0 } }),
    P2: makeTerritory('P2', 'Bursa', {
      ownerId: '792',
      isOccupied: true,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      recruitmentQueue: [
        {
          id: 'job_double_fallback',
          unitMode: 'infantry',
          troops: 1500,
          units: { infantry: 1500, armor: 0, airDrone: 0 },
          progressDays: 0,
          totalDays: 1,
          label: 'Yeniçeri',
          spawnTerritoryId: 'P1',
        },
      ],
    }),
    P3: makeTerritory('P3', 'Konya', { isCapital: true, garrison: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 } }),
  };

  const ctx = {
    nextTerritories: nextTerrs,
    nextNations: { '792': nation },
    humanNationIds: ['792'],
    playerNationId: '792',
    gameMode: 'EMPIRES_1440',
    sounds: [] as string[],
    toasts: [] as string[],
    writeTerritory(id: string, terr: Territory) {
      ctx.nextTerritories[id] = terr;
    },
  } as unknown as TickContext;

  runDailyProvinceQueuesPhase(ctx);

  // Troops must NOT be dropped — they must safely arrive in P3 capital!
  assert.equal(ctx.nextTerritories.P3.garrison, 2500);
  assert.equal(ctx.nextTerritories.P3.units?.infantry, 2500);
});

