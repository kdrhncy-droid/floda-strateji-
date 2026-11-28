import { ActiveWar, Nation, Territory } from "../../types/game";
import { calculateProvinceDevelopment } from "../simulationEngine";

export type PeaceConferenceMode =
  | 'PEACE_DEMANDS'
  | 'WHITE_PEACE'
  | 'SURRENDER'
  | 'SEPARATE_PEACE';

export interface PeaceConferenceRequest {
  warId: string;
  mode: PeaceConferenceMode;
  demandedTerritoryIds?: string[];
  fullAnnexation?: boolean;
  demandVassal?: boolean;
  vassalizeEnemy?: boolean;
  demandTribute?: boolean;
  demandReparations?: boolean;
}

export function calculateProvincePeaceScoreCost(
  territory: Territory,
  ownerNation: Nation | undefined,
  isOccupiedByUs: boolean
): number {
  const dev = calculateProvinceDevelopment(territory, ownerNation);
  const baseDevCost = Math.round(
    Math.max(8, Math.min(34, 8 + dev.developmentScore * 0.24))
  );
  const capitalBonus = territory.isCapital ? 8 : 0;
  const rawCost = baseDevCost + capitalBonus;
  // Occupied provinces cost 35% fewer peace points than unoccupied enemy territory
  const discounted = isOccupiedByUs ? Math.round(rawCost * 0.65) : rawCost;
  return Math.max(6, Math.min(42, discounted));
}

export interface WarPeaceBudgetInfo {
  signedWarScore: number;
  /** Symmetric, non-double-counted war balance percentage (-100 to +100) for HUD & War Overview UI */
  warBalanceScore: number;
  occupiedEnemyProvinces: Territory[];
  claimableEnemyProvinces: Territory[];
  occupiedPlayerProvinces: Territory[];
  availableBudget: number;
  enemyNationId: string;
  isPlayerAttackerSide: boolean;
  isPlayerWarLeader: boolean;
  allyWarLeaderId?: string;
}

export function calculateWarPeaceBudget(
  war: ActiveWar,
  playerNationId: string,
  territories: Record<string, Territory>,
  explicitEnemyId?: string
): WarPeaceBudgetInfo {
  const isPlayerAttackerSide =
    war.attackerId === playerNationId || war.attackers.includes(playerNationId);
  const isPlayerWarLeader =
    war.attackerId === playerNationId || war.defenderId === playerNationId;
  const allyWarLeaderId = isPlayerWarLeader
    ? undefined
    : isPlayerAttackerSide
    ? war.attackerId
    : war.defenderId;
  const enemyNationId =
    explicitEnemyId || (isPlayerAttackerSide ? war.defenderId : war.attackerId);
  const playerSideIds = Array.from(
    new Set([
      playerNationId,
      ...(isPlayerAttackerSide ? war.attackers : war.defenders),
    ])
  );
  const enemySideIds = Array.from(
    new Set([
      enemyNationId,
      ...(isPlayerAttackerSide ? war.defenders : war.attackers),
    ])
  );

  const signedWarScore = isPlayerAttackerSide
    ? war.attackerWarScore
    : -war.attackerWarScore;

  // Claimable enemy provinces: STRICTLY homeland/owned provinces of the primary war opponent (`enemyNationId`).
  // NEVER include allied or player cities temporarily occupied by `enemyNationId` (`t.isOccupied === true`)!
  const allPrimaryEnemyProvinces = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (!t.isOccupied && t.ownerId === enemyNationId) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (
      playerSideIds.includes(t.ownerId) &&
      t.isOccupied &&
      preOccOwner === enemyNationId
    ) {
      return true;
    }
    return false;
  });

  // When player is a junior war partner (an AI ally is war leader), player can only claim provinces
  // that `playerNationId` personally occupied — never the AI war leader's conquests!
  const claimableEnemyProvinces = isPlayerWarLeader
    ? allPrimaryEnemyProvinces
    : allPrimaryEnemyProvinces.filter(
        (t) => t.isOccupied && t.ownerId === playerNationId
      );

  const occupiedEnemyProvinces = allPrimaryEnemyProvinces.filter(
    (t) => playerSideIds.includes(t.ownerId) && Boolean(t.isOccupied)
  );

  // Player's own homeland provinces (owned or currently occupied by enemy coalition) for symmetric war balance
  const playerOriginalProvinces = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (t.ownerId === playerNationId && !t.isOccupied) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (
      enemySideIds.includes(t.ownerId) &&
      t.isOccupied &&
      preOccOwner === playerNationId
    ) {
      return true;
    }
    return false;
  });

  const occupiedPlayerProvinces = playerOriginalProvinces.filter(
    (t) => enemySideIds.includes(t.ownerId) && Boolean(t.isOccupied)
  );

  const occupationBonus = occupiedEnemyProvinces.length * 14;
  const totalEnemyOriginalCount = Math.max(1, allPrimaryEnemyProvinces.length);
  const allEnemyOccupied =
    allPrimaryEnemyProvinces.length > 0 &&
    occupiedEnemyProvinces.length >= allPrimaryEnemyProvinces.length;
  const allPlayerOccupied =
    playerOriginalProvinces.length > 0 &&
    occupiedPlayerProvinces.length >= playerOriginalProvinces.length;
  const allOccupiedBonus = allEnemyOccupied ? 100 : 0;

  const availableBudget = Math.max(
    0,
    Math.min(
      100,
      Math.max(
        allOccupiedBonus,
        Math.round(Math.max(0, signedWarScore) + occupationBonus)
      )
    )
  );

  // Compute symmetric, non-double-counted war status percentage (-100..+100):
  // - 0% at war start when no battles or occupations have occurred
  // - Scales proportionally to share of primary enemy vs player provinces occupied + battle/siege score
  // - Reaches +100% / -100% ONLY when 100% of primary enemy or player provinces are occupied (or signedWarScore === ±100)
  let warBalanceScore = 0;
  if (allEnemyOccupied || signedWarScore >= 100) {
    warBalanceScore = 100;
  } else if (allPlayerOccupied || signedWarScore <= -100) {
    warBalanceScore = -100;
  } else {
    const enemyOccRatio =
      allPrimaryEnemyProvinces.length > 0
        ? occupiedEnemyProvinces.length / totalEnemyOriginalCount
        : 0;
    const playerOccRatio =
      playerOriginalProvinces.length > 0
        ? occupiedPlayerProvinces.length / Math.max(1, playerOriginalProvinces.length)
        : 0;
    const netOccScore = Math.round((enemyOccRatio - playerOccRatio) * 85);

    if (netOccScore === 0) {
      warBalanceScore = Math.max(-99, Math.min(99, Math.round(signedWarScore)));
    } else if (
      signedWarScore === 0 ||
      Math.sign(signedWarScore) === Math.sign(netOccScore)
    ) {
      const sign = Math.sign(netOccScore);
      const blendedMag = Math.max(
        Math.abs(netOccScore),
        Math.round(Math.abs(signedWarScore) * 0.65 + Math.abs(netOccScore) * 0.45)
      );
      warBalanceScore = sign * Math.min(99, blendedMag);
    } else {
      warBalanceScore = Math.max(
        -99,
        Math.min(99, Math.round(signedWarScore * 0.6 + netOccScore * 0.6))
      );
    }
  }

  return {
    signedWarScore,
    warBalanceScore,
    occupiedEnemyProvinces,
    claimableEnemyProvinces,
    occupiedPlayerProvinces,
    availableBudget,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  };
}

