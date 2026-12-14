import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAiTechAdvantageSpending,
  calculateAheadOfTimePenalty,
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
  computeTechResearchCost,
  computeTechPrerequisiteChain,
  spendTechAdvantagePoint,
} from './researchAndAdvantagesEngine';
import {
  clearResearchQueueDomain,
  pickNextAutoResearchTech,
  startResearchRouteDomain,
} from './actions/techAndReformActions';
import { TECH_TREE_1440 } from '../data/tech/techTree1440Data';
import { getTechTreeForMode } from '../data/world2026Data';
import { applyCampaignDifficultyToWorld } from './campaignDifficulty';
import { calculateNationEconomy } from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { computeWorldPowerRankings } from './worldRankings';
import { computeCombatStrength } from './core/combatAndNavalCalc';
import { upgradeBuildingDomain } from './actions/provinceDevelopmentActions';
import { hydrateSavedPayload, SaveGamePayload } from '../services/saveManager';
import { initializeWorld2026 } from './worldBuilder';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { Nation, Territory } from '../types/game';

function makeTestNation(overrides: Partial<Nation> = {}): Nation {
  return mkFaz3Nation(overrides.id || 'TEST_A', {
    name: 'Test Devleti',
    treasury: 5000,
    manpower: 45000,
    stability: 75,
    budget: {
      military: 25,
      economy: 25,
      research: 25,
      welfare: 25,
    },
    unlockedTechs: [],
    techAdvantagePoints: 0,
    techAdvantages: {},
    capitalTerritoryId: 'P1',
    aiPersonality: 'CONQUEROR',
    ...overrides,
  });
}

function makeTestTerritory(overrides: Partial<Territory> = {}): Territory {
  return mkFaz3Territory(overrides.id || 'P1', {
    name: 'Başkent',
    ownerId: 'TEST_A',
    coreOwnerId: 'TEST_A',
    population: 450,
    baseGdp: 120,
    garrison: 20000,
    isCapital: true,
    buildings: {
      factory: 1,
      barracks: 1,
      fortress: 1,
      university: 0,
      tradeHub: 1,
      supplyDepot: 0,
    },
    ...overrides,
  });
}

test('investment-based monthly research responds to budget, science buildings, tall-vs-wide and respects maxMonthlyResearchCap', () => {
  const lowBudgetNation = makeTestNation({
    budget: { military: 35, economy: 30, research: 5, welfare: 30 },
  });
  const highBudgetNation = makeTestNation({
    budget: { military: 10, economy: 5, research: 80, welfare: 5 },
  });

  const baseTerritories: Record<string, Territory> = {
    P1: makeTestTerritory({ id: 'P1', ownerId: 'TEST_A', isCapital: true }),
    P2: makeTestTerritory({
      id: 'P2',
      name: 'İkinci Şehir',
      ownerId: 'TEST_A',
      isCapital: false,
      baseGdp: 110,
      buildings: {
        factory: 1,
        barracks: 0,
        fortress: 0,
        university: 0,
        tradeHub: 1,
        supplyDepot: 0,
      },
    }),
  };

  const lowProf = calculateNationResearchProfile({
    nation: lowBudgetNation,
    territories: baseTerritories,
    gameMode: 'EMPIRES_1440',
  });
  const highProf = calculateNationResearchProfile({
    nation: highBudgetNation,
    territories: baseTerritories,
    gameMode: 'EMPIRES_1440',
  });

  assert.ok(
    highProf.monthlyResearchGain > lowProf.monthlyResearchGain,
    'Higher research budget must increase monthlyResearchGain'
  );

  // Add universities and observatories -> boosts both gain and cap
  const scienceTerritories: Record<string, Territory> = {
    ...baseTerritories,
    P1: makeTestTerritory({
      id: 'P1',
      ownerId: 'TEST_A',
      isCapital: true,
      buildings: {
        factory: 2,
        barracks: 1,
        fortress: 1,
        university: 3,
        observatory: 2,
        capitalPalace: 2,
        tradeHub: 2,
        supplyDepot: 0,
      },
    }),
  };

  const sciProf = calculateNationResearchProfile({
    nation: highBudgetNation,
    territories: scienceTerritories,
    gameMode: 'EMPIRES_1440',
  });

  assert.ok(
    sciProf.monthlyResearchGain > highProf.monthlyResearchGain,
    'Science buildings must increase monthlyResearchGain'
  );
  assert.ok(
    sciProf.maxMonthlyResearchCap > highProf.maxMonthlyResearchCap,
    'Capital development and science buildings must raise maxMonthlyResearchCap'
  );
  assert.equal(
    sciProf.effectiveMonthlyResearch,
    Number(
      Math.min(sciProf.monthlyResearchGain, sciProf.maxMonthlyResearchCap).toFixed(1)
    ),
    'effectiveMonthlyResearch must be strictly bounded by maxMonthlyResearchCap'
  );

  // Tall vs Wide: an overextended empire with many unassimilated provinces suffers inefficiency
  const wideTerritories: Record<string, Territory> = {
    P1: baseTerritories.P1,
  };
  for (let i = 2; i <= 20; i++) {
    wideTerritories[`W${i}`] = makeTestTerritory({
      id: `W${i}`,
      name: `Fetih ${i}`,
      ownerId: 'TEST_A',
      coreOwnerId: 'OTHER',
      isCapital: false,
      baseGdp: 30,
    });
  }

  const tallProf = calculateNationResearchProfile({
    nation: highBudgetNation,
    territories: baseTerritories,
    gameMode: 'EMPIRES_1440',
  });
  const wideProf = calculateNationResearchProfile({
    nation: highBudgetNation,
    territories: wideTerritories,
    gameMode: 'EMPIRES_1440',
  });

  assert.ok(
    tallProf.tallVsWideMultiplier > wideProf.tallVsWideMultiplier,
    'Compact fully assimilated empire must have higher tallVsWideMultiplier than overextended unassimilated empire'
  );
  assert.ok(wideProf.unassimilatedCount >= 18);

  // RESEARCH_CAP advantage raises the maximum monthly cap
  const withCapAdv = makeTestNation({
    ...highBudgetNation,
    techAdvantages: { RESEARCH_CAP: 3 },
  });
  const advProf = calculateNationResearchProfile({
    nation: withCapAdv,
    territories: scienceTerritories,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(
    advProf.capBreakdown.advantageBonus,
    54,
    'RESEARCH_CAP tier 3 should add +54 to capBreakdown.advantageBonus'
  );
  assert.ok(advProf.maxMonthlyResearchCap > sciProf.maxMonthlyResearchCap);
});

test('ahead-of-time penalty raises RP cost for far-future tiers and disappears once era catches up', () => {
  const earlyTier6 = calculateAheadOfTimePenalty({
    tech: { tier: 6, cost: 600 },
    tick: 0,
    gameMode: 'EMPIRES_1440',
  });
  const earlyTier1 = calculateAheadOfTimePenalty({
    tech: { tier: 1, cost: 220 },
    tick: 0,
    gameMode: 'EMPIRES_1440',
  });
  const onTimeTier6 = calculateAheadOfTimePenalty({
    tech: { tier: 6, cost: 600 },
    tick: 365 * 240, // Year 1680
    gameMode: 'EMPIRES_1440',
  });

  assert.equal(earlyTier1.penaltyPct, 0);
  assert.equal(earlyTier1.effectiveCost, 220);
  assert.ok(
    earlyTier6.penaltyPct > 50,
    'Researching tier 6 in 1440 must incur heavy ahead-of-time penalty'
  );
  assert.ok(earlyTier6.effectiveCost > 900);
  assert.equal(
    onTimeTier6.penaltyPct,
    0,
    'Once in expected era, ahead-of-time penalty drops to 0'
  );
});

test('completing technology grants +1 techAdvantagePoints to player and AI, and AI spends points by personality', () => {
  const player = makeTestNation({
    id: 'PLAYER',
    name: 'Osmanlı Devleti',
    activeResearch: {
      techId: 'eco_1',
      progress: 219.5,
      totalCost: 220,
      startedTick: 0,
    },
    techAdvantagePoints: 0,
    techAdvantages: {},
  });
  const aiConqueror = makeTestNation({
    id: 'AI_CONQ',
    name: 'Fatih Krallığı',
    aiPersonality: 'CONQUEROR',
    capitalTerritoryId: 'P2',
    activeResearch: {
      techId: 'mil_1',
      progress: 219.5,
      totalCost: 220,
      startedTick: 0,
    },
    techAdvantagePoints: 0,
    techAdvantages: {},
  });
  const aiMerchant = makeTestNation({
    id: 'AI_MERC',
    name: 'Venedik Cumhuriyeti',
    aiPersonality: 'MERCHANT',
    capitalTerritoryId: 'P3',
    techAdvantagePoints: 2,
    techAdvantages: {},
  });

  const territories: Record<string, Territory> = {
    P1: makeTestTerritory({ id: 'P1', ownerId: 'PLAYER', coreOwnerId: 'PLAYER' }),
    P2: makeTestTerritory({ id: 'P2', ownerId: 'AI_CONQ', coreOwnerId: 'AI_CONQ' }),
    P3: makeTestTerritory({ id: 'P3', ownerId: 'AI_MERC', coreOwnerId: 'AI_MERC' }),
  };

  const tickRes = computeGameTick({
    tick: 8,
    hour: 23,
    speed: 1,
    settings: DEFAULT_GAME_SETTINGS,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'NORMAL',
    playerNationId: 'PLAYER',
    nations: { PLAYER: player, AI_CONQ: aiConqueror, AI_MERC: aiMerchant },
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
  });

  const nextPlayer = tickRes.nations.PLAYER;
  const nextConq = tickRes.nations.AI_CONQ;

  assert.ok(nextPlayer.unlockedTechs.includes('eco_1'), 'Player should complete eco_1');
  assert.equal(
    nextPlayer.techAdvantagePoints,
    1,
    'Player must receive +1 techAdvantagePoints on completing a tech'
  );
  assert.ok(
    tickRes.newsEvents.some(
      (ev) => ev.type === 'REFORM' && ev.description.includes('Teknoloji Avantaj Puanı')
    ),
    'Player should receive a news notification when earning a Tech Advantage Point'
  );

  // AI Conqueror completes mil_1, earns +1 point, and spends it automatically on ARMY_DISCIPLINE
  assert.ok(nextConq.unlockedTechs.includes('mil_1'), 'AI Conqueror should complete mil_1');
  assert.equal(
    nextConq.techAdvantagePoints,
    0,
    'AI Conqueror should automatically spend earned tech advantage point'
  );
  assert.equal(
    nextConq.techAdvantages?.ARMY_DISCIPLINE,
    1,
    'CONQUEROR AI personality should prioritize ARMY_DISCIPLINE first'
  );

  // AI Merchant spends its 2 points on economy/construction
  const mercSpend = applyAiTechAdvantageSpending(aiMerchant);
  assert.equal(mercSpend.spentIds[0], 'TAX_PRODUCTION');
  assert.equal(mercSpend.spentIds[1], 'CONSTRUCTION_EFFICIENCY');
  assert.equal(mercSpend.nation.techAdvantagePoints, 0);
  assert.equal(mercSpend.nation.techAdvantages?.TAX_PRODUCTION, 1);
});

test('endless research is the final repeatable capstone and awards advantage points without counting as a permanent unlock', () => {
  const modes = [
    'EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683',
    'SICK_MAN_1876', 'WW2_1934', 'STANDARD_2026',
  ] as const;
  for (const mode of modes) {
    const tree = getTechTreeForMode(mode);
    const permanentTechs = tree.filter((tech) => !tech.repeatable);
    const capstones = tree.filter((tech) => tech.repeatable);
    assert.equal(permanentTechs.length, 96, `${mode} should keep its 96 permanent technologies`);
    assert.equal(capstones.length, 1, `${mode} should have exactly one endless research`);
    const capstone = capstones[0];
    const finalTier = Math.max(...permanentTechs.map((tech) => tech.tier));
    const finalTierIds = permanentTechs
      .filter((tech) => tech.tier === finalTier)
      .map((tech) => tech.id);
    assert.equal(capstone.id, 'research_endless');
    assert.equal(capstone.tier, finalTier + 1);
    assert.deepEqual(
      [capstone.prerequisite, ...(capstone.linkedPrerequisites ?? [])].sort(),
      finalTierIds.sort(),
      `${mode} capstone must wait for every branch's last-tier technology`
    );
  }

  const capstone = getTechTreeForMode('EMPIRES_1440').find((tech) => tech.repeatable)!;
  const permanentTechIds = TECH_TREE_1440.map((tech) => tech.id);
  assert.equal(permanentTechIds.length, 96);
  assert.equal(
    pickNextAutoResearchTech(
      { unlockedTechs: permanentTechIds, researchProgressByTech: {} },
      'EMPIRES_1440'
    )?.id,
    capstone.id,
    'Once all permanent technology is unlocked, auto-research should select the repeatable capstone'
  );
  const capstoneCost = computeTechResearchCost({
    tech: capstone,
    tick: 0,
    gameMode: 'EMPIRES_1440',
    unlockedTechs: permanentTechIds,
    techTree: getTechTreeForMode('EMPIRES_1440'),
  });
  assert.equal(capstoneCost.penaltyPct, 0, 'Endless research must not incur an artificial future-era penalty');

  const player = makeTestNation({
    id: 'PLAYER',
    unlockedTechs: permanentTechIds,
    activeResearch: {
      techId: capstone.id,
      progress: 0.99,
      totalCost: 1,
      startedTick: 0,
    },
    autoResearch: true,
    techAdvantagePoints: 0,
  });
  const result = computeGameTick({
    tick: 8,
    hour: 23,
    speed: 1,
    settings: DEFAULT_GAME_SETTINGS,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'NORMAL',
    playerNationId: 'PLAYER',
    nations: { PLAYER: player },
    territories: {
      P1: makeTestTerritory({ id: 'P1', ownerId: 'PLAYER', coreOwnerId: 'PLAYER' }),
    },
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
  });

  const updatedPlayer = result.nations.PLAYER;
  assert.equal(updatedPlayer.unlockedTechs.includes(capstone.id), false);
  assert.equal(updatedPlayer.techAdvantagePoints, 1);
  assert.equal(
    updatedPlayer.activeResearch?.techId,
    capstone.id,
    'With auto-research enabled, the repeatable capstone should be ready to start again immediately'
  );
});

test('tech advantages genuinely impact economy, combat strength, and building cost/duration', () => {
  const baseNation = makeTestNation({ treasury: 10000, techAdvantagePoints: 5 });
  const terr = makeTestTerritory({ id: 'P1', ownerId: 'TEST_A' });
  const territories = { P1: terr };

  const baseEco = calculateNationEconomy(
    baseNation,
    territories,
    { TEST_A: baseNation },
    {},
    [],
    [],
    'EMPIRES_1440'
  );

  let boosted = baseNation;
  for (let i = 0; i < 3; i++) {
    const res = spendTechAdvantagePoint(boosted, 'TAX_PRODUCTION');
    assert.equal(res.ok, true);
    if (res.ok) boosted = res.nation;
  }
  const boostRes2 = spendTechAdvantagePoint(boosted, 'ARMY_DISCIPLINE');
  assert.equal(boostRes2.ok, true);
  if (boostRes2.ok) boosted = boostRes2.nation;
  const boostRes3 = spendTechAdvantagePoint(boosted, 'CONSTRUCTION_EFFICIENCY');
  assert.equal(boostRes3.ok, true);
  if (boostRes3.ok) boosted = boostRes3.nation;

  const boostedEco = calculateNationEconomy(
    boosted,
    territories,
    { TEST_A: boosted },
    {},
    [],
    [],
    'EMPIRES_1440'
  );

  assert.ok(
    boostedEco.taxIncome > baseEco.taxIncome,
    'TAX_PRODUCTION advantage must increase taxIncome'
  );
  assert.ok(
    boostedEco.productionIncome > baseEco.productionIncome,
    'TAX_PRODUCTION advantage must increase productionIncome'
  );

  const baseStrength = computeCombatStrength(baseNation, terr, false);
  const boostedStrength = computeCombatStrength(boosted, terr, false);
  assert.ok(
    boostedStrength > baseStrength,
    'ARMY_DISCIPLINE advantage must increase combat strength'
  );

  const baseBuild = upgradeBuildingDomain({
    territoryId: 'P1',
    building: 'university',
    playerNationId: 'TEST_A',
    nations: { TEST_A: baseNation },
    territories,
  });
  const boostedBuild = upgradeBuildingDomain({
    territoryId: 'P1',
    building: 'university',
    playerNationId: 'TEST_A',
    nations: { TEST_A: boosted },
    territories,
  });

  const baseJob = baseBuild.territories?.P1?.constructionQueue?.[0];
  const boostedJob = boostedBuild.territories?.P1?.constructionQueue?.[0];
  assert.ok(baseJob && boostedJob, 'Both building upgrades should enqueue construction jobs');
  assert.ok(
    boostedJob.goldCost < baseJob.goldCost,
    'CONSTRUCTION_EFFICIENCY must lower building gold cost'
  );
  assert.ok(
    boostedJob.totalDays < baseJob.totalDays,
    'CONSTRUCTION_EFFICIENCY must shorten building duration'
  );

  const mods = computeTechAdvantageModifiers(boosted);
  assert.equal(mods.totalSpentTiers, 5);
});

test('campaignDifficulty alters starting treasury, starting techs, research cap, and World Power Rankings', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const playerId = '792'; // Osmanlı Devleti

  const easyWorld = applyCampaignDifficultyToWorld({
    nations: world.nations,
    territories: world.territories,
    playerNationId: playerId,
    gameMode: 'EMPIRES_1440',
    difficulty: 'EASY',
  });
  const normalWorld = applyCampaignDifficultyToWorld({
    nations: world.nations,
    territories: world.territories,
    playerNationId: playerId,
    gameMode: 'EMPIRES_1440',
    difficulty: 'NORMAL',
  });
  const legendaryWorld = applyCampaignDifficultyToWorld({
    nations: world.nations,
    territories: world.territories,
    playerNationId: playerId,
    gameMode: 'EMPIRES_1440',
    difficulty: 'LEGENDARY',
  });

  assert.ok(
    easyWorld.nations[playerId].treasury > normalWorld.nations[playerId].treasury,
    'EASY must increase player starting treasury'
  );
  assert.ok(
    legendaryWorld.nations[playerId].treasury < normalWorld.nations[playerId].treasury,
    'LEGENDARY must decrease player starting treasury'
  );
  assert.ok(
    easyWorld.nations[playerId].unlockedTechs.length >
      normalWorld.nations[playerId].unlockedTechs.length,
    'EASY must grant bonus starting technologies to player'
  );
  assert.ok(
    legendaryWorld.nations[playerId].unlockedTechs.length <
      normalWorld.nations[playerId].unlockedTechs.length,
    'LEGENDARY must reduce player starting technologies'
  );

  // Research cap differs directly with difficulty
  const easyResearch = calculateNationResearchProfile({
    nation: easyWorld.nations[playerId],
    territories: easyWorld.territories,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'EASY',
    isPlayer: true,
  });
  const legendaryResearch = calculateNationResearchProfile({
    nation: legendaryWorld.nations[playerId],
    territories: legendaryWorld.territories,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'LEGENDARY',
    isPlayer: true,
  });
  assert.ok(
    easyResearch.maxMonthlyResearchCap > legendaryResearch.maxMonthlyResearchCap,
    'EASY must provide a higher starting maxMonthlyResearchCap than LEGENDARY'
  );

  // World Power Rankings respond to difficulty changes
  const easyRankings = computeWorldPowerRankings(
    easyWorld.nations,
    easyWorld.territories,
    [],
    'EMPIRES_1440',
    'SCORE'
  );
  const legendaryRankings = computeWorldPowerRankings(
    legendaryWorld.nations,
    legendaryWorld.territories,
    [],
    'EMPIRES_1440',
    'SCORE'
  );
  const easyEntry = easyRankings.find((r) => r.nation.id === playerId)!;
  const legendaryEntry = legendaryRankings.find((r) => r.nation.id === playerId)!;
  assert.ok(
    easyEntry.score > legendaryEntry.score,
    'Player power ranking score should be higher on EASY than LEGENDARY'
  );
});

test('hydrateSavedPayload safely hydrates legacy saves missing difficulty and tech advantage fields', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const legacyNation = { ...world.nations['792'] } as Record<string, unknown>;
  delete legacyNation.techAdvantagePoints;
  delete legacyNation.techAdvantages;
  delete legacyNation.startingResearchCapBonus;

  const legacyPayload: SaveGamePayload = {
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    tick: 120,
    hour: 10,
    nations: {
      ...world.nations,
      '792': legacyNation as unknown as Nation,
    },
    territories: world.territories,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    diplomaticEnvoys: [],
  };

  const hydrated = hydrateSavedPayload(
    legacyPayload,
    world.nations,
    world.territories
  );
  assert.equal(hydrated.campaignDifficulty, 'NORMAL');
  assert.equal(hydrated.nations['792'].techAdvantagePoints, 0);
  assert.deepEqual(hydrated.nations['792'].techAdvantages, {});
});

test('AI nations research lowest-tier technologies across branches instead of tunneling ahead-of-time Military, and active Ahead-of-Time totalCost decays as years advance', () => {
  const player = makeTestNation({
    id: 'P1',
    unlockedTechs: ['mil_1', 'mil_1b'],
    activeResearch: {
      // Base cost 760 → v1.7.0 Uzun Araştırma lengthened base 1026 (×1.35). Started while 17.6%
      // ahead-of-time → 1206 RP, decays to the lengthened base 1026 RP once the era arrives.
      techId: 'mil_2',
      progress: 10,
      totalCost: 1206,
      startedTick: 0,
    },
  });
  const aiMerchant = makeTestNation({
    id: 'AI_MERCH',
    aiPersonality: 'MERCHANT',
    // Already finished Tier-1 military (`mil_1` & `mil_1b`), still missing Tier-1 Economy/Science/Admin
    unlockedTechs: ['mil_1', 'mil_1b'],
    activeResearch: null,
  });

  const territories: Record<string, Territory> = {
    T_P1: makeTestTerritory({
      id: 'T_P1',
      ownerId: 'P1',
      coreOwnerId: 'P1',
      isCapital: true,
      baseGdp: 80,
    }),
    T_AI: makeTestTerritory({
      id: 'T_AI',
      ownerId: 'AI_MERCH',
      coreOwnerId: 'AI_MERCH',
      isCapital: true,
      baseGdp: 80,
    }),
  };

  // Run weekly tick at year ~1458 (nextTick = 6573 = 939 * 7, inside 4-year grace window of 1460 -> 0% AoT penalty)
  const out = computeGameTick({
    nations: { P1: player, AI_MERCH: aiMerchant },
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    playerNationId: 'P1',
    tick: 6578,
    hour: 22,
    hoursStep: 2,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    settings: DEFAULT_GAME_SETTINGS,
    campaignDifficulty: 'NORMAL',
  });

  // 1. Player's active `mil_2` totalCost must decay from 1206 down to the lengthened base cost 1026 without penalty
  const updatedPlayer = out.nations.P1;
  assert.equal(
    updatedPlayer.activeResearch?.totalCost,
    1026,
    `Expected Ahead-of-Time totalCost to decay to lengthened base 1026 as historical era arrived, got ${updatedPlayer.activeResearch?.totalCost}`
  );

  // 2. Merchant AI with Tier-1 military already unlocked must pick Tier-1 Economy (`eco_1`) rather than Tier-2 Military (`mil_2`)
  const updatedAi = out.nations.AI_MERCH;
  assert.ok(updatedAi.activeResearch, 'AI must start a new research project on weekly tick');
  assert.equal(
    updatedAi.activeResearch!.techId,
    'eco_1',
    `Expected Merchant AI to pick Tier-1 Economy before Tier-2 Military, got ${updatedAi.activeResearch!.techId}`
  );
});

test('computeTechPrerequisiteChain, startResearchRouteDomain, and computeGameTick auto-advance researchQueue through future prerequisite chains', () => {
  const nation = makeTestNation({
    id: 'PLAYER',
    unlockedTechs: ['mil_1'], // Tier 1 unlocked; mil_2 -> mil_3 -> mil_4 locked
    activeResearch: null,
    autoResearch: false,
  });

  // 1. Chain for mil_4 must exclude unlocked mil_1 and return [mil_2, mil_3, mil_4]
  const chain = computeTechPrerequisiteChain('mil_4', TECH_TREE_1440, nation.unlockedTechs);
  assert.deepEqual(
    chain.map((t) => t.id),
    ['mil_2', 'eco_1', 'eco_2', 'mil_3', 'mil_4']
  );

  // 2. Starting automatic route for mil_4 activates mil_2 and queues [mil_3, mil_4]
  const routePatch = startResearchRouteDomain({
    techId: 'mil_4',
    nations: { PLAYER: nation },
    playerNationId: 'PLAYER',
    gameMode: 'EMPIRES_1440',
    tick: 10,
  });
  const routedNation = routePatch.nations!.PLAYER;
  assert.equal(routedNation.activeResearch?.techId, 'mil_2');
  assert.deepEqual(routedNation.researchQueue, ['eco_1', 'eco_2', 'mil_3', 'mil_4']);

  // 3. Completing mil_2 on a daily tick automatically pops mil_3 into activeResearch and leaves [mil_4] in queue
  const nearDoneNation: Nation = {
    ...routedNation,
    activeResearch: {
      ...routedNation.activeResearch!,
      progress: routedNation.activeResearch!.totalCost - 0.1,
    },
  };
  const territories: Record<string, Territory> = {
    P1: makeTestTerritory({ id: 'P1', ownerId: 'PLAYER', coreOwnerId: 'PLAYER' }),
  };
  const tickOut = computeGameTick({
    nations: { PLAYER: nearDoneNation },
    territories,
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    playerNationId: 'PLAYER',
    tick: 11,
    hour: 23,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    settings: DEFAULT_GAME_SETTINGS,
    campaignDifficulty: 'NORMAL',
  });
  const afterTickPlayer = tickOut.nations.PLAYER;
  assert.ok(afterTickPlayer.unlockedTechs.includes('mil_2'), 'mil_2 must unlock on completion');
  assert.equal(afterTickPlayer.activeResearch?.techId, 'eco_1', 'eco_1 must auto-start from researchQueue');
  assert.deepEqual(afterTickPlayer.researchQueue, ['eco_2', 'mil_3', 'mil_4'], 'remaining prerequisite route must stay queued');

  // 4. Clearing queue empties researchQueue while keeping activeResearch alive
  const clearedPatch = clearResearchQueueDomain({
    nations: { PLAYER: afterTickPlayer },
    playerNationId: 'PLAYER',
  });
  assert.deepEqual(clearedPatch.nations!.PLAYER.researchQueue, []);
  assert.equal(clearedPatch.nations!.PLAYER.activeResearch?.techId, 'eco_1');
});


test('technology advantage milestone rewards are shared and not retroactive', async () => {
  const { getTechCompletionAdvantageReward } = await import('./researchAndAdvantagesEngine');
  assert.deepEqual([1, 4, 5, 6, 10].map(getTechCompletionAdvantageReward), [1, 1, 2, 1, 2]);
  const prior = ['mil_2', 'mil_3', 'adm_1', 'dip_1'];
  const research = { techId: 'eco_1', progress: 219.9, totalCost: 220, startedTick: 0 };
  const player = makeTestNation({ id: 'PLAYER', unlockedTechs: prior, activeResearch: research });
  const ai = makeTestNation({ id: 'AI', capitalTerritoryId: 'P2', unlockedTechs: prior, activeResearch: { ...research, techId: 'mil_1' } });
  const result = computeGameTick({ tick: 8, hour: 23, speed: 1, settings: DEFAULT_GAME_SETTINGS, gameMode: 'EMPIRES_1440', campaignDifficulty: 'NORMAL', playerNationId: 'PLAYER', nations: { PLAYER: player, AI: ai }, territories: { P1: makeTestTerritory({ id: 'P1', ownerId: 'PLAYER' }), P2: makeTestTerritory({ id: 'P2', ownerId: 'AI' }) }, relations: {}, wars: [], battles: [], movements: [], seaArmies: [], newsEvents: [], diplomaticEnvoys: [] });
  assert.equal(result.nations.PLAYER.techAdvantagePoints, 2);
  assert.match(result.newsEvents.find(e => e.title.includes('Bilimsel Atılım'))?.description || '', /\+2 Teknoloji Avantaj Puanı/);
  assert.equal((result.nations.AI.techAdvantagePoints ?? 0) + Object.values(result.nations.AI.techAdvantages || {}).reduce((a, b) => a + (b || 0), 0), 2);
});
