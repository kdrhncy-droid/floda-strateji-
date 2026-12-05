/**
 * Shared pure formatting & normalization helpers used across HUD, drawers, modals, and map rendering.
 */

export function cleanNationName(name: string | undefined | null): string {
  if (!name) return '';
  return name.replace(/\s*\((1440|1512|1683|1876|1934|2026)\)\s*$/g, '').trim();
}

export function cleanProvinceName(name: string | undefined | null): string {
  if (!name) return '';
  return name.replace(/^★\s*/, '').trim();
}

export function formatTroopsShort(amount: number, decimals = 1): string {
  const val = Math.max(0, amount || 0);
  if (val === 0) return '0';
  if (val >= 1000) {
    const inThousands = val / 1000;
    if (decimals <= 0 || Math.abs(inThousands - Math.round(inThousands)) < 0.05) {
      return `${Math.round(inThousands)}`;
    }
    return inThousands.toFixed(decimals);
  }
  const subThousand = Math.max(0.1, Number((val / 1000).toFixed(1)));
  return subThousand.toFixed(1);
}

/**
 * Compact AoH3 Turkish number formatter for icon-underneath HUD badges ("56", "4.8B", "1.2M").
 */
export function formatNumber(amount: number): string {
  const val = Math.round(amount || 0);
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${Math.round(abs / 1_000)}B`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  return `${val}`;
}

/**
 * Territory `population` is stored in thousands (e.g. 4800 = 4.8M citizens).
 */
export function formatPopulation(popInThousands: number): string {
  const valK = Math.max(0, popInThousands || 0);
  if (valK >= 1_000) {
    return `${(valK / 1_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (valK >= 1) {
    return `${Math.round(valK)}B`;
  }
  return `${Math.round(valK * 1_000)}`;
}

export function formatTroops(troops: number): string {
  const val = Math.max(0, Math.round(troops || 0));
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (val >= 1_000) {
    return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  return val.toLocaleString('tr-TR');
}

/**
 * Normalizes a nation's 2–3 letter flagCode to ASCII uppercase so Turkish locale
 * differences ('i' -> 'İ' vs 'I', 'ş' -> 'Ş', 'ğ' -> 'Ğ') never cause missed flag matches.
 */
export function normalizeFlagCode(flagCode: string | undefined | null): string {
  if (!flagCode) return '';
  return flagCode
    .trim()
    .replace(/i/g, 'I')
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'I')
    .replace(/[şŞ]/g, 'S')
    .replace(/[ğĞ]/g, 'G')
    .replace(/[üÜ]/g, 'U')
    .replace(/[öÖ]/g, 'O')
    .replace(/[çÇ]/g, 'C')
    .toUpperCase();
}
