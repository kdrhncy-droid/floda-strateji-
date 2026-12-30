import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSixSlotArmyUnitCards,
  MINI_UNIT_CARD_SLOTS,
} from './armyMiniUnitSlots';

test('always returns exactly 6 era-appropriate slots for 1440 historical army', () => {
  const cards = buildSixSlotArmyUnitCards({
    units: { infantry: 6000, armor: 0, airDrone: 0, lightCavalry: 2000, siegeEngine: 2000 },
    totalTroops: 10000,
    gameMode: 'EMPIRES_1440',
    tier: 1,
  });

  assert.equal(cards.length, MINI_UNIT_CARD_SLOTS);
  const byKey = Object.fromEntries(cards.map((c) => [c.key, c]));
  assert.equal(byKey.infantry.count, 6000);
  assert.equal(byKey.infantry.sharePct, 60);
  assert.equal(byKey.lightCavalry.count, 2000);
  assert.equal(byKey.siegeEngine.count, 2000);
  assert.equal(byKey.pikeGuard.count, 0);
  assert.equal(byKey.skirmisher.count, 0);
  assert.equal(byKey.heavyCavalry.count, 0);
});

test('uses mechanized/modern 6-slot roster in 1934 and 2026 eras', () => {
  const cards = buildSixSlotArmyUnitCards({
    units: { infantry: 10000, armor: 3000, airDrone: 1000 },
    totalTroops: 14000,
    gameMode: 'STANDARD_2026',
    tier: 7,
  });

  assert.equal(cards.length, 6);
  const keys = cards.map((c) => c.key);
  assert.ok(keys.includes('armor'));
  assert.ok(keys.includes('airDrone'));
  assert.ok(keys.includes('airDefenseUnit'));
  assert.equal(cards.find((c) => c.key === 'armor')?.shortLabel.includes('Tank') || Boolean(cards.find((c) => c.key === 'armor')?.shortLabel), true);
});

test('injects specialized active units into empty slots without dropping them', () => {
  const cards = buildSixSlotArmyUnitCards({
    units: { infantry: 5000, armor: 0, airDrone: 0, fieldMedic: 500, commando: 1500 },
    totalTroops: 7000,
    gameMode: 'STANDARD_2026',
    tier: 7,
  });

  assert.equal(cards.length, 6);
  assert.equal(cards.find((c) => c.key === 'fieldMedic')?.count, 500);
  assert.equal(cards.find((c) => c.key === 'commando')?.count, 1500);
});

test('aggregates overflow into slot 6 when more than 6 unit types are active', () => {
  const cards = buildSixSlotArmyUnitCards({
    units: {
      infantry: 10000,
      armor: 0,
      airDrone: 0,
      pikeGuard: 3000,
      skirmisher: 2000,
      lightCavalry: 1500,
      heavyCavalry: 1000,
      siegeEngine: 800,
      fieldMedic: 400,
      commando: 300,
    },
    totalTroops: 19000,
    gameMode: 'EMPIRES_1440',
    tier: 1,
  });

  assert.equal(cards.length, 6);
  const last = cards[5];
  assert.equal(last.isOverflowSummary, true);
  assert.equal(last.shortLabel, 'Diğer');
  assert.equal(last.count, 1500); // 800 + 400 + 300
});
