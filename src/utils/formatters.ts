/**
 * Shared pure formatting & normalization helpers used across HUD, drawers, modals, and map rendering.
 */

export function cleanNationName(name: string | undefined | null): string {
  if (!name) return '';
  return name.replace(/\s*\((1440|1934|2026)\)\s*$/g, '').trim();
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
