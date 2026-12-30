import type {
  ActiveBattle,
  ActiveNavalBattle,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';
import { formatGameDate } from './simulationEngine';

export type LiveTickerTone = 'WAR' | 'NAVY' | 'CANAL' | 'REFUGEE' | 'PEACE' | 'ECONOMY';

export interface CompactLiveTickerItem {
  id: string;
  badge: string;
  tone: LiveTickerTone;
  headline: string;
  dateStr: string;
  focusTerritoryId?: string;
  focusCoords?: [number, number];
}

function classifyNewsTone(ev: WorldNewsEvent): { badge: string; tone: LiveTickerTone } {
  const lower = `${ev.title} ${ev.description}`.toLowerCase();
  if (lower.includes('kanal')) return { badge: 'KANAL', tone: 'CANAL' };
  if (lower.includes('mülteci') || lower.includes('göç')) return { badge: 'MÜLTECİ', tone: 'REFUGEE' };
  if (lower.includes('deniz') || lower.includes('amiral') || lower.includes('donanma')) {
    return { badge: 'DENİZ', tone: 'NAVY' };
  }
  if (ev.type === 'WAR') return { badge: 'SAVAŞ', tone: 'WAR' };
  if (ev.type === 'PEACE') return { badge: 'BARIŞ', tone: 'PEACE' };
  return { badge: 'GÜNDEM', tone: 'ECONOMY' };
}

/**
 * Builds the 3-line (up to `maxItems`) live event feed shown cleanly right above the Minimap.
 * Combines active player land/naval battles with the freshest world & domestic news events.
 */
export function buildCompactLiveTickerItems(params: {
  newsEvents: WorldNewsEvent[];
  battles: ActiveBattle[];
  navalBattles: ActiveNavalBattle[];
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  maxItems?: number;
}): CompactLiveTickerItem[] {
  const {
    newsEvents,
    battles,
    navalBattles,
    territories,
    nations,
    playerNationId,
    tick,
    gameMode,
    maxItems = 3,
  } = params;

  const items: CompactLiveTickerItem[] = [];
  const todayStr = formatGameDate(tick, gameMode);

  // 1. Live player land battles (most urgent tactical item)
  for (const btl of battles) {
    if (items.length >= maxItems) break;
    if (btl.attackerId !== playerNationId && btl.defenderId !== playerNationId) continue;
    const terr = territories[btl.territoryId];
    const enemyId = btl.attackerId === playerNationId ? btl.defenderId : btl.attackerId;
    const enemyName = cleanNationName(nations[enemyId]?.name || enemyId);
    const provName = cleanProvinceName(terr?.name || btl.territoryId);
    items.push({
      id: `live_btl_${btl.id}`,
      badge: 'MUHAREBE',
      tone: 'WAR',
      headline: `${provName}: ${enemyName} ile çatışma sürüyor`,
      dateStr: todayStr,
      focusTerritoryId: btl.territoryId,
      focusCoords: terr?.centroid,
    });
  }

  // 2. Live player naval battles
  for (const nb of navalBattles) {
    if (items.length >= maxItems) break;
    if (nb.attackerId !== playerNationId && nb.defenderId !== playerNationId) continue;
    const enemyId = nb.attackerId === playerNationId ? nb.defenderId : nb.attackerId;
    const enemyName = cleanNationName(nations[enemyId]?.name || enemyId);
    items.push({
      id: `live_nb_${nb.id}`,
      badge: 'DENİZ',
      tone: 'NAVY',
      headline: `${nb.seaZoneName}: ${enemyName} filosuyla muharebe`,
      dateStr: todayStr,
      focusCoords: nb.coords,
    });
  }

  // 3. Freshest world/domestic news events (newest first)
  for (const ev of newsEvents) {
    if (items.length >= maxItems) break;
    if (!ev || !ev.title) continue;
    const { badge, tone } = classifyNewsTone(ev);
    const focusTid = ev.buildingCompletion?.territoryId;
    const focusCoords = focusTid ? territories[focusTid]?.centroid : undefined;
    items.push({
      id: `news_${ev.id}`,
      badge,
      tone,
      headline: ev.title,
      dateStr: ev.dateStr || todayStr,
      focusTerritoryId: focusTid,
      focusCoords,
    });
  }

  return items.slice(0, maxItems);
}
