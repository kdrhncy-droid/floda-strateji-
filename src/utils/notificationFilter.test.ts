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
});
