import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { Window } from 'happy-dom';
import { initializeWorld2026 } from '../../engine/worldBuilder';
import { computeSmartCoreLoopAlerts } from '../../engine/gameplayFeelAndAlerts';
import { hasIdleAvailableNationalFocus } from '../../engine/nationalFocusEngine';
import { calculateNationEconomy } from '../../engine/simulationEngine';
import type { ActiveWar, Nation, Territory } from '../../types/game';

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
            return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` };
          }
          return nextLoad(url, context);
        },
      });
    }
    g.__flodaAssetHooksReady = true;
  }
  if (typeof globalThis.document !== 'undefined') return;
  const win = new Window({ url: 'http://localhost:3000/' });
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
  Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true });
  Object.defineProperty(globalThis, 'SVGElement', { value: win.SVGElement, configurable: true });
  Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: win.localStorage, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: win.sessionStorage, configurable: true });
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
}

test('computeSmartCoreLoopAlerts never emits RIVAL_BLOC ("denge bloğu kuruyor") alerts', () => {
  const world = initializeWorld2026('WW2_1934');
  const playerId = '792';
  const player = world.nations[playerId];
  assert.ok(player);
  player.activeResearch = {
    techId: 'tech_ww2_1',
    progress: 10,
    totalCost: 100,
    startedTick: 1,
  };
  player.treasury = 100; // suppress idle construction
  player.aggressiveExpansion = 0;

  const alerts = computeSmartCoreLoopAlerts({
    playerNation: player,
    playerNationId: playerId,
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    gameMode: 'WW2_1934',
    tick: 50,
    dismissedIds: {},
  });

  assert.equal(
    alerts.some((a) => a.kind === 'RIVAL_BLOC' || a.detail.includes('denge bloğu')),
    false,
    'RIVAL_BLOC alert must not be emitted'
  );
});

test('buildImperialParchmentAlerts automatically clears resolved supply, blockade, assimilation, incident, and construction tasks', async () => {
  ensureDom();
  const { buildImperialParchmentAlerts } = await import('./ImperialParchmentHub');

  const playerNation = {
    id: 'OTT',
    name: 'Türkiye',
    flagCode: 'TR',
    color: '#b91c1c',
    treasury: 15000,
    stability: 85,
    manpower: 40000,
    researchPoints: 50,
    legacyPoints: 0,
    techAdvantagePoints: 0,
    unlockedTechs: [],
    enactedReforms: [],
    advisors: { finance: 'a', military: 'b', diplomacy: 'c', interior: 'd' },
    activeResearch: { techId: 't1', progress: 1, totalCost: 100, startedTick: 1 },
    isPlayer: true,
    capitalTerritoryId: 't1',
    taxRate: 0.2,
    warExhaustion: 0,
    inflation: 0,
    governmentType: 'REPUBLIC',
  } as unknown as Nation;

  const rivalNation = {
    id: 'RUS',
    name: 'Sovyetler',
    flagCode: 'RU',
    color: '#991b1b',
    treasury: 3000,
    stability: 70,
    manpower: 20000,
    unlockedTechs: [],
    enactedReforms: [],
    isPlayer: false,
    capitalTerritoryId: 't2',
  } as unknown as Nation;

  const baseTerr = {
    id: 't1',
    name: 'Ankara',
    ownerId: 'OTT',
    population: 120000,
    economyScore: 100,
    garrison: 25000,
    centroid: [32.8, 39.9] as [number, number],
    neighbors: ['t2'],
    isCoastal: true,
    isCapital: true,
    assimilation: 40,
    isAssimilating: false,
    buildings: { supplyDepot: 1 },
    constructionQueue: [],
  } as unknown as Territory;

  const activeWar: ActiveWar = {
    id: 'war-1',
    name: 'Savaş',
    attackerId: 'OTT',
    defenderId: 'RUS',
    attackers: ['OTT'],
    defenders: ['RUS'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const makeEconomy = (terr: Territory, wars: ActiveWar[]) =>
    calculateNationEconomy(playerNation, { t1: terr }, { OTT: playerNation, RUS: rivalNation }, {}, [], wars);

  const unresolved = buildImperialParchmentAlerts({
    playerNation,
    playerNationId: 'OTT',
    playerEconomy: makeEconomy(baseTerr, [activeWar]),
    nations: { OTT: playerNation, RUS: rivalNation },
    territories: { t1: baseTerr },
    relations: {},
    wars: [activeWar],
    navalFleets: [],
    gameMode: 'WW2_1934',
    tick: 50,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: {
      id: 'blk-1',
      territoryId: 't1',
      territoryName: 'Ankara',
      enemyNationId: 'RUS',
      enemyNationName: 'Sovyetler',
      enemyFlagCode: 'RU',
      enemyFleetName: 'Karadeniz Filosu',
      troopsLost: 500,
      initialTroops: 5000,
      survivingTroops: 4500,
      lossPct: 10,
      createdAtMs: 1,
    },
    activeSupplyOverflowAlert: {
      id: 'ovf-1',
      territoryId: 't1',
      territoryName: 'Ankara',
      coords: [32.8, 39.9],
      currentTroops: 25000,
      supplyLimit: 18000,
      excessTroops: 7000,
      weatherLabel: 'Kış',
      isCapital: true,
      isCoastal: true,
      upgradeOptions: [
        { buildingId: 'supplyDepot', name: 'İkmal Deposu', currentLevel: 1, supplyBonusPerLevel: 5000, recommended: true },
      ],
      createdAtMs: 1,
    },
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [],
    postPeaceAssimilationPrompt: {
      id: 'pp-1',
      enemyName: 'Sovyetler',
      territoryIds: ['t1'],
      territoryNames: ['Ankara'],
      createdTick: 45,
    },
    newsEvents: [
      {
        id: 'bc-1',
        tick: 48,
        dateStr: '18 Eyl',
        title: 'Bina Tamamlandı',
        description: '',
        type: 'ECONOMY',
        buildingCompletion: { nationId: 'OTT', territoryId: 't1', building: 'factory', facilityLabel: 'Fabrika', level: 2 },
      },
    ],
  });

  const unresolvedKinds = new Set(unresolved.items.map((i) => i.kind));
  assert.ok(unresolvedKinds.has('NAVAL_BLOCKADE'));
  assert.ok(unresolvedKinds.has('SUPPLY_OVERFLOW'));
  assert.ok(unresolvedKinds.has('POST_PEACE_ASSIMILATION'));
  assert.ok(unresolvedKinds.has('TREASURY_DEVELOPMENT'));
  assert.ok(unresolvedKinds.has('BUILDING_COMPLETED'));

  // Now simulate the player completing the tasks directly (moving troops out, starting assimilation,
  // queuing construction, ending the war) WITHOUT pressing "Okundu / Kapat" in the parchment!
  const resolvedTerr: Territory = {
    ...baseTerr,
    garrison: 12000, // below supplyLimit (18000)
    isAssimilating: true,
    constructionQueue: [
      { id: 'cq-1', building: 'supplyDepot', targetLevel: 2, totalDays: 20, progressDays: 1, goldCost: 300 },
    ],
  };

  const resolved = buildImperialParchmentAlerts({
    playerNation,
    playerNationId: 'OTT',
    playerEconomy: makeEconomy(resolvedTerr, []),
    nations: { OTT: playerNation, RUS: rivalNation },
    territories: { t1: resolvedTerr },
    relations: {},
    wars: [], // war ended
    navalFleets: [],
    gameMode: 'WW2_1934',
    tick: 50,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: {
      id: 'blk-1',
      territoryId: 't1',
      territoryName: 'Ankara',
      enemyNationId: 'RUS',
      enemyNationName: 'Sovyetler',
      enemyFlagCode: 'RU',
      enemyFleetName: 'Karadeniz Filosu',
      troopsLost: 500,
      initialTroops: 5000,
      survivingTroops: 4500,
      lossPct: 10,
      createdAtMs: 1,
    },
    activeSupplyOverflowAlert: {
      id: 'ovf-1',
      territoryId: 't1',
      territoryName: 'Ankara',
      coords: [32.8, 39.9],
      currentTroops: 25000,
      supplyLimit: 18000,
      excessTroops: 7000,
      weatherLabel: 'Kış',
      isCapital: true,
      isCoastal: true,
      upgradeOptions: [
        { buildingId: 'supplyDepot', name: 'İkmal Deposu', currentLevel: 1, supplyBonusPerLevel: 5000, recommended: true },
      ],
      createdAtMs: 1,
    },
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [],
    postPeaceAssimilationPrompt: {
      id: 'pp-1',
      enemyName: 'Sovyetler',
      territoryIds: ['t1'],
      territoryNames: ['Ankara'],
      createdTick: 45,
    },
    newsEvents: [
      {
        id: 'bc-1',
        tick: 48,
        dateStr: '18 Eyl',
        title: 'Bina Tamamlandı',
        description: '',
        type: 'ECONOMY',
        buildingCompletion: { nationId: 'OTT', territoryId: 't1', building: 'factory', facilityLabel: 'Fabrika', level: 2 },
      },
    ],
  });

  const resolvedKinds = new Set(resolved.items.map((i) => i.kind));
  assert.equal(resolvedKinds.has('NAVAL_BLOCKADE'), false, 'blockade clears after peace');
  assert.equal(resolvedKinds.has('SUPPLY_OVERFLOW'), false, 'supply overflow clears after relieving garrison/queuing depot');
  assert.equal(resolvedKinds.has('POST_PEACE_ASSIMILATION'), false, 'assimilation prompt clears once assimilation starts');
  assert.equal(resolvedKinds.has('TREASURY_DEVELOPMENT'), false, 'treasury development clears once a build starts');
  assert.equal(resolvedKinds.has('BUILDING_COMPLETED'), false, 'completed building notice clears once a new build starts in that city');
});

test('hasIdleAvailableNationalFocus and BottomNavBar illuminate Yönetim red when National Focus is idle', async () => {
  ensureDom();
  const { BottomNavBar } = await import('./BottomNavBar');
  const world = initializeWorld2026('WW2_1934');
  const player = world.nations['792'];
  assert.ok(player);
  player.activeNationalFocus = null;
  player.completedFocusIds = [];
  player.treasury = 5000;

  assert.equal(hasIdleAvailableNationalFocus(player, 'WW2_1934'), true);

  player.activeNationalFocus = {
    focusId: 'focus_ind_workshops',
    startedTick: 1,
    progressDays: 5,
    durationDays: 40,
  };
  assert.equal(hasIdleAvailableNationalFocus(player, 'WW2_1934'), false);

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(BottomNavBar, {
        activeTab: 'NONE',
        activeWarCount: 0,
        isNationalFocusIdle: true,
        onSetActiveTab: () => {},
      })
    );
  });

  const govBtnIdle = container.querySelector('[data-testid="nav-tab-government"]');
  assert.ok(govBtnIdle);
  assert.equal(govBtnIdle.getAttribute('data-focus-idle'), 'true');
  assert.ok(govBtnIdle.className.includes('hud-nav-focus-alert'));
  assert.ok(container.querySelector('[data-testid="nav-gov-focus-idle-dot"]'));

  await act(async () => {
    root.render(
      React.createElement(BottomNavBar, {
        activeTab: 'NONE',
        activeWarCount: 0,
        isNationalFocusIdle: false,
        onSetActiveTab: () => {},
      })
    );
  });

  const govBtnBusy = container.querySelector('[data-testid="nav-tab-government"]');
  assert.ok(govBtnBusy);
  assert.equal(govBtnBusy.getAttribute('data-focus-idle'), null);
  assert.equal(govBtnBusy.className.includes('hud-nav-focus-alert'), false);
  assert.equal(container.querySelector('[data-testid="nav-gov-focus-idle-dot"]'), null);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});
