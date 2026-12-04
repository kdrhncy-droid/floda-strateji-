import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  PostPeaceAssimilationPrompt,
  Territory,
  WorldNewsEvent,
} from "../../types/game";
import {
  applyConquestDiplomaticPenalty,
  calculateProjectedPeaceAE,
  isDefensivePeaceWinner,
  PEACE_TRUCE_TICKS,
  evaluateWorldCoalitionAt100AE,
  purgeEliminatedNationDiplomacy,
} from "../core/diplomacyHelpers";
import { sound } from "../../utils/soundEngine";
import {
  DomainActionPatch,
  prependNews,
} from "./diplomacyActionHelpers";
import {
  applyCoalitionTruces,
  cancelPostPeaceHostileOperations,
  settleRemainingWarOccupationsAndSieges,
} from "./peaceSettlementHelpers";
import {
  calculateProvincePeaceScoreCost,
  calculateWarPeaceBudget,
  HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES,
  PEACE_TERRITORY_DEMAND_MIN_SCORE,
  type PeaceConferenceRequest,
} from "./peaceBudgetCalculator";
import { evacuateInvalidStationedArmies } from "../core/stationedArmyHelpers";

export function resolvePeaceConferenceDomain(params: {
  request: PeaceConferenceRequest;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements?: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
}): DomainActionPatch {
  const {
    request,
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
  } = params;

  const war = wars.find((w) => w.id === request.warId);
  const playerNation = nations[playerNationId];
  if (!war || !playerNation) return {};
  if (!war.attackers.includes(playerNationId) && !war.defenders.includes(playerNationId) &&
      war.attackerId !== playerNationId && war.defenderId !== playerNationId) {
    return { toast: 'Katılmadığınız bir savaş için barış imzalayamazsınız.' };
  }

  const budgetInfo = calculateWarPeaceBudget(
    war,
    playerNationId,
    territories,
    undefined,
    { nations, gameMode }
  );
  const {
    signedWarScore,
    warBalanceScore,
    claimableEnemyProvinces,
    availableBudget,
    maxBudgetCapacity,
    enemyTotalProvinceCount,
    canFullAnnexUnconditionally,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  } = budgetInfo;

  const enemy = nations[enemyNationId];
  if (!enemy) return {};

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

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  let workingRelations = { ...relations };
  let nextNews = newsEvents;

  const effectivePeaceScore = Math.max(warBalanceScore, signedWarScore);

  if (request.mode === 'SEPARATE_PEACE' && isPlayerWarLeader) {
    return { toast: 'Savaş lideri ayrı ateşkesle savaştan çekilemez; genel barış yapmalıdır.' };
  }

  // 0. SEPARATE_PEACE (Savaştan Çekil / Ayrı Ateşkes — when player is a junior war partner in an AI ally's war)
  if (
    request.mode === 'SEPARATE_PEACE' ||
    (!isPlayerWarLeader && request.mode === 'WHITE_PEACE')
  ) {
    sound.playTreaty();
    // Restore only occupations between `playerNationId` and `enemySideIds`
    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      [playerNationId],
      enemySideIds,
      new Set<string>()
    );
    applyCoalitionTruces(workingRelations, [playerNationId], enemySideIds, tick + PEACE_TRUCE_TICKS);

    const updatedWarList = wars
      .map((w) => {
        if (w.id !== war.id) return w;
        const nextAtt = w.attackers.filter((id) => id !== playerNationId);
        const nextDef = w.defenders.filter((id) => id !== playerNationId);
        return {
          ...w,
          attackers: nextAtt,
          defenders: nextDef,
        };
      })
      .filter((w) => w.attackers.length > 0 && w.defenders.length > 0);

    const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
      nextTerritories,
      [playerNationId],
      enemySideIds,
      updatedWarList,
      movements,
      battles
    );

    const leaderName =
      (allyWarLeaderId && nations[allyWarLeaderId]?.name) || 'Müttefik';
    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `Ayrı Ateşkes: ${playerNation.name} Savaştan Çekildi`,
      `${playerNation.name}, ${leaderName} liderliğindeki savaştan ayrı ateşkes imzalayarak çekildi.`,
      'PEACE'
    );

    evacuateInvalidStationedArmies({
      territories: nextTerritories,
      nations: nextNations,
      relations: workingRelations,
      wars: updatedWarList,
    });

    return {
      nations: nextNations,
      territories: nextTerritories,
      relations: workingRelations,
      wars: updatedWarList,
      ...(nextMovements ? { movements: nextMovements } : {}),
      ...(nextBattles ? { battles: nextBattles } : {}),
      newsEvents: nextNews,
      toast: `${enemy.name} ile ayrı ateşkes imzalandı ve savaştan çekildiniz (${leaderName} savaşa devam ediyor).`,
    };
  }

  // 1. WHITE PEACE (Galipsiz Barış) — requires +25 effective war score
  if (request.mode === 'WHITE_PEACE') {
    if (effectivePeaceScore < 25) {
      sound.playClick();
      return {
        toast: `Savaş ilan edildikten hemen sonra barış yapılamaz! Barış anlaşması için Savaş Skorunda en az +25 önde olmalısınız (Mevcut: %${warBalanceScore}).`,
      };
    }

    sound.playTreaty();

    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      new Set<string>()
    );
    applyCoalitionTruces(workingRelations, playerSideIds, enemySideIds, tick + PEACE_TRUCE_TICKS);

    const remainingWars = wars.filter((w) => w.id !== war.id);
    const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
      nextTerritories,
      playerSideIds,
      enemySideIds,
      remainingWars,
      movements,
      battles
    );

    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${war.name} — Galipsiz Barış`,
      `${playerNation.name} ile ${enemy.name} arasında sınırların korunması şartıyla Galipsiz Barış (Beyaz Barış) imzalandı.`,
      'PEACE'
    );

    evacuateInvalidStationedArmies({
      territories: nextTerritories,
      nations: nextNations,
      relations: workingRelations,
      wars: remainingWars,
    });

    return {
      nations: nextNations,
      territories: nextTerritories,
      relations: workingRelations,
      wars: remainingWars,
      ...(nextMovements ? { movements: nextMovements } : {}),
      ...(nextBattles ? { battles: nextBattles } : {}),
      newsEvents: nextNews,
      toast: `${enemy.name} ile Galipsiz Barış imzalandı (90 gün ateşkes).`,
    };
  }

  // 2. SURRENDER (Teslim Ol)
  if (request.mode === 'SURRENDER') {
    sound.playDefeat();

    // Primary enemy (`enemyNationId`) keeps any player provinces occupied; secondary allies do NOT annex land,
    // and player returns all occupied enemy & secondary-ally provinces safely.
    let lostCount = 0;
    const surrenderedKeptIds = new Set<string>();
    Object.values(nextTerritories).forEach((t) => {
      if (!t || !t.isOccupied) return;
      const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
      if (t.ownerId === enemyNationId && preOccOwner === playerNationId) {
        lostCount++;
        surrenderedKeptIds.add(t.id);
        nextTerritories[t.id] = {
          ...t,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          siege: null,
          assimilation: t.coreOwnerId === enemyNationId ? 100 : 25,
        };
      }
    });

    settleRemainingWarOccupationsAndSieges(
      nextTerritories,
      nextNations,
      playerSideIds,
      enemySideIds,
      surrenderedKeptIds
    );

    const indemnity = Math.round(Math.max(150, playerNation.treasury * 0.3));
    nextNations[playerNationId] = {
      ...nextNations[playerNationId],
      treasury: Math.max(0, nextNations[playerNationId].treasury - indemnity),
      stability: Math.max(15, nextNations[playerNationId].stability - 10),
    };
    nextNations[enemyNationId] = {
      ...nextNations[enemyNationId],
      treasury: nextNations[enemyNationId].treasury + indemnity,
    };

    applyCoalitionTruces(workingRelations, playerSideIds, enemySideIds, tick + PEACE_TRUCE_TICKS);

    const remainingWars = wars.filter((w) => w.id !== war.id);
    const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
      nextTerritories,
      playerSideIds,
      enemySideIds,
      remainingWars,
      movements,
      battles
    );

    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${playerNation.name} Ateşkes Şartlarını Kabul Etti`,
      `${playerNation.name}, ${enemy.name} karşısında teslim şartlarını kabul etti (${indemnity} Altın tazminat${lostCount > 0 ? `, ${lostCount} eyalet kaybı` : ''}).`,
      'PEACE'
    );

    evacuateInvalidStationedArmies({
      territories: nextTerritories,
      nations: nextNations,
      relations: workingRelations,
      wars: remainingWars,
    });

    return {
      nations: nextNations,
      territories: nextTerritories,
      relations: workingRelations,
      wars: remainingWars,
      ...(nextMovements ? { movements: nextMovements } : {}),
      ...(nextBattles ? { battles: nextBattles } : {}),
      newsEvents: nextNews,
      toast: `${enemy.name} ile teslim antlaşması imzalandı (-${indemnity} Altın).`,
    };
  }

  // 3. PEACE_DEMANDS (Savaş Puanı Bütçeli Barış Konferansı)
  // - Non-territorial demands require +25 effective war score
  // - ANY territory demand requires strictly >= 90% territory-based war balance score (`warBalanceScore >= 90`)
  if (effectivePeaceScore < 25 && !(budgetInfo.canDemandTerritory && (request.fullAnnexation || (request.demandedTerritoryIds?.length ?? 0) > 0))) {
    sound.playClick();
    return {
      toast: `Barış antlaşması imzalamak için Savaş Skorunda en az +25 önde olmalısınız (Mevcut: %${warBalanceScore}).`,
    };
  }
  const claimableMap = new Map<string, Territory>();
  for (const t of claimableEnemyProvinces) {
    claimableMap.set(t.id, t);
  }

  const demandedIds = request.fullAnnexation
    ? claimableEnemyProvinces.map((t) => t.id)
    : (request.demandedTerritoryIds || []).filter((id) => claimableMap.has(id));

  if (
    (demandedIds.length > 0 || Boolean(request.fullAnnexation)) &&
    !budgetInfo.canDemandTerritory
  ) {
    sound.playClick();
    return {
      toast: `Toprak talep edebilmek için alınan topraklara göre Savaş Skorunun en az %${PEACE_TERRITORY_DEMAND_MIN_SCORE} olması veya başkent ile ana karanın %75’inin kontrol edilmesi gerekir (Mevcut: %${warBalanceScore}).`,
    };
  }

  const isFullAnnex =
    claimableEnemyProvinces.length > 0 &&
    demandedIds.length === claimableEnemyProvinces.length;
  // True whole-nation annexation (every homeland province of the primary enemy), not just
  // "everything the junior partner personally occupied".
  const annexesWholeEnemyNation =
    isFullAnnex && demandedIds.length >= enemyTotalProvinceCount;

  // Hibrit Barış: huge (>32 province) empires can NEVER be swallowed in a single war - their
  // provinces are annexed in budget-sized chunks (2-3 wars) instead of ~10 nibbled wars.
  if (
    annexesWholeEnemyNation &&
    enemyTotalProvinceCount > HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES
  ) {
    sound.playClick();
    return {
      toast: `${enemy.name} ${enemyTotalProvinceCount} iledir; yalnızca ${HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES} ile kadar olan devletler tek savaşta komple ilhak edilebilir. Büyük imparatorlukların toprakları parça parça (Barış Puanı bütçesiyle) alınır.`,
    };
  }

  const victorProvinceCount = Object.values(territories).filter(
    (t) =>
      t &&
      ((t.ownerId === playerNationId && !t.isOccupied) ||
        (t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId))
  ).length;

  let territoryPointCost = 0;
  for (const id of demandedIds) {
    const terr = claimableMap.get(id)!;
    const isOccupiedByUs =
      playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
    territoryPointCost += calculateProvincePeaceScoreCost(
      terr,
      enemy,
      isOccupiedByUs,
      {
        victorNation: nations[playerNationId],
        victorProvinceCount,
        defeatedProvinceCount: claimableEnemyProvinces.length,
      }
    );
  }

  const remainingEnemyCount = Math.max(
    0,
    claimableEnemyProvinces.length - demandedIds.length
  );
  const wantVassal =
    Boolean(request.demandVassal || request.vassalizeEnemy) && !isFullAnnex;
  const vassalCost =
    wantVassal && remainingEnemyCount > 0
      ? remainingEnemyCount <= 3
        ? 35
        : remainingEnemyCount <= 7
        ? 50
        : remainingEnemyCount <= 11
        ? 78
        : 115
      : 0;
  const tributeCost = request.demandTribute ? 20 : 0;
  const reparationsCost = request.demandReparations ? 15 : 0;

  const totalCost =
    territoryPointCost + vassalCost + tributeCost + reparationsCost;

  if (totalCost <= 0) {
    sound.playClick();
    return {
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
    !request.demandReparations;

  if (!unconditionalFullAnnex && totalCost > availableBudget) {
    sound.playClick();
    return {
      toast: `Barış Puanı Bütçesi Aşıldı! Seçilen talepler ${totalCost} Puan tutuyor ancak mevcut bütçeniz ${availableBudget} Puan (Kapasite: ${maxBudgetCapacity}).`,
    };
  }

  sound.playTreaty();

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
          unrest: isAllyCore ? Math.max(0, t.unrest - 10) : Math.min(70, t.unrest + 18),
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
    demandedSet
  );

  const stillOwnedByEnemy = Object.values(nextTerritories).filter(
    (t) => t && t.ownerId === enemyNationId
  );
  const stillOccupiedByOthers = Object.values(nextTerritories).some((t) =>
    t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === enemyNationId
  );
  const fullAnnexationAchieved = stillOwnedByEnemy.length === 0 && !stillOccupiedByOthers;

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
    if (fullAnnexationAchieved) {
      clauseLabels.push(`Komple İlhak (${demandedIds.length} Şehir)`);
    } else if (allyGrantedCount > 0) {
      clauseLabels.push(
        `${playerDemandedIds.length} Şehir Sana · ${allyGrantedCount} Şehir Müttefike`
      );
    } else {
      clauseLabels.push(`${demandedIds.length} Şehir İlhakı`);
    }
  }

  if (wantVassal && !fullAnnexationAchieved) {
    updatedEnemy = {
      ...updatedEnemy,
      vassalOf: playerNationId,
    };
    clauseLabels.push('Vasallaştırma');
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
    const repGold = Math.min(
      Math.max(0, updatedEnemy.treasury),
      1100,
      Math.max(350, Math.round(updatedEnemy.treasury * 0.45))
    );
    updatedPlayer = {
      ...updatedPlayer,
      treasury: updatedPlayer.treasury + repGold,
    };
    updatedEnemy = {
      ...updatedEnemy,
      treasury: updatedEnemy.treasury - repGold,
    };
    clauseLabels.push(`Tazminat (+${repGold} Altın)`);
  }

  const aeCalc = calculateProjectedPeaceAE({
    territories: nextTerritories,
    demandedTerritoryIds: playerDemandedIds,
    isFullAnnex: fullAnnexationAchieved && playerDemandedIds.length > 0,
    demandVassal: wantVassal,
    conquerorNation: updatedPlayer,
    isDefensiveWar: isDefensivePeaceWinner(war, playerNationId),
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

  applyCoalitionTruces(workingRelations, playerSideIds, enemySideIds, tick + PEACE_TRUCE_TICKS);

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
  nextNews = prependNews(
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
  });

  const nonCorePlayerConquered = playerDemandedIds.filter((id) => {
    const t = nextTerritories[id];
    return Boolean(t && t.ownerId === playerNationId && (t.assimilation ?? 100) < 100);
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

