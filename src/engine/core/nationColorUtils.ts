import { Nation, Territory } from '../../types/game';

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#64748B').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(num)) return [100, 116, 139];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbColorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

const DECONFLICT_PALETTE = [
  '#2E6B9E', '#3A7D56', '#C68B3C', '#B84A4A', '#5C6F8C', '#2E868C',
  '#C96B3B', '#4A7C59', '#9E5A6B', '#6A5B8C', '#B89B3B', '#3E7A74',
  '#8C5A4A', '#4B7B9E', '#768C4A', '#A86442', '#526B8A', '#8A6B8C',
  '#3D856E', '#C47D44', '#5A84A8', '#9C4D5C', '#6B8258', '#7D6A52',
];

/**
 * Iconic major powers whose historical/modern map colors must NEVER be overwritten
 * when a smaller neighbor has a similar color (the minor neighbor recolors instead).
 */
const PRIORITY_ICONIC_NATION_IDS: readonly string[] = [
  '792', // Turkey / Ottoman Empire
  '643', // USSR / Russia / Muscovy
  '276', // Germany / HRE
  '826', // UK / England
  '250', // France
  '380', // Italy / Venice
  '392', // Japan
  '840', // USA
  '156', // China / Ming
  '356', // India / Raj / Delhi
  '724', // Spain / Castile
  '616', // Poland
  '040', // Austria
  '818', // Egypt / Mamluks
  '364', // Iran / Timurid
  '528', // Netherlands
  '682', // Saudi Arabia
  '076', // Brazil / Inca
  '300', // Greece / Byzantium
  '752', // Sweden
  '620', // Portugal
  '586', // Pakistan
  '360', // Indonesia / Majapahit
  '804', // Ukraine
  '484', // Mexico / Aztec
  '032', // Argentina
  '124', // Canada
  '036', // Australia
  '410', // South Korea / Joseon
  '348', // Hungary
  '440', // Lithuania
];

const PRIORITY_RANK_MAP = new Map<string, number>(
  PRIORITY_ICONIC_NATION_IDS.map((id, idx) => [id, idx])
);

function getColorPriorityRank(nationId: string): number {
  const rank = PRIORITY_RANK_MAP.get(nationId);
  return rank !== undefined ? rank : 1000;
}

/**
 * Ensures neighboring countries maintain clear perceptual contrast (RGB distance >= 58)
 * while strictly preserving iconic major-power map colors (minor neighbors recolor instead).
 */
export function deconflictNeighborColors(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  minDistance = 58
): void {
  const neighborOwnersMap = new Map<string, Set<string>>();
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    let set = neighborOwnersMap.get(t.ownerId);
    if (!set) {
      set = new Set<string>();
      neighborOwnersMap.set(t.ownerId, set);
    }
    for (const nbId of t.neighbors) {
      const nb = territories[nbId];
      if (nb && nb.ownerId && nb.ownerId !== t.ownerId) {
        set.add(nb.ownerId);
      }
    }
  }

  const sortedNationIds = Object.keys(nations).sort((a, b) => {
    const rankDiff = getColorPriorityRank(a) - getColorPriorityRank(b);
    if (rankDiff !== 0) return rankDiff;
    return a.localeCompare(b);
  });

  const orderIndex = new Map<string, number>();
  sortedNationIds.forEach((id, idx) => orderIndex.set(id, idx));

  for (const nid of sortedNationIds) {
    const nation = nations[nid];
    if (!nation) continue;
    const nbOwners = neighborOwnersMap.get(nid);
    if (!nbOwners || nbOwners.size === 0) continue;

    const myOrder = orderIndex.get(nid) ?? 9999;
    const neighborColors: string[] = [];
    let hasClash = false;
    for (const nbOwnerId of nbOwners) {
      const nbColor = nations[nbOwnerId]?.color;
      if (!nbColor) continue;
      neighborColors.push(nbColor);
      const nbOrder = orderIndex.get(nbOwnerId) ?? 9999;
      if (
        rgbColorDistance(nation.color, nbColor) < minDistance &&
        nbOrder < myOrder
      ) {
        hasClash = true;
      }
    }

    if (hasClash) {
      let bestColor: string | null = null;
      let bestMinDist = -1;
      for (const candidate of DECONFLICT_PALETTE) {
        let minD = Infinity;
        for (const nc of neighborColors) {
          const d = rgbColorDistance(candidate, nc);
          if (d < minD) minD = d;
        }
        if (minD >= minDistance && minD > bestMinDist) {
          bestMinDist = minD;
          bestColor = candidate;
        }
      }
      if (!bestColor) {
        for (const candidate of DECONFLICT_PALETTE) {
          let minD = Infinity;
          for (const nc of neighborColors) {
            const d = rgbColorDistance(candidate, nc);
            if (d < minD) minD = d;
          }
          if (minD > bestMinDist) {
            bestMinDist = minD;
            bestColor = candidate;
          }
        }
      }
      if (bestColor) {
        nation.color = bestColor;
      }
    }
  }
}
