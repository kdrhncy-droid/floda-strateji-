import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { calculateNationEconomy } from '../engine/simulationEngine';
import { bindCanvasContextRecovery, isCanvas2dContextLost } from '../map/canvasContextRecovery';
import { SNOW_BLANKET_MAX_ALPHA, SNOW_CREVICE_MAX_ALPHA } from '../map/snowReliefRaster';
import {
  collectWarSupplyLineTargets,
  computeCurvedSupplySegment,
} from '../map/warSupplyLineRenderer';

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

test('RulerDynastyCard omits trait/Taarruz modifier chips and İdare/Diplomasi/Askerlik stat UI', async () => {
  ensureDom();
  const { RulerDynastyCard } = await import('../components/common/RulerDynastyCard');
  const world = initializeWorld2026('EMPIRES_1440');
  const player = world.nations['792'];
  assert.ok(player);

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(RulerDynastyCard, {
        nation: player,
        gameMode: 'EMPIRES_1440',
        tick: 10,
      })
    );
  });

  const text = container.textContent || '';
  assert.ok(container.querySelector('[data-testid="ruler-full-name"]'));
  assert.equal(text.includes('Taarruz'), false, 'Modifier chip Taarruz should be removed');
  assert.equal(text.includes('İdare'), false, 'İdare stat card should be removed');
  assert.equal(text.includes('Diplomasi'), false, 'Diplomasi stat card should be removed');
  assert.equal(text.includes('Askerlik'), false, 'Askerlik stat card should be removed');
  assert.equal(text.includes('/6'), false, 'Skill /6 counters should be removed');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('GovernmentTechDrawer clicking Odaklar opens National Focus Tree modal directly', async () => {
  ensureDom();
  const { GovernmentTechDrawer } = await import('../components/drawers/GovernmentTechDrawer');
  const world = initializeWorld2026('WW2_1934');
  const player = world.nations['792'];
  assert.ok(player);
  player.techAdvantagePoints = 2;

  let focusModalOpenedCount = 0;

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(GovernmentTechDrawer, {
        activeTab: 'GOVERNMENT',
        onClose: () => {},
        playerNation: player,
        playerEconomy: calculateNationEconomy(player, world.territories, world.nations, world.relations, [], []),
        selectedTerritory: null,
        territories: world.territories,
        nations: world.nations,
        relations: world.relations,
        wars: [],
        movements: [],
        moveRatio: 0.5,
        onSetMoveRatio: () => {},
        onStartArmyOrderMode: () => {},
        onExecuteArmyMove: () => {},
        onRecruitUnit: () => {},
        onRecruitOrAssignGeneral: () => {},
        onUpgradeBuilding: () => {},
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
        gameMode: 'WW2_1934',
        tick: 10,
        onStartResearch: () => {},
        onStartNationalFocus: () => {},
        onUpgradeTechAdvantage: () => {},
        onOpenFocusTreeModal: () => {
          focusModalOpenedCount += 1;
        },
      })
    );
  });

  const focusTab = container.querySelector('[data-testid="gov-tab-focuses"]') as HTMLButtonElement | null;
  assert.ok(focusTab);
  await act(async () => {
    focusTab.click();
  });
  assert.equal(focusModalOpenedCount, 1, 'Clicking Odaklar should directly invoke onOpenFocusTreeModal');

  const advTab = container.querySelector('[data-testid="gov-tab-advantages"]');
  assert.ok(advTab);
  assert.ok(advTab.className.includes('amber-950'), 'Avantaj tab should highlight when tech points are ready');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('BottomNavBar and ModernTopHudMetricsDock alert when unspent technology points are ready', async () => {
  ensureDom();
  const { BottomNavBar } = await import('../components/hud/BottomNavBar');
  const { ModernTopHudMetricsDock } = await import('../components/hud/ModernTopHudMetricsDock');

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(BottomNavBar, {
        activeTab: 'NONE',
        activeWarCount: 0,
        techAdvantagePoints: 2,
        isNationalFocusIdle: false,
        onSetActiveTab: () => {},
      })
    );
  });

  const govBtn = container.querySelector('[data-testid="nav-tab-government"]');
  assert.ok(govBtn);
  assert.equal(govBtn.getAttribute('data-tech-points-ready'), 'true');
  assert.equal(govBtn.getAttribute('data-focus-idle'), null);
  const govTechBadge = container.querySelector('[data-testid="nav-gov-tech-points-badge"]');
  assert.ok(govTechBadge);
  assert.equal(govTechBadge.textContent?.trim(), '+2');

  const world = initializeWorld2026('WW2_1934');
  const player = world.nations['792'];
  assert.ok(player);
  player.techAdvantagePoints = 3;
  player.unlockedTechs = ['sci_1', 'sci_2', 'mil_2'];
  player.activeResearch = { techId: 'sci_3', progress: 15, totalCost: 100, startedTick: 0 };
  const economy = calculateNationEconomy(player, world.territories, world.nations, world.relations, [], []);

  await act(async () => {
    root.render(
      React.createElement(ModernTopHudMetricsDock, {
        isModern: false,
        playerNation: player,
        gameMode: 'WW2_1934',
        playerEconomy: economy,
        recentRecruitFeedback: null,
        activeTab: 'NONE',
        treasuryLabel: '1.0K',
        dailyGoldSigned: '+10',
        populationLabel: '15M',
        researchPct: 40,
        researchMonthlyLabel: '+12/ay',
        legacyMonthlyLabel: '+1/ay',
        armyLabel: '120K',
        isSupplyCritical: false,
        isSupplyStrained: false,
        manpowerLabel: '50K',
        manpowerGrowthLabel: '100',
        isManpowerFull: false,
        isSpectatorMode: false,
        islandCls: '',
        islandDivideCls: '',
        topBorderCellCls: '',
        metricLabelCls: '',
        metricValueCls: '',
        metricSubMutedCls: '',
        metricActiveCls: '',
        metricHoverCls: '',
        onSetActiveTab: () => {},
      })
    );
  });

  const researchBtn = container.querySelector('[data-testid="hud-research-btn"]');
  assert.ok(researchBtn);
  assert.equal(researchBtn.getAttribute('data-tech-points-ready'), 'true');
  const hudTechBadge = container.querySelector('[data-testid="hud-tech-points-badge"]');
  assert.ok(hudTechBadge);
  assert.equal(hudTechBadge.textContent?.trim(), '+3');
  assert.ok(container.textContent?.includes('120K'), 'army count remains visible');
  assert.ok(!container.textContent?.includes('İkmal hazır'), 'healthy supply status text is omitted');

  await act(async () => {
    researchBtn!.dispatchEvent(new window.Event('touchstart', { bubbles: true }));
  });
  const scienceTip = container.querySelector('[data-testid="hud-hold-tooltip-research"]');
  assert.ok(scienceTip, 'touch-and-hold on Science opens its tooltip');
  assert.equal(scienceTip!.querySelector('[data-testid="hud-research-current-tier"]')?.textContent, '2');
  assert.equal(scienceTip!.querySelector('[data-testid="hud-research-max-tier"]')?.textContent, '3');
  assert.equal(scienceTip!.querySelector('[data-testid="hud-research-active-tier"]')?.textContent, '3');
  assert.match(scienceTip!.textContent || '', /En Yüksek Açılmış Teknoloji Seviyesi/);
  assert.match(scienceTip!.textContent || '', /Şu An Araştırdığın Seviye/);
  assert.match(scienceTip!.textContent || '', /Şimdi Araştırabileceğin En Yüksek Seviye/);
  await act(async () => {
    researchBtn!.dispatchEvent(new window.Event('touchend', { bubbles: true }));
  });
  assert.equal(container.querySelector('[data-testid="hud-hold-tooltip-research"]'), null);

  const armyButton = container.querySelector('[data-testid="hud-army-btn"]');
  assert.ok(armyButton);
  await act(async () => {
    armyButton!.dispatchEvent(new window.MouseEvent('mouseover', { bubbles: true }));
  });
  const armyTip = container.querySelector('[data-testid="hud-hold-tooltip-army"]');
  assert.ok(armyTip, 'army supply tooltip remains available');
  assert.match(armyTip!.textContent || '', /Ordu \/ İkmal Havuzu/);
  assert.match(armyTip!.textContent || '', /Bağlı Şehir Sayısı/);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('Winter snow relief alpha produces crisp luminous AoH3 snowpack without over-hazing', () => {
  assert.ok(
    SNOW_BLANKET_MAX_ALPHA >= 0.70 && SNOW_BLANKET_MAX_ALPHA <= 0.85,
    `SNOW_BLANKET_MAX_ALPHA (${SNOW_BLANKET_MAX_ALPHA}) should be vibrant AoH3 snow`
  );
  assert.ok(
    SNOW_CREVICE_MAX_ALPHA >= 0.45 && SNOW_CREVICE_MAX_ALPHA <= 0.65,
    `SNOW_CREVICE_MAX_ALPHA (${SNOW_CREVICE_MAX_ALPHA}) should keep ridge contrast crisp`
  );
});

test('collectWarSupplyLineTargets and computeCurvedSupplySegment automatically trace wartime front-line armies with smooth arcs', () => {
  const world = initializeWorld2026('WW2_1934');
  const trIds = Object.keys(world.territories).filter((id) => world.territories[id].ownerId === '792');
  assert.ok(trIds.length > 0);
  const borderTrId = trIds.find((id) =>
    world.territories[id].neighbors.some((nId) => world.territories[nId]?.ownerId !== '792')
  );
  assert.ok(borderTrId);
  const borderTr = world.territories[borderTrId];
  const enemyNeighborId = borderTr.neighbors.find((nId) => world.territories[nId]?.ownerId !== '792');
  assert.ok(enemyNeighborId);
  const enemyTerr = world.territories[enemyNeighborId];
  enemyTerr.stationedArmies = [
    { id: 'det-1', ownerId: '792', troops: 64000, units: { infantry: 64000, armor: 0, airDrone: 0 } },
  ];

  const war = {
    id: 'war-test',
    name: 'Test Savaşı',
    attackerId: '792',
    defenderId: enemyTerr.ownerId,
    attackers: ['792'],
    defenders: [enemyTerr.ownerId],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const targets = collectWarSupplyLineTargets({
    territories: world.territories,
    wars: [war],
    playerNationId: '792',
    selectedTerritoryId: null,
    armyOrderSourceId: null,
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(),
    transformK: 3.0,
    minArmyZoom: 2.15,
  });

  assert.ok(
    targets.some((t) => t.territoryId === enemyNeighborId && t.nationId === '792'),
    'Frontline expedition army in enemy territory should receive automatic wartime supply line'
  );

  const seaCurve = computeCurvedSupplySegment([100, 200], [300, 200], true);
  assert.equal(seaCurve.x0, 100);
  assert.equal(seaCurve.x1, 300);
  assert.ok(Math.abs(seaCurve.cy - 200) > 20, 'Maritime supply curve should bow smoothly');
});

test('canvasContextRecovery detects lost 2D contexts and invokes onRecover on contextrestored', () => {
  const listeners = new Map<string, () => void>();
  const fakeCanvas = {
    getContext: () => ({ isContextLost: () => true }),
    addEventListener: (ev: string, fn: () => void) => listeners.set(ev, fn),
    removeEventListener: (ev: string) => listeners.delete(ev),
  } as unknown as HTMLCanvasElement;

  assert.equal(isCanvas2dContextLost(fakeCanvas), true);

  let recovered = 0;
  const dispose = bindCanvasContextRecovery({
    canvas: fakeCanvas,
    onRecover: () => {
      recovered += 1;
    },
  });

  listeners.get('contextrestored')?.();
  assert.equal(recovered, 1);
  dispose();
  assert.equal(listeners.size, 0);
});


test('landscape command rail keeps all labeled actions and preserves Investment navigation', async () => {
  ensureDom();
  const { BottomNavBar } = await import('../components/hud/BottomNavBar');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  let openedTab: string | null = null;

  await act(async () => {
    root.render(
      React.createElement(BottomNavBar, {
        activeTab: 'NONE',
        activeWarCount: 0,
        isNationalFocusIdle: false,
        onSetActiveTab: (tab) => {
          openedTab = tab;
        },
      })
    );
  });

  const expectedLabels = [
    'Eyalet',
    'Ekonomi',
    'Yatırım',
    'İnşaat',
    'Diplomasi',
    'Yönetim',
  ];
  const buttons = [...container.querySelectorAll('.modern-rail-item')];
  assert.equal(buttons.length, expectedLabels.length, 'all six streamlined command-rail actions remain mounted');
  for (const [index, label] of expectedLabels.entries()) {
    assert.equal(buttons[index].querySelector('.modern-rail-label')?.textContent, label);
  }
  assert.ok(
    container.querySelector('[data-modern-left-rail="true"]'),
    'the rail exposes the short-landscape responsive layout hook'
  );

  const investmentButton = container.querySelector('[data-testid="nav-tab-economy_invest"]') as HTMLButtonElement | null;
  assert.ok(investmentButton);
  await act(async () => {
    investmentButton!.click();
  });
  assert.equal(openedTab, 'ECONOMY_INVEST', 'Investment opens the unified Investment Hub');

  await act(async () => {
    root.render(
      React.createElement(BottomNavBar, {
        activeTab: 'POPULATION_GROWTH',
        activeWarCount: 0,
        isNationalFocusIdle: false,
        onSetActiveTab: (tab) => {
          openedTab = tab;
        },
      })
    );
  });
  const activeInvestBtn = container.querySelector('[data-testid="nav-tab-economy_invest"]') as HTMLButtonElement | null;
  assert.equal(activeInvestBtn?.getAttribute('aria-pressed'), 'true', 'Yatırım highlights for sub-investment modes');

  await act(async () => {
    root.unmount();
  });
  container.remove();
});
