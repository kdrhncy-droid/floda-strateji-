import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEconomyTechnologyModifiers,
  softCapEconomyTechnologyBonus,
} from './techEconomyModifiers';

test('economy technology soft cap is monotonic, bounded, and has diminishing marginal returns', () => {
  const low = softCapEconomyTechnologyBonus(0.2);
  const medium = softCapEconomyTechnologyBonus(1.5);
  const high = softCapEconomyTechnologyBonus(4);
  const veryHigh = softCapEconomyTechnologyBonus(1000);

  assert.equal(softCapEconomyTechnologyBonus(0), 0);
  assert.ok(low > 0 && medium > low && high > medium && veryHigh > high);
  assert.ok(veryHigh < 0.45);
  assert.ok(veryHigh > 0.449);
  assert.ok(medium < 1.5, 'the soft cap must reduce, never inflate, an additive bonus');
  assert.ok(high - medium < medium - low, 'marginal returns must decline as the raw bonus grows');
});

test('player and AI receive the same unique tax and production technology modifiers', () => {
  const allEconomicTechs = [
    'eco_1', 'eco_2', 'eco_2b', 'eco_3b', 'eco_4', 'eco_5b', 'eco_6', 'eco_7',
    'eco_8', 'eco_9', 'eco_10', 'eco_11', 'eco_12', 'sci_2', 'sci_4', 'sci_4b',
    'sci_5', 'sci_6b', 'sci_9', 'sci_10', 'sci_12b',
  ];
  const modifiers = calculateEconomyTechnologyModifiers(allEconomicTechs);
  const duplicatedModifiers = calculateEconomyTechnologyModifiers([
    ...allEconomicTechs,
    ...allEconomicTechs,
  ]);

  assert.ok(Math.abs(modifiers.rawTaxBonus - 2.14) < 1e-9);
  assert.ok(Math.abs(modifiers.rawProductionBonus - 4.0) < 1e-9);
  assert.deepEqual(duplicatedModifiers, modifiers);
  assert.ok(modifiers.taxMultiplier > 1.35 && modifiers.taxMultiplier < 1.45);
  assert.ok(modifiers.productionMultiplier > 1.39 && modifiers.productionMultiplier < 1.45);
  assert.equal(calculateEconomyTechnologyModifiers([]).taxMultiplier, 1);
  assert.equal(calculateEconomyTechnologyModifiers([]).productionMultiplier, 1);
});
