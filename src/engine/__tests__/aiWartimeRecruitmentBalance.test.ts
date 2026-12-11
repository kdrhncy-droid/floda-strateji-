import test from 'node:test';
import assert from 'node:assert/strict';
import { ActiveWar, Nation, Territory } from '../../types/game';
import { evaluateWartimeAiOperations } from '../ai/aiWartimeOperations';
import { evaluateAiDomesticGovernanceAndBuild } from '../ai/aiDomesticAndEconomy';
import { calculateRecruitGoldCost } from '../actions/recruitmentActions';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';

function mkNation(id: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name: `Nation ${id}`,
    color: '#445566',
    capitalTerritoryId: `${id}_1`,
    treasury: 1500,
    manpower: 20000,
    stability: 75,
    inflation: 2,
    researchPoints: 0,
    taxRate: 25,
    budget: { military: 40, economy: 30, research: 15, welfare: 15 },
    aggressiveExpansion: 0,
    unlockedTechs: [],
    enactedReforms: [],
    isEliminated: false,
    warExhaustion: 0,
    ...overrides,
  } as unknown as Nation;
}

function mkTerritory(
  id: string,
  ownerId: string,
  neighbors: string[],
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: id.endsWith('_1'),
    garrison: 4000,
    units: { infantry: 3000, armor: 700, airDrone: 300 },
    population: 40000,
    baseGdp: 30,
    unrest: 5,
    assimilation: 100,
    terrain: 'OVA',
    buildings: {
      factory: 0,
      barracks: 0,
      armyHearth: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    },
    neighbors,
    centroid: [30, 40],
    ...overrides,
  } as unknown as Territory;
}

test('Wartime AI queues recruitment with fair player-parity gold cost instead of instant cheap spawning', () => {
  const nations: Record<string, Nation> = {
    PLR: mkNation('PLR', { treasury: 2000 }),
    AI_ENM: mkNation('AI_ENM', { treasury: 1800, manpower: 25000, warExhaustion: 25 }),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', ['AI_ENM_1'], { garrison: 12000 }),
    AI_ENM_1: mkTerritory('AI_ENM_1', 'AI_ENM', ['PLR_1'], { garrison: 4000 }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_fair_rec',
      name: 'Fair Recruitment Test War',
      attackerId: 'PLR',
      defenderId: 'AI_ENM',
      attackers: ['PLR'],
      defenders: ['AI_ENM'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const pass1 = evaluateWartimeAiOperations({
    nextTick: 10,
    playerNationId: 'PLR',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'AGGRESSIVE',
  });

  assert.ok(pass1, 'Wartime AI should return a batch result');
  const updatedProv = pass1.updatedTerritories['AI_ENM_1'];
  const updatedAi = pass1.updatedNations['AI_ENM'];

  // Garrison must NOT increase instantaneously at 0 days!
  assert.equal(
    updatedProv.garrison,
    4000,
    'Wartime AI must not instantly add troops to garrison on day 0'
  );

  // Recruitment queue must hold 1 fairly-priced batch with training duration > 1 day
  const queue = updatedProv.recruitmentQueue ?? [];
  assert.equal(queue.length, 1, 'Wartime AI should enqueue exactly 1 recruitment job');
  const job = queue[0];
  assert.ok(job.troops >= 1000 && job.troops <= 3000, `Unexpected batch size: ${job.troops}`);
  assert.ok(job.totalDays >= 2, `Expected multi-day training duration, got ${job.totalDays}`);

  const expectedFairCost = calculateRecruitGoldCost('MIXED', job.troops, nations.AI_ENM);
  assert.equal(
    job.goldCost,
    expectedFairCost,
    'Wartime AI must pay the exact same fair gold cost as the player'
  );
  assert.equal(
    updatedAi.treasury,
    nations.AI_ENM.treasury - expectedFairCost,
    'AI treasury must decrease by the exact fair recruitment cost'
  );

  // Calling wartime AI again immediately must NOT stack a second queue in the same province
  const pass2 = evaluateWartimeAiOperations({
    nextTick: 11,
    playerNationId: 'PLR',
    nations: pass1.updatedNations,
    territories: pass1.updatedTerritories,
    relations: {},
    wars,
    movements: pass1.newMovements,
    aiAggressiveness: 'AGGRESSIVE',
  });
  const pass2Terr = pass2
    ? pass2.updatedTerritories['AI_ENM_1']
    : pass1.updatedTerritories['AI_ENM_1'];
  assert.equal(
    pass2Terr.recruitmentQueue?.length ?? 0,
    1,
    'Wartime AI must not stack duplicate recruitment queues while province is already training'
  );
});

test('Poor wartime AI (< 1k troop gold cost) cannot spawn troops anymore', () => {
  const nations: Record<string, Nation> = {
    PLR: mkNation('PLR'),
    AI_POOR: mkNation('AI_POOR', { treasury: 50, manpower: 20000 }),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', ['AI_POOR_1'], { garrison: 12000 }),
    AI_POOR_1: mkTerritory('AI_POOR_1', 'AI_POOR', ['PLR_1'], { garrison: 3000 }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_poor',
      name: 'Poor AI War',
      attackerId: 'PLR',
      defenderId: 'AI_POOR',
      attackers: ['PLR'],
      defenders: ['AI_POOR'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const res = evaluateWartimeAiOperations({
    nextTick: 15,
    playerNationId: 'PLR',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'CHAOS',
  });

  const provAfter = res ? res.updatedTerritories['AI_POOR_1'] : territories['AI_POOR_1'];
  const aiAfter = res ? res.updatedNations['AI_POOR'] : nations['AI_POOR'];
  assert.equal(provAfter.garrison, 3000);
  assert.equal(provAfter.recruitmentQueue?.length ?? 0, 0);
  assert.equal(aiAfter.treasury, 50);
});

test('Domestic AI skips garrison recruitment during war and uses recruitmentQueue with fair cost in peacetime', () => {
  const nations: Record<string, Nation> = {
    PLR: mkNation('PLR'),
    AI_DOM: mkNation('AI_DOM', { treasury: 2500, manpower: 20000 }),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', ['AI_DOM_1'], { garrison: 10000 }),
    AI_DOM_1: mkTerritory('AI_DOM_1', 'AI_DOM', ['PLR_1'], { garrison: 4000 }),
  };

  // While at war: domestic AI must NOT double-spawn or queue troops
  const wartimeDom = evaluateAiDomesticGovernanceAndBuild({
    actorId: 'AI_DOM',
    actorNation: nations.AI_DOM,
    ownedProvinces: [territories.AI_DOM_1],
    nations,
    territories,
    relations: {},
    wars: [],
    nextTick: 20,
    stepIndex: 1,
    gameMode: 'EMPIRES_1440',
    aiAggressiveness: 'CHAOS',
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: true,
  });
  assert.equal(wartimeDom.updatedTerritories, undefined, 'Domestic AI must not recruit while at war');

  // In peacetime: domestic AI queues fairly priced troops into recruitmentQueue (not instant garrison)
  const peaceDom = evaluateAiDomesticGovernanceAndBuild({
    actorId: 'AI_DOM',
    actorNation: nations.AI_DOM,
    ownedProvinces: [territories.AI_DOM_1],
    nations,
    territories,
    relations: {},
    wars: [],
    nextTick: 21,
    stepIndex: 1,
    gameMode: 'EMPIRES_1440',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: false,
  });
  assert.ok(peaceDom.updatedTerritories, 'Peacetime domestic AI should queue border recruitment');
  const peaceProv = peaceDom.updatedTerritories['AI_DOM_1'];
  assert.equal(peaceProv.garrison, 4000, 'Peacetime domestic AI must not spawn troops instantly');
  assert.equal(peaceProv.recruitmentQueue?.length, 1, 'Peacetime domestic AI must use recruitmentQueue');
  const job = peaceProv.recruitmentQueue![0];
  assert.equal(
    job.goldCost,
    calculateRecruitGoldCost('MIXED', job.troops, nations.AI_DOM),
    'Peacetime domestic AI must pay fair recruitment gold cost'
  );
});

test('Weekly AI economy tick: wartime AI with open credit borrows instead of freezing at zero gold', () => {
  // v1.7.19 — aynı iflas senaryosu, ama banka açık: YZ kredi çekip savaşa devam edebilmeli.
  const nations: Record<string, Nation> = {
    PLR: mkNation('PLR', { treasury: 3000 }),
    AI_BROKE: mkNation('AI_BROKE', { treasury: 50, manpower: 10000 }),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', ['AI_BROKE_1'], { garrison: 8000, baseGdp: 50 }),
    AI_BROKE_1: mkTerritory('AI_BROKE_1', 'AI_BROKE', ['PLR_1'], {
      garrison: 25000,
      baseGdp: 20,
    }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_broke_credit',
      name: 'Bankruptcy Credit Test War',
      attackerId: 'PLR',
      defenderId: 'AI_BROKE',
      attackers: ['PLR'],
      defenders: ['AI_BROKE'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  // AI_BROKE maps to staggered weekly bucket 6 (tick 5 23:00 -> tick 6 00:00)
  const tickOut = computeGameTick({
    tick: 5,
    hour: 23,
    speed: 4,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'LEGENDARY',
    playerNationId: 'PLR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    seaArmies: [],
    navalFleets: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    warJustifications: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  const aiAfter = tickOut.nations['AI_BROKE'];
  assert.ok(
    (aiAfter.loans?.length ?? 0) > 0,
    'Savaşta hazinesi tükenen YZ kredi çekmeli'
  );
  assert.ok(aiAfter.treasury > 0, 'Kredi çeken YZ hazinesi sıfırda donmamalı');
  assert.equal(
    aiAfter.loans?.[0]?.missedDays ?? 0,
    0,
    'Yeni kredide kaçırılmış taksit olmamalı'
  );
});

test('Weekly AI economy tick allows bankrupt wartime AI treasury to drop to 0 (no 200-gold floor) and advances AI recruitmentQueue', () => {
  const nations: Record<string, Nation> = {
    PLR: mkNation('PLR', { treasury: 3000 }),
    // Banka kapalı (kredi notu 0): v1.7.19'da YZ savaşta borçlanabildiği için
    // "200 altın tabanı yok" kuralını borçlanamayan bir ülke üzerinden sınıyoruz.
    AI_BROKE: mkNation('AI_BROKE', { treasury: 50, manpower: 10000, creditScore: 0 }),
  };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerritory('PLR_1', 'PLR', ['AI_BROKE_1'], { garrison: 8000, baseGdp: 50 }),
    AI_BROKE_1: mkTerritory('AI_BROKE_1', 'AI_BROKE', ['PLR_1'], {
      garrison: 25000, // Huge standing army relative to tiny GDP -> heavy wartime upkeep
      baseGdp: 20,
      recruitmentQueue: [
        {
          id: 'ai_q_1',
          unitType: 'MIXED',
          label: 'Savaş Seferberliği',
          troops: 1500,
          units: { infantry: 930, armor: 375, airDrone: 195 },
          progressDays: 3,
          totalDays: 4, // Completes on this day wrap!
          goldCost: 863,
        },
      ],
    }),
  };
  const wars: ActiveWar[] = [
    {
      id: 'w_broke',
      name: 'Bankruptcy Test War',
      attackerId: 'PLR',
      defenderId: 'AI_BROKE',
      attackers: ['PLR'],
      defenders: ['AI_BROKE'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  // Advance from day 5 (23:00) -> day 6 (00:00) so AI_BROKE's weekly bucket (6) + daily recruitmentQueue run
  const tickOut = computeGameTick({
    tick: 5,
    hour: 23,
    speed: 4, // triggers full day wrap to tick 6
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'LEGENDARY',
    playerNationId: 'PLR',
    nations,
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    seaArmies: [],
    navalFleets: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    warJustifications: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  const aiAfter = tickOut.nations['AI_BROKE'];
  const provAfter = tickOut.territories['AI_BROKE_1'];

  assert.equal(
    aiAfter.treasury,
    0,
    `Bankrupt wartime AI must drop to 0 Gold instead of being floored at 200 (got ${aiAfter.treasury})`
  );
  assert.equal(
    provAfter.recruitmentQueue?.length ?? 0,
    0,
    'Completed AI recruitment queue item should be cleared after final training day'
  );
  assert.ok(
    provAfter.garrison >= 26500 || (tickOut.movements.some((m) => m.ownerId === 'AI_BROKE')),
    'Trained AI troops must join the garrison once totalDays completes'
  );
});
