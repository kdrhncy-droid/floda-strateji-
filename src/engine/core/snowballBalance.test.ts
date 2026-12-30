import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOverextensionUpkeep,
  computeEmpireEconomyScale,
  MEGA_EMPIRE_SCALE_FLOOR,
} from './economyBalanceConstants';
import {
  clampInflation,
  computeAiInflationRelief,
  computeDailyInflationDrift,
  computeInflationPenalty,
  computeSharedWarEconomyDrag,
  computeSharedWarUpkeepMult,
  computeTreasuryHoardingThreshold,
} from './snowballBalance';
import { computeAiWeeklyEconomyNet } from '../ai/aiEconomyBalance';
import { calculateNationEconomy } from '../simulationEngine';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { ActiveWar, Territory } from '../../types/game';

test('mega-empire scale preserves <=135 prov baseline and smoothly tapers 180..750+ prov blobs', () => {
  assert.equal(computeEmpireEconomyScale(1), 1);
  assert.equal(computeEmpireEconomyScale(2), 1);
  assert.equal(computeEmpireEconomyScale(40), 0.13);
  assert.equal(computeEmpireEconomyScale(135), 0.13);

  const s180 = computeEmpireEconomyScale(180);
  const s300 = computeEmpireEconomyScale(300);
  const s500 = computeEmpireEconomyScale(500);
  const s900 = computeEmpireEconomyScale(900);

  assert.ok(s180 < 0.13 && s180 > s300, `180 provs (${s180}) must be strictly below 0.13 and above 300 provs (${s300})`);
  assert.ok(s300 > s500 && s500 >= MEGA_EMPIRE_SCALE_FLOOR, `300 (${s300}) > 500 (${s500}) >= floor`);
  assert.equal(s900, MEGA_EMPIRE_SCALE_FLOOR, 'extreme world conquest hits mega-empire floor');
});

test('overextension preserves small/settled colonial baseline while penalizing rapid mass-conquest blobs', () => {
  // Exact small/colonial baseline contracts (settled colonies have 0 recentConquestEffectiveCount)
  assert.equal(calculateOverextensionUpkeep(4, 12, 1), 6);
  assert.equal(calculateOverextensionUpkeep(4, 24, 1), 3);
  assert.equal(calculateOverextensionUpkeep(4, 60, 1), 1);
  assert.equal(calculateOverextensionUpkeep(42, 23, 1, 0), 33); // settled colonial empire pays base only

  // Blitzkrieg blob (50 freshly conquered <45% assimilation provinces out of 100 provs) pays progressive surcharge
  const blitz100 = calculateOverextensionUpkeep(50, 100, 1, 50);
  const blitzWithCourthouses = calculateOverextensionUpkeep(50, 100, 0.5, 50);
  assert.ok(blitz100 >= 45, `50/100 freshly conquered blitzkrieg blob must pay substantial overextension (got ${blitz100})`);
  assert.ok(
    blitzWithCourthouses < blitz100 * 0.6,
    `Courthouses/admin discounts must still cut progressive overextension (${blitzWithCourthouses} vs ${blitz100})`
  );
});

test('dynamic inflation drift scales hoarding threshold with empire size and prevents 0.5% lock on huge idle treasuries', () => {
  const smallThresh = computeTreasuryHoardingThreshold(5);
  const midThresh = computeTreasuryHoardingThreshold(40);
  const megaThresh = computeTreasuryHoardingThreshold(180);
  assert.ok(smallThresh < midThresh && midThresh < megaThresh && megaThresh === 85_000);

  // Normal peacetime treasury below threshold with relief reduces inflation
  const normalDrift = computeDailyInflationDrift({
    treasury: 12_000,
    netDailyGold: 80,
    taxRate: 25,
    effectiveProvinces: 40,
    inflationRelief: 0.12,
    hasCentralBankReform: true,
    activeWarCount: 0,
    warExhaustion: 0,
  });
  assert.ok(normalDrift < 0, `Healthy treasury with relief should lower inflation (got ${normalDrift})`);

  // Ultra-rich empire hoarding 250k gold cannot erase inflation to 0 even with heavy relief
  const hoardDrift = computeDailyInflationDrift({
    treasury: 250_000,
    netDailyGold: 450,
    taxRate: 25,
    effectiveProvinces: 80,
    inflationRelief: 0.35,
    hasCentralBankReform: true,
    activeWarCount: 0,
    warExhaustion: 0,
  });
  assert.ok(
    hoardDrift > 0.02,
    `Hoarding 250k idle gold must still produce positive inflationary drift even with max relief (got ${hoardDrift})`
  );
  assert.equal(clampInflation(0.1), 0.5);
  assert.equal(clampInflation(99), 65);
});

test('AI economy deducts weeklyInflationPenalty and matches Player wartime cost parity', () => {
  assert.equal(computeSharedWarEconomyDrag(0, 0), 1);
  assert.equal(computeSharedWarEconomyDrag(0, 1), 1);
  assert.ok(computeSharedWarEconomyDrag(50, 2) < 0.78);
  assert.equal(computeSharedWarUpkeepMult(40, 2, 1.0), 1 + 2 * 0.25 + 0.4 * 0.65);

  const lowInfNation = mkFaz3Nation('AI1', {
    treasury: 2500,
    inflation: 0.5,
    warExhaustion: 40,
    capitalTerritoryId: 'P0',
  });
  const highInfNation = { ...lowInfNation, inflation: 36 };

  const provs: Territory[] = Array.from({ length: 8 }, (_, i) =>
    mkFaz3Territory(`P${i}`, {
      ownerId: 'AI1',
      coreOwnerId: 'AI1',
      isCapital: i === 0,
      baseGdp: 95,
      assimilation: 100,
      garrison: 4000,
      buildings: { factory: 1, barracks: 1, fortress: 0, university: 0, tradeHub: 1, supplyDepot: 0, mint: 1 },
    })
  );

  const advMods = computeTechAdvantageModifiers(lowInfNation);
  const legMods = computeCivilizationLegacyModifiers(lowInfNation);

  const lowInfAi = computeAiWeeklyEconomyNet({
    nation: lowInfNation,
    ownedTerrs: provs,
    totalAiGarrison: 32000,
    weeklyStraitTolls: 0,
    activeWarCount: 2,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
  });
  const highInfAi = computeAiWeeklyEconomyNet({
    nation: highInfNation,
    ownedTerrs: provs,
    totalAiGarrison: 32000,
    weeklyStraitTolls: 0,
    activeWarCount: 2,
    vassalCount: 0,
    courthouseDiscountSum: 0,
    capitalPalaceLevels: 0,
    crimeEconomyMultiplier: 1,
    advMods,
    legMods,
    aiDiffIncomeMult: 1,
  });

  assert.equal(
    highInfAi.weeklyInflationPenalty,
    computeInflationPenalty(highInfAi.grossWeeklyGain, 36),
    'AI weeklyInflationPenalty must match shared formula'
  );
  assert.ok(
    highInfAi.weeklyInflationPenalty > lowInfAi.weeklyInflationPenalty + 100,
    `36% inflation must impose real weekly drag on AI (${highInfAi.weeklyInflationPenalty} vs ${lowInfAi.weeklyInflationPenalty})`
  );
  assert.ok(
    highInfAi.netWeeklyGain < lowInfAi.netWeeklyGain,
    'High inflation must reduce AI weekly net gain'
  );

  // Check Player vs AI wartime military upkeep parity on identical 2-front war
  const terrMap = Object.fromEntries(provs.map((p) => [p.id, p]));
  const wars: ActiveWar[] = [
    { id: 'w1', name: 'War 1', attackerId: 'AI1', defenderId: 'E1', attackers: ['AI1'], defenders: ['E1'], startedTick: 1, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 },
    { id: 'w2', name: 'War 2', attackerId: 'AI1', defenderId: 'E2', attackers: ['AI1'], defenders: ['E2'], startedTick: 1, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0 },
  ];
  const playerWartime = calculateNationEconomy(
    lowInfNation,
    terrMap,
    { AI1: lowInfNation },
    {},
    [],
    wars
  );
  assert.ok(
    Math.abs(playerWartime.militaryUpkeep * 7 - lowInfAi.weeklyMilitaryUpkeep) <= 28,
    `Player (${playerWartime.militaryUpkeep * 7}) and AI (${lowInfAi.weeklyMilitaryUpkeep}) must pay matching 2-front wartime upkeep`
  );

  // Check AI inflation relief parity with Player buildings/techs
  const aiRelief = computeAiInflationRelief(provs, ['eco_3b', 'eco_5b'], 0);
  assert.ok(aiRelief > 0.15, `AI with 8 tradeHubs + 8 mints + 2 eco techs should compute matching relief (got ${aiRelief})`);
});
