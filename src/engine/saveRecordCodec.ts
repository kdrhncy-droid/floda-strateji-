import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  CampaignTimelapse,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import { APP_VERSION } from '../data/versionAndChangelog';
import { formatGameDate } from './simulationEngine';
import { normalizeCampaignDifficulty } from './campaignDifficulty';

export type SaveSlotId =
  | 'AUTOSAVE'
  | 'AUTOSAVE_BACKUP'
  | 'SLOT_1'
  | 'SLOT_2'
  | 'SLOT_3';

export const SAVE_SCHEMA_VERSION = 6;

export interface SaveGamePayload {
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies?: SeaArmy[];
  navalFleets?: NavalFleet[];
  navalBattles?: ActiveNavalBattle[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  warJustifications?: WarJustification[];
  newsEvents: WorldNewsEvent[];
  tick: number;
  hour?: number;
  worldSeed?: number;
  campaignDifficulty?: CampaignDifficulty;
  timelapse?: CampaignTimelapse;
}

export interface SaveSlotMetadata {
  slotId: SaveSlotId;
  label: string;
  schemaVersion: number;
  appVersion?: string;
  createdAt?: string;
  updatedAt?: string;
  scenarioId?: GameModeId;
  checksum?: string;
  savedAtIso: string;
  savedAtDisplay: string;
  playerNationId: string;
  nationName: string;
  flagCode: string;
  nationColor: string;
  gameMode: GameModeId;
  campaignDifficulty?: CampaignDifficulty;
  tick: number;
  gameDateStr: string;
  treasury: number;
  manpower: number;
  territoryCount: number;
}

export interface SaveSlotRecord {
  metadata: SaveSlotMetadata;
  payload: SaveGamePayload;
}

export interface SaveValidationResult {
  record: SaveSlotRecord | null;
  migrated: boolean;
  checksumValid: boolean;
  corrupted: boolean;
  unsupportedFutureVersion?: boolean;
  errorReason?: string;
}

export const SAVE_SLOT_DEFINITIONS: { id: SaveSlotId; title: string; subtitle: string }[] = [
  {
    id: 'AUTOSAVE',
    title: 'Oto-Kayıt 1 (Son Otomatik Kayıt)',
    subtitle: 'Belirlenen aralıklarla otomatik güncellenir',
  },
  {
    id: 'AUTOSAVE_BACKUP',
    title: 'Oto-Kayıt 2 (Önceki Yedek Kayıt)',
    subtitle: 'Bir önceki otomatik kaydın dönüşümlü kurtarma yedeği',
  },
  {
    id: 'SLOT_1',
    title: 'Kayıt Yuvası 1',
    subtitle: 'Birincil manuel sefer kaydı',
  },
  {
    id: 'SLOT_2',
    title: 'Kayıt Yuvası 2',
    subtitle: 'Alternatif strateji / ikinci ülke kaydı',
  },
  {
    id: 'SLOT_3',
    title: 'Kayıt Yuvası 3',
    subtitle: 'Yedek sefer veya savaş öncesi kayıt',
  },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Computes a fast deterministic FNV-1a integrity digest over key campaign state invariants
 * so truncated or corrupted saves are detected before corrupting an active session.
 */
export function computePayloadChecksum(payload: SaveGamePayload): string {
  const nationIds = Object.keys(payload.nations || {}).sort();
  const terrIds = Object.keys(payload.territories || {}).sort();
  let treasurySum = 0;
  for (const nId of nationIds) {
    const t = payload.nations[nId]?.treasury;
    if (Number.isFinite(t)) treasurySum += Math.round(t);
  }
  let ownerSig = 2166136261;
  const hashStr = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      ownerSig ^= s.charCodeAt(i);
      ownerSig = Math.imul(ownerSig, 16777619);
    }
  };
  hashStr(`${payload.gameMode || 'EMPIRES_1440'}|${payload.playerNationId || ''}|${payload.tick || 0}|${payload.hour ?? 8}|${nationIds.length}|${terrIds.length}|${treasurySum}`);
  for (let i = 0; i < terrIds.length; i += 3) {
    const id = terrIds[i];
    hashStr(`|${id}:${payload.territories[id]?.ownerId || ''}`);
  }
  return `v6_${(ownerSig >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildSaveMetadata(
  slotId: SaveSlotId,
  payload: SaveGamePayload,
  existingCreatedAt?: string
): SaveSlotMetadata {
  const playerNation =
    payload.nations[payload.playerNationId] || Object.values(payload.nations)[0];
  const territoryCount = Object.values(payload.territories).filter(
    (t) => t.ownerId === payload.playerNationId
  ).length;
  const now = new Date();
  const nowIso = now.toISOString();
  const slotDef = SAVE_SLOT_DEFINITIONS.find((s) => s.id === slotId);
  const resolvedMode = payload.gameMode || 'EMPIRES_1440';

  return {
    slotId,
    label: slotDef?.title || slotId,
    schemaVersion: SAVE_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    createdAt: existingCreatedAt || nowIso,
    updatedAt: nowIso,
    scenarioId: resolvedMode,
    checksum: computePayloadChecksum(payload),
    savedAtIso: nowIso,
    savedAtDisplay: now.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    playerNationId: payload.playerNationId,
    nationName: playerNation?.name || 'Bilinmeyen İmparatorluk',
    flagCode: playerNation?.flagCode || 'TR',
    nationColor: playerNation?.color || '#E11D48',
    gameMode: resolvedMode,
    campaignDifficulty: normalizeCampaignDifficulty(payload.campaignDifficulty),
    tick: payload.tick || 0,
    gameDateStr: formatGameDate(payload.tick || 0, resolvedMode),
    treasury: playerNation?.treasury || 0,
    manpower: playerNation?.manpower || 0,
    territoryCount,
  };
}

/** Deterministic v3 -> v4 migration: ensures core arrays and hour defaults exist. */
function migratePayloadV3ToV4(payload: SaveGamePayload): SaveGamePayload {
  return {
    ...payload,
    relations: isPlainObject(payload.relations) ? payload.relations : {},
    wars: Array.isArray(payload.wars) ? payload.wars : [],
    battles: Array.isArray(payload.battles) ? payload.battles : [],
    movements: Array.isArray(payload.movements) ? payload.movements : [],
    newsEvents: Array.isArray(payload.newsEvents) ? payload.newsEvents : [],
    hour: typeof payload.hour === 'number' && Number.isFinite(payload.hour) ? payload.hour : 8,
  };
}

/** Deterministic v4 -> v5 migration: ensures naval, envoy, and war justification arrays exist. */
function migratePayloadV4ToV5(payload: SaveGamePayload): SaveGamePayload {
  return {
    ...payload,
    seaArmies: Array.isArray(payload.seaArmies) ? payload.seaArmies : [],
    navalFleets: Array.isArray(payload.navalFleets) ? payload.navalFleets : [],
    navalBattles: Array.isArray(payload.navalBattles) ? payload.navalBattles : [],
    diplomaticEnvoys: Array.isArray(payload.diplomaticEnvoys) ? payload.diplomaticEnvoys : [],
    warJustifications: Array.isArray(payload.warJustifications) ? payload.warJustifications : [],
  };
}

/** Deterministic v5 -> v6 migration: normalizes difficulty and retires removed legacy modes. */
function migratePayloadV5ToV6(payload: SaveGamePayload): {
  payload: SaveGamePayload;
  changedMode: boolean;
} {
  const rawModeStr = String(payload.gameMode || '');
  const isRemovedMode =
    rawModeStr === 'GLOBAL_COALITION_CRISIS' ||
    rawModeStr === 'ECONOMIC_HEGEMONY' ||
    rawModeStr === 'SANDBOX_EMPIRE';
  return {
    changedMode: isRemovedMode,
    payload: {
      ...payload,
      gameMode: isRemovedMode ? 'STANDARD_2026' : payload.gameMode || 'EMPIRES_1440',
      campaignDifficulty: normalizeCampaignDifficulty(payload.campaignDifficulty),
    },
  };
}

/**
 * Runs deterministic step-by-step schema migrations from `fromVersion` up to `SAVE_SCHEMA_VERSION`.
 */
export function runSaveSchemaMigrations(
  payload: SaveGamePayload,
  fromVersion: number
): { payload: SaveGamePayload; didMigrate: boolean; changedMode: boolean } {
  let current = payload;
  let version = Math.max(3, Math.floor(fromVersion));
  let didMigrate = false;
  let changedMode = false;

  if (version < 4) {
    current = migratePayloadV3ToV4(current);
    version = 4;
    didMigrate = true;
  }
  if (version < 5) {
    current = migratePayloadV4ToV5(current);
    version = 5;
    didMigrate = true;
  }
  if (version < 6) {
    const res = migratePayloadV5ToV6(current);
    current = res.payload;
    changedMode = res.changedMode;
    version = 6;
    didMigrate = true;
  } else {
    const rawModeStr = String(current.gameMode || '');
    if (
      rawModeStr === 'GLOBAL_COALITION_CRISIS' ||
      rawModeStr === 'ECONOMIC_HEGEMONY' ||
      rawModeStr === 'SANDBOX_EMPIRE'
    ) {
      current = { ...current, gameMode: 'STANDARD_2026' };
      changedMode = true;
      didMigrate = true;
    }
  }

  return { payload: current, didMigrate, changedMode };
}

/**
 * Validates and migrates any v3/v4/v5/v6 save object into a verified v6 SaveSlotRecord.
 * Rejects unknown future schema versions and checksum mismatches safely so active state
 * is never half-mutated and rollback backups can take over.
 */
export function validateAndMigrateSaveRecord(
  raw: unknown,
  slotId: SaveSlotId
): SaveValidationResult {
  if (!isPlainObject(raw)) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Geçersiz kayıt biçimi: nesne bekleniyordu.',
    };
  }

  const candidate = raw as Partial<SaveSlotRecord> & Partial<SaveGamePayload>;
  const hasWrappedPayload =
    isPlainObject(candidate.payload) &&
    isPlainObject(candidate.payload.nations) &&
    isPlainObject(candidate.payload.territories);

  const hasBarePayload =
    !hasWrappedPayload &&
    isPlainObject(candidate.nations) &&
    isPlainObject(candidate.territories);

  if (!hasWrappedPayload && !hasBarePayload) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt dosyasında zorunlu ülke veya eyalet verisi eksik.',
    };
  }

  const payload = (hasWrappedPayload ? candidate.payload : candidate) as SaveGamePayload;
  if (
    Object.keys(payload.nations || {}).length === 0 ||
    Object.keys(payload.territories || {}).length === 0
  ) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt dosyası boş ülke veya eyalet tablosu içeriyor.',
    };
  }

  if (
    typeof payload.playerNationId !== 'string' ||
    payload.playerNationId.trim().length === 0
  ) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt dosyasında oyuncu ülke kimliği geçersiz.',
    };
  }

  if (
    payload.tick !== undefined &&
    (typeof payload.tick !== 'number' || !Number.isFinite(payload.tick) || payload.tick < 0)
  ) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt dosyasındaki tarih/tick değeri bozuk.',
    };
  }

  if (
    (payload.wars !== undefined && !Array.isArray(payload.wars)) ||
    (payload.battles !== undefined && !Array.isArray(payload.battles)) ||
    (payload.movements !== undefined && !Array.isArray(payload.movements))
  ) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt dosyasındaki savaş veya hareket listesi tipi geçersiz.',
    };
  }

  const rawMeta = hasWrappedPayload && isPlainObject(candidate.metadata)
    ? (candidate.metadata as Partial<SaveSlotMetadata>)
    : undefined;
  const sourceVersion =
    typeof rawMeta?.schemaVersion === 'number' && Number.isFinite(rawMeta.schemaVersion)
      ? rawMeta.schemaVersion
      : 3;

  // Reject unknown future schema versions safely
  if (sourceVersion > SAVE_SCHEMA_VERSION) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: false,
      unsupportedFutureVersion: true,
      errorReason: `Desteklenmeyen ileri kayıt sürümü (v${sourceVersion} > v${SAVE_SCHEMA_VERSION}). Lütfen uygulamayı güncelleyin.`,
    };
  }

  const expectedChecksum = computePayloadChecksum(payload);

  // For records carrying a checksum, verify integrity strictly BEFORE migration
  if (rawMeta?.checksum && rawMeta.checksum !== expectedChecksum) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
      errorReason: 'Kayıt doğrulama toplamı (checksum) uyuşmuyor; dosya yarım kalmış veya bozulmuş olabilir.',
    };
  }

  const migrationResult = runSaveSchemaMigrations(payload, sourceVersion);
  const normalizedPayload = migrationResult.payload;
  const finalChecksum = migrationResult.didMigrate
    ? computePayloadChecksum(normalizedPayload)
    : expectedChecksum;

  const existingCreatedAt = rawMeta?.createdAt || rawMeta?.savedAtIso;
  const freshMeta = buildSaveMetadata(slotId, normalizedPayload, existingCreatedAt);
  const migrated =
    sourceVersion < SAVE_SCHEMA_VERSION ||
    !rawMeta?.checksum ||
    migrationResult.didMigrate ||
    migrationResult.changedMode;

  const mergedMeta: SaveSlotMetadata = {
    ...freshMeta,
    ...(rawMeta || {}),
    slotId,
    gameMode: normalizedPayload.gameMode || 'EMPIRES_1440',
    scenarioId: normalizedPayload.gameMode || 'EMPIRES_1440',
    schemaVersion: SAVE_SCHEMA_VERSION,
    appVersion: rawMeta?.appVersion || APP_VERSION,
    createdAt: existingCreatedAt || freshMeta.createdAt,
    updatedAt: freshMeta.updatedAt,
    checksum: finalChecksum,
    gameDateStr: formatGameDate(
      normalizedPayload.tick || 0,
      normalizedPayload.gameMode || 'EMPIRES_1440'
    ),
  };

  return {
    record: { metadata: mergedMeta, payload: normalizedPayload },
    migrated,
    checksumValid: true,
    corrupted: false,
  };
}
