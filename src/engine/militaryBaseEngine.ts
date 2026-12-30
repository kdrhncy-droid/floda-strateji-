import { isAtWar } from './core/diplomacyHelpers';
import { getOrCreateRelation } from './core/diplomacyHelpers';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../types/game';

export const MILITARY_BASE_DURATION_TICKS = 1825; // 5 years
export const MILITARY_BASE_DAILY_RENT_GOLD = 2.5;
export const MILITARY_BASE_MIN_SCORE = 15;
export const MILITARY_BASE_JOINT_WAR_EXTEND_TICKS = 365;

/** Calculates the upfront gold lease fee to establish a 5-year military base on host soil. */
export function calculateMilitaryBaseLeaseCost(
  hostNationId: string,
  territories: Record<string, Territory>,
  relationScore: number
): number {
  let hostProvs = 0;
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === hostNationId && !t.isOccupied && !t.rebelHeld) {
      hostProvs++;
    }
  }
  const sizeFactor = Math.min(2.0, 0.75 + Math.sqrt(Math.max(1, hostProvs)) * 0.14);
  const relationDiscount = relationScore >= 50 ? 0.85 : relationScore >= 25 ? 0.95 : 1.08;
  return Math.max(280, Math.min(920, Math.round((450 * sizeFactor * relationDiscount) / 10) * 10));
}

/**
 * Selects the host province best suited to host a foreign military base:
 * prefers a province bordering the holder, then a coastal port, then the host capital.
 */
export function pickStrategicBaseTerritory(
  holderId: string,
  hostId: string,
  territories: Record<string, Territory>
): Territory | null {
  const hostProvs = Object.values(territories).filter(
    (t) => t && t.ownerId === hostId && !t.isOccupied && !t.rebelHeld
  );
  if (hostProvs.length === 0) return null;

  const bordersHolder = hostProvs.filter((t) =>
    (t.neighbors || []).some((nid) => territories[nid]?.ownerId === holderId)
  );
  const pool =
    bordersHolder.length > 0
      ? bordersHolder
      : hostProvs.filter((t) => Boolean(t.isCoastal));
  const finalPool = pool.length > 0 ? pool : hostProvs;

  return [...finalPool].sort((a, b) => {
    const capDiff = Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital));
    if (capDiff !== 0) return capDiff;
    const fortDiff = (b.buildings?.fortress || 0) - (a.buildings?.fortress || 0);
    if (fortDiff !== 0) return fortDiff;
    return (b.population || 0) - (a.population || 0);
  })[0];
}

export function hasActiveMilitaryBase(
  rel: DiplomaticRelation | undefined | null,
  tick?: number
): boolean {
  if (!rel || !rel.hasMilitaryBase) return false;
  if (
    typeof tick === 'number' &&
    typeof rel.militaryBaseExpiresAtTick === 'number' &&
    tick >= rel.militaryBaseExpiresAtTick
  ) {
    return false;
  }
  return true;
}

export interface MilitaryBaseEligibility {
  allowed: boolean;
  reason: string | null;
  leaseCost: number;
  baseTerritory: Territory | null;
}

export function evaluateMilitaryBaseEligibility(params: {
  holderId: string;
  hostId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): MilitaryBaseEligibility {
  const { holderId, hostId, nations, territories, relations, wars } = params;
  const holder = nations[holderId];
  const host = nations[hostId];
  const rel = getOrCreateRelation(relations, holderId, hostId);
  const leaseCost = calculateMilitaryBaseLeaseCost(hostId, territories, rel.score);
  const baseTerritory = pickStrategicBaseTerritory(holderId, hostId, territories);

  if (!holder || !host || host.isEliminated) {
    return { allowed: false, reason: 'Hedef devlet uygun değil.', leaseCost, baseTerritory: null };
  }
  if (isAtWar(wars, holderId, hostId)) {
    return {
      allowed: false,
      reason: `Şu anda ${host.name} ile savaştasınız; askerî üs kurulamaz.`,
      leaseCost,
      baseTerritory,
    };
  }
  if (!baseTerritory) {
    return {
      allowed: false,
      reason: `${host.name} topraklarında üs kurulacak uygun eyalet yok.`,
      leaseCost,
      baseTerritory: null,
    };
  }
  const friendlyOverride =
    rel.isAllied ||
    Boolean(rel.allianceType) ||
    host.vassalOf === holderId ||
    rel.hasNonAggression ||
    rel.hasMilitaryAccess;
  if (!friendlyOverride && rel.score < MILITARY_BASE_MIN_SCORE) {
    return {
      allowed: false,
      reason: `Askerî üs izni için en az +${MILITARY_BASE_MIN_SCORE} ilişki veya aktif pakt gerekli (Mevcut: ${Math.round(rel.score)}).`,
      leaseCost,
      baseTerritory,
    };
  }
  if (holder.treasury < leaseCost) {
    return {
      allowed: false,
      reason: `Askerî üs kurulum bedeli için ${leaseCost} Altın gerekli (Mevcut: ${Math.floor(holder.treasury)}).`,
      leaseCost,
      baseTerritory,
    };
  }
  return { allowed: true, reason: null, leaseCost, baseTerritory };
}

export interface DailyMilitaryBaseResult {
  changed: boolean;
  nationsChanged: boolean;
  relations: Record<string, DiplomaticRelation>;
  nations: Record<string, Nation>;
  expiredPairs: Array<{ nationA: string; nationB: string }>;
  playerToasts: string[];
}

/**
 * Advances daily military base leases: transfers daily rent from holder to host,
 * extends active leases during joint wars, and terminates expired/unpaid/hostile bases.
 */
export function advanceDailyMilitaryBases(params: {
  nextTick: number;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): DailyMilitaryBaseResult {
  const { nextTick, playerNationId, nations, relations, wars } = params;
  let nextRelations = relations;
  let nextNations = nations;
  let changed = false;
  let nationsChanged = false;
  const expiredPairs: Array<{ nationA: string; nationB: string }> = [];
  const playerToasts: string[] = [];

  for (const [key, rel] of Object.entries(relations)) {
    if (!rel || !rel.hasMilitaryBase) continue;

    const holderId = rel.militaryBaseHolderId || rel.nationA;
    const hostId = holderId === rel.nationA ? rel.nationB : rel.nationA;
    const holder = nextNations[holderId];
    const host = nextNations[hostId];

    const clearLease = (reasonToast?: string) => {
      if (!changed) {
        nextRelations = { ...relations };
        changed = true;
      }
      nextRelations[key] = {
        ...rel,
        hasMilitaryBase: false,
        militaryBaseHolderId: undefined,
        militaryBaseExpiresAtTick: undefined,
        militaryBaseTerritoryId: undefined,
      };
      expiredPairs.push({ nationA: rel.nationA, nationB: rel.nationB });
      if (reasonToast && (holderId === playerNationId || hostId === playerNationId)) {
        playerToasts.push(reasonToast);
      }
    };

    if (!holder || !host || holder.isEliminated || host.isEliminated) {
      clearLease();
      continue;
    }
    if (isAtWar(wars, holderId, hostId)) {
      clearLease(`${host.name} ile savaş çıktığı için askerî üs anlaşması feshedildi.`);
      continue;
    }

    const jointWar = wars.some(
      (w) =>
        (w.attackers.includes(holderId) && w.attackers.includes(hostId)) ||
        (w.defenders.includes(holderId) && w.defenders.includes(hostId))
    );

    if (
      typeof rel.militaryBaseExpiresAtTick === 'number' &&
      nextTick >= rel.militaryBaseExpiresAtTick
    ) {
      if (jointWar) {
        if (!changed) {
          nextRelations = { ...relations };
          changed = true;
        }
        nextRelations[key] = {
          ...rel,
          militaryBaseExpiresAtTick: nextTick + MILITARY_BASE_JOINT_WAR_EXTEND_TICKS,
        };
      } else {
        clearLease(
          holderId === playerNationId
            ? `${host.name} topraklarındaki 5 yıllık askerî üs süresi sona erdi.`
            : `${holder.name} devletinin topraklarımızdaki askerî üs süresi sona erdi.`
        );
        continue;
      }
    }

    // Daily rent transfer (holder -> host)
    if (holder.treasury < MILITARY_BASE_DAILY_RENT_GOLD) {
      clearLease(
        holderId === playerNationId
          ? `Hazine yetersiz olduğu için ${host.name} askerî üs kirası ödenemedi ve üs kapatıldı.`
          : `${holder.name} kira ödeyemediği için topraklarımızdaki askerî üssü kapattı.`
      );
      continue;
    }

    if (!nationsChanged) {
      nextNations = { ...nations };
      nationsChanged = true;
    }
    nextNations[holderId] = {
      ...holder,
      treasury: Number((holder.treasury - MILITARY_BASE_DAILY_RENT_GOLD).toFixed(2)),
    };
    nextNations[hostId] = {
      ...host,
      treasury: Number((host.treasury + MILITARY_BASE_DAILY_RENT_GOLD).toFixed(2)),
    };
  }

  return {
    changed,
    nationsChanged,
    relations: nextRelations,
    nations: nextNations,
    expiredPairs,
    playerToasts,
  };
}
