import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
  WarJustification,
} from '../types/game';
import {
  advanceWarJustificationsOnTick,
  canStartWarJustification,
  computeJustificationDurationDays,
  generateCasusBelliPair,
} from './warJustificationEngine';
import { executeDiplomaticActionDomain } from './actions/diplomaticActions';
import { relationKey } from './worldBuilder';

function makeNation(id: string, overrides: Partial<Nation> = {}): Nation {
  return {
    id,
    name: id,
    flagCode: id.slice(0, 3).toUpperCase(),
    color: '#336699',
    capitalTerritoryId: `${id}_CAP`,
    ideology: 'MONARCHY',
    treasury: 2000,
    manpower: 30000,
    stability: 75,
    inflation: 1,
    researchPoints: 50,
    diplomacyPoints: 5,
    taxRate: 25,
    budget: { military: 35, economy: 30, research: 15, welfare: 20 },
    aggressiveExpansion: 5,
    unlockedTechs: [],
    enactedReforms: [],
    recruitedGeneralIds: [],
    activeGeneralId: null,
    isEliminated: false,
    ...overrides,
  } as unknown as Nation;
}

function makeTerritory(id: string, ownerId: string, neighbors: string[] = []): Territory {
  return {
    id,
    name: `${id} Eyaleti`,
    ownerId,
    coreOwnerId: ownerId,
    garrison: 12000,
    economy: 120,
    population: 1_500_000,
    unrest: 0,
    isCapital: true,
    neighbors,
    centroid: [30, 40],
    buildings: {},
  } as unknown as Territory;
}

test('generateCasusBelliPair produces 1 LEGITIMATE + 1 ABSURD option and varies across ticks', () => {
  const player = makeNation('TUR', { name: 'Osmanlı İmparatorluğu (1440)' });
  const target = makeNation('VEN', { name: 'Venedik Cumhuriyeti (1440)' });

  const pairA = generateCasusBelliPair({
    attacker: player,
    target,
    gameMode: 'EMPIRES_1440',
    tick: 120,
    seed: 1,
  });
  const pairB = generateCasusBelliPair({
    attacker: player,
    target,
    gameMode: 'EMPIRES_1440',
    tick: 245,
    seed: 2,
  });

  assert.equal(pairA.length, 2);
  assert.ok(pairA.some((o) => o.kind === 'LEGITIMATE'));
  assert.ok(pairA.some((o) => o.kind === 'ABSURD'));

  const absurdA = pairA.find((o) => o.kind === 'ABSURD')!;
  const legitA = pairA.find((o) => o.kind === 'LEGITIMATE')!;
  assert.ok(
    absurdA.thirdPartyRelationPenalty <= -10,
    'Absurd pretext must carry third-party relation penalty'
  );
  assert.equal(
    legitA.thirdPartyRelationPenalty,
    0,
    'Legitimate pretext must not penalize third parties'
  );
  assert.equal(
    absurdA.dpCostOverride,
    0,
    'Absurd pretext must remain usable at 0 DP'
  );

  assert.notEqual(
    `${pairA[0].title}|${pairA[1].title}`,
    `${pairB[0].title}|${pairB[1].title}`,
    'Casus belli titles should vary across different ticks/runs'
  );
});

test('computeJustificationDurationDays scales with relations within multi-month bounds', () => {
  const player = makeNation('TUR');
  const hostileDays = computeJustificationDurationDays({
    attacker: player,
    relationScore: -80,
  });
  const neutralDays = computeJustificationDurationDays({
    attacker: player,
    relationScore: 0,
  });
  const friendlyDays = computeJustificationDurationDays({
    attacker: player,
    relationScore: 60,
  });

  assert.ok(hostileDays >= 45 && hostileDays <= 95);
  assert.ok(neutralDays >= 45 && neutralDays <= 95);
  assert.ok(friendlyDays >= 45 && friendlyDays <= 95);
  assert.ok(
    hostileDays < friendlyDays,
    'Worse relations should justify faster than friendly relations'
  );
});

test('advanceWarJustificationsOnTick marks player justification READY with 2 options and pauses game', () => {
  const nations: Record<string, Nation> = {
    TUR: makeNation('TUR', { name: 'Türkiye' }),
    GRC: makeNation('GRC', { name: 'Yunanistan' }),
  };
  const just: WarJustification = {
    id: 'just_1',
    attackerId: 'TUR',
    targetNationId: 'GRC',
    startedTick: 10,
    readyTick: 70,
    durationDays: 60,
    status: 'PREPARING',
    calledAllyIds: [],
  };

  // Before readyTick -> remains PREPARING
  const mid = advanceWarJustificationsOnTick({
    justifications: [just],
    playerNationId: 'TUR',
    nations,
    relations: {},
    wars: [],
    nextTick: 50,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(mid.justifications[0].status, 'PREPARING');
  assert.equal(mid.shouldPause, false);

  // At readyTick -> transitions to READY with 2 options and pauses
  const ready = advanceWarJustificationsOnTick({
    justifications: [just],
    playerNationId: 'TUR',
    nations,
    relations: {},
    wars: [],
    nextTick: 70,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(ready.justifications[0].status, 'READY');
  assert.equal(ready.justifications[0].options?.length, 2);
  assert.equal(ready.playerReadyJustifiedId, 'just_1');
  assert.equal(ready.shouldPause, true);
});

test('ABSURD Casus Belli declares war at 0 DP and lowers third-party relations while LEGITIMATE preserves them', () => {
  const mkSetup = () => {
    const nations: Record<string, Nation> = {
      TUR: makeNation('TUR', {
        name: 'Osmanlı',
        diplomacyPoints: 0,
        aggressiveExpansion: 10,
      }),
      VEN: makeNation('VEN', { name: 'Venedik' }),
      HUN: makeNation('HUN', { name: 'Macaristan' }),
      FRA: makeNation('FRA', { name: 'Fransa' }),
    };
    const territories: Record<string, Territory> = {
      TUR_CAP: makeTerritory('TUR_CAP', 'TUR', ['VEN_CAP', 'HUN_CAP']),
      VEN_CAP: makeTerritory('VEN_CAP', 'VEN', ['TUR_CAP', 'FRA_CAP']),
      HUN_CAP: makeTerritory('HUN_CAP', 'HUN', ['TUR_CAP']),
      FRA_CAP: makeTerritory('FRA_CAP', 'FRA', ['VEN_CAP']),
    };
    const relations: Record<string, DiplomaticRelation> = {
      [relationKey('TUR', 'VEN')]: {
        nationA: 'TUR',
        nationB: 'VEN',
        score: 15, // Above -30, yet justified war must proceed!
        isAllied: false,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasEmbargo: false,
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      },
      [relationKey('TUR', 'HUN')]: {
        nationA: 'HUN',
        nationB: 'TUR',
        score: 20,
        isAllied: false,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasEmbargo: false,
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      },
      [relationKey('TUR', 'FRA')]: {
        nationA: 'FRA',
        nationB: 'TUR',
        score: 10,
        isAllied: false,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasEmbargo: false,
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      },
    };
    return { nations, territories, relations };
  };

  // 1. ABSURD pretext
  const setupAbsurd = mkSetup();
  const pair = generateCasusBelliPair({
    attacker: setupAbsurd.nations.TUR,
    target: setupAbsurd.nations.VEN,
    gameMode: 'EMPIRES_1440',
    tick: 80,
  });
  const absurdOpt = pair.find((o) => o.kind === 'ABSURD')!;
  const resAbsurd = executeDiplomaticActionDomain({
    targetNationId: 'VEN',
    action: 'DECLARE_WAR',
    playerNationId: 'TUR',
    totalPlayerGarrison: 12000,
    tick: 80,
    gameMode: 'EMPIRES_1440',
    nations: setupAbsurd.nations,
    territories: setupAbsurd.territories,
    relations: setupAbsurd.relations,
    wars: [],
    movements: [],
    newsEvents: [],
    casusBelli: absurdOpt,
  });

  assert.equal(
    resAbsurd.wars?.length,
    1,
    'War must start even at 0 DP and +15 relation'
  );
  assert.equal(resAbsurd.warAnnouncement?.casusBelliTitle, absurdOpt.title);
  const hunRelAfterAbsurd =
    resAbsurd.relations?.[relationKey('TUR', 'HUN')]?.score ?? 20;
  assert.ok(
    hunRelAfterAbsurd < 20,
    `Third-party neighbor Hungary relation must drop (got ${hunRelAfterAbsurd})`
  );

  // 2. LEGITIMATE pretext
  const setupLegit = mkSetup();
  setupLegit.nations.TUR.diplomacyPoints = 5;
  const legitOpt = pair.find((o) => o.kind === 'LEGITIMATE')!;
  const resLegit = executeDiplomaticActionDomain({
    targetNationId: 'VEN',
    action: 'DECLARE_WAR',
    playerNationId: 'TUR',
    totalPlayerGarrison: 12000,
    tick: 80,
    gameMode: 'EMPIRES_1440',
    nations: setupLegit.nations,
    territories: setupLegit.territories,
    relations: setupLegit.relations,
    wars: [],
    movements: [],
    newsEvents: [],
    casusBelli: legitOpt,
  });

  assert.equal(resLegit.wars?.length, 1);
  const hunRelAfterLegit =
    resLegit.relations?.[relationKey('TUR', 'HUN')]?.score ?? 20;
  assert.ok(
    hunRelAfterAbsurd <= hunRelAfterLegit - 15,
    `Absurd pretext (${hunRelAfterAbsurd}) must penalize third-party neighbor relations much more than legitimate pretext (${hunRelAfterLegit})`
  );
});

test('AI war justification against player backs down if relations improve >= +10, else declares war at readyTick', () => {
  const nations: Record<string, Nation> = {
    TUR: makeNation('TUR', { name: 'Türkiye' }),
    RUS: makeNation('RUS', { name: 'Rusya' }),
  };
  const aiJust: WarJustification = {
    id: 'ai_just_1',
    attackerId: 'RUS',
    targetNationId: 'TUR',
    startedTick: 20,
    readyTick: 80,
    durationDays: 60,
    status: 'PREPARING',
    calledAllyIds: [],
  };

  // Case A: Player improved relations to +15 by readyTick -> AI cancels war justification!
  const friendlyRelations: Record<string, DiplomaticRelation> = {
    [relationKey('RUS', 'TUR')]: {
      nationA: 'RUS',
      nationB: 'TUR',
      score: 15,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };
  const defused = advanceWarJustificationsOnTick({
    justifications: [aiJust],
    playerNationId: 'TUR',
    nations,
    relations: friendlyRelations,
    wars: [],
    nextTick: 80,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(
    defused.justifications.length,
    0,
    'AI justification should be cancelled once player improves relations >= +10'
  );
  assert.equal(defused.newWars.length, 0);

  // Case B: Hostile relations persist until readyTick -> AI declares war
  const hostileRelations: Record<string, DiplomaticRelation> = {
    [relationKey('RUS', 'TUR')]: {
      nationA: 'RUS',
      nationB: 'TUR',
      score: -55,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };
  const executed = advanceWarJustificationsOnTick({
    justifications: [aiJust],
    playerNationId: 'TUR',
    nations,
    relations: hostileRelations,
    wars: [] as ActiveWar[],
    nextTick: 80,
    gameMode: 'STANDARD_2026',
  });
  assert.equal(executed.justifications.length, 0);
  assert.equal(
    executed.newWars.length,
    1,
    'AI must declare war when justification completes'
  );
  assert.equal(executed.newWars[0].attackerId, 'RUS');
  assert.equal(executed.newWars[0].defenderId, 'TUR');
  assert.equal(
    executed.warAnnouncements.length,
    1,
    'AI war execution must trigger WarAnnouncement'
  );
});

test('same-day war preparations do not create duplicate wars when an attacker already joined as an ally', () => {
  const nations = { TUR: makeNation('TUR'), A: makeNation('A'), B: makeNation('B'), C: makeNation('C') };
  const relations: Record<string, DiplomaticRelation> = {
    [relationKey('A', 'B')]: {
      nationA: 'A', nationB: 'B', score: 60, isAllied: true,
      allianceType: 'OFFENSIVE', hasNonAggression: false, hasTradeAgreement: false,
      hasEmbargo: false, hasMilitaryAccess: false, truceUntilTick: 0,
    },
  };
  const makeJustification = (attackerId: string): WarJustification => ({
    id: `just_${attackerId}`, attackerId, targetNationId: 'TUR',
    startedTick: 0, readyTick: 60, durationDays: 60,
    status: 'PREPARING', calledAllyIds: [],
  });
  const result = advanceWarJustificationsOnTick({
    justifications: ['A', 'B', 'C'].map(makeJustification),
    nextTick: 60, playerNationId: 'TUR', gameMode: 'STANDARD_2026',
    nations, relations, wars: [],
  });
  assert.equal(result.newWars.length, 2, 'independent C can still declare a separate war');
  assert.deepEqual(result.newWars.map(w => w.attackerId), ['A', 'C']);
  assert.ok(result.newWars[0].attackers.includes('B'));
  assert.equal(result.warAnnouncements.length, 2);
  assert.equal(result.justifications.length, 0);
});


test('war justification requires relations strictly below minus thirty', () => {
  assert.equal(canStartWarJustification(0), false);
  assert.equal(canStartWarJustification(-29), false);
  assert.equal(canStartWarJustification(-30), false);
  assert.equal(canStartWarJustification(-31), true);
});


test('store blocks new preparations at -30 and allows -31 without invalidating old preparations', async () => {
  const { useGameStore } = await import('../store/useGameStore');
  const { getOrCreateRelation } = await import('./simulationEngine');
  const before = useGameStore.getState();
  const player = makeNation('TUR');
  const target = makeNation('VEN');
  const key = relationKey(player.id, target.id);
  try {
    useGameStore.setState({ playerNationId: player.id, nations: { TUR: player, VEN: target }, wars: [], tick: 10, warJustifications: [], relations: { [key]: { ...getOrCreateRelation({}, player.id, target.id), score: -30 } } });
    useGameStore.getState().startWarJustification(target.id, []);
    assert.equal(useGameStore.getState().warJustifications.length, 0);
    assert.match(useGameStore.getState().toastMessage || '', /-30'un altında/);
    useGameStore.setState({ relations: { [key]: { ...getOrCreateRelation({}, player.id, target.id), score: -31 } } });
    useGameStore.getState().startWarJustification(target.id, []);
    assert.equal(useGameStore.getState().warJustifications.length, 1);
    useGameStore.setState({ relations: { [key]: { ...getOrCreateRelation({}, player.id, target.id), score: 0 } } });
    useGameStore.getState().startWarJustification(target.id, []);
    assert.equal(useGameStore.getState().warJustifications.length, 1);
    assert.match(useGameStore.getState().toastMessage || '', /zaten hazırlanıyor/);
  } finally {
    useGameStore.setState(before);
  }
});
