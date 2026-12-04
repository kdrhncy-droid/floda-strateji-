import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveBattle, ArmyMovement, Nation, Territory } from '../types/game';
import {
  REBEL_DEFENDER_ID,
  REBEL_RECAPTURE_UNREST,
  REBEL_SPREAD_UNREST_THRESHOLD,
  REBEL_TERRITORY_COLOR,
  computeRebelMilitiaSize,
} from './core/rebelHelpers';
import { evaluateRebelSuppressionAi } from './ai/rebelSuppressionAi';
import { evaluateWeeklyUnrestAndRebellions } from './aiAndRebellionEngine';
import { calculateNationEconomy } from './simulationEngine';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';
import { resolveTerritoryFillColor } from '../map/mapPolygonRenderer';

function mkTerr(id: string, overrides: Partial<Territory> = {}): Territory {
  return mkFaz3Territory(id, {
    ownerId: 'PLR',
    coreOwnerId: 'PLR',
    centroid: [30, 39],
    ...overrides,
  });
}

const INF = (n: number) => ({ infantry: n, armor: 0, airDrone: 0 });

test('Ülkesiz isyan: an uprising flags the province rebelHeld, keeps the legal owner and resurrects no state', () => {
  const nations: Record<string, Nation> = {
    PLR: mkFaz3Nation('PLR', { name: 'Osmanlı', capitalTerritoryId: 'CAP' }),
    OLD: mkFaz3Nation('OLD', { name: 'Eski Krallık', capitalTerritoryId: 'R', isEliminated: true }),
  };
  const territories: Record<string, Territory> = {
    CAP: mkTerr('CAP', { isCapital: true, neighbors: ['R'] }),
    R: mkTerr('R', {
      coreOwnerId: 'OLD', // non-core, formerly belonged to the eliminated OLD state
      unrest: 86,
      garrison: 0,
      units: INF(0),
      neighbors: ['CAP'],
      population: 1_000_000,
    }),
  };
  const before = JSON.stringify(nations);
  const res = evaluateWeeklyUnrestAndRebellions(territories, nations, 100, true, { roll: () => 0 });

  const r = res.updatedTerritories.R;
  assert.equal(r.rebelHeld, true, 'province must be flagged insurgent-held');
  assert.equal(r.ownerId, 'PLR', 'legal owner never changes');
  assert.equal(r.coreOwnerId, 'OLD');
  assert.equal(r.rebelHeldSinceTick, 100);
  assert.equal(r.isOccupied, false);
  const { initial } = computeRebelMilitiaSize(territories.R);
  assert.equal(r.garrison, initial);
  assert.ok(initial >= 4500 && initial <= 10000);
  assert.equal(r.units.infantry + r.units.armor, initial, 'rebel militia composition sums to its strength');
  assert.equal(res.rebellionEvents.length, 1);
  assert.equal(res.rebellionEvents[0].crushed, false);
  assert.equal(res.rebellionEvents[0].restoredOwnerId, 'PLR', 'no restored third state — the sovereign remains');
  assert.equal(JSON.stringify(nations), before, 'evaluateWeeklyUnrestAndRebellions never touches nations');
  assert.equal(nations.OLD.isEliminated, true, 'the long-dead core state is NOT resurrected');

  // Core provinces never rise up; occupied provinces wait for peace; strong garrisons crush on the spot
  const core = evaluateWeeklyUnrestAndRebellions(
    { ...territories, R: { ...territories.R, coreOwnerId: 'PLR' } },
    nations,
    100, true, { roll: () => 0 }
  );
  assert.equal(core.updatedTerritories.R.rebelHeld, undefined);
  const occupied = evaluateWeeklyUnrestAndRebellions(
    { ...territories, R: { ...territories.R, isOccupied: true } },
    nations,
    100, true, { roll: () => 0 }
  );
  assert.equal(occupied.updatedTerritories.R.rebelHeld, undefined);
  const crushed = evaluateWeeklyUnrestAndRebellions(
    { ...territories, R: { ...territories.R, garrison: 16000, units: INF(16000) } },
    nations,
    100, true, { roll: () => 0 }
  );
  assert.equal(crushed.updatedTerritories.R.rebelHeld, undefined);
  assert.equal(crushed.rebellionEvents[0].crushed, true);
});

test('Ülkesiz isyan: insurgents grow weekly and spread only into seething, weakly-held non-core neighbours', () => {
  const nations: Record<string, Nation> = { PLR: mkFaz3Nation('PLR') };
  const territories: Record<string, Territory> = {
    R: mkTerr('R', { rebelHeld: true, rebelHeldSinceTick: 1, coreOwnerId: 'OLD', garrison: 5000, units: INF(5000), neighbors: ['A', 'B', 'C', 'D'], population: 1_000_000 }),
    A: mkTerr('A', { coreOwnerId: 'OLD', unrest: 90, garrison: 0, units: INF(0), neighbors: ['R'] }), // spreads
    B: mkTerr('B', { coreOwnerId: 'OLD', unrest: 30, garrison: 3000, units: INF(3000), neighbors: ['R'] }), // calm -> no
    C: mkTerr('C', { unrest: 90, garrison: 3000, units: INF(3000), neighbors: ['R'] }), // core -> never
    D: mkTerr('D', { coreOwnerId: 'OLD', unrest: REBEL_SPREAD_UNREST_THRESHOLD + 5, garrison: 12000, units: INF(12000), neighbors: ['R'] }), // strong garrison keeps it down
  };
  const res = evaluateWeeklyUnrestAndRebellions(territories, nations, 190, true, { roll: (_owner, _id, _tick, kind) => kind === 'spread' ? 0 : 1 });
  assert.equal(res.updatedTerritories.A.rebelHeld, true, 'seething weak neighbour joins the uprising');
  assert.equal(res.updatedTerritories.B.rebelHeld, undefined);
  assert.equal(res.updatedTerritories.C.rebelHeld, undefined, 'core provinces never secede');
  assert.equal(res.updatedTerritories.D.rebelHeld, undefined, 'a 12k garrison prevents contagion');
  const spreadEv = res.rebellionEvents.find((e) => e.territoryId === 'A');
  assert.ok(spreadEv?.spread);
  const grown = res.updatedTerritories.R.garrison;
  assert.ok(grown > 5000 && grown <= computeRebelMilitiaSize(territories.R).cap, `militia grows weekly (${grown})`);

  // Rebels hold indefinitely: a 40-week-old uprising is still insurgent-held, no nation appears
  let current = res.updatedTerritories;
  for (let w = 0; w < 40; w++) current = evaluateWeeklyUnrestAndRebellions(current, nations, 50 + w).updatedTerritories;
  assert.equal(current.R.rebelHeld, true);
  assert.equal(current.A.rebelHeld, true);
  assert.equal(Object.keys(nations).length, 1);
});

test('Ülkesiz isyan: rebel-held provinces yield no tax/manpower to the sovereign and render in rebel slate', () => {
  const nation = mkFaz3Nation('PLR', { capitalTerritoryId: 'P1' });
  const base = mkTerr('P1', { isCapital: true, population: 800_000, baseGdp: 120, garrison: 2000, units: INF(2000) });
  const second = mkTerr('P2', { population: 600_000, baseGdp: 90, garrison: 2000, units: INF(2000), neighbors: ['P1'] });
  const calm = calculateNationEconomy(nation, { P1: base, P2: second }, { PLR: nation }, {}, [], [], 'EMPIRES_1440');
  const revolt = calculateNationEconomy(
    nation,
    { P1: base, P2: { ...second, rebelHeld: true, rebelHeldSinceTick: 3, garrison: 7000 } },
    { PLR: nation },
    {},
    [],
    [],
    'EMPIRES_1440'
  );
  assert.ok(revolt.taxIncome < calm.taxIncome, `tax must drop (${calm.taxIncome} → ${revolt.taxIncome})`);
  assert.ok(revolt.dailyManpower <= calm.dailyManpower, 'insurgents contribute no manpower either');

  const fillColor = resolveTerritoryFillColor({
    territory: { ...second, rebelHeld: true },
    mapMode: 'POLITICAL',
    nations: { PLR: nation },
    territories: { P1: base, P2: second },
    relations: {},
    wars: [],
    playerNationId: 'PLR',
    selectedTerritoryId: null,
  });
  assert.equal(fillColor, REBEL_TERRITORY_COLOR);
});

test('Seyrek isyan: weekly phase preserves garrison and does not create a war', () => {
  const nations: Record<string, Nation> = {
    PLR: mkFaz3Nation('PLR', { name: 'Osmanlı', capitalTerritoryId: 'CAP' }),
    BYZ: mkFaz3Nation('BYZ', { name: 'Bizans', capitalTerritoryId: 'B1' }),
  };
  const territories: Record<string, Territory> = {
    CAP: mkTerr('CAP', { isCapital: true, neighbors: ['R'], garrison: 20000, units: INF(20000) }),
    R: mkTerr('R', { coreOwnerId: 'BYZ', unrest: 88, garrison: 3000, units: INF(3000), neighbors: ['CAP'] }),
    B1: mkTerr('B1', { ownerId: 'BYZ', coreOwnerId: 'BYZ', neighbors: [] }),
  };
  // tick 6 + 24h → nextTick 7 → weekly phase runs
  const out = computeGameTick({
    tick: 6,
    hour: 8,
    hoursStep: 24,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: 'PLR',
    nations,
    territories,
    relations: { PLR_BYZ: { nationA: 'PLR', nationB: 'BYZ', score: 10, isAllied: false, allianceType: null, hasNonAggression: true, hasTradeAgreement: true, hasEmbargo: false, hasMilitaryAccess: false, truceUntilTick: 900 } },
    wars: [],
    battles: [],
    movements: [],
    seaArmies: [],
    newsEvents: [],
    settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
  });
  assert.notEqual(out.territories.R.rebelHeld, true);
  assert.ok(out.territories.R.unrest >= 88);
  assert.equal(out.territories.R.ownerId, 'PLR');
  assert.equal(out.wars.length, 0, 'barışsız: no suppression war object is created');
  assert.equal(out.relations.PLR_BYZ.truceUntilTick, 900, 'no truce is cleared');
  assert.deepEqual(Object.keys(out.nations).sort(), ['BYZ', 'PLR'], 'ülkesiz: no rebel nation appears');
  assert.ok(!out.toasts.some((t) => t.startsWith('İSYAN!')));
  assert.ok(!out.newsEvents.some((n) => n.title.startsWith('İSYAN')));
});

test('Ülkesiz isyan: the sovereign marching in opens a suppression siege; the province returns without war or peace', () => {
  const nations: Record<string, Nation> = {
    PLR: mkFaz3Nation('PLR', { name: 'Osmanlı', capitalTerritoryId: 'P1', manpower: 150000 }),
  };
  const territories: Record<string, Territory> = {
    P1: mkTerr('P1', { isCapital: true, neighbors: ['R'], garrison: 3000, units: INF(3000), centroid: [30, 39] }),
    R: mkTerr('R', {
      coreOwnerId: 'OLD',
      rebelHeld: true,
      rebelHeldSinceTick: 2,
      garrison: 5000,
      units: INF(5000),
      unrest: 60,
      neighbors: ['P1'],
      centroid: [30.3, 39],
      buildings: { factory: 0, barracks: 0, fortress: 1, university: 0, tradeHub: 0, supplyDepot: 0 },
    }),
  };
  const march: ArmyMovement = {
    id: 'mv_suppress',
    ownerId: 'PLR',
    fromTerritoryId: 'P1',
    toTerritoryId: 'R',
    troops: 20000,
    units: { infantry: 16000, armor: 3000, airDrone: 1000 },
    progress: 0,
    isAttack: true,
  };
  let currentTerr = territories;
  let currentMovements: ArmyMovement[] = [march];
  let currentBattles: ActiveBattle[] = [];
  let siegeSeen = false;
  let recaptured = false;
  const toasts: string[] = [];
  let weekGrew = 0;

  for (let i = 0; i < 60 && !recaptured; i++) {
    const out = computeGameTick({
      tick: 20 + i,
      hour: 8,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'PLR',
      nations,
      territories: currentTerr,
      relations: {},
      wars: [],
      battles: currentBattles,
      movements: currentMovements,
      seaArmies: [],
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
    });
    currentTerr = out.territories;
    currentMovements = out.movements;
    currentBattles = out.battles;
    toasts.push(...out.toasts);
    const r = out.territories.R;
    if (r.siege?.defenderId === REBEL_DEFENDER_ID) siegeSeen = true;
    if (out.battles.some((b) => b.territoryId === 'R' && b.defenderId === REBEL_DEFENDER_ID)) siegeSeen = true;
    if (!r.rebelHeld) recaptured = true;
    assert.equal(out.wars.length, 0, 'suppression never creates a war');
  }

  assert.ok(siegeSeen, 'arrival must open a suppression siege / battle against the insurgents');
  assert.ok(recaptured, 'the 20k royal army must eventually crush the 5k militia');
  const r = currentTerr.R;
  assert.equal(r.rebelHeld, undefined);
  assert.equal(r.rebelHeldSinceTick, undefined);
  assert.equal(r.ownerId, 'PLR', 'province returns to its legal owner');
  assert.equal(r.isOccupied, false, 'recapturing own soil is not an occupation');
  assert.ok(r.unrest >= REBEL_RECAPTURE_UNREST - 5 && r.unrest <= REBEL_RECAPTURE_UNREST + 8, `post-recapture unrest near ${REBEL_RECAPTURE_UNREST} (got ${r.unrest})`);
  assert.ok(r.garrison >= 8000, `survivors garrison the retaken province (got ${r.garrison})`);
  assert.ok(toasts.some((t) => t.startsWith('İsyan Bastırıldı')), toasts.join(' | '));
  assert.ok(!toasts.some((t) => t.includes('ele geçirildi')), 'no conquest toast for an internal uprising');
  void weekGrew;
});

test('Ülkesiz isyan: AI sovereigns dispatch a garrison to retake rebel-held provinces on their own', () => {
  const nations: Record<string, Nation> = {
    PLR: mkFaz3Nation('PLR', { name: 'Osmanlı', capitalTerritoryId: 'P1' }),
    BYZ: mkFaz3Nation('BYZ', { name: 'Bizans', capitalTerritoryId: 'BS' }),
  };
  const territories: Record<string, Territory> = {
    P1: mkTerr('P1', { neighbors: ['BS'] }),
    BS: mkTerr('BS', { ownerId: 'BYZ', coreOwnerId: 'BYZ', isCapital: true, neighbors: ['RB'], garrison: 30000, units: INF(30000), centroid: [31, 39] }),
    RB: mkTerr('RB', { ownerId: 'BYZ', coreOwnerId: 'OLD', rebelHeld: true, garrison: 5000, units: INF(5000), neighbors: ['BS'], centroid: [31.3, 39] }),
  };
  const res = evaluateRebelSuppressionAi({
    nextTick: 14,
    humanNationIds: ['PLR'],
    nations,
    territories,
    relations: {},
    wars: [],
    movements: [],
    battles: [],
  });
  assert.ok(res, 'AI must react');
  assert.equal(res!.newMovements.length, 1);
  const mv = res!.newMovements[0];
  assert.equal(mv.ownerId, 'BYZ');
  assert.equal(mv.fromTerritoryId, 'BS');
  assert.equal(mv.toTerritoryId, 'RB');
  assert.equal(mv.finalDestinationId, 'RB');
  assert.equal(mv.isAttack, true);
  assert.ok(mv.troops >= 5000 * 1.45 + 1500, `expedition must outmatch the militia (got ${mv.troops})`);
  assert.ok(res!.updatedTerritories.BS.garrison < 30000, 'donor garrison pays for the expedition');
  assert.ok(res!.updatedTerritories.BS.garrison >= 1500);

  // The player's own uprising is never handled by the AI dispatcher
  const playerRes = evaluateRebelSuppressionAi({
    nextTick: 14,
    humanNationIds: ['PLR'],
    nations,
    territories: { ...territories, RB: { ...territories.RB, ownerId: 'PLR' } },
    relations: {},
    wars: [],
    movements: [],
    battles: [],
  });
  assert.equal(playerRes, null);
});

test('Oto Yapay Zekâ (evaluatePlayerAiCommander) attacks and stops rebellions even during peacetime and over multiple hops', async () => {
  const { evaluatePlayerAiCommander } = await import('./playerAiCommander');
  const nations: Record<string, Nation> = {
    PLR: mkFaz3Nation('PLR', { name: 'Osmanlı', capitalTerritoryId: 'CAP', manpower: 100000 }),
  };
  // CAP (18k army) -> MID (empty) -> REB (5k rebelHeld militia), no wars!
  const territories: Record<string, Territory> = {
    CAP: mkTerr('CAP', {
      isCapital: true,
      garrison: 18000,
      units: INF(18000),
      neighbors: ['MID'],
      centroid: [29.0, 41.0],
    }),
    MID: mkTerr('MID', {
      garrison: 0,
      units: INF(0),
      neighbors: ['CAP', 'REB'],
      centroid: [30.0, 41.0],
    }),
    REB: mkTerr('REB', {
      coreOwnerId: 'OLD',
      rebelHeld: true,
      rebelHeldSinceTick: 10,
      garrison: 5000,
      units: INF(5000),
      unrest: 60,
      neighbors: ['MID'],
      centroid: [31.0, 41.0],
    }),
  };

  const res = evaluatePlayerAiCommander({
    tick: 15,
    playerNationId: 'PLR',
    stance: 'BALANCED',
    nations,
    territories,
    relations: {},
    wars: [],
    movements: [],
  });
  assert.ok(res, 'Auto-AI must mobilize during peacetime when a rebellion exists');
  assert.equal(res!.newMovements.length, 1);
  const mv = res!.newMovements[0];
  assert.equal(mv.fromTerritoryId, 'CAP');
  assert.equal(mv.toTerritoryId, 'MID');
  assert.equal(mv.finalDestinationId, 'REB');
  assert.deepEqual(mv.routeQueue, ['REB']);
  assert.equal(mv.troops, 18000);

  // Simulate daily ticks until the Auto-AI expedition arrives and finishes crushing the rebels
  let curTerr = res!.updatedTerritories;
  let curMoves = res!.newMovements;
  let curBattles: ActiveBattle[] = [];
  for (let d = 0; d < 60 && curTerr.REB.rebelHeld; d++) {
    const out = computeGameTick({
      tick: 16 + d,
      hour: 8,
      hoursStep: 24,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: 'PLR',
      aiCommanderEnabled: true,
      nations,
      territories: curTerr,
      relations: {},
      wars: [],
      battles: curBattles,
      movements: curMoves,
      seaArmies: [],
      newsEvents: [],
      settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
    });
    curTerr = out.territories;
    curMoves = out.movements;
    curBattles = out.battles;
  }
  assert.equal(curTerr.REB.rebelHeld, undefined, 'Auto-AI expedition must recapture the rebel-held province');
});

test('toggleAiCommander immediately dispatches rebel suppression during peacetime if player has a rebellion', async () => {
  const { useGameStore } = await import('../store/useGameStore');
  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();

  // Disable Auto-AI, pick two adjacent player provinces: anchor garrison in one, flag the neighbor as rebelHeld
  const s0 = useGameStore.getState();
  const capId = s0.nations['792'].capitalTerritoryId;
  const cap = s0.territories[capId];
  const adjId = cap.neighbors.find((nId) => s0.territories[nId]?.ownerId === '792');
  assert.ok(adjId, 'Player capital must have an adjacent owned territory');

  useGameStore.setState((s) => ({
    aiCommanderEnabled: false,
    wars: [],
    movements: [],
    territories: {
      ...s.territories,
      [capId]: {
        ...s.territories[capId],
        garrison: 22000,
        units: INF(22000),
      },
      [adjId!]: {
        ...s.territories[adjId!],
        rebelHeld: true,
        rebelHeldSinceTick: s.tick,
        garrison: 5000,
        units: INF(5000),
      },
    },
  }));

  useGameStore.getState().toggleAiCommander();
  const after = useGameStore.getState();
  assert.equal(after.aiCommanderEnabled, true);
  assert.ok(
    after.movements.some(
      (m) => m.ownerId === '792' && (m.finalDestinationId === adjId || m.toTerritoryId === adjId)
    ),
    'Enabling Auto-AI during peacetime must immediately launch rebel suppression movement'
  );
});


test('disabled rebellions do not grow or spread existing rebel provinces', () => {
  const rebel = mkTerr('R', { rebelHeld: true, coreOwnerId: 'BYZ', garrison: 1000, units: INF(1000), neighbors: ['N'] });
  const neighbor = mkTerr('N', { coreOwnerId: 'BYZ', unrest: 99, garrison: 100, units: INF(100), neighbors: ['R'] });
  const result = evaluateWeeklyUnrestAndRebellions({ R: rebel, N: neighbor }, { PLR: mkFaz3Nation('PLR') }, 7, false);
  assert.equal(result.updatedTerritories.R.garrison, 1000);
  assert.equal(result.updatedTerritories.R.rebelHeld, true);
  assert.notEqual(result.updatedTerritories.N.rebelHeld, true);
  assert.equal(result.rebellionEvents.length, 0);
});

test('rare rebellion respects threshold, probability, deterministic order, cooldown, saves, and never deletes small or stationed armies', async () => {
  const { rebellionRoll } = await import('./ai/rebellionEngine');
  const nation = mkFaz3Nation('PLR');
  const empty = (id: string) => mkTerr(id, { coreOwnerId: 'OLD', unrest: 90, garrison: 0, units: INF(0), neighbors: [] });
  const territories = { A: empty('A'), B: empty('B') };
  const forced = { roll: () => 0 };
  const never = { roll: () => 0.005 };
  assert.equal(evaluateWeeklyUnrestAndRebellions(territories, { PLR: nation }, 7, true, never).rebellionEvents.length, 0);
  const first = evaluateWeeklyUnrestAndRebellions(territories, { PLR: nation }, 7, true, forced);
  assert.equal(first.rebellionEvents.length, 1);
  assert.equal(first.rebellionEvents[0].territoryId, 'A');
  assert.equal(first.updatedTerritories.A.lastRebellionTick, 7);
  const saved = JSON.parse(JSON.stringify(first.updatedTerritories));
  const later = evaluateWeeklyUnrestAndRebellions(saved, { PLR: nation }, 7 + 179, true, forced);
  assert.equal(later.rebellionEvents.length, 0);
  const after = evaluateWeeklyUnrestAndRebellions(saved, { PLR: nation }, 7 + 180, true, forced);
  assert.equal(after.rebellionEvents.length, 1);
  assert.equal(after.rebellionEvents[0].territoryId, 'B');
  const protectedTerr = mkTerr('C', { coreOwnerId: 'OLD', unrest: 90, garrison: 700, units: INF(700) });
  const protectedResult = evaluateWeeklyUnrestAndRebellions({ C: protectedTerr }, { PLR: nation }, 300, true, forced);
  assert.equal(protectedResult.updatedTerritories.C.garrison, 700);
  assert.equal(protectedResult.rebellionEvents.length, 0);
  const ally = { id: 's', ownerId: 'ALLY', troops: 700, units: INF(700) };
  assert.equal(evaluateWeeklyUnrestAndRebellions({ C: { ...empty('C'), stationedArmies: [ally] } }, { PLR: nation }, 300, true, forced).rebellionEvents.length, 0);
  assert.equal(evaluateWeeklyUnrestAndRebellions({ C: empty('C') }, { PLR: nation }, 300, true, { ...forced, battleTerritoryIds: new Set(['C']) }).rebellionEvents.length, 0);
  assert.equal(evaluateWeeklyUnrestAndRebellions({ C: { ...empty('C'), unrest: 60 } }, { PLR: nation }, 300, true, forced).rebellionEvents.length, 0);
  assert.equal(rebellionRoll('PLR', 'A', 7, 'uprising'), rebellionRoll('PLR', 'A', 7, 'uprising'));
  assert.notEqual(rebellionRoll('PLR', 'A', 7, 'uprising'), rebellionRoll('PLR', 'A', 14, 'uprising'));
  const ordered = evaluateWeeklyUnrestAndRebellions(territories, { PLR: nation }, 700);
  const reversed = evaluateWeeklyUnrestAndRebellions({ B: territories.B, A: territories.A }, { PLR: nation }, 700);
  assert.deepEqual(ordered.rebellionEvents, reversed.rebellionEvents);
});
