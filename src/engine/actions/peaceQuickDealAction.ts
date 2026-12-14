import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  Nation,
  PeaceDealType,
  PostPeaceAssimilationPrompt,
  Territory,
  WorldNewsEvent,
} from "../../types/game";
import { AiAggressivenessLevel } from "../gameSettings";
import { getRealisticGeopoliticsModifiers } from "../realisticGeopolitics";
import {
  applyConquestDiplomaticPenalty,
  calculateProjectedPeaceAE,
  isDefensivePeaceWinner,
  PEACE_TRUCE_TICKS,
  evaluateWorldCoalitionAt100AE,
  purgeEliminatedNationDiplomacy,
} from "../core/diplomacyHelpers";
import {
  DomainActionPatch,
  prependNews,
} from "./diplomacyActionHelpers";
import {
  applyCoalitionTruces,
  cancelPostPeaceHostileOperations,
  settleRemainingWarOccupationsAndSieges,
} from "./peaceSettlementHelpers";
import { resolvePeaceConferenceDomain } from "./peaceConferenceAction";
import {
  calculateWarPeaceBudget,
  PEACE_TERRITORY_DEMAND_MIN_SCORE,
  pickBudgetFittingPeaceProvinces,
} from "./peaceBudgetCalculator";
import { evacuateInvalidStationedArmies } from "../core/stationedArmyHelpers";

export function resolvePeaceDealDomain(params: {
  warId: string;
  dealType: PeaceDealType;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements?: ArmyMovement[];
  battles?: ActiveBattle[];
  newsEvents: WorldNewsEvent[];
  campaignDifficulty?: CampaignDifficulty;
  aiAggressiveness?: AiAggressivenessLevel;
  allowEnemyAllianceLand?: boolean;
}): DomainActionPatch {
  const {
    warId,
    dealType,
    playerNationId,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    movements,
    battles,
    newsEvents,
    campaignDifficulty,
    aiAggressiveness,
    allowEnemyAllianceLand,
  } = params;

  const realisticMods = getRealisticGeopoliticsModifiers(campaignDifficulty, aiAggressiveness);

  const war = wars.find((w) => w.id === warId);
  const playerNation = nations[playerNationId];
  if (!war || !playerNation) return {};
  if (!war.attackers.includes(playerNationId) && !war.defenders.includes(playerNationId) &&
      war.attackerId !== playerNationId && war.defenderId !== playerNationId) {
    return { toast: 'Katılmadığınız bir savaş için barış imzalayamazsınız.' };
  }

  if (dealType === 'SEPARATE_PEACE') {
    return resolvePeaceConferenceDomain({
      request: {
        warId,
        mode: 'SEPARATE_PEACE',
      },
      playerNationId,
      tick,
      gameMode,
      nations,
      territories,
      relations,
      wars,
      battles,
      movements,
      newsEvents,
      campaignDifficulty,
      aiAggressiveness,
      allowEnemyAllianceLand,
    });
  }

  const isPlayerAttackerSide =
    war.attackerId === playerNationId || war.attackers.includes(playerNationId);
  const enemyId = isPlayerAttackerSide ? war.defenderId : war.attackerId;
  const enemy = nations[enemyId];
  const playerSideIds = Array.from(
    new Set([
      playerNationId,
      ...(isPlayerAttackerSide ? war.attackers : war.defenders),
    ])
  );
  const enemySideIds = Array.from(
    new Set([
      enemyId,
      ...(isPlayerAttackerSide ? war.defenders : war.attackers),
    ])
  );

  // Effective war score from the player's perspective (-100 to +100)
  const playerWarScore = isPlayerAttackerSide
    ? war.attackerWarScore
    : -war.attackerWarScore;

  // Count ONLY primary enemy territories currently occupied by the player's side (never secondary allies!)
  const occupiedPrimaryEnemyProvs = Object.values(territories).filter(
    (t) =>
      t &&
      playerSideIds.includes(t.ownerId) &&
      t.isOccupied &&
      (t.occupiedFromId ?? t.coreOwnerId) === enemyId
  );

  // Effective war score including occupied primary enemy provinces (+25 required for peace deals!)
  const effectiveDealScore = Math.max(
    playerWarScore,
    Math.round(Math.max(0, playerWarScore) + occupiedPrimaryEnemyProvs.length * 14)
  );

  const dealBudgetInfo = calculateWarPeaceBudget(
    war,
    playerNationId,
    territories,
    enemyId,
    { nations, gameMode, allowEnemyAllianceLand }
  );
  const territoryBalanceScore = dealBudgetInfo.warBalanceScore;

  // Enforce strict 90% territory control for territory annexation (`ANNEX_OCCUPIED`),
  // while keeping +25/+50 warscore thresholds for non-territorial treaties.
  const minNonTerritorialScore = Math.max(25, 25 + realisticMods.peaceResistanceBonus);
  const minVassalScore = Math.max(50, 50 + Math.round(realisticMods.peaceResistanceBonus * 0.7));

  if (dealType === 'ANNEX_OCCUPIED') {
    if (!dealBudgetInfo.canDemandTerritory) {
      return {
        soundCue: 'click',
        toast: `${enemy?.name || 'Düşman'} toprak vermeyi kabul etmiyor! Toprak talep edebilmek için alınan topraklara göre Savaş Skorunun en az %${PEACE_TERRITORY_DEMAND_MIN_SCORE} olması veya başkent ile ana karanın %75’inin kontrol edilmesi gerekir (Mevcut: %${territoryBalanceScore}).`,
      };
    }
  } else if (dealType === 'VASSALIZE') {
    if (playerWarScore < minVassalScore && !enemy?.isEliminated) {
      return {
        soundCue: 'click',
        toast: `${enemy?.name || 'Düşman'} bağımsızlığından vazgeçmiyor! Vasallaştırmak için Savaş Skorunun en az +%${minVassalScore} olması gerekir (Mevcut: %${playerWarScore}).`,
      };
    }
  } else if (dealType === 'REPARATIONS') {
    if (effectiveDealScore < minNonTerritorialScore) {
      return {
        soundCue: 'click',
        toast: `${enemy?.name || 'Düşman'} savaş tazminatı ödemeyi reddediyor! En az +${minNonTerritorialScore} Savaş Skoru gerekli (Mevcut: %${effectiveDealScore}).`,
      };
    }
  } else if (dealType === 'WHITE_PEACE') {
    if (effectiveDealScore < minNonTerritorialScore) {
      return {
        soundCue: 'click',
        toast: `Savaş ilan edildikten hemen sonra barış yapılamaz! Barış imzalamak için Savaş Skorunda en az +${minNonTerritorialScore} önde olmalısınız (Mevcut: %${effectiveDealScore}).`,
      };
    }
  }

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  let workingRelations = { ...relations };
  let nextNews = newsEvents;
  let toast = `${enemy?.name} ile Galipsiz Barış imzalandı.`;
  const annexedSet = new Set<string>();

  if (dealType === 'ANNEX_OCCUPIED') {
    const budgetInfo = calculateWarPeaceBudget(
      war,
      playerNationId,
      territories,
      enemyId,
      { nations, gameMode, allowEnemyAllianceLand }
    );
    const victorProvinceCount = Object.values(territories).filter(
      (t) =>
        t &&
        ((t.ownerId === playerNationId && !t.isOccupied) ||
          (t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId))
    ).length;

    // Hibrit Barış: at 100% occupation a <=32-province nation is annexed whole in one quick deal;
    // huge empires respect the era/tech scaled peace budget (`availableBudget`, up to 250..280)
    // so a quick deal takes a large chunk instead of nibbling 4-5 provinces.
    // Quick deal always targets the PRIMARY war opponent only; coalition-alliance spoils are
    // claimed deliberately in the Peace Conference and must never waste the budget here.
    const allowedIds = new Set(
      budgetInfo.canFullAnnexUnconditionally
        ? budgetInfo.primaryClaimableProvinces.map((t) => t.id)
        : pickBudgetFittingPeaceProvinces({
            claimableEnemyProvinces: budgetInfo.capitalMainlandControlled && budgetInfo.warBalanceScore < PEACE_TERRITORY_DEMAND_MIN_SCORE
              ? budgetInfo.primaryClaimableProvinces.filter((t) => budgetInfo.enemyMainlandTerritoryIds.includes(t.id))
              : budgetInfo.primaryClaimableProvinces,
            playerSideIds,
            victorNation: nations[playerNationId],
            enemyNation: enemy,
            availableBudget: budgetInfo.availableBudget,
            victorProvinceCount,
            onlyOccupied: false,
          })
    );

    let annexedCount = 0;
    const annexedIds: string[] = [];

    // ONLY annex budget-permitted provinces belonging to the primary war target (`enemyId`), NEVER secondary allies!
    Object.values(nextTerritories).forEach((t) => {
      if (
        t &&
        allowedIds.has(t.id) &&
        (t.ownerId === playerNationId ||
          ((isPlayerAttackerSide ? war.attackerId : war.defenderId) === playerNationId &&
            playerSideIds.includes(t.ownerId)) ||
          (budgetInfo.canFullAnnexUnconditionally &&
            t.isDenseSubDistrict &&
            t.ownerId === enemyId)) &&
        (t.isOccupied ||
          (budgetInfo.canFullAnnexUnconditionally && t.isDenseSubDistrict)) &&
        (t.occupiedFromId ?? t.coreOwnerId) === enemyId
      ) {
        const isCore = t.coreOwnerId === playerNationId;
        annexedCount++;
        annexedIds.push(t.id);
        annexedSet.add(t.id);
        nextTerritories[t.id] = {
          ...t,
          ownerId: playerNationId,
          isCapital: false,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          siege: null,
          assimilation: isCore ? 100 : Math.min(t.assimilation ?? 25, 85),
          isAssimilating: false,
        };
      }
    });

    const extraProvincesAllowed =
      playerWarScore >= 75 ? 2 : playerWarScore >= 45 ? 1 : 0;
    const remainingEnemyTerrs = Object.values(nextTerritories).filter(
      (t) =>
        t &&
        allowedIds.has(t.id) &&
        !t.isOccupied &&
        t.ownerId === enemyId
    );
    remainingEnemyTerrs.slice(0, extraProvincesAllowed).forEach((t) => {
      const isCore = t.coreOwnerId === playerNationId;
      annexedCount++;
      annexedIds.push(t.id);
      annexedSet.add(t.id);
      nextTerritories[t.id] = {
        ...t,
        ownerId: playerNationId,
        isCapital: false,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelledFromOwnerId: undefined,
        siege: null,
        assimilation: isCore ? 100 : 25,
        isAssimilating: false,
        unrest: isCore ? Math.max(0, t.unrest - 10) : Math.min(75, t.unrest + 20),
      };
    });

    // A junior partner may have no personally occupied provinces even when the
    // coalition controls the enemy. Do not end the war or report a fake annexation.
    if (annexedCount === 0) {
      return { toast: 'İlhak edebileceğiniz uygun bir düşman eyaleti bulunmuyor.' };
    }

    // Restore any occupied secondary-ally territories (and any occupied player-side territories)
    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      annexedSet,
      wars.filter((w) => w.id !== warId)
    );

    const stillOwned = Object.values(nextTerritories).filter(
      (t) => t && t.ownerId === enemyId
    );
    const stillOccupiedByOthers = Object.values(nextTerritories).some((t) =>
      t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === enemyId
    );
    const fullAnnex = stillOwned.length === 0 && !stillOccupiedByOthers;
    if (fullAnnex && nextNations[enemyId]) {
      nextNations[enemyId] = {
        ...nextNations[enemyId],
        isEliminated: true,
      };
    } else if (
      stillOwned.length > 0 &&
      nextNations[enemyId] &&
      nextTerritories[nextNations[enemyId].capitalTerritoryId]?.ownerId !== enemyId
    ) {
      const newCap = stillOwned[0];
      nextNations[enemyId] = {
        ...nextNations[enemyId],
        capitalTerritoryId: newCap.id,
      };
      nextTerritories[newCap.id] = {
        ...newCap,
        isCapital: true,
      };
    }

    const aeCalc = calculateProjectedPeaceAE({
      territories: nextTerritories,
      demandedTerritoryIds: annexedIds,
      isFullAnnex: fullAnnex,
      demandVassal: false,
      conquerorNation: nextNations[playerNationId],
      isDefensiveWar: isDefensivePeaceWinner(war, playerNationId),
      coalitionAeThreshold: realisticMods.coalitionAeThreshold,
    });
    if (aeCalc.adjustedGain > 0 && nextNations[playerNationId]) {
      nextNations[playerNationId] = {
        ...nextNations[playerNationId],
        aggressiveExpansion: aeCalc.projectedTotal,
      };
    }

    const penaltyRes = applyConquestDiplomaticPenalty({
      conquerorId: playerNationId,
      victimId: enemyId,
      provincesTakenCount: annexedCount,
      isFullAnnexation: fullAnnex,
      nations: nextNations,
      relations: workingRelations,
    });
    workingRelations = penaltyRes.updatedRelations;

    if (fullAnnex) {
      const purged = purgeEliminatedNationDiplomacy({
        eliminatedNationId: enemyId,
        nations: nextNations,
        relations: workingRelations,
      });
      Object.assign(nextNations, purged.nations);
      workingRelations = purged.relations;
    }

    const diploSuffix =
      penaltyRes.affectedNames.length > 0
        ? ` (Dost/Müttefik tepkisi: ${penaltyRes.affectedNames.slice(0, 3).join(', ')})`
        : '';

    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${war.name} Sona Erdi`,
      `${playerNation.name} ve ${enemy?.name} arasında imzalanan barış antlaşmasıyla ${annexedCount} eyalet resmen ilhak edildi (+${aeCalc.adjustedGain} Agresiflik).${diploSuffix}`,
      'PEACE'
    );
    toast = `${enemy?.name} ile Barış: ${annexedCount} eyalet ilhak edildi (+${aeCalc.adjustedGain} Agresiflik).${diploSuffix}`;
  } else if (dealType === 'VASSALIZE') {
    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      annexedSet,
      wars.filter((w) => w.id !== warId)
    );
    if (nextNations[enemyId]) {
      nextNations[enemyId] = {
        ...nextNations[enemyId],
        isEliminated: false,
        vassalOf: playerNationId,
      };
    }
    const aeCalc = calculateProjectedPeaceAE({
      territories: nextTerritories,
      demandedTerritoryIds: [],
      isFullAnnex: false,
      demandVassal: true,
      conquerorNation: nextNations[playerNationId],
      isDefensiveWar: isDefensivePeaceWinner(war, playerNationId),
      coalitionAeThreshold: realisticMods.coalitionAeThreshold,
    });
    if (aeCalc.adjustedGain > 0 && nextNations[playerNationId]) {
      nextNations[playerNationId] = {
        ...nextNations[playerNationId],
        aggressiveExpansion: aeCalc.projectedTotal,
      };
    }
    const penaltyRes = applyConquestDiplomaticPenalty({
      conquerorId: playerNationId,
      victimId: enemyId,
      provincesTakenCount: 2,
      isFullAnnexation: false,
      nations: nextNations,
      relations: workingRelations,
    });
    workingRelations = penaltyRes.updatedRelations;

    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${enemy?.name} Vasallaştırıldı`,
      `${enemy?.name}, barış antlaşması şartları gereği ${playerNation.name} himayesine girdi.`,
      'PEACE'
    );
    toast = `${enemy?.name} barış antlaşmasıyla Vasal Devlet statüsüne alındı!`;
  } else if (dealType === 'REPARATIONS') {
    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      annexedSet,
      wars.filter((w) => w.id !== warId)
    );
    const indemnity = Math.min(
      Math.max(0, enemy?.treasury ?? 0),
      1100,
      Math.max(400, Math.round((enemy?.treasury ?? 0) * 0.45))
    );
    nextNations[playerNationId] = {
      ...nextNations[playerNationId],
      treasury: nextNations[playerNationId].treasury + indemnity,
    };
    if (nextNations[enemyId]) {
      nextNations[enemyId] = {
        ...nextNations[enemyId],
        treasury: nextNations[enemyId].treasury - indemnity,
      };
    }
    toast = `${enemy?.name} devletinden +${indemnity} Altın savaş tazminatı tahsil edildi!`;
  } else if (dealType === 'WHITE_PEACE') {
    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      annexedSet,
      wars.filter((w) => w.id !== warId)
    );
    if (playerWarScore < -35) {
      nextNations[playerNationId] = {
        ...nextNations[playerNationId],
        treasury: Math.max(0, nextNations[playerNationId].treasury - 350),
      };
      toast = `${enemy?.name} ile 350 Altın tazminat ödenerek ateşkes imzalandı.`;
    }
  }

  applyCoalitionTruces(workingRelations, playerSideIds, enemySideIds, tick + PEACE_TRUCE_TICKS);

  const remainingWars = wars.filter((w) => w.id !== warId);
  const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
    nextTerritories,
    playerSideIds,
    enemySideIds,
    remainingWars,
    movements,
    battles
  );

  const coalitionRes = evaluateWorldCoalitionAt100AE({
    targetNationId: playerNationId,
    nations: nextNations,
    territories: nextTerritories,
    relations: workingRelations,
    wars: remainingWars,
    tick,
    gameMode,
    newsEvents: nextNews,
    playerNationId,
    coalitionAeThreshold: realisticMods.coalitionAeThreshold,
  });

  const nonCoreAnnexedIds = Array.from(annexedSet).filter((id) => {
    const t = nextTerritories[id];
    return Boolean(t && t.ownerId === playerNationId && (t.assimilation ?? 100) < 100);
  });
  const postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | undefined =
    nonCoreAnnexedIds.length > 0
      ? {
          id: `assim_prompt_${tick}_${enemyId}`,
          enemyName: enemy?.name || 'Düşman',
          territoryIds: nonCoreAnnexedIds,
          territoryNames: nonCoreAnnexedIds
            .map((id) => nextTerritories[id]?.name)
            .filter((n): n is string => Boolean(n)),
          createdTick: tick,
        }
      : undefined;

  evacuateInvalidStationedArmies({
    territories: nextTerritories,
    nations: nextNations,
    relations: coalitionRes.relations,
    wars: coalitionRes.wars,
  });

  return {
    soundCue: 'treaty',
    nations: nextNations,
    territories: nextTerritories,
    relations: coalitionRes.relations,
    wars: coalitionRes.wars,
    ...(nextMovements ? { movements: nextMovements } : {}),
    ...(nextBattles ? { battles: nextBattles } : {}),
    newsEvents: coalitionRes.newsEvents,
    ...(coalitionRes.warAnnouncement
      ? { warAnnouncement: coalitionRes.warAnnouncement }
      : {}),
    ...(postPeaceAssimilationPrompt ? { postPeaceAssimilationPrompt } : {}),
    toast:
      coalitionRes.triggered && coalitionRes.toast
        ? `${toast} ${coalitionRes.toast}`
        : toast,
  };
}
