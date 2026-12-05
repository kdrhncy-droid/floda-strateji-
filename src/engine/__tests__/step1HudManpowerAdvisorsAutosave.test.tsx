import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';

function ensureDom() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaStep1DomReady) return;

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
        if (
          /\.(?:jpg|jpeg|png|webp|gif|svg|mp3|ogg|wav|css)(?:\?.*)?$/i.test(
            url
          )
        ) {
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

  if (typeof globalThis.document === 'undefined') {
    const win = new Window({
      url: 'http://localhost:3000/',
      width: 852,
      height: 393,
    });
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
    g.SVGElement = win.SVGElement;
    g.Node = win.Node;
    g.Event = win.Event;
    g.MouseEvent = win.MouseEvent;
    g.KeyboardEvent = win.KeyboardEvent;
    g.CustomEvent = win.CustomEvent;
    g.localStorage = win.localStorage;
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
    const proto = win.HTMLCanvasElement?.prototype as unknown as {
      getContext?: () => unknown;
    };
    if (proto) {
      const noop = () => {};
      proto.getContext = () => ({
        fillRect: noop,
        strokeRect: noop,
        clearRect: noop,
        rect: noop,
        drawImage: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        arc: noop,
        arcTo: noop,
        ellipse: noop,
        quadraticCurveTo: noop,
        bezierCurveTo: noop,
        closePath: noop,
        fill: noop,
        stroke: noop,
        save: noop,
        restore: noop,
        scale: noop,
        translate: noop,
        rotate: noop,
        clip: noop,
        fillText: noop,
        strokeText: noop,
        setLineDash: noop,
        measureText: () => ({ width: 12 }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
      });
    }
  }
  g.IS_REACT_ACT_ENVIRONMENT = true;
  g.__flodaStep1DomReady = true;
}

ensureDom();

test('Step 1A: TopHudBar research tooltip hides active tech name, Population/Manpower show explanatory tooltips, and Manpower click opens investment modal instead of Military tab', async () => {
  const { TopHudBar } = await import('../../components/hud/TopHudBar');
  const { calculateNationEconomy, computeNationManpowerCap } = await import(
    '../simulationEngine'
  );
  const { useGameStore } = await import('../../store/useGameStore');

  const s = useGameStore.getState();
  const pid = s.playerNationId;
  const pNation = {
    ...s.nations[pid],
    activeResearch: {
      techId: 'mil_1',
      progress: 40,
      totalCost: 100,
      startedTick: 1,
    },
  };
  const econ = calculateNationEconomy(
    pNation,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode,
    s.seaArmies
  );
  const mpCap = computeNationManpowerCap(pNation, s.territories);

  let openedTab: string | null = null;
  let openedManpowerModal = false;

  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);

  await act(async () => {
    root.render(
      React.createElement(TopHudBar, {
        playerNation: pNation,
        playerEconomy: econ,
        playerManpowerCap: mpCap,
        activeTab: 'NONE',
        tick: 12,
        speed: 1,
        gameMode: s.gameMode,
        newsCount: 0,
        isMusicPlaying: false,
        onSetActiveTab: (tab) => {
          openedTab = tab;
        },
        onSetSpeed: () => {},
        onTogglePause: () => {},
        onOpenSystemModal: () => {},
        onOpenNewsDrawer: () => {},
        onOpenManpowerModal: () => {
          openedManpowerModal = true;
        },
      })
    );
  });

  const researchBtn = host.querySelector(
    '[data-testid="hud-research-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(researchBtn, 'Research HUD button must exist');
  assert.equal(researchBtn!.getAttribute('data-fulltext-ignore'), '1');
  assert.match(researchBtn!.title, /Aylık Araştırma:/);
  assert.match(researchBtn!.title, /Maksimum Araştırma Dengesi:/);
  assert.ok(
    !researchBtn!.title.includes('%40'),
    'Research HUD title must NOT show active research percentage'
  );

  // Hover over Research -> popover shows monthly research & max research balance only
  await act(async () => {
    researchBtn!.dispatchEvent(
      new window.MouseEvent('mouseover', { bubbles: true })
    );
  });
  const researchTip = host.querySelector(
    '[data-testid="hud-hold-tooltip-research"]'
  );
  assert.ok(researchTip, 'Research hover/hold tooltip must render');
  assert.match(researchTip!.textContent || '', /Aylık Etkin Araştırma/);
  assert.match(researchTip!.textContent || '', /Araştırma puanı/);
  assert.match(researchTip!.textContent || '', /Maksimum Araştırma Dengesi/);

  // Hover over Population -> explanatory tooltip renders
  const popBtn = host.querySelector(
    '[data-testid="hud-population-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(popBtn);
  await act(async () => {
    popBtn!.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }));
  });
  const popTip = host.querySelector(
    '[data-testid="hud-hold-tooltip-population"]'
  );
  assert.ok(popTip);
  assert.match(popTip!.textContent || '', /Toplam Halk/);

  // Click Manpower -> opens ManpowerInvestmentModal, NEVER opens MILITARY tab
  const mpBtn = host.querySelector(
    '[data-testid="hud-manpower-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(mpBtn);
  await act(async () => {
    mpBtn!.click();
  });
  assert.equal(openedManpowerModal, true);
  assert.equal(
    openedTab,
    null,
    'Clicking Manpower HUD stat must NOT open Military drawer'
  );

  await act(async () => {
    root.unmount();
  });
  host.remove();
});

test('Step 1B: investInProvinceManpower raises monthly manpower & pool cap, MissingAdvisorsHudAlert warns on empty slots, and advisor portraits contain zero battlefield unit scenes', async () => {
  const { useGameStore } = await import('../../store/useGameStore');
  const { calculateNationEconomy, computeNationManpowerCap } = await import(
    '../simulationEngine'
  );
  const { ADVISOR_PORTRAIT_GALLERY } = await import(
    '../../components/common/advisorPortraitArtwork'
  );
  const { MissingAdvisorsHudAlert } = await import(
    '../../components/hud/MissingAdvisorsHudAlert'
  );
  const { DEFAULT_GAME_SETTINGS } = await import('../gameSettings');
  const { CategorizedSettingsPanel } = await import(
    '../../components/modals/CategorizedSettingsPanel'
  );
  const { saveGameToSlot, loadGameFromSlot } = await import('../../services/saveManager');

  // 1. Advisor portrait gallery must never reference landscape battlefield unit scenes
  assert.equal(ADVISOR_PORTRAIT_GALLERY.length, 28);
  for (const spec of ADVISOR_PORTRAIT_GALLERY) {
    assert.ok(
      !spec.src.includes('unit_era'),
      `Advisor portrait ${spec.id} must not use battlefield unit scene ${spec.src}`
    );
  }

  // 2. Province Manpower Investment increases daily/monthly manpower and cap
  const s0 = useGameStore.getState();
  const pid = s0.playerNationId;
  useGameStore.setState({
    nations: {
      ...s0.nations,
      [pid]: {
        ...s0.nations[pid],
        treasury: 15_000,
      },
    },
  });
  const sBefore = useGameStore.getState();
  const beforeEcon = calculateNationEconomy(
    sBefore.nations[pid],
    sBefore.territories,
    sBefore.nations,
    sBefore.relations,
    sBefore.movements,
    sBefore.wars,
    sBefore.gameMode,
    sBefore.seaArmies
  );
  const beforeCap = computeNationManpowerCap(
    sBefore.nations[pid],
    sBefore.territories
  );

  const capTerrId = sBefore.nations[pid].capitalTerritoryId;
  useGameStore.getState().investInProvinceManpower(capTerrId);

  const sAfter = useGameStore.getState();
  const afterEcon = calculateNationEconomy(
    sAfter.nations[pid],
    sAfter.territories,
    sAfter.nations,
    sAfter.relations,
    sAfter.movements,
    sAfter.wars,
    sAfter.gameMode,
    sAfter.seaArmies
  );
  const afterCap = computeNationManpowerCap(
    sAfter.nations[pid],
    sAfter.territories
  );
  assert.ok(
    afterEcon.dailyManpower > beforeEcon.dailyManpower,
    `Expected dailyManpower to increase (${beforeEcon.dailyManpower} -> ${afterEcon.dailyManpower})`
  );
  assert.ok(
    afterCap > beforeCap,
    `Expected manpower cap to increase (${beforeCap} -> ${afterCap})`
  );

  // 3. MissingAdvisorsHudAlert renders when advisors has empty slots
  let councilOpened = false;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      React.createElement(MissingAdvisorsHudAlert, {
        playerNation: { ...sAfter.nations[pid], advisors: {} },
        gameMode: sAfter.gameMode,
        onOpenCouncilAdvisors: () => {
          councilOpened = true;
        },
      })
    );
  });
  const alertBtn = host.querySelector(
    '[data-testid="missing-advisors-open-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(alertBtn, 'Missing advisors alert must appear when slots are empty');
  assert.match(alertBtn!.textContent || '', /4\/4 Boş/);
  await act(async () => {
    alertBtn!.click();
  });
  assert.equal(councilOpened, true);

  // 4. CategorizedSettingsPanel GAMEPLAY tab locks campaign rules out of in-game settings
  await act(async () => {
    root.render(
      React.createElement(CategorizedSettingsPanel, {
        settings: DEFAULT_GAME_SETTINGS,
        onUpdateSettings: () => {},
      })
    );
  });
  const gameplayTabBtn = host.querySelector(
    '[data-testid="settings-tab-gameplay"]'
  ) as HTMLButtonElement | null;
  assert.ok(gameplayTabBtn);
  await act(async () => {
    gameplayTabBtn!.click();
  });
  assert.ok(
    host.querySelector('[data-testid="settings-campaign-rules-locked-note"]'),
    'Settings GAMEPLAY tab must note that campaign difficulty & AI rules are chosen only at New Game start'
  );

  // 5. Dual rotating Auto-Save copies previous AUTOSAVE into AUTOSAVE_BACKUP
  const basePayload = {
    gameMode: sAfter.gameMode,
    playerNationId: pid,
    nations: sAfter.nations,
    territories: sAfter.territories,
    relations: sAfter.relations,
    wars: sAfter.wars,
    battles: sAfter.battles,
    movements: sAfter.movements,
    newsEvents: sAfter.newsEvents,
    tick: 30,
  };
  saveGameToSlot('AUTOSAVE', basePayload);
  saveGameToSlot('AUTOSAVE', { ...basePayload, tick: 60 });
  const primaryRec = loadGameFromSlot('AUTOSAVE');
  const backupRec = loadGameFromSlot('AUTOSAVE_BACKUP');
  assert.equal(primaryRec?.payload.tick, 60);
  assert.equal(
    backupRec?.payload.tick,
    30,
    'Previous AUTOSAVE (tick 30) must rotate into AUTOSAVE_BACKUP when tick 60 is saved'
  );

  await act(async () => {
    root.unmount();
  });
  host.remove();
});


test('generic long-press inspector ignores dedicated HUD popovers but still works elsewhere', async () => {
  const { FullTextTooltipOverlay } = await import('../../components/hud/FullTextTooltipOverlay');
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(React.Fragment, null,
    React.createElement('button', { 'data-fulltext-ignore': '1', title: 'Eski açıklama', id: 'dedicated' }, React.createElement('span', null, 'Araştırma')),
    React.createElement('button', { title: 'Diğer açıklama', id: 'generic' }, 'Diğer'),
    React.createElement(FullTextTooltipOverlay),
  )));
  const hold = async (el: Element) => {
    await act(async () => {
      el.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50 }));
      await new Promise((resolve) => setTimeout(resolve, 480));
    });
  };
  await hold(host.querySelector('#dedicated span')!);
  assert.equal(host.querySelector('[data-fulltext-popover="1"]'), null);
  window.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true }));
  await hold(host.querySelector('#generic')!);
  assert.match(host.querySelector('[data-fulltext-popover="1"]')?.textContent || '', /Diğer açıklama/);
  await act(async () => root.unmount()); host.remove();
});
