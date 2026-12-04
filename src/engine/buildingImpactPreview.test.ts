import test from 'node:test';
import assert from 'node:assert/strict';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';
import { previewLocalBuildingImpact } from './buildingImpactPreview';

test('local building preview matches development calculator without changing the province', () => {
  const nation = mkFaz3Nation('P', { unlockedTechs: ['eco_1', 'sci_1'] });
  const t = mkFaz3Territory('P1', { ownerId: 'P', baseGdp: 150, unrest: 12 });
  const original = structuredClone(t);
  for (const type of ['factory', 'school', 'tradeHub', 'barracks'] as const) {
    const preview = previewLocalBuildingImpact(t, nation, type);
    const built = { ...t, buildings: { ...t.buildings, [type]: (t.buildings[type] || 0) + 1 } };
    assert.deepEqual(preview.before, calculateProvinceDevelopment(t, nation));
    assert.deepEqual(preview.after, calculateProvinceDevelopment(built, nation));
  }
  const specialty = previewLocalBuildingImpact(t, nation, 'factory', 18);
  assert.deepEqual(specialty.after, calculateProvinceDevelopment({ ...t, baseGdp: 168, buildings: { ...t.buildings, factory: (t.buildings.factory || 0) + 1 } }, nation));
  assert.deepEqual(t, original);
});


test('every building has a useful detail description distinct from the compact purpose', async () => {
  const { BUILDINGS } = await import('../data/world2026Data');
  const { BUILDING_DETAILS, BUILDING_PURPOSE } = await import('./buildingImpactPreview');
  for (const building of BUILDINGS) {
    assert.ok(BUILDING_DETAILS[building.id].length > BUILDING_PURPOSE[building.id].length, building.id);
    assert.ok(!BUILDING_DETAILS[building.id].includes(building.effectSummary), building.id);
  }
});
