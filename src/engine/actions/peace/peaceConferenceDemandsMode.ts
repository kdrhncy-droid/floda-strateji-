import {
  PostPeaceAssimilationPrompt,
  Territory,
} from '../../../types/game';
import { getRealisticGeopoliticsModifiers } from '../../realisticGeopolitics';
import {
  applyConquestDiplomaticPenalty,
  calculateProjectedPeaceAE,
  evaluateWorldCoalitionAt100AE,
  isDefensivePeaceWinner,
  PEACE_TRUCE_TICKS,
  purgeEliminatedNationDiplomacy,
  relationKey,
} from '../../core/diplomacyHelpers';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import { getUnitCompositionTotal, scaleUnits } from '../../core/unitHelpers';
import {
  DomainActionPatch,
  prependNews,
} from '../diplomacyActionHelpers';
import {
  isCoalitionDefeatTarget,
  restoreCoalitionDefeatedBorders,
} from '../../core/coalitionDefeatRestoration';
import {
  applyCoalitionTruces,
  cancelPostPeaceHostileOperations,
  settleRemainingWarOccupationsAndSieges,
} from '../peaceSettlementHelpers';
import {
  HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES,
  PEACE_ARMY_CAP_COST,
  PEACE_TERRITORY_DEMAND_MIN_SCORE,
} from '../peaceBudgetCalculator';
import {
  computeCoalitionDemandCost,
  describeTerritoryClause,
  computeVassalPeaceCost,
  resolveCoalitionDemandedIds,
  resolveEffectiveDemandCost,
  splitCoalitionDemands,
} from './coalitionPeaceTargets';
import type { PeaceConferenceContext } from './peaceConferenceSimpleModes';

export function resolvePeaceDemandsMode(
  ctx: PeaceConferenceContext
): DomainActionPatch {
  const {
    request,
    war,
    playerNationId,
    playerNation,
    enemyNationId,
    enemy,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    newsEvents,
    budgetInfo,
    playerSideIds,
    enemySideIds,
    effectivePeaceScore,
    campaignDifficulty,
    aiAggressiveness,
  } = ctx;

  const realisticMods = getRealisticGeopoliticsModifiers(
    campaignDifficulty,
    aiAggressiveness
  );
  const nonTerritorialMinScore = Math.max(
    25,
    25 + realisticMods.peaceResistanceBonus
  );

  const {
    warBalanceScore,
    claimableEnemyProvinces,
    primaryClaimableProvinces,
    allyClaimableProvinces,
    availableBudget,
    maxBudgetCapacity,
    sovereignEnemyProvinceCount,
    canFullAnnexUnconditionally,
    isPlayerWarLeader,
    allyWarLeaderId,
  } = budgetInfo;

  // - Non-territorial demands require +25 effective war score (+resistance bonus in Realistic/Legendary)
  // - ANY territory demand requires strictly >= 90% territory-based war balance score (`warBalanceScore >= 90`)
  if (
    effectivePeaceScore < nonTerritorialMinScore &&
    !(
      budgetInfo.canDemandTerritory &&
      (request.fullAnnexation || (request.demandedTerritoryIds?.length ?? 0) > 0)
    )
  ) {
    return {
      soundCue: 'click',
      toast: `Barış antlaşması imzalamak için Savaş Skorunda en az +${nonTerritorialMinScore} önde olmalısınız (Mevcut: %${warBalanceScore}).`,
    };
  }
  const claimableMap = new Map<string, Territory>();
  for (const t of claimableEnemyProvinces) {
    claimableMap.set(t.id, t);
  }

  const demandedIds = resolveCoalitionDemandedIds({
    fullAnnexation: request.fullAnnexation,
    demandedTerritoryIds: request.demandedTerritoryIds,
    claimableMap,
    primaryClaimableProvinces,
  });

  if (
    (demandedIds.length > 0 || Boolean(request.fullAnnexation)) &&
    !budgetInfo.canDemandTerritory
  ) {
    return {
      soundCue: 'click',
      toast: `Toprak talep edebilmek için alınan topraklara göre Savaş Skorunun en az %${PEACE_TERRITORY_DEMAND_MIN_SCORE} olması veya başkent ile ana karanın %75’inin kontrol edilmesi gerekir (Mevcut: %${warBalanceScore}).`,
    };
  }

  // Fragment: full annexation is decided ONLY by primary-enemy provinces.
  const { demandedPrimaryIds, demandedAllyIds, isFullAnnex, annexesWholeEnemyNation } =
    splitCoalitionDemands({
      demandedIds,
      primaryClaimableProvinces,
      allyClaimableProvinces,
      sovereignEnemyProvinceCount,
    });

  // Hibrit Barış: >32-province empires are annexed in budget-sized chunks, never in one war.
  if (
    annexesWholeEnemyNation &&
    sovereignEnemyProvinceCount > HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES
  ) {
    return {
      soundCue: 'click',
      toast: `${enemy.name} ${sovereignEnemyProvinceCount} egemen iledir; yalnızca ${HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES} ile kadar olan devletler tek savaşta komple ilhak edilebilir. Büyük imparatorlukların toprakları parça parça (Barış Puanı bütçesiyle) alınır.`,
    };
  }

  const victorProvinceCount = Object.values(territories).filter(
    (t) =>
      t &&
      ((t.ownerId === playerNationId && !t.isOccupied) ||
        (t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId))
  ).length;

  const { total: territoryPointCost, allyTotal: allyTerritoryPointCost } =
    computeCoalitionDemandCost({
      demandedIds,
      claimableMap,
      primaryClaimableProvinces,
      allyClaimableProvinces,
      nations,
      enemy,
      playerNationId,
      playerSideIds,
      victorProvinceCount,
    });

  // Remaining PRIMARY-enemy provinces only; coalition spoils do not affect vassalization.
  const remainingEnemyCount = Math.max(
    0,
    primaryClaimableProvinces.length - demandedPrimaryIds.length
  );
  const wantVassal =
    Boolean(request.demandVassal || request.vassalizeEnemy) && !isFullAnnex;
  const vassalCost = wantVassal
    ? computeVassalPeaceCost(remainingEnemyCount)
    : 0;
  const tributeCost = request.demandTribute ? 20 : 0;
  const reparationsCost = request.demandReparations ? 15 : 0;
  const wantArmyCap = Boolean(request.demandArmyCap) && !isFullAnnex;
  const armyCapCost = wantArmyCap ? PEACE_ARMY_CAP_COST : 0;

  const totalCost =
    territoryPointCost + vassalCost + tributeCost + reparationsCost + armyCapCost;

  if (totalCost <= 0) {
    return {
      soundCue: 'click',
      toast: 'Lütfen barış konferansında en az bir şehir veya antlaşma şartı seçin.',
    };
  }

  // Hibrit Barış "Komple İlhak Et": at 100% occupation a <=32-province nation is annexed whole
  // with a single click, ignoring the peace budget wall. The bypass applies ONLY to a pure
  // whole-nation annexation - stacking vassal/tribute/reparations on top is budget-checked normally.
  const unconditionalFullAnnex =
    canFullAnnexUnconditionally &&
    annexesWholeEnemyNation &&
    !wantVassal &&
    !request.demandTribute &&
    !request.demandReparations &&
    !wantArmyCap;

  // At unconditional surrender the PRIMARY annexation bypasses the budget wall; stacked
  // extras (ally spoils, vassal, tribute, reparations, army cap) are still budget-checked.
  const effectiveTotalCost = resolveEffectiveDemandCost({
    unconditionalFullAnnex,
    totalCost,
    allyTerritoryPointCost,
    extraCost: vassalCost + tributeCost + reparationsCost + armyCapCost,
  });

  if (effectiveTotalCost > availableBudget) {
    return {
      soundCue: 'click',
      toast: `Barış Puanı Bütçesi Aşıldı! Seçilen talepler ${effectiveTotalCost} Puan tutuyor ancak mevcut bütçeniz ${availableBudget} Puan (Kapasite: ${maxBudgetCapacity}).`,
    };
  }

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  let workingRelations = { ...relations };

  const demandedSet = new Set(demandedIds);
  const playerDemandedIds: string[] = [];
  let allyGrantedCount = 0;

  // Transfer demanded provinces:
  // - When the player is War Leader: respect explicit `recipientByTerritoryId[id]` first,
  //   then optional `grantAllyOccupationsToAllies` toggle; by DEFAULT, the player keeps all
  //   conquered provinces instead of silently gifting everything to occupying allies.
  // - When an AI ally is War Leader (`!isPlayerWarLeader`), junior partner only receives what they occupied.
  for (const id of demandedIds) {
    const t = nextTerritories[id];
    if (!t) continue;
    const occupiedByAlly =
      t.isOccupied &&
      t.ownerId !== playerNationId &&
      playerSideIds.includes(t.ownerId);
    const requestedRecip = request.recipientByTerritoryId?.[id];
    const validExplicitAllyRecip =
      requestedRecip &&
      requestedRecip !== playerNationId &&
      playerSideIds.includes(requestedRecip) &&
      !nextNations[requestedRecip]?.isEliminated
        ? requestedRecip
        : undefined;

    let recipientId = playerNationId;
    if (!isPlayerWarLeader && allyWarLeaderId) {
      recipientId =
        t.ownerId === playerNationId ? playerNationId : allyWarLeaderId;
    } else if (requestedRecip === playerNationId) {
      recipientId = playerNationId;
    } else if (validExplicitAllyRecip) {
      recipientId = validExplicitAllyRecip;
    } else if (
      request.grantAllyOccupationsToAllies &&
      occupiedByAlly &&
      !nextNations[t.ownerId]?.isEliminated
    ) {
      recipientId = t.ownerId;
    } else {
      recipientId = playerNationId;
    }

    const isCore = t.coreOwnerId === recipientId;
    nextTerritories[id] = {
      ...t,
      ownerId: recipientId,
      isCapital: false,
      isOccupied: false,
      occupiedById: undefined,
      occupiedFromId: undefined,
      rebelledFromOwnerId: undefined,
      siege: null,
      assimilation: isCore ? 100 : 25,
      isAssimilating: false,
      unrest: isCore ? Math.max(0, t.unrest - 10) : Math.min(75, t.unrest + 18),
    };
    if (recipientId === playerNationId) {
      playerDemandedIds.push(id);
    } else {
      allyGrantedCount++;
    }
  }

  // If an AI war leader led this war (`!isPlayerWarLeader && allyWarLeaderId`), also let the AI war leader keep
  // enemy provinces that the AI war leader personally occupied!
  if (!isPlayerWarLeader && allyWarLeaderId) {
    Object.values(nextTerritories).forEach((t) => {
      if (
        t &&
        !demandedSet.has(t.id) &&
        t.isOccupied &&
        t.ownerId === allyWarLeaderId &&
        (t.occupiedFromId ?? t.coreOwnerId) === enemyNationId
      ) {
        const isAllyCore = t.coreOwnerId === allyWarLeaderId;
        demandedSet.add(t.id);
        nextTerritories[t.id] = {
          ...t,
          ownerId: allyWarLeaderId,
          isCapital: false,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          rebelledFromOwnerId: undefined,
          siege: null,
          assimilation: isAllyCore ? 100 : 25,
          isAssimilating: false,
          unrest: isAllyCore
            ? Math.max(0, t.unrest - 10)
            : Math.min(70, t.unrest + 18),
        };
      }
    });
  }

  // Restore ALL un-demanded primary enemy provinces AND ALL secondary-ally provinces (plus any enemy-occupied player/ally provinces),
  // evacuating occupying troops safely back to their home nation!
  settleRemainingWarOccupationsAndSieges(
    nextTerritories,
    nextNations,
    playerSideIds,
    enemySideIds,
    demandedSet,
    wars.filter((w) => w.id !== war.id)
  );

  let coalitionBorderRestoredCount = 0;
  if (isCoalitionDefeatTarget(war, enemyNationId)) {
    const restRes = restoreCoalitionDefeatedBorders({
      defeatedNationId: enemyNationId,
      nations: nextNations,
      territories: nextTerritories,
      relations: workingRelations,
      tick,
      preserveExplicitlyAnnexedIds: demandedSet,
    });
    coalitionBorderRestoredCount = restRes.restoredTerritoryIds.length;
  }

  const stillOwnedByEnemy = Object.values(nextTerritories).filter(
    (t) => t && t.ownerId === enemyNationId
  );
  const stillOccupiedByOthers = Object.values(nextTerritories).some(
    (t) => t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === enemyNationId
  );
  const fullAnnexationAchieved =
    stillOwnedByEnemy.length === 0 && !stillOccupiedByOthers;

  if (fullAnnexationAchieved) {
    nextNations[enemyNationId] = {
      ...nextNations[enemyNationId],
      isEliminated: true,
    };
  } else if (
    nextTerritories[enemy.capitalTerritoryId]?.ownerId !== enemyNationId
  ) {
    const newCap = stillOwnedByEnemy[0];
    if (newCap) {
      nextNations[enemyNationId] = {
        ...nextNations[enemyNationId],
        isEliminated: false,
        capitalTerritoryId: newCap.id,
      };
      nextTerritories[newCap.id] = {
        ...newCap,
        isCapital: true,
      };
    }
  }

  let updatedPlayer = { ...nextNations[playerNationId] };
  let updatedEnemy = { ...nextNations[enemyNationId] };
  const clauseLabels: string[] = [];

  if (demandedIds.length > 0) {
    clauseLabels.push(
      describeTerritoryClause({
        fullAnnexationAchieved,
        demandedCount: demandedIds.length,
        demandedPrimaryCount: demandedPrimaryIds.length,
        demandedAllyCount: demandedAllyIds.length,
        allyGrantedCount,
        playerDemandedCount: playerDemandedIds.length,
      })
    );
  }
  if (coalitionBorderRestoredCount > 0) {
    clauseLabels.push(`Eski Sınırlarına Döndürüldü (${coalitionBorderRestoredCount} Eyalet Kurtarıldı)`);
  }

  if (wantVassal && !fullAnnexationAchieved) {
    updatedEnemy = {
      ...updatedEnemy,
      vassalOf: playerNationId,
    };
    updatedPlayer = {
      ...updatedPlayer,
      prestige: (updatedPlayer.prestige ?? 100) + 25,
    };
    clauseLabels.push('Vasallaştırma (+25 Prestij)');
  }

  if (request.demandTribute) {
    const tributeGold = Math.min(
      Math.max(0, updatedEnemy.treasury),
      650,
      Math.max(250, Math.round(updatedEnemy.treasury * 0.3))
    );
    updatedPlayer = {
      ...updatedPlayer,
      treasury: updatedPlayer.treasury + tributeGold,
    };
    updatedEnemy = {
      ...updatedEnemy,
      treasury: updatedEnemy.treasury - tributeGold,
      vassalOf:
        !fullAnnexationAchieved && !updatedEnemy.vassalOf
          ? playerNationId
          : updatedEnemy.vassalOf,
    };
    clauseLabels.push(`Haraç (+${tributeGold} Altın)`);
  }

  if (request.demandReparations) {
    // Hazine korunumu: tazminat yalnızca düşmanın elindeki altından ödenir.
    // Eski formül 400 altınluk bir taban koyuyordu; boş hazineli düşmandan
    // "bond bonusu" adıyla para basılıyordu (bkz. quickPeaceAlliedOccupation testi).
    const cashFromEnemy = Math.min(
      Math.max(0, updatedEnemy.treasury),
      1100,
      Math.max(300, Math.round(Math.max(0, updatedEnemy.treasury) * 0.55))
    );
    const bondBonus = Math.min(
      450,
      stillOwnedByEnemy.length * 40,
      Math.max(0, Math.max(0, updatedEnemy.treasury) - cashFromEnemy)
    );
    const totalRepGold = Math.min(1250, cashFromEnemy + bondBonus);
    updatedPlayer = {
      ...updatedPlayer,
      treasury: updatedPlayer.treasury + totalRepGold,
    };
    updatedEnemy = {
      ...updatedEnemy,
      // Negatif hazine (borç) silinmez: aksi hâlde barış, borcu affedip
      // "para yaratma" sayılırdı.
      treasury: updatedEnemy.treasury - totalRepGold,
      warReparationsTo: !fullAnnexationAchieved ? playerNationId : null,
      warReparationsUntilTick: !fullAnnexationAchieved
        ? tick + PEACE_TRUCE_TICKS
        : undefined,
    };
    clauseLabels.push(`Savaş Tazminatı (+${totalRepGold} Altın)`);
  }

  if (wantArmyCap && !fullAnnexationAchieved) {
    const treatyMaxTroops = Math.max(4000, stillOwnedByEnemy.length * 1500);
    for (const terr of stillOwnedByEnemy) {
      const currentTerr = nextTerritories[terr.id];
      if (!currentTerr || currentTerr.garrison <= 500) continue;
      const targetGarrison = Math.max(500, Math.round(currentTerr.garrison * 0.45));
      const ratio = targetGarrison / Math.max(1, currentTerr.garrison);
      const scaledUnits = scaleUnits(currentTerr.units, ratio);
      const scaledTotal = getUnitCompositionTotal(scaledUnits);
      const diff = targetGarrison - scaledTotal;
      if (diff !== 0) {
        scaledUnits.infantry = Math.max(0, (scaledUnits.infantry || 0) + diff);
      }
      const scaledOwnArmies = currentTerr.ownArmies?.map((stack) => {
        const stTroops = Math.max(100, Math.round(stack.troops * ratio));
        const stUnits = scaleUnits(stack.units, stTroops / Math.max(1, stack.troops));
        return { ...stack, troops: stTroops, units: stUnits };
      });
      nextTerritories[terr.id] = {
        ...currentTerr,
        garrison: targetGarrison,
        units: scaledUnits,
        ...(scaledOwnArmies ? { ownArmies: scaledOwnArmies } : {}),
        recruitmentQueue: [],
      };
    }
    updatedEnemy = {
      ...updatedEnemy,
      manpower: Math.round(updatedEnemy.manpower * 0.5),
      treatyArmyCapUntilTick: tick + PEACE_TRUCE_TICKS,
      treatyMaxTroops,
    };
    updatedPlayer = {
      ...updatedPlayer,
      treasury: updatedPlayer.treasury + 250,
      prestige: (updatedPlayer.prestige ?? 100) + 15,
    };
    clauseLabels.push(
      `Ordu Sınırlandırma (Max ${treatyMaxTroops.toLocaleString('tr-TR')} Asker)`
    );
  }

  const aeCalc = calculateProjectedPeaceAE({
    territories: nextTerritories,
    demandedTerritoryIds: playerDemandedIds,
    isFullAnnex: fullAnnexationAchieved && playerDemandedIds.length > 0,
    demandVassal: wantVassal,
    conquerorNation: updatedPlayer,
    isDefensiveWar: isDefensivePeaceWinner(war, playerNationId),
    coalitionAeThreshold: realisticMods.coalitionAeThreshold,
  });
  if (aeCalc.adjustedGain > 0) {
    updatedPlayer = {
      ...updatedPlayer,
      aggressiveExpansion: aeCalc.projectedTotal,
    };
  }

  nextNations[playerNationId] = updatedPlayer;
  nextNations[enemyNationId] = updatedEnemy;

  if (playerDemandedIds.length > 0 || wantVassal) {
    const penaltyRes = applyConquestDiplomaticPenalty({
      conquerorId: playerNationId,
      victimId: enemyNationId,
      provincesTakenCount: Math.max(1, playerDemandedIds.length),
      isFullAnnexation: fullAnnexationAchieved,
      nations: nextNations,
      relations: workingRelations,
    });
    workingRelations = penaltyRes.updatedRelations;
  }

  applyCoalitionTruces(
    workingRelations,
    playerSideIds,
    enemySideIds,
    tick + PEACE_TRUCE_TICKS
  );

  if ((wantVassal || request.demandTribute) && !fullAnnexationAchieved) {
    const k = relationKey(playerNationId, enemyNationId);
    const existingRel = workingRelations[k];
    if (existingRel) {
      workingRelations[k] = {
        ...existingRel,
        score: Math.max(45, existingRel.score + 55),
        hasNonAggression: true,
        hasMilitaryAccess: true,
        hasTradeAgreement: true,
        hasEmbargo: false,
        embargoingNationIds: [],
      };
    }
  }

  let remainingWars = wars.filter((w) => w.id !== war.id);
  if (fullAnnexationAchieved) {
    const purged = purgeEliminatedNationDiplomacy({
      eliminatedNationId: enemyNationId,
      nations: nextNations,
      relations: workingRelations,
      wars: remainingWars,
    });
    Object.assign(nextNations, purged.nations);
    workingRelations = purged.relations;
    if (purged.wars) remainingWars = purged.wars;
  }

  const summaryStr = clauseLabels.join(', ');
  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${war.name} Barış Konferansı`,
    `${playerNation.name} ile ${enemy.name} arasında barış antlaşması imzalandı: ${summaryStr}${aeCalc.adjustedGain > 0 ? ` (+${aeCalc.adjustedGain} Agresiflik)` : ''}.`,
    'PEACE'
  );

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

  const nonCorePlayerConquered = playerDemandedIds.filter((id) => {
    const t = nextTerritories[id];
    return Boolean(
      t && t.ownerId === playerNationId && (t.assimilation ?? 100) < 100
    );
  });
  const postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | undefined =
    nonCorePlayerConquered.length > 0
      ? {
          id: `assim_prompt_${tick}_${enemyNationId}`,
          enemyName: enemy.name,
          territoryIds: nonCorePlayerConquered,
          territoryNames: nonCorePlayerConquered
            .map((id) => nextTerritories[id]?.name)
            .filter((n): n is string => Boolean(n)),
          createdTick: tick,
        }
      : undefined;

  const baseToast = `${enemy.name} ile Barış İmzalandı: ${summaryStr}${aeCalc.adjustedGain > 0 ? ` (+${aeCalc.adjustedGain} Agresiflik)` : ''}`;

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
        ? `${baseToast} · ${coalitionRes.toast}`
        : baseToast,
  };
}
