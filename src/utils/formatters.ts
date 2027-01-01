import type { GameModeId } from '../types/game';

const HISTORICAL_POPULATION_DISPLAY_SCALE: Record<GameModeId, number> = {
  EMPIRES_1440: 0.075,
  EMPIRES_1512: 0.095,
  EMPIRES_1683: 0.14,
  VICTORIA_1836: 0.22,
  SICK_MAN_1876: 0.28,
  GREAT_WAR_1914: 0.33,
  WW2_1934: 0.38,
  WW2_1939: 0.4,
  COLD_WAR_1950: 0.45,
  POST_SOVIET_1991: 0.72,
  STANDARD_2026: 1,
};

export function cleanNationName(name?: string | null): string {
  if (!name) return '';
  return name.replace(/\s*\(\d{4}\)\s*$/g, '').trim();
}

export function cleanProvinceName(name?: string | null): string {
  if (!name) return '';
  return name.replace(/^\s*★+\s*/g, '').trim();
}

export function formatTroopsShort(troops: number, decimals = 1): string {
  const safe = Number.isFinite(troops) ? Math.max(0, troops) : 0;
  if (safe === 0) return '0';
  const places = Number.isFinite(decimals) ? Math.max(0, Math.min(4, Math.floor(decimals))) : 1;
  const factor = Math.pow(10, places);
  const k = Math.round((safe / 1000) * factor) / factor;
  if (places === 0) return String(k);
  return Number.isInteger(k) ? String(k) : k.toFixed(places);
}

export function formatTroops(troops: number): string {
  const safe = Number.isFinite(troops) ? Math.max(0, Math.round(troops)) : 0;
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  }
  return safe.toLocaleString('tr-TR');
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}Mr`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  return Math.round(safe).toLocaleString('tr-TR');
}

export function formatPopulation(
  popInThousands: number,
  gameMode?: GameModeId
): string {
  const scale = gameMode
    ? (HISTORICAL_POPULATION_DISPLAY_SCALE[gameMode] ?? 1)
    : 1;
  const safe = Number.isFinite(popInThousands)
    ? Math.max(0, popInThousands * scale)
    : 0;
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(2).replace(/\.00$/, '')}Mr`;
  }
  if (safe >= 1000) {
    return `${(safe / 1000).toFixed(1)}M`;
  }
  return `${Math.round(safe)}B`;
}

const TURKISH_FLAG_CHAR_MAP: Record<string, string> = {
  İ: 'I',
  I: 'I',
  ı: 'I',
  Ş: 'S',
  ş: 'S',
  Ğ: 'G',
  ğ: 'G',
  Ü: 'U',
  ü: 'U',
  Ö: 'O',
  ö: 'O',
  Ç: 'C',
  ç: 'C',
};

export function normalizeFlagCode(code?: string | null): string {
  if (!code) return '';
  let out = '';
  for (const ch of code.trim()) {
    out += TURKISH_FLAG_CHAR_MAP[ch] ?? ch;
  }
  return out.toUpperCase();
}
