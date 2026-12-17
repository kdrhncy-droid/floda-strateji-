import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from '../worldBuilder';
import { relationKey } from '../core/diplomacyHelpers';
import {
  CUSTOM_ANNEX_BASE_RELATION_PENALTY,
  CUSTOM_PLAYER_NATION_ID,
  analyzeCustomNationContiguity,
  applyCustomNationToWorldBundle,
  computeCustomNationDraftPreview,
  createDefaultCustomNationDraft,
  isProvinceAdjacentToSelection,
} from './customNationBuilder';
import {
  CUSTOM_NATION_DRAFT_STORAGE_KEY,
  formatCustomNationHighlightLabel,
  loadPersistedCustomNationDraft,
  savePersistedCustomNationDraft,
} from '../../store/slices/customNationSlice';
import { useGameStore } from '../../store/useGameStore';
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

test('P2-6 & P2-7: extraTechCount differentiates classes (+1 vs +2) and army preview matches actual sum of garrisons exactly', () => {
  const bundle = initializeWorld2026('WW2_1934');
  const sampleIds = Object.keys(bundle.territories).slice(0, 5);
  const baseDraft = {
    ...createDefaultCustomNationDraft(),
    provinceIds: sampleIds,
    capitalTerritoryId: sampleIds[0],
  };

  const balancedPreview = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'BALANCED' },
    bundle.territories,
    'WW2_1934'
  );
  const tradePreview = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'TRADE_REPUBLIC' },
    bundle.territories,
    'WW2_1934'
  );
  const militaryPreview = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'MILITARY_EMPIRE' },
    bundle.territories,
    'WW2_1934'
  );
  const sciencePreview = computeCustomNationDraftPreview(
    { ...baseDraft, classId: 'SCIENCE_ACADEMY' },
    bundle.territories,
    'WW2_1934'
  );

  assert.equal(balancedPreview.provinceCount, 5);
  assert.equal(balancedPreview.startingTechCount, 1);
  assert.equal(sciencePreview.startingTechCount, 2);
  assert.ok(tradePreview.startingTreasury > balancedPreview.startingTreasury);
  assert.ok(militaryPreview.startingArmy > balancedPreview.startingArmy);
  assert.ok(militaryPreview.startingManpower > balancedPreview.startingManpower);

  // Verify actual applied bundle matches preview.startingArmy to the single soldier AND respects extraTechCount
  const appliedBalanced = applyCustomNationToWorldBundle({
    bundle,
    draft: { ...baseDraft, classId: 'BALANCED' },
    gameMode: 'WW2_1934',
  });
  const appliedScience = applyCustomNationToWorldBundle({
    bundle,
    draft: { ...baseDraft, classId: 'SCIENCE_ACADEMY' },
    gameMode: 'WW2_1934',
  });

  assert.equal(
    appliedBalanced.bundle.nations[CUSTOM_PLAYER_NATION_ID].unlockedTechs.length,
    1,
    'BALANCED class must receive exactly 1 starter tech (+1)'
  );
  assert.equal(
    appliedScience.bundle.nations[CUSTOM_PLAYER_NATION_ID].unlockedTechs.length,
    2,
    'SCIENCE_ACADEMY class must receive exactly 2 starter techs (+2)'
  );

  const actualBalancedArmySum = sampleIds.reduce(
    (sum, id) => sum + (appliedBalanced.bundle.territories[id]?.garrison || 0),
    0
  );
  assert.equal(
    balancedPreview.startingArmy,
    actualBalancedArmySum,
    'Preview startingArmy must exactly equal total garrison placed across all provinces'
  );

  const appliedSingle = applyCustomNationToWorldBundle({
    bundle,
    draft: { ...baseDraft, provinceIds: [sampleIds[0]], capitalTerritoryId: sampleIds[0] },
    gameMode: 'WW2_1934',
  });
  const previewSingle = computeCustomNationDraftPreview(
    { ...baseDraft, provinceIds: [sampleIds[0]], capitalTerritoryId: sampleIds[0] },
    bundle.territories,
    'WW2_1934'
  );
  assert.equal(
    previewSingle.startingArmy,
    appliedSingle.bundle.territories[sampleIds[0]].garrison
  );
});

test('P2-11: applyCustomNationToWorldBundle reassigns AI capitals and sets hostile starting relations with annexed nations', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const nationsList = Object.values(bundle.nations);
  const multiNations = nationsList.filter((n) => {
    const owned = Object.values(bundle.territories).filter((t) => t.ownerId === n.id);
    return owned.length >= 3;
  });
  const n1 = multiNations[0];
  const n2 = multiNations[1];
  assert.ok(n1 && n2);

  // Take n1's capital and 1 non-capital province from n2
  const terr1 =
    bundle.territories[n1.capitalTerritoryId] ||
    Object.values(bundle.territories).find((t) => t.ownerId === n1.id)!;
  const terr2 = Object.values(bundle.territories).find(
    (t) => t.ownerId === n2.id && t.id !== n2.capitalTerritoryId && !t.isCapital
  )!;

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
  assert.equal(customNat.unlockedTechs.length, 2);
  assert.equal(customNat.ruler?.name, 'Sultan Alp');

  assert.equal(applied.bundle.territories[terr1.id].ownerId, CUSTOM_PLAYER_NATION_ID);
  assert.equal(applied.bundle.territories[terr1.id].coreOwnerId, CUSTOM_PLAYER_NATION_ID);
  assert.equal(applied.bundle.territories[terr1.id].isCapital, true);

  assert.equal(applied.bundle.nations[n1.id].isEliminated, false);
  assert.equal(applied.bundle.nations[n2.id].isEliminated, false);
  assert.notEqual(applied.bundle.nations[n1.id].capitalTerritoryId, terr1.id);

  const relN1 = applied.bundle.relations[relationKey(CUSTOM_PLAYER_NATION_ID, n1.id)];
  const relN2 = applied.bundle.relations[relationKey(CUSTOM_PLAYER_NATION_ID, n2.id)];
  assert.ok(relN1, 'Annexed nation n1 must have a starting relation entry');
  assert.ok(relN2, 'Annexed nation n2 must have a starting relation entry');
  assert.equal(
    relN2.score,
    CUSTOM_ANNEX_BASE_RELATION_PENALTY,
    'Single non-capital annexation must start at -40 relation'
  );
  assert.ok(
    relN1.score < relN2.score && relN1.score <= -55,
    `Taking n1 capital must impose steeper hostility than non-capital (${relN1.score} vs ${relN2.score})`
  );
});

test('P2-9, P2-10, P2-12: contiguity analysis, consistent 0-province labels, contiguousOnly guard, and draft persistence', () => {
  const bundle = initializeWorld2026('EMPIRES_1440');
  const allTerrs = Object.values(bundle.territories);
  const first = allTerrs.find((t) => (t.neighbors || []).length > 0)!;
  const neighborId = first.neighbors.find((id) => Boolean(bundle.territories[id]))!;
  const farTerr = allTerrs.find(
    (t) =>
      t.id !== first.id &&
      t.id !== neighborId &&
      !(first.neighbors || []).includes(t.id) &&
      !(bundle.territories[neighborId]?.neighbors || []).includes(t.id)
  )!;

  // 1. Contiguity analyzer detects connected vs disconnected clusters
  const connectedReport = analyzeCustomNationContiguity(
    [first.id, neighborId],
    bundle.territories,
    first.id
  );
  assert.equal(connectedReport.isContiguous, true);
  assert.equal(connectedReport.componentCount, 1);
  assert.deepEqual(connectedReport.disconnectedProvinceIds, []);

  const splitReport = analyzeCustomNationContiguity(
    [first.id, neighborId, farTerr.id],
    bundle.territories,
    first.id
  );
  assert.equal(splitReport.isContiguous, false);
  assert.equal(splitReport.componentCount, 2);
  assert.deepEqual(splitReport.disconnectedProvinceIds, [farTerr.id]);
  assert.equal(isProvinceAdjacentToSelection(neighborId, [first.id], bundle.territories), true);
  assert.equal(isProvinceAdjacentToSelection(farTerr.id, [first.id], bundle.territories), false);

  // 2. Consistent 0-province highlight label across open, rename, and removing last province
  useGameStore.setState({ territories: bundle.territories });
  useGameStore.getState().resetCustomNationDraft();
  useGameStore.getState().openCustomNationCreator();
  assert.equal(useGameStore.getState().mapHighlightLabel, 'Haritadan eyalet seçin');

  useGameStore.getState().updateCustomNationDraft({ countryName: 'Kızıl Kartal' });
  assert.equal(
    useGameStore.getState().mapHighlightLabel,
    'Haritadan eyalet seçin',
    'Renaming at 0 provinces must keep consistent prompt instead of "(0 il)"'
  );

  useGameStore.getState().toggleCustomNationProvince(first.id);
  assert.equal(useGameStore.getState().mapHighlightLabel, 'Kızıl Kartal (1 il)');

  // Enabling contiguousOnly blocks distant province but permits adjacent province
  useGameStore.getState().updateCustomNationDraft({ contiguousOnly: true });
  useGameStore.getState().toggleCustomNationProvince(farTerr.id);
  assert.deepEqual(useGameStore.getState().customNationDraft.provinceIds, [first.id]);
  assert.ok(useGameStore.getState().toastMessage?.includes('Komşu il modu'));

  useGameStore.getState().toggleCustomNationProvince(neighborId);
  assert.deepEqual(useGameStore.getState().customNationDraft.provinceIds, [first.id, neighborId]);

  // Removing both provinces returns consistently to 'Haritadan eyalet seçin'
  useGameStore.getState().toggleCustomNationProvince(neighborId);
  useGameStore.getState().toggleCustomNationProvince(first.id);
  assert.equal(useGameStore.getState().mapHighlightLabel, 'Haritadan eyalet seçin');
  assert.equal(
    formatCustomNationHighlightLabel(createDefaultCustomNationDraft()),
    'Haritadan eyalet seçin'
  );

  // 3. Draft persistence round-trip with mock localStorage
  const storageMap = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
    },
  };
  try {
    const customDraft = {
      ...createDefaultCustomNationDraft(),
      countryName: 'Kalıcı Devlet',
      classId: 'NAVAL_POWER' as const,
      mapColor: '#2563EB',
      provinceIds: [first.id, neighborId],
      capitalTerritoryId: neighborId,
      contiguousOnly: true,
    };
    savePersistedCustomNationDraft(customDraft);
    assert.ok(storageMap.has(CUSTOM_NATION_DRAFT_STORAGE_KEY));

    const reloaded = loadPersistedCustomNationDraft();
    assert.equal(reloaded.countryName, 'Kalıcı Devlet');
    assert.equal(reloaded.classId, 'NAVAL_POWER');
    assert.equal(reloaded.mapColor, '#2563EB');
    assert.deepEqual(reloaded.provinceIds, [first.id, neighborId]);
    assert.equal(reloaded.capitalTerritoryId, neighborId);
    assert.equal(reloaded.contiguousOnly, true);

    // Corrupt JSON recovers safely to defaults
    storageMap.set(CUSTOM_NATION_DRAFT_STORAGE_KEY, '{broken_json');
    const recovered = loadPersistedCustomNationDraft();
    assert.equal(recovered.countryName, 'Yeni İmparatorluk');
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
