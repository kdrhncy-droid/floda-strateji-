import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  computeInvestInProvinceManpowerCost,
  getNationLegacyPoints,
} from './civilizationLegacyEngine';
import {
  computeInvestInProvincePopGrowthCost,
  computeInvestInProvinceTaxEfficiencyCost,
} from './provinceInvestmentCosts';
import {
  investInProvinceManpowerMultiDomain,
  investInProvincePopGrowthDomain,
  investInProvincePopGrowthMultiDomain,
  investInProvinceTaxEfficiencyDomain,
  investInProvinceTaxEfficiencyMultiDomain,
} from './actions/provinceInvestmentActions';
import { investInProvinceManpowerDomain } from './actions/legacyAndInvestmentActions';
import { calculateNationEconomy, computeNationManpowerCap } from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { hydrateSavedPayload } from '../services/saveManager';

test('Province Manpower, Population Growth & Tax Efficiency investments deduct Gold + Legacy, enforce limits, and apply real effects', () => {
  const world = initializeWorld2026('WW2_1934');
  const pid = '792';
  const capId = world.nations[pid].capitalTerritoryId || '792';

  const baseNation = {
    ...world.nations[pid],
    treasury: 25_000,
    legacyPoints: 150,
  };
  const nations = { ...world.nations, [pid]: baseNation };

  // 1. Manpower investment rejects insufficient legacy and deducts Gold + Legacy when valid
  const mpCost = computeInvestInProvinceManpowerCost(world.territories[capId], baseNation);
  assert.ok(mpCost.legacyCost > 0, 'Manpower investment must require Legacy points');

  const mpBlocked = investInProvinceManpowerDomain({
    territoryId: capId,
    territories: world.territories,
    nations: { ...nations, [pid]: { ...baseNation, legacyPoints: 0 } },
    playerNationId: pid,
  });
  assert.equal(mpBlocked.nations, undefined);
  assert.match(mpBlocked.toastMessage || '', /Miras/i);

  const mpBeforeEcon = calculateNationEconomy(
    baseNation,
    world.territories,
    nations,
    world.relations,
    [],
    [],
    'WW2_1934'
  );
  const mpBeforeCap = computeNationManpowerCap(baseNation, world.territories);
  const mpRes = investInProvinceManpowerMultiDomain({
    territoryId: capId,
    times: 2,
    territories: world.territories,
    nations,
    playerNationId: pid,
  });
  assert.ok(mpRes.nations && mpRes.territories);
  assert.equal(mpRes.territories[capId].manpowerInvested, (world.territories[capId].manpowerInvested || 0) + 2);
  assert.ok(mpRes.nations[pid].treasury < baseNation.treasury);
  assert.ok(getNationLegacyPoints(mpRes.nations[pid]) < getNationLegacyPoints(baseNation));
  const mpAfterEcon = calculateNationEconomy(
    mpRes.nations[pid],
    mpRes.territories,
    mpRes.nations,
    world.relations,
    [],
    [],
    'WW2_1934'
  );
  const mpAfterCap = computeNationManpowerCap(mpRes.nations[pid], mpRes.territories);
  assert.ok(mpAfterEcon.dailyManpower > mpBeforeEcon.dailyManpower);
  assert.ok(mpAfterCap > mpBeforeCap);

  // 2. Population growth investment deducts Gold + Legacy and raises daily population growth
  const popCost = computeInvestInProvincePopGrowthCost(world.territories[capId], baseNation);
  assert.ok(popCost.goldCost > 0 && popCost.legacyCost > 0);
  const popBlocked = investInProvincePopGrowthDomain({
    territoryId: capId,
    territories: world.territories,
    nations: { ...nations, [pid]: { ...baseNation, legacyPoints: 0 } },
    playerNationId: pid,
  });
  assert.equal(popBlocked.nations, undefined);

  const popRes = investInProvincePopGrowthMultiDomain({
    territoryId: capId,
    times: 3,
    territories: world.territories,
    nations,
    playerNationId: pid,
  });
  assert.ok(popRes.nations && popRes.territories);
  assert.equal(popRes.territories[capId].populationGrowthInvested, 3);

  const tickBase = computeGameTick({
    tick: 10,
    hour: 8,
    hoursStep: 24,
    speed: 1,
    gameMode: 'WW2_1934',
    playerNationId: pid,
    nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, aiAggressiveness: 'PASSIVE' },
  });
  const tickBoosted = computeGameTick({
    tick: 10,
    hour: 8,
    hoursStep: 24,
    speed: 1,
    gameMode: 'WW2_1934',
    playerNationId: pid,
    nations: popRes.nations,
    territories: popRes.territories,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, aiAggressiveness: 'PASSIVE' },
  });
  assert.ok(
    tickBoosted.territories[capId].population > tickBase.territories[capId].population,
    'Population growth investment must raise daily population growth'
  );

  // 3. Tax efficiency investment deducts Gold + Legacy and raises tax income
  const taxCost = computeInvestInProvinceTaxEfficiencyCost(world.territories[capId], baseNation);
  assert.ok(taxCost.goldCost > 0 && taxCost.legacyCost > 0);
  const taxBlocked = investInProvinceTaxEfficiencyDomain({
    territoryId: capId,
    territories: world.territories,
    nations: { ...nations, [pid]: { ...baseNation, legacyPoints: 0 } },
    playerNationId: pid,
  });
  assert.equal(taxBlocked.nations, undefined);

  const taxBefore = calculateNationEconomy(
    baseNation,
    world.territories,
    nations,
    world.relations,
    [],
    [],
    'WW2_1934'
  );
  // 6 adım: 80 eyaletli imparatorlukta empireScale tabana (0,13) oturduğundan vergi
  // verimliliği adımları küçük kalıyor; 3 adım tam sayı yuvarlamasında görünmez kalıyordu.
  const taxRes = investInProvinceTaxEfficiencyMultiDomain({
    territoryId: capId,
    times: 6,
    territories: world.territories,
    nations,
    playerNationId: pid,
  });
  assert.ok(taxRes.nations && taxRes.territories);
  assert.equal(taxRes.territories[capId].taxEfficiencyInvested, 6);
  const taxAfter = calculateNationEconomy(
    taxRes.nations[pid],
    taxRes.territories,
    taxRes.nations,
    world.relations,
    [],
    [],
    'WW2_1934'
  );
  assert.ok(
    taxAfter.taxIncome > taxBefore.taxIncome,
    `Tax efficiency investment must raise taxIncome (${taxBefore.taxIncome} -> ${taxAfter.taxIncome})`
  );

  // 4. Save hydration preserves & clamps populationGrowthInvested and taxEfficiencyInvested
  const hydrated = hydrateSavedPayload(
    {
      gameMode: 'WW2_1934',
      playerNationId: pid,
      tick: 25,
      nations,
      territories: {
        ...taxRes.territories,
        [capId]: {
          ...taxRes.territories[capId],
          populationGrowthInvested: 99,
          taxEfficiencyInvested: 4,
        },
      },
      relations: world.relations,
      wars: [],
      movements: [],
      battles: [],
      newsEvents: [],
    },
    world.nations,
    world.territories
  );
  assert.ok(hydrated);
  assert.equal(hydrated.territories[capId].taxEfficiencyInvested, 4);
  assert.ok(
    (hydrated.territories[capId].populationGrowthInvested ?? 0) <= popCost.maxLevel,
    'Saved populationGrowthInvested must clamp to province max level'
  );
});
