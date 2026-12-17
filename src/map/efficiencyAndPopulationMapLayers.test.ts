import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nation, Territory } from '../types/game';
import {
  computeProvinceEconomicEfficiency,
  computeProvincePopulationDensity,
  ECONOMIC_EFFICIENCY_LEGEND_TIERS,
  formatCompactTurkishPopulation,
  getDataOverlayMapMetric,
  isDataOverlayMapMode,
  POPULATION_DENSITY_LEGEND_TIERS,
} from './efficiencyAndPopulationMapLayers';

function makeTerritory(overrides: Partial<Territory> = {}): Territory {
  return {
    id: 'TR-34',
    name: 'İstanbul',
    ownerId: 'TR',
    coreOwnerId: 'TR',
    terrain: 'OVA',
    resource: 'TAHIL',
    population: 1200,
    baseGdp: 65,
    garrison: 5000,
    unrest: 0,
    assimilation: 100,
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
    neighbors: [],
    center: [29, 41],
    ...overrides,
  } as Territory;
}

function makeNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: 'TR',
    name: 'Türkiye',
    color: '#DC2626',
    stability: 70,
    warExhaustion: 0,
    unlockedTechs: [],
    ...overrides,
  } as Nation;
}

test('economic efficiency increases monotonically with tax investment, fiscal buildings, and stability, and drops on unrest/non-core/occupation', () => {
  const nation = makeNation({ stability: 75 });
  const base = makeTerritory({ baseGdp: 45, population: 800, unrest: 0 });
  const baseScore = computeProvinceEconomicEfficiency(base, nation);

  const withTaxAndMint = computeProvinceEconomicEfficiency(
    makeTerritory({
      baseGdp: 45,
      population: 800,
      taxEfficiencyInvested: 4,
      economyInvested: 3,
      buildings: {
        factory: 2,
        barracks: 0,
        fortress: 0,
        university: 0,
        tradeHub: 0,
        supplyDepot: 0,
        mint: 2,
        centralBankBranch: 1,
      },
    }),
    nation
  );
  assert.ok(
    withTaxAndMint.efficiencyPct > baseScore.efficiencyPct + 35,
    `Expected strong efficiency uplift, got ${baseScore.efficiencyPct} -> ${withTaxAndMint.efficiencyPct}`
  );
  assert.ok(withTaxAndMint.tierIndex >= baseScore.tierIndex);

  const highUnrestNonCore = computeProvinceEconomicEfficiency(
    makeTerritory({
      baseGdp: 45,
      population: 800,
      coreOwnerId: 'OTHER',
      assimilation: 15,
      unrest: 65,
    }),
    nation
  );
  assert.ok(
    highUnrestNonCore.efficiencyPct < 75,
    `Expected non-core high-unrest province to fall into low efficiency (<75%), got ${highUnrestNonCore.efficiencyPct}`
  );
  assert.equal(highUnrestNonCore.tierIndex, 0);

  const occupied = computeProvinceEconomicEfficiency(
    makeTerritory({ baseGdp: 45, population: 800, isOccupied: true }),
    nation
  );
  assert.ok(occupied.efficiencyPct < baseScore.efficiencyPct * 0.65);
});

test('population density maps real world population bands across all 5 distinct tiers and elevates dense urban sub-districts', () => {
  const sparse = computeProvincePopulationDensity(makeTerritory({ population: 120, terrain: 'COL' }));
  const low = computeProvincePopulationDensity(makeTerritory({ population: 400 }));
  const medium = computeProvincePopulationDensity(makeTerritory({ population: 1100 }));
  const high = computeProvincePopulationDensity(makeTerritory({ population: 3500 }));
  const metro = computeProvincePopulationDensity(makeTerritory({ population: 14000, terrain: 'METROPOL' }));

  assert.equal(sparse.tierIndex, 0);
  assert.equal(low.tierIndex, 1);
  assert.equal(medium.tierIndex, 2);
  assert.equal(high.tierIndex, 3);
  assert.equal(metro.tierIndex, 4);

  const uniqueColors = new Set([
    sparse.fillColor,
    low.fillColor,
    medium.fillColor,
    high.fillColor,
    metro.fillColor,
  ]);
  assert.equal(uniqueColors.size, 5, 'All 5 population tiers should have distinct choropleth colors');

  const ruralSamePop = computeProvincePopulationDensity(
    makeTerritory({ population: 500, terrain: 'OVA', isDenseSubDistrict: false })
  );
  const denseUrbanSamePop = computeProvincePopulationDensity(
    makeTerritory({ population: 500, terrain: 'METROPOL', isDenseSubDistrict: true })
  );
  assert.ok(denseUrbanSamePop.densityScore > ruralSamePop.densityScore);
});

test('compact Turkish population formatting and data overlay metric helpers work cleanly', () => {
  assert.equal(formatCompactTurkishPopulation(180), '180B');
  assert.equal(formatCompactTurkishPopulation(1450), '1.5M');
  assert.equal(formatCompactTurkishPopulation(15200), '15M');

  assert.equal(isDataOverlayMapMode('ECONOMIC_EFFICIENCY'), true);
  assert.equal(isDataOverlayMapMode('POPULATION_DENSITY'), true);
  assert.equal(isDataOverlayMapMode('POLITICAL'), false);
  assert.equal(isDataOverlayMapMode('ECONOMIC'), false);

  const t = makeTerritory({ population: 2400, baseGdp: 90 });
  const n = makeNation();
  const effMetric = getDataOverlayMapMetric(t, n, 'ECONOMIC_EFFICIENCY');
  const popMetric = getDataOverlayMapMetric(t, n, 'POPULATION_DENSITY');
  assert.ok(effMetric && effMetric.shortTag.startsWith('%'));
  assert.ok(popMetric && popMetric.shortTag === '2.4M');
  assert.equal(getDataOverlayMapMetric(t, n, 'POLITICAL'), null);

  assert.equal(ECONOMIC_EFFICIENCY_LEGEND_TIERS.length, 5);
  assert.equal(POPULATION_DENSITY_LEGEND_TIERS.length, 5);
});
