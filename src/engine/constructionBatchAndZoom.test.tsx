import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { initializeWorld2026 } from './worldBuilder';
import {
  computeAffordableBatchPlan,
  HOLD_BUILD_DURATION_MS,
} from './constructionBatchHelper';
import { CLOCK_SPEED_PROFILES } from './gameSettings';
import {
  getArmyVisibilityZoomThresholds,
  getMapLabelThresholds,
} from '../map/mapLabelsAndUnitsRenderer';
import type { CommandDrawersProps } from '../components/drawers/drawerTypes';
import type { NavalFleet, Territory } from '../types/game';

function ensureHappyDomInstalled() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaHappyDomReady) return;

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

  const win = new Window({ url: 'http://localhost:3000/', width: 852, height: 393 });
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
  g.PointerEvent = win.PointerEvent || win.MouseEvent;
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

  const proto = win.HTMLCanvasElement?.prototype as unknown as {
    getContext?: () => unknown;
  };
  if (proto) {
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
      }
    );
    proto.getContext = () => ctxStub;
  }

  g.__flodaHappyDomReady = true;
}

test('computeAffordableBatchPlan selects highest-GDP affordable cities and respects treasury, legacy, and occupation filters', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const pickedNation = Object.values(world.nations).find(
    (n) => Object.values(world.territories).filter((t) => t.ownerId === n.id).length >= 5
  );
  assert.ok(pickedNation, 'World should have a nation with at least 5 territories');
  const nation = { ...pickedNation, treasury: 0, legacyPoints: 200 };
  const owned = Object.values(world.territories)
    .filter((t) => t.ownerId === pickedNation.id)
    .sort((a, b) => b.baseGdp - a.baseGdp);

  assert.ok(owned.length >= 4, 'Player should own at least 4 territories');

  // Make one city occupied and one already queued for factory
  const occupiedId = owned[0].id;
  const queuedId = owned[1].id;
  const territories: Record<string, Territory> = { ...world.territories };
  territories[occupiedId] = { ...owned[0], isOccupied: true };
  territories[queuedId] = {
    ...owned[1],
    constructionQueue: [
      {
        id: 'q1',
        building: 'factory',
        targetLevel: (owned[1].buildings.factory || 0) + 1,
        progressDays: 5,
        totalDays: 20,
        goldCost: 1000,
      },
    ],
  };

  // First check full eligible list with plenty of gold
  const ownedArr = Object.values(territories).filter((t) => t.ownerId === pickedNation.id);
  const richPlan = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'factory',
    playerNation: { ...nation, treasury: 9_999_999 },
    ownedTerritories: ownedArr,
  });

  assert.ok(!richPlan.affordableTerritoryIds.includes(occupiedId), 'Occupied city must be excluded');
  assert.ok(!richPlan.affordableTerritoryIds.includes(queuedId), 'Already queued city must be excluded');
  assert.ok(richPlan.eligibleCount >= 2);
  assert.equal(
    richPlan.affordableCount,
    Math.min(richPlan.eligibleCount, richPlan.remainingConstructionSlots)
  );

  // Now test partial budget: set treasury to cover first city + slightly more (less than all cities)
  const partialBudget = richPlan.firstCityCost * 2 + 5;
  const twoCityBudget = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'factory',
    playerNation: {
      ...nation,
      treasury: partialBudget,
    },
    ownedTerritories: ownedArr,
  });

  assert.ok(
    twoCityBudget.affordableCount >= 1 && twoCityBudget.affordableCount < richPlan.eligibleCount,
    'Partial budget should build only as many cities as treasury allows'
  );
  assert.ok(twoCityBudget.totalGoldCost <= partialBudget);
  assert.equal(twoCityBudget.affordableTerritoryIds[0], richPlan.affordableTerritoryIds[0]);
});

test('isNavalFleetVisible aligns strictly with minPlayerZoom and minForeignZoom matching land armies', async () => {
  ensureHappyDomInstalled();
  const { isNavalFleetVisible } = await import('../map/navalFleetsRenderer');
  const labelThresholds = getMapLabelThresholds('BALANCED', false);
  const thresholds = getArmyVisibilityZoomThresholds(labelThresholds, 'POLITICAL');
  const playerFleet: NavalFleet = {
    id: 'fleet_tr',
    ownerId: 'TUR',
    name: 'Akdeniz Filosu',
    coords: [29, 41],
    ships: { heavy: 2, ranged: 1, fast: 2 },
    navalTier: 3,
    morale: 100,
    hp: 100,
    maxHp: 100,
    portTerritoryId: null,
    targetCoords: null,
    targetPortTerritoryId: null,
    mission: 'PATROL',
  } as unknown as NavalFleet;
  const foreignFleet: NavalFleet = { ...playerFleet, id: 'fleet_gr', ownerId: 'GRC' };
  // Uzak denizlerde yabancı filo çizilmez (local theater kuralı, kara ordularıyla
  // aynı): oyuncunun kendi eyaleti tiyatro merkezini belirler.
  const theaterTerritories = {
    TUR_HOME: {
      id: 'TUR_HOME',
      name: 'TUR_HOME',
      ownerId: 'TUR',
      coreOwnerId: 'TUR',
      centroid: [29, 41],
      neighbors: [],
      isOccupied: false,
    },
  } as unknown as Record<string, Territory>;

  assert.equal(
    isNavalFleetVisible({
      fleet: playerFleet,
      playerNationId: 'TUR',
      territories: {},
      fogOfWarEnabled: false,
      zoomK: thresholds.playerArmyMinZoom - 0.05,
      minPlayerZoom: thresholds.playerArmyMinZoom,
      minForeignZoom: thresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    false,
    'Player naval fleet must hide below playerArmyMinZoom'
  );
  assert.equal(
    isNavalFleetVisible({
      fleet: playerFleet,
      playerNationId: 'TUR',
      territories: {},
      fogOfWarEnabled: false,
      zoomK: thresholds.playerArmyMinZoom + 0.05,
      minPlayerZoom: thresholds.playerArmyMinZoom,
      minForeignZoom: thresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    true,
    'Player naval fleet must show at/above playerArmyMinZoom'
  );
  assert.equal(
    isNavalFleetVisible({
      fleet: foreignFleet,
      playerNationId: 'TUR',
      territories: theaterTerritories,
      fogOfWarEnabled: false,
      zoomK: thresholds.foreignArmyMinZoom - 0.05,
      minPlayerZoom: thresholds.playerArmyMinZoom,
      minForeignZoom: thresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    false,
    'Foreign naval fleet must hide below foreignArmyMinZoom'
  );
  assert.equal(
    isNavalFleetVisible({
      fleet: foreignFleet,
      playerNationId: 'TUR',
      territories: theaterTerritories,
      fogOfWarEnabled: false,
      zoomK: thresholds.foreignArmyMinZoom + 0.05,
      minPlayerZoom: thresholds.playerArmyMinZoom,
      minForeignZoom: thresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    true,
    'Foreign naval fleet must show at/above foreignArmyMinZoom'
  );
  assert.equal(
    isNavalFleetVisible({
      fleet: { ...foreignFleet, coords: [100, 10] },
      playerNationId: 'TUR',
      territories: theaterTerritories,
      fogOfWarEnabled: false,
      zoomK: thresholds.foreignArmyMinZoom + 0.05,
      minPlayerZoom: thresholds.playerArmyMinZoom,
      minForeignZoom: thresholds.foreignArmyMinZoom,
      selectedNavalFleetId: null,
    }),
    false,
    'Foreign naval fleet far from the player theater must stay hidden even when zoomed in'
  );
});

test('CLOCK_SPEED_PROFILES accelerates all 5 game speeds while preserving monotonic order', () => {
  assert.ok(CLOCK_SPEED_PROFILES[1].intervalMs <= 260, '1x speed should be accelerated');
  assert.ok(CLOCK_SPEED_PROFILES[2].intervalMs <= 185, '2x speed should be accelerated');
  assert.ok(CLOCK_SPEED_PROFILES[3].intervalMs <= 125, '3x speed should be accelerated');
  assert.ok(CLOCK_SPEED_PROFILES[4].intervalMs <= 85, '4x speed should be accelerated');
  assert.ok(CLOCK_SPEED_PROFILES[5].intervalMs <= 52, '5x speed should be accelerated');

  assert.ok(CLOCK_SPEED_PROFILES[1].intervalMs > CLOCK_SPEED_PROFILES[2].intervalMs);
  assert.ok(CLOCK_SPEED_PROFILES[2].intervalMs > CLOCK_SPEED_PROFILES[3].intervalMs);
  assert.ok(CLOCK_SPEED_PROFILES[3].intervalMs > CLOCK_SPEED_PROFILES[4].intervalMs);
  assert.ok(CLOCK_SPEED_PROFILES[4].intervalMs > CLOCK_SPEED_PROFILES[5].intervalMs);
});

test('ConstructionDrawer opens dedicated city picker on click and triggers batch build on long press', async () => {
  ensureHappyDomInstalled();
  const { ConstructionDrawer } = await import('../components/drawers/ConstructionDrawer');

  const world = initializeWorld2026('STANDARD_2026');
  const pickedNation = Object.values(world.nations).find(
    (n) => Object.values(world.territories).filter((t) => t.ownerId === n.id).length >= 5
  )!;
  const playerNation = { ...pickedNation, treasury: 500_000, legacyPoints: 200 };
  const batchCalls: string[] = [];

  const { calculateNationEconomy } = await import('./simulationEngine');
  const playerEconomy = calculateNationEconomy(
    playerNation,
    world.territories,
    world.nations,
    world.relations,
    [],
    [],
    'STANDARD_2026'
  );
  const firstTerritory =
    Object.values(world.territories).find((t) => t.ownerId === playerNation.id) || null;

  const props: CommandDrawersProps = {
    activeTab: 'CONSTRUCTION',
    onClose: () => {},
    playerNation,
    playerEconomy,
    selectedTerritory: firstTerritory,
    territories: world.territories,
    nations: { ...world.nations, [playerNation.id]: playerNation },
    relations: world.relations,
    wars: [],
    movements: [],
    moveRatio: 1,
    onSetMoveRatio: () => {},
    onStartArmyOrderMode: () => {},
    onExecuteArmyMove: () => {},
    onRecruitUnit: () => {},
    onRecruitOrAssignGeneral: () => {},
    onUpgradeBuilding: () => {},
    onBatchUpgradeBuilding: (buildingType) => {
      batchCalls.push(buildingType);
    },
    onInvestSpecialtyProduction: () => {},
    activeConstructionSelection: { kind: 'BUILDING', building: 'factory' },
    onChangeConstructionSelection: () => {},
    onAssimilateTerritory: () => {},
    onFormEmpire: () => {},
    onUpdateTaxRate: () => {},
    onUpdateBudget: () => {},
    onCentralBankIntervention: () => {},
    onIssueWarBonds: () => {},
    onChangeIdeology: () => {},
    onUnlockTech: () => {},
    onEnactReform: () => {},
    onDiplomaticAction: () => {},
    onPeaceDeal: () => {},
    onSelectTerritory: () => {},
    onModernizeNationalArmy: () => {},
    onSiegeBombardment: () => {},
    gameMode: 'STANDARD_2026',
  };

  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;

  try {
    await act(async () => {
      root = createRoot(container);
      root.render(React.createElement(ConstructionDrawer, props));
    });

    // 1. Initially in Catalog view: building card visible, NO bottom city list
    const factoryBtn = container.querySelector('[data-testid="construction-item-bld:factory"]') as HTMLButtonElement | null;
    assert.ok(factoryBtn, 'Factory building card should render in Catalog view');
    assert.equal(
      container.querySelector('[data-testid="construction-city-list"]'),
      null,
      'Bottom city list must be removed from Catalog view'
    );

    // The info panel explains the real effects without opening construction or changing selection.
    const infoBtn = factoryBtn.parentElement?.querySelector('button[aria-label$="detay bilgisi"]') as HTMLButtonElement | null;
    assert.ok(infoBtn);
    await act(async () => { infoBtn.click(); });
    const info = container.querySelector('[data-testid="construction-info-bld:factory"]');
    assert.ok(info);
    assert.match(info.textContent || '', /Ne işe yarar/);
    assert.match(info.textContent || '', /üretim hesabını/);
    assert.match(info.textContent || '', /Şartlar/);
    assert.match(info.textContent || '', /Bakım/);
    assert.match(info.textContent || '', /Yerel üretim/);
    assert.match(info.textContent || '', /net hazine geliri değildir/);
    assert.equal(container.querySelector('[data-testid="construction-city-picker-view"]'), null);
    await act(async () => { infoBtn.click(); });
    assert.equal(container.querySelector('[data-testid="construction-info-bld:factory"]'), null);

    // 2. Normal click opens dedicated City Selection view
    await act(async () => {
      factoryBtn.click();
    });

    assert.ok(
      container.querySelector('[data-testid="construction-city-picker-view"]'),
      'Clicking a building card should open the dedicated city picker view'
    );
    assert.ok(
      container.querySelector('[data-testid="construction-city-list"]'),
      'City picker view should display the city list'
    );

    // 3. Back button returns to Catalog view
    const backBtn = container.querySelector('[data-testid="construction-back-btn"]') as HTMLButtonElement | null;
    assert.ok(backBtn, 'Back button should be visible in city picker view');
    await act(async () => {
      backBtn.click();
    });
    assert.equal(
      container.querySelector('[data-testid="construction-city-picker-view"]'),
      null,
      'Clicking back should return to Catalog view'
    );

    // 4. Long press (> HOLD_BUILD_DURATION_MS) triggers batch build across affordable cities
    const factoryBtnAgain = container.querySelector('[data-testid="construction-item-bld:factory"]') as HTMLButtonElement;
    const origPerfNow = performance.now.bind(performance);
    let mockNow = origPerfNow();
    performance.now = () => mockNow;
    try {
      await act(async () => {
        factoryBtnAgain.dispatchEvent(
          new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 50 })
        );
      });

      // Advance clock past HOLD_BUILD_DURATION_MS so RAF completes hold
      mockNow += HOLD_BUILD_DURATION_MS + 100;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 40));
      });

      assert.deepEqual(batchCalls, ['factory'], 'Press-and-hold should trigger batch upgrade for factory');
    } finally {
      performance.now = origPerfNow;
    }
  } finally {
    await act(async () => {
      root?.unmount();
    });
    container.remove();
  }
});
