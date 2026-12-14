import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import {
  computeMapUnitScale,
  getMapLabelThresholds,
  shouldRenderConstructionBadgeOnMap,
} from '../../map/labels/mapLabelPolicy';
import { computeProductionBadgeLayout } from '../../map/productionBadgeRenderer';
import {
  findMarchingArmyAtScreenPoint,
  findProvinceArmyPlateAtScreenPoint,
} from '../../map/armyHitTest';
import type { GeoProjection } from 'd3-geo';
import {
  ArmyMovement,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
} from '../../types/game';

function ensureDom() {
  const g = globalThis as Record<string, unknown>;
  if (g.__flodaParchmentDomReady) return;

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

  if (typeof globalThis.document === 'undefined') {
    const win = new Window({
      url: 'http://localhost:3000/',
      width: 430,
      height: 932,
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
    g.localStorage = win.localStorage;
  }

  g.__flodaParchmentDomReady = true;
}

test('Construction map badges follow army computeMapUnitScale, are compact, and hide outside construction mode', () => {
  const zFar = computeProductionBadgeLayout({
    sx: 300,
    sy: 200,
    count: 1,
    zoomK: 4.5,
  });
  const zMid = computeProductionBadgeLayout({
    sx: 300,
    sy: 200,
    count: 1,
    zoomK: 11.5,
  });
  const zDeep = computeProductionBadgeLayout({
    sx: 300,
    sy: 200,
    count: 1,
    zoomK: 24.0,
  });

  assert.ok(zMid.size < 20, `Expected mid-zoom badge size < 20, got ${zMid.size}`);
  assert.ok(
    zFar.size < zMid.size,
    `Expected zoomed-out badge (${zFar.size}) < mid-zoom badge (${zMid.size})`
  );
  assert.ok(
    computeMapUnitScale(24.0) < computeMapUnitScale(11.5),
    'Army deep-zoom scale should gently shrink past knee'
  );
  assert.ok(
    zDeep.size < zMid.size,
    `Expected deep-zoom badge (${zDeep.size}) < mid-zoom badge (${zMid.size})`
  );
  assert.equal(shouldRenderConstructionBadgeOnMap(8.0, false), false);
  assert.equal(shouldRenderConstructionBadgeOnMap(8.0, true), true);
  assert.equal(shouldRenderConstructionBadgeOnMap(1.5, true), true);
});

test('Stacked province armies and marching armies stack downward (alt alta) in hit-testing', () => {
  const projection = ((coords: [number, number]): [number, number] =>
    coords) as unknown as GeoProjection;
  const transform = { k: 10.0, x: 0, y: 0 };
  const unitScale = computeMapUnitScale(transform.k);
  const stackStepY = 20.5;
  const labelThresholds = getMapLabelThresholds('BALANCED', false);
  const armyThresholds = {
    playerArmyMinZoom: 4.25,
    enemyBorderArmyMinZoom: 4.25,
    foreignArmyMinZoom: 4.65,
  };

  const playerNation: Nation = {
    id: 'OTT',
    name: 'Osmanlı',
    flagCode: 'OTT',
    color: '#b91c1c',
    treasury: 5000,
    stability: 80,
    manpower: 20000,
    researchPoints: 100,
    unlockedTechs: [],
    enactedReforms: [],
    isPlayer: true,
    capitalTerritoryId: 't1',
    taxRate: 0.2,
    warExhaustion: 0,
    inflation: 0,
    governmentType: 'MONARCHY',
  } as unknown as Nation;

  const t1: Territory = {
    id: 't1',
    name: 'Edirne',
    ownerId: 'OTT',
    population: 100000,
    economyScore: 100,
    garrison: 12000,
    centroid: [50, 50],
    neighbors: ['t2'],
    isCoastal: false,
    isCapital: true,
    ownArmies: [
      { id: 'army-top', troops: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } },
      { id: 'army-below', troops: 6000, units: { infantry: 6000, armor: 0, airDrone: 0 } },
    ],
  } as unknown as Territory;

  const t2: Territory = {
    ...t1,
    id: 't2',
    name: 'Filibe',
    garrison: 0,
    isCapital: false,
    centroid: [80, 50],
    neighbors: ['t1'],
    ownArmies: [],
  };

  const sx = 50 * transform.k;
  const sy = 50 * transform.k;
  const baseBadgeY = sy + Math.max(8, (18 * 0.5 + 1.5) * unitScale);
  const belowStackY = baseBadgeY + stackStepY * unitScale;

  const hitFirst = findProvinceArmyPlateAtScreenPoint({
    clickX: sx,
    clickY: baseBadgeY,
    territories: { t1, t2 },
    nations: { OTT: playerNation },
    relations: {},
    warEnemySet: new Set(),
    playerNationId: 'OTT',
    selectedTerritoryId: null,
    mapMode: 'POLITICAL',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(['t1', 't2']),
    projection,
    transform,
    labelThresholds,
    armyThresholds,
  });
  assert.equal(hitFirst?.stackId, 'army-top');
  assert.equal(hitFirst?.stackIndex, 0);

  const hitSecond = findProvinceArmyPlateAtScreenPoint({
    clickX: sx,
    clickY: belowStackY,
    territories: { t1, t2 },
    nations: { OTT: playerNation },
    relations: {},
    warEnemySet: new Set(),
    playerNationId: 'OTT',
    selectedTerritoryId: null,
    mapMode: 'POLITICAL',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(['t1', 't2']),
    projection,
    transform,
    labelThresholds,
    armyThresholds,
  });
  assert.equal(hitSecond?.stackId, 'army-below');
  assert.equal(hitSecond?.stackIndex, 1);

  const mv1: ArmyMovement = {
    id: 'mv-1',
    ownerId: 'OTT',
    fromTerritoryId: 't1',
    toTerritoryId: 't2',
    troops: 4000,
    units: { infantry: 4000, armor: 0, airDrone: 0 },
    isAttack: false,
    progress: 50,
  };
  const mv2: ArmyMovement = {
    id: 'mv-2',
    ownerId: 'OTT',
    fromTerritoryId: 't1',
    toTerritoryId: 't2',
    troops: 5000,
    units: { infantry: 5000, armor: 0, airDrone: 0 },
    isAttack: false,
    progress: 50,
  };

  const midScreenX = 65 * transform.k;
  const midScreenY = 50 * transform.k;
  const hitMarch2 = findMarchingArmyAtScreenPoint({
    clickX: midScreenX,
    clickY: midScreenY + 19 * unitScale,
    movements: [mv1, mv2],
    territories: { t1, t2 },
    nations: { OTT: playerNation },
    relations: {},
    playerNationId: 'OTT',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(['t1', 't2']),
    projection,
    transform,
    minArmyZoom: 4.25,
  });
  assert.equal(hitMarch2?.id, 'mv-2', 'Second marching army stacks downward below first');
});

test('ImperialParchmentHub consolidates advisors, legacy, advantages, supply threat, diplomacy, and treasury investments + triggers from TopHudBar', async () => {
  ensureDom();

  const { buildImperialParchmentAlerts, ImperialParchmentHub } = await import(
    './ImperialParchmentHub'
  );
  const { TopHudBar } = await import('./TopHudBar');

  const playerNation: Nation = {
    id: 'OTT',
    name: 'Osmanlı',
    flagCode: 'OTT',
    color: '#b91c1c',
    treasury: 18500,
    stability: 85,
    manpower: 40000,
    researchPoints: 500,
    legacyPoints: 180,
    techAdvantagePoints: 2,
    unlockedTechs: ['tech_iron_arms'],
    enactedReforms: [],
    advisors: {},
    isPlayer: true,
    capitalTerritoryId: 't1',
    taxRate: 0.2,
    warExhaustion: 0,
    inflation: 0,
    governmentType: 'MONARCHY',
  } as unknown as Nation;

  const enemyNation: Nation = {
    id: 'HUN',
    name: 'Macaristan',
    flagCode: 'HUN',
    color: '#2563eb',
    treasury: 3000,
    stability: 70,
    manpower: 15000,
    researchPoints: 50,
    unlockedTechs: [],
    enactedReforms: [],
    isPlayer: false,
    capitalTerritoryId: 't2',
    taxRate: 0.2,
    warExhaustion: 0,
    inflation: 0,
    governmentType: 'MONARCHY',
  } as unknown as Nation;

  const t1: Territory = {
    id: 't1',
    name: 'Edirne',
    ownerId: 'OTT',
    population: 120000,
    economyScore: 120,
    garrison: 8000,
    centroid: [26.5, 41.6],
    neighbors: ['t2'],
    isCoastal: false,
    isCapital: true,
  } as unknown as Territory;

  const { calculateNationEconomy } = await import('../../engine/simulationEngine');
  const playerEconomy = calculateNationEconomy(
    playerNation,
    { t1 },
    { OTT: playerNation, HUN: enemyNation },
    {},
    []
  );

  const offer: IncomingDiplomaticOffer = {
    id: 'offer-1',
    fromNationId: 'HUN',
    kind: 'TRADE',
    message: 'Ticaret anlaşması teklif ediyor.',
    createdTick: 45,
    expiresTick: 120,
  };

  const parchmentInput = {
    playerNation,
    playerNationId: 'OTT',
    playerEconomy,
    nations: { OTT: playerNation, HUN: enemyNation },
    territories: { t1 },
    relations: {},
    wars: [],
    navalFleets: [],
    gameMode: 'EMPIRES_1440',
    tick: 50,
    supplyLineThreat: {
      territoryId: 't1',
      territoryName: 'Edirne',
      severedProvincesCount: 3,
      severedTroops: 9000,
      isTrueSupplyCut: true,
      warningText: 'Edirne ikmal hattı saldırı altında!',
    },
    activeNavalBlockadeAlert: null,
    activeSupplyOverflowAlert: null,
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [offer],
    warJustifications: [],
    postPeaceAssimilationPrompt: null,
    newsEvents: [
      { id: 'incident-new', tick: 49, dateStr: '', title: '', description: '', type: 'COALITION', diplomaticIncident: { kind: 'RELATION_DAMAGE', actorId: 'HUN', targetId: 'OTT', relationDelta: -1 } },
      { id: 'incident-old', tick: 45, dateStr: '', title: '', description: '', type: 'COALITION', diplomaticIncident: { kind: 'RELATION_DAMAGE', actorId: 'HUN', targetId: 'OTT' } },
      { id: 'other-target', tick: 49, dateStr: '', title: '', description: '', type: 'COALITION', diplomaticIncident: { kind: 'INSULT', actorId: 'OTT', targetId: 'HUN' } },
    ],
  } satisfies Parameters<typeof buildImperialParchmentAlerts>[0];
  const summary = buildImperialParchmentAlerts(parchmentInput);
  const dismissed = buildImperialParchmentAlerts({ ...parchmentInput, dismissedIncidents: { 'RELATION_DAMAGE:HUN': 50 } });
  assert.equal(dismissed.items.filter(i => i.kind === 'DIPLOMATIC_INCIDENT').length, 0);

  const kinds = new Set(summary.items.map((i) => i.kind));
  assert.ok(kinds.has('SUPPLY_LINE_THREAT'), 'Includes supply line threat');
  assert.ok(kinds.has('DIPLOMATIC_OFFER'), 'Includes diplomatic offer');
  assert.equal(summary.items.filter(i => i.kind === 'DIPLOMATIC_INCIDENT').length, 1, 'repeated incidents coalesce and unrelated targets are ignored');
  assert.match(summary.items.find(i => i.kind === 'DIPLOMATIC_INCIDENT')?.subtitle ?? '', /Son olay: -1 ilişki/);
  const oldSaveSummary = buildImperialParchmentAlerts({ ...parchmentInput, newsEvents: parchmentInput.newsEvents.slice(1) });
  assert.doesNotMatch(oldSaveSummary.items.find(i => i.kind === 'DIPLOMATIC_INCIDENT')?.subtitle ?? '', /Son olay:/);
  assert.ok(kinds.has('MISSING_ADVISORS'), 'Includes missing advisors');
  assert.ok(kinds.has('LEGACY_READY'), 'Includes ready civilization legacy');
  assert.ok(kinds.has('TECH_ADVANTAGE_READY'), 'Includes tech advantage points');
  assert.ok(kinds.has('IDLE_RESEARCH'), 'Includes idle research reminder');
  assert.ok(kinds.has('PERMANENT_INVESTMENT'), 'Includes permanent national investment reminder');
  assert.ok(kinds.has('TREASURY_DEVELOPMENT'), 'Includes rich-treasury development reminder');
  assert.equal(summary.hasUrgent, true);

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let toggled = 0;
  let openedAdvisors = 0;
  let acceptedOfferId = '';
  let warTarget = '';
  let inspectedIncidentNation = '';
  let dismissedKey = '';

  await act(async () => {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(TopHudBar, {
          playerNation,
          playerEconomy,
          activeTab: 'NONE',
          tick: 50,
          speed: 1,
          gameMode: 'EMPIRES_1440',
          newsCount: 0,
          isMusicPlaying: false,
          onSetActiveTab: () => {},
          onSetSpeed: () => {},
          onTogglePause: () => {},
          onOpenSystemModal: () => {},
          onOpenNewsDrawer: () => {},
          parchmentAlertCount: summary.totalCount,
          parchmentHasUrgent: summary.hasUrgent,
          isParchmentOpen: true,
          onToggleParchment: () => {
            toggled++;
          },
        }),
        React.createElement(ImperialParchmentHub, {
          open: true,
          summary,
          territoryCount: playerEconomy.territoryCount,
          nations: { OTT: playerNation, HUN: enemyNation },
          onClose: () => {},
          onFocusTerritory: () => {},
          onOpenConstructionForProvince: () => {},
          onDismissNavalBlockade: () => {},
          onDismissSupplyOverflow: () => {},
          onDismissEnemyWarJustification: () => {},
          onInspectNation: (id) => { inspectedIncidentNation = id; },
          onOpenWarForIncident: (id) => { warTarget = id; },
          onDismissIncident: (key) => { dismissedKey = key; },
          onRespondOffer: (accept, id) => {
            if (accept) acceptedOfferId = id;
          },
          onOpenCasusBelliChoice: () => {},
          onCancelWarJustification: () => {},
          onOpenAssimilationScreen: () => {},
          onBatchAssimilateNow: () => {},
          onOpenCouncilAdvisors: () => {
            openedAdvisors++;
          },
          onOpenLegacyModal: () => {},
          onOpenAdvantages: () => {},
          onOpenTechTree: () => {},
          onOpenFormables: () => {},
          onOpenPlayerInvestments: () => {},
          onOpenManpowerModal: () => {},
          onSetActiveTab: () => {},
        })
      )
    );
  });

  const parchmentBtn = container.querySelector(
    '[data-testid="hud-parchment-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(parchmentBtn, 'TopHudBar renders Parchment scroll button next to star rank');
  assert.ok(
    parchmentBtn.textContent?.includes(String(summary.totalCount)),
    'Parchment button displays live count'
  );

  await act(async () => {
    parchmentBtn.click();
  });
  assert.equal(toggled, 1);

  const incidentWar = container.querySelector('[data-testid="parchment-incident-war-HUN"]') as HTMLButtonElement;
  const incidentDiplomacy = container.querySelector('[data-testid="parchment-incident-diplomacy-HUN"]') as HTMLButtonElement;
  const incidentDismiss = container.querySelector('[data-testid="parchment-incident-dismiss-HUN"]') as HTMLButtonElement;
  assert.ok(incidentWar && incidentDiplomacy && incidentDismiss);
  await act(async () => { incidentDiplomacy.click(); incidentWar.click(); incidentDismiss.click(); });
  assert.equal(inspectedIncidentNation, 'HUN');
  assert.equal(warTarget, 'HUN');
  assert.equal(dismissedKey, 'RELATION_DAMAGE:HUN');

  const advisorsBtn = container.querySelector(
    '[data-testid="parchment-open-advisors-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(advisorsBtn, 'Parchment hub displays advisor action button');
  await act(async () => {
    advisorsBtn.click();
  });
  assert.equal(openedAdvisors, 1);

  const acceptBtn = container.querySelector(
    '[data-testid="parchment-offer-accept-offer-1"]'
  ) as HTMLButtonElement | null;
  assert.ok(acceptBtn, 'Parchment hub displays inline diplomatic offer Accept button');
  await act(async () => {
    acceptBtn.click();
  });
  assert.equal(acceptedOfferId, 'offer-1');

  // Verify TopHudBar no longer shows tech advantage badge (Diplomacy/Parchment handles it)
  assert.equal(
    container.querySelector('[data-testid="hud-research-advantage-badge"]'),
    null,
    'Tech advantage notification should not appear on TopHudBar Technology cell'
  );
  // Verify relation-lowering copy is clear
  assert.match(
    container.textContent || '',
    /sizinle ilişkilerini düşürmeye başladı/,
    'Relation damage notification should clearly say sizinle ilişkilerini düşürmeye başladı'
  );

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('AoH3TopLeftFlagNotifications dismisses war justification flag when clicked and closed', async () => {
  ensureDom();
  const { buildImperialParchmentAlerts } = await import('./ImperialParchmentHub');
  const { AoH3TopLeftFlagNotifications } = await import('./AoH3TopLeftFlagNotifications');
  const { mkFaz3Nation, mkFaz3Territory } = await import('../../testHelpers/mockWorldFactories');
  const { calculateNationEconomy } = await import('../../engine/simulationEngine');

  const ott = mkFaz3Nation('OTT', {
    name: 'Osmanlı',
    tag: 'OTT',
    color: '#991b1b',
    flagCode: 'TR',
    capitalTerritoryId: 't1',
  });
  const hun = mkFaz3Nation('HUN', {
    name: 'Macaristan',
    tag: 'HUN',
    color: '#166534',
    flagCode: 'HU',
    capitalTerritoryId: 't2',
  });
  const t1 = mkFaz3Territory('t1', {
    name: 'Edirne',
    ownerId: 'OTT',
    coreOwnerId: 'OTT',
    isCapital: true,
    neighbors: ['t2'],
    centroid: [26.5, 41.6],
  });

  const playerEconomy = calculateNationEconomy(
    ott,
    { t1 },
    { OTT: ott, HUN: hun },
    {},
    []
  );

  const summary = buildImperialParchmentAlerts({
    playerNation: ott,
    playerNationId: 'OTT',
    playerEconomy,
    nations: { OTT: ott, HUN: hun },
    territories: { t1 },
    relations: {},
    wars: [],
    navalFleets: [],
    gameMode: 'EMPIRES_1440',
    tick: 50,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: null,
    activeSupplyOverflowAlert: null,
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [
      {
        id: 'just-1',
        attackerId: 'OTT',
        targetNationId: 'HUN',
        startedTick: 10,
        durationDays: 30,
        readyTick: 40,
        status: 'READY',
        calledAllyIds: [],
      },
    ],
    postPeaceAssimilationPrompt: null,
    newsEvents: [],
  });

  window.sessionStorage?.clear();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(AoH3TopLeftFlagNotifications, {
        open: true,
        summary,
        playerNation: ott,
        playerNationId: 'OTT',
        nations: { OTT: ott, HUN: hun },
        territories: { t1 },
        relations: {},
        gameMode: 'EMPIRES_1440',
        tick: 50,
        onRespondOffer: () => {},
        onDismissIncident: () => {},
        onDismissEnemyWarJustification: () => {},
        onInspectNation: () => {},
        onOpenCasusBelliChoice: () => {},
      })
    );
  });

  const flagBtn = container.querySelector(
    '[data-testid="aoh3-flag-notif-player-just:just-1"]'
  ) as HTMLButtonElement | null;
  assert.ok(flagBtn, 'Ready Casus Belli flag notification initially appears');

  await act(async () => {
    flagBtn.click();
  });
  const closeBtn = container.querySelector(
    '[data-testid="aoh3-diplomatic-modal-close-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(closeBtn, 'Modal opens with close button');

  await act(async () => {
    closeBtn.click();
  });

  assert.equal(
    container.querySelector('[data-testid="aoh3-flag-notif-player-just:just-1"]'),
    null,
    'Closing war justification modal must remove it from top-left country notifications'
  );

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test('Step 3: resolveEffectiveMapZoomVisibility applies custom thresholds across borders, city names, country names, armies, and navy with Auto fallback', async () => {
  const { resolveEffectiveMapZoomVisibility } = await import('../../map/labels/mapLabelPolicy');

  const autoResolved = resolveEffectiveMapZoomVisibility('BALANCED', false, 'POLITICAL');
  assert.equal(autoResolved.internalBorderMinZoom, autoResolved.armyThresholds.playerArmyMinZoom);
  assert.equal(autoResolved.navyMinZoom, autoResolved.armyThresholds.playerArmyMinZoom);

  const customResolved = resolveEffectiveMapZoomVisibility('BALANCED', false, 'POLITICAL', {
    provinceBordersMinZoom: 2.25,
    cityNamesMinZoom: 3.5,
    countryNamesMaxZoom: 6.0,
    armiesMinZoom: 2.0,
    navyMinZoom: 2.75,
  });
  assert.equal(customResolved.internalBorderMinZoom, 2.25);
  assert.equal(customResolved.labelThresholds.capitalNameMinZoom, 3.5);
  assert.equal(customResolved.labelThresholds.provinceNameMinZoom, 4.1);
  assert.equal(customResolved.labelThresholds.districtNameMinZoom, 4.9);
  assert.equal(customResolved.labelThresholds.nationNameMaxZoom, 6.0);
  assert.equal(customResolved.armyThresholds.playerArmyMinZoom, 2.0);
  assert.equal(customResolved.navyMinZoom, 2.75);
});

test('Step 3: player building completion emits silent Parchment notification (zero BUILD SFX) and supports focus + dismiss', async () => {
  ensureDom();
  const { DEFAULT_GAME_SETTINGS } = await import('../../engine/gameSettings');
  const { createTickContext } = await import('../../engine/tick/tickContext');
  const { runDailyProvinceQueuesPhase } = await import('../../engine/tick/dailyProvinceQueuesPhase');
  const { calculateNationEconomy } = await import('../../engine/simulationEngine');
  const { buildImperialParchmentAlerts, ImperialParchmentHub } = await import('./ImperialParchmentHub');
  const { mkFaz3Nation, mkFaz3Territory } = await import('../../testHelpers/mockWorldFactories');

  const ott = mkFaz3Nation('OTT', { name: 'Osmanlı', capitalTerritoryId: 't1' });
  const t1 = mkFaz3Territory('t1', {
    name: 'Edirne',
    ownerId: 'OTT',
    coreOwnerId: 'OTT',
    isCapital: true,
    centroid: [26.5, 41.6],
    constructionQueue: [
      { id: 'build-q1', building: 'factory', targetLevel: 1, progressDays: 4, totalDays: 5, goldCost: 500 },
    ],
  });

  const ctx = createTickContext({
    tick: 12,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'OTT',
    nations: { OTT: ott },
    territories: { t1 },
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });
  runDailyProvinceQueuesPhase(ctx);

  assert.equal(ctx.sounds.includes('BUILD'), false, 'Building completion must NOT emit a BUILD sound effect');
  assert.equal(ctx.nextTerritories.t1.buildings.factory, 1);
  assert.equal(ctx.nextNewsEvents.length, 1);
  assert.equal(ctx.nextNewsEvents[0]?.buildingCompletion?.territoryId, 't1');
  assert.equal(ctx.nextNewsEvents[0]?.buildingCompletion?.level, 1);

  const playerEconomy = calculateNationEconomy(ctx.nextNations.OTT, ctx.nextTerritories, ctx.nextNations, {}, []);
  const summary = buildImperialParchmentAlerts({
    playerNation: ctx.nextNations.OTT,
    playerNationId: 'OTT',
    playerEconomy,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: {},
    wars: [],
    navalFleets: [],
    gameMode: 'EMPIRES_1440',
    tick: 13,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: null,
    activeSupplyOverflowAlert: null,
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [],
    postPeaceAssimilationPrompt: null,
    newsEvents: ctx.nextNewsEvents,
    dismissedIncidents: {},
  });

  const bItem = summary.items.find((i) => i.kind === 'BUILDING_COMPLETED');
  assert.ok(bItem, 'BUILDING_COMPLETED card must appear inside Devlet Parşömeni');
  assert.match(bItem.title, /Edirne/);

  const dismissedKey = bItem.id.slice('building:'.length);
  const afterDismiss = buildImperialParchmentAlerts({
    playerNation: ctx.nextNations.OTT,
    playerNationId: 'OTT',
    playerEconomy,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: {},
    wars: [],
    navalFleets: [],
    gameMode: 'EMPIRES_1440',
    tick: 14,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: null,
    activeSupplyOverflowAlert: null,
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [],
    postPeaceAssimilationPrompt: null,
    newsEvents: ctx.nextNewsEvents,
    dismissedIncidents: { [dismissedKey]: 13 },
  });
  assert.equal(afterDismiss.items.filter((i) => i.kind === 'BUILDING_COMPLETED').length, 0);

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  let focusedId = '';
  let dismissedArg = '';
  await act(async () => {
    root.render(
      React.createElement(ImperialParchmentHub, {
        open: true,
        summary,
        territoryCount: 1,
        nations: ctx.nextNations,
        onClose: () => {},
        onFocusTerritory: (id) => { focusedId = id; },
        onOpenConstructionForProvince: () => {},
        onDismissNavalBlockade: () => {},
        onDismissSupplyOverflow: () => {},
        onDismissEnemyWarJustification: () => {},
        onInspectNation: () => {},
        onOpenWarForIncident: () => {},
        onDismissIncident: (k) => { dismissedArg = k; },
        onRespondOffer: () => {},
        onOpenCasusBelliChoice: () => {},
        onCancelWarJustification: () => {},
        onOpenAssimilationScreen: () => {},
        onBatchAssimilateNow: () => {},
        onOpenCouncilAdvisors: () => {},
        onOpenLegacyModal: () => {},
        onOpenAdvantages: () => {},
        onOpenTechTree: () => {},
        onOpenFormables: () => {},
        onOpenPlayerInvestments: () => {},
        onOpenManpowerModal: () => {},
        onSetActiveTab: () => {},
      })
    );
  });
  const focusBtn = container.querySelector('[data-testid="parchment-building-focus-t1"]') as HTMLButtonElement | null;
  const dismissBtn = container.querySelector('[data-testid="parchment-building-dismiss-t1"]') as HTMLButtonElement | null;
  assert.ok(focusBtn && dismissBtn);
  await act(async () => { focusBtn.click(); });
  assert.equal(focusedId, 't1');
  assert.equal(dismissedArg, dismissedKey);
  await act(async () => { root.unmount(); });
  container.remove();
});

test('Step 3: hasViewportSnowPixels returns false over Sahara desert and true over snowy winter northern steppe', async () => {
  const { geoEquirectangular } = await import('d3-geo');
  const { hasViewportSnowPixels } = await import('../../map/snowEffectRenderer');
  const projection = geoEquirectangular().scale(150).translate([400, 200]);

  const saharaPt = projection([15, 10])!;
  const saharaHasSnow = hasViewportSnowPixels({
    width: 800,
    height: 400,
    transform: { k: 6.0, x: 400 - saharaPt[0] * 6.0, y: 200 - saharaPt[1] * 6.0 },
    projection,
    tick: 10,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(saharaHasSnow, false, 'Sahara winter viewport must not trigger falling snow RAF loop');

  const northPt = projection([38, 56])!;
  const northHasSnow = hasViewportSnowPixels({
    width: 800,
    height: 400,
    transform: { k: 3.5, x: 400 - northPt[0] * 3.5, y: 200 - northPt[1] * 3.5 },
    projection,
    tick: 10,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(northHasSnow, true, 'Northern steppe winter viewport should report visible snow pixels');
});

test('Bell notification count matches visible ImperialParchmentHub items when unread WORLD_NEWS is unified', async () => {
  ensureDom();
  const { buildImperialParchmentAlerts, ImperialParchmentHub } = await import('./ImperialParchmentHub');
  const { TopHudBar } = await import('./TopHudBar');
  const { mkFaz3Nation, mkFaz3Territory } = await import('../../testHelpers/mockWorldFactories');
  const { calculateNationEconomy } = await import('../../engine/simulationEngine');

  const ott = mkFaz3Nation('OTT', { name: 'Türkiye', capitalTerritoryId: 't1' });
  const t1 = mkFaz3Territory('t1', { name: 'Ankara', ownerId: 'OTT', isCapital: true });
  const playerEconomy = calculateNationEconomy(ott, { t1 }, { OTT: ott }, {}, []);

  const newsEvents = [
    {
      id: 'init_1',
      tick: 0,
      dateStr: '1 Ocak 1934',
      title: 'Türkiye Yönetimi Başladı',
      description: 'Sefer başladı.',
      type: 'ECONOMY' as const,
    },
    {
      id: 'news_2',
      tick: 1,
      dateStr: '2 Ocak 1934',
      title: 'Türkiye Diplomatik Bildirisi',
      description: 'Yeni dönem başladı.',
      type: 'PEACE' as const,
    },
  ];

  const summary = buildImperialParchmentAlerts({
    playerNation: ott,
    playerNationId: 'OTT',
    playerEconomy,
    nations: { OTT: ott },
    territories: { t1 },
    relations: {},
    wars: [],
    navalFleets: [],
    gameMode: 'WW2_1934',
    tick: 1,
    supplyLineThreat: null,
    activeNavalBlockadeAlert: null,
    activeSupplyOverflowAlert: null,
    activeEnemyWarJustificationAlert: null,
    incomingOffers: [],
    warJustifications: [],
    postPeaceAssimilationPrompt: null,
    newsEvents,
    lastSeenNewsId: null,
    dismissedIncidents: {},
  });

  const nonOpportunityCount = summary.items.filter((i) => i.category !== 'OPPORTUNITIES').length;
  assert.equal(summary.notificationCount, nonOpportunityCount);
  assert.equal(
    summary.items.filter((i) => i.kind === 'WORLD_NEWS').length,
    2,
    'Every unread news event included in badge count renders inside ImperialParchmentHub'
  );

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(TopHudBar, {
          playerNation: ott,
          playerEconomy,
          activeTab: 'NONE',
          tick: 1,
          speed: 1,
          gameMode: 'WW2_1934',
          newsCount: 0,
          isMusicPlaying: false,
          onSetActiveTab: () => {},
          onSetSpeed: () => {},
          onTogglePause: () => {},
          onOpenSystemModal: () => {},
          onOpenNewsDrawer: () => {},
          parchmentAlertCount: summary.notificationCount,
          isParchmentOpen: true,
        }),
        React.createElement(ImperialParchmentHub, {
          open: true,
          summary,
          territoryCount: 1,
          nations: { OTT: ott },
          onClose: () => {},
          onFocusTerritory: () => {},
          onOpenConstructionForProvince: () => {},
          onDismissNavalBlockade: () => {},
          onDismissSupplyOverflow: () => {},
          onDismissEnemyWarJustification: () => {},
          onInspectNation: () => {},
          onOpenWarForIncident: () => {},
          onDismissIncident: () => {},
          onRespondOffer: () => {},
          onOpenCasusBelliChoice: () => {},
          onCancelWarJustification: () => {},
          onOpenAssimilationScreen: () => {},
          onBatchAssimilateNow: () => {},
          onOpenCouncilAdvisors: () => {},
          onOpenLegacyModal: () => {},
          onOpenAdvantages: () => {},
          onOpenTechTree: () => {},
          onOpenFormables: () => {},
          onOpenPlayerInvestments: () => {},
          onOpenManpowerModal: () => {},
          onSetActiveTab: () => {},
        })
      )
    );
  });

  const badge = container.querySelector('[data-testid="hud-notification-badge"]');
  assert.equal(badge?.textContent?.trim(), String(summary.notificationCount));
  assert.equal(
    container.querySelectorAll('[data-testid="parchment-item-WORLD_NEWS"]').length,
    2
  );

  await act(async () => {
    root.unmount();
  });
  container.remove();
});


