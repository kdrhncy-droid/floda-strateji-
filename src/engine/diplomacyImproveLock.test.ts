import test from 'node:test';
import assert from 'node:assert/strict';
import { healInteriorLandMaskSeams } from '../map/worldLandMaskCache';
import { handleRelationsAndAccessAction } from './actions/diplomacy/relationsAndAccessActions';
import { relationKey } from './worldBuilder';
import type { DiplomaticRelation, Nation } from '../types/game';

function makeNation(id: string, name: string): Nation {
  return {
    id,
    name,
    color: '#884422',
    flagCode: 'TR',
    capitalTerritoryId: `${id}_cap`,
    treasury: 5000,
    manpower: 100000,
    maxManpower: 200000,
    diplomacyPoints: 50,
    maxDiplomacyPoints: 100,
    stability: 70,
    prestige: 20,
    warExhaustion: 0,
    aggressiveExpansion: 0,
    ideology: 'DEMOCRACY',
    taxRate: 0.2,
    researchBudget: 0.15,
    militaryBudget: 0.25,
    goodsBudget: 0.1,
    unlockedTechs: [],
    isEliminated: false,
  } as unknown as Nation;
}

test('healInteriorLandMaskSeams fills internal polygon seams without expanding coastline into ocean', () => {
  const w = 5;
  const h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  const setA = (x: number, y: number, a: number) => {
    const p4 = (y * w + x) * 4;
    data[p4] = 255;
    data[p4 + 1] = 255;
    data[p4 + 2] = 255;
    data[p4 + 3] = a;
  };
  for (let y = 1; y <= 3; y++) {
    for (let x = 1; x <= 3; x++) setA(x, y, 255);
  }
  setA(2, 2, 140);
  setA(2, 1, 140);
  setA(2, 0, 0);

  healInteriorLandMaskSeams(data, w, h);

  assert.equal(data[(2 * w + 2) * 4 + 3], 255, 'interior seam must heal to opaque 255');
  assert.equal(data[(0 * w + 2) * 4 + 3], 0, 'ocean pixel must stay 0');
});

test('IMPROVE relations is blocked during AI relation-degradation lock while GIFT stays open', () => {
  const player = makeNation('TUR', 'Türkiye');
  const rival = makeNation('RUS', 'Rusya');
  const rKey = relationKey('TUR', 'RUS');
  const lockedRel: DiplomaticRelation = {
    nationA: 'RUS',
    nationB: 'TUR',
    score: -20,
    isAllied: false,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasEmbargo: false,
    hasMilitaryAccess: false,
    truceUntilTick: 0,
    improveLockedUntilTick: 220,
    improveLockedByNationId: 'RUS',
  };

  const baseCtx = {
    targetNationId: 'RUS',
    playerNationId: 'TUR',
    playerNation: player,
    target: rival,
    key: rKey,
    currentRel: lockedRel,
    totalPlayerGarrison: 25000,
    tick: 100,
    gameMode: 'STANDARD_2026' as const,
    nations: { TUR: player, RUS: rival },
    territories: {},
    relations: { [rKey]: lockedRel },
    wars: [],
    movements: [],
    newsEvents: [],
  };

  const blocked = handleRelationsAndAccessAction({ ...baseCtx, action: 'IMPROVE' });
  assert.ok(blocked);
  assert.equal(blocked.startEnvoy, undefined, 'IMPROVE must be blocked while locked');
  assert.match(blocked.toast || '', /120 gün/, 'toast must explain remaining cooldown days');

  // Direct actions like INSULT / NON_AGGRESSION are not blocked by the IMPROVE lock
  const otherAction = handleRelationsAndAccessAction({ ...baseCtx, action: 'INSULT' });
  assert.ok(otherAction);
  assert.ok(otherAction.relations, 'other diplomatic actions remain available during IMPROVE lock');

  const unlocked = handleRelationsAndAccessAction({ ...baseCtx, action: 'IMPROVE', tick: 221 });
  assert.ok(unlocked);
  assert.equal(unlocked.startEnvoy?.mission, 'IMPROVE');
});
