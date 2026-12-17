import { GameModeId, Nation, Territory } from '../../../types/game';
import { calculateProvincePeaceScoreCost } from '../provincePeaceScoreCost';

/**
 * Koalisyon barışı hedef çözümleyicisi.
 *
 * `primaryEnemyProvinces`: Savaşın ilan edildiği ANA düşman. Savaş dengesi (warBalanceScore),
 * barış bütçesi, tam ilhak uygunluğu ve savaşın bitişi yalnızca bu devlete göre hesaplanır.
 *
 * `coalitionAllyProvinces`: Karşı koalisyondaki müttefiklerin illeri. `allowEnemyAllianceLand`
 * açıkken, bizim tarafımızın fiilen işgal ettiği iller bütçeyle ödenen EKSTRA GANİMET olarak
 * talep edilebilir; işgal edilmemiş müttefik vatanı asla talep edilemez ve ana düşmanın
 * skorunu sulandırmaz.
 */
export interface CoalitionPeaceTargets {
  /** All pre-occupation provinces of the primary war opponent (occupied or not). */
  primaryEnemyProvinces: Territory[];
  /** Pre-occupation provinces of opposing-coalition partners (empty if coalition land disabled). */
  coalitionAllyProvinces: Territory[];
  /** Primary + coalition provinces combined. */
  allTargetProvinces: Territory[];
  /** Claimable provinces belonging to the primary war opponent only. */
  primaryClaimableProvinces: Territory[];
  /** Occupied coalition-alliance provinces claimable as extra spoils of war. */
  allyClaimableProvinces: Territory[];
  /** Everything the player may demand at the peace table. */
  claimableEnemyProvinces: Territory[];
}

export function resolveCoalitionPeaceTargets(params: {
  territories: Record<string, Territory>;
  enemyNationId: string;
  enemySideIds: string[];
  playerSideIds: string[];
  playerNationId: string;
  isPlayerWarLeader: boolean;
  allowEnemyAllianceLand?: boolean;
}): CoalitionPeaceTargets {
  const {
    territories,
    enemyNationId,
    enemySideIds,
    playerSideIds,
    playerNationId,
    isPlayerWarLeader,
    allowEnemyAllianceLand,
  } = params;

  const matchesCoalitionProvince = (t: Territory, ids: Set<string>) => {
    if (!t) return false;
    if (!t.isOccupied && ids.has(t.ownerId)) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    // Third-party occupations still belong to the enemy until settled, even
    // though this coalition cannot claim or count them as its own conquests.
    if (t.isOccupied && ids.has(preOccOwner)) return true;
    return false;
  };

  const primaryEnemyIdSet = new Set([enemyNationId]);
  const coalitionAllyIds = new Set(
    enemySideIds.filter((id) => id !== enemyNationId)
  );

  const primaryEnemyProvinces = Object.values(territories).filter((t) =>
    matchesCoalitionProvince(t, primaryEnemyIdSet)
  );
  const coalitionAllyProvinces = allowEnemyAllianceLand
    ? Object.values(territories).filter((t) =>
        matchesCoalitionProvince(t, coalitionAllyIds)
      )
    : [];
  const allTargetProvinces = [...primaryEnemyProvinces, ...coalitionAllyProvinces];

  // When player is a junior war partner (an AI ally is war leader), player can only claim
  // provinces that `playerNationId` personally occupied — never the AI war leader's conquests!
  const isEligibleClaim = (t: Territory) =>
    isPlayerWarLeader
      ? !t.isOccupied || playerSideIds.includes(t.ownerId)
      : t.isOccupied && t.ownerId === playerNationId;

  const primaryClaimableProvinces = primaryEnemyProvinces.filter(isEligibleClaim);
  // Coalition partner land is ONLY spoils of war: it must be occupied by our side.
  // Untouched ally homeland cannot be demanded and does not block war resolution.
  const allyClaimableProvinces = coalitionAllyProvinces.filter(
    (t) => Boolean(t.isOccupied) && playerSideIds.includes(t.ownerId) && isEligibleClaim(t)
  );

  return {
    primaryEnemyProvinces,
    coalitionAllyProvinces,
    allTargetProvinces,
    primaryClaimableProvinces,
    allyClaimableProvinces,
    claimableEnemyProvinces: [
      ...primaryClaimableProvinces,
      ...allyClaimableProvinces,
    ],
  };
}

export interface CoalitionDemandSplit {
  demandedPrimaryIds: string[];
  demandedAllyIds: string[];
  /** Every claimable province of the PRIMARY enemy is demanded. */
  isFullAnnex: boolean;
  /** True whole-nation annexation of the primary enemy. */
  annexesWholeEnemyNation: boolean;
}

export function splitCoalitionDemands(params: {
  demandedIds: string[];
  primaryClaimableProvinces: Territory[];
  allyClaimableProvinces: Territory[];
  sovereignEnemyProvinceCount: number;
}): CoalitionDemandSplit {
  const {
    demandedIds,
    primaryClaimableProvinces,
    allyClaimableProvinces,
    sovereignEnemyProvinceCount,
  } = params;
  const primaryIds = new Set(primaryClaimableProvinces.map((t) => t.id));
  const allyIds = new Set(allyClaimableProvinces.map((t) => t.id));
  const demandedPrimaryIds = demandedIds.filter((id) => primaryIds.has(id));
  const demandedAllyIds = demandedIds.filter((id) => allyIds.has(id));
  const isFullAnnex =
    primaryClaimableProvinces.length > 0 &&
    demandedPrimaryIds.length === primaryClaimableProvinces.length;

  return {
    demandedPrimaryIds,
    demandedAllyIds,
    isFullAnnex,
    annexesWholeEnemyNation:
      isFullAnnex && demandedPrimaryIds.length >= sovereignEnemyProvinceCount,
  };
}

export interface CoalitionDemandCost {
  total: number;
  allyTotal: number;
}

/**
 * Computes peace-point cost of demanded provinces. Coalition-alliance spoils are priced
 * against their own owner so the defender context stays accurate when one peace conference
 * takes land from multiple coalition partners.
 */
export function computeCoalitionDemandCost(params: {
  demandedIds: string[];
  claimableMap: Map<string, Territory>;
  primaryClaimableProvinces: Territory[];
  allyClaimableProvinces: Territory[];
  nations: Record<string, Nation>;
  enemy: Nation;
  playerNationId: string;
  playerSideIds: string[];
  victorProvinceCount: number;
  gameMode?: GameModeId;
}): CoalitionDemandCost {
  const {
    demandedIds,
    claimableMap,
    primaryClaimableProvinces,
    allyClaimableProvinces,
    nations,
    enemy,
    playerNationId,
    playerSideIds,
    victorProvinceCount,
    gameMode,
  } = params;
  const allyIds = new Set(allyClaimableProvinces.map((t) => t.id));
  let total = 0;
  let allyTotal = 0;

  for (const id of demandedIds) {
    const terr = claimableMap.get(id);
    if (!terr) continue;
    const isOccupiedByUs =
      playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
    const isAllySpoil = allyIds.has(id);
    const provinceOwner = isAllySpoil
      ? nations[terr.occupiedFromId ?? terr.coreOwnerId ?? terr.ownerId] || enemy
      : enemy;
    const cost = calculateProvincePeaceScoreCost(terr, provinceOwner, isOccupiedByUs, {
      victorNation: nations[playerNationId],
      victorProvinceCount,
      defeatedProvinceCount: isAllySpoil
        ? allyClaimableProvinces.length
        : primaryClaimableProvinces.length,
      gameMode,
    });
    total += cost;
    if (isAllySpoil) allyTotal += cost;
  }

  return { total, allyTotal };
}

/**
 * Resolves the final demanded province list. `fullAnnexation` selects ALL claimable
 * provinces of the PRIMARY enemy; coalition-alliance spoils are added only when explicitly
 * requested via `demandedTerritoryIds` (never implicitly swept in).
 */
export function resolveCoalitionDemandedIds(params: {
  fullAnnexation?: boolean;
  demandedTerritoryIds?: string[];
  claimableMap: Map<string, Territory>;
  primaryClaimableProvinces: Territory[];
}): string[] {
  const explicitDemandedIds = (params.demandedTerritoryIds || []).filter((id) =>
    params.claimableMap.has(id)
  );
  if (!params.fullAnnexation) return explicitDemandedIds;
  return Array.from(
    new Set([
      ...params.primaryClaimableProvinces.map((t) => t.id),
      ...explicitDemandedIds,
    ])
  );
}

/**
 * Budget actually checked against `availableBudget`: the unconditional full-annexation
 * bypass covers ONLY the primary enemy's annexation; extras stacked on top (ally spoils,
 * vassal, tribute, reparations, army cap) are still budget-checked.
 */
export function resolveEffectiveDemandCost(params: {
  unconditionalFullAnnex: boolean;
  totalCost: number;
  allyTerritoryPointCost: number;
  extraCost: number;
}): number {
  return params.unconditionalFullAnnex
    ? params.allyTerritoryPointCost + params.extraCost
    : params.totalCost;
}

/** Human-readable clause label for a territory clause with optional coalition spoils. */
export function describeTerritoryClause(params: {
  fullAnnexationAchieved: boolean;
  demandedCount: number;
  demandedPrimaryCount: number;
  demandedAllyCount: number;
  allyGrantedCount: number;
  playerDemandedCount: number;
}): string {
  const { fullAnnexationAchieved, demandedCount, demandedPrimaryCount, demandedAllyCount } =
    params;
  const allySpoilNote =
    demandedAllyCount > 0 ? ` + ${demandedAllyCount} Müttefik Ganimeti` : '';
  if (fullAnnexationAchieved) {
    return `Komple İlhak (${demandedCount} Şehir${allySpoilNote})`;
  }
  if (params.allyGrantedCount > 0) {
    return `${params.playerDemandedCount} Şehir Sana · ${params.allyGrantedCount} Şehir Müttefike`;
  }
  if (demandedAllyCount > 0) {
    return `${demandedPrimaryCount} Şehir İlhakı · ${demandedAllyCount} Müttefik Ganimeti`;
  }
  return `${demandedCount} Şehir İlhakı`;
}

/**
 * Vassalization cost tier based on how many PRIMARY-enemy provinces remain after demands;
 * coalition partner land is extra spoils and does not affect vassalization.
 */
export function computeVassalPeaceCost(remainingPrimaryCount: number): number {
  if (remainingPrimaryCount <= 0) return 0;
  if (remainingPrimaryCount <= 3) return 35;
  if (remainingPrimaryCount <= 7) return 50;
  if (remainingPrimaryCount <= 11) return 78;
  return 115;
}
