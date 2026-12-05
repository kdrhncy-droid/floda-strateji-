import {
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  TacticalBattleState,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import {
  getOrCreateRelation,
  purgeEliminatedNationDiplomacy,
  relationKey,
} from '../core/diplomacyHelpers';
import { adjustAggressiveExpansionGain } from '../simulationEngine';
import { autoResolveTacticalBattle } from '../tacticalBattleEngine';
import { scaleUnits } from '../core/unitHelpers';
import { appendOwnArmyStackToTerritory, markBattleSurvivorsForRecovery, fitUnitsToTargetTroops } from '../core/separateArmiesHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  createRetreatMovement,
  findRetreatDestination,
} from '../core/armyRetreatHelpers';
import {
  DomainActionPatch,
  prependNews,
} from './diplomacyActionHelpers';

export function resolveTacticalBattleOutcomeDomain(params: {
  finalBattle: TacticalBattleState;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  /** Active army movements so a beaten attacker can be spawned as a visible retreating stack. */
  movements?: ArmyMovement[];
}): DomainActionPatch {
  const {
    finalBattle,
    playerNationId,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    newsEvents,
    movements = [],
  } = params;

  let outcome = finalBattle.outcome;
  if (!outcome) {
    const auto = autoResolveTacticalBattle(
      finalBattle,
      finalBattle.attackerNationId === playerNationId,
      nations[finalBattle.attackerNationId],
      nations[finalBattle.defenderNationId]
    );
    outcome = auto.outcome;
  }
  if (!outcome) return {};

  const winnerId = outcome.winnerId;
  const isAttackerWinner = outcome.territoryConquered;

  const nextTerrs = { ...territories };
  const nextNations = { ...nations };
  const cur = nextTerrs[finalBattle.territoryId];
  let nextMovements: ArmyMovement[] | undefined;

  if (cur) {
    if (isAttackerWinner) {
      const previousOwnerId = cur.ownerId;
      const defenders = Math.max(0, outcome.defenderSurvivingTroops);
      if (defenders > 0 && previousOwnerId === finalBattle.defenderNationId) {
        const retreatDest = findRetreatDestination({ ownerId: previousOwnerId,
          territories: { ...nextTerrs, [cur.id]: { ...cur, isOccupied: true } },
          nation: nextNations[previousOwnerId], battleTerritoryId: cur.id });
        const retreat = retreatDest && createRetreatMovement({
          beaten: { ownerId: previousOwnerId, troops: defenders,
            units: fitUnitsToTargetTroops(finalBattle.defenderUnits, defenders),
            originalTroops: Math.max(defenders, finalBattle.defenderMaxTroops) },
          destination: retreatDest, fromTerritoryId: cur.id, id: `mv_retreat_tac_def_${tick}_${finalBattle.battleId}`,
          territories: nextTerrs,
        });
        if (retreat) nextMovements = [...movements, retreat];
      }
      const coreId = cur.isOccupied
        ? cur.occupiedFromId ?? cur.coreOwnerId
        : null;
      const allyBeneficiary =
        coreId &&
        coreId !== finalBattle.attackerNationId &&
        coreId !== previousOwnerId &&
        nextNations[coreId] &&
        (nextNations[coreId].vassalOf === finalBattle.attackerNationId ||
          nextNations[finalBattle.attackerNationId]?.vassalOf === coreId ||
          wars.some(
            (w) =>
              (w.attackers.includes(finalBattle.attackerNationId) &&
                w.attackers.includes(coreId)) ||
              (w.defenders.includes(finalBattle.attackerNationId) &&
                w.defenders.includes(coreId))
          ))
          ? coreId
          : null;

      if (allyBeneficiary) {
        const allyNation = nextNations[allyBeneficiary];
        const allyWasEliminated = Boolean(allyNation?.isEliminated);
        if (allyNation && allyWasEliminated) {
          nextNations[allyBeneficiary] = {
            ...allyNation,
            isEliminated: false,
            capitalTerritoryId: finalBattle.territoryId,
          };
        }
        nextTerrs[finalBattle.territoryId] = {
          ...cur,
          ownerId: allyBeneficiary,
          isCapital: allyWasEliminated || allyNation?.capitalTerritoryId === finalBattle.territoryId,
          garrison: 1200,
          ownArmies: undefined,
          units: { infantry: 1000, armor: 200, airDrone: 0 },
          unrest: Math.max(0, cur.unrest - 15),
          assimilation: 100,
          isAssimilating: false,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          castleWallHp: finalBattle.castleWallHp,
        };
        const surviving = Math.max(0, outcome.attackerSurvivingTroops);
        const returnNeighborId = cur.neighbors.find(
          (nId) => nextTerrs[nId]?.ownerId === finalBattle.attackerNationId
        );
        const capId = nextNations[finalBattle.attackerNationId]?.capitalTerritoryId;
        const returnDestId =
          returnNeighborId ||
          (capId && nextTerrs[capId]?.ownerId === finalBattle.attackerNationId ? capId : null);
        if (returnDestId && nextTerrs[returnDestId]) {
          const rd = nextTerrs[returnDestId];
          nextTerrs[returnDestId] = appendOwnArmyStackToTerritory(rd, {
            troops: surviving, units: fitUnitsToTargetTroops(finalBattle.attackerUnits, surviving),
            recoverTargetTroops: Math.min(1000, finalBattle.attackerMaxTroops),
          });
        }
      } else {
        const preOccOwnerId =
          cur.isOccupied && cur.occupiedFromId
            ? cur.occupiedFromId
            : previousOwnerId;
        const isCoreForConqueror = cur.coreOwnerId === finalBattle.attackerNationId;
        const isRightfulOwner =
          (Boolean(cur.isOccupied) &&
            (preOccOwnerId === finalBattle.attackerNationId || isCoreForConqueror)) ||
          (Boolean(cur.rebelHeld) && previousOwnerId === finalBattle.attackerNationId) ||
          cur.rebelledFromOwnerId === finalBattle.attackerNationId;
        const conqueredGarrison = Math.max(0, outcome.attackerSurvivingTroops);
        const conqueredUnits = fitUnitsToTargetTroops(finalBattle.attackerUnits, conqueredGarrison);
        nextTerrs[finalBattle.territoryId] = {
          ...cur,
          ownerId: finalBattle.attackerNationId,
          isCapital: false,
          fiefLordId: undefined,
          constructionQueue: [],
          recruitmentQueue: [],
          missionary: null,
          siege: null,
          stationedArmies: undefined,
          garrison: conqueredGarrison,
          ownArmies: conqueredGarrison > 0 && conqueredGarrison < Math.min(1000, finalBattle.attackerMaxTroops)
            ? [{ id: `arm_${cur.id}_tactical`, troops: conqueredGarrison,
                units: conqueredUnits,
                recoverTargetTroops: Math.min(1000, finalBattle.attackerMaxTroops) }]
            : undefined,
          units: conqueredUnits,
          unrest: isRightfulOwner ? Math.max(0, cur.unrest - 10) : Math.min(80, cur.unrest + 25),
          assimilation: isCoreForConqueror ? 100 : isRightfulOwner ? Math.max(30, cur.assimilation ?? 45) : 25,
          isAssimilating: false,
          isOccupied: !isRightfulOwner,
          occupiedById: isRightfulOwner ? undefined : finalBattle.attackerNationId,
          occupiedFromId: isRightfulOwner ? undefined : preOccOwnerId,
          rebelledFromOwnerId: isRightfulOwner ? undefined : cur.rebelledFromOwnerId,
          castleWallHp: finalBattle.castleWallHp,
        };
      }

      // Check if defender lost its capital or its last territory
      const remainingDefProvs = Object.values(nextTerrs).filter(
        (t) => t && t.ownerId === previousOwnerId
      );
      const prevDefNation = nextNations[previousOwnerId];
      if (prevDefNation) {
        if (remainingDefProvs.length === 0) {
          const matchingWars = wars.filter(
            (w) =>
              (w.attackers.includes(finalBattle.attackerNationId) &&
                w.defenders.includes(previousOwnerId)) ||
              (w.defenders.includes(finalBattle.attackerNationId) &&
                w.attackers.includes(previousOwnerId))
          );
          const hasOccupiedHomelandLeft = Object.values(nextTerrs).some(
            (t) =>
              t &&
              t.isOccupied &&
              (t.occupiedFromId ?? t.coreOwnerId) === previousOwnerId
          );
          const onlyRebellionWars =
            matchingWars.length > 0 &&
            matchingWars.every((w) => Boolean(w.isRebellionWar)) &&
            !hasOccupiedHomelandLeft;

          if (matchingWars.length === 0 || onlyRebellionWars) {
            nextNations[previousOwnerId] = {
              ...prevDefNation,
              isEliminated: true,
              vassalOf: null,
            };
          }
        } else if (prevDefNation.capitalTerritoryId === finalBattle.territoryId) {
          const newCap = remainingDefProvs[0];
          nextNations[previousOwnerId] = {
            ...prevDefNation,
            capitalTerritoryId: newCap.id,
          };
          nextTerrs[newCap.id] = {
            ...newCap,
            isCapital: true,
          };
        }
      }
    } else {
      const defSurvivors = Math.max(0, outcome.defenderSurvivingTroops);
      nextTerrs[finalBattle.territoryId] = markBattleSurvivorsForRecovery({
        ...cur,
        garrison: defSurvivors,
        units: scaleUnits(cur.units, defSurvivors / Math.max(1, cur.garrison)),
        castleWallHp: finalBattle.castleWallHp,
      }, finalBattle.defenderMaxTroops);

      // The reported survivors retreat as a visible stack, without an extra post-battle loss.
      const originalTroops = Math.max(
        0,
        finalBattle.attackerMaxTroops || outcome.attackerSurvivingTroops
      );
      const retreatTroops = Math.max(0, outcome.attackerSurvivingTroops);
      if (retreatTroops >= RETREAT_MIN_SURVIVORS) {
        const retreatDest = findRetreatDestination({
          ownerId: finalBattle.attackerNationId,
          territories: nextTerrs,
          nation: nextNations[finalBattle.attackerNationId],
          fromTerritoryId: cur.id,
          battleTerritoryId: cur.id,
        });
        const retreatMv = retreatDest
          ? createRetreatMovement({
              beaten: {
                ownerId: finalBattle.attackerNationId,
                troops: retreatTroops,
                units: fitUnitsToTargetTroops(finalBattle.attackerUnits, retreatTroops),
                originalTroops,
              },
              destination: retreatDest,
              fromTerritoryId: cur.id,
              id: `mv_retreat_tac_${tick}_${finalBattle.battleId}`,
              territories: nextTerrs,
            })
          : null;
        if (retreatMv) {
          nextMovements = [...movements, retreatMv];
        }
      }
    }
  }

  const defenderRemainingCount = Object.values(nextTerrs).filter(
    (t) => t && t.ownerId === finalBattle.defenderNationId
  ).length;

  const nextWars = wars.map((w) => {
    const involvesBoth =
      (w.attackers.includes(finalBattle.attackerNationId) &&
        w.defenders.includes(finalBattle.defenderNationId)) ||
      (w.attackers.includes(finalBattle.defenderNationId) &&
        w.defenders.includes(finalBattle.attackerNationId));
    if (!involvesBoth) return w;
    const isAttackerSide = w.attackers.includes(finalBattle.attackerNationId);
    const isPrimaryWarLeaderDefeated =
      isAttackerWinner &&
      defenderRemainingCount === 0 &&
      (finalBattle.defenderNationId === w.defenderId ||
        finalBattle.defenderNationId === w.attackerId);
    const baseDelta = isPrimaryWarLeaderDefeated
      ? 200
      : isAttackerWinner
      ? 28
      : -28;
    const scoreDelta = baseDelta * (isAttackerSide ? 1 : -1);
    const maxClamp = isPrimaryWarLeaderDefeated ? 100 : 99;
    const minClamp = isPrimaryWarLeaderDefeated ? -100 : -99;

    return {
      ...w,
      attackerWarScore: Math.max(
        minClamp,
        Math.min(maxClamp, w.attackerWarScore + scoreDelta)
      ),
      casualtiesAttacker: w.casualtiesAttacker + outcome!.attackerTotalLosses,
      casualtiesDefender: w.casualtiesDefender + outcome!.defenderTotalLosses,
    };
  });

  if (nextNations[winnerId]) {
    let wNat: Nation = {
      ...nextNations[winnerId],
      researchPoints: Number(
        (nextNations[winnerId].researchPoints + outcome.earnedResearch).toFixed(1)
      ),
      clanInfluence: Math.min(
        999,
        (nextNations[winnerId].clanInfluence ?? 120) + outcome.earnedInfluence
      ),
      aggressiveExpansion: isAttackerWinner
        ? Math.min(
            100,
            nextNations[winnerId].aggressiveExpansion +
              adjustAggressiveExpansionGain(nextNations[winnerId], 6)
          )
        : nextNations[winnerId].aggressiveExpansion,
    };
    nextNations[winnerId] = wNat;
  }

  const winnerNation = nextNations[winnerId];
  let nextNews = newsEvents;
  let toast: string;

  const soundCue = winnerId === playerNationId ? 'victory' : 'defeat';
  if (winnerId === playerNationId) {
    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${finalBattle.territoryName} Muharebesi Zaferi`,
      `${winnerNation?.name} orduları ${finalBattle.territoryName} mevkiinde zafer kazandı (+${outcome.earnedResearch} Araştırma, +${outcome.earnedInfluence} Nüfuz).`,
      'WAR'
    );
    toast = `${finalBattle.territoryName} muharebesi kazanıldı (+${outcome.earnedResearch} Araştırma)`;
  } else {
    nextNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      `${finalBattle.territoryName} Cephesinde Ricat`,
      `${finalBattle.territoryName} muharebesi kaybedildi, birlikler sınır hattına çekildi.`,
      'WAR'
    );
    toast = `${finalBattle.territoryName} muharebesi kaybedildi`;
  }

  let cleanedWars = nextWars.filter((w) => {
    if (!w.isRebellionWar) return true;
    const defElim = Boolean(nextNations[w.defenderId]?.isEliminated);
    const attElim = Boolean(nextNations[w.attackerId]?.isEliminated);
    return !defElim && !attElim;
  });
  let nextRelations = relations;
  if (
    relations &&
    nextNations[finalBattle.defenderNationId]?.isEliminated &&
    !nations[finalBattle.defenderNationId]?.isEliminated
  ) {
    const purged = purgeEliminatedNationDiplomacy({
      eliminatedNationId: finalBattle.defenderNationId,
      nations: nextNations,
      relations,
      wars: cleanedWars,
    });
    Object.assign(nextNations, purged.nations);
    nextRelations = purged.relations;
    if (purged.wars) cleanedWars = purged.wars;
  }

  return {
    soundCue,
    territories: nextTerrs,
    wars: cleanedWars,
    nations: nextNations,
    ...(nextRelations ? { relations: nextRelations } : {}),
    ...(nextMovements ? { movements: nextMovements } : {}),
    newsEvents: nextNews,
    toast,
  };
}

export function callAllyToWarDomain(params: {
  warId: string;
  allyNationId: string;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
}): DomainActionPatch {
  const {
    warId,
    allyNationId,
    playerNationId,
    tick,
    gameMode,
    nations,
    relations,
    wars,
    newsEvents,
  } = params;

  const war = wars.find((w) => w.id === warId);
  const playerNation = nations[playerNationId];
  const ally = nations[allyNationId];
  if (!war || !playerNation || !ally || ally.isEliminated) return {};

  const isPlayerAttacker =
    war.attackerId === playerNationId || war.attackers.includes(playerNationId);
  const ourSide = isPlayerAttacker ? war.attackers : war.defenders;
  const enemySide = isPlayerAttacker ? war.defenders : war.attackers;

  if (ourSide.includes(allyNationId) || enemySide.includes(allyNationId)) {
    return {
      toast: `${ally.name} zaten bu savaşta yer alıyor.`,
    };
  }

  const rel = getOrCreateRelation(relations, playerNationId, allyNationId);
  const isAlliedOrVassal =
    rel.isAllied ||
    Boolean(rel.allianceType) ||
    ally.vassalOf === playerNationId;
  if (!isAlliedOrVassal) {
    return {
      toast: `${ally.name} ile aktif bir ittifak veya paktınız bulunmuyor.`,
    };
  }

  if (enemySide.some(id => getOrCreateRelation(relations, allyNationId, id).truceUntilTick > tick)) {
    return { toast: `${ally.name} karşı tarafla ateşkes yaptığı için savaşa katılamaz.` };
  }

  const nextWars = wars.map((w) => {
    if (w.id !== warId) return w;
    return isPlayerAttacker
      ? { ...w, attackers: [...w.attackers, allyNationId] }
      : { ...w, defenders: [...w.defenders, allyNationId] };
  });

  const enemyLeadId = isPlayerAttacker ? war.defenderId : war.attackerId;
  const enemyLead = nations[enemyLeadId];
  const nextRelations = { ...relations };
  for (const enemyId of enemySide) {
    const k = relationKey(allyNationId, enemyId);
    const curRel = getOrCreateRelation(nextRelations, allyNationId, enemyId);
    nextRelations[k] = {
      ...curRel,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      score: Math.min(curRel.score, -65),
    };
  }

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${ally.name} Savaşa Katıldı`,
    `${ally.name}, müttefiki ${playerNation.name} çağrısına uyarak ${enemyLead?.name || 'karşı koalisyon'} cephesine karşı savaşa girdi.`,
    'WAR'
  );

  return {
    soundCue: 'warHorn',
    wars: nextWars,
    relations: nextRelations,
    newsEvents: nextNews,
    toast: `Müttefikimiz ${ally.name} savaşa katıldı!`,
  };
}
