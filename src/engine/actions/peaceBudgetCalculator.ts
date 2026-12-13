import { isMaritimeNeighborHop } from '../pathfindingEngine';
import { ActiveWar, GameModeId, Nation, Territory } from "../../types/game";
import { computeCivilizationLegacyModifiers } from "../civilizationLegacyEngine";
import { calculateProvinceDevelopment } from "../simulationEngine";

export type PeaceConferenceMode =
  | 'PEACE_DEMANDS'
  | 'WHITE_PEACE'
  | 'SURRENDER'
  | 'SEPARATE_PEACE';

/**
 * Minimum territory-based war balance percentage required before ANY nation
 * (player or AI) may demand territory in a peace treaty.
 */
export const PEACE_TERRITORY_DEMAND_MIN_SCORE = 90;

/**
 * Minimum war score percentage required before ANY nation (player or AI)
 * may propose or conclude a White Peace (Galipsiz Barış).
 */
export const PEACE_WHITE_PEACE_MIN_SCORE = 25;

/* =====================================================================================
 * HİBRİT BARIŞ & İLHAK SİSTEMİ (v1.7.0)
 * =====================================================================================
 * Sorun: 3.080 illik haritada 100 puanlık sabit barış bütçesi + 13..38 puan arası il maliyeti,
 * bir savaştan yalnızca 4-5 il alınabilmesına ve bir devletin ilhakı için ~10 savaş yapılmasına
 * yol açıyordu.
 *
 * Çözüm (hibrit):
 *  1) İl başına barış puanı maliyeti ~3x ucuzlatıldı (standart iller 3..10 puan, büyük şehirler /
 *     başkentler 11..16 puan). Büyük devlet cezası tersine çevrildi: çok illik imparatorlukların
 *     kırsal illeri artık DAHA UCUZ (0.85x / 0.75x / 0.65x). Öz Vatan (Core) indirimi 0.42x.
 *  2) Barış bütçesi kapasitesi çağa ve teknolojiye göre ölçeklenir (`computeMaxPeaceBudgetCapacity`):
 *     1440/1512: 100..150, 1876: 130..180, 1934/2026/Sandbox: 160..220 (+ adm/eco teknolojileri).
 *  3) %100 işgal ("Kayıtsız Şartsız Teslimiyet") durumunda:
 *      - <= 32 illi küçük/orta devletler tek tıkla KOMPLE İLHAK edilebilir (`canFullAnnexUnconditionally`).
 *      - > 32 illi dev imparatorluklar için bütçe 250..280'e yükselir (savaş başına ~25-45 il) ancak
 *        tek savaşta tam ilhak yine mümkün değildir (parça parça ilhak; AE/unrest ile dengelenir).
 * ===================================================================================== */

/**
 * Kaç ile kadar olan devletler %100 işgalde tek savaşta / tek tıkla komple ilhak edilebilir?
 */
export const HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES = 32;

/** Çağ bazlı barış bütçesi kapasitesi (teknoloji bonusu öncesi taban ve tavan). */
const ERA_PEACE_BUDGET_BASE: Record<GameModeId, number> = {
  EMPIRES_1440: 100,
  EMPIRES_1512: 100,
  EMPIRES_1683: 115,
  SICK_MAN_1876: 130,
  WW2_1934: 160,
  STANDARD_2026: 160,
};
const ERA_PEACE_BUDGET_MAX: Record<GameModeId, number> = {
  EMPIRES_1440: 150,
  EMPIRES_1512: 150,
  EMPIRES_1683: 165,
  SICK_MAN_1876: 180,
  WW2_1934: 220,
  STANDARD_2026: 220,
};

export function isModernEraGameMode(gameMode: GameModeId | undefined): boolean {
  return gameMode === 'WW2_1934' || gameMode === 'STANDARD_2026';
}

export interface PeaceBudgetCapacityContext {
  gameMode?: GameModeId;
  victorNation?: Nation;
  /** Enemy homeland is 100% occupied by the victor's side (unconditional surrender). */
  allEnemyOccupied?: boolean;
  defeatedProvinceCount?: number;
}

/**
 * Era + technology scaled maximum peace budget capacity.
 * - Base per era (1440/1512: 100, 1683: 115, 1876: 130, 1934/2026: 160)
 * - Each unlocked Administrative tech +4, Economic tech +2 (clamped to the era ceiling)
 * - At 100% occupation against a HUGE (>32 province) empire the capacity floor rises to 250 (1440/1512)
 *   or 280 (modern eras) so ~25-45 provinces can be taken per war instead of 4-5.
 */
export function computeMaxPeaceBudgetCapacity(
  ctx: PeaceBudgetCapacityContext = {}
): number {
  const era: GameModeId = ctx.gameMode ?? 'EMPIRES_1440';
  const base = ERA_PEACE_BUDGET_BASE[era] ?? 100;
  const max = ERA_PEACE_BUDGET_MAX[era] ?? 150;

  const techs = ctx.victorNation?.unlockedTechs;
  let techBonus = 0;
  if (Array.isArray(techs)) {
    for (const techId of techs) {
      if (!techId) continue;
      if (techId.startsWith('adm_')) techBonus += 4;
      else if (techId.startsWith('eco_')) techBonus += 2;
    }
  }
  let capacity = Math.min(max, base + techBonus);

  const defeatedProvs = ctx.defeatedProvinceCount ?? 0;
  if (
    ctx.allEnemyOccupied &&
    defeatedProvs > HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES
  ) {
    const hugeEmpireFloor = isModernEraGameMode(era) ? 280 : 250;
    capacity = Math.max(capacity, Math.min(280, hugeEmpireFloor));
  }
  return capacity;
}

export const PEACE_ARMY_CAP_COST = 25;

export interface PeaceConferenceRequest {
  warId: string;
  mode: PeaceConferenceMode;
  demandedTerritoryIds?: string[];
  fullAnnexation?: boolean;
  demandVassal?: boolean;
  vassalizeEnemy?: boolean;
  demandTribute?: boolean;
  demandReparations?: boolean;
  demandArmyCap?: boolean;
  /**
   * Optional explicit per-province recipient override (territoryId -> recipientNationId on player's side).
   * When omitted and `grantAllyOccupationsToAllies` is false/undefined, conquered provinces go to the
   * winning player rather than silently defaulting to occupying allies.
   */
  recipientByTerritoryId?: Record<string, string>;
  /**
   * When true, provinces personally occupied by an ally default to that ally (unless overridden
   * in `recipientByTerritoryId`). Defaults to `false` so the player controls ally rewards.
   */
  grantAllyOccupationsToAllies?: boolean;
}

export interface PeaceScoreCostContext {
  victorNation?: Nation;
  victorProvinceCount?: number;
  defeatedProvinceCount?: number;
}

/**
 * AoH3 `GV_Peace`-inspired Province Peace Score Cost (Hibrit Barış scale, v1.7.0):
 * - Scales with local province development & urbanization (`dev.developmentScore`)
 * - Standard (rural) provinces cost ~3..10 points, capitals / major cities ~11..16 points.
 * - `sovereigntyScale` is INVERTED vs. the old 100-point cap: the larger the victor empire is
 *   relative to the defeated nation, the CHEAPER its rural provinces become (0.85x / 0.75x / 0.65x)
 *   so multi-province empires can be dismantled in 2-3 wars instead of ~10 nibbled wars.
 * - Occupied provinces -24%, unoccupied +12%.
 * - Strong Core (`Öz Vatan`) / reconquest discount (-58%) and `CONQUEST_CLAIMS` Civilization Legacy (-6%..-18%).
 */
export function calculateProvincePeaceScoreCost(
  territory: Territory,
  ownerNation: Nation | undefined,
  isOccupiedByUs: boolean,
  context?: PeaceScoreCostContext
): number {
  const dev = calculateProvinceDevelopment(territory, ownerNation);
  const baseDevCost = Math.max(6, Math.min(16, 6 + dev.developmentScore * 0.12));

  const defeatedProvs = Math.max(1, context?.defeatedProvinceCount ?? 5);
  const victorProvs = Math.max(1, context?.victorProvinceCount ?? 10);
  const sizeRatio = victorProvs / defeatedProvs;

  // Capitals / major cities: 11..16 pts after multipliers
  const capitalBonus = territory.isCapital
    ? defeatedProvs <= 3
      ? 5
      : defeatedProvs <= 7
      ? 7
      : 9
    : 0;

  // Inverted sovereignty scale: big multi-province empires have cheaper rural provinces.
  let sovereigntyScale = 1.0;
  if (defeatedProvs <= 3) {
    sovereigntyScale = 1.0;
  } else if (defeatedProvs <= 6) {
    sovereigntyScale = 0.9;
  } else {
    sovereigntyScale = sizeRatio >= 6 ? 0.65 : sizeRatio >= 3 ? 0.75 : 0.85;
  }

  const rawCost = (baseDevCost + capitalBonus) * sovereigntyScale;
  let adjusted = isOccupiedByUs ? rawCost * 0.76 : rawCost * 1.12;

  if (context?.victorNation && territory.coreOwnerId === context.victorNation.id) {
    adjusted *= 0.42;
  }

  if (context?.victorNation) {
    const legMods = computeCivilizationLegacyModifiers(context.victorNation);
    adjusted *= legMods.peaceWarScoreCostMult;
    if (context.victorNation.unlockedTechs?.includes('adm_9')) {
      adjusted *= 0.9;
    }
  }

  return Math.max(2, Math.min(24, Math.round(adjusted)));
}

export interface ProvinceBorderProximity {
  hopDist: number;
  minGeoDist: number;
}

/**
 * Computes shortest topological hop distance (BFS through `territory.neighbors`) and minimum
 * geographic centroid distance from `anchorIds` (player's homeland provinces) to every reachable province.
 */
export function computeBorderProximities(
  anchorIds: string[],
  territories: Record<string, Territory>
): Map<string, ProvinceBorderProximity> {
  const hopMap = new Map<string, number>();
  const queue: string[] = [];
  const anchorCoords: [number, number][] = [];

  for (const id of anchorIds) {
    const t = territories[id];
    if (!t) continue;
    hopMap.set(id, 0);
    queue.push(id);
    if (Array.isArray(t.centroid) && t.centroid.length >= 2) {
      anchorCoords.push(t.centroid);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curId = queue[head++];
    const curHop = hopMap.get(curId)!;
    const neighbors = territories[curId]?.neighbors || [];
    for (const nId of neighbors) {
      if (!territories[nId] || hopMap.has(nId)) continue;
      hopMap.set(nId, curHop + 1);
      queue.push(nId);
    }
  }

  const result = new Map<string, ProvinceBorderProximity>();
  for (const [id, terr] of Object.entries(territories)) {
    if (!terr) continue;
    const hopDist = hopMap.get(id) ?? Number.POSITIVE_INFINITY;
    let minGeoDist = Number.POSITIVE_INFINITY;
    if (Array.isArray(terr.centroid) && terr.centroid.length >= 2 && anchorCoords.length > 0) {
      const [lon, lat] = terr.centroid;
      const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
      for (const [aLon, aLat] of anchorCoords) {
        let dLon = Math.abs(lon - aLon);
        if (dLon > 180) dLon = 360 - dLon;
        const dLat = lat - aLat;
        const dist = Math.hypot(dLon * cosLat, dLat);
        if (dist < minGeoDist) minGeoDist = dist;
      }
    }
    result.set(id, { hopDist, minGeoDist });
  }
  return result;
}

/**
 * Picks provinces closest to `victorNation`'s borders using iterative frontier expansion:
 * prefers provinces directly bordering the player's homeland (or already-picked frontier tiles),
 * then shortest BFS hop distance and physical border proximity, while staying within `availableBudget`.
 */
export function suggestBorderNearestPeaceProvinces(params: {
  claimableEnemyProvinces: Territory[];
  allTerritories: Record<string, Territory>;
  playerNationId: string;
  playerSideIds: string[];
  victorNation?: Nation;
  enemyNation?: Nation;
  availableBudget: number;
  victorProvinceCount?: number;
  onlyOccupied?: boolean;
  priorityTerritoryIds?: string[];
}): string[] {
  const {
    claimableEnemyProvinces,
    allTerritories,
    playerNationId,
    playerSideIds,
    victorNation,
    enemyNation,
    availableBudget,
    victorProvinceCount,
    onlyOccupied = false,
    priorityTerritoryIds = [],
  } = params;
  const prioritySet = new Set<string>(priorityTerritoryIds);

  const anchorIds = Object.values(allTerritories)
    .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
    .map((t) => t.id);
  const fallbackAnchors =
    anchorIds.length > 0
      ? anchorIds
      : Object.values(allTerritories)
          .filter(
            (t) =>
              t &&
              (t.ownerId === playerNationId ||
                t.coreOwnerId === playerNationId ||
                t.occupiedFromId === playerNationId)
          )
          .map((t) => t.id);

  const proximities = computeBorderProximities(fallbackAnchors, allTerritories);
  const frontierSet = new Set<string>(fallbackAnchors);
  const defeatedProvinceCount = claimableEnemyProvinces.length;

  const pool = claimableEnemyProvinces
    .map((terr) => {
      const isOccupiedByUs =
        playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
      const isOccupiedByPlayer =
        terr.ownerId === playerNationId && Boolean(terr.isOccupied);
      const isCore = Boolean(
        victorNation && terr.coreOwnerId === victorNation.id
      );
      const cost = calculateProvincePeaceScoreCost(
        terr,
        enemyNation,
        isOccupiedByUs,
        {
          victorNation,
          victorProvinceCount,
          defeatedProvinceCount,
        }
      );
      const prox = proximities.get(terr.id) ?? {
        hopDist: Number.POSITIVE_INFINITY,
        minGeoDist: Number.POSITIVE_INFINITY,
      };
      return {
        terr,
        isOccupiedByUs,
        isOccupiedByPlayer,
        isCore,
        cost,
        hopDist: prox.hopDist,
        minGeoDist: prox.minGeoDist,
      };
    })
    .filter((item) => (!onlyOccupied ? true : item.isOccupiedByUs));

  const picked: string[] = [];
  const pickedSet = new Set<string>();
  let remainingBudget = Math.max(0, availableBudget);

  while (true) {
    const candidates = pool.filter(
      (item) => !pickedSet.has(item.terr.id) && item.cost <= remainingBudget
    );
    if (candidates.length === 0) break;

    candidates.sort((a, b) => {
      const aPrio = prioritySet.has(a.terr.id) ? 1 : 0;
      const bPrio = prioritySet.has(b.terr.id) ? 1 : 0;
      if (aPrio !== bPrio) return bPrio - aPrio;

      const aAdj = a.terr.neighbors?.some((n) => frontierSet.has(n)) ? 1 : 0;
      const bAdj = b.terr.neighbors?.some((n) => frontierSet.has(n)) ? 1 : 0;
      if (aAdj !== bAdj) return bAdj - aAdj;

      if (a.hopDist !== b.hopDist) return a.hopDist - b.hopDist;

      if (Math.abs(a.minGeoDist - b.minGeoDist) > 1e-4) {
        return a.minGeoDist - b.minGeoDist;
      }

      if (a.isOccupiedByPlayer !== b.isOccupiedByPlayer) {
        return a.isOccupiedByPlayer ? -1 : 1;
      }
      if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
      if (Boolean(a.terr.isCapital) !== Boolean(b.terr.isCapital)) {
        return a.terr.isCapital ? 1 : -1;
      }
      return a.cost - b.cost;
    });

    const best = candidates[0];
    picked.push(best.terr.id);
    pickedSet.add(best.terr.id);
    frontierSet.add(best.terr.id);
    remainingBudget -= best.cost;
  }

  return picked;
}

/**
 * Greedily selects the highest-priority claimable provinces (occupied player cores first,
 * then occupied non-capitals, then occupied capital) that fit strictly within `availableBudget`.
 */
export function pickBudgetFittingPeaceProvinces(params: {
  claimableEnemyProvinces: Territory[];
  playerSideIds: string[];
  victorNation?: Nation;
  enemyNation?: Nation;
  availableBudget: number;
  victorProvinceCount?: number;
  onlyOccupied?: boolean;
  priorityTerritoryIds?: string[];
}): string[] {
  const {
    claimableEnemyProvinces,
    playerSideIds,
    victorNation,
    enemyNation,
    availableBudget,
    victorProvinceCount,
    onlyOccupied = true,
    priorityTerritoryIds = [],
  } = params;
  const prioritySet = new Set<string>(priorityTerritoryIds);

  const defeatedProvinceCount = claimableEnemyProvinces.length;
  const scored = claimableEnemyProvinces
    .map((terr) => {
      const isOccupiedByUs =
        playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
      const isOccupiedByPlayer =
        Boolean(victorNation && terr.ownerId === victorNation.id) &&
        Boolean(terr.isOccupied);
      const isCore = Boolean(
        victorNation && terr.coreOwnerId === victorNation.id
      );
      const cost = calculateProvincePeaceScoreCost(
        terr,
        enemyNation,
        isOccupiedByUs,
        {
          victorNation,
          victorProvinceCount,
          defeatedProvinceCount,
        }
      );
      return { terr, isOccupiedByUs, isOccupiedByPlayer, isCore, cost };
    })
    .filter((item) => (!onlyOccupied ? true : item.isOccupiedByUs))
    .sort((a, b) => {
      const aPrio = prioritySet.has(a.terr.id) ? 1 : 0;
      const bPrio = prioritySet.has(b.terr.id) ? 1 : 0;
      if (aPrio !== bPrio) return bPrio - aPrio;
      if (a.isOccupiedByPlayer !== b.isOccupiedByPlayer) {
        return a.isOccupiedByPlayer ? -1 : 1;
      }
      if (a.isOccupiedByUs !== b.isOccupiedByUs) {
        return a.isOccupiedByUs ? -1 : 1;
      }
      if (a.isCore !== b.isCore) {
        return a.isCore ? -1 : 1;
      }
      if (Boolean(a.terr.isCapital) !== Boolean(b.terr.isCapital)) {
        return a.terr.isCapital ? 1 : -1;
      }
      return a.cost - b.cost;
    });

  const picked: string[] = [];
  let spent = 0;
  for (const item of scored) {
    if (spent + item.cost <= availableBudget) {
      picked.push(item.terr.id);
      spent += item.cost;
    }
  }
  return picked;
}

export interface WarPeaceBudgetInfo {
  signedWarScore: number;
  canDemandTerritory: boolean;
  capitalMainlandControlled: boolean;
  enemyMainlandTerritoryIds: string[];
  /** Strictly territory-occupation-based symmetric balance percentage (-100 to +100) */
  warBalanceScore: number;
  occupiedEnemyProvinces: Territory[];
  playerOccupiedEnemyProvinces: Territory[];
  allyOccupiedEnemyProvinces: Territory[];
  claimableEnemyProvinces: Territory[];
  occupiedPlayerProvinces: Territory[];
  availableBudget: number;
  /** Era/tech scaled maximum peace budget capacity (100..280). */
  maxBudgetCapacity: number;
  /** All homeland provinces of the primary enemy (claimed or not). */
  enemyTotalProvinceCount: number;
  /** Homeland provinces excluding dense administrative sub-districts. */
  sovereignEnemyProvinceCount: number;
  /** Enemy homeland is 100% occupied by the player's side (unconditional surrender). */
  allEnemyOccupied: boolean;
  /**
   * Hibrit Barış: at 100% occupation a nation with <= `HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES`
   * homeland provinces can be fully annexed in ONE war ("Komple İlhak Et") ignoring the budget wall.
   */
  canFullAnnexUnconditionally: boolean;
  enemyNationId: string;
  isPlayerAttackerSide: boolean;
  isPlayerWarLeader: boolean;
  allyWarLeaderId?: string;
}

export interface WarPeaceBudgetOptions {
  /** Used for era/technology peace budget capacity scaling. Omitted -> 1440 base capacity (100). */
  nations?: Record<string, Nation>;
  gameMode?: GameModeId;
  /** When enabled, provinces belonging to the opposing coalition's junior partners are claimable. */
  allowEnemyAllianceLand?: boolean;
}

export function calculateWarPeaceBudget(
  war: ActiveWar,
  playerNationId: string,
  territories: Record<string, Territory>,
  explicitEnemyId?: string,
  options?: WarPeaceBudgetOptions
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

  // Claimable enemy provinces: by default only the primary war opponent. When the player enables
  // the coalition-land rule, the same occupation rules apply to every opposing coalition member.
  // Player-side cities are never included; occupied provinces are attributed through occupiedFromId.
  const eligibleEnemyIds = new Set(
    options?.allowEnemyAllianceLand ? enemySideIds : [enemyNationId]
  );
  const allPrimaryEnemyProvinces = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (!t.isOccupied && eligibleEnemyIds.has(t.ownerId)) return true;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    // Third-party occupations still belong to the enemy until settled, even
    // though this coalition cannot claim or count them as its own conquests.
    if (t.isOccupied && eligibleEnemyIds.has(preOccOwner)) return true;
    return false;
  });

  // When player is a junior war partner (an AI ally is war leader), player can only claim provinces
  // that `playerNationId` personally occupied — never the AI war leader's conquests!
  const claimableEnemyProvinces = allPrimaryEnemyProvinces.filter((t) =>
    isPlayerWarLeader
      ? (!t.isOccupied || playerSideIds.includes(t.ownerId))
      : (t.isOccupied && t.ownerId === playerNationId)
  );

  const occupiedEnemyProvinces = allPrimaryEnemyProvinces.filter(
    (t) => playerSideIds.includes(t.ownerId) && Boolean(t.isOccupied)
  );
  const playerOccupiedEnemyProvinces = occupiedEnemyProvinces.filter(
    (t) => t.ownerId === playerNationId
  );
  const allyOccupiedEnemyProvinces = occupiedEnemyProvinces.filter(
    (t) => t.ownerId !== playerNationId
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

  const totalEnemyOriginalCount = Math.max(1, allPrimaryEnemyProvinces.length);
  const totalPlayerOriginalCount = Math.max(1, playerOriginalProvinces.length);
  const sovereignEnemyProvinces = allPrimaryEnemyProvinces.filter(
    (t) => !t.isDenseSubDistrict
  );
  const occupiedSovereignEnemyProvinces = occupiedEnemyProvinces.filter(
    (t) => !t.isDenseSubDistrict
  );
  const sovereignEnemyProvinceCount = sovereignEnemyProvinces.length;
  const allEnemyOccupied =
    sovereignEnemyProvinces.length > 0 &&
    occupiedSovereignEnemyProvinces.length >= sovereignEnemyProvinces.length;
  const allPlayerOccupied =
    playerOriginalProvinces.length > 0 &&
    occupiedPlayerProvinces.length >= playerOriginalProvinces.length;

  const enemyOccRatio =
    allPrimaryEnemyProvinces.length > 0
      ? occupiedEnemyProvinces.length / totalEnemyOriginalCount
      : 0;
  const playerOccRatio =
    playerOriginalProvinces.length > 0
      ? occupiedPlayerProvinces.length / totalPlayerOriginalCount
      : 0;

  // Strictly territory-based symmetric war balance percentage (-100..+100):
  // Changes ONLY when primary enemy vs player territories are captured/occupied.
  let warBalanceScore = 0;
  if (allEnemyOccupied && !allPlayerOccupied) {
    warBalanceScore = 100;
  } else if (allPlayerOccupied && !allEnemyOccupied) {
    warBalanceScore = -100;
  } else {
    const rawPct = Math.round((enemyOccRatio - playerOccRatio) * 100);
    warBalanceScore = Math.max(-99, Math.min(99, rawPct));
  }

  // Reconstruct the enemy's connected pre-war homeland using ownership before
  // occupation. Islands connected only by maritime/strait edges remain separate.
  // On older saves without a recorded capital, only use the current capital; do
  // not guess at a lost one and award a false victory.
  const capitalId = war.originalCapitalIds?.[enemyNationId] ?? options?.nations?.[enemyNationId]?.capitalTerritoryId;
  const homeland = new Map(allPrimaryEnemyProvinces.map((t) => [t.id, t]));
  const mainland = new Set<string>();
  if (capitalId && homeland.has(capitalId)) {
    const queue = [capitalId];
    mainland.add(capitalId);
    for (let i = 0; i < queue.length; i++) {
      for (const nextId of homeland.get(queue[i])!.neighbors || []) {
        if (!homeland.has(nextId) || mainland.has(nextId) || isMaritimeNeighborHop(queue[i], nextId)) continue;
        mainland.add(nextId);
        queue.push(nextId);
      }
    }
  }
  const capital = capitalId ? homeland.get(capitalId) : undefined;
  const controlled = (t: Territory | undefined) => Boolean(t?.isOccupied && playerSideIds.includes(t.ownerId));
  const mainlandOccupied = [...mainland].filter((id) => controlled(homeland.get(id))).length;
  const capitalMainlandControlled = Boolean(controlled(capital) && mainland.size > 0 && mainlandOccupied / mainland.size >= 0.75);
  const canDemandTerritory = warBalanceScore >= PEACE_TERRITORY_DEMAND_MIN_SCORE || capitalMainlandControlled;

  // Hibrit Barış: available budget = territory war-balance % of the era/tech scaled capacity.
  // (When no nations/gameMode context is supplied the capacity is the classic 100.)
  const victorNation = options?.nations?.[playerNationId];
  const maxBudgetCapacity = computeMaxPeaceBudgetCapacity({
    gameMode: options?.gameMode,
    victorNation,
    allEnemyOccupied,
    defeatedProvinceCount: sovereignEnemyProvinceCount,
  });
  const balancePct = Math.max(0, Math.min(100, warBalanceScore));
  const availableBudget = allEnemyOccupied
    ? maxBudgetCapacity
    : Math.round((balancePct * maxBudgetCapacity) / 100);

  // Dense sub-districts are playable map territories but not separate sovereign
  // provinces for the hybrid small-state full-annexation threshold.
  const canFullAnnexUnconditionally =
    allEnemyOccupied &&
    sovereignEnemyProvinceCount > 0 &&
    sovereignEnemyProvinceCount <= HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES;

  return {
    signedWarScore,
    canDemandTerritory,
    capitalMainlandControlled,
    enemyMainlandTerritoryIds: [...mainland],
    warBalanceScore,
    occupiedEnemyProvinces,
    playerOccupiedEnemyProvinces,
    allyOccupiedEnemyProvinces,
    claimableEnemyProvinces,
    occupiedPlayerProvinces,
    availableBudget,
    maxBudgetCapacity,
    enemyTotalProvinceCount: allPrimaryEnemyProvinces.length,
    sovereignEnemyProvinceCount,
    allEnemyOccupied,
    canFullAnnexUnconditionally,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  };
}
