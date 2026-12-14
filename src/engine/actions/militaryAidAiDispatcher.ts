import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  PendingMilitaryAidOffer,
  SeaArmy,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { cleanNationName, cleanProvinceName } from '../../utils/formatters';
import { getOrCreateRelation, isAtWar } from '../simulationEngine';
import { scaleUnits } from '../core/unitHelpers';
import { computeNationalSupplyCapacity } from '../nationalSupplyEngine';
import {
  getSelectableMilitaryAidArmies,
  pickRecipientAidDestinationProvince,
  sendMilitaryAidDomain,
} from './militaryAidActions';

function deterministicScoreHash(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/**
 * Periodic AI Military Aid dispatcher:
 * Friendly/allied AI nations (or rivals of an aggressor) send real expeditionary forces
 * from their own provinces to embattled allies/friends.
 * When the recipient is the human player, queues an approval offer instead of silently spawning armies.
 */
export function evaluateAiMilitaryAidOnTick(params: {
  nextTick: number;
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  movements?: ArmyMovement[];
  seaArmies?: SeaArmy[];
  newsEvents: WorldNewsEvent[];
  existingPendingPlayerOffersCount?: number;
}): {
  changed: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  playerToasts: string[];
  pendingPlayerOffers: PendingMilitaryAidOffer[];
} {
  const {
    nextTick,
    gameMode,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements = [],
    seaArmies = [],
    newsEvents,
    existingPendingPlayerOffersCount = 0,
  } = params;

  if (wars.length === 0) {
    return {
      changed: false,
      nations,
      territories,
      relations,
      newsEvents,
      playerToasts: [],
      pendingPlayerOffers: [],
    };
  }

  let curNations = nations;
  let curTerritories = territories;
  let curRelations = relations;
  let curNews = newsEvents;
  let changed = false;
  const playerToasts: string[] = [];
  const pendingPlayerOffers: PendingMilitaryAidOffer[] = [];
  let pendingQueueCount = existingPendingPlayerOffersCount;

  const warTargets = new Map<string, Set<string>>();
  for (const w of wars) {
    for (const att of w.attackers) {
      if (!warTargets.has(att)) warTargets.set(att, new Set());
      for (const def of w.defenders) warTargets.get(att)!.add(def);
    }
    for (const def of w.defenders) {
      if (!warTargets.has(def)) warTargets.set(def, new Set());
      for (const att of w.attackers) warTargets.get(def)!.add(att);
    }
  }

  if (warTargets.size === 0) {
    return {
      changed: false,
      nations,
      territories,
      relations,
      newsEvents,
      playerToasts: [],
      pendingPlayerOffers: [],
    };
  }

  const provsByOwner = new Map<string, Territory[]>();
  for (const t of Object.values(curTerritories)) {
    if (!t || t.isOccupied || !t.ownerId) continue;
    const arr = provsByOwner.get(t.ownerId);
    if (arr) arr.push(t);
    else provsByOwner.set(t.ownerId, [t]);
  }

  let dispatchesThisTick = 0;
  const maxDispatchesPerPass = 2;

  const sortedDonorIds = Object.keys(curNations)
    .filter((id) => id !== playerNationId && !curNations[id]?.isEliminated)
    .sort(
      (a, b) =>
        deterministicScoreHash(`${nextTick}_${a}`) -
        deterministicScoreHash(`${nextTick}_${b}`)
    );

  for (const donorId of sortedDonorIds) {
    if (dispatchesThisTick >= maxDispatchesPerPass) break;
    const donor = curNations[donorId];
    if (!donor || donor.isEliminated) continue;
    if (nextTick - (donor.lastMilitaryAidSentTick ?? -999) < 35) continue;
    if (warTargets.has(donorId)) continue;

    const donorProvs = provsByOwner.get(donorId) || [];
    if (donorProvs.length < 2) continue;
    if (donorProvs.some((p) => Boolean(p.siege))) continue;

    const totalDonorGarrison = donorProvs.reduce(
      (s, p) => s + (p.garrison || 0),
      0
    );
    if (totalDonorGarrison < 16000) continue;

    let bestRecipientId: string | null = null;
    let bestPriority = -999;

    for (const [recipientId, enemies] of warTargets.entries()) {
      if (recipientId === donorId) continue;
      if (recipientId === playerNationId && pendingQueueCount >= 4) continue;
      const recipient = curNations[recipientId];
      if (!recipient || recipient.isEliminated) continue;
      if ((provsByOwner.get(recipientId)?.length || 0) === 0) continue;
      if (isAtWar(wars, donorId, recipientId)) continue;

      const rel = getOrCreateRelation(curRelations, donorId, recipientId);
      if (rel.hasEmbargo || rel.score < 15) continue;

      let fightingDonorFriend = false;
      let worstEnemyRel = 100;
      for (const enemyId of enemies) {
        const eRel = getOrCreateRelation(curRelations, donorId, enemyId);
        if (
          eRel.isAllied ||
          Boolean(eRel.allianceType) ||
          donor.vassalOf === enemyId ||
          curNations[enemyId]?.vassalOf === donorId
        ) {
          fightingDonorFriend = true;
          break;
        }
        if (eRel.score < worstEnemyRel) worstEnemyRel = eRel.score;
      }
      if (fightingDonorFriend) continue;

      const isCloseBond =
        rel.isAllied ||
        Boolean(rel.allianceType) ||
        donor.vassalOf === recipientId ||
        recipient.vassalOf === donorId;
      const isFriendlySympathy = rel.score >= 48;
      const isSharedRivalry = rel.score >= 20 && worstEnemyRel <= -40;

      if (!isCloseBond && !isFriendlySympathy && !isSharedRivalry) continue;

      const priority =
        rel.score +
        (isCloseBond ? 45 : 0) +
        (isSharedRivalry ? 20 : 0) +
        (recipientId === playerNationId ? 8 : 0);

      if (priority > bestPriority) {
        bestPriority = priority;
        bestRecipientId = recipientId;
      }
    }

    if (!bestRecipientId) continue;

    const selectable = getSelectableMilitaryAidArmies({
      donorNationId: donorId,
      nations: curNations,
      territories: curTerritories,
      battles,
    });
    if (selectable.length === 0) continue;

    const sourceArmy = selectable[0];
    if (sourceArmy.troops < 4000) continue;

    const rawSend = Math.min(
      15000,
      Math.floor(totalDonorGarrison * 0.25),
      Math.floor(sourceArmy.troops * 0.5)
    );
    const sendTroops = Math.max(1000, Math.floor(rawSend / 1000) * 1000);
    if (sendTroops < 2000 || sourceArmy.troops - sendTroops < 1500) continue;

    if (bestRecipientId === playerNationId) {
      const playerNation = curNations[playerNationId];
      const destTerr = pickRecipientAidDestinationProvince({
        targetNationId: playerNationId,
        territories: curTerritories,
        nations: curNations,
        wars,
      });
      if (!playerNation || !destTerr) continue;

      const playerSupply = computeNationalSupplyCapacity({
        nation: playerNation,
        territories: curTerritories,
        nations: curNations,
        relations: curRelations,
        wars,
        movements,
        seaArmies,
        gameMode,
      });
      const donorSupply = computeNationalSupplyCapacity({
        nation: donor,
        territories: curTerritories,
        nations: curNations,
        relations: curRelations,
        wars,
        movements,
        seaArmies,
        gameMode,
      });
      const playerSupplyBeforePct = Math.round(playerSupply.utilizationRatio * 100);
      const playerSupplyAfterPct = Math.round(
        ((playerSupply.activeTroops + sendTroops) /
          Math.max(1, playerSupply.totalCapacity)) *
          100
      );
      const donorSupplyPct = Math.round(donorSupply.utilizationRatio * 100);

      curNations = {
        ...curNations,
        [donorId]: {
          ...donor,
          lastMilitaryAidSentTick: nextTick,
        },
      };
      pendingPlayerOffers.push({
        id: `milaid_offer_${nextTick}_${donorId}_${bestRecipientId}`,
        senderNationId: donorId,
        senderNationName: cleanNationName(donor.name),
        senderFlagCode: donor.flagCode || donor.id,
        senderColor: donor.color || '#caa15a',
        recipientNationId: bestRecipientId,
        sourceTerritoryId: sourceArmy.territoryId,
        armyStackId: sourceArmy.armyStackId,
        destinationTerritoryId: destTerr.id,
        destinationTerritoryName: cleanProvinceName(destTerr.name),
        troops: sendTroops,
        units: scaleUnits(
          sourceArmy.units,
          sendTroops / Math.max(1, sourceArmy.troops)
        ),
        donorCurrentSupplyPct: donorSupplyPct,
        playerCurrentSupplyPct: playerSupplyBeforePct,
        projectedPlayerSupplyPct: playerSupplyAfterPct,
        createdTick: nextTick,
        createdAtMs: Date.now(),
      });
      pendingQueueCount += 1;
      dispatchesThisTick += 1;
      changed = true;
      continue;
    }

    const aidRes = sendMilitaryAidDomain({
      senderNationId: donorId,
      targetNationId: bestRecipientId,
      sourceTerritoryId: sourceArmy.territoryId,
      armyStackId: sourceArmy.armyStackId,
      troopsToSend: sendTroops,
      nations: curNations,
      territories: curTerritories,
      relations: curRelations,
      wars,
      battles,
      newsEvents: curNews,
      tick: nextTick,
      gameMode,
    });

    if (aidRes.ok && aidRes.nations && aidRes.territories && aidRes.relations) {
      curNations = aidRes.nations;
      curTerritories = aidRes.territories;
      curRelations = aidRes.relations;
      if (aidRes.newsEvents) curNews = aidRes.newsEvents;
      changed = true;
      dispatchesThisTick += 1;
    }
  }

  return {
    changed,
    nations: curNations,
    territories: curTerritories,
    relations: curRelations,
    newsEvents: curNews,
    playerToasts,
    pendingPlayerOffers,
  };
}
