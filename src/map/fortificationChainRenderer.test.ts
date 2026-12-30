import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveWar, Territory } from '../types/game';
import { collectFortifiedChainGraph } from './fortificationChainRenderer';

function makeTerr(id: string, overrides: Partial<Territory> = {}): Territory {
  return {
    id,
    name: id,
    ownerId: 'OTT',
    coreOwnerId: 'OTT',
    isCapital: false,
    terrain: 'OVA',
    fiefLordId: null,
    castleWallHp: 100,
    population: 100000,
    baseGdp: 5,
    resource: 'TAHIL',
    buildings: {
      factory: 0,
      barracks: 0,
      fortress: 1,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
    garrison: 2000,
    units: { infantry: 2000, armor: 0, airDrone: 0 },
    unrest: 0,
    isOccupied: false,
    centroid: [29, 41],
    neighbors: [],
    ...overrides,
  };
}

test('links adjacent same-owner Lv.2+ fortresses into a single permanent wall chain', () => {
  const territories: Record<string, Territory> = {
    A: makeTerr('A', {
      centroid: [26, 42],
      neighbors: ['B'],
      buildings: { factory: 0, barracks: 0, fortress: 2, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
    B: makeTerr('B', {
      centroid: [28, 42],
      neighbors: ['A', 'C'],
      buildings: { factory: 0, barracks: 0, fortress: 3, university: 0, tradeHub: 0, supplyDepot: 0 },
      castleWallHp: 50,
    }),
    C: makeTerr('C', {
      centroid: [30, 42],
      neighbors: ['B'],
      buildings: { factory: 0, barracks: 0, fortress: 1, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
  };

  const graph = collectFortifiedChainGraph({
    territories,
    wars: [],
    playerNationId: 'OTT',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(),
  });

  // Only A-B qualifies as a permanent Lv.2+ chain; C is ordinary peacetime Lv.1
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].isPermanentChain, true);
  assert.equal(graph.edges[0].maxFortLevel, 3);
  assert.equal(graph.edges[0].isBreached, true);
  assert.equal(graph.edges[0].minWallHp, 50);
  // Nodes include A and B (Lv.2+), not clean peacetime C
  assert.deepEqual(
    graph.nodes.map((n) => n.id).sort(),
    ['A', 'B']
  );
});

test('suppresses peacetime Lv.1 walls but draws active wartime frontier chains', () => {
  const territories: Record<string, Territory> = {
    P1: makeTerr('P1', { ownerId: 'OTT', centroid: [26, 42], neighbors: ['P2', 'E1'] }),
    P2: makeTerr('P2', { ownerId: 'OTT', centroid: [27, 41], neighbors: ['P1', 'E1'] }),
    E1: makeTerr('E1', { ownerId: 'HUN', centroid: [26, 43], neighbors: ['P1', 'P2'] }),
  };

  const peacetime = collectFortifiedChainGraph({
    territories,
    wars: [],
    playerNationId: 'OTT',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(),
  });
  assert.equal(peacetime.edges.length, 0);
  assert.equal(peacetime.nodes.length, 0);

  const war: ActiveWar = {
    id: 'w1',
    name: 'Ottoman-Hungarian War',
    attackerId: 'OTT',
    defenderId: 'HUN',
    attackers: ['OTT'],
    defenders: ['HUN'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const wartime = collectFortifiedChainGraph({
    territories,
    wars: [war],
    playerNationId: 'OTT',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(),
  });
  assert.equal(wartime.edges.length, 1);
  assert.equal(wartime.edges[0].isPermanentChain, false);
  assert.equal(wartime.edges[0].ownerId, 'OTT');
  assert.equal(wartime.nodes.length, 2);
});

test('respects fog of war by excluding hidden enemy fort chains', () => {
  const territories: Record<string, Territory> = {
    X: makeTerr('X', {
      ownerId: 'FRA',
      centroid: [2, 48],
      neighbors: ['Y'],
      buildings: { factory: 0, barracks: 0, fortress: 3, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
    Y: makeTerr('Y', {
      ownerId: 'FRA',
      centroid: [4, 48],
      neighbors: ['X'],
      buildings: { factory: 0, barracks: 0, fortress: 3, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
  };

  const hidden = collectFortifiedChainGraph({
    territories,
    wars: [],
    playerNationId: 'OTT',
    fogOfWarEnabled: true,
    visibleTerritoryIds: new Set(['X']),
  });
  assert.equal(hidden.edges.length, 0);
  assert.equal(hidden.nodes.length, 1);
  assert.equal(hidden.nodes[0].id, 'X');
});
