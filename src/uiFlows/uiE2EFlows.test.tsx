import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import type { CivilizationLegacyId } from '../types/game';
import type { CommandDrawersProps } from '../components/drawers/drawerTypes';

// Install static asset ESM loader hook (.jpg/.png/.svg/.mp3/.css) + DOM globals for full React 19 UI E2E tests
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

  // Stub 2D canvas context via Proxy for NationFlagCanvasBadge & charts inside drawers/modals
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
        set() {
          return true;
        },
      }
    );
    proto.getContext = () => ctxStub;
  }

  g.__flodaHappyDomReady = true;
}

async function mountComponent(element: React.ReactElement): Promise<{
  container: HTMLElement;
  unmount: () => Promise<void>;
}> {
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

test('E2E UI Flow 1: TitleMenuModal renders "FLODA: Floda ReignOf" branding and TopHudBar shows daily income sub-stats', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TitleMenuModal } = await import('../components/TitleMenuModal');
  const { TopHudBar } = await import('../components/hud/TopHudBar');
  const { calculateNationEconomy, computeNationManpowerCap } = await import(
    '../engine/simulationEngine'
  );

  useGameStore.getState().startNewGame();
  const state = useGameStore.getState();

  const titleView = await mountComponent(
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

  assert.ok(
    titleView.container.textContent?.includes('FLODA'),
    'Title menu must display FLODA main heading'
  );
  assert.ok(
    titleView.container.textContent?.includes('Floda ReignOf'),
    'Title menu must display new "Floda ReignOf" subtitle'
  );
  assert.ok(
    !titleView.container.textContent?.includes('Strateji Oyunu'),
    'Old generic "Strateji Oyunu" subtitle must be replaced'
  );
  const { UI_MODS_ENABLED, installUserModProfile } = await import('../data/modProfiles');
  const modsBtn = titleView.container.querySelector<HTMLButtonElement>(
    '[data-testid="menu-mods-btn"]'
  );
  if (UI_MODS_ENABLED) {
    assert.ok(modsBtn, 'Main menu should expose the mod library without adding another menu layer');
    await act(async () => {
      modsBtn.click();
    });
    assert.ok(
      titleView.container.querySelector('[data-testid="mod-manager-view"]'),
      'Mod library should open as a full-screen main-menu view'
    );
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-original"]')?.getAttribute('data-active'),
      'true',
      'FLODA Original must be selected by default'
    );
    const modernProfileBtn = titleView.container.querySelector<HTMLButtonElement>(
      '[data-testid="mod-activate-modern-command"]'
    );
    assert.ok(modernProfileBtn, 'The built-in modern UI profile should be selectable');
    await act(async () => {
      modernProfileBtn.click();
    });
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-modern-command"]')?.getAttribute('data-active'),
      'true',
      'Selecting the modern UI profile should update the active badge'
    );
    const originalProfileBtn = titleView.container.querySelector<HTMLButtonElement>(
      '[data-testid="mod-activate-original"]'
    );
    assert.ok(originalProfileBtn, 'The immutable original profile should remain selectable');
    await act(async () => {
      originalProfileBtn.click();
    });
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-original"]')?.getAttribute('data-active'),
      'true',
      'Switching back must restore the original profile'
    );
    await act(async () => {
      installUserModProfile({
        schemaVersion: 1,
        id: 'test-user-theme',
        name: 'Oyuncu Teması',
        version: '1.0.0',
        description: 'Test için kişisel tema.',
        palette: { accent: '#62BBD1', surface: '#102238', text: '#E8F5F8' },
      });
    });
    const userProfileBtn = titleView.container.querySelector<HTMLButtonElement>(
      '[data-testid="mod-activate-test-user-theme"]'
    );
    assert.ok(userProfileBtn, 'Imported user themes should appear in the mod library');
    await act(async () => {
      userProfileBtn.click();
    });
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-test-user-theme"]')?.getAttribute('data-active'),
      'true',
      'User-created themes should be switchable'
    );
    const removeUserProfileBtn = titleView.container.querySelector<HTMLButtonElement>(
      '[data-testid="mod-remove-test-user-theme"]'
    );
    assert.ok(removeUserProfileBtn, 'User-created themes should expose a remove action');
    await act(async () => {
      removeUserProfileBtn.click();
    });
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-test-user-theme"]'),
      null,
      'Removing a user theme should delete it from the local catalog'
    );
    assert.equal(
      titleView.container.querySelector('[data-testid="mod-profile-card-original"]')?.getAttribute('data-active'),
      'true',
      'Removing the active user theme must restore FLODA Original'
    );
    await act(async () => {
      titleView.container.querySelector<HTMLButtonElement>('[data-testid="mod-manager-back-btn"]')?.click();
    });
  } else {
    assert.equal(modsBtn, null, 'Main menu hides Modlar while UI mods are temporarily disabled');
  }
  const newGameBtn = titleView.container.querySelector<HTMLButtonElement>(
    '[data-testid="menu-new-game-btn"]'
  );
  assert.ok(newGameBtn, 'Main menu should expose the New Game launcher');
  await act(async () => {
    newGameBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const scenarioCardBtn = titleView.container.querySelector<HTMLButtonElement>(
    '[data-testid="scenario-card-empires_1440"]'
  );
  assert.ok(scenarioCardBtn, 'Clicking New Game must open Step 1 Scenario Picker');
  await act(async () => {
    scenarioCardBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.ok(
    titleView.container.querySelector('[data-testid="new-game-interactive-map-selector"]'),
    'Selecting a scenario must open Step 2 full-screen interactive map setup'
  );
  assert.ok(
    titleView.container.querySelector('[data-testid="pregame-map-color-theme-selector"]'),
    'New Game map setup must expose the pre-campaign Map Color Theme selector'
  );
  await titleView.unmount();

  const playerNation = state.nations[state.playerNationId];
  const playerEcon = calculateNationEconomy(
    playerNation,
    state.territories,
    state.nations,
    state.relations,
    state.movements,
    state.wars,
    state.gameMode,
    state.seaArmies
  );
  const hudView = await mountComponent(
    React.createElement(TopHudBar, {
      playerNation,
      playerEconomy: playerEcon,
      playerManpowerCap: computeNationManpowerCap(playerNation, state.territories),
      activeTab: 'NONE',
      tick: state.tick,
      speed: state.speed,
      gameMode: state.gameMode,
      newsCount: 0,
      isMusicPlaying: false,
      onSetActiveTab: () => {},
      onSetSpeed: () => {},
      onTogglePause: () => {},
      onOpenSystemModal: () => {},
      onOpenNewsDrawer: () => {},
    })
  );

  const subLabels = Array.from(
    hudView.container.querySelectorAll('.modern-hud-metric-sub, .aoh3-stat-sub')
  ).map((el) => el.textContent?.trim() || '').filter(Boolean);
  assert.ok(
    subLabels.length >= 3,
    'TopHudBar must render daily gold, manpower, and research sub-labels'
  );
  const researchRate = hudView.container.querySelector('[data-testid="hud-research-monthly-rate"]')?.textContent?.trim();
  const manpowerGrowth = hudView.container.querySelector('[data-testid="hud-manpower-growth"]')?.textContent?.trim();
  assert.ok(researchRate && researchRate.startsWith('+'), 'TopHudBar must display monthly research rate');
  assert.ok(manpowerGrowth && manpowerGrowth.length > 0, 'TopHudBar must display manpower growth/status');
  await hudView.unmount();
});

test('E2E UI Flow 2: FullScreenTechTreeModal exposes 96-tech tree without "Hızlandır" button and StateReformsSection shows multi-stage Rise Eras', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { FullScreenTechTreeModal } = await import(
    '../components/modals/FullScreenTechTreeModal'
  );
  const { StateReformsSection } = await import(
    '../components/drawers/government/StateReformsSection'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  const {
    getReformsForMode,
    getArmyGenerationInfo,
    getNationModernizedTier,
  } = await import('../data/techAndArmyTiers');

  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const playerNation = s.nations[s.playerNationId];
  const playerEconomy = calculateNationEconomy(
    playerNation,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode,
    s.seaArmies
  );

  const techModal = await mountComponent(
    React.createElement(FullScreenTechTreeModal, {
      isOpen: true,
      playerNation,
      playerEconomy,
      gameMode: 'EMPIRES_1440',
      tick: s.tick,
      onClose: () => {},
      onStartResearch: s.startResearch,
      onStartResearchRoute: s.startResearchRoute,
      onClearResearchQueue: s.clearResearchQueue,
      onCancelResearch: s.cancelResearch,
      onToggleAutoResearch: s.toggleAutoResearch,
      onUpdateBudget: s.updateBudget,
      onOpenAdvantages: () => {},
    })
  );

  const buttons = Array.from(techModal.container.querySelectorAll('button')).map(
    (b) => (b.textContent || '').trim()
  );
  assert.ok(
    !buttons.some((label) => label === 'Hızlandır' || label.includes('Hızlandır (')),
    'Gold research boost ("Hızlandır") button must be completely removed from TechTree UI'
  );
  await techModal.unmount();

  const modTier = getNationModernizedTier(playerNation);
  void getArmyGenerationInfo('EMPIRES_1440', modTier);
  const reformsView = await mountComponent(
    React.createElement(StateReformsSection, {
      playerNation,
      playerEconomy,
      territories: s.territories,
      activeReforms: getReformsForMode('EMPIRES_1440'),
      gameMode: 'EMPIRES_1440',
      onFormEmpire: s.formEmpire,
      onEnactReform: s.enactReform,
      onChangeIdeology: s.changeIdeology,
      onModernizeNationalArmy: s.modernizeNationalArmy,
    })
  );
  assert.ok(
    reformsView.container.textContent?.includes('Ulusal Reformlar ve Kanunlar') &&
      !reformsView.container.textContent?.includes('Tarihî Yükseliş Dönemleri'),
    'StateReformsSection must display Ulusal Reformlar and omit Tarihî Yükseliş Dönemleri'
  );
  await reformsView.unmount();
});

test('E2E UI Flow 3: RecruitMercenarySection custom troop count hires exact gold-only mercenaries, and PostPeaceAssimilationModal + UnifiedWarAndPeaceModal SEPARATE_PEACE work end-to-end', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { RecruitMercenarySection } = await import(
    '../components/drawers/military/RecruitMercenarySection'
  );
  const { PostPeaceAssimilationBanner, AssimilationManagementModal } =
    await import('../components/modals/PostPeaceAssimilationModal');
  const { UnifiedWarAndPeaceModal } = await import(
    '../components/modals/UnifiedWarAndPeaceModal'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');
  const { getArmyGenerationInfo, getNationModernizedTier } = await import(
    '../data/techAndArmyTiers'
  );

  useGameStore.getState().startNewGame();
  // Give player ample gold to hire custom mercenaries and assimilate provinces
  useGameStore.setState((prev) => ({
    nations: {
      ...prev.nations,
      [prev.playerNationId]: {
        ...prev.nations[prev.playerNationId],
        treasury: 15000,
      },
    },
  }));

  const s = useGameStore.getState();
  const p = s.nations[s.playerNationId];
  const ownedProvs = Object.values(s.territories).filter(
    (t) => t.ownerId === s.playerNationId && !t.isOccupied
  );
  const targetCity = ownedProvs[0];
  const initialManpower = p.manpower;
  const econ = calculateNationEconomy(
    p,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode,
    s.seaArmies
  );

  // 1. Custom mercenary troop count UI -> click 5.000 preset & hire
  const modernizedTier = getNationModernizedTier(p);
  const mercView = await mountComponent(
    React.createElement(RecruitMercenarySection, {
      playerNation: p,
      playerEconomy: econ,
      activeRecruitCity: targetCity,
      ownedProvinces: ownedProvs,
      setRecruitCityId: () => {},
      modernizedTier,
      activeArmyGen: getArmyGenerationInfo(s.gameMode, modernizedTier),
      gameMode: s.gameMode,
      onSelectTerritory: () => {},
      onRecruitUnit: s.recruitUnit,
      onModernizeNationalArmy: s.modernizeNationalArmy,
      onHireMercenary: (tId, cId, customTroops) =>
        useGameStore.getState().hireMercenary(tId, cId, customTroops),
    })
  );

  // Switch to Mercenary sub-tab inside RecruitMercenarySection
  const mercSubTab = mercView.container.querySelector(
    '[data-testid="recruit-tab-mercenary"]'
  ) as HTMLButtonElement | null;
  assert.ok(mercSubTab, 'Mercenary recruitment tab button must exist');
  await act(async () => {
    mercSubTab!.click();
  });

  assert.ok(
    mercView.container.textContent?.includes('0 İG'),
    'Mercenary section must clearly state 0 İG (gold-only)'
  );
  const preset5k = mercView.container.querySelector(
    '[data-testid="mercenary-preset-5000"]'
  ) as HTMLButtonElement | null;
  assert.ok(preset5k, '5.000 preset button must exist');
  await act(async () => {
    preset5k!.click();
  });

  const hireBtn = mercView.container.querySelector(
    'button[data-testid^="hire-mercenary-"]'
  ) as HTMLButtonElement | null;
  assert.ok(hireBtn, 'Hire mercenary button must exist');
  await act(async () => {
    hireBtn!.click();
  });

  const afterMercState = useGameStore.getState();
  assert.equal(
    afterMercState.nations[s.playerNationId].manpower,
    initialManpower,
    'Hiring custom mercenaries via UI must spend 0 manpower'
  );
  assert.equal(
    afterMercState.territories[targetCity.id].recruitmentQueue?.[0]?.troops,
    5000,
    'Hiring after selecting 5.000 preset must queue 5,000 mercenaries'
  );
  await mercView.unmount();

  // 2. Post-peace assimilation banner -> open modal -> batch assimilate
  const nonCoreCityId = ownedProvs[1].id;
  useGameStore.setState((prev) => ({
    territories: {
      ...prev.territories,
      [nonCoreCityId]: {
        ...prev.territories[nonCoreCityId],
        coreOwnerId: '300',
        assimilation: 22,
        isOccupied: false,
        isAssimilating: false,
      },
    },
    postPeaceAssimilationPrompt: {
      id: 'prompt_e2e_1',
      enemyName: 'Bizans',
      territoryIds: [nonCoreCityId],
      territoryNames: [ownedProvs[1].name],
      createdTick: prev.tick,
    },
  }));

  let modalOpened = false;
  const bannerView = await mountComponent(
    React.createElement(PostPeaceAssimilationBanner, {
      prompt: useGameStore.getState().postPeaceAssimilationPrompt,
      playerNation: useGameStore.getState().nations[s.playerNationId],
      territories: useGameStore.getState().territories,
      onOpenAssimilationScreen: () => {
        modalOpened = true;
        useGameStore.getState().setShowAssimilationModal(true);
      },
      onBatchAssimilateNow: () => useGameStore.getState().batchAssimilate(),
      onDismiss: () => useGameStore.getState().dismissPostPeaceAssimilationPrompt(),
    })
  );
  const openBtn = bannerView.container.querySelector(
    '[data-testid="post-peace-open-assimilation-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openBtn, 'Post-peace assimilation banner button must render');
  await act(async () => {
    openBtn!.click();
  });
  assert.equal(modalOpened, true);
  await bannerView.unmount();

  const modalView = await mountComponent(
    React.createElement(AssimilationManagementModal, {
      open: true,
      playerNation: useGameStore.getState().nations[s.playerNationId],
      territories: useGameStore.getState().territories,
      highlightedTerritoryIds: [nonCoreCityId],
      onClose: () => useGameStore.getState().setShowAssimilationModal(false),
      onAssimilateTerritory: (id) => useGameStore.getState().assimilateTerritory(id),
      onBatchAssimilate: () => useGameStore.getState().batchAssimilate(),
      onSelectTerritory: () => {},
    })
  );
  const batchBtn = modalView.container.querySelector(
    '[data-testid="assimilation-modal-batch-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(batchBtn, 'Batch assimilate button must render inside modal');
  await act(async () => {
    batchBtn!.click();
  });
  assert.equal(
    useGameStore.getState().territories[nonCoreCityId].isAssimilating,
    true,
    'Clicking batch assimilate inside modal must start assimilation in store'
  );
  await modalView.unmount();

  // 3. UnifiedWarAndPeaceModal secondary participant SEPARATE_PEACE button
  const otherNations = Object.values(useGameStore.getState().nations).filter(
    (n) => n.id !== s.playerNationId && !n.isEliminated
  );
  const allyLeader = otherNations[0];
  const enemyLeader = otherNations[1];
  const allyWar = {
    id: 'e2e_ally_war',
    name: 'Müttefik Seferi',
    attackerId: allyLeader.id,
    defenderId: enemyLeader.id,
    attackers: [allyLeader.id, s.playerNationId],
    defenders: [enemyLeader.id],
    startedTick: 1,
    attackerWarScore: 10,
    casualtiesAttacker: 1000,
    casualtiesDefender: 1200,
  };
  let resolvedMode: string | null = null;
  const warModal = await mountComponent(
    React.createElement(UnifiedWarAndPeaceModal, {
      war: allyWar,
      playerWars: [allyWar],
      playerNationId: s.playerNationId,
      nations: useGameStore.getState().nations,
      territories: useGameStore.getState().territories,
      relations: useGameStore.getState().relations,
      movements: [],
      tick: 15,
      onSelectWar: () => {},
      onCallAllyToWar: () => {},
      onResolvePeaceConference: (req) => {
        resolvedMode = req.mode;
      },
      onClose: () => {},
    })
  );

  const sepBtn = warModal.container.querySelector(
    '[data-testid="separate-peace-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(
    sepBtn,
    'Secondary war participant must see "Savaştan Çekil (Ayrı Ateşkes)" button'
  );
  await act(async () => {
    sepBtn!.click();
  });
  assert.equal(resolvedMode, 'SEPARATE_PEACE');
  await warModal.unmount();
});

test('E2E UI Flow 4: Consolidated GovernmentTechDrawer 3-tab layout + launchers, and TechAdvantages construction discount sync with ConstructionDrawer', async () => {
  ensureHappyDomInstalled();

  const { useGameStore } = await import('../store/useGameStore');
  const { GovernmentTechDrawer } = await import(
    '../components/drawers/GovernmentTechDrawer'
  );
  const { TechAdvantagesSection } = await import(
    '../components/drawers/government/TechAdvantagesSection'
  );
  const { ConstructionDrawer } = await import(
    '../components/drawers/ConstructionDrawer'
  );
  type ConstructionDrawerProps = React.ComponentProps<typeof ConstructionDrawer>;
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  await act(async () => {
    useGameStore.getState().selectScenarioMode('EMPIRES_1440');
    useGameStore.getState().setCampaignDifficulty('HARD');
    useGameStore.getState().selectPlayerNation('792');
    useGameStore.getState().startNewGame();
  });

  const s0 = useGameStore.getState();
  assert.equal(s0.campaignDifficulty, 'HARD');

  // 1. Mount GovernmentTechDrawer, verify duplicate TECH/LEGACY tabs are gone and 1-click launchers work
  const econ0 = calculateNationEconomy(
    s0.nations[s0.playerNationId],
    s0.territories,
    s0.nations,
    s0.relations,
    s0.movements,
    s0.wars,
    s0.gameMode,
    s0.seaArmies,
    { tick: s0.tick, campaignDifficulty: s0.campaignDifficulty, isPlayer: true }
  );

  let openedTechModal = false;
  let openedLegacyModal = false;
  let openedInvestmentsModal = false;
  const govDrawerView = await mountComponent(
    React.createElement(GovernmentTechDrawer, {
      activeTab: 'GOVERNMENT',
      onClose: () => {},
      playerNation: s0.nations[s0.playerNationId],
      playerEconomy: econ0,
      selectedTerritory: null,
      territories: s0.territories,
      nations: s0.nations,
      relations: s0.relations,
      wars: s0.wars,
      movements: s0.movements,
      moveRatio: 1,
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
      onOpenFullScreenTechTree: () => {
        openedTechModal = true;
      },
      onOpenLegacyModal: () => {
        openedLegacyModal = true;
      },
      onOpenPlayerInvestments: () => {
        openedInvestmentsModal = true;
      },
      gameMode: 'EMPIRES_1440',
    })
  );

  assert.equal(
    govDrawerView.container.querySelector('[data-testid="gov-tab-tech"]'),
    null,
    'Duplicate inline Tech tab must be removed from GovernmentTechDrawer'
  );
  assert.equal(
    govDrawerView.container.querySelector('[data-testid="gov-tab-legacy"]'),
    null,
    'Duplicate inline Legacy tab must be removed from GovernmentTechDrawer'
  );
  await act(async () => {
    (
      govDrawerView.container.querySelector(
        '[data-testid="gov-open-tech-tree-btn"]'
      ) as HTMLButtonElement
    )?.click();
    (
      govDrawerView.container.querySelector(
        '[data-testid="gov-open-legacy-btn"]'
      ) as HTMLButtonElement
    )?.click();
    (
      govDrawerView.container.querySelector(
        '[data-testid="gov-open-investments-btn"]'
      ) as HTMLButtonElement
    )?.click();
  });
  assert.equal(openedTechModal, true);
  assert.equal(openedLegacyModal, true);
  assert.equal(openedInvestmentsModal, true);
  await govDrawerView.unmount();

  // 2. Grant 2 Tech Advantage Points, spend them on CONSTRUCTION_EFFICIENCY via TechAdvantagesSection,
  //    and verify ConstructionDrawer displays the discounted building cost!
  const baseDrawerProps = {
    activeTab: 'CONSTRUCTION' as const,
    selectedTerritory: null,
    territories: s0.territories,
    nations: s0.nations,
    relations: s0.relations,
    wars: s0.wars,
    movements: s0.movements,
    battles: [],
    playerEconomy: econ0,
    onClose: () => {},
    onSelectTerritory: () => {},
    onUpgradeBuilding: (tid: string, b: Parameters<typeof s0.upgradeBuilding>[1]) =>
      useGameStore.getState().upgradeBuilding(tid, b),
    onInvestSpecialtyProduction: () => {},
    onRecruitUnits: () => {},
    onHireMercenary: () => {},
    onModernizeArmy: () => {},
    onSetTaxRate: () => {},
    onUpdateBudget: () => {},
    onCentralBankIntervention: () => {},
    onWarBonds: () => {},
    onExecuteDiplomacy: () => {},
    onResolvePeace: () => {},
    onOpenPeaceConference: () => {},
    onOpenNationDiplomacy: () => {},
    onStartResearch: () => {},
    onUnlockTech: () => {},
    onEnactReform: () => {},
    onFormEmpire: () => {},
    onRecruitGeneral: () => {},
    onAssignGeneral: () => {},
    onToggleAiCommander: () => {},
    onSetAiCommanderStance: () => {},
    gameMode: 'EMPIRES_1440' as const,
  };

  const cDrawerBefore = await mountComponent(
    React.createElement(ConstructionDrawer, {
      ...baseDrawerProps,
      playerNation: useGameStore.getState().nations[s0.playerNationId],
    } as unknown as ConstructionDrawerProps)
  );
  const beforeText = cDrawerBefore.container.textContent || '';
  await cDrawerBefore.unmount();

  await act(async () => {
    const cur = useGameStore.getState().nations[s0.playerNationId];
    useGameStore.setState({
      nations: {
        ...useGameStore.getState().nations,
        [s0.playerNationId]: {
          ...cur,
          techAdvantagePoints: 2,
        },
      },
    });
  });

  for (let i = 0; i < 2; i++) {
    const advView = await mountComponent(
      React.createElement(TechAdvantagesSection, {
        playerNation: useGameStore.getState().nations[s0.playerNationId],
        onUpgradeTechAdvantage: (advId) =>
          useGameStore.getState().upgradeTechAdvantage(advId),
      })
    );
    const upgradeBuildBtn = advView.container.querySelector(
      '[data-testid="upgrade-advantage-btn-CONSTRUCTION_EFFICIENCY"]'
    ) as HTMLButtonElement | null;
    assert.ok(upgradeBuildBtn, 'CONSTRUCTION_EFFICIENCY upgrade button must exist');
    await act(async () => {
      upgradeBuildBtn!.click();
    });
    await advView.unmount();
  }

  assert.equal(
    useGameStore.getState().nations[s0.playerNationId].techAdvantages
      ?.CONSTRUCTION_EFFICIENCY,
    2
  );

  const cDrawerAfter = await mountComponent(
    React.createElement(ConstructionDrawer, {
      ...baseDrawerProps,
      playerNation: useGameStore.getState().nations[s0.playerNationId],
    } as unknown as ConstructionDrawerProps)
  );
  const afterText = cDrawerAfter.container.textContent || '';
  assert.notEqual(
    beforeText,
    afterText,
    'ConstructionDrawer must reflect the -%10 CONSTRUCTION_EFFICIENCY cost & duration discount'
  );
  await cDrawerAfter.unmount();
});

test('E2E UI Flow 5: ConstructionDrawer hides tech-locked buildings, EconomyDrawer invests with 1 click, Divan shows rank badge, and EnemyPeaceDictateModal applies terms', async () => {
  ensureHappyDomInstalled();

  const { useGameStore } = await import('../store/useGameStore');
  const { ConstructionDrawer } = await import(
    '../components/drawers/ConstructionDrawer'
  );
  const { EconomyDrawer } = await import('../components/drawers/EconomyDrawer');
  const { DivanCapitalSection } = await import(
    '../components/drawers/government/DivanCapitalSection'
  );
  const { EnemyPeaceDictateModal } = await import(
    '../components/modals/EnemyPeaceDictateModal'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');
  const { estimateProvinceEconomyInvestmentRoi } = await import('../engine/core/economyInvestmentRoi');
  const { computeNationTechMetrics } = await import('../data/world2026Data');

  await act(async () => {
    useGameStore.getState().selectScenarioMode('EMPIRES_1440');
    useGameStore.getState().selectPlayerNation('792');
    useGameStore.getState().startNewGame();
  });

  // Strip sci_1 / sci_2 so tech-gated buildings (school, highSchool) are locked
  await act(async () => {
    const s = useGameStore.getState();
    const p = s.nations[s.playerNationId];
    useGameStore.setState({
      nations: {
        ...s.nations,
        [s.playerNationId]: {
          ...p,
          treasury: 12000,
          unlockedTechs: [],
        },
      },
    });
  });

  const s = useGameStore.getState();
  const p = s.nations[s.playerNationId];
  const econ = calculateNationEconomy(
    p,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode,
    s.seaArmies
  );

  // 1. ConstructionDrawer must strictly hide tech-locked buildings
  const constructionView = await mountComponent(
    React.createElement(ConstructionDrawer, {
      activeTab: 'CONSTRUCTION',
      playerNation: p,
      selectedTerritory: null,
      territories: s.territories,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      battles: [],
      playerEconomy: econ,
      onClose: () => {},
      onSelectTerritory: () => {},
      onUpgradeBuilding: (tid: string, b: Parameters<typeof s.upgradeBuilding>[1]) =>
        useGameStore.getState().upgradeBuilding(tid, b),
      gameMode: 'EMPIRES_1440',
    } as unknown as React.ComponentProps<typeof ConstructionDrawer>)
  );

  assert.equal(
    constructionView.container.querySelector('[data-testid="construction-item-bld:school"]'),
    null,
    'Tech-locked school building must NOT be rendered in ConstructionDrawer'
  );
  assert.equal(
    constructionView.container.querySelector('[data-testid="construction-item-bld:highSchool"]'),
    null,
    'Tech-locked highSchool building must NOT be rendered in ConstructionDrawer'
  );
  assert.ok(
    constructionView.container.querySelector('[data-testid="construction-item-bld:factory"]'),
    'Unlocked factory building must render in ConstructionDrawer'
  );
  await constructionView.unmount();

  // 2. EconomyDrawer CITIES tab has direct 1-click province GDP invest button (no duplicate building construction)
  const investedTerritoryIds: string[] = [];
  const ecoView = await mountComponent(
    React.createElement(EconomyDrawer, {
      activeTab: 'ECONOMY',
      playerNation: { ...p, legacyPoints: 80 },
      selectedTerritory: null,
      territories: s.territories,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      battles: [],
      playerEconomy: econ,
      onClose: () => {},
      onSelectTerritory: () => {},
      onUpgradeBuilding: () => {},
      onInvestInProvinceEconomy: (tid?: string) => {
        if (tid) investedTerritoryIds.push(tid);
      },
      gameMode: 'EMPIRES_1440',
    } as unknown as React.ComponentProps<typeof EconomyDrawer>)
  );
  const citiesTab = ecoView.container.querySelector(
    '[data-testid="eco-tab-cities"]'
  ) as HTMLButtonElement | null;
  assert.ok(citiesTab);
  await act(async () => {
    citiesTab!.click();
  });
  const paybackSortBtn = ecoView.container.querySelector(
    '[data-testid="eco-cities-sort-payback"]'
  ) as HTMLButtonElement | null;
  assert.ok(paybackSortBtn, 'Cities tab must expose return-time sorting');
  await act(async () => {
    paybackSortBtn!.click();
  });
  assert.equal(paybackSortBtn.getAttribute('aria-pressed'), 'true');
  assert.match(paybackSortBtn.getAttribute('aria-label') || '', /Miras maliyeti hariç/);
  const cityRows = Array.from(
    ecoView.container.querySelectorAll('[data-testid^="eco-city-row-"]')
  ) as HTMLElement[];
  const ownedProvinceCount = Object.values(s.territories).filter(
    (owned) => owned.ownerId === p.id
  ).length;
  const investablePaybacks = Object.values(s.territories)
    .filter((t) => t.ownerId === p.id && !t.isOccupied)
    .map((t) => estimateProvinceEconomyInvestmentRoi(
      t,
      { ...p, legacyPoints: 80 },
      ownedProvinceCount
    ))
    .filter((roi) => roi.remainingCap > 0 && roi.paybackDays > 0)
    .map((roi) => roi.paybackDays);
  assert.ok(cityRows.length > 0, 'Cities tab must render owned province rows');
  assert.equal(
    Number(cityRows[0].dataset.paybackDays),
    Math.min(...investablePaybacks),
    'Return-time sorting must put the shortest-payback investable province first'
  );
  const selectedCityRows = cityRows.slice(0, 2);
  const selectedTerritoryIds = selectedCityRows.map((row) =>
    row.dataset.testid!.replace('eco-city-row-', '')
  );
  await act(async () => {
    for (const row of selectedCityRows) {
      (row.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    }
  });
  const bulkPreview = ecoView.container.querySelector(
    '[data-testid="eco-bulk-investment-preview"]'
  );
  assert.ok(bulkPreview, 'Selecting multiple provinces must show a pre-confirmation summary');
  assert.match(bulkPreview.textContent || '', /Miras maliyetini.*içermez/);
  const selectedRois = selectedTerritoryIds.map((id) =>
    estimateProvinceEconomyInvestmentRoi(
      s.territories[id],
      { ...p, legacyPoints: 80 },
      ownedProvinceCount
    )
  );
  const expectedBulkGold = selectedRois.reduce((sum, roi) => sum + roi.goldCost, 0);
  const expectedBulkLegacy = selectedRois.reduce((sum, roi) => sum + roi.legacyCost, 0);
  assert.ok(bulkPreview.textContent?.includes(expectedBulkGold.toLocaleString('tr-TR')));
  assert.ok(bulkPreview.textContent?.includes(`${expectedBulkLegacy} M`));
  const bulkConfirm = ecoView.container.querySelector(
    '[data-testid="eco-bulk-investment-confirm"]'
  ) as HTMLButtonElement | null;
  assert.ok(bulkConfirm, 'Bulk preview must offer confirmation when total resources are affordable');
  await act(async () => {
    bulkConfirm!.click();
  });
  assert.deepEqual(
    investedTerritoryIds,
    selectedTerritoryIds,
    'Bulk confirmation must invest once in each selected province'
  );

  const firstInvestBtn = ecoView.container.querySelector(
    'button[data-testid^="eco-city-invest-"]'
  ) as HTMLButtonElement | null;
  assert.ok(firstInvestBtn, 'Cities tab must expose 1-click province GDP invest button');
  await act(async () => {
    firstInvestBtn!.click();
  });
  assert.equal(
    investedTerritoryIds.length,
    3,
    'The single-province shortcut must still invoke the investment callback after bulk use'
  );
  await ecoView.unmount();

  // 3. DivanCapitalSection renders World Rank Badge
  const techMetrics = computeNationTechMetrics(p, s.territories, 'EMPIRES_1440', econ.dailyResearch);
  const divanView = await mountComponent(
    React.createElement(DivanCapitalSection, {
      playerNation: p,
      playerEconomy: econ,
      capitalTerritory: s.territories[p.capitalTerritoryId] || null,
      techMetrics,
      modernizedMilTier: 1,
      gameMode: 'EMPIRES_1440',
      tick: s.tick,
      playerWorldRank: 2,
      onSelectTerritory: () => {},
    })
  );
  assert.ok(
    divanView.container
      .querySelector('[data-testid="divan-world-rank-badge"]')
      ?.textContent?.includes('#2'),
    'DivanCapitalSection must display player world rank badge'
  );
  await divanView.unmount();

  // 4. EnemyPeaceDictateModal displays victor terms and invokes onAccept
  const otherNation = Object.values(s.nations).find(
    (n) => n.id !== p.id && !n.isEliminated
  )!;
  let acceptedDictate = false;
  const dictateView = await mountComponent(
    React.createElement(EnemyPeaceDictateModal, {
      offer: {
        id: 'dictate_ui_test',
        warId: 'war_ui_test',
        warName: 'Test Yenilgi Savaşı',
        winnerNationId: otherNation.id,
        annexedTerritoryIds: [p.capitalTerritoryId],
        annexedTerritoryNames: [s.territories[p.capitalTerritoryId]?.name || 'Başkent'],
        goldReparations: 450,
        vassalizePlayer: true,
        playerRemainingProvincesAfter: 2,
        createdTick: 40,
      },
      nations: s.nations,
      territories: s.territories,
      gameMode: 'EMPIRES_1440',
      tick: 40,
      onAccept: () => {
        acceptedDictate = true;
      },
    })
  );
  const acceptBtn = dictateView.container.querySelector(
    '[data-testid="accept-enemy-peace-dictate-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(acceptBtn, 'EnemyPeaceDictateModal accept CTA must render');
  await act(async () => {
    acceptBtn!.click();
  });
  assert.equal(acceptedDictate, true);
  await dictateView.unmount();
});

test('E2E UI Flow 6: WW2_1934 TitleMenu badge, BottomNavBar Ordu tab, and TechAdvantagesSection exact engine tier badges', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TitleMenuModal } = await import('../components/TitleMenuModal');
  const { BottomNavBar } = await import('../components/hud/BottomNavBar');
  const { TechAdvantagesSection } = await import(
    '../components/drawers/government/TechAdvantagesSection'
  );

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const state = useGameStore.getState();

  const titleView = await mountComponent(
    React.createElement(TitleMenuModal, {
      nations: state.nations,
      territories: state.territories,
      selectedMode: 'WW2_1934',
      selectedNationId: '792',
      hasSavedGame: false,
      settings: state.settings,
      onUpdateSettings: () => {},
      onSelectMode: () => {},
      onSelectNation: () => {},
      onStartNewGame: () => {},
      onLoadSavedGame: () => {},
    })
  );
  assert.ok(
    titleView.container.textContent?.includes('1934'),
    'TitleMenuModal must display 1934 year badge when WW2_1934 is selected'
  );
  await titleView.unmount();

  let clickedTab: string | null = null;
  const navView = await mountComponent(
    React.createElement(BottomNavBar, {
      activeTab: 'NONE',
      activeWarCount: 0,
      techAdvantagePoints: 2,
      onSetActiveTab: (tab) => {
        clickedTab = tab;
      },
    })
  );
  assert.ok(
    navView.container.textContent?.includes('Güç'),
    'BottomNavBar must expose the manpower investment tab for mobile players'
  );
  const orduBtn = Array.from(navView.container.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('Güç')
  );
  assert.ok(orduBtn, 'Ordu button must be interactive');
  await act(async () => {
    orduBtn!.click();
  });
  assert.equal(clickedTab, 'MANPOWER_INVEST');
  await navView.unmount();

  const playerWithAdv = {
    ...state.nations['792'],
    techAdvantagePoints: 3,
    techAdvantages: {
      ARMY_DISCIPLINE: 1,
      SIEGE_SPEED: 1,
      MANPOWER_GROWTH: 1,
      ASSIMILATION_SPEED: 1,
      DIPLOMATIC_REPUTATION: 1,
      RESEARCH_CAP: 1,
    },
  };
  const advView = await mountComponent(
    React.createElement(TechAdvantagesSection, {
      playerNation: playerWithAdv,
      onUpgradeTechAdvantage: () => {},
    })
  );
  const advText = advView.container.textContent || '';
  for (const expectedBadge of ['+%3.5', '+%8', '+%6', '+%12', '+18']) {
    assert.ok(
      advText.includes(expectedBadge),
      `TechAdvantagesSection must display exact engine badge ${expectedBadge}`
    );
  }
  await advView.unmount();
});

test('E2E UI Flow 7: WW2_1934 WorldRankingsSection, CampaignOutcomeModal, ArmyModernizationCard, ConstructionDrawer, and Mercenaries avoid 2026 leakage', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { WorldRankingsSection } = await import(
    '../components/drawers/military/WorldRankingsSection'
  );
  const { CampaignOutcomeModal } = await import(
    '../components/modals/CampaignOutcomeModal'
  );
  const { ArmyModernizationCard } = await import(
    '../components/drawers/ArmyModernizationCard'
  );
  const { ConstructionDrawer } = await import(
    '../components/drawers/ConstructionDrawer'
  );
  const { RecruitMercenarySection } = await import(
    '../components/drawers/military/RecruitMercenarySection'
  );
  const { computeWorldPowerRankings } = await import('../engine/worldRankings');
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  const { getArmyGenerationInfo } = await import('../data/world2026Data');

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const playerNation = s.nations['792'];
  const econ = calculateNationEconomy(
    playerNation,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    'WW2_1934'
  );
  const rankedList = computeWorldPowerRankings(s.nations, s.territories, s.movements, 'WW2_1934', 'SCORE');

  // 1. WorldRankingsSection must show 1934 header and never 2026
  const rankView = await mountComponent(
    React.createElement(WorldRankingsSection, {
      playerNation,
      territories: s.territories,
      gameMode: 'WW2_1934',
      rankedList,
      playerRankIndex: rankedList.findIndex((r) => r.nation.id === '792'),
      rankingSortBy: 'SCORE',
      onChangeRankingSortBy: () => {},
      onSelectTerritory: () => {},
    })
  );
  const rankText = rankView.container.textContent || '';
  assert.ok(rankText.includes('1934 Küresel Güç Sıralaması'), '1934 rankings must display 1934 title');
  assert.ok(!rankText.includes('2026'), '1934 rankings must never mention 2026');
  await rankView.unmount();

  // 2. CampaignOutcomeModal must show 1934 scenario title
  const outcomeView = await mountComponent(
    React.createElement(CampaignOutcomeModal, {
      outcome: 'VICTORY',
      playerNation,
      territories: s.territories,
      tick: 120,
      gameMode: 'WW2_1934',
      onContinueAfterVictory: () => {},
      onRestartCampaign: () => {},
      onReturnToTitleMenu: () => {},
    })
  );
  const outcomeText = outcomeView.container.textContent || '';
  assert.ok(outcomeText.includes('1934: Fırtına Öncesi Sessizlik'));
  assert.ok(!outcomeText.includes('2026'));
  await outcomeView.unmount();

  // 3. ArmyModernizationCard at max tier in WW2_1934 avoids 2026 wording
  const maxedNation = {
    ...playerNation,
    unlockedTechs: [...(playerNation.unlockedTechs || []), 'mil_1', 'mil_2', 'mil_4', 'mil_6', 'mil_7', 'mil_9', 'mil_10'],
    modernizedArmyTier: 7,
  };
  const modView = await mountComponent(
    React.createElement(ArmyModernizationCard, {
      playerNation: maxedNation,
      gameMode: 'WW2_1934',
      totalGarrison: 15000,
      onModernizeNationalArmy: () => {},
    })
  );
  const modText = modView.container.textContent || '';
  assert.ok(modText.includes('Atom Çağı'));
  assert.ok(!modText.includes('2026'));
  await modView.unmount();

  // 4. ConstructionDrawer uses 1934 building names
  const conView = await mountComponent(
    React.createElement(ConstructionDrawer, {
      activeTab: 'CONSTRUCTION',
      playerNation,
      playerEconomy: econ,
      selectedTerritory: s.territories['792'],
      territories: s.territories,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      tick: s.tick,
      gameMode: 'WW2_1934',
      onSelectTerritory: () => {},
      onUpgradeBuilding: () => {},
      onBatchUpgradeBuilding: () => {},
    } as unknown as Parameters<typeof ConstructionDrawer>[0])
  );
  const conText = conView.container.textContent || '';
  assert.ok(conText.includes('Demiryolu & Karayolu Ulaşım Ağı'));
  assert.ok(!conText.includes('Karayolu & Demiryolu Ağı (Hız)'));
  await conView.unmount();

  // 5. RecruitMercenarySection uses 1934 interwar mercenary titles (no SİHA)
  const mercView = await mountComponent(
    React.createElement(RecruitMercenarySection, {
      playerNation: { ...playerNation, treasury: 20000 },
      playerEconomy: econ,
      territories: s.territories,
      wars: s.wars,
      tick: s.tick,
      gameMode: 'WW2_1934',
      ownedProvinces: [s.territories['792']],
      activeRecruitCity: s.territories['792'],
      setRecruitCityId: () => {},
      modernizedTier: 0,
      activeArmyGen: getArmyGenerationInfo('WW2_1934', 0),
      onSelectTerritory: () => {},
      onRecruitUnit: () => {},
      onHireMercenary: () => {},
      onModernizeNationalArmy: () => {},
    })
  );
  const mercTabBtn = mercView.container.querySelector('[data-testid="recruit-tab-mercenary"]') as HTMLButtonElement | null;
  assert.ok(mercTabBtn, 'Mercenary tab button should render');
  await act(async () => {
    mercTabBtn.click();
  });
  const mercText = mercView.container.textContent || '';
  assert.ok(mercText.includes('Ağır Obüs & İstihkâm Kolordusu'));
  assert.ok(!/SİHA/i.test(mercText));
  await mercView.unmount();
});

test('E2E UI Flow 8: ConstructionDrawer category switch syncs city list, hides 0/0 specialties, localizes upgrade toast, and standalone WorldRankingsModal + streamlined ProvinceDrawer work cleanly', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { ConstructionDrawer } = await import(
    '../components/drawers/ConstructionDrawer'
  );
  const { WorldRankingsModal } = await import(
    '../components/modals/WorldRankingsModal'
  );
  const { ProvinceDrawer } = await import(
    '../components/drawers/ProvinceDrawer'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const playerNation = s.nations['792'];
  const econ = calculateNationEconomy(
    playerNation,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    'EMPIRES_1440'
  );

  // 1. ConstructionDrawer: hides 0/0 unbuildable specialties & syncs active item on category filter click
  let latestSelection: unknown = null;
  const conView = await mountComponent(
    React.createElement(ConstructionDrawer, {
      activeTab: 'CONSTRUCTION',
      playerNation: { ...playerNation, treasury: 50000 },
      playerEconomy: econ,
      selectedTerritory: s.territories['792'],
      territories: s.territories,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      tick: s.tick,
      gameMode: 'EMPIRES_1440',
      onChangeConstructionSelection: (sel: unknown) => {
        latestSelection = sel;
      },
      onSelectTerritory: () => {},
      onUpgradeBuilding: () => {},
      onBatchUpgradeBuilding: () => {},
    } as unknown as Parameters<typeof ConstructionDrawer>[0])
  );

  assert.equal(
    conView.container.querySelector('[data-testid="construction-item-spec:DOGALGAZ"]'),
    null,
    '0/0 unbuildable specialty DOGALGAZ must be hidden when player owns no natural gas territory'
  );

  const scienceBtn = conView.container.querySelector(
    '[data-testid="construction-filter-SCIENCE"]'
  ) as HTMLButtonElement | null;
  assert.ok(scienceBtn, 'Science category filter must render');
  await act(async () => {
    scienceBtn.click();
  });

  const sciUniBtn = conView.container.querySelector(
    '[data-testid="construction-item-bld:university"]'
  ) as HTMLButtonElement | null;
  assert.ok(
    sciUniBtn,
    'Science category filter must display Science Academy / Medrese / University card'
  );
  assert.ok(
    latestSelection &&
      typeof latestSelection === 'object' &&
      (latestSelection as { building?: string }).building !== 'factory',
    'Open-map construction selection must sync away from bld:factory when filtering to SCIENCE'
  );
  await conView.unmount();

  // 2. upgradeBuilding toast must use era-localized building name in EMPIRES_1440
  const capId = playerNation.capitalTerritoryId;
  useGameStore.setState((prev) => ({
    nations: {
      ...prev.nations,
      '792': { ...prev.nations['792'], treasury: 50000 },
    },
  }));
  useGameStore.getState().upgradeBuilding(capId, 'factory');
  const toastAfterUpgrade = useGameStore.getState().toastMessage || '';
  assert.ok(
    toastAfterUpgrade.includes('Üretim Atölyesi & İmalathane'),
    `upgradeBuilding toast should use 1440 localized title, got: ${toastAfterUpgrade}`
  );

  // 3. Standalone WorldRankingsModal + streamlined ProvinceDrawer (links to Construction/Military/NationDiplomacy without duplicates)
  const rankingsModal = await mountComponent(
    React.createElement(WorldRankingsModal, {
      isOpen: true,
      playerNation: useGameStore.getState().nations['792'],
      nations: useGameStore.getState().nations,
      territories: useGameStore.getState().territories,
      movements: useGameStore.getState().movements,
      gameMode: 'EMPIRES_1440',
      onClose: () => {},
      onSelectTerritory: () => {},
    })
  );
  assert.ok(
    rankingsModal.container.querySelector('[data-testid="world-rankings-modal"]'),
    'Standalone WorldRankingsModal must render cleanly'
  );
  await rankingsModal.unmount();

  let switchedTab: string | null = null;
  let inspectedForeignNation: string | null = null;
  const ownProvinceView = await mountComponent(
    React.createElement(ProvinceDrawer, {
      activeTab: 'TERRITORY',
      onSetActiveTab: (tab) => {
        switchedTab = tab;
      },
      onClose: () => {},
      playerNation: useGameStore.getState().nations['792'],
      playerEconomy: econ,
      selectedTerritory: useGameStore.getState().territories[capId],
      territories: useGameStore.getState().territories,
      nations: useGameStore.getState().nations,
      relations: useGameStore.getState().relations,
      wars: useGameStore.getState().wars,
      movements: useGameStore.getState().movements,
      moveRatio: 1,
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
      gameMode: 'EMPIRES_1440',
    })
  );
  const openConstBtn = ownProvinceView.container.querySelector(
    '[data-testid="province-open-construction-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openConstBtn, 'Owned ProvinceDrawer must link cleanly to ConstructionDrawer');
  await act(async () => {
    openConstBtn.click();
  });
  assert.equal(switchedTab, 'CONSTRUCTION');
  await ownProvinceView.unmount();

  const foreignTerritory = Object.values(useGameStore.getState().territories).find(
    (t) => t.ownerId !== '792'
  )!;
  const foreignProvinceView = await mountComponent(
    React.createElement(ProvinceDrawer, {
      activeTab: 'TERRITORY',
      onClose: () => {},
      playerNation: useGameStore.getState().nations['792'],
      playerEconomy: econ,
      selectedTerritory: foreignTerritory,
      territories: useGameStore.getState().territories,
      nations: useGameStore.getState().nations,
      relations: useGameStore.getState().relations,
      wars: useGameStore.getState().wars,
      movements: useGameStore.getState().movements,
      moveRatio: 1,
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
      onInspectNation: (nid) => {
        inspectedForeignNation = nid;
      },
      onModernizeNationalArmy: () => {},
      onSiegeBombardment: () => {},
      gameMode: 'EMPIRES_1440',
    })
  );
  assert.equal(
    foreignProvinceView.container.querySelector('[data-testid="foreign-improve-relations-btn"]'),
    null,
    'Duplicate foreign diplomacy action grid must be removed from ProvinceDrawer'
  );
  const openForeignDiploBtn = foreignProvinceView.container.querySelector(
    '[data-testid="province-open-nation-diplomacy-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openForeignDiploBtn, 'Foreign ProvinceDrawer must offer primary NationDiplomacyModal CTA');
  await act(async () => {
    openForeignDiploBtn.click();
  });
  assert.equal(inspectedForeignNation, foreignTerritory.ownerId);
  await foreignProvinceView.unmount();
});

test('E2E UI Flow 9: TitleMenuModal (i) v1.11.0 button opens updated VersionAndRoadmapModal changelog and roadmap', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TitleMenuModal } = await import('../components/TitleMenuModal');
  const { APP_VERSION, APP_CREATOR } = await import(
    '../data/versionAndChangelog'
  );
  const { getNationRulerName } = await import(
    '../engine/core/terrainAndRulerHelpers'
  );

  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(APP_CREATOR, 'Kadir');
  assert.ok(
    getNationRulerName('792', 'WW2_1934').includes('Atatürk'),
    'WW2_1934 ruler helper must return Atatürk for Turkey (792)'
  );

  const state = useGameStore.getState();
  const titleView = await mountComponent(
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

  const versionBtn = titleView.container.querySelector(
    '[data-testid="open-version-info-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(versionBtn, 'Main menu (i) version button must render');
  assert.ok(
    versionBtn.className.includes('min-h-[44px]'),
    'Main menu (i) button must use >=44px mobile touch height'
  );
  assert.ok(
    versionBtn.textContent?.includes(`v${APP_VERSION}`),
    'Main menu (i) button must display the current version'
  );

  await act(async () => {
    versionBtn.click();
    await new Promise((r) => setTimeout(r, 35));
  });

  const modal = titleView.container.querySelector(
    '[data-testid="version-roadmap-modal"]'
  );
  assert.ok(modal, 'VersionAndRoadmapModal must open on (i) click');
  assert.ok(modal.textContent?.includes('Mobil Teknoloji Ağacı ve Sabit HUD'));
  assert.ok(modal.textContent?.includes('1.9.2'), 'historical changelog versions must remain available');
  assert.ok(
    modal.className.includes('max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))]'),
    'VersionAndRoadmapModal must bound height to safe-area viewport in phone landscape'
  );
  const versionScrollBody = modal.querySelector(
    '[data-testid="version-modal-scroll-body"]'
  );
  assert.ok(versionScrollBody, 'VersionAndRoadmapModal scroll body must exist');
  assert.ok(modal.textContent?.includes('Barış Dock’u, Akıcı Kamera ve Stratejik Görünürlük'));
  assert.ok(modal.textContent?.includes('Ulusal Odak Ağacı'));
  assert.ok(modal.textContent?.includes('Sivil / Askerî Sanayi & Teçhizat Sistemi'));
  assert.ok(modal.textContent?.includes('Modernize Ayarlar & iPhone Yatay Çekmece Düzeni'));
  assert.ok(modal.textContent?.includes('2026 Türkiye Formasyon & Tarihsel Düzeltmeler'));
  assert.ok(modal.textContent?.includes('Devletlerden Paralı Asker Sözleşmeleri'));
  assert.ok(modal.textContent?.includes('Devletine Öneri Şeritleri'));
  assert.ok(
    modal.textContent?.includes('Kadir'),
    'VersionAndRoadmapModal must credit Kadir as Yapımcı & Yönetici'
  );
  assert.ok(
    modal.textContent?.includes('Yapımcı & Yönetici'),
    'VersionAndRoadmapModal must display Yapımcı & Yönetici title'
  );

  // Switch to Roadmap tab and close cleanly
  const roadmapTabBtn = Array.from(modal.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('Yol Haritası')
  ) as HTMLButtonElement | undefined;
  assert.ok(roadmapTabBtn, 'Roadmap tab button must exist inside VersionAndRoadmapModal');
  await act(async () => {
    roadmapTabBtn.click();
  });
  assert.ok(
    (modal.textContent || '').length > 100,
    'Roadmap tab must display upcoming roadmap content'
  );
  assert.ok(modal.textContent?.includes('Denge ve Okunabilirlik İncelemeleri'));

  // Also verify StrategyTipsModal opens cleanly with landscape 2-col scroll body
  const tipsBtn = titleView.container.querySelector(
    '[data-testid="menu-tips-btn"]'
  ) as HTMLButtonElement | null;
  if (tipsBtn) {
    await act(async () => {
      tipsBtn.click();
      await new Promise((r) => setTimeout(r, 35));
    });
    const tipsModal = titleView.container.querySelector(
      '[data-testid="strategy-tips-modal"]'
    );
    assert.ok(tipsModal, 'StrategyTipsModal must open from main menu');
    assert.ok(
      tipsModal.querySelector('[data-testid="strategy-tips-scroll-body"]'),
      'StrategyTipsModal must include scroll body'
    );
  }

  await titleView.unmount();
});

test('E2E UI Flow 10 (v1.4.0): TopHudBar Legacy badge, Government Miras tab & Research Investment, and EconomyDrawer AoH3 Economy Investment render and act cleanly', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TopHudBar } = await import('../components/hud/TopHudBar');
  const { GovernmentTechDrawer } = await import(
    '../components/drawers/GovernmentTechDrawer'
  );
  const { EconomyDrawer } = await import(
    '../components/drawers/EconomyDrawer'
  );
  const { MilitaryDrawer } = await import(
    '../components/drawers/MilitaryDrawer'
  );
  const { calculateNationEconomy } = await import(
    '../engine/simulationEngine'
  );

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  useGameStore.setState((s) => ({
    nations: {
      ...s.nations,
      '792': {
        ...s.nations['792'],
        treasury: 5000,
        legacyPoints: 80,
      },
    },
  }));

  const st = useGameStore.getState();
  const pNation = st.nations['792'];
  const pEcon = calculateNationEconomy(
    pNation,
    st.territories,
    st.nations,
    st.relations,
    st.movements,
    st.wars,
    'WW2_1934',
    st.seaArmies
  );

  // 1. TopHudBar renders Legacy stat button
  const hudView = await mountComponent(
    React.createElement(TopHudBar, {
      playerNation: pNation,
      playerEconomy: pEcon,
      activeTab: 'NONE',
      tick: 0,
      speed: 1,
      gameMode: 'WW2_1934',
      newsCount: 0,
      isMusicPlaying: false,
      onSetActiveTab: () => {},
      onSetSpeed: () => {},
      onTogglePause: () => {},
      onOpenSystemModal: () => {},
      onOpenNewsDrawer: () => {},
    })
  );
  const hudLegacyBtn = hudView.container.querySelector(
    '[data-testid="hud-legacy-btn"]'
  );
  assert.ok(hudLegacyBtn, 'TopHudBar must display Civilization Legacy badge');
  assert.ok(hudLegacyBtn.textContent?.includes('80'));
  await hudView.unmount();

  // 2. GovernmentTechDrawer exposes Research Academy investment + Miras tab
  const baseDrawerProps: CommandDrawersProps = {
    activeTab: 'GOVERNMENT',
    onClose: () => {},
    selectedTerritory: st.territories['792'],
    playerNation: pNation,
    playerEconomy: pEcon,
    nations: st.nations,
    territories: st.territories,
    relations: st.relations,
    wars: st.wars,
    movements: st.movements,
    seaArmies: st.seaArmies,
    aiCommanderEnabled: false,
    aiCommanderStance: 'BALANCED',
    moveRatio: 1,
    onSetMoveRatio: () => {},
    onStartArmyOrderMode: () => {},
    onExecuteArmyMove: () => {},
    onRecruitUnit: () => {},
    onRecruitOrAssignGeneral: () => {},
    onToggleAiCommander: () => {},
    onSetAiCommanderStance: () => {},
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
    onGatherAllArmies: (tid: string, ratio?: number) =>
      useGameStore.getState().gatherAllArmies(tid, ratio),
    onUnlockCivilizationLegacy: (id: CivilizationLegacyId) =>
      useGameStore.getState().unlockCivilizationLegacy(id),
    onInvestInResearchAcademy: () =>
      useGameStore.getState().investInResearchAcademy(),
    onInvestInProvinceEconomy: (tid?: string) =>
      useGameStore.getState().investInProvinceEconomy(tid),
    onUpgradeNationalTaxInfrastructure: () =>
      useGameStore.getState().upgradeNationalTaxInfrastructure(),
    gameMode: 'WW2_1934',
  };

  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );
  const invModal = await mountComponent(
    React.createElement(NationDiplomacyModal, {
      isOpen: true,
      inspectedNationId: '792',
      initialTab: 'INVESTMENTS',
      playerNationId: '792',
      nations: useGameStore.getState().nations,
      territories: st.territories,
      relations: st.relations,
      wars: st.wars,
      movements: st.movements,
      tick: 0,
      gameMode: 'WW2_1934',
      onClose: () => {},
      onSelectInspectedNation: () => {},
      onSelectTerritory: () => {},
      onSetActiveTab: () => {},
      onDiplomaticAction: () => {},
      onPeaceDeal: () => {},
      onInvestInResearchAcademy: () =>
        useGameStore.getState().investInResearchAcademy(),
      onUpgradeNationalTaxInfrastructure: () =>
        useGameStore.getState().upgradeNationalTaxInfrastructure(),
    })
  );
  const resInvBtn = invModal.container.querySelector(
    '[data-testid="perm-invest-research"]'
  ) as HTMLButtonElement | null;
  assert.ok(resInvBtn, 'Research Academy upgrade button must exist in Permanent Investments');
  await act(async () => {
    resInvBtn.click();
  });
  assert.equal(
    useGameStore.getState().nations['792'].researchInvestmentTier,
    (pNation.researchInvestmentTier || 0) + 1
  );
  await invModal.unmount();

  let govTriggeredInvestments = false;
  const govView = await mountComponent(
    React.createElement(GovernmentTechDrawer, {
      ...baseDrawerProps,
      onOpenPlayerInvestments: () => {
        govTriggeredInvestments = true;
      },
    })
  );
  const openInvFromGovBtn = govView.container.querySelector(
    '[data-testid="gov-open-investments-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openInvFromGovBtn, 'GovernmentTechDrawer must expose Kalıcı Yatırımlar launcher');
  await act(async () => {
    openInvFromGovBtn.click();
  });
  assert.equal(govTriggeredInvestments, true);
  await govView.unmount();

  // 3. EconomyDrawer renders AoH3 Province Economy Investment + unified Permanent Investments launcher (no duplicate tax button)
  const freshNation = useGameStore.getState().nations['792'];
  let ecoTriggeredInvestments = false;
  const econView = await mountComponent(
    React.createElement(EconomyDrawer, {
      ...baseDrawerProps,
      activeTab: 'ECONOMY',
      playerNation: freshNation,
      onOpenPlayerInvestments: () => {
        ecoTriggeredInvestments = true;
      },
    })
  );
  assert.equal(
    econView.container.querySelector('[data-testid="aoh3-invest-tax-efficiency-btn"]'),
    null,
    'Duplicate national tax efficiency button must be removed from EconomyDrawer'
  );
  const openPermBtn = econView.container.querySelector(
    '[data-testid="eco-open-permanent-investments-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openPermBtn, 'EconomyDrawer must link to unified Permanent Investments center');
  await act(async () => {
    openPermBtn.click();
  });
  assert.equal(ecoTriggeredInvestments, true);
  assert.equal(
    econView.container.querySelector('[data-testid="economy-industry-card"]'),
    null,
    'Duplicate Teçhizat / Industry card must be removed from EconomyDrawer Budget tab'
  );
  assert.equal(
    econView.container.querySelector('[data-testid="aoh3-economy-invest-hud-card"]'),
    null,
    'Bulk Economy & Tech Investment HUD card must be removed from EconomyDrawer Budget tab'
  );
  const citiesTabBtn = econView.container.querySelector(
    '[data-testid="eco-tab-cities"]'
  ) as HTMLButtonElement | null;
  assert.ok(citiesTabBtn, 'EconomyDrawer must render Cities tab button');
  await act(async () => {
    citiesTabBtn.click();
  });
  const provInvBtn = econView.container.querySelector(
    '[data-testid="eco-city-invest-792"]'
  ) as HTMLButtonElement | null;
  assert.ok(
    provInvBtn,
    'EconomyDrawer Cities tab must render per-city economy investment button for capital'
  );
  const prevGdp = useGameStore.getState().territories['792'].baseGdp;
  await act(async () => {
    provInvBtn.click();
  });
  assert.ok(
    useGameStore.getState().territories['792'].baseGdp > prevGdp,
    'Clicking per-city Invest in Economy must raise capital baseGdp'
  );
  assert.equal(
    econView.container.querySelector('input[type="range"]'),
    null,
    'EconomyDrawer must not render legacy tax/spending percentage range sliders'
  );
  await econView.unmount();

  // 4. MilitaryDrawer renders 1-click Gather All Armies button and dispatches all empire armies to Ankara ('792')
  const secondTurProv = Object.values(useGameStore.getState().territories).find(
    (t) => t.ownerId === '792' && t.id !== '792'
  );
  assert.ok(secondTurProv, 'Turkey must own a second province besides Ankara');
  useGameStore.setState((s) => ({
    territories: {
      ...s.territories,
      [secondTurProv.id]: {
        ...s.territories[secondTurProv.id],
        garrison: 3500,
        units: { infantry: 3500, armor: 0, airDrone: 0 },
      },
    },
  }));
  const preGatherMovements = useGameStore.getState().movements.length;
  const milView = await mountComponent(
    React.createElement(MilitaryDrawer, {
      ...baseDrawerProps,
      activeTab: 'MILITARY',
      playerNation: useGameStore.getState().nations['792'],
      territories: useGameStore.getState().territories,
      movements: useGameStore.getState().movements,
    })
  );
  const milForcesTabBtn = milView.container.querySelector(
    '[data-testid="mil-tab-forces"]'
  ) as HTMLButtonElement | null;
  assert.ok(milForcesTabBtn, 'MilitaryDrawer must render Ordularım tab button');
  await act(async () => {
    milForcesTabBtn.click();
  });
  const gatherBtn = milView.container.querySelector(
    '[data-testid="forces-gather-all-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(gatherBtn, 'MilitaryDrawer Forces tab must render 1-click Gather All Armies button');
  await act(async () => {
    gatherBtn.click();
  });
  assert.ok(
    useGameStore.getState().movements.length > preGatherMovements,
    'Clicking Gather All Armies must dispatch empire armies toward selected province'
  );
  await milView.unmount();

  // 5. WW2_1934 Ruler Portraits: every 1934 nation resolves to an authentic 1934 oil portrait (zero 2026 or 1440 leakage)
  const { getRulerPortraitAsset } = await import(
    '../components/common/rulerPortraitArtwork'
  );
  const nations1934 = useGameStore.getState().nations;
  assert.equal(getRulerPortraitAsset({ nationId: '276', rulerName: 'Adolf Hitler', gameMode: 'WW2_1934' })?.id, 'HITLER_1934');
  assert.notEqual(getRulerPortraitAsset({ nationId: '276', rulerName: 'Karl Dönitz', gameMode: 'WW2_1934' })?.id, 'HITLER_1934');
  assert.notEqual(getRulerPortraitAsset({ nationId: '380', rulerName: 'Benito Mussolini', ideology: 'AUTHORITARIAN', gameMode: 'WW2_1934' })?.id, 'HITLER_1934');

  assert.equal(
    getRulerPortraitAsset({
      nationId: '792',
      rulerName: nations1934['792'].ruler?.name,
      rulerTitle: nations1934['792'].ruler?.title,
      ideology: nations1934['792'].ideology,
      primaryCulture: nations1934['792'].primaryCulture,
      stateReligion: nations1934['792'].stateReligion,
      gameMode: 'WW2_1934',
    })?.id,
    'ATATURK_REPUBLIC_1934'
  );
  assert.equal(
    getRulerPortraitAsset({
      nationId: '840',
      rulerName: nations1934['840'].ruler?.name,
      rulerTitle: nations1934['840'].ruler?.title,
      ideology: nations1934['840'].ideology,
      gameMode: 'WW2_1934',
    })?.id,
    'WESTERN_PRESIDENT_1934'
  );
  assert.equal(
    getRulerPortraitAsset({
      nationId: '643',
      rulerName: nations1934['643'].ruler?.name,
      rulerTitle: nations1934['643'].ruler?.title,
      ideology: nations1934['643'].ideology,
      gameMode: 'WW2_1934',
    })?.id,
    'SOVIET_PREMIER_1934'
  );
  assert.equal(
    getRulerPortraitAsset({
      nationId: '826',
      rulerName: nations1934['826'].ruler?.name,
      rulerTitle: nations1934['826'].ruler?.title,
      ideology: nations1934['826'].ideology,
      gameMode: 'WW2_1934',
    })?.id,
    'BRITISH_MONARCH_1934'
  );
  assert.equal(
    getRulerPortraitAsset({
      nationId: '392',
      rulerName: nations1934['392'].ruler?.name,
      rulerTitle: nations1934['392'].ruler?.title,
      ideology: nations1934['392'].ideology,
      gameMode: 'WW2_1934',
    })?.id,
    'EAST_ASIAN_LEADER_1934'
  );
  for (const n of Object.values(nations1934)) {
    const asset = getRulerPortraitAsset({
      nationId: n.id,
      dynastyName: n.ruler?.dynastyName,
      rulerName: n.ruler?.name,
      rulerTitle: n.ruler?.title,
      isElected: n.ruler?.isElected,
      primaryCulture: n.primaryCulture,
      stateReligion: n.stateReligion,
      ideology: n.ideology,
      gameMode: 'WW2_1934',
    });
    assert.ok(
      asset && asset.id.endsWith('_1934'),
      `Every 1934 nation (${n.id} ${n.name}) must use a dedicated 1934 portrait (got ${asset?.id})`
    );
  }
});

test('E2E UI Flow 11 (v1.5.0): AoH3 1-click country flag shortcuts open NationDiplomacyModal and render live pact quotas & 5-year timers', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { SelectedProvinceBar } = await import(
    '../components/hud/SelectedProvinceBar'
  );
  const { DiplomacyDrawer } = await import(
    '../components/drawers/DiplomacyDrawer'
  );
  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );
  const { relationKey } = await import('../engine/core/diplomacyHelpers');

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();

  // Seed a 5-year Defensive Pact between Turkey ('792') and Greece ('300')
  const relKey = relationKey('792', '300');
  useGameStore.setState((s) => ({
    relations: {
      ...s.relations,
      [relKey]: {
        nationA: '300',
        nationB: '792',
        score: 60,
        isAllied: true,
        allianceType: 'DEFENSIVE',
        allianceExpiresAtTick: 1825,
        hasNonAggression: true,
        hasTradeAgreement: true,
        hasEmbargo: false,
        hasMilitaryAccess: true,
        truceUntilTick: 0,
      },
    },
  }));

  const s = useGameStore.getState();
  const greekProv =
    s.territories['300'] ||
    Object.values(s.territories).find((t) => t.ownerId === '300')!;

  let inspectedId: string | null = null;
  const barView = await mountComponent(
    React.createElement(SelectedProvinceBar, {
      territory: greekProv,
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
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
      onInspectNation: (nId: string) => {
        inspectedId = nId;
      },
      onClear: () => {},
    })
  );

  const flagBtn = barView.container.querySelector(
    '[data-testid="province-bar-flag-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(flagBtn, 'SelectedProvinceBar must render 1-tap country flag button');
  await act(async () => {
    flagBtn.click();
  });
  assert.equal(
    inspectedId,
    '300',
    'Clicking province bar flag must immediately inspect owning nation (300)'
  );
  await barView.unmount();

  // Mount DiplomacyDrawer and verify quota strip + 5y remaining duration
  const { calculateNationEconomy } = await import(
    '../engine/simulationEngine'
  );
  const playerEcon = calculateNationEconomy(
    s.nations['792'],
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode,
    s.seaArmies
  );
  const diploView = await mountComponent(
    React.createElement(DiplomacyDrawer, {
      activeTab: 'DIPLOMACY',
      onClose: () => {},
      playerNation: s.nations['792'],
      playerEconomy: playerEcon,
      selectedTerritory: null,
      territories: s.territories,
      nations: s.nations,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      movements: s.movements,
      tick: s.tick,
      gameMode: s.gameMode,
      moveRatio: 1,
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
    })
  );
  const quotaStrip = diploView.container.querySelector(
    '[data-testid="diplomacy-quota-strip"]'
  );
  assert.ok(quotaStrip, 'DiplomacyDrawer must display the pact capacity strip');
  // v1.7.13: şerit artık ittifak + saldırmazlık + ticaret kapasitesini gösterir
  assert.match(quotaStrip.textContent || '', /İttifak\s*\d+\/\d+/);
  assert.match(quotaStrip.textContent || '', /Saldırmazlık\s*\d+\/\d+/);
  assert.match(quotaStrip.textContent || '', /Ticaret\s*\d+\/\d+/);
  await diploView.unmount();

  // Mount NationDiplomacyModal for allied Greece ('300') and verify modal quota strip + Paktı Uzat button
  let renewedTarget: string | null = null;
  const modalView = await mountComponent(
    React.createElement(NationDiplomacyModal, {
      isOpen: true,
      inspectedNationId: '300',
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      tick: s.tick,
      gameMode: s.gameMode,
      onClose: () => {},
      onSelectInspectedNation: () => {},
      onSelectTerritory: () => {},
      onSetActiveTab: () => {},
      onDiplomaticAction: (targetId, action) => {
        if (action === 'RENEW_ALLIANCE') renewedTarget = targetId;
      },
      onPeaceDeal: () => {},
    })
  );
  const modalQuota = modalView.container.querySelector(
    '[data-testid="modal-quota-strip"]'
  );
  assert.ok(modalQuota, 'NationDiplomacyModal must render quota strip');
  assert.match(modalQuota.textContent || '', /(Müttefik|İttifak)\s*\d+\/\d+/);

  const renewBtn = modalView.container.querySelector(
    '[data-testid="modal-renew-alliance-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(renewBtn, 'Allied NationDiplomacyModal must render Paktı Uzat (+5y) button');
  await act(async () => {
    renewBtn.click();
  });
  const proposalSubmitBtn = modalView.container.querySelector(
    '[data-testid="proposal-submit-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(
    proposalSubmitBtn,
    'Clicking Paktı Uzat must open DiplomaticProposalModal with acceptance bar'
  );
  await act(async () => {
    proposalSubmitBtn.click();
  });
  assert.equal(renewedTarget, '300');
  await modalView.unmount();
});

test('E2E UI Flow 12: landscape technology canvas renders illustrated prerequisite graph, repeatable capstone, and routes', async () => {
  ensureHappyDomInstalled();
  const originalViewport = { width: window.innerWidth, height: window.innerHeight };
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 844 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 390 });
  const { useGameStore } = await import('../store/useGameStore');
  const { FullScreenTechTreeModal } = await import(
    '../components/modals/FullScreenTechTreeModal'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();

  // Clear unlocked techs on mil branch so mil_4 requires mil_1 -> mil_2 -> mil_3 -> mil_4
  useGameStore.setState((s) => ({
    nations: {
      ...s.nations,
      '792': {
        ...s.nations['792'],
        unlockedTechs: [],
        activeResearch: null,
        researchQueue: [],
      },
    },
  }));

  const s = useGameStore.getState();
  const playerNation = s.nations['792'];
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

  const view = await mountComponent(
    React.createElement(FullScreenTechTreeModal, {
      isOpen: true,
      playerNation,
      playerEconomy: playerEcon,
      gameMode: 'EMPIRES_1440',
      tick: s.tick,
      onClose: () => {},
      onStartResearch: s.startResearch,
      onStartResearchRoute: s.startResearchRoute,
      onClearResearchQueue: s.clearResearchQueue,
      onCancelResearch: s.cancelResearch,
      onToggleAutoResearch: s.toggleAutoResearch,
      onUpdateBudget: s.updateBudget,
      onOpenAdvantages: () => {},
    })
  );

  // The reference-inspired tree is landscape-only and uses spacious, image-strip cards.
  const mobileNode = view.container.querySelector(
    '[data-testid="fs-tech-node-mil_4"]'
  ) as HTMLButtonElement | null;
  assert.ok(mobileNode);
  assert.equal(mobileNode.style.width, '202px');
  assert.equal(mobileNode.style.height, '82px');
  assert.ok(mobileNode.className.includes('bg-[#242424]'));
  assert.equal(mobileNode.querySelectorAll('img').length, 4);
  assert.equal(view.container.querySelector('[data-testid="tech-recommended-action"]'), null);
  assert.equal(view.container.querySelector('[data-testid="tech-tree-status-legend"]'), null);
  assert.equal(view.container.querySelector('[data-testid="fullscreen-era-header-rail"]'), null);
  assert.equal(view.container.querySelector('[data-testid="tech-tree-branch-rail"]'), null);
  assert.equal(view.container.querySelector('[data-testid="fullscreen-tech-popover"]'), null);
  assert.ok(view.container.querySelector('[data-testid="fs-tech-node-research_endless"]'));

  const nodes = view.container.querySelectorAll('[data-testid^="fs-tech-node-"]');
  assert.equal(nodes.length, 97, '96 permanent technologies and one repeatable capstone must render');

  const svgPaths = view.container.querySelectorAll(
    '[data-testid="fullscreen-tech-svg-connectors"] path'
  );
  assert.ok(svgPaths.length >= 80, 'Thin SVG prerequisite curves must connect the graph');
  assert.ok(
    Array.from(svgPaths).every((path) => (path.getAttribute('d') || '').includes(' C ')),
    'Prerequisite connectors should use spacious curved paths without arrowheads'
  );

  // Click locked Tier 4 tech mil_4
  const mil4Node = view.container.querySelector(
    '[data-testid="fs-tech-node-mil_4"]'
  ) as HTMLButtonElement | null;
  assert.ok(mil4Node, 'Tier 4 node mil_4 must exist');
  await act(async () => {
    mil4Node.click();
  });

  const ctaBtn = view.container.querySelector(
    '[data-testid="fullscreen-tech-cta-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(ctaBtn, 'Inspector CTA button must exist');
  assert.match(
    ctaBtn.textContent || '',
    /Otomatik Rota Kur\s*\(6 Adım/,
    'Selecting locked Tier 4 tech mil_4 must show 4-step automatic route CTA'
  );

  await act(async () => {
    ctaBtn.click();
  });

  const updated = useGameStore.getState().nations['792'];
  assert.equal(updated.activeResearch?.techId, 'mil_1');
  assert.deepEqual(updated.researchQueue, ['mil_2', 'eco_1', 'eco_2', 'mil_3', 'mil_4']);

  // Also verify active research node shows % directly and CTA offers pause (no redundant disabled "Araştırılıyor (%X)" button)
  await view.unmount();
  const viewWithActive = await mountComponent(
    React.createElement(FullScreenTechTreeModal, {
      isOpen: true,
      playerNation: updated,
      playerEconomy: playerEcon,
      gameMode: 'EMPIRES_1440',
      tick: s.tick,
      onClose: () => {},
      onStartResearch: s.startResearch,
      onStartResearchRoute: s.startResearchRoute,
      onClearResearchQueue: s.clearResearchQueue,
      onCancelResearch: s.cancelResearch,
      onToggleAutoResearch: s.toggleAutoResearch,
      onUpdateBudget: s.updateBudget,
      onOpenAdvantages: () => {},
    })
  );
  const mil1Node = viewWithActive.container.querySelector(
    '[data-testid="fs-tech-node-mil_1"]'
  ) as HTMLButtonElement | null;
  assert.ok(mil1Node);
  await act(async () => {
    mil1Node.click();
  });
  const activeCta = viewWithActive.container.querySelector(
    '[data-testid="fullscreen-tech-cta-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(activeCta);
  assert.doesNotMatch(activeCta.textContent || '', /Araştırılıyor\s*\(/);
  assert.match(activeCta.textContent || '', /Duraklat/);
  await viewWithActive.unmount();

  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  const portraitView = await mountComponent(
    React.createElement(FullScreenTechTreeModal, {
      isOpen: true,
      playerNation: updated,
      playerEconomy: playerEcon,
      gameMode: 'EMPIRES_1440',
      tick: s.tick,
      onClose: () => {},
      onStartResearch: s.startResearch,
      onStartResearchRoute: s.startResearchRoute,
      onClearResearchQueue: s.clearResearchQueue,
      onCancelResearch: s.cancelResearch,
      onToggleAutoResearch: s.toggleAutoResearch,
      onUpdateBudget: s.updateBudget,
      onOpenAdvantages: () => {},
    })
  );
  assert.ok(portraitView.container.querySelector('[data-testid="fullscreen-tech-tree-portrait-gate"]'));
  assert.equal(portraitView.container.querySelectorAll('[data-testid^="fs-tech-node-"]').length, 0);
  await portraitView.unmount();

  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: originalViewport.width,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: originalViewport.height,
  });
});

test('E2E UI Flow 13 (v1.6.3): LegacyFullscreenModal renders 4 panoramic branch strips × 4 slices (16 legacies × 5 tiers = X/80) with 5-tier progression', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { LegacyFullscreenModal } = await import(
    '../components/modals/LegacyFullscreenModal'
  );

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();

  useGameStore.setState((s) => ({
    nations: {
      ...s.nations,
      '792': {
        ...s.nations['792'],
        legacyPoints: 220,
        civilizationLegacies: {},
      },
    },
  }));

  const s = useGameStore.getState();
  const modal = await mountComponent(
    React.createElement(LegacyFullscreenModal, {
      isOpen: true,
      playerNation: s.nations['792'],
      territories: s.territories,
      onClose: () => {},
      onUnlockCivilizationLegacy: s.unlockCivilizationLegacy,
      onOpenPermanentInvestments: () => {},
    })
  );

  const slices = modal.container.querySelectorAll('[data-testid^="legacy-slice-"]');
  assert.equal(slices.length, 20, 'LegacyFullscreenModal must render 20 legacy panoramic slices');
  assert.ok(
    modal.container.querySelector('[data-testid="legacy-spotlight-badge"]'),
    'LegacyFullscreenModal must highlight next/affordable spotlight legacy'
  );
  assert.match(
    modal.container.querySelector('[data-testid="legacy-fullscreen-unlocked-total"]')?.textContent || '',
    /0\/100/
  );

  const unlockBtn = modal.container.querySelector(
    '[data-testid="fullscreen-legacy-unlock-IMPERIAL_PROSPERITY"]'
  ) as HTMLButtonElement | null;
  assert.ok(unlockBtn && !unlockBtn.disabled, 'IMPERIAL_PROSPERITY (cost 185) must be unlockable with 220 Legacy');
  await act(async () => {
    unlockBtn.click();
  });

  const afterNation = useGameStore.getState().nations['792'];
  assert.equal(afterNation.civilizationLegacies?.IMPERIAL_PROSPERITY, 1);
  assert.equal(afterNation.legacyPoints, 35);
  await modal.unmount();
});

test('E2E UI Flow 14 (v1.6.3): VersionModal offline cache guard + DiplomaticAlertRibbon side-by-side flags & press-and-hold previews', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { VersionAndRoadmapModal } = await import(
    '../components/modals/VersionAndRoadmapModal'
  );
  const { DiplomaticAlertRibbon } = await import(
    '../components/hud/DiplomaticAlertRibbon'
  );

  // 1. Offline guard inside VersionAndRoadmapModal
  const originalOnlineDescriptor = Object.getOwnPropertyDescriptor(
    globalThis.navigator,
    'onLine'
  );
  Object.defineProperty(globalThis.navigator, 'onLine', {
    value: false,
    configurable: true,
  });

  try {
    const verModal = await mountComponent(
      React.createElement(VersionAndRoadmapModal, {
        isOpen: true,
        onClose: () => {},
      })
    );
    const refreshBtn = verModal.container.querySelector(
      '[data-testid="version-cache-refresh-btn"]'
    ) as HTMLButtonElement | null;
    assert.ok(refreshBtn, 'Cache refresh button must render');
    assert.equal(
      refreshBtn.disabled,
      true,
      'Cache refresh button must be disabled offline to prevent PWA lockout'
    );
    const guardAlert = verModal.container.querySelector(
      '[data-testid="version-offline-guard-alert"]'
    );
    assert.ok(guardAlert, 'Offline guard warning banner must appear when offline');
    assert.doesNotMatch(
      verModal.container.textContent || '',
      /AoH3|Age of History/i,
      'Visible changelog modal must contain zero AoH3 references'
    );
    await verModal.unmount();
  } finally {
    if (originalOnlineDescriptor) {
      Object.defineProperty(
        globalThis.navigator,
        'onLine',
        originalOnlineDescriptor
      );
    } else {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        value: true,
        configurable: true,
      });
    }
  }

  // 2. DiplomaticAlertRibbon side-by-side accumulation + press-and-hold previews
  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();

  const responded: Array<{ accept: boolean; id: string }> = [];
  let inspectedNation: string | null = null;

  const ribbonView = await mountComponent(
    React.createElement(DiplomaticAlertRibbon, {
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      tick: s.tick + 10,
      justifications: [
        {
          id: 'threat-rus-792',
          attackerId: '643',
          targetNationId: '792',
          startedTick: s.tick,
          durationDays: 30,
          readyTick: s.tick + 30,
          status: 'PREPARING',
          calledAllyIds: [],
        },
      ],
      offers: [
        {
          id: 'offer-deu-trade',
          fromNationId: '276',
          kind: 'TRADE',
          message: 'Ticaret antlaşması öneriyor.',
          createdTick: s.tick,
          expiresTick: s.tick + 90,
        },
        {
          id: 'offer-gbr-gift',
          fromNationId: '826',
          kind: 'TRIBUTE_GIFT',
          message: 'İyi niyet altını gönderiyor.',
          goldGift: 320,
          createdTick: s.tick,
          expiresTick: s.tick + 90,
        },
      ],
      onRespondOffer: (accept, offerId) => {
        responded.push({ accept, id: offerId });
      },
      onInspectNation: (nid) => {
        inspectedNation = nid;
      },
    })
  );

  const threatFlag = ribbonView.container.querySelector(
    '[data-testid="incoming-war-threat-643"]'
  ) as HTMLButtonElement | null;
  const offerFlagDeu = ribbonView.container.querySelector(
    '[data-testid="diplomatic-offer-flag-276"]'
  ) as HTMLButtonElement | null;
  const offerFlagGbr = ribbonView.container.querySelector(
    '[data-testid="diplomatic-offer-flag-826"]'
  ) as HTMLButtonElement | null;
  assert.ok(threatFlag && offerFlagDeu && offerFlagGbr, 'All 3 flag badges must accumulate side-by-side');

  // Press-and-hold on war threat flag shows "Savaşa Hazırlan"
  await act(async () => {
    threatFlag.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 290));
  });
  const holdTooltip = ribbonView.container.querySelector(
    '[data-testid="war-threat-hold-tooltip-643"]'
  );
  assert.ok(holdTooltip, 'Hold on war-threat flag must reveal tooltip');
  assert.match(holdTooltip.textContent || '', /Savaşa Hazırlan/);

  await act(async () => {
    threatFlag.dispatchEvent(new window.Event('pointerup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 80));
    threatFlag.click();
  });

  const threatCard = ribbonView.container.querySelector(
    '[data-testid="war-threat-hud-card"]'
  );
  assert.ok(threatCard, 'Clicking threat flag must open War Threat HUD card');
  assert.match(
    threatCard.textContent || '',
    /size karşı savaş sebebi aramaya başladı! Komutanım hazırlanmalıyız!/
  );

  // Click diplomatic offer flag -> opens offer card, press-and-hold on Kabul Et shows concrete reward
  await act(async () => {
    offerFlagGbr.click();
  });
  const offerBanner = ribbonView.container.querySelector(
    '[data-testid="diplomatic-offer-banner"]'
  );
  assert.ok(offerBanner, 'Clicking offer flag must open Diplomatic Offer HUD card');

  const acceptBtn = ribbonView.container.querySelector(
    '[data-testid="diplomatic-offer-accept"]'
  ) as HTMLButtonElement | null;
  assert.ok(acceptBtn);

  await act(async () => {
    acceptBtn.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 290));
  });
  const previewBox = ribbonView.container.querySelector(
    '[data-testid="accept-offer-preview-tooltip"]'
  );
  assert.ok(previewBox, 'Hold on Kabul Et must reveal reward preview box');
  assert.match(previewBox.textContent || '', /320 Altın/);
  assert.match(previewBox.textContent || '', /\+12 İlişki/);

  // Clear hold ref cleanly after pointerup then single-click Kabul Et
  await act(async () => {
    acceptBtn.dispatchEvent(new window.Event('pointerup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 80));
    acceptBtn.click();
  });
  assert.deepEqual(responded, [{ accept: true, id: 'offer-gbr-gift' }]);
  assert.equal(inspectedNation, null);

  await ribbonView.unmount();
});

test('E2E UI Flow 15 (Adım 2): Minimap Annual Newspaper Notification Badge + Province Army Composition Strip + Nation Overview Painted Emblems', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { WorldEventToastStack } = await import(
    '../components/hud/WorldEventToastStack'
  );
  const { SelectedProvinceBar } = await import(
    '../components/hud/SelectedProvinceBar'
  );
  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();

  // 1. Annual Newspaper badge above minimap renders unread count and opens AnnualNewspaperModal on click
  const s0 = useGameStore.getState();
  assert.equal(s0.settings.autoOpenAnnualNewspaper, false);

  const stackView = await mountComponent(
    React.createElement(WorldEventToastStack, {
      newsEvents: s0.newsEvents,
      toastMessage: null,
      unreadNewspaperCount: 2,
      latestNewspaperYear: 1442,
      onOpenNewsFeed: () => {},
      onOpenAnnualNewspaper: () => useGameStore.getState().openAnnualNewspaperModal(),
    })
  );
  const badgeBtn = stackView.container.querySelector(
    '[data-testid="minimap-newspaper-badge"]'
  ) as HTMLButtonElement | null;
  const countSpan = stackView.container.querySelector(
    '[data-testid="minimap-newspaper-unread-count"]'
  );
  assert.ok(badgeBtn && countSpan, 'Minimap annual newspaper badge and unread counter must render');
  assert.equal(countSpan.textContent, '2');
  await act(async () => {
    badgeBtn.click();
  });
  assert.equal(useGameStore.getState().showAnnualNewspaperModal, true);
  await stackView.unmount();

  // 2. SelectedProvinceBar renders 6-card era-authentic visual army composition strip + 1-click quick Economy Investment button
  let quickInvestedId: string | null = null;
  const capTerr = { ...s0.territories['792'], garrison: 1000, units: { infantry: 1000, armor: 0, airDrone: 0 } };
  const barView = await mountComponent(
    React.createElement(SelectedProvinceBar, {
      territory: capTerr,
      playerNationId: '792',
      nations: {
        ...s0.nations,
        '792': { ...s0.nations['792'], treasury: 5000, legacyPoints: 200 },
      },
      territories: s0.territories,
      relations: s0.relations,
      wars: s0.wars,
      tick: s0.tick,
      gameMode: s0.gameMode,
      fogOfWarEnabled: false,
      armyOrderSourceId: null,
      moveRatio: 1,
      onSetMoveRatio: () => {},
      onStartArmyOrder: () => {},
      onQuickRecruitInfantry: () => {},
      onInvestInProvinceEconomy: (id) => {
        quickInvestedId = id || null;
      },
      onSelectTerritory: () => {},
      onOpenFullDrawer: () => {},
      onInspectNation: () => {},
      onClear: () => {},
    })
  );
  const compStrip = barView.container.querySelector(
    '[data-testid="province-army-composition-strip"]'
  );
  assert.ok(compStrip, 'SelectedProvinceBar must render 6-card province army composition strip');
  assert.equal(compStrip.querySelectorAll('[role="listitem"]').length, 6);
  assert.ok(barView.container.querySelector('[data-testid="province-unit-card-infantry"]'));
  assert.ok(barView.container.querySelector('[data-testid="province-unit-card-pikeGuard"]'));
  assert.ok(barView.container.querySelector('[data-testid="province-unit-card-siegeEngine"]'));
  const quickInvestBtn = barView.container.querySelector(
    '[data-testid="province-bar-invest-economy-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(quickInvestBtn && !quickInvestBtn.disabled, 'SelectedProvinceBar must render 1-click +Yatırım shortcut');
  await act(async () => {
    quickInvestBtn.click();
  });
  assert.equal(quickInvestedId, capTerr.id);
  await barView.unmount();

  const emptyTerr = { ...capTerr, garrison: 0, units: { infantry: 0, armor: 0, airDrone: 0 }, stationedArmies: [] };
  const emptyBarView = await mountComponent(
    React.createElement(SelectedProvinceBar, {
      territory: emptyTerr, playerNationId: '792', nations: s0.nations,
      territories: { ...s0.territories, [emptyTerr.id]: emptyTerr }, relations: s0.relations,
      wars: s0.wars, gameMode: s0.gameMode, fogOfWarEnabled: false,
      armyOrderSourceId: null, moveRatio: 1, onSetMoveRatio: () => {},
      onStartArmyOrder: () => {}, onQuickRecruitInfantry: () => {},
      onSelectTerritory: () => {}, onOpenFullDrawer: () => {}, onClear: () => {},
    })
  );
  assert.equal(emptyBarView.container.querySelector('[data-testid="province-army-composition-strip"]'), null);
  assert.match(emptyBarView.container.textContent || '', /Savunmasız|Asker yok/);
  await emptyBarView.unmount();

  // 3. NationDiplomacyModal Overview tab shows painted emblem tiles for Legacy (X/80) and Aggressive Expansion (%X)
  useGameStore.setState((st) => ({
    nations: {
      ...st.nations,
      '300': {
        ...st.nations['300'],
        aggressiveExpansion: 34,
        warExhaustion: 63,
        techAdvantagePoints: 7,
        completedFocusIds: ['focus-test-one', 'focus-test-two'],
        manpower: 54321,
        civilizationLegacies: { IMPERIAL_PROSPERITY: 4, DIPLOMATIC_CORPS: 2 },
      },
    },
  }));
  const st1 = useGameStore.getState();
  const diploModal = await mountComponent(
    React.createElement(NationDiplomacyModal, {
      isOpen: true,
      inspectedNationId: '300',
      playerNationId: '792',
      nations: st1.nations,
      territories: st1.territories,
      relations: st1.relations,
      wars: st1.wars,
      movements: st1.movements,
      tick: st1.tick,
      gameMode: st1.gameMode,
      onClose: () => {},
      onSelectInspectedNation: () => {},
      onSelectTerritory: () => {},
      onSetActiveTab: () => {},
      onDiplomaticAction: () => {},
      onPeaceDeal: () => {},
    })
  );
  const legacyEmblem = diploModal.container.querySelector(
    '[data-testid="emblem-stat-legacy"]'
  );
  const aeEmblem = diploModal.container.querySelector(
    '[data-testid="emblem-stat-ae"]'
  );
  assert.ok(legacyEmblem, 'NationOverviewTab must render legacy count emblem (6/100)');
  assert.match(legacyEmblem.textContent || '', /6\/100/);
  assert.ok(aeEmblem, 'NationOverviewTab must render Aggressive Expansion emblem (%34)');
  assert.match(aeEmblem.textContent || '', /%34/);
  const foreignBadgeStrip = diploModal.container.querySelector(
    '[data-testid="nation-overview-emblem-strip"]'
  );
  assert.ok(foreignBadgeStrip);
  assert.equal(foreignBadgeStrip.querySelectorAll('button').length, 14);
  assert.ok(foreignBadgeStrip.querySelector('button')?.className.includes('bg-[#15110c]'));
  for (const [testId, text] of [
    ['emblem-stat-war_exhaustion', '%63'],
    ['emblem-stat-tech_points', '7'],
    ['emblem-stat-focuses', '2/'],
  ] as const) {
    const badge = diploModal.container.querySelector(`[data-testid="${testId}"]`);
    assert.ok(badge, `NationOverviewTab must render ${testId}`);
    assert.ok(badge.textContent?.includes(text));
  }
  assert.ok(diploModal.container.querySelector('[data-testid="emblem-stat-manpower_pool"]'));
  await diploModal.unmount();
});

test('E2E UI Flow 16: UnifiedWarAndPeaceModal renders SVG PeaceTheaterMap, locks <90% territory demands, suggests border-nearest on "Öner", and controls ally sharing', async () => {
  ensureHappyDomInstalled();
  const { UnifiedWarAndPeaceModal } = await import(
    '../components/modals/UnifiedWarAndPeaceModal'
  );
  const { relationKey } = await import('../engine/core/diplomacyHelpers');

  const nations: Record<string, any> = {
    PLR: { id: 'PLR', name: 'Türkiye', color: '#dc2626', flagCode: 'TR', treasury: 2000, stability: 80, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'P1' },
    ALLY: { id: 'ALLY', name: 'Azerbaycan', color: '#0284c7', flagCode: 'AZ', treasury: 1000, stability: 80, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'A1' },
    IRN: { id: 'IRN', name: 'İran', color: '#16a34a', flagCode: 'IR', treasury: 900, stability: 75, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'I1' },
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
    buildings: { farm: 0, market: 0, barrack: 0, university: 0, fort: 0, arsenal: 0, factory: 0, port: 0, monument: 0, nationalMuseum: 0 },
  });

  const features: any[] = [
    { id: 'P1', geometry: { type: 'Polygon', coordinates: [[[42, 38], [44, 38], [44, 40], [42, 40], [42, 38]]] } },
    { id: 'I1', geometry: { type: 'Polygon', coordinates: [[[44, 38], [46, 38], [46, 40], [44, 40], [44, 38]]] } },
    { id: 'I2', geometry: { type: 'Polygon', coordinates: [[[46, 38], [48, 38], [48, 40], [46, 40], [46, 38]]] } },
    { id: 'I3', geometry: { type: 'Polygon', coordinates: [[[48, 38], [50, 38], [50, 40], [48, 40], [48, 38]]] } },
  ];

  // 1. At 2/3 occupied (67% < 90%): locked despite high war.attackerWarScore (85)
  const terr67: Record<string, any> = {
    P1: makeTerr('P1', 'Van', 'PLR', ['I1'], [43, 39], { isCapital: true }),
    A1: makeTerr('A1', 'Bakü', 'ALLY', ['I3'], [49, 41], { isCapital: true }),
    I1: makeTerr('I1', 'Tebriz', 'PLR', ['P1', 'I2'], [45, 39], { coreOwnerId: 'IRN', isOccupied: true, occupiedFromId: 'IRN' }),
    I2: makeTerr('I2', 'Tahran', 'ALLY', ['I1', 'I3'], [47, 39], { coreOwnerId: 'IRN', isOccupied: true, occupiedFromId: 'IRN', isCapital: true }),
    I3: makeTerr('I3', 'Meşhed', 'IRN', ['I2', 'A1'], [49, 39]),
  };
  const war: any = {
    id: 'w_ui_peace',
    name: 'Türkiye - İran Savaşı',
    attackerId: 'PLR',
    defenderId: 'IRN',
    attackers: ['PLR', 'ALLY'],
    defenders: ['IRN'],
    startedTick: 1,
    attackerWarScore: 85,
    casualtiesAttacker: 500,
    casualtiesDefender: 8000,
  };

  let submittedReq: any = null;
  const lockedModal = await mountComponent(
    React.createElement(UnifiedWarAndPeaceModal, {
      war,
      playerWars: [war],
      playerNationId: 'PLR',
      nations,
      territories: terr67,
      features,
      relations: {},
      movements: [],
      tick: 25,
      onSelectWar: () => {},
      onCallAllyToWar: () => {},
      onResolvePeaceConference: (req) => {
        submittedReq = req;
      },
      onClose: () => {},
    })
  );

  assert.ok(lockedModal.container.querySelector('[data-testid="peace-theater-map"]'), 'SVG PeaceTheaterMap must render');
  assert.ok(
    lockedModal.container.querySelector('[data-testid="aoh3-peace-treaty-board"]'),
    'Barış ekranı AoH3 tarzı barış panosunu göstermeli'
  );
  const thresholdBanner = lockedModal.container.querySelector('[data-testid="peace-threshold-banner"]');
  assert.match(thresholdBanner?.textContent || '', /%90/);
  const suggestBtnLocked = lockedModal.container.querySelector('[data-testid="peace-suggest-btn"]') as HTMLButtonElement | null;
  assert.equal(suggestBtnLocked?.disabled, true, '"Öner" must be disabled below 90% territory score');
  const provBtnLocked = lockedModal.container.querySelector('[data-testid="peace-province-btn-I1"]') as HTMLButtonElement | null;
  assert.equal(provBtnLocked?.disabled, true, 'Manual province buttons must be disabled below 90%');
  await lockedModal.unmount();

  // 2. At 3/3 occupied (100% >= 90%): "Öner" selects Tebriz (I1) first, ally toggles work, and submits clean PeaceConferenceRequest
  const terr100: Record<string, any> = {
    ...terr67,
    I3: makeTerr('I3', 'Meşhed', 'ALLY', ['I2', 'A1'], [49, 39], { coreOwnerId: 'IRN', isOccupied: true, occupiedFromId: 'IRN' }),
  };
  const openModal = await mountComponent(
    React.createElement(UnifiedWarAndPeaceModal, {
      war,
      playerWars: [war],
      playerNationId: 'PLR',
      nations,
      territories: terr100,
      features,
      relations: {},
      movements: [],
      tick: 30,
      onSelectWar: () => {},
      onCallAllyToWar: () => {},
      onResolvePeaceConference: (req) => {
        submittedReq = req;
      },
      onClose: () => {},
    })
  );

  const suggestBtn = openModal.container.querySelector('[data-testid="peace-suggest-btn"]') as HTMLButtonElement;
  assert.equal(suggestBtn.disabled, false);
  await act(async () => {
    suggestBtn.click();
  });

  // Switch ally sharing toggle off/on and verify clicking peace-recipient-I2 cycles recipient
  const recipI2 = openModal.container.querySelector('[data-testid="peace-recipient-I2"]') as HTMLButtonElement;
  assert.match(recipI2.textContent || '', /Bana/, 'Default recipient must be player ("Bana")');
  await act(async () => {
    recipI2.click();
  });
  assert.match(recipI2.textContent || '', /Azerbaycan/, 'Clicking recipient button must assign province to ally');

  const signBtn = openModal.container.querySelector('[data-testid="peace-sign-demands-btn"]') as HTMLButtonElement;
  assert.equal(signBtn.disabled, false);
  await act(async () => {
    signBtn.click();
  });

  assert.ok(submittedReq, 'Signing peace conference must invoke onResolvePeaceConference');
  assert.equal(submittedReq.mode, 'PEACE_DEMANDS');
  assert.ok(submittedReq.demandedTerritoryIds.includes('I1'), '"Öner" must include border-adjacent Tebriz (I1)');
  assert.equal(submittedReq.grantAllyOccupationsToAllies, false);
  assert.equal(submittedReq.recipientByTerritoryId?.I2, 'ALLY');
  await openModal.unmount();

  // 3. The map dock shares the same war-loss values, shows enemy allies, and can call an eligible ally.
  const dockNations: Record<string, any> = {
    ...nations,
    FRIEND: { id: 'FRIEND', name: 'Gürcistan', color: '#f97316', flagCode: 'GE', treasury: 700, stability: 75, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'F1' },
    ENEMY_ALLY: { id: 'ENEMY_ALLY', name: 'Afganistan', color: '#84cc16', flagCode: 'AF', treasury: 600, stability: 70, aggressiveExpansion: 0, unlockedTechs: [], enactedReforms: [], capitalTerritoryId: 'EA1' },
  };
  const dockWar: any = {
    ...war,
    defenders: [...war.defenders, 'ENEMY_ALLY'],
  };
  let calledAlly: [string, string] | null = null;
  const dockView = await mountComponent(
    React.createElement(UnifiedWarAndPeaceModal, {
      war: dockWar,
      playerWars: [dockWar],
      playerNationId: 'PLR',
      nations: dockNations,
      territories: terr100,
      features,
      relations: {
        [relationKey('PLR', 'FRIEND')]: {
          nationA: 'PLR', nationB: 'FRIEND', score: 40, isAllied: true,
          allianceType: 'OFFENSIVE', truceUntilTick: 0,
          hasNonAggression: false, hasTradeAgreement: false, hasEmbargo: false, hasMilitaryAccess: false,
        },
      },
      movements: [],
      tick: 30,
      liveMapMode: true,
      onSelectWar: () => {},
      onCallAllyToWar: (warId, allyId) => { calledAlly = [warId, allyId]; },
      onResolvePeaceConference: () => {},
      onClose: () => {},
    })
  );
  assert.match(dockView.container.querySelector('[data-testid="peace-live-our-casualties"]')?.textContent || '', /500/);
  assert.match(dockView.container.querySelector('[data-testid="peace-live-enemy-casualties"]')?.textContent || '', /8[,.]?000/);
  const enemyAllyChip = dockView.container.querySelector('[data-testid="peace-live-enemy-ally-ENEMY_ALLY"]') as HTMLElement | null;
  assert.ok(enemyAllyChip && enemyAllyChip.textContent?.includes('Afganistan'), 'map dock must show enemy allies with nation name');
  const callFriend = dockView.container.querySelector('[data-testid="peace-live-call-ally-FRIEND"]') as HTMLButtonElement | null;
  assert.ok(callFriend, 'map dock must expose eligible allies as call-to-war actions');
  await act(async () => { callFriend.click(); });
  assert.deepEqual(calledAlly, [dockWar.id, 'FRIEND']);
  await dockView.unmount();
});

test('E2E UI Flow 17: WorldRankingsSection displays 8 sort tabs and multi-pillar breakdown (Legacies, Tech Advantages, 6 Institutions, Buildings, Regiment Limit, Monthly Science)', async () => {
  ensureHappyDomInstalled();
  const { WorldRankingsSection } = await import(
    '../components/drawers/military/WorldRankingsSection'
  );

  const playerNation: any = {
    id: '792',
    name: 'Türkiye',
    color: '#dc2626',
    flagCode: 'TR',
    treasury: 2500,
    stability: 82,
    aggressiveExpansion: 14,
    unlockedTechs: ['adm_1', 'eco_1', 'sci_1'],
    enactedReforms: ['ref_welfare_state'],
    capitalTerritoryId: '792',
    manpower: 28000,
  };
  const rivalNation: any = {
    id: '276',
    name: 'Almanya',
    color: '#374151',
    flagCode: 'DE',
    treasury: 4800,
    stability: 85,
    aggressiveExpansion: 25,
    unlockedTechs: ['adm_1', 'eco_1', 'sci_1', 'mil_1'],
    enactedReforms: [],
    capitalTerritoryId: '276',
    manpower: 42000,
  };

  const rankedList: any[] = [
    {
      nation: playerNation,
      ownedCount: 12,
      army: 32000,
      manpower: 28000,
      currentRegiments: 32,
      regimentLimit: 45,
      limitTroops: 45000,
      gdp: 420,
      totalEconomy: 510,
      totalProvinceEconomyInvested: 14,
      totalNationalInvestmentTiers: 9,
      investmentBreakdown: {
        capitalInvestmentTier: 2,
        justicePalaceTier: 1,
        economyInvestmentTier: 2,
        researchInvestmentTier: 2,
        militaryAcademyTier: 1,
        logisticsInvestmentTier: 1,
      },
      totalBuildings: 27,
      scienceBuildingLevels: 8,
      economyBuildingLevels: 11,
      militaryBuildingLevels: 8,
      techLevel: 3.4,
      maxTechLevel: 12,
      unlockedTechCount: 3,
      totalTechCount: 28,
      monthlyResearch: 19.5,
      maxMonthlyResearchCap: 35,
      unlockedLegacyTiers: 6,
      maxLegacyTiers: 80,
      unlockedLegacies: [
        {
          id: 'CENTRALIZED_COMMAND',
          name: 'Merkezi Komuta',
          branch: 'ADMINISTRATION',
          tier: 3,
          maxTier: 5,
        },
        {
          id: 'INNOVATION_HUBS',
          name: 'Yenilik Merkezleri',
          branch: 'ECONOMY',
          tier: 3,
          maxTier: 5,
        },
      ],
      monthlyLegacyGain: 4.5,
      techAdvantageTiers: 4,
      maxTechAdvantageTiers: 60,
      techAdvantagePoints: 2,
      unlockedAdvantages: [
        {
          id: 'RESEARCH_EFFICIENCY',
          name: 'Araştırma Verimliliği',
          shortLabel: 'Bilim Verimi',
          category: 'SCIENCE',
          tier: 4,
          maxTier: 12,
        },
      ],
      enactedReformsCount: 1,
      capitalLevel: 2,
      prestige: 185,
      score: 940,
    },
    {
      nation: rivalNation,
      ownedCount: 16,
      army: 40000,
      manpower: 42000,
      currentRegiments: 40,
      regimentLimit: 55,
      limitTroops: 55000,
      gdp: 560,
      totalEconomy: 620,
      totalProvinceEconomyInvested: 10,
      totalNationalInvestmentTiers: 6,
      investmentBreakdown: {
        capitalInvestmentTier: 1,
        justicePalaceTier: 1,
        economyInvestmentTier: 1,
        researchInvestmentTier: 1,
        militaryAcademyTier: 1,
        logisticsInvestmentTier: 1,
      },
      totalBuildings: 22,
      scienceBuildingLevels: 6,
      economyBuildingLevels: 9,
      militaryBuildingLevels: 7,
      techLevel: 4.0,
      maxTechLevel: 12,
      unlockedTechCount: 4,
      totalTechCount: 28,
      monthlyResearch: 22.0,
      maxMonthlyResearchCap: 40,
      unlockedLegacyTiers: 2,
      maxLegacyTiers: 80,
      unlockedLegacies: [],
      monthlyLegacyGain: 3.0,
      techAdvantageTiers: 1,
      maxTechAdvantageTiers: 60,
      techAdvantagePoints: 0,
      unlockedAdvantages: [],
      enactedReformsCount: 0,
      capitalLevel: 1,
      prestige: 170,
      score: 880,
    },
  ];

  let activeSort = 'SCORE';
  const mounted = await mountComponent(
    React.createElement(WorldRankingsSection, {
      playerNation,
      territories: {},
      gameMode: 'WW2_1934',
      rankedList,
      playerRankIndex: 0,
      rankingSortBy: 'SCORE',
      onChangeRankingSortBy: (s) => {
        activeSort = s;
      },
      onSelectTerritory: () => {},
    })
  );

  // Verify new sort tabs (Miras / İnşaat) exist and fire change callback
  const legacyTab = mounted.container.querySelector('[data-testid="power-rank-sort-LEGACY"]') as HTMLButtonElement | null;
  const buildingsTab = mounted.container.querySelector('[data-testid="power-rank-sort-BUILDINGS"]') as HTMLButtonElement | null;
  assert.ok(legacyTab, 'WorldRankingsSection must render Miras sort tab');
  assert.ok(buildingsTab, 'WorldRankingsSection must render İnşaat sort tab');
  await act(async () => {
    legacyTab.click();
  });
  assert.equal(activeSort, 'LEGACY');

  // Verify player breakdown panel is expanded by default and renders every requested metric
  const detailsPanel = mounted.container.querySelector('[data-testid="power-rank-details-792"]');
  assert.ok(detailsPanel, 'Player breakdown panel must render');
  const txt = detailsPanel.textContent || '';
  assert.match(txt, /Merkezi Komuta/, 'Must display unlocked Civilization Legacy name');
  assert.match(txt, /Araştırma Verimliliği|Bilim Verimi/, 'Must display unlocked Tech Advantage name');
  assert.match(txt, /Alay:\s*32\/45/, 'Must display Regiment Limit usage');
  assert.match(txt, /\+19\.5\/35|\+20\/ay/, 'Must display monthly research output');
  assert.match(txt, /27 Bina/, 'Must display total constructed buildings');
  assert.match(txt, /9 Kurum Sv\./, 'Must display 6 permanent national investments total tiers');
  await mounted.unmount();
});

test('E2E UI Flow 18: AoH3CouncilModal shows Aggressive Expansion meter and renders Religion SVG without raw Unicode emoji', async () => {
  ensureHappyDomInstalled();
  const { AoH3CouncilModal } = await import(
    '../components/modals/AoH3CouncilModal'
  );

  const playerNation: any = {
    id: '792',
    name: 'Türkiye',
    color: '#dc2626',
    flagCode: 'TR',
    treasury: 3200,
    stability: 78,
    aggressiveExpansion: 78,
    prestige: 140,
    legacyPoints: 45,
    researchPoints: 30,
    manpower: 24000,
    ideology: 'DEMOCRACY',
    religion: 'SUNNI',
    unlockedTechs: ['adm_1'],
    enactedReforms: [],
    capitalTerritoryId: '792',
    advisors: {},
  };

  const mounted = await mountComponent(
    React.createElement(AoH3CouncilModal, {
      playerNation,
      nations: { '792': playerNation },
      territories: {
        '792': {
          id: '792',
          name: 'Ankara',
          ownerId: '792',
          coreOwnerId: '792',
          neighbors: [],
          centroid: [32.8, 39.9],
          baseGdp: 60,
          population: 200,
          garrison: 8000,
          unrest: 0,
          assimilation: 100,
          isCapital: true,
          buildings: {
            factory: 1,
            tradeHub: 0,
            supplyDepot: 0,
            shipyard: 0,
            mint: 0,
            granary: 0,
            school: 0,
            highSchool: 0,
            university: 0,
            observatory: 0,
            capitalPalace: 0,
            monument: 0,
            nationalMuseum: 0,
            barracks: 0,
            armyHearth: 0,
            fortress: 0,
            artilleryFoundry: 0,
            courthouse: 0,
            roadNetwork: 0,
          },
        } as any,
      },
      tick: 40,
      gameMode: 'WW2_1934',
      playerWorldRank: 9,
      onClose: () => {},
      onHireCourtAdvisor: () => {},
      onPromoteCourtAdvisor: () => {},
      onDismissCourtAdvisor: () => {},
      onSetBattleDoctrine: () => {},
      onChangeStateReligion: () => {},
      onChangeIdeology: () => {},
      onEnactReform: () => {},
      onFormEmpire: () => {},
      onUpgradeNationalTaxInfrastructure: () => {},
      onInvestInResearchAcademy: () => {},
      onInvestInMilitaryAcademy: () => {},
      onInvestInLogisticsMobilization: () => {},
      onInvestInCapitalDevelopment: () => {},
      onOpenTechTree: () => {},
      onOpenLegacyModal: () => {},
      onOpenAdvantages: () => {},
      onOpenReformsDrawer: () => {},
      onOpenWorldRankings: () => {},
    })
  );

  const aeWidget = mounted.container.querySelector('[data-testid="council-aggressive-expansion"]');
  assert.ok(aeWidget, 'Council modal must display Aggressive Expansion card');
  assert.match(aeWidget.textContent || '', /Agresif Genişleme/);
  assert.match(aeWidget.textContent || '', /78\/100/);
  assert.match(aeWidget.textContent || '', /Koalisyon Tehlikesi/);
  assert.ok(mounted.container.querySelector('svg'), 'Council religion & vector glyphs must render SVGs');
  await mounted.unmount();
});

test('E2E UI Flow 17: Clicking flag opens NationDiplomacyModal where Özet and İlişki tabs are distinct with bilateral details', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { NationDiplomacyModal } = await import(
    '../components/modals/NationDiplomacyModal'
  );

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();

  const inspectedId = Object.keys(s.nations).find((id) => id !== '792')!;
  const modalView = await mountComponent(
    React.createElement(NationDiplomacyModal, {
      isOpen: true,
      inspectedNationId: inspectedId,
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      movements: s.movements,
      tick: s.tick,
      gameMode: s.gameMode,
      onClose: () => {},
      onSelectInspectedNation: () => {},
      onSelectTerritory: () => {},
      onSetActiveTab: () => {},
      onDiplomaticAction: () => {},
      onPeaceDeal: () => {},
    })
  );

  // 1. Default Özet tab renders overview & actions without duplicating the relation web button/summary
  assert.ok(
    modalView.container.querySelector('[data-testid="nation-overview-tab"]'),
    'Default tab must render NationOverviewTab'
  );
  assert.equal(
    modalView.container.querySelector('[data-testid="overview-open-relations-web-btn"]'),
    null,
    'Özet tab must not duplicate the İlişki Ağı card from the İlişki tab'
  );
  assert.equal(
    modalView.container.querySelector('[data-testid="nation-relations-web-tab"]'),
    null
  );

  // 2. Switching to İlişki tab renders distinct bilateral score/treaties + non-empty diplomatic network
  const diploTabBtn = modalView.container.querySelector(
    '[data-testid="modal-tab-diplomacy"]'
  ) as HTMLButtonElement | null;
  assert.ok(diploTabBtn, 'Modal must have İlişki tab button');
  await act(async () => {
    diploTabBtn.click();
  });

  assert.equal(
    modalView.container.querySelector('[data-testid="nation-overview-tab"]'),
    null,
    'Özet tab content must unmount when İlişki tab is active'
  );
  assert.ok(
    modalView.container.querySelector('[data-testid="nation-relations-web-tab"]'),
    'İlişki tab must render NationRelationsWebTab'
  );
  const bilateralCard = modalView.container.querySelector(
    '[data-testid="relations-bilateral-card"]'
  );
  assert.ok(
    bilateralCard,
    'İlişki tab must display bilateral relation & treaty status card for foreign nation'
  );
  assert.match(bilateralCard.textContent || '', /Devletimiz ile İkili İlişkiler/);

  await modalView.unmount();
});

test('E2E UI Flow 19: New Game Step 3 Harita/Liste toggle with search highlighting and Pre-War Defense Pact / Allies preview across war modals', async () => {
  ensureHappyDomInstalled();
  const { TitleMenuModal } = await import('../components/TitleMenuModal');
  const { WarDeclarationModal } = await import(
    '../components/modals/WarDeclarationModal'
  );
  const { WarMoveConfirmationModal } = await import(
    '../components/modals/WarMoveConfirmationModal'
  );
  const { CasusBelliChoiceModal } = await import(
    '../components/modals/CasusBelliChoiceModal'
  );
  const { DEFAULT_GAME_SETTINGS } = await import('../engine/gameSettings');
  const { relationKey } = await import('../engine/core/diplomacyHelpers');

  const nations: Record<string, any> = {
    '792': {
      id: '792',
      name: 'Osmanlı Devleti',
      color: '#dc2626',
      flagCode: 'TR',
      treasury: 5000,
      manpower: 40000,
      stability: 80,
      ideology: 'MONARCHY',
      unlockedTechs: [],
      enactedReforms: [],
      capitalTerritoryId: '792',
    },
    '300': {
      id: '300',
      name: 'Bizans',
      color: '#7c3aed',
      flagCode: 'GR',
      treasury: 2500,
      manpower: 15000,
      stability: 70,
      ideology: 'MONARCHY',
      unlockedTechs: [],
      enactedReforms: [],
      capitalTerritoryId: '300',
    },
    '380': {
      id: '380',
      name: 'Venedik',
      color: '#0284c7',
      flagCode: 'IT',
      treasury: 4000,
      manpower: 22000,
      stability: 75,
      ideology: 'DEMOCRACY',
      unlockedTechs: [],
      enactedReforms: [],
      capitalTerritoryId: '380',
    },
  };

  const makeTerr = (id: string, name: string, ownerId: string, lon: number, lat: number, garrison: number) => ({
    id,
    name,
    ownerId,
    coreOwnerId: ownerId,
    neighbors: [],
    centroid: [lon, lat] as [number, number],
    baseGdp: 70,
    population: 220,
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    unrest: 0,
    assimilation: 100,
    isCapital: true,
    resource: 'GRAIN',
    terrain: 'METROPOL',
    buildings: {
      factory: 1,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 1,
      school: 0,
      highSchool: 0,
      university: 0,
      observatory: 0,
      capitalPalace: 0,
      monument: 0,
      nationalMuseum: 0,
      barracks: 1,
      armyHearth: 0,
      fortress: 1,
      artilleryFoundry: 0,
      courthouse: 0,
      roadNetwork: 0,
    },
  });

  const territories: Record<string, any> = {
    '792': makeTerr('792', 'Edirne', '792', 26.5, 41.6, 28000),
    '300': makeTerr('300', 'Konstantinopolis', '300', 28.9, 41.0, 12000),
    '380': makeTerr('380', 'Venedik', '380', 12.3, 45.4, 19500),
  };

  let pickedNationId = '792';
  let focusedCoords: [number, number] | null = null;
  const menuView = await mountComponent(
    React.createElement(TitleMenuModal, {
      nations,
      territories,
      selectedMode: 'EMPIRES_1440',
      selectedNationId: pickedNationId,
      hasSavedGame: false,
      settings: DEFAULT_GAME_SETTINGS,
      onUpdateSettings: () => {},
      onSelectMode: () => {},
      onSelectNation: (nId: string) => {
        pickedNationId = nId;
      },
      onFocusCoords: (coords: [number, number]) => {
        focusedCoords = coords;
      },
      onStartNewGame: () => {},
      onLoadSavedGame: () => {},
    })
  );

  // Open New Game Setup screen
  const openNewGameBtn = menuView.container.querySelector(
    '[data-testid="menu-new-game-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(openNewGameBtn, 'Title menu must have Yeni Sefer button');
  await act(async () => {
    openNewGameBtn.click();
  });
  const pickScenarioBtn = menuView.container.querySelector(
    '[data-testid="scenario-card-empires_1440"]'
  ) as HTMLButtonElement | null;
  assert.ok(pickScenarioBtn, 'Step 1 must display selectable scenario cards');
  await act(async () => {
    pickScenarioBtn.click();
  });

  const mapToggleBtn = menuView.container.querySelector(
    '[data-testid="new-game-view-map"]'
  ) as HTMLButtonElement | null;
  const listToggleBtn = menuView.container.querySelector(
    '[data-testid="new-game-view-list"]'
  ) as HTMLButtonElement | null;
  assert.ok(mapToggleBtn && listToggleBtn, 'Step 2 must render Harita / Liste toggle buttons');

  await act(async () => {
    mapToggleBtn.click();
  });
  assert.ok(
    menuView.container.querySelector('[data-testid="new-game-interactive-map-selector"]'),
    'Clicking Harita must render the interactive world map selector'
  );

  const bizansFlag = Array.from(
    menuView.container.querySelectorAll<HTMLButtonElement>('[data-testid="new-game-bottom-flag-bar"] button')
  ).find((button) => button.getAttribute('title')?.includes('Bizans'));
  assert.ok(bizansFlag, 'The bottom flag strip should expose the selected country shortcut');
  await act(async () => {
    bizansFlag.click();
  });
  assert.equal(pickedNationId, '300', 'The flag shortcut should select the chosen nation');
  assert.deepEqual(
    focusedCoords,
    [28.9, 41.0],
    'The flag shortcut should send the selected capital coordinates to the camera'
  );

  await menuView.unmount();

  // Verify Defense Pact ally ('380' Venedik defending '300' Bizans) appears in all 3 pre-war screens
  const rKey = relationKey('300', '380');
  const relations: Record<string, any> = {
    [rKey]: {
      nationA: '300',
      nationB: '380',
      score: 65,
      isAllied: false,
      allianceType: 'DEFENSIVE',
      hasNonAggression: true,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  // 1. WarDeclarationModal
  const warDecl = await mountComponent(
    React.createElement(WarDeclarationModal, {
      targetNationId: '300',
      playerNationId: '792',
      nations,
      territories,
      relations,
      wars: [],
      warJustifications: [],
      tick: 10,
      onClose: () => {},
      onStartWarJustification: () => {},
      onOpenCasusBelliChoice: () => {},
      onCancelWarJustification: () => {},
    })
  );
  const declAlliesBox = warDecl.container.querySelector(
    '[data-testid="war-decl-target-allies"]'
  );
  assert.ok(declAlliesBox, 'WarDeclarationModal must render target allies section');
  assert.match(declAlliesBox.textContent || '', /Venedik/);
  assert.match(declAlliesBox.textContent || '', /Savunma Paktı/);
  assert.doesNotMatch(warDecl.container.textContent || '', /12(?:[.,]0)?\s*K\s*Asker/, 'pre-war view must not reveal the target nation army total');
  await warDecl.unmount();

  const attackerAllies = {
    ...nations,
    AZE: { ...nations['380'], id: 'AZE', name: 'Azerbaycan' },
    OFF: { ...nations['380'], id: 'OFF', name: 'Taarruz Müttefiki' },
  };
  const attackerRelations = {
    ...relations,
    [relationKey('792', 'AZE')]: { ...relations[rKey], nationA: '792', nationB: 'AZE', isAllied: true },
    [relationKey('792', 'OFF')]: { ...relations[rKey], nationA: '792', nationB: 'OFF', isAllied: true, allianceType: 'OFFENSIVE' },
  };
  const attackDecl = await mountComponent(React.createElement(WarDeclarationModal, {
    targetNationId: '300', playerNationId: '792', nations: attackerAllies,
    territories, relations: attackerRelations, wars: [], warJustifications: [], tick: 10,
    onClose: () => {}, onStartWarJustification: () => {}, onOpenCasusBelliChoice: () => {},
    onCancelWarJustification: () => {},
  }));
  assert.equal(attackDecl.container.querySelector('[data-testid="call-ally-checkbox-AZE"]'), null);
  assert.ok(attackDecl.container.querySelector('[data-testid="call-ally-checkbox-OFF"]'));
  await attackDecl.unmount();

  // 2. WarMoveConfirmationModal
  const warMove = await mountComponent(
    React.createElement(WarMoveConfirmationModal, {
      pendingWarMove: {
        fromId: '792',
        toId: '300',
        targetNationId: '300',
      },
      playerNationId: '792',
      nations,
      territories,
      relations,
      seaArmies: [],
      onConfirmWarMove: () => {},
      onRequestMilitaryAccess: () => {},
      onDismiss: () => {},
    })
  );
  const moveAlliesBox = warMove.container.querySelector(
    '[data-testid="war-move-target-allies"]'
  );
  assert.ok(moveAlliesBox, 'WarMoveConfirmationModal must render target allies section');
  assert.match(moveAlliesBox.textContent || '', /Venedik/);
  assert.match(moveAlliesBox.textContent || '', /Savunma Paktı/);
  await warMove.unmount();

  // 3. CasusBelliChoiceModal
  const cbModal = await mountComponent(
    React.createElement(CasusBelliChoiceModal, {
      justification: {
        id: 'wj_1',
        attackerId: '792',
        targetNationId: '300',
        startedTick: 1,
        readyTick: 10,
        durationDays: 9,
        status: 'READY',
        calledAllyIds: [],
        options: [
          {
            id: 'opt_1',
            kind: 'LEGITIMATE',
            tagLabel: 'Meşru Hak',
            title: 'Tarihi Sınır İddiası',
            description: 'Sınır güvenliği gerekçesi.',
            aeDelta: 4,
            thirdPartyRelationPenalty: 0,
          },
          {
            id: 'opt_2',
            kind: 'ABSURD',
            tagLabel: 'Bahane',
            title: 'Keyfi Sefer',
            description: 'Doğrudan fetih.',
            aeDelta: 10,
            thirdPartyRelationPenalty: -15,
          },
        ],
      },
      nations,
      relations,
      territories,
      onSelectOption: () => {},
      onDefer: () => {},
      onCancelJustification: () => {},
    })
  );
  const cbAlliesBox = cbModal.container.querySelector(
    '[data-testid="casus-belli-target-allies"]'
  );
  assert.ok(cbAlliesBox, 'CasusBelliChoiceModal must render target allies section');
  assert.match(cbAlliesBox.textContent || '', /Venedik/);
  assert.match(cbAlliesBox.textContent || '', /Savunma Paktı/);
  await cbModal.unmount();
});

test('E2E UI Flow: 2026 leader portraits match gender/region without baked-in frames & AoH3 diplomatic modal never truncates message or ruler names', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { getRulerPortraitAsset } = await import(
    '../components/common/rulerPortraitArtwork'
  );
  const { AoH3TopLeftFlagNotifications } = await import(
    '../components/hud/AoH3TopLeftFlagNotifications'
  );

  // 1. Check 2026 gender & region portrait routing
  useGameStore.getState().selectScenarioMode('STANDARD_2026');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();

  const turPortrait = getRulerPortraitAsset({
    nationId: '792',
    rulerName: s.nations['792']?.ruler?.name,
    primaryCulture: s.nations['792']?.primaryCulture,
    stateReligion: s.nations['792']?.stateReligion,
    ideology: s.nations['792']?.ideology,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(turPortrait?.id, 'MODERN_MIDEAST_TURK');

  const xiPortrait = getRulerPortraitAsset({
    nationId: '156',
    rulerName: 'Şi Cinping',
    primaryCulture: 'SINIC_HAN',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(xiPortrait?.id, 'MODERN_EAST_ASIA_MALE');

  const sanaePortrait = getRulerPortraitAsset({
    nationId: '392',
    rulerName: 'Sanae Takaichi',
    primaryCulture: 'JAPANESE_YAMATO',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(sanaePortrait?.id, 'MODERN_EAST_ASIA');

  const meloniPortrait = getRulerPortraitAsset({
    nationId: '380',
    rulerName: 'Giorgia Meloni',
    primaryCulture: 'ROMANCE_LATIN',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(meloniPortrait?.id, 'MODERN_EUROPE_FEMALE');

  const sanduPortrait = getRulerPortraitAsset({
    nationId: '498',
    rulerName: 'Maia Sandu',
    primaryCulture: 'SLAVIC_EAST_SOUTH',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(sanduPortrait?.id, 'MODERN_EUROPE_FEMALE');

  const sheinbaumPortrait = getRulerPortraitAsset({
    nationId: '484',
    rulerName: 'Claudia Sheinbaum',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(sheinbaumPortrait?.id, 'MODERN_EUROPE_FEMALE');

  const radevPortrait = getRulerPortraitAsset({
    nationId: '100',
    rulerName: 'Rumen Radev',
    primaryCulture: 'SLAVIC_EAST_SOUTH',
    gameMode: 'STANDARD_2026',
  });
  assert.equal(radevPortrait?.id, 'MODERN_SLAVIC_EURASIA');
  assert.ok(
    !String(radevPortrait?.src).includes('modern_leader_slavic_eurasia_1796839785453'),
    'Old framed Slavic JPG must be replaced by borderless portrait'
  );

  // 2. Render AoH3TopLeftFlagNotifications with Bulgaristan gift offer -> open modal -> verify full unwrapped message and ruler names
  const giftMsg =
    'Bulgaristan, askeri gücünüze hürmeten barışı korumak için 289 Altın iyi niyet hediyesi sunuyor.';
  const view = await mountComponent(
    React.createElement(AoH3TopLeftFlagNotifications, {
      open: true,
      hasActiveWar: false,
      summary: {
        totalCount: 1,
        notificationCount: 1,
        urgentCount: 0,
        hasUrgent: false,
        items: [
          {
            id: 'offer:test_gift_bgr',
            kind: 'DIPLOMATIC_OFFER',
            category: 'DIPLOMACY',
            title: 'İyi Niyet Hediyesi Teklifi: Bulgaristan',
            subtitle: giftMsg,
            flagNationId: '100',
            urgent: false,
            offer: {
              id: 'test_gift_bgr',
              fromNationId: '100',
              kind: 'TRIBUTE_GIFT',
              message: giftMsg,
              goldGift: 289,
              createdTick: s.tick,
              expiresTick: s.tick + 12,
            },
          },
        ],
      },
      playerNation: s.nations['792'],
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      gameMode: 'STANDARD_2026',
      tick: s.tick,
      onRespondOffer: () => {},
      onDismissIncident: () => {},
      onDismissEnemyWarJustification: () => {},
      onInspectNation: () => {},
      onOpenCasusBelliChoice: () => {},
    })
  );

  const flagBtn = view.container.querySelector(
    '[data-testid="aoh3-flag-notif-offer:test_gift_bgr"]'
  ) as HTMLButtonElement | null;
  assert.ok(flagBtn, 'Bulgaristan flag notification button must render');
  await act(async () => {
    flagBtn!.click();
  });

  const modal = view.container.querySelector('[data-testid="aoh3-diplomatic-flag-modal"]');
  assert.ok(modal, 'Diplomatic flag modal must open on click');
  const msgEl = view.container.querySelector('[data-testid="aoh3-diplomatic-modal-message"]');
  assert.ok(msgEl, 'Full-width readable message element must exist');
  assert.equal(msgEl!.textContent?.trim(), giftMsg);
  assert.equal(msgEl!.className.includes('line-clamp-3'), false);
  assert.ok(
    modal!.textContent?.includes('Recep Tayyip Erdoğan'),
    'Player ruler full name must appear without clamp truncation'
  );
  assert.ok(
    modal!.textContent?.includes('Rumen Radev'),
    'Sender ruler full name must appear'
  );
  assert.equal(modal!.innerHTML.includes('line-clamp-1'), false);
  await view.unmount();
});

test('E2E UI Flow 23: LandscapeGate blocks portrait viewports with rotate overlay and allows landscape play', async () => {
  ensureHappyDomInstalled();
  const { LandscapeGate } = await import('../components/LandscapeGate');
  const { CompactRightAlertTray } = await import(
    '../components/hud/CompactRightAlertTray'
  );
  const { useGameStore } = await import('../store/useGameStore');

  const prevW = window.innerWidth;
  const prevH = window.innerHeight;
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });

  const gateView = await mountComponent(
    React.createElement(LandscapeGate, {
      children: (blocked: boolean) =>
        React.createElement(
          'div',
          { 'data-testid': 'gate-child', 'data-blocked': String(blocked) },
          'playing'
        ),
    })
  );
  assert.equal(
    document.body.querySelector('[data-testid="landscape-gate-overlay"]'),
    null,
    'Landscape viewport must not render portrait rotate overlay'
  );
  const gateChild = gateView.container.querySelector('[data-testid="gate-child"]');
  assert.equal(gateChild?.getAttribute('data-blocked'), 'false');
  await gateView.unmount();

  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  const portraitView = await mountComponent(
    React.createElement(LandscapeGate, {
      children: (blocked: boolean) =>
        React.createElement(
          'div',
          { 'data-testid': 'gate-child', 'data-blocked': String(blocked) },
          'playing'
        ),
    })
  );
  assert.ok(
    document.body.querySelector('[data-testid="landscape-gate-overlay"]'),
    'Portrait viewport must render full-screen landscape rotate overlay'
  );
  assert.equal(
    portraitView.container.querySelector('[data-testid="gate-child"]')?.getAttribute('data-blocked'),
    'true'
  );
  await portraitView.unmount();

  Object.defineProperty(window, 'innerWidth', { value: prevW, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: prevH, configurable: true });

  const s = useGameStore.getState();
  const trayView = await mountComponent(
    React.createElement(CompactRightAlertTray, {
      visible: true,
      playerNation: s.nations['792'],
      playerNationId: '792',
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      diplomaticEnvoys: [
        {
          id: 'envoy_test_1',
          targetNationId: '276',
          mission: 'IMPROVE',
          startScore: 0,
          dailyDelta: 2,
          startedTick: Math.max(0, s.tick - 18),
          daysRemaining: 12,
          totalDays: 30,
        },
      ],
      gameMode: 'STANDARD_2026',
      tick: s.tick,
      onOpenWarModal: () => {},
      onOpenTechTree: () => {},
      onSetActiveTab: () => {},
      onInspectNation: () => {},
      onCancelEnvoy: () => {},
    })
  );

  const pill = trayView.container.querySelector(
    '[data-testid="compact-right-alert-pill"]'
  ) as HTMLButtonElement | null;
  assert.ok(pill, 'Compact right alert pill must render');
  assert.ok(pill.textContent?.includes('1 Elçi'));
  assert.equal(
    trayView.container.querySelector('[data-testid="compact-right-alert-panel"]'),
    null,
    'Detail panel starts collapsed so the map stays unobstructed'
  );

  await act(async () => {
    pill.click();
  });

  const panel = trayView.container.querySelector(
    '[data-testid="compact-right-alert-panel"]'
  );
  assert.ok(panel, 'Detail panel opens on pill click');
  assert.ok(
    panel.querySelector('[data-testid="envoy-hud-card-276"]'),
    'Active diplomatic envoy card renders inside expanded panel'
  );
  await trayView.unmount();
});

test('E2E UI Flow 24: ProvinceDrawer, EconomyEnergyCard, and GovernmentTechDrawer render visual flow cards cleanly', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { calculateNationEconomy } = await import('../engine/simulationEngine');
  const { ProvinceDrawer } = await import('../components/drawers/ProvinceDrawer');
  const { EconomyEnergyCard } = await import('../components/drawers/EconomyEnergyCard');
  const { GovernmentTechDrawer } = await import('../components/drawers/GovernmentTechDrawer');

  const s = useGameStore.getState();
  const playerNation = s.nations['792'];
  const economy = calculateNationEconomy(
    playerNation,
    s.territories,
    s.nations,
    s.relations,
    s.movements,
    s.wars,
    s.gameMode
  );
  const ownedTerrs = Object.values(s.territories).filter(
    (t) => t && t.ownerId === '792'
  );
  const capTerr =
    s.territories[playerNation.capitalTerritoryId] || ownedTerrs[0];

  const baseDrawerProps = {
    activeTab: 'TERRITORY' as const,
    onClose: () => {},
    playerNation,
    playerEconomy: economy,
    selectedTerritory: capTerr,
    territories: s.territories,
    nations: s.nations,
    relations: s.relations,
    wars: s.wars,
    movements: s.movements,
    moveRatio: 1,
    tick: s.tick,
    gameMode: s.gameMode,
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
    onInspectNation: () => {},
    onOpenWarModal: () => {},
  };

  const provView = await mountComponent(
    React.createElement(ProvinceDrawer, baseDrawerProps)
  );
  const provFlow = provView.container.querySelector(
    '[data-testid="province-visual-flow-strip"]'
  );
  assert.ok(provFlow, 'Province visual flow strip must render');
  assert.ok(provFlow.textContent?.includes('Şehir Katkı Zinciri'));
  await provView.unmount();

  const energyView = await mountComponent(
    React.createElement(EconomyEnergyCard, {
      playerNation,
      ownedTerritories: ownedTerrs,
      gameMode: s.gameMode,
    })
  );
  const energyFlow = energyView.container.querySelector(
    '[data-testid="energy-visual-flow-card"]'
  );
  assert.ok(energyFlow, 'Energy visual flow card must render');
  assert.ok(energyFlow.textContent?.includes('1. Üretim Kaynağı'));
  await energyView.unmount();

  const techView = await mountComponent(
    React.createElement(GovernmentTechDrawer, {
      ...baseDrawerProps,
      activeTab: 'GOVERNMENT' as const,
    })
  );
  const techFlow = techView.container.querySelector(
    '[data-testid="tech-science-flow-card"]'
  );
  assert.ok(techFlow, 'Tech science flow card must render');
  assert.ok(techFlow.textContent?.includes('Akademi & Bütçe'));
  await techView.unmount();
});
