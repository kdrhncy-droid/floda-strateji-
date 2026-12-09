import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRealisticWarDeclarationFallout,
  getRealisticGeopoliticsModifiers,
} from './realisticGeopolitics';
import {
  CAMPAIGN_DIFFICULTY_ORDER,
  getCampaignDifficultyProfile,
  normalizeCampaignDifficulty,
} from './campaignDifficulty';
import { AI_AGGRESSIVENESS_OPTIONS } from './gameSettings';
import { relationKey } from './worldBuilder';
import type { DiplomaticRelation, Nation, Territory } from '../types/game';

test('REALISTIC option exists in both CampaignDifficulty and AI Aggressiveness', () => {
  assert.ok(CAMPAIGN_DIFFICULTY_ORDER.includes('REALISTIC'));
  assert.equal(normalizeCampaignDifficulty('REALISTIC'), 'REALISTIC');
  assert.equal(getCampaignDifficultyProfile('REALISTIC').label, 'Gerçekçi');
  assert.ok(AI_AGGRESSIVENESS_OPTIONS.some((o) => o.value === 'REALISTIC' && o.label === 'Gerçekçi'));
});

test('Realistic geopolitics raises AE multiplier and lowers coalition/embargo thresholds', () => {
  const normal = getRealisticGeopoliticsModifiers('NORMAL', 'NORMAL');
  const realisticDiff = getRealisticGeopoliticsModifiers('REALISTIC', 'NORMAL');
  const realisticBoth = getRealisticGeopoliticsModifiers('REALISTIC', 'REALISTIC');

  assert.equal(normal.isRealistic, false);
  assert.equal(realisticDiff.isRealistic, true);
  assert.ok(realisticDiff.aeGainMultiplier >= 1.5);
  assert.ok(realisticBoth.aeGainMultiplier > realisticDiff.aeGainMultiplier);
  assert.ok(realisticDiff.coalitionAeThreshold < normal.coalitionAeThreshold);
  assert.ok(realisticDiff.embargoAeThreshold < normal.embargoAeThreshold);
});

test('applyRealisticWarDeclarationFallout penalizes neighbors, cancels trade, and locks improve relations', () => {
  const mkNation = (id: string, name: string) =>
    ({ id, name, isEliminated: false } as unknown as Nation);
  const mkTerr = (id: string, ownerId: string, neighbors: string[]) =>
    ({ id, ownerId, neighbors } as unknown as Territory);

  const nations = {
    TUR: mkNation('TUR', 'Türkiye'),
    GRC: mkNation('GRC', 'Yunanistan'),
    BGR: mkNation('BGR', 'Bulgaristan'),
  };
  const territories = {
    t1: mkTerr('t1', 'TUR', ['t2', 't3']),
    t2: mkTerr('t2', 'GRC', ['t1']),
    t3: mkTerr('t3', 'BGR', ['t1']),
  };
  const rKey = relationKey('TUR', 'BGR');
  const relations: Record<string, DiplomaticRelation> = {
    [rKey]: {
      nationA: 'BGR',
      nationB: 'TUR',
      score: 0,
      isAllied: false,
      hasNonAggression: false,
      hasTradeAgreement: true,
      hasEmbargo: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
    },
  };

  const mods = getRealisticGeopoliticsModifiers('REALISTIC', 'REALISTIC');
  const res = applyRealisticWarDeclarationFallout({
    attackerId: 'TUR',
    defenderId: 'GRC',
    nations,
    territories,
    relations,
    tick: 100,
    mods,
  });

  assert.equal(res.alarmedNationNames.length, 1);
  assert.equal(res.cancelledTradeCount, 1);
  assert.equal(res.relations[rKey].hasTradeAgreement, false);
  assert.ok(res.relations[rKey].score <= -18);
  assert.ok((res.relations[rKey].improveLockedUntilTick ?? 0) >= 190);
});
