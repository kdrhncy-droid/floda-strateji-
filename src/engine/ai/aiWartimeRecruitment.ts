import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { calculateRecruitGoldCost } from '../actions/recruitmentActions';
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
import { recruitAiCustomLandTemplate } from './aiUnitDesignEngine';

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
      const wartimeSpendable = Math.max(
        0,
        actorNation.treasury - AI_WARTIME_TREASURY_FLOOR
      );
      const desiredBatches = Math.max(1, Math.min(6, Math.floor(targetBatch / 1000)));
      const preferTank =
        (personality === 'CONQUEROR' || personality === 'REVANCHIST' || aiAggressiveness === 'CHAOS') &&
        (nextTick + liveTarget.id.charCodeAt(0)) % 2 === 0;
      const customLevy = recruitAiCustomLandTemplate({
        nation: actorNation,
        targetProvince: liveTarget,
        desiredBatches,
        preferTank,
        spendableTreasuryLimit: wartimeSpendable,
        territories: getTerritories(),
        ownedTerritories: ownedProvs,
        relations: getRelations(),
        wars,
        gameMode,
        tick: nextTick,
        queueIdPrefix: 'ai_war_rec',
      });
      if (customLevy.ok && customLevy.queuedItem) {
        actorNation = customLevy.nextNation;
        writeNation(actorId, actorNation);
        writeTerritory(liveTarget.id, {
          ...liveTarget,
          recruitmentQueue: [...(liveTarget.recruitmentQueue || []), customLevy.queuedItem],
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
