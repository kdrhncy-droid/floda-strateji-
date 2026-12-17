import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import { calculateNationEconomy } from './simulationEngine';
import {
  calculateProvincePeaceScoreCost,
  WW2_1934_PEACE_SCORE_COST_MULT,
} from './actions/provincePeaceScoreCost';
import {
  buildEnemyPeaceDictateOffer,
  canFullAnnexTargetBySize,
  evaluateAiVsAiPeaceSettlement,
} from './ai/aiPeaceSettlements';
import { evaluateVictoryProgress } from './core/victoryProgress';
import { generateStartingNavalFleets } from './navalFleetEngine';
import type { ActiveWar, Nation, Territory } from '../types/game';

function makeNation(id: string, capId: string, extra?: Partial<Nation>): Nation {
  return {
    id,
    tag: id,
    name: `Nation ${id}`,
    flagCode: id,
    color: '#888888',
    ideology: 'AUTHORITARIAN',
    capitalTerritoryId: capId,
    treasury: 1000,
    manpower: 50000,
    stability: 80,
    inflation: 2,
    researchPoints: 20,
    taxRate: 25,
    budget: { military: 35, economy: 30, research: 15, welfare: 20 },
    aggressiveExpansion: 0,
    unlockedTechs: [],
    modernizedArmyTier: 0,
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    clanInfluence: 100,
    bannerCalledLordIds: [],
    formedEmpireId: null,
    vassalOf: null,
    isEliminated: false,
    ...extra,
  } as Nation;
}

function makeTerritory(id: string, ownerId: string, extra?: Partial<Territory>): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: false,
    population: 300,
    baseGdp: 12,
    resource: 'TAHIL',
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
    garrison: 2000,
    units: { infantry: 2000, armor: 0, airDrone: 0 },
    unrest: 5,
    isOccupied: false,
    centroid: [15, 48],
    neighbors: [],
    ...extra,
  } as Territory;
}

test('WW2_1934 Y0 opening economy has zero negative-income nations (Portugal >= 0 even with starting naval fleet) and no nation starts in victory', () => {
  const world = initializeWorld2026('WW2_1934');
  const startingNavalFleets = generateStartingNavalFleets(
    world.nations,
    world.territories,
    'WW2_1934'
  );
  const portugal = world.nations['620'];
  assert.ok(portugal, 'Portugal must exist in WW2_1934');

  const portugalEcon = calculateNationEconomy(
    portugal,
    world.territories,
    world.nations,
    world.relations,
    [],
    [],
    'WW2_1934',
    [],
    { tick: 0, isPlayer: true, navalFleets: startingNavalFleets }
  );
  assert.ok(
    portugalEcon.netDailyGold >= 0,
    `Portugal Y0 netDailyGold (with starting fleet) must be >= 0 (got ${portugalEcon.netDailyGold}, monthly=${portugalEcon.netDailyGold * 30})`
  );

  // Confirm zero negative-income nations at tick 0 across all 76 nations (including starting naval fleets)
  const ownedCounts = new Map<string, number>();
  for (const t of Object.values(world.territories)) {
    ownedCounts.set(t.ownerId, (ownedCounts.get(t.ownerId) || 0) + 1);
  }
  const negativeNations: Array<{ id: string; netMonthly: number }> = [];
  for (const n of Object.values(world.nations)) {
    if ((ownedCounts.get(n.id) || 0) === 0) continue;
    const econ = calculateNationEconomy(
      n,
      world.territories,
      world.nations,
      world.relations,
      [],
      [],
      'WW2_1934',
      [],
      { tick: 0, isPlayer: true, navalFleets: startingNavalFleets }
    );
    if (econ.netDailyGold < 0) {
      negativeNations.push({ id: n.id, netMonthly: Math.round(econ.netDailyGold * 30) });
    }
  }
  assert.deepEqual(negativeNations, [], 'No WW2_1934 nation should open Y0 with negative monthly income');

  // Verify no major power starts already at campaign victory on tick 0
  for (const id of ['250', '643', '826', '840', '276', '792']) {
    const prog = evaluateVictoryProgress(world.territories, id);
    assert.equal(
      prog.isCampaignVictoryReached,
      false,
      `Nation ${id} must not start WW2_1934 already in campaign victory (score=${prog.victoryScore})`
    );
  }
});

test('WW2_1934 peace score cost scales by 1.25x compared to other eras', () => {
  const owner = makeNation('DEF', 'p1');
  const victor = makeNation('ATT', 'a1');
  const prov = makeTerritory('p1', 'DEF', { baseGdp: 16, population: 800, isCapital: true });

  const cost2026 = calculateProvincePeaceScoreCost(prov, owner, true, {
    victorNation: victor,
    victorProvinceCount: 30,
    defeatedProvinceCount: 15,
    gameMode: 'STANDARD_2026',
  });
  const cost1934 = calculateProvincePeaceScoreCost(prov, owner, true, {
    victorNation: victor,
    victorProvinceCount: 30,
    defeatedProvinceCount: 15,
    gameMode: 'WW2_1934',
  });

  assert.equal(WW2_1934_PEACE_SCORE_COST_MULT, 1.25);
  assert.ok(
    cost1934 > cost2026,
    `WW2_1934 province peace cost (${cost1934}) must exceed STANDARD_2026 (${cost2026})`
  );
  assert.ok(
    Math.abs(cost1934 / cost2026 - 1.25) <= 0.15,
    `Expected ~1.25x ratio, got ${(cost1934 / cost2026).toFixed(2)} (${cost1934}/${cost2026})`
  );
});

test('Full annexation requires victorProvinceCount >= 2x targetProvinceCount (except 1-province micro-states)', () => {
  assert.equal(canFullAnnexTargetBySize(1, 1), true);
  assert.equal(canFullAnnexTargetBySize(3, 2), false);
  assert.equal(canFullAnnexTargetBySize(4, 2), true);
  assert.equal(canFullAnnexTargetBySize(19, 10), false);
  assert.equal(canFullAnnexTargetBySize(20, 10), true);

  // Build AI-vs-Player war where AI has 6 provinces and Player has 5 (ratio 1.2x < 2x),
  // all 5 player provinces occupied by AI -> AI must NOT full-annex player in one dictate!
  const territories: Record<string, Territory> = {};
  for (let i = 0; i < 6; i++) {
    territories[`ai_${i}`] = makeTerritory(`ai_${i}`, 'AI', {
      isCapital: i === 0,
      neighbors: i === 0 ? ['p_0'] : [],
    });
  }
  for (let i = 0; i < 5; i++) {
    territories[`p_${i}`] = makeTerritory(`p_${i}`, 'AI', {
      coreOwnerId: 'P',
      isCapital: i === 0,
      isOccupied: true,
      occupiedById: 'AI',
      occupiedFromId: 'P',
      neighbors: i === 0 ? ['ai_0', 'p_1'] : [`p_${i - 1}`],
    });
  }
  const nations = {
    AI: makeNation('AI', 'ai_0'),
    P: makeNation('P', 'p_0'),
  };
  const war: ActiveWar = {
    id: 'w_guardrail',
    name: 'Test War',
    attackerId: 'AI',
    defenderId: 'P',
    attackers: ['AI'],
    defenders: ['P'],
    startedTick: 1,
    attackerWarScore: 100,
    casualtiesAttacker: 1000,
    casualtiesDefender: 5000,
    originalCapitalIds: { AI: 'ai_0', P: 'p_0' },
  };

  const dictate = buildEnemyPeaceDictateOffer({
    war,
    winnerNationId: 'AI',
    playerNationId: 'P',
    nextTick: 60,
    nations,
    territories,
    gameMode: 'WW2_1934',
  });
  assert.ok(dictate, 'Enemy peace dictate should still be generated');
  assert.ok(
    dictate!.annexedTerritoryIds.length < 5,
    `Victor with 6 provinces must not full-annex 5-province player (annexed=${dictate!.annexedTerritoryIds.length})`
  );
  assert.ok(
    dictate!.playerRemainingProvincesAfter >= 1,
    'Player must keep at least 1 province when victor lacks 2x size ratio'
  );

  // Same guardrail in AI-vs-AI peace settlement: AI_A (5 provs) vs AI_B (4 provs, 100% occupied)
  const aiTerrs: Record<string, Territory> = {};
  for (let i = 0; i < 5; i++) {
    aiTerrs[`a_${i}`] = makeTerritory(`a_${i}`, 'AI_A', {
      isCapital: i === 0,
      neighbors: i === 0 ? ['b_0'] : [],
    });
  }
  for (let i = 0; i < 4; i++) {
    aiTerrs[`b_${i}`] = makeTerritory(`b_${i}`, 'AI_A', {
      coreOwnerId: 'AI_B',
      isCapital: i === 0,
      isOccupied: true,
      occupiedById: 'AI_A',
      occupiedFromId: 'AI_B',
      neighbors: i === 0 ? ['a_0', 'b_1'] : [`b_${i - 1}`],
    });
  }
  const aiNations = {
    PLAYER: makeNation('PLAYER', 'pl_0'),
    AI_A: makeNation('AI_A', 'a_0'),
    AI_B: makeNation('AI_B', 'b_0'),
  };
  aiTerrs['pl_0'] = makeTerritory('pl_0', 'PLAYER', { isCapital: true });
  const aiWar: ActiveWar = {
    id: 'w_ai',
    name: 'AI War',
    attackerId: 'AI_A',
    defenderId: 'AI_B',
    attackers: ['AI_A'],
    defenders: ['AI_B'],
    startedTick: 1,
    attackerWarScore: 100,
    casualtiesAttacker: 500,
    casualtiesDefender: 2000,
    originalCapitalIds: { AI_A: 'a_0', AI_B: 'b_0' },
  };
  const settled = evaluateAiVsAiPeaceSettlement({
    actorId: 'AI_A',
    playerNationId: 'PLAYER',
    nextTick: 60,
    nations: aiNations,
    territories: aiTerrs,
    relations: {},
    wars: [aiWar],
    gameMode: 'WW2_1934',
  });
  assert.ok(settled, 'AI-vs-AI peace should conclude');
  assert.equal(
    settled!.updatedNations?.AI_B?.isEliminated,
    false,
    'AI_A (5 provs) must not eliminate AI_B (4 provs) because 5 < 2*4'
  );
});
