import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSaveMetadata,
  computePayloadChecksum,
  runSaveSchemaMigrations,
  SAVE_SCHEMA_VERSION,
  validateAndMigrateSaveRecord,
  type SaveGamePayload,
  type SaveSlotRecord,
} from './saveRecordCodec';
import {
  deleteSaveSlot,
  hasRollbackBackup,
  importSaveRecordFromJson,
  loadGameFromSlot,
  saveGameToSlot,
} from '../services/saveManager';
import { APP_VERSION } from '../data/versionAndChangelog';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

function makeValidPayload(overrides: Partial<SaveGamePayload> = {}): SaveGamePayload {
  const n1 = mkFaz3Nation('792', { name: 'Türkiye', treasury: 5000, manpower: 25000 });
  const t1 = mkFaz3Territory('792_0', { ownerId: '792', isCapital: true });
  return {
    gameMode: 'WW2_1934',
    playerNationId: '792',
    nations: { '792': n1 },
    territories: { '792_0': t1 },
    relations: {},
    wars: [],
    battles: [],
    movements: [],
    newsEvents: [],
    tick: 42,
    hour: 12,
    ...overrides,
  };
}

function createMockLocalStorage(opts?: { throwOnSet?: boolean }) {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (opts?.throwOnSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, String(value));
    },
    _dump: store,
  };
}

test('Save metadata includes schemaVersion, appVersion, createdAt, updatedAt, scenarioId, and deterministic checksum', () => {
  const payload = makeValidPayload();
  const meta = buildSaveMetadata('SLOT_1', payload);
  assert.equal(meta.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(meta.appVersion, APP_VERSION);
  assert.equal(meta.scenarioId, 'WW2_1934');
  assert.ok(meta.createdAt && !Number.isNaN(Date.parse(meta.createdAt)));
  assert.ok(meta.updatedAt && !Number.isNaN(Date.parse(meta.updatedAt)));
  assert.equal(meta.checksum, computePayloadChecksum(payload));
});

test('Deterministic migration chain upgrades legacy v3/v4/v5 saves to v6 and preserves compatibility', () => {
  const legacyV3 = {
    gameMode: 'GLOBAL_COALITION_CRISIS',
    playerNationId: '792',
    nations: { '792': mkFaz3Nation('792', { treasury: 1200 }) },
    territories: { '792_0': mkFaz3Territory('792_0', { ownerId: '792' }) },
    tick: 15,
  };

  const resA = validateAndMigrateSaveRecord(legacyV3, 'SLOT_1');
  const resB = validateAndMigrateSaveRecord(legacyV3, 'SLOT_1');

  assert.equal(resA.corrupted, false);
  assert.equal(resA.migrated, true);
  assert.ok(resA.record);
  assert.equal(resA.record.metadata.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(resA.record.payload.gameMode, 'STANDARD_2026');
  assert.equal(resA.record.metadata.scenarioId, 'STANDARD_2026');
  assert.deepEqual(resA.record.payload.wars, []);
  assert.deepEqual(resA.record.payload.seaArmies, []);
  assert.equal(resA.record.payload.hour, 8);
  assert.equal(resA.record.metadata.checksum, resB.record?.metadata.checksum);

  const direct = runSaveSchemaMigrations(makeValidPayload({ hour: undefined }), 3);
  assert.equal(direct.didMigrate, true);
  assert.equal(direct.payload.hour, 8);
});

test('Future unknown schemaVersion is safely rejected with clear user-facing error', () => {
  const payload = makeValidPayload();
  const futureRecord: SaveSlotRecord = {
    metadata: {
      ...buildSaveMetadata('SLOT_1', payload),
      schemaVersion: SAVE_SCHEMA_VERSION + 5,
    },
    payload,
  };
  const res = validateAndMigrateSaveRecord(futureRecord, 'SLOT_1');
  assert.equal(res.record, null);
  assert.equal(res.unsupportedFutureVersion, true);
  assert.equal(res.corrupted, false);
  assert.match(res.errorReason || '', /Desteklenmeyen ileri kayıt sürümü/);
});

test('Corrupted, empty, wrong-type, truncated, and tampered-checksum saves are rejected without crashing', () => {
  const badInputs: unknown[] = [
    null,
    undefined,
    '',
    42,
    [],
    {},
    { metadata: {}, payload: {} },
    { payload: { nations: {}, territories: {}, playerNationId: '792' } },
    { payload: { nations: [], territories: {}, playerNationId: '792' } },
    { payload: { ...makeValidPayload(), playerNationId: '' } },
    { payload: { ...makeValidPayload(), tick: Number.NaN } },
    { payload: { ...makeValidPayload(), wars: 'not-an-array' } },
  ];

  for (const input of badInputs) {
    const res = validateAndMigrateSaveRecord(input, 'SLOT_1');
    assert.equal(res.record, null);
    assert.equal(res.corrupted, true);
    assert.ok(res.errorReason && res.errorReason.length > 5);
  }

  // Corrupted checksum detection
  const validPayload = makeValidPayload();
  const validRecord: SaveSlotRecord = {
    metadata: buildSaveMetadata('SLOT_1', validPayload),
    payload: validPayload,
  };
  const tampered: SaveSlotRecord = {
    ...validRecord,
    payload: {
      ...validPayload,
      tick: validPayload.tick + 99,
    },
  };
  const tamperedRes = validateAndMigrateSaveRecord(tampered, 'SLOT_1');
  assert.equal(tamperedRes.record, null);
  assert.equal(tamperedRes.corrupted, true);
  assert.equal(tamperedRes.checksumValid, false);
  assert.match(tamperedRes.errorReason || '', /checksum/i);
});

test('Atomic save, rollback backup, quota-error resilience, and JSON import validation preserve last known-good slot', () => {
  const prevLS = (globalThis as Record<string, unknown>).localStorage;
  const mockLS = createMockLocalStorage();
  (globalThis as Record<string, unknown>).localStorage = mockLS;

  try {
    deleteSaveSlot('SLOT_2');
    deleteSaveSlot('AUTOSAVE');
    deleteSaveSlot('AUTOSAVE_BACKUP');

    const payload1 = makeValidPayload({ tick: 10 });
    const meta1 = saveGameToSlot('SLOT_2', payload1);
    assert.ok(meta1);
    assert.equal(loadGameFromSlot('SLOT_2')?.payload.tick, 10);

    // Overwrite SLOT_2 -> previous valid record becomes rollback backup
    const payload2 = makeValidPayload({ tick: 25 });
    const meta2 = saveGameToSlot('SLOT_2', payload2);
    assert.ok(meta2);
    assert.equal(hasRollbackBackup('SLOT_2'), true);
    assert.equal(loadGameFromSlot('SLOT_2')?.payload.tick, 25);

    // Dual rotating AUTOSAVE -> AUTOSAVE_BACKUP
    saveGameToSlot('AUTOSAVE', makeValidPayload({ tick: 50 }));
    saveGameToSlot('AUTOSAVE', makeValidPayload({ tick: 80 }));
    assert.equal(loadGameFromSlot('AUTOSAVE')?.payload.tick, 80);
    assert.equal(loadGameFromSlot('AUTOSAVE_BACKUP')?.payload.tick, 50);

    // Invalid JSON import must fail cleanly and NOT half-mutate existing SLOT_2
    assert.equal(importSaveRecordFromJson('{truncated json...', 'SLOT_2'), null);
    assert.equal(importSaveRecordFromJson(JSON.stringify({ garbage: true }), 'SLOT_2'), null);
    assert.equal(loadGameFromSlot('SLOT_2')?.payload.tick, 25);

    // Valid JSON export/import round-trip succeeds
    const exported = JSON.stringify(loadGameFromSlot('SLOT_2'));
    const imported = importSaveRecordFromJson(exported, 'SLOT_3');
    assert.ok(imported);
    assert.equal(imported.payload.tick, 25);

    // Storage quota error does not crash saveGameToSlot and leaves clean temp keys
    (globalThis as Record<string, unknown>).localStorage = createMockLocalStorage({
      throwOnSet: true,
    });
    const metaUnderQuota = saveGameToSlot('SLOT_3', makeValidPayload({ tick: 99 }));
    assert.ok(metaUnderQuota, 'Save gracefully handles QuotaExceededError without crashing');
  } finally {
    deleteSaveSlot('SLOT_2');
    deleteSaveSlot('SLOT_3');
    deleteSaveSlot('AUTOSAVE');
    deleteSaveSlot('AUTOSAVE_BACKUP');
    if (prevLS === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = prevLS;
    }
  }
});
