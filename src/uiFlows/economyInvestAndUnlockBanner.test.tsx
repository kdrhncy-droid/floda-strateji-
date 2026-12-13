import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { initializeWorld2026 } from '../engine/worldBuilder';
import { computeProvinceMaxEconomyInvestment } from '../engine/civilizationLegacyEngine';
import {
  investInProvinceEconomyDomain,
  unlockCivilizationLegacyDomain,
} from '../engine/actions/legacyAndInvestmentActions';
import { upgradeTechAdvantageDomain } from '../engine/actions/techAndReformActions';
import {
  getEconomyInvestmentFillColor,
  getHexRelativeLuminance,
} from '../map/economyInvestmentMapColors';
import {
  shouldAutoDismissUnlockBanner,
  UNLOCK_BANNER_RUNNING_DISMISS_MS,
  UnlockNotificationBanner,
  EconomyCapWarningToast,
} from '../components/hud/UnlockNotificationBanner';
import type { CommandDrawersProps } from '../components/drawers/drawerTypes';
import type { UnlockBannerNotification } from '../types/game';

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

test('shouldAutoDismissUnlockBanner stays false when paused (speed 0) and true when running', () => {
  assert.equal(shouldAutoDismissUnlockBanner(0), false);
  assert.equal(shouldAutoDismissUnlockBanner(1), true);
  assert.equal(shouldAutoDismissUnlockBanner(2), true);
  assert.equal(shouldAutoDismissUnlockBanner(3), true);
  assert.equal(shouldAutoDismissUnlockBanner(4), true);
  assert.equal(shouldAutoDismissUnlockBanner(5), true);
  assert.equal(UNLOCK_BANNER_RUNNING_DISMISS_MS, 1000);
});

test('UnlockNotificationBanner persists while paused, auto-dismisses in 1s when running, and closes on click', async (t) => {
  ensureDom();
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;

  const sampleBanner: UnlockBannerNotification = {
    id: 'test_adv_1',
    category: 'Medeniyet Avantajı',
    title: 'Disiplin - Kilidi Açıldı',
    subtitle: 'DİSİPLİN: KAYIPLAR AZALDI',
    kind: 'TECH_ADVANTAGE',
    createdAtMs: Date.now(),
  };

  let dismissCount = 0;
  const onDismiss = () => {
    dismissCount += 1;
  };

  try {
    // 1. Paused (speed === 0): stays visible even after 5 seconds
    await act(async () => {
      root = createRoot(container);
      root.render(
        React.createElement(UnlockNotificationBanner, {
          banner: sampleBanner,
          speed: 0,
          onDismiss,
        })
      );
    });
    const elPaused = container.querySelector('[data-testid="unlock-notification-banner"]');
    assert.ok(elPaused, 'Banner should render when active');
    assert.equal(elPaused.getAttribute('data-unlock-paused'), 'true');
    assert.match(elPaused.textContent || '', /Medeniyet Avantajı/);
    assert.match(elPaused.textContent || '', /Disiplin - Kilidi Açıldı/);
    assert.match(elPaused.textContent || '', /DİSİPLİN: KAYIPLAR AZALDI/);

    await act(async () => {
      t.mock.timers.tick(5000);
    });
    assert.equal(dismissCount, 0, 'Banner must NOT auto-dismiss while game is paused');

    // 2. Resumed (speed === 2): does not dismiss at 900ms, auto-dismisses at 1000ms
    await act(async () => {
      root!.render(
        React.createElement(UnlockNotificationBanner, {
          banner: sampleBanner,
          speed: 2,
          onDismiss,
        })
      );
    });
    await act(async () => {
      t.mock.timers.tick(900);
    });
    assert.equal(dismissCount, 0, 'Banner should still be visible before 1000ms elapse');

    await act(async () => {
      t.mock.timers.tick(150);
    });
    assert.equal(dismissCount, 1, 'Banner must auto-dismiss after 1000ms when time is flowing');

    // 3. Click-to-dismiss while paused
    dismissCount = 0;
    await act(async () => {
      root!.render(
        React.createElement(UnlockNotificationBanner, {
          banner: sampleBanner,
          speed: 0,
          onDismiss,
        })
      );
    });
    const btn = container.querySelector('[data-testid="unlock-notification-banner"] button') as HTMLButtonElement | null;
    assert.ok(btn);
    await act(async () => {
      btn.click();
    });
    assert.equal(dismissCount, 1, 'Clicking the banner should dismiss it even when paused');
  } finally {
    t.mock.timers.reset();
    if (root) {
      await act(async () => {
        root!.unmount();
      });
    }
    container.remove();
  }
});

test('upgradeTechAdvantageDomain and unlockCivilizationLegacyDomain emit activeUnlockBanner', () => {
  const world = initializeWorld2026('STANDARD_2026');
  const nationId = '792';
  const baseNation = world.nations[nationId];
  assert.ok(baseNation);

  const nationsWithPoints = {
    ...world.nations,
    [nationId]: {
      ...baseNation,
      techAdvantagePoints: 3,
      legacyPoints: 500,
    },
  };

  const advPatch = upgradeTechAdvantageDomain({
    advantageId: 'ARMY_DISCIPLINE',
    nations: nationsWithPoints,
    playerNationId: nationId,
  });
  assert.ok(advPatch.activeUnlockBanner, 'Upgrading a tech advantage must emit activeUnlockBanner');
  assert.equal(advPatch.activeUnlockBanner.kind, 'TECH_ADVANTAGE');
  assert.equal(advPatch.activeUnlockBanner.category, 'Medeniyet Avantajı');
  assert.match(advPatch.activeUnlockBanner.title, /Kilidi Açıldı/);

  const legPatch = unlockCivilizationLegacyDomain({
    legacyId: 'EFFICIENT_TAXATION',
    nations: nationsWithPoints,
    playerNationId: nationId,
  });
  assert.ok(legPatch.activeUnlockBanner, 'Unlocking a civilization legacy must emit activeUnlockBanner');
  assert.equal(legPatch.activeUnlockBanner.kind, 'LEGACY');
  assert.equal(legPatch.activeUnlockBanner.category, 'Medeniyet Mirası');
  assert.match(legPatch.activeUnlockBanner.title, /Kilidi Açıldı/);
});

test('getEconomyInvestmentFillColor monotonically darkens on every investment and distinguishes foreign provinces', () => {
  const sampleOwned = {
    population: 4_500_000,
    isCapital: false,
    baseGdp: 60,
    economyInvested: 0,
  };
  const maxCap = computeProvinceMaxEconomyInvestment(sampleOwned);
  assert.ok(maxCap >= 4, 'Sample city should allow multiple economy investments');

  const colors: string[] = [];
  const luminances: number[] = [];
  for (let step = 0; step <= maxCap; step++) {
    const hex = getEconomyInvestmentFillColor(
      { ...sampleOwned, economyInvested: step },
      { id: '792' },
      true
    );
    colors.push(hex);
    luminances.push(getHexRelativeLuminance(hex));
  }

  for (let i = 1; i < luminances.length; i++) {
    assert.ok(
      luminances[i] < luminances[i - 1],
      `Investment step ${i} (${colors[i]}, lum=${luminances[i].toFixed(4)}) must be darker than step ${i - 1} (${colors[i - 1]}, lum=${luminances[i - 1].toFixed(4)})`
    );
  }

  const foreignHex = getEconomyInvestmentFillColor(sampleOwned, { id: '276' }, false);
  assert.notEqual(foreignHex, colors[0], 'Foreign province color must differ from player province color');
});

test('investInProvinceEconomyDomain emits "Maksimum insan sayısı" cap warning when maxed and EconomyInvestmentDrawer displays bars & allows clicking maxed cities', async () => {
  ensureDom();
  const { EconomyInvestmentDrawer } = await import('../components/drawers/EconomyInvestmentDrawer');
  const world = initializeWorld2026('STANDARD_2026');
  const nationId = '792';
  const playerNation = {
    ...world.nations[nationId],
    treasury: 500_000,
    legacyPoints: 5_000,
  };
  const ownedList = Object.values(world.territories).filter(
    (t) => t.ownerId === nationId && !t.isOccupied
  );
  assert.ok(ownedList.length >= 2);
  const targetProv = ownedList[0];
  const maxCap = computeProvinceMaxEconomyInvestment(targetProv);

  const maxedTerritories = {
    ...world.territories,
    [targetProv.id]: {
      ...targetProv,
      economyInvested: maxCap,
    },
  };
  const nations = { ...world.nations, [nationId]: playerNation };

  // 1. Domain action returns compact red-on-black cap warning payload
  const capPatch = investInProvinceEconomyDomain({
    territoryId: targetProv.id,
    territories: maxedTerritories,
    nations,
    playerNationId: nationId,
  });
  assert.ok(capPatch.economyCapWarning, 'Investing in a maxed province must emit economyCapWarning');
  assert.equal(capPatch.economyCapWarning.text, 'Maksimum insan sayısı');
  assert.equal(capPatch.economyCapWarning.territoryId, targetProv.id);

  // 2. EconomyCapWarningToast renders red text over semi-transparent black background
  const toastContainer = document.createElement('div');
  document.body.appendChild(toastContainer);
  let toastRoot: Root | null = null;
  try {
    await act(async () => {
      toastRoot = createRoot(toastContainer);
      toastRoot.render(
        React.createElement(EconomyCapWarningToast, {
          warning: capPatch.economyCapWarning!,
          onDismiss: () => {},
        })
      );
    });
    const toastEl = toastContainer.querySelector('[data-testid="economy-cap-warning-toast"]');
    assert.ok(toastEl, 'Cap warning toast must mount');
    assert.match(toastEl.className, /bg-black\/75/);
    assert.equal(toastEl.textContent?.trim(), 'Maksimum insan sayısı');
    assert.ok(toastEl.querySelector('.text-rose-400'), 'Warning text must be styled in red');
  } finally {
    if (toastRoot) {
      await act(async () => {
        toastRoot!.unmount();
      });
    }
    toastContainer.remove();
  }

  // 3. EconomyInvestmentDrawer renders progress bars and forwards clicks even when maxed
  const { calculateNationEconomy } = await import('../engine/simulationEngine');
  const playerEconomy = calculateNationEconomy(
    playerNation,
    maxedTerritories,
    nations,
    world.relations,
    [],
    [],
    'STANDARD_2026'
  );
  const clickedIds: string[] = [];
  const selectTerritoryCalls: string[] = [];
  const props: CommandDrawersProps = {
    activeTab: 'ECONOMY_INVEST',
    onClose: () => {},
    playerNation,
    playerEconomy,
    selectedTerritory: maxedTerritories[targetProv.id],
    territories: maxedTerritories,
    nations,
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
    onInvestSpecialtyProduction: () => {},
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
    onSelectTerritory: (tid) => {
      selectTerritoryCalls.push(tid);
    },
    onModernizeNationalArmy: () => {},
    onSiegeBombardment: () => {},
    onInvestInProvinceEconomy: (tid) => {
      if (tid) clickedIds.push(tid);
    },
    gameMode: 'STANDARD_2026',
  };

  const drawerContainer = document.createElement('div');
  document.body.appendChild(drawerContainer);
  let drawerRoot: Root | null = null;
  try {
    await act(async () => {
      drawerRoot = createRoot(drawerContainer);
      drawerRoot.render(React.createElement(EconomyInvestmentDrawer, props));
    });

    const maxedRow = drawerContainer.querySelector(
      `[data-testid="eco-invest-row-${targetProv.id}"]`
    ) as HTMLButtonElement | null;
    assert.ok(maxedRow, 'Maxed province row should render in EconomyInvestmentDrawer');
    assert.equal(maxedRow.getAttribute('data-maxed'), 'true');
    assert.equal(maxedRow.disabled, false, 'Maxed row must remain clickable so user receives cap warning');

    const progressBar = drawerContainer.querySelector(
      `[data-testid="eco-invest-bar-${targetProv.id}"]`
    );
    assert.ok(progressBar, 'Each province row must display a max-cap progress bar');
    assert.equal(progressBar.getAttribute('data-fill-pct'), '100');

    await act(async () => {
      maxedRow.click();
    });
    assert.deepEqual(clickedIds, [targetProv.id]);
    assert.deepEqual(
      selectTerritoryCalls,
      [],
      'Clicking a row in EconomyInvestmentDrawer must NOT call onSelectTerritory (which opens the city Territory drawer)'
    );
    // 4. Repeat counter (- / +) and "Ekonomiyi Sömür" toggle work and forward times to callbacks
    const exploitCalls: Array<{ id: string; times: number }> = [];
    const investCalls: Array<{ id: string; times: number }> = [];
    await act(async () => {
      drawerRoot!.render(
        React.createElement(EconomyInvestmentDrawer, {
          ...props,
          onInvestInProvinceEconomy: (tid, times) => {
            if (tid) investCalls.push({ id: tid, times: times ?? 1 });
          },
          onExploitProvinceEconomy: (tid, times) => {
            if (tid) exploitCalls.push({ id: tid, times: times ?? 1 });
          },
        })
      );
    });

    const incBtn = drawerContainer.querySelector('[data-testid="eco-repeat-inc"]') as HTMLButtonElement | null;
    assert.ok(incBtn, 'Repeat increment (+) button must render');
    await act(async () => {
      incBtn.click();
      incBtn.click();
    });
    assert.match(
      drawerContainer.querySelector('[data-testid="eco-repeat-count"]')?.textContent || '',
      /3/
    );

    const rowImg = maxedRow.querySelector('img');
    assert.ok(
      rowImg && rowImg.getAttribute('src')?.startsWith('/assets/resources/'),
      'Province row must render illustrated PNG resource icon artwork'
    );

    await act(async () => {
      maxedRow.click();
    });
    assert.deepEqual(investCalls, [{ id: targetProv.id, times: 3 }]);

    const exploitToggle = drawerContainer.querySelector(
      '[data-testid="eco-exploit-mode-toggle"]'
    ) as HTMLButtonElement | null;
    assert.ok(exploitToggle, 'Exploit Economy toggle button must render');
    await act(async () => {
      exploitToggle.click();
    });
    await act(async () => {
      maxedRow.click();
    });
    assert.deepEqual(exploitCalls, [{ id: targetProv.id, times: 3 }]);
  } finally {
    const { useEconomyInvestUiStore } = await import('../store/useEconomyInvestUiStore');
    useEconomyInvestUiStore.getState().reset();
    if (drawerRoot) {
      await act(async () => {
        drawerRoot!.unmount();
      });
    }
    drawerContainer.remove();
  }
});

test('investInProvinceEconomyMultiDomain and exploitProvinceEconomyDomain handle multi-repeat and cash-in payouts cleanly', async () => {
  const {
    investInProvinceEconomyMultiDomain,
    exploitProvinceEconomyDomain,
  } = await import('../engine/actions/economyInvestmentBatchActions');
  const world = initializeWorld2026('STANDARD_2026');
  const nationId = '792';
  const richNation = {
    ...world.nations[nationId],
    treasury: 500_000,
    legacyPoints: 5_000,
  };
  const target = Object.values(world.territories).find(
    (t) => t.ownerId === nationId && !t.isOccupied && computeProvinceMaxEconomyInvestment(t) >= 4
  );
  assert.ok(target);
  const nations = { ...world.nations, [nationId]: richNation };

  const multiPatch = investInProvinceEconomyMultiDomain({
    territoryId: target.id,
    times: 3,
    territories: world.territories,
    nations,
    playerNationId: nationId,
  });
  assert.ok(multiPatch.territories && multiPatch.nations);
  const afterInvest = multiPatch.territories[target.id];
  assert.ok(
    (afterInvest.economyInvested ?? 0) >= 3,
    '3x multi-invest should apply 3 investment steps in a single action'
  );
  assert.ok(
    multiPatch.nations[nationId].treasury < richNation.treasury,
    'Multi-invest should deduct gold'
  );

  const exploitPatch = exploitProvinceEconomyDomain({
    territoryId: target.id,
    times: 2,
    territories: multiPatch.territories,
    nations: multiPatch.nations,
    playerNationId: nationId,
  });
  assert.ok(exploitPatch.territories && exploitPatch.nations);
  assert.ok(
    exploitPatch.nations[nationId].treasury > multiPatch.nations[nationId].treasury,
    'Exploiting economy must inject immediate gold into the treasury'
  );
  assert.ok(
    (exploitPatch.territories[target.id].economyInvested ?? 0) <
      (afterInvest.economyInvested ?? 0),
    'Exploiting economy must reduce province economy investment level'
  );
});

test('all 18 illustrated transparent resource icon PNGs exist in public/assets/resources', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { RESOURCE_INFO } = await import('../data/world2026Data');
  for (const resKey of Object.keys(RESOURCE_INFO)) {
    const filePath = path.resolve(process.cwd(), 'public/assets/resources', `${resKey}.png`);
    assert.ok(fs.existsSync(filePath), `Missing illustrated resource icon PNG: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 500, `Illustrated resource PNG is unexpectedly empty: ${filePath}`);
  }
});

test('construction highlights & details omit inflation/unrest wording, stack percentage bonuses vertically, and remove artwork overlay icons', async () => {
  ensureDom();
  const {
    BUILDING_CLEAR_HIGHLIGHTS,
    BUILDING_DETAILS,
    BUILDING_PURPOSE,
    formatSpecialtyNumericBonuses,
  } = await import('../engine/buildingImpactPreview');
  const { SPECIALTY_PRODUCTION_OPTIONS } = await import('../engine/empireAndArmyActions');
  const { ConstructionDrawer } = await import('../components/drawers/ConstructionDrawer');
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  // 1. No inflation or unrest/crime mentions across highlights, purposes, and details
  for (const [bKey, lines] of Object.entries(BUILDING_CLEAR_HIGHLIGHTS)) {
    for (const line of lines) {
      assert.doesNotMatch(line, /enflasyon|huzursuzluk|suç|isyan/i, `${bKey} highlight must omit inflation/unrest`);
      if (/\d/.test(line)) {
        assert.match(line, /%/, `${bKey} numeric highlight "${line}" must use percentages`);
      }
    }
    assert.doesNotMatch(BUILDING_PURPOSE[bKey as keyof typeof BUILDING_PURPOSE] || '', /enflasyon|huzursuzluk|suç|isyan/i);
    assert.doesNotMatch(BUILDING_DETAILS[bKey as keyof typeof BUILDING_DETAILS] || '', /enflasyon|huzursuzluk|suç|isyan/i);
  }

  for (const opt of SPECIALTY_PRODUCTION_OPTIONS) {
    const bonuses = formatSpecialtyNumericBonuses(opt.gdpBonus, opt.buildingBoost, opt.shortName);
    assert.equal(bonuses.length, 2);
    for (const line of bonuses) {
      assert.match(line, /%/, `Specialty ${opt.id} bonus "${line}" must use percentage`);
    }
  }

  // 2. Rendered ConstructionDrawer cards stack bonuses vertically without icons on top of artwork
  const world = initializeWorld2026('STANDARD_2026');
  const nationId = '792';
  const playerNation = {
    ...world.nations[nationId],
    unlockedTechs: [...(world.nations[nationId].unlockedTechs || [])],
  };
  // Ensure an owned province has ALTIN so spec:ALTIN_MINT renders
  const owned = Object.values(world.territories).filter((t) => t.ownerId === nationId && !t.isOccupied);
  assert.ok(owned.length > 0);
  const altinTerr = { ...owned[0], resource: 'ALTIN' as const };
  const territories = { ...world.territories, [altinTerr.id]: altinTerr };
  const nations = { ...world.nations, [nationId]: playerNation };
  const playerEconomy = calculateNationEconomy(playerNation, territories, nations, world.relations, [], [], 'STANDARD_2026');

  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = null;
  try {
    await act(async () => {
      root = createRoot(container);
      root.render(
        React.createElement(ConstructionDrawer, {
          activeTab: 'CONSTRUCTION',
          onClose: () => {},
          playerNation,
          playerEconomy,
          selectedTerritory: altinTerr,
          territories,
          nations,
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
          onInvestSpecialtyProduction: () => {},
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
        })
      );
    });

    const factoryArtwork = container.querySelector('[data-testid="construction-artwork-bld:factory"]');
    assert.ok(factoryArtwork);
    assert.equal(
      factoryArtwork.querySelectorAll('svg').length,
      0,
      'Construction artwork badges & text overlays must not render icons next to text'
    );
    const factoryOverlay = factoryArtwork.querySelector('[data-testid="construction-artwork-overlay-bld:factory"]');
    assert.ok(factoryOverlay);
    assert.ok(factoryOverlay.querySelector('.flex-col'), 'Effect lines must be stacked vertically');

    const altinOverlay = container.querySelector('[data-testid="construction-artwork-overlay-spec:ALTIN_MINT"]');
    assert.ok(altinOverlay);
    assert.match(altinOverlay.textContent || '', /%\d+ Ekonomi Artışı/);
    assert.match(altinOverlay.textContent || '', /%\d+ Ticaret Geliri/);
    assert.doesNotMatch(altinOverlay.textContent || '', /\+22|\+1\s/);
  } finally {
    if (root) {
      await act(async () => {
        root!.unmount();
      });
    }
    container.remove();
  }
});

test('computeWorldLockedResourceIconSize scales 1:1 with zoomK relative to province worldBounds like city names', async () => {
  const { computeWorldLockedResourceIconSize } = await import('../map/labels/mapLabelPolicy');
  const zooms = [2.0, 4.0, 6.0];
  const sized = zooms.map((zoomK) =>
    computeWorldLockedResourceIconSize({
      worldBounds: { width: 12, height: 10 },
      zoomK,
      isSelected: false,
    })
  );
  assert.equal(sized[0].worldIconSize, sized[1].worldIconSize);
  assert.equal(sized[1].worldIconSize, sized[2].worldIconSize);
  const ratio0 = sized[0].iconSize / zooms[0];
  const ratio1 = sized[1].iconSize / zooms[1];
  const ratio2 = sized[2].iconSize / zooms[2];
  assert.ok(Math.abs(ratio0 - ratio1) < 1e-6);
  assert.ok(Math.abs(ratio1 - ratio2) < 1e-6);

  const macro = computeWorldLockedResourceIconSize({
    worldBounds: { width: 4, height: 3.5 },
    zoomK: 0.7,
    isSelected: false,
  });
  assert.ok(macro.iconSize <= 6, `Zoomed-out small province resource icon must stay compact, got ${macro.iconSize}`);
});
