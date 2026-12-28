const ACHIEVEMENTS_STORAGE_KEY = 'floda_achievements_v1';

export type UnlockedAchievementsMap = Record<string, number>;

export function loadUnlockedAchievements(): UnlockedAchievementsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: UnlockedAchievementsMap = {};
    for (const [id, ts] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof id === 'string' && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        clean[id] = ts;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveUnlockedAchievements(unlocked: UnlockedAchievementsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(unlocked));
  } catch {
    // Ignore storage quota errors in restricted/private environments
  }
}

export function mergeUnlockedAchievements(
  existing: UnlockedAchievementsMap,
  newlyUnlockedIds: ReadonlyArray<{ id: string; unlockedAt?: number }>
): UnlockedAchievementsMap {
  if (newlyUnlockedIds.length === 0) return existing;
  const next: UnlockedAchievementsMap = { ...existing };
  const fallbackNow = Date.now();
  let changed = false;
  for (const item of newlyUnlockedIds) {
    if (!next[item.id]) {
      next[item.id] = item.unlockedAt ?? fallbackNow;
      changed = true;
    }
  }
  if (changed) {
    saveUnlockedAchievements(next);
  }
  return changed ? next : existing;
}
