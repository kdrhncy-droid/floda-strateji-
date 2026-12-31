import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationRelevanceContext,
  isWorldNewsToastRelevant,
  selectImportantTickToast,
} from './notificationFilter';
import type { ActiveWar, DiplomaticRelation, Nation, Territory, WorldNewsEvent } from '../types/game';

function buildFixtureContext() {
  const nations = {
    TUR: { id: 'TUR', name: 'Osmanlı İmparatorluğu', flagCode: 'TUR', color: '#b91c1c' },
    HUN: { id: 'HUN', name: 'Macaristan', flagCode: 'HUN', color: '#2563eb' },
    VEN: { id: 'VEN', name: 'Venedik', flagCode: 'VEN', color: '#0ea5e9' },
    BRA: { id: 'BRA', name: 'Brezilya', flagCode: 'BRA', color: '#16a34a' },
    JAP: { id: 'JAP', name: 'Japonya', flagCode: 'JAP', color: '#dc2626' },
  } as unknown as Record<string, Nation>;

  const territories = {
    T1: { id: 'T1', ownerId: 'TUR', neighbors: ['T2'] },
    T2: { id: 'T2', ownerId: 'HUN', neighbors: ['T1'] },
    T3: { id: 'T3', ownerId: 'BRA', neighbors: [] },
    T4: { id: 'T4', ownerId: 'JAP', neighbors: [] },
  } as unknown as Record<string, Territory>;

  const wars = [
    { id: 'w1', attackerId: 'TUR', defenderId: 'VEN', attackers: ['TUR'], defenders: ['VEN'] },
  ] as unknown as ActiveWar[];

  const relations: Record<string, DiplomaticRelation> = {};

  return buildNotificationRelevanceContext({
    playerNationId: 'TUR',
    nations,
    territories,
    wars,
    relations,
  });
}

test('isWorldNewsToastRelevant filters distant AI wars/peaces and duplicate tech ribbons while keeping local/player events', () => {
  const ctx = buildFixtureContext();

  const distantWar: WorldNewsEvent = {
    id: 'w-far', tick: 10, dateStr: '10 Ocak 1444', type: 'WAR',
    title: 'Brezilya - Japonya Savaşı',
    description: 'Brezilya, Japonya devletine savaş ilan etti.',
  };
  assert.equal(isWorldNewsToastRelevant(distantWar, ctx), false);

  const duplicateTech: WorldNewsEvent = {
    id: 'tech-adv-10-TUR-mil_1', tick: 10, dateStr: '10 Ocak 1444', type: 'REFORM',
    title: 'Bilimsel Atılım: Osmanlı İmparatorluğu',
    description: 'Osmanlı İmparatorluğu yeni teknoloji açtı.',
  };
  assert.equal(isWorldNewsToastRelevant(duplicateTech, ctx), false);

  const neighborEvent: WorldNewsEvent = {
    id: 'w-hun', tick: 11, dateStr: '11 Ocak 1444', type: 'WAR',
    title: 'Macaristan Seferberliği',
    description: 'Komşumuz Macaristan sınıra kuvvet kaydırıyor.',
  };
  assert.equal(isWorldNewsToastRelevant(neighborEvent, ctx), true);

  const enemyPeace: WorldNewsEvent = {
    id: 'p-ven', tick: 12, dateStr: '12 Ocak 1444', type: 'PEACE',
    title: 'Venedik Barış Görüşmeleri',
    description: 'Venedik yeni ticaret şartları önerdi.',
  };
  assert.equal(isWorldNewsToastRelevant(enemyPeace, ctx), true);

  const foreignDefensePact: WorldNewsEvent = {
    id: 'pact-ai-1', tick: 13, dateStr: '13 Ocak 1444', type: 'COALITION',
    title: 'Bölgesel Savunma Paktı: Macaristan & Venedik',
    description: 'Macaristan ve Venedik savunma paktı imzaladı.',
  };
  assert.equal(isWorldNewsToastRelevant(foreignDefensePact, ctx), false);

  const foreignCoalitionPact: WorldNewsEvent = {
    id: 'coal-ai-1', tick: 14, dateStr: '14 Ocak 1444', type: 'COALITION',
    title: 'Koalisyon Paktı: Macaristan & Venedik',
    description: 'Ortak savunma paktı kuruldu.',
  };
  assert.equal(isWorldNewsToastRelevant(foreignCoalitionPact, ctx), false);

  const playerPact: WorldNewsEvent = {
    id: 'pact-player-1', tick: 15, dateStr: '15 Ocak 1444', type: 'COALITION',
    title: 'Bölgesel Savunma Paktı: Osmanlı İmparatorluğu & Macaristan',
    description: 'Osmanlı İmparatorluğu ve Macaristan savunma paktı imzaladı.',
  };
  assert.equal(isWorldNewsToastRelevant(playerPact, ctx), true);
});

test('selectImportantTickToast blocks distant foreign successions, prioritizes combat alerts, and coalesces queue bursts', () => {
  const ctx = buildFixtureContext();

  // Distant succession is suppressed
  assert.equal(
    selectImportantTickToast({
      toasts: ['Brezilya: Dom Pedro vefat etti (Doğal Nedenler) · Yeni hükümdar II. Joao.'],
      currentToast: null,
      context: ctx,
    }),
    null
  );

  // Direct neighbor succession stays visible
  const hunAlert = 'Macaristan: Kral Ladislaus vefat etti · Yeni hükümdar Hunyadi.';
  assert.equal(
    selectImportantTickToast({
      toasts: [hunAlert],
      currentToast: null,
      context: ctx,
    }),
    hunAlert
  );

  // High-priority war alert beats passive queue noise on same tick
  assert.equal(
    selectImportantTickToast({
      toasts: [
        'Bursa: Kışla (Sv. 2/5) inşası tamamlandı!',
        'DİKKAT: Venedik savaş sebebi hazırlığını tamamladı ve devletimize savaş ilan etti!',
        'Ankara: Çiftlik (Sv. 1/5) inşası tamamlandı!',
      ],
      currentToast: null,
      context: ctx,
    }),
    'DİKKAT: Venedik savaş sebebi hazırlığını tamamladı ve devletimize savaş ilan etti!'
  );

  // Multiple construction completions coalesce into one clean summary
  assert.equal(
    selectImportantTickToast({
      toasts: [
        'Bursa: Kışla (Sv. 2/5) inşası tamamlandı!',
        'Ankara: Çiftlik (Sv. 1/5) inşası tamamlandı!',
        'Konya: Pazar (Sv. 1/5) inşası tamamlandı!',
      ],
      currentToast: null,
      context: ctx,
    }),
    '3 eyalette bina inşası tamamlandı.'
  );

  // Identical active toast is not repeated
  assert.equal(
    selectImportantTickToast({
      toasts: ['Selanik savunması başarılı'],
      currentToast: 'Selanik savunması başarılı',
      context: ctx,
    }),
    null
  );

  // Routine battle/siege chatter does not overwrite an active toast
  assert.equal(
    selectImportantTickToast({
      toasts: ['Meydan Muharebesi (Şarık - Tahran Hattı): Ordumuz yolda karşılaştığı İran ordusunu bozguna uğrattı!'],
      currentToast: '1 şehirden 1.4B asker Tebriz hedefine sevk edildi!',
      context: ctx,
    }),
    null
  );

  // Routine low-signal mobile toast spam is suppressed even with no active toast
  assert.equal(
    selectImportantTickToast({
      toasts: [
        'Atina kuşatması başladı! (0/100)',
        'İzmir limanına varıldı; 12.0B asker Ege mevkiine açılıyor.',
        'Ricat rotası güncellendi; birlik Bursa güvenli şehrine yönlendiriliyor.',
        '🏛️ Medeniyet Mirası Hazır: "Merkezî İdare" (Kademe 2 · 450 Miras) açılabilir!',
        'Venedik ile geçici askerî geçiş izni sona erdi; dış birlikler kendi sınırlarına döndü.',
        'Fransa ile 5 yıllık ittifak süremiz doldu ve yüksek güvenle otomatik olarak +5 Yıl yenilendi.',
        'Macaristan ile ilişki geliştirme görevi tamamlandı (Güncel İlişki: +40).',
      ],
      currentToast: null,
      context: ctx,
    }),
    null
  );

  // Granular category preferences suppress only disabled categories
  assert.equal(
    selectImportantTickToast({
      toasts: ['Bursa: Kışla (Sv. 2/5) inşası tamamlandı!'],
      currentToast: null,
      context: ctx,
      prefs: { construction: false },
    }),
    null
  );
  assert.equal(
    selectImportantTickToast({
      toasts: ['DİKKAT: Venedik savaş ilan etti!'],
      currentToast: null,
      context: ctx,
      prefs: { war: false },
    }),
    null
  );
  assert.equal(
    selectImportantTickToast({
      toasts: ['Fransa ile yeni ittifak antlaşması imzalandı!'],
      currentToast: null,
      context: ctx,
      prefs: { diplomacy: false },
    }),
    null
  );
  assert.equal(
    selectImportantTickToast({
      toasts: ['Osmanlı İmparatorluğu hükümdarı vefat etti!'],
      currentToast: null,
      context: ctx,
      prefs: { succession: false },
    }),
    null
  );
  // Disabling war alerts must not swallow diplomatic pacts mentioning "saldırı"
  assert.equal(
    selectImportantTickToast({
      toasts: ['Macaristan ile Saldırmazlık Paktı imzalandı!'],
      currentToast: null,
      context: ctx,
      prefs: { war: false, diplomacy: true },
    }),
    'Macaristan ile Saldırmazlık Paktı imzalandı!'
  );
});

test('computeNotificationBadgeState handles 0, 1, >9 (9+), negative inputs, panel clear, and save-load recalculation without false +9', async () => {
  const { computeNotificationBadgeState } = await import('./notificationFilter');
  const { countUnreadNewsEvents } = await import('../engine/newsNotifications');

  // 0 notifications -> never displays a badge or +9
  const zero = computeNotificationBadgeState({ unreadNewsCount: 0, parchmentAlertCount: 0 });
  assert.equal(zero.hasNotifications, false);
  assert.equal(zero.totalCount, 0);
  assert.equal(zero.badgeText, '');

  // Defensive against negative numbers
  const neg = computeNotificationBadgeState({ unreadNewsCount: -3, parchmentAlertCount: -1 });
  assert.equal(neg.hasNotifications, false);
  assert.equal(neg.badgeText, '');

  // 1 unread notification
  const one = computeNotificationBadgeState({ unreadNewsCount: 1, parchmentAlertCount: 0 });
  assert.equal(one.hasNotifications, true);
  assert.equal(one.totalCount, 1);
  assert.equal(one.badgeText, '1');

  // Exact boundary 9 -> shows '9'
  const nine = computeNotificationBadgeState({ unreadNewsCount: 5, parchmentAlertCount: 4 });
  assert.equal(nine.totalCount, 9);
  assert.equal(nine.badgeText, '9');

  // More than 9 -> exact live count in HUD bell badge ('11'), compact rail label capped at '9+'
  const ten = computeNotificationBadgeState({ unreadNewsCount: 7, parchmentAlertCount: 4 });
  assert.equal(ten.totalCount, 11);
  assert.equal(ten.badgeText, '11');
  assert.equal(ten.cappedBadgeText, '9+');

  // Filtering distant notifications vs unread count & clearing when panel opens
  const ctx = buildFixtureContext();
  const events: WorldNewsEvent[] = [
    { id: 'n3', tick: 15, dateStr: '15 Ocak', type: 'WAR', title: 'Macaristan Sınır Krizi', description: 'Macaristan asker yığdı.' },
    { id: 'n2', tick: 14, dateStr: '14 Ocak', type: 'WAR', title: 'Brezilya - Japonya Savaşı', description: 'Uzak savaş.' },
    { id: 'n1', tick: 13, dateStr: '13 Ocak', type: 'PEACE', title: 'Venedik Barışı', description: 'Venedik barış istedi.' },
  ];
  const relevantEvents = events.filter((ev) => isWorldNewsToastRelevant(ev, ctx));
  assert.equal(relevantEvents.length, 2);

  // Before opening panel: 3 total unread
  assert.equal(countUnreadNewsEvents(events, null), 3);
  // After opening panel (lastSeenNewsId = newest event id): 0 unread -> badge clears
  const afterOpenUnread = countUnreadNewsEvents(events, events[0].id);
  assert.equal(afterOpenUnread, 0);
  const badgeAfterOpen = computeNotificationBadgeState({
    unreadNewsCount: afterOpenUnread,
    parchmentAlertCount: 0,
  });
  assert.equal(badgeAfterOpen.hasNotifications, false);
  assert.equal(badgeAfterOpen.badgeText, '');

  // After loading a save where lastSeenNewsId points to 'n1': exactly 2 newer events unread
  const afterSaveLoadUnread = countUnreadNewsEvents(events, 'n1');
  assert.equal(afterSaveLoadUnread, 2);
  const badgeAfterLoad = computeNotificationBadgeState({
    unreadNewsCount: afterSaveLoadUnread,
    parchmentAlertCount: 1,
  });
  assert.equal(badgeAfterLoad.totalCount, 3);
  assert.equal(badgeAfterLoad.badgeText, '3');
});
