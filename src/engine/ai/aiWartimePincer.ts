import type {
  ArmyMovement,
  CampaignDifficulty,
  Territory,
  UnitComposition,
} from '../../types/game';
import type { AiAggressivenessLevel } from '../gameSettings';

export interface AiCoordinatedPincerInput {
  actorId: string;
  nextTick: number;
  isEnemyMopUp: boolean;
  campaignDifficulty?: CampaignDifficulty;
  aiAggressiveness: AiAggressivenessLevel;
  strategicEnemyWarProvs: Territory[];
  nextTerritories: Record<string, Territory>;
  targetedKeys: Set<string>;
  activeBattleIds: Set<string>;
  marchingFromKeys: Set<string>;
  scoreEnemyTarget: (enemyTerr: Territory, fromCoords?: [number, number]) => number;
  scaleUnitComp: (units: UnitComposition, factor: number) => UnitComposition;
  writeTerritory: (id: string, terr: Territory) => void;
  recordNewMovement: (mv: ArmyMovement) => void;
}

/**
 * Step 2B: Multi-Province Coordinated Pincer on Defended Border Targets.
 * Runs during mop-up for all modes, and proactively in Realistic mode so cautious
 * AI nations coordinate 2+ bordering armies to break a defended city instead of stalling.
 */
export function runAiCoordinatedPincer(input: AiCoordinatedPincerInput): boolean {
  const {
    actorId,
    nextTick,
    isEnemyMopUp,
    campaignDifficulty,
    aiAggressiveness,
    strategicEnemyWarProvs,
    nextTerritories,
    targetedKeys,
    activeBattleIds,
    marchingFromKeys,
    scoreEnemyTarget,
    scaleUnitComp,
    writeTerritory,
    recordNewMovement,
  } = input;

  const isRealisticPincer =
    campaignDifficulty === 'REALISTIC' || aiAggressiveness === 'REALISTIC';
  if ((!isEnemyMopUp && !isRealisticPincer) || strategicEnemyWarProvs.length === 0) {
    return false;
  }

  const sortedHoldouts = [...strategicEnemyWarProvs].sort(
    (a, b) => scoreEnemyTarget(b) - scoreEnemyTarget(a)
  );
  for (const enemyHoldout of sortedHoldouts) {
    if (!isEnemyMopUp && targetedKeys.has(`${actorId}|${enemyHoldout.id}`)) {
      continue;
    }
    const minDonorGarrison = isEnemyMopUp ? 1600 : 2200;
    const donorReserve = isEnemyMopUp ? 750 : 900;
    const adjDonors = enemyHoldout.neighbors
      .map((nId) => nextTerritories[nId])
      .filter(
        (p): p is Territory =>
          Boolean(p) &&
          p.ownerId === actorId &&
          !p.siege &&
          !p.rebelHeld &&
          !activeBattleIds.has(p.id) &&
          p.garrison >= minDonorGarrison &&
          !marchingFromKeys.has(`${actorId}|${p.id}`)
      );
    if (adjDonors.length < 2) continue;

    const pooledSendable = adjDonors.reduce(
      (sum, d) => sum + Math.max(0, d.garrison - donorReserve),
      0
    );
    const holdoutTerrainFactor = isEnemyMopUp
      ? 1.05
      : (1 +
          (enemyHoldout.terrain === 'DAGLIK'
            ? 0.18
            : enemyHoldout.terrain === 'METROPOL'
            ? 0.1
            : 0) +
          (enemyHoldout.buildings?.fortress || 0) * 0.08) *
        1.08;
    const requiredPincerTroops = Math.max(
      isEnemyMopUp ? 1800 : 2800,
      Math.round(enemyHoldout.garrison * holdoutTerrainFactor)
    );

    if (pooledSendable >= requiredPincerTroops) {
      for (const donor of adjDonors.slice(0, 3)) {
        const sendAmt = Math.max(0, donor.garrison - donorReserve);
        if (sendAmt < 600) continue;
        const ratio = sendAmt / Math.max(1, donor.garrison);
        writeTerritory(donor.id, {
          ...donor,
          garrison: donorReserve,
          units: scaleUnitComp(donor.units, 1 - ratio),
        });
        recordNewMovement({
          id: `ai_pincer_mv_${nextTick}_${donor.id}_${enemyHoldout.id}`,
          ownerId: actorId,
          fromTerritoryId: donor.id,
          toTerritoryId: enemyHoldout.id,
          finalDestinationId: enemyHoldout.id,
          troops: sendAmt,
          units: scaleUnitComp(donor.units, ratio),
          progress: 0,
          isAttack: true,
        });
      }
      return true;
    }
  }

  return false;
}
