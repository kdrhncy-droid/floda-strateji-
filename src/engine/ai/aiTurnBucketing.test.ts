import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSimultaneousAiTurnBatch,
  stableAiTurnBucket,
} from './simultaneousAiEngine';
import {
  AI_TURN_BUCKET_COUNT,
  AI_TURN_BUCKET_NATION_THRESHOLD,
  countLivingAiNations,
} from '../tick/dailyDiplomacyAndAiTurnsPhase';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import type { Nation, Territory } from '../../types/game';

/**
 * v1.7.10 — AI turunu günlere yayma.
 *
 * 182 ülkelik 2026 dünyasında tüm ülkeleri tek tick'te değerlendirmek ~700 ms'lik
 * kare takılmasına yol açıyordu. Artık ülke sayısı eşiğin üzerindeyken her gün
 * yalnızca bir kova çalışır; her ülke yine tam olarak 3 günde bir tur alır.
 */

function buildWorld(nationCount: number): {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
} {
  const nations: Record<string, Nation> = {};
  const territories: Record<string, Territory> = {};
  for (let i = 0; i < nationCount; i++) {
    const id = `N${String(i).padStart(3, '0')}`;
    nations[id] = mkFaz3Nation(id, { capitalTerritoryId: `${id}_0` });
    territories[`${id}_0`] = mkFaz3Territory(`${id}_0`, {
      ownerId: id,
      coreOwnerId: id,
      garrison: 3000,
      neighbors: [],
    });
  }
  return { nations, territories };
}

test('kova fonksiyonu deterministik ve tüm kovaları üretir', () => {
  const buckets = new Set<number>();
  for (let i = 0; i < 400; i++) {
    const id = `N${i}`;
    const first = stableAiTurnBucket(id, 3);
    const second = stableAiTurnBucket(id, 3);
    assert.equal(first, second, 'aynı ülke her zaman aynı kovada olmalı');
    assert.ok(first >= 0 && first < 3, `kova aralığı 0-2 olmalı, gelen ${first}`);
    buckets.add(first);
  }
  assert.equal(buckets.size, 3, 'her kova dolu olmalı');
  assert.equal(stableAiTurnBucket('X', 1), 0);
});

test('kova eşiği: küçük dünyalarda tek tur, büyüklerde 3 kova', () => {
  assert.equal(AI_TURN_BUCKET_COUNT, 3);
  assert.ok(AI_TURN_BUCKET_NATION_THRESHOLD >= 20);
});

test('canlı AI ülke sayımı elenen ve insan ülkeleri saymaz', () => {
  const { nations, territories } = buildWorld(10);
  const ctx = {
    nextNations: {
      ...nations,
      N000: { ...nations.N000, isEliminated: true },
    },
    nextTerritories: territories,
    humanNationIdSet: new Set(['N001']),
  } as never;
  // 10 ülke - 1 elenen - 1 insan = 8
  assert.equal(countLivingAiNations(ctx), 8);
});

test('kovalı AI turu: üç günün birleşimi tüm ülkeleri tam bir kez kapsar', () => {
  const nationCount = 90;
  const { nations, territories } = buildWorld(nationCount);

  let totalEvaluated = 0;
  for (let bucket = 0; bucket < AI_TURN_BUCKET_COUNT; bucket++) {
    const res = evaluateSimultaneousAiTurnBatch({
      nextTick: 6,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'NONE',
      nations,
      territories,
      relations: {},
      wars: [],
      movements: [],
      aiAggressiveness: 'NORMAL',
      worldSeed: 42,
      nationBucketIndex: bucket,
      nationBucketCount: AI_TURN_BUCKET_COUNT,
    });
    totalEvaluated += res.evaluatedActorCount;
    assert.ok(
      res.evaluatedActorCount > 0,
      `kova ${bucket} boş kalmamalı (dağıtım bozuk)`
    );
    assert.ok(
      res.evaluatedActorCount < nationCount,
      `kova ${bucket} tüm ülkeyi değerlendirmemeli (kovalama çalışmıyor)`
    );
  }

  assert.equal(
    totalEvaluated,
    nationCount,
    'üç kovanın toplamı tüm canlı ülke sayısına eşit olmalı'
  );
});

test('kovalama verilmezse tek turda tüm ülkeler değerlendirilir (eski davranış)', () => {
  const nationCount = 12;
  const { nations, territories } = buildWorld(nationCount);
  const res = evaluateSimultaneousAiTurnBatch({
    nextTick: 6,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'NONE',
    nations,
    territories,
    relations: {},
    wars: [],
    movements: [],
    aiAggressiveness: 'NORMAL',
    worldSeed: 42,
  });
  assert.equal(res.evaluatedActorCount, nationCount);
});
