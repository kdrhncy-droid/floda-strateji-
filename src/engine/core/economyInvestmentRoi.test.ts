import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../worldBuilder';
import { calculateNationEconomy } from '../simulationEngine';
import { investInProvinceEconomyDomain } from '../actions/legacyAndInvestmentActions';
import {
  CIVILIZATION_LEGACIES,
  computeCivilizationLegacyModifiers,
  computeInvestInProvinceEconomyCost,
} from '../civilizationLegacyEngine';
import { estimateProvinceEconomyInvestmentRoi } from './economyInvestmentRoi';

test('All 20 Civilization Legacies adhere to the 5-tier pricing curve (150-200 / 450-600 / 1200-1500 / 2000 / 2500)', () => {
  assert.equal(CIVILIZATION_LEGACIES.length, 20);
  for (const leg of CIVILIZATION_LEGACIES) {
    assert.equal(leg.tierCosts.length, 5, `${leg.id} must have 5 tiers`);
    assert.ok(
      leg.tierCosts[0] >= 150 && leg.tierCosts[0] <= 200,
      `${leg.id} T1 must be in [150, 200], got ${leg.tierCosts[0]}`
    );
    assert.ok(
      leg.tierCosts[1] >= 450 && leg.tierCosts[1] <= 600,
      `${leg.id} T2 must be in [450, 600], got ${leg.tierCosts[1]}`
    );
    assert.ok(
      leg.tierCosts[2] >= 1200 && leg.tierCosts[2] <= 1500,
      `${leg.id} T3 must be in [1200, 1500], got ${leg.tierCosts[2]}`
    );
    assert.equal(leg.tierCosts[3], 2000, `${leg.id} T4 must equal 2000`);
    assert.equal(leg.tierCosts[4], 2500, `${leg.id} T5 must equal 2500`);
  }
});

test('Anti-snowball economy investment: stacked wealth & saturation raise cost and diminish marginal return', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nation = { ...world.nations['792'], treasury: 25000, legacyPoints: 500 };
  const baseProv = {
    ...world.territories['792'],
    baseGdp: 50,
    economyInvested: 0,
    population: 800,
  };

  const step0 = estimateProvinceEconomyInvestmentRoi(baseProv, nation, 4);
  const step5 = estimateProvinceEconomyInvestmentRoi(
    { ...baseProv, baseGdp: 60, economyInvested: 10 },
    nation,
    4
  );
  const step15 = estimateProvinceEconomyInvestmentRoi(
    { ...baseProv, baseGdp: 80, economyInvested: 30 },
    nation,
    4
  );

  assert.ok(step5.goldCost > step0.goldCost, 'Cost must rise after 5 investments');
  assert.ok(step15.goldCost > step5.goldCost, 'Saturation & wealth surcharge must raise cost further');
  assert.ok(
    step15.estimatedDailyGoldGain < step0.estimatedDailyGoldGain,
    'Diminishing curve pow(invested, 0.85) must lower marginal daily gold gain'
  );
  assert.ok(
    step5.paybackDays > step0.paybackDays &&
      (step15.paybackDays === 0 || step15.paybackDays > step5.paybackDays),
    `Saturation must lengthen the Gold-only payback or make current incremental return unmeasurable (${step0.paybackDays} -> ${step5.paybackDays} -> ${step15.paybackDays})`
  );

  // Large 30-province empire receives lower marginal return per province than a 2-province nation
  const smallEmpireRoi = estimateProvinceEconomyInvestmentRoi(baseProv, nation, 2);
  const hugeEmpireRoi = estimateProvinceEconomyInvestmentRoi(baseProv, nation, 30);
  assert.ok(
    hugeEmpireRoi.empireScaleFactor < smallEmpireRoi.empireScaleFactor &&
      hugeEmpireRoi.estimatedDailyGoldGain < smallEmpireRoi.estimatedDailyGoldGain,
    'Empire scale factor must dampen snowballing in large empires'
  );

  // Even with maxed EFFICIENT_INFRASTRUCTURE & ECONOMIC_BOOM, investEconomyCostMult cannot drop below 0.70
  const maxDiscountNation = {
    ...nation,
    civilizationLegacies: {
      EFFICIENT_INFRASTRUCTURE: 5,
      ECONOMIC_BOOM: 5,
      MERCHANT_COUNCIL: 5,
    },
  };
  const mods = computeCivilizationLegacyModifiers(maxDiscountNation);
  assert.ok(
    mods.investEconomyCostMult >= 0.7,
    `investEconomyCostMult floor must stay >= 0.70, got ${mods.investEconomyCostMult}`
  );
  const floorCost = computeInvestInProvinceEconomyCost(baseProv, maxDiscountNation);
  assert.ok(floorCost.goldCost >= 260, 'Gold cost floor must remain >= 260');
});

test('Standard 2026 baseline fixture stays near the live tick and keeps Legacy out of Gold payback', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations)
    .map((nation) => ({
      nation,
      owned: Object.values(world.territories).filter(
        (territory) => territory.ownerId === nation.id && !territory.isOccupied && !territory.rebelHeld
      ),
    }))
    .sort((a, b) => b.owned.length - a.owned.length)[0];
  assert.ok(nationSeed && nationSeed.owned.length > 2);

  const nation = { ...nationSeed.nation, treasury: 1_000_000, legacyPoints: 500 };
  const territory = nationSeed.owned.find((candidate) => !candidate.isCapital && !candidate.economyInvested) ||
    nationSeed.owned.find((candidate) => !candidate.isCapital) || nationSeed.owned[0];
  const territories = world.territories;
  const nations = { ...world.nations, [nation.id]: nation };
  const roi = estimateProvinceEconomyInvestmentRoi(territory, nation, territories);
  const before = calculateNationEconomy(
    nation, territories, nations, world.relations, [], [], 'STANDARD_2026', [], { isPlayer: true }
  );
  const investment = investInProvinceEconomyDomain({
    territoryId: territory.id,
    territories,
    nations,
    playerNationId: nation.id,
  });
  assert.ok(investment.territories && investment.nations, 'Investment domain should apply in the fixture');
  const after = calculateNationEconomy(
    investment.nations[nation.id], investment.territories, investment.nations,
    world.relations, [], [], 'STANDARD_2026', [], { isPlayer: true }
  );
  const actualDailyGoldDelta = after.netDailyGold - before.netDailyGold;

  assert.ok(roi.estimatedDailyGoldGain > 0);
  assert.ok(
    Math.abs(roi.estimatedDailyGoldGain - actualDailyGoldDelta) <= 1,
    `This controlled baseline fixture should stay within one rounding unit (${roi.estimatedDailyGoldGain} vs ${actualDailyGoldDelta}); this is not a guarantee for other modifiers`
  );
  assert.equal(
    roi.paybackDays,
    Math.max(1, Math.round(roi.goldCost / roi.estimatedDailyGoldGain)),
    'Displayed payback is explicitly a Gold-only estimate, not a Gold + Legacy valuation'
  );
  assert.ok(roi.legacyCost > 0, 'Fixture should have a Legacy cost excluded from Gold payback');
});

test('ROI remains a labeled approximation under high technology and production budget rather than claiming live-tick parity', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations)
    .map((candidateNation) => ({
      nation: candidateNation,
      owned: Object.values(world.territories).filter(
        (territory) =>
          territory.ownerId === candidateNation.id &&
          !territory.isCapital &&
          !territory.isOccupied &&
          !territory.rebelHeld &&
          !(territory.economyInvested || 0)
      ),
    }))
    .sort((a, b) => b.owned.length - a.owned.length)[0];
  assert.ok(nationSeed && nationSeed.owned.length >= 5);

  const nation = {
    ...nationSeed.nation,
    treasury: 1_000_000,
    legacyPoints: 10_000,
    taxRate: 50,
    budget: { ...nationSeed.nation.budget, economy: 100 },
    unlockedTechs: [
      ...new Set([
        ...nationSeed.nation.unlockedTechs,
        'eco_1', 'eco_2', 'eco_3', 'eco_4', 'eco_6', 'eco_7',
        'eco_8', 'eco_9', 'eco_10', 'sci_4',
      ]),
    ],
  };
  const nationId = nation.id;
  let nations = { ...world.nations, [nationId]: nation };
  let territories = world.territories;
  const targets = nationSeed.owned.slice(0, 10);
  const estimatedBatchGain = targets.reduce(
    (sum, territory) =>
      sum + estimateProvinceEconomyInvestmentRoi(territory, nation, world.territories).estimatedDailyGoldGain,
    0
  );
  const before = calculateNationEconomy(
    nation, territories, nations, world.relations, [], [], 'STANDARD_2026', [], { isPlayer: true }
  );

  for (const territory of targets) {
    const investment = investInProvinceEconomyDomain({
      territoryId: territory.id,
      territories,
      nations,
      playerNationId: nationId,
    });
    assert.ok(investment.territories && investment.nations, `Investment should apply in ${territory.id}`);
    territories = investment.territories;
    nations = investment.nations;
  }

  const after = calculateNationEconomy(
    nations[nationId], territories, nations, world.relations, [], [], 'STANDARD_2026', [], { isPlayer: true }
  );
  const actualBatchGain = after.netDailyGold - before.netDailyGold;

  assert.ok(estimatedBatchGain > 0 && Number.isFinite(estimatedBatchGain));
  assert.ok(Number.isFinite(actualBatchGain));
  assert.ok(
    Math.abs(estimatedBatchGain - actualBatchGain) > 1,
    `The documented high-tech/high-budget fixture should demonstrate that a preview is not a live tick (${estimatedBatchGain.toFixed(2)} estimated vs ${actualBatchGain} actual)`
  );
});
