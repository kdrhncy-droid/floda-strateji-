import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBlockadesWithIndex, buildCoastalIndex } from './navalBlockadeIndex';
import { computeNavalFleetBlockadedTerritoryIds } from './navalFleetEngine';
import { getNavalFleetBlockadedTerritoryIds, clearNavalBlockadeMemo } from './navalBlockadeMemo';
import type { ActiveWar, NavalFleet, Territory } from '../types/game';

/** 12×12 kıyı/İç vilayet ızgarası üretir (deterministik). */
function buildGrid() {
  const territories: Record<string, Territory> = {};
  for (let x = 0; x < 12; x++) {
    for (let y = 0; y < 12; y++) {
      const id = `T${x}_${y}`;
      territories[id] = {
        id,
        name: id,
        ownerId: `N${(x + y) % 5}`,
        centroid: [10 + x * 2, 30 + y * 2],
        isCoastal: (x + y) % 3 === 0,
        neighbors: [],
      } as unknown as Territory;
    }
  }
  return territories;
}

function makeFleet(id: string, ownerId: string, lon: number, lat: number): NavalFleet {
  return {
    id,
    ownerId,
    coords: [lon, lat],
    ships: { ship_e0_line: 6 },
    stationedTerritoryId: null,
  } as unknown as NavalFleet;
}

function makeWar(id: string, a: string, b: string): ActiveWar {
  return {
    id,
    name: id,
    attackerId: a,
    defenderId: b,
    attackers: [a],
    defenders: [b],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  } as unknown as ActiveWar;
}

test('uzamsal indeksli abluka, referans uygulamayla birebir aynı sonucu verir', () => {
  clearNavalBlockadeMemo();
  const territories = buildGrid();
  const wars = [makeWar('w1', 'N0', 'N1'), makeWar('w2', 'N2', 'N3')];
  const fleets = [
    makeFleet('f1', 'N0', 15, 35),
    makeFleet('f2', 'N2', 25, 45),
    makeFleet('f3', 'N4', 30, 40), // savaşta değil → abluka üretmemeli
  ];

  const reference = [...computeNavalFleetBlockadedTerritoryIds(territories, wars, fleets)].sort();
  const indexed = [...computeBlockadesWithIndex(territories, wars, fleets)].sort();

  assert.deepEqual(indexed, reference, 'indeksli sonuç referansla aynı olmalı');
});

test('savaşta olmayan filo tek başına abluka üretmez', () => {
  const territories = buildGrid();
  const wars = [makeWar('w1', 'N0', 'N1')];
  const neutralFleet = [makeFleet('f', 'N4', 15, 35)];
  assert.equal(computeBlockadesWithIndex(territories, wars, neutralFleet).size, 0);
  assert.equal(computeBlockadesWithIndex(territories, [], neutralFleet).size, 0);
});

test('kıyı indeksi yalnızca kıyı vilayetlerini toplar', () => {
  const territories = buildGrid();
  const index = buildCoastalIndex(territories);
  const expected = Object.values(territories).filter((t) => t.isCoastal).length;
  assert.equal(index.coastalCount, expected);
});

test('memo aynı girdi referanslarında sonucu yeniden hesaplamaz', () => {
  clearNavalBlockadeMemo();
  const territories = buildGrid();
  const wars = [makeWar('w1', 'N0', 'N1')];
  const fleets = [makeFleet('f1', 'N0', 15, 35)];

  const first = getNavalFleetBlockadedTerritoryIds(territories, wars, fleets);
  const second = getNavalFleetBlockadedTerritoryIds(territories, wars, fleets);
  assert.equal(first, second, 'aynı referanslarda önbellekteki küme dönmeli');

  const third = getNavalFleetBlockadedTerritoryIds({ ...territories }, wars, fleets);
  assert.notEqual(third, first, 'yeni territories referansı yeni hesap tetiklemeli');
  assert.deepEqual([...third].sort(), [...first].sort(), 'sonuç aynı kalmalı');
});

test('filo yoksa veya savaş yoksa boş küme döner', () => {
  clearNavalBlockadeMemo();
  const territories = buildGrid();
  assert.equal(getNavalFleetBlockadedTerritoryIds(territories, [], []).size, 0);
  assert.equal(
    getNavalFleetBlockadedTerritoryIds(territories, [makeWar('w', 'N0', 'N1')], []).size,
    0
  );
});
