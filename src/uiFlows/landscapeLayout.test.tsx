import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';

/**
 * v1.7.0 Adım 6 — Yatay Ekran (landscape) testleri.
 *
 * happy-dom performs no CSS layout, so "zero overlap" cannot be measured by geometry here. What these
 * tests pin down instead is everything the landscape layout is built from:
 *   1. the hand-written `@media (max-height: 540px) and (orientation: landscape)` blocks in index.css
 *      (HUD single-row header, pinned drawer pane, compact stat strip, hidden crest ribbon),
 *   2. the Tailwind landscape hooks actually present in the rendered DOM of the AoH3 Barış Konferansı
 *      modal, the title menu, the top HUD and the selected-province bar (46/54 two-pane grid, fixed
 *      7.25rem theater map, 2-column capped province list, 32px footer buttons, hidden banners),
 *   3. the absence of full-viewport-height classes (`h-screen` / `min-h-screen`) that would overflow a
 *      375–390px tall screen.
 * Both target viewports (844×390 and 667×375) are exercised.
 */

const LANDSCAPE_MEDIA = '@media (max-height: 540px) and (orientation: landscape)';
const LANDSCAPE_HOOK = '[@media(max-height:540px)_and_(orientation:landscape)]';

let bootstrapped = false;
function ensureHappyDomInstalled(): void {
  if (bootstrapped) return;
  const g = globalThis as Record<string, unknown>;
  const win = new Window({ url: 'http://localhost:3000/', width: 844, height: 390 });
  g.window = win;
  g.document = win.document;
  Object.defineProperty(g, 'navigator', { value: win.navigator, configurable: true, writable: true });
  g.HTMLElement = win.HTMLElement;
  g.HTMLInputElement = win.HTMLInputElement;
  g.HTMLButtonElement = win.HTMLButtonElement;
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
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0) as unknown as number;
  g.cancelAnimationFrame = (id: number) => clearTimeout(id);
  g.IS_REACT_ACT_ENVIRONMENT = true;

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
  const proto = win.HTMLCanvasElement?.prototype as unknown as { getContext?: () => unknown } | undefined;
  if (proto) {
    const noop = () => {};
    const gradientStub = { addColorStop: noop };
    const ctxStub = new Proxy(
      { measureText: () => ({ width: 24 }), createLinearGradient: () => gradientStub, createRadialGradient: () => gradientStub },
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
    proto.getContext = () => ctxStub;
  }
  bootstrapped = true;
}

function setViewport(width: number, height: number): void {
  const win = globalThis.window as unknown as Window;
  Object.defineProperty(win, 'innerWidth', { value: width, configurable: true, writable: true });
  Object.defineProperty(win, 'innerHeight', { value: height, configurable: true, writable: true });
}

async function mountComponent(element: React.ReactElement): Promise<{ container: HTMLElement; unmount: () => Promise<void> }> {
  ensureHappyDomInstalled();
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root;
  await act(async () => {
    root = createRoot(container);
    root.render(element);
  });
  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

const hasClass = (el: Element | null | undefined, needle: string): boolean =>
  Boolean(el) && (el as HTMLElement).className.split(/\s+/).includes(needle);

function classAttr(el: Element): string {
  return (el as HTMLElement).className || '';
}

/** every class token in the subtree that starts with the landscape arbitrary variant */
function landscapeHooksIn(root: HTMLElement): Set<string> {
  const out = new Set<string>();
  for (const el of Array.from(root.querySelectorAll('*'))) {
    for (const token of classAttr(el).split(/\s+/)) {
      if (token.startsWith(LANDSCAPE_HOOK)) out.add(token);
    }
  }
  return out;
}

function countClass(root: HTMLElement, needle: string): number {
  let n = 0;
  for (const el of Array.from(root.querySelectorAll('*'))) if (hasClass(el, needle)) n += 1;
  return n;
}

function assertNoFullViewportHeight(root: HTMLElement, what: string): void {
  const offenders = Array.from(root.querySelectorAll('*')).filter(
    (el) => classAttr(el).split(/\s+/).some((t) => t === 'h-screen' || t === 'min-h-screen')
  );
  assert.equal(offenders.length, 0, `${what}: h-screen/min-h-screen would overflow a 375–390px tall landscape screen`);
}

const VIEWPORTS: Array<[number, number]> = [
  [844, 390],
  [667, 375],
];

test('Landscape CSS: index.css keeps the (max-height:540px) & (orientation:landscape) blocks for HUD, drawers, stat strip and crest ribbon', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  const blocks = css.split(LANDSCAPE_MEDIA).length - 1;
  assert.ok(blocks >= 4, `expected ≥4 landscape blocks, found ${blocks}`);

  // brace balance — a broken block would leak rules into the rest of the stylesheet
  const open = (css.match(/\{/g) || []).length;
  const close = (css.match(/\}/g) || []).length;
  assert.equal(open, close, 'index.css braces must be balanced');

  const firstBlock = css.slice(css.indexOf(LANDSCAPE_MEDIA), css.indexOf(LANDSCAPE_MEDIA) + 2600);
  assert.match(firstBlock, /\.hud-header\s*\{[^}]*flex-direction:\s*row/, 'HUD header collapses to one row');
  assert.match(firstBlock, /\.hud-header\s*\{[^}]*height:\s*2\.75rem/, 'HUD header is a crisp 44px row');
  assert.match(firstBlock, /\.hud-landscape-hide\s*\{\s*display:\s*none/, 'secondary HUD content is hidden in landscape');
  assert.match(firstBlock, /@media \(max-width: 760px\)\s*\{\s*\.hud-narrow-landscape-hide\s*\{\s*display:\s*none/, 'narrow landscape (667px) hides more');

  const drawerBlockStart = css.indexOf('.hud-drawer-wrapper[data-drawer-tab] {', css.indexOf(LANDSCAPE_MEDIA) + 10);
  const drawerBlock = css.slice(drawerBlockStart, drawerBlockStart + 700);
  assert.match(drawerBlock, /position:\s*fixed/, 'drawers are pinned beside the nav rail');
  assert.match(drawerBlock, /top:\s*2\.85rem/, 'drawers start right under the 44px HUD row');
  assert.match(drawerBlock, /width:\s*clamp\(340px,\s*47vw,\s*432px\)/, 'drawer width clamps for 667–844px phones');
  assert.match(drawerBlock, /pointer-events:\s*none/, 'wrapper ignores pointer events so the map stays usable');
  assert.match(css, /@media\s*\(orientation:\s*landscape\)\s*and\s*\(max-width:\s*1024px\)\s*\{[^}]*\.peace-conference-overlay/s, 'peace conference gets a short-device landscape layout even when viewport height exceeds 540px');

  const cssAfterDrawers = css.slice(drawerBlockStart);
  assert.match(cssAfterDrawers, /\.aoh3-crest-ribbon\s*\{\s*display:\s*none/, 'crest ribbon hidden in landscape');
  assert.match(cssAfterDrawers, /\.aoh3-stat-strip\s*\{[^}]*min-height:\s*2\.05rem/, 'stat strip compacted');
  assert.match(css, /\.hud-country-notification-stack\s*\{[^}]*3\.5rem/s, 'nation badges sit below the desktop HUD');
  assert.match(css, /@media\s*\(max-width:\s*760px\)\s*and\s*\(max-height:\s*540px\)\s*and\s*\(orientation:\s*landscape\)[\s\S]*?width:\s*min\(58vw,\s*390px\)/, 'narrow landscape drawers get a wider mobile-first layout');
  assert.match(css, /landscape-construction-category-tabs\s*\{[^}]*overflow-x:\s*auto/s, 'construction filters remain touch-scrollable in narrow landscape');
});

test('Landscape: AoH3 Barış Konferansı modal carries the two-pane 46/54 layout, 7.25rem theater map, capped province grid and 32px footer buttons', async () => {
  ensureHappyDomInstalled();
  const { UnifiedWarAndPeaceModal } = await import('../components/modals/UnifiedWarAndPeaceModal');

  const nations: Record<string, any> = {
    PLR: { id: 'PLR', name: 'Türkiye', color: '#dc2626', flagCode: 'TR', treasury: 2000, stability: 80, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'P1' },
    IRN: { id: 'IRN', name: 'İran', color: '#16a34a', flagCode: 'IR', treasury: 900, stability: 75, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'I2' },
  };
  const makeTerr = (id: string, name: string, ownerId: string, neighbors: string[], coords: [number, number], opts?: Record<string, any>) => ({
    id,
    name,
    ownerId,
    coreOwnerId: opts?.coreOwnerId ?? ownerId,
    neighbors,
    centroid: coords,
    baseGdp: 10,
    population: 100,
    garrison: 2500,
    unrest: 5,
    assimilation: 100,
    isCapital: Boolean(opts?.isCapital),
    isOccupied: Boolean(opts?.isOccupied),
    occupiedFromId: opts?.occupiedFromId,
    buildings: { factory: 0, barracks: 0, fortress: 0, university: 0, tradeHub: 0, supplyDepot: 0 },
  });
  const features: any[] = [
    { id: 'P1', geometry: { type: 'Polygon', coordinates: [[[42, 38], [44, 38], [44, 40], [42, 40], [42, 38]]] } },
    { id: 'I1', geometry: { type: 'Polygon', coordinates: [[[44, 38], [46, 38], [46, 40], [44, 40], [44, 38]]] } },
    { id: 'I2', geometry: { type: 'Polygon', coordinates: [[[46, 38], [48, 38], [48, 40], [46, 40], [46, 38]]] } },
  ];
  const territories: Record<string, any> = {
    P1: makeTerr('P1', 'Van', 'PLR', ['I1'], [43, 39], { isCapital: true }),
    I1: makeTerr('I1', 'Tebriz', 'PLR', ['P1', 'I2'], [45, 39], { coreOwnerId: 'IRN', isOccupied: true, occupiedFromId: 'IRN' }),
    I2: makeTerr('I2', 'Tahran', 'IRN', ['I1'], [47, 39], { isCapital: true }),
  };
  const war: any = {
    id: 'w_landscape',
    name: 'Türkiye - İran Savaşı',
    attackerId: 'PLR',
    defenderId: 'IRN',
    attackers: ['PLR'],
    defenders: ['IRN'],
    startedTick: 1,
    attackerWarScore: 92,
    casualtiesAttacker: 500,
    casualtiesDefender: 8000,
  };

  for (const [w, h] of VIEWPORTS) {
    setViewport(w, h);
    assert.ok((globalThis.window as unknown as Window).innerWidth > (globalThis.window as unknown as Window).innerHeight, `${w}×${h} must be landscape`);
    const view = await mountComponent(
      React.createElement(UnifiedWarAndPeaceModal, {
        war,
        playerWars: [war],
        playerNationId: 'PLR',
        nations,
        territories,
        features,
        relations: {},
        movements: [],
        tick: 25,
        onSelectWar: () => {},
        onCallAllyToWar: () => {},
        onResolvePeaceConference: () => {},
        onClose: () => {},
      })
    );
    const root = view.container;

    const dialog = root.querySelector('[role="dialog"]') as HTMLElement | null;
    assert.ok(dialog, 'dialog renders');
    assert.ok(hasClass(dialog, 'peace-conference-dialog'), 'dialog has the short-landscape viewport sizing hook');
    assert.ok(hasClass(root.querySelector('.peace-conference-overlay') as HTMLElement, 'peace-conference-overlay'), 'overlay exposes the short-landscape safe padding hook');
    assert.ok(hasClass(dialog, `${LANDSCAPE_HOOK}:max-w-none`), 'dialog spans the full width in landscape');
    assert.ok(hasClass(dialog, `${LANDSCAPE_HOOK}:h-[calc(100dvh-0.5rem)]`), 'dialog is pinned to the viewport height minus 0.5rem');
    assert.ok(hasClass(dialog, 'max-h-[calc(100dvh-1rem)]'), 'portrait keeps the dvh-bounded max height');

    const body = root.querySelector('[data-testid="peace-conference-body"]') as HTMLElement | null;
    assert.ok(body, 'peace conference body renders');
    assert.ok(hasClass(body, `${LANDSCAPE_HOOK}:grid`), 'body becomes a grid in landscape');
    assert.ok(hasClass(body, `${LANDSCAPE_HOOK}:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]`), 'two panes 46fr / 54fr');
    assert.ok(hasClass(body, `${LANDSCAPE_HOOK}:overflow-hidden`), 'body itself does not scroll; each pane scrolls on its own');
    const panes = Array.from(body.children).filter((c) => hasClass(c, `${LANDSCAPE_HOOK}:overflow-y-auto`));
    assert.equal(panes.length, 2, 'exactly two independently scrolling panes');
    for (const pane of panes) assert.ok(hasClass(pane, `${LANDSCAPE_HOOK}:min-h-0`), 'panes may shrink (min-h-0) inside the grid');

    const hooks = landscapeHooksIn(root);
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:h-[7.25rem]`), 'theater map is capped at 7.25rem (116px) in landscape');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:max-h-40`), 'province list is capped at max-h-40 (160px)');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:grid-cols-2`), 'province list uses 2 columns');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:min-h-[32px]`), 'footer buttons shrink to 32px');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:hidden`), 'banner/subtitle decorations are hidden');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:text-xs`), 'header title compacted');
    assert.ok(hooks.has(`${LANDSCAPE_HOOK}:p-1`), 'outer padding collapsed to 4px');

    // Decorative banners can be hidden, but the actual territory-score requirement must remain visible.
    const hidden = Array.from(root.querySelectorAll('*')).filter((el) => hasClass(el, `${LANDSCAPE_HOOK}:hidden`));
    assert.ok(hidden.length >= 2, `expected ≥2 hidden decorations, got ${hidden.length}`);

    const requirement = root.querySelector('[data-testid="peace-territory-score-requirement"]') as HTMLElement;
    assert.ok(requirement.textContent?.includes('%90+'));
    assert.ok(!hasClass(requirement, `${LANDSCAPE_HOOK}:hidden`));
    const actions = root.querySelector('[data-testid="peace-action-scroll"]') as HTMLElement;
    assert.ok(hasClass(actions, `${LANDSCAPE_HOOK}:overflow-x-auto`), 'long peace actions are horizontally scrollable in short landscape');
    assert.ok(hasClass(actions, `${LANDSCAPE_HOOK}:flex-nowrap`));
    assert.equal(actions.tabIndex, 0, 'keyboard users can focus the scroller');

    // Buttons are kept in a scrollable row rather than being clipped at narrow widths.
    for (const id of ['peace-sign-demands-btn', 'peace-suggest-btn', 'peace-conference-body']) {
      assert.ok(root.querySelector(`[data-testid="${id}"]`), `${id} present at ${w}×${h}`);
    }
    const footerBtns = Array.from(root.querySelectorAll('[data-testid="peace-sign-demands-btn"], [data-testid="separate-peace-btn"]')) as HTMLElement[];
    for (const b of footerBtns) {
      const tokens = classAttr(b).split(/\s+/);
      assert.ok(tokens.includes('whitespace-nowrap'), 'footer button labels never wrap (keeps 32px height honest)');
      assert.ok(tokens.some((t) => t.startsWith('min-h-')), 'footer buttons have an explicit min height');
    }
    assertNoFullViewportHeight(root, `Barış Konferansı @ ${w}×${h}`);
    await view.unmount();
  }
});

test('Landscape: TitleMenuModal switches to a side-by-side landscape layout with a scrollable 300–385px panel and no full-height overflow', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TitleMenuModal } = await import('../components/TitleMenuModal');
  useGameStore.getState().startNewGame();
  const state = useGameStore.getState();

  for (const [w, h] of VIEWPORTS) {
    setViewport(w, h);
    const view = await mountComponent(
      React.createElement(TitleMenuModal, {
        nations: state.nations,
        territories: state.territories,
        selectedMode: state.gameMode,
        selectedNationId: state.playerNationId,
        hasSavedGame: false,
        settings: state.settings,
        onUpdateSettings: () => {},
        onSelectMode: () => {},
        onSelectNation: () => {},
        onStartNewGame: () => {},
        onLoadSavedGame: () => {},
      })
    );
    const root = view.container;
    const sideBySide = Array.from(root.querySelectorAll('*')).find((el) => hasClass(el, 'landscape:flex-row'));
    assert.ok(sideBySide, 'menu content becomes a row in landscape');
    const aside = root.querySelector('aside') as HTMLElement | null;
    assert.ok(aside, 'menu panel (aside) renders');
    assert.ok(hasClass(aside, 'landscape:w-[300px]'), 'panel is 300px wide on small landscape phones');
    assert.ok(hasClass(aside, 'sm:landscape:w-[345px]'), '…345px on ≥640px landscape phones');
    assert.ok(hasClass(aside, 'landscape:h-full'), 'panel spans the viewport height');
    assert.ok(hasClass(aside, 'portrait:max-w-md'), 'portrait keeps the centred panel');
    const panel = aside.querySelector('.aoh3-menu-panel') as HTMLElement | null;
    assert.ok(panel, 'panel renders');
    assert.ok(hasClass(panel, 'landscape:max-h-full') && hasClass(panel, 'landscape:overflow-y-auto'), 'panel scrolls internally instead of overflowing');
    assert.ok(panel.scrollHeight >= 0);
    // Landscape-only decorations exist and are gated behind the variant
    assert.ok(countClass(root, 'landscape:block') >= 1, 'landscape-only crest block present');
    assert.ok(countClass(root, 'lg:landscape:flex') >= 1, 'creator plaque only on large landscape');
    assertNoFullViewportHeight(root, `TitleMenuModal @ ${w}×${h}`);
    await view.unmount();
  }
});

test('Landscape: TopHudBar and SelectedProvinceBar expose the hooks the landscape CSS compacts (single row, hidden crest ribbon, hud-landscape-hide), and the İsyan badge still renders', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TopHudBar } = await import('../components/hud/TopHudBar');
  const { SelectedProvinceBar } = await import('../components/hud/SelectedProvinceBar');
  const { calculateNationEconomy, computeNationManpowerCap } = await import('../engine/simulationEngine');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();

  for (const [w, h] of VIEWPORTS) {
    setViewport(w, h);
    const playerNation = s.nations[s.playerNationId];
    const playerEcon = calculateNationEconomy(
      playerNation,
      s.territories,
      s.nations,
      s.relations,
      s.movements,
      s.wars,
      s.gameMode,
      s.seaArmies
    );
    const hud = await mountComponent(
      React.createElement(TopHudBar, {
        playerNation,
        playerEconomy: playerEcon,
        playerManpowerCap: computeNationManpowerCap(playerNation, s.territories),
        activeTab: 'NONE',
        tick: s.tick,
        speed: s.speed,
        gameMode: s.gameMode,
        newsCount: 0,
        isMusicPlaying: false,
        onSetActiveTab: () => {},
        onSetSpeed: () => {},
        onTogglePause: () => {},
        onOpenSystemModal: () => {},
        onOpenNewsDrawer: () => {},
      })
    );
    const header = hud.container.querySelector('.hud-header') as HTMLElement | null;
    assert.ok(header, '.hud-header renders (the landscape CSS targets it)');
    const strip = hud.container.querySelector('.hud-header > .aoh3-stat-strip') as HTMLElement | null;
    assert.ok(strip, 'stat strip is a direct child of the HUD header (CSS: display:contents on the first wrapper)');
    assert.equal(strip.children.length, 6, 'all six indicators are direct, fixed grid cells');
    assert.equal(strip.querySelector('.aoh3-stat-scroll'), null, 'no resource indicator is placed in a scroll-only region');
    for (const testId of ['hud-population-btn', 'hud-research-btn', 'hud-legacy-btn', 'hud-military-btn', 'hud-manpower-btn']) {
      assert.ok(strip.querySelector(`[data-testid="${testId}"]`), `${testId} remains directly visible in the fixed strip`);
    }
    const resourceIcons = Array.from(hud.container.querySelectorAll<HTMLImageElement>('.aoh3-stat-emblem'));
    assert.equal(resourceIcons.length, 6, 'all six resource illustrations remain mounted');
    for (const asset of ['treasury', 'population', 'research', 'legacy', 'army', 'manpower']) {
      assert.ok(resourceIcons.some(icon => icon.src.includes(`resource_${asset}.jpg`)), `${asset} has its own resource icon`);
    }
    assert.ok(resourceIcons.every(icon => icon.getAttribute('aria-hidden') === 'true'), 'decorative resource illustrations remain hidden from screen readers');
    assert.ok(countClass(hud.container, 'aoh3-crest-ribbon') >= 1, 'crest ribbon present so the landscape hide rule has a target');
    assert.ok(hud.container.querySelectorAll('.aoh3-stat-sub').length >= 3, 'daily gold / manpower / research sub-labels remain (compact 0.5rem in landscape)');
    const topbtns = Array.from(hud.container.querySelectorAll('.aoh3-topbtn')) as HTMLElement[];
    assert.ok(topbtns.length >= 1, 'the pause/resume top button remains reachable in landscape');
    assert.ok(hud.container.querySelectorAll('.hud-header button').length >= 4, 'every header button stays mounted (nothing is unmounted for landscape)');
    // `.aoh3-topbtn` boxes are sized by the stylesheet (1.65rem squares in landscape), not by utilities —
    // so each one must carry the hook class and render an icon.
    for (const b of topbtns) {
      assert.ok(b.querySelector('svg'), 'top button renders its icon (no text to wrap)');
    }
    assertNoFullViewportHeight(hud.container, `TopHudBar @ ${w}×${h}`);
    await hud.unmount();

    const rebelProv = {
      ...Object.values(s.territories).find((t) => t.ownerId === s.playerNationId)!,
      rebelHeld: true,
      rebelHeldSinceTick: 3,
      garrison: 6000,
      units: { infantry: 6000, armor: 0, airDrone: 0 },
    };
    const bar = await mountComponent(
      React.createElement(SelectedProvinceBar, {
        territory: rebelProv,
        playerNationId: s.playerNationId,
        nations: s.nations,
        territories: { ...s.territories, [rebelProv.id]: rebelProv },
        relations: s.relations,
        wars: s.wars,
        tick: s.tick,
        gameMode: s.gameMode,
        fogOfWarEnabled: false,
        armyOrderSourceId: null,
        moveRatio: 1,
        onSetMoveRatio: () => {},
        onStartArmyOrder: () => {},
        onQuickRecruitInfantry: () => {},
        onSelectTerritory: () => {},
        onOpenFullDrawer: () => {},
        onClear: () => {},
      })
    );
    assert.match(bar.container.textContent ?? '', /İsyan/, 'nationless rebellion badge is visible on the province bar');
    assert.ok(countClass(bar.container, 'hud-landscape-hide') >= 1, 'province bar hides secondary rows in landscape via .hud-landscape-hide');
    assert.ok(bar.container.querySelector('[data-testid="province-bar-flag-btn"]'), '1-tap country flag stays available');
    assertNoFullViewportHeight(bar.container, `SelectedProvinceBar @ ${w}×${h}`);
    await bar.unmount();
  }
});

test('landscape action feedback remains readable after dismissal and can open world news', async () => {
  ensureHappyDomInstalled();
  const { WorldEventToastStack } = await import('../components/hud/WorldEventToastStack');
  const fullMessage = 'Bu işlem gerçekleştirilemedi: insan gücü yetersiz. Garnizonunuzu toparlamak için daha fazla insan gücü biriktirin.';
  for (const [width, height] of VIEWPORTS) {
    setViewport(width, height);
    let newsOpened = 0;
    function Harness() {
      const [message, setMessage] = React.useState<string | null>(fullMessage);
      return React.createElement(WorldEventToastStack, {
        newsEvents: [], toastMessage: message, onDismissToast: () => setMessage(null),
        onOpenNewsFeed: () => { newsOpened++; },
      });
    }
    const view = await mountComponent(React.createElement(Harness));
    const open = view.container.querySelector('[data-testid="action-toast-open-details"]') as HTMLButtonElement;
    assert.ok(open, `${width}×${height}: message has a visible read action`);
    await act(async () => open.click());
    const panel = view.container.querySelector('[data-testid="recent-action-messages-panel"]') as HTMLElement;
    assert.ok(panel && panel.textContent?.includes(fullMessage), 'full message is readable without truncation');
    assert.ok(panel.className.includes('hud-action-feedback-panel'));
    assertNoFullViewportHeight(panel, 'feedback panel');
    const dismiss = view.container.querySelector('[aria-label="Bildirimi kapat"]') as HTMLButtonElement;
    await act(async () => dismiss.click());
    assert.ok(panel.textContent?.includes(fullMessage), 'history stays open after the live toast disappears');
    const worldNews = Array.from(panel.querySelectorAll('button')).find(b => b.textContent?.includes('Dünya haberlerini aç'));
    assert.ok(worldNews);
    await act(async () => worldNews.click());
    assert.equal(newsOpened, 1);
    assert.equal(view.container.querySelector('[data-testid="recent-action-messages-panel"]'), null);
    const history = view.container.querySelector('[data-testid="recent-action-messages-button"]') as HTMLButtonElement;
    assert.ok(history, 'recent messages remain accessible');
    await act(async () => history.click());
    const reopened = view.container.querySelector('[data-testid="recent-action-messages-panel"]');
    assert.ok(reopened?.textContent?.includes(fullMessage));
    const clear = Array.from(reopened!.querySelectorAll('button')).find(b => b.textContent?.includes('Listeyi temizle'));
    assert.ok(clear);
    await act(async () => clear.click());
    assert.equal(view.container.querySelector('[data-testid="recent-action-messages-button"]'), null);
    await view.unmount();
  }
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.match(css, /\.hud-action-feedback-panel\s*\{[^}]*100dvh[^}]*safe-area-inset-bottom/s);
  assert.match(css, /\.hud-action-feedback-panel\s*\{[^}]*safe-area-inset-left/s);
});

test('landscape long confirmation and install dialogs remain scrollable', () => {
  const warMove = fs.readFileSync(path.resolve('src/components/modals/WarMoveConfirmationModal.tsx'), 'utf8');
  const install = fs.readFileSync(path.resolve('src/components/PWAInstallButton.tsx'), 'utf8');
  assert.equal((warMove.match(/max-h-\[calc\(100dvh-1\.5rem\)\] overflow-y-auto/g) || []).length, 2);
  assert.match(install, /max-h-\[calc\(100dvh-2rem\)\] overflow-y-auto/);
});

test('country notification flag stack groups diplomacy alerts by nation and handles offers inline', async () => {
  ensureHappyDomInstalled();
  const { CountryNotificationFlagStack } = await import('../components/hud/CountryNotificationFlagStack');
  const nations: Record<string, any> = {
    FRA: { id: 'FRA', name: 'Fransa', flagCode: 'FR', color: '#1d4ed8', isEliminated: false },
    ITA: { id: 'ITA', name: 'İtalya', flagCode: 'IT', color: '#16a34a', isEliminated: false },
  };
  const offer = { id: 'offer_fr_1', fromNationId: 'FRA', kind: 'NON_AGGRESSION', message: 'Saldırmazlık paktı', expiresTick: 10 };
  const summary: any = {
    items: [
      { id: 'offer:offer_fr_1', flagNationId: 'FRA', nationId: 'FRA', title: 'Fransa · Saldırmazlık', subtitle: 'Pakt imzalama teklifi', category: 'DIPLOMACY', kind: 'DIPLOMATIC_OFFER', offer },
      { id: 'incident:ITA', flagNationId: 'ITA', nationId: 'ITA', title: 'İtalya Hakaret Etti', subtitle: 'Diplomatik nota', category: 'DIPLOMACY', kind: 'DIPLOMATIC_INCIDENT' },
    ],
  };
  const responded: Array<[boolean, string]> = [];
  const view = await mountComponent(React.createElement(CountryNotificationFlagStack, {
    summary, nations, onInspectNation: () => {},
    onRespondOffer: (accept: boolean, offerId: string) => responded.push([accept, offerId]),
  }));
  assert.ok(view.container.querySelector('[data-testid="country-notification-flag-FRA"]'));
  assert.ok(view.container.querySelector('[data-testid="country-notification-flag-ITA"]'));
  const frenchBadge = view.container.querySelector('[data-testid="country-notification-flag-FRA"]') as HTMLButtonElement;
  await act(async () => {
    frenchBadge.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 470));
  });
  assert.ok(view.container.querySelector('[data-testid="country-notification-preview"]'), 'holding a nation flag previews notice text without opening the notice card');
  await act(async () => frenchBadge.dispatchEvent(new Event('pointerup', { bubbles: true })));
  await act(async () => frenchBadge.click()); // The browser emits click after a completed long press; it should be suppressed.
  assert.ok(view.container.querySelector('[data-testid="country-notification-preview"]'), 'the preview remains readable briefly after release');
  assert.equal(view.container.querySelector('[data-testid="country-notification-detail"]'), null, 'long press must not open the full notification panel');
  await act(async () => frenchBadge.click());
  assert.ok(view.container.querySelector('[data-testid="country-notification-detail"]'));
  assert.equal(view.container.querySelectorAll('[data-testid="country-notification-item"]').length, 1);
  await act(async () => (view.container.querySelector('[data-testid="country-notification-accept-offer"]') as HTMLButtonElement).click());
  assert.deepEqual(responded, [[true, 'offer_fr_1']]);
  await view.unmount();
});
