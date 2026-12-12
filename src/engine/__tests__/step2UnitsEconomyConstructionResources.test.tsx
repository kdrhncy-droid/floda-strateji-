import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';

import type {
  BuildingType,
  Nation,
  ResourceType,
  Territory,
} from '../../types/game';
import type { CommandDrawersProps } from '../../components/drawers/drawerTypes';

function ensureDom() {
  const g = globalThis as Record<string, unknown>;
  if (!g.__flodaStep2HooksReady) {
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
    g.__flodaStep2HooksReady = true;
  }

  if (typeof globalThis.document === 'undefined') {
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
    g.HTMLSelectElement = win.HTMLSelectElement;
    g.SVGElement = win.SVGElement;
    g.Node = win.Node;
    g.Event = win.Event;
    g.MouseEvent = win.MouseEvent;
    g.KeyboardEvent = win.KeyboardEvent;
    g.CustomEvent = win.CustomEvent;
    g.localStorage = win.localStorage;
    g.IS_REACT_ACT_ENVIRONMENT = true;
    g.requestAnimationFrame = (cb: FrameRequestCallback) =>
      setTimeout(() => cb(Date.now()), 0) as unknown as number;
    g.cancelAnimationFrame = (id: number) => clearTimeout(id);
  }
}

function mount(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    container,
    queryByTestId: (id: string) =>
      container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

function makeFixture(unlockedTechs: string[] = []): {
  nation: Nation;
  territories: Record<string, Territory>;
} {
  const nation: Nation = {
    id: '792',
    name: 'Osmanlı',
    flagCode: 'TUR',
    color: '#dc2626',
    ideology: 'MONARCHY',
    isEliminated: false,
    capitalTerritoryId: '792_IST',
    treasury: 5000,
    manpower: 45000,
    stability: 78,
    inflation: 2.0,
    taxRate: 25,
    aggressiveExpansion: 0,
    warExhaustion: 0,
    researchPoints: 120,
    unlockedTechs,
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    budget: { military: 30, economy: 30, research: 25, welfare: 15 },
    modernizedArmyTier: 0,
  };

  const territories: Record<string, Territory> = {
    '792_IST': {
      id: '792_IST',
      name: 'Kostantiniyye',
      ownerId: '792',
      coreOwnerId: '792',
      isCapital: true,
      terrain: 'METROPOL',
      fiefLordId: null,
      castleWallHp: 100,
      population: 450,
      baseGdp: 95,
      resource: 'TICARET_BOGAZI',
      buildings: {
        factory: 1,
        barracks: 1,
        fortress: 1,
        university: 1,
        tradeHub: 1,
        supplyDepot: 1,
        shipyard: 1,
        mint: 1,
        granary: 1,
      },
      garrison: 12000,
      units: { infantry: 8000, armor: 3000, airDrone: 1000 },
      unrest: 2,
      isOccupied: false,
      centroid: [28.97, 41.01],
      neighbors: ['792_BRT'],
      isCoastal: true,
    },
    '792_BRT': {
      id: '792_BRT',
      name: 'Bartın',
      ownerId: '792',
      coreOwnerId: '792',
      isCapital: false,
      terrain: 'ORMAN',
      fiefLordId: null,
      castleWallHp: 60,
      population: 140,
      baseGdp: 32,
      resource: 'KOMUR',
      buildings: {
        factory: 0,
        barracks: 0,
        fortress: 0,
        university: 0,
        tradeHub: 0,
        supplyDepot: 0,
        shipyard: 0,
        mint: 0,
        granary: 0,
      },
      garrison: 3000,
      units: { infantry: 3000, armor: 0, airDrone: 0 },
      unrest: 12,
      isOccupied: false,
      centroid: [32.34, 41.63],
      neighbors: ['792_IST'],
      isCoastal: true,
    },
  };

  return { nation, territories };
}

test('Step 2A: All 11 land units have distinct artwork and Cavalry NEVER shows tanks in horse eras', async () => {
  ensureDom();
  const { ALL_LAND_UNIT_TYPES } = await import('../../data/landUnitCatalog');
  const { getRecruitUnitArtwork, isMechanizedArmorEra } = await import(
    '../../components/drawers/buildingArtwork'
  );

  const historicalSrcs = ALL_LAND_UNIT_TYPES.map(
    (u) => getRecruitUnitArtwork(u, 'EMPIRES_1440', 0).src
  );
  assert.equal(
    new Set(historicalSrcs).size,
    ALL_LAND_UNIT_TYPES.length,
    'Every one of the 9 land unit classes must have its own distinct oil painting'
  );

  for (const mode of ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683'] as const) {
    for (let tier = 0; tier <= 5; tier++) {
      assert.equal(isMechanizedArmorEra(mode, tier), false);
      for (const cav of ['armor', 'lightCavalry', 'heavyCavalry'] as const) {
        const src = getRecruitUnitArtwork(cav, mode, tier).src;
        assert.ok(
          !src.includes('tank') &&
            !src.includes('mbt') &&
            !src.includes('recon') &&
            !src.includes('breakthrough'),
          `${cav} at ${mode} tier ${tier} must not show tank/AFV art: got ${src}`
        );
      }
    }
  }

  for (let tier = 0; tier <= 4; tier++) {
    assert.equal(isMechanizedArmorEra('SICK_MAN_1876', tier), false);
    for (const cav of ['armor', 'lightCavalry', 'heavyCavalry'] as const) {
      const src = getRecruitUnitArtwork(cav, 'SICK_MAN_1876', tier).src;
      assert.ok(
        !src.includes('tank') &&
          !src.includes('mbt') &&
          !src.includes('recon') &&
          !src.includes('breakthrough'),
        `${cav} at SICK_MAN_1876 tier ${tier} must not show tank/AFV art: got ${src}`
      );
    }
  }
});

test('Step 2B: Military Recruit & Unit Tree strictly hide locked/unresearched units and tiers', async () => {
  ensureDom();
  const { ARMY_GENERATIONS_1440, getArmyGenerationInfo } = await import(
    '../../data/world2026Data'
  );
  const { calculateNationEconomy } = await import('../simulationEngine');
  const { RecruitMercenarySection } = await import(
    '../../components/drawers/military/RecruitMercenarySection'
  );
  const { UnitTreeSection } = await import(
    '../../components/drawers/military/UnitTreeSection'
  );

  const { nation, territories } = makeFixture([]);
  const econ = calculateNationEconomy(
    nation,
    territories,
    { '792': nation },
    {},
    [],
    [],
    'EMPIRES_1440'
  );

  const recruited: unknown[][] = [];
  const recruitView = mount(
    React.createElement(RecruitMercenarySection, {
      playerNation: nation,
      playerEconomy: econ,
      territories,
      wars: [],
      tick: 10,
      gameMode: 'EMPIRES_1440',
      ownedProvinces: Object.values(territories),
      activeRecruitCity: territories['792_IST'],
      setRecruitCityId: () => undefined,
      modernizedTier: 0,
      activeArmyGen: getArmyGenerationInfo('EMPIRES_1440', 0),
      onSelectTerritory: () => undefined,
      onRecruitUnit: (...args) => recruited.push(args),
      onModernizeNationalArmy: () => undefined,
    })
  );

  const compact = recruitView.queryByTestId('recruit-compact-infantry');
  assert.ok(compact, 'landscape row is rendered');
  const compactButton = compact.querySelector('button') as HTMLButtonElement;
  assert.ok(compactButton && !compactButton.disabled);
  act(() => compactButton.click());
  assert.equal(recruited.length, 0, 'selecting a regiment only opens its preview');
  const preview = recruitView.queryByTestId('recruit-decision-preview');
  assert.ok(preview, 'decision preview is rendered before recruitment');
  assert.ok(preview.textContent?.includes('Hazine'));
  assert.ok(preview.textContent?.includes('İnsan gücü'));
  const confirmButton = preview.querySelector(
    '[data-testid="recruit-decision-confirm"]'
  ) as HTMLButtonElement | null;
  assert.ok(confirmButton && !confirmButton.disabled);
  act(() => confirmButton?.click());
  assert.equal(recruited[0]?.[0], '792_IST');
  assert.equal(recruited[0]?.[1], 'infantry');
  assert.equal(recruited[0]?.[2], 1000);
  assert.ok(recruitView.queryByTestId('recruit-unit-card-infantry'));
  assert.ok(recruitView.queryByTestId('recruit-unit-card-pikeGuard'));
  assert.ok(recruitView.queryByTestId('recruit-unit-card-skirmisher'));
  assert.ok(recruitView.queryByTestId('recruit-unit-card-armor'));
  assert.ok(recruitView.queryByTestId('recruit-unit-card-airDrone'));

  assert.equal(recruitView.queryByTestId('recruit-unit-card-lightCavalry'), null);
  assert.equal(recruitView.queryByTestId('recruit-unit-card-fieldMedic'), null);
  assert.equal(recruitView.queryByTestId('recruit-unit-card-heavyCavalry'), null);
  assert.equal(recruitView.queryByTestId('recruit-unit-card-siegeEngine'), null);
  recruitView.unmount();

  const treeView = mount(
    React.createElement(UnitTreeSection, {
      playerNation: nation,
      playerEconomy: econ,
      gameMode: 'EMPIRES_1440',
      ownedProvinces: Object.values(territories),
      activeRecruitCity: territories['792_IST'],
      setRecruitCityId: () => undefined,
      generationList: ARMY_GENERATIONS_1440,
      unlockedMilTier: 1,
      modernizedTier: 0,
      onModernizeNationalArmy: () => undefined,
      onRecruitUnit: () => undefined,
      onOpenRecruitTab: () => undefined,
    })
  );
  assert.ok(treeView.queryByTestId('unit-tree-card-infantry-0'));
  assert.ok(treeView.queryByTestId('unit-tree-card-infantry-1'));
  assert.equal(treeView.queryByTestId('unit-tree-card-infantry-2'), null);
  assert.equal(treeView.queryByTestId('unit-tree-card-armor-5'), null);
  treeView.unmount();
});

test('Step 2C: All 29 buildings have 29 unique oil paintings, clear names, 6 clean categories, and EconomyDrawer contains ONLY economy tabs', async () => {
  ensureDom();
  const { BUILDINGS, getBuildingDisplayName } = await import(
    '../../data/world2026Data'
  );
  const { BUILDING_ARTWORK_MAP } = await import(
    '../../components/drawers/buildingArtwork'
  );
  const { calculateNationEconomy } = await import('../simulationEngine');
  const { EconomyDrawer } = await import(
    '../../components/drawers/EconomyDrawer'
  );
  const { ConstructionDrawer } = await import(
    '../../components/drawers/ConstructionDrawer'
  );

  const allBuildingIds = BUILDINGS.map((b) => b.id as BuildingType);
  assert.equal(allBuildingIds.length, 29);

  const buildingSrcs = allBuildingIds.map((id) => BUILDING_ARTWORK_MAP[id].src);
  assert.equal(
    new Set(buildingSrcs).size,
    29,
    'All 29 buildings must map to 29 unique oil paintings with zero duplicates'
  );

  const tradeDef = BUILDINGS.find((b) => b.id === 'tradeHub')!;
  for (const mode of ['EMPIRES_1440', 'SICK_MAN_1876', 'WW2_1934', 'WORLD_2026']) {
    assert.ok(!getBuildingDisplayName(tradeDef, mode).includes('Liman'));
  }

  const { nation, territories } = makeFixture([
    'adm_1',
    'sci_1',
    'sci_2',
    'sci_3',
    'mil_2',
  ]);
  const econ = calculateNationEconomy(
    nation,
    territories,
    { '792': nation },
    {},
    [],
    [],
    'EMPIRES_1440'
  );

  const baseProps: CommandDrawersProps = {
    activeTab: 'ECONOMY',
    onClose: () => undefined,
    playerNation: nation,
    playerEconomy: econ,
    selectedTerritory: territories['792_IST'],
    territories,
    nations: { '792': nation },
    relations: {},
    wars: [],
    movements: [],
    moveRatio: 1,
    onSetMoveRatio: () => undefined,
    onStartArmyOrderMode: () => undefined,
    onExecuteArmyMove: () => undefined,
    onRecruitUnit: () => undefined,
    onRecruitOrAssignGeneral: () => undefined,
    onUpgradeBuilding: () => undefined,
    onAssimilateTerritory: () => undefined,
    onFormEmpire: () => undefined,
    onUpdateTaxRate: () => undefined,
    onUpdateBudget: () => undefined,
    onCentralBankIntervention: () => undefined,
    onIssueWarBonds: () => undefined,
    onChangeIdeology: () => undefined,
    onUnlockTech: () => undefined,
    onEnactReform: () => undefined,
    onDiplomaticAction: () => undefined,
    onPeaceDeal: () => undefined,
    onSelectTerritory: () => undefined,
    onModernizeNationalArmy: () => undefined,
    onSiegeBombardment: () => undefined,
  };

  const ecoView = mount(React.createElement(EconomyDrawer, baseProps));
  assert.ok(ecoView.queryByTestId('eco-tab-budget'));
  assert.ok(ecoView.queryByTestId('eco-tab-resources'));
  assert.ok(ecoView.queryByTestId('eco-tab-cities'));
  assert.equal(ecoView.queryByTestId('eco-tab-batch'), null);
  assert.equal(ecoView.queryByTestId('batch-assimilate-btn'), null);

  const resTabBtn = ecoView.queryByTestId('eco-tab-resources')!;
  act(() => {
    resTabBtn.click();
  });
  assert.ok(ecoView.queryByTestId('eco-resource-row-KOMUR'));
  assert.ok(ecoView.queryByTestId('eco-resource-row-TICARET_BOGAZI'));
  ecoView.unmount();

  const consView = mount(
    React.createElement(ConstructionDrawer, {
      ...baseProps,
      activeTab: 'CONSTRUCTION',
    })
  );
  for (const cat of [
    'ALL',
    'ECONOMY',
    'MILITARY',
    'SCIENCE',
    'DIPLOMACY',
    'RESOURCES',
  ]) {
    assert.ok(consView.queryByTestId(`construction-filter-${cat}`));
  }
  consView.unmount();
});

test('Step 2D: 18 ResourceTypes with dedicated visuals & geographic assignment to newly added cities', async () => {
  ensureDom();
  const { RESOURCE_INFO } = await import('../../data/world2026Data');
  const { getResourceArtwork } = await import(
    '../../components/drawers/buildingArtwork'
  );
  const { SPECIALTY_PRODUCTION_OPTIONS } = await import(
    '../actions/provinceDevelopmentActions'
  );
  const { diversifyProvinceResource } = await import(
    '../world/provinceTopologyLinker'
  );

  const expectedResources: ResourceType[] = [
    'KERESTE',
    'SIGIR',
    'PAMUK',
    'TAHIL',
    'DEMIR_CELIK',
    'ALTIN',
    'PETROL',
    'DOGALGAZ',
    'TICARET_BOGAZI',
    'FINANS_MERKEZI',
    'YARI_ILETKEN',
    'NADIR_TOPRAK',
    'KOMUR',
    'BAKIR',
    'IPEK_BAHARAT',
    'ZEYTIN_MEYVE',
    'BALIK_DENIZ',
    'MERMER_TAS',
  ];

  assert.equal(Object.keys(RESOURCE_INFO).length, 18);
  assert.equal(SPECIALTY_PRODUCTION_OPTIONS.length, 18);

  const resourceSrcs: string[] = [];
  for (const r of expectedResources) {
    assert.ok(RESOURCE_INFO[r]?.name);
    const src = getResourceArtwork(r)?.src;
    assert.ok(src);
    resourceSrcs.push(src);
    assert.ok(SPECIALTY_PRODUCTION_OPTIONS.some((o) => o.resource === r));
  }
  assert.equal(
    new Set(resourceSrcs).size,
    18,
    'All 18 strategic resources must map to 18 unique oil paintings'
  );

  const {
    CIVILIZATION_LEGACIES,
    computeCivilizationLegacyModifiers,
  } = await import('../civilizationLegacyEngine');
  const { LEGACY_CARD_ARTWORK } = await import(
    '../../components/modals/LegacyFullscreenModal'
  );

  const impProsp = CIVILIZATION_LEGACIES.find(
    (l) => l.id === 'IMPERIAL_PROSPERITY'
  )!;
  assert.deepEqual(impProsp.tierCosts, [185, 560, 1425, 2000, 2500]);
  const { nation } = makeFixture([]);
  const maxProspMods = computeCivilizationLegacyModifiers({
    ...nation,
    civilizationLegacies: { IMPERIAL_PROSPERITY: 5 },
  });
  assert.ok(
    maxProspMods.legacyGainMult <= 1.15,
    `IMPERIAL_PROSPERITY max tier legacy multiplier must be curbed (<= 1.15), got ${maxProspMods.legacyGainMult}`
  );

  for (const leg of CIVILIZATION_LEGACIES) {
    assert.ok(leg.tierCosts[0] >= 150 && leg.tierCosts[0] <= 200);
    assert.ok(leg.tierCosts[1] >= 450 && leg.tierCosts[1] <= 600);
    assert.ok(leg.tierCosts[2] >= 1200 && leg.tierCosts[2] <= 1500);
    assert.equal(leg.tierCosts[3], 2000);
    assert.equal(leg.tierCosts[4], 2500);
  }
  assert.equal(
    new Set(Object.values(LEGACY_CARD_ARTWORK).map((a) => a.src)).size,
    CIVILIZATION_LEGACIES.length,
    `All ${CIVILIZATION_LEGACIES.length} Civilization Legacies must have distinct full-frame oil paintings`
  );

  assert.equal(
    diversifyProvinceResource('792_BRT', 'TAHIL', 'ORMAN', false, 32.3, 41.6, false),
    'KOMUR'
  );
  assert.equal(
    diversifyProvinceResource('792_KRB', 'TAHIL', 'DAGLIK', false, 32.6, 41.2, false),
    'KOMUR'
  );
  assert.equal(
    diversifyProvinceResource('792_BUR', 'FINANS_MERKEZI', 'OVA', false, 29.0, 40.1, true),
    'IPEK_BAHARAT'
  );
  assert.equal(
    diversifyProvinceResource('792_AYD', 'TAHIL', 'OVA', false, 27.8, 37.8, false),
    'ZEYTIN_MEYVE'
  );
  assert.equal(
    diversifyProvinceResource('792_RIZ', 'TAHIL', 'DAGLIK', false, 40.5, 41.0, false),
    'BALIK_DENIZ'
  );
  assert.equal(
    diversifyProvinceResource('792_AFY', 'TAHIL', 'OVA', false, 30.5, 38.7, false),
    'MERMER_TAS'
  );
  assert.equal(
    diversifyProvinceResource('792_ELZ', 'TAHIL', 'DAGLIK', false, 39.2, 38.6, false),
    'BAKIR'
  );
});
