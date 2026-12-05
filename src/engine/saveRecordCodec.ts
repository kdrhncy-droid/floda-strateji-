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
  payload: SaveGamePayload
): SaveSlotMetadata {
  const playerNation =
    payload.nations[payload.playerNationId] || Object.values(payload.nations)[0];
  const territoryCount = Object.values(payload.territories).filter(
    (t) => t.ownerId === payload.playerNationId
  ).length;
  const now = new Date();
  const slotDef = SAVE_SLOT_DEFINITIONS.find((s) => s.id === slotId);

  return {
    slotId,
    label: slotDef?.title || slotId,
    schemaVersion: SAVE_SCHEMA_VERSION,
    checksum: computePayloadChecksum(payload),
    savedAtIso: now.toISOString(),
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
    gameMode: payload.gameMode || 'EMPIRES_1440',
    campaignDifficulty: normalizeCampaignDifficulty(payload.campaignDifficulty),
    tick: payload.tick || 0,
    gameDateStr: formatGameDate(payload.tick || 0, payload.gameMode),
    treasury: playerNation?.treasury || 0,
    manpower: playerNation?.manpower || 0,
    territoryCount,
  };
}

/**
 * Validates and migrates any v3/v4/v5/v6 save object into a verified v6 SaveSlotRecord.
 * Flags checksum mismatches on v6 saves as corrupted so rollback backups can take over safely.
 */
export function validateAndMigrateSaveRecord(
  raw: unknown,
  slotId: SaveSlotId
): SaveValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { record: null, migrated: false, checksumValid: false, corrupted: true };
  }

  const candidate = raw as Partial<SaveSlotRecord> & Partial<SaveGamePayload>;
  const hasWrappedPayload =
    candidate.payload &&
    typeof candidate.payload === 'object' &&
    candidate.payload.nations &&
    typeof candidate.payload.nations === 'object' &&
    candidate.payload.territories &&
    typeof candidate.payload.territories === 'object';

  const hasBarePayload =
    !hasWrappedPayload &&
    candidate.nations &&
    typeof candidate.nations === 'object' &&
    candidate.territories &&
    typeof candidate.territories === 'object';

  if (!hasWrappedPayload && !hasBarePayload) {
    return { record: null, migrated: false, checksumValid: false, corrupted: true };
  }

  const payload = (hasWrappedPayload ? candidate.payload : candidate) as SaveGamePayload;
  if (
    Object.keys(payload.nations || {}).length === 0 ||
    Object.keys(payload.territories || {}).length === 0
  ) {
    return { record: null, migrated: false, checksumValid: false, corrupted: true };
  }

  const expectedChecksum = computePayloadChecksum(payload);
  const rawMeta = hasWrappedPayload ? candidate.metadata : undefined;
  const sourceVersion = rawMeta?.schemaVersion ?? 3;

  // For v6 records carrying a checksum, verify integrity strictly
  if (rawMeta?.checksum && rawMeta.checksum !== expectedChecksum) {
    return {
      record: null,
      migrated: false,
      checksumValid: false,
      corrupted: true,
    };
  }

  const rawModeStr = String(payload.gameMode || '');
  const isRemovedMode =
    rawModeStr === 'GLOBAL_COALITION_CRISIS' ||
    rawModeStr === 'ECONOMIC_HEGEMONY' ||
    rawModeStr === 'SANDBOX_EMPIRE';
  const normalizedPayload: SaveGamePayload = isRemovedMode
    ? { ...payload, gameMode: 'STANDARD_2026' }
    : payload;
  const finalChecksum = isRemovedMode
    ? computePayloadChecksum(normalizedPayload)
    : expectedChecksum;

  const freshMeta = buildSaveMetadata(slotId, normalizedPayload);
  const migrated =
    sourceVersion < SAVE_SCHEMA_VERSION || !rawMeta?.checksum || isRemovedMode;
  const mergedMeta: SaveSlotMetadata = {
    ...freshMeta,
    ...(rawMeta || {}),
    slotId,
    gameMode: normalizedPayload.gameMode || 'EMPIRES_1440',
    schemaVersion: SAVE_SCHEMA_VERSION,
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
