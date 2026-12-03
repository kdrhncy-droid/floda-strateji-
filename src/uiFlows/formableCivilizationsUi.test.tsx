import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';

let bootstrapped = false;
function ensureHappyDomInstalled(): void {
  if (bootstrapped) return;
  const g = globalThis as Record<string, unknown>;
  const win = new Window({ url: 'http://localhost:3000/', width: 1024, height: 720 });
  g.window = win;
  g.document = win.document;
  Object.defineProperty(g, 'navigator', {
    value: win.navigator,
    configurable: true,
    writable: true,
  });
  g.HTMLElement = win.HTMLElement;
  g.HTMLInputElement = win.HTMLInputElement;
  g.HTMLButtonElement = win.HTMLButtonElement;
  g.HTMLSelectElement = win.HTMLSelectElement;
  g.SVGElement = win.SVGElement;
  g.Node = win.Node;
  g.Event = win.Event;
  g.MouseEvent = win.MouseEvent;
  g.KeyboardEvent = win.KeyboardEvent;
  g.CustomEvent = win.CustomEvent;
  g.ResizeObserver =
    win.ResizeObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  g.requestAnimationFrame = (cb: FrameRequestCallback) =>
    setTimeout(() => cb(Date.now()), 0) as unknown as number;
  g.cancelAnimationFrame = (id: number) => clearTimeout(id);
  g.IS_REACT_ACT_ENVIRONMENT = true;

  // Stub 2D canvas context for flag badges inside happy-dom
  const proto = (win.HTMLCanvasElement as unknown as { prototype: Record<string, unknown> })?.prototype;
  if (proto) {
    proto.getContext = () =>
      new Proxy(
        {
          measureText: () => ({ width: 20 }),
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} }),
          getImageData: () => ({ data: new Uint8ClampedArray(4) }),
        },
        {
          get(target, prop) {
            if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
            return () => {};
          },
        }
      );
  }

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
  if (typeof regHooks === 'function') {
    regHooks({
      load(url, context, nextLoad) {
        if (/\.(png|jpe?g|webp|svg|mp3|ogg|wav)$/i.test(url)) {
          return { format: 'module', shortCircuit: true, source: 'export default "";' };
        }
        return nextLoad(url, context);
      },
    });
  }
  bootstrapped = true;
}

function mount(element: React.ReactElement): {
  container: HTMLElement;
  unmount: () => void;
} {
  ensureHappyDomInstalled();
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;
  act(() => {
    root = createRoot(container);
    root.render(element);
  });
  return {
    container,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      container.remove();
    },
  };
}

test('NationDiplomacyModal Formables tab renders historical civilizations and fires Haritada Göster with exact territory IDs', async () => {
  ensureHappyDomInstalled();
  const { initializeWorld2026 } = await import('../engine/worldBuilder');
  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );
  const { FORMABLE_CIVILIZATIONS } = await import('../data/world2026Data');

  const world = initializeWorld2026('EMPIRES_1440');
  let shownIds: string[] = [];
  let shownLabel = '';

  const mounted = mount(
    React.createElement(NationDiplomacyModal, {
      isOpen: true,
      inspectedNationId: '792',
      initialTab: 'FORMABLES',
      playerNationId: '792',
      nations: world.nations,
      territories: world.territories,
      relations: world.relations,
      wars: [],
      movements: [],
      tick: 10,
      gameMode: 'EMPIRES_1440',
      onClose: () => {},
      onSelectInspectedNation: () => {},
      onSelectTerritory: () => {},
      onSetActiveTab: () => {},
      onDiplomaticAction: () => {},
      onPeaceDeal: () => {},
      onShowFormableOnMap: (ids: string[], label: string) => {
        shownIds = ids;
        shownLabel = label;
      },
    })
  );

  try {
    const tabContent = mounted.container.querySelector(
      '[data-testid="nation-formables-tab"]'
    );
    assert.ok(tabContent, 'Formables tab panel should render');

    const showBtn = mounted.container.querySelector(
      '[data-testid="civ-show-on-map-civ_ottoman_empire"]'
    ) as HTMLButtonElement | null;
    assert.ok(showBtn, 'Haritada Göster button for Ottoman Empire should exist');

    act(() => {
      showBtn!.click();
    });

    const otto = FORMABLE_CIVILIZATIONS.find((c) => c.id === 'civ_ottoman_empire')!;
    assert.equal(shownLabel, otto.name);
    for (const reqId of otto.requiredTerritoryIds || []) {
      assert.ok(
        shownIds.includes(reqId),
        `Haritada Göster should include required city ${reqId}`
      );
    }
  } finally {
    mounted.unmount();
  }
});

test('PeaceTheaterMap renders golden formable border highlights and legend when formableHighlightTerritoryIds are passed', async () => {
  ensureHappyDomInstalled();
  const { initializeWorld2026 } = await import('../engine/worldBuilder');
  const { PeaceTheaterMap } = await import(
    '../components/modals/PeaceTheaterMap'
  );

  const world = initializeWorld2026('EMPIRES_1440');
  const claimable = Object.values(world.territories).filter(
    (t) => t.ownerId === '818'
  );
  assert.ok(claimable.some((t) => t.id === '818'));

  const mounted = mount(
    React.createElement(PeaceTheaterMap, {
      features: world.features,
      territories: world.territories,
      nations: world.nations,
      claimableEnemyProvinces: claimable,
      playerNationId: '792',
      playerSideIds: ['792'],
      selectedTerritoryIds: [],
      recipientByTerritoryId: {},
      grantAllyOccupationsToAllies: false,
      isPlayerWarLeader: true,
      canDemandTerritory: true,
      warBalanceScore: 95,
      provinceCostMap: { '818': 15 },
      borderHopMap: { '818': 1 },
      formableHighlightTerritoryIds: ['818', '760'],
      formableHighlightName: 'Osmanlı İmparatorluğu',
      onToggleProvince: () => {},
    })
  );

  try {
    const legend = mounted.container.querySelector(
      '[data-testid="peace-map-formable-legend"]'
    );
    assert.ok(legend, 'Peace map legend should display formable border chip');
    assert.match(legend!.textContent || '', /Osmanlı İmparatorluğu Sınırı/);

    const cairoHighlight = mounted.container.querySelector(
      '[data-testid="peace-formable-highlight-818"]'
    );
    assert.ok(
      cairoHighlight,
      'PeaceTheaterMap should render golden SVG border path for highlighted city 818'
    );
  } finally {
    mounted.unmount();
  }
});
