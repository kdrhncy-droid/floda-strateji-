import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWarStructureSignature } from './baseLayerWarSignature';
import type { ActiveWar } from '../types/game';

function war(overrides: Partial<ActiveWar>): ActiveWar {
  return {
    id: 'w1',
    name: 'Test Savaşı',
    attackerId: '792',
    defenderId: '100',
    attackers: ['792'],
    defenders: ['100'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
    ...overrides,
  } as ActiveWar;
}

test('savaş skoru ve kayıp tick\'leri yapısal imzayı değiştirmez', () => {
  const a = computeWarStructureSignature([war({ attackerWarScore: 5 })], 'POLITICAL', '792');
  const b = computeWarStructureSignature(
    [war({ attackerWarScore: 87, casualtiesAttacker: 12_000, casualtiesDefender: 9_500 })],
    'POLITICAL',
    '792'
  );
  assert.equal(a, b, 'skor/kayıp değişimi taban katman imzasını bozmamalı');
});

test('yeni bir savaş veya değişen taraf imzayı değiştirir', () => {
  const base = computeWarStructureSignature([war({})], 'POLITICAL', '792');
  const extra = computeWarStructureSignature(
    [war({}), war({ id: 'w2', attackerId: '792', defenderId: '250', attackers: ['792'], defenders: ['250'] })],
    'POLITICAL',
    '792'
  );
  assert.notEqual(base, extra, 'yeni savaş imzayı değiştirmeli');

  const otherSide = computeWarStructureSignature(
    [war({ attackers: ['792', '276'] })],
    'POLITICAL',
    '792'
  );
  assert.notEqual(base, otherSide, 'taraf değişimi imzayı değiştirmeli');
});

test('oyuncunun taraf olmadığı savaşlar POLITICAL modda yok sayılır, WARS modunda sayılır', () => {
  const unrelated = war({ id: 'far', attackerId: '276', defenderId: '250', attackers: ['276'], defenders: ['250'] });

  assert.equal(
    computeWarStructureSignature([unrelated], 'POLITICAL', '792'),
    computeWarStructureSignature([], 'POLITICAL', '792'),
    'oyuncuyu ilgilendirmeyen savaş POLITICAL taban katmanını etkilememeli'
  );

  assert.notEqual(
    computeWarStructureSignature([unrelated], 'WARS', '792'),
    computeWarStructureSignature([], 'WARS', '792'),
    'WARS modunda tüm savaşlar görünür rengi etkiler'
  );
});

test('boş savaş listesi sabit bir imza üretir', () => {
  assert.equal(computeWarStructureSignature([], 'POLITICAL', '792'), '0');
  assert.equal(computeWarStructureSignature(undefined, 'WARS', '792'), '0');
});
