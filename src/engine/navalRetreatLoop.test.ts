import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOffshorePortAnchor,
  getTotalShipCount,
  resolveNavalBattleDay,
} from './navalFleetEngine';
import { returnNavalFleetToHomePortDomain } from './actions/navalFleetActions';
import {
  NAVAL_ENGAGEMENT_RANGE_DEG,
  NAVAL_SAFE_RETREAT_CLEARANCE_DEG,
  isFleetProtectedFromNavalEngagement,
  planDefeatedFleetRetreat,
} from './tick/navalRetreatHelper';
import { computeGameTick } from './tickEngine';
import { initializeWorld2026 } from './worldBuilder';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { ActiveNavalBattle, ActiveWar, NavalFleet } from '../types/game';
import { sphericalDegDist } from './pathfindingEngine';

test('defeated Ottoman fleet near enemy Mamluk fleet retreats to a safe port outside 5.2° range and does NOT re-enter combat loop on subsequent ticks', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');

  // Find a Mediterranean Ottoman coastal territory (or fallback to any coastal territory owned by '792')
  const ottomanCoastal = Object.values(bundle.territories).filter(
    (t) => t.ownerId === '792' && t.isCoastal
  );
  assert.ok(ottomanCoastal.length >= 2, 'Ottomans should have multiple coastal ports');

  // Pick a southern coast port (lowest latitude) to simulate the Mediterranean border with Mamluks
  const sortedByLat = [...ottomanCoastal].sort((a, b) => a.centroid[1] - b.centroid[1]);
  const medPort = sortedByLat[0];
  const medAnchor = computeOffshorePortAnchor(medPort, bundle.territories);

  // Find Mamluk / Egyptian rival id (or any non-792 nation)
  const mamlukId =
    Object.keys(bundle.nations).find((id) => id === '818') ||
    Object.keys(bundle.nations).find((id) => id !== '792')!;

  const war: ActiveWar = {
    id: 'war_ott_mam_naval',
    name: 'Osmanlı-Memlük Deniz Savaşı',
    attackerId: mamlukId,
    defenderId: '792',
    attackers: [mamlukId],
    defenders: ['792'],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  // Mamluk armada right off the Ottoman Mediterranean home port (within 0.4° of medAnchor)
  const mamlukFleet: NavalFleet = {
    id: 'fleet_mamluk_med',
    ownerId: mamlukId,
    name: 'Memlük Akdeniz Donanması',
    coords: [medAnchor[0] + 0.25, medAnchor[1] - 0.15],
    homePortTerritoryId: medPort.id,
    eraTier: 1,
    ships: { heavy: 4, ranged: 3, fast: 2 },
    morale: 95,
    hpPct: 95,
  };

  // Outnumbered Ottoman fleet at the same Mediterranean spot whose morale is about to collapse
  const ottomanFleet: NavalFleet = {
    id: 'fleet_ottoman_med',
    ownerId: '792',
    name: 'Osmanlı Akdeniz Donanması',
    coords: [...medAnchor] as [number, number],
    homePortTerritoryId: medPort.id,
    eraTier: 1,
    ships: { heavy: 1, ranged: 1, fast: 1 },
    morale: 10, // Will drop <= 8 on day wrap and trigger retreat!
    hpPct: 60,
  };

  const activeBattle: ActiveNavalBattle = {
    id: 'nb_med_loop_test',
    seaZoneName: 'Doğu Akdeniz',
    coords: [...medAnchor] as [number, number],
    attackerId: mamlukId,
    defenderId: '792',
    attackerFleetId: mamlukFleet.id,
    defenderFleetId: ottomanFleet.id,
    attackerShips: { ...mamlukFleet.ships },
    defenderShips: { ...ottomanFleet.ships },
    attackerInitialShips: getTotalShipCount(mamlukFleet.ships),
    defenderInitialShips: getTotalShipCount(ottomanFleet.ships),
    attackerEraTier: mamlukFleet.eraTier,
    defenderEraTier: ottomanFleet.eraTier,
    attackerMorale: mamlukFleet.morale,
    defenderMorale: ottomanFleet.morale,
    attackerDamageCarry: 20,
    defenderDamageCarry: 5,
    round: 1,
    startedTick: 1,
  };

  // Step 1: Run day wrap tick (hour 20 -> +6 = 26 -> wraps to 2, resolving the daily naval battle)
  let tickState = computeGameTick({
    tick: 10,
    hour: 20,
    hoursStep: 6,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: '792',
    nations: bundle.nations,
    territories: bundle.territories,
    relations: bundle.relations,
    wars: [war],
    battles: [],
    movements: [],
    seaArmies: [],
    navalFleets: [mamlukFleet, ottomanFleet],
    navalBattles: [activeBattle],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  // The battle must have ended with Mamluk victory and Ottoman retreat
  assert.equal(
    tickState.navalBattles.length,
    0,
    'Active naval battle should finish when Ottoman morale drops <= 8'
  );

  const retreatingOttoman = tickState.navalFleets.find((f) => f.id === ottomanFleet.id);
  assert.ok(retreatingOttoman, 'Ottoman fleet with 2-3 surviving ships should still exist and retreat');
  assert.equal(retreatingOttoman.isRetreating, true, 'Defeated fleet must be marked isRetreating=true');
  assert.ok(
    (retreatingOttoman.retreatImmunityUntilTick ?? 0) > 11,
    'Defeated fleet must receive retreat immunity ticks'
  );
  assert.ok(
    retreatingOttoman.movingToCoords,
    'Defeated fleet must have a valid retreat movement target'
  );
  assert.ok(
    isFleetProtectedFromNavalEngagement(retreatingOttoman, 11),
    'Retreating fleet must be protected from immediate re-engagement'
  );

  // Verify that planDefeatedFleetRetreat did NOT pick a port right under the Mamluk guns
  const chosenHomePort = bundle.territories[retreatingOttoman.homePortTerritoryId];
  if (chosenHomePort && chosenHomePort.id !== medPort.id) {
    const newHomeAnchor = computeOffshorePortAnchor(chosenHomePort, bundle.territories);
    const distFromMamluk = sphericalDegDist(newHomeAnchor, mamlukFleet.coords);
    assert.ok(
      distFromMamluk >= NAVAL_SAFE_RETREAT_CLEARANCE_DEG,
      `Selected retreat port (${chosenHomePort.name}) should be >= ${NAVAL_SAFE_RETREAT_CLEARANCE_DEG}° from Mamluk fleet (got ${distFromMamluk.toFixed(2)}°)`
    );
  }

  // Step 2: Run 6 consecutive ticks while Ottoman fleet is sailing out of the 4.2° engagement zone.
  // Before the fix, the very first tick after defeat re-created an ActiveNavalBattle and froze the fleet!
  const startCoords: [number, number] = [...retreatingOttoman.coords];
  let currentTick = 11;
  let currentHour = 2;
  let currentFleets = tickState.navalFleets;
  let currentBattles = tickState.navalBattles;

  for (let i = 0; i < 6; i++) {
    const next = computeGameTick({
      tick: currentTick,
      hour: currentHour,
      hoursStep: 6,
      speed: 1,
      gameMode: 'EMPIRES_1440',
      playerNationId: '792',
      nations: bundle.nations,
      territories: bundle.territories,
      relations: bundle.relations,
      wars: [war],
      battles: [],
      movements: [],
      seaArmies: [],
      navalFleets: currentFleets,
      navalBattles: currentBattles,
      newsEvents: [],
      settings: DEFAULT_GAME_SETTINGS,
    });
    currentTick = next.nextTick;
    currentHour = next.nextHour;
    currentFleets = next.navalFleets;
    currentBattles = next.navalBattles;

    assert.equal(
      currentBattles.length,
      0,
      `Retreating fleet must NOT get re-locked into a naval battle on tick ${currentTick}`
    );
  }

  const movedOttoman = currentFleets.find((f) => f.id === ottomanFleet.id);
  assert.ok(movedOttoman, 'Ottoman fleet should still exist after retreating');
  const distanceMoved = sphericalDegDist(startCoords, movedOttoman.coords);
  assert.ok(
    distanceMoved > 0.8,
    `Retreating fleet must physically move away instead of freezing in place (moved ${distanceMoved.toFixed(2)}°)`
  );
});

test('open-water retreat fallback works when all owned coastal ports are blockaded within 5.2° of the victor', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const oneCoastal = Object.values(bundle.territories).find(
    (t) => t.ownerId === '792' && t.isCoastal
  )!;
  const singlePortTerritories = {
    [oneCoastal.id]: oneCoastal,
  };
  const anchor = computeOffshorePortAnchor(oneCoastal, singlePortTerritories);

  const loserFleet: NavalFleet = {
    id: 'loser_single_port',
    ownerId: '792',
    name: 'Tek Limanlı Donanma',
    coords: [...anchor] as [number, number],
    homePortTerritoryId: oneCoastal.id,
    eraTier: 0,
    ships: { heavy: 1, ranged: 1, fast: 0 },
    morale: 6,
    hpPct: 50,
  };

  const winnerCoords: [number, number] = [anchor[0] + 0.3, anchor[1] - 0.2];
  const retreated = planDefeatedFleetRetreat({
    loserFleet,
    winnerCoords,
    nextTick: 20,
    territories: singlePortTerritories,
    nations: bundle.nations,
    relations: bundle.relations,
    wars: [],
  });

  assert.equal(retreated.isRetreating, true);
  assert.ok(retreated.movingToCoords, 'Must compute an open-water escape waypoint');
  const finalTarget =
    retreated.seaWaypoints && retreated.seaWaypoints.length > 0
      ? retreated.seaWaypoints[retreated.seaWaypoints.length - 1]
      : retreated.movingToCoords!;
  const escapeDist = sphericalDegDist(finalTarget, winnerCoords);
  assert.ok(
    escapeDist > NAVAL_ENGAGEMENT_RANGE_DEG,
    `Open-water retreat destination must be outside engagement range (${escapeDist.toFixed(2)}°)`
  );
});

test('lone 1-ship fleet routed by an overwhelming enemy fleet or with >= 45% hull damage sinks completely instead of looping at 1 ship', () => {
  const strongMamluk: NavalFleet = {
    id: 'mamluk_armada',
    ownerId: '818',
    name: 'Memlük Armada',
    coords: [30.5, 35.8],
    homePortTerritoryId: '818_1',
    eraTier: 1,
    ships: { heavy: 3, ranged: 2, fast: 2 },
    morale: 100,
    hpPct: 100,
  };

  const loneOttomanShip: NavalFleet = {
    id: 'ottoman_last_ship',
    ownerId: '792',
    name: 'Son Osmanlı Kadırgası',
    coords: [30.6, 35.85],
    homePortTerritoryId: '792_1',
    eraTier: 0,
    ships: { heavy: 0, ranged: 0, fast: 1 }, // Only 1 ship left!
    morale: 11, // Morale will drop <= 8 on this battle day
    hpPct: 40,
  };

  const battle: ActiveNavalBattle = {
    id: 'nb_last_ship',
    seaZoneName: 'Doğu Akdeniz',
    coords: [30.55, 35.82],
    attackerId: '818',
    defenderId: '792',
    attackerFleetId: strongMamluk.id,
    defenderFleetId: loneOttomanShip.id,
    attackerShips: { ...strongMamluk.ships },
    defenderShips: { ...loneOttomanShip.ships },
    attackerInitialShips: 7,
    defenderInitialShips: 1,
    attackerEraTier: strongMamluk.eraTier,
    defenderEraTier: loneOttomanShip.eraTier,
    attackerMorale: strongMamluk.morale,
    defenderMorale: loneOttomanShip.morale,
    attackerDamageCarry: 0,
    defenderDamageCarry: 0,
    round: 1,
    startedTick: 1,
  };

  const res = resolveNavalBattleDay({
    battle,
    attNavalBonus: 1,
    defNavalBonus: 1,
  });

  assert.equal(res.finished, true);
  assert.equal(res.winnerSide, 'ATTACKER');
  assert.equal(
    getTotalShipCount(res.updatedBattle.defenderShips),
    0,
    'Lone 1-ship fleet collapsing against an overwhelming fleet must be sunk (0 ships remaining), not immortal at 1 ship'
  );
  assert.equal(res.defSunkToday, 1);
});

test('manual returnNavalFleetToHomePortDomain during an active naval battle breaks off combat and grants retreat immunity', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const ottomanCoastal = Object.values(bundle.territories).filter(
    (t) => t.ownerId === '792' && t.isCoastal
  );
  const sortedByLat = [...ottomanCoastal].sort((a, b) => a.centroid[1] - b.centroid[1]);
  const medPort = sortedByLat[0];
  const medAnchor = computeOffshorePortAnchor(medPort, bundle.territories);

  const war: ActiveWar = {
    id: 'war_manual_retreat',
    name: 'Deniz Çekilme Testi',
    attackerId: '818',
    defenderId: '792',
    attackers: ['818'],
    defenders: ['792'],
    startedTick: 0,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const enemyFleet: NavalFleet = {
    id: 'enemy_blockader',
    ownerId: '818',
    name: 'Memlük Filosu',
    coords: [medAnchor[0] + 0.2, medAnchor[1] - 0.1],
    homePortTerritoryId: medPort.id,
    eraTier: 1,
    ships: { heavy: 3, ranged: 2, fast: 1 },
    morale: 100,
    hpPct: 100,
  };

  const playerFleet: NavalFleet = {
    id: 'player_engaged_fleet',
    ownerId: '792',
    name: 'Osmanlı Filosu',
    coords: [...medAnchor] as [number, number],
    homePortTerritoryId: medPort.id,
    eraTier: 1,
    ships: { heavy: 1, ranged: 1, fast: 1 },
    morale: 45,
    hpPct: 70,
  };

  const activeBattle: ActiveNavalBattle = {
    id: 'nb_manual_disengage',
    seaZoneName: 'Doğu Akdeniz',
    coords: [...medAnchor] as [number, number],
    attackerId: '818',
    defenderId: '792',
    attackerFleetId: enemyFleet.id,
    defenderFleetId: playerFleet.id,
    attackerShips: { ...enemyFleet.ships },
    defenderShips: { ...playerFleet.ships },
    attackerInitialShips: 6,
    defenderInitialShips: 3,
    attackerEraTier: enemyFleet.eraTier,
    defenderEraTier: playerFleet.eraTier,
    attackerMorale: enemyFleet.morale,
    defenderMorale: playerFleet.morale,
    attackerDamageCarry: 0,
    defenderDamageCarry: 0,
    round: 1,
    startedTick: 5,
  };

  const patch = returnNavalFleetToHomePortDomain({
    fleetId: playerFleet.id,
    territories: bundle.territories,
    nations: bundle.nations,
    relations: bundle.relations,
    wars: [war],
    navalFleets: [enemyFleet, playerFleet],
    navalBattles: [activeBattle],
    tick: 15,
    playerNationId: '792',
    speed: 1,
  });

  assert.ok(patch.navalFleets, 'Should return updated navalFleets');
  assert.equal(
    patch.navalBattles?.length,
    0,
    'Ordering a fleet to return to port must remove its active naval battle so it is not frozen'
  );

  const updatedPlayerFleet = patch.navalFleets!.find((f) => f.id === playerFleet.id)!;
  assert.equal(updatedPlayerFleet.isRetreating, true);
  assert.ok((updatedPlayerFleet.retreatImmunityUntilTick ?? 0) > 15);
  assert.ok(updatedPlayerFleet.movingToCoords, 'Fleet must be moving toward a safe port');
});
