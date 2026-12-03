import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAiManpowerCap,
  computeAiWeeklyEconomyNet,
} from '../ai/aiEconomyBalance';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import { evaluateSimultaneousAiTurnBatch } from '../aiAndRebellionEngine';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { DiplomaticRelation, Nation, Territory } from '../../types/game';

test('computeAiWeeklyEconomyNet yields positive net for solvent realms and applies progressive hoarding drag', () => {
  const richNation = mkFaz3Nation('OTT', {
    treasury: 1800,
    manpower: 45000,
    stability: 78,
    taxRate: 25,
    warExhaustion: 0,
  });

  const provinces: Territory[] = [
    mkFaz3Territory('p1', {
      ownerId: 'OTT',
      coreOwnerId: 'OTT',
      isCapital: true,
      baseGdp: 110,
      assimilation: 100,
      garrison: 6000,
      buildings: { factory: 1, barracks: 1, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0, mint: 1 },
    }),
    mkFaz3Territory('p2', {
      ownerId: 'OTT',
      coreOwnerId: 'OTT',
      baseGdp: 85,
      assimilation: 100,
      garrison: 6000,
      buildings: { factory: 1, barracks: 1, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0, granary: 1 },
    }),
    mkFaz3Territory('p3', {
      ownerId: 'OTT',
      coreOwnerId: 'OTT',
      baseGdp: 80,
      assimilation: 100,
      garrison: 6000,
    }),
  ];

  const advMods = computeTechAdvantageModifiers(richNation);
  const legMods = computeCivilizationLegacyModifiers(richNation);

  const baseEcon = computeAiWeeklyEconomyNet({
    nation: richNation,
    ownedTerrs: provinces,
    totalAiGarrison: 18000,
    weeklyStraitTolls: 0,
    activeWarCount: 0,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
  });

  assert.ok(
    baseEcon.netWeeklyGain > 0,
    `Expected solvent starting nation to have positive 7-day net, got ${baseEcon.netWeeklyGain}`
  );
  assert.ok(
    baseEcon.grossWeeklyGain > baseEcon.weeklyMilitaryUpkeep,
    'Weekly income should exceed weekly military upkeep for a well-sized peacetime realm'
  );

  const hoardingNation: Nation = {
    ...richNation,
    treasury: 55000,
  };
  const hoardEcon = computeAiWeeklyEconomyNet({
    nation: hoardingNation,
    ownedTerrs: provinces,
    totalAiGarrison: 18000,
    weeklyStraitTolls: 0,
    activeWarCount: 0,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
  });

  assert.ok(
    hoardEcon.netWeeklyGain < Math.round(baseEcon.netWeeklyGain * 0.25),
    `Expected sovereign hoarding drag at 55k treasury (${hoardEcon.netWeeklyGain}) << base (${baseEcon.netWeeklyGain})`
  );
});

test('computeAiManpowerCap discounts dense sub-districts and caps bloated reserves', () => {
  const provinces: Territory[] = Array.from({ length: 120 }, (_, i) =>
    mkFaz3Territory(`dense_${i}`, {
      ownerId: 'CHN',
      coreOwnerId: 'CHN',
      population: 380000,
      isDenseSubDistrict: i % 2 === 0,
      assimilation: 100,
    })
  );

  const cap = computeAiManpowerCap(provinces, 1.0);
  assert.ok(
    cap <= 680000,
    `Expected AI manpower cap <= 680000 even with 120 high-pop provinces, got ${cap}`
  );
  assert.ok(cap > 100000, 'Large empire should still retain strong reserve cap');
});

test('evaluateSimultaneousAiTurnBatch evaluates all living AI nations in one cycle', () => {
  const playerId = 'PLR';
  const nations: Record<string, Nation> = {
    [playerId]: mkFaz3Nation(playerId, { treasury: 4000, researchPoints: 500 }),
    A1: mkFaz3Nation('A1', { treasury: 4500, researchPoints: 350, capitalTerritoryId: 'A1_1' }),
    A2: mkFaz3Nation('A2', { treasury: 4500, researchPoints: 350, capitalTerritoryId: 'A2_1' }),
    A3: mkFaz3Nation('A3', { treasury: 4500, researchPoints: 350, capitalTerritoryId: 'A3_1' }),
    A4: mkFaz3Nation('A4', { treasury: 4500, researchPoints: 350, capitalTerritoryId: 'A4_1' }),
  };

  const territories: Record<string, Territory> = {
    P_1: mkFaz3Territory('P_1', {
      ownerId: playerId,
      coreOwnerId: playerId,
      isCapital: true,
      garrison: 8000,
      neighbors: [],
    }),
    A1_1: mkFaz3Territory('A1_1', {
      ownerId: 'A1',
      coreOwnerId: 'A1',
      isCapital: true,
      garrison: 12000,
      neighbors: ['A1_2'],
    }),
    A1_2: mkFaz3Territory('A1_2', {
      ownerId: 'A1',
      coreOwnerId: 'A1',
      garrison: 1500,
      neighbors: ['A1_1', 'A2_2'],
    }),
    A2_1: mkFaz3Territory('A2_1', {
      ownerId: 'A2',
      coreOwnerId: 'A2',
      isCapital: true,
      garrison: 12000,
      neighbors: ['A2_2'],
    }),
    A2_2: mkFaz3Territory('A2_2', {
      ownerId: 'A2',
      coreOwnerId: 'A2',
      garrison: 1500,
      neighbors: ['A2_1', 'A1_2'],
    }),
    A3_1: mkFaz3Territory('A3_1', {
      ownerId: 'A3',
      coreOwnerId: 'A3',
      isCapital: true,
      garrison: 9000,
      neighbors: ['A3_2'],
    }),
    A3_2: mkFaz3Territory('A3_2', {
      ownerId: 'A3',
      coreOwnerId: 'A3',
      garrison: 2000,
      neighbors: ['A3_1', 'A4_2'],
    }),
    A4_1: mkFaz3Territory('A4_1', {
      ownerId: 'A4',
      coreOwnerId: 'A4',
      isCapital: true,
      garrison: 9000,
      neighbors: ['A4_2'],
    }),
    A4_2: mkFaz3Territory('A4_2', {
      ownerId: 'A4',
      coreOwnerId: 'A4',
      garrison: 2000,
      neighbors: ['A4_1', 'A3_2'],
    }),
  };

  const relations: Record<string, DiplomaticRelation> = {};
  const batch = evaluateSimultaneousAiTurnBatch({
    nextTick: 18,
    gameMode: 'EMPIRES_1440',
    playerNationId: playerId,
    nations,
    territories,
    relations,
    wars: [],
    movements: [],
    aiAggressiveness: 'NORMAL',
    worldSeed: 42,
  });

  assert.equal(
    batch.evaluatedActorCount,
    4,
    'All 4 living AI nations should evaluate simultaneously in a single batch'
  );

  const mutatedNations = batch.updatedNations
    ? ['A1', 'A2', 'A3', 'A4'].filter(
        (id) => batch.updatedNations![id] !== nations[id]
      ).length
    : 0;
  assert.ok(
    mutatedNations >= 3,
    `Expected >= 3 nations to progress simultaneously in one batch, got ${mutatedNations}`
  );
});
