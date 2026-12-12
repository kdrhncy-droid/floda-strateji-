import type { Territory } from '../types/game';

/** Stable priority shared by batch-build preview and execution. */
export function compareConstructionBatchPriority(a: Territory, b: Territory): number {
  const gdpDifference = (b.baseGdp || 0) - (a.baseGdp || 0);
  if (gdpDifference !== 0) return gdpDifference;

  const capitalDifference = Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital));
  if (capitalDifference !== 0) return capitalDifference;

  const nameDifference = a.name.localeCompare(b.name, 'tr');
  if (nameDifference !== 0) return nameDifference;

  return a.id.localeCompare(b.id);
}
