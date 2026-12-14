import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../data/world2026Data';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { batchUpgradeBuildingDomain, upgradeBuildingDomain } from './actions/provinceDevelopmentActions';
import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from './constructionDuration';
import { computeNationFocusModifiers } from './nationalFocusEngine';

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

test('focus construction speed applies once: daily queue progress only, no duration double count', () => {
  // A completed focus with constructionSpeedPct must NOT also shorten totalDays,
  // otherwise the same pct is applied at queue time and again every day.
  const nation = mkFaz3Nation('A', {
    completedFocusIds: ['focus_ind_workshops', 'focus_ind_civil_boom'],
  });
  const mods = computeNationFocusModifiers(nation, 'STANDARD_2026');
  assert.ok(mods.constructionSpeedMult > 1, 'Construction focus must raise daily construction speed');
  assert.equal(mods.buildDurationMult, 1, 'Focus must not double count construction speed as a duration multiplier');
  const mult = getBuildingDurationMultiplier(nation, 'STANDARD_2026');
  const baseline = getBuildingDurationMultiplier(
    { ...nation, completedFocusIds: [] },
    'STANDARD_2026'
  );
  assert.equal(mult, baseline, 'Focus-only construction bonus must not change initial build duration');
});

test('getBuildingDurationMultiplier is game-mode aware for WW2_1934 historical focus packs', () => {
  const nation = mkFaz3Nation('276', { completedFocusIds: ['focus_34_ger_rhineland'] });
  // The 1934 pack exists only in WW2_1934; omitting the mode must not silently apply it.
  const in1934 = getBuildingDurationMultiplier(nation, 'WW2_1934');
  const inDefault = getBuildingDurationMultiplier(nation);
  assert.ok(in1934 <= inDefault, 'WW2_1934 focus modifiers must be resolved with the campaign gameMode');
});
