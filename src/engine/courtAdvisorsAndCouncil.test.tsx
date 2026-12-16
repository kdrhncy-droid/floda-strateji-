import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';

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

test('AoH3 Court Advisors Engine: hires, promotes, dismisses advisors and applies modifiers to civilizationLegacyEngine', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const {
    changeStateReligionDomain,
    dismissCourtAdvisorDomain,
    generateAdvisorCandidates,
    hireCourtAdvisorDomain,
    promoteCourtAdvisorDomain,
    setBattleDoctrineDomain,
  } = await import('./courtAdvisorsEngine');
  const { computeCivilizationLegacyModifiers } = await import(
    './civilizationLegacyEngine'
  );

  const state = useGameStore.getState();
  const nations = structuredClone(state.nations);
  const territories = structuredClone(state.territories);
  const playerId = state.playerNationId || Object.keys(nations)[0];

  nations[playerId].treasury = 5000;
  nations[playerId].legacyPoints = 250;
  nations[playerId].stateReligion = 'ISLAM_SUNNI';

  const baseMods = computeCivilizationLegacyModifiers(nations[playerId]);

  const candidates = generateAdvisorCandidates({
    nation: nations[playerId],
    slot: 'INNOVATION',
    tick: 30,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(candidates.length, 3);

  const hired = hireCourtAdvisorDomain({
    nations,
    playerNationId: playerId,
    advisor: candidates[0],
  });
  assert.equal(
    hired.nations?.[playerId].advisors?.INNOVATION?.name,
    candidates[0].name
  );
  assert.ok(hired.nations![playerId].treasury < 5000);
  assert.ok(hired.nations![playerId].legacyPoints! < 250);

  const hiredMods = computeCivilizationLegacyModifiers(
    hired.nations![playerId]
  );
  assert.ok(hiredMods.monthlyResearchBonus > baseMods.monthlyResearchBonus);

  const promoted = promoteCourtAdvisorDomain({
    nations: hired.nations!,
    playerNationId: playerId,
    slot: 'INNOVATION',
  });
  assert.equal(promoted.nations?.[playerId].advisors?.INNOVATION?.skillLevel, 2);
  const promotedMods = computeCivilizationLegacyModifiers(
    promoted.nations![playerId]
  );
  assert.ok(
    promotedMods.monthlyResearchBonus > hiredMods.monthlyResearchBonus
  );

  const dismissed = dismissCourtAdvisorDomain({
    nations: promoted.nations!,
    playerNationId: playerId,
    slot: 'INNOVATION',
  });
  assert.equal(dismissed.nations?.[playerId].advisors?.INNOVATION, undefined);

  const relRes = changeStateReligionDomain({
    nations,
    territories,
    playerNationId: playerId,
    newReligion: 'CHRISTIAN_ORTHODOX',
  });
  assert.equal(relRes.nations?.[playerId].stateReligion, 'CHRISTIAN_ORTHODOX');

  const docRes = setBattleDoctrineDomain({
    nations: relRes.nations!,
    playerNationId: playerId,
    doctrineId: 'SHOCK_ASSAULT',
  });
  assert.equal(docRes.nations?.[playerId].battleTacticId, 'SHOCK_ASSAULT');
});

test('AoH3CouncilModal UI Flow: renders left-docked Council, hires advisor, and upgrades compact permanent investments', async () => {
  ensureHappyDomInstalled();
  const { useGameStore } = await import('../store/useGameStore');
  const { AoH3CouncilModal } = await import(
    '../components/modals/AoH3CouncilModal'
  );

  const state = useGameStore.getState();
  const nations = structuredClone(state.nations);
  const territories = structuredClone(state.territories);
  const playerId = state.playerNationId || Object.keys(nations)[0];
  nations[playerId].treasury = 5000;
  nations[playerId].legacyPoints = 250;

  let hiredName = '';
  let upgradedResearch = false;

  const { container, unmount } = await mountComponent(
    React.createElement(AoH3CouncilModal, {
      playerNation: nations[playerId],
      nations,
      territories,
      tick: 60,
      gameMode: 'EMPIRES_1440',
      playerWorldRank: 2,
      onClose: () => {},
      onHireCourtAdvisor: (adv) => {
        hiredName = adv.name;
      },
      onPromoteCourtAdvisor: () => {},
      onDismissCourtAdvisor: () => {},
      onSetBattleDoctrine: () => {},
      onChangeStateReligion: () => {},
      onChangeIdeology: () => {},
      onEnactReform: () => {},
      onFormEmpire: () => {},
      onUpgradeNationalTaxInfrastructure: () => {},
      onInvestInResearchAcademy: () => {
        upgradedResearch = true;
      },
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

  try {
    const modal = container.querySelector('[data-testid="aoh3-council-modal"]');
    assert.ok(modal, 'Expected AoH3CouncilModal to mount');

    const religionTile = container.querySelector('[data-testid="council-tile-religion"]');
    const governmentTile = container.querySelector('[data-testid="council-tile-government"]');
    assert.ok(religionTile?.textContent?.includes('Din'));
    assert.ok(governmentTile?.textContent?.includes('Hükümet'));
    assert.ok(!religionTile?.firstElementChild?.className.includes(']:hidden'));
    assert.ok(!governmentTile?.firstElementChild?.className.includes(']:hidden'));
    const stats = container.querySelector('[data-testid="council-stat-emblem-strip"]');
    assert.ok(stats && !stats.parentElement?.className.includes(']:hidden'));
    assert.ok(stats.closest('.overflow-y-auto'), 'Council details should share a scrollable container');
    assert.equal(
      stats.getAttribute('data-badge-layout'),
      'individual-tiles',
      'Player Council badges should use the same individual tile layout as foreign-country overviews'
    );
    const statButtons = Array.from(stats.querySelectorAll('button'));
    assert.equal(statButtons.length, 15);
    assert.equal(statButtons[0]?.getAttribute('data-testid'), 'emblem-stat-rank');
    assert.equal(statButtons[14]?.getAttribute('data-testid'), 'emblem-stat-construction_sites');
    const firstBadge = statButtons[0];
    assert.ok(firstBadge?.className.includes('bg-[#15110c]'));
    assert.ok(firstBadge?.className.includes('border-[#c89d54]/30'));

    // Verify Diplomatic Status & Treaties panel renders directly underneath Council with all 12 categories
    const diploBoard = container.querySelector(
      '[data-testid="council-diplomacy-overview"]'
    );
    assert.ok(
      diploBoard,
      'Expected Diplomatic Status & Treaties board under Council tab'
    );
    for (const grpKey of [
      'wars',
      'offensive',
      'defensive',
      'vassals',
      'truce',
      'nap',
      'access',
      'trade',
      'friendly',
      'hostile',
      'embargoes',
      'conquered',
    ]) {
      assert.ok(
        container.querySelector(`[data-testid="council-diplo-group-${grpKey}"]`),
        `Expected diplomatic status category ${grpKey} under Council`
      );
    }

    // Open Economic advisor candidate picker and hire candidate 0
    const econSlot = container.querySelector(
      '[data-testid="council-slot-economic"]'
    ) as HTMLButtonElement | null;
    assert.ok(econSlot, 'Expected Economic advisor slot');
    await act(async () => {
      econSlot.click();
    });

    const hireBtn = container.querySelector(
      '[data-testid="council-hire-candidate-0"]'
    ) as HTMLButtonElement | null;
    assert.ok(hireBtn, 'Expected candidate hire button');
    await act(async () => {
      hireBtn.click();
    });
    assert.ok(hiredName.length > 2, 'Expected advisor candidate to be hired');

    // Switch to Compact Investments tab and upgrade Science Academy
    const invTab = container.querySelector(
      '[data-testid="council-tab-investments"]'
    ) as HTMLButtonElement | null;
    assert.ok(invTab, 'Expected Investments tab');
    await act(async () => {
      invTab.click();
    });

    const researchBtn = container.querySelector(
      '[data-testid="perm-invest-research"]'
    ) as HTMLButtonElement | null;
    assert.ok(researchBtn, 'Expected compact Science Academy upgrade button');
    await act(async () => {
      researchBtn.click();
    });
    assert.equal(upgradedResearch, true);
  } finally {
    await unmount();
  }
});
