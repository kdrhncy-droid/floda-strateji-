import { INCITE_REBELLION_ENABLED } from '../rebellionSettings';
import {
  ActiveWar,
  ArmyMovement,
  CasusBelliOption,
  DiplomaticActionType,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { applyAbsurdCasusBelliDiplomaticFallout } from '../warJustificationEngine';
import {
  applyConquestDiplomaticPenalty,
  evaluateWorldCoalitionAt100AE,
  getEmbargoingNationIds,
  getOrCreateRelation,
  isAtWar,
  purgeEliminatedNationDiplomacy,
  relationKey,
  WAR_DECLARATION_BASE_AE,
} from '../core/diplomacyHelpers';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import {
  adjustAggressiveExpansionGain,
  resolveWarParticipants,
} from '../simulationEngine';
import { evaluateWartimeAiOperations } from '../aiAndRebellionEngine';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../seasonSupplyAndAiProfile';
import { sound } from '../../utils/soundEngine';
import { computeTechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  BROKEN_NAP_TRUCE_TICKS,
  formatRemainingDurationShort,
  MILITARY_ACCESS_DURATION_TICKS,
} from '../diplomaticRealismEngine';
import { evaluateDiplomaticProposal } from '../diplomaticProposalEngine';
import {
  DomainActionPatch,
  DIPLOMACY_POINT_COSTS,
  spendDiplomacyPoints,
  prependNews,
} from './diplomacyActionHelpers';

export function calculateVassalAnnexCost(
  vassalNationId: string,
  territories: Record<string, Territory>
): number {
  const provCount = Object.values(territories).filter(
    (t) => t && t.ownerId === vassalNationId
  ).length;
  return Math.min(1200, 350 + Math.max(1, provCount) * 150);
}

export function calculateMilitaryAccessOfferCost(
  targetNationId: string,
  territories: Record<string, Territory>,
  relationScore: number
): number {
  const provCount = Object.values(territories).filter(
    (t) => t && t.ownerId === targetNationId
  ).length;
  const baseGold = 110 + Math.min(8, Math.max(1, provCount)) * 22;
  const relMult =
    relationScore < -15 ? 1.35 : relationScore < 0 ? 1.15 : 1.0;
  const rounded = Math.round((baseGold * relMult) / 10) * 10;
  return Math.max(120, Math.min(380, rounded));
}

export function evaluateMilitaryAccessUltimatumStrength(params: {
  requesterNationId: string;
  targetNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  requesterArmyOverride?: number;
}): {
  willAccept: boolean;
  requesterArmy: number;
  effectiveTargetStrength: number;
  requiredRatio: number;
  actualRatio: number;
  personalityShortLabel: string;
} {
  const {
    requesterNationId,
    targetNationId,
    nations,
    territories,
    relations,
    requesterArmyOverride = 0,
  } = params;

  const target = nations[targetNationId];
  const allTerrs = Object.values(territories);
  let ownedAndStationedRequester = 0;
  let targetArmy = 0;
  for (const t of allTerrs) {
    if (!t) continue;
    if (t.ownerId === requesterNationId) {
      ownedAndStationedRequester += t.garrison || 0;
    } else if (t.ownerId === targetNationId) {
      targetArmy += t.garrison || 0;
    }
    if (t.stationedArmies && t.stationedArmies.length > 0) {
      for (const st of t.stationedArmies) {
        if (st?.ownerId === requesterNationId) {
          ownedAndStationedRequester += st.troops || 0;
        }
      }
    }
  }
  const requesterArmy = Math.max(requesterArmyOverride, ownedAndStationedRequester);

  let allyArmy = 0;
  for (const other of Object.values(nations)) {
    if (
      !other ||
      other.isEliminated ||
      other.id === requesterNationId ||
      other.id === targetNationId
    ) {
      continue;
    }
    const r = getOrCreateRelation(relations, targetNationId, other.id);
    if (r.isAllied || Boolean(r.allianceType)) {
      allyArmy += allTerrs
        .filter((t) => t && t.ownerId === other.id)
        .reduce((s, t) => s + (t.garrison || 0), 0);
    }
  }

  const effectiveTargetStrength = Math.max(
    2500,
    targetArmy + Math.round(allyArmy * 0.3)
  );
  const targetPersonality = target
    ? resolveNationAiPersonality(target, territories)
    : 'DEFENDER';
  const meta = AI_PERSONALITY_META[targetPersonality];
  const requiredRatio = Number((1.35 * meta.ultimatumResistance).toFixed(2));
  const actualRatio = Number(
    (requesterArmy / Math.max(1, effectiveTargetStrength)).toFixed(2)
  );

  return {
    willAccept: requesterArmy >= effectiveTargetStrength * requiredRatio,
    requesterArmy,
    effectiveTargetStrength,
    requiredRatio,
    actualRatio,
    personalityShortLabel: meta.shortLabel,
  };
}

export function executeDiplomaticActionDomain(params: {
  targetNationId: string;
  action: DiplomaticActionType;
  playerNationId: string;
  totalPlayerGarrison: number;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements?: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  calledAllyIds?: string[];
  casusBelli?: CasusBelliOption;
}): DomainActionPatch {
  const {
    targetNationId,
    action,
    playerNationId,
    totalPlayerGarrison,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    movements = [],
    newsEvents,
    calledAllyIds,
    casusBelli,
  } = params;

  const playerNation = nations[playerNationId];
  const target = nations[targetNationId];
  if (!playerNation || !target) return {};

  const key = relationKey(playerNationId, targetNationId);
  const currentRel = getOrCreateRelation(relations, playerNationId, targetNationId);
  const playerAdvMods = computeTechAdvantageModifiers(playerNation);

  if (action === 'IMPROVE') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return { toast: `${target.name} ile savaş halindeyken elçilik heyeti gönderilemez.` };
    }
    if (currentRel.score >= 100) {
      return { toast: `${target.name} ile ilişkileriniz zaten en üst seviyede (+100).` };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.IMPROVE || 0
    );
    if ('error' in spent) return { toast: spent.error };
    sound.playTreaty();
    const dailyImprove = 1 + Math.min(1, Math.floor(playerAdvMods.diplomaticRelationAcceptanceBonus / 8));
    return {
      nations: {
        ...nations,
        [playerNationId]: spent.nation,
      },
      startEnvoy: {
        targetNationId,
        mission: 'IMPROVE',
        dailyDelta: dailyImprove,
        daysRemaining: 30,
        totalDays: 30,
        startScore: currentRel.score,
      },
      toast: `${target.name} başkentine Elçi Heyeti gönderildi (30 gün boyunca günde +${dailyImprove} İlişki).`,
    };
  }

  if (action === 'DAMAGE') {
    if (currentRel.score <= -100) {
      return { toast: `${target.name} ile ilişkiler zaten en düşük seviyede (-100).` };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.DAMAGE || 5
    );
    if ('error' in spent) return { toast: spent.error };
    sound.playClick();
    return {
      nations: {
        ...nations,
        [playerNationId]: spent.nation,
      },
      startEnvoy: {
        targetNationId,
        mission: 'DAMAGE',
        dailyDelta: -1,
        daysRemaining: 30,
        totalDays: 30,
        startScore: currentRel.score,
      },
      toast: `${target.name} ile ilişkileri düşürme süreci başlatıldı (30 gün boyunca günde -1 İlişki).`,
    };
  }

  if (action === 'INSULT') {
    const lastInsultTick = playerNation.lastInsultTickByNation?.[targetNationId];
    if (typeof lastInsultTick === 'number' && tick - lastInsultTick < 5) {
      const remDays = Math.max(1, 5 - (tick - lastInsultTick));
      return {
        toast: `${target.name} devletine tekrar sert nota/hakaret göndermek için ${remDays} gün beklemelisiniz.`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.INSULT || 0
    );
    if ('error' in spent) return { toast: spent.error };
    sound.playWarHorn();
    const updatedInsultNation: Nation = {
      ...spent.nation,
      prestige: Math.min(100, Number(((spent.nation.prestige ?? 10) + 1).toFixed(1))),
      lastInsultTickByNation: {
        ...(spent.nation.lastInsultTickByNation || {}),
        [targetNationId]: tick,
      },
    };
    const wasAlliedBeforeInsult = Boolean(
      currentRel.isAllied || currentRel.allianceType
    );
    const wasNapBeforeInsult = Boolean(currentRel.hasNonAggression);
    const brokenPactTruce = wasAlliedBeforeInsult
      ? tick + BROKEN_ALLIANCE_TRUCE_TICKS
      : wasNapBeforeInsult
      ? tick + BROKEN_NAP_TRUCE_TICKS
      : 0;
    const insultRelations = {
      ...relations,
      [key]: {
        ...currentRel,
        isAllied: false,
        allianceType: null,
        allianceExpiresAtTick: undefined,
        hasNonAggression: false,
        truceUntilTick: Math.max(currentRel.truceUntilTick || 0, brokenPactTruce),
        score: Math.max(-100, currentRel.score - 30),
      },
    };
    const clonedInsultTerrs = { ...territories };
    const insultEvac = evacuateInvalidStationedArmies({
      territories: clonedInsultTerrs,
      nations,
      relations: insultRelations,
      wars,
    });
    return {
      nations: { ...nations, [playerNationId]: updatedInsultNation },
      ...(insultEvac.evacuatedCount > 0 ? { territories: clonedInsultTerrs } : {}),
      relations: insultRelations,
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Diplomatik Gerilim: ${playerNation.name} - ${target.name}`,
        `${playerNation.name} Dışişleri, ${target.name} sarayına ağır hakaret içeren bir nota gönderdi (-30 İlişki).`,
        'WAR',
        { kind: 'INSULT', actorId: playerNationId, targetId: targetNationId }
      ),
      toast: `${target.name} hükümetine sert diplomatik hakaret gönderildi (-30 İlişki, +1 Prestij).`,
    };
  }

  if (action === 'NON_AGGRESSION') {
    if (!currentRel.hasNonAggression) {
      const napEval = evaluateDiplomaticProposal({
        action: 'NON_AGGRESSION',
        actor: playerNation,
        peer: target,
        nations,
        territories,
        relations,
        wars,
        gameMode,
        totalActorArmyOverride: totalPlayerGarrison,
      });
      if (!napEval.willAccept) {
        return { toast: napEval.summaryReason };
      }
    }
    const spent = currentRel.hasNonAggression
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.NON_AGGRESSION || 0);
    if ('error' in spent) return { toast: spent.error };
    sound.playTreaty();
    const isCancelling = currentRel.hasNonAggression;
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          hasNonAggression: !isCancelling,
          ...(isCancelling
            ? {
                truceUntilTick: Math.max(
                  currentRel.truceUntilTick || 0,
                  tick + BROKEN_NAP_TRUCE_TICKS
                ),
              }
            : {}),
          score: isCancelling
            ? Math.max(-100, currentRel.score - 8)
            : Math.min(100, currentRel.score + 10),
        },
      },
      toast: isCancelling
        ? `${target.name} ile Saldırmazlık Paktı sona erdirildi (-8 İlişki, ${BROKEN_NAP_TRUCE_TICKS} gün zorunlu ateşkes).`
        : `${target.name} ile Karşılıklı Saldırmazlık Paktı imzalandı!`,
    };
  }

  if (action === 'MILITARY_ACCESS') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return {
        toast: `${target.name} ile savaş halindeyken askeri geçiş anlaşması imzalanamaz!`,
      };
    }
    if (!currentRel.hasMilitaryAccess) {
      const accessEval = evaluateDiplomaticProposal({
        action: 'MILITARY_ACCESS',
        actor: playerNation,
        peer: target,
        nations,
        territories,
        relations,
        wars,
        gameMode,
        totalActorArmyOverride: totalPlayerGarrison,
      });
      if (!accessEval.willAccept) {
        return { toast: accessEval.summaryReason };
      }
    }
    const spent = currentRel.hasMilitaryAccess
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.MILITARY_ACCESS || 0);
    if ('error' in spent) return { toast: spent.error };
    sound.playTreaty();
    const isCancelling = currentRel.hasMilitaryAccess;
    const updatedRelations = {
      ...relations,
      [key]: {
        ...currentRel,
        hasMilitaryAccess: !isCancelling,
        militaryAccessExpiresAtTick: isCancelling
          ? undefined
          : tick + MILITARY_ACCESS_DURATION_TICKS,
        score: isCancelling
          ? currentRel.score
          : Math.min(100, currentRel.score + 8),
      },
    };
    let nextTerritories: Record<string, Territory> | undefined;
    if (isCancelling) {
      const clonedTerrs = { ...territories };
      const evac = evacuateInvalidStationedArmies({
        territories: clonedTerrs,
        nations,
        relations: updatedRelations,
        wars,
      });
      if (evac.evacuatedCount > 0) {
        nextTerritories = clonedTerrs;
      }
    }
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      ...(nextTerritories ? { territories: nextTerritories } : {}),
      relations: updatedRelations,
      toast: isCancelling
        ? `${target.name} ile askeri geçiş anlaşması iptal edildi.`
        : `${target.name} topraklarından Askeri Geçiş İzni alındı (2 Yıl / Savaş Süresince)!`,
    };
  }

  if (action === 'OFFER_MILITARY_ACCESS') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return {
        toast: `${target.name} ile savaş halindeyken geçiş teklifi sunulamaz!`,
      };
    }
    if (currentRel.hasMilitaryAccess) {
      return {
        toast: `${target.name} ile zaten aktif Askerî Geçiş İzniniz var.`,
      };
    }
    const offerAccessEval = evaluateDiplomaticProposal({
      action: 'OFFER_MILITARY_ACCESS',
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: totalPlayerGarrison,
    });
    if (!offerAccessEval.willAccept) {
      return { toast: offerAccessEval.summaryReason };
    }
    const goldCost = calculateMilitaryAccessOfferCost(
      targetNationId,
      territories,
      currentRel.score
    );
    if (playerNation.treasury < goldCost) {
      return {
        toast: `${target.name} devletine geçiş teklifi sunmak için ${goldCost} Altın gerekli (Mevcut: ${Math.floor(playerNation.treasury)}).`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.OFFER_MILITARY_ACCESS || 10
    );
    if ('error' in spent) return { toast: spent.error };

    sound.playTreaty();
    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...spent.nation,
          treasury: spent.nation.treasury - goldCost,
        },
        [targetNationId]: {
          ...target,
          treasury: (target.treasury || 0) + goldCost,
        },
      },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          hasMilitaryAccess: true,
          militaryAccessExpiresAtTick: tick + MILITARY_ACCESS_DURATION_TICKS,
          score: Math.min(100, currentRel.score + 10),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Geçiş Antlaşması: ${playerNation.name} & ${target.name}`,
        `${playerNation.name}, ${goldCost} Altın diplomatik ödeme karşılığında ${target.name} topraklarından geçici Askerî Geçiş İzni aldı.`,
        'PEACE'
      ),
      toast: `${target.name}, ${goldCost} Altın teklifinizi kabul ederek ordularınıza Askerî Geçiş İzni açtı (+10 İlişki)!`,
    };
  }

  if (action === 'ULTIMATUM_MILITARY_ACCESS') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return {
        toast: `${target.name} ile zaten savaş halindesiniz.`,
      };
    }
    if (currentRel.hasMilitaryAccess) {
      return {
        toast: `${target.name} topraklarından zaten geçiş izniniz bulunuyor.`,
      };
    }
    if (
      currentRel.isAllied ||
      Boolean(currentRel.allianceType) ||
      currentRel.hasNonAggression
    ) {
      return {
        toast: `${target.name} ile aktif pakt/ittifak varken geçiş ültimatomu gönderilemez; normal geçiş veya altın teklifi kullanın.`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.ULTIMATUM_MILITARY_ACCESS || 15
    );
    if ('error' in spent) return { toast: spent.error };

    const check = evaluateMilitaryAccessUltimatumStrength({
      requesterNationId: playerNationId,
      targetNationId,
      nations,
      territories,
      relations,
      requesterArmyOverride: totalPlayerGarrison,
    });

    if (check.willAccept) {
      sound.playTreaty();
      return {
        nations: {
          ...nations,
          [playerNationId]: {
            ...spent.nation,
            prestige: Math.min(
              100,
              Number(((spent.nation.prestige ?? 10) + 2).toFixed(1))
            ),
          },
        },
        relations: {
          ...relations,
          [key]: {
            ...currentRel,
            hasMilitaryAccess: true,
            militaryAccessExpiresAtTick: tick + MILITARY_ACCESS_DURATION_TICKS,
            score: Math.max(-100, currentRel.score - 20),
          },
        },
        newsEvents: prependNews(
          newsEvents,
          tick,
          gameMode,
          `Geçiş Ültimatomu Kabul Edildi: ${target.name}`,
          `${target.name} hükümeti, ${playerNation.name} ordusunun ezici güç üstünlüğü karşısında geri adım atarak sınırlarından Askerî Geçiş İzni açmak zorunda kaldı.`,
          'WAR'
        ),
        toast: `${target.name}, askeri gücümüz karşısında ültimatoma boyun eğdi ve Askerî Geçiş İzni verdi! (-20 İlişki, +2 Prestij)`,
      };
    }

    sound.playWarHorn();
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          score: Math.max(-100, currentRel.score - 25),
        },
      },
      toast: `${target.name} (${check.personalityShortLabel}) geçiş ültimatomunu reddetti! (-25 İlişki; en az ${check.requiredRatio}x askeri güç gerekir, mevcut ${check.actualRatio}x)`,
    };
  }

  if (action === 'TRADE') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return { toast: 'Savaş halindeki bir devletle ticaret anlaşması imzalanamaz!' };
    }
    if (!currentRel.hasTradeAgreement) {
      const tradeEval = evaluateDiplomaticProposal({
        action: 'TRADE',
        actor: playerNation,
        peer: target,
        nations,
        territories,
        relations,
        wars,
        gameMode,
        totalActorArmyOverride: totalPlayerGarrison,
      });
      if (!tradeEval.willAccept) {
        return { toast: tradeEval.summaryReason };
      }
    }
    const spent = currentRel.hasTradeAgreement
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.TRADE || 0);
    if ('error' in spent) return { toast: spent.error };
    sound.playTreaty();
    const isCancelling = currentRel.hasTradeAgreement;
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          hasTradeAgreement: !isCancelling,
          ...(isCancelling
            ? {}
            : { hasEmbargo: false, embargoingNationIds: [] }),
          score: isCancelling
            ? Math.max(-100, currentRel.score - 5)
            : Math.min(100, currentRel.score + 10),
        },
      },
      toast: isCancelling
        ? `${target.name} ile ticaret anlaşması feshedildi (-5 İlişki).`
        : `${target.name} ile Serbest Ticaret Anlaşması imzalandı!`,
    };
  }

  if (action === 'KICK_ALLY') {
    if (!currentRel.isAllied && !currentRel.allianceType) {
      return {
        toast: `${target.name} ile feshedilecek aktif bir müttefiklik bulunmuyor.`,
      };
    }

    sound.playClick();
    const updatedRelations = {
      ...relations,
      [key]: {
        ...currentRel,
        isAllied: false,
        allianceType: null,
        allianceExpiresAtTick: undefined,
        hasMilitaryAccess: false,
        militaryAccessExpiresAtTick: undefined,
        truceUntilTick: Math.max(
          currentRel.truceUntilTick || 0,
          tick + BROKEN_ALLIANCE_TRUCE_TICKS
        ),
        score: Math.max(-100, currentRel.score - 25),
      },
    };

    // If player is a war leader sharing a coalition war with this kicked ally, remove them from our coalition side
    let warsModified = false;
    const nextWars = wars.map((w) => {
      if (
        w.attackerId === playerNationId &&
        targetNationId !== playerNationId &&
        targetNationId !== w.defenderId &&
        w.attackers.includes(targetNationId)
      ) {
        warsModified = true;
        return {
          ...w,
          attackers: w.attackers.filter((id) => id !== targetNationId),
        };
      }
      if (
        w.defenderId === playerNationId &&
        targetNationId !== playerNationId &&
        targetNationId !== w.attackerId &&
        w.defenders.includes(targetNationId)
      ) {
        warsModified = true;
        return {
          ...w,
          defenders: w.defenders.filter((id) => id !== targetNationId),
        };
      }
      return w;
    });

    const clonedTerrs = { ...territories };
    const evac = evacuateInvalidStationedArmies({
      territories: clonedTerrs,
      nations,
      relations: updatedRelations,
      wars: warsModified ? nextWars : wars,
      playerNationId,
    });

    return {
      ...(evac.evacuatedCount > 0 ? { territories: clonedTerrs } : {}),
      ...(warsModified ? { wars: nextWars } : {}),
      relations: updatedRelations,
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `${playerNation.name}, ${target.name} Devletini İttifaktan Çıkardı`,
        `${playerNation.name} tek taraflı kararla ${target.name} ile müttefikliği feshetti (${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes).`,
        'COALITION'
      ),
      toast: `${target.name} ittifaktan kovuldu! (-25 İlişki, ${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes)`,
    };
  }

  if (action === 'RENEW_ALLIANCE') {
    if (!currentRel.isAllied && !currentRel.allianceType) {
      return { toast: `${target.name} ile yenilenecek aktif bir ittifak bulunmuyor.` };
    }
    const renewEval = evaluateDiplomaticProposal({
      action: 'RENEW_ALLIANCE',
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: totalPlayerGarrison,
    });
    if (!renewEval.willAccept) {
      return { toast: renewEval.summaryReason };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.RENEW_ALLIANCE || 15
    );
    if ('error' in spent) return { toast: spent.error };

    const nextExpiry = tick + ALLIANCE_DURATION_TICKS;
    sound.playTreaty();
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          allianceExpiresAtTick: nextExpiry,
          score: Math.min(100, currentRel.score + 8),
        },
      },
      toast: `${target.name} ile ittifak 5 yıl (${formatRemainingDurationShort(ALLIANCE_DURATION_TICKS)}) daha uzatıldı!`,
    };
  }

  if (
    action === 'DEFENSIVE_PACT' ||
    (action === 'ALLIANCE' && currentRel.allianceType === 'DEFENSIVE')
  ) {
    const isCurrentlyDefensive = currentRel.allianceType === 'DEFENSIVE';
    if (isCurrentlyDefensive) {
      sound.playClick();
      const updatedRelations = {
        ...relations,
        [key]: {
          ...currentRel,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
          truceUntilTick: Math.max(
            currentRel.truceUntilTick || 0,
            tick + BROKEN_ALLIANCE_TRUCE_TICKS
          ),
          score: Math.max(-100, currentRel.score - 12),
        },
      };
      const clonedTerrs = { ...territories };
      const evac = evacuateInvalidStationedArmies({
        territories: clonedTerrs,
        nations,
        relations: updatedRelations,
        wars,
      });
      return {
        ...(evac.evacuatedCount > 0 ? { territories: clonedTerrs } : {}),
        relations: updatedRelations,
        newsEvents: prependNews(
          newsEvents,
          tick,
          gameMode,
          `${playerNation.name} - ${target.name} Savunma Paktı Sona Erdi`,
          `${playerNation.name} ve ${target.name} arasındaki Karşılıklı Savunma Paktı feshedildi (${BROKEN_ALLIANCE_TRUCE_TICKS} gün ateşkes).`,
          'PEACE'
        ),
        toast: `${target.name} ile Karşılıklı Savunma Paktı feshedildi (-12 İlişki, ${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes).`,
      };
    }

    const defEval = evaluateDiplomaticProposal({
      action: 'DEFENSIVE_PACT',
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: totalPlayerGarrison,
    });
    if (!defEval.willAccept) {
      return { toast: defEval.summaryReason };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.DEFENSIVE_PACT || 0
    );
    if ('error' in spent) return { toast: spent.error };

    sound.playTreaty();
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          isAllied: true,
          allianceType: 'DEFENSIVE',
          allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
          hasMilitaryAccess: true,
          score: Math.min(100, currentRel.score + 15),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `${playerNation.name} - ${target.name} Savunma Paktı (5 Yıl)`,
        `${playerNation.name} ve ${target.name} 5 yıllık Karşılıklı Savunma Paktı imzaladı.`,
        'PEACE'
      ),
      toast: `${target.name} ile 5 Yıllık Karşılıklı Savunma Paktı imzalandı!`,
    };
  }

  if (
    action === 'OFFENSIVE_PACT' ||
    (action === 'ALLIANCE' && currentRel.allianceType !== 'DEFENSIVE')
  ) {
    const isCurrentlyOffensive = currentRel.allianceType === 'OFFENSIVE';
    if (isCurrentlyOffensive) {
      sound.playClick();
      const updatedRelations = {
        ...relations,
        [key]: {
          ...currentRel,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
          truceUntilTick: Math.max(
            currentRel.truceUntilTick || 0,
            tick + BROKEN_ALLIANCE_TRUCE_TICKS
          ),
          score: Math.max(-100, currentRel.score - 15),
        },
      };
      const clonedTerrs = { ...territories };
      const evac = evacuateInvalidStationedArmies({
        territories: clonedTerrs,
        nations,
        relations: updatedRelations,
        wars,
      });
      return {
        ...(evac.evacuatedCount > 0 ? { territories: clonedTerrs } : {}),
        relations: updatedRelations,
        newsEvents: prependNews(
          newsEvents,
          tick,
          gameMode,
          `${playerNation.name} - ${target.name} Saldırı Paktı Sona Erdi`,
          `${playerNation.name} ve ${target.name} arasındaki Saldırı ve Askeri Koalisyon Paktı feshedildi (${BROKEN_ALLIANCE_TRUCE_TICKS} gün ateşkes).`,
          'PEACE'
        ),
        toast: `${target.name} ile Saldırı Paktı feshedildi (-15 İlişki, ${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes).`,
      };
    }

    const offEval = evaluateDiplomaticProposal({
      action: 'OFFENSIVE_PACT',
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: totalPlayerGarrison,
    });
    if (!offEval.willAccept) {
      return { toast: offEval.summaryReason };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.OFFENSIVE_PACT || 0
    );
    if ('error' in spent) return { toast: spent.error };

    sound.playTreaty();
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          isAllied: true,
          allianceType: 'OFFENSIVE',
          allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
          hasMilitaryAccess: true,
          score: Math.min(100, currentRel.score + 25),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `${playerNation.name} - ${target.name} Saldırı Paktı (5 Yıl)`,
        `${playerNation.name} ve ${target.name} 5 yıllık Saldırı ve Tam Askeri İttifak Paktı imzaladı!`,
        'PEACE'
      ),
      toast: `${target.name} ile 5 Yıllık Saldırı Paktı imzalandı! Ortak savaş ilanlarına katılacaktır.`,
    };
  }

  if (action === 'EMBARGO') {
    const embargoingNationIds = getEmbargoingNationIds(currentRel);
    const alreadyEmbargoing = embargoingNationIds.includes(playerNationId);
    const nextEmbargoingNationIds = alreadyEmbargoing
      ? embargoingNationIds.filter((nationId) => nationId !== playerNationId)
      : [...embargoingNationIds, playerNationId];
    const spent = alreadyEmbargoing
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.EMBARGO || 0);
    if ('error' in spent) return { toast: spent.error };
    sound.playClick();
    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          hasEmbargo: nextEmbargoingNationIds.length > 0,
          embargoingNationIds: nextEmbargoingNationIds,
          hasTradeAgreement: alreadyEmbargoing
            ? currentRel.hasTradeAgreement
            : false,
          score: alreadyEmbargoing
            ? Math.min(100, currentRel.score + 10)
            : Math.max(-100, currentRel.score - 20),
        },
      },
      toast: alreadyEmbargoing
        ? `${target.name} üzerindeki ticaret ambargosu kaldırıldı (+10 İlişki).`
        : `${target.name} ekonomisine Ticaret Ambargosu uygulandı (-20 İlişki)!`,
    };
  }

  if (action === 'ULTIMATUM_VASSAL') {
    if (target.vassalOf === playerNationId) {
      return { toast: `${target.name} zaten sizin vasalınız.` };
    }
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return { toast: 'Savaş halindeki bir devlete barışçıl vasallık ültimatomu verilemez.' };
    }
    const spent = spendDiplomacyPoints(playerNation, 20);
    if ('error' in spent) return { toast: spent.error };

    const targetArmy = Object.values(territories)
      .filter((t) => t.ownerId === targetNationId)
      .reduce((s, t) => s + t.garrison, 0);
    const targetPersonality = resolveNationAiPersonality(target, territories);
    const meta = AI_PERSONALITY_META[targetPersonality];
    const requiredRatio = Number((1.85 * meta.ultimatumResistance).toFixed(2));

    if (totalPlayerGarrison >= Math.max(4000, targetArmy) * requiredRatio) {
      sound.playTreaty();
      return {
        nations: {
          ...nations,
          [playerNationId]: {
            ...spent.nation,
            aggressiveExpansion: Math.min(
              100,
              spent.nation.aggressiveExpansion +
                adjustAggressiveExpansionGain(spent.nation, 5)
            ),
          },
          [targetNationId]: {
            ...target,
            vassalOf: playerNationId,
          },
        },
        relations: {
          ...relations,
          [key]: {
            ...currentRel,
            score: Math.max(-100, currentRel.score - 10),
          },
        },
        newsEvents: prependNews(
          newsEvents,
          tick,
          gameMode,
          `${target.name} Egemenliğimize Girdi`,
          `${target.name} hükümeti askeri ültimatomu kabul ederek ${playerNation.name} vasalı oldu.`,
          'PEACE'
        ),
        toast: `${target.name} askeri gücümüz karşısında ültimatomu kabul etti ve Vasal Devlet oldu!`,
      };
    } else {
      sound.playWarHorn();
      return {
        nations: { ...nations, [playerNationId]: spent.nation },
        relations: {
          ...relations,
          [key]: {
            ...currentRel,
            score: Math.max(-100, currentRel.score - 25),
          },
        },
        toast: `${target.name} (${meta.shortLabel}) ültimatomu reddetti! (-25 İlişki; en az ${requiredRatio}x ordu üstünlüğü gerekir)`,
      };
    }
  }

  if (action === 'ANNEX_VASSAL') {
    if (target.vassalOf !== playerNationId) return {};
    const annexEval = evaluateDiplomaticProposal({
      action: 'ANNEX_VASSAL',
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
      wars,
      gameMode,
      totalActorArmyOverride: totalPlayerGarrison,
    });
    if (!annexEval.willAccept) {
      return { toast: annexEval.summaryReason };
    }
    const annexCost = calculateVassalAnnexCost(targetNationId, territories);
    if (playerNation.treasury < annexCost) {
      return {
        toast: `Vasal entegrasyonu ve tam ilhak için ${annexCost} Altın gerekli.`,
      };
    }
    sound.playTreaty();
    const nextTerrs = { ...territories };
    Object.values(nextTerrs).forEach((t) => {
      if (t.ownerId === targetNationId) {
        nextTerrs[t.id] = {
          ...t,
          ownerId: playerNationId,
          coreOwnerId: playerNationId,
          isCapital: false,
          assimilation: 100,
          isAssimilating: false,
          unrest: 8,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          fiefLordId: undefined,
          constructionQueue: [],
          recruitmentQueue: [],
          missionary: null,
          siege: null,
        };
      }
    });

    const baseNations: Record<string, Nation> = {
      ...nations,
      [playerNationId]: {
        ...playerNation,
        treasury: playerNation.treasury - annexCost,
      },
      [targetNationId]: {
        ...target,
        isEliminated: true,
        vassalOf: null,
      },
    };
    const purged = purgeEliminatedNationDiplomacy({
      eliminatedNationId: targetNationId,
      nations: baseNations,
      relations,
      wars,
    });
    const nextWars = purged.wars || wars;
    evacuateInvalidStationedArmies({
      territories: nextTerrs,
      nations: purged.nations,
      relations: purged.relations,
      wars: nextWars,
    });
    const cleanedMovements = movements.filter(
      (m) => m.ownerId !== targetNationId
    );

    return {
      territories: nextTerrs,
      nations: purged.nations,
      relations: purged.relations,
      ...(purged.wars ? { wars: purged.wars } : {}),
      ...(cleanedMovements.length !== movements.length
        ? { movements: cleanedMovements }
        : {}),
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `${target.name} Barışçıl Olarak İlhak Edildi`,
        `Vasal statüsündeki ${target.name}, tüm eyaletleriyle birlikte doğrudan ${playerNation.name} sınırlarına katıldı.`,
        'PEACE'
      ),
      toast: `${target.name} (-${annexCost} Altın) barışçıl olarak imparatorluğa ilhak edildi!`,
    };
  }

  if (action === 'DECLARE_WAR') {
    if (isAtWar(wars, playerNationId, targetNationId)) return {};
    if (currentRel.isAllied || currentRel.allianceType) {
      return {
        toast: `${target.name} ile aktif müttefiklik/pakt bulunuyor! Savaş ilanı için önce ittifakı feshedin.`,
      };
    }
    if (currentRel.hasNonAggression) {
      return {
        toast: `${target.name} ile Saldırmazlık Paktı aktif! Savaş ilanı için önce paktı iptal edin.`,
      };
    }
    if (currentRel.truceUntilTick > tick) {
      const remDays = Math.max(1, currentRel.truceUntilTick - tick);
      return {
        toast: `${target.name} ile ateşkes devam ediyor (${remDays} gün kaldı). Ateşkes bitmeden savaş ilan edilemez.`,
      };
    }
    if (!casusBelli && currentRel.score > -30) {
      return {
        toast: `${target.name} ile ilişkileriniz yüksek (${currentRel.score > 0 ? `+${currentRel.score}` : currentRel.score})! Savaş ilanı için ilişki -30 veya altında olmalı (Önce 'Hakaret Et' kullanın).`,
      };
    }
    const effectiveDpCost =
      casusBelli && typeof casusBelli.dpCostOverride === 'number'
        ? casusBelli.dpCostOverride
        : DIPLOMACY_POINT_COSTS.DECLARE_WAR || 0;
    const spent =
      effectiveDpCost > 0
        ? spendDiplomacyPoints(playerNation, effectiveDpCost)
        : { nation: playerNation };
    if ('error' in spent) return { toast: spent.error };
    sound.playWarDrum();
    const resolution = resolveWarParticipants(
      playerNationId,
      targetNationId,
      relations,
      nations,
      calledAllyIds,
      tick
    );

    const defAllyNames = resolution.defensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);
    const attAllyNames = resolution.offensiveAlliesCalled
      .map((id) => nations[id]?.name)
      .filter(Boolean);

    const newWar: ActiveWar = {
      id: `war_${Date.now()}`,
      name: `${playerNation.name} - ${target.name} Savaşı`,
      attackerId: playerNationId,
      defenderId: targetNationId,
      attackers: resolution.attackers,
      defenders: resolution.defenders,
      startedTick: tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    };

    const nextWars = [...wars, newWar];
    const penaltyRes = applyConquestDiplomaticPenalty({
      conquerorId: playerNationId,
      victimId: targetNationId,
      provincesTakenCount: 1,
      isFullAnnexation: false,
      nations,
      relations,
    });
    const falloutRes = casusBelli
      ? applyAbsurdCasusBelliDiplomaticFallout({
          attackerId: playerNationId,
          targetId: targetNationId,
          option: casusBelli,
          nations,
          territories,
          relations: penaltyRes.updatedRelations,
        })
      : {
          updatedRelations: penaltyRes.updatedRelations,
          affectedNationIds: [] as string[],
          affectedNationNames: [] as string[],
        };
    const nextRelations: Record<string, DiplomaticRelation> = {
      ...falloutRes.updatedRelations,
      [key]: {
        ...currentRel,
        isAllied: false,
        allianceType: null,
        hasTradeAgreement: false,
        hasNonAggression: false,
        hasMilitaryAccess: false,
        score: -85,
      },
    };

    // Trigger immediate AI war mobilization & counter-attack response so the enemy reacts right away!
    const aiCounter = evaluateWartimeAiOperations({
      nextTick: tick,
      playerNationId,
      nations,
      territories,
      relations: nextRelations,
      wars: nextWars,
      movements,
      aiAggressiveness: 'AGGRESSIVE',
      maxActionsPerPass: 2,
    });

    let warDesc = casusBelli
      ? `${playerNation.name}, "${casusBelli.title}" gerekçesiyle ${target.name} devletine savaş ilan etti.`
      : `${playerNation.name}, ${target.name} devletine resmen savaş ilan etti.`;
    if (falloutRes.affectedNationNames.length > 0 && casusBelli) {
      warDesc += ` Mantıksız savaş bahanesi nedeniyle ${falloutRes.affectedNationNames
        .slice(0, 4)
        .join(', ')} başta olmak üzere ${falloutRes.affectedNationNames.length} devletle ilişkiler (${casusBelli.thirdPartyRelationPenalty}) düştü!`;
    }
    if (attAllyNames.length > 0) {
      warDesc += ` Çağrılan müttefikleriniz (${attAllyNames.join(', ')}) ortak taarruza katıldı.`;
    }
    if (defAllyNames.length > 0) {
      warDesc += ` Hedefin ittifak ortakları (${defAllyNames.join(', ')}) savunmaya katıldı!`;
    }

    let updatedNews = prependNews(
      newsEvents,
      tick,
      gameMode,
      newWar.name,
      warDesc,
      'WAR'
    );
    if (aiCounter?.newsItems.length) {
      for (const item of aiCounter.newsItems) {
        updatedNews = prependNews(
          updatedNews,
          tick,
          gameMode,
          item.title,
          item.description,
          item.type
        );
      }
    }

    const baseAeBeforeMod = Math.max(
      2,
      WAR_DECLARATION_BASE_AE + (casusBelli?.aeDelta ?? 0)
    );
    const warAeGain = adjustAggressiveExpansionGain(
      spent.nation,
      baseAeBeforeMod
    );
    const playerAfterWarAe: Nation = {
      ...spent.nation,
      aggressiveExpansion: Math.min(
        100,
        Number(((spent.nation.aggressiveExpansion || 0) + warAeGain).toFixed(1))
      ),
    };

    const falloutToastSuffix =
      falloutRes.affectedNationNames.length > 0 && casusBelli
        ? ` · Mantıksız bahane: ${falloutRes.affectedNationNames.length} ülke ile ilişki ${casusBelli.thirdPartyRelationPenalty} düştü`
        : '';
    const baseToast =
      defAllyNames.length > 0
        ? `${target.name} ile savaş başladı (+${warAeGain} Agresiflik, Savunma İttifakı: ${defAllyNames.join(', ')})${falloutToastSuffix}`
        : attAllyNames.length > 0
        ? `${target.name} ile savaş başladı (+${warAeGain} Agresiflik, Müttefik: ${attAllyNames.join(', ')})${falloutToastSuffix}`
        : `${target.name} devletine savaş ilan edildi (+${warAeGain} Agresiflik)${falloutToastSuffix}!`;
    const nextNations = {
      ...(aiCounter?.updatedNations || nations),
      [playerNationId]: playerAfterWarAe,
    };

    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: playerNationId,
      nations: nextNations,
      territories: aiCounter?.updatedTerritories || territories,
      relations: aiCounter?.updatedRelations || nextRelations,
      wars: nextWars,
      tick,
      gameMode,
      newsEvents: updatedNews,
      playerNationId,
    });

    const primaryAnnouncement = coalitionRes.warAnnouncement || {
      id: newWar.id,
      warId: newWar.id,
      warName: newWar.name,
      attackerId: playerNationId,
      attackerName: playerNation.name,
      attackerFlagCode: playerNation.flagCode,
      attackerColor: playerNation.color,
      defenderId: targetNationId,
      defenderName: target.name,
      defenderFlagCode: target.flagCode,
      defenderColor: target.color,
      isPlayerAttacker: true,
      isPlayerDefender: false,
      alliesJoinedNames: [...attAllyNames, ...defAllyNames],
      ...(casusBelli ? { casusBelliTitle: casusBelli.title } : {}),
      createdAtMs: Date.now(),
    };

    return {
      nations: nextNations,
      ...(aiCounter?.updatedTerritories
        ? { territories: aiCounter.updatedTerritories }
        : {}),
      ...(aiCounter?.newMovements?.length
        ? { movements: [...movements, ...aiCounter.newMovements] }
        : {}),
      wars: coalitionRes.wars,
      relations: coalitionRes.relations,
      newsEvents: coalitionRes.newsEvents,
      warAnnouncement: primaryAnnouncement,
      toast: coalitionRes.triggered && coalitionRes.toast ? coalitionRes.toast : baseToast,
    };
  }

  // =========================================================================
  // COVERT ESPIONAGE OPERATIONS (Kale Sabotajı, İsyan Kışkırtma, Hazine/Bilim Sızdırma)
  // =========================================================================
  if (action === 'ESPIONAGE_SABOTAGE_FORT') {
    const goldCost = 220;
    if (playerNation.treasury < goldCost) {
      return {
        toast: `Kale Sabotajı için ${goldCost} Altın gerekli (Mevcut: ${Math.floor(playerNation.treasury)}).`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.ESPIONAGE_SABOTAGE_FORT || 25
    );
    if ('error' in spent) return { toast: spent.error };

    const targetProvs = Object.values(territories).filter(
      (t) => t && t.ownerId === targetNationId
    );
    if (targetProvs.length === 0) return {};

    // Prioritize besieged enemy province, or border province facing player, or enemy capital
    const bestFortProv = [...targetProvs].sort((a, b) => {
      const aSiege = a.siege ? 1 : 0;
      const bSiege = b.siege ? 1 : 0;
      if (aSiege !== bSiege) return bSiege - aSiege;
      const aBordersPlayer = a.neighbors.some(
        (nId) => territories[nId]?.ownerId === playerNationId
      )
        ? 1
        : 0;
      const bBordersPlayer = b.neighbors.some(
        (nId) => territories[nId]?.ownerId === playerNationId
      )
        ? 1
        : 0;
      if (aBordersPlayer !== bBordersPlayer) return bBordersPlayer - aBordersPlayer;
      return (
        (b.buildings?.fortress || 0) - (a.buildings?.fortress || 0) ||
        Number(b.isCapital) - Number(a.isCapital) ||
        b.garrison - a.garrison
      );
    })[0];

    const newGarrison = Math.min(
      bestFortProv.garrison,
      Math.max(400, Math.round(bestFortProv.garrison * 0.86))
    );
    const ratio = newGarrison / Math.max(1, bestFortProv.garrison);
    const casualties = Math.max(0, bestFortProv.garrison - newGarrison);
    const currentWallHp = bestFortProv.castleWallHp ?? 100;
    const nextWallHp = Math.min(currentWallHp, Math.min(35, Math.max(15, currentWallHp - 55)));
    const nextSiege = bestFortProv.siege
      ? {
          ...bestFortProv.siege,
          progress: Math.min(95, bestFortProv.siege.progress + 35),
          wallIntegrity: Math.min(35, bestFortProv.siege.wallIntegrity - 45),
        }
      : bestFortProv.siege;

    sound.playClick();
    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...spent.nation,
          treasury: spent.nation.treasury - goldCost,
        },
      },
      territories: {
        ...territories,
        [bestFortProv.id]: {
          ...bestFortProv,
          castleWallHp: nextWallHp,
          garrison: newGarrison,
          units: bestFortProv.units
            ? {
                infantry: Math.round(bestFortProv.units.infantry * ratio),
                armor: Math.round(bestFortProv.units.armor * ratio),
                airDrone: Math.round(bestFortProv.units.airDrone * ratio),
              }
            : { infantry: newGarrison, armor: 0, airDrone: 0 },
          siege: nextSiege,
        },
      },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          score: Math.max(-100, currentRel.score - 15),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Kale Sabotajı: ${bestFortProv.name}`,
        `Casuslarımız ${target.name} kontrolündeki ${bestFortProv.name} kalesinin barut mahzenlerini havaya uçurdu! Sur sağlamlığı %${nextWallHp} seviyesine indi (-${casualties.toLocaleString('tr-TR')} garnizon).`,
        'WAR'
      ),
      toast: `Kale Sabotajı Başarılı: ${bestFortProv.name} surları %${nextWallHp} seviyesine düşürüldü (-${casualties.toLocaleString('tr-TR')} düşman askeri)!`,
    };
  }

  if (action === 'ESPIONAGE_INCITE_REVOLT') {
    if (!INCITE_REBELLION_ENABLED) return { toast: 'İsyan kışkırtma geçici olarak devre dışı.' };
    const goldCost = 260;
    if (playerNation.treasury < goldCost) {
      return {
        toast: `İsyan Kışkırtma için ${goldCost} Altın gerekli (Mevcut: ${Math.floor(playerNation.treasury)}).`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.ESPIONAGE_INCITE_REVOLT || 30
    );
    if ('error' in spent) return { toast: spent.error };

    const targetProvs = Object.values(territories).filter(
      (t) => t && t.ownerId === targetNationId
    );
    if (targetProvs.length === 0) return {};

    // Target province with highest unrest or non-core province first
    const revoltProv = [...targetProvs].sort((a, b) => {
      const aNonCore = a.coreOwnerId !== targetNationId ? 1 : 0;
      const bNonCore = b.coreOwnerId !== targetNationId ? 1 : 0;
      if (aNonCore !== bNonCore) return bNonCore - aNonCore;
      return (b.unrest || 0) - (a.unrest || 0);
    })[0];

    const nextUnrest = Math.min(100, Math.round((revoltProv.unrest || 10) + 42));
    const revoltDamage = Math.min(
      Math.max(300, Math.round(revoltProv.garrison * 0.22)),
      Math.max(0, revoltProv.garrison - 400)
    );
    const nextGarrison = Math.max(0, revoltProv.garrison - revoltDamage);
    const ratio = nextGarrison / Math.max(1, revoltProv.garrison);

    sound.playClick();
    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...spent.nation,
          treasury: spent.nation.treasury - goldCost,
        },
        [targetNationId]: {
          ...target,
          stability: Math.max(15, (target.stability || 70) - 8),
        },
      },
      territories: {
        ...territories,
        [revoltProv.id]: {
          ...revoltProv,
          unrest: nextUnrest,
          garrison: nextGarrison,
          units: revoltProv.units
            ? {
                infantry: Math.round(revoltProv.units.infantry * ratio),
                armor: Math.round(revoltProv.units.armor * ratio),
                airDrone: Math.round(revoltProv.units.airDrone * ratio),
              }
            : { infantry: nextGarrison, armor: 0, airDrone: 0 },
        },
      },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          score: Math.max(-100, currentRel.score - 18),
        },
      },
      newsEvents: prependNews(
        newsEvents,
        tick,
        gameMode,
        `Kışkırtılan Ayaklanma: ${revoltProv.name}`,
        `${revoltProv.name} (${target.name}) eyaletinde gizli ajanların kışkırttığı silahlı milisler ayaklandı! Huzursuzluk %${nextUnrest} seviyesine çıktı (-${revoltDamage.toLocaleString('tr-TR')} garnizon kaybı).`,
        'WAR'
      ),
      toast: `${revoltProv.name} (${target.name}) eyaletinde isyan kışkırtıldı! Huzursuzluk %${nextUnrest}, -${revoltDamage.toLocaleString('tr-TR')} düşman askeri.`,
    };
  }

  if (action === 'ESPIONAGE_SIPHON_TREASURY') {
    const goldCost = 150;
    if (playerNation.treasury < goldCost) {
      return {
        toast: `İstihbarat Sızdırma operasyonu için ${goldCost} Altın gerekli.`,
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.ESPIONAGE_SIPHON_TREASURY || 20
    );
    if ('error' in spent) return { toast: spent.error };

    const availableTreasury = Math.max(0, target.treasury ?? 0);
    const stolenGold = Math.min(
      availableTreasury,
      Math.min(520, Math.max(210, Math.round(availableTreasury * 0.22)))
    );
    const stolenResearch = 35;

    sound.playCoin();
    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...spent.nation,
          treasury: spent.nation.treasury - goldCost + stolenGold,
          researchPoints: Number(
            ((spent.nation.researchPoints || 0) + stolenResearch).toFixed(1)
          ),
        },
        [targetNationId]: {
          ...target,
          treasury: Math.max(0, (target.treasury || 0) - stolenGold),
        },
      },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          score: Math.max(-100, currentRel.score - 12),
        },
      },
      toast: (() => {
        const netGold = stolenGold - goldCost;
        const netStr = netGold >= 0 ? `+${netGold}` : `${netGold}`;
        return `Hazine & Bilim Sızdırıldı (${target.name}): Net ${netStr} Altın ve +${stolenResearch} Araştırma Puanı ele geçirildi!`;
      })(),
    };
  }

  return {};
}
