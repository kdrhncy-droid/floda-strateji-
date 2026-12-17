import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_TREE_1934 } from '../../data/techAndArmyTiers';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import { calculateProvinceDevelopment } from './provinceDevelopmentCalc';

test('province economy diminishing returns never inflate a multiplier above its raw value', () => {
  const nation = mkFaz3Nation('A');
  const province = mkFaz3Territory('P', {
    ownerId: 'A',
    coreOwnerId: 'A',
    buildings: {
      factory: 7,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
  });
  const development = calculateProvinceDevelopment(province, nation);

  // Raw building multiplier is 1 + 7 × 0.12 × 0.9 = 1.756 after the income
  // constraint (inşaat geliri %10 kısıldı); it stays under the 1.8 threshold,
  // so it rounds to 1.76 without tempering.
  assert.equal(development.buildingInvestmentMult, 1.76);
  assert.ok(development.totalInvestmentMult <= development.buildingInvestmentMult * development.techInvestmentMult);
});

test('full eco/science technology investment is bounded and still exceeds the starting multiplier', () => {
  const province = mkFaz3Territory('P', {
    ownerId: 'A',
    coreOwnerId: 'A',
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
  });
  const baseNation = mkFaz3Nation('A');
  const allEconomicTechs = TECH_TREE_1934
    .filter((tech) => tech.id.startsWith('eco_') || tech.id.startsWith('sci_'))
    .map((tech) => tech.id);
  const fullyResearchedNation = mkFaz3Nation('A', { unlockedTechs: allEconomicTechs });

  const base = calculateProvinceDevelopment(province, baseNation);
  const full = calculateProvinceDevelopment(province, fullyResearchedNation);

  assert.equal(allEconomicTechs.length, 48);
  assert.ok(full.techInvestmentMult > base.techInvestmentMult);
  assert.ok(full.techInvestmentMult <= 2.8, `investment tech multiplier must cap at 2.8 (got ${full.techInvestmentMult})`);
  assert.ok(full.totalInvestmentMult <= 2.8);
  assert.ok(full.effectiveDailyGdp > base.effectiveDailyGdp);
});
