import test from 'node:test';
import assert from 'node:assert/strict';
import { geoNaturalEarth1 } from 'd3-geo';
import { initializeWorld2026 } from '../engine/worldBuilder';
import {
  computeSiegeProgressBarMetrics,
  drawSiegeProgressBar,
} from './labels/siegeProgressBarRenderer';
import { drawProvinceSiegePlate } from './labels/provinceUnitPlatesRenderer';
import {
  hasVisibleCombatEffects,
  renderCombatEffectsLayer,
} from './combatEffectsRenderer';
import { createTickContext } from '../engine/tick/tickContext';
import { DEFAULT_GAME_SETTINGS } from '../engine/gameSettings';
import { runSiegeProgressionPhase } from '../engine/tick/combat/siegeProgressionPhase';
import type {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  Territory,
} from '../types/game';

function createSpyCanvas() {
  const rects: string[] = [];
  const fills: string[] = [];
  const strokes: string[] = [];
  const arcs: Array<{ x: number; y: number; r: number }> = [];
  const texts: Array<{ text: string; color: string }> = [];
  const state: Record<string, unknown> = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
  };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key === 'save') return () => stack.push({ ...target });
      if (key === 'restore') return () => Object.assign(target, stack.pop());
      if (key === 'fillRect') return () => rects.push(String(target.fillStyle));
      if (key === 'fill') return () => fills.push(String(target.fillStyle));
      if (key === 'stroke') return () => strokes.push(String(target.strokeStyle));
      if (key === 'arc')
        return (x: number, y: number, r: number) => arcs.push({ x, y, r });
      if (key === 'fillText')
        return (value: string) =>
          texts.push({ text: value, color: String(target.fillStyle) });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText')
        return (value: string) => ({ width: value.length * 6 });
      if (key in target) return target[key];
      return () => {};
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  return { ctx, rects, fills, strokes, arcs, texts };
}

test('computeSiegeProgressBarMetrics clamps 0..100, scales fill width, and switches tone near completion', () => {
  const zero = computeSiegeProgressBarMetrics({
    progress: -15,
    width: 68,
    isPlayerOrAlliedBesieging: true,
  });
  assert.equal(zero.clampedPct, 0);
  assert.equal(zero.fillWidth, 0);
  assert.equal(zero.percentLabel, '%0');

  const mid = computeSiegeProgressBarMetrics({
    progress: 50,
    width: 68,
    isPlayerOrAlliedBesieging: true,
  });
  assert.equal(mid.clampedPct, 50);
  assert.equal(mid.fillWidth, 33);
  assert.equal(mid.percentLabel, '%50');
  assert.equal(mid.fillColor, '#fbbf24');

  const high = computeSiegeProgressBarMetrics({
    progress: 86,
    width: 68,
    isPlayerOrAlliedBesieging: true,
  });
  assert.equal(high.percentLabel, '%86');
  assert.equal(high.fillColor, '#22c55e');

  const enemy = computeSiegeProgressBarMetrics({
    progress: 140,
    width: 68,
    isPlayerOrAlliedBesieging: false,
  });
  assert.equal(enemy.clampedPct, 100);
  assert.equal(enemy.fillWidth, 66);
  assert.equal(enemy.fillColor, '#f97316');
  assert.equal(enemy.borderColor, '#f87171');
});

test('drawProvinceSiegePlate renders the siege progress bar right underneath the besieging soldier counter and avoids placed city name overlap', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const ottId = 'OTT';
  const ottNation = world.nations[ottId] || Object.values(world.nations)[0];
  const targetTerr = Object.values(world.territories).find(
    (t) => t && t.ownerId !== ottNation.id
  )!;

  const spy = createSpyCanvas();
  const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const besieged = {
    ...targetTerr,
    siege: {
      territoryId: targetTerr.id,
      attackerId: ottNation.id,
      defenderId: targetTerr.ownerId,
      attackerTroops: 12000,
      progress: 82,
      wallIntegrity: 40,
      startedTick: 1,
    },
  } as Territory;

  drawProvinceSiegePlate({
    ctx: spy.ctx,
    territory: besieged,
    nations: world.nations,
    playerNationId: ottNation.id,
    sx: 300,
    sy: 250,
    zoomK: 7.0,
    namePlaced: true,
    placedNameBox: { y1: 242, y2: 258 },
    placedBoxes,
  });

  assert.ok(
    spy.texts.some((t) => t.text === '%82'),
    'siege bar must show exact percentage readout under soldier plate'
  );
  assert.ok(
    spy.fills.includes('#22c55e'),
    'high-progress player siege bar must render emerald fill'
  );
  assert.equal(placedBoxes.length, 1);
  assert.ok(
    placedBoxes[0].y1 >= 257,
    `siege box y1 (${placedBoxes[0].y1}) must sit cleanly below placed city name y2=258`
  );

  // Direct standalone bar test for 0% progress
  const zeroBarSpy = createSpyCanvas();
  drawSiegeProgressBar(zeroBarSpy.ctx, {
    x: 0,
    y: 0,
    width: 68,
    height: 9,
    progress: 0,
    isPlayerOrAlliedBesieging: false,
  });
  assert.ok(zeroBarSpy.texts.some((t) => t.text === '%0'));
});

test('siege captures city when progress bar fills to 100%', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nationsList = Object.values(world.nations).filter((n) => !n.isEliminated);
  const att = nationsList[0];
  const def = nationsList.find((n) => n.id !== att.id)!;
  const target = Object.values(world.territories).find(
    (t) => t.ownerId === def.id && !t.isCapital
  )!;
  const home = Object.values(world.territories).find((t) => t.ownerId === att.id)!;

  const territories: Record<string, Territory> = {
    ...world.territories,
    [target.id]: {
      ...target,
      garrison: 0,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      siege: {
        territoryId: target.id,
        fromTerritoryId: home.id,
        attackerId: att.id,
        defenderId: def.id,
        attackerTroops: 8000,
        attackerUnits: { infantry: 8000, armor: 0, airDrone: 0 },
        progress: 96,
        wallIntegrity: 20,
        startedTick: 1,
      },
    },
  };
  const war: ActiveWar = {
    id: 'war_siege_bar',
    name: 'Test War',
    attackerId: att.id,
    defenderId: def.id,
    attackers: [att.id],
    defenders: [def.id],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const ctx = createTickContext({
    tick: 10,
    hour: 0,
    hoursStep: 24,
    speed: 1,
    gameMode: 'EMPIRES_1440',
    playerNationId: att.id,
    nations: world.nations,
    territories,
    relations: world.relations,
    wars: [war],
    battles: [],
    movements: [],
    newsEvents: [],
    settings: DEFAULT_GAME_SETTINGS,
  });

  runSiegeProgressionPhase(ctx);
  assert.equal(ctx.nextTerritories[target.id].ownerId, att.id);
  assert.equal(ctx.nextTerritories[target.id].siege, null);
});

test('renderCombatEffectsLayer draws land battle, siege bombardment, and naval battle VFX inside local theater and hides distant effects', () => {
  const world = initializeWorld2026('EMPIRES_1440');
  const nationsList = Object.values(world.nations).filter((n) => !n.isEliminated);
  const player = nationsList[0];
  const playerCap = world.territories[player.capitalTerritoryId]!;
  const enemy = nationsList.find((n) => n.id !== player.id)!;
  const nearEnemy = Object.values(world.territories).find(
    (t) => t.id !== playerCap.id && playerCap.neighbors.includes(t.id)
  ) || Object.values(world.territories).find((t) => t.id !== playerCap.id)!;

  const farAway = Object.values(world.territories).find(
    (t) =>
      t.id !== playerCap.id &&
      t.id !== nearEnemy.id &&
      !playerCap.neighbors.includes(t.id) &&
      Math.hypot(t.centroid[0] - playerCap.centroid[0], t.centroid[1] - playerCap.centroid[1]) > 45
  )!;

  const territories: Record<string, Territory> = {
    ...world.territories,
    [nearEnemy.id]: {
      ...nearEnemy,
      siege: {
        territoryId: nearEnemy.id,
        fromTerritoryId: playerCap.id,
        attackerId: player.id,
        defenderId: nearEnemy.ownerId,
        attackerTroops: 9000,
        progress: 55,
        wallIntegrity: 40,
        startedTick: 1,
      },
    },
    [farAway.id]: {
      ...farAway,
      siege: {
        territoryId: farAway.id,
        attackerId: enemy.id,
        defenderId: farAway.ownerId,
        attackerTroops: 5000,
        progress: 30,
        wallIntegrity: 70,
        startedTick: 1,
      },
    },
  };

  const localBattle: ActiveBattle = {
    id: 'btl_local',
    territoryId: playerCap.id,
    fromTerritoryId: nearEnemy.id,
    attackerId: enemy.id,
    defenderId: player.id,
    attackerTroops: 10000,
    defenderTroops: 11000,
    attackerUnits: { infantry: 10000, armor: 0, airDrone: 0 },
    defenderUnits: { infantry: 11000, armor: 0, airDrone: 0 },
    round: 2,
  };
  const distantBattle: ActiveBattle = {
    id: 'btl_far',
    territoryId: farAway.id,
    attackerId: enemy.id,
    defenderId: farAway.ownerId,
    attackerTroops: 5000,
    defenderTroops: 5000,
    attackerUnits: { infantry: 5000, armor: 0, airDrone: 0 },
    defenderUnits: { infantry: 5000, armor: 0, airDrone: 0 },
    round: 1,
  };
  const localNavalBattle: ActiveNavalBattle = {
    id: 'nb_local',
    seaZoneName: 'Yakın Deniz',
    coords: playerCap.centroid,
    attackerId: player.id,
    defenderId: enemy.id,
    attackerFleetId: 'nf1',
    defenderFleetId: 'nf2',
    attackerShips: { heavy: 4, ranged: 2, fast: 2 },
    defenderShips: { heavy: 3, ranged: 2, fast: 2 },
    attackerInitialShips: 8,
    defenderInitialShips: 7,
    attackerEraTier: 1,
    defenderEraTier: 1,
    attackerMorale: 90,
    defenderMorale: 85,
    round: 2,
    startedTick: 1,
  };
  const distantNavalBattle: ActiveNavalBattle = {
    ...localNavalBattle,
    id: 'nb_far',
    attackerId: enemy.id,
    defenderId: farAway.ownerId,
    coords: farAway.centroid,
  };

  const projection = geoNaturalEarth1().scale(220).translate([500, 300]);
  const capPt = projection(playerCap.centroid)!;
  const transform = {
    k: 6.0,
    x: 700 - capPt[0] * 6.0,
    y: 450 - capPt[1] * 6.0,
  };
  const visibleIds = new Set(Object.keys(territories));

  assert.equal(
    hasVisibleCombatEffects({
      transformK: 2.0,
      minCombatZoom: 4.45,
      territories,
      nations: world.nations,
      battles: [localBattle],
      navalBattles: [localNavalBattle],
      playerNationId: player.id,
      fogOfWarEnabled: false,
      visibleTerritoryIds: visibleIds,
    }),
    false,
    'VFX remain hidden below tactical zoom threshold'
  );

  assert.equal(
    hasVisibleCombatEffects({
      transformK: 6.0,
      minCombatZoom: 4.45,
      territories,
      nations: world.nations,
      battles: [localBattle],
      navalBattles: [localNavalBattle],
      playerNationId: player.id,
      fogOfWarEnabled: false,
      visibleTerritoryIds: visibleIds,
    }),
    true
  );

  const spy = createSpyCanvas();
  const counts = renderCombatEffectsLayer({
    ctx: spy.ctx,
    width: 1400,
    height: 900,
    transform,
    territories,
    nations: world.nations,
    battles: [localBattle, distantBattle],
    navalBattles: [localNavalBattle, distantNavalBattle],
    projection,
    playerNationId: player.id,
    fogOfWarEnabled: false,
    visibleTerritoryIds: visibleIds,
    minCombatZoom: 4.45,
    graphicsQuality: 'HIGH',
    nowMs: 123456,
  });

  assert.equal(counts.visibleLandBattles, 1);
  assert.equal(counts.visibleSieges, 1);
  assert.equal(counts.visibleNavalBattles, 1);
  assert.ok(spy.arcs.length > 0 && spy.strokes.length > 0);
});
