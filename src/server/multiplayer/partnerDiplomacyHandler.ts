import crypto from 'node:crypto';
import {
  OnlineGameAction,
  PartnerDiplomacyOffer,
  PartnerDiplomacyOfferType,
  SyncedWorldDelta,
} from '../../multiplayer/protocol';
import {
  formatGameDate,
  getOrCreateRelation,
  relationKey,
} from '../../engine/simulationEngine';
import {
  ClientConnection,
  RoomRecord,
  SeatRecord,
  diffRecord,
} from './roomTypes';

/**
 * Intercepts partner-targeted gifts, diplomatic pacts, and peace deals so the
 * other human player receives a live Accept/Decline dialog instead of an AI response.
 * Returns true if the action was handled and should not proceed to the domain dispatcher.
 */
export function tryInterceptPartnerDiplomacyAction(params: {
  room: RoomRecord;
  seat: SeatRecord;
  partner: SeatRecord | null;
  conn: ClientConnection;
  action: OnlineGameAction;
  now: number;
}): boolean {
  const { room, seat, partner, conn, action, now } = params;
  const w = room.world;
  if (!w) return false;
  const playerNationId = seat.nationId;
  const MAX_PENDING_PARTNER_OFFERS = 10;

  const enqueuePartnerOffer = (offer: PartnerDiplomacyOffer): boolean => {
    for (const [id, existing] of room.pendingPartnerOffers.entries()) {
      if (
        existing.fromNationId === offer.fromNationId &&
        existing.toNationId === offer.toNationId &&
        existing.type === offer.type
      ) {
        room.pendingPartnerOffers.delete(id);
      }
    }
    if (room.pendingPartnerOffers.size >= MAX_PENDING_PARTNER_OFFERS) {
      const oldestId = room.pendingPartnerOffers.keys().next().value;
      if (oldestId) room.pendingPartnerOffers.delete(oldestId);
    }
    room.pendingPartnerOffers.set(offer.id, offer);
    return true;
  };

  // Direct live Gold Gift offer to human partner
  if (action.type === 'SEND_PARTNER_GIFT') {
    if (!partner) {
      conn.send({
        type: 'action:feedback',
        error: 'Odada aktif partner bulunamadı.',
      });
      return true;
    }
    const amount = Math.round(Number(action.goldAmount));
    if (!Number.isFinite(amount) || amount < 50 || amount > 25_000) {
      conn.send({
        type: 'action:feedback',
        error: 'Hazine desteği 50 ile 25.000 Altın arasında olmalıdır.',
      });
      return true;
    }
    const senderNation = w.nations[playerNationId];
    if (!senderNation || senderNation.treasury < amount) {
      conn.send({
        type: 'action:feedback',
        error: `Bu destek için hazinenizde ${amount.toLocaleString('tr-TR')} Altın bulunmalıdır.`,
      });
      return true;
    }
    const offer: PartnerDiplomacyOffer = {
      id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
      fromSeat: seat.seat,
      fromNationId: playerNationId,
      fromNationName: senderNation.name || seat.playerName,
      toNationId: partner.nationId,
      type: 'GIFT',
      goldAmount: amount,
      createdAt: now,
    };
    enqueuePartnerOffer(offer);
    partner.connection?.send({ type: 'partner:offer', offer });
    conn.send({
      type: 'action:feedback',
      toast: `${partner.playerName} oyuncusuna ${amount.toLocaleString('tr-TR')} Altın destek teklifi gönderildi!`,
    });
    return true;
  }

  // Intercept Partner-to-Partner diplomatic proposals so the human partner gets a live Accept/Decline dialog!
  if (
    action.type === 'DIPLOMATIC_ACTION' &&
    partner &&
    action.targetNationId === partner.nationId
  ) {
    const curRel = getOrCreateRelation(w.relations, playerNationId, partner.nationId);
    const isCancellingActivePact =
      (action.action === 'TRADE' && curRel.hasTradeAgreement) ||
      (action.action === 'NON_AGGRESSION' && curRel.hasNonAggression) ||
      (action.action === 'MILITARY_ACCESS' && curRel.hasMilitaryAccess) ||
      (action.action === 'DEFENSIVE_PACT' && curRel.allianceType === 'DEFENSIVE') ||
      (action.action === 'OFFENSIVE_PACT' && curRel.allianceType === 'OFFENSIVE');

    const offerMap: Partial<Record<string, PartnerDiplomacyOfferType>> = {
      ALLIANCE: 'ALLIANCE',
      DEFENSIVE_PACT: 'ALLIANCE',
      OFFENSIVE_PACT: 'ALLIANCE',
      RENEW_ALLIANCE: 'ALLIANCE',
      TRADE: 'TRADE',
      MILITARY_ACCESS: 'MILITARY_ACCESS',
      OFFER_MILITARY_ACCESS: 'MILITARY_ACCESS',
      NON_AGGRESSION: 'NON_AGGRESSION',
    };
    const mappedOfferType = !isCancellingActivePact
      ? offerMap[action.action]
      : undefined;
    if (mappedOfferType) {
      const senderNation = w.nations[playerNationId];
      const allianceType =
        mappedOfferType === 'ALLIANCE'
          ? action.action === 'OFFENSIVE_PACT'
            ? 'OFFENSIVE'
            : 'DEFENSIVE'
          : undefined;
      const offer: PartnerDiplomacyOffer = {
        id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
        fromSeat: seat.seat,
        fromNationId: playerNationId,
        fromNationName: senderNation?.name || seat.playerName,
        toNationId: partner.nationId,
        type: mappedOfferType,
        allianceType,
        createdAt: now,
      };
      room.pendingPartnerOffers.set(offer.id, offer);
      partner.connection?.send({ type: 'partner:offer', offer });
      conn.send({
        type: 'action:feedback',
        toast: `${partner.playerName} oyuncusuna canlı diplomatik teklif gönderildi!`,
      });
      return true;
    }
  }

  // Intercept Peace Deal if war is between the two human partners
  if (action.type === 'PEACE_DEAL' && partner) {
    const targetWar = w.wars.find((war) => war.id === action.warId);
    const isPartnerWar =
      targetWar &&
      ((targetWar.attackers.includes(playerNationId) &&
        targetWar.defenders.includes(partner.nationId)) ||
        (targetWar.attackers.includes(partner.nationId) &&
          targetWar.defenders.includes(playerNationId)));
    if (isPartnerWar) {
      const senderNation = w.nations[playerNationId];
      const offer: PartnerDiplomacyOffer = {
        id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
        fromSeat: seat.seat,
        fromNationId: playerNationId,
        fromNationName: senderNation?.name || seat.playerName,
        toNationId: partner.nationId,
        type: 'PEACE',
        createdAt: now,
      };
      enqueuePartnerOffer(offer);
      partner.connection?.send({ type: 'partner:offer', offer });
      conn.send({
        type: 'action:feedback',
        toast: `${partner.playerName} oyuncusuna canlı Barış Antlaşması teklifi gönderildi!`,
      });
      return true;
    }
  }

  // Block unilateral single-player AI evaluators against the human partner
  if (
    partner &&
    (action.type === 'OFFER_LAND_PURCHASE' || action.type === 'ISSUE_ULTIMATUM')
  ) {
    const targetTerr = w.territories[action.territoryId];
    if (targetTerr && targetTerr.ownerId === partner.nationId) {
      conn.send({
        type: 'action:feedback',
        error:
          'İnsan oyuncuya ait topraklar için tek taraflı satın alma veya ültimatom uygulanamaz.',
      });
      return true;
    }
  }

  if (action.type === 'PEACE_CONFERENCE' && partner) {
    const targetWar = w.wars.find((war) => war.id === action.request?.warId);
    const isPartnerWar =
      targetWar &&
      ((targetWar.attackers.includes(playerNationId) &&
        targetWar.defenders.includes(partner.nationId)) ||
        (targetWar.attackers.includes(partner.nationId) &&
          targetWar.defenders.includes(playerNationId)));
    if (isPartnerWar) {
      const senderNation = w.nations[playerNationId];
      const offer: PartnerDiplomacyOffer = {
        id: `poffer_${now}_${crypto.randomBytes(3).toString('hex')}`,
        fromSeat: seat.seat,
        fromNationId: playerNationId,
        fromNationName: senderNation?.name || seat.playerName,
        toNationId: partner.nationId,
        type: 'PEACE',
        createdAt: now,
      };
      enqueuePartnerOffer(offer);
      partner.connection?.send({ type: 'partner:offer', offer });
      conn.send({
        type: 'action:feedback',
        toast: `${partner.playerName} oyuncusuna canlı Barış Antlaşması teklifi gönderildi!`,
      });
      return true;
    }
  }

  return false;
}

export interface PartnerOfferResolutionResult {
  handled: boolean;
  accepted: boolean;
  summary: string;
  delta?: SyncedWorldDelta;
}

/**
 * Resolves a pending live partner diplomacy offer (accept or decline) and mutates
 * room world state accordingly.
 */
export function resolvePartnerDiplomacyOffer(params: {
  room: RoomRecord;
  seat: SeatRecord;
  offerId: string;
  accept: boolean;
}): PartnerOfferResolutionResult {
  const { room, seat, offerId, accept } = params;
  const w = room.world;
  if (!w) {
    return { handled: false, accepted: false, summary: '' };
  }

  const offer = room.pendingPartnerOffers.get(offerId);
  if (!offer || offer.toNationId !== seat.nationId) {
    return { handled: false, accepted: false, summary: '' };
  }
  room.pendingPartnerOffers.delete(offerId);

  const prevNations = w.nations;
  const prevTerritories = w.territories;
  const prevRelations = w.relations;
  const prevWars = w.wars;
  const prevBattles = w.battles;
  const prevNavalBattles = w.navalBattles;
  const fromNation = w.nations[offer.fromNationId];
  const toNation = w.nations[offer.toNationId];
  if (!fromNation || !toNation) {
    return { handled: false, accepted: false, summary: '' };
  }

  let summary = `${toNation.name} teklifi reddetti.`;

  if (accept) {
    const key = relationKey(offer.fromNationId, offer.toNationId);
    const curRel = getOrCreateRelation(
      w.relations,
      offer.fromNationId,
      offer.toNationId
    );

    if (offer.type === 'ALLIANCE') {
      const allianceType =
        offer.allianceType === 'OFFENSIVE' ? 'OFFENSIVE' : 'DEFENSIVE';
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          score: Math.min(100, curRel.score + 25),
          isAllied: true,
          allianceType,
          allianceExpiresAtTick: w.tick + 1825,
          hasMilitaryAccess: true,
          militaryAccessExpiresAtTick: w.tick + 1825,
        },
      };
      summary = `${fromNation.name} ile ${toNation.name} arasında ${
        allianceType === 'OFFENSIVE' ? 'Tam İttifak (Saldırı Paktı)' : 'Savunma İttifakı'
      } kuruldu!`;
    } else if (offer.type === 'TRADE') {
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          score: Math.min(100, curRel.score + 12),
          hasTradeAgreement: true,
        },
      };
      summary = `${fromNation.name} ile ${toNation.name} Ticaret Antlaşması imzaladı!`;
    } else if (offer.type === 'MILITARY_ACCESS') {
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          score: Math.min(100, curRel.score + 10),
          hasMilitaryAccess: true,
          militaryAccessExpiresAtTick: w.tick + 1095,
        },
      };
      summary = `${toNation.name}, ${fromNation.name} ordularına Kara Geçiş Hakkı tanıdı!`;
    } else if (offer.type === 'NON_AGGRESSION') {
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          score: Math.min(100, curRel.score + 15),
          hasNonAggression: true,
        },
      };
      summary = `${fromNation.name} ve ${toNation.name} Saldırmazlık Paktı imzaladı!`;
    } else if (offer.type === 'GIFT') {
      const amount = Math.min(fromNation.treasury, offer.goldAmount ?? 400);
      if (amount <= 0) {
        return {
          handled: true,
          accepted: false,
          summary: `${fromNation.name} hazinesinde yeterli altın kalmadığı için destek iptal edildi.`,
        };
      }
      w.nations = {
        ...w.nations,
        [offer.fromNationId]: {
          ...fromNation,
          treasury: Math.max(0, fromNation.treasury - amount),
        },
        [offer.toNationId]: {
          ...toNation,
          treasury: toNation.treasury + amount,
        },
      };
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          score: Math.min(100, curRel.score + 15),
        },
      };
      summary = `${fromNation.name}, ${toNation.name} hazinesine ${amount.toLocaleString('tr-TR')} Altın destek gönderdi!`;
    } else if (offer.type === 'PEACE') {
      const aId = offer.fromNationId;
      const bId = offer.toNationId;
      w.wars = w.wars.filter(
        (war) =>
          !(
            (war.attackers.includes(aId) && war.defenders.includes(bId)) ||
            (war.attackers.includes(bId) && war.defenders.includes(aId))
          )
      );
      let nextTerritories = w.territories;
      let terrChanged = false;
      for (const [tid, t] of Object.entries(w.territories)) {
        if (!t) continue;
        const mutualOcc =
          t.isOccupied &&
          ((t.ownerId === aId && t.occupiedFromId === bId) ||
            (t.ownerId === bId && t.occupiedFromId === aId) ||
            (t.occupiedById === aId && t.ownerId === bId) ||
            (t.occupiedById === bId && t.ownerId === aId));
        const mutualSiege =
          t.siege &&
          ((t.siege.attackerId === aId && t.ownerId === bId) ||
            (t.siege.attackerId === bId && t.ownerId === aId));
        if (mutualOcc || mutualSiege) {
          if (!terrChanged) {
            nextTerritories = { ...w.territories };
            terrChanged = true;
          }
          nextTerritories[tid] = {
            ...t,
            ...(mutualOcc
              ? {
                  ownerId: t.occupiedFromId || t.ownerId,
                  isOccupied: false,
                  occupiedById: undefined,
                  occupiedFromId: undefined,
                }
              : {}),
            ...(mutualSiege ? { siege: null } : {}),
          };
        }
      }
      if (terrChanged) w.territories = nextTerritories;
      w.battles = w.battles.filter(
        (b) =>
          !(
            (b.attackerId === aId && b.defenderId === bId) ||
            (b.attackerId === bId && b.defenderId === aId)
          )
      );
      w.navalBattles = w.navalBattles.filter(
        (nb) =>
          !(
            (nb.attackerId === aId && nb.defenderId === bId) ||
            (nb.attackerId === bId && nb.defenderId === aId)
          )
      );
      w.relations = {
        ...w.relations,
        [key]: {
          ...curRel,
          truceUntilTick: w.tick + 730,
        },
      };
      summary = `${fromNation.name} ile ${toNation.name} arasında Barış Antlaşması imzalandı!`;
    }

    w.newsEvents = [
      {
        id: `mp_dip_${Date.now()}`,
        tick: w.tick,
        dateStr: formatGameDate(w.tick, room.gameMode),
        title: 'Ortak Diplomasi Kararı',
        description: summary,
        type: offer.type === 'PEACE' ? 'PEACE' : 'REFORM',
      },
      ...w.newsEvents.slice(0, 39),
    ];

    const delta: SyncedWorldDelta = {
      tick: w.tick,
      hour: w.hour,
      speed: w.speed,
      pausedReason: w.pausedReason,
      nations: diffRecord(prevNations, w.nations),
      territories:
        w.territories !== prevTerritories
          ? diffRecord(prevTerritories, w.territories)
          : undefined,
      relations: diffRecord(prevRelations, w.relations),
      wars: w.wars !== prevWars ? w.wars : undefined,
      battles: w.battles !== prevBattles ? w.battles : undefined,
      navalBattles: w.navalBattles !== prevNavalBattles ? w.navalBattles : undefined,
      newsEvents: w.newsEvents,
    };

    return { handled: true, accepted: true, summary, delta };
  }

  return { handled: true, accepted: false, summary };
}
