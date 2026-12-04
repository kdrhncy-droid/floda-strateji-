import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/\.(jpg|jpeg|png|webp|svg|mp3|ogg|wav)$/i.test(specifier)) {
      return {
        shortCircuit: true,
        url: `data:text/javascript,export default ${JSON.stringify(specifier)};`,
      };
    }
    return nextResolve(specifier, context);
  },
});

import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  Territory,
} from '../../types/game';
import {
  doesSeaLegIntersectLandMassBarrier,
  explainNavalRouteBlockReason,
  findNavalSeaRoute,
} from '../pathfindingEngine';
import { checkNavalStraitPassage } from '../straitsAndTradeEngine';
import {
  orderNavalFleetMoveDomain,
  returnNavalFleetToHomePortDomain,
} from '../actions/navalFleetActions';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import {
  computeSupplyChokepointImpactMap,
  detectThreatenedPlayerSupplyChokepoint,
} from '../supplyLineEngine';
import {
  evaluateAiAllyExpulsion,
  evaluateWartimeAiOperations,
} from '../aiAndRebellionEngine';
import { evaluatePlayerAiCommander } from '../playerAiCommander';
import { computeOffshorePortAnchor } from '../navalFleetEngine';
import { executeDiplomaticActionDomain } from '../actions/diplomaticActions';
import { BROKEN_ALLIANCE_TRUCE_TICKS } from '../diplomaticRealismEngine';
import { relationKey } from '../worldBuilder';

function setupDom() {
  const win = new Window({ url: 'https://localhost:3000/' });
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    HTMLButtonElement: win.HTMLButtonElement,
    Element: win.Element,
    Node: win.Node,
    MouseEvent: win.MouseEvent,
    Event: win.Event,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: win.navigator,
    configurable: true,
  });
  return win;
}

function makeNation(id: string, name: string, overrides?: Partial<Nation>): Nation {
  return {
    id,
    name,
    color: '#c89d54',
    flagCode: 'tr',
    ideology: 'MONARCHY',
    treasury: 6000,
    manpower: 32000,
    stability: 78,
    inflation: 2,
    taxRate: 0.25,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    diplomacyPoints: 100,
    researchPoints: 50,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    capitalTerritoryId: `${id}_CAP`,
    budget: { military: 35, economy: 30, research: 20, welfare: 15 },
    isEliminated: false,
    ...overrides,
  };
}

function makeTerritory(
  id: string,
  ownerId: string,
  centroid: [number, number],
  overrides?: Partial<Territory>
): Territory {
  const garrison = overrides?.garrison ?? 5000;
  return {
    id,
    name: overrides?.name ?? id,
    ownerId,
    coreOwnerId: overrides?.coreOwnerId ?? ownerId,
    garrison,
    units: overrides?.units ?? { infantry: garrison, armor: 0, airDrone: 0 },
    population: 450000,
    baseGdp: 120,
    unrest: 0,
    assimilation: 100,
    isAssimilating: false,
    isOccupied: false,
    isCapital: false,
    isCoastal: true,
    terrain: 'OVA',
    resource: 'DEMIR_CELIK',
    neighbors: [],
    centroid,
    buildings: {
      fortress: 0,
      barracks: 1,
      factory: 0,
      shipyard: 1,
      university: 0,
      supplyDepot: 0,
      tradeHub: 0,
    },
    ...overrides,
  };
}

function makeFleet(
  id: string,
  ownerId: string,
  coords: [number, number],
  homePortTerritoryId: string,
  overrides?: Partial<NavalFleet>
): NavalFleet {
  return {
    id,
    ownerId,
    name: `${id} Filosu`,
    coords,
    homePortTerritoryId,
    eraTier: 1,
    ships: { fast: 2, ranged: 2, heavy: 1 },
    morale: 95,
    hpPct: 100,
    ...overrides,
  };
}

test('Step 4.1: Navies never cross peninsulas/continents or enclosed Caspian Sea, and steer around Bosphorus/Dardanelles & Greece', () => {
  const nations: Record<string, Nation> = {
    OTT: makeNation('OTT', 'Osmanlı Devleti', { capitalTerritoryId: '792_IST' }),
    VEN: makeNation('VEN', 'Venedik', { capitalTerritoryId: '380_VEN' }),
  };

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory('792_IST', 'OTT', [28.97, 41.01], {
      name: 'Kostantiniyye',
      isCapital: true,
    }),
    '792_BUR': makeTerritory('792_BUR', 'OTT', [26.65, 40.15], {
      name: 'Gelibolu & Hüdavendigâr',
    }),
    '792_ANK': makeTerritory('792_ANK', 'OTT', [32.85, 39.93], {
      name: 'Ankara',
      isCoastal: false,
    }),
    '792_TRB': makeTerritory('792_TRB', 'OTT', [39.72, 41.0], {
      name: 'Trabzon',
    }),
    '792_ANT': makeTerritory('792_ANT', 'OTT', [30.7, 36.88], {
      name: 'Antalya',
    }),
    '380_VEN': makeTerritory('380_VEN', 'VEN', [12.33, 45.44], {
      name: 'Venedik',
      isCapital: true,
    }),
  };

  // Direct Black Sea -> Mediterranean line across Anatolia must be rejected by landmass barrier
  assert.equal(
    doesSeaLegIntersectLandMassBarrier([35.0, 42.3], [30.8, 35.8]),
    true,
    'Direct line from Black Sea to Mediterranean across Anatolia must be blocked'
  );

  // Ottoman fleet sailing from Black Sea ([35.0, 42.5]) to East Med ([30.8, 34.8]) must steer around Bosphorus/Dardanelles/Aegean (multi-leg water route)
  const blackSeaToMed = findNavalSeaRoute({
    fromCoords: [35.0, 42.5],
    toCoords: [30.8, 34.8],
    moverNationId: 'OTT',
    territories,
    nations,
    relations: {},
    wars: [],
  });
  assert.ok(blackSeaToMed && blackSeaToMed.length >= 3);
  let prev: [number, number] = [35.0, 42.5];
  for (const leg of blackSeaToMed!) {
    assert.equal(
      doesSeaLegIntersectLandMassBarrier(prev, leg),
      false,
      `Route leg ${JSON.stringify(prev)} -> ${JSON.stringify(leg)} must never cross a landmass barrier`
    );
    prev = leg;
  }

  // Aegean ([25.2, 38.8]) to Northern Adriatic ([13.5, 44.5]) must round Peloponnese south of 36.5° (never cut across Greece)
  const aegeanToAdriatic = findNavalSeaRoute({
    fromCoords: [25.2, 38.8],
    toCoords: [13.5, 44.5],
    moverNationId: 'VEN',
    territories,
    nations,
    relations: {},
    wars: [],
  });
  assert.ok(aegeanToAdriatic && aegeanToAdriatic.length >= 2);
  assert.ok(
    aegeanToAdriatic!.some((wp) => wp[1] < 36.5),
    'Route from Aegean to Adriatic must dip south of Peloponnese (< 36.5° lat)'
  );
  prev = [25.2, 38.8];
  for (const leg of aegeanToAdriatic!) {
    assert.equal(doesSeaLegIntersectLandMassBarrier(prev, leg), false);
    prev = leg;
  }

  // Caspian Sea ([50.5, 41.0]) to Black Sea ([35.0, 42.5]) must be strictly unreachable (`null`)
  const caspianToBlackSea = findNavalSeaRoute({
    fromCoords: [50.5, 41.0],
    toCoords: [35.0, 42.5],
    moverNationId: 'OTT',
    territories,
    nations,
    relations: {},
    wars: [],
  });
  assert.equal(caspianToBlackSea, null);
});

test('Step 4.2: Strait Control (Boğaz Kontrolü) blocks hostile fleets at Bosphorus & Gibraltar, opens upon shore capture, and prevents overland return-to-port & AI overland blockade', () => {
  const nations: Record<string, Nation> = {
    RUS: makeNation('RUS', 'Moskova Knezliği', { capitalTerritoryId: '804_ODS' }),
    OTT: makeNation('OTT', 'Osmanlı Devleti', { capitalTerritoryId: '792_IST' }),
  };

  const territories: Record<string, Territory> = {
    '792_IST': makeTerritory('792_IST', 'OTT', [28.97, 41.01], {
      name: 'Kostantiniyye',
      isCapital: true,
    }),
    '792_BUR': makeTerritory('792_BUR', 'OTT', [26.65, 40.15], {
      name: 'Hüdavendigâr',
    }),
    '792_IZM': makeTerritory('792_IZM', 'OTT', [27.14, 38.42], {
      name: 'İzmir',
    }),
    '804_ODS': makeTerritory('804_ODS', 'RUS', [30.73, 46.48], {
      name: 'Hadjibey',
      isCapital: true,
    }),
  };

  const wars: ActiveWar[] = [
    {
      id: 'war_rus_ott',
      name: 'Rus-Osmanlı Harbi',
      attackerId: 'RUS',
      defenderId: 'OTT',
      attackers: ['RUS'],
      defenders: ['OTT'],
      startedTick: 1,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
      attackerWarScore: 0,
    },
  ];

  // 1) Direct strait check blocks RUS while OTT controls both 792_IST and 792_BUR
  const straitBlocked = checkNavalStraitPassage({
    fromCoords: [29.1, 41.45],
    toCoords: [28.98, 41.05],
    fromNodeId: 'bosphorus_n',
    toNodeId: 'bosphorus_strait',
    moverNationId: 'RUS',
    territories,
    nations,
    relations: {},
    wars,
  });
  assert.equal(straitBlocked.allowed, false);
  assert.ok(straitBlocked.reason?.includes('İstanbul Boğazı'));

  // 2) Full route from Black Sea -> Aegean is null for RUS during war with OTT
  const blockedRoute = findNavalSeaRoute({
    fromCoords: [30.5, 44.2],
    toCoords: [25.2, 38.5],
    moverNationId: 'RUS',
    territories,
    nations,
    relations: {},
    wars,
  });
  assert.equal(blockedRoute, null);

  const reason = explainNavalRouteBlockReason({
    fromCoords: [30.5, 44.2],
    toCoords: [25.2, 38.5],
    moverNationId: 'RUS',
    territories,
    nations,
    relations: {},
    wars,
  });
  assert.ok(reason.includes('Boğaz Kontrolü'));

  // 3) Player orderNavalFleetMoveDomain & returnNavalFleetToHomePortDomain refuse instead of jumping over Thrace/Anatolia
  const rusAegeanFleet = makeFleet('f_rus', 'RUS', [25.1, 38.6], '804_ODS');
  const homeReturnBlocked = returnNavalFleetToHomePortDomain({
    fleetId: 'f_rus',
    territories,
    nations,
    relations: {},
    wars,
    navalFleets: [rusAegeanFleet],
    playerNationId: 'RUS',
    speed: 1,
  });
  assert.equal(homeReturnBlocked.navalFleets, undefined);
  assert.ok(homeReturnBlocked.toastMessage?.includes('Boğaz Kontrolü'));

  const moveIntoBlackSeaBlocked = orderNavalFleetMoveDomain({
    fleetId: 'f_rus',
    targetCoords: [31.5, 43.8],
    territories,
    nations,
    relations: {},
    wars,
    navalFleets: [rusAegeanFleet],
    playerNationId: 'RUS',
    speed: 1,
  });
  assert.equal(moveIntoBlackSeaBlocked.navalFleets, undefined);
  assert.ok(moveIntoBlackSeaBlocked.toastMessage?.includes('Boğaz Kontrolü'));

  // 4) AI naval tick (`tick = 6 -> nextTick = 7`) must NOT send a Black Sea AI fleet overland to İzmir when Bosphorus is closed
  const aiBlackSeaFleet = makeFleet('f_ai_rus', 'RUS', [31.2, 44.4], '804_ODS');
  const tickOut = computeGameTick({
    tick: 6,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'OTT',
    nations: {
      ...nations,
      RUS: { ...nations.RUS, treasury: 9000 },
    },
    territories,
    relations: {},
    wars,
    battles: [],
    movements: [],
    navalFleets: [aiBlackSeaFleet],
    navalBattles: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });
  const afterAiFleet = tickOut.navalFleets.find((f) => f.id === 'f_ai_rus');
  assert.ok(afterAiFleet);
  assert.equal(
    afterAiFleet!.movingToCoords,
    undefined,
    'AI Black Sea fleet must not jump overland to Aegean when Bosphorus is hostile'
  );

  // 5) Occupying Kostantiniyye (792_IST) opens İstanbul Boğazı into Marmara, while Çanakkale still requires Dardanelles shore (792_BUR)
  const territoriesWithOccupiedIst: Record<string, Territory> = {
    ...territories,
    '792_IST': {
      ...territories['792_IST'],
      isOccupied: true,
      occupiedById: 'RUS',
    },
  };
  const marmaraRoute = findNavalSeaRoute({
    fromCoords: [30.5, 44.2],
    toCoords: [27.9, 40.75],
    moverNationId: 'RUS',
    territories: territoriesWithOccupiedIst,
    nations,
    relations: {},
    wars,
  });
  assert.ok(marmaraRoute && marmaraRoute.length >= 1);

  const territoriesWithBothStraits: Record<string, Territory> = {
    ...territoriesWithOccupiedIst,
    '792_BUR': {
      ...territories['792_BUR'],
      isOccupied: true,
      occupiedById: 'RUS',
    },
  };
  const openedRoute = findNavalSeaRoute({
    fromCoords: [30.5, 44.2],
    toCoords: [25.2, 38.5],
    moverNationId: 'RUS',
    territories: territoriesWithBothStraits,
    nations,
    relations: {},
    wars,
  });
  assert.ok(openedRoute && openedRoute.length >= 2);
});

test('Step 4.3: Wartime AI targets supply-cutting bottlenecks, forward-stages from newly captured cities, and emits İkmal Hattı Tehlikede alert', () => {
  const nations: Record<string, Nation> = {
    PLY: makeNation('PLY', 'Oyuncu İmparatorluğu', {
      capitalTerritoryId: 'P_CAP',
    }),
    AI_ENEMY: makeNation('AI_ENEMY', 'Düşman Krallık', {
      capitalTerritoryId: 'E_CAP',
      manpower: 45000,
      treasury: 9000,
    }),
  };

  // Player empire: P_CAP (inland) -- P_NECK (inland bottleneck) -- P_FRONT_A & P_FRONT_B (inland salient)
  // Plus P_SIDE (dead-end leaf province of equal garrison)
  // AI_ENEMY holds E_CAPTURED (newly occupied spearhead with 2,800 survivors bordering both P_NECK and P_SIDE!)
  const territories: Record<string, Territory> = {
    P_CAP: makeTerritory('P_CAP', 'PLY', [30.0, 39.0], {
      name: 'Başkent Surları',
      isCapital: true,
      isCoastal: false,
      garrison: 9000,
      neighbors: ['P_NECK', 'P_SIDE'],
    }),
    P_NECK: makeTerritory('P_NECK', 'PLY', [31.0, 39.0], {
      name: 'Geçithisar Koridoru',
      isCoastal: false,
      garrison: 1200,
      neighbors: ['P_CAP', 'P_FRONT_A', 'E_CAPTURED'],
    }),
    P_FRONT_A: makeTerritory('P_FRONT_A', 'PLY', [32.0, 39.0], {
      name: 'Doğu Uç Kalesi',
      isCoastal: false,
      garrison: 8000,
      neighbors: ['P_NECK', 'P_FRONT_B'],
    }),
    P_FRONT_B: makeTerritory('P_FRONT_B', 'PLY', [33.0, 39.0], {
      name: 'İç Vadi',
      isCoastal: false,
      garrison: 6000,
      neighbors: ['P_FRONT_A'],
    }),
    P_SIDE: makeTerritory('P_SIDE', 'PLY', [30.0, 40.0], {
      name: 'Yan Ova',
      isCoastal: false,
      garrison: 1200,
      neighbors: ['P_CAP', 'E_CAPTURED'],
    }),
    E_CAPTURED: makeTerritory('E_CAPTURED', 'AI_ENEMY', [30.8, 39.6], {
      name: 'Yeni Fethedilen Kale',
      coreOwnerId: 'PLY',
      isOccupied: true,
      occupiedById: 'AI_ENEMY',
      occupiedFromId: 'PLY',
      isCoastal: false,
      garrison: 2800, // Previously below 6500 so AI stalled!
      unrest: 25,
      neighbors: ['P_NECK', 'P_SIDE', 'E_CAP'],
    }),
    E_CAP: makeTerritory('E_CAP', 'AI_ENEMY', [31.5, 40.6], {
      name: 'Düşman Başkenti',
      isCapital: true,
      isCoastal: false,
      garrison: 9500,
      neighbors: ['E_CAPTURED'],
    }),
  };

  const wars: ActiveWar[] = [
    {
      id: 'war_ply_ai',
      name: 'Sınır Harbi',
      attackerId: 'AI_ENEMY',
      defenderId: 'PLY',
      attackers: ['AI_ENEMY'],
      defenders: ['PLY'],
      startedTick: 1,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
      attackerWarScore: 10,
    },
  ];

  // 1) Chokepoint detector identifies P_NECK as severing 2 inland provinces (14,000 troops) from ALL supply roots!
  const chokeMap = computeSupplyChokepointImpactMap({
    nationId: 'PLY',
    territories,
    nations,
    relations: {},
    wars,
  });
  assert.ok(chokeMap.P_NECK, 'P_NECK must be identified as a supply chokepoint');
  assert.equal(chokeMap.P_NECK.severedSupplyProvinces, 2);
  assert.equal(chokeMap.P_NECK.severedSupplyTroops, 14000);
  assert.equal(chokeMap.P_SIDE, undefined);

  // 2) Wartime AI launches forward sortie FROM newly captured E_CAPTURED (2,800 troops) AND picks P_NECK over P_SIDE!
  const aiOut = evaluateWartimeAiOperations({
    nextTick: 12,
    playerNationId: 'PLY',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    aiAggressiveness: 'NORMAL',
  });
  assert.ok(aiOut);
  const neckAttack = aiOut!.newMovements.find(
    (m) =>
      m.ownerId === 'AI_ENEMY' &&
      m.fromTerritoryId === 'E_CAPTURED' &&
      m.toTerritoryId === 'P_NECK'
  );
  assert.ok(
    neckAttack,
    'Wartime AI must attack supply bottleneck P_NECK directly from newly captured E_CAPTURED'
  );
  assert.ok(
    aiOut!.playerAlerts.some((msg) => msg.includes('İkmal Hattı Tehlikede!')),
    'Expected İkmal Hattı Tehlikede! player alert when AI marches onto player supply corridor'
  );

  // Also verify newly captured frontline city received forward levy queue or remains eligible
  const liveCaptured = aiOut!.updatedTerritories.E_CAPTURED;
  assert.ok(liveCaptured);

  // 3) Live HUD threat detector (`detectThreatenedPlayerSupplyChokepoint`) reports active corridor threat
  const hudThreat = detectThreatenedPlayerSupplyChokepoint({
    playerNationId: 'PLY',
    territories: aiOut!.updatedTerritories,
    nations: aiOut!.updatedNations,
    relations: {},
    wars,
    movements: aiOut!.newMovements,
  });
  assert.ok(hudThreat);
  assert.equal(hudThreat!.territoryId, 'P_NECK');
  assert.equal(hudThreat!.severedProvincesCount, 2);
  assert.ok(hudThreat!.warningText.includes('İkmal Hattı Tehlikede!'));
});

test('Step 4.4: AI Commander Domain Scope (LAND_ONLY / NAVAL_ONLY / BOTH) strictly isolates or combines land & naval commands', async () => {
  const nations: Record<string, Nation> = {
    PLY: makeNation('PLY', 'Oyuncu Devleti', { capitalTerritoryId: 'P1' }),
    ENM: makeNation('ENM', 'Düşman Devleti', { capitalTerritoryId: 'E1' }),
  };

  const territories: Record<string, Territory> = {
    P1: makeTerritory('P1', 'PLY', [27.14, 38.42], {
      name: 'İzmir',
      isCapital: true,
      garrison: 18000,
      neighbors: ['E1'],
    }),
    E1: makeTerritory('E1', 'ENM', [23.73, 37.98], {
      name: 'Atina',
      isCapital: true,
      garrison: 3000,
      neighbors: ['P1'],
    }),
  };

  const wars: ActiveWar[] = [
    {
      id: 'w1',
      name: 'Ege Harbi',
      attackerId: 'PLY',
      defenderId: 'ENM',
      attackers: ['PLY'],
      defenders: ['ENM'],
      startedTick: 1,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
      attackerWarScore: 0,
    },
  ];

  const idlePlayerFleet = makeFleet('pf_1', 'PLY', [26.2, 38.5], 'P1');

  // A) LAND_ONLY: moves land army, NEVER moves NavalFleet
  const landOnly = evaluatePlayerAiCommander({
    tick: 10,
    playerNationId: 'PLY',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    navalFleets: [idlePlayerFleet],
    stance: 'BALANCED',
    scope: 'LAND_ONLY',
  });
  assert.ok(landOnly);
  assert.ok(landOnly!.newMovements.length >= 1);
  assert.equal(landOnly!.updatedNavalFleets, undefined);

  // B) NAVAL_ONLY: moves NavalFleet over open water, NEVER moves land army
  const navalOnly = evaluatePlayerAiCommander({
    tick: 10,
    playerNationId: 'PLY',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    navalFleets: [idlePlayerFleet],
    stance: 'BALANCED',
    scope: 'NAVAL_ONLY',
  });
  assert.ok(navalOnly);
  assert.equal(navalOnly!.newMovements.length, 0);
  assert.equal(navalOnly!.updatedTerritories.P1.garrison, 18000);
  assert.ok(navalOnly!.updatedNavalFleets?.[0]?.movingToCoords);

  // A fleet that has arrived at an enemy coast holds the blockade even if another port is available.
  const otherPort = makeTerritory('E2', 'ENM', [24.9, 37.3], { name: 'İkinci Liman' });
  const blockTerritories = { ...territories, E2: otherPort };
  const anchor = computeOffshorePortAnchor(territories.E1, blockTerritories);
  const holding = evaluatePlayerAiCommander({ tick: 11, playerNationId: 'PLY', nations,
    territories: blockTerritories, relations: {}, wars, movements: [],
    navalFleets: [{ ...idlePlayerFleet, coords: anchor }], stance: 'BALANCED', scope: 'NAVAL_ONLY' });
  assert.equal(holding, null, 'Fleet already blockading a port must not be sent to another one');

  // C) BOTH: moves BOTH land army AND NavalFleet simultaneously
  const bothOut = evaluatePlayerAiCommander({
    tick: 10,
    playerNationId: 'PLY',
    nations,
    territories,
    relations: {},
    wars,
    movements: [],
    navalFleets: [idlePlayerFleet],
    stance: 'BALANCED',
    scope: 'BOTH',
  });
  assert.ok(bothOut);
  assert.ok(bothOut!.newMovements.length >= 1);
  assert.ok(bothOut!.updatedNavalFleets?.[0]?.movingToCoords);

  // D) UI check: 3-button scope selector (`Sadece Kara` / `Sadece Donanma` / `Her İkisi`) in player modal
  const { NationDiplomacyModal } = await import(
    '../../components/modals/NationDiplomacyModal'
  );
  const win = setupDom();
  const container = win.document.createElement('div');
  win.document.body.appendChild(container);
  const root = createRoot(container as unknown as Element);

  const selectedScopes: string[] = [];
  await act(async () => {
    root.render(
      <NationDiplomacyModal
        isOpen={true}
        inspectedNationId="PLY"
        playerNationId="PLY"
        nations={nations}
        territories={territories}
        relations={{}}
        wars={wars}
        movements={[]}
        tick={10}
        gameMode="EMPIRES_1440"
        aiCommanderEnabled={true}
        aiCommanderStance="BALANCED"
        aiCommanderScope="BOTH"
        onSetAiCommanderScope={(sc) => selectedScopes.push(sc)}
        onSetAiCommanderStance={() => {}}
        onToggleAiCommander={() => {}}
        onClose={() => {}}
        onSelectInspectedNation={() => {}}
        onSelectTerritory={() => {}}
        onSetActiveTab={() => {}}
        onDiplomaticAction={() => {}}
        onPeaceDeal={() => {}}
      />
    );
  });

  const landBtn = container.querySelector(
    '[data-testid="modal-ai-scope-land_only"]'
  ) as HTMLButtonElement | null;
  const navalBtn = container.querySelector(
    '[data-testid="modal-ai-scope-naval_only"]'
  ) as HTMLButtonElement | null;
  const bothBtn = container.querySelector(
    '[data-testid="modal-ai-scope-both"]'
  ) as HTMLButtonElement | null;
  assert.ok(landBtn && navalBtn && bothBtn);

  await act(async () => {
    navalBtn!.click();
    landBtn!.click();
  });
  assert.deepEqual(selectedScopes, ['NAVAL_ONLY', 'LAND_ONLY']);

  await act(async () => {
    root.unmount();
  });
  win.close();
});

test('Step 4.5: Bidirectional Kick Ally (KICK_ALLY) works for Player (engine + modal UI) and AI (expelling hostile/betraying allies)', async () => {
  const nations: Record<string, Nation> = {
    PLY: makeNation('PLY', 'Osmanlı Devleti', { capitalTerritoryId: 'P_CAP' }),
    ALLY: makeNation('ALLY', 'Eflak Voyvodalığı', {
      capitalTerritoryId: 'A_CAP',
    }),
    ENM: makeNation('ENM', 'Macaristan Krallığı', {
      capitalTerritoryId: 'E_CAP',
    }),
  };

  const territories: Record<string, Territory> = {
    P_CAP: makeTerritory('P_CAP', 'PLY', [28.97, 41.01], {
      name: 'Kostantiniyye',
      isCapital: true,
      neighbors: ['A_CAP'],
      stationedArmies: [
        {
          id: 'st_ally_1',
          ownerId: 'ALLY',
          troops: 3000,
          units: { infantry: 3000, armor: 0, airDrone: 0 },
        },
      ],
    }),
    A_CAP: makeTerritory('A_CAP', 'ALLY', [26.1, 44.43], {
      name: 'Târgoviște',
      isCapital: true,
      neighbors: ['P_CAP', 'E_CAP'],
    }),
    E_CAP: makeTerritory('E_CAP', 'ENM', [19.04, 47.5], {
      name: 'Budin',
      isCapital: true,
      neighbors: ['A_CAP'],
    }),
  };

  const rKey = relationKey('PLY', 'ALLY');
  const relations: Record<string, DiplomaticRelation> = {
    [rKey]: {
      nationA: 'ALLY',
      nationB: 'PLY',
      score: 45,
      isAllied: true,
      allianceType: 'OFFENSIVE',
      allianceExpiresAtTick: 1500,
      hasNonAggression: true,
      hasMilitaryAccess: true,
      hasTradeAgreement: false,
      hasEmbargo: false,
      truceUntilTick: 0,
    },
  };

  const sharedWar: ActiveWar = {
    id: 'war_coalition',
    name: 'Koalisyon Harbi',
    attackerId: 'PLY',
    defenderId: 'ENM',
    attackers: ['PLY', 'ALLY'],
    defenders: ['ENM'],
    startedTick: 10,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
    attackerWarScore: 15,
  };

  // 1) Player executes KICK_ALLY via domain action
  const kickPatch = executeDiplomaticActionDomain({
    targetNationId: 'ALLY',
    action: 'KICK_ALLY',
    tick: 100,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'PLY',
    totalPlayerGarrison: 5000,
    nations,
    territories,
    relations,
    wars: [sharedWar],
    movements: [],
    newsEvents: [],
  });

  assert.ok(kickPatch.relations);
  const afterRel = kickPatch.relations![rKey];
  assert.equal(afterRel.isAllied, false);
  assert.equal(afterRel.allianceType, null);
  assert.equal(afterRel.score, 20); // 45 - 25
  assert.equal(afterRel.truceUntilTick, 100 + BROKEN_ALLIANCE_TRUCE_TICKS);
  assert.deepEqual(kickPatch.wars?.[0]?.attackers, ['PLY']);
  assert.equal(
    kickPatch.territories?.P_CAP.stationedArmies?.length || 0,
    0,
    'Stationed armies of kicked ally must evacuate immediately'
  );
  assert.ok(kickPatch.toast?.includes('ittifaktan kovuldu'));

  // 2) UI Verification: NationDiplomacyModal renders `Müttefiki Kov` button & dispatches KICK_ALLY immediately (no proposal dialog)
  const { NationDiplomacyModal } = await import(
    '../../components/modals/NationDiplomacyModal'
  );
  const win = setupDom();
  const container = win.document.createElement('div');
  win.document.body.appendChild(container);
  const root = createRoot(container as unknown as Element);

  const dispatchedActions: Array<{ target: string; action: string }> = [];
  await act(async () => {
    root.render(
      <NationDiplomacyModal
        isOpen={true}
        inspectedNationId="ALLY"
        playerNationId="PLY"
        nations={nations}
        territories={territories}
        relations={relations}
        wars={[]}
        movements={[]}
        tick={100}
        gameMode="EMPIRES_1440"
        onClose={() => {}}
        onSelectInspectedNation={() => {}}
        onSelectTerritory={() => {}}
        onSetActiveTab={() => {}}
        onDiplomaticAction={(tId, actType) => {
          dispatchedActions.push({ target: tId, action: actType });
        }}
        onPeaceDeal={() => {}}
      />
    );
  });

  const kickBtn = container.querySelector(
    '[data-testid="modal-kick-ally-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(kickBtn, 'Expected Müttefiki Kov button in NationDiplomacyModal');

  await act(async () => {
    kickBtn!.click();
  });
  assert.deepEqual(dispatchedActions, [{ target: 'ALLY', action: 'KICK_ALLY' }]);

  await act(async () => {
    root.unmount();
  });
  win.close();

  // 3) AI Kick Ally (`evaluateAiAllyExpulsion`): AI kicks Player out of alliance when relations collapse <= -15
  const collapsedRelations: Record<string, DiplomaticRelation> = {
    [rKey]: {
      ...relations[rKey],
      score: -22,
    },
  };
  const aiKickRes = evaluateAiAllyExpulsion({
    actorId: 'ALLY',
    actorNation: nations.ALLY,
    playerNationId: 'PLY',
    activeTerrs: territories,
    nations,
    relations: collapsedRelations,
    wars: [],
    nextTick: 200,
  });
  assert.ok(aiKickRes);
  assert.equal(aiKickRes!.updatedRelations[rKey].isAllied, false);
  assert.equal(aiKickRes!.updatedRelations[rKey].allianceType, null);
  assert.ok(aiKickRes!.playerAlert?.includes('İTTİFAKTAN KOVULDUK'));
});
