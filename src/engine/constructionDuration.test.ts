import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../data/world2026Data';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { batchUpgradeBuildingDomain, upgradeBuildingDomain } from './actions/provinceDevelopmentActions';
import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from './constructionDuration';

test('building duration applies base, level and the real 60-day floor', () => {
  assert.equal(calculateBuildingConstructionDays(undefined, 0, 1), 145);
  assert.equal(calculateBuildingConstructionDays(80, 0, 1), 110);
  assert.equal(calculateBuildingConstructionDays(145, 1, 1), 210);
  assert.equal(calculateBuildingConstructionDays(145, 0, 0.2), 60);
  assert.equal(calculateBuildingConstructionDays(145, 0, 0.45), 65);
});

test('preview formula matches both single and batch queues even below 70 days', () => {
  const nation = mkFaz3Nation('A', {
    treasury: 10000, legacyPoints: 10000, unlockedTechs: ['sci_1', 'adm_3b', 'eco_11b'],
    techAdvantages: { CONSTRUCTION_EFFICIENCY: 5 },
  });
  const province = mkFaz3Territory('A1', { ownerId: 'A', buildings: { school: 0 } as never });
  const params = { playerNationId: 'A', nations: { A: nation }, territories: { A1: province }, building: 'school' as const };
  const building = BUILDINGS.find(item => item.id === 'school')!;
  const preview = calculateBuildingConstructionDays(building.baseBuildDays, 0, getBuildingDurationMultiplier(nation));
  assert.ok(preview >= 60 && preview < 70, `expected discounted time below 70, got ${preview}`);
  const single = upgradeBuildingDomain({ ...params, territoryId: 'A1' });
  const batch = batchUpgradeBuildingDomain(params);
  assert.equal(single.territories?.A1.constructionQueue?.[0].totalDays, preview);
  assert.equal(batch.territories?.A1.constructionQueue?.[0].totalDays, preview);
});
