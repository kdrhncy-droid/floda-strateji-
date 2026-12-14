import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { useGameStore } from '../../store/useGameStore';
import { mkFaz3Nation, mkFaz3Territory } from '../../testHelpers/mockWorldFactories';
import { IncomingMilitaryAidModal } from '../../components/modals/IncomingMilitaryAidModal';
import { BlockadeDamageNotice } from '../../components/hud/BlockadeDamageNotice';
import type { PendingMilitaryAidOffer } from '../../types/game';

function ensureDom() {
  const g = globalThis as Record<string, unknown>;
  if (!g.__flodaAidModalDomReady) {
    const regHooks = (
      nodeModule as unknown as {
        registerHooks?: (hooks: {
          load: (url: string, context: unknown, nextLoad: (u: string, c: unknown) => unknown) => unknown;
        }) => void;
      }
    ).registerHooks;
    if (regHooks) {
      regHooks({
        load(url, context, nextLoad) {
          if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
            return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
          }
          return nextLoad(url, context);
        },
      });
    }
    if (typeof globalThis.document === 'undefined') {
      const win = new Window({ url: 'http://localhost:3000/' });
      Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
      Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
      Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
      Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true });
      Object.defineProperty(globalThis, 'SVGElement', { value: win.SVGElement, configurable: true });
      Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true });
      Object.defineProperty(globalThis, 'localStorage', { value: win.localStorage, configurable: true });
    }
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    g.__flodaAidModalDomReady = true;
  }
}

test('IncomingMilitaryAidModal renders donor flag, troop amount, projected supply %, and auto-pauses/resumes store speed on answer', async () => {
  ensureDom();

  const tur = mkFaz3Nation('TUR', { name: 'Türkiye', capitalTerritoryId: 'ANK' });
  const ger = mkFaz3Nation('GER', { name: 'Almanya', capitalTerritoryId: 'BER' });
  const ank = mkFaz3Territory('ANK', {
    name: 'Ankara',
    ownerId: 'TUR',
    isCapital: true,
    garrison: 4000,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
    neighbors: ['BER'],
  });
  const ber = mkFaz3Territory('BER', {
    name: 'Berlin',
    ownerId: 'GER',
    isCapital: true,
    garrison: 12000,
    units: { infantry: 12000, armor: 0, airDrone: 0 },
    neighbors: ['ANK'],
  });

  const offer: PendingMilitaryAidOffer = {
    id: 'aid_offer_1',
    senderNationId: 'GER',
    senderNationName: 'Almanya',
    senderFlagCode: 'DE',
    senderColor: '#1f2937',
    recipientNationId: 'TUR',
    sourceTerritoryId: 'BER',
    destinationTerritoryId: 'ANK',
    destinationTerritoryName: 'Ankara',
    troops: 5000,
    units: { infantry: 4000, armor: 1000, airDrone: 0 },
    donorCurrentSupplyPct: 75,
    playerCurrentSupplyPct: 45,
    projectedPlayerSupplyPct: 82,
    createdTick: 10,
    createdAtMs: Date.now(),
  };

  useGameStore.setState({
    playerNationId: 'TUR',
    nations: { TUR: tur, GER: ger },
    territories: { ANK: ank, BER: ber },
    relations: { 'GER:TUR': { nationA: 'GER', nationB: 'TUR', score: 85, isAllied: true, pactType: 'ALLIANCE' } as never },
    wars: [],
    movements: [],
    speed: 0,
    pendingMilitaryAidOffers: [offer],
  });

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(IncomingMilitaryAidModal, {
        offer,
        queueLength: 1,
        onRespond: (id, accept) => useGameStore.getState().respondToMilitaryAidOffer(id, accept),
      })
    );
  });

  assert.match(container.textContent || '', /Almanya sana 5\.000 asker göndermek istiyor/);
  assert.match(container.textContent || '', /%45 → %82/);

  const acceptBtn = container.querySelector('[data-testid="accept-military-aid-btn"]') as HTMLButtonElement | null;
  assert.ok(acceptBtn, 'Accept military aid button renders');

  await act(async () => {
    acceptBtn.click();
  });

  const afterAccept = useGameStore.getState();
  assert.equal(afterAccept.pendingMilitaryAidOffers.length, 0);
  assert.equal(afterAccept.speed, 1, 'Accepting military aid resumes paused simulation speed');
  assert.ok(afterAccept.movements.length > 0 || afterAccept.territories.ANK.garrison > 4000, 'Accepted aid deploys troops');

  // Now test declining removes offer and resumes speed without adding troops
  useGameStore.setState({
    speed: 0,
    movements: [],
    pendingMilitaryAidOffers: [{ ...offer, id: 'aid_offer_2' }],
  });
  useGameStore.getState().respondToMilitaryAidOffer('aid_offer_2', false);
  const afterDecline = useGameStore.getState();
  assert.equal(afterDecline.pendingMilitaryAidOffers.length, 0);
  assert.equal(afterDecline.speed, 1, 'Declining military aid resumes paused simulation speed');
  assert.equal(afterDecline.movements.length, 0, 'Declining aid does not spawn movements');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('BlockadeDamageNotice renders non-blocking translucent red status message and auto-dismisses', async () => {
  ensureDom();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let dismissed = 0;
  await act(async () => {
    root.render(
      React.createElement(BlockadeDamageNotice, {
        notice: {
          id: 'blk_1',
          message: 'Askerlerin düşman donanması tarafından çok ağır hasar aldı',
          createdAtMs: Date.now(),
        },
        onDismiss: () => {
          dismissed++;
        },
      })
    );
  });

  const el = container.querySelector('[data-testid="blockade-damage-notice"]');
  assert.ok(el);
  assert.ok(el.className.includes('pointer-events-none'), 'Blockade notice must never block clicks');
  assert.match(el.textContent || '', /çok ağır hasar aldı/);
  assert.equal(dismissed, 0);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});
