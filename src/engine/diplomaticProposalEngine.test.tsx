import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React from 'react';
import { Window } from 'happy-dom';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DiplomaticRelation, Nation, Territory } from '../types/game';
import { relationKey } from './core/diplomacyHelpers';
import { evaluateDiplomaticProposal } from './diplomaticProposalEngine';
import { executeDiplomaticActionDomain } from './diplomacyAndWarActions';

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

function mkProv(
  id: string,
  ownerId: string,
  centroid: [number, number],
  isCoastal = false,
  neighbors: string[] = [],
  garrison = 4000
): Territory {
  return {
    id,
    name: id,
    ownerId,
    coreOwnerId: ownerId,
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    population: 120,
    baseGdp: 50,
    resource: 'GRAIN',
    terrain: 'OVA',
    isCoastal,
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

function mkRel(
  a: string,
  b: string,
  score: number,
  extra: Partial<DiplomaticRelation> = {}
): DiplomaticRelation {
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

test('Acceptance bar drops to 0% with explicit blocker when target nation already has an active alliance', () => {
  const nations = {
    P: mkNation('P'),
    T: mkNation('T', { name: 'Venedik' }),
    X: mkNation('X', { name: 'Avusturya' }),
  };
  const territories = {
    P_1: mkProv('P_1', 'P', [29, 41], true, ['T_1']),
    T_1: mkProv('T_1', 'T', [30, 41], true, ['P_1', 'X_1']),
    X_1: mkProv('X_1', 'X', [31, 41], true, ['T_1']),
  };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('P', 'T')]: mkRel('P', 'T', 85),
    [relationKey('T', 'X')]: mkRel('T', 'X', 70, {
      isAllied: true,
      allianceType: 'DEFENSIVE',
    }),
  };

  const res = evaluateDiplomaticProposal({
    action: 'DEFENSIVE_PACT',
    actor: nations.P,
    peer: nations.T,
    nations,
    territories,
    relations,
    wars: [],
    gameMode: 'EMPIRES_1440',
  });

  assert.equal(res.acceptancePct, 0);
  assert.equal(res.willAccept, false);
  assert.ok(
    res.hardBlockers.some((b) => b.id === 'peer_alliance_quota'),
    'Must report peer alliance quota hard blocker'
  );
  assert.match(res.hardBlockers[0].detail, /Avusturya/);

  // Engine execution agrees 1-to-1 and rejects
  const patch = executeDiplomaticActionDomain({
    targetNationId: 'T',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'P',
    totalPlayerGarrison: 4000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.equal(patch.relations, undefined);
  assert.match(patch.toast || '', /Avusturya/);
});

test('High Aggressive Expansion, long distance, and different religion push defensive pact below 50%, while good relations & same religion push >= 50%', () => {
  const territories = {
    P_1: mkProv('P_1', 'P', [29, 41], false, []),
    DIST_1: mkProv('DIST_1', 'DIST', [0, 50], false, []), // ~25° distant theater (-14 landlocked)
    NEAR_1: mkProv('NEAR_1', 'NEAR', [30, 41], false, ['P_1']),
  };
  territories.P_1.neighbors = ['NEAR_1'];

  const highAePlayer = mkNation('P', {
    aggressiveExpansion: 75,
    stateReligion: 'ISLAM_SUNNI',
    ideology: 'MONARCHY',
  });
  const distantDiffReligion = mkNation('DIST', {
    name: 'Uzak Krallık',
    stateReligion: 'CHRISTIAN_CATHOLIC',
    ideology: 'MONARCHY',
  });
  const nearSameReligion = mkNation('NEAR', {
    name: 'Yakın Beylik',
    stateReligion: 'ISLAM_SUNNI',
    ideology: 'MONARCHY',
  });

  const nations = {
    P: highAePlayer,
    DIST: distantDiffReligion,
    NEAR: nearSameReligion,
  };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('P', 'DIST')]: mkRel('P', 'DIST', 40),
    [relationKey('P', 'NEAR')]: mkRel('P', 'NEAR', 35),
  };

  // Distant + Different Religion + AE 75 -> Base -25, Rel +40, Dist -14, AE -32, Relg -8 => -39 => 11%
  const rejectedEval = evaluateDiplomaticProposal({
    action: 'DEFENSIVE_PACT',
    actor: highAePlayer,
    peer: distantDiffReligion,
    nations,
    territories,
    relations,
    wars: [],
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(rejectedEval.willAccept, false);
  assert.ok(rejectedEval.acceptancePct < 50);
  assert.ok(rejectedEval.factors.some((f) => f.id === 'ae' && f.delta < 0));
  assert.ok(rejectedEval.factors.some((f) => f.id === 'distance' && f.delta < 0));
  assert.ok(rejectedEval.factors.some((f) => f.id === 'religion' && f.delta < 0));

  // Same player with AE 0 + Neighbor + Same Religion -> Base -25, Rel +35, Neighbor +12, Same Religion +10 => +32 => 82%
  const calmPlayer = mkNation('P', {
    aggressiveExpansion: 0,
    stateReligion: 'ISLAM_SUNNI',
  });
  const acceptedEval = evaluateDiplomaticProposal({
    action: 'DEFENSIVE_PACT',
    actor: calmPlayer,
    peer: nearSameReligion,
    nations: { ...nations, P: calmPlayer },
    territories,
    relations,
    wars: [],
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(acceptedEval.willAccept, true);
  assert.ok(acceptedEval.acceptancePct >= 50);
  assert.ok(acceptedEval.factors.some((f) => f.id === 'religion' && f.delta > 0));
  assert.ok(acceptedEval.factors.some((f) => f.id === 'distance' && f.delta > 0));

  // Verify 1-to-1 engine acceptance
  const acceptPatch = executeDiplomaticActionDomain({
    targetNationId: 'NEAR',
    action: 'DEFENSIVE_PACT',
    playerNationId: 'P',
    totalPlayerGarrison: 4000,
    tick: 15,
    gameMode: 'EMPIRES_1440',
    nations: { ...nations, P: calmPlayer },
    territories,
    relations,
    wars: [],
    newsEvents: [],
  });
  assert.equal(acceptPatch.relations?.[relationKey('P', 'NEAR')]?.isAllied, true);
});

test('Trade proposal reflects 50% threshold cleanly and works in modern 2026 mode with both religion and ideology factors', () => {
  const nations = {
    P: mkNation('P', {
      ideology: 'DEMOCRACY',
      stateReligion: 'ISLAM_SUNNI',
      aggressiveExpansion: 0,
    }),
    T: mkNation('T', {
      ideology: 'DEMOCRACY',
      stateReligion: 'ISLAM_SUNNI',
    }),
  };
  const territories = {
    P_1: mkProv('P_1', 'P', [29, 41], true, ['T_1']),
    T_1: mkProv('T_1', 'T', [30, 41], true, ['P_1']),
  };

  const friendlyTrade = evaluateDiplomaticProposal({
    action: 'TRADE',
    actor: nations.P,
    peer: nations.T,
    nations,
    territories,
    relations: { [relationKey('P', 'T')]: mkRel('P', 'T', 10) },
    wars: [],
    gameMode: 'STANDARD_2026',
  });
  assert.equal(friendlyTrade.willAccept, true);
  assert.ok(friendlyTrade.acceptancePct >= 50);
  assert.ok(friendlyTrade.factors.some((f) => f.id === 'religion' && f.delta > 0));
  assert.ok(friendlyTrade.factors.some((f) => f.id === 'ideology' && f.delta > 0));

  const hostileTrade = evaluateDiplomaticProposal({
    action: 'TRADE',
    actor: nations.P,
    peer: nations.T,
    nations,
    territories,
    relations: { [relationKey('P', 'T')]: mkRel('P', 'T', -40) },
    wars: [],
    gameMode: 'STANDARD_2026',
  });
  assert.equal(hostileTrade.willAccept, false);
  assert.ok(hostileTrade.acceptancePct < 50);
});

test('UI Flow: Clicking Savunma in NationDiplomacyModal opens DiplomaticProposalModal with 0-100% bar, holding/tapping reveals reasons, and submitting an accepted proposal calls onDiplomaticAction', async () => {
  const win = new Window({ url: 'http://localhost:3000/', width: 1280, height: 800 });
  win.document.body.innerHTML = '<div id="root"></div>';

  const g = globalThis as Record<string, unknown>;
  const savedKeys = [
    'window',
    'document',
    'navigator',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLButtonElement',
    'SVGElement',
    'Node',
    'Event',
    'MouseEvent',
    'KeyboardEvent',
    'CustomEvent',
    'PointerEvent',
    'ResizeObserver',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'IS_REACT_ACT_ENVIRONMENT',
  ];
  const savedDescriptors = new Map<string, PropertyDescriptor | undefined>();
  for (const key of savedKeys) {
    savedDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }

  const defineGlobal = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  };

  defineGlobal('window', win);
  defineGlobal('document', win.document);
  defineGlobal('navigator', win.navigator);
  defineGlobal('HTMLElement', win.HTMLElement);
  defineGlobal('HTMLInputElement', win.HTMLInputElement);
  defineGlobal('HTMLButtonElement', win.HTMLButtonElement);
  defineGlobal('SVGElement', win.SVGElement);
  defineGlobal('Node', win.Node);
  defineGlobal('Event', win.Event);
  defineGlobal('MouseEvent', win.MouseEvent);
  defineGlobal('KeyboardEvent', win.KeyboardEvent);
  defineGlobal('CustomEvent', win.CustomEvent);
  defineGlobal('PointerEvent', win.MouseEvent);
  defineGlobal(
    'ResizeObserver',
    win.ResizeObserver ||
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
  );
  defineGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
    setTimeout(() => cb(Date.now()), 0) as unknown as number
  );
  defineGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  defineGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  const canvasProto = win.HTMLCanvasElement?.prototype as unknown as {
    getContext?: () => unknown;
  };
  if (canvasProto) {
    const noop = () => {};
    const gradientStub = { addColorStop: noop };
    const ctxStub = new Proxy(
      {
        measureText: () => ({ width: 24 }),
        createLinearGradient: () => gradientStub,
        createRadialGradient: () => gradientStub,
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop as keyof typeof target];
          return noop;
        },
        set() {
          return true;
        },
      }
    );
    canvasProto.getContext = () => ctxStub;
  }

  const container = win.document.getElementById('root') as unknown as HTMLElement;
  const root = createRoot(container);
  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );

  try {
    const nations = {
      P: mkNation('P', { name: 'Osmanlı', aggressiveExpansion: 50 }),
      T: mkNation('T', { name: 'Macaristan', stateReligion: 'CHRISTIAN_CATHOLIC' }),
    };
    const territories = {
      P_1: mkProv('P_1', 'P', [29, 41], true, ['T_1']),
      T_1: mkProv('T_1', 'T', [20, 47], false, ['P_1']),
    };
    const relations = {
      [relationKey('P', 'T')]: mkRel('P', 'T', 10),
    };
    const dispatched: Array<{ target: string; action: string }> = [];

    await act(async () => {
      root.render(
        React.createElement(NationDiplomacyModal, {
          isOpen: true,
          inspectedNationId: 'T',
          initialTab: 'OVERVIEW',
          playerNationId: 'P',
          nations,
          territories,
          relations,
          wars: [],
          movements: [],
          tick: 25,
          gameMode: 'EMPIRES_1440',
          toastMessage: 'Elçi heyeti gönderildi.',
          onDismissToast: () => {},
          onClose: () => {},
          onSelectInspectedNation: () => {},
          onSelectTerritory: () => {},
          onSetActiveTab: () => {},
          onDiplomaticAction: (target, action) => {
            dispatched.push({ target, action });
          },
          onPeaceDeal: () => {},
        })
      );
    });

    // Inline feedback banner is visible inside NationDiplomacyModal
    const inlineFeedback = win.document.querySelector(
      '[data-testid="nation-modal-inline-feedback"]'
    );
    assert.ok(inlineFeedback, 'Inline feedback banner must be visible inside NationDiplomacyModal');
    assert.match(inlineFeedback.textContent || '', /Elçi heyeti gönderildi/);

    // Click "Savunma" button -> opens DiplomaticProposalModal without dispatching immediately
    const buttons = Array.from(win.document.querySelectorAll('button'));
    const savunmaBtn = buttons.find((b) => (b.textContent || '').trim() === 'Savunma');
    assert.ok(savunmaBtn, 'Savunma button must exist');

    await act(async () => {
      savunmaBtn.click();
    });

    assert.equal(dispatched.length, 0, 'Clicking pact button must open Proposal HUD first');
    const proposalModal = win.document.querySelector(
      '[data-testid="diplomatic-proposal-modal"]'
    );
    assert.ok(proposalModal, 'DiplomaticProposalModal must open on top');

    // Breakdown starts collapsed, then reveals when clicking/holding the acceptance bar
    assert.equal(
      win.document.querySelector('[data-testid="proposal-acceptance-breakdown"]'),
      null
    );
    const barBtn = win.document.querySelector(
      '[data-testid="proposal-acceptance-bar"]'
    ) as unknown as HTMLButtonElement | null;
    assert.ok(barBtn, 'Acceptance percentage bar must render');

    await act(async () => {
      barBtn.click();
    });

    const breakdown = win.document.querySelector(
      '[data-testid="proposal-acceptance-breakdown"]'
    );
    assert.ok(breakdown, 'Breakdown panel must open when holding/tapping the acceptance bar');
    assert.match(breakdown.textContent || '', /Agresif Genişleme/);
    assert.match(breakdown.textContent || '', /Farklı Din Dünyası/);

    // Close rejected Savunma modal and test accepted Trade proposal
    const closeProposalBtn = win.document.querySelector(
      '[data-testid="proposal-cancel-btn"]'
    ) as unknown as HTMLButtonElement | null;
    assert.ok(closeProposalBtn, 'Proposal modal close button must exist');
    await act(async () => {
      closeProposalBtn.click();
    });

    // Re-render with high relation + 0 AE so Trade is >= 50% and confirmable
    await act(async () => {
      root.render(
        React.createElement(NationDiplomacyModal, {
          isOpen: true,
          inspectedNationId: 'T',
          initialTab: 'OVERVIEW',
          playerNationId: 'P',
          nations: {
            ...nations,
            P: mkNation('P', { name: 'Osmanlı', aggressiveExpansion: 0 }),
          },
          territories,
          relations: {
            [relationKey('P', 'T')]: mkRel('P', 'T', 45),
          },
          wars: [],
          movements: [],
          tick: 25,
          gameMode: 'EMPIRES_1440',
          toastMessage: null,
          onDismissToast: () => {},
          onClose: () => {},
          onSelectInspectedNation: () => {},
          onSelectTerritory: () => {},
          onSetActiveTab: () => {},
          onDiplomaticAction: (target, action) => {
            dispatched.push({ target, action });
          },
          onPeaceDeal: () => {},
        })
      );
    });

    const tradeBtn = Array.from(win.document.querySelectorAll('button')).find(
      (b) => (b.textContent || '').trim() === 'Ticaret'
    );
    assert.ok(tradeBtn, 'Ticaret button must exist');
    await act(async () => {
      tradeBtn.click();
    });

    const submitBtn = win.document.querySelector(
      '[data-testid="proposal-submit-btn"]'
    ) as unknown as HTMLButtonElement | null;
    assert.ok(submitBtn, 'Proposal submit CTA must exist');
    await act(async () => {
      submitBtn.click();
    });

    assert.equal(dispatched.length, 1, 'Confirming an accepted proposal must call onDiplomaticAction');
    assert.deepEqual(dispatched[0], { target: 'T', action: 'TRADE' });
  } finally {
    await act(async () => {
      root.unmount();
    });
    for (const key of savedKeys) {
      const desc = savedDescriptors.get(key);
      if (desc) {
        Object.defineProperty(globalThis, key, desc);
      } else {
        delete g[key];
      }
    }
  }
});
