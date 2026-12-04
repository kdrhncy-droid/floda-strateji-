import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNationLegacyBreakdown } from './civilizationLegacyEngine';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

test('building legacy keeps the first 15 per month and reduces only the excess', () => {
  const nation = mkFaz3Nation('A', { stability: 70 });
  const province = mkFaz3Territory('A', { ownerId: 'A' });
  const make = (levels: number) => computeNationLegacyBreakdown(nation, [{ ...province, buildings: { ...province.buildings, nationalMuseum: levels, monument: 0, capitalPalace: 0, university: 0, observatory: 0 } }]);
  const small = make(5);
  assert.equal(small.rawBuildingMonthly, 9.75);
  assert.equal(small.buildingsMonthly, 9.75);
  const large = make(60);
  assert.equal(large.rawBuildingMonthly, 117);
  assert.equal(large.buildingsMonthly, 40.5);
  assert.ok(large.totalMonthlyLegacy > small.totalMonthlyLegacy);
  assert.ok(large.totalMonthlyLegacy < 50);
});
