import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MILITARY_BASE_DAILY_RENT_GOLD,
  MILITARY_BASE_DURATION_TICKS,
  advanceDailyMilitaryBases,
  calculateMilitaryBaseLeaseCost,
  hasActiveMilitaryBase,
  pickStrategicBaseTerritory,
} from './militaryBaseEngine';
import {
  INCITE_REBEL_AGITATION_GAIN,
  INCITE_REBEL_GOLD_COST,
  INCITE_REBEL_PROGRESS_COST,
  evaluateInciteRebellionReadiness,
} from './espionageRebellionEngine';
import { INCITE_REBELLION_ENABLED } from './ai/rebellionEngine';
import { handleMilitaryBaseAction } from './actions/diplomacy/militaryBaseActions';
import { handleEspionageAction } from './actions/diplomacy/espionageActions';
import { clearOpposingWarPacts } from './core/warPactCleanup';
import { getOrCreateRelation, relationKey } from './core/diplomacyHelpers';
import type { ActiveWar, Nation, Territory } from '../types/game';

function mkNation(id: string, name: string, treasury = 2000): Nation {
  return {
    id,
    name,
    flagCode: id,
    color: '#888888',
    capitalTerritoryId: `${id}_1`,
    ideology: 'MONARCHY',
    treasury,
    diplomacyPoints: 100,
    manpower: 25000,
    stability: 75,
    inflation: 1,
    researchPoints: 50,
    taxRate: 25,
    budget: { military: 30, economy: 25, research: 25, welfare: 20 },
    aggressiveExpansion: 8,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
  };
}

function mkTerr(
  id: string,
  ownerId: string,
  overrides: Partial<Territory> = {}
): Territory {
  return {
    id,
    name: `Eyalet ${id}`,
    ownerId,
    coreOwnerId: ownerId,
    isCapital: id.endsWith('_1'),
    population: 180000,
    baseGdp: 15,
    terrain: 'OVA',
    resource: 'DEMIR_CELIK',
    buildings: {
      factory: 1,
      barracks: 1,
      fortress: 1,
      university: 0,
      tradeHub: 1,
      supplyDepot: 1,
    },
    garrison: 2000,
    units: { infantry: 2000, armor: 0, airDrone: 0 },
    unrest: 0,
    isOccupied: false,
    centroid: [30, 40],
    neighbors: [],
    ...overrides,
  };
}

test('Military base lease rejects low-trust rivals, establishes on friendly border, transfers daily rent, expires & clears on war', () => {
  const plr = mkNation('PLR', 'Osmanlı', 1500);
  const host = mkNation('HST', 'Venedik', 500);
  const nations = { PLR: plr, HST: host };
  const territories: Record<string, Territory> = {
    PLR_1: mkTerr('PLR_1', 'PLR', { neighbors: ['HST_2'] }),
    HST_1: mkTerr('HST_1', 'HST', { isCapital: true, isCoastal: true, neighbors: ['HST_2'] }),
    HST_2: mkTerr('HST_2', 'HST', { isCapital: false, isCoastal: true, neighbors: ['PLR_1', 'HST_1'] }),
  };

  assert.equal(pickStrategicBaseTerritory('PLR', 'HST', territories)?.id, 'HST_2');

  const key = relationKey('PLR', 'HST');
  const coldRel = { ...getOrCreateRelation({}, 'PLR', 'HST'), score: 5 };
  const denied = handleMilitaryBaseAction({
    targetNationId: 'HST',
    action: 'MILITARY_BASE',
    playerNationId: 'PLR',
    playerNation: plr,
    target: host,
    key,
    currentRel: coldRel,
    totalPlayerGarrison: 2000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations: { [key]: coldRel },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(denied?.relations?.[key]?.hasMilitaryBase, undefined);
  assert.match(denied?.toast || '', /ilişki/);

  const warmRel = { ...coldRel, score: 30 };
  const expectedCost = calculateMilitaryBaseLeaseCost('HST', territories, 30);
  const created = handleMilitaryBaseAction({
    targetNationId: 'HST',
    action: 'MILITARY_BASE',
    playerNationId: 'PLR',
    playerNation: plr,
    target: host,
    key,
    currentRel: warmRel,
    totalPlayerGarrison: 2000,
    tick: 10,
    gameMode: 'EMPIRES_1440',
    nations,
    territories,
    relations: { [key]: warmRel },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.ok(created?.relations?.[key]?.hasMilitaryBase);
  assert.equal(created?.relations?.[key]?.militaryBaseTerritoryId, 'HST_2');
  assert.equal(created?.relations?.[key]?.hasMilitaryAccess, true);
  assert.equal(created?.relations?.[key]?.score, 42);
  assert.equal(created?.nations?.PLR.treasury, 1500 - expectedCost);
  assert.equal(created?.nations?.HST.treasury, 500 + expectedCost);
  assert.equal(hasActiveMilitaryBase(created?.relations?.[key], 10), true);

  // Daily rent transfer
  const rented = advanceDailyMilitaryBases({
    nextTick: 11,
    playerNationId: 'PLR',
    nations: created!.nations!,
    relations: created!.relations!,
    wars: [],
  });
  assert.equal(rented.nationsChanged, true);
  assert.equal(rented.nations.PLR.treasury, 1500 - expectedCost - MILITARY_BASE_DAILY_RENT_GOLD);
  assert.equal(rented.nations.HST.treasury, 500 + expectedCost + MILITARY_BASE_DAILY_RENT_GOLD);

  // Expiration in peacetime
  const expired = advanceDailyMilitaryBases({
    nextTick: 10 + MILITARY_BASE_DURATION_TICKS,
    playerNationId: 'PLR',
    nations: rented.nations,
    relations: rented.relations,
    wars: [],
  });
  assert.equal(expired.changed, true);
  assert.equal(expired.relations[key].hasMilitaryBase, false);

  // War cleanup clears military base immediately
  const cleared = clearOpposingWarPacts(created!.relations!, ['PLR'], ['HST']);
  assert.equal(cleared[key].hasMilitaryBase, false);
  assert.equal(cleared[key].militaryBaseTerritoryId, undefined);
});

test('Espionage incite rebellion is enabled, balanced with cooldowns, supports agitation & uprising modes', () => {
  assert.equal(INCITE_REBELLION_ENABLED, true);

  const plr = mkNation('PLR', 'Osmanlı', 1500);
  plr.spyNetworks = {
    TRG: { targetNationId: 'TRG', startedTick: 1, progress: 72, dailyUpkeepGold: 2.5 },
  };
  const trg = mkNation('TRG', 'Rakip', 600);
  const nations = { PLR: plr, TRG: trg };
  const key = relationKey('PLR', 'TRG');
  const rel = { ...getOrCreateRelation({}, 'PLR', 'TRG'), score: -25 };

  // 1. Simmering province -> Agitation (+28 unrest) & 45% spy burn & 180d cooldown
  const simmeringTerrs: Record<string, Territory> = {
    PLR_1: mkTerr('PLR_1', 'PLR'),
    TRG_1: mkTerr('TRG_1', 'TRG', { isCapital: true, unrest: 10 }),
    TRG_2: mkTerr('TRG_2', 'TRG', { isCapital: false, coreOwnerId: 'OLD', unrest: 25, garrison: 1500 }),
  };

  const agitated = handleEspionageAction({
    targetNationId: 'TRG',
    action: 'INCITE_REBELLION',
    playerNationId: 'PLR',
    playerNation: plr,
    target: trg,
    key,
    currentRel: rel,
    totalPlayerGarrison: 2000,
    tick: 100,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: simmeringTerrs,
    relations: { [key]: rel },
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(agitated?.territories?.TRG_2.unrest, 25 + INCITE_REBEL_AGITATION_GAIN);
  assert.equal(agitated?.territories?.TRG_2.rebelHeld, undefined);
  assert.equal(agitated?.nations?.PLR.treasury, 1500 - INCITE_REBEL_GOLD_COST);
  assert.equal(
    agitated?.nations?.PLR.spyNetworks?.TRG.progress,
    Number((72 - INCITE_REBEL_PROGRESS_COST).toFixed(1))
  );

  // Cooldown blocks repeat spamming immediately after
  const cooldownCheck = evaluateInciteRebellionReadiness({
    actor: plr,
    target: trg,
    rel,
    territories: agitated!.territories!,
    tick: 120,
  });
  assert.equal(cooldownCheck.ready, false);
  assert.ok(cooldownCheck.cooldownRemaining > 0);

  // 2. Volatile non-core province -> Immediate nationless insurgent uprising
  const volatileTerrs: Record<string, Territory> = {
    PLR_1: mkTerr('PLR_1', 'PLR'),
    TRG_1: mkTerr('TRG_1', 'TRG', { isCapital: true }),
    TRG_2: mkTerr('TRG_2', 'TRG', { isCapital: false, coreOwnerId: 'OLD', unrest: 74, garrison: 3000 }),
  };
  const activeWar: ActiveWar[] = [];
  const uprising = handleEspionageAction({
    targetNationId: 'TRG',
    action: 'INCITE_REBELLION',
    playerNationId: 'PLR',
    playerNation: plr,
    target: trg,
    key,
    currentRel: rel,
    totalPlayerGarrison: 2000,
    tick: 400,
    gameMode: 'EMPIRES_1440',
    nations,
    territories: volatileTerrs,
    relations: { [key]: rel },
    wars: activeWar,
    movements: [],
    newsEvents: [],
  });
  assert.equal(uprising?.territories?.TRG_2.rebelHeld, true);
  assert.equal(uprising?.territories?.TRG_2.ownerId, 'TRG');
});
