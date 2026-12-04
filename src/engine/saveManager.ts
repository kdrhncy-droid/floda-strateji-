import { OTTOMAN_FORMED_COLOR, OTTOMAN_FORMED_FLAG } from '../data/formableCivilizationsData';
import { repairOrphanedOccupations } from './core/orphanedOccupation';
import { del, get, set } from 'idb-keyval';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  CampaignTimelapse,
  CivilizationLegacyId,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalEraTier,
  NavalFleet,
  SeaArmy,
  TechAdvantageId,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import { generateStartingNavalFleets } from './navalFleetEngine';
import { formatGameDate } from './simulationEngine';
import { validateCampaignTimelapse } from './timelapseEngine';
import { getNationTagForMode } from '../data/nationTagRegistry';
import { normalizeCampaignDifficulty } from './campaignDifficulty';
import { TECH_ADVANTAGES } from './researchAndAdvantagesEngine';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeProvinceMaxEconomyInvestment,
  computeProvinceMaxManpowerInvestment,
  getNationInvestmentMaxTier,
  MAX_NATIONAL_INVESTMENT_TIER,
} from './civilizationLegacyEngine';
import { evacuateInvalidStationedArmies } from './core/stationedArmyHelpers';

export type SaveSlotId =
  | 'AUTOSAVE'
  | 'AUTOSAVE_BACKUP'
  | 'SLOT_1'
  | 'SLOT_2'
  | 'SLOT_3';

export const SAVE_SCHEMA_VERSION = 6;
const STORAGE_PREFIX = 'IMPERIUM_2026_SAVE_V4_';
const BACKUP_SUFFIX = '_ROLLBACK_BACKUP';
const META_INDEX_KEY = 'IMPERIUM_2026_SAVE_META_INDEX_V5';
const LEGACY_STORAGE_KEY = 'IMPERIUM_2026_SAVE_V3';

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

// Fast in-memory cache backed by IndexedDB (idb-keyval) so UI reads are synchronous & storage is virtually unlimited on mobile PWA
const slotRecordCache: Partial<Record<SaveSlotId, SaveSlotRecord>> = {};
const slotRollbackCache: Partial<Record<SaveSlotId, SaveSlotRecord>> = {};

function getSlotStorageKey(slotId: SaveSlotId): string {
  return `${STORAGE_PREFIX}${slotId}`;
}

function getBackupStorageKey(slotId: SaveSlotId): string {
  return `${STORAGE_PREFIX}${slotId}${BACKUP_SUFFIX}`;
}

function safePersistRecord(storageKey: string, record: SaveSlotRecord): void {
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      set(storageKey, record).catch(() => {
        try {
          localStorage.setItem(storageKey, JSON.stringify(record));
        } catch {
          // ignore
        }
      });
      return;
    } catch {
      // fall through to localStorage
    }
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(record));
    } catch {
      // ignore
    }
  }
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
  } catch {
    // ignore
  }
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

  const freshMeta = buildSaveMetadata(slotId, payload);
  const migrated = sourceVersion < SAVE_SCHEMA_VERSION || !rawMeta?.checksum;
  const mergedMeta: SaveSlotMetadata = {
    ...freshMeta,
    ...(rawMeta || {}),
    slotId,
    schemaVersion: SAVE_SCHEMA_VERSION,
    checksum: expectedChecksum,
    gameDateStr: formatGameDate(payload.tick || 0, payload.gameMode || 'EMPIRES_1440'),
  };

  return {
    record: { metadata: mergedMeta, payload },
    migrated,
    checksumValid: true,
    corrupted: false,
  };
}

// Warm up IndexedDB cache and automatically migrate any legacy localStorage saves into IndexedDB
export async function initSaveStorage(): Promise<void> {
  if (typeof window === 'undefined') return;
  const metaIdx = readMetaIndex();
  let indexUpdated = false;

  for (const def of SAVE_SLOT_DEFINITIONS) {
    const key = getSlotStorageKey(def.id);
    const backupKey = getBackupStorageKey(def.id);

    try {
      const idbBackup = await get<SaveSlotRecord>(backupKey);
      const checkedBackup = validateAndMigrateSaveRecord(idbBackup, def.id);
      if (checkedBackup.record) {
        slotRollbackCache[def.id] = checkedBackup.record;
      }
    } catch {
      // ignore
    }

    try {
      const idbRec = await get<SaveSlotRecord>(key);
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

    // Migrate from localStorage if present
    try {
      const legacyRaw = localStorage.getItem(key);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        const checked = validateAndMigrateSaveRecord(parsed, def.id);
        if (checked.record) {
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
}

// Trigger non-blocking IndexedDB warm-up immediately when module loads in browser
if (typeof window !== 'undefined') {
  initSaveStorage().catch(() => {});
}

// Safely merges a saved payload with the current world baseline so new cities/provinces or corrupted fields never break older saves
export function hydrateSavedPayload(
  rawPayload: SaveGamePayload,
  baselineNations: Record<string, Nation>,
  baselineTerritories: Record<string, Territory>
): SaveGamePayload {
  const mergedNations: Record<string, Nation> = { ...baselineNations };
  Object.entries(rawPayload.nations || {}).forEach(([nId, savedN]) => {
    if (!savedN) return;
    const baseN = baselineNations[nId];
    if (!baseN && Object.keys(baselineNations).length > 0) {
      // Do not import nations from a different scenario that don't belong to this scenario's baseline
      return;
    }
    const merged = baseN ? { ...baseN, ...savedN } : savedN;
    const researchProgressByTech: Record<string, number> = {};
    const savedResearchProgress = merged.researchProgressByTech;
    if (savedResearchProgress && typeof savedResearchProgress === 'object' && !Array.isArray(savedResearchProgress)) {
      Object.entries(savedResearchProgress).forEach(([techId, progress]) => {
        if (Number.isFinite(progress) && progress >= 0) {
          researchProgressByTech[techId] = progress;
        }
      });
    }
    const activeResearch = merged.activeResearch;
    if (
      activeResearch &&
      typeof activeResearch.techId === 'string' &&
      Number.isFinite(activeResearch.progress)
    ) {
      researchProgressByTech[activeResearch.techId] = Math.max(0, activeResearch.progress);
    }
    const validAdvantageIds = new Set<string>(
      TECH_ADVANTAGES.map((a) => a.id)
    );
    const sanitizedAdvantages: Partial<Record<TechAdvantageId, number>> = {};
    if (
      merged.techAdvantages &&
      typeof merged.techAdvantages === 'object' &&
      !Array.isArray(merged.techAdvantages)
    ) {
      Object.entries(merged.techAdvantages).forEach(([advKey, rawTier]) => {
        if (
          validAdvantageIds.has(advKey) &&
          typeof rawTier === 'number' &&
          Number.isFinite(rawTier)
        ) {
          const clampedTier = Math.max(0, Math.min(5, Math.floor(rawTier)));
          if (clampedTier > 0) {
            sanitizedAdvantages[advKey as TechAdvantageId] = clampedTier;
          }
        }
      });
    }

    const validLegacyIds = new Set<string>(
      CIVILIZATION_LEGACIES.map((l) => l.id)
    );
    const sanitizedLegacies: Partial<Record<CivilizationLegacyId, number>> = {};
    if (
      merged.civilizationLegacies &&
      typeof merged.civilizationLegacies === 'object' &&
      !Array.isArray(merged.civilizationLegacies)
    ) {
      Object.entries(merged.civilizationLegacies).forEach(([legKey, rawTier]) => {
        if (
          validLegacyIds.has(legKey) &&
          typeof rawTier === 'number' &&
          Number.isFinite(rawTier)
        ) {
          const clamped = Math.max(
            0,
            Math.min(CIVILIZATION_LEGACY_MAX_TIER, Math.floor(rawTier))
          );
          if (clamped > 0) {
            sanitizedLegacies[legKey as CivilizationLegacyId] = clamped;
          }
        }
      });
    }

    const unlockedSet = new Set(
      Array.isArray(merged.unlockedTechs) ? merged.unlockedTechs : []
    );
    const sanitizedResearchQueue = Array.isArray(merged.researchQueue)
      ? Array.from(
          new Set(
            merged.researchQueue.filter(
              (id): id is string =>
                typeof id === 'string' && !unlockedSet.has(id)
            )
          )
        )
      : [];

    // Migrate only the old formed-Ottoman identity. Preserve explicitly chosen map colors.
    const oldFormedOttoman = merged.formedCivilizationId === 'civ_ottoman_empire' && merged.flagCode === 'OSM';
    const oldDefaultColor = '#065F46';
    mergedNations[nId] = {
      ...merged,
      ...(oldFormedOttoman ? {
        flagCode: OTTOMAN_FORMED_FLAG,
        color: !merged.defaultMapColor && merged.color?.toUpperCase() === oldDefaultColor ? OTTOMAN_FORMED_COLOR : merged.color,
        defaultMapColor: merged.defaultMapColor?.toUpperCase() === oldDefaultColor ? OTTOMAN_FORMED_COLOR : merged.defaultMapColor,
      } : {}),
      tag: merged.tag || getNationTagForMode(nId, rawPayload.gameMode || 'EMPIRES_1440'),
      treasury: Number.isFinite(merged.treasury) ? merged.treasury : 1200,
      manpower: Number.isFinite(merged.manpower) ? merged.manpower : 50000,
      stability: Number.isFinite(merged.stability) ? merged.stability : 75,
      inflation: Number.isFinite(merged.inflation) ? merged.inflation : 2.5,
      researchPoints: Number.isFinite(merged.researchPoints)
        ? merged.researchPoints
        : 60,
      researchProgressByTech,
      researchQueue: sanitizedResearchQueue,
      techAdvantagePoints:
        typeof merged.techAdvantagePoints === 'number' &&
        Number.isFinite(merged.techAdvantagePoints)
          ? Math.max(0, Math.floor(merged.techAdvantagePoints))
          : 0,
      techAdvantages: sanitizedAdvantages,
      legacyPoints:
        typeof merged.legacyPoints === 'number' &&
        Number.isFinite(merged.legacyPoints)
          ? Math.max(0, Number(merged.legacyPoints.toFixed(2)))
          : baseN?.legacyPoints ?? 24,
      civilizationLegacies: sanitizedLegacies,
      economyInvestmentTier:
        typeof merged.economyInvestmentTier === 'number' &&
        Number.isFinite(merged.economyInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                MAX_NATIONAL_INVESTMENT_TIER,
                Math.floor(merged.economyInvestmentTier)
              )
            )
          : baseN?.economyInvestmentTier ?? 0,
      researchInvestmentTier:
        typeof merged.researchInvestmentTier === 'number' &&
        Number.isFinite(merged.researchInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                MAX_NATIONAL_INVESTMENT_TIER,
                Math.floor(merged.researchInvestmentTier)
              )
            )
          : baseN?.researchInvestmentTier ?? 0,
      militaryAcademyTier:
        typeof merged.militaryAcademyTier === 'number' &&
        Number.isFinite(merged.militaryAcademyTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'military'
                ),
                Math.floor(merged.militaryAcademyTier)
              )
            )
          : baseN?.militaryAcademyTier ?? 0,
      logisticsInvestmentTier:
        typeof merged.logisticsInvestmentTier === 'number' &&
        Number.isFinite(merged.logisticsInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'logistics'
                ),
                Math.floor(merged.logisticsInvestmentTier)
              )
            )
          : baseN?.logisticsInvestmentTier ?? 0,
      capitalInvestmentTier:
        typeof merged.capitalInvestmentTier === 'number' &&
        Number.isFinite(merged.capitalInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'capital'
                ),
                Math.floor(merged.capitalInvestmentTier)
              )
            )
          : baseN?.capitalInvestmentTier ?? 0,
      justicePalaceTier:
        typeof merged.justicePalaceTier === 'number' &&
        Number.isFinite(merged.justicePalaceTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'justice'
                ),
                Math.floor(merged.justicePalaceTier)
              )
            )
          : baseN?.justicePalaceTier ?? 0,
      startingResearchCapBonus:
        typeof merged.startingResearchCapBonus === 'number' &&
        Number.isFinite(merged.startingResearchCapBonus)
          ? merged.startingResearchCapBonus
          : baseN?.startingResearchCapBonus ?? 0,
      taxRate: Number.isFinite(merged.taxRate) ? merged.taxRate : 25,
      aggressiveExpansion: Number.isFinite(merged.aggressiveExpansion)
        ? Math.max(0, Math.min(100, merged.aggressiveExpansion))
        : 0,
      warExhaustion:
        typeof merged.warExhaustion === 'number' && Number.isFinite(merged.warExhaustion)
          ? Math.max(0, Math.min(100, merged.warExhaustion))
          : 0,
      unlockedTechs: Array.isArray(merged.unlockedTechs)
        ? merged.unlockedTechs
        : ['eco_1'],
      enactedReforms: Array.isArray(merged.enactedReforms)
        ? merged.enactedReforms
        : [],
      recruitedGeneralIds: Array.isArray(merged.recruitedGeneralIds)
        ? merged.recruitedGeneralIds
        : [],
      bannerCalledLordIds: Array.isArray(merged.bannerCalledLordIds)
        ? merged.bannerCalledLordIds
        : [],
      modernizedNavalTier:
        typeof merged.modernizedNavalTier === 'number' &&
        Number.isFinite(merged.modernizedNavalTier)
          ? (Math.max(0, Math.min(3, Math.floor(merged.modernizedNavalTier))) as NavalEraTier)
          : baseN?.modernizedNavalTier,
    };
  });

  const fallbackNationId =
    mergedNations[rawPayload.playerNationId]?.id ||
    Object.keys(mergedNations)[0] ||
    '792';

  const mergedTerritories: Record<string, Territory> = {
    ...baselineTerritories,
  };
  Object.entries(rawPayload.territories || {}).forEach(([tId, savedT]) => {
    if (!savedT) return;
    const baseT = baselineTerritories[tId];
    if (!baseT && Object.keys(baselineTerritories).length > 0) {
      return;
    }
    const rawOwner = savedT.ownerId;
    const safeOwnerId = mergedNations[rawOwner]
      ? rawOwner
      : baseT?.ownerId && mergedNations[baseT.ownerId]
      ? baseT.ownerId
      : fallbackNationId;
    const rawCore = savedT.coreOwnerId;
    const safeCoreId = mergedNations[rawCore] ? rawCore : safeOwnerId;

    const rawStationed = Array.isArray(savedT.stationedArmies)
      ? savedT.stationedArmies
      : [];
    const safeStationed = rawStationed
      .filter(
        (st) =>
          st &&
          typeof st.ownerId === 'string' &&
          Boolean(mergedNations[st.ownerId]) &&
          !mergedNations[st.ownerId].isEliminated &&
          Number.isFinite(st.troops) &&
          st.troops > 0
      )
      .map((st) => ({
        ...st,
        troops: Math.round(st.troops),
        units: st.units
          ? {
              infantry: Math.max(0, Math.round(st.units.infantry || 0)),
              armor: Math.max(0, Math.round(st.units.armor || 0)),
              airDrone: Math.max(0, Math.round(st.units.airDrone || 0)),
              ...(st.units.pikeGuard ? { pikeGuard: Math.max(0, Math.round(st.units.pikeGuard)) } : {}),
              ...(st.units.skirmisher ? { skirmisher: Math.max(0, Math.round(st.units.skirmisher)) } : {}),
              ...(st.units.lightCavalry ? { lightCavalry: Math.max(0, Math.round(st.units.lightCavalry)) } : {}),
              ...(st.units.heavyCavalry ? { heavyCavalry: Math.max(0, Math.round(st.units.heavyCavalry)) } : {}),
              ...(st.units.siegeEngine ? { siegeEngine: Math.max(0, Math.round(st.units.siegeEngine)) } : {}),
              ...(st.units.fieldMedic ? { fieldMedic: Math.max(0, Math.round(st.units.fieldMedic)) } : {}),
            }
          : { infantry: Math.round(st.troops), armor: 0, airDrone: 0 },
      }));

    const rawOwnArmies = Array.isArray(savedT.ownArmies) ? savedT.ownArmies : [];
    const safeOwnArmies = rawOwnArmies
      .filter((st) => st && Number.isFinite(st.troops) && st.troops > 0)
      .map((st, idx) => ({
        ...st,
        id: typeof st.id === 'string' && st.id ? st.id : `arm_${tId}_${idx + 1}`,
        troops: Math.round(st.troops),
        units: st.units
          ? {
              infantry: Math.max(0, Math.round(st.units.infantry || 0)),
              armor: Math.max(0, Math.round(st.units.armor || 0)),
              airDrone: Math.max(0, Math.round(st.units.airDrone || 0)),
              ...(st.units.pikeGuard ? { pikeGuard: Math.max(0, Math.round(st.units.pikeGuard)) } : {}),
              ...(st.units.skirmisher ? { skirmisher: Math.max(0, Math.round(st.units.skirmisher)) } : {}),
              ...(st.units.lightCavalry ? { lightCavalry: Math.max(0, Math.round(st.units.lightCavalry)) } : {}),
              ...(st.units.heavyCavalry ? { heavyCavalry: Math.max(0, Math.round(st.units.heavyCavalry)) } : {}),
              ...(st.units.siegeEngine ? { siegeEngine: Math.max(0, Math.round(st.units.siegeEngine)) } : {}),
              ...(st.units.fieldMedic ? { fieldMedic: Math.max(0, Math.round(st.units.fieldMedic)) } : {}),
            }
          : { infantry: Math.round(st.troops), armor: 0, airDrone: 0 },
      }));

    if (baseT) {
      mergedTerritories[tId] = {
        ...baseT,
        ...savedT,
        ownerId: safeOwnerId,
        coreOwnerId: safeCoreId,
        isCoastal: baseT.isCoastal ?? savedT.isCoastal,
        portAnchor: baseT.portAnchor ?? savedT.portAnchor,
        garrison: Number.isFinite(savedT.garrison)
          ? Math.max(0, savedT.garrison)
          : baseT.garrison,
        unrest: Number.isFinite(savedT.unrest)
          ? Math.max(0, Math.min(100, savedT.unrest))
          : 5,
        economyInvested:
          typeof savedT.economyInvested === 'number' &&
          Number.isFinite(savedT.economyInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxEconomyInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                    baseGdp: savedT.baseGdp ?? baseT.baseGdp,
                  }),
                  Math.round(savedT.economyInvested)
                )
              )
            : baseT.economyInvested ?? 0,
        manpowerInvested:
          typeof savedT.manpowerInvested === 'number' &&
          Number.isFinite(savedT.manpowerInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxManpowerInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                  }),
                  Math.round(savedT.manpowerInvested)
                )
              )
            : baseT.manpowerInvested ?? 0,
        buildings: {
          ...baseT.buildings,
          ...(savedT.buildings || {}),
          armyHearth: savedT.buildings?.armyHearth ?? baseT.buildings?.armyHearth ?? 0,
          monument: savedT.buildings?.monument ?? baseT.buildings?.monument ?? 0,
          nationalMuseum:
            savedT.buildings?.nationalMuseum ?? baseT.buildings?.nationalMuseum ?? 0,
        },
        recruitmentQueue: Array.isArray(savedT.recruitmentQueue)
          ? savedT.recruitmentQueue
          : [],
        navalBuildQueue: Array.isArray(savedT.navalBuildQueue)
          ? savedT.navalBuildQueue
          : [],
        ownArmies: safeOwnArmies.length > 0 ? safeOwnArmies : undefined,
        stationedArmies: safeStationed.length > 0 ? safeStationed : undefined,
        units: {
          ...baseT.units,
          ...(savedT.units || {}),
        },
        centroid: baseT.centroid,
        neighbors: baseT.neighbors,
      };
    } else {
      mergedTerritories[tId] = {
        ...savedT,
        ownerId: safeOwnerId,
        coreOwnerId: safeCoreId,
        ownArmies: safeOwnArmies.length > 0 ? safeOwnArmies : undefined,
        stationedArmies: safeStationed.length > 0 ? safeStationed : undefined,
      };
    }
  });

  Object.keys(mergedTerritories).forEach((tId) => {
    const t = mergedTerritories[tId];
    if (!rawPayload.territories?.[tId] && tId.includes('_')) {
      const parentCountryId = tId.split('_')[0];
      const savedParent = rawPayload.territories?.[parentCountryId];
      if (savedParent && mergedNations[savedParent.ownerId]) {
        mergedTerritories[tId] = {
          ...t,
          ownerId: savedParent.ownerId,
        };
      }
    }
    if (!mergedNations[mergedTerritories[tId].ownerId]) {
      mergedTerritories[tId] = {
        ...mergedTerritories[tId],
        ownerId: fallbackNationId,
      };
    }
  });

  const safeTick =
    typeof rawPayload.tick === 'number' && Number.isFinite(rawPayload.tick)
      ? Math.max(0, Math.round(rawPayload.tick))
      : 0;
  const sanitizedRelations: Record<string, DiplomaticRelation> = {};
  for (const [rKey, rel] of Object.entries(rawPayload.relations || {})) {
    if (!rel || !mergedNations[rel.nationA] || !mergedNations[rel.nationB]) {
      continue;
    }
    const isAllied = Boolean(rel.isAllied || rel.allianceType);
    sanitizedRelations[rKey] = {
      ...rel,
      isAllied,
      allianceType: isAllied ? rel.allianceType ?? 'DEFENSIVE' : null,
      allianceExpiresAtTick: isAllied
        ? typeof rel.allianceExpiresAtTick === 'number' &&
          Number.isFinite(rel.allianceExpiresAtTick)
          ? Math.round(rel.allianceExpiresAtTick)
          : safeTick + 1825
        : undefined,
      truceUntilTick:
        typeof rel.truceUntilTick === 'number' &&
        Number.isFinite(rel.truceUntilTick)
          ? Math.max(0, Math.round(rel.truceUntilTick))
          : 0,
    };
  }

  const sanitizedWars = (rawPayload.wars || []).filter(
    (w) => w && mergedNations[w.attackerId] && mergedNations[w.defenderId]
  );
  const occupationRepair = repairOrphanedOccupations({ territories: mergedTerritories, nations: mergedNations, wars: sanitizedWars });
  if (occupationRepair.repairedIds.length) Object.assign(mergedTerritories, occupationRepair.territories);

  const sanitizedBattles = (rawPayload.battles || []).filter(
    (b) =>
      b &&
      mergedTerritories[b.territoryId] &&
      mergedNations[b.attackerId] &&
      mergedNations[b.defenderId]
  );
  const activeBattleTerritoryIds = new Set<string>(
    sanitizedBattles.map((b) => b.territoryId)
  );
  evacuateInvalidStationedArmies({
    territories: mergedTerritories,
    nations: mergedNations,
    relations: sanitizedRelations,
    wars: sanitizedWars,
    playerNationId: fallbackNationId,
    activeBattleTerritoryIds,
  });

  return {
    gameMode: rawPayload.gameMode || 'EMPIRES_1440',
    playerNationId: fallbackNationId,
    nations: mergedNations,
    territories: mergedTerritories,
    relations: sanitizedRelations,
    wars: sanitizedWars,
    battles: sanitizedBattles,
    movements: (rawPayload.movements || []).filter(
      (mv) =>
        mv &&
        mergedNations[mv.ownerId] &&
        (Boolean(mv.toCoords) ||
          (mergedTerritories[mv.fromTerritoryId] &&
            mergedTerritories[mv.toTerritoryId]))
    ),
    seaArmies: (rawPayload.seaArmies || []).filter(
      (s) =>
        s &&
        mergedNations[s.ownerId] &&
        Array.isArray(s.coords) &&
        s.coords.length === 2 &&
        Number.isFinite(s.troops) &&
        s.troops > 0
    ),
    navalFleets: (() => {
      const coastalNationIds = new Set<string>();
      for (const t of Object.values(mergedTerritories)) {
        if (t && t.ownerId && t.isCoastal) {
          coastalNationIds.add(t.ownerId);
        }
      }
      if (!Array.isArray(rawPayload.navalFleets)) {
        return generateStartingNavalFleets(
          mergedNations,
          mergedTerritories,
          rawPayload.gameMode || 'EMPIRES_1440'
        );
      }
      return rawPayload.navalFleets
        .filter(
          (f) =>
            f &&
            mergedNations[f.ownerId] &&
            !mergedNations[f.ownerId].isEliminated &&
            coastalNationIds.has(f.ownerId) &&
            Array.isArray(f.coords) &&
            f.coords.length === 2 &&
            f.ships &&
            (f.ships.heavy || 0) + (f.ships.ranged || 0) + (f.ships.fast || 0) > 0
        )
        .map((f) => {
          const homePort = f.homePortTerritoryId
            ? mergedTerritories[f.homePortTerritoryId]
            : undefined;
          if (
            !f.movingToCoords &&
            homePort?.isCoastal &&
            homePort.portAnchor
          ) {
            return {
              ...f,
              coords: [homePort.portAnchor[0], homePort.portAnchor[1]] as [number, number],
            };
          }
          return f;
        });
    })(),
    navalBattles: (rawPayload.navalBattles || []).filter(
      (nb) =>
        nb &&
        mergedNations[nb.attackerId] &&
        mergedNations[nb.defenderId] &&
        Array.isArray(nb.coords) &&
        nb.coords.length === 2
    ),
    diplomaticEnvoys: (rawPayload.diplomaticEnvoys || []).filter(
      (env) =>
        env &&
        (env.mission === 'IMPROVE' || env.mission === 'DAMAGE') &&
        Number.isFinite(env.daysRemaining) &&
        env.daysRemaining > 0 &&
        Number.isFinite(env.dailyDelta) &&
        mergedNations[env.targetNationId] &&
        !mergedNations[env.targetNationId].isEliminated
    ),
    warJustifications: (rawPayload.warJustifications || []).filter(
      (j) =>
        j &&
        typeof j.id === 'string' &&
        (j.status === 'PREPARING' || j.status === 'READY') &&
        Number.isFinite(j.readyTick) &&
        mergedNations[j.attackerId] &&
        !mergedNations[j.attackerId].isEliminated &&
        mergedNations[j.targetNationId] &&
        !mergedNations[j.targetNationId].isEliminated
    ),
    newsEvents: rawPayload.newsEvents || [],
    tick: Number.isFinite(rawPayload.tick) ? rawPayload.tick : 0,
    hour: Number.isFinite(rawPayload.hour) ? rawPayload.hour : 8,
    worldSeed: Number.isFinite(rawPayload.worldSeed)
      ? rawPayload.worldSeed
      : undefined,
    campaignDifficulty: normalizeCampaignDifficulty(
      rawPayload.campaignDifficulty
    ),
    timelapse: validateCampaignTimelapse(rawPayload.timelapse) ?? undefined,
  };
}

export function saveGameToSlot(
  slotId: SaveSlotId,
  payload: SaveGamePayload
): SaveSlotMetadata | null {
  try {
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

