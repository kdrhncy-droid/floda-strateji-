import type { Nation } from '../../types/game';

/** Reset restores the color captured before the first player customization. */
export function withPlayerNationColor(nation: Nation, color: string | null): Nation {
  if (color !== null && !/^#[0-9a-f]{6}$/i.test(color)) return nation;
  if (color === null) return { ...nation, color: nation.defaultMapColor ?? nation.color, defaultMapColor: undefined };
  return { ...nation, color: color.toUpperCase(), defaultMapColor: nation.defaultMapColor ?? nation.color };
}
