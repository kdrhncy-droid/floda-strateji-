import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchOnlineGameAction } from './roomActionDispatcher';
import type { RoomRecord, RoomWorldState } from './roomTypes';
import { isValidGameMode } from '../../multiplayer/protocol';
import { ensureNationUnitTemplates } from '../../engine/unitTemplates';
import { getOilRelationKey } from '../../engine/oilEconomyAndTrade';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';

function buildMultiplayerRoom(): { room: RoomRecord; world: RoomWorldState } {
  const nationA = mkFaz3Nation('A', {
    treasury: 12000,
    manpower: 80000,
    oilStockpile: 60,
    tankPartsStockpile: 400,
    navalPartsStockpile: 200,
  });
  const nationB = mkFaz3Nation('B', {
    treasury: 10000,
    manpower: 60000,
    oilStockpile: 240,
    tankPartsStockpile: 300,
    navalPartsStockpile: 200,
  });

  nationA.unitTemplates = ensureNationUnitTemplates(nationA, 'WW2_1939');
  nationB.unitTemplates = ensureNationUnitTemplates(nationB, 'WW2_1939');

  const baseBuildings = {
    factory: 0,
    barracks: 0,
    fortress: 0,
    university: 0,
    tradeHub: 0,
    supplyDepot: 0,
  };

  const provA1 = mkFaz3Territory('A1', {
    ownerId: 'A',
    coreOwnerId: 'A',
    isCapital: true,
    isCoastal: true,
    neighbors: ['A2', 'B1'],
    buildings: { ...baseBuildings, barracks: 2, factory: 2 },
  });
  const provA2 = mkFaz3Territory('A2', {
    ownerId: 'A',
    coreOwnerId: 'A',
    neighbors: ['A1'],
    buildings: { ...baseBuildings, barracks: 1 },
  });
  const provB1 = mkFaz3Territory('B1', {
    ownerId: 'B',
    coreOwnerId: 'B',
    isCapital: true,
    resource: 'PETROL',
    neighbors: ['A1'],
    buildings: { ...baseBuildings, oilRefinery: 3, factory: 2 },
  });

  const relKey = getOilRelationKey('A', 'B');
  const world = {
    tick: 15,
    hour: 12,
    speed: 1,
    pausedReason: null,
    nations: { A: nationA, B: nationB },
    territories: { A1: provA1, A2: provA2, B1: provB1 },
    relations: {
      [relKey]: {
        nationA: 'A',
        nationB: 'B',
        score: 55,
        status: 'FRIENDLY',
        tradeAgreement: true,
      },
    },
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    navalFleets: [],
    newsEvents: [],
  } as unknown as RoomWorldState;

  const room = { world, gameMode: 'WW2_1939' } as RoomRecord;
  return { room, world };
}

test('WW2_1939 is accepted as a valid multiplayer game mode', () => {
  assert.equal(isValidGameMode('WW2_1939'), true);
});

test('multiplayer Unit Designer CRUD validates payloads, isolates seats, and broadcasts deltas', () => {
  const { room, world } = buildMultiplayerRoom();
  const baseInf = world.nations.A.unitTemplates!.find((t) => t.category === 'infantry')!;

  // Malformed payload rejected safely
  const invalidCat = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'CREATE_UNIT_TEMPLATE',
      category: 'spaceship' as never,
      name: 'Geçersiz',
      slots: { ...baseInf.slots },
    },
  });
  assert.ok(invalidCat.error);

  const emptySlots = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'CREATE_UNIT_TEMPLATE',
      category: 'infantry',
      name: 'Boş Slot',
      slots: {},
    },
  });
  assert.ok(emptySlots.error);

  // Valid creation by Host A
  const created = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'CREATE_UNIT_TEMPLATE',
      category: 'infantry',
      name: 'Anadolu Komando Tümeni',
      slots: { ...baseInf.slots },
      iconKey: baseInf.iconKey,
      setAsDefault: true,
    },
  });
  assert.equal(created.error, undefined);
  assert.ok(created.toast?.includes('Anadolu Komando Tümeni'));
  assert.ok(created.delta?.nations?.A);
  assert.equal(created.delta?.nations?.B, undefined);

  const createdTpl = world.nations.A.unitTemplates!.find(
    (t) => t.name === 'Anadolu Komando Tümeni'
  );
  assert.ok(createdTpl);
  assert.equal(createdTpl.isDefault, true);

  // Guest B cannot delete Host A's template
  const crossSeatDelete = dispatchOnlineGameAction({
    room,
    playerNationId: 'B',
    action: {
      type: 'DELETE_UNIT_TEMPLATE',
      templateId: createdTpl.id,
    },
  });
  assert.ok(crossSeatDelete.error);

  // Host A upgrades in-place
  const upgraded = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'UPGRADE_UNIT_TEMPLATE',
      templateId: createdTpl.id,
      name: 'Anadolu Seçkin Tümeni',
      slots: { ...baseInf.slots },
      setAsDefault: true,
    },
  });
  assert.equal(upgraded.error, undefined);
  assert.ok(upgraded.toast?.includes('Anadolu Seçkin Tümeni'));
  const upgradedTpl = world.nations.A.unitTemplates!.find((t) => t.id === createdTpl.id);
  assert.equal(upgradedTpl?.name, 'Anadolu Seçkin Tümeni');
  assert.equal(upgradedTpl?.version, 2);

  // Host A switches default back and deletes custom template safely
  const setDef = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'SET_DEFAULT_UNIT_TEMPLATE', templateId: baseInf.id },
  });
  assert.equal(setDef.error, undefined);

  const deleted = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'DELETE_UNIT_TEMPLATE', templateId: createdTpl.id },
  });
  assert.equal(deleted.error, undefined);
  assert.equal(
    world.nations.A.unitTemplates!.some((t) => t.id === createdTpl.id),
    false
  );
});

test('multiplayer custom template recruitment and cancellation sync atomically and block enemy provinces', () => {
  const { room, world } = buildMultiplayerRoom();
  const infTpl = world.nations.A.unitTemplates!.find((t) => t.category === 'infantry')!;
  const beforeGold = world.nations.A.treasury;

  // Attempt recruiting in enemy province B1 -> must not mutate B1 queue
  dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'RECRUIT_FROM_TEMPLATE',
      territoryId: 'B1',
      templateId: infTpl.id,
      batches: 1,
    },
  });
  assert.equal(world.territories.B1.recruitmentQueue?.length ?? 0, 0);

  // Valid single-province recruitment in A1
  const rec = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'RECRUIT_FROM_TEMPLATE',
      territoryId: 'A1',
      templateId: infTpl.id,
      batches: 2,
    },
  });
  assert.equal(rec.error, undefined);
  assert.ok(rec.delta?.nations?.A);
  assert.ok(rec.delta?.territories?.A1);
  assert.ok(world.nations.A.treasury < beforeGold);
  assert.equal(world.territories.A1.recruitmentQueue?.length, 1);

  const queueId = world.territories.A1.recruitmentQueue![0].id;
  const cancelled = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'CANCEL_QUEUED_ARMY_RECRUITMENT',
      territoryId: 'A1',
      queueItemId: queueId,
    },
  });
  assert.equal(cancelled.error, undefined);
  assert.equal(world.territories.A1.recruitmentQueue?.length, 0);
  assert.equal(world.nations.A.treasury, beforeGold);

  // Batch recruitment across BARRACKS scope
  const batch = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: {
      type: 'RECRUIT_BATCH_TEMPLATES',
      templateCounts: { [infTpl.id]: 2 },
      scope: 'BARRACKS',
      targetTerritoryId: 'A1',
    },
  });
  assert.equal(batch.error, undefined);
  const queuedTotal =
    (world.territories.A1.recruitmentQueue?.length ?? 0) +
    (world.territories.A2.recruitmentQueue?.length ?? 0);
  assert.ok(queuedTotal >= 1);
});

test('multiplayer Oil Trade bulk purchase, monthly deal, cancellation, and anti-cheat guards work authoritatively', () => {
  const { room, world } = buildMultiplayerRoom();
  const relKey = getOilRelationKey('A', 'B');
  const beforeOilA = world.nations.A.oilStockpile!;
  const beforeOilB = world.nations.B.oilStockpile!;
  const beforeGoldA = world.nations.A.treasury;

  // Self-trade blocked
  const selfTrade = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_BULK_TRADE', sellerNationId: 'A', requestedAmount: 50 },
  });
  assert.ok(selfTrade.error);

  // Negative/NaN amount blocked
  const badAmt = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_BULK_TRADE', sellerNationId: 'B', requestedAmount: -25 },
  });
  assert.ok(badAmt.error);

  // Valid bulk oil trade A buys from B
  const bulk = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_BULK_TRADE', sellerNationId: 'B', requestedAmount: 50 },
  });
  assert.equal(bulk.error, undefined);
  assert.ok(bulk.delta?.nations?.A);
  assert.ok(bulk.delta?.nations?.B);
  assert.equal(world.nations.A.oilStockpile, beforeOilA + 50);
  assert.equal(world.nations.B.oilStockpile, beforeOilB - 50);
  assert.ok(world.nations.A.treasury < beforeGoldA);

  // Valid monthly oil trade deal
  const deal = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_MONTHLY_DEAL', sellerNationId: 'B', monthlyAmount: 20 },
  });
  assert.equal(deal.error, undefined);
  assert.ok(deal.delta?.relations?.[relKey]?.oilTradeDeal);
  assert.equal(world.relations[relKey].oilTradeDeal?.monthlyAmount, 20);

  // Cancel deal + idempotent second cancel
  const cancel1 = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_CANCEL_DEAL', counterpartyNationId: 'B' },
  });
  assert.equal(cancel1.error, undefined);
  assert.equal(world.relations[relKey].oilTradeDeal, undefined);

  const cancel2 = dispatchOnlineGameAction({
    room,
    playerNationId: 'A',
    action: { type: 'OIL_CANCEL_DEAL', counterpartyNationId: 'B' },
  });
  assert.equal(cancel2.error, undefined);
  assert.equal(cancel2.delta?.relations, undefined);
});
