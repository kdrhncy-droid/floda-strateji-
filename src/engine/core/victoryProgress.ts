import type { Territory } from '../../types/game';

export type ContinentId =
  | 'EUROPE'
  | 'ASIA'
  | 'AFRICA'
  | 'NORTH_AMERICA'
  | 'SOUTH_AMERICA'
  | 'OCEANIA';

export type VictoryTierId =
  | 'NONE'
  | 'REGIONAL_POWER'
  | 'CONTINENTAL_HEGEMON'
  | 'GLOBAL_SUPERPOWER'
  | 'WORLD_DOMINANCE';

export interface ContinentDominanceStat {
  continentId: ContinentId;
  label: string;
  ownedCount: number;
  totalCount: number;
  sharePct: number;
}

export interface VictoryMilestoneItem {
  id: Exclude<VictoryTierId, 'NONE'>;
  title: string;
  shortTitle: string;
  scoreRequired: number;
  requirementLabel: string;
  achieved: boolean;
  progressPct: number;
  isCampaignVictoryTrigger: boolean;
}

export interface VictoryProgressSummary {
  victoryScore: number;
  ownedCount: number;
  totalCount: number;
  worldSharePct: number;
  gdpSharePct: number;
  homeContinent: ContinentDominanceStat | null;
  bestContinent: ContinentDominanceStat | null;
  continents: ContinentDominanceStat[];
  currentTier: VictoryTierId;
  currentTierTitle: string;
  nextMilestone: VictoryMilestoneItem | null;
  milestones: VictoryMilestoneItem[];
  /** True when the player has achieved a campaign victory (Tier 3 on full maps or Tier 4 anywhere). */
  isCampaignVictoryReached: boolean;
}

const CONTINENT_LABELS: Record<ContinentId, string> = {
  EUROPE: 'Avrupa',
  ASIA: 'Asya',
  AFRICA: 'Afrika',
  NORTH_AMERICA: 'Kuzey Amerika',
  SOUTH_AMERICA: 'Güney Amerika',
  OCEANIA: 'Okyanusya',
};

const TIER_TITLES: Record<VictoryTierId, string> = {
  NONE: 'Yükselen Devlet',
  REGIONAL_POWER: 'Bölgesel Güç',
  CONTINENTAL_HEGEMON: 'Kıta Hükümdarı',
  GLOBAL_SUPERPOWER: 'Küresel Süper Güç',
  WORLD_DOMINANCE: 'Büyük Cihan Hakimi',
};

/** Minimum provinces in a continent to count for continental hegemony milestones on full maps. */
const MIN_CONTINENT_PROVINCES_FOR_HEGEMONY = 25;

/** Minimum total map provinces for staged Tier-3 victory shortcuts (protects tiny test maps). */
export const STAGED_VICTORY_MIN_MAP_PROVINCES = 50;

/** Classic world conquest victory threshold (45% of all map provinces). */
export const GRAND_VICTORY_WORLD_SHARE_RATIO = 0.45;

/**
 * Classifies a territory's `[lon, lat]` centroid into one of 6 grand theaters / continents.
 * Returns `null` for synthetic test territories without valid coordinates.
 */
export function classifyTerritoryContinent(
  centroid?: [number, number]
): ContinentId | null {
  if (
    !Array.isArray(centroid) ||
    centroid.length < 2 ||
    !Number.isFinite(centroid[0]) ||
    !Number.isFinite(centroid[1])
  ) {
    return null;
  }
  const [lon, lat] = centroid;

  if (lon < -25) {
    return lat >= 12 ? 'NORTH_AMERICA' : 'SOUTH_AMERICA';
  }
  if ((lon >= 110 && lat < -8) || (lon >= 155 && lat < 15)) {
    return 'OCEANIA';
  }
  // Europe: Iceland/Iberia to Urals; exclude Anatolia (lon >= 26.5 && lat < 42.2)
  if (lon >= -25 && lon < 42 && lat >= 35 && !(lon >= 26.5 && lat < 42.2)) {
    return 'EUROPE';
  }
  // Africa: exclude Arabian Peninsula / Levant (lon >= 34 && lat >= 12)
  if (lon >= -25 && lon <= 52 && lat >= -40 && lat < 35 && !(lon >= 34 && lat >= 12)) {
    return 'AFRICA';
  }
  return 'ASIA';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Evaluates staged campaign victory progress (0–100 Victory Score + 4 progressive tiers):
 *  1. Bölgesel Güç (25 puan veya ana kıtanın ≥%25'i + ≥%6 dünya)
 *  2. Kıta Hükümdarı (50 puan veya bir kıtanın ≥%55'i + ≥%12 dünya)
 *  3. Küresel Süper Güç (75 puan veya ≥%25 dünya & ≥%30 GSYİH — kademeli sefer zaferi!)
 *  4. Büyük Cihan Zaferi (≥%45 dünya — mutlak sefer zaferi!)
 */
export function evaluateVictoryProgress(
  territories: Record<string, Territory>,
  playerNationId: string
): VictoryProgressSummary {
  let totalCount = 0;
  let ownedCount = 0;
  let totalGdp = 0;
  let ownedGdp = 0;
  let capitalContinent: ContinentId | null = null;

  const continentTotals: Record<ContinentId, number> = {
    EUROPE: 0,
    ASIA: 0,
    AFRICA: 0,
    NORTH_AMERICA: 0,
    SOUTH_AMERICA: 0,
    OCEANIA: 0,
  };
  const continentOwned: Record<ContinentId, number> = {
    EUROPE: 0,
    ASIA: 0,
    AFRICA: 0,
    NORTH_AMERICA: 0,
    SOUTH_AMERICA: 0,
    OCEANIA: 0,
  };

  for (const id in territories) {
    const t = territories[id];
    if (!t) continue;
    totalCount++;
    const gdp = Math.max(0, Number(t.baseGdp) || 0) + Math.max(0, Number(t.economyInvested) || 0);
    totalGdp += gdp;
    const continent = classifyTerritoryContinent(t.centroid);
    if (continent) continentTotals[continent]++;

    if (t.ownerId === playerNationId) {
      ownedCount++;
      ownedGdp += gdp;
      if (continent) {
        continentOwned[continent]++;
        if (t.isCapital) capitalContinent = continent;
      }
    }
  }

  const worldShareRatio = totalCount > 0 ? ownedCount / totalCount : 0;
  const worldSharePct = round1(worldShareRatio * 100);
  const gdpSharePct = totalGdp > 0 ? round1((ownedGdp / totalGdp) * 100) : 0;

  const continents: ContinentDominanceStat[] = (
    Object.keys(continentTotals) as ContinentId[]
  )
    .filter((cid) => continentTotals[cid] > 0)
    .map((cid) => ({
      continentId: cid,
      label: CONTINENT_LABELS[cid],
      ownedCount: continentOwned[cid],
      totalCount: continentTotals[cid],
      sharePct: round1((continentOwned[cid] / continentTotals[cid]) * 100),
    }))
    .sort((a, b) => b.sharePct - a.sharePct || b.ownedCount - a.ownedCount);

  const eligibleContinents = continents.filter(
    (c) =>
      totalCount < STAGED_VICTORY_MIN_MAP_PROVINCES ||
      c.totalCount >= MIN_CONTINENT_PROVINCES_FOR_HEGEMONY
  );
  const bestContinent = eligibleContinents[0] ?? continents[0] ?? null;
  const capitalStat =
    capitalContinent !== null
      ? continents.find((c) => c.continentId === capitalContinent)
      : undefined;
  const homeContinent =
    capitalStat ??
    continents
      .slice()
      .sort((a, b) => b.ownedCount - a.ownedCount)[0] ??
    null;

  const worldPts = Math.min(40, (worldSharePct / 45) * 40);
  const continentPts = bestContinent
    ? Math.min(30, (bestContinent.sharePct / 60) * 30)
    : 0;
  const gdpPts = Math.min(20, (gdpSharePct / 30) * 20);
  const strongContinents = eligibleContinents.filter((c) => c.sharePct >= 25).length;
  const scalePts = Math.min(
    10,
    strongContinents * 5 + (worldSharePct >= 15 ? 5 : 0)
  );

  const grandWorldDominance =
    totalCount > 0 &&
    ownedCount >= Math.ceil(totalCount * GRAND_VICTORY_WORLD_SHARE_RATIO);

  const rawScore = Math.round(worldPts + continentPts + gdpPts + scalePts);
  const victoryScore = grandWorldDominance
    ? 100
    : Math.max(0, Math.min(99, rawScore));

  const isFullMap = totalCount >= STAGED_VICTORY_MIN_MAP_PROVINCES;
  const bestShare = bestContinent?.sharePct ?? 0;

  const regionalAchieved =
    grandWorldDominance ||
    (isFullMap &&
      (victoryScore >= 25 || (bestShare >= 25 && worldSharePct >= 6)));
  const continentalAchieved =
    grandWorldDominance ||
    (isFullMap &&
      (victoryScore >= 50 || (bestShare >= 55 && worldSharePct >= 12)));
  const superpowerAchieved =
    grandWorldDominance ||
    (isFullMap &&
      (victoryScore >= 75 || (worldSharePct >= 25 && gdpSharePct >= 30)));

  const milestones: VictoryMilestoneItem[] = [
    {
      id: 'REGIONAL_POWER',
      title: 'Bölgesel Güç',
      shortTitle: 'Bölgesel',
      scoreRequired: 25,
      requirementLabel: '25 Zafer Puanı veya ana kıtada %25+ hakimiyet',
      achieved: regionalAchieved,
      progressPct: regionalAchieved
        ? 100
        : Math.min(99, Math.round((victoryScore / 25) * 100)),
      isCampaignVictoryTrigger: false,
    },
    {
      id: 'CONTINENTAL_HEGEMON',
      title: 'Kıta Hükümdarı',
      shortTitle: 'Kıtasal',
      scoreRequired: 50,
      requirementLabel: '50 Zafer Puanı veya bir kıtada %55+ hakimiyet',
      achieved: continentalAchieved,
      progressPct: continentalAchieved
        ? 100
        : Math.min(99, Math.round((victoryScore / 50) * 100)),
      isCampaignVictoryTrigger: false,
    },
    {
      id: 'GLOBAL_SUPERPOWER',
      title: 'Küresel Süper Güç',
      shortTitle: 'Küresel Zafer',
      scoreRequired: 75,
      requirementLabel: '75 Zafer Puanı veya %25+ dünya & %30+ GSYİH',
      achieved: superpowerAchieved,
      progressPct: superpowerAchieved
        ? 100
        : Math.min(99, Math.round((victoryScore / 75) * 100)),
      isCampaignVictoryTrigger: true,
    },
    {
      id: 'WORLD_DOMINANCE',
      title: 'Büyük Cihan Zaferi',
      shortTitle: 'Cihan Zaferi',
      scoreRequired: 100,
      requirementLabel: 'Dünya eyaletlerinin %45+ kadarını birleştir',
      achieved: grandWorldDominance,
      progressPct: grandWorldDominance
        ? 100
        : Math.min(99, Math.round((worldSharePct / 45) * 100)),
      isCampaignVictoryTrigger: true,
    },
  ];

  const currentTier: VictoryTierId = grandWorldDominance
    ? 'WORLD_DOMINANCE'
    : superpowerAchieved
    ? 'GLOBAL_SUPERPOWER'
    : continentalAchieved
    ? 'CONTINENTAL_HEGEMON'
    : regionalAchieved
    ? 'REGIONAL_POWER'
    : 'NONE';

  const nextMilestone = milestones.find((m) => !m.achieved) ?? null;

  return {
    victoryScore,
    ownedCount,
    totalCount,
    worldSharePct,
    gdpSharePct,
    homeContinent,
    bestContinent,
    continents,
    currentTier,
    currentTierTitle: TIER_TITLES[currentTier],
    nextMilestone,
    milestones,
    isCampaignVictoryReached: grandWorldDominance || superpowerAchieved,
  };
}
