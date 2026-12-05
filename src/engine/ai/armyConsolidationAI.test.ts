import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_MAX_ARMY_CAP,
  AI_MIN_COMBAT_SIZE,
  assignAutoMergeOrders,
  computeDynamicMaxArmies,
  computeTargetStackSize,
  executeSameProvinceMerges,
  isTooSmallForSoloOrders,
  runArmyConsolidationAI,
} from './armyConsolidationAI';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { Nation, Territory } from '../../types/game';

const noRelations = {};
const noWars: [] = [];

function world(territories: Territory[], nations: Nation[]) {
  return {
    territories: Object.fromEntries(territories.map((t) => [t.id, t])) as Record<string, Territory>,
    nations: Object.fromEntries(nations.map((n) => [n.id, n])) as Record<string, Nation>,
  };
}

test('ideal ordu boyu: küçük devlet 20.0, büyük güç 50.0-80.0', () => {
  assert.equal(computeTargetStackSize(12_000), 20_000);
  assert.equal(computeTargetStackSize(200_000), 20_000);
  const midGreatPower = computeTargetStackSize(500_000);
  assert.ok(midGreatPower >= 50_000 && midGreatPower <= 80_000, `beklenen 50-80k, gelen ${midGreatPower}`);
  assert.equal(computeTargetStackSize(1_500_000), 80_000);
});

test('dinamik ordu limiti: 25 tavanı ve en az 1 ordu', () => {
  assert.equal(computeDynamicMaxArmies(0).maxArmies, 1);
  assert.equal(computeDynamicMaxArmies(40_000).maxArmies, 2);
  // 500.000 asker / 61.250 ideal boy → 9 ordu (formül: ceil)
  assert.equal(computeDynamicMaxArmies(500_000).maxArmies, 9);
  assert.ok(computeDynamicMaxArmies(50_000_000).maxArmies <= AI_MAX_ARMY_CAP);
});

test('2.0 altı birlik tek başına görev alamaz', () => {
  assert.equal(isTooSmallForSoloOrders(1_999), true);
  assert.equal(isTooSmallForSoloOrders(AI_MIN_COMBAT_SIZE), false);
});

test('aynı eyaletteki sade AI yığınları tek orduya birleşir ve alt birlikler korunur', () => {
  const territory = mkFaz3Territory('T1', {
    ownerId: 'AAA',
    garrison: 2_000,
    ownArmies: [
      { id: 'a', troops: 1_500, units: { infantry: 1_200, armor: 300, airDrone: 0 } },
      { id: 'b', troops: 300, units: { infantry: 300, armor: 0, airDrone: 0 } },
      { id: 'c', troops: 200, units: { infantry: 100, armor: 0, airDrone: 100 } },
    ],
  });
  const { territories } = world([territory], [mkFaz3Nation('AAA')]);
  const written: Territory[] = [];

  const result = executeSameProvinceMerges({
    tick: 10,
    territories,
    nations: { AAA: mkFaz3Nation('AAA') },
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  assert.equal(result.mergedStacks, 2);
  assert.equal(written.length, 1);
  const merged = written[0];
  // Tek ve "sade" yığın kaldığında oyun bellek tasarrufu için ownArmies alanını bırakır;
  // askerler garrison + units üzerinde tek ordu olarak durur.
  assert.equal(merged.ownArmies, undefined);
  assert.equal(merged.garrison, 2_000);
  const units = merged.units;
  assert.equal((units.infantry || 0) + (units.armor || 0) + (units.airDrone || 0), 2_000);
  assert.ok((units.armor || 0) >= 300, 'zırhlı birlik sayısı korunmalı');
});

test('insan oyuncunun ve savaş altındaki eyaletlerin ordularına dokunulmaz', () => {
  const humanTerritory = mkFaz3Territory('H1', {
    ownerId: 'HUM',
    garrison: 1_000,
    ownArmies: [
      { id: 'a', troops: 700, units: { infantry: 700, armor: 0, airDrone: 0 } },
      { id: 'b', troops: 300, units: { infantry: 300, armor: 0, airDrone: 0 } },
    ],
  });
  const battleTerritory = mkFaz3Territory('B1', {
    ownerId: 'AAA',
    garrison: 1_000,
    ownArmies: [
      { id: 'a', troops: 700, units: { infantry: 700, armor: 0, airDrone: 0 } },
      { id: 'b', troops: 300, units: { infantry: 300, armor: 0, airDrone: 0 } },
    ],
  });
  // v1.7.9: askeri yardımla gelen (donorNationId) yığınlar korunur — birleştirme
  // onların teknoloji override bonusunu kaybettirir.
  const donatedTerritory = mkFaz3Territory('D1', {
    ownerId: 'AAA',
    garrison: 1_000,
    ownArmies: [
      { id: 'a', troops: 700, units: { infantry: 700, armor: 0, airDrone: 0 } },
      {
        id: 'b',
        troops: 300,
        units: { infantry: 300, armor: 0, airDrone: 0 },
        donorNationId: 'DON',
        techMultiplierOverride: 1.4,
      },
    ],
  });
  const { territories } = world([humanTerritory, battleTerritory, donatedTerritory], [mkFaz3Nation('AAA')]);
  const written: Territory[] = [];

  const result = executeSameProvinceMerges({
    tick: 5,
    territories,
    nations: { AAA: mkFaz3Nation('AAA') },
    humanNationIds: new Set(['HUM']),
    battleTerritoryIds: new Set(['B1']),
    writeTerritory: (t) => written.push(t),
  });

  assert.equal(result.mergedStacks, 0);
  assert.equal(written.length, 0);
});

test('v1.7.9: adlı ve dolum işaretli ricat alayları da ana orduya katılır (birleşmeyi bloke etmez)', () => {
  // Gerçek oyunda savaş sonrası hayatta kalanlar "Ricat Alayı" adıyla ve
  // recoverTargetTroops işaretiyle ayrı yığın olarak kalıyordu. Eski kural bu
  // yığını "dokunulmaz" saydığı için eyaletteki TÜM birleştirmeyi bloke ediyor,
  // ülke 20+ küçük orduyla kalıyordu.
  const territory = mkFaz3Territory('R1', {
    ownerId: 'AAA',
    garrison: 2_400,
    ownArmies: [
      { id: 'a', troops: 1_200, units: { infantry: 1_200, armor: 0, airDrone: 0 } },
      {
        id: 'b',
        troops: 700,
        units: { infantry: 500, armor: 200, airDrone: 0 },
        name: 'Ricat Alayı',
        recoverTargetTroops: 1_000,
      },
      { id: 'c', troops: 500, units: { infantry: 500, armor: 0, airDrone: 0 } },
    ],
  });
  const { territories } = world([territory], [mkFaz3Nation('AAA')]);
  const written: Territory[] = [];

  const result = executeSameProvinceMerges({
    tick: 12,
    territories,
    nations: { AAA: mkFaz3Nation('AAA') },
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  assert.equal(result.mergedStacks, 2, 'üç yığın tek orduya inmeli');
  assert.equal(written.length, 1);
  const merged = written[0];
  assert.equal(merged.garrison, 2_400);
  assert.equal(merged.ownArmies, undefined, 'tek ordu kaldığında ownArmies temizlenir');
  assert.ok((merged.units.armor || 0) >= 200, 'zırhlı birlik korunmalı');
});

test('v1.7.9: adlı ricat alayı ana ordu seçimini ve yönlendirmeyi de bloke etmez', () => {
  const main = mkFaz3Territory('M1', { ownerId: 'AAA', garrison: 30_000, centroid: [30, 39] });
  const retreat = mkFaz3Territory('R2', {
    ownerId: 'AAA',
    garrison: 400,
    centroid: [31, 39],
    neighbors: ['M1'],
    ownArmies: [
      {
        id: 'r',
        troops: 400,
        units: { infantry: 400, armor: 0, airDrone: 0 },
        name: 'Ricat Alayı',
        recoverTargetTroops: 1_000,
      },
    ],
  });
  const { territories, nations } = world([main, retreat], [mkFaz3Nation('AAA')]);
  const written: Territory[] = [];

  const result = assignAutoMergeOrders({
    tick: 40,
    territories,
    nations,
    movements: [],
    relations: noRelations,
    wars: noWars as never,
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  assert.ok(
    result.newMovements.some((m) => m.fromTerritoryId === 'R2' && m.aiMergeIntent),
    'ricat alayı ana orduya MERGING emriyle yürümeli'
  );
});

test('Ana Ordu dışındaki küçük ordular en yakın ana orduya MERGING emriyle yürür', () => {
  const main = mkFaz3Territory('M1', { ownerId: 'AAA', garrison: 50_000, centroid: [30, 39] });
  const small = mkFaz3Territory('S1', {
    ownerId: 'AAA',
    garrison: 300,
    centroid: [31, 39],
    neighbors: ['M1'],
    ownArmies: [{ id: 'x', troops: 300, units: { infantry: 300, armor: 0, airDrone: 0 } }],
  });
  const tiny = mkFaz3Territory('T1', {
    ownerId: 'AAA',
    garrison: 200,
    centroid: [32, 39],
    neighbors: ['S1'],
    ownArmies: [{ id: 'y', troops: 200, units: { infantry: 200, armor: 0, airDrone: 0 } }],
  });
  const { territories, nations } = world([main, small, tiny], [mkFaz3Nation('AAA')]);
  const written: Territory[] = [];

  const result = assignAutoMergeOrders({
    tick: 100,
    territories,
    nations,
    movements: [],
    relations: noRelations,
    wars: noWars as never,
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  assert.equal(result.redirectedStacks, 2);
  assert.equal(result.newMovements.length, 2);
  for (const movement of result.newMovements) {
    assert.equal(movement.aiMergeIntent, true);
    assert.equal(movement.mergeOnArrival, true);
    assert.equal(movement.finalDestinationId, 'M1');
    assert.equal(movement.isAttack, false);
    assert.ok(movement.troops > 0);
  }
  const emptied = written.map((t) => t.id).sort();
  assert.deepEqual(emptied, ['S1', 'T1']);
  for (const territory of written) {
    assert.equal(territory.garrison, 0);
  }
});

test('cephe eyaletinde koruma garnizonu bırakılır, geri kalanı ana orduya yürür', () => {
  const main = mkFaz3Territory('M1', { ownerId: 'AAA', garrison: 50_000, neighbors: ['S1', 'E1'] });
  const front = mkFaz3Territory('S1', {
    ownerId: 'AAA',
    garrison: 900,
    neighbors: ['M1', 'E1'],
    ownArmies: [{ id: 'x', troops: 900, units: { infantry: 900, armor: 0, airDrone: 0 } }],
  });
  const enemy = mkFaz3Territory('E1', { ownerId: 'ENM', garrison: 5_000, neighbors: ['M1', 'S1'] });
  const { territories, nations } = world([main, front, enemy], [mkFaz3Nation('AAA'), mkFaz3Nation('ENM')]);
  const written: Territory[] = [];

  const result = assignAutoMergeOrders({
    tick: 42,
    territories,
    nations,
    movements: [],
    relations: noRelations,
    wars: [
      {
        id: 'w1',
        attackerId: 'ENM',
        defenderId: 'AAA',
        attackers: ['ENM'],
        defenders: ['AAA'],
        startTick: 1,
      } as never,
    ],
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  const moved = result.newMovements.find((m) => m.fromTerritoryId === 'S1');
  assert.ok(moved, 'cephe ordusu ana orduya yürümeli');
  assert.equal(moved!.troops, 500, '900 askerin 400ü koruma olarak kalmalı');
  const stayed = written.find((t) => t.id === 'S1');
  assert.equal(stayed?.garrison, 400);
});

test('eşiği geçen ordular Ana Ordu olur, yalnızca fazlalıklar yönlendirilir', () => {
  const a = mkFaz3Territory('A', { ownerId: 'BBB', garrison: 25_000, neighbors: ['B', 'C'] });
  const b = mkFaz3Territory('B', { ownerId: 'BBB', garrison: 25_000, neighbors: ['A', 'C'] });
  const c = mkFaz3Territory('C', { ownerId: 'BBB', garrison: 500, neighbors: ['B'] });
  const { territories, nations } = world([a, b, c], [mkFaz3Nation('BBB')]);
  const written: Territory[] = [];

  const result = assignAutoMergeOrders({
    tick: 7,
    territories,
    nations,
    movements: [],
    relations: noRelations,
    wars: noWars as never,
    humanNationIds: new Set(),
    writeTerritory: (t) => written.push(t),
  });

  assert.equal(result.redirectedStacks, 1);
  assert.equal(result.newMovements[0].fromTerritoryId, 'C');
  assert.ok(['A', 'B'].includes(result.newMovements[0].finalDestinationId || ''));
});

test('zaten yürüyen ordudan yeni birleşme emri üretilmez', () => {
  const main = mkFaz3Territory('M1', { ownerId: 'AAA', garrison: 50_000, neighbors: ['S1'] });
  const small = mkFaz3Territory('S1', { ownerId: 'AAA', garrison: 400, neighbors: ['M1'] });
  const { territories, nations } = world([main, small], [mkFaz3Nation('AAA')]);

  const result = assignAutoMergeOrders({
    tick: 11,
    territories,
    nations,
    movements: [
      {
        id: 'm1',
        ownerId: 'AAA',
        fromTerritoryId: 'S1',
        toTerritoryId: 'M1',
        troops: 400,
        units: { infantry: 400, armor: 0, airDrone: 0 },
        progress: 10,
        isAttack: false,
      },
    ],
    relations: noRelations,
    wars: noWars as never,
    humanNationIds: new Set(),
    writeTerritory: () => assert.fail('dokunulmamalıydı'),
  });

  assert.equal(result.redirectedStacks, 0);
  assert.equal(result.newMovements.length, 0);
});

test('tek ordu varsa hiçbir emir üretilmez (gereksiz kopya yok)', () => {
  const only = mkFaz3Territory('O1', { ownerId: 'AAA', garrison: 9_000 });
  const { territories, nations } = world([only], [mkFaz3Nation('AAA')]);

  const result = runArmyConsolidationAI({
    tick: 3,
    nations,
    territories,
    movements: [],
    relations: noRelations,
    wars: noWars as never,
    humanNationIds: new Set(),
  });

  assert.equal(result.changed, false);
  assert.equal(result.updatedTerritories, territories);
  assert.equal(result.newMovements.length, 0);
});
