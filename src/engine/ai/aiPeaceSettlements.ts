import {
  ActiveBattle, ActiveWar, ArmyMovement, CampaignDifficulty, DiplomaticRelation, EnemyPeaceDictateOffer,
  GameModeId, Nation, PostPeaceAssimilationPrompt, Territory, WorldNewsEvent,
} from '../../types/game';
import { AiAggressivenessLevel } from '../gameSettings';
import { getRealisticGeopoliticsModifiers } from '../realisticGeopolitics';
import {
  applyConquestDiplomaticPenalty, calculateProjectedPeaceAE, isDefensivePeaceWinner,
  PEACE_TRUCE_TICKS, purgeEliminatedNationDiplomacy,
} from '../core/diplomacyHelpers';
import {
  collectConqueredNonCoreTerritoryIds,
  isCoalitionDefeatTarget,
  restoreCoalitionDefeatedBorders,
} from '../core/coalitionDefeatRestoration';
import {
  calculateProvincePeaceScoreCost, calculateWarPeaceBudget,
  HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES, PEACE_TERRITORY_DEMAND_MIN_SCORE, PEACE_WHITE_PEACE_MIN_SCORE,
} from '../actions/peaceBudgetCalculator';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import { resolveNationAiPersonality } from '../seasonSupplyAndAiProfile';
import { formatGameDate, getOrCreateRelation } from '../simulationEngine';
import { relationKey } from '../worldBuilder';
import { AiTurnResult } from './aiSharedUtils';
import {
  canFullAnnexTargetBySize, computeDictateTargetMaxProvs, countUnoccupiedOwnedProvinces,
  FULL_ANNEX_MIN_PROVINCE_RATIO, WW2_1934_PEACE_THRESHOLD_MULT,
} from './peaceGuardrails';
import { selectSmartAiPeaceTerritories } from './aiPeaceTerritorySelector';

export { canFullAnnexTargetBySize, FULL_ANNEX_MIN_PROVINCE_RATIO, WW2_1934_PEACE_THRESHOLD_MULT };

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
  /** Era context for the Hibrit Barış era/tech scaled peace budget capacity. */
  gameMode?: GameModeId;
  campaignDifficulty?: CampaignDifficulty;
  aiAggressiveness?: AiAggressivenessLevel;
}): AiTurnResult | null {
  const {
    actorId, playerNationId, nextTick, nations, territories, relations, wars,
    gameMode, campaignDifficulty, aiAggressiveness,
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
  const attBudget = calculateWarPeaceBudget(aiLedWar, aiLedWar.attackerId, territories, aiLedWar.defenderId, { nations, gameMode });
  const defBudget = calculateWarPeaceBudget(aiLedWar, aiLedWar.defenderId, territories, aiLedWar.attackerId, { nations, gameMode });
  const attTerrScore = attBudget.warBalanceScore;
  const defTerrScore = defBudget.warBalanceScore;
  const maxTerrScore = Math.max(attTerrScore, defTerrScore);
  const absScore = Math.max(Math.abs(aiLedWar.attackerWarScore), maxTerrScore);

  const realisticMods = getRealisticGeopoliticsModifiers(campaignDifficulty, aiAggressiveness);
  const eraThresholdMult = gameMode === 'WW2_1934' ? WW2_1934_PEACE_THRESHOLD_MULT : 1;
  const minWhitePeaceScore = Math.min(
    85,
    Math.round(PEACE_WHITE_PEACE_MIN_SCORE * eraThresholdMult) +
      Math.max(0, Math.round(realisticMods.peaceResistanceBonus * 0.5))
  );
  const decisiveScoreThreshold = Math.min(90, Math.round(45 * eraThresholdMult));

  // Strict >=25/100 White Peace rule (scaled 1.25x in WW2_1934 and higher in Realistic/Legendary)
  if (absScore < minWhitePeaceScore && !attBudget.capitalMainlandControlled && !defBudget.capitalMainlandControlled) {
    return null;
  }

  const isDecisive =
    (warDuration >= 40 && (attBudget.canDemandTerritory || defBudget.canDemandTerritory)) ||
    (warDuration >= 40 && absScore >= decisiveScoreThreshold) ||
    (warDuration >= 95 && absScore >= minWhitePeaceScore);
  const isExhaustedStalemate =
    warDuration >= 130 && absScore >= minWhitePeaceScore;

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
        truceUntilTick: Math.max(exRel.truceUntilTick || 0, nextTick + PEACE_TRUCE_TICKS),
      };
    }
  }

  const attNation = nations[aiLedWar.attackerId];
  const defNation = nations[aiLedWar.defenderId];

  if (isDecisive && attNation && defNation) {
    const attackerWon = attBudget.canDemandTerritory !== defBudget.canDemandTerritory
      ? attBudget.canDemandTerritory : aiLedWar.attackerWarScore >= 0;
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

    // `uniqueCandidates` == every homeland province the loser still holds (occupied or not),
    // so its length is the loser's total province count for the Hibrit Barış rules.
    const loserTotalProvinces = Object.values(territories).filter((t) =>
      (!t.isOccupied && t.ownerId === loser.id) || (t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === loser.id)
    ).length;
    const winnerBudgetInfo = calculateWarPeaceBudget(
      aiLedWar,
      winner.id,
      territories,
      loser.id,
      { nations, gameMode }
    );
    const winnerTerrBalance = winnerBudgetInfo.warBalanceScore;
    if (winnerBudgetInfo.capitalMainlandControlled && winnerTerrBalance < PEACE_TERRITORY_DEMAND_MIN_SCORE) {
      const homelandIds = new Set(winnerBudgetInfo.enemyMainlandTerritoryIds);
      for (let i = uniqueCandidates.length - 1; i >= 0; i--) {
        if (!homelandIds.has(uniqueCandidates[i].id)) uniqueCandidates.splice(i, 1);
      }
    }

    const winnerProvCount = countUnoccupiedOwnedProvinces(territories, winner.id);

    // Hibrit Barış + §4.5 tam ilhak kalkanı: at 100% occupation the AI may swallow a <=32-province
    // nation whole ONLY when the victor holds >= 2x the target's provinces (micro-states <=1 prov exempt).
    const aiMayFullAnnex =
      winnerBudgetInfo.canFullAnnexUnconditionally &&
      loserTotalProvinces <= HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES &&
      canFullAnnexTargetBySize(winnerProvCount, loserTotalProvinces);
    const maxProvsByScore =
      winnerTerrBalance >= 95
        ? aiMayFullAnnex
          ? uniqueCandidates.length
          : Math.max(1, Math.min(uniqueCandidates.length - 1, Math.floor(uniqueCandidates.length * 0.6)))
        : winnerBudgetInfo.canDemandTerritory
        ? Math.min(6, uniqueCandidates.length)
        : 0;

    const availablePeaceBudget =
      winnerBudgetInfo.canDemandTerritory
        ? winnerBudgetInfo.availableBudget
        : 0;
    let spentPeaceScore = 0;

    // Strict 90% territory rule: NO nation (AI or player) may annex territory below 90% occupied balance.
    // Pick contiguous, border-connected provinces via frontier expansion instead of arbitrary map order.
    if (
      winnerBudgetInfo.canDemandTerritory &&
      uniqueCandidates.length > 0 &&
      maxProvsByScore > 0
    ) {
      const effectiveMax =
        !aiMayFullAnnex && loserTotalProvinces > 1
          ? Math.min(maxProvsByScore, loserTotalProvinces - 1)
          : maxProvsByScore;
      const picked = selectSmartAiPeaceTerritories({
        winnerId: winner.id,
        loserId: loser.id,
        loserCapitalId: aiLedWar.originalCapitalIds?.[loser.id] ?? loser.capitalTerritoryId,
        territories,
        candidates: uniqueCandidates,
        maxProvinces: effectiveMax,
        allowFullAnnex: aiMayFullAnnex,
        canPickCandidate: (cand, alreadyPickedIds) => {
          const isOccByWinnerSide =
            Boolean(cand.isOccupied) && winningSideIds.has(cand.ownerId);
          const provPeaceCost = calculateProvincePeaceScoreCost(
            cand,
            loser,
            isOccByWinnerSide,
            {
              victorNation: winner,
              victorProvinceCount: Math.max(1, winnerProvCount),
              defeatedProvinceCount: Math.max(1, loserTotalProvinces),
              gameMode,
            }
          );
          if (spentPeaceScore + provPeaceCost > availablePeaceBudget) return false;
          const trialIds = [...alreadyPickedIds, cand.id];
          const trialFullAnnex = trialIds.length >= loserTotalProvinces;
          const aeTrial = calculateProjectedPeaceAE({
            territories,
            demandedTerritoryIds: trialIds,
            isFullAnnex: trialFullAnnex,
            conquerorNation: winner,
            isDefensiveWar: isDefensivePeaceWinner(aiLedWar, winner.id),
          });
          return (
            aeTrial.projectedTotal <= maxDesiredAE ||
            (alreadyPickedIds.length === 0 && recklessOverreach)
          );
        },
        onPickCandidate: (cand) => {
          const isOccByWinnerSide =
            Boolean(cand.isOccupied) && winningSideIds.has(cand.ownerId);
          spentPeaceScore += calculateProvincePeaceScoreCost(
            cand,
            loser,
            isOccByWinnerSide,
            {
              victorNation: winner,
              victorProvinceCount: Math.max(1, winnerProvCount),
              defeatedProvinceCount: Math.max(1, loserTotalProvinces),
              gameMode,
            }
          );
        },
      });
      for (const p of picked) demandedIds.push(p.id);
    }

    const demandedSet = new Set(demandedIds);
    const isFullAnnex =
      loserTotalProvinces > 0 &&
      demandedIds.length >= loserTotalProvinces;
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
      const nextGar = Math.max(2500, prov.garrison);
      const baseUnits = prov.units || {
        infantry: prov.garrison,
        armor: 0,
        airDrone: 0,
      };
      const extraInf = Math.max(0, nextGar - prov.garrison);
      workingTerrs[dId] = {
        ...prov,
        ownerId: recipientId,
        isCapital: false,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelledFromOwnerId: undefined,
        fiefLordId: undefined,
        constructionQueue: [],
        recruitmentQueue: [],
        missionary: null,
        siege: undefined,
        assimilation: isCoreForRecipient ? 100 : 25,
        isAssimilating: false,
        unrest: isCoreForRecipient
          ? Math.max(0, (prov.unrest || 10) - 10)
          : Math.min(65, (prov.unrest || 15) + 20),
        garrison: nextGar,
        units: {
          infantry: (baseUnits.infantry ?? 0) + extraInf,
          armor: baseUnits.armor ?? 0,
          airDrone: baseUnits.airDrone ?? 0,
        },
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
          isCapital: nations[rightfulOwner]?.capitalTerritoryId === tId || prov.isCapital,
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
      isDefensiveWar: isDefensivePeaceWinner(aiLedWar, winner.id),
    });

    const stillOwnedByLoser = Object.values(workingTerrs).filter(
      (t) => t && t.ownerId === loser.id
    );
    const loserEliminated = stillOwnedByLoser.length === 0 && !Object.values(workingTerrs).some((t) =>
      t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === loser.id
    );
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

    let coalitionRestoration: ReturnType<typeof restoreCoalitionDefeatedBorders> | null = null;
    if (isCoalitionDefeatTarget(aiLedWar, loser.id)) {
      coalitionRestoration = restoreCoalitionDefeatedBorders({
        defeatedNationId: loser.id,
        nations: nextNats,
        territories: workingTerrs,
        relations: finalRelations,
        tick: nextTick,
      });
    }

    const annexedSummary =
      coalitionRestoration && coalitionRestoration.restoredTerritoryIds.length > 0
        ? `fethettiği ${coalitionRestoration.restoredTerritoryIds.length} eyaleti eski sahiplerine iade ederek eski sınırlarına döndürüldü`
        : demandedIds.length > 0
        ? isFullAnnex
          ? `${loser.name} topraklarının tamamını (${demandedIds.length} eyalet)`
          : `${demandedIds.length} eyalet`
        : null;

    evacuateInvalidStationedArmies({
      territories: workingTerrs,
      nations: nextNats,
      relations: finalRelations,
      wars: finalWars,
    });
    peaceTerritories = workingTerrs;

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
        title:
          coalitionRestoration && coalitionRestoration.applied
            ? `Koalisyon Zaferi: ${loser.name} Eski Sınırlarına Döndürüldü`
            : `Barış Antlaşması: ${winner.name} Zaferi`,
        description:
          coalitionRestoration && coalitionRestoration.applied
            ? `${winner.name} önderliğindeki koalisyon savaşı kazandı; ${loser.name} ${annexedSummary} ve ${indemnity} Altın tazminat ödedi.`
            : annexedSummary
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
    const finalWhiteTerrs = whitePeaceTerrs ? whitePeaceTerrs : { ...territories };
    const evacRes = evacuateInvalidStationedArmies({
      territories: finalWhiteTerrs,
      nations,
      relations: nextRelations,
      wars: nextWars,
    });
    if (evacRes.evacuatedCount > 0) {
      whitePeaceTerrs = finalWhiteTerrs;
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

/**
 * Builds an AoH3-style Enemy Peace Dictate offer when an enemy war leader achieves 100/100 victory
 * against the player (all player provinces occupied or war score reached -100).
 * Respects AI personality (CONQUEROR / MERCHANT / DEFENDER / REVANCHIST) and Aggressive Expansion bounds.
 */
export function buildEnemyPeaceDictateOffer(params: {
  war: ActiveWar;
  winnerNationId: string;
  playerNationId: string;
  nextTick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode?: GameModeId;
}): EnemyPeaceDictateOffer | null {
  const {
    war,
    winnerNationId,
    playerNationId,
    nextTick,
    nations,
    territories,
    gameMode,
  } = params;
  const winner = nations[winnerNationId];
  const player = nations[playerNationId];
  if (!winner || !player) return null;

  const winnerTerrBalance = calculateWarPeaceBudget(
    war,
    winnerNationId,
    territories,
    playerNationId,
    { nations, gameMode }
  ).warBalanceScore;
  if (winnerTerrBalance < PEACE_TERRITORY_DEMAND_MIN_SCORE) {
    // A -100 battle score is not permission to annex land. Still surface a
    // non-territorial defeat treaty so this war does not remain stuck forever.
    const winnerIsAttacker = war.attackerId === winnerNationId && war.defenderId === playerNationId;
    const winnerIsDefender = war.defenderId === winnerNationId && war.attackerId === playerNationId;
    const winnerScore = winnerIsAttacker ? war.attackerWarScore : winnerIsDefender ? -war.attackerWarScore : 0;
    const playerOwned = Object.values(territories).filter(t => t.ownerId === playerNationId && !t.isOccupied);
    if (winnerScore < 100 || playerOwned.length === 0 || winnerTerrBalance < 0) return null;
    const playerHomelandCount = Object.values(territories).filter(t =>
      (t.ownerId === playerNationId && !t.isOccupied) ||
      (t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId)
    ).length;
    return {
      id: `enemy_dictate_${nextTick}_${war.id}`, warId: war.id, warName: war.name,
      winnerNationId, annexedTerritoryIds: [], annexedTerritoryNames: [],
      goldReparations: Math.max(0, Math.min(1000, Math.round(player.treasury * 0.25))),
      vassalizePlayer: false, playerRemainingProvincesAfter: playerHomelandCount, createdTick: nextTick,
    };
  }

  const winnerPersonality = resolveNationAiPersonality(winner, territories);
  const winningSideIds = new Set<string>(
    war.attackerId === winnerNationId
      ? [war.attackerId, ...war.attackers]
      : [war.defenderId, ...war.defenders]
  );

  // Gather all player homeland provinces (occupied by winning side + any unoccupied remaining player provinces)
  const playerHomelandProvs = Object.values(territories).filter((t) => {
    if (!t) return false;
    if (t.ownerId === playerNationId && !t.isOccupied) return true;
    if (
      t.isOccupied &&
      winningSideIds.has(t.ownerId) &&
      (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
    ) {
      return true;
    }
    return false;
  });

  if (playerHomelandProvs.length === 0) return null;

  const maxDesiredAE =
    winnerPersonality === 'CONQUEROR' || winnerPersonality === 'REVANCHIST'
      ? 98
      : winnerPersonality === 'MERCHANT'
      ? 72
      : 68;

  const winnerProvCount = countUnoccupiedOwnedProvinces(territories, winnerNationId);
  const mayFullAnnexPlayer =
    playerHomelandProvs.length <= HYBRID_PEACE_FULL_ANNEX_MAX_PROVINCES &&
    canFullAnnexTargetBySize(winnerProvCount, playerHomelandProvs.length);
  const targetMaxProvs = computeDictateTargetMaxProvs({
    winnerPersonality,
    playerHomelandCount: playerHomelandProvs.length,
    mayFullAnnexPlayer,
    gameMode,
  });

  // Pick contiguous border-connected provinces via frontier expansion (no isolated enclaves / bordergore).
  const annexedIds = selectSmartAiPeaceTerritories({
    winnerId: winnerNationId,
    loserId: playerNationId,
    loserCapitalId: war.originalCapitalIds?.[playerNationId] ?? player.capitalTerritoryId,
    territories,
    candidates: playerHomelandProvs,
    maxProvinces: targetMaxProvs,
    allowFullAnnex: mayFullAnnexPlayer,
    canPickCandidate: (cand, alreadyPickedIds) => {
      const trialIds = [...alreadyPickedIds, cand.id];
      const isTrialFull = trialIds.length >= playerHomelandProvs.length;
      const aeCalc = calculateProjectedPeaceAE({
        territories,
        demandedTerritoryIds: trialIds,
        isFullAnnex: isTrialFull,
        conquerorNation: winner,
        isDefensiveWar: isDefensivePeaceWinner(war, winnerNationId),
      });
      return alreadyPickedIds.length === 0 || aeCalc.projectedTotal <= maxDesiredAE;
    },
  }).map((t) => t.id);

  const remainingAfter = Math.max(0, playerHomelandProvs.length - annexedIds.length);
  const vassalizePlayer =
    remainingAfter > 0 &&
    remainingAfter <= 4 &&
    !player.vassalOf &&
    (winnerPersonality === 'CONQUEROR' ||
      winnerPersonality === 'DEFENDER' ||
      remainingAfter <= 2);

  const goldReparations = Math.min(
    1800,
    Math.max(
      200,
      Math.round(
        Math.max(300, player.treasury) *
          (winnerPersonality === 'MERCHANT' ? 0.65 : 0.45)
      )
    )
  );

  if (isCoalitionDefeatTarget(war, playerNationId)) {
    const conqueredNonCoreIds = collectConqueredNonCoreTerritoryIds(territories, playerNationId);
    if (conqueredNonCoreIds.length > 0) {
      const liberatedOwnerNames = Array.from(
        new Set(
          conqueredNonCoreIds
            .map((id) => nations[territories[id]?.coreOwnerId || '']?.name)
            .filter((n): n is string => Boolean(n))
        )
      );
      const coreCount = Object.values(territories).filter(
        (t) => t && t.coreOwnerId === playerNationId
      ).length;
      return {
        id: `enemy_dictate_${nextTick}_${war.id}`,
        warId: war.id,
        warName: war.name,
        winnerNationId,
        annexedTerritoryIds: conqueredNonCoreIds,
        annexedTerritoryNames: conqueredNonCoreIds
          .map((id) => territories[id]?.name)
          .filter((n): n is string => Boolean(n)),
        goldReparations: Math.min(1800, Math.max(200, Math.round(Math.max(300, player.treasury) * 0.5))),
        vassalizePlayer: false,
        playerRemainingProvincesAfter: Math.max(1, coreCount),
        createdTick: nextTick,
        isCoalitionLiberation: true,
        liberatedNationNames: liberatedOwnerNames,
      };
    }
  }

  return {
    id: `enemy_dictate_${nextTick}_${war.id}`,
    warId: war.id,
    warName: war.name,
    winnerNationId,
    annexedTerritoryIds: annexedIds,
    annexedTerritoryNames: annexedIds
      .map((id) => territories[id]?.name)
      .filter((n): n is string => Boolean(n)),
    goldReparations,
    vassalizePlayer,
    playerRemainingProvincesAfter: remainingAfter,
    createdTick: nextTick,
  };
}

/**
 * Applies the accepted Enemy Peace Dictate terms: annexes dictated provinces, transfers gold reparations,
 * optionally vassalizes the player, returns non-annexed occupied cities, ends the war, sets truces,
 * cancels active hostile operations, and evacuates invalid stationed armies.
 */
export function applyEnemyPeaceDictateDomain(params: {
  offer: EnemyPeaceDictateOffer;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  newsEvents: WorldNewsEvent[];
}): {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  battles: ActiveBattle[];
  newsEvents: WorldNewsEvent[];
  playerEliminated: boolean;
  toast: string;
} {
  const { offer, playerNationId, tick, gameMode, nations, territories, relations, wars, movements, battles, newsEvents } = params;
  const war = wars.find((w) => w.id === offer.warId);
  const winner = nations[offer.winnerNationId];
  const player = nations[playerNationId];

  const nextNations: Record<string, Nation> = { ...nations };
  const nextTerritories: Record<string, Territory> = { ...territories };
  let nextRelations: Record<string, DiplomaticRelation> = { ...relations };

  const attSideIds = war
    ? new Set<string>([war.attackerId, ...war.attackers])
    : new Set<string>([offer.winnerNationId]);
  const defSideIds = war
    ? new Set<string>([war.defenderId, ...war.defenders])
    : new Set<string>([playerNationId]);
  const allWarSideIds = new Set<string>([...attSideIds, ...defSideIds]);

  const isCoalitionLiberation = Boolean(
    offer.isCoalitionLiberation || isCoalitionDefeatTarget(war, playerNationId)
  );
  const annexedSet = new Set(isCoalitionLiberation ? [] : offer.annexedTerritoryIds);

  // 1. Transfer dictated provinces permanently to the winner (or restore conquered lands if coalition war defeat)
  if (!isCoalitionLiberation) {
    for (const tId of offer.annexedTerritoryIds) {
      const prov = nextTerritories[tId];
      if (!prov) continue;
      const isCore = prov.coreOwnerId === offer.winnerNationId;
      const nextGar = Math.max(2000, prov.garrison);
      const baseUnits = prov.units || { infantry: prov.garrison, armor: 0, airDrone: 0 };
      const extraInf = Math.max(0, nextGar - prov.garrison);
      nextTerritories[tId] = {
        ...prov, ownerId: offer.winnerNationId, isCapital: false, isOccupied: false,
        occupiedById: undefined, occupiedFromId: undefined, fiefLordId: undefined,
        constructionQueue: [], recruitmentQueue: [], missionary: null, siege: null,
        assimilation: isCore ? 100 : 25, isAssimilating: false,
        unrest: isCore ? Math.max(0, prov.unrest - 10) : Math.min(70, prov.unrest + 18),
        garrison: nextGar,
        units: { infantry: (baseUnits.infantry ?? 0) + extraInf, armor: baseUnits.armor ?? 0, airDrone: baseUnits.airDrone ?? 0 },
      };
    }
  }

  const returnTroopsToOwnerHome = (
    ownerId: string,
    troops: number,
    units?: { infantry: number; armor: number; airDrone: number },
    excludeTerrId?: string
  ) => {
    if (troops <= 0) return;
    const ownerNat = nextNations[ownerId];
    const capId = ownerNat?.capitalTerritoryId;
    const cap =
      capId &&
      capId !== excludeTerrId &&
      nextTerritories[capId]?.ownerId === ownerId &&
      !nextTerritories[capId]?.isOccupied
        ? nextTerritories[capId]
        : null;
    const home =
      cap ||
      Object.values(nextTerritories).find(
        (ht) =>
          ht &&
          ht.id !== excludeTerrId &&
          ht.ownerId === ownerId &&
          !ht.isOccupied
      );
    if (!home) return;
    const infAdd = units?.infantry ?? troops;
    const armAdd = units?.armor ?? 0;
    const airAdd = units?.airDrone ?? 0;
    nextTerritories[home.id] = {
      ...home,
      garrison: home.garrison + troops,
      units: {
        infantry: (home.units?.infantry ?? home.garrison) + infAdd,
        armor: (home.units?.armor ?? 0) + armAdd,
        airDrone: (home.units?.airDrone ?? 0) + airAdd,
      },
    };
  };

  // 2. Restore any non-annexed occupied territories between war sides back to their rightful owners
  for (const tId of Object.keys(nextTerritories)) {
    const prov = nextTerritories[tId];
    if (!prov || annexedSet.has(tId)) continue;
    const rightfulOwner = prov.occupiedFromId ?? prov.coreOwnerId;
    const occupiedBetweenSides =
      prov.isOccupied &&
      rightfulOwner &&
      allWarSideIds.has(prov.ownerId) &&
      allWarSideIds.has(rightfulOwner);
    const siegeBetweenSides =
      prov.siege &&
      allWarSideIds.has(prov.ownerId) &&
      allWarSideIds.has(prov.siege.attackerId);

    if (occupiedBetweenSides && rightfulOwner) {
      if (siegeBetweenSides && prov.siege && prov.siege.attackerTroops > 0) {
        returnTroopsToOwnerHome(prov.siege.attackerId, prov.siege.attackerTroops, prov.siege.attackerUnits, tId);
      }
      if (prov.ownerId !== rightfulOwner && prov.garrison > 0) {
        returnTroopsToOwnerHome(prov.ownerId, prov.garrison, prov.units, tId);
      }
      const restoredGar = Math.max(900, Math.min(prov.garrison, 1500));
      nextTerritories[tId] = {
        ...nextTerritories[tId], ownerId: rightfulOwner,
        isCapital: nextNations[rightfulOwner]?.capitalTerritoryId === tId || prov.isCapital,
        isOccupied: false,
        occupiedById: undefined, occupiedFromId: undefined, siege: null,
        garrison: restoredGar, units: { infantry: restoredGar, armor: 0, airDrone: 0 },
      };
    } else if (siegeBetweenSides) {
      if (prov.siege && prov.siege.attackerTroops > 0) {
        returnTroopsToOwnerHome(prov.siege.attackerId, prov.siege.attackerTroops, prov.siege.attackerUnits, tId);
      }
      nextTerritories[tId] = { ...nextTerritories[tId], siege: null };
    }
  }

  if (isCoalitionLiberation) {
    restoreCoalitionDefeatedBorders({
      defeatedNationId: playerNationId,
      nations: nextNations,
      territories: nextTerritories,
      relations: nextRelations,
      tick,
    });
  }

  // 3. Reassign player capital if lost, or mark player eliminated if 0 provinces remain
  const remainingPlayerProvs = Object.values(nextTerritories).filter(
    (t) => t && t.ownerId === playerNationId
  );
  const playerEliminated = remainingPlayerProvs.length === 0 && !Object.values(nextTerritories).some(
    t => t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
  );
  let nextPlayerCapId = player?.capitalTerritoryId || '';
  if (
    !playerEliminated &&
    nextTerritories[nextPlayerCapId]?.ownerId !== playerNationId &&
    remainingPlayerProvs[0]
  ) {
    nextPlayerCapId = remainingPlayerProvs[0].id;
    nextTerritories[nextPlayerCapId] = {
      ...remainingPlayerProvs[0],
      isCapital: true,
    };
  }

  // 4. Transfer gold reparations & optional vassalization
  if (player) {
    const paidGold = Math.min(player.treasury, offer.goldReparations);
    nextNations[playerNationId] = {
      ...player,
      treasury: Math.max(0, player.treasury - paidGold),
      stability: Math.max(15, player.stability - 12),
      capitalTerritoryId: nextPlayerCapId,
      isEliminated: playerEliminated,
      vassalOf:
        !playerEliminated && offer.vassalizePlayer
          ? offer.winnerNationId
          : player.vassalOf,
    };
    if (winner) {
      const aeCalc = calculateProjectedPeaceAE({
        territories: nextTerritories,
        demandedTerritoryIds: offer.annexedTerritoryIds,
        isFullAnnex: playerEliminated,
        demandVassal: !playerEliminated && offer.vassalizePlayer,
        conquerorNation: winner,
        isDefensiveWar: isDefensivePeaceWinner(war, offer.winnerNationId),
      });
      nextNations[offer.winnerNationId] = {
        ...winner,
        treasury: winner.treasury + paidGold,
        aggressiveExpansion: aeCalc.projectedTotal,
      };
    }
  }

  const isPlayerWarLeader = Boolean(
    !war ||
      war.attackerId === playerNationId ||
      war.defenderId === playerNationId
  );

  // 5. Truces & overlord-vassal relation normalization
  if (isPlayerWarLeader) {
    for (const aId of attSideIds) {
      for (const dId of defSideIds) {
        if (!aId || !dId || aId === dId) continue;
        const tKey = relationKey(aId, dId);
        const exRel = getOrCreateRelation(nextRelations, aId, dId);
        nextRelations[tKey] = {
          ...exRel,
          truceUntilTick: Math.max(exRel.truceUntilTick || 0, tick + PEACE_TRUCE_TICKS),
        };
      }
    }
  } else {
    const enemySideIds = attSideIds.has(playerNationId) ? defSideIds : attSideIds;
    for (const eId of enemySideIds) {
      if (!eId || eId === playerNationId) continue;
      const tKey = relationKey(playerNationId, eId);
      const exRel = getOrCreateRelation(nextRelations, playerNationId, eId);
      nextRelations[tKey] = {
        ...exRel,
        truceUntilTick: Math.max(exRel.truceUntilTick || 0, tick + PEACE_TRUCE_TICKS),
      };
    }
  }

  if (!playerEliminated && offer.vassalizePlayer) {
    const ovKey = relationKey(playerNationId, offer.winnerNationId);
    const exOvRel = getOrCreateRelation(
      nextRelations,
      playerNationId,
      offer.winnerNationId
    );
    nextRelations[ovKey] = {
      ...exOvRel,
      score: Math.max(exOvRel.score, 25),
      hasMilitaryAccess: true,
      hasEmbargo: false,
      embargoingNationIds: [],
      truceUntilTick: Math.max(exOvRel.truceUntilTick || 0, tick + PEACE_TRUCE_TICKS),
    };
  }

  const remainingWars = isPlayerWarLeader
    ? wars.filter((w) => w.id !== offer.warId)
    : wars.map((w) =>
        w.id !== offer.warId
          ? w
          : {
              ...w,
              attackers: w.attackers.filter((id) => id !== playerNationId),
              defenders: w.defenders.filter((id) => id !== playerNationId),
            }
      );

  // 6. Cancel hostile battles & movements (all war sides if leader peace, or player's battles/movements if separate coalition peace)
  const involvesSettledSides = (idA: string, idB: string) =>
    isPlayerWarLeader
      ? allWarSideIds.has(idA) && allWarSideIds.has(idB)
      : (idA === playerNationId && allWarSideIds.has(idB)) ||
        (idB === playerNationId && allWarSideIds.has(idA));

  const nextBattles: ActiveBattle[] = [];
  for (const b of battles) {
    if (involvesSettledSides(b.attackerId, b.defenderId)) {
      if (b.attackerTroops > 0) {
        returnTroopsToOwnerHome(b.attackerId, b.attackerTroops, b.attackerUnits);
      }
      if (
        b.defenderTroops > 0 &&
        nextTerritories[b.territoryId]?.ownerId !== b.defenderId
      ) {
        returnTroopsToOwnerHome(b.defenderId, b.defenderTroops, b.defenderUnits);
      }
    } else {
      nextBattles.push(b);
    }
  }

  const nextMovements: ArmyMovement[] = [];
  for (const m of movements) {
    const destOwner = nextTerritories[m.toTerritoryId]?.ownerId;
    if (
      m.isAttack &&
      destOwner &&
      involvesSettledSides(m.ownerId, destOwner)
    ) {
      if (m.troops > 0) {
        returnTroopsToOwnerHome(m.ownerId, m.troops, m.units);
      }
    } else {
      nextMovements.push(m);
    }
  }

  evacuateInvalidStationedArmies({
    territories: nextTerritories,
    nations: nextNations,
    relations: nextRelations,
    wars: remainingWars,
  });

  const winnerName = winner?.name || 'Galip Devlet';
  const termsSummary = [
    offer.annexedTerritoryIds.length > 0
      ? `${offer.annexedTerritoryIds.length} eyalet ilhakı`
      : null,
    offer.goldReparations > 0 ? `${offer.goldReparations} Altın tazminat` : null,
    !playerEliminated && offer.vassalizePlayer ? 'Vasallık yemini' : null,
  ]
    .filter(Boolean)
    .join(', ');

  const nextNews: WorldNewsEvent[] = [
    {
      id: `news_dictate_${tick}_${offer.warId}`,
      tick,
      dateStr: formatGameDate(tick, gameMode),
      title: `Barış Antlaşması İmzalandı: ${winnerName} Şartları`,
      description: `${player?.name || 'Devletiniz'}, ${winnerName} karşısında ağır yenilgi sonrası barış şartlarını kabul etti (${termsSummary}).`,
      type: 'PEACE',
    },
    ...newsEvents.slice(0, 39),
  ];

  return {
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    wars: remainingWars,
    movements: nextMovements,
    battles: nextBattles,
    newsEvents: nextNews,
    playerEliminated,
    toast: playerEliminated
      ? `${winnerName} tüm topraklarınızı ilhak etti. Devletiniz tarih sahnesinden silindi.`
      : `${winnerName} ile barış antlaşması imzalandı (${termsSummary}).`,
  };
}

