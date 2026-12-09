import {
  ArmyTemplate,
  sanitizeStoredArmyTemplates,
} from '../engine/armyTemplates';

const STORAGE_KEY = 'grand_strategy_army_templates_v1';

export function loadSavedArmyTemplates(): ArmyTemplate[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizeStoredArmyTemplates(parsed);
  } catch {
    return [];
  }
}

export function saveArmyTemplates(templates: ArmyTemplate[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const customOnly = templates.filter((t) => !t.isStarter).slice(0, 24);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
