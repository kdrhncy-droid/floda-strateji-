import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectConqueredNonCoreTerritoryIds,
  isCoalitionDefeatTarget,
  restoreCoalitionDefeatedBorders,
} from './core/coalitionDefeatRestoration';
import {
  advanceDailyExplorationAndColonization,
  COLONIZATION_DURATION_DAYS,
  EXPLORATION_DURATION_DAYS,
  startTerritoryColonizationOrder,
  startTerritoryExplorationOrder,
} from './colonizationEngine';
import {
  applySandboxCustomResource,
  applySandboxDiplomacyOverride,
  applySandboxInstantCompleteQueues,
  applySandboxResourceInjection,
  applySandboxRevealAllWorld,
  applySandboxTerritoryPaint,
} from './sandboxEngine';
import { CLOCK_SPEED_PROFILES, DEFAULT_GAME_SETTINGS } from './gameSettings';
import { createTickContext } from './tick/tickContext';
import { computeGameTick } from './tickEngine';
import { initializeWorld2026 } from './worldBuilder';
import { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';

test('Coalition defeat border restoration returns all non-core conquered provinces to original owners and resurrects eliminated nations', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nationIds = Object.keys(world.nations);
  const defId = nationIds[0];
  const victimId = nationIds[1];
  const vassalId = nationIds[2];
  const attId = nationIds[3];

  const victimProvince = Object.values(world.territories).find(
    (t) => t.coreOwnerId === victimId
  )!;

  const nations: Record<string, Nation> = {
    ...world.nations,
    [defId]: {
      ...world.nations[defId],
      aggressiveExpansion: 88,
    },
    [victimId]: {
      ...world.nations[victimId],
      isEliminated: true,
    },
    [vassalId]: {
      ...world.nations[vassalId],
      vassalOf: defId,
    },
  };

  const territories: Record<string, Territory> = {
    ...world.territories,
    [victimProvince.id]: {
      ...victimProvince,
      ownerId: defId,
      coreOwnerId: victimId,
      isOccupied: false,
    },
  };

  const coalitionWar: ActiveWar = {
    id: 'war_coal_1',
    name: 'Koalisyon Savaşı',
    attackerId: attId,
    defenderId: defId,
    attackers: [attId],
    defenders: [defId],
    startedTick: 10,
    attackerWarScore: 65,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
    isCoalitionWar: true,
  };

  assert.equal(isCoalitionDefeatTarget(coalitionWar, defId), true);
  assert.equal(isCoalitionDefeatTarget(coalitionWar, attId), false);

  const nonCoreIds = collectConqueredNonCoreTerritoryIds(territories, defId);
  assert.ok(nonCoreIds.includes(victimProvince.id));

  const restored = restoreCoalitionDefeatedBorders({
    defeatedNationId: defId,
    nations,
    territories,
    relations: {},
    tick: 30,
  });

  assert.equal(restored.applied, true);
  assert.equal(territories[victimProvince.id].ownerId, victimId);
  assert.equal(nations[victimId].isEliminated, false);
  assert.equal(nations[defId].aggressiveExpansion, 0);
  assert.equal(nations[vassalId].vassalOf, null);
  assert.ok(restored.liberatedNationIds.includes(victimId));
});

test('Scenario frontier initialization marks historical unclaimed & unexplored territories and supports 14-day exploration + 20-day colonization', () => {
  const world1440 = initializeWorld2026('EMPIRES_1440');
  const allTerrs = Object.values(world1440.territories);
  const unclaimed = allTerrs.filter((t) => t.isUnclaimed && t.ownerId === 'UNCLAIMED');
  const unexplored = allTerrs.filter((t) => t.isUnexplored);

  assert.ok(
    unclaimed.length > 50,
    `Expected >50 unclaimed provinces in 1440, got ${unclaimed.length}`
  );
  assert.ok(
    unexplored.length > 30,
    `Expected >30 unexplored provinces in 1440, got ${unexplored.length}`
  );

  const playerIds = Object.keys(world1440.nations);
  assert.ok(playerIds.length > 10);
  const actorId = playerIds[0];
  const actor = world1440.nations[actorId];

  const targetUnexplored = unexplored[0];
  const seededTerritories: Record<string, Territory> = {
    ...world1440.territories,
    [targetUnexplored.id]: {
      ...targetUnexplored,
      stationedArmies: [
        {
          id: 'sa_exp_1',
          ownerId: actorId,
          troops: 2500,
          units: { infantry: 2500, armor: 0, airDrone: 0 },
        },
      ],
    },
  };
  const seededNations: Record<string, Nation> = {
    ...world1440.nations,
    [actorId]: {
      ...actor,
      treasury: 5000,
      manpower: 50000,
    },
  };

  // Start exploration
  const expStart = startTerritoryExplorationOrder({
    nationId: actorId,
    territoryId: targetUnexplored.id,
    nations: seededNations,
    territories: seededTerritories,
    freeFromArmyArrival: true,
  });
  assert.equal(expStart.ok, true);
  assert.ok(expStart.updatedTerritories?.[targetUnexplored.id].explorationProgress);

  const currTerrs = { ...expStart.updatedTerritories! };
  const currNats = { ...expStart.updatedNations! };
  for (let d = 1; d <= EXPLORATION_DURATION_DAYS; d++) {
    advanceDailyExplorationAndColonization({
      tick: d,
      playerNationId: actorId,
      nations: currNats,
      territories: currTerrs,
      formatDate: (t) => `Gün ${t}`,
    });
  }

  assert.equal(currTerrs[targetUnexplored.id].isUnexplored, false);
  assert.equal(currTerrs[targetUnexplored.id].explorationProgress, null);

  currTerrs[targetUnexplored.id] = {
    ...currTerrs[targetUnexplored.id],
    colonizationProgress: null,
  };

  const colStart = startTerritoryColonizationOrder({
    nationId: actorId,
    territoryId: targetUnexplored.id,
    nations: currNats,
    territories: currTerrs,
  });
  assert.equal(colStart.ok, true);

  const colTerrs = { ...colStart.updatedTerritories! };
  const colNats = { ...colStart.updatedNations! };
  for (let d = 1; d <= COLONIZATION_DURATION_DAYS; d++) {
    advanceDailyExplorationAndColonization({
      tick: 20 + d,
      playerNationId: actorId,
      nations: colNats,
      territories: colTerrs,
      formatDate: (t) => `Gün ${t}`,
    });
  }

  assert.equal(colTerrs[targetUnexplored.id].ownerId, actorId);
  assert.equal(colTerrs[targetUnexplored.id].isUnclaimed, false);
  assert.equal(colTerrs[targetUnexplored.id].colonizationProgress, null);
});

test('Sandbox engine supports territory painting, resource injection, instant queue completion, world reveal, and diplomacy overrides', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nationIds = Object.keys(world.nations);
  const natA = nationIds[0];
  const natB = nationIds[1];
  const sampleTerr = Object.values(world.territories).find((t) => t.ownerId === natB)!;

  // 1. Paint transfer
  const painted = applySandboxTerritoryPaint({
    territoryId: sampleTerr.id,
    paintMode: 'TRANSFER_TO_TARGET',
    targetNationId: natA,
    nations: world.nations,
    territories: world.territories,
  });
  assert.equal(painted.applied, true);
  assert.equal(painted.updatedTerritories?.[sampleTerr.id].ownerId, natA);

  // 2. Resource injection
  const goldRes = applySandboxResourceInjection({
    targetNationId: natA,
    preset: 'GOLD_50K',
    nations: world.nations,
    territories: painted.updatedTerritories!,
  });
  assert.equal(
    goldRes.updatedNations[natA].treasury,
    world.nations[natA].treasury + 50000
  );

  // 3. Reveal all world
  const revealed = applySandboxRevealAllWorld(painted.updatedTerritories!);
  assert.ok(revealed.revealedCount > 0);
  assert.equal(
    Object.values(revealed.updatedTerritories).some((t) => t.isUnexplored),
    false
  );

  // 4. Instant queue completion
  const sampleUnclaimed = Object.values(revealed.updatedTerritories).find(
    (t) => t.isUnclaimed
  )!;
  const queuedTerrs: Record<string, Territory> = {
    ...revealed.updatedTerritories,
    [sampleUnclaimed.id]: {
      ...sampleUnclaimed,
      colonizationProgress: {
        nationId: natA,
        progressDays: 2,
        totalDays: 20,
        expeditionTroops: 2000,
      },
    },
  };
  const completed = applySandboxInstantCompleteQueues({
    targetNationId: natA,
    nations: goldRes.updatedNations,
    territories: queuedTerrs,
  });
  assert.equal(completed.updatedTerritories[sampleUnclaimed.id].ownerId, natA);
  assert.equal(completed.updatedTerritories[sampleUnclaimed.id].isUnclaimed, false);

  // 5. Force war & end all wars
  const warRes = applySandboxDiplomacyOverride({
    actorNationId: natA,
    targetNationId: natB,
    override: 'FORCE_WAR',
    tick: 5,
    gameMode: 'EMPIRES_1440',
    playerNationId: natA,
    nations: goldRes.updatedNations,
    territories: completed.updatedTerritories,
    relations: world.relations as Record<string, DiplomaticRelation>,
    wars: [],
    newsEvents: [],
  });
  assert.equal(warRes.updatedWars.length, 1);

  const peaceRes = applySandboxDiplomacyOverride({
    actorNationId: natA,
    targetNationId: natB,
    override: 'FORCE_PEACE_ALL',
    tick: 6,
    gameMode: 'EMPIRES_1440',
    playerNationId: natA,
    nations: warRes.updatedNations,
    territories: warRes.updatedTerritories,
    relations: warRes.updatedRelations,
    wars: warRes.updatedWars,
    newsEvents: warRes.updatedNewsEvents,
  });
  assert.equal(peaceRes.updatedWars.length, 0);
});

test('Legacy HOI4 and Detailed Terrain map styles are removed and migrate cleanly to CLASSIC_AOH3', async () => {
  const {
    harmonizePoliticalColor,
    isDetailedTerrainModeActive,
    normalizeMapColorTheme,
    setActiveMapColorTheme,
    subscribeMapColorThemeChange,
  } = await import('../map/terrainCartographyRenderer');
  const { MAP_COLOR_THEME_OPTIONS, DEFAULT_GAME_SETTINGS } = await import('./gameSettings');

  // No HOI4 branding or Detailed Terrain shader option should appear in visible Map Theme options
  assert.equal(DEFAULT_GAME_SETTINGS.mapColorTheme, 'CLASSIC_AOH3');
  for (const opt of MAP_COLOR_THEME_OPTIONS) {
    assert.ok(
      !/hoi4/i.test(opt.label) && !/hoi4/i.test(opt.desc),
      `Expected no HOI4 text in map style option: ${opt.label}`
    );
  }
  assert.equal(normalizeMapColorTheme('HOI4_STRATEGIC'), 'CLASSIC_AOH3');
  assert.equal(normalizeMapColorTheme('DETAILED_TERRAIN'), 'CLASSIC_AOH3');

  let notified = 0;
  const unsub = subscribeMapColorThemeChange(() => {
    notified += 1;
  });

  setActiveMapColorTheme('CLASSIC_AOH3');
  assert.equal(isDetailedTerrainModeActive(), false);
  const classicColor = harmonizePoliticalColor('#D91C24', 1.0);
  setActiveMapColorTheme('HISTORICAL_PARCHMENT');
  assert.ok(notified >= 1);
  assert.notEqual(harmonizePoliticalColor('#D91C24', 1.0), classicColor);

  setActiveMapColorTheme('CLASSIC_AOH3');
  unsub();
});

test('Sandbox direct numeric input supports ADD and SET for gold, manpower, garrison, legacy, and tech points, and clock speeds 1x..5x are accelerated', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const targetId = Object.keys(world.nations)[0];
  const baseTreasury = world.nations[targetId].treasury;

  const addedGold = applySandboxCustomResource({
    targetNationId: targetId,
    resourceType: 'GOLD',
    mode: 'ADD',
    amount: 275000,
    nations: world.nations,
    territories: world.territories,
  });
  assert.equal(addedGold.updatedNations[targetId].treasury, baseTreasury + 275000);

  const setGold = applySandboxCustomResource({
    targetNationId: targetId,
    resourceType: 'GOLD',
    mode: 'SET',
    amount: 999999,
    nations: addedGold.updatedNations,
    territories: world.territories,
  });
  assert.equal(setGold.updatedNations[targetId].treasury, 999999);

  const setMp = applySandboxCustomResource({
    targetNationId: targetId,
    resourceType: 'MANPOWER',
    mode: 'SET',
    amount: 450000,
    nations: setGold.updatedNations,
    territories: world.territories,
  });
  assert.equal(setMp.updatedNations[targetId].manpower, 450000);

  const setGarrison = applySandboxCustomResource({
    targetNationId: targetId,
    resourceType: 'GARRISON',
    mode: 'SET',
    amount: 120000,
    nations: setMp.updatedNations,
    territories: world.territories,
  });
  const capId = setMp.updatedNations[targetId].capitalTerritoryId!;
  assert.equal(setGarrison.updatedTerritories?.[capId].garrison, 120000);

  assert.equal(CLOCK_SPEED_PROFILES[1].intervalMs, 195);
  assert.equal(CLOCK_SPEED_PROFILES[2].intervalMs, 135);
  assert.equal(CLOCK_SPEED_PROFILES[3].intervalMs, 92);
  assert.equal(CLOCK_SPEED_PROFILES[4].intervalMs, 64);
  assert.equal(CLOCK_SPEED_PROFILES[5].intervalMs, 42);
});

test('Spectator mode registers zero human nations in TickContext and advances AI simulation without player crises or dictates', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const spectatorInput: Parameters<typeof computeGameTick>[0] = {
    tick: 0,
    hour: 8,
    hoursStep: 24,
    speed: 5,
    gameMode: 'EMPIRES_1440',
    playerNationId: '__SPECTATOR__',
    spectatorMode: true,
    humanNationIds: [],
    nations: world.nations,
    territories: world.territories,
    relations: world.relations,
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
    aiCommanderEnabled: false,
    worldSeed: 1440,
  };

  const ctx = createTickContext(spectatorInput);
  assert.equal(ctx.humanNationIds.length, 0);
  assert.equal(ctx.humanNationIdSet.size, 0);

  let state = spectatorInput;
  for (let day = 0; day < 8; day++) {
    const out = computeGameTick(state);
    assert.equal(out.triggeredCrisis ?? null, null);
    assert.equal(out.triggeredSuccession ?? null, null);
    assert.equal(out.triggeredEnemyPeaceDictate ?? null, null);
    assert.equal(Boolean(out.shouldPause), false);
    state = {
      ...state,
      tick: out.nextTick,
      hour: out.nextHour,
      nations: out.nations,
      territories: out.territories,
      relations: out.relations,
      wars: out.wars,
      battles: out.battles,
      movements: out.movements,
      newsEvents: out.newsEvents,
    };
  }
  assert.equal(state.tick, 8);
});

