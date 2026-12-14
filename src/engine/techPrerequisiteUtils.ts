import type { TechDefinition } from '../types/game';

export function getTechPrerequisiteIds(
  tech: Pick<TechDefinition, 'prerequisite' | 'linkedPrerequisites'>,
): string[] {
  return Array.from(new Set([
    ...(tech.prerequisite ? [tech.prerequisite] : []),
    ...(tech.linkedPrerequisites ?? []),
  ]));
}

export function areTechPrerequisitesMet(
  tech: Pick<TechDefinition, 'prerequisite' | 'linkedPrerequisites'>,
  unlockedTechs: ReadonlyArray<string>,
): boolean {
  const unlocked = new Set(unlockedTechs ?? []);
  return getTechPrerequisiteIds(tech).every((id) => unlocked.has(id));
}
