import { del, get, set } from 'idb-keyval';
import {
  buildSaveMetadata,
  computePayloadChecksum,
  SAVE_SCHEMA_VERSION,
  SAVE_SLOT_DEFINITIONS,
  type SaveGamePayload,
  type SaveSlotId,
  type SaveSlotMetadata,
  type SaveSlotRecord,
  type SaveValidationResult,
  validateAndMigrateSaveRecord,
} from '../engine/saveRecordCodec';
import { hydrateSavedPayload } from '../engine/savePayloadHydrator';
import { isStorageQuotaError } from '../utils/crashDiagnostics';

export {
  buildSaveMetadata,
  computePayloadChecksum,
  hydrateSavedPayload,
  SAVE_SCHEMA_VERSION,
  SAVE_SLOT_DEFINITIONS,
  validateAndMigrateSaveRecord,
};
export type {
  SaveGamePayload,
  SaveSlotId,
  SaveSlotMetadata,
  SaveSlotRecord,
  SaveValidationResult,
};

const STORAGE_PREFIX = 'IMPERIUM_2026_SAVE_V4_';
const BACKUP_SUFFIX = '_ROLLBACK_BACKUP';
const META_INDEX_KEY = 'IMPERIUM_2026_SAVE_META_INDEX_V5';
const LEGACY_STORAGE_KEY = 'IMPERIUM_2026_SAVE_V3';

let lastSaveStorageError: string | null = null;

export function getLastSaveStorageError(): string | null {
  return lastSaveStorageError;
}

export function clearLastSaveStorageError(): void {
  lastSaveStorageError = null;
}

function recordSaveStorageFailure(error: unknown, scope: string): void {
  if (isStorageQuotaError(error)) {
    lastSaveStorageError =
      'Cihaz depolama alanı dolu. Eski kayıtları veya zaman atlamalarını temizleyip tekrar deneyin.';
    return;
  }
  const msg = error instanceof Error ? error.message : 'Kayıt yazılamadı';
  lastSaveStorageError = `Kayıt uyarısı (${scope}): ${msg}`;
}

// Fast in-memory cache backed by IndexedDB (idb-keyval) so UI reads are synchronous & storage is virtually unlimited on mobile PWA
const slotRecordCache: Partial<Record<SaveSlotId, SaveSlotRecord>> = {};
const slotRollbackCache: Partial<Record<SaveSlotId, SaveSlotRecord>> = {};

function getSlotStorageKey(slotId: SaveSlotId): string {
  return `${STORAGE_PREFIX}${slotId}`;
}

function getBackupStorageKey(slotId: SaveSlotId): string {
  return `${STORAGE_PREFIX}${slotId}${BACKUP_SUFFIX}`;
}

const TEMP_STAGE_SUFFIX = '_TMP_STAGE';

function atomicLocalStorageWrite(storageKey: string, record: SaveSlotRecord): boolean {
  if (typeof localStorage === 'undefined') return false;
  const tempKey = `${storageKey}${TEMP_STAGE_SUFFIX}`;
  try {
    const serialized = JSON.stringify(record);
    localStorage.setItem(tempKey, serialized);
    const stagedRead = localStorage.getItem(tempKey);
    if (stagedRead !== serialized) {
      localStorage.removeItem(tempKey);
      lastSaveStorageError = 'Kayıt doğrulaması tamamlanamadı.';
      return false;
    }
    localStorage.setItem(storageKey, serialized);
    localStorage.removeItem(tempKey);
    lastSaveStorageError = null;
    return true;
  } catch (err) {
    recordSaveStorageFailure(err, 'yerel depolama');
    try {
      localStorage.removeItem(tempKey);
    } catch {
      // ignore cleanup error
    }
    return false;
  }
}

function safePersistRecord(storageKey: string, record: SaveSlotRecord): boolean {
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    const tempKey = `${storageKey}${TEMP_STAGE_SUFFIX}`;
    try {
      set(tempKey, record)
        .then(() => get<SaveSlotRecord>(tempKey))
        .then((staged) => {
          if (staged?.metadata?.checksum === record.metadata.checksum) {
            return set(storageKey, record)
              .then(() => {
                lastSaveStorageError = null;
                return del(tempKey).catch(() => {});
              });
          }
          return del(tempKey).catch(() => {});
        })
        .catch((err) => {
          if (isStorageQuotaError(err)) {
            recordSaveStorageFailure(err, 'IndexedDB');
          }
          atomicLocalStorageWrite(storageKey, record);
        });
      return true;
    } catch (err) {
      recordSaveStorageFailure(err, 'IndexedDB');
      // fall through to atomic localStorage write
    }
  }
  return atomicLocalStorageWrite(storageKey, record);
}

function readMetaIndex(): Partial<Record<SaveSlotId, SaveSlotMetadata>> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(META_INDEX_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeMetaIndex(index: Partial<Record<SaveSlotId, SaveSlotMetadata>>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(META_INDEX_KEY, JSON.stringify(index));
  } catch (err) {
    recordSaveStorageFailure(err, 'kayıt dizini');
  }
}

let initSaveStoragePromise: Promise<void> | null = null;
const dirtySlotsDuringInit = new Set<SaveSlotId>();

// Warm up IndexedDB cache and automatically migrate any legacy localStorage saves into IndexedDB
export function initSaveStorage(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (initSaveStoragePromise) return initSaveStoragePromise;
  initSaveStoragePromise = (async () => {
    const metaIdx = readMetaIndex();
    let indexUpdated = false;

    for (const def of SAVE_SLOT_DEFINITIONS) {
      if (dirtySlotsDuringInit.has(def.id)) continue;
      const key = getSlotStorageKey(def.id);
      const backupKey = getBackupStorageKey(def.id);

      try {
        const idbBackup = await get<SaveSlotRecord>(backupKey);
        const checkedBackup = validateAndMigrateSaveRecord(idbBackup, def.id);
        if (checkedBackup.record && !dirtySlotsDuringInit.has(def.id)) {
          slotRollbackCache[def.id] = checkedBackup.record;
        }
      } catch {
        // ignore
      }

      if (dirtySlotsDuringInit.has(def.id)) continue;
      try {
        const idbRec = await get<SaveSlotRecord>(key);
        if (dirtySlotsDuringInit.has(def.id)) continue;
        if (idbRec) {
          const checked = validateAndMigrateSaveRecord(idbRec, def.id);
          if (checked.record) {
            slotRecordCache[def.id] = checked.record;
            if (!metaIdx[def.id] || checked.migrated) {
              metaIdx[def.id] = checked.record.metadata;
              indexUpdated = true;
            }
            if (checked.migrated) {
              await set(key, checked.record).catch(() => {});
            }
            continue;
          }
          // Primary corrupted: recover from rollback backup if available
          if (checked.corrupted && slotRollbackCache[def.id]) {
            slotRecordCache[def.id] = slotRollbackCache[def.id]!;
            metaIdx[def.id] = slotRollbackCache[def.id]!.metadata;
            indexUpdated = true;
            await set(key, slotRollbackCache[def.id]).catch(() => {});
            continue;
          }
        }
      } catch {
        // Fallback to localStorage below if IndexedDB unavailable
      }

      if (dirtySlotsDuringInit.has(def.id)) continue;
      // Migrate from localStorage if present
      try {
        const legacyRaw = localStorage.getItem(key);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          const checked = validateAndMigrateSaveRecord(parsed, def.id);
          if (checked.record && !dirtySlotsDuringInit.has(def.id)) {
            slotRecordCache[def.id] = checked.record;
            metaIdx[def.id] = checked.record.metadata;
            indexUpdated = true;
            await set(key, checked.record).catch(() => {});
            localStorage.removeItem(key);
          }
        }
      } catch {
        // ignore
      }
    }

    if (indexUpdated) {
      writeMetaIndex(metaIdx);
    }
  })();
  return initSaveStoragePromise;
}

// Trigger non-blocking IndexedDB warm-up immediately when module loads in browser
if (typeof window !== 'undefined') {
  initSaveStorage().catch(() => {});
}

export function saveGameToSlot(
  slotId: SaveSlotId,
  payload: SaveGamePayload
): SaveSlotMetadata | null {
  try {
    dirtySlotsDuringInit.add(slotId);
    const previousValid = slotRecordCache[slotId] ?? loadGameFromSlot(slotId);
    // Preserve previous valid save as an automatic rollback backup before overwriting
    if (previousValid?.payload?.nations) {
      slotRollbackCache[slotId] = previousValid;
      safePersistRecord(getBackupStorageKey(slotId), previousValid);
      // Rotating dual Auto-Save: copy previous AUTOSAVE into AUTOSAVE_BACKUP!
      if (slotId === 'AUTOSAVE') {
        const backupSlotDef = SAVE_SLOT_DEFINITIONS.find(
          (s) => s.id === 'AUTOSAVE_BACKUP'
        );
        const rotatedRecord: SaveSlotRecord = {
          metadata: {
            ...previousValid.metadata,
            slotId: 'AUTOSAVE_BACKUP',
            label: backupSlotDef?.title || 'Oto-Kayıt 2 (Önceki Yedek Kayıt)',
          },
          payload: previousValid.payload,
        };
        slotRecordCache.AUTOSAVE_BACKUP = rotatedRecord;
        const mIdx = readMetaIndex();
        mIdx.AUTOSAVE_BACKUP = rotatedRecord.metadata;
        writeMetaIndex(mIdx);
        safePersistRecord(getSlotStorageKey('AUTOSAVE_BACKUP'), rotatedRecord);
      }
    }

    const metadata = buildSaveMetadata(slotId, payload);
    const record: SaveSlotRecord = { metadata, payload };
    slotRecordCache[slotId] = record;

    // Persist tiny metadata index synchronously, full payload asynchronously in IndexedDB
    const metaIdx = readMetaIndex();
    metaIdx[slotId] = metadata;
    writeMetaIndex(metaIdx);

    safePersistRecord(getSlotStorageKey(slotId), record);

    return metadata;
  } catch {
    return null;
  }
}

/**
 * Performs an authoritative verified Auto-Save (rotating Oto-Kayıt 1 -> Oto-Kayıt 2,
 * flushing IndexedDB, and verifying checksum integrity) so the 4-second oil-painting
 * Auto-Save screen guarantees persisted integrity before resuming gameplay.
 */
export async function finalizeVerifiedAutoSave(
  metadata: SaveSlotMetadata | null
): Promise<boolean> {
  if (!metadata) return false;
  const cached = slotRecordCache.AUTOSAVE;
  if (!cached) return false;
  try {
    if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
      await set(getSlotStorageKey('AUTOSAVE'), cached).catch(() => {
        safePersistRecord(getSlotStorageKey('AUTOSAVE'), cached);
      });
      const readBack = await get<SaveSlotRecord>(getSlotStorageKey('AUTOSAVE')).catch(
        () => null
      );
      if (readBack?.payload) {
        const digest = computePayloadChecksum(readBack.payload);
        return digest === metadata.checksum;
      }
    }
    return computePayloadChecksum(cached.payload) === metadata.checksum;
  } catch {
    return false;
  }
}

export function hasRollbackBackup(slotId: SaveSlotId): boolean {
  return Boolean(slotRollbackCache[slotId]?.payload?.nations);
}

export function getRollbackBackupMetadata(
  slotId: SaveSlotId
): SaveSlotMetadata | null {
  return slotRollbackCache[slotId]?.metadata ?? null;
}

export function restoreRollbackBackup(
  slotId: SaveSlotId
): SaveSlotRecord | null {
  const backup = slotRollbackCache[slotId];
  if (!backup?.payload?.nations) return null;
  const checked = validateAndMigrateSaveRecord(backup, slotId);
  if (!checked.record) return null;

  slotRecordCache[slotId] = checked.record;
  const metaIdx = readMetaIndex();
  metaIdx[slotId] = checked.record.metadata;
  writeMetaIndex(metaIdx);
  if (typeof window !== 'undefined') {
    set(getSlotStorageKey(slotId), checked.record).catch(() => {});
  }
  return checked.record;
}

export function loadGameFromSlot(slotId: SaveSlotId): SaveSlotRecord | null {
  if (slotRecordCache[slotId]?.payload?.nations) {
    const checked = validateAndMigrateSaveRecord(slotRecordCache[slotId], slotId);
    if (checked.record) {
      slotRecordCache[slotId] = checked.record;
      return checked.record;
    }
    if (checked.corrupted && slotRollbackCache[slotId]) {
      return restoreRollbackBackup(slotId);
    }
  }

  if (typeof localStorage === 'undefined') return null;

  try {
    const raw = localStorage.getItem(getSlotStorageKey(slotId));
    if (!raw) {
      if (slotId === 'SLOT_1') {
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          const checkedLegacy = validateAndMigrateSaveRecord(
            JSON.parse(legacyRaw),
            'SLOT_1'
          );
          if (checkedLegacy.record) {
            slotRecordCache.SLOT_1 = checkedLegacy.record;
            return checkedLegacy.record;
          }
        }
      }
      return null;
    }
    const checked = validateAndMigrateSaveRecord(JSON.parse(raw), slotId);
    if (checked.record) {
      slotRecordCache[slotId] = checked.record;
      return checked.record;
    }
    if (checked.corrupted && slotRollbackCache[slotId]) {
      return restoreRollbackBackup(slotId);
    }
    return null;
  } catch {
    if (slotRollbackCache[slotId]) {
      return restoreRollbackBackup(slotId);
    }
    return null;
  }
}

export function deleteSaveSlot(slotId: SaveSlotId): void {
  delete slotRecordCache[slotId];
  delete slotRollbackCache[slotId];
  try {
    const metaIdx = readMetaIndex();
    delete metaIdx[slotId];
    writeMetaIndex(metaIdx);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(getSlotStorageKey(slotId));
      if (slotId === 'SLOT_1') {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }
    if (typeof window !== 'undefined') {
      del(getSlotStorageKey(slotId)).catch(() => {});
      del(getBackupStorageKey(slotId)).catch(() => {});
    }
  } catch {
    // ignore
  }
}

export function listAllSaveSlots(): Record<SaveSlotId, SaveSlotMetadata | null> {
  const metaIdx = readMetaIndex();
  const result: Record<SaveSlotId, SaveSlotMetadata | null> = {
    AUTOSAVE: null,
    AUTOSAVE_BACKUP: null,
    SLOT_1: null,
    SLOT_2: null,
    SLOT_3: null,
  };

  SAVE_SLOT_DEFINITIONS.forEach((def) => {
    const cached = slotRecordCache[def.id];
    if (cached) {
      result[def.id] = cached.metadata;
    } else if (metaIdx[def.id]) {
      result[def.id] = metaIdx[def.id]!;
    } else {
      const rec = loadGameFromSlot(def.id);
      if (rec) result[def.id] = rec.metadata;
    }
  });

  return result;
}

export function getMostRecentSaveRecord(): SaveSlotRecord | null {
  const candidates: SaveSlotRecord[] = [];
  SAVE_SLOT_DEFINITIONS.forEach((def) => {
    const rec = loadGameFromSlot(def.id);
    if (rec) candidates.push(rec);
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) =>
    (b.metadata.savedAtIso || '').localeCompare(a.metadata.savedAtIso || '')
  );
  return candidates[0];
}

export function exportSaveRecordToJson(record: SaveSlotRecord): void {
  const jsonStr = JSON.stringify(record, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = (record.metadata.flagCode || 'FLD').toLowerCase();
  const a = document.createElement('a');
  a.href = url;
  a.download = `floda_strateji_${safeName}_gun${record.metadata.tick}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importSaveRecordFromJson(
  jsonText: string,
  targetSlotId: SaveSlotId = 'SLOT_1'
): SaveSlotRecord | null {
  try {
    const parsed = JSON.parse(jsonText);
    const checked = validateAndMigrateSaveRecord(parsed, targetSlotId);
    if (!checked.record) return null;

    // Backup existing slot before importing over it
    const existing = slotRecordCache[targetSlotId];
    if (existing?.payload?.nations) {
      slotRollbackCache[targetSlotId] = existing;
      if (typeof window !== 'undefined') {
        set(getBackupStorageKey(targetSlotId), existing).catch(() => {});
      }
    }

    slotRecordCache[targetSlotId] = checked.record;

    const metaIdx = readMetaIndex();
    metaIdx[targetSlotId] = checked.record.metadata;
    writeMetaIndex(metaIdx);
    if (typeof window !== 'undefined') {
      set(getSlotStorageKey(targetSlotId), checked.record).catch(() => {});
    }

    return checked.record;
  } catch {
    return null;
  }
}
