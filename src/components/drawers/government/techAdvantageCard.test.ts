import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Nation, TechAdvantageId } from '../../../types/game';

// Bileşen .jpg sanat dosyalarını import ediyor; Node bu uzantıyı çözemez.
// E2E akışlarındaki gibi statik varlık kancası kurup modülü sonra yüklüyoruz.
function installAssetLoaderHook(): void {
  const regHooks = (
    nodeModule as unknown as {
      registerHooks?: (hooks: {
        load: (
          url: string,
          context: unknown,
          nextLoad: (u: string, c: unknown) => unknown
        ) => unknown;
      }) => void;
    }
  ).registerHooks;
  if (!regHooks) return;
  regHooks({
    load(url, context, nextLoad) {
      if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
        return { format: 'module', shortCircuit: true, source: 'export default "";' };
      }
      return nextLoad(url, context);
    },
  });
}

installAssetLoaderHook();
const { TechAdvantagesSection } = await import('./TechAdvantagesSection');
const { TECH_ADVANTAGES } = await import('../../../engine/researchAndAdvantagesEngine');

/**
 * v1.7.12+ — Medeniyet Avantajları görsel yenilemesinin sözleşmesi.
 *
 * Eski tasarım her avantaj için 5 küçük kare fotoğraf basıyordu (12 × 5 = 60 pul
 * boyutunda görsel). Yeni tasarım: aile grubu başlığı, tek büyük kademe amblemi,
 * 5 kademelik ray ve tek dokunuşluk yükseltme düğmesi. Bu test, E2E akışlarının
 * kullandığı data-testid sözleşmesini ve kademe etiketlerinin motor değerleriyle
 * birebir eşleştiğini koruma altına alır.
 */

function renderNation(
  techAdvantages: Partial<Record<TechAdvantageId, number>>,
  points = 0
): string {
  const playerNation = {
    id: '792',
    name: 'Osmanlı İmparatorluğu',
    techAdvantages,
    techAdvantagePoints: points,
  } as unknown as Nation;

  return renderToStaticMarkup(
    React.createElement(TechAdvantagesSection, {
      playerNation,
      onUpgradeTechAdvantage: () => {},
    })
  );
}

test('18 avantaj kartı ve 4 aile grubu render edilir', () => {
  const html = renderNation({});

  assert.equal(TECH_ADVANTAGES.length, 18, 'Motor tanımında 18 medeniyet avantajı bulunmalı');
  const cardCount = (html.match(/data-testid="tech-advantage-card-/g) || []).length;
  assert.equal(cardCount, TECH_ADVANTAGES.length, 'Tüm 18 medeniyet avantajı kartı render edilmeli');
  for (const adv of TECH_ADVANTAGES) {
    assert.ok(
      html.includes(`data-testid="tech-advantage-card-${adv.id}"`),
      `Avantaj kartı eksik: ${adv.id}`
    );
  }

  for (const familyLabel of ['İktisat', 'Ordu', 'Divan', 'İlim']) {
    assert.ok(html.includes(familyLabel), `Aile başlığı eksik: ${familyLabel}`);
  }
  assert.ok(html.includes('data-testid="tech-advantages-section"'));
  assert.ok(html.includes('data-testid="tech-advantage-points-counter"'));
});

test('her kartta kademe rayı maksimum kademe sayısı kadar pip içerir', () => {
  const html = renderNation({ TAX_PRODUCTION: 2 });

  for (let tier = 1; tier <= 5; tier++) {
    assert.ok(
      html.includes(`data-testid="advantage-tile-TAX_PRODUCTION-${tier}"`),
      `TAX_PRODUCTION kademe ${tier} pip'i eksik`
    );
  }
  assert.ok(
    !html.includes('data-testid="advantage-tile-TAX_PRODUCTION-6"'),
    'Maksimum kademe 5 — 6. pip basılmamalı'
  );
});

test('puan varsa sadece yükseltilebilir avantaj için buton çıkar, maksimumda "Azami" yazar', () => {
  const html = renderNation({ SIEGE_SPEED: 5, TAX_PRODUCTION: 1 }, 3);

  assert.ok(
    html.includes('data-testid="upgrade-advantage-btn-SIEGE_SPEED"'),
    'Maksimumdaki avantaj için de testid bulunmalı (E2E seçicileri kırılmasın)'
  );
  assert.ok(html.includes('Azami'), 'Maksimum kademede "Azami" etiketi gösterilmeli');
  assert.ok(
    html.includes('data-testid="upgrade-advantage-btn-TAX_PRODUCTION"'),
    'Puan varken yükseltilebilir avantaj butonu basılmalı'
  );
});

test('puan yoksa yükseltme butonu basılmaz (hayalet tıklama olmaz)', () => {
  const html = renderNation({ TAX_PRODUCTION: 1 }, 0);
  assert.ok(!html.includes('data-testid="upgrade-advantage-btn-TAX_PRODUCTION"'));
});

test('kademe kazanç etiketleri motor değerleriyle birebir aynı', () => {
  const html = renderNation({
    ARMY_DISCIPLINE: 1,
    SIEGE_SPEED: 1,
    MANPOWER_GROWTH: 1,
    ASSIMILATION_SPEED: 1,
    RESEARCH_CAP: 1,
  });

  for (const badge of ['+%3.5', '+%8', '+%6', '+%12', '+18']) {
    assert.ok(html.includes(badge), `Kademe etiketi eksik: ${badge}`);
  }
});

test('kilitli avantaj "Kilitli" olarak işaretlenir ve sıradaki kazanç gösterilir', () => {
  const html = renderNation({ MANPOWER_GROWTH: 0 });
  assert.ok(html.includes('Kilitli'));
  assert.ok(html.includes('sonraki'));
});
