import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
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
  Territory,
  UnitComposition,
} from '../../types/game';
import { computeGameTick } from '../tickEngine';
import { DEFAULT_GAME_SETTINGS } from '../gameSettings';
import {
  executeArmyMoveDomain,
  gatherAllArmiesToTerritoryDomain,
  mergeProvinceArmiesDomain,
  splitProvinceArmyDomain,
} from '../actions/armyMovementActions';
import {
  getProvinceOwnArmies,
  getProvinceOwnArmyCount,
} from '../core/separateArmiesHelpers';
import {
  computeMilitaryAidRelationGain,
  getSelectableMilitaryAidArmies,
  sendMilitaryAidDomain,
} from '../actions/militaryAidActions';
import { evaluateAiMilitaryAidOnTick } from '../actions/militaryAidAiDispatcher';
import {
  computeArmyCombatQualityProfile,
  computeCombatStrength,
} from '../core/combatAndNavalCalc';
import { relationKey } from '../simulationEngine';
import { drawProvinceArmyPlates } from '../../map/labels/provinceUnitPlatesRenderer';

function makeNation(overrides: Partial<Nation> & { id: string; name: string }): Nation {
  return {
    flagCode: overrides.id.slice(0, 2).toUpperCase(),
    color: '#10b981',
    capitalTerritoryId: `${overrides.id}_cap`,
    ideology: 'MONARCHY',
    treasury: 5000,
    taxRate: 30,
    manpower: 25000,
    stability: 78,
    inflation: 2,
    aggressiveExpansion: 0,
    diplomacyPoints: 50,
    researchPoints: 0,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    budget: { military: 25, economy: 25, research: 25, welfare: 25 },
    isEliminated: false,
    ...overrides,
  };
}

function makeTerritory(
  overrides: Partial<Territory> & { id: string; name: string; ownerId: string }
): Territory {
  const garrison = overrides.garrison ?? 10000;
  const units: UnitComposition = overrides.units ?? {
    infantry: garrison,
    armor: 0,
    airDrone: 0,
  };
  return {
    coreOwnerId: overrides.ownerId,
    population: 120,
    baseGdp: 40,
    resource: 'DEMIR_CELIK',
    buildings: {
      factory: 0,
      barracks: 1,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
    },
    garrison,
    units,
    unrest: 0,
    isOccupied: false,
    centroid: [29.0, 41.0],
    neighbors: [],
    assimilation: 100,
    ...overrides,
  };
}

test('Separate Armies: Transit marches never merge in intermediate cities, and arriving armies stay separate (×2) until manually merged', () => {
  const pNat = makeNation({ id: 'TUR', name: 'Osmanlı', capitalTerritoryId: 'P1' });
  const nations: Record<string, Nation> = { TUR: pNat };
  const territories: Record<string, Territory> = {
    P1: makeTerritory({
      id: 'P1',
      name: 'Edirne',
      ownerId: 'TUR',
      isCapital: true,
      garrison: 15000,
      units: { infantry: 10000, armor: 0, airDrone: 0, heavyCavalry: 5000 },
      centroid: [26.5, 41.6],
      neighbors: ['P2'],
    }),
    P2: makeTerritory({
      id: 'P2',
      name: 'İstanbul',
      ownerId: 'TUR',
      garrison: 30000,
      units: { infantry: 25000, armor: 0, airDrone: 0, siegeEngine: 5000 },
      centroid: [28.9, 41.0],
      neighbors: ['P1', 'P3'],
    }),
    P3: makeTerritory({
      id: 'P3',
      name: 'Bursa',
      ownerId: 'TUR',
      garrison: 20000,
      units: { infantry: 20000, armor: 0, airDrone: 0 },
      centroid: [29.0, 40.2],
      neighbors: ['P2'],
    }),
  };

  // 1) Multi-hop march P1 (15B) -> P2 (30B) -> P3 (20B): must pass through P2 WITHOUT merging into P2!
  const moveRes = executeArmyMoveDomain({
    fromId: 'P1',
    toId: 'P3',
    territories,
    nations,
    relations: {},
    wars: [],
    movements: [],
    playerNationId: 'TUR',
    moveRatio: 1,
    tick: 1,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });

  assert.equal(moveRes.territories?.P1.garrison, 0);
  assert.equal(moveRes.movements?.length, 1);
  assert.deepEqual(moveRes.movements?.[0].routeQueue, ['P3']);

  let curTerrs = moveRes.territories!;
  let curMoves = moveRes.movements!;
  let curNations = nations;
  let tick = 1;
  let hour = 8;

  // Advance ticks until movement arrives at P3
  for (let step = 0; step < 40 && curMoves.length > 0; step++) {
    const out = computeGameTick({
      tick,
      hour,
      speed: 3,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'TUR',
      nations: curNations,
      territories: curTerrs,
      relations: {},
      wars: [],
      battles: [],
      movements: curMoves,
      seaArmies: [],
      navalFleets: [],
      navalBattles: [],
      newsEvents: [],
      settings: DEFAULT_GAME_SETTINGS,
    });
    curTerrs = out.territories;
    curMoves = out.movements;
    curNations = out.nations;
    tick = out.nextTick;
    hour = out.nextHour;
  }

  assert.equal(curMoves.length, 0, 'Army must finish multi-hop march to P3');
  assert.equal(
    curTerrs.P2.garrison,
    30000,
    'Intermediate city P2 must NOT absorb or merge the transiting 15B army'
  );
  assert.equal(getProvinceOwnArmyCount(curTerrs.P2), 1);

  // Arrival at P3: 20B + 15B = 35B total garrison, kept as 2 SEPARATE armies (×2)!
  assert.equal(curTerrs.P3.garrison, 35000);
  assert.equal(
    getProvinceOwnArmyCount(curTerrs.P3),
    2,
    'Arriving army must NOT auto-merge with existing army in P3 (must stay ×2)'
  );
  const p3Stacks = getProvinceOwnArmies(curTerrs.P3);
  assert.deepEqual(
    p3Stacks.map((s) => s.troops),
    [20000, 15000]
  );
  assert.equal(p3Stacks[1].units.heavyCavalry, 5000);

  // Verify canvas map plate draws TWO vertically stacked AoH3 plates (20B & 15B at distinct Y coords) plus ×2 badge!
  const drawnEntries: Array<{ text: string; x: number; y: number }> = [];
  const mockCtx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    rect: () => {},
    clip: () => {},
    roundRect: () => {},
    fill: () => {},
    stroke: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    arc: () => {},
    ellipse: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    drawImage: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    measureText: (txt: string) => ({ width: txt.length * 6 }),
    strokeText: () => {},
    fillText: (txt: string, x = 0, y = 0) => {
      drawnEntries.push({ text: txt, x, y });
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: '',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;

  drawProvinceArmyPlates({
    ctx: mockCtx,
    territory: curTerrs.P3,
    sx: 200,
    sy: 200,
    zoomK: 2.0,
    mapMode: 'POLITICAL',
    playerNationId: 'TUR',
    nations: curNations,
    relations: {},
    isSelected: false,
    isPlayerTerritory: true,
    isAlliedOrVassal: false,
    isEnemy: false,
    hasIntel: true,
    namePlaced: false,
    armyThresholds: {
      playerArmyMinZoom: 0,
      enemyBorderArmyMinZoom: 1,
      foreignArmyMinZoom: 1,
    },
    isAlliedNation: () => false,
    placedBoxes: [],
  });
  const drawnTexts = drawnEntries.map((e) => e.text);
  assert.ok(
    !drawnTexts.includes('×2'),
    `Map renderer must NOT draw cluttered '×2' badge next to stacked armies, got: ${JSON.stringify(drawnTexts)}`
  );
  const plate20 = drawnEntries.find((e) => e.text.includes('20'));
  const plate15 = drawnEntries.find((e) => e.text.includes('15'));
  assert.ok(
    plate20 && plate15,
    `Two separate armies must render as two individual stacked plates (20 & 15), not one merged 35 plate: ${JSON.stringify(drawnEntries)}`
  );
  assert.ok(
    plate15!.y < plate20!.y - 10,
    `Second stacked army plate (y=${plate15!.y}) must stand vertically above first plate (y=${plate20!.y})`
  );

  // 1b) Two friendly armies marching in opposite directions (P1 -> P2 and P2 -> P1) pass right through each other without merging!
  const crossTerrs: Record<string, Territory> = {
    A: makeTerritory({ id: 'A', name: 'Edirne', ownerId: 'TUR', garrison: 12000, centroid: [26.5, 41.6], neighbors: ['B'] }),
    B: makeTerritory({ id: 'B', name: 'İstanbul', ownerId: 'TUR', garrison: 18000, centroid: [28.9, 41.0], neighbors: ['A'] }),
  };
  const m1 = executeArmyMoveDomain({
    fromId: 'A',
    toId: 'B',
    territories: crossTerrs,
    nations: curNations,
    relations: {},
    wars: [],
    movements: [],
    playerNationId: 'TUR',
    moveRatio: 1,
    tick: 1,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });
  const m2 = executeArmyMoveDomain({
    fromId: 'B',
    toId: 'A',
    territories: m1.territories!,
    nations: curNations,
    relations: {},
    wars: [],
    movements: m1.movements!,
    playerNationId: 'TUR',
    moveRatio: 1,
    tick: 1,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });
  let cTerrs = m2.territories!;
  let cMoves = m2.movements!;
  let cTick = 1;
  let cHour = 8;
  assert.equal(cMoves.length, 2);
  for (let step = 0; step < 30 && cMoves.length > 0; step++) {
    const out = computeGameTick({
      tick: cTick,
      hour: cHour,
      speed: 3,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'TUR',
      nations: curNations,
      territories: cTerrs,
      relations: {},
      wars: [],
      battles: [],
      movements: cMoves,
      seaArmies: [],
      navalFleets: [],
      navalBattles: [],
      newsEvents: [],
      settings: DEFAULT_GAME_SETTINGS,
    });
    cTerrs = out.territories;
    cMoves = out.movements;
    cTick = out.nextTick;
    cHour = out.nextHour;
  }
  assert.equal(cMoves.length, 0);
  assert.equal(cTerrs.A.garrison, 18000, 'Army from B must pass through army from A without merging and arrive at A intact');
  assert.equal(cTerrs.B.garrison, 12000, 'Army from A must pass through army from B without merging and arrive at B intact');

  // 2) Selecting ONLY stack #1 (15B) and marching it back to P2 leaves the 20B stack untouched in P3!
  const moveSingleStack = executeArmyMoveDomain({
    fromId: 'P3',
    toId: 'P2',
    armyStackId: p3Stacks[1].id,
    territories: curTerrs,
    nations: curNations,
    relations: {},
    wars: [],
    movements: [],
    playerNationId: 'TUR',
    moveRatio: 1,
    tick,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });
  assert.equal(moveSingleStack.movements?.[0].troops, 15000);
  assert.equal(moveSingleStack.territories?.P3.garrison, 20000);
  assert.equal(getProvinceOwnArmyCount(moveSingleStack.territories?.P3), 1);

  // 3) Manual Split (İkiye Böl) on P2 (30B -> 15B + 15B) and Manual Merge (Birleştir -> 30B)
  const splitRes = splitProvinceArmyDomain({
    territoryId: 'P2',
    territories: curTerrs,
    battles: [],
    playerNationId: 'TUR',
  });
  const splitP2 = splitRes.territories!.P2;
  assert.equal(splitP2.garrison, 30000);
  assert.equal(getProvinceOwnArmyCount(splitP2), 2);
  assert.deepEqual(
    getProvinceOwnArmies(splitP2).map((s) => s.troops),
    [15000, 15000]
  );

  const mergedRes = mergeProvinceArmiesDomain({
    territoryId: 'P2',
    territories: splitRes.territories!,
    battles: [],
    playerNationId: 'TUR',
  });
  const mergedP2 = mergedRes.territories!.P2;
  assert.equal(mergedP2.garrison, 30000);
  assert.equal(getProvinceOwnArmyCount(mergedP2), 1);

  // 4) Explicit Gather All Armies sets mergeOnArrival: true so rallied armies merge into 1 stack
  const gatherRes = gatherAllArmiesToTerritoryDomain({
    targetTerritoryId: 'P2',
    territories: mergedRes.territories!,
    nations: curNations,
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    playerNationId: 'TUR',
    speed: 1,
  });
  assert.equal(gatherRes.movements?.[0].mergeOnArrival, true);
});

test('Military Aid (Player & AI): Lists individual stacks, zero cooldown, +1 Relation per 1K, preserves unit types & donor tech quality', () => {
  const donor = makeNation({
    id: 'TUR',
    name: 'Osmanlı İmparatorluğu',
    unlockedTechs: ['mil_1', 'mil_2', 'mil_3', 'mil_5', 'mil_6'],
    modernizedArmyTier: 3,
  });
  const recipient = makeNation({
    id: 'CRI',
    name: 'Kırım Hanlığı',
    unlockedTechs: [],
    modernizedArmyTier: 0,
  });
  const aiFriend = makeNation({
    id: 'MAM',
    name: 'Memlük Sultanlığı',
    unlockedTechs: ['mil_1', 'mil_2'],
    modernizedArmyTier: 1,
  });
  const enemy = makeNation({
    id: 'RUS',
    name: 'Moskova Knezliği',
  });

  const nations: Record<string, Nation> = {
    TUR: donor,
    CRI: recipient,
    MAM: aiFriend,
    RUS: enemy,
  };

  // Player owns armies of 15B & 30B (in same city!), plus 40B, 20B, 7B in other cities
  const territories: Record<string, Territory> = {
    TUR_1: makeTerritory({
      id: 'TUR_1',
      name: 'İstanbul',
      ownerId: 'TUR',
      isCapital: true,
      garrison: 45000,
      units: { infantry: 25000, armor: 0, airDrone: 0, heavyCavalry: 12000, siegeEngine: 8000 },
      ownArmies: [
        {
          id: 'st_15k',
          name: '1. Hassa Ordusu',
          troops: 15000,
          units: { infantry: 7000, armor: 0, airDrone: 0, heavyCavalry: 5000, siegeEngine: 3000 },
        },
        {
          id: 'st_30k',
          name: '2. Rumeli Ordusu',
          troops: 30000,
          units: { infantry: 18000, armor: 0, airDrone: 0, heavyCavalry: 7000, siegeEngine: 5000 },
        },
      ],
    }),
    TUR_2: makeTerritory({ id: 'TUR_2', name: 'Bursa', ownerId: 'TUR', garrison: 40000 }),
    TUR_3: makeTerritory({ id: 'TUR_3', name: 'Ankara', ownerId: 'TUR', garrison: 20000 }),
    TUR_4: makeTerritory({ id: 'TUR_4', name: 'İzmir', ownerId: 'TUR', garrison: 7000 }),
    CRI_1: makeTerritory({
      id: 'CRI_1',
      name: 'Bahçesaray',
      ownerId: 'CRI',
      isCapital: true,
      garrison: 5000,
      neighbors: ['RUS_1'],
    }),
    MAM_1: makeTerritory({
      id: 'MAM_1',
      name: 'Kahire',
      ownerId: 'MAM',
      isCapital: true,
      garrison: 22000,
      units: { infantry: 14000, armor: 0, airDrone: 0, heavyCavalry: 8000 },
    }),
    MAM_2: makeTerritory({
      id: 'MAM_2',
      name: 'Şam',
      ownerId: 'MAM',
      garrison: 12000,
    }),
    RUS_1: makeTerritory({
      id: 'RUS_1',
      name: 'Moskova',
      ownerId: 'RUS',
      isCapital: true,
      garrison: 18000,
      neighbors: ['CRI_1'],
    }),
  };

  // 1) Selectable armies list contains all 5 concrete stacks: 40B, 30B, 20B, 15B, 7B!
  const selectable = getSelectableMilitaryAidArmies({
    donorNationId: 'TUR',
    nations,
    territories,
  });
  assert.deepEqual(
    selectable.map((a) => a.troops),
    [40000, 30000, 20000, 15000, 7000]
  );

  // 2) Baseline combat quality of low-tech recipient BEFORE aid
  const baseRecipientQuality = computeArmyCombatQualityProfile({
    nation: recipient,
    units: territories.CRI_1.units,
    territory: territories.CRI_1,
    isDefender: true,
  });

  // 3) Send 15,000 elite troops from st_15k -> +15 Relation, preserves heavyCavalry & siegeEngine & donor tech!
  const aid1 = sendMilitaryAidDomain({
    senderNationId: 'TUR',
    targetNationId: 'CRI',
    sourceTerritoryId: 'TUR_1',
    armyStackId: 'st_15k',
    troopsToSend: 15000,
    nations,
    territories,
    relations: {},
    wars: [],
    newsEvents: [],
    tick: 12,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(aid1.ok, true);
  assert.equal(aid1.sentTroops, 15000);
  assert.equal(aid1.relationGain, 15);
  assert.equal(computeMilitaryAidRelationGain(7000), 7);
  assert.equal(
    aid1.relations![relationKey('TUR', 'CRI')].score,
    15,
    '15,000 troops must grant exact +15 relation'
  );
  // Source TUR_1 still has the 30B stack intact!
  assert.equal(aid1.territories!.TUR_1.garrison, 30000);
  // Recipient CRI_1 now has 2 separate stacks: its 5B local + 15B Ottoman expeditionary corps!
  const criAfter1 = aid1.territories!.CRI_1;
  assert.equal(criAfter1.garrison, 20000);
  assert.equal(getProvinceOwnArmyCount(criAfter1), 2);
  assert.equal(criAfter1.units.heavyCavalry, 5000);
  assert.equal(criAfter1.units.siegeEngine, 3000);

  // Verify recipient combat quality & combat strength increased thanks to preserved donor military tech!
  const boostedRecipientQuality = computeArmyCombatQualityProfile({
    nation: recipient,
    units: criAfter1.units,
    territory: criAfter1,
    isDefender: true,
  });
  assert.ok(
    boostedRecipientQuality.techMultiplier > baseRecipientQuality.techMultiplier + 0.5,
    `Donated elite troops must preserve donor tech multiplier (${boostedRecipientQuality.techMultiplier} vs ${baseRecipientQuality.techMultiplier})`
  );
  const baseStrength = computeCombatStrength(recipient, territories.CRI_1, true);
  const boostedStrength = computeCombatStrength(recipient, criAfter1, true);
  assert.ok(
    boostedStrength > baseStrength + 0.5,
    `computeCombatStrength must honor preserved donor tech & unit classes (${boostedStrength} vs ${baseStrength})`
  );

  // 4) ZERO COOLDOWN: Sending another 7,000 troops on the VERY SAME TICK (tick = 12) succeeds immediately!
  const aid2 = sendMilitaryAidDomain({
    senderNationId: 'TUR',
    targetNationId: 'CRI',
    sourceTerritoryId: 'TUR_4',
    troopsToSend: 7000,
    nations: aid1.nations!,
    territories: aid1.territories!,
    relations: aid1.relations!,
    wars: [],
    newsEvents: aid1.newsEvents!,
    tick: 12,
    gameMode: 'EMPIRES_1440',
  });
  assert.equal(aid2.ok, true, 'Player Military Aid must have ZERO cooldown');
  assert.equal(aid2.relations![relationKey('TUR', 'CRI')].score, 22);
  assert.equal(getProvinceOwnArmyCount(aid2.territories!.CRI_1), 3);

  // 5) AI Military Aid: Friendly AI (MAM) sends real troops to embattled ally/friend (CRI) during active war!
  const activeWar: ActiveWar = {
    id: 'war_rus_cri',
    name: 'Moskova - Kırım Savaşı',
    attackerId: 'RUS',
    defenderId: 'CRI',
    attackers: ['RUS'],
    defenders: ['CRI'],
    startedTick: 5,
    attackerWarScore: 10,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const relMamCriKey = relationKey('MAM', 'CRI');
  const relationsWithAiAlly: Record<string, DiplomaticRelation> = {
    ...aid2.relations!,
    [relMamCriKey]: {
      nationA: 'CRI',
      nationB: 'MAM',
      score: 60,
      isAllied: true,
      allianceType: 'DEFENSIVE',
      hasNonAggression: true,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: true,
      truceUntilTick: 0,
    },
  };

  const mamGarrisonBefore =
    aid2.territories!.MAM_1.garrison + aid2.territories!.MAM_2.garrison;
  const aiAidRes = evaluateAiMilitaryAidOnTick({
    nextTick: 40,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'TUR',
    nations: aid2.nations!,
    territories: aid2.territories!,
    relations: relationsWithAiAlly,
    wars: [activeWar],
    battles: [],
    newsEvents: aid2.newsEvents!,
  });

  assert.equal(aiAidRes.changed, true, 'Friendly AI with surplus troops must send Military Aid');
  const mamGarrisonAfter =
    aiAidRes.territories.MAM_1.garrison + aiAidRes.territories.MAM_2.garrison;
  const sentByAi = mamGarrisonBefore - mamGarrisonAfter;
  assert.ok(sentByAi >= 2000, `AI must deduct real troops from its own provinces (sent=${sentByAi})`);
  assert.equal(
    aiAidRes.territories.CRI_1.garrison,
    aid2.territories!.CRI_1.garrison + sentByAi
  );
  assert.equal(
    aiAidRes.relations[relMamCriKey].score,
    60 + Math.floor(sentByAi / 1000)
  );
});

test('UI Flow: SelectedProvinceBar Split/Merge buttons and MilitaryAidModal army picker & dispatch work end-to-end', async () => {
  const win = new Window({ width: 1280, height: 800 });
  Object.defineProperty(globalThis, 'navigator', {
    value: win.navigator,
    configurable: true,
  });
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    HTMLButtonElement: win.HTMLButtonElement,
    HTMLInputElement: win.HTMLInputElement,
    SVGElement: win.SVGElement,
    Event: win.Event,
    MouseEvent: win.MouseEvent,
    KeyboardEvent: win.KeyboardEvent,
    CustomEvent: win.CustomEvent,
    requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
  });

  const { SelectedProvinceBar } = await import(
    '../../components/hud/SelectedProvinceBar'
  );
  const { MilitaryAidModal } = await import(
    '../../components/modals/diplomacy/MilitaryAidModal'
  );

  const tur = makeNation({ id: 'TUR', name: 'Osmanlı', modernizedArmyTier: 2 });
  const cri = makeNation({ id: 'CRI', name: 'Kırım Hanlığı' });
  const nations = { TUR: tur, CRI: cri };
  const istanbul = makeTerritory({
    id: 'TUR_IST',
    name: 'İstanbul',
    ownerId: 'TUR',
    isCapital: true,
    garrison: 45000,
    ownArmies: [
      {
        id: 'stack_15k',
        name: '1. Ordu',
        troops: 15000,
        units: { infantry: 15000, armor: 0, airDrone: 0 },
      },
      {
        id: 'stack_30k',
        name: '2. Ordu',
        troops: 30000,
        units: { infantry: 30000, armor: 0, airDrone: 0 },
      },
    ],
  });
  const territories = { TUR_IST: istanbul };

  const container = win.document.createElement('div');
  win.document.body.appendChild(container);
  const root = createRoot(container as unknown as Element);

  let splitCalled = false;
  let mergeLocalCalled = false;
  let dispatchedAidPayload: {
    targetNationId: string;
    sourceTerritoryId: string;
    armyStackId?: string | null;
    troopsToSend: number;
  } | null = null;

  await act(async () => {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(SelectedProvinceBar, {
          territory: istanbul,
          playerNationId: 'TUR',
          nations,
          territories,
          relations: {},
          wars: [],
          gameMode: 'EMPIRES_1440',
          fogOfWarEnabled: false,
          armyOrderSourceId: null,
          selectedArmyStackId: null,
          moveRatio: 1,
          onSetMoveRatio: () => {},
          onSelectArmyStack: () => {},
          onStartArmyOrder: () => {},
          onQuickRecruitInfantry: () => {},
          onSplitProvinceArmy: () => {
            splitCalled = true;
          },
          onMergeProvinceArmies: () => {
            mergeLocalCalled = true;
          },
          onSelectTerritory: () => {},
          onOpenFullDrawer: () => {},
          onClear: () => {},
        }),
        React.createElement(MilitaryAidModal, {
          isOpen: true,
          playerNationId: 'TUR',
          targetNation: cri,
          nations,
          territories,
          currentRelationScore: 10,
          onSendMilitaryAid: (payload) => {
            dispatchedAidPayload = payload;
          },
          onClose: () => {},
        })
      )
    );
  });

  const strip = container.querySelector('[data-testid="province-separate-armies-strip"]');
  assert.ok(strip, 'SelectedProvinceBar must render separate armies ×2 strip');
  assert.ok(strip!.textContent?.includes('×2'));

  const splitBtn = container.querySelector(
    '[data-testid="province-bar-split-half-btn"]'
  ) as HTMLButtonElement | null;
  const mergeLocalBtn = container.querySelector(
    '[data-testid="province-bar-merge-local-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(splitBtn, 'İkiye Böl button must be visible');
  assert.ok(mergeLocalBtn, 'Birleştir (×2) button must be visible');

  await act(async () => {
    splitBtn!.click();
    mergeLocalBtn!.click();
  });
  assert.equal(splitCalled, true);
  assert.equal(mergeLocalCalled, true);

  // Pick 15B stack in MilitaryAidModal and click confirm
  const stack15Option = container.querySelector(
    '[data-testid="military-aid-army-option-stack_15k"]'
  ) as HTMLButtonElement | null;
  assert.ok(stack15Option, 'MilitaryAidModal must list individual stack_15k');

  await act(async () => {
    stack15Option!.click();
  });

  const relPreview = container.querySelector(
    '[data-testid="military-aid-relation-preview"]'
  );
  assert.ok(
    relPreview?.textContent?.includes('+15 İlişki'),
    `Expected +15 İlişki preview, got: ${relPreview?.textContent}`
  );

  const confirmBtn = container.querySelector(
    '[data-testid="confirm-send-military-aid-btn"]'
  ) as HTMLButtonElement | null;
  assert.ok(confirmBtn);
  await act(async () => {
    confirmBtn!.click();
  });

  assert.deepEqual(dispatchedAidPayload, {
    targetNationId: 'CRI',
    sourceTerritoryId: 'TUR_IST',
    armyStackId: 'stack_15k',
    troopsToSend: 15000,
  });

  await act(async () => {
    root.unmount();
  });
});
