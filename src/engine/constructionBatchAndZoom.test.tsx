import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { initializeWorld2026 } from './worldBuilder';
import { BUILDINGS } from '../data/world2026Data';
import {
  computeAffordableBatchPlan,
  HOLD_BUILD_DURATION_MS,
} from './constructionBatchHelper';
import {
  batchUpgradeBuildingDomain,
  computeBuildingUpgradeCost,
} from './actions/development/buildingUpgradeActions';
import { computeNationConstructionCapacity } from './energyAndConstructionEngine';
import { calculateBuildingConstructionDays, getBuildingDurationMultiplier } from './constructionDuration';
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

test('batch construction preview matches actual starts, resource costs, duration estimates, and exhausted-site behavior', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations).find((nation) =>
    Object.values(world.territories).filter((territory) => territory.ownerId === nation.id && !territory.isOccupied).length >= 8
  );
  assert.ok(nationSeed);
  const nation = { ...nationSeed, treasury: 1_000_000_000, legacyPoints: 100_000 };
  const owned = Object.values(world.territories).filter((territory) => territory.ownerId === nation.id);
  const nations = { ...world.nations, [nation.id]: nation };
  const plan = computeAffordableBatchPlan({ kind: 'BUILDING', buildingType: 'factory', playerNation: nation, ownedTerritories: owned });
  assert.ok(plan.affordableCount > 0);

  const patch = batchUpgradeBuildingDomain({
    territories: world.territories,
    nations,
    playerNationId: nation.id,
    building: 'factory',
    gameMode: 'STANDARD_2026',
  });
  assert.ok(patch.territories && patch.nations, 'Batch executor should start the planned construction');
  const started = plan.affordableTerritoryIds.map((id) => {
    const priorCount = world.territories[id].constructionQueue?.filter((entry) => entry.building === 'factory').length || 0;
    const newEntries = patch.territories![id].constructionQueue?.filter((entry) => entry.building === 'factory') || [];
    return { id, added: newEntries.length - priorCount, entry: newEntries[newEntries.length - 1] };
  }).filter((entry) => entry.added > 0);
  assert.deepEqual(started.map((entry) => entry.id), plan.affordableTerritoryIds);
  assert.equal(started.length, plan.affordableCount);
  assert.equal(started.reduce((sum, entry) => sum + (entry.entry?.goldCost || 0), 0), plan.totalGoldCost);
  assert.equal(
    nation.legacyPoints - (patch.nations![nation.id]?.legacyPoints ?? 0),
    plan.totalLegacyCost
  );
  const factory = BUILDINGS.find((building) => building.id === 'factory')!;
  const durationMult = getBuildingDurationMultiplier(nation);
  for (const entry of started) {
    const currentLevel = world.territories[entry.id].buildings?.factory || 0;
    assert.equal(
      entry.entry?.totalDays,
      calculateBuildingConstructionDays(factory.baseBuildDays, currentLevel, durationMult),
      'Started construction duration must match the duration helper used by the preview'
    );
  }

  const filledOwned = Object.values(patch.territories).filter((territory) => territory.ownerId === nation.id);
  const fullCapacity = computeNationConstructionCapacity(patch.nations[nation.id], patch.territories);
  assert.equal(fullCapacity.remainingSlots, 0);
  const fullPlan = computeAffordableBatchPlan({
    kind: 'BUILDING', buildingType: 'factory', playerNation: patch.nations[nation.id], ownedTerritories: filledOwned,
  });
  assert.ok(fullPlan.eligibleCount > 0, 'Other cities remain eligible after current sites are occupied');
  assert.equal(fullPlan.affordableCount, 0, 'The planner must not overbook a full national construction queue');
  const blocked = batchUpgradeBuildingDomain({
    territories: patch.territories, nations: patch.nations, playerNationId: nation.id,
    building: 'factory', gameMode: 'STANDARD_2026',
  });
  assert.match(blocked.toastMessage || '', /şantiye kapasitesi dolu/i);
});

test('batch construction review returns no starts when Gold or Legacy is insufficient', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations).find((nation) =>
    Object.values(world.territories).filter((territory) => territory.ownerId === nation.id && !territory.isOccupied).length >= 5
  );
  assert.ok(nationSeed);
  const owned = Object.values(world.territories).filter((territory) => territory.ownerId === nationSeed.id && !territory.isOccupied);

  const noGoldNation = { ...nationSeed, treasury: 0, legacyPoints: 10_000 };
  const noGoldPlan = computeAffordableBatchPlan({ kind: 'BUILDING', buildingType: 'factory', playerNation: noGoldNation, ownedTerritories: owned });
  assert.ok(noGoldPlan.eligibleCount > 0);
  assert.equal(noGoldPlan.affordableCount, 0);
  const noGoldAction = batchUpgradeBuildingDomain({
    territories: world.territories,
    nations: { ...world.nations, [nationSeed.id]: noGoldNation },
    playerNationId: nationSeed.id,
    building: 'factory',
    gameMode: 'STANDARD_2026',
  });
  assert.match(noGoldAction.toastMessage || '', /yetersiz hazine/i);

  const legacyTerritories = Object.fromEntries(Object.entries(world.territories).map(([id, territory]) => [id, {
    ...territory,
    ...(territory.ownerId === nationSeed.id ? { buildings: { ...territory.buildings, factory: 1 } } : {}),
    constructionQueue: (territory.constructionQueue || []).filter((entry) => entry.building !== 'factory'),
  }]));
  const noLegacyNation = { ...nationSeed, treasury: 1_000_000, legacyPoints: 0 };
  const upgradedOwned = Object.values(legacyTerritories).filter((territory) => territory.ownerId === nationSeed.id && !territory.isOccupied);
  const noLegacyPlan = computeAffordableBatchPlan({ kind: 'BUILDING', buildingType: 'factory', playerNation: noLegacyNation, ownedTerritories: upgradedOwned });
  assert.ok(noLegacyPlan.eligibleCount > 0);
  assert.equal(noLegacyPlan.affordableCount, 0, 'The preview must enforce Legacy affordability for upgrades');
  assert.equal(noLegacyPlan.totalLegacyCost, 0, 'A plan with no starts must not report spent Legacy');
  const noLegacyAction = batchUpgradeBuildingDomain({
    territories: legacyTerritories,
    nations: { ...world.nations, [nationSeed.id]: noLegacyNation },
    playerNationId: nationSeed.id,
    building: 'factory',
    gameMode: 'STANDARD_2026',
  });
  assert.match(noLegacyAction.toastMessage || '', /yetersiz .*miras/i);
});

test('batch planner excludes a building locked behind its base technology', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations).find((nation) =>
    Object.values(world.territories).some((territory) => territory.ownerId === nation.id)
  );
  assert.ok(nationSeed);

  const nation = {
    ...nationSeed,
    treasury: 1_000_000,
    legacyPoints: 10_000,
    unlockedTechs: (nationSeed.unlockedTechs || []).filter((techId) => techId !== 'sci_2'),
  };
  const owned = Object.values(world.territories).filter(
    (territory) => territory.ownerId === nation.id && !territory.isOccupied
  );
  const plan = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'highSchool',
    playerNation: nation,
    ownedTerritories: owned,
  });

  assert.equal(plan.eligibleCount, 0);
  assert.deepEqual(plan.affordableTerritoryIds, []);

  const action = batchUpgradeBuildingDomain({
    territories: world.territories,
    nations: { ...world.nations, [nation.id]: nation },
    playerNationId: nation.id,
    building: 'highSchool',
    gameMode: 'STANDARD_2026',
  });
  assert.match(action.toastMessage || '', /önce .* teknolojisini araştırmalısınız/i);
});

test('batch preview and execution share deterministic priority when GDP is tied', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationSeed = Object.values(world.nations).find((nation) =>
    Object.values(world.territories).filter(
      (territory) => territory.ownerId === nation.id && !territory.isOccupied && !territory.isCapital
    ).length >= 2
  );
  assert.ok(nationSeed);

  const available = Object.values(world.territories).filter(
    (territory) =>
      territory.ownerId === nationSeed.id &&
      !territory.isOccupied &&
      !territory.isCapital &&
      territory.id !== nationSeed.capitalTerritoryId
  );
  assert.ok(available.length >= 2);
  const expensive = {
    ...available[0],
    name: 'A - Öncelikli Pahalı Eyalet',
    baseGdp: 100,
    isCapital: false,
    buildings: { ...available[0].buildings, factory: 1 },
    constructionQueue: [],
  };
  const cheap = {
    ...available[1],
    name: 'Z - Ucuz Eyalet',
    baseGdp: 100,
    isCapital: false,
    buildings: { ...available[1].buildings },
    constructionQueue: [],
  };
  const factory = BUILDINGS.find((building) => building.id === 'factory')!;
  const provisionalNation = { ...nationSeed, treasury: 1_000_000, legacyPoints: 10_000 };
  const expensiveCost = computeBuildingUpgradeCost(factory.baseCost, 1, provisionalNation);
  const nation = { ...provisionalNation, treasury: expensiveCost };
  // Deliberately reverse the preview input order from the executor's territory record order.
  const territories = { [expensive.id]: expensive, [cheap.id]: cheap };
  const plan = computeAffordableBatchPlan({
    kind: 'BUILDING',
    buildingType: 'factory',
    playerNation: nation,
    ownedTerritories: [cheap, expensive],
  });
  const action = batchUpgradeBuildingDomain({
    territories,
    nations: { [nation.id]: nation },
    playerNationId: nation.id,
    building: 'factory',
    gameMode: 'STANDARD_2026',
  });
  const actualStartedIds = Object.values(action.territories || {})
    .filter((territory) =>
      (territory.constructionQueue || []).some((entry) => entry.building === 'factory')
    )
    .map((territory) => territory.id);

  assert.deepEqual(plan.affordableTerritoryIds, [expensive.id]);
  assert.deepEqual(actualStartedIds, plan.affordableTerritoryIds);
  assert.equal(plan.totalGoldCost, expensiveCost);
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

test('ConstructionDrawer previews batch cost and construction time before long-press batch confirmation', async () => {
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

    // 1. Initially in Catalog view: compact building card visible, NO recommendation banner, NO bottom city list
    assert.equal(
      container.querySelector('[data-testid="construction-recommended-action"]'),
      null,
      'Strategic recommendation strip should not clutter the construction menu'
    );
    const factoryBtn = container.querySelector('[data-testid="construction-item-bld:factory"]') as HTMLButtonElement | null;
    assert.ok(factoryBtn, 'Factory building card should render in Catalog view');
    const cardArtwork = factoryBtn.querySelector('[data-testid="construction-artwork-bld:factory"]') as HTMLDivElement | null;
    assert.ok(cardArtwork, 'Enlarged construction card artwork should render');
    assert.match(cardArtwork.className, /h-\[76px\]\s+sm:h-\[82px\]\s+lg:h-\[104px\]/, 'catalog artwork should use compact phone-friendly height so 4+ cards fit simultaneously');
    const artworkOverlay = cardArtwork.querySelector('[data-testid="construction-artwork-overlay-bld:factory"]');
    assert.ok(artworkOverlay, 'building title and effect info must be overlaid directly on the artwork');
    assert.ok(artworkOverlay.querySelector('h3')?.textContent?.includes('Fabrika'), 'building title should render on artwork overlay');
    const cardFooter = factoryBtn.querySelector('[data-testid="construction-card-footer-bld:factory"]');
    assert.ok(cardFooter, 'compact price and duration footer should render beneath artwork');
    assert.match(cardFooter.textContent || '', /Altın/, 'footer should display building cost');
    assert.match(cardFooter.textContent || '', /gün/, 'footer should display construction duration');
    assert.equal(
      container.querySelector('[data-testid="construction-city-list"]'),
      null,
      'Bottom city list must be removed from Catalog view'
    );

    // The info panel explains the real effects concisely without opening construction or changing selection.
    const infoBtn = factoryBtn.parentElement?.querySelector('button[aria-label$="detay bilgisi"]') as HTMLButtonElement | null;
    assert.ok(infoBtn);
    await act(async () => { infoBtn.click(); });
    const info = container.querySelector('[data-testid="construction-info-bld:factory"]');
    assert.ok(info);
    assert.match(info.textContent || '', /Ne işe yarar/);
    assert.match(info.textContent || '', /üretim gelirini büyütür/i);
    assert.match(info.textContent || '', /Şartlar/);
    assert.match(info.textContent || '', /Bakım/);
    assert.match(info.textContent || '', /Yerel üretim/);
    assert.equal(container.querySelector('[data-testid="construction-city-picker-view"]'), null);
    await act(async () => { infoBtn.click(); });
    assert.equal(container.querySelector('[data-testid="construction-info-bld:factory"]'), null);

    // Tümü view organizes buildings into proper sections instead of mixing categories
    for (const sec of ['ECONOMY', 'MILITARY', 'SCIENCE', 'DIPLOMACY']) {
      assert.ok(
        container.querySelector(`[data-testid="construction-section-${sec}"]`),
        `ALL tab must group buildings under section ${sec}`
      );
    }

    // Military tab exposes Shipyard alongside land military buildings; Science tab stays focused on science
    const milTab = container.querySelector('[data-testid="construction-filter-MILITARY"]') as HTMLButtonElement | null;
    assert.ok(milTab);
    await act(async () => { milTab.click(); });
    assert.ok(
      container.querySelector('[data-testid="construction-item-bld:shipyard"]'),
      'Military tab must include Shipyard for naval construction'
    );
    assert.ok(
      container.querySelector('[data-testid="construction-item-bld:roadNetwork"]'),
      'Military tab must include Road Network for army movement speed'
    );
    const allTab = container.querySelector('[data-testid="construction-filter-ALL"]') as HTMLButtonElement | null;
    assert.ok(allTab);
    await act(async () => { allTab.click(); });

    // 2. Normal click opens dedicated City Selection view
    const refreshedFactoryBtn = container.querySelector('[data-testid="construction-item-bld:factory"]') as HTMLButtonElement | null;
    assert.ok(refreshedFactoryBtn, 'Factory building card should remount cleanly after switching back to Tümü');
    await act(async () => {
      refreshedFactoryBtn.click();
    });

    assert.ok(
      container.querySelector('[data-testid="construction-city-picker-view"]'),
      'Clicking a building card should open the dedicated city picker view'
    );
    assert.ok(
      container.querySelector('[data-testid="construction-city-list"]'),
      'City picker view should display the city list'
    );

    // Batch action opens a cost + schedule review and does not execute until confirmed.
    const reviewPlanBtn = container.querySelector(
      '[data-testid="construction-city-view-build-all-btn"]'
    ) as HTMLButtonElement | null;
    assert.ok(reviewPlanBtn, 'Affordable batch should expose a review action');
    await act(async () => { reviewPlanBtn.click(); });
    const reviewPanel = container.querySelector('[data-testid="construction-batch-review"]');
    assert.ok(reviewPanel, 'Batch review panel should show before construction starts');
    assert.match(reviewPanel.textContent || '', /Toplam bedel/);
    assert.match(reviewPanel.textContent || '', /İnşaat süresi/);
    assert.match(reviewPanel.textContent || '', /gün/);
    assert.deepEqual(batchCalls, [], 'Opening a batch review must not spend or start construction');
    const cancelReview = container.querySelector('[data-testid="construction-batch-cancel"]') as HTMLButtonElement | null;
    assert.ok(cancelReview);
    await act(async () => { cancelReview.click(); });
    assert.equal(container.querySelector('[data-testid="construction-batch-review"]'), null);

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

    // 4. Long press starts the affordable batch immediately without confirmation review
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

      assert.equal(
        container.querySelector('[data-testid="construction-batch-review"]'),
        null,
        'Press-and-hold should start building immediately without opening confirmation review'
      );
      assert.deepEqual(batchCalls, ['factory'], 'Press-and-hold should start the affordable factory batch directly');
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
