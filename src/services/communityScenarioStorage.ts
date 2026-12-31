import {
  COMMUNITY_SCENARIOS_STORAGE_KEY,
  COMMUNITY_SCENARIO_SCHEMA_VERSION,
  type CommunityScenarioDefinition,
  parseCommunityScenarioJson,
} from '../engine/customScenarioEditorEngine';

export function loadSavedCommunityScenarios(): CommunityScenarioDefinition[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(COMMUNITY_SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const valid: CommunityScenarioDefinition[] = [];
    for (const item of arr) {
      const res = parseCommunityScenarioJson(JSON.stringify(item));
      if (res.ok && res.scenario) valid.push(res.scenario);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCommunityScenario(
  scenario: CommunityScenarioDefinition
): CommunityScenarioDefinition[] {
  const list = loadSavedCommunityScenarios();
  const nextItem: CommunityScenarioDefinition = {
    ...scenario,
    schemaVersion: COMMUNITY_SCENARIO_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  const idx = list.findIndex((s) => s.id === nextItem.id);
  const next =
    idx >= 0
      ? list.map((s, i) => (i === idx ? nextItem : s))
      : [nextItem, ...list].slice(0, 24);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(COMMUNITY_SCENARIOS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  return next;
}

export function deleteCommunityScenario(
  scenarioId: string
): CommunityScenarioDefinition[] {
  const next = loadSavedCommunityScenarios().filter((s) => s.id !== scenarioId);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(COMMUNITY_SCENARIOS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}
