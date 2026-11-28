import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';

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

test('E2E UI Flow 1: TitleMenuModal renders "FLODA: Çağların Hükümdarı" branding and TopHudBar shows daily income sub-stats', async () => {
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
    titleView.container.textContent?.includes('Çağların Hükümdarı'),
    'Title menu must display new "Çağların Hükümdarı" subtitle'
  );
  assert.ok(
    !titleView.container.textContent?.includes('Strateji Oyunu'),
    'Old generic "Strateji Oyunu" subtitle must be replaced'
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
    hudView.container.querySelectorAll('.aoh3-stat-sub')
  ).map((el) => el.textContent?.trim() || '');
  assert.ok(
    subLabels.length >= 3,
    'TopHudBar must render .aoh3-stat-sub daily gold, manpower, and research sub-labels'
  );
  await hudView.unmount();
});

test('E2E UI Flow 2: GovernmentTechDrawer exposes 96-tech tree without "Hızlandır" button and multi-stage Rise Eras', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { TechTreeSection } = await import(
    '../components/drawers/government/TechTreeSection'
  );
  const { StateReformsSection } = await import(
    '../components/drawers/government/StateReformsSection'
  );
  const { calculateNationEconomy } = await import('../engine/simulationEngine');

  const {
    getReformsForMode,
    getTechTreeForMode,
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

  const techDrawer = await mountComponent(
    React.createElement(TechTreeSection, {
      playerNation,
      playerEconomy,
      gameMode: 'EMPIRES_1440',
      activeTechTree: getTechTreeForMode('EMPIRES_1440'),
      onUnlockTech: s.unlockTech,
      onStartResearch: s.startResearch,
      onCancelResearch: s.cancelResearch,
      onToggleAutoResearch: s.toggleAutoResearch,
      onUpdateBudget: s.updateBudget,
    })
  );

  const buttons = Array.from(techDrawer.container.querySelectorAll('button')).map(
    (b) => (b.textContent || '').trim()
  );
  assert.ok(
    !buttons.some((label) => label === 'Hızlandır' || label.includes('Hızlandır (')),
    'Gold research boost ("Hızlandır") button must be completely removed from TechTree UI'
  );
  await techDrawer.unmount();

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
    reformsView.container.textContent?.includes('Tarihî Yükseliş Dönemleri'),
    'StateReformsSection must display country-specific Tarihî Yükseliş Dönemleri'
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
