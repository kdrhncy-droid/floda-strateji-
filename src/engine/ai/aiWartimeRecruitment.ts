import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
} from '../../types/game';
import {
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
} from '../actions/recruitmentActions';
import type { AiAggressivenessLevel } from '../gameSettings';
import { resolveNationAiPersonality } from '../seasonSupplyAndAiProfile';
import { isTerritoryCoastal } from '../worldBuilder';
import { runAiMercenaryHiringPass } from '../mercenaryMarketEngine';
import { AI_WARTIME_TREASURY_FLOOR } from './aiInvestmentPriority';
import {
  computeAiWartimeMobilizationLimits,
  computeAiWartimePerFrontBatch,
  selectAiWartimeLevyTargets,
} from './aiMobilizationScale';

export interface AiWartimeRecruitmentInput {
  actorId: string;
  actorNation: Nation;
  nextTick: number;
  ownedProvs: Territory[];
  threatenedProvs: Territory[];
  frontlineProvs: Territory[];
  actorEnemies: Set<string>;
  lostCoreOwnerIds: Set<string>;
  wars: ActiveWar[];
  aiAggressiveness: AiAggressivenessLevel;
  gameMode: GameModeId;
  getNations: () => Record<string, Nation>;
  getTerritories: () => Record<string, Territory>;
  getRelations: () => Record<string, DiplomaticRelation>;
  getProvinceThreatScore: (p: Territory) => number;
  writeNation: (id: string, nat: Nation) => void;
  writeTerritory: (id: string, terr: Territory) => void;
}

/**
 * Step 1: Fair Wartime Mobilization — queues player-parity recruitment batches
 * across threatened/frontline/capital provinces and hires wartime mercenaries
 * when training capacity or manpower is strained.
 * Returns the updated `actorNation` reference.
 */
export function runAiWartimeRecruitment(
  input: AiWartimeRecruitmentInput
): Nation {
  const {
    actorId,
    nextTick,
    ownedProvs,
    threatenedProvs,
    frontlineProvs,
    actorEnemies,
    lostCoreOwnerIds,
    wars,
    aiAggressiveness,
    gameMode,
    getNations,
    getTerritories,
    getRelations,
    getProvinceThreatScore,
    writeNation,
    writeTerritory,
  } = input;

  let actorNation = input.actorNation;

  const activeTrainingProvCount = ownedProvs.filter(
    (p) => (p.recruitmentQueue?.length || 0) > 0
  ).length;
  const minUnitGoldCost = calculateRecruitGoldCost('MIXED', 1000, actorNation);
  const { maxConcurrentTraining, maxLevyFronts } =
    computeAiWartimeMobilizationLimits({
      provinceCount: ownedProvs.length,
      activeTrainingProvCount,
      treasury: actorNation.treasury,
      manpower: actorNation.manpower,
      minUnitGoldCost,
      aiAggressiveness,
    });

  if (
    activeTrainingProvCount < maxConcurrentTraining &&
    maxLevyFronts > 0 &&
    actorNation.treasury >= minUnitGoldCost &&
    actorNation.manpower >= 1200
  ) {
    const personality = resolveNationAiPersonality(
      actorNation,
      getTerritories(),
      lostCoreOwnerIds
    );
    const scaleBonus = Math.min(2200, Math.max(0, ownedProvs.length - 1) * 300);
    const personalityLevyMult =
      personality === 'CONQUEROR' || personality === 'REVANCHIST'
        ? 1.12
        : personality === 'DEFENDER'
        ? 1.02
        : 0.92;
    const baseLevyCap = Math.round(
      ((aiAggressiveness === 'CHAOS' || aiAggressiveness === 'AGGRESSIVE'
        ? 2400
        : 1800) +
        scaleBonus) *
        personalityLevyMult
    );

    const isEligibleForQueue = (p: Territory) =>
      !p.siege &&
      (!p.isOccupied ||
        ((p.occupiedById === actorId || p.ownerId === actorId) &&
          (p.unrest || 0) < 75)) &&
      (!p.recruitmentQueue || p.recruitmentQueue.length === 0);

    const unbesiegedThreatened = threatenedProvs.filter(isEligibleForQueue);
    const unbesiegedFrontline = frontlineProvs.filter(isEligibleForQueue);
    const levyTargets = selectAiWartimeLevyTargets({
      maxLevyFronts,
      unbesiegedThreatened,
      unbesiegedFrontline,
      ownedProvs,
      capitalTerritoryId: actorNation.capitalTerritoryId,
      isEligibleForQueue,
      getProvinceThreatScore,
      isCoastal: isTerritoryCoastal,
    });

    for (const bolsterTarget of levyTargets) {
      const liveTarget = getTerritories()[bolsterTarget.id] || bolsterTarget;
      const maxGarrisonCap = Math.min(46000, 26000 + ownedProvs.length * 1800);
      const enemyOccupiedAgainstUs = Boolean(
        liveTarget.isOccupied &&
          liveTarget.occupiedById &&
          liveTarget.occupiedById !== actorId &&
          liveTarget.ownerId !== actorId
      );
      if (
        enemyOccupiedAgainstUs ||
        liveTarget.siege ||
        (liveTarget.recruitmentQueue?.length || 0) > 0 ||
        liveTarget.garrison >= maxGarrisonCap ||
        actorNation.manpower < 1200
      ) {
        continue;
      }
      const reserveFloor = liveTarget.isCapital ? 0 : 1200;
      const availableMp = Math.max(0, actorNation.manpower - reserveFloor);
      const targetBatch = computeAiWartimePerFrontBatch(
        baseLevyCap,
        levyTargets.length,
        availableMp
      );
      const costPer1k = Math.max(
        100,
        calculateRecruitGoldCost('MIXED', 1000, actorNation)
      );
      const wartimeSpendable = Math.max(
        0,
        actorNation.treasury - AI_WARTIME_TREASURY_FLOOR
      );
      const maxAffordableByGold =
        Math.floor(((wartimeSpendable / costPer1k) * 1000) / 500) * 500;
      const levyTroops = Math.min(targetBatch, maxAffordableByGold);
      const goldCost =
        levyTroops >= 1000
          ? calculateRecruitGoldCost('MIXED', levyTroops, actorNation)
          : Infinity;

      if (levyTroops >= 1000 && actorNation.treasury >= goldCost) {
        actorNation = {
          ...actorNation,
          treasury: Math.max(0, actorNation.treasury - goldCost),
          manpower: Math.max(0, actorNation.manpower - levyTroops),
        };
        writeNation(actorId, actorNation);

        const infCount = Math.round(levyTroops * 0.62);
        const armCount = Math.round(levyTroops * 0.25);
        const airCount = Math.max(0, levyTroops - infCount - armCount);
        const totalDays = calculateRecruitmentDurationDays(
          levyTroops,
          'MIXED',
          liveTarget,
          actorNation
        );
        const queuedItem: QueuedArmyRecruitment = {
          id: `ai_war_rec_${nextTick}_${liveTarget.id}`,
          unitType: 'MIXED',
          label: 'Savaş Seferberliği',
          troops: levyTroops,
          units: { infantry: infCount, armor: armCount, airDrone: airCount },
          progressDays: 0,
          totalDays,
          goldCost,
        };
        writeTerritory(liveTarget.id, {
          ...liveTarget,
          recruitmentQueue: [...(liveTarget.recruitmentQueue || []), queuedItem],
        });
      }
    }
  }

  const liveTerrs = getTerritories();
  const refreshedAfterLevy = ownedProvs.map((p) => liveTerrs[p.id]);
  const liveTrainingCount = refreshedAfterLevy.filter(
    (p) => (p.recruitmentQueue?.length || 0) > 0
  ).length;
  if (
    liveTrainingCount < maxConcurrentTraining ||
    actorNation.manpower < 3800 ||
    refreshedAfterLevy.some((p) => Boolean(p.siege))
  ) {
    actorNation = runAiMercenaryHiringPass({
      actorNation,
      nextTick,
      nextNations: getNations(),
      nextTerritories: liveTerrs,
      nextRelations: getRelations(),
      wars,
      aiAggressiveness,
      ownedProvs: refreshedAfterLevy,
      threatenedProvs: threatenedProvs.map((p) => liveTerrs[p.id]),
      actorEnemies,
      gameMode,
      writeNation,
      writeTerritory,
    });
  }

  return actorNation;
}
