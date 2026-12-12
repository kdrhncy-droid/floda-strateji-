import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import { getOrCreateRelation } from '../engine/simulationEngine';

export interface NotificationRelevanceContext {
  playerNationId: string;
  playerNationName: string;
  relevantNationIds: Set<string>;
  relevantNationNames: string[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeSearchName(raw: string | undefined): string {
  return (raw || '').replace(/^★\s*/, '').trim();
}

export function buildNotificationRelevanceContext(params: {
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  relations: Record<string, DiplomaticRelation>;
}): NotificationRelevanceContext {
  const { playerNationId, nations, territories, wars, relations } = params;
  const relevantNationIds = new Set<string>();
  if (playerNationId) {
    relevantNationIds.add(playerNationId);
  }

  for (const w of wars) {
    const inAtt = w.attackerId === playerNationId || w.attackers.includes(playerNationId);
    const inDef = w.defenderId === playerNationId || w.defenders.includes(playerNationId);
    if (!inAtt && !inDef) continue;
    for (const id of w.attackers) relevantNationIds.add(id);
    for (const id of w.defenders) relevantNationIds.add(id);
  }

  const playerNat = nations[playerNationId];
  for (const nId in nations) {
    const n = nations[nId];
    if (!n || n.isEliminated || n.id === playerNationId) continue;
    const rel = getOrCreateRelation(relations, playerNationId, n.id);
    if (
      rel.isAllied ||
      Boolean(rel.allianceType) ||
      n.vassalOf === playerNationId ||
      playerNat?.vassalOf === n.id
    ) {
      relevantNationIds.add(n.id);
    }
  }

  for (const tid in territories) {
    const t = territories[tid];
    if (!t || t.ownerId !== playerNationId || !t.neighbors) continue;
    for (let i = 0; i < t.neighbors.length; i++) {
      const nb = territories[t.neighbors[i]];
      if (nb?.ownerId) relevantNationIds.add(nb.ownerId);
    }
  }

  const nameSet = new Set<string>();
  for (const id of relevantNationIds) {
    const clean = sanitizeSearchName(nations[id]?.name);
    if (clean.length >= 2) {
      nameSet.add(clean);
    }
  }

  return {
    playerNationId,
    playerNationName: sanitizeSearchName(nations[playerNationId]?.name),
    relevantNationIds,
    relevantNationNames: Array.from(nameSet),
  };
}

export function mentionsRelevantNation(
  text: string,
  context: NotificationRelevanceContext
): boolean {
  if (!text) return false;
  for (const name of context.relevantNationNames) {
    if (!name || name.length < 2) continue;
    // Boundary check avoids false matches like "Mali" inside "Somali"
    const pattern = new RegExp(
      `(?:^|[\\s:.,;()\\-–—"«'])${escapeRegExp(name)}(?=$|[\\s:.,;()\\-–—"»'])`,
      'i'
    );
    if (pattern.test(text)) return true;
  }
  return false;
}

/**
 * Filters `WorldNewsEvent` ribbons for the right-side notification stack (`WorldEventToastStack`),
 * keeping full history inside the World News drawer while hiding distant AI-vs-AI chatter
 * and duplicate research announcements from the compact toast box.
 */
export function isWorldNewsToastRelevant(
  ev: WorldNewsEvent,
  context?: NotificationRelevanceContext
): boolean {
  if (
    ev.type !== 'WAR' &&
    ev.type !== 'PEACE' &&
    ev.type !== 'COALITION' &&
    ev.type !== 'REFORM'
  ) {
    return false;
  }

  // Player research completions already surface as direct `toastMessage`; omit duplicate news ribbon
  if (ev.id.startsWith('tech-adv-')) {
    return false;
  }

  // Safe default when rendered standalone in unit tests without campaign context
  if (!context || !context.playerNationId || context.relevantNationNames.length === 0) {
    return true;
  }

  if (ev.diplomaticIncident) {
    return (
      ev.diplomaticIncident.actorId === context.playerNationId ||
      ev.diplomaticIncident.targetId === context.playerNationId ||
      context.relevantNationIds.has(ev.diplomaticIncident.actorId) ||
      context.relevantNationIds.has(ev.diplomaticIncident.targetId)
    );
  }

  const combined = `${ev.title} ${ev.description}`;
  return mentionsRelevantNation(combined, context);
}

const ROUTINE_BUILD_REGEX = /inşası tamamlandı!?$/i;
const ROUTINE_RECRUIT_REGEX =
  /(eğitimini tamamlayıp garnizona katıldı|eyaletinde konuşlandı)!?$/i;
const FOREIGN_SUCCESSION_REGEX =
  /(vefat etti|seçimlerinde .* göreve geldi)/i;
const PASSIVE_REMINDER_REGEX = /^(🏛️ Medeniyet Mirası Hazır:|⚠️ İkmal Hattı Tehlikede)/;

const ROUTINE_COMBAT_CHATTER_REGEX =
  /(kuşatması başladı!|kuşatma altına alındı!|savunması başarılı|taarruzu püskürtüldü|savunması kırıldı!|Meydan Muharebesi|Deniz Muharebesi Başladı)/i;

function getToastPriority(msg: string): number {
  if (/^(DİKKAT:|AMFİBİ ÇIKARMA UYARISI:|DÜŞMAN DONANMASI:|⚠️ İkmal Hattı Çöktü)/.test(msg)) {
    return 100;
  }
  if (
    /(Savaş Sebebi Hazır|savaş ilan etti|düştü \(|İsyan|Deniz Muharebesi Zaferi|Deniz Zaferi|Deniz Yenilgisi|kurtarılarak|ele geçirildi)/.test(
      msg
    )
  ) {
    return 85;
  }
  if (/(ittifak|antlaşma|görevi tamamlandı|Araştırma Tamamlandı|Öz Vatan \(Core\))/.test(msg)) {
    return 65;
  }
  if (ROUTINE_COMBAT_CHATTER_REGEX.test(msg)) {
    return 35;
  }
  if (ROUTINE_BUILD_REGEX.test(msg) || ROUTINE_RECRUIT_REGEX.test(msg)) {
    return 25;
  }
  if (PASSIVE_REMINDER_REGEX.test(msg)) {
    return 20;
  }
  return 50;
}

/**
 * Selects and deduplicates the most useful toast from a simulation tick's `out.toasts`,
 * filtering out distant foreign succession/election spam and coalescing same-tick routine queue noise.
 */
export function selectImportantTickToast(params: {
  toasts: string[];
  currentToast?: string | null;
  context?: NotificationRelevanceContext;
}): string | null {
  const { toasts, currentToast, context } = params;
  if (!toasts || toasts.length === 0) return null;

  const filtered = toasts.filter((msg) => {
    if (!msg) return false;
    if (
      context &&
      context.relevantNationNames.length > 0 &&
      FOREIGN_SUCCESSION_REGEX.test(msg) &&
      !mentionsRelevantNation(msg, context)
    ) {
      return false;
    }
    return true;
  });

  if (filtered.length === 0) return null;

  // Pick the highest-priority non-duplicate message from this tick
  let best: string | null = null;
  let bestScore = -1;
  let buildCount = 0;
  let recruitCount = 0;

  for (const msg of filtered) {
    if (ROUTINE_BUILD_REGEX.test(msg)) buildCount++;
    if (ROUTINE_RECRUIT_REGEX.test(msg)) recruitCount++;
    if (msg === currentToast) continue;
    const score = getToastPriority(msg);
    if (score >= bestScore) {
      bestScore = score;
      best = msg;
    }
  }

  if (!best) return null;

  // Avoid chain-spamming routine skirmish/build/recruit notifications while a toast is already visible
  if (currentToast && bestScore < 60) {
    return null;
  }

  if (bestScore <= 25 && buildCount >= 2 && ROUTINE_BUILD_REGEX.test(best)) {
    return `${buildCount} eyalette bina inşası tamamlandı.`;
  }
  if (bestScore <= 25 && recruitCount >= 2 && ROUTINE_RECRUIT_REGEX.test(best)) {
    return `${recruitCount} eyalette birlik eğitimi tamamlandı.`;
  }

  return best;
}
