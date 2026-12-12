import type {
  ActiveWar,
  BuildingType,
  DiplomaticRelation,
  Nation,
  NavalBlockadeDisasterAlert,
  SupplyOverflowAlert,
  Territory,
} from '../../types/game';

const SUPPLY_RELIEF_BUILDINGS = new Set<BuildingType>([
  'supplyDepot',
  'granary',
  'shipyard',
  'barracks',
  'fortress',
]);

export function areNationsAtWar(
  wars: ActiveWar[],
  nationA: string,
  nationB: string
): boolean {
  for (const w of wars) {
    const aAtt = w.attackerId === nationA || w.attackers.includes(nationA);
    const aDef = w.defenderId === nationA || w.defenders.includes(nationA);
    const bAtt = w.attackerId === nationB || w.attackers.includes(nationB);
    const bDef = w.defenderId === nationB || w.defenders.includes(nationB);
    if ((aAtt && bDef) || (aDef && bAtt)) return true;
  }
  return false;
}

export function lookupPairRelation(
  relations: Record<string, DiplomaticRelation>,
  nationA: string,
  nationB: string
): DiplomaticRelation | undefined {
  const k = nationA < nationB ? `${nationA}_${nationB}` : `${nationB}_${nationA}`;
  return relations[k] || relations[`${nationA}_${nationB}`] || relations[`${nationB}_${nationA}`];
}

/**
 * Returns true when a naval blockade disaster alert is still relevant (the player
 * still owns the port and remains at war with the raiding nation).
 */
export function isNavalBlockadeAlertStillActive(
  alert: NavalBlockadeDisasterAlert | null,
  playerNationId: string,
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  wars: ActiveWar[]
): boolean {
  if (!alert) return false;
  const enemy = nations[alert.enemyNationId];
  if (!enemy || enemy.isEliminated) return false;
  const terr = territories[alert.territoryId];
  if (terr && terr.ownerId !== playerNationId) return false;
  return areNationsAtWar(wars, playerNationId, alert.enemyNationId);
}

/**
 * Returns true when a province supply-overflow alert is still unresolved.
 * Automatically clears once the player moves excess troops out, queues a supply
 * building, upgrades one of the suggested buildings, or loses the province.
 */
export function isSupplyOverflowAlertStillActive(
  alert: SupplyOverflowAlert | null,
  playerNationId: string,
  territories: Record<string, Territory>
): boolean {
  if (!alert) return false;
  const terr = territories[alert.territoryId];
  if (!terr || terr.ownerId !== playerNationId) return false;
  if (Math.floor(terr.garrison || 0) <= alert.supplyLimit) return false;
  if (terr.constructionQueue?.some((q) => SUPPLY_RELIEF_BUILDINGS.has(q.building))) {
    return false;
  }
  if (
    alert.upgradeOptions.some(
      (opt) => (terr.buildings?.[opt.buildingId] ?? 0) > opt.currentLevel
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Returns true when an enemy war-justification warning is still actionable
 * (not already at war, enemy alive, and no alliance/NAP/active truce neutralizing it).
 */
export function isEnemyWarJustificationStillActive(
  attackerId: string,
  playerNationId: string,
  tick: number,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>,
  wars: ActiveWar[]
): boolean {
  const attacker = nations[attackerId];
  if (!attacker || attacker.isEliminated) return false;
  if (areNationsAtWar(wars, playerNationId, attackerId)) return false;
  const rel = lookupPairRelation(relations, playerNationId, attackerId);
  if (rel && (rel.isAllied || rel.hasNonAggression || (rel.truceUntilTick ?? 0) > tick)) {
    return false;
  }
  return true;
}

/**
 * Returns true when a diplomatic insult / relation-drop incident is still unresolved.
 * Clears automatically once the player declares war, signs a pact/alliance, or improves
 * relations back to a friendly baseline (>= +15).
 */
export function isDiplomaticIncidentStillActive(
  actorId: string,
  playerNationId: string,
  relations: Record<string, DiplomaticRelation>,
  wars: ActiveWar[]
): boolean {
  if (areNationsAtWar(wars, playerNationId, actorId)) return false;
  const rel = lookupPairRelation(relations, playerNationId, actorId);
  if (rel && (rel.isAllied || rel.hasNonAggression || rel.score >= 15)) {
    return false;
  }
  return true;
}
