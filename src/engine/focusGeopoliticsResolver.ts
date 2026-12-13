import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  NavalFleet,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../types/game';
import type { NationalFocusDef } from '../data/nationalFocusTypes';
import {
  getOrCreateRelation,
  isAtWar,
  purgeEliminatedNationDiplomacy,
  relationKey,
} from './core/diplomacyHelpers';
import { clearOpposingWarPacts } from './core/warPactCleanup';
import { evacuateInvalidStationedArmies } from './core/stationedArmyHelpers';
import { mergeUnitsSafe } from './actions/peaceSettlementHelpers';
import { captureAnnexedPortFleets } from './annexedNavalSpoils';
import { ALLIANCE_DURATION_TICKS } from './diplomaticRealismEngine';
import { resolveWarParticipants } from './simulationEngine';
import { deterministicFocusRiskRoll } from './nationalFocusEngine';

export interface FocusNewsDraft {
  title: string;
  description: string;
  type: WorldNewsEvent['type'];
}

export interface FocusGeopoliticsResolutionResult {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  incomingOffers: IncomingDiplomaticOffer[];
  warAnnouncements: WarAnnouncement[];
  newsItems: FocusNewsDraft[];
  playerToasts: string[];
  sounds: ('TREATY' | 'WAR_DRUM' | 'DEFEAT')[];
  shouldPause: boolean;
}

export interface PeacefulProvinceTransferResult {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  transferredProvinceNames: string[];
  donorEliminated: boolean;
}

/**
 * Transfers specific provinces peacefully (without combat) from `donorNationId`
 * to `recipientNationId`, relocating displaced garrisons and cleanly handling
 * capital relocation or full annexation (including naval spoils and diplomacy purge).
 */
export function transferProvincesPeacefully(params: {
  provinceIds: string[];
  recipientNationId: string;
  donorNationId: string;
  grantCore: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
}): PeacefulProvinceTransferResult {
  const {
    provinceIds,
    recipientNationId,
    donorNationId,
    grantCore,
    nations,
    territories,
    relations,
    wars,
    navalFleets,
  } = params;

  const targetIds = provinceIds.filter(
    (pid) => territories[pid]?.ownerId === donorNationId
  );
  if (targetIds.length === 0) {
    return {
      nations,
      territories,
      relations,
      wars,
      navalFleets,
      transferredProvinceNames: [],
      donorEliminated: false,
    };
  }

  const targetIdSet = new Set(targetIds);
  const nextTerritories: Record<string, Territory> = { ...territories };
  let nextNations: Record<string, Nation> = { ...nations };
  let nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  let nextWars: ActiveWar[] = wars;
  let nextFleets: NavalFleet[] = navalFleets;

  const donor = nextNations[donorNationId];
  const remainingDonorProvs = Object.values(nextTerritories).filter(
    (t) => t && t.ownerId === donorNationId && !targetIdSet.has(t.id)
  );
  const donorCapRemaining =
    donor?.capitalTerritoryId && !targetIdSet.has(donor.capitalTerritoryId)
      ? remainingDonorProvs.find((p) => p.id === donor.capitalTerritoryId)
      : undefined;
  const fallbackRetreat = donorCapRemaining ?? remainingDonorProvs[0];

  const transferredProvinceNames: string[] = [];

  for (const pid of targetIds) {
    const terr = nextTerritories[pid];
    if (!terr) continue;
    transferredProvinceNames.push(terr.name);

    if (fallbackRetreat && terr.garrison > 0) {
      const currentRetreat = nextTerritories[fallbackRetreat.id] ?? fallbackRetreat;
      nextTerritories[fallbackRetreat.id] = {
        ...currentRetreat,
        garrison: currentRetreat.garrison + terr.garrison,
        units: mergeUnitsSafe(
          currentRetreat.units,
          currentRetreat.garrison,
          terr.units,
          terr.garrison
        ),
      };
    }

    const isCore = grantCore || terr.coreOwnerId === recipientNationId;
    nextTerritories[pid] = {
      ...terr,
      ownerId: recipientNationId,
      coreOwnerId: grantCore ? recipientNationId : terr.coreOwnerId,
      isCapital: false,
      isOccupied: false,
      occupiedById: undefined,
      occupiedFromId: undefined,
      fiefLordId: undefined,
      ownArmies: undefined,
      constructionQueue: [],
      recruitmentQueue: [],
      missionary: null,
      siege: null,
      garrison: 1000,
      units: { infantry: 1000, armor: 0, airDrone: 0 },
      assimilation: isCore ? 100 : 35,
      isAssimilating: false,
      unrest: isCore ? 4 : 18,
    };
  }

  const donorEliminated = remainingDonorProvs.length === 0;
  if (donor && donorEliminated) {
    nextNations[donorNationId] = {
      ...donor,
      isEliminated: true,
      vassalOf: null,
    };
    const purged = purgeEliminatedNationDiplomacy({
      eliminatedNationId: donorNationId,
      nations: nextNations,
      relations: nextRelations,
      wars: nextWars,
    });
    nextNations = purged.nations;
    nextRelations = purged.relations;
    if (purged.wars) {
      nextWars = purged.wars;
    }
    evacuateInvalidStationedArmies({
      territories: nextTerritories,
      nations: nextNations,
      relations: nextRelations,
      wars: nextWars,
    });
    nextFleets = captureAnnexedPortFleets({
      fleets: nextFleets,
      beforeNations: nations,
      afterNations: nextNations,
      beforeTerritories: territories,
      afterTerritories: nextTerritories,
    });
  } else if (donor && donor.capitalTerritoryId && targetIdSet.has(donor.capitalTerritoryId)) {
    const newCapital = [...remainingDonorProvs].sort(
      (a, b) => (b.population || 0) - (a.population || 0)
    )[0];
    if (newCapital) {
      nextNations[donorNationId] = {
        ...donor,
        capitalTerritoryId: newCapital.id,
      };
      nextTerritories[newCapital.id] = {
        ...nextTerritories[newCapital.id],
        isCapital: true,
      };
    }
  }

  return {
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    wars: nextWars,
    navalFleets: nextFleets,
    transferredProvinceNames,
    donorEliminated,
  };
}

function sumNationArmy(
  nationId: string,
  territories: Record<string, Territory>
): number {
  let total = 0;
  for (const tid in territories) {
    const t = territories[tid];
    if (t && t.ownerId === nationId && !t.rebelHeld) {
      total += t.garrison || 0;
    }
  }
  return total;
}

/**
 * Resolves geopolitical, diplomatic, territorial demand, and war effects when
 * a National Focus finishes.
 */
export function resolveCompletedFocusGeopolitics(params: {
  actorNationId: string;
  def: NationalFocusDef;
  tick: number;
  gameMode: GameModeId;
  playerNationId: string;
  humanNationIds: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
}): FocusGeopoliticsResolutionResult {
  const {
    actorNationId,
    def,
    tick,
    playerNationId,
    humanNationIds,
    navalFleets,
  } = params;

  const geo = def.geopolitics;
  if (!geo) {
    return {
      nations: params.nations,
      territories: params.territories,
      relations: params.relations,
      wars: params.wars,
      navalFleets,
      incomingOffers: [],
      warAnnouncements: [],
      newsItems: [],
      playerToasts: [],
      sounds: [],
      shouldPause: false,
    };
  }

  let nextNations: Record<string, Nation> = { ...params.nations };
  let nextTerritories: Record<string, Territory> = { ...params.territories };
  let nextRelations: Record<string, DiplomaticRelation> = { ...params.relations };
  let nextWars: ActiveWar[] = [...params.wars];
  let nextFleets: NavalFleet[] = navalFleets;
  const incomingOffers: IncomingDiplomaticOffer[] = [];
  const warAnnouncements: WarAnnouncement[] = [];
  const newsItems: FocusNewsDraft[] = [];
  const playerToasts: string[] = [];
  const sounds: ('TREATY' | 'WAR_DRUM' | 'DEFEAT')[] = [];
  let shouldPause = false;
  let emittedSignificantNews = false;

  const humanSet = new Set(humanNationIds);
  const actor = nextNations[actorNationId];
  if (!actor || actor.isEliminated) {
    return {
      nations: nextNations,
      territories: nextTerritories,
      relations: nextRelations,
      wars: nextWars,
      navalFleets: nextFleets,
      incomingOffers,
      warAnnouncements,
      newsItems,
      playerToasts,
      sounds,
      shouldPause,
    };
  }

  // 1. Ideology & AI Personality shifts
  if (geo.shiftIdeology || geo.setAiPersonality) {
    nextNations[actorNationId] = {
      ...nextNations[actorNationId],
      ...(geo.shiftIdeology ? { ideology: geo.shiftIdeology } : {}),
      ...(geo.setAiPersonality ? { aiPersonality: geo.setAiPersonality } : {}),
    };
  }

  // 2. Relation adjustments
  if (geo.relationAdjustments) {
    for (const adj of geo.relationAdjustments) {
      const peer = nextNations[adj.nationId];
      if (!peer || peer.isEliminated || adj.nationId === actorNationId) continue;
      const rKey = relationKey(actorNationId, adj.nationId);
      const cur = getOrCreateRelation(nextRelations, actorNationId, adj.nationId);
      nextRelations[rKey] = {
        ...cur,
        score: Math.max(-100, Math.min(100, Math.round(cur.score + adj.delta))),
      };
    }
  }

  // 3. Break alliances
  if (geo.breakAlliancesWithNationIds) {
    let brokeAny = false;
    for (const peerId of geo.breakAlliancesWithNationIds) {
      const peer = nextNations[peerId];
      if (!peer || peerId === actorNationId) continue;
      const rKey = relationKey(actorNationId, peerId);
      const cur = getOrCreateRelation(nextRelations, actorNationId, peerId);
      if (cur.isAllied || cur.allianceType || cur.hasNonAggression) {
        brokeAny = true;
        nextRelations[rKey] = {
          ...cur,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
          hasNonAggression: false,
          score: Math.max(-100, cur.score - 15),
        };
      }
    }
    if (brokeAny) {
      evacuateInvalidStationedArmies({
        territories: nextTerritories,
        nations: nextNations,
        relations: nextRelations,
        wars: nextWars,
      });
    }
  }

  // 4. Sign non-aggression pacts
  if (geo.signNonAggressionWithNationIds) {
    for (const peerId of geo.signNonAggressionWithNationIds) {
      const peer = nextNations[peerId];
      if (!peer || peer.isEliminated || peerId === actorNationId) continue;
      if (isAtWar(nextWars, actorNationId, peerId)) continue;
      const rKey = relationKey(actorNationId, peerId);
      const cur = getOrCreateRelation(nextRelations, actorNationId, peerId);
      nextRelations[rKey] = {
        ...cur,
        hasNonAggression: true,
        score: Math.min(100, Math.max(cur.score, 0) + 8),
      };
    }
  }

  // 5. Join alliances
  if (geo.joinAllianceWithNationIds) {
    for (const peerId of geo.joinAllianceWithNationIds) {
      const peer = nextNations[peerId];
      if (!peer || peer.isEliminated || peerId === actorNationId) continue;
      if (isAtWar(nextWars, actorNationId, peerId)) continue;
      const rKey = relationKey(actorNationId, peerId);
      const cur = getOrCreateRelation(nextRelations, actorNationId, peerId);
      nextRelations[rKey] = {
        ...cur,
        isAllied: true,
        allianceType: 'DEFENSIVE',
        allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
        hasMilitaryAccess: true,
        hasNonAggression: true,
        score: Math.min(100, Math.max(cur.score + 15, 45)),
      };
      if (peerId === playerNationId) {
        playerToasts.push(
          `${nextNations[actorNationId].name}, "${def.title}" odağıyla sizinle Savunma İttifakı kurdu!`
        );
        sounds.push('TREATY');
      }
    }
  }

  const declareFocusWar = (defenderId: string) => {
    const attNat = nextNations[actorNationId];
    const defNat = nextNations[defenderId];
    if (!attNat || !defNat || attNat.isEliminated || defNat.isEliminated) return;
    if (defenderId === actorNationId) return;
    if (isAtWar(nextWars, actorNationId, defenderId)) return;

    const rKey = relationKey(actorNationId, defenderId);
    const curRel = getOrCreateRelation(nextRelations, actorNationId, defenderId);
    nextRelations[rKey] = {
      ...curRel,
      isAllied: false,
      allianceType: null,
      allianceExpiresAtTick: undefined,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
      score: Math.min(curRel.score, -65),
    };

    const resolution = resolveWarParticipants(
      actorNationId,
      defenderId,
      nextRelations,
      nextNations,
      undefined,
      tick
    );

    const playerInvitedDef =
      defenderId !== playerNationId &&
      nextNations[playerNationId]?.vassalOf !== defenderId &&
      resolution.defenders.includes(playerNationId);
    const playerInvitedOff =
      actorNationId !== playerNationId &&
      nextNations[playerNationId]?.vassalOf !== actorNationId &&
      resolution.attackers.includes(playerNationId);

    const initialAttackers = playerInvitedOff
      ? resolution.attackers.filter((id) => id !== playerNationId)
      : resolution.attackers;
    const initialDefenders = playerInvitedDef
      ? resolution.defenders.filter((id) => id !== playerNationId)
      : resolution.defenders;
    nextRelations = clearOpposingWarPacts(
      nextRelations,
      initialAttackers,
      initialDefenders
    );

    const newWar: ActiveWar = {
      id: `focus_war_${tick}_${actorNationId}_${defenderId}`,
      name: `${attNat.name} - ${defNat.name} Savaşı (${def.title})`,
      attackerId: actorNationId,
      defenderId,
      attackers: initialAttackers,
      defenders: initialDefenders,
      startedTick: tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };
    nextWars.push(newWar);

    if (playerInvitedDef) {
      incomingOffers.push({
        id: `cta_focus_def_${tick}_${defenderId}_${actorNationId}`,
        fromNationId: defenderId,
        kind: 'CALL_TO_ARMS_DEFENSIVE',
        warId: newWar.id,
        targetNationId: actorNationId,
        createdTick: tick,
        expiresTick: tick + 16,
        message: `${attNat.name}, "${def.title}" odağıyla müttefikimiz ${defNat.name} devletine savaş ilan etti! Savunma paktımız gereği yardım çağrısı yapıyorlar.`,
      });
    } else if (playerInvitedOff) {
      incomingOffers.push({
        id: `cta_focus_off_${tick}_${actorNationId}_${defenderId}`,
        fromNationId: actorNationId,
        kind: 'CALL_TO_ARMS_OFFENSIVE',
        warId: newWar.id,
        targetNationId: defenderId,
        createdTick: tick,
        expiresTick: tick + 16,
        message: `Müttefikimiz ${attNat.name}, "${def.title}" odağıyla ${defNat.name} cephesinde savaş başlattı!`,
      });
    }

    const involvesPlayer =
      initialAttackers.includes(playerNationId) ||
      initialDefenders.includes(playerNationId);
    if (involvesPlayer) {
      warAnnouncements.push({
        id: `war_ann_${newWar.id}`,
        warId: newWar.id,
        attackerId: attNat.id,
        defenderId: defNat.id,
        attackerName: attNat.name,
        defenderName: defNat.name,
        isPlayerAttacker: initialAttackers.includes(playerNationId),
        isPlayerDefender: initialDefenders.includes(playerNationId),
        alliesJoinedNames: [...initialAttackers, ...initialDefenders]
          .filter((id) => id !== attNat.id && id !== defNat.id)
          .map((id) => nextNations[id]?.name)
          .filter((n): n is string => Boolean(n)),
        createdAtMs: Date.now(),
      });
      if (defenderId === playerNationId) {
        shouldPause = true;
      }
      sounds.push('WAR_DRUM');
      playerToasts.push(
        defenderId === playerNationId
          ? `SAVAŞ İLANI: ${attNat.name}, "${def.title}" odağını tamamlayarak bize savaş açtı!`
          : `Savaş başladı: ${attNat.name} ↔ ${defNat.name} (${def.title})`
      );
    }

    newsItems.push({
      title: `Odak Savaşı: ${attNat.name} → ${defNat.name}`,
      description: `${attNat.name}, "${def.title}" ulusal odağını tamamlayarak ${defNat.name} devletine resmen savaş ilan etti.`,
      type: 'WAR',
    });
    emittedSignificantNews = true;
  };

  // 6. Territorial demands
  if (geo.territorialDemands) {
    for (const demand of geo.territorialDemands) {
      const targetNatId = demand.targetNationId;
      if (!targetNatId) continue;
      const target = nextNations[targetNatId];
      if (!target || target.isEliminated || targetNatId === actorNationId) {
        continue;
      }
      const pIds = demand.provinceIds ?? (
        demand.annexNationId
          ? Object.values(nextTerritories)
              .filter((territory) => territory.ownerId === demand.annexNationId)
              .map((territory) => territory.id)
          : []
      );
      const ownedWanted = pIds.filter(
        (pid) => nextTerritories[pid]?.ownerId === targetNatId
      );
      if (ownedWanted.length === 0) continue;

      const label =
        demand.regionLabel ||
        ownedWanted
          .map((pid) => nextTerritories[pid]?.name || pid)
          .slice(0, 3)
          .join(', ');

      if (humanSet.has(targetNatId)) {
        incomingOffers.push({
          id: `terr_demand_${tick}_${actorNationId}_${targetNatId}`,
          fromNationId: actorNationId,
          kind: 'TERRITORIAL_DEMAND',
          demandedTerritoryIds: ownedWanted,
          grantCoreOnTransfer: Boolean(demand.grantCore),
          warOnRefusal: Boolean(demand.warOnRefusal),
          regionLabel: label,
          createdTick: tick,
          expiresTick: tick + 18,
          message: `${nextNations[actorNationId].name}, "${def.title}" ulusal odağı gereği ${label} bölgesinin devrini talep ediyor!${
            demand.warOnRefusal ? ' Reddetmek savaşı tetikleyebilir!' : ''
          }`,
        });
        if (targetNatId === playerNationId) {
          shouldPause = true;
          sounds.push('WAR_DRUM');
          playerToasts.push(
            `TOPRAK TALEBİ: ${nextNations[actorNationId].name} sizden ${label} bölgesini istiyor!`
          );
        }
        newsItems.push({
          title: `Toprak Ültimatomu: ${nextNations[actorNationId].name} → ${target.name}`,
          description: `${nextNations[actorNationId].name}, "${def.title}" odağı kapsamında ${target.name} yönetiminden ${label} bölgesini talep etti.`,
          type: 'PEACE',
        });
        emittedSignificantNews = true;
        continue;
      }

      // AI response evaluation
      const alreadyAtWar = isAtWar(nextWars, actorNationId, targetNatId);
      const actorArmy = sumNationArmy(actorNationId, nextTerritories);
      const targetArmy = sumNationArmy(targetNatId, nextTerritories);
      const curRel = getOrCreateRelation(
        nextRelations,
        actorNationId,
        targetNatId
      );

      let yieldChance = demand.peacefulYieldChanceBias ?? 75;
      if (actorArmy > targetArmy * 1.45) yieldChance += 12;
      else if (actorArmy < targetArmy * 0.7) yieldChance -= 18;
      if (curRel.score >= 15) yieldChance += 10;
      else if (curRel.score <= -40) yieldChance -= 12;

      const clampedChance = alreadyAtWar
        ? 0
        : Math.max(0, Math.min(98, Math.round(yieldChance)));
      const roll = deterministicFocusRiskRoll(
        tick + 17,
        actorNationId,
        `${def.id}_${targetNatId}`
      );

      if (roll < clampedChance) {
        const transfer = transferProvincesPeacefully({
          provinceIds: ownedWanted,
          recipientNationId: actorNationId,
          donorNationId: targetNatId,
          grantCore: Boolean(demand.grantCore),
          nations: nextNations,
          territories: nextTerritories,
          relations: nextRelations,
          wars: nextWars,
          navalFleets: nextFleets,
        });
        nextNations = transfer.nations;
        nextTerritories = transfer.territories;
        nextRelations = transfer.relations;
        nextWars = transfer.wars;
        nextFleets = transfer.navalFleets;

        const rKey = relationKey(actorNationId, targetNatId);
        const postRel = getOrCreateRelation(
          nextRelations,
          actorNationId,
          targetNatId
        );
        nextRelations[rKey] = {
          ...postRel,
          score: Math.max(-100, postRel.score - (transfer.donorEliminated ? 0 : 8)),
          truceUntilTick: Math.max(postRel.truceUntilTick || 0, tick + 45),
        };

        newsItems.push({
          title: `${label} ${nextNations[actorNationId].name} Topraklarına Katıldı`,
          description: `${target.name}, "${def.title}" diplomatik baskısı sonucu ${label} bölgesini savaşmadan ${nextNations[actorNationId].name} yönetimine devretti.`,
          type: 'PEACE',
        });
        emittedSignificantNews = true;
        if (actorNationId === playerNationId) {
          sounds.push('TREATY');
          playerToasts.push(
            `${target.name} talebimizi kabul etti: ${label} savaşmadan sınırlarımıza katıldı!`
          );
        }
      } else {
        const rKey = relationKey(actorNationId, targetNatId);
        const postRel = getOrCreateRelation(
          nextRelations,
          actorNationId,
          targetNatId
        );
        nextRelations[rKey] = {
          ...postRel,
          score: Math.max(-100, postRel.score - 35),
        };
        newsItems.push({
          title: `Toprak Talebi Reddedildi: ${target.name}`,
          description: `${target.name}, ${nextNations[actorNationId].name} tarafından "${def.title}" odağıyla yapılan ${label} talebini reddetti.`,
          type: 'PEACE',
        });
        emittedSignificantNews = true;
        if (demand.warOnRefusal) {
          declareFocusWar(targetNatId);
        } else if (actorNationId === playerNationId) {
          sounds.push('DEFEAT');
          playerToasts.push(
            `${target.name}, ${label} devir talebimizi reddetti (-35 İlişki).`
          );
        }
      }
    }
  }

  // 7. Direct war declarations
  if (geo.declareWarOnNationIds) {
    for (const targetId of geo.declareWarOnNationIds) {
      declareFocusWar(targetId);
    }
  }

  // 8. Headline news if not already emitted by demand/war
  if (geo.headline && !emittedSignificantNews) {
    newsItems.push({
      title: `${nextNations[actorNationId].name}: ${def.title}`,
      description: geo.headline,
      type: 'PEACE',
    });
  }

  return {
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    wars: nextWars,
    navalFleets: nextFleets,
    incomingOffers,
    warAnnouncements,
    newsItems,
    playerToasts,
    sounds,
    shouldPause,
  };
}
