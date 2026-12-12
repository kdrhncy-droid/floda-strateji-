import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MODERN_MOD_PREFS,
  evaluateEmpireMilestones,
  getModernAccentPreset,
  MODERN_BUDGET_PRESETS,
  searchCommandEntities,
} from './modernModFeatures';
import type { Nation, Territory } from '../types/game';
import type { NationEconomyBreakdown } from '../engine/simulationEngine';

const makeMockNation = (overrides: Partial<Nation> = {}): Nation =>
  ({
    id: 'ottomans',
    name: 'Osmanlı İmparatorluğu',
    color: '#c0392b',
    capitalTerritoryId: 'istanbul',
    treasury: 1450,
    manpower: 45000,
    legacyPoints: 20,
    unlockedTechs: ['t1', 't2'],
    taxRate: 28,
    inflation: 1.2,
    isEliminated: false,
    ...overrides,
  }) as unknown as Nation;

const makeMockEconomy = (overrides: Partial<NationEconomyBreakdown> = {}): NationEconomyBreakdown =>
  ({
    territoryCount: 15,
    netDailyGold: 540,
    totalGarrison: 65000,
    nationalSupply: {
      activeTroops: 65000,
      totalCapacity: 120000,
      status: 'HEALTHY',
      upkeepSurchargePct: 0,
    },
    ...overrides,
  }) as unknown as NationEconomyBreakdown;

test('evaluateEmpireMilestones computes live progress, claimable state, and excludes already claimed rewards', () => {
  const nation = makeMockNation({ treasury: 1450, unlockedTechs: ['a', 'b', 'c', 'd', 'e', 'f'] });
  const economy = makeMockEconomy({ territoryCount: 15, netDailyGold: 540 });
  const milestones = evaluateEmpireMilestones({
    playerNation: nation,
    playerEconomy: economy,
    playerWorldRank: 1,
    startingProvinceCount: 10,
    wars: [],
    claimedIds: new Set(['ms_treasury_first']),
  });

  const treasuryMs = milestones.find((m) => m.id === 'ms_treasury_first');
  assert.ok(treasuryMs);
  assert.equal(treasuryMs.isCompleted, true);
  assert.equal(treasuryMs.isClaimed, true);
  assert.equal(treasuryMs.canClaim, false);

  const conquestMs = milestones.find((m) => m.id === 'ms_first_conquest');
  assert.ok(conquestMs);
  assert.equal(conquestMs.isCompleted, true);
  assert.equal(conquestMs.canClaim, true);
  assert.equal(conquestMs.progressPct, 100);

  const hegemonMs = milestones.find((m) => m.id === 'ms_world_hegemon');
  assert.ok(hegemonMs);
  assert.equal(hegemonMs.canClaim, true);
  assert.equal(hegemonMs.reward.gold, 8000);
});

test('searchCommandEntities performs Turkish-aware fuzzy search across provinces and nations', () => {
  const nations: Record<string, Nation> = {
    ottomans: makeMockNation(),
    france: makeMockNation({ id: 'france', name: 'Fransa Krallığı', capitalTerritoryId: 'paris' }),
  };
  const territories: Record<string, Territory> = {
    istanbul: {
      id: 'istanbul',
      name: 'İstanbul',
      ownerId: 'ottomans',
      isCapital: true,
      population: 320000,
      economy: 400,
      centroid: [28.9, 41.0],
    } as unknown as Territory,
    paris: {
      id: 'paris',
      name: 'Paris',
      ownerId: 'france',
      isCapital: true,
      population: 280000,
      economy: 350,
      centroid: [2.3, 48.8],
    } as unknown as Territory,
  };

  const istMatches = searchCommandEntities({
    query: 'istan',
    territories,
    nations,
    playerNationId: 'ottomans',
  });
  assert.equal(istMatches[0]?.id, 'istanbul');
  assert.equal(istMatches[0]?.kind, 'PROVINCE');

  const osmanMatches = searchCommandEntities({
    query: 'osmanli',
    territories,
    nations,
    playerNationId: 'ottomans',
  });
  assert.equal(osmanMatches[0]?.id, 'ottomans');
  assert.equal(osmanMatches[0]?.kind, 'NATION');
});

test('Modern Mod accent presets and budget presets have valid defaults', () => {
  const preset = getModernAccentPreset(DEFAULT_MODERN_MOD_PREFS.accentId);
  assert.equal(preset.id, 'champagne');
  assert.equal(MODERN_BUDGET_PRESETS.length, 3);
  assert.equal(DEFAULT_MODERN_MOD_PREFS.streamlinedMilitary, true);
});
