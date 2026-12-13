import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import { cleanNationName } from './formatters';

export interface NotificationRelevanceContext {
  playerNationId: string;
  playerNationName: string;
  allyIds: Set<string>;
  enemyIds: Set<string>;
  neighborNationIds: Set<string>;
}

export function buildNotificationRelevanceContext(params: {
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  relations: Record<string, DiplomaticRelation>;
}): NotificationRelevanceContext {
  const { playerNationId, nations, territories, wars, relations } = params;
  const allyIds = new Set<string>();
  const enemyIds = new Set<string>();
  const neighborNationIds = new Set<string>();

  for (const rel of Object.values(relations)) {
    if (rel.nationA === playerNationId && rel.isAllied) {
      allyIds.add(rel.nationB);
    } else if (rel.nationB === playerNationId && rel.isAllied) {
      allyIds.add(rel.nationA);
    }
  }

  for (const war of wars) {
    const inAttackers = war.attackers.includes(playerNationId);
    const inDefenders = war.defenders.includes(playerNationId);
    if (inAttackers) {
      for (const id of war.defenders) enemyIds.add(id);
    } else if (inDefenders) {
      for (const id of war.attackers) enemyIds.add(id);
    }
  }

  for (const terr of Object.values(territories)) {
    if (terr.ownerId !== playerNationId) continue;
    for (const nbId of terr.neighbors) {
      const nb = territories[nbId];
      if (nb && nb.ownerId && nb.ownerId !== playerNationId && nb.ownerId !== 'UNCLAIMED') {
        neighborNationIds.add(nb.ownerId);
      }
    }
  }

  const playerNationName = cleanNationName(nations[playerNationId]?.name || '');
  return {
    playerNationId,
    playerNationName,
    allyIds,
    enemyIds,
    neighborNationIds,
  };
}

export function isWorldNewsToastRelevant(
  event: WorldNewsEvent,
  context?: NotificationRelevanceContext
): boolean {
  if (!context) return true;
  if (event.type === 'COALITION') return true;
  if (event.buildingCompletion) {
    return event.buildingCompletion.nationId === context.playerNationId;
  }
  if (event.diplomaticIncident) {
    const { actorId, targetId } = event.diplomaticIncident;
    if (
      actorId === context.playerNationId ||
      targetId === context.playerNationId ||
      context.allyIds.has(actorId) ||
      context.allyIds.has(targetId) ||
      context.enemyIds.has(actorId) ||
      context.enemyIds.has(targetId)
    ) {
      return true;
    }
  }
  if (event.type === 'WAR' || event.type === 'PEACE') {
    if (!context.playerNationName) return true;
    const text = `${event.title} ${event.description}`;
    if (text.includes(context.playerNationName)) return true;
    return event.type === 'WAR';
  }
  if (!context.playerNationName) return false;
  return (
    event.title.includes(context.playerNationName) ||
    event.description.includes(context.playerNationName)
  );
}

const PRIORITY_KEYWORDS = [
  'savaş',
  'barış',
  'antlaşma',
  'koalisyon',
  'kuşatma',
  'fetih',
  'düşman',
  'ittifak',
  'geri döndü',
  'konuşlandı',
];

export function selectImportantTickToast(params: {
  toasts: string[];
  currentToast: string | null;
  context: NotificationRelevanceContext;
}): string | null {
  const { toasts, currentToast, context } = params;
  if (!toasts || toasts.length === 0) return null;

  let best: string | null = null;
  let bestScore = -1;

  for (const msg of toasts) {
    if (!msg || msg === currentToast) continue;
    const lower = msg.toLocaleLowerCase('tr-TR');
    let score = 1;
    if (context.playerNationName && msg.includes(context.playerNationName)) {
      score += 5;
    }
    for (const kw of PRIORITY_KEYWORDS) {
      if (lower.includes(kw)) {
        score += 3;
        break;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = msg;
    }
  }

  return best ?? toasts[0] ?? null;
}
