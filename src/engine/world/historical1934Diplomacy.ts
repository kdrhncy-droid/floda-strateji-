import type { DiplomaticRelation, GameModeId, Nation } from '../../types/game';
import { relationKey } from '../core/diplomacyHelpers';

/**
 * Curated canonical `nationA_nationB` pairs (sorted IDs) representing authentic
 * 1934-era defensive alignments. Future WW2 pacts (Anti-Comintern 1936, UK Polish
 * Guarantee 1939, Pact of Steel upgrades) remain unlocked via historical focuses.
 */
export const HISTORICAL_1934_ALLIANCE_PAIR_KEYS: ReadonlySet<string> = new Set([
  relationKey('276', '380'), // Germany - Italy
  relationKey('250', '826'), // France - UK (Entente Cordiale)
  relationKey('250', '616'), // France - Poland (1921 Alliance)
  relationKey('203', '250'), // Czechoslovakia - France (1924 Alliance)
  relationKey('203', '642'), // Czechoslovakia - Romania (Little Entente)
  relationKey('203', '688'), // Czechoslovakia - Yugoslavia (Little Entente)
  relationKey('642', '688'), // Romania - Yugoslavia (Little Entente)
  relationKey('348', '380'), // Hungary - Italy (1934 Rome Protocols)
  relationKey('036', '826'), // Australia - UK
  relationKey('124', '826'), // Canada - UK
  relationKey('554', '826'), // New Zealand - UK
  relationKey('710', '826'), // South Africa - UK
  relationKey('620', '826'), // Portugal - UK (Anglo-Portuguese Alliance)
  relationKey('056', '250'), // Belgium - France (1920 Military Accord)
]);

export function resolveScenarioStartingVassal(
  nation: Nation,
  nations: Record<string, Nation>,
  modeId: GameModeId
): string | null {
  if (modeId !== 'WW2_1934') return null;
  const overlordId = nation.vassalOf ?? null;
  if (!overlordId || overlordId === nation.id) return null;
  const overlord = nations[overlordId];
  if (!overlord || overlord.isEliminated) return null;
  return overlordId;
}

export function prepareScenarioStartingRelations(
  relations: Record<string, DiplomaticRelation>,
  modeId: GameModeId
): Record<string, DiplomaticRelation> {
  if (modeId !== 'WW2_1934') return relations;

  const filtered: Record<string, DiplomaticRelation> = {};
  for (const [key, rel] of Object.entries(relations)) {
    if (!rel) continue;
    const pairKey = relationKey(rel.nationA, rel.nationB);
    const keepHistoricalAlliance =
      (rel.isAllied || Boolean(rel.allianceType)) &&
      HISTORICAL_1934_ALLIANCE_PAIR_KEYS.has(pairKey);

    filtered[key] = keepHistoricalAlliance
      ? {
          ...rel,
          isAllied: true,
          allianceType: 'DEFENSIVE',
        }
      : {
          ...rel,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
        };
  }
  return filtered;
}

export function finalizeScenarioRelationAlliances(
  relations: Record<string, DiplomaticRelation>,
  modeId: GameModeId
): Record<string, DiplomaticRelation> {
  if (
    modeId === 'WW2_1934' ||
    modeId === 'VICTORIA_1836' ||
    modeId === 'GREAT_WAR_1914' ||
    modeId === 'WW2_1939' ||
    modeId === 'COLD_WAR_1950' ||
    modeId === 'POST_SOVIET_1991'
  ) {
    return relations;
  }

  return Object.fromEntries(
    Object.entries(relations).map(([key, relation]) => [
      key,
      {
        ...relation,
        isAllied: false,
        allianceType: null,
        allianceExpiresAtTick: undefined,
      },
    ])
  );
}
