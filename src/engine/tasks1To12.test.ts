import test from 'node:test';
import assert from 'node:assert/strict';
import { useGameStore } from '../store/useGameStore';
import { syncMovementTweens } from '../map/armyInterpolation';
import { computeGameTick } from './tickEngine';
import {
  evacuateInvalidStationedArmies,
  getStationedArmyForOwner,
  stationArmyInTerritory,
} from './core/stationedArmyHelpers';
import { executeArmyMoveDomain } from './actions/armyMovementActions';
import { evaluateWartimeAiOperations } from './ai/aiWartimeOperations';
import {
  applyEnemyPeaceDictateDomain,
  buildEnemyPeaceDictateOffer,
} from './ai/aiPeaceSettlements';
import { relationKey } from './simulationEngine';
import { sound } from '../utils/soundEngine';
import { ActiveWar, ArmyMovement } from '../types/game';

function createFresh1440State() {
  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().selectPlayerNation('792');
  useGameStore.getState().startNewGame();
  return useGameStore.getState();
}

test('Task 4: Background build cues never vibrate and stay muted at high speed', () => {
  let vibrateCalls = 0;
  const prevNav = (globalThis as Record<string, unknown>).navigator;
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      vibrate: () => {
        vibrateCalls += 1;
        return true;
      },
    },
    configurable: true,
    writable: true,
  });

  try {
    sound.setVolumes(100, 100);
    sound.playBuild();
    sound.playTickCues(['BUILD'], 1);
    sound.playTickCues(['BUILD'], 4);
    assert.equal(
      vibrateCalls,
      0,
      'Build completion cues must never trigger device vibration'
    );
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      value: prevNav,
      configurable: true,
      writable: true,
    });
  }
});

test('Task 9: Multi-hop army tween resets fromProgress to 0 on leg change and distance-normalizes march speed', () => {
  const init = createFresh1440State();
  const owned = Object.values(init.territories).filter(
    (t) => t.ownerId === '792' && t.neighbors.length >= 1
  );
  const start = owned[0];
  const midId =
    start.neighbors.find((id) => init.territories[id]?.ownerId === '792') ||
    start.neighbors[0];
  const mid = init.territories[midId];
  const endId =
    mid.neighbors.find((id) => id !== start.id && init.territories[id]) ||
    start.id;

  // 1. Tween reset check on leg transition
  const tweenMap = new Map();
  const leg1: ArmyMovement = {
    id: 'mv_hop_test',
    ownerId: '792',
    fromTerritoryId: start.id,
    toTerritoryId: mid.id,
    troops: 2500,
    units: { infantry: 2000, armor: 400, airDrone: 100 },
    progress: 92,
    isAttack: false,
    routeQueue: [endId],
  };
  syncMovementTweens(tweenMap, [leg1], 1, 1000);
  const leg2: ArmyMovement = {
    ...leg1,
    fromTerritoryId: mid.id,
    toTerritoryId: endId,
    progress: 2,
    routeQueue: [],
  };
  syncMovementTweens(tweenMap, [leg2], 1, 1400);
  const tweenState = tweenMap.get('mv_hop_test');
  assert.ok(tweenState, 'Tween state must exist after leg switch');
  assert.equal(
    tweenState.fromProgress,
    0,
    'fromProgress must reset to 0 when army transitions to next hop'
  );
  assert.equal(tweenState.fromTerritoryId, mid.id);
  assert.equal(tweenState.toTerritoryId, endId);

  // 2. Distance normalization check: short hop advances more progress per tick than very long hop
  const shortTarget = {
    ...mid,
    centroid: [start.centroid[0] + 1.0, start.centroid[1]] as [number, number],
  };
  const longTarget = {
    ...init.territories[endId],
    id: 'long_test_prov',
    ownerId: '792',
    centroid: [start.centroid[0] + 12.0, start.centroid[1]] as [number, number],
  };
  const territories = {
    ...init.territories,
    [mid.id]: shortTarget,
    [longTarget.id]: longTarget,
  };
  const tickOut = computeGameTick({
    tick: init.tick,
    hour: 0,
    hoursStep: 4,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'NORMAL',
    playerNationId: '792',
    territories,
    nations: init.nations,
    relations: init.relations,
    wars: [],
    movements: [
      {
        id: 'mv_short',
        ownerId: '792',
        fromTerritoryId: start.id,
        toTerritoryId: mid.id,
        troops: 1500,
        units: { infantry: 1500, armor: 0, airDrone: 0 },
        progress: 0,
        isAttack: false,
      },
      {
        id: 'mv_long',
        ownerId: '792',
        fromTerritoryId: start.id,
        toTerritoryId: longTarget.id,
        troops: 1500,
        units: { infantry: 1500, armor: 0, airDrone: 0 },
        progress: 0,
        isAttack: false,
      },
    ],
    seaArmies: [],
    battles: [],
    newsEvents: [],
    settings: init.settings,
  });
  const shortAfter = tickOut.movements.find((m) => m.id === 'mv_short');
  const longAfter = tickOut.movements.find((m) => m.id === 'mv_long');
  const shortProg = shortAfter ? shortAfter.progress : 100;
  const longProg = longAfter ? longAfter.progress : 100;
  assert.ok(
    shortProg > longProg,
    `Short-distance march (${shortProg}) must advance faster in progress than long-distance march (${longProg})`
  );
});

test('Task 10: Allied FRIENDLY_PASS stations army in ally city, allows marching out, and evacuates safely without deleting troops', () => {
  const init = createFresh1440State();
  const playerId = '792';
  const playerProv = Object.values(init.territories).find(
    (t) =>
      t.ownerId === playerId &&
      t.neighbors.some((nb) => init.territories[nb]?.ownerId !== playerId)
  )!;
  const allyProvId = playerProv.neighbors.find(
    (nb) => init.territories[nb]?.ownerId !== playerId
  )!;
  const allyProv = init.territories[allyProvId];
  const allyId = allyProv.ownerId;

  const relKey = relationKey(playerId, allyId);
  const relations = {
    ...init.relations,
    [relKey]: {
      nationA: playerId < allyId ? playerId : allyId,
      nationB: playerId < allyId ? allyId : playerId,
      score: 65,
      isAllied: true,
      allianceType: 'OFFENSIVE' as const,
      hasMilitaryAccess: true,
      hasTradeAgreement: false,
      hasNonAggression: false,
      hasEmbargo: false,
      truceUntilTick: 0,
    },
  };

  // 1. Friendly arrival in allied territory stations troops instead of teleporting back
  const tickOut = computeGameTick({
    tick: 10,
    hour: 0,
    hoursStep: 8,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    campaignDifficulty: 'NORMAL',
    playerNationId: playerId,
    territories: init.territories,
    nations: init.nations,
    relations,
    wars: [],
    movements: [
      {
        id: 'mv_ally_station',
        ownerId: playerId,
        fromTerritoryId: playerProv.id,
        toTerritoryId: allyProv.id,
        troops: 4200,
        units: { infantry: 3500, armor: 700, airDrone: 0 },
        progress: 98,
        isAttack: false,
      },
    ],
    seaArmies: [],
    battles: [],
    newsEvents: [],
    settings: init.settings,
  });

  const stationed = getStationedArmyForOwner(
    tickOut.territories[allyProv.id],
    playerId
  );
  assert.ok(
    stationed && stationed.troops >= 4150 && stationed.troops <= 4200,
    'Arriving allied army must be stationed in ally province'
  );
  const stationedCount = stationed!.troops;

  // 2. Player can march directly from their stationed army inside the ally city back to own city
  const moveRes = executeArmyMoveDomain({
    fromId: allyProv.id,
    toId: playerProv.id,
    moveRatio: 1,
    playerNationId: playerId,
    territories: tickOut.territories,
    nations: init.nations,
    relations,
    wars: [],
    movements: [],
    tick: 11,
    gameMode: 'EMPIRES_1440',
    newsEvents: [],
    speed: 1,
  });
  assert.ok(
    moveRes.movements && moveRes.movements.length === 1,
    'Player must be able to march from stationed army in allied territory'
  );
  assert.equal(moveRes.movements![0].troops, stationedCount);
  assert.equal(
    getStationedArmyForOwner(moveRes.territories![allyProv.id], playerId),
    null,
    'Stationed army record should be cleared after marching all troops out'
  );

  // 3. Revoking alliance + access safely evacuates stationed troops home with 0 troop loss
  const tWithStationed = {
    ...init.territories,
    [allyProv.id]: stationArmyInTerritory(
      init.territories[allyProv.id],
      playerId,
      3300
    ),
  };
  const revokedRelations = {
    ...relations,
    [relKey]: {
      ...relations[relKey],
      isAllied: false,
      allianceType: null,
      hasMilitaryAccess: false,
    },
  };
  const playerBeforeTotal = Object.values(tWithStationed)
    .filter((t) => t.ownerId === playerId)
    .reduce((sum, t) => sum + t.garrison, 0);
  const evac = evacuateInvalidStationedArmies({
    territories: tWithStationed,
    nations: init.nations,
    relations: revokedRelations,
    wars: [],
  });
  assert.equal(evac.evacuatedCount, 1, 'One invalid stationed army must be evacuated');
  const playerAfterGarrison = Object.values(tWithStationed)
    .filter((t) => t.ownerId === playerId)
    .reduce((sum, t) => sum + t.garrison, 0);
  assert.equal(
    getStationedArmyForOwner(tWithStationed[allyProv.id], playerId),
    null,
    'Invalid stationed army must be removed from foreign province'
  );
  assert.equal(
    playerAfterGarrison,
    playerBeforeTotal + 3300,
    'Evacuating stationed troops must return 100% of troops home (zero deletion)'
  );
});

test('Task 11 & 12: AI attacks undefended 0-garrison player province and Enemy Peace Dictate applies cleanly', () => {
  const init = createFresh1440State();
  const playerId = '792';
  const playerProv = Object.values(init.territories).find(
    (t) =>
      t.ownerId === playerId &&
      t.neighbors.some((nb) => init.territories[nb]?.ownerId !== playerId)
  )!;
  const enemyProvId = playerProv.neighbors.find(
    (nb) => init.territories[nb]?.ownerId !== playerId
  )!;
  const enemyId = init.territories[enemyProvId].ownerId;

  // Set ALL player provinces bordering enemyProvId to 0 garrison so any enemy assault proves 0-garrison provinces are never skipped
  const territories: Record<string, (typeof init.territories)[string]> = {
    ...init.territories,
    [enemyProvId]: {
      ...init.territories[enemyProvId],
      garrison: 16000,
      units: { infantry: 12000, armor: 3000, airDrone: 1000 },
    },
  };
  for (const nbId of init.territories[enemyProvId].neighbors) {
    const nb = territories[nbId];
    if (nb && nb.ownerId === playerId) {
      territories[nbId] = {
        ...nb,
        garrison: 0,
        units: { infantry: 0, armor: 0, airDrone: 0 },
      };
    }
  }

  const war: ActiveWar = {
    id: 'war_task12_test',
    name: 'Test Savaşı',
    attackerId: enemyId,
    defenderId: playerId,
    attackers: [enemyId],
    defenders: [playerId],
    startedTick: 1,
    attackerWarScore: 95,
    casualtiesAttacker: 1000,
    casualtiesDefender: 4500,
  };

  // 1. AI must NOT skip a 0-garrison player province
  const movements: ArmyMovement[] = [];
  const opRes = evaluateWartimeAiOperations({
    nextTick: 10,
    playerNationId: playerId,
    territories,
    nations: init.nations,
    relations: init.relations,
    wars: [war],
    movements,
    seaArmies: [],
    battles: [],
    aiAggressiveness: 'AGGRESSIVE',
  });
  const spawnedMovements = opRes?.newMovements ?? [];
  const attackedZeroGarrison = spawnedMovements.some(
    (m) =>
      m.ownerId === enemyId &&
      territories[m.toTerritoryId]?.ownerId === playerId &&
      territories[m.toTerritoryId]?.garrison === 0
  );
  assert.equal(
    attackedZeroGarrison,
    true,
    'Wartime AI must attack undefended (0 garrison) enemy/player border provinces'
  );

  // 2. Enemy Peace Dictate build + apply cleanly annexes provinces & ends war once >=90% player territory is occupied
  const occupiedDictateTerritories = { ...territories };
  for (const [tid, prov] of Object.entries(occupiedDictateTerritories)) {
    if (prov && prov.ownerId === playerId) {
      occupiedDictateTerritories[tid] = {
        ...prov,
        ownerId: enemyId,
        isOccupied: true,
        occupiedById: enemyId,
        occupiedFromId: playerId,
      };
    }
  }
  const offer = buildEnemyPeaceDictateOffer({
    war,
    winnerNationId: enemyId,
    playerNationId: playerId,
    nextTick: 25,
    nations: init.nations,
    territories: occupiedDictateTerritories,
  });
  assert.ok(offer, 'Enemy peace dictate offer must be built when player loses >=90% homeland');
  assert.ok(
    offer!.annexedTerritoryIds.length >= 1,
    'Dictate offer must demand at least 1 province'
  );

  const applied = applyEnemyPeaceDictateDomain({
    offer: offer!,
    playerNationId: playerId,
    tick: 25,
    gameMode: 'EMPIRES_1440',
    nations: init.nations,
    territories: occupiedDictateTerritories,
    relations: init.relations,
    wars: [war],
    movements: spawnedMovements,
    battles: [],
    newsEvents: [],
  });

  assert.equal(applied.wars.length, 0, 'Accepting enemy peace dictate must close the war');
  for (const tid of offer!.annexedTerritoryIds) {
    assert.equal(
      applied.territories[tid].ownerId,
      enemyId,
      'Dictated province must transfer ownership to victor'
    );
  }
});
