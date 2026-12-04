export const MIN_MARCH_TROOPS = 1;

export function computeSendableTroops(garrison: number): number {
  const g = Math.max(0, Math.floor(garrison || 0));
  if (g < MIN_MARCH_TROOPS) return 0;
  return g;
}

