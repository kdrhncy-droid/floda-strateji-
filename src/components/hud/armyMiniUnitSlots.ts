import { getArmyGenerationInfo } from '../../data/world2026Data';
import { LAND_UNIT_CATALOG, getLandUnitStats } from '../../data/landUnitCatalog';
import type { GameModeId, UnitComposition, UnitType } from '../../types/game';
import { ORDERED_UNIT_TYPES } from './selectedArmyViewModel';

/** Pure era check kept free of asset imports so unit tests run directly under node:test / tsx. */
function isMechanizedArmorEraPure(gameMode: GameModeId, tier: number): boolean {
  const safeTier = Math.max(0, Math.min(7, Math.floor(tier || 0)));
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return safeTier >= 6;
  }
  if (
    gameMode === 'VICTORIA_1836' ||
    gameMode === 'SICK_MAN_1876' ||
    gameMode === 'GREAT_WAR_1914'
  ) {
    return safeTier >= 5;
  }
  return true;
}

export const MINI_UNIT_CARD_SLOTS = 6;

export interface ArmyMiniUnitCardItem {
  key: string;
  unitType: UnitType;
  shortLabel: string;
  fullName: string;
  count: number;
  sharePct: number;
  isOverflowSummary?: boolean;
}

const SHORT_UNIT_LABELS_TR: Record<UnitType, string> = {
  infantry: 'Piyade',
  pikeGuard: 'Mızraklı',
  skirmisher: 'Okçu',
  lightCavalry: 'H. Süvari',
  heavyCavalry: 'A. Süvari',
  armor: 'Tank',
  siegeEngine: 'Topçu',
  airDrone: 'SİHA',
  fieldMedic: 'Sıhhiye',
  commando: 'Komando',
  airDefenseUnit: 'Hava Sav.',
};

const MODERN_SHORT_UNIT_LABELS_TR: Partial<Record<UnitType, string>> = {
  pikeGuard: 'Tanksavar',
  skirmisher: 'Keskin N.',
  lightCavalry: 'H. Zırhlı',
  heavyCavalry: 'A. Zırhlı',
  siegeEngine: 'ÇNRA/Top',
};

function cleanCompactUnitLabel(raw: string, fallback: string): string {
  const first = raw.split('/')[0]?.trim();
  return first || fallback;
}

function resolveShortLabel(
  unitType: UnitType,
  gameMode: GameModeId,
  tier: number,
  mechanized: boolean
): string {
  const armyGen = getArmyGenerationInfo(gameMode, tier);
  if (unitType === 'infantry') {
    return cleanCompactUnitLabel(armyGen.infantryShort || '', SHORT_UNIT_LABELS_TR.infantry);
  }
  if (unitType === 'armor') {
    return cleanCompactUnitLabel(
      armyGen.armorShort || '',
      mechanized ? 'Tank' : 'Süvari'
    );
  }
  if (unitType === 'airDrone') {
    return cleanCompactUnitLabel(
      armyGen.airArtilleryShort || '',
      mechanized ? 'SİHA' : 'Topçu'
    );
  }
  if (mechanized && MODERN_SHORT_UNIT_LABELS_TR[unitType]) {
    return MODERN_SHORT_UNIT_LABELS_TR[unitType] as string;
  }
  return SHORT_UNIT_LABELS_TR[unitType];
}

function getDefaultSixRoster(
  gameMode: GameModeId,
  tier: number
): UnitType[] {
  const mechanized = isMechanizedArmorEraPure(gameMode, tier);
  if (mechanized) {
    return [
      'infantry',
      'pikeGuard',
      'lightCavalry',
      'armor',
      gameMode === 'STANDARD_2026' || tier >= 7 ? 'airDrone' : 'siegeEngine',
      'airDefenseUnit',
    ];
  }
  return [
    'infantry',
    'pikeGuard',
    'skirmisher',
    'lightCavalry',
    'heavyCavalry',
    'siegeEngine',
  ];
}

/**
 * Produces strictly 6 ordered battlefield unit cards for the compact map army strip:
 * - Preserves every active non-zero unit class in the army.
 * - Fills empty slots with the era-appropriate 6-class roster (muted `0` count)
 *   so the player reads full army composition at a glance in under 2 seconds.
 * - Aggregates excess types beyond 6 cleanly into the 6th slot ("Diğer").
 */
export function buildSixSlotArmyUnitCards(params: {
  units?: UnitComposition;
  totalTroops: number;
  gameMode: GameModeId;
  tier: number;
}): ArmyMiniUnitCardItem[] {
  const { units, totalTroops, gameMode, tier } = params;
  const mechanized = isMechanizedArmorEraPure(gameMode, tier);
  const safeTotal = Math.max(0, Math.round(totalTroops || 0));

  const counts = new Map<UnitType, number>();
  let explicitSum = 0;

  if (units) {
    for (const ut of ORDERED_UNIT_TYPES) {
      const val = Math.max(0, Math.round(units[ut] || 0));
      if (val > 0) {
        counts.set(ut, val);
        explicitSum += val;
      }
    }
  }

  // Fallback for legacy stacks without granular `units` map
  if (explicitSum <= 0 && safeTotal > 0) {
    counts.set('infantry', safeTotal);
    explicitSum = safeTotal;
  }

  const denominator = Math.max(1, explicitSum > 0 ? explicitSum : safeTotal);
  const baseRoster = getDefaultSixRoster(gameMode, tier);

  const activeTypes = ORDERED_UNIT_TYPES.filter((ut) => (counts.get(ut) || 0) > 0);
  const selectedTypes: UnitType[] = [];

  // Keep roster order when possible, injecting any extra non-zero specialized units
  if (activeTypes.length <= MINI_UNIT_CARD_SLOTS) {
    for (const ut of baseRoster) {
      if ((counts.get(ut) || 0) > 0) {
        selectedTypes.push(ut);
      }
    }
    for (const ut of activeTypes) {
      if (!selectedTypes.includes(ut)) {
        selectedTypes.push(ut);
      }
    }
    for (const ut of baseRoster) {
      if (selectedTypes.length >= MINI_UNIT_CARD_SLOTS) break;
      if (!selectedTypes.includes(ut)) {
        selectedTypes.push(ut);
      }
    }
    // Keep visual order aligned with the canonical unit hierarchy
    selectedTypes.sort(
      (a, b) => ORDERED_UNIT_TYPES.indexOf(a) - ORDERED_UNIT_TYPES.indexOf(b)
    );
  }

  const toCard = (ut: UnitType, count: number): ArmyMiniUnitCardItem => {
    const def = LAND_UNIT_CATALOG.find((u) => u.id === ut);
    const stats = getLandUnitStats(ut, tier, gameMode);
    const fullName = stats.name || def?.era2026.name || SHORT_UNIT_LABELS_TR[ut];
    return {
      key: ut,
      unitType: ut,
      shortLabel: resolveShortLabel(ut, gameMode, tier, mechanized),
      fullName,
      count,
      sharePct: count > 0 ? Math.round((count / denominator) * 100) : 0,
    };
  };

  if (activeTypes.length <= MINI_UNIT_CARD_SLOTS) {
    return selectedTypes
      .slice(0, MINI_UNIT_CARD_SLOTS)
      .map((ut) => toCard(ut, counts.get(ut) || 0));
  }

  // Overflow path: keep top 5 strongest active classes + aggregate rest into slot 6
  const ranked = [...activeTypes].sort(
    (a, b) => (counts.get(b) || 0) - (counts.get(a) || 0)
  );
  const topFive = ranked.slice(0, MINI_UNIT_CARD_SLOTS - 1);
  const overflow = ranked.slice(MINI_UNIT_CARD_SLOTS - 1);
  const overflowCount = overflow.reduce((acc, ut) => acc + (counts.get(ut) || 0), 0);
  const primaryOverflow = overflow[0];

  const cards = topFive.map((ut) => toCard(ut, counts.get(ut) || 0));
  cards.push({
    key: 'overflow',
    unitType: primaryOverflow,
    shortLabel: 'Diğer',
    fullName: overflow
      .map((ut) => resolveShortLabel(ut, gameMode, tier, mechanized))
      .join(', '),
    count: overflowCount,
    sharePct: Math.round((overflowCount / denominator) * 100),
    isOverflowSummary: true,
  });

  return cards;
}
