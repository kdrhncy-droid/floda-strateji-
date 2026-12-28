import type {
  DiplomaticRelation,
  Nation,
  Territory,
} from '../../../types/game';
import { getOrCreateRelation, isAtWar } from '../../core/diplomacyHelpers';
import { checkNonAggressionCapacity } from './pactCapacityRules';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../../seasonSupplyAndAiProfile';
import { computeTechAdvantageModifiers } from '../../researchAndAdvantagesEngine';
import {
  BROKEN_ALLIANCE_TRUCE_TICKS,
  BROKEN_NAP_TRUCE_TICKS,
  MILITARY_ACCESS_DURATION_TICKS,
} from '../../diplomaticRealismEngine';
import { evaluateDiplomaticProposal } from '../../diplomaticProposalEngine';
import { resolveWartimePactWarningText } from './wartimePactWarning';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  prependNews,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';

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

export function handleRelationsAndAccessAction(
  ctx: DiplomaticActionContext
): DomainActionPatch | null {
  const {
    targetNationId,
    action,
    playerNationId,
    playerNation,
    target,
    key,
    currentRel,
    totalPlayerGarrison,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    newsEvents,
  } = ctx;

  if (action === 'IMPROVE') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      return { toast: `${target.name} ile savaş halindeyken elçilik heyeti gönderilemez.` };
    }
    const lockUntil = currentRel.improveLockedUntilTick ?? 0;
    const lockedByTarget =
      !currentRel.improveLockedByNationId ||
      currentRel.improveLockedByNationId === targetNationId;
    if (lockUntil > tick && lockedByTarget) {
      const remDays = Math.max(1, lockUntil - tick);
      return {
        toast: `${target.name} sizinle ilişkilerini düşürdüğü için ${remDays} gün boyunca İlişki Geliştir kapalı (Hediye göndererek yumuşatabilirsiniz).`,
      };
    }
    if (currentRel.score >= 100) {
      return { toast: `${target.name} ile ilişkileriniz zaten en üst seviyede (+100).` };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.IMPROVE || 0
    );
    if ('error' in spent) return { toast: spent.error };
    const playerAdvMods = computeTechAdvantageModifiers(playerNation);
    const dailyImprove =
      1 + Math.min(1, Math.floor(playerAdvMods.diplomaticRelationAcceptanceBonus / 8));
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
      soundCue: 'treaty',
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
      soundCue: 'click',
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
      soundCue: 'warHorn',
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
        const warWarn = resolveWartimePactWarningText(napEval, target.name);
        return {
          toast: napEval.summaryReason,
          ...(warWarn ? { diplomacyWarning: warWarn } : {}),
        };
      }
      const napCapacity = checkNonAggressionCapacity({
        actor: playerNation,
        peer: target,
        nations,
        territories,
        relations,
      });
      if (!napCapacity.allowed) {
        return { toast: napCapacity.reason };
      }
    }
    const spent = currentRel.hasNonAggression
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.NON_AGGRESSION || 0);
    if ('error' in spent) return { toast: spent.error };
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
      soundCue: 'treaty',
      toast: isCancelling
        ? `${target.name} ile Saldırmazlık Paktı sona erdirildi (-8 İlişki, ${BROKEN_NAP_TRUCE_TICKS} gün zorunlu ateşkes).`
        : `${target.name} ile Karşılıklı Saldırmazlık Paktı imzalandı!`,
    };
  }

  if (action === 'MILITARY_ACCESS') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      const warMsg = `Şu anda ${target.name} ile savaştasınız! Askeri geçiş anlaşması imzalanamaz.`;
      return {
        toast: warMsg,
        diplomacyWarning: warMsg,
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
        const warWarn = resolveWartimePactWarningText(accessEval, target.name);
        return {
          toast: accessEval.summaryReason,
          ...(warWarn ? { diplomacyWarning: warWarn } : {}),
        };
      }
    }
    const spent = currentRel.hasMilitaryAccess
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.MILITARY_ACCESS || 0);
    if ('error' in spent) return { toast: spent.error };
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
      soundCue: 'treaty',
      toast: isCancelling
        ? `${target.name} ile kara geçiş anlaşması iptal edildi.`
        : `${target.name} topraklarından Kara Geçiş İzni alındı (2 Yıl / Savaş Süresince)!`,
    };
  }

  if (action === 'OFFER_MILITARY_ACCESS') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      const warMsg = `Şu anda ${target.name} ile savaştasınız! Geçiş teklifi sunulamaz.`;
      return {
        toast: warMsg,
        diplomacyWarning: warMsg,
      };
    }
    if (currentRel.hasMilitaryAccess) {
      return {
        toast: `${target.name} ile zaten aktif Kara Geçiş İzniniz var.`,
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
      const warWarn = resolveWartimePactWarningText(offerAccessEval, target.name);
      return {
        toast: offerAccessEval.summaryReason,
        ...(warWarn ? { diplomacyWarning: warWarn } : {}),
      };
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
        `Kara Geçiş Antlaşması: ${playerNation.name} & ${target.name}`,
        `${playerNation.name}, ${goldCost} Altın diplomatik ödeme karşılığında ${target.name} topraklarından geçici Kara Geçiş İzni aldı.`,
        'PEACE'
      ),
      soundCue: 'treaty',
      toast: `${target.name}, ${goldCost} Altın teklifinizi kabul ederek ordularınıza Kara Geçiş İzni açtı (+10 İlişki)!`,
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
          `Kara Geçiş Ültimatomu Kabul Edildi: ${target.name}`,
          `${target.name} hükümeti, ${playerNation.name} ordusunun ezici güç üstünlüğü karşısında geri adım atarak sınırlarından Kara Geçiş İzni açmak zorunda kaldı.`,
          'WAR'
        ),
        soundCue: 'treaty',
        toast: `${target.name}, askeri gücümüz karşısında ültimatoma boyun eğdi ve Kara Geçiş İzni verdi! (-20 İlişki, +2 Prestij)`,
      };
    }

    return {
      nations: { ...nations, [playerNationId]: spent.nation },
      relations: {
        ...relations,
        [key]: {
          ...currentRel,
          score: Math.max(-100, currentRel.score - 25),
        },
      },
      soundCue: 'warHorn',
      toast: `${target.name} (${check.personalityShortLabel}) geçiş ültimatomunu reddetti! (-25 İlişki; en az ${check.requiredRatio}x askeri güç gerekir, mevcut ${check.actualRatio}x)`,
    };
  }

  return null;
}
