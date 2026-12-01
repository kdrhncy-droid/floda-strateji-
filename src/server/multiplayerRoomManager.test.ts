import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ClientConnection,
  MultiplayerRoomManager,
} from './multiplayerRoomManager';
import type {
  PartnerDiplomacyOffer,
  ServerToClientMessage,
} from '../multiplayer/protocol';
import { relationKey } from '../engine/simulationEngine';

class MockClient implements ClientConnection {
  public readonly id: string;
  public readonly inbox: ServerToClientMessage[] = [];

  constructor(id: string) {
    this.id = id;
  }

  send(msg: ServerToClientMessage): void {
    this.inbox.push(msg);
  }

  last<T extends ServerToClientMessage['type']>(
    type: T
  ): Extract<ServerToClientMessage, { type: T }> | undefined {
    for (let i = this.inbox.length - 1; i >= 0; i -= 1) {
      if (this.inbox[i].type === type) {
        return this.inbox[i] as Extract<ServerToClientMessage, { type: T }>;
      }
    }
    return undefined;
  }
}

test('Private room creation, invite join, duplicate-nation guard, and co-op allied start', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-1');
    const guest = new MockClient('guest-1');

    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Kerem',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
    });

    const hostJoined = host.last('room:joined');
    assert.ok(hostJoined, 'Host should receive room:joined');
    assert.equal(hostJoined.seat, 'HOST');
    assert.match(hostJoined.room.roomCode, /^FL-[A-Z0-9]{4}$/);
    assert.ok(hostJoined.sessionToken.length >= 32);

    const roomCode = hostJoined.room.roomCode;

    // Guest joins with lowercase room code without prefix
    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode: roomCode.replace('FL-', '').toLowerCase(),
      playerName: 'Selin',
      nationId: '250',
    });

    const guestJoined = guest.last('room:joined');
    assert.ok(guestJoined, 'Guest should join successfully');
    assert.equal(guestJoined.seat, 'GUEST');
    assert.equal(guestJoined.room.guest?.nationId, '250');

    // Duplicate nation must be rejected
    mgr.handleMessage(guest, {
      type: 'room:update_lobby',
      nationId: '792',
    });
    const dupErr = guest.last('error');
    assert.equal(dupErr?.code, 'NATION_TAKEN');

    // Guest marks ready & Host starts
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    const hostInit = host.last('game:init');
    const guestInit = guest.last('game:init');
    assert.ok(hostInit, 'Host should receive game:init');
    assert.ok(guestInit, 'Guest should receive game:init');
    assert.equal(hostInit.yourNationId, '792');
    assert.equal(hostInit.partnerNationId, '250');
    assert.equal(guestInit.yourNationId, '250');
    assert.equal(guestInit.partnerNationId, '792');

    // Co-op allied start relation must be initialized at +90 Allied + Trade + Access
    const rel = hostInit.snapshot.relations[relationKey('792', '250')];
    assert.ok(rel, 'Host-Guest relation should exist');
    assert.equal(rel.isAllied, true);
    assert.equal(rel.hasTradeAgreement, true);
    assert.equal(rel.hasMilitaryAccess, true);
    assert.ok(rel.score >= 90);
  } finally {
    mgr.dispose();
  }
});

test('Server-authoritative seat ownership, dual-human daily economy tick, and partner diplomacy', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-2');
    const guest = new MockClient('guest-2');

    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Host',
      gameMode: 'STANDARD_2026',
      nationId: '792',
      coopAlliedStart: false,
    });
    const roomCode = host.last('room:joined')!.room.roomCode;

    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Guest',
      nationId: '276',
    });
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    const snap0 = mgr.getRoomWorldSnapshot(roomCode)!;
    const hostTreasury0 = snap0.nations['792'].treasury;
    const guestTreasury0 = snap0.nations['276'].treasury;

    // Guest updates ONLY their own tax rate (server injects guest nationId '276')
    mgr.handleMessage(guest, {
      type: 'game:action',
      action: { type: 'UPDATE_TAX_RATE', rate: 31 },
    });
    const afterTax = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.equal(afterTax.nations['276'].taxRate, 31);
    assert.notEqual(afterTax.nations['792'].taxRate, 31);

    // Advance enough ticks to wrap a full day and verify BOTH human treasuries update
    for (let i = 0; i < 16; i += 1) {
      mgr.stepRoomTick(roomCode);
    }
    const snap1 = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.ok(snap1.tick >= 1, 'Tick should advance at least 1 full day');
    assert.notEqual(
      snap1.nations['792'].treasury,
      hostTreasury0,
      'Host daily economy should update'
    );
    assert.notEqual(
      snap1.nations['276'].treasury,
      guestTreasury0,
      'Guest daily economy should update too'
    );

    // Host proposes live alliance to Guest (human-to-human offer, not AI auto-reply!)
    mgr.handleMessage(host, {
      type: 'game:action',
      action: {
        type: 'DIPLOMATIC_ACTION',
        targetNationId: '276',
        action: 'ALLIANCE',
      },
    });
    const offerMsg = guest.last('partner:offer');
    assert.ok(offerMsg, 'Guest should receive live partner:offer');
    const offer: PartnerDiplomacyOffer = offerMsg.offer;
    assert.equal(offer.type, 'ALLIANCE');
    assert.equal(offer.fromNationId, '792');

    // Guest accepts offer -> both nations become allied authoritatively
    mgr.handleMessage(guest, {
      type: 'partner:offer_respond',
      offerId: offer.id,
      accept: true,
    });
    const snap2 = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.equal(snap2.relations[relationKey('792', '276')]?.isAllied, true);
  } finally {
    mgr.dispose();
  }
});

test('Auto-pause on partner disconnect, invalid reconnect token rejection, and seamless reconnect resume', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-3');
    const guest = new MockClient('guest-3');

    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Host',
      gameMode: 'WW2_1934',
      nationId: '792',
      coopAlliedStart: true,
    });
    const roomCode = host.last('room:joined')!.room.roomCode;

    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Guest',
      nationId: '826',
    });
    const guestToken = guest.last('room:joined')!.sessionToken;
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    // Guest disconnects -> game MUST auto-pause with PARTNER_DISCONNECTED
    mgr.handleDisconnect(guest);
    const pausedSummary = mgr.getRoomSummary(roomCode)!;
    assert.equal(pausedSummary.speed, 0);
    assert.equal(pausedSummary.pausedReason, 'PARTNER_DISCONNECTED');
    assert.equal(pausedSummary.guest?.connected, false);
    assert.equal(mgr.stepRoomTick(roomCode), false, 'Paused room must not tick');

    // Attacker tries to hijack guest seat with forged token -> UNAUTHORIZED
    const attacker = new MockClient('attacker-1');
    mgr.handleMessage(attacker, {
      type: 'room:reconnect',
      roomCode,
      sessionToken: '0'.repeat(guestToken.length),
    });
    assert.equal(attacker.last('error')?.code, 'UNAUTHORIZED');

    // Legitimate guest reconnects with real sessionToken -> resumes & receives snapshot
    const guestReconnected = new MockClient('guest-3-re');
    mgr.handleMessage(guestReconnected, {
      type: 'room:reconnect',
      roomCode,
      sessionToken: guestToken,
    });
    assert.ok(guestReconnected.last('game:init'), 'Reconnected guest receives fresh snapshot');
    const resumedSummary = mgr.getRoomSummary(roomCode)!;
    assert.equal(resumedSummary.pausedReason, null);
    assert.equal(resumedSummary.speed, 1);
    assert.equal(resumedSummary.guest?.connected, true);
  } finally {
    mgr.dispose();
  }
});

test('Chat sanitization, length cap, and sliding-window rate limiting', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-4');
    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: '<b>Kerem</b>',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
    });

    const joined = host.last('room:joined')!;
    assert.equal(joined.room.host.playerName.includes('<'), false);

    // Send 7 chat messages rapidly -> first 6 succeed, 7th triggers rate-limit feedback
    for (let i = 0; i < 7; i += 1) {
      mgr.handleMessage(host, {
        type: 'chat:send',
        text: `Mesaj ${i} ${'a'.repeat(250)}`,
      });
    }
    const chatMsgs = host.inbox.filter((m) => m.type === 'chat:message');
    assert.equal(chatMsgs.length, 6);
    assert.ok(
      chatMsgs[0].type === 'chat:message' && chatMsgs[0].message.text.length <= 200
    );
    const feedback = host.last('action:feedback');
    assert.ok(feedback?.error, '7th rapid message should be rate-limited');
  } finally {
    mgr.dispose();
  }
});

test('Map ping broadcast and coordinate bounds validation', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-5');
    const guest = new MockClient('guest-5');
    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Emir',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
    });
    const roomCode = host.last('room:joined')!.room.roomCode;
    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Selin',
      nationId: '250',
    });
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    // Out-of-bounds ping must be silently rejected
    mgr.handleMessage(guest, {
      type: 'map:ping',
      coords: [250, 95],
      label: 'Invalid',
    });
    assert.equal(host.last('map:ping'), undefined);

    // Valid ping broadcasts to both seats
    mgr.handleMessage(guest, {
      type: 'map:ping',
      coords: [2.495, 48.796],
      label: 'Paris',
    });
    const pingMsg = host.last('map:ping');
    assert.ok(pingMsg, 'Host should receive map:ping from guest');
    assert.equal(pingMsg.ping.label, 'Paris');
    assert.equal(pingMsg.ping.senderName, 'Selin');
    assert.deepEqual(pingMsg.ping.coords, [2.495, 48.796]);
  } finally {
    mgr.dispose();
  }
});

test('Host-only speed control lock blocks guest speed/pause while allowing host control', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-6');
    const guest = new MockClient('guest-6');

    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Kurucu',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
      hostOnlySpeedControl: true,
    });
    const joined = host.last('room:joined')!;
    assert.equal(joined.room.hostOnlySpeedControl, true);
    const roomCode = joined.room.roomCode;

    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Misafir',
      nationId: '250',
    });
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    // Guest tries to change speed -> blocked with toast, speed stays 1
    mgr.handleMessage(guest, {
      type: 'game:action',
      action: { type: 'SET_SPEED', speed: 4 },
    });
    assert.equal(
      guest.last('action:feedback')?.toast,
      'Hız kontrolü oda kurucusuna kilitli.'
    );
    assert.equal(mgr.getRoomSummary(roomCode)!.speed, 1);

    // Guest tries to toggle pause -> blocked too
    mgr.handleMessage(guest, {
      type: 'game:action',
      action: { type: 'TOGGLE_PAUSE' },
    });
    assert.equal(mgr.getRoomSummary(roomCode)!.speed, 1);

    // Host sets speed to 3 -> succeeds
    mgr.handleMessage(host, {
      type: 'game:action',
      action: { type: 'SET_SPEED', speed: 3 },
    });
    assert.equal(mgr.getRoomSummary(roomCode)!.speed, 3);
  } finally {
    mgr.dispose();
  }
});

test('Human partner offensive pact type preservation, live gold gift transfer, and pact cancellation', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-7');
    const guest = new MockClient('guest-7');

    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Kerem',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: false,
    });
    const roomCode = host.last('room:joined')!.room.roomCode;
    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Selin',
      nationId: '250',
    });
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    const snapBefore = mgr.getRoomWorldSnapshot(roomCode)!;
    const hostTreasury0 = snapBefore.nations['792'].treasury;
    const guestTreasury0 = snapBefore.nations['250'].treasury;

    // Host sends 500 Gold gift -> Guest accepts
    mgr.handleMessage(host, {
      type: 'game:action',
      action: { type: 'SEND_PARTNER_GIFT', goldAmount: 500 },
    });
    const giftOffer = guest.last('partner:offer')?.offer;
    assert.ok(giftOffer);
    assert.equal(giftOffer.type, 'GIFT');
    assert.equal(giftOffer.goldAmount, 500);

    mgr.handleMessage(guest, {
      type: 'partner:offer_respond',
      offerId: giftOffer.id,
      accept: true,
    });
    const snapAfterGift = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.equal(snapAfterGift.nations['792'].treasury, hostTreasury0 - 500);
    assert.equal(snapAfterGift.nations['250'].treasury, guestTreasury0 + 500);

    // Host sends OFFENSIVE_PACT -> preserved across partner:offer -> relation gets allianceType = 'OFFENSIVE'
    mgr.handleMessage(host, {
      type: 'game:action',
      action: {
        type: 'DIPLOMATIC_ACTION',
        targetNationId: '250',
        action: 'OFFENSIVE_PACT',
      },
    });
    const pactOffer = guest.last('partner:offer')?.offer;
    assert.ok(pactOffer);
    assert.equal(pactOffer.type, 'ALLIANCE');
    assert.equal(pactOffer.allianceType, 'OFFENSIVE');

    mgr.handleMessage(guest, {
      type: 'partner:offer_respond',
      offerId: pactOffer.id,
      accept: true,
    });
    const snapAfterPact = mgr.getRoomWorldSnapshot(roomCode)!;
    const rel = snapAfterPact.relations[relationKey('792', '250')];
    assert.equal(rel?.isAllied, true);
    assert.equal(rel?.allianceType, 'OFFENSIVE');

    // Sending OFFENSIVE_PACT again when already OFFENSIVE cancels instead of popping another offer
    const offersBeforeCancel = guest.inbox.filter((m) => m.type === 'partner:offer').length;
    mgr.handleMessage(host, {
      type: 'game:action',
      action: {
        type: 'DIPLOMATIC_ACTION',
        targetNationId: '250',
        action: 'OFFENSIVE_PACT',
      },
    });
    const offersAfterCancel = guest.inbox.filter((m) => m.type === 'partner:offer').length;
    assert.equal(offersAfterCancel, offersBeforeCancel);
    const snapCancelled = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.equal(snapCancelled.relations[relationKey('792', '250')]?.isAllied, false);
  } finally {
    mgr.dispose();
  }
});

test('Prepared online save validation rejects bad payloads and resumes saved campaign state accurately', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    // Reject invalid payloads
    assert.equal(mgr.registerPreparedSave(null).ok, false);
    assert.equal(
      mgr.registerPreparedSave({
        version: 1,
        gameMode: 'INVALID_MODE',
        tick: 10,
        hour: 8,
        worldSeed: 123,
        hostNationId: '792',
        guestNationId: '250',
        nations: {},
        territories: {},
        relations: {},
      }).ok,
      false
    );
    assert.equal(
      mgr.registerPreparedSave({
        version: 1,
        gameMode: 'EMPIRES_1440',
        tick: 10,
        hour: 8,
        worldSeed: 123,
        hostNationId: '792',
        guestNationId: '792',
        nations: {},
        territories: {},
        relations: {},
      }).ok,
      false
    );

    // First play a short session to produce a valid world snapshot
    const h1 = new MockClient('h1');
    const g1 = new MockClient('g1');
    mgr.handleMessage(h1, {
      type: 'room:create',
      playerName: 'Kerem',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
    });
    const rc1 = h1.last('room:joined')!.room.roomCode;
    mgr.handleMessage(g1, {
      type: 'room:join',
      roomCode: rc1,
      playerName: 'Selin',
      nationId: '250',
    });
    mgr.handleMessage(g1, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(h1, { type: 'room:start' });
    mgr.handleMessage(h1, {
      type: 'game:action',
      action: { type: 'UPDATE_TAX_RATE', rate: 37 },
    });
    for (let i = 0; i < 16; i += 1) {
      mgr.stepRoomTick(rc1);
    }

    const savedSnap = mgr.getRoomWorldSnapshot(rc1)!;
    assert.ok(savedSnap.tick >= 1);

    const prep = mgr.registerPreparedSave({
      version: 1,
      id: 'save-test-1',
      label: 'Test Kaydı',
      savedAt: Date.now(),
      gameMode: savedSnap.gameMode,
      worldSeed: savedSnap.worldSeed,
      tick: savedSnap.tick,
      hour: savedSnap.hour,
      coopAlliedStart: true,
      hostOnlySpeedControl: true,
      hostNationId: '792',
      guestNationId: '250',
      nations: savedSnap.nations,
      territories: savedSnap.territories,
      relations: savedSnap.relations,
      wars: savedSnap.wars,
      battles: savedSnap.battles,
      movements: savedSnap.movements,
      seaArmies: savedSnap.seaArmies,
      navalFleets: savedSnap.navalFleets,
      navalBattles: savedSnap.navalBattles,
      newsEvents: savedSnap.newsEvents,
      diplomaticEnvoys: savedSnap.diplomaticEnvoys,
      warJustifications: savedSnap.warJustifications,
    });
    assert.equal(prep.ok, true);
    if (!prep.ok) throw new Error('Expected prepared save to succeed');

    // Resume into a brand new room
    const h2 = new MockClient('h2');
    const g2 = new MockClient('g2');
    mgr.handleMessage(h2, {
      type: 'room:create',
      playerName: 'Kerem',
      gameMode: 'EMPIRES_1440',
      nationId: '792',
      coopAlliedStart: true,
      resumeSaveId: prep.saveId,
    });
    const joinedH2 = h2.last('room:joined')!;
    assert.equal(joinedH2.room.resumedFromSave, true);
    assert.equal(joinedH2.room.hostOnlySpeedControl, true);
    const rc2 = joinedH2.room.roomCode;

    // Guest joins without specifying nationId -> auto-assigned saved guestNationId ('250')
    mgr.handleMessage(g2, {
      type: 'room:join',
      roomCode: rc2,
      playerName: 'Selin',
    });
    assert.equal(g2.last('room:joined')!.room.guest?.nationId, '250');

    mgr.handleMessage(g2, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(h2, { type: 'room:start' });

    const resumedSnap = mgr.getRoomWorldSnapshot(rc2)!;
    assert.equal(resumedSnap.tick, savedSnap.tick);
    assert.equal(resumedSnap.nations['792'].taxRate, 37);
    assert.equal(
      Math.round(resumedSnap.nations['250'].treasury),
      Math.round(savedSnap.nations['250'].treasury)
    );
  } finally {
    mgr.dispose();
  }
});

test('Authoritative server handles niche gameplay actions: trade raid, tactical order, and nuclear strike guards', () => {
  const mgr = new MultiplayerRoomManager({
    autoTickEnabled: false,
    cleanupIntervalMs: 0,
  });
  try {
    const host = new MockClient('host-8');
    const guest = new MockClient('guest-8');
    mgr.handleMessage(host, {
      type: 'room:create',
      playerName: 'Host',
      gameMode: 'STANDARD_2026',
      nationId: '792',
      coopAlliedStart: true,
    });
    const roomCode = host.last('room:joined')!.room.roomCode;
    mgr.handleMessage(guest, {
      type: 'room:join',
      roomCode,
      playerName: 'Guest',
      nationId: '276',
    });
    mgr.handleMessage(guest, { type: 'room:update_lobby', ready: true });
    mgr.handleMessage(host, { type: 'room:start' });

    // Trade raid outside war returns clean feedback without throwing
    mgr.handleMessage(host, {
      type: 'game:action',
      action: { type: 'RAID_ENEMY_TRADE_ROUTES' },
    });
    assert.ok(host.last('action:feedback')?.toast);

    // Nuclear strike without war/tech returns clean feedback toast without throwing
    const snap = mgr.getRoomWorldSnapshot(roomCode)!;
    const foreignTerr = Object.values(snap.territories).find((t) => {
      if (!t.ownerId || t.ownerId === '792' || t.ownerId === '276' || t.ownerId === 'UNCLAIMED') {
        return false;
      }
      const rel = snap.relations[relationKey('792', t.ownerId)];
      return !rel?.isAllied && !rel?.allianceType && !rel?.hasNonAggression;
    })!;
    mgr.handleMessage(host, {
      type: 'game:action',
      action: { type: 'LAUNCH_NUCLEAR_STRIKE', territoryId: foreignTerr.id },
    });
    assert.ok(host.last('action:feedback')?.toast);

    // Lower relation to <= -30 with INSULT before declaring war (game rule)
    for (let i = 0; i < 3; i += 1) {
      const curRel = mgr.getRoomWorldSnapshot(roomCode)!.relations[
        relationKey('792', foreignTerr.ownerId)
      ];
      if (curRel && curRel.score <= -30) break;
      mgr.handleMessage(host, {
        type: 'game:action',
        action: {
          type: 'DIPLOMATIC_ACTION',
          targetNationId: foreignTerr.ownerId,
          action: 'INSULT',
        },
      });
    }

    // Host declares war on foreign territory's owner, then runs trade raid cleanly
    mgr.handleMessage(host, {
      type: 'game:action',
      action: {
        type: 'CONFIRM_WAR_DECLARATION',
        targetNationId: foreignTerr.ownerId,
      },
    });
    const atWarSnap = mgr.getRoomWorldSnapshot(roomCode)!;
    assert.ok(atWarSnap.wars.length >= 1);

    mgr.handleMessage(host, {
      type: 'game:action',
      action: { type: 'RAID_ENEMY_TRADE_ROUTES' },
    });
    assert.ok(
      host.last('action:feedback')?.toast,
      'Trade raid in active war should return informative feedback'
    );

    // Invalid tactical order target is gracefully ignored
    mgr.handleMessage(host, {
      type: 'game:action',
      action: {
        type: 'APPLY_TACTICAL_ORDER',
        territoryId: foreignTerr.id,
        tactic: 'TURAN',
      },
    });
  } finally {
    mgr.dispose();
  }
});


