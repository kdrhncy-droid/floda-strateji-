import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPITAL_BASE_CASUALTY_REDUCTION,
  CAPITAL_BASE_DEFENSE_BONUS,
  CAPITAL_RELOCATION_COOLDOWN_TICKS,
  CAPITAL_SIEGE_SPEED_MULT,
  CAPITAL_TRANSITION_TICKS,
  computeCapitalDefenseBonuses,
  ensureNationValidCapital,
  evaluateCapitalRelocation,
  relocateCapitalDomain,
} from './capitalRelocationEngine';
import {
  computeOverlordVassalLedger,
  computeVassalLibertyProfile,
  evaluateWeeklyVassalGovernanceAndRebellions,
  pacifyVassalDomain,
  releaseVassalDomain,
  setVassalPolicyDomain,
  VASSAL_ANNEX_MAX_LIBERTY_DESIRE,
} from './vassalGovernanceEngine';
import {
  checkStraitCrossingBlock,
  evaluateWeeklyAiStraitPolicies,
  setStraitPolicyDomain,
} from './straitPolicyEngine';
import {
  calculateNationTradeAndStraits,
  STRATEGIC_STRAITS,
} from './straitsAndTradeEngine';
import {
  computeArmyCombatQualityProfile,
  computeCombatStrength,
} from './core/combatAndNavalCalc';
import { calculateNationEconomy } from './simulationEngine';
import { executeDiplomaticActionDomain } from './diplomacyAndWarActions';
import { hydrateSavedPayload } from './savePayloadHydrator';
import { useGameStore } from '../store/useGameStore';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../types/game';
import { getOrCreateRelation, relationKey } from './core/diplomacyHelpers';

function freshScenario(mode: 'EMPIRES_1440' | 'STANDARD_2026' = 'STANDARD_2026', nationId = '792') {
  useGameStore.getState().selectScenarioMode(mode);
  useGameStore.getState().selectPlayerNation(nationId);
  useGameStore.getState().startNewGame();
  return useGameStore.getState();
}

test('v1.8.0 Capital Relocation enforces guards, transfers palace, ramps defense over 90d, and boosts capital combat', () => {
  const s = freshScenario('STANDARD_2026', '792');
  const nation = { ...s.nations['792'], treasury: 5000, legacyPoints: 80 };
  const owned = Object.values(s.territories).filter((t) => t.ownerId === '792');
  const oldCap = owned.find((t) => t.isCapital || t.id === nation.capitalTerritoryId)!;
  const target = owned.find((t) => t.id !== oldCap.id)!;
  assert.ok(oldCap && target, 'Turkey must have at least 2 provinces');

  // 1. Assimilation guard (< 70% blocked)
  const lowAssimTerritories = {
    ...s.territories,
    [oldCap.id]: { ...oldCap, isCapital: true, buildings: { ...oldCap.buildings, capitalPalace: 3 } },
    [target.id]: { ...target, isCapital: false, isOccupied: false, rebelHeld: false, assimilation: 55 },
  };
  const blockedEval = evaluateCapitalRelocation({
    nation,
    targetTerritory: lowAssimTerritories[target.id],
    territories: lowAssimTerritories,
    currentTick: 100,
  });
  assert.equal(blockedEval.canRelocate, false);
  assert.match(blockedEval.reason || '', /asimilasyon/i);

  // 2. Valid relocation transfers isCapital, capitalTerritoryId, and capitalPalace
  const validTerritories = {
    ...lowAssimTerritories,
    [target.id]: { ...lowAssimTerritories[target.id], assimilation: 95 },
  };
  const reloc = relocateCapitalDomain({
    nationId: '792',
    targetTerritoryId: target.id,
    nations: { ...s.nations, '792': nation },
    territories: validTerritories,
    newsEvents: [],
    currentTick: 200,
    gameMode: 'STANDARD_2026',
  });
  assert.ok(reloc.nations && reloc.territories && reloc.newsEvents);
  assert.equal(reloc.nations['792'].capitalTerritoryId, target.id);
  assert.equal(reloc.nations['792'].capitalRelocatedTick, 200);
  assert.equal(reloc.territories[oldCap.id].isCapital, false);
  assert.equal(reloc.territories[oldCap.id].buildings.capitalPalace, 0);
  assert.equal(reloc.territories[target.id].isCapital, true);
  assert.equal(reloc.territories[target.id].buildings.capitalPalace, 3);
  assert.equal(reloc.newsEvents.length, 1);

  // 3. Cooldown guard (730 days) blocks immediate second relocation
  const cdEval = evaluateCapitalRelocation({
    nation: reloc.nations['792'],
    targetTerritory: reloc.territories[oldCap.id],
    territories: reloc.territories,
    currentTick: 250,
  });
  assert.equal(cdEval.canRelocate, false);
  assert.equal(cdEval.cooldownDaysRemaining, CAPITAL_RELOCATION_COOLDOWN_TICKS - 50);

  // 4. 90-day transition ramp: day 0 = 25% of full bonus, day 90 = 100% full bonus
  const day0 = computeCapitalDefenseBonuses(reloc.nations['792'], reloc.territories[target.id], 200);
  const day90 = computeCapitalDefenseBonuses(
    reloc.nations['792'],
    reloc.territories[target.id],
    200 + CAPITAL_TRANSITION_TICKS
  );
  assert.equal(day0.isActiveCapital, true);
  assert.equal(day0.transitionProgress, 0.25);
  assert.equal(day0.transitionDaysRemaining, CAPITAL_TRANSITION_TICKS);
  assert.equal(day90.transitionProgress, 1);
  assert.equal(day90.defenseBonusDelta, CAPITAL_BASE_DEFENSE_BONUS);
  assert.equal(day90.defenderCasualtyReduction, CAPITAL_BASE_CASUALTY_REDUCTION);
  assert.equal(day90.siegeSpeedMultiplier, CAPITAL_SIEGE_SPEED_MULT);

  // 5. Capital Defense Doctrine visibly boosts combat strength & quality profile
  const defCapital = computeCombatStrength(
    reloc.nations['792'],
    reloc.territories[target.id],
    true,
    undefined,
    200 + CAPITAL_TRANSITION_TICKS,
    'STANDARD_2026'
  );
  const defNonCapital = computeCombatStrength(
    reloc.nations['792'],
    { ...reloc.territories[target.id], isCapital: false, id: 'non_cap_clone' },
    true,
    undefined,
    200 + CAPITAL_TRANSITION_TICKS,
    'STANDARD_2026'
  );
  assert.ok(defCapital > defNonCapital + 0.1, 'Sovereign capital must gain +15% defense combat bonus');

  const qualCap = computeArmyCombatQualityProfile({
    nation: reloc.nations['792'],
    territory: reloc.territories[target.id],
    isDefender: true,
    tick: 200 + CAPITAL_TRANSITION_TICKS,
  });
  const qualNonCap = computeArmyCombatQualityProfile({
    nation: reloc.nations['792'],
    territory: { ...reloc.territories[target.id], isCapital: false, id: 'non_cap_clone' },
    isDefender: true,
    tick: 200 + CAPITAL_TRANSITION_TICKS,
  });
  assert.ok(qualCap.casualtyReduction > qualNonCap.casualtyReduction);

  // 6. AI lost-capital fallback picks strongest owned province
  const lostCapNation: Nation = { ...reloc.nations['792'], capitalTerritoryId: 'lost_city_id' };
  const fallback = ensureNationValidCapital(lostCapNation, reloc.territories);
  assert.notEqual(fallback.nation.capitalTerritoryId, 'lost_city_id');
  assert.ok(fallback.territoriesChanged?.[fallback.nation.capitalTerritoryId]?.isCapital);
});

test('v1.8.0 Advanced Vassalage computes Liberty Desire, scales tribute/manpower, gates annexation, and triggers rebellions', () => {
  const s = freshScenario('STANDARD_2026', '792');
  const overlordId = '792';
  const vassalId = '300'; // Greece
  const nations: Record<string, Nation> = {
    ...s.nations,
    [overlordId]: { ...s.nations[overlordId], treasury: 4000, diplomacyPoints: 60 },
    [vassalId]: {
      ...s.nations[vassalId],
      vassalOf: overlordId,
      vassalTributeRate: 10,
      vassalAutonomy: 'STANDARD',
    },
  };

  // 1. Tribute & Autonomy directly impact Liberty Desire and yields
  const lowProfile = computeVassalLibertyProfile({
    vassal: { ...nations[vassalId], vassalTributeRate: 0, vassalAutonomy: 'AUTONOMOUS' },
    overlord: nations[overlordId],
    territories: s.territories,
    relations: s.relations,
    wars: [],
    currentTick: 10,
  });
  const highProfile = computeVassalLibertyProfile({
    vassal: { ...nations[vassalId], vassalTributeRate: 35, vassalAutonomy: 'STRICT' },
    overlord: nations[overlordId],
    territories: s.territories,
    relations: s.relations,
    wars: [],
    currentTick: 10,
  });
  assert.ok(highProfile.libertyDesire > lowProfile.libertyDesire + 40);
  assert.equal(lowProfile.estimatedDailyTributeGold, 0);
  assert.ok(highProfile.estimatedDailyTributeGold > 0);
  assert.ok(highProfile.estimatedDailyManpower > lowProfile.estimatedDailyManpower);

  // 2. Policy toggle + Pacify + Economy integration
  const pol = setVassalPolicyDomain({
    overlordId,
    vassalId,
    tributeRate: 20,
    autonomy: 'STRICT',
    nations,
    territories: s.territories,
    relations: s.relations,
    wars: [],
    currentTick: 15,
  });
  assert.ok(pol.nations);
  assert.equal(pol.nations[vassalId].vassalTributeRate, 20);
  assert.equal(pol.nations[vassalId].vassalAutonomy, 'STRICT');

  const econOverlord = calculateNationEconomy(
    pol.nations[overlordId],
    s.territories,
    pol.nations,
    s.relations,
    [],
    [],
    'STANDARD_2026',
    [],
    { tick: 15 }
  );
  const ledger = computeOverlordVassalLedger({
    overlordId,
    nations: pol.nations,
    territories: s.territories,
    relations: s.relations,
    wars: [],
    currentTick: 15,
  });
  assert.ok(econOverlord.vassalIncome >= ledger.totalDailyTributeGold);

  const pac = pacifyVassalDomain({
    overlordId,
    vassalId,
    nations: pol.nations,
    territories: s.territories,
    relations: s.relations,
    wars: [],
    currentTick: 15,
  });
  assert.ok(pac.nations && pac.relations);
  assert.ok((pac.nations[vassalId].libertyDesire ?? 100) < (pol.nations[vassalId].libertyDesire ?? 0));

  // 3. ANNEX_VASSAL is blocked when Liberty Desire >= 45%
  const hostileRelKey = relationKey(overlordId, vassalId);
  const hostileRelations: Record<string, DiplomaticRelation> = {
    ...s.relations,
    [hostileRelKey]: {
      ...getOrCreateRelation(s.relations, overlordId, vassalId),
      score: -60,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      hasEmbargo: false,
      truceUntilTick: 0,
    },
  };
  const restlessNations: Record<string, Nation> = {
    ...nations,
    [vassalId]: { ...nations[vassalId], vassalTributeRate: 35, vassalAutonomy: 'STRICT' },
  };
  const restlessProf = computeVassalLibertyProfile({
    vassal: restlessNations[vassalId],
    overlord: restlessNations[overlordId],
    territories: s.territories,
    relations: hostileRelations,
    wars: [],
    currentTick: 50,
  });
  assert.ok(restlessProf.libertyDesire >= VASSAL_ANNEX_MAX_LIBERTY_DESIRE);

  const annexAttempt = executeDiplomaticActionDomain({
    targetNationId: vassalId,
    action: 'ANNEX_VASSAL',
    playerNationId: overlordId,
    totalPlayerGarrison: 50000,
    tick: 50,
    gameMode: 'STANDARD_2026',
    nations: restlessNations,
    territories: s.territories,
    relations: hostileRelations,
    wars: [],
    movements: [],
    newsEvents: [],
  });
  assert.equal(annexAttempt.nations, undefined, 'Annexation must be blocked when liberty desire >= 45%');
  assert.match(annexAttempt.toast || '', /Bağımsızlık isteği/i);

  // 4. Release vassal clears vassalOf, boosts relation +35, adds 2-year truce
  const relRes = releaseVassalDomain({
    overlordId,
    vassalId,
    nations,
    relations: hostileRelations,
    newsEvents: [],
    currentTick: 60,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(relRes.nations?.[vassalId].vassalOf, null);
  assert.equal(relRes.relations?.[hostileRelKey].score, -25);
  assert.equal(relRes.relations?.[hostileRelKey].truceUntilTick, 60 + 730);

  // 5. Weekly pass: rebellious AI vassal (>= 80% + strong army) launches Independence War
  const boostedTerritories: Record<string, Territory> = { ...s.territories };
  let boosted = false;
  for (const t of Object.values(boostedTerritories)) {
    if (t.ownerId === vassalId && !boosted) {
      boostedTerritories[t.id] = { ...t, garrison: 120000 };
      boosted = true;
    } else if (t.ownerId === overlordId) {
      boostedTerritories[t.id] = { ...t, garrison: 400 };
    }
  }
  const rebelNations: Record<string, Nation> = {
    ...restlessNations,
    [overlordId]: { ...restlessNations[overlordId], warExhaustion: 65, aggressiveExpansion: 75 },
  };
  const weekly = evaluateWeeklyVassalGovernanceAndRebellions({
    nations: rebelNations,
    territories: boostedTerritories,
    relations: hostileRelations,
    wars: [],
    newsEvents: [],
    playerNationId: overlordId,
    currentTick: 100,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(weekly.changed, true);
  assert.equal(weekly.nations[vassalId].vassalOf, null);
  assert.equal(weekly.wars.length, 1);
  assert.equal(weekly.wars[0].attackerId, vassalId);
  assert.equal(weekly.wars[0].defenderId, overlordId);
});

test('v1.8.0 Strait Passage Control scales tolls, blocks non-friendly crossings when CLOSED, and runs AI wartime closures', () => {
  const s = freshScenario('STANDARD_2026', '792');
  const bosphorus = STRATEGIC_STRAITS.find((st) => st.id === 'strait_bosporus')!;
  assert.ok(bosphorus && bosphorus.crossingEdges.length > 0);
  const [edgeA, edgeB] = bosphorus.crossingEdges[0];

  // Ensure Turkey controls all shores of Bosphorus
  const territories: Record<string, Territory> = { ...s.territories };
  for (const shoreId of bosphorus.shoreIds) {
    if (territories[shoreId]) {
      territories[shoreId] = { ...territories[shoreId], ownerId: '792', isOccupied: false };
    }
  }

  // 1. OPEN vs HIGH_TOLL (+45%) vs CLOSED (-40%) toll math
  const openTrade = calculateNationTradeAndStraits({
    nationId: '792',
    gameMode: 'STANDARD_2026',
    territories,
    nations: s.nations,
    relations: s.relations,
    wars: [],
  });
  const highRes = setStraitPolicyDomain({
    nationId: '792',
    straitId: bosphorus.id,
    policy: 'HIGH_TOLL',
    nations: s.nations,
    territories,
    relations: s.relations,
    wars: [],
    newsEvents: [],
    currentTick: 30,
    gameMode: 'STANDARD_2026',
  });
  assert.ok(highRes.nations);
  const highTrade = calculateNationTradeAndStraits({
    nationId: '792',
    gameMode: 'STANDARD_2026',
    territories,
    nations: highRes.nations,
    relations: highRes.relations || s.relations,
    wars: [],
  });
  assert.ok(highTrade.straitTollIncome > openTrade.straitTollIncome);

  const closedRes = setStraitPolicyDomain({
    nationId: '792',
    straitId: bosphorus.id,
    policy: 'CLOSED',
    nations: highRes.nations,
    territories,
    relations: highRes.relations || s.relations,
    wars: [],
    newsEvents: [],
    currentTick: 31,
    gameMode: 'STANDARD_2026',
  });
  assert.ok(closedRes.nations && closedRes.newsEvents);
  const closedTrade = calculateNationTradeAndStraits({
    nationId: '792',
    gameMode: 'STANDARD_2026',
    territories,
    nations: closedRes.nations,
    relations: closedRes.relations || s.relations,
    wars: [],
  });
  assert.ok(closedTrade.straitTollIncome < openTrade.straitTollIncome);

  // 2. CLOSED strait blocks neutral/hostile nation crossing, allows controller & allies
  const neutralBlock = checkStraitCrossingBlock({
    fromId: edgeA,
    toId: edgeB,
    movingNationId: '300',
    territories,
    nations: closedRes.nations,
    relations: s.relations,
    wars: [],
  });
  assert.equal(neutralBlock.blocked, true);

  const selfPass = checkStraitCrossingBlock({
    fromId: edgeA,
    toId: edgeB,
    movingNationId: '792',
    territories,
    nations: closedRes.nations,
    relations: s.relations,
    wars: [],
  });
  assert.equal(selfPass.blocked, false);

  const allyRelKey = relationKey('792', '300');
  const alliedRelations: Record<string, DiplomaticRelation> = {
    ...s.relations,
    [allyRelKey]: {
      ...getOrCreateRelation(s.relations, '792', '300'),
      score: 60,
      isAllied: true,
      hasNonAggression: true,
      hasTradeAgreement: true,
      hasMilitaryAccess: true,
      hasEmbargo: false,
      truceUntilTick: 0,
    },
  };
  const allyPass = checkStraitCrossingBlock({
    fromId: edgeA,
    toId: edgeB,
    movingNationId: '300',
    territories,
    nations: closedRes.nations,
    relations: alliedRelations,
    wars: [],
  });
  assert.equal(allyPass.blocked, false);

  // 3. Weekly AI Strait Policy: AI closes its controlled strait when at war, reopens in peace
  const warForTurkey: ActiveWar = {
    id: 'test_strait_war',
    name: 'Test War',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 10,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };
  const aiWarRes = evaluateWeeklyAiStraitPolicies({
    nations: s.nations,
    territories,
    wars: [warForTurkey],
    playerNationId: '276', // Turkey is AI here
  });
  assert.equal(aiWarRes.changed, true);
  assert.equal(aiWarRes.nations['792'].straitPolicies?.[bosphorus.id], 'CLOSED');

  const aiPeaceRes = evaluateWeeklyAiStraitPolicies({
    nations: aiWarRes.nations,
    territories,
    wars: [],
    playerNationId: '276',
  });
  assert.equal(aiPeaceRes.changed, true);
  assert.equal(aiPeaceRes.nations['792'].straitPolicies?.[bosphorus.id], 'OPEN');
});

test('v1.8.0 Save Hydration preserves new strategy fields and safely defaults legacy saves', () => {
  const s = freshScenario('STANDARD_2026', '792');
  const hydrated = hydrateSavedPayload(
    {
      gameMode: 'STANDARD_2026',
      campaignDifficulty: 'NORMAL',
      playerNationId: '792',
      tick: 300,
      hour: 12,
      worldSeed: 42,
      nations: {
        ...s.nations,
        '792': {
          ...s.nations['792'],
          capitalRelocatedTick: 180,
          straitPolicies: { strait_bosporus: 'CLOSED', bogus: 'INVALID' as never },
        },
        '300': {
          ...s.nations['300'],
          vassalOf: '792',
          vassalTributeRate: 20,
          vassalAutonomy: 'STRICT',
          libertyDesire: 68,
          vassalPacifyBonus: 12,
          vassalLastPacifiedTick: 250,
        },
      },
      territories: s.territories,
      relations: s.relations,
      wars: [],
      battles: [],
      movements: [],
      seaArmies: [],
      navalFleets: [],
      navalBattles: [],
      newsEvents: [],
    },
    s.nations,
    s.territories
  );

  assert.equal(hydrated.nations['792'].capitalRelocatedTick, 180);
  assert.deepEqual(hydrated.nations['792'].straitPolicies, { strait_bosporus: 'CLOSED' });
  assert.equal(hydrated.nations['300'].vassalTributeRate, 20);
  assert.equal(hydrated.nations['300'].vassalAutonomy, 'STRICT');
  assert.equal(hydrated.nations['300'].libertyDesire, 68);
  assert.equal(hydrated.nations['300'].vassalPacifyBonus, 12);
  assert.equal(hydrated.nations['300'].vassalLastPacifiedTick, 250);
});
