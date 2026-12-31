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
  relevantNationNames: Set<string>;
}

export interface NotificationFilterPrefs {
  war?: boolean;
  diplomacy?: boolean;
  construction?: boolean;
  succession?: boolean;
}

export interface NotificationBadgeState {
  unreadNewsCount: number;
  parchmentAlertCount: number;
  totalCount: number;
  hasNotifications: boolean;
  /** Exact live count for top HUD bell badge (empty string when 0, never false +9). */
  badgeText: string;
  /** Compact 9+ capped label for narrow rails where exact double-digit width is constrained. */
  cappedBadgeText: string;
}

/**
 * Pure badge state calculation separating unread news, active parchment alerts,
 * total count, exact live badge text (empty when 0), and compact capped label.
 */
export function computeNotificationBadgeState(params: {
  unreadNewsCount: number;
  parchmentAlertCount: number;
}): NotificationBadgeState {
  const unreadNewsCount = Math.max(0, Math.floor(params.unreadNewsCount || 0));
  const parchmentAlertCount = Math.max(0, Math.floor(params.parchmentAlertCount || 0));
  const totalCount = unreadNewsCount + parchmentAlertCount;
  const hasNotifications = totalCount > 0;
  const badgeText = totalCount <= 0 ? '' : String(totalCount);
  const cappedBadgeText = totalCount <= 0 ? '' : totalCount > 9 ? '9+' : String(totalCount);
  return {
    unreadNewsCount,
    parchmentAlertCount,
    totalCount,
    hasNotifications,
    badgeText,
    cappedBadgeText,
  };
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
  const relevantNationNames = new Set<string>();
  const addName = (id: string) => {
    const cleaned = cleanNationName(nations[id]?.name || '');
    if (cleaned.length >= 2) {
      relevantNationNames.add(cleaned);
    }
  };
  addName(playerNationId);
  for (const id of allyIds) addName(id);
  for (const id of enemyIds) addName(id);
  for (const id of neighborNationIds) addName(id);

  return {
    playerNationId,
    playerNationName,
    allyIds,
    enemyIds,
    neighborNationIds,
    relevantNationNames,
  };
}

function mentionsRelevantNation(
  text: string,
  context: NotificationRelevanceContext
): boolean {
  if (!text) return false;
  if (context.playerNationName && text.includes(context.playerNationName)) {
    return true;
  }
  for (const name of context.relevantNationNames) {
    if (name && text.includes(name)) return true;
  }
  return false;
}

export function isWorldNewsToastRelevant(
  event: WorldNewsEvent,
  context?: NotificationRelevanceContext,
  prefs?: NotificationFilterPrefs
): boolean {
  if (!context) return true;

  // Duplicate tech advantage / research unlock ribbons are shown via dedicated UI banners
  if (event.id.startsWith('tech-adv-')) {
    return false;
  }

  if (prefs) {
    if (prefs.war === false && (event.type === 'WAR' || event.type === 'PEACE')) return false;
    if (prefs.diplomacy === false && (event.type === 'COALITION' || Boolean(event.diplomaticIncident))) return false;
    if (prefs.construction === false && Boolean(event.buildingCompletion)) return false;
    if (prefs.succession === false && SUCCESSION_PATTERN.test(`${event.title} ${event.description}`)) return false;
  }

  const text = `${event.title} ${event.description}`;
  const involvesPlayer = Boolean(
    context.playerNationName && text.includes(context.playerNationName)
  );
  const FOREIGN_PACT_SPAM_RE =
    /(Bölgesel Savunma Paktı|Saldırı Koalisyonu|İttifaktan Çıkarma|Ticaret Antlaşması|Saldırmazlık Paktı|Koalisyon Paktı)/i;

  if (event.type === 'COALITION') {
    if (!involvesPlayer && FOREIGN_PACT_SPAM_RE.test(text)) {
      return false;
    }
    return involvesPlayer || mentionsRelevantNation(text, context);
  }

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
      context.enemyIds.has(targetId) ||
      context.neighborNationIds.has(actorId) ||
      context.neighborNationIds.has(targetId)
    ) {
      return true;
    }
    return false;
  }

  if (event.type === 'WAR' || event.type === 'PEACE') {
    if (!context.playerNationName && context.relevantNationNames.size === 0) {
      return true;
    }
    return mentionsRelevantNation(text, context);
  }

  if (!context.playerNationName && context.relevantNationNames.size === 0) {
    return false;
  }
  return mentionsRelevantNation(text, context);
}

const CRITICAL_KEYWORDS = [
  'dikkat',
  'savaş ilan etti',
  'koalisyon',
  'saldırı altında',
  'başkent',
  'isyan',
  'ültimatom',
];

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

const SUCCESSION_PATTERN = /(vefat etti|yeni hükümdar|tahta çıktı|saltanat)/i;
const CONSTRUCTION_COMPLETE_PATTERN = /inşası tamamlandı/i;
const ROUTINE_BATTLE_CHATTER_PATTERN = /(meydan muharebesi|bozguna uğrattı|kuşatma sürüyor|çatışma sona erdi)/i;
const MOBILE_ROUTINE_TOAST_SPAM_PATTERN =
  /(kuşatması başladı!?\s*\(0\/100\)|şehri kuşatma altına alındı!|limanına varıldı;|mevkiine açılıyor\.|ricat rotası güncellendi;|medeniyet mirası hazır:|geçici askerî geçiş izni sona erdi;|otomatik olarak \+5 yıl yenilendi\.|elçilik görevi sona erdi|ilişki geliştirme görevi tamamlandı|ilişkileri düşürme görevi tamamlandı)/i;

export function selectImportantTickToast(params: {
  toasts: string[];
  currentToast: string | null;
  context: NotificationRelevanceContext;
  prefs?: NotificationFilterPrefs;
}): string | null {
  const { toasts, currentToast, context, prefs } = params;
  if (!toasts || toasts.length === 0) return null;

  const filtered: string[] = [];
  const constructionCompletions: string[] = [];

  for (const rawMsg of toasts) {
    const msg = rawMsg?.trim();
    if (!msg || msg === currentToast) continue;

    if (prefs) {
      const lowerMsg = msg.toLocaleLowerCase('tr-TR');
      if (prefs.construction === false && CONSTRUCTION_COMPLETE_PATTERN.test(msg)) continue;
      if (prefs.succession === false && SUCCESSION_PATTERN.test(msg)) continue;
      const isDiplomaticPactMsg = /(saldırmazlık paktı|savunma paktı|ittifak antlaşması|ticaret antlaşması|ültimatom|elçilik)/i.test(lowerMsg);
      if (
        prefs.war === false &&
        !isDiplomaticPactMsg &&
        /(savaş ilan|savaşa girdi|kuşatma|kuşatması|meydan muharebesi|muharebe|saldırı altında|fethedildi|bozguna uğra)/i.test(lowerMsg)
      ) {
        continue;
      }
      if (
        prefs.diplomacy === false &&
        /(ittifak|antlaşma|elçilik|elçi görevi|savunma paktı|saldırmazlık paktı|koalisyon paktı|ültimatom|ilişki geliştirme|ilişkileri düşürme)/i.test(lowerMsg)
      ) {
        continue;
      }
    }

    // Suppress routine low-signal movement/diplomacy/reminder chatter on mobile (AoH3 parity)
    if (
      MOBILE_ROUTINE_TOAST_SPAM_PATTERN.test(msg) &&
      !CRITICAL_KEYWORDS.some((kw) => msg.toLocaleLowerCase('tr-TR').includes(kw))
    ) {
      continue;
    }

    // Suppress distant foreign ruler successions unrelated to player, allies, enemies, or neighbors
    if (SUCCESSION_PATTERN.test(msg) && !mentionsRelevantNation(msg, context)) {
      continue;
    }

    // Do not let routine field battle chatter overwrite an already-visible toast
    if (
      currentToast &&
      ROUTINE_BATTLE_CHATTER_PATTERN.test(msg) &&
      !CRITICAL_KEYWORDS.some((kw) => msg.toLocaleLowerCase('tr-TR').includes(kw))
    ) {
      continue;
    }

    if (CONSTRUCTION_COMPLETE_PATTERN.test(msg)) {
      constructionCompletions.push(msg);
    }

    filtered.push(msg);
  }

  if (filtered.length === 0) return null;

  // Score non-construction high-priority messages first
  let best: string | null = null;
  let bestScore = -1;

  for (const msg of filtered) {
    const lower = msg.toLocaleLowerCase('tr-TR');
    let score = 1;
    if (CRITICAL_KEYWORDS.some((kw) => lower.includes(kw))) {
      score += 12;
    }
    if (context.playerNationName && msg.includes(context.playerNationName)) {
      score += 5;
    } else if (mentionsRelevantNation(msg, context)) {
      score += 3;
    }
    for (const kw of PRIORITY_KEYWORDS) {
      if (lower.includes(kw)) {
        score += 3;
        break;
      }
    }
    if (CONSTRUCTION_COMPLETE_PATTERN.test(msg)) {
      score = Math.min(score, 2);
    }
    if (score > bestScore) {
      bestScore = score;
      best = msg;
    }
  }

  // Coalesce multiple building completions when no urgent/high-priority alert outranks them
  if (constructionCompletions.length >= 2 && bestScore <= 2) {
    const summary = `${constructionCompletions.length} eyalette bina inşası tamamlandı.`;
    return summary === currentToast ? null : summary;
  }

  return best;
}
