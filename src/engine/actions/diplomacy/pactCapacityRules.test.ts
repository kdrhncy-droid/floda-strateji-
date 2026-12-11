import test from 'node:test';
import assert from 'node:assert/strict';
import type { DiplomaticRelation, Nation, Territory } from '../../../types/game';
import {
  checkAllianceCapacity,
  checkNonAggressionCapacity,
  checkTradeCapacity,
  describePactCapacity,
} from './pactCapacityRules';
import { relationKey } from '../../core/diplomacyHelpers';

/**
 * v1.7.13 — Diplomasi kapasitesi (AoH3 tarzı sıkı pakt limitleri).
 *
 * Temel hak 1-2 pakt; artırmak medeniyet puanı (Diplomatik Kapasite avantajı),
 * miras veya idari teknoloji ister. Bu testler oyuncu ve AI'ın aynı kapıdan
 * geçtiğini ve kapasite dolunca pakt kurulamadığını doğrular.
 */

function nation(id: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name: id,
    capitalTerritoryId: `${id}_1`,
    treasury: 1000,
    isEliminated: false,
    unlockedTechs: [],
    civilizationLegacies: {},
    techAdvantages: {},
    ...overrides,
  } as unknown as Nation;
}

function territory(id: string, ownerId: string, neighbors: string[] = []): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    neighbors,
    centroid: [30, 40],
    population: 100,
    isOccupied: false,
  } as unknown as Territory;
}

function allied(actorId: string, peerId: string, kind: 'alliance' | 'nap' | 'trade'): DiplomaticRelation {
  return {
    nationA: actorId,
    nationB: peerId,
    score: 60,
    isAllied: kind === 'alliance',
    allianceType: kind === 'alliance' ? 'DEFENSIVE' : null,
    hasNonAggression: kind === 'nap' || kind === 'alliance',
    hasTradeAgreement: kind === 'trade',
    hasEmbargo: false,
    hasMilitaryAccess: false,
    truceUntilTick: 0,
  } as DiplomaticRelation;
}

/** A: küçük devlet (1 ittifak, 2 saldırmazlık). B..E: komşu küçük devletler. */
function baseWorld() {
  const nations: Record<string, Nation> = {
    A: nation('A'),
    B: nation('B'),
    C: nation('C'),
    D: nation('D'),
    E: nation('E'),
  };
  const territories: Record<string, Territory> = {
    A_1: territory('A_1', 'A', ['B_1', 'C_1', 'D_1']),
    B_1: territory('B_1', 'B', ['A_1']),
    C_1: territory('C_1', 'C', ['A_1']),
    D_1: territory('D_1', 'D', ['A_1']),
    E_1: territory('E_1', 'E', ['A_1']),
  };
  return { nations, territories, relations: {} as Record<string, DiplomaticRelation> };
}

test('temel kapasite: küçük devlette 1 ittifak / 2 saldırmazlık / 3 ticaret', () => {
  const { nations, territories, relations } = baseWorld();
  const line = describePactCapacity({
    nation: nations.A,
    territories,
    relations,
    nations,
  });
  assert.equal(line.alliances.max, 1);
  assert.equal(line.nonAggression.max, 2);
  assert.equal(line.trade.max, 3);
  assert.equal(line.alliances.used, 0);
});

test('Diplomatik Kapasite avantajı her kademede +1 ittifak ve +1 saldırmazlık verir', () => {
  const { nations, territories, relations } = baseWorld();
  for (const tier of [1, 2, 3]) {
    const line = describePactCapacity({
      nation: { ...nations.A, techAdvantages: { DIPLOMATIC_CAPACITY: tier } },
      territories,
      relations,
      nations,
    });
    assert.equal(line.alliances.max, 1 + tier);
    assert.equal(line.nonAggression.max, 2 + tier);
  }
});

test('ittifak kapasitesi dolunca yeni ittifak reddedilir, gerekçe kapasiteyi söyler', () => {
  const { nations, territories, relations } = baseWorld();
  relations[relationKey('A', 'B')] = allied('A', 'B', 'alliance');

  const verdict = checkAllianceCapacity({
    actor: nations.A,
    peer: nations.C,
    nations,
    territories,
    relations,
  });
  assert.equal(verdict.allowed, false);
  assert.match(verdict.reason || '', /kapasiteniz dolu \(1\/1/);

  // Kapasite artırılınca aynı teklif geçer
  const upgraded = checkAllianceCapacity({
    actor: { ...nations.A, techAdvantages: { DIPLOMATIC_CAPACITY: 1 } },
    peer: nations.C,
    nations,
    territories,
    relations,
  });
  assert.equal(upgraded.allowed, true);
});

test('karşı tarafın kapasitesi doluysa ittifak yine kurulamaz', () => {
  const { nations, territories, relations } = baseWorld();
  relations[relationKey('C', 'D')] = allied('C', 'D', 'alliance');

  const verdict = checkAllianceCapacity({
    actor: nations.A,
    peer: nations.C,
    nations,
    territories,
    relations,
  });
  assert.equal(verdict.allowed, false);
  assert.match(verdict.reason || '', /C .*kapasitesi dolu/);
});

test('saldırmazlık kapasitesi dolunca yeni NAP reddedilir', () => {
  const { nations, territories, relations } = baseWorld();
  relations[relationKey('A', 'B')] = allied('A', 'B', 'nap');
  relations[relationKey('A', 'C')] = allied('A', 'C', 'nap');

  const verdict = checkNonAggressionCapacity({
    actor: nations.A,
    peer: nations.D,
    nations,
    territories,
    relations,
  });
  assert.equal(verdict.allowed, false);
  assert.match(verdict.reason || '', /Saldırmazlık paktı kapasiteniz dolu \(2\/2\)/);

  const withCapacity = checkNonAggressionCapacity({
    actor: { ...nations.A, techAdvantages: { DIPLOMATIC_CAPACITY: 1 } },
    peer: nations.D,
    nations,
    territories,
    relations,
  });
  assert.equal(withCapacity.allowed, true);
});

test('ticaret kapasitesi dolunca yeni anlaşma reddedilir', () => {
  const { nations, territories, relations } = baseWorld();
  relations[relationKey('A', 'B')] = allied('A', 'B', 'trade');
  relations[relationKey('A', 'C')] = allied('A', 'C', 'trade');
  relations[relationKey('A', 'D')] = allied('A', 'D', 'trade');

  const verdict = checkTradeCapacity({
    actor: nations.A,
    peer: nations.E,
    nations,
    territories,
    relations,
  });
  assert.equal(verdict.allowed, false);
  assert.match(verdict.reason || '', /Ticaret anlaşması kapasiteniz dolu \(3\/3\)/);
});
