import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORICAL_EPIDEMICS,
  applyEpidemicMonthlyImpact,
  chooseAiEpidemicPolicy,
  computeEpidemicImpact,
  createActiveEpidemic,
  selectHistoricalEpidemic,
} from './epidemicEngine';
import type { Nation, Territory } from '../types/game';

const nation = (overrides: Partial<Nation> = {}): Nation => ({
  id: 'n1',
  name: 'Test Devleti',
  flagCode: 'TR',
  color: '#fff',
  capitalTerritoryId: 't1',
  ideology: 'AUTHORITARIAN',
  treasury: 1000,
  manpower: 100000,
  stability: 60,
  inflation: 5,
  researchPoints: 0,
  taxRate: 30,
  budget: { military: 25, economy: 25, research: 25, welfare: 25 },
  aggressiveExpansion: 0,
  unlockedTechs: [],
  enactedReforms: [],
  recruitedGeneralIds: [],
  activeGeneralId: null,
  isEliminated: false,
  ...overrides,
});

const territory = (overrides: Partial<Territory> = {}): Territory => ({
  id: 't1',
  name: 'Merkez',
  ownerId: 'n1',
  coreOwnerId: 'n1',
  population: 1000,
  baseGdp: 100,
  resource: 'TAHIL',
  buildings: {
    factory: 1,
    barracks: 1,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
    hospital: 0,
  },
  garrison: 0,
  units: { infantry: 0, armor: 0, airDrone: 0 },
  unrest: 0,
  isOccupied: false,
  centroid: [0, 0],
  neighbors: [],
  ...overrides,
});

test('historical epidemic selection is deterministic for the same seed and tick', () => {
  const a = selectHistoricalEpidemic('WW2_1934', 1800, 1440);
  const b = selectHistoricalEpidemic('WW2_1934', 1800, 1440);
  assert.equal(a.id, b.id);
  assert.ok(HISTORICAL_EPIDEMICS.some((item) => item.id === a.id));
});

test('hospital levels reduce epidemic mortality without producing negative population', () => {
  const epidemic = createActiveEpidemic(HISTORICAL_EPIDEMICS[0], 1800);
  const unprotected = computeEpidemicImpact(territory(), nation(), epidemic);
  const protectedImpact = computeEpidemicImpact(
    territory({ buildings: { ...territory().buildings, hospital: 5 } }),
    nation(),
    epidemic
  );
  assert.ok(protectedImpact.populationLoss < unprotected.populationLoss);
  assert.ok(protectedImpact.populationLoss >= 0);
});

test('quarantine lowers mortality while AI reserves it for affordable unstable nations', () => {
  const base = createActiveEpidemic(HISTORICAL_EPIDEMICS[0], 1800);
  const open = computeEpidemicImpact(territory(), nation(), { ...base, policy: 'OPEN_TRADE' });
  const quarantine = computeEpidemicImpact(territory(), nation(), { ...base, policy: 'QUARANTINE' });
  assert.ok(quarantine.populationLoss < open.populationLoss);
  assert.equal(chooseAiEpidemicPolicy(nation({ treasury: 1000, stability: 60 })), 'QUARANTINE');
  assert.equal(chooseAiEpidemicPolicy(nation({ treasury: 100, stability: 60 })), 'OPEN_TRADE');
});

test('monthly epidemic impact clamps population and manpower and clears expired outbreaks', () => {
  const active = createActiveEpidemic(HISTORICAL_EPIDEMICS[0], 1800);
  const result = applyEpidemicMonthlyImpact({
    nations: { n1: nation({ activeEpidemic: { ...active, policy: 'QUARANTINE' } }) },
    territories: { t1: territory({ population: 1 }) },
    tick: 1830,
    dateStr: '1939-02-01',
  });
  assert.ok(result.territories.t1.population >= 1);
  assert.ok(result.nations.n1.manpower >= 0);

  const expired = applyEpidemicMonthlyImpact({
    nations: { n1: nation({ activeEpidemic: active }) },
    territories: { t1: territory() },
    tick: active.endsTick,
    dateStr: '1939-10-01',
  });
  assert.equal(expired.nations.n1.activeEpidemic, null);
});
