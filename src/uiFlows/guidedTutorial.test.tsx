import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { Window } from 'happy-dom';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import {
  GUIDED_TUTORIAL_STEPS,
  advanceTutorialStepManually,
  dismissCompletionBanner,
  dismissContextualTip,
  evaluateGuidedTutorialEffects,
  resetAllTutorialProgress,
  skipGuidedTutorial,
  startGuidedTutorial,
} from '../hooks/useGuidedTutorial';
import { QuickOnboardingOverlay } from '../components/hud/QuickOnboardingOverlay';
import { useGameStore } from '../store/useGameStore';

function ensureDom() {
  if (typeof globalThis.window === 'undefined') {
    const win = new Window({ url: 'https://floda.local/' });
    Object.assign(globalThis, {
      window: win,
      document: win.document,
      HTMLElement: win.HTMLElement,
    });
  }
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
}

test('guided tutorial steps progress automatically across real campaign actions and award bonuses in single-player', () => {
  ensureDom();
  resetAllTutorialProgress();

  useGameStore.getState().selectScenarioMode('EMPIRES_1683');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const capId = s.nations['792'].capitalTerritoryId;
  const cap = s.territories[capId];

  const awarded: Array<{ gold: number; manpower: number; label: string }> = [];
  const onAwardBonus = (gold: number, manpower: number, label: string) => {
    awarded.push({ gold, manpower, label });
  };

  // Baseline capture at Step 0
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: s.nations['792'],
    playerNationId: '792',
    territories: s.territories,
    selectedTerritory: null,
    selectedNavalFleet: null,
    activeTab: 'NONE',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });

  // Step 0 -> Step 1: Select own province
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: s.nations['792'],
    playerNationId: '792',
    territories: s.territories,
    selectedTerritory: cap,
    selectedNavalFleet: null,
    activeTab: 'NONE',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  assert.equal(awarded.length, 1);
  assert.equal(awarded[0].gold, GUIDED_TUTORIAL_STEPS[0].rewardGold);

  // Baseline capture at Step 1
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: s.nations['792'],
    playerNationId: '792',
    territories: s.territories,
    selectedTerritory: cap,
    selectedNavalFleet: null,
    activeTab: 'CONSTRUCTION',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });

  // Step 1 -> Step 2: Economy investment increases
  const investedNation = {
    ...s.nations['792'],
    economyInvestmentTier: (s.nations['792'].economyInvestmentTier || 0) + 1,
  };
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: s.territories,
    selectedTerritory: cap,
    selectedNavalFleet: null,
    activeTab: 'ECONOMY',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  assert.equal(awarded.length, 2);
  assert.equal(awarded[1].gold, GUIDED_TUTORIAL_STEPS[1].rewardGold);

  // Baseline capture at Step 2
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: s.territories,
    selectedTerritory: cap,
    selectedNavalFleet: null,
    activeTab: 'MILITARY',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });

  // Step 2 -> Step 3: Recruit troops
  const recruitedTerrs = {
    ...s.territories,
    [capId]: { ...cap, garrison: cap.garrison + 1000 },
  };
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: recruitedTerrs,
    selectedTerritory: recruitedTerrs[capId],
    selectedNavalFleet: null,
    activeTab: 'MILITARY',
    speed: 0,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  assert.equal(awarded.length, 3);
  assert.equal(awarded[2].gold, GUIDED_TUTORIAL_STEPS[2].rewardGold);

  // Baseline capture at Step 3
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: recruitedTerrs,
    selectedTerritory: recruitedTerrs[capId],
    selectedNavalFleet: null,
    activeTab: 'NONE',
    speed: 2,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });

  // Step 3 -> Step 4: Dispatch march
  const marchedMovements = [
    ...s.movements,
    {
      id: 'tut-march-1',
      ownerId: '792',
      fromId: capId,
      toId: cap.neighbors[0] || capId,
      troops: 1000,
      units: { infantry: 1000, armor: 0, airDrone: 0 },
      progress: 0.1,
      daysRequired: 3,
      remainingHours: 72,
    },
  ];
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: recruitedTerrs,
    selectedTerritory: recruitedTerrs[capId],
    selectedNavalFleet: null,
    activeTab: 'NONE',
    speed: 2,
    wars: s.wars,
    movements: marchedMovements as typeof s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  assert.equal(awarded.length, 4);
  assert.equal(awarded[3].manpower, GUIDED_TUTORIAL_STEPS[3].rewardManpower);

  // Baseline capture at Step 4 + open Diplomacy -> Completed!
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: recruitedTerrs,
    selectedTerritory: null,
    selectedNavalFleet: null,
    activeTab: 'NONE',
    speed: 2,
    wars: s.wars,
    movements: marchedMovements as typeof s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  evaluateGuidedTutorialEffects({
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: investedNation,
    playerNationId: '792',
    territories: recruitedTerrs,
    selectedTerritory: null,
    selectedNavalFleet: null,
    activeTab: 'DIPLOMACY',
    speed: 2,
    wars: s.wars,
    movements: marchedMovements as typeof s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    onAwardBonus,
  });
  assert.equal(awarded.length, 5);
  assert.equal(awarded[4].gold, GUIDED_TUTORIAL_STEPS[4].rewardGold);
});

test('guided recruitment result compares equipment and national supply before and after recruiting', async () => {
  ensureDom();
  resetAllTutorialProgress();
  useGameStore.getState().selectScenarioMode('EMPIRES_1683');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  const s = useGameStore.getState();
  const nationId = '792';
  const capitalId = s.nations[nationId].capitalTerritoryId;
  const capital = s.territories[capitalId];
  const beforeNation = {
    ...s.nations[nationId],
    equipmentLight: 1_500,
    equipmentHeavy: 300,
  };
  const afterNation = {
    ...beforeNation,
    equipmentLight: 1_200,
    equipmentHeavy: 250,
  };
  const afterTerritories = {
    ...s.territories,
    [capitalId]: { ...capital, garrison: capital.garrison + 1_000 },
  };
  const onAwardBonus = () => {};

  startGuidedTutorial();
  advanceTutorialStepManually();
  advanceTutorialStepManually();
  const baselineContext = {
    isPlaying: true,
    isInOnlineMatch: false,
    playerNation: beforeNation,
    playerNationId: nationId,
    territories: s.territories,
    selectedTerritory: capital,
    selectedNavalFleet: null,
    activeTab: 'MILITARY' as const,
    speed: 0 as const,
    wars: s.wars,
    movements: s.movements,
    inspectedNationId: null,
    showTechTreeModal: false,
    supplyOveragePct: 0,
    supplyActiveTroops: 1_000,
    supplyCapacity: 10_000,
    supplyUpkeepSurchargePct: 0,
    onAwardBonus,
  };
  evaluateGuidedTutorialEffects(baselineContext);
  evaluateGuidedTutorialEffects({
    ...baselineContext,
    playerNation: afterNation,
    territories: afterTerritories,
    supplyActiveTroops: 2_000,
    supplyOveragePct: 5,
    supplyUpkeepSurchargePct: 2.5,
  });

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(QuickOnboardingOverlay, {
        visible: true,
        isInOnlineMatch: false,
        playerNation: afterNation,
        playerNationId: nationId,
        territories: afterTerritories,
        selectedTerritory: afterTerritories[capitalId],
        selectedNavalFleet: null,
        activeTab: 'MILITARY',
        speed: 0,
        wars: s.wars,
        movements: s.movements,
        supplyActiveTroops: 2_000,
        supplyCapacity: 10_000,
        supplyOveragePct: 5,
        supplyUpkeepSurchargePct: 2.5,
      })
    );
  });

  const result = container.querySelector('[data-testid="guided-recruitment-result"]');
  assert.ok(result, 'Recruiting should reveal a transient result card on the next tutorial step');
  assert.ok(result.textContent?.includes('1.500 → 1.200'), 'Light equipment stock change is shown');
  assert.ok(result.textContent?.includes('300 → 250'), 'Heavy equipment stock change is shown');
  assert.ok(result.textContent?.includes('1.000 / 10.000 → 2.000 / 10.000'), 'Supply troops and capacity are shown');
  assert.ok(result.textContent?.includes('ek bakım'), 'The supply-overage upkeep cause is explained');

  await act(async () => root.unmount());
  container.remove();
});

test('QuickOnboardingOverlay renders tutorial card, supports top-docked mode, collapse, contextual tips, and never renders in online matches', async () => {
  ensureDom();
  startGuidedTutorial();
  const s = useGameStore.getState();

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(QuickOnboardingOverlay, {
        visible: true,
        isTopDocked: true,
        isInOnlineMatch: false,
        playerNation: s.nations['792'],
        playerNationId: '792',
        territories: s.territories,
        selectedTerritory: null,
        selectedNavalFleet: null,
        activeTab: 'NONE',
        speed: 0,
        wars: [],
        movements: [],
      })
    );
  });

  const card = container.querySelector('[data-testid="guided-tutorial-card"]');
  assert.ok(card, 'Guided tutorial card must render');
  assert.ok(card.className.includes('is-top-docked'), 'Top-docked class applied when bottom is occupied');
  assert.ok(card.textContent?.includes('Adım 1/5'));

  // Online match suppresses overlay
  await act(async () => {
    root.render(
      React.createElement(QuickOnboardingOverlay, {
        visible: true,
        isTopDocked: false,
        isInOnlineMatch: true,
        playerNation: s.nations['792'],
        playerNationId: '792',
        territories: s.territories,
        selectedTerritory: null,
        selectedNavalFleet: null,
        activeTab: 'NONE',
        speed: 0,
        wars: [],
        movements: [],
      })
    );
  });
  assert.equal(container.querySelector('[data-testid="guided-tutorial-card"]'), null);

  // Skip tutorial & trigger first war contextual tip once
  await act(async () => {
    skipGuidedTutorial();
    dismissCompletionBanner();
  });
  await act(async () => {
    root.render(
      React.createElement(QuickOnboardingOverlay, {
        visible: true,
        isTopDocked: false,
        isInOnlineMatch: false,
        playerNation: s.nations['792'],
        playerNationId: '792',
        territories: s.territories,
        selectedTerritory: null,
        selectedNavalFleet: null,
        activeTab: 'NONE',
        speed: 1,
        wars: [{ id: 'w1', attackers: ['792'], defenders: ['040'] } as unknown as typeof s.wars[number]],
        movements: [],
      })
    );
  });
  const warTip = container.querySelector('[data-testid="contextual-tip-FIRST_WAR"]');
  assert.ok(warTip, 'First-war contextual micro-tip must appear once');

  await act(async () => dismissContextualTip('FIRST_WAR'));
  await act(async () => {
    root.render(
      React.createElement(QuickOnboardingOverlay, {
        visible: true,
        isTopDocked: false,
        isInOnlineMatch: false,
        playerNation: s.nations['792'],
        playerNationId: '792',
        territories: s.territories,
        selectedTerritory: null,
        selectedNavalFleet: null,
        activeTab: 'NONE',
        speed: 1,
        wars: [{ id: 'w1', attackers: ['792'], defenders: ['040'] } as unknown as typeof s.wars[number]],
        movements: [],
      })
    );
  });
  assert.equal(container.querySelector('[data-testid="contextual-tip-FIRST_WAR"]'), null);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});
