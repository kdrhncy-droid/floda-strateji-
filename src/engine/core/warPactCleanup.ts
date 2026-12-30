import type { DiplomaticRelation } from '../../types/game';
import { getOrCreateRelation, relationKey } from './diplomacyHelpers';

/**
 * Clears any incompatible peaceful pacts (alliances, non-aggression pacts,
 * trade agreements, military access) between every attacker/defender pair
 * entering a war together so co-belligerents never remain bound by a NAP or
 * trade deal while actively fighting each other.
 */
export function clearOpposingWarPacts(
  relations: Record<string, DiplomaticRelation>,
  attackers: readonly string[],
  defenders: readonly string[]
): Record<string, DiplomaticRelation> {
  if (attackers.length === 0 || defenders.length === 0) return relations;
  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  for (const attId of attackers) {
    if (!attId) continue;
    for (const defId of defenders) {
      if (!defId || attId === defId) continue;
      const key = relationKey(attId, defId);
      const cur = getOrCreateRelation(nextRelations, attId, defId);
      nextRelations[key] = {
        ...cur,
        isAllied: false,
        allianceType: null,
        allianceExpiresAtTick: undefined,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasMilitaryAccess: false,
        militaryAccessExpiresAtTick: undefined,
        hasMilitaryBase: false,
        militaryBaseHolderId: undefined,
        militaryBaseExpiresAtTick: undefined,
        militaryBaseTerritoryId: undefined,
        truceUntilTick: 0,
        score: Math.min(cur.score, -50),
      };
    }
  }
  return nextRelations;
}
