import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LAND_UNIT_TYPES, LAND_UNIT_BY_ID } from '../data/landUnitCatalog';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { calculateRecruitGoldCost, recruitUnitDomain, RECRUIT_GOLD_PER_1K } from './actions/recruitmentActions';

test('unit recruitment uses affordable differentiated base prices', () => {
  for (const unit of ALL_LAND_UNIT_TYPES) {
    const expected = LAND_UNIT_BY_ID[unit].baseGoldPer1k;
    assert.equal(RECRUIT_GOLD_PER_1K[unit], expected);
    assert.equal(calculateRecruitGoldCost(unit, 1000), expected);
  }
  assert.equal(calculateRecruitGoldCost('MIXED', 2000), 170);
  assert.equal(calculateRecruitGoldCost('infantry', 1000), 70);
  assert.equal(calculateRecruitGoldCost('infantry', 100), 10, 'minimum price still applies');
});

test('recruitment charges the displayed current quote once, including exhaustion', () => {
  const nation = mkFaz3Nation('P', { treasury: 5000, manpower: 10000, warExhaustion: 50 });
  const territory = mkFaz3Territory('T', { ownerId: 'P' });
  const quote = calculateRecruitGoldCost('infantry', 1000, nation);
  const result = recruitUnitDomain({ territoryId: 'T', unitType: 'infantry', amount: 1000, baseGoldCost: quote, nations: { P: nation }, territories: { T: territory }, playerNationId: 'P' });
  assert.equal(result.nations?.P.treasury, nation.treasury - quote);
  assert.equal(result.nations?.P.manpower, nation.manpower - 1000);
  assert.equal(result.territories?.T.recruitmentQueue?.[0].troops, 1000);
});


test('modernized military quality raises the same quote for players and AI', () => {
  const basic = mkFaz3Nation('P', { unlockedTechs: ['mil_2'], modernizedArmyTier: 0 });
  const modern = { ...basic, modernizedArmyTier: 2 };
  assert.equal(calculateRecruitGoldCost('infantry', 1000, basic), 70);
  assert.equal(calculateRecruitGoldCost('infantry', 1000, modern), 91);
  assert.equal(calculateRecruitGoldCost('MIXED', 2000, modern), 221);
  assert.equal(calculateRecruitGoldCost('armor', 1000, modern), 130);
  const ai = { ...modern, id: 'AI' };
  assert.equal(calculateRecruitGoldCost('infantry', 1000, ai), 91);
});
