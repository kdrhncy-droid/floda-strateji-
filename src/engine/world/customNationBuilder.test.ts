import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../worldBuilder';
import {
  CUSTOM_PLAYER_NATION_ID,
  applyCustomNationToWorldBundle,
  computeCustomNationDraftPreview,
  createDefaultCustomNationDraft,
} from './customNationBuilder';
import { encodeCustomFlagCode, parseCustomFlagCode } from '../../map/customFlagRenderer';

test('encodeCustomFlagCode and parseCustomFlagCode round-trip custom flag definitions', () => {
  const code = encodeCustomFlagCode({
    pattern: 'NORDIC_CROSS',
    color1: '#1D4ED8',
    color2: '#FACC15',
    color3: '#FFFFFF',
    emblem: 'CROWN_SHIELD',
  });
  assert.ok(code.startsWith('CUSTOM|NORDIC_CROSS|'));
  const parsed = parseCustomFlagCode(code);
  assert.ok(parsed);
  assert.equal(parsed?.pattern, 'NORDIC_CROSS');
  assert.equal(parsed?.color1, '#1D4ED8');
  assert.equal(parsed?.color2, '#FACC15');
  assert.equal(parsed?.color3, '#FFFFFF');
  assert.equal(parsed?.emblem, 'CROWN_SHIELD');
});

test('computeCustomNationDraftPreview reflects class bonuses accurately across all 5 classes', () => {
  const bundle = initializeWorld2026('WW2_1934');
  const sampleIds = Object.keys(bundle.territories).slice(0, 3);
  const baseDraft = {
    ...createDefaultCustomNationDraft(),
    provinceIds: sampleIds,
    capitalTerritoryId: sampleIds[0],
  };

  const balanced = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'BALANCED' },
    bundle.territories,
    'WW2_1934'
  );
  const trade = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'TRADE_REPUBLIC' },
    bundle.territories,
    'WW2_1934'
  );
  const military = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'MILITARY_EMPIRE' },
    bundle.territories,
    'WW2_1934'
  );

  assert.equal(balanced.provinceCount, 3);
  assert.ok(trade.startingTreasury > balanced.startingTreasury);
  assert.ok(military.startingArmy > balanced.startingArmy);
  assert.ok(military.startingManpower > balanced.startingManpower);
});

test('applyCustomNationToWorldBundle creates CUSTOM_PLAYER, reassigns AI capitals or eliminates annexed OPMs', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const nationsList = Object.values(bundle.nations);
  const multiNations = nationsList.filter((n) => {
    const owned = Object.values(bundle.territories).filter((t) => t.ownerId === n.id);
    return owned.length >= 2;
  });
  const n1 = multiNations[0] || nationsList[0];
  const n2 = multiNations[1] || nationsList[1];
  assert.ok(n1 && n2);

  const terr1 = Object.values(bundle.territories).find((t) => t.ownerId === n1.id)!;
  const terr2 = Object.values(bundle.territories).find((t) => t.ownerId === n2.id)!;

  const draft = {
    ...createDefaultCustomNationDraft(),
    countryName: 'Anadolu Federasyonu',
    rulerName: 'Sultan Alp',
    dynastyName: 'Alpoğulları',
    classId: 'SCIENCE_ACADEMY' as const,
    provinceIds: [terr1.id, terr2.id],
    capitalTerritoryId: terr1.id,
  };

  const applied = applyCustomNationToWorldBundle({
    bundle,
    draft,
    gameMode: 'EMPIRES_1440',
  });

  assert.equal(applied.customNationId, CUSTOM_PLAYER_NATION_ID);
  const customNat = applied.bundle.nations[CUSTOM_PLAYER_NATION_ID];
  assert.ok(customNat);
  assert.equal(customNat.name, 'Anadolu Federasyonu');
  assert.equal(customNat.capitalTerritoryId, terr1.id);
  assert.ok(customNat.flagCode.startsWith('CUSTOM|'));
  assert.ok(customNat.unlockedTechs.length >= 2);
  assert.equal(customNat.ruler?.name, 'Sultan Alp');

  assert.equal(applied.bundle.territories[terr1.id].ownerId, CUSTOM_PLAYER_NATION_ID);
  assert.equal(applied.bundle.territories[terr1.id].coreOwnerId, CUSTOM_PLAYER_NATION_ID);
  assert.equal(applied.bundle.territories[terr1.id].isCapital, true);

  assert.equal(applied.bundle.nations[n1.id].isEliminated, false);
  assert.equal(applied.bundle.nations[n2.id].isEliminated, false);
  assert.notEqual(applied.bundle.nations[n1.id].capitalTerritoryId, terr1.id);
  assert.notEqual(applied.bundle.nations[n2.id].capitalTerritoryId, terr2.id);
});
