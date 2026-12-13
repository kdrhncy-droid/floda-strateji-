import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../../types/game';
import { checkNonAggressionCapacity } from './pactCapacityRules';
import {
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../../core/diplomacyHelpers';
import { clearOpposingWarPacts } from '../../core/warPactCleanup';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
  MILITARY_ACCESS_DURATION_TICKS,
} from '../../diplomaticRealismEngine';
import {
  DomainActionPatch,
  prependNews,
} from '../diplomacyActionHelpers';
import { transferProvincesPeacefully } from '../../focusGeopoliticsResolver';
import { resolveWarParticipants } from '../../simulationEngine';

export function respondToDiplomaticOfferDomain(params: {
  offer: IncomingDiplomaticOffer;
  accept: boolean;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories?: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
}): DomainActionPatch {
  const {
    offer,
    accept,
    playerNationId,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    newsEvents,
  } = params;

  const sender = nations[offer.fromNationId];
  const player = nations[playerNationId];
  if (!sender || !player || sender.isEliminated) {
    return { toast: 'Teklif gönderen devlet artık mevcut değil.' };
  }

  const key = relationKey(playerNationId, offer.fromNationId);
  const rel = getOrCreateRelation(relations, playerNationId, offer.fromNationId);

  if (
    offer.kind === 'CALL_TO_ARMS_OFFENSIVE' ||
    offer.kind === 'CALL_TO_ARMS_DEFENSIVE'
  ) {
    const isDefensive = offer.kind === 'CALL_TO_ARMS_DEFENSIVE';
    const targetWar =
      (offer.warId ? wars.find((w) => w.id === offer.warId) : undefined) ||
      wars.find(
        (w) =>
          (w.attackers.includes(offer.fromNationId) ||
            w.defenders.includes(offer.fromNationId)) &&
          (!offer.targetNationId ||
            w.attackers.includes(offer.targetNationId) ||
            w.defenders.includes(offer.targetNationId))
      );

    if (!accept) {
      const scorePenalty = isDefensive ? 30 : 14;
      const nextRelations: Record<string, DiplomaticRelation> = {
        ...relations,
        [key]: {
          ...rel,
          score: Math.max(-100, rel.score - scorePenalty),
          ...(isDefensive
            ? {
                isAllied: false,
                allianceType: null,
                allianceExpiresAtTick: undefined,
                truceUntilTick: Math.max(
                  rel.truceUntilTick || 0,
                  tick + BROKEN_ALLIANCE_TRUCE_TICKS
                ),
              }
            : {}),
        },
      };
      let nextTerritories: Record<string, Territory> | undefined;
      if (isDefensive && territories) {
        nextTerritories = { ...territories };
        evacuateInvalidStationedArmies({
          territories: nextTerritories,
          nations,
          relations: nextRelations,
          wars,
        });
      }
      return {
        soundCue: 'click',
        nations: isDefensive
          ? {
              ...nations,
              [playerNationId]: {
                ...player,
                prestige: Math.max(0, (player.prestige ?? 0) - 10),
              },
            }
          : undefined,
        ...(nextTerritories ? { territories: nextTerritories } : {}),
        relations: nextRelations,
        toast: isDefensive
          ? `${sender.name} savunma çağrısı reddedildi (-30 İlişki, Savunma Paktı sona erdi).`
          : `${sender.name} taarruz savaşına katılma daveti reddedildi (-14 İlişki).`,
      };
    }

    if (!targetWar) {
      return { toast: 'Bu savaş çağrısının bağlı olduğu savaş zaten sona erdi.' };
    }

    const allyOnAttackerSide =
      targetWar.attackerId === offer.fromNationId ||
      targetWar.attackers.includes(offer.fromNationId);
    const enemySideIds = allyOnAttackerSide
      ? targetWar.defenders
      : targetWar.attackers;

    if (
      enemySideIds.some(
        (id) => getOrCreateRelation(relations, playerNationId, id).truceUntilTick > tick
      )
    ) {
      return {
        toast: 'Karşı taraftaki bir devletle ateşkes devam ediyor; bu savaşa katılamazsınız.',
      };
    }
    // Clear NAP/trade with opposing war members when joining ally's war
    const nextRelations: Record<string, DiplomaticRelation> = {
      ...relations,
      [key]: {
        ...rel,
        score: Math.min(100, rel.score + 15),
        hasMilitaryAccess: true,
      },
    };
    for (const enemyId of enemySideIds) {
      if (!enemyId || enemyId === playerNationId) continue;
      const eKey = relationKey(playerNationId, enemyId);
      const eRel = getOrCreateRelation(nextRelations, playerNationId, enemyId);
      nextRelations[eKey] = {
        ...eRel,
        isAllied: false,
        allianceType: null,
        hasNonAggression: false,
        hasTradeAgreement: false,
        truceUntilTick: 0,
        score: Math.min(eRel.score, -50),
      };
    }

    const nextWars = wars.map((w) => {
      if (w.id !== targetWar.id) return w;
      return allyOnAttackerSide
        ? {
            ...w,
            attackers: Array.from(new Set([...w.attackers, playerNationId])),
          }
        : {
            ...w,
            defenders: Array.from(new Set([...w.defenders, playerNationId])),
          };
    });

    const enemyLeaderName =
      (offer.targetNationId && nations[offer.targetNationId]?.name) ||
      nations[allyOnAttackerSide ? targetWar.defenderId : targetWar.attackerId]
        ?.name ||
      'Düşman';
    return {
      soundCue: 'warHorn',
      nations: isDefensive
        ? {
            ...nations,
            [playerNationId]: {
              ...player,
              prestige: (player.prestige ?? 0) + 10,
            },
          }
        : undefined,
      relations: nextRelations,
      wars: nextWars,
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `${player.name} Müttefik Savaşına Katıldı!`,
        `${player.name}, müttefiki ${sender.name} çağrısını kabul ederek ${enemyLeaderName} cephesinde savaşa dahil oldu.`,
        'WAR'
      ),
      toast: `${sender.name} çağrısı kabul edildi — ${enemyLeaderName} karşısında savaşa katıldınız!`,
    };
  }

  if (offer.kind === 'TERRITORIAL_DEMAND') {
    const label = offer.regionLabel || 'Talep Edilen Topraklar';
    if (!accept) {
      const baseDeclineRel: Record<string, DiplomaticRelation> = {
        ...relations,
        [key]: {
          ...rel,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
          hasNonAggression: false,
          hasTradeAgreement: false,
          hasMilitaryAccess: false,
          truceUntilTick: 0,
          score: Math.max(-100, rel.score - 35),
        },
      };

      if (offer.warOnRefusal && !isAtWar(wars, offer.fromNationId, playerNationId)) {
        const resolution = resolveWarParticipants(
          offer.fromNationId,
          playerNationId,
          baseDeclineRel,
          nations,
          undefined,
          tick
        );
        const newWar: ActiveWar = {
          id: `demand_war_${tick}_${offer.fromNationId}_${playerNationId}`,
          name: `${sender.name} - ${player.name} Toprak Savaşı`,
          attackerId: offer.fromNationId,
          defenderId: playerNationId,
          attackers: resolution.attackers,
          defenders: resolution.defenders,
          startedTick: tick,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        };
        return {
          soundCue: 'warHorn',
          relations: clearOpposingWarPacts(
            baseDeclineRel,
            resolution.attackers,
            resolution.defenders
          ),
          wars: [...wars, newWar],
          newsEvents: prependNews(
            newsEvents,
            tick,
            gameMode,
            `Ültimatom Reddedildi: ${sender.name} Savaş Açtı!`,
            `${player.name}, ${sender.name} tarafından talep edilen ${label} devrini reddetti ve savaş başladı!`,
            'WAR'
          ),
          toast: `${label} talebi reddedildi — ${sender.name} savaş ilan etti!`,
        };
      }

      return {
        soundCue: 'click',
        relations: baseDeclineRel,
        newsEvents: prependNews(
          newsEvents,
          tick,
          gameMode,
          `Toprak Talebi Reddedildi: ${player.name}`,
          `${player.name}, ${sender.name} devletinin ${label} talebini geri çevirdi (-35 İlişki).`,
          'PEACE'
        ),
        toast: `${sender.name} toprak talebi (${label}) reddedildi (-35 İlişki).`,
      };
    }

    const demandedIds = offer.demandedTerritoryIds ?? [];
    if (!territories || demandedIds.length === 0) {
      return { toast: 'Talep edilen topraklar bulunamadı.' };
    }
    const transfer = transferProvincesPeacefully({
      provinceIds: demandedIds,
      recipientNationId: offer.fromNationId,
      donorNationId: playerNationId,
      grantCore: Boolean(offer.grantCoreOnTransfer),
      nations,
      territories,
      relations,
      wars,
      navalFleets: [],
    });
    const postRel = getOrCreateRelation(
      transfer.relations,
      playerNationId,
      offer.fromNationId
    );
    const updatedRelations: Record<string, DiplomaticRelation> = {
      ...transfer.relations,
      [key]: {
        ...postRel,
        score: Math.min(100, postRel.score + 10),
        truceUntilTick: Math.max(postRel.truceUntilTick || 0, tick + 60),
      },
    };
    return {
      soundCue: 'treaty',
      nations: transfer.nations,
      territories: transfer.territories,
      relations: updatedRelations,
      wars: transfer.wars,
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Toprak Devri: ${label}`,
        `${player.name}, barışçıl diplomasiyle ${label} bölgesini ${sender.name} yönetimine bıraktı.`,
        'PEACE'
      ),
      toast: `${label} barışçıl olarak ${sender.name} devletine devredildi.`,
    };
  }

  if (!accept) {
    return {
      soundCue: 'click',
      relations: {
        ...relations,
        [key]: {
          ...rel,
          score: Math.max(-100, rel.score - 5),
          ...(offer.kind === 'MILITARY_ACCESS'
            ? { militaryAccessOfferCooldownUntilTick: tick + 240 }
            : {}),
        },
      },
      toast: `${sender.name} diplomatik teklifi reddedildi (-5 İlişki).`,
    };
  }

  if (isAtWar(wars, playerNationId, offer.fromNationId)) {
    return { toast: 'Savaş halindeki bir devletin diplomatik teklifi onaylanamaz.' };
  }

  if (offer.kind === 'TRADE') {
    if (!rel.hasTradeAgreement && territories) {
      const playerQuotas = computeNationDiplomaticQuotas(player, territories);
      const playerCounts = countActiveDiplomaticPacts(
        playerNationId,
        nations,
        relations
      );
      if (playerCounts.activeTradePacts >= playerQuotas.maxTradePacts) {
        return {
          soundCue: 'click',
          toast: `Ticaret anlaşması kontenjanınız dolu (${playerCounts.activeTradePacts}/${playerQuotas.maxTradePacts}).`,
        };
      }
    }
    return {
      soundCue: 'treaty',
      relations: {
        ...relations,
        [key]: {
          ...rel,
          hasTradeAgreement: true,
          hasEmbargo: false,
          embargoingNationIds: [],
          score: Math.min(100, rel.score + 10),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Ticaret Anlaşması: ${player.name} - ${sender.name}`,
        `${player.name}, ${sender.name} tarafından sunulan Serbest Ticaret Anlaşmasını onayladı.`,
        'ECONOMY'
      ),
      toast: `${sender.name} ile Serbest Ticaret Anlaşması yürürlüğe girdi (+10 İlişki)!`,
    };
  }

  if (offer.kind === 'NON_AGGRESSION') {
    const napCapacity = checkNonAggressionCapacity({
      actor: player,
      peer: sender,
      nations,
      territories: territories ?? {},
      relations,
      actorOnly: true,
    });
    if (!napCapacity.allowed) {
      return { soundCue: 'click', toast: napCapacity.reason };
    }
    return {
      soundCue: 'treaty',
      relations: {
        ...relations,
        [key]: {
          ...rel,
          hasNonAggression: true,
          score: Math.min(100, rel.score + 10),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Saldırmazlık Paktı: ${player.name} - ${sender.name}`,
        `${player.name} ve ${sender.name} karşılıklı Saldırmazlık Paktı imzaladı.`,
        'PEACE'
      ),
      toast: `${sender.name} ile Saldırmazlık Paktı imzalandı (+10 İlişki)!`,
    };
  }

  if (offer.kind === 'DEFENSIVE_PACT' || offer.kind === 'OFFENSIVE_PACT') {
    const isOffensivePact = offer.kind === 'OFFENSIVE_PACT';
    if (!rel.isAllied && !rel.allianceType && territories) {
      const playerQuotas = computeNationDiplomaticQuotas(player, territories);
      const playerCounts = countActiveDiplomaticPacts(
        playerNationId,
        nations,
        relations
      );
      if (playerCounts.activeAlliances >= playerQuotas.maxAlliances) {
        return {
          soundCue: 'click',
          toast: `İttifak kontenjanınız dolu (${playerCounts.activeAlliances}/${playerQuotas.maxAlliances}).`,
        };
      }
    }
    return {
      soundCue: 'treaty',
      relations: {
        ...relations,
        [key]: {
          ...rel,
          isAllied: true,
          allianceType: isOffensivePact ? 'OFFENSIVE' : 'DEFENSIVE',
          allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
          hasMilitaryAccess: true,
          score: Math.min(100, rel.score + (isOffensivePact ? 20 : 15)),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        isOffensivePact
          ? `Tam İttifak: ${player.name} - ${sender.name}`
          : `Savunma Paktı: ${player.name} - ${sender.name}`,
        isOffensivePact
          ? `${player.name} ve ${sender.name} 5 yıllık Tam Askerî İttifak antlaşması imzaladı.`
          : `${player.name} ve ${sender.name} ortak tehditlere karşı 5 yıllık Karşılıklı Savunma Paktı kurdu.`,
        'PEACE'
      ),
      toast: isOffensivePact
        ? `${sender.name} ile 5 Yıllık Tam İttifak imzalandı (+20 İlişki)!`
        : `${sender.name} ile 5 Yıllık Savunma Paktı imzalandı (+15 İlişki)!`,
    };
  }

  if (offer.kind === 'MILITARY_ACCESS') {
    const accessGold =
      offer.goldGift && offer.goldGift > 0
        ? Math.min(sender.treasury, offer.goldGift)
        : 0;
    return {
      soundCue: 'treaty',
      ...(accessGold > 0
        ? {
            nations: {
              ...nations,
              [playerNationId]: {
                ...player,
                treasury: player.treasury + accessGold,
              },
              [offer.fromNationId]: {
                ...sender,
                treasury: Math.max(0, sender.treasury - accessGold),
              },
            },
          }
        : {}),
      relations: {
        ...relations,
        [key]: {
          ...rel,
          hasMilitaryAccess: true,
          militaryAccessExpiresAtTick: tick + MILITARY_ACCESS_DURATION_TICKS,
          score: Math.min(100, rel.score + 8),
        },
      },
      toast:
        accessGold > 0
          ? `${sender.name} ile Askerî Geçiş Antlaşması onaylandı (+${accessGold} Altın, +8 İlişki).`
          : `${sender.name} ile Askerî Geçiş Antlaşması onaylandı (+8 İlişki).`,
    };
  }

  // TRIBUTE_GIFT
  const gift = Math.max(120, Math.min(sender.treasury, offer.goldGift || 250));
  return {
    soundCue: 'treaty',
    nations: {
      ...nations,
      [playerNationId]: {
        ...player,
        treasury: player.treasury + gift,
      },
      [offer.fromNationId]: {
        ...sender,
        treasury: Math.max(0, sender.treasury - gift),
      },
    },
    relations: {
      ...relations,
      [key]: {
        ...rel,
        score: Math.min(100, rel.score + 12),
      },
    },
    newsEvents: prependNews(
      newsEvents,
      tick,
      gameMode,
      `Diplomatik Hediye: ${sender.name}`,
      `${sender.name}, iyi niyet göstergesi olarak ${player.name} hazinesine +${gift} Altın gönderdi.`,
      'ECONOMY'
    ),
    toast: `${sender.name} diplomatik hediyesi kabul edildi (+${gift} Altın, +12 İlişki)!`,
  };
}
