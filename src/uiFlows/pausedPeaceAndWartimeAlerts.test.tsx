import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';

function ensureDom() {
  const g = globalThis as Record<string, unknown>;
  if (!g.__flodaAssetHooksReady) {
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
    if (regHooks) {
      regHooks({
        load(url, context, nextLoad) {
          if (/\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(url)) {
            return {
              format: 'module',
              shortCircuit: true,
              source: `export default ${JSON.stringify(url)};`,
            };
          }
          return nextLoad(url, context);
        },
      });
    }
    g.__flodaAssetHooksReady = true;
  }
  if (typeof globalThis.document !== 'undefined') return;
  const win = new Window({ url: 'http://localhost:3000/', width: 1280, height: 800 });
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
  Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true });
  Object.defineProperty(globalThis, 'SVGElement', { value: win.SVGElement, configurable: true });
  Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: win.localStorage, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: win.sessionStorage, configurable: true });
  Object.defineProperty(globalThis, 'Event', { value: win.Event, configurable: true });
  Object.defineProperty(globalThis, 'MouseEvent', { value: win.MouseEvent, configurable: true });
  Object.defineProperty(globalThis, 'KeyboardEvent', { value: win.KeyboardEvent, configurable: true });
  Object.defineProperty(globalThis, 'ResizeObserver', {
    value: win.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} },
    configurable: true,
  });
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    value: (cb: (t: number) => void) => setTimeout(() => cb(Date.now()), 0),
    configurable: true,
  });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', {
    value: (id: number) => clearTimeout(id),
    configurable: true,
  });
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
}

ensureDom();

const { initializeWorld2026 } = await import('../engine/worldBuilder');
const { relationKey } = await import('../engine/core/diplomacyHelpers');
const { evaluateDiplomaticProposal } = await import('../engine/diplomaticProposalEngine');
const { resolveWartimePactWarningText } = await import('../engine/actions/diplomacy/wartimePactWarning');
const { executeDiplomaticActionDomain } = await import('../engine/diplomacyAndWarActions');
const { useGameStore } = await import('../store/useGameStore');
const { useDiplomacyWarningStore } = await import('../store/useDiplomacyWarningStore');
const {
  DiplomacyWarWarningToast,
  DIPLOMACY_WAR_WARNING_DISMISS_MS,
} = await import('../components/hud/UnlockNotificationBanner');
const { DiplomaticProposalModal } = await import('../components/modals/diplomacy/DiplomaticProposalModal');
const { UnifiedWarAndPeaceModal } = await import('../components/modals/UnifiedWarAndPeaceModal');
const { APP_VERSION, VERSION_RELEASES } = await import('../data/versionAndChangelog');

function mkProv(
  id: string,
  ownerId: string,
  centroid: [number, number],
  neighbors: string[] = []
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    garrison: 4000,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
    population: 120,
    baseGdp: 50,
    resource: 'GRAIN',
    terrain: 'OVA',
    isCoastal: true,
    isCapital: true,
    unrest: 5,
    buildings: { tradeHub: 0, fortress: 0, supplyDepot: 0 },
    centroid,
    neighbors,
  } as unknown as Territory;
}

function mkNation(id: string, extra: Partial<Nation> = {}): Nation {
  return {
    id,
    name: `Devlet_${id}`,
    color: '#caa15a',
    treasury: 3000,
    manpower: 15000,
    stability: 75,
    inflation: 0,
    prestige: 10,
    aggressiveExpansion: 0,
    warExhaustion: 0,
    diplomacyPoints: 100,
    ideology: 'MONARCHY',
    stateReligion: 'ISLAM_SUNNI',
    unlockedTechs: [],
    isEliminated: false,
    capitalTerritoryId: `${id}_1`,
    ...extra,
  } as unknown as Nation;
}

function mkRel(a: string, b: string, score: number, extra: Partial<DiplomaticRelation> = {}): DiplomaticRelation {
  const [nationA, nationB] = a < b ? [a, b] : [b, a];
  return {
    nationA,
    nationB,
    score,
    isAllied: false,
    allianceType: null,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasEmbargo: false,
    hasMilitaryAccess: false,
    truceUntilTick: 0,
    ...extra,
  };
}

test('Wartime pact rejection returns diplomacyWarning across alliances, trade, and NAP when at war', () => {
  const nations = {
    P: mkNation('P', { name: 'Osmanlı' }),
    E: mkNation('E', { name: 'Macaristan' }),
    N: mkNation('N', { name: 'Venedik', stateReligion: 'CHRISTIAN_CATHOLIC' }),
  };
  const territories = {
    P_1: mkProv('P_1', 'P', [29, 41], ['E_1', 'N_1']),
    E_1: mkProv('E_1', 'E', [19, 47], ['P_1']),
    N_1: mkProv('N_1', 'N', [12, 45], ['P_1']),
  };
  const activeWar: ActiveWar = {
    id: 'w_1',
    name: 'Osmanlı - Macaristan Savaşı',
    attackerId: 'P',
    defenderId: 'E',
    attackers: ['P'],
    defenders: ['E'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  // Score +10 pushes DEFENSIVE_PACT into negative due to actor_at_war (-10) & religion/base
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('P', 'N')]: mkRel('P', 'N', 10),
    [relationKey('P', 'E')]: mkRel('P', 'E', -80),
  };

  const defEval = evaluateDiplomaticProposal({
    action: 'DEFENSIVE_PACT',
    actor: nations.P,
    peer: nations.N,
    nations,
    territories,
    relations,
    wars: [activeWar],
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(defEval.willAccept, false);
  assert.ok(defEval.factors.some((f) => f.id === 'actor_at_war' && f.delta < 0));
  const defWarn = resolveWartimePactWarningText(defEval, nations.N.name);
  assert.ok(defWarn && defWarn.includes('Şu anda savaştasınız'));

  const directDefPatch = executeDiplomaticActionDomain({
    targetNationId: 'N',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'P',
    totalPlayerGarrison: 4000,
    tick: 12,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [activeWar],
    newsEvents: [],
  });
  assert.ok(directDefPatch.diplomacyWarning?.includes('Şu anda savaştasınız'));

  const directOffAgainstEnemy = executeDiplomaticActionDomain({
    targetNationId: 'E',
    action: 'OFFENSIVE_PACT',
    playerNationId: 'P',
    totalPlayerGarrison: 4000,
    tick: 12,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [activeWar],
    newsEvents: [],
  });
  assert.ok(directOffAgainstEnemy.diplomacyWarning?.includes('Macaristan ile savaştasınız'));

  // Trade rejected purely when NOT at war must NOT trigger wartime warning
  const peacetimePatch = executeDiplomaticActionDomain({
    targetNationId: 'N',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'P',
    totalPlayerGarrison: 4000,
    tick: 12,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.equal(peacetimePatch.diplomacyWarning, undefined);
});

test('Store actions work immediately while paused (speed === 0) for peace & wartime diplomacy warnings', () => {
  const world = initializeWorld2026('WW2_1934');
  useDiplomacyWarningStore.getState().dismissWarning();
  const turkeyId = '792';
  const greeceId = '300';
  const bulgariaId = '100';

  const lowScoreWar: ActiveWar = {
    id: 'war_paused_test',
    name: 'Türkiye - Yunanistan Savaşı',
    attackerId: turkeyId,
    defenderId: greeceId,
    attackers: [turkeyId],
    defenders: [greeceId],
    startedTick: 10,
    attackerWarScore: 5,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  useGameStore.setState({
    screenState: 'PLAYING',
    speed: 0,
    tick: 25,
    gameMode: 'WW2_1934',
    playerNationId: turkeyId,
    nations: world.nations,
    territories: world.territories,
    relations: {
      ...world.relations,
      [relationKey(turkeyId, bulgariaId)]: mkRel(turkeyId, bulgariaId, 10),
    },
    wars: [lowScoreWar],
    activeWarModalId: lowScoreWar.id,
    toastMessage: null,
  });

  // 1. Paused white peace with low score keeps war modal open and explains requirement in toastMessage
  useGameStore.getState().resolvePeaceConference({
    warId: lowScoreWar.id,
    mode: 'WHITE_PEACE',
  });
  assert.equal(useGameStore.getState().activeWarModalId, lowScoreWar.id);
  assert.match(useGameStore.getState().toastMessage || '', /Savaş Skorunda en az \+25/);

  // 2. Paused wartime pact rejection populates useDiplomacyWarningStore
  useGameStore.getState().diplomaticAction(bulgariaId, 'OFFENSIVE_PACT');
  const warn = useDiplomacyWarningStore.getState().warning;
  assert.ok(warn && warn.text.includes('Şu anda savaştasınız'));

  // 3. Paused white peace with >= 25 score resolves war cleanly without advancing tick
  useGameStore.setState({
    wars: [{ ...lowScoreWar, attackerWarScore: 30 }],
  });
  useGameStore.getState().resolvePeaceConference({
    warId: lowScoreWar.id,
    mode: 'WHITE_PEACE',
  });
  assert.equal(useGameStore.getState().tick, 25);
  assert.equal(useGameStore.getState().wars.length, 0);
  assert.equal(useGameStore.getState().activeWarModalId, null);
});

test('UI: DiplomacyWarWarningToast uses top black-transparent + red styling at z-[95] and UnifiedWarAndPeaceModal shows inline feedback on paused click', async (t) => {
  ensureDom();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  useDiplomacyWarningStore.getState().dismissWarning();

  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;

  try {
    // 1. DiplomacyWarWarningToast rendering & auto-dismiss while paused
    let dismissed = 0;
    await act(async () => {
      root = createRoot(container);
      root.render(
        React.createElement(DiplomacyWarWarningToast, {
          warning: {
            id: 'w_toast_1',
            text: 'Şu anda savaştasınız! Venedik aktif savaşınız nedeniyle paktı kabul etmiyor.',
            createdAtMs: Date.now(),
          },
          onDismiss: () => {
            dismissed += 1;
          },
        })
      );
    });
    const toastEl = container.querySelector('[data-testid="diplomacy-war-warning-toast"]') as HTMLElement | null;
    assert.ok(toastEl);
    assert.ok(toastEl.className.includes('bg-black/75'));
    assert.ok(toastEl.className.includes('z-[95]'));
    assert.ok(toastEl.innerHTML.includes('text-rose-400'));
    assert.match(toastEl.textContent || '', /Şu anda savaştasınız!/);

    await act(async () => {
      t.mock.timers.tick(DIPLOMACY_WAR_WARNING_DISMISS_MS + 50);
    });
    assert.equal(dismissed, 1);

    // 2. DiplomaticProposalModal triggers wartime warning store when war blocks/rejects a pact
    const nations = {
      P: mkNation('P', { name: 'Osmanlı' }),
      E: mkNation('E', { name: 'Venedik' }),
    };
    const territories = {
      P_1: mkProv('P_1', 'P', [29, 41], ['E_1']),
      E_1: mkProv('E_1', 'E', [12, 45], ['P_1']),
    };
    const war: ActiveWar = {
      id: 'w_modal',
      name: 'Osmanlı - Venedik Savaşı',
      attackerId: 'P',
      defenderId: 'E',
      attackers: ['P'],
      defenders: ['E'],
      startedTick: 1,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };
    const evalActiveWar = evaluateDiplomaticProposal({
      action: 'DEFENSIVE_PACT',
      actor: nations.P,
      peer: nations.E,
      nations,
      territories,
      relations: { [relationKey('P', 'E')]: mkRel('P', 'E', -60) },
      wars: [war],
      gameMode: 'EMPIRES_1440',
    });

    useDiplomacyWarningStore.getState().dismissWarning();
    await act(async () => {
      root!.render(
        React.createElement(DiplomaticProposalModal, {
          isOpen: true,
          actorNation: nations.P,
          peerNation: nations.E,
          evaluation: evalActiveWar,
          onConfirm: () => {},
          onClose: () => {},
        })
      );
    });
    assert.ok(
      useDiplomacyWarningStore.getState().warning?.text.includes('Şu anda Venedik ile savaştasınız'),
      'Opening a war-blocked proposal must immediately trigger the wartime alert banner'
    );

    // 3. UnifiedWarAndPeaceModal renders clickable locked peace buttons & inline feedback ribbon
    const requests: string[] = [];
    await act(async () => {
      root!.render(
        React.createElement(UnifiedWarAndPeaceModal, {
          war,
          playerWars: [war],
          playerNationId: 'P',
          nations,
          territories,
          relations: { [relationKey('P', 'E')]: mkRel('P', 'E', -60) },
          movements: [],
          tick: 5,
          gameMode: 'EMPIRES_1440',
          onSelectWar: () => {},
          onCallAllyToWar: () => {},
          onResolvePeaceConference: (req) => {
            requests.push(req.mode);
          },
          onClose: () => {},
          toastMessage: 'Savaş ilan edildikten hemen sonra barış yapılamaz!',
          onDismissToast: () => {},
        })
      );
    });

    const inlineFeedback = container.querySelector('[data-testid="war-modal-inline-feedback"]');
    assert.ok(inlineFeedback);
    assert.match(inlineFeedback.textContent || '', /Savaş ilan edildikten hemen sonra/);

    const signBtn = container.querySelector('[data-testid="peace-sign-demands-btn"]') as HTMLButtonElement;
    const whiteBtn = container.querySelector('[data-testid="peace-white-peace-btn"]') as HTMLButtonElement;
    assert.equal(signBtn.disabled, false);
    assert.equal(whiteBtn.disabled, false);
    assert.equal(signBtn.getAttribute('aria-disabled'), 'true');
    assert.equal(whiteBtn.getAttribute('aria-disabled'), 'true');

    await act(async () => {
      whiteBtn.click();
      signBtn.click();
    });
    assert.deepEqual(requests, ['WHITE_PEACE', 'PEACE_DEMANDS']);
  } finally {
    t.mock.timers.reset();
    await act(async () => {
      root?.unmount();
    });
    container.remove();
  }
});

test('Version metadata and changelog are updated to v1.11.9', () => {
  assert.equal(APP_VERSION, '1.11.9');
  assert.equal(VERSION_RELEASES[0]?.version, '1.11.9');
  assert.equal(VERSION_RELEASES[0]?.isCurrent, true);
  assert.equal(VERSION_RELEASES[1]?.isCurrent, false);
});
