import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import type { ActiveWar, BottomDrawerTab, GameScreenState, IncomingDiplomaticOffer } from '../types/game';
import { useDiplomacyNotifications } from './useDiplomacyNotifications';

const win = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, { window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true });

const war = (id: string, participants: string[]): ActiveWar => ({
  id, name: id, attackerId: participants[0], defenderId: participants[1],
  attackers: [participants[0]], defenders: participants.slice(1),
  startedTick: 1, attackerWarScore: 0, casualtiesAttacker: 0, casualtiesDefender: 0,
});
const offer = (id: string) => ({ id } as IncomingDiplomaticOffer);

test('diplomacy badge tracks participants, offers, acknowledgement and campaign reset', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const wars = [war('ours', ['B', 'A']), war('other', ['B', 'C'])];
  const first = offer('one');
  const second = offer('two');
  const render = async (activeTab: BottomDrawerTab, screenState: GameScreenState, tick: number, queued: IncomingDiplomaticOffer[], current: IncomingDiplomaticOffer | null) => {
    // Keep the component identity stable across renders to exercise acknowledgement state.
    await act(async () => { root.render(<StableProbe activeTab={activeTab} screenState={screenState} tick={tick} queued={queued} current={current} />); });
    return container.textContent;
  };
  function StableProbe(p: { activeTab: BottomDrawerTab; screenState: GameScreenState; tick: number; queued: IncomingDiplomaticOffer[]; current: IncomingDiplomaticOffer | null }) {
    const state = useDiplomacyNotifications({ wars, playerNationId: 'A', screenState: p.screenState, gameMode: 'EMPIRES_1440', tick: p.tick, activeTab: p.activeTab, incomingDiplomaticOffer: p.current, incomingDiplomaticOffers: p.queued });
    return <span>{state.playerWars.length}:{state.diplomacyUnreadCount}</span>;
  }
  assert.equal(await render('NONE', 'PLAYING', 1, [first, second], first), '1:3');
  assert.equal(await render('DIPLOMACY', 'PLAYING', 1, [first, second], first), '1:1');
  assert.equal(await render('NONE', 'PLAYING', 2, [], first), '1:0');
  assert.equal(await render('NONE', 'PLAYING', 2, [], second), '1:1');
  assert.equal(await render('NONE', 'TITLE_MENU', 0, [], second), '1:2');
  await act(async () => root.unmount());
  container.remove();
});
