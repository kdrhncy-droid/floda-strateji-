import { get, set } from 'idb-keyval';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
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
import { formatGameDate } from '../engine/simulationEngine';
import {
  isValidGameMode,
  MultiplayerRoomSummary,
  OnlineCampaignSaveFile,
} from './protocol';

const ONLINE_SAVES_STORAGE_KEY = 'floda_online_saves_v1';
const MAX_ONLINE_SAVES = 10;

export interface OnlineSaveSummaryItem {
  id: string;
  label: string;
  savedAt: number;
  gameMode: GameModeId;
  tick: number;
  hostNationId: string;
  guestNationId: string;
  hostNationName: string;
  guestNationName: string;
  coopAlliedStart: boolean;
  hostOnlySpeedControl: boolean;
}

export function buildOnlineCampaignSave(params: {
  label?: string;
  room: MultiplayerRoomSummary;
  yourNationId: string;
  partnerNationId: string;
  gameMode: GameModeId;
  worldSeed: number;
  tick: number;
  hour: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements: ArmyMovement[];
  seaArmies: SeaArmy[];
  navalFleets: NavalFleet[];
  navalBattles: ActiveNavalBattle[];
  newsEvents: WorldNewsEvent[];
  diplomaticEnvoys: DiplomaticEnvoy[];
  warJustifications: WarJustification[];
}): OnlineCampaignSaveFile {
  const hostNationId = params.room.host.nationId || params.yourNationId;
  const guestNationId = params.room.guest?.nationId || params.partnerNationId;
  const hostName = params.nations[hostNationId]?.name || 'Ev Sahibi';
  const guestName = params.nations[guestNationId]?.name || 'Partner';
  const dateStr = formatGameDate(params.tick, params.gameMode);
  const now = Date.now();
  const id = `mp_save_${now}_${Math.random().toString(36).slice(2, 7)}`;

  return {
    version: 1,
    id,
    label:
      params.label?.trim() ||
      `${hostName} & ${guestName} · ${dateStr}`,
    savedAt: now,
    gameMode: params.gameMode,
    worldSeed: params.worldSeed,
    tick: Math.max(0, Math.floor(params.tick)),
    hour: Math.max(0, Math.min(23, Math.floor(params.hour))),
    coopAlliedStart: Boolean(params.room.coopAlliedStart),
    hostOnlySpeedControl: Boolean(params.room.hostOnlySpeedControl),
    hostNationId,
    guestNationId,
    nations: params.nations,
    territories: params.territories,
    relations: params.relations,
    wars: params.wars,
    battles: params.battles,
    movements: params.movements,
    seaArmies: params.seaArmies,
    navalFleets: params.navalFleets,
    navalBattles: params.navalBattles,
    newsEvents: params.newsEvents.slice(0, 40),
    diplomaticEnvoys: params.diplomaticEnvoys,
    warJustifications: params.warJustifications,
  };
}

export function validateOnlineCampaignSaveObject(
  raw: unknown
): { ok: true; save: OnlineCampaignSaveFile } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Geçersiz kayıt dosyası biçimi.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return { ok: false, error: 'Desteklenmeyen kayıt sürümü.' };
  }
  if (!isValidGameMode(obj.gameMode)) {
    return { ok: false, error: 'Kayıt dosyasında geçersiz senaryo modu var.' };
  }
  if (
    typeof obj.tick !== 'number' ||
    !Number.isFinite(obj.tick) ||
    obj.tick < 0 ||
    typeof obj.hour !== 'number' ||
    !Number.isFinite(obj.hour) ||
    obj.hour < 0 ||
    obj.hour > 23
  ) {
    return { ok: false, error: 'Kayıt dosyasındaki tarih veya saat verisi bozuk.' };
  }
  if (
    typeof obj.worldSeed !== 'number' ||
    !Number.isFinite(obj.worldSeed)
  ) {
    return { ok: false, error: 'Kayıt dosyasındaki harita tohumu geçersiz.' };
  }
  if (
    typeof obj.hostNationId !== 'string' ||
    typeof obj.guestNationId !== 'string' ||
    !obj.hostNationId ||
    !obj.guestNationId ||
    obj.hostNationId === obj.guestNationId
  ) {
    return { ok: false, error: 'Kayıt dosyasında iki farklı oyuncu ülkesi bulunmalıdır.' };
  }
  if (
    !obj.nations ||
    typeof obj.nations !== 'object' ||
    !obj.territories ||
    typeof obj.territories !== 'object' ||
    !obj.relations ||
    typeof obj.relations !== 'object'
  ) {
    return { ok: false, error: 'Kayıt dosyasının dünya haritası verisi eksik.' };
  }
  const nationsRec = obj.nations as Record<string, unknown>;
  if (!nationsRec[obj.hostNationId] || !nationsRec[obj.guestNationId]) {
    return { ok: false, error: 'Kayıtlı ülkeler harita verisinde bulunamadı.' };
  }

  const normalized: OnlineCampaignSaveFile = {
    version: 1,
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 64)
        : `mp_save_${Date.now()}`,
    label:
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 80)
        : `Kayıtlı Online Sefer (Gün ${Math.floor(obj.tick)})`,
    savedAt:
      typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt)
        ? obj.savedAt
        : Date.now(),
    gameMode: obj.gameMode,
    worldSeed: Math.floor(obj.worldSeed),
    tick: Math.floor(obj.tick),
    hour: Math.floor(obj.hour),
    coopAlliedStart: Boolean(obj.coopAlliedStart),
    hostOnlySpeedControl: Boolean(obj.hostOnlySpeedControl),
    hostNationId: obj.hostNationId,
    guestNationId: obj.guestNationId,
    nations: obj.nations as Record<string, Nation>,
    territories: obj.territories as Record<string, Territory>,
    relations: obj.relations as Record<string, DiplomaticRelation>,
    wars: Array.isArray(obj.wars) ? (obj.wars as ActiveWar[]) : [],
    battles: Array.isArray(obj.battles) ? (obj.battles as ActiveBattle[]) : [],
    movements: Array.isArray(obj.movements) ? (obj.movements as ArmyMovement[]) : [],
    seaArmies: Array.isArray(obj.seaArmies) ? (obj.seaArmies as SeaArmy[]) : [],
    navalFleets: Array.isArray(obj.navalFleets) ? (obj.navalFleets as NavalFleet[]) : [],
    navalBattles: Array.isArray(obj.navalBattles)
      ? (obj.navalBattles as ActiveNavalBattle[])
      : [],
    newsEvents: Array.isArray(obj.newsEvents)
      ? (obj.newsEvents as WorldNewsEvent[]).slice(0, 40)
      : [],
    diplomaticEnvoys: Array.isArray(obj.diplomaticEnvoys)
      ? (obj.diplomaticEnvoys as DiplomaticEnvoy[])
      : [],
    warJustifications: Array.isArray(obj.warJustifications)
      ? (obj.warJustifications as WarJustification[])
      : [],
  };

  return { ok: true, save: normalized };
}

export function parseOnlineCampaignSaveJson(
  rawText: string
): { ok: true; save: OnlineCampaignSaveFile } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText);
    return validateOnlineCampaignSaveObject(parsed);
  } catch {
    return { ok: false, error: 'Dosya geçerli JSON formatında değil.' };
  }
}

export async function listOnlineCampaignSaves(): Promise<OnlineCampaignSaveFile[]> {
  try {
    const existing = await get<OnlineCampaignSaveFile[]>(ONLINE_SAVES_STORAGE_KEY);
    if (!Array.isArray(existing)) return [];
    const valid: OnlineCampaignSaveFile[] = [];
    for (const item of existing) {
      const check = validateOnlineCampaignSaveObject(item);
      if (check.ok) valid.push(check.save);
    }
    return valid.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function saveOnlineCampaignToIdb(
  save: OnlineCampaignSaveFile
): Promise<OnlineCampaignSaveFile[]> {
  const existing = await listOnlineCampaignSaves();
  const filtered = existing.filter((s) => s.id !== save.id);
  const next = [save, ...filtered].slice(0, MAX_ONLINE_SAVES);
  await set(ONLINE_SAVES_STORAGE_KEY, next);
  return next;
}

export async function deleteOnlineCampaignFromIdb(
  saveId: string
): Promise<OnlineCampaignSaveFile[]> {
  const existing = await listOnlineCampaignSaves();
  const next = existing.filter((s) => s.id !== saveId);
  await set(ONLINE_SAVES_STORAGE_KEY, next);
  return next;
}

export function toOnlineSaveSummary(
  save: OnlineCampaignSaveFile
): OnlineSaveSummaryItem {
  return {
    id: save.id,
    label: save.label,
    savedAt: save.savedAt,
    gameMode: save.gameMode,
    tick: save.tick,
    hostNationId: save.hostNationId,
    guestNationId: save.guestNationId,
    hostNationName: save.nations[save.hostNationId]?.name || save.hostNationId,
    guestNationName: save.nations[save.guestNationId]?.name || save.guestNationId,
    coopAlliedStart: save.coopAlliedStart,
    hostOnlySpeedControl: save.hostOnlySpeedControl,
  };
}

export function triggerOnlineSaveDownload(save: OnlineCampaignSaveFile): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const json = JSON.stringify(save);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeSlug = save.label
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  a.href = url;
  a.download = `${safeSlug || 'floda-online-save'}.floda-mp.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
