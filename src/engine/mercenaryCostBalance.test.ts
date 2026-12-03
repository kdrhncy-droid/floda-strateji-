import test from 'node:test';
import assert from 'node:assert/strict';
import { MERCENARY_COMPANIES, calculateMercenaryGoldCostForTroops, RECRUIT_GOLD_PER_1K } from './actions/recruitmentActions';

test('mercenaries cost at least 25% more than the same baseline unit composition', () => {
  for (const company of MERCENARY_COMPANIES) {
    const c = company.composition;
    const baseline = (c.infantry * RECRUIT_GOLD_PER_1K.infantry + c.armor * RECRUIT_GOLD_PER_1K.armor + c.airDrone * RECRUIT_GOLD_PER_1K.airDrone) / 1000;
    assert.ok(calculateMercenaryGoldCostForTroops(company, company.troops) >= baseline * 1.25);
    assert.ok(calculateMercenaryGoldCostForTroops(company, 1000, 50) > calculateMercenaryGoldCostForTroops(company, 1000, 0));
  }
});
