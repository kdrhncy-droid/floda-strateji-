import {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  PostPeaceAssimilationPrompt,
  Territory,
} from '../../types/game';
import {
  applyConquestDiplomaticPenalty,
  calculateProjectedPeaceAE,
  purgeEliminatedNationDiplomacy,
} from '../core/diplomacyHelpers';
import { resolveNationAiPersonality } from '../seasonSupplyAndAiProfile';
import { getOrCreateRelation } from '../simulationEngine';
import { relationKey } from '../worldBuilder';
import { AiTurnResult } from './aiSharedUtils';

/**
 * Step 0: Evaluates AI War Leader peace settlements (both pure AI-vs-AI wars AND
 * coalition wars led by AI war leaders where the player joined as a junior ally)
 * so allied wars conclude naturally and award conquered territories to their rightful conquerors.
 */
export function evaluateAiVsAiPeaceSettlement(params: {
  actorId: string;
  playerNationId: string;
  nextTick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): AiTurnResult | null {
  const {
    actorId,
    playerNationId,
    nextTick,
    nations,
    territories,
    relations,
    wars,
  } = params;

  const aiLedWar = wars.find((w) => {
    const actorIsWarLeader =
      w.attackerId === actorId ||
      w.defenderId === actorId ||
      ((w.attackers.includes(actorId) || w.defenders.includes(actorId)) &&
        w.attackerId !== playerNationId &&
        w.defenderId !== playerNationId);
    if (!actorIsWarLeader) return false;
    // Never settle a war where the player IS one of the primary war leaders!
    if (w.attackerId === playerNationId || w.defenderId === playerNationId) {
      return false;
    }
    return true;
  });

  if (!aiLedWar) return null;

  const warDuration = nextTick - aiLedWar.startedTick;
  const absScore = Math.abs(aiLedWar.attackerWarScore);
  const isDecisive =
    (warDuration >= 40 && absScore >= 45) ||
    (warDuration >= 95 && absScore >= 25);
  const isExhaustedStalemate = warDuration >= 130 && absScore < 25;

  if (!isDecisive && !isExhaustedStalemate) return null;

  const nextWars = wars.filter((w) => w.id !== aiLedWar.id);
  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  const attSideIds = new Set<string>([
    aiLedWar.attackerId,
    ...aiLedWar.attackers,
  ]);
  const defSideIds = new Set<string>([
    aiLedWar.defenderId,
    ...aiLedWar.defenders,
  ]);
  for (const aId of attSideIds) {
    for (const dId of defSideIds) {
      if (!aId || !dId || aId === dId) continue;
      const tKey = relationKey(aId, dId);
      const exRel = getOrCreateRelation(nextRelations, aId, dId);
      nextRelations[tKey] = {
        ...exRel,
        truceUntilTick: Math.max(exRel.truceUntilTick || 0, nextTick + 140),
      };
    }
  }

  const attNation = nations[aiLedWar.attackerId];
  const defNation = nations[aiLedWar.defenderId];

  if (isDecisive && attNation && defNation) {
    const attackerWon = aiLedWar.attackerWarScore >= 0;
    const winner = attackerWon ? attNation : defNation;
    const loser = attackerWon ? defNation : attNation;
    const winningSideIds = attackerWon ? attSideIds : defSideIds;
    const indemnity = Math.min(
      Math.max(120, Math.round(loser.treasury * 0.35)),
      650
    );

    // Smart AE-aware peace demands: ONLY true provinces of `loser` (never allied cities temporarily occupied by `loser`!)
    let peaceTerritories: Record<string, Territory> | undefined;
    const demandedIds: string[] = [];
    const winnerPersonality = resolveNationAiPersonality(winner, territories);
    const recklessOverreach =
      winnerPersonality === 'CONQUEROR' &&
      (nextTick + winner.id.charCodeAt(0)) % 7 === 0;
    const maxDesiredAE = recklessOverreach ? 105 : 94;

    const loserOwnedProvs = Object.values(territories).filter(
      (t) => t && !t.isOccupied && t.ownerId === loser.id
    );
    const occupiedFromLoserByWinnerSide = Object.values(territories).filter(
      (t) =>
        t &&
        winningSideIds.has(t.ownerId) &&
        t.isOccupied &&
        (t.occupiedFromId ?? t.coreOwnerId) === loser.id
    );

    const candidatePool: Territory[] = [
      ...occupiedFromLoserByWinnerSide.filter((t) => t.ownerId === winner.id),
      ...occupiedFromLoserByWinnerSide.filter((t) => t.ownerId !== winner.id),
      ...loserOwnedProvs.filter((t) =>
        t.neighbors.some(
          (nId) =>
            territories[nId]?.ownerId === winner.id &&
            !territories[nId]?.isOccupied
        )
      ),
      ...loserOwnedProvs.filter(
        (t) =>
          !t.neighbors.some(
            (nId) =>
              territories[nId]?.ownerId === winner.id &&
              !territories[nId]?.isOccupied
          )
      ),
    ];
    const uniqueCandidates: Territory[] = [];
    const seenCand = new Set<string>();
    for (const c of candidatePool) {
      if (!seenCand.has(c.id)) {
        seenCand.add(c.id);
        uniqueCandidates.push(c);
      }
    }

    const maxProvsByScore =
      absScore >= 95
        ? uniqueCandidates.length
        : absScore >= 70
        ? Math.min(4, uniqueCandidates.length)
        : absScore >= 50
        ? Math.min(2, uniqueCandidates.length)
        : 1;

    if (absScore >= 45 && uniqueCandidates.length > 0) {
      for (const cand of uniqueCandidates) {
        if (demandedIds.length >= maxProvsByScore) break;
        const trialIds = [...demandedIds, cand.id];
        const trialFullAnnex = trialIds.length >= uniqueCandidates.length;
        const aeTrial = calculateProjectedPeaceAE({
          territories,
          demandedTerritoryIds: trialIds,
          isFullAnnex: trialFullAnnex,
          conquerorNation: winner,
        });
        if (
          aeTrial.projectedTotal <= maxDesiredAE ||
          (demandedIds.length === 0 && recklessOverreach)
        ) {
          demandedIds.push(cand.id);
        } else {
          break;
        }
      }
    }

    const demandedSet = new Set(demandedIds);
    const isFullAnnex =
      uniqueCandidates.length > 0 &&
      demandedIds.length >= uniqueCandidates.length;
    const workingTerrs: Record<string, Territory> = { ...territories };
    let terrsChanged = false;
    const playerGainedNonCoreIds: string[] = [];

    for (const dId of demandedIds) {
      const prov = workingTerrs[dId];
      if (!prov) continue;
      // Award each demanded province to the winning-side member who occupied it, or to the AI war leader `winner.id`!
      const recipientId =
        prov.isOccupied && winningSideIds.has(prov.ownerId)
          ? prov.ownerId
          : winner.id;
      const isCoreForRecipient = prov.coreOwnerId === recipientId;
      workingTerrs[dId] = {
        ...prov,
        ownerId: recipientId,
        isCapital: false,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelledFromOwnerId: undefined,
        siege: undefined,
        assimilation: isCoreForRecipient ? 100 : 25,
        isAssimilating: false,
        unrest: isCoreForRecipient
          ? Math.max(0, (prov.unrest || 10) - 10)
          : Math.min(65, (prov.unrest || 15) + 20),
        garrison: Math.max(2500, prov.garrison),
      };
      if (recipientId === playerNationId && !isCoreForRecipient) {
        playerGainedNonCoreIds.push(dId);
      }
      terrsChanged = true;
    }

    const allWarSideIds = new Set<string>([...attSideIds, ...defSideIds]);
    for (const [tId, prov] of Object.entries(workingTerrs)) {
      if (!prov || demandedSet.has(tId)) continue;
      const rightfulOwner = prov.occupiedFromId ?? prov.coreOwnerId;
      const isOccupiedBetweenSides =
        prov.isOccupied &&
        rightfulOwner &&
        allWarSideIds.has(prov.ownerId) &&
        allWarSideIds.has(rightfulOwner);
      const hasWarSiege =
        prov.siege &&
        allWarSideIds.has(prov.ownerId) &&
        allWarSideIds.has(prov.siege.attackerId);
      if (isOccupiedBetweenSides && rightfulOwner) {
        const occupierId = prov.ownerId;
        const evacTroops = Math.max(0, prov.garrison || 0);
        if (evacTroops > 0 && occupierId !== rightfulOwner) {
          const occupierHome = Object.values(workingTerrs).find(
            (ht) =>
              ht &&
              ht.id !== tId &&
              ht.ownerId === occupierId &&
              !ht.isOccupied
          );
          if (occupierHome) {
            workingTerrs[occupierHome.id] = {
              ...occupierHome,
              garrison: occupierHome.garrison + evacTroops,
              units: {
                infantry:
                  (occupierHome.units?.infantry ?? occupierHome.garrison) +
                  (prov.units?.infantry ?? evacTroops),
                armor:
                  (occupierHome.units?.armor ?? 0) + (prov.units?.armor ?? 0),
                airDrone:
                  (occupierHome.units?.airDrone ?? 0) +
                  (prov.units?.airDrone ?? 0),
              },
            };
          }
        }
        workingTerrs[tId] = {
          ...prov,
          ownerId: rightfulOwner,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          siege: undefined,
          garrison: 1200,
          units: { infantry: 1200, armor: 0, airDrone: 0 },
        };
        terrsChanged = true;
      } else if (hasWarSiege) {
        workingTerrs[tId] = {
          ...prov,
          siege: undefined,
        };
        terrsChanged = true;
      }
    }

    if (terrsChanged) {
      peaceTerritories = workingTerrs;
    }

    const winnerDemandedIds = demandedIds.filter(
      (id) => workingTerrs[id]?.ownerId === winner.id
    );
    const aeResult = calculateProjectedPeaceAE({
      territories: workingTerrs,
      demandedTerritoryIds: winnerDemandedIds,
      isFullAnnex,
      conquerorNation: winner,
    });

    const stillOwnedByLoser = Object.values(workingTerrs).filter(
      (t) => t && t.ownerId === loser.id
    );
    const loserEliminated = stillOwnedByLoser.length === 0;
    let loserCapId = loser.capitalTerritoryId;
    if (
      !loserEliminated &&
      workingTerrs[loserCapId]?.ownerId !== loser.id &&
      stillOwnedByLoser[0]
    ) {
      loserCapId = stillOwnedByLoser[0].id;
      workingTerrs[loserCapId] = {
        ...stillOwnedByLoser[0],
        isCapital: true,
      };
      peaceTerritories = workingTerrs;
    }

    let nextNats: Record<string, Nation> = {
      ...nations,
      [winner.id]: {
        ...winner,
        treasury: winner.treasury + indemnity,
        stability: Math.min(100, winner.stability + 4),
        aggressiveExpansion: aeResult.projectedTotal,
      },
      [loser.id]: {
        ...loser,
        isEliminated: loserEliminated,
        capitalTerritoryId: loserCapId,
        treasury: Math.max(0, loser.treasury - indemnity),
        aggressiveExpansion: Math.max(0, loser.aggressiveExpansion - 8),
      },
    };

    let finalRelations = nextRelations;
    if (winnerDemandedIds.length > 0) {
      const penalty = applyConquestDiplomaticPenalty({
        conquerorId: winner.id,
        victimId: loser.id,
        provincesTakenCount: winnerDemandedIds.length,
        isFullAnnexation: isFullAnnex,
        nations: nextNats,
        relations: nextRelations,
      });
      finalRelations = penalty.updatedRelations;
    }

    let finalWars = nextWars;
    if (loserEliminated) {
      const purged = purgeEliminatedNationDiplomacy({
        eliminatedNationId: loser.id,
        nations: nextNats,
        relations: finalRelations,
        wars: nextWars,
      });
      nextNats = purged.nations;
      finalRelations = purged.relations;
      if (purged.wars) finalWars = purged.wars;
    }

    const playerWasInWar =
      attSideIds.has(playerNationId) || defSideIds.has(playerNationId);
    const postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | undefined =
      playerGainedNonCoreIds.length > 0
        ? {
            id: `assim_prompt_${nextTick}_${loser.id}`,
            enemyName: loser.name,
            territoryIds: playerGainedNonCoreIds,
            territoryNames: playerGainedNonCoreIds
              .map((id) => workingTerrs[id]?.name)
              .filter((n): n is string => Boolean(n)),
            createdTick: nextTick,
          }
        : undefined;

    const annexedSummary =
      demandedIds.length > 0
        ? isFullAnnex
          ? `${loser.name} topraklarının tamamını (${demandedIds.length} eyalet)`
          : `${demandedIds.length} eyalet`
        : null;

    return {
      updatedNations: nextNats,
      updatedTerritories: peaceTerritories,
      updatedWars: finalWars,
      updatedRelations: finalRelations,
      ...(postPeaceAssimilationPrompt ? { postPeaceAssimilationPrompt } : {}),
      ...(playerWasInWar
        ? {
            playerAlert: `Savaş Lideri ${winner.name}, ${loser.name} ile barış antlaşması imzaladı!`,
          }
        : {}),
      newsItem: {
        title: `Barış Antlaşması: ${winner.name} Zaferi`,
        description: annexedSummary
          ? `${winner.name} ile ${loser.name} arasındaki savaş sona erdi; ${winner.name} koalisyonu ${annexedSummary} ve ${indemnity} Altın tazminat alarak ateşkes imzaladı.`
          : `${winner.name} ile ${loser.name} arasındaki savaş sona erdi; ${loser.name} ${indemnity} Altın savaş tazminatı ödeyerek ateşkes imzaladı.`,
        type: 'PEACE',
      },
    };
  }

  if (attNation && defNation) {
    // White Peace (Statüko Barışı): restore all occupied territories and clear active sieges between war sides
    const allWarSideIds = new Set<string>([...attSideIds, ...defSideIds]);
    let whitePeaceTerrs: Record<string, Territory> | undefined;
    for (const [tId, prov] of Object.entries(territories)) {
      if (!prov) continue;
      const rightfulOwner = prov.occupiedFromId ?? prov.coreOwnerId;
      const occupiedByWarSide =
        prov.isOccupied &&
        rightfulOwner &&
        allWarSideIds.has(prov.ownerId) &&
        allWarSideIds.has(rightfulOwner);
      const siegeByWarSide =
        prov.siege &&
        allWarSideIds.has(prov.ownerId) &&
        allWarSideIds.has(prov.siege.attackerId);
      if (occupiedByWarSide || siegeByWarSide) {
        if (!whitePeaceTerrs) whitePeaceTerrs = { ...territories };
        whitePeaceTerrs[tId] = {
          ...prov,
          ownerId:
            occupiedByWarSide && rightfulOwner ? rightfulOwner : prov.ownerId,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          siege: undefined,
        };
      }
    }
    const playerWasInWar =
      attSideIds.has(playerNationId) || defSideIds.has(playerNationId);
    return {
      updatedTerritories: whitePeaceTerrs,
      updatedWars: nextWars,
      updatedRelations: nextRelations,
      ...(playerWasInWar
        ? {
            playerAlert: `Savaş liderleri ${attNation.name} ve ${defNation.name} Statüko Barışı imzaladı.`,
          }
        : {}),
      newsItem: {
        title: `Statüko Barışı: ${attNation.name} - ${defNation.name}`,
        description: `Uzun süren yıpratma harbinin ardından ${attNation.name} ve ${defNation.name} sınırları koruyarak ateşkes imzaladı.`,
        type: 'PEACE',
      },
    };
  }

  return null;
}
