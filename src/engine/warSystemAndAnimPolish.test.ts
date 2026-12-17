import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveBattle, ActiveWar, ArmyMovement, Territory } from '../types/game';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import {
  getCascadeOccupationTargets,
  MAX_CASCADE_OCCUPATION_CITIES,
} from './tick/combat/siegeProgressionPhase';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { evaluateWartimeAiOperations } from './ai/aiWartimeOperations';
import { evaluateAiBorderOffensiveOrBuildup } from './ai/aiDomesticAndEconomy';
import { runAiCoordinatedPincer } from './ai/aiWartimePincer';
import { runAiWartimeNavalOps } from './ai/aiWartimeNaval';
import { renderCombatEffectsLayer } from '../map/combatEffectsRenderer';
import { renderLiveBattleWidgets } from '../map/labels/battleWidgetRenderer';
import { ensureNationValidCapital } from './capitalRelocationEngine';
import { resolvePeaceConferenceDomain } from './actions/peaceConferenceAction';
import {
  applyEnemyPeaceDictateDomain,
  buildEnemyPeaceDictateOffer,
  evaluateAiVsAiPeaceSettlement,
} from './ai/aiPeaceSettlements';
import { selectSmartAiPeaceTerritories } from './ai/aiPeaceTerritorySelector';

const emptyUnits = { infantry: 0, armor: 0, airDrone: 0 };

function makeProv(
  id: string,
  ownerId: string,
  garrison: number,
  neighbors: string[],
  extra: Partial<Territory> = {}
): Territory {
  return mkFaz3Territory(id, {
    ownerId,
    coreOwnerId: ownerId,
    garrison,
    units: { infantry: garrison, armor: 0, airDrone: 0 },
    neighbors,
    ...extra,
  });
}

function createSpyCanvas() {
  const ops: string[] = [];
  const ctx = {
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    translate: () => ops.push('translate'),
    scale: () => ops.push('scale'),
    rotate: () => ops.push('rotate'),
    beginPath: () => ops.push('beginPath'),
    closePath: () => ops.push('closePath'),
    moveTo: () => ops.push('moveTo'),
    lineTo: () => ops.push('lineTo'),
    arc: () => ops.push('arc'),
    arcTo: () => ops.push('arcTo'),
    rect: () => ops.push('rect'),
    roundRect: () => ops.push('roundRect'),
    fillRect: () => ops.push('fillRect'),
    strokeRect: () => ops.push('strokeRect'),
    clip: () => ops.push('clip'),
    fill: () => ops.push('fill'),
    stroke: () => ops.push('stroke'),
    fillText: () => ops.push('fillText'),
    strokeText: () => ops.push('strokeText'),
    setLineDash: () => ops.push('setLineDash'),
    measureText: (txt: string) => ({ width: txt.length * 6 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
  } as unknown as CanvasRenderingContext2D;
  return { ctx, ops };
}

test('cascade occupation drops up to 4 surrounding undefended cities across 1-2 hops and skips defended/fort/capital', () => {
  const target = makeProv('T', 'DEF', 0, ['N1', 'N2', 'GUARDED', 'FORT', 'CAP', 'BATTLE']);
  const territories: Record<string, Territory> = {
    T: target,
    N1: makeProv('N1', 'DEF', 0, ['T', 'H1', 'H2', 'H3']),
    N2: makeProv('N2', 'DEF', 0, ['T', 'H4'], { coreOwnerId: 'COLONY', isOccupied: true }),
    GUARDED: makeProv('GUARDED', 'DEF', 500, ['T', 'BEHIND_GUARD']),
    BEHIND_GUARD: makeProv('BEHIND_GUARD', 'DEF', 0, ['GUARDED']),
    FORT: makeProv('FORT', 'DEF', 0, ['T'], {
      buildings: { ...target.buildings, fortress: 1 },
    }),
    CAP: makeProv('CAP', 'DEF', 0, ['T'], { isCapital: true }),
    BATTLE: makeProv('BATTLE', 'DEF', 0, ['T']),
    H1: makeProv('H1', 'DEF', 0, ['N1']),
    H2: makeProv('H2', 'DEF', 0, ['N1']),
    H3: makeProv('H3', 'DEF', 0, ['N1']),
    H4: makeProv('H4', 'DEF', 0, ['N2']),
  };

  const fallen = getCascadeOccupationTargets(
    target,
    territories,
    [{ territoryId: 'BATTLE' }] as ActiveBattle[],
    'CAP'
  );
  assert.equal(fallen.length, MAX_CASCADE_OCCUPATION_CITIES);
  assert.deepEqual(
    fallen.map((t) => t.id),
    ['N1', 'N2', 'H1', 'H2'],
    'should take 1-hop undefended cities (including colonies/occupied) first, then 2-hop cities up to cap 4'
  );
  assert.ok(!fallen.some((t) => ['GUARDED', 'BEHIND_GUARD', 'FORT', 'CAP', 'BATTLE'].includes(t.id)));
});

test('siege capture in computeGameTick automatically captures 4 undefended surrounding cities and leaves defended ones intact', () => {
  const nations = {
    ATT: mkFaz3Nation('ATT', { capitalTerritoryId: 'HOME', treasury: 5000, manpower: 5000 }),
    DEF: mkFaz3Nation('DEF', { capitalTerritoryId: 'CAP', treasury: 5000, manpower: 5000 }),
  };
  const war: ActiveWar = {
    id: 'W_CASC',
    name: 'Cascade War',
    attackerId: 'ATT',
    defenderId: 'DEF',
    attackers: ['ATT'],
    defenders: ['DEF'],
    attackerWarScore: 0,
    startedTick: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const target = makeProv('T', 'DEF', 0, ['HOME', 'C1', 'C2', 'C3', 'GUARDED'], {
    siege: {
      territoryId: 'T',
      attackerId: 'ATT',
      defenderId: 'DEF',
      attackerTroops: 6000,
      attackerUnits: { infantry: 6000, armor: 0, airDrone: 0 },
      progress: 99,
      wallIntegrity: 40,
      startedTick: 1,
    },
  });
  const territories: Record<string, Territory> = {
    HOME: makeProv('HOME', 'ATT', 4000, ['T'], { isCapital: true }),
    T: target,
    C1: makeProv('C1', 'DEF', 0, ['T', 'C4', 'C5']),
    C2: makeProv('C2', 'DEF', 0, ['T']),
    C3: makeProv('C3', 'DEF', 0, ['T']),
    C4: makeProv('C4', 'DEF', 0, ['C1']),
    C5: makeProv('C5', 'DEF', 0, ['C1']),
    GUARDED: makeProv('GUARDED', 'DEF', 1200, ['T']),
    CAP: makeProv('CAP', 'DEF', 0, ['C5'], { isCapital: true }),
  };

  const out = computeGameTick({
    tick: 5,
    hour: 4,
    hoursStep: 4,
    speed: 1,
    gameMode: 'STANDARD_2026',
    playerNationId: 'ATT',
    nations,
    territories,
    relations: {},
    wars: [war],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.equal(out.territories.T.ownerId, 'ATT');
  assert.equal(out.territories.C1.ownerId, 'ATT');
  assert.equal(out.territories.C2.ownerId, 'ATT');
  assert.equal(out.territories.C3.ownerId, 'ATT');
  assert.equal(out.territories.C4.ownerId, 'ATT');
  assert.equal(out.territories.C5.ownerId, 'DEF', '5th surrounding city should remain untouched due to 4-city cap');
  assert.equal(out.territories.GUARDED.ownerId, 'DEF', 'city with defending army must not fall');
  assert.equal(out.territories.CAP.ownerId, 'DEF', 'capital must not fall via cascade');
});

test('AI wartime frontline sortie, domestic border attack, pincer, and naval assault leave 0 troops behind', () => {
  const nations = {
    AI: mkFaz3Nation('AI', { capitalTerritoryId: 'CAP', treasury: 5000, manpower: 5000 }),
    P: mkFaz3Nation('P', { capitalTerritoryId: 'ENM', treasury: 5000, manpower: 5000 }),
  };
  const war: ActiveWar = {
    id: 'W_AI',
    name: 'AI Offensive',
    attackerId: 'AI',
    defenderId: 'P',
    attackers: ['AI'],
    defenders: ['P'],
    attackerWarScore: 0,
    startedTick: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // 1. evaluateWartimeAiOperations frontline sortie
  const sortieTerrs: Record<string, Territory> = {
    CAP: makeProv('CAP', 'AI', 12000, ['ENM'], { isCapital: true }),
    ENM: makeProv('ENM', 'P', 2000, ['CAP'], { isCapital: true }),
  };
  const sortieRes = evaluateWartimeAiOperations({
    nextTick: 10,
    playerNationId: 'P',
    nations,
    territories: sortieTerrs,
    relations: {},
    wars: [war],
    movements: [],
    aiAggressiveness: 'AGGRESSIVE',
  });
  const sortieMv = sortieRes?.newMovements.find((m) => m.ownerId === 'AI' && m.isAttack);
  assert.ok(sortieMv, 'AI should launch a wartime frontline attack');
  assert.equal(sortieMv.troops, 12000, 'AI must send 100% of standing troops into the attack');
  assert.equal(sortieRes?.updatedTerritories.CAP.garrison, 0, 'AI must not leave behind a garrison reserve');

  // 2. evaluateAiBorderOffensiveOrBuildup (wartime)
  const domRes = evaluateAiBorderOffensiveOrBuildup({
    actorId: 'AI',
    actorNation: nations.AI,
    playerNationId: 'P',
    ownedProvinces: [sortieTerrs.CAP],
    activeTerrs: sortieTerrs,
    nations,
    relations: {},
    wars: [war],
    nextTick: 10,
    actorPersonality: 'CONQUEROR',
    actorInAnyWar: true,
  });
  assert.ok(domRes?.newMovement?.isAttack, 'domestic wartime offensive should attack');
  assert.equal(domRes?.newMovement?.troops, 12000);
  assert.equal(domRes?.updatedTerritories?.CAP.garrison, 0);

  // 3. runAiCoordinatedPincer
  const pincerTerrs: Record<string, Territory> = {
    D1: makeProv('D1', 'AI', 3000, ['HOLD']),
    D2: makeProv('D2', 'AI', 3000, ['HOLD']),
    HOLD: makeProv('HOLD', 'P', 4000, ['D1', 'D2'], { isCapital: true }),
  };
  const pincerMoves: ArmyMovement[] = [];
  const pincerOk = runAiCoordinatedPincer({
    actorId: 'AI',
    nextTick: 12,
    isEnemyMopUp: true,
    aiAggressiveness: 'AGGRESSIVE',
    strategicEnemyWarProvs: [pincerTerrs.HOLD],
    nextTerritories: pincerTerrs,
    targetedKeys: new Set(),
    activeBattleIds: new Set(),
    marchingFromKeys: new Set(),
    scoreEnemyTarget: () => 1000,
    scaleUnitComp: (u) => u,
    writeTerritory: (id, t) => {
      pincerTerrs[id] = t;
    },
    recordNewMovement: (mv) => pincerMoves.push(mv),
  });
  assert.equal(pincerOk, true);
  assert.equal(pincerMoves.length, 2);
  assert.equal(pincerMoves[0].troops, 3000);
  assert.equal(pincerMoves[1].troops, 3000);
  assert.equal(pincerTerrs.D1.garrison, 0);
  assert.equal(pincerTerrs.D2.garrison, 0);

  // 4. runAiWartimeNavalOps
  const navalTerrs: Record<string, Territory> = {
    PORT: makeProv('PORT', 'AI', 8000, [], { isCoastal: true, centroid: [28, 41] }),
    SHORE: makeProv('SHORE', 'P', 1000, [], { isCoastal: true, centroid: [30, 41] }),
  };
  const navalMoves: ArmyMovement[] = [];
  const navalOk = runAiWartimeNavalOps({
    actorId: 'AI',
    actorNation: nations.AI,
    nextTick: 15,
    playerNationId: 'P',
    isPlayerWarAlly: false,
    navalMoveOwners: new Set(),
    coastalProvsByOwner: new Map([
      ['AI', [navalTerrs.PORT]],
      ['P', [navalTerrs.SHORE]],
    ]),
    frontlineProvs: [],
    primaryEnemyWarProvs: [navalTerrs.SHORE],
    actorEnemies: new Set(['P']),
    actorPrimaryEnemies: new Set(['P']),
    targetedKeys: new Set(),
    seaArmies: [],
    wars: [war],
    navalFleets: [],
    newsItems: [],
    playerAlerts: [],
    getNations: () => nations,
    getTerritories: () => navalTerrs,
    getRelations: () => ({}),
    writeTerritory: (id, t) => {
      navalTerrs[id] = t;
    },
    recordNewMovement: (mv) => navalMoves.push(mv),
    scoreEnemyTarget: () => 5000,
    canCachedSeaCross: () => true,
  });
  assert.equal(navalOk, true);
  assert.equal(navalMoves.length, 1);
  assert.equal(navalMoves[0].troops, 8000);
  assert.equal(navalTerrs.PORT.garrison, 0, 'naval embarkation must leave 0 behind without duplicating troops');
});

test('upgraded land battle clash VFX and animated battle widgets render cleanly across frames', () => {
  const nations = {
    ATT: mkFaz3Nation('ATT', { capitalTerritoryId: 'A', color: '#2563eb' }),
    DEF: mkFaz3Nation('DEF', { capitalTerritoryId: 'B', color: '#dc2626' }),
  };
  const territories: Record<string, Territory> = {
    A: makeProv('A', 'ATT', 5000, ['B'], { centroid: [28, 41] }),
    B: makeProv('B', 'DEF', 4500, ['A'], { centroid: [30, 41] }),
  };
  const battle: ActiveBattle = {
    id: 'btl_clash_1',
    territoryId: 'B',
    fromTerritoryId: 'A',
    attackerId: 'ATT',
    defenderId: 'DEF',
    attackerTroops: 5000,
    attackerInitialTroops: 5500,
    attackerUnits: { infantry: 4000, armor: 500, airDrone: 500 },
    attackerFrontline: 4500,
    attackerBackline: 500,
    defenderTroops: 4500,
    defenderInitialTroops: 5000,
    defenderUnits: { infantry: 4000, armor: 500, airDrone: 0 },
    defenderFrontline: 4500,
    defenderBackline: 0,
    round: 3,
    combatWidth: 25000,
    attackerMorale: 88,
    defenderMorale: 82,
  };
  const projection = ((coords: [number, number]) => [
    220 + (coords[0] - 29) * 20,
    140 - (coords[1] - 41) * 20,
  ]) as never;

  const spy1 = createSpyCanvas();
  const counts1 = renderCombatEffectsLayer({
    ctx: spy1.ctx,
    width: 960,
    height: 600,
    transform: { x: 0, y: 0, k: 2 },
    territories,
    nations,
    battles: [battle],
    navalBattles: [],
    projection,
    playerNationId: 'ATT',
    fogOfWarEnabled: false,
    visibleTerritoryIds: new Set(['A', 'B']),
    minCombatZoom: 1,
    graphicsQuality: 'HIGH',
    nowMs: 1000,
  });
  assert.equal(counts1.visibleLandBattles, 1);
  assert.ok(spy1.ops.includes('rotate') && spy1.ops.includes('arc'), 'battle clash should draw rotating arcs & shockwaves');

  const spy2 = createSpyCanvas();
  renderLiveBattleWidgets({
    ctx: spy2.ctx,
    visibleBattles: [battle],
    territories,
    nations,
    projection,
    transform: { x: 0, y: 0, k: 2 },
    playerNationId: 'ATT',
    nowMs: 1120,
  });
  assert.ok(spy2.ops.includes('rotate') && spy2.ops.includes('fillRect'), 'animated battle widget should render crossed swords and clash bar');
  assert.equal(emptyUnits.infantry, 0);
});

test('wartime capital occupation does NOT relocate capital; recapture or white peace restores it, while peace annexation relocates it', () => {
  const nations = {
    P: mkFaz3Nation('P', { capitalTerritoryId: 'ANK', treasury: 2000, manpower: 5000 }),
    ENM: mkFaz3Nation('ENM', { capitalTerritoryId: 'ECAP', treasury: 2000, manpower: 5000 }),
  };
  const war: ActiveWar = {
    id: 'W_CAP',
    name: 'Capital Test War',
    attackerId: 'ENM',
    defenderId: 'P',
    attackers: ['ENM'],
    defenders: ['P'],
    attackerWarScore: 0,
    startedTick: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const territories: Record<string, Territory> = {
    ANK: makeProv('ANK', 'P', 0, ['IST', 'ECAP'], {
      name: 'Ankara',
      isCapital: true,
      baseGdp: 50,
      siege: {
        territoryId: 'ANK',
        attackerId: 'ENM',
        defenderId: 'P',
        attackerTroops: 5000,
        attackerUnits: { infantry: 5000, armor: 0, airDrone: 0 },
        progress: 99,
        wallIntegrity: 30,
        startedTick: 1,
      },
    }),
    IST: makeProv('IST', 'P', 4000, ['ANK', 'IZM'], { name: 'İstanbul', baseGdp: 90 }),
    IZM: makeProv('IZM', 'P', 2000, ['IST'], { name: 'İzmir', baseGdp: 40 }),
    ECAP: makeProv('ECAP', 'ENM', 3000, ['ANK'], { name: 'Düşman Başkenti', isCapital: true }),
  };

  // 1. Enemy captures player's capital in a siege (run on day 7 boundary so weekly pass runs too!)
  const afterFall = computeGameTick({
    tick: 6,
    hour: 22,
    hoursStep: 4,
    speed: 1,
    gameMode: 'STANDARD_2026',
    playerNationId: 'P',
    nations,
    territories,
    relations: {},
    wars: [war],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  assert.equal(afterFall.territories.ANK.ownerId, 'ENM');
  assert.equal(afterFall.territories.ANK.isOccupied, true);
  assert.equal(afterFall.nations.P.capitalTerritoryId, 'ANK', 'wartime occupation must NOT relocate capitalTerritoryId');
  assert.equal(Boolean(afterFall.territories.IST.isCapital), false, 'other cities must NOT become capital during war');
  assert.equal(Boolean(afterFall.territories.IZM.isCapital), false);

  // Weekly capital safety pass must also keep the occupied capital intact
  const weeklyCheck = ensureNationValidCapital(afterFall.nations.P, afterFall.territories);
  assert.equal(weeklyCheck.nation.capitalTerritoryId, 'ANK');
  assert.equal(weeklyCheck.territoriesChanged, null);

  // 2. Recapturing our own capital during war restores isCapital: true on ANK
  const recaptureSetup: Record<string, Territory> = {
    ...afterFall.territories,
    ANK: {
      ...afterFall.territories.ANK,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      siege: {
        territoryId: 'ANK',
        attackerId: 'P',
        defenderId: 'ENM',
        attackerTroops: 4000,
        attackerUnits: { infantry: 4000, armor: 0, airDrone: 0 },
        progress: 99,
        wallIntegrity: 20,
        startedTick: 8,
      },
    },
  };
  const afterRecapture = computeGameTick({
    tick: 9,
    hour: 4,
    hoursStep: 4,
    speed: 1,
    gameMode: 'STANDARD_2026',
    playerNationId: 'P',
    nations: afterFall.nations,
    territories: recaptureSetup,
    relations: afterFall.relations,
    wars: afterFall.wars,
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    diplomaticEnvoys: [],
    settings: DEFAULT_GAME_SETTINGS,
  });
  assert.equal(afterRecapture.territories.ANK.ownerId, 'P');
  assert.equal(afterRecapture.territories.ANK.isOccupied, false);
  assert.equal(afterRecapture.territories.ANK.isCapital, true, 'recapturing own capital must restore isCapital');
  assert.equal(afterRecapture.nations.P.capitalTerritoryId, 'ANK');

  // 3. White peace while ANK is occupied restores ANK with isCapital: true and keeps capitalTerritoryId = ANK
  const whitePeaceRes = resolvePeaceConferenceDomain({
    request: { warId: 'W_CAP', mode: 'WHITE_PEACE', demandedTerritoryIds: [] },
    playerNationId: 'P',
    tick: 12,
    gameMode: 'STANDARD_2026',
    nations: afterFall.nations,
    territories: afterFall.territories,
    relations: afterFall.relations,
    wars: [{ ...afterFall.wars[0], attackerWarScore: -60 }],
    newsEvents: [],
  });
  assert.equal(whitePeaceRes.territories?.ANK.ownerId, 'P');
  assert.equal(whitePeaceRes.territories?.ANK.isCapital, true, 'returning non-annexed capital in peace must restore isCapital');
  assert.equal(whitePeaceRes.nations?.P.capitalTerritoryId, 'ANK');

  // 4. Peace surrender permanently ceding occupied ANK relocates player capital to strongest remaining city (IST)
  const surrenderRes = resolvePeaceConferenceDomain({
    request: { warId: 'W_CAP', mode: 'SURRENDER', demandedTerritoryIds: [] },
    playerNationId: 'P',
    tick: 12,
    gameMode: 'STANDARD_2026',
    nations: afterFall.nations,
    territories: afterFall.territories,
    relations: afterFall.relations,
    wars: afterFall.wars,
    newsEvents: [],
  });
  assert.equal(surrenderRes.territories?.ANK.ownerId, 'ENM');
  assert.equal(surrenderRes.territories?.ANK.isOccupied, false);
  assert.equal(surrenderRes.nations?.P.capitalTerritoryId, 'IST', 'peace annexation of capital must relocate capital to strongest remaining city');
  assert.equal(surrenderRes.territories?.IST.isCapital, true);

  // 5. Enemy peace dictate permanently annexing ANK also relocates player capital in the treaty
  const dictateRes = applyEnemyPeaceDictateDomain({
    offer: {
      id: 'dict_cap',
      warId: 'W_CAP',
      winnerNationId: 'ENM',
      warName: 'Capital Test War',
      annexedTerritoryIds: ['ANK'],
      annexedTerritoryNames: ['Ankara'],
      playerRemainingProvincesAfter: 2,
      createdTick: 14,
      goldReparations: 200,
      vassalizePlayer: false,
    },
    playerNationId: 'P',
    tick: 14,
    gameMode: 'STANDARD_2026',
    nations: afterFall.nations,
    territories: afterFall.territories,
    relations: afterFall.relations,
    wars: afterFall.wars,
    movements: [],
    battles: [],
    newsEvents: [],
  });
  assert.equal(dictateRes.territories.ANK.ownerId, 'ENM');
  assert.equal(dictateRes.nations.P.capitalTerritoryId, 'IST');
  assert.equal(dictateRes.territories.IST.isCapital, true);
});

test('selectSmartAiPeaceTerritories expands contiguously along the frontier, smooths borders, and avoids isolated exclaves or partial capital sniping', () => {
  // Layout:
  //   WIN_1 (0,0) -- B1 (1,0) -- M1 (2,0) -- FAR_RICH (4,0)
  //   WIN_2 (0,1) -- B2 (1,1) -- CAP (2,1)
  //   B1 also borders WIN_2 (2 touches => corner/salient smoothing!)
  const territories: Record<string, Territory> = {
    FAR_RICH: makeProv('FAR_RICH', 'WIN', 0, ['M1'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 95,
      centroid: [4, 0],
    }),
    CAP: makeProv('CAP', 'WIN', 0, ['B2', 'M1'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      isCapital: true,
      baseGdp: 80,
      centroid: [2, 1],
    }),
    M1: makeProv('M1', 'WIN', 0, ['B1', 'CAP', 'FAR_RICH'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 40,
      centroid: [2, 0],
    }),
    B2: makeProv('B2', 'WIN', 0, ['WIN_2', 'B1', 'CAP'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 30,
      centroid: [1, 1],
    }),
    B1: makeProv('B1', 'WIN', 0, ['WIN_1', 'WIN_2', 'B2', 'M1'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 25,
      centroid: [1, 0],
    }),
    WIN_1: makeProv('WIN_1', 'WIN', 5000, ['B1', 'WIN_2'], { isCapital: true, centroid: [0, 0] }),
    WIN_2: makeProv('WIN_2', 'WIN', 2000, ['WIN_1', 'B1', 'B2'], { centroid: [0, 1] }),
  };

  // Partial peace taking 2 provinces: must pick B1 (touches 2 winner tiles) and B2 (completes smooth frontier),
  // NOT FAR_RICH (isolated inland exclave) and NOT CAP (loser capital)
  const picked2 = selectSmartAiPeaceTerritories({
    winnerId: 'WIN',
    loserId: 'LOS',
    loserCapitalId: 'CAP',
    territories,
    candidates: [territories.FAR_RICH, territories.CAP, territories.M1, territories.B2, territories.B1],
    maxProvinces: 2,
    allowFullAnnex: false,
  });
  assert.deepEqual(
    picked2.map((t) => t.id),
    ['B1', 'B2'],
    'partial peace must take smooth frontier border provinces instead of inland exclaves or capital'
  );

  // Taking 3 provinces expands contiguously to M1 (avoiding CAP while non-capital contiguous M1 exists)
  const picked3 = selectSmartAiPeaceTerritories({
    winnerId: 'WIN',
    loserId: 'LOS',
    loserCapitalId: 'CAP',
    territories,
    candidates: [territories.FAR_RICH, territories.CAP, territories.M1, territories.B2, territories.B1],
    maxProvinces: 3,
    allowFullAnnex: false,
  });
  assert.deepEqual(picked3.map((t) => t.id), ['B1', 'B2', 'M1']);

  // Overseas war (no land border with winner): starts at coastal beachhead and expands contiguously inland
  const overseas: Record<string, Territory> = {
    INLAND_RICH: makeProv('INLAND_RICH', 'WIN', 0, ['COAST'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      isCoastal: false,
      baseGdp: 95,
      centroid: [10, 0],
    }),
    INLAND_ISOLATED: makeProv('INLAND_ISOLATED', 'WIN', 0, [], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      isCoastal: false,
      baseGdp: 120,
      centroid: [15, 0],
    }),
    COAST: makeProv('COAST', 'WIN', 0, ['INLAND_RICH'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      isCoastal: true,
      baseGdp: 30,
      centroid: [9, 0],
    }),
    WIN_PORT: makeProv('WIN_PORT', 'WIN', 5000, [], {
      isCapital: true,
      isCoastal: true,
      centroid: [0, 0],
    }),
  };
  const overseasPick = selectSmartAiPeaceTerritories({
    winnerId: 'WIN',
    loserId: 'LOS',
    territories: overseas,
    candidates: [overseas.INLAND_ISOLATED, overseas.INLAND_RICH, overseas.COAST],
    maxProvinces: 2,
    allowFullAnnex: false,
  });
  assert.deepEqual(
    overseasPick.map((t) => t.id),
    ['COAST', 'INLAND_RICH'],
    'overseas peace must anchor on coastal beachhead and expand contiguously inland'
  );
});

test('AI-vs-AI peace settlement and AI-vs-Player dictate annex contiguous border provinces without scattered exclaves', () => {
  const nations = {
    WIN: mkFaz3Nation('WIN', { capitalTerritoryId: 'W_CAP', treasury: 3000, manpower: 5000 }),
    LOS: mkFaz3Nation('LOS', { capitalTerritoryId: 'L_CAP', treasury: 2000, manpower: 3000 }),
    OBS: mkFaz3Nation('OBS', { capitalTerritoryId: 'O_CAP', treasury: 2000, manpower: 3000 }),
  };

  // 10-province loser realm (9 occupied = 90% war balance; 1 unoccupied bridge L_BRIDGE separating
  // isolated rich inland enclave L_FAR from the border). Deliberately put L_FAR first in object keys
  // to prove map insertion order can never cause bordergore.
  const makeWorld = (): Record<string, Territory> => ({
    L_FAR: makeProv('L_FAR', 'WIN', 0, ['L_BRIDGE'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 95,
      centroid: [5, 0],
    }),
    L_BRIDGE: makeProv('L_BRIDGE', 'LOS', 1800, ['L_MID1', 'L_FAR'], {
      coreOwnerId: 'LOS',
      isOccupied: false,
      baseGdp: 30,
      centroid: [4, 0],
    }),
    L_CAP: makeProv('L_CAP', 'WIN', 0, ['L_MID2', 'L_DEEP2'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      isCapital: true,
      baseGdp: 85,
      centroid: [3, 2],
    }),
    L_DEEP1: makeProv('L_DEEP1', 'WIN', 0, ['L_MID1', 'L_DEEP2'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 60,
      centroid: [3, 0],
    }),
    L_DEEP2: makeProv('L_DEEP2', 'WIN', 0, ['L_MID2', 'L_DEEP1', 'L_CAP'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 55,
      centroid: [3, 1],
    }),
    L_MID1: makeProv('L_MID1', 'WIN', 0, ['L_B1', 'L_MID2', 'L_DEEP1', 'L_BRIDGE'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 42,
      centroid: [2, 0],
    }),
    L_MID2: makeProv('L_MID2', 'WIN', 0, ['L_B2', 'L_MID1', 'L_DEEP2', 'L_CAP'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 40,
      centroid: [2, 1],
    }),
    L_B3: makeProv('L_B3', 'WIN', 0, ['W_CAP', 'L_B2'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 24,
      centroid: [1, 2],
    }),
    L_B2: makeProv('L_B2', 'WIN', 0, ['W_CAP', 'L_B1', 'L_B3', 'L_MID2'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 28,
      centroid: [1, 1],
    }),
    L_B1: makeProv('L_B1', 'WIN', 0, ['W_CAP', 'L_B2', 'L_MID1'], {
      coreOwnerId: 'LOS',
      isOccupied: true,
      baseGdp: 26,
      centroid: [1, 0],
    }),
    W_CAP: makeProv('W_CAP', 'WIN', 8000, ['L_B1', 'L_B2', 'L_B3'], {
      isCapital: true,
      centroid: [0, 0],
    }),
    O_CAP: makeProv('O_CAP', 'OBS', 5000, [], { isCapital: true, centroid: [30, 30] }),
  });

  // 1. AI-vs-Player dictate: WIN holds 9/10 provinces (90% war balance), must annex contiguous frontier tiles only
  const dictateWar: ActiveWar = {
    id: 'W_DICT',
    name: 'Frontier War',
    attackerId: 'WIN',
    defenderId: 'LOS',
    attackers: ['WIN'],
    defenders: ['LOS'],
    attackerWarScore: 90,
    startedTick: 0,
    casualtiesAttacker: 400,
    casualtiesDefender: 3800,
  };
  const dictateOffer = buildEnemyPeaceDictateOffer({
    war: dictateWar,
    winnerNationId: 'WIN',
    playerNationId: 'LOS',
    nextTick: 40,
    nations,
    territories: makeWorld(),
    gameMode: 'STANDARD_2026',
  });
  assert.ok(dictateOffer, 'winning AI should build a peace dictate offer at 90% war balance');
  assert.ok(dictateOffer.annexedTerritoryIds.length >= 2, 'winning AI should annex border provinces');
  assert.ok(
    !dictateOffer.annexedTerritoryIds.includes('L_FAR'),
    `dictate must not annex disconnected inland exclave L_FAR while border tiles exist (got ${dictateOffer.annexedTerritoryIds.join(',')})`
  );
  assert.ok(
    dictateOffer.annexedTerritoryIds.every((id) => ['L_B1', 'L_B2', 'L_B3'].includes(id)),
    `dictate must annex contiguous border-connected frontier provinces first (got ${dictateOffer.annexedTerritoryIds.join(',')})`
  );

  // 2. AI-vs-AI settlement (OBS is player): WIN settles partial victory against LOS
  const aiWar: ActiveWar = {
    ...dictateWar,
    id: 'W_AIAI',
    startedTick: 0,
    attackerWarScore: 90,
  };
  const aiPeace = evaluateAiVsAiPeaceSettlement({
    actorId: 'WIN',
    playerNationId: 'OBS',
    nextTick: 180,
    nations,
    territories: makeWorld(),
    relations: {},
    wars: [aiWar],
    gameMode: 'STANDARD_2026',
  });
  assert.ok(aiPeace?.updatedTerritories, 'AI-vs-AI war should settle cleanly');
  const tAfter = aiPeace.updatedTerritories;
  assert.equal(
    tAfter.L_FAR.ownerId,
    'LOS',
    'AI-vs-AI peace must return isolated inland enclave L_FAR instead of creating bordergore'
  );
  const aiAnnexedFrontierCount = ['L_B1', 'L_B2', 'L_B3'].filter(
    (id) => tAfter[id].ownerId === 'WIN'
  ).length;
  assert.ok(
    aiAnnexedFrontierCount >= 2,
    `AI-vs-AI peace must annex contiguous border frontier provinces (annexed ${aiAnnexedFrontierCount})`
  );
});

