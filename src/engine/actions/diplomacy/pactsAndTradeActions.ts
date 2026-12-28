import { getEmbargoingNationIds, isAtWar } from '../../core/diplomacyHelpers';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  checkAllianceCapacity,
  checkTradeCapacity,
} from './pactCapacityRules';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  formatRemainingDurationShort,
} from '../../diplomaticRealismEngine';
import { evaluateDiplomaticProposal } from '../../diplomaticProposalEngine';
import { resolveWartimePactWarningText } from './wartimePactWarning';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  prependNews,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import { settleRemainingWarOccupationsAndSieges } from '../peaceSettlementHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';
import { computeWorldPowerRankings } from '../../worldRankings';
import { checkNationEmbargoCapability } from '../../economy/liveCommodityMarketEngine';

export function handlePactsAndTradeAction(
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

  if (action === 'TRADE') {
    if (isAtWar(wars, playerNationId, targetNationId)) {
      const warMsg = `Şu anda ${target.name} ile savaştasınız! Barış yapmadan ticaret anlaşması imzalanamaz.`;
      return {
        toast: 'Savaş halindeki bir devletle ticaret anlaşması imzalanamaz!',
        diplomacyWarning: warMsg,
      };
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
        const warWarn = resolveWartimePactWarningText(tradeEval, target.name);
        return {
          toast: tradeEval.summaryReason,
          ...(warWarn ? { diplomacyWarning: warWarn } : {}),
        };
      }
      const tradeCapacity = checkTradeCapacity({
        actor: playerNation,
        peer: target,
        nations,
        territories,
        relations,
      });
      if (!tradeCapacity.allowed) {
        return { toast: tradeCapacity.reason };
      }
    }
    const spent = currentRel.hasTradeAgreement
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.TRADE || 0);
    if ('error' in spent) return { toast: spent.error };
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
      soundCue: 'treaty',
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
    const opposingSideIds = new Set<string>();
    const nextWars = wars.map((w) => {
      if (
        w.attackerId === playerNationId &&
        targetNationId !== playerNationId &&
        targetNationId !== w.defenderId &&
        w.attackers.includes(targetNationId)
      ) {
        warsModified = true;
        w.defenders.forEach((id) => opposingSideIds.add(id));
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
        w.attackers.forEach((id) => opposingSideIds.add(id));
        return {
          ...w,
          defenders: w.defenders.filter((id) => id !== targetNationId),
        };
      }
      return w;
    });

    const clonedTerrs = { ...territories };
    const clonedNations = { ...nations };
    let occSettled = false;
    if (warsModified && opposingSideIds.size > 0) {
      for (const t of Object.values(clonedTerrs)) {
        if (!t?.isOccupied) continue;
        const rOwner = t.occupiedFromId ?? t.coreOwnerId;
        if ((t.ownerId === targetNationId && rOwner && opposingSideIds.has(rOwner)) ||
            (rOwner === targetNationId && opposingSideIds.has(t.ownerId))) {
          occSettled = true;
          break;
        }
      }
      if (occSettled) {
        settleRemainingWarOccupationsAndSieges(
          clonedTerrs,
          clonedNations,
          [targetNationId],
          Array.from(opposingSideIds),
          new Set<string>(),
          nextWars
        );
      }
    }
    const evac = evacuateInvalidStationedArmies({
      territories: clonedTerrs,
      nations: clonedNations,
      relations: updatedRelations,
      wars: warsModified ? nextWars : wars,
      playerNationId,
    });

    return {
      ...(evac.evacuatedCount > 0 || occSettled ? { territories: clonedTerrs } : {}),
      ...(occSettled ? { nations: clonedNations } : {}),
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
      soundCue: 'click',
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
      const warWarn = resolveWartimePactWarningText(renewEval, target.name);
      return {
        toast: renewEval.summaryReason,
        ...(warWarn ? { diplomacyWarning: warWarn } : {}),
      };
    }
    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.RENEW_ALLIANCE || 15
    );
    if ('error' in spent) return { toast: spent.error };

    const nextExpiry = tick + ALLIANCE_DURATION_TICKS;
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
      soundCue: 'treaty',
      toast: `${target.name} ile ittifak 5 yıl (${formatRemainingDurationShort(ALLIANCE_DURATION_TICKS)}) daha uzatıldı!`,
    };
  }

  if (
    action === 'DEFENSIVE_PACT' ||
    (action === 'ALLIANCE' && currentRel.allianceType === 'DEFENSIVE')
  ) {
    const isCurrentlyDefensive = currentRel.allianceType === 'DEFENSIVE';
    if (isCurrentlyDefensive) {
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
        soundCue: 'click',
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
      const warWarn = resolveWartimePactWarningText(defEval, target.name);
      return {
        toast: defEval.summaryReason,
        ...(warWarn ? { diplomacyWarning: warWarn } : {}),
      };
    }

    const defCapacity = checkAllianceCapacity({
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
    });
    if (!defCapacity.allowed) {
      return { toast: defCapacity.reason };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.DEFENSIVE_PACT || 0
    );
    if ('error' in spent) return { toast: spent.error };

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
      soundCue: 'treaty',
      toast: `${target.name} ile 5 Yıllık Karşılıklı Savunma Paktı imzalandı!`,
    };
  }

  if (
    action === 'OFFENSIVE_PACT' ||
    (action === 'ALLIANCE' && currentRel.allianceType !== 'DEFENSIVE')
  ) {
    const isCurrentlyOffensive = currentRel.allianceType === 'OFFENSIVE';
    if (isCurrentlyOffensive) {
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
        soundCue: 'click',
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
      const warWarn = resolveWartimePactWarningText(offEval, target.name);
      return {
        toast: offEval.summaryReason,
        ...(warWarn ? { diplomacyWarning: warWarn } : {}),
      };
    }

    const offCapacity = checkAllianceCapacity({
      actor: playerNation,
      peer: target,
      nations,
      territories,
      relations,
    });
    if (!offCapacity.allowed) {
      return { toast: offCapacity.reason };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.OFFENSIVE_PACT || 0
    );
    if ('error' in spent) return { toast: spent.error };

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
      soundCue: 'treaty',
      toast: `${target.name} ile 5 Yıllık Saldırı Paktı imzalandı! Ortak savaş ilanlarına katılacaktır.`,
    };
  }

  if (action === 'EMBARGO') {
    const embargoingNationIds = getEmbargoingNationIds(currentRel);
    const alreadyEmbargoing = embargoingNationIds.includes(playerNationId);
    const rankings = computeWorldPowerRankings(nations, territories, [], gameMode);
    const embargoCap = checkNationEmbargoCapability(playerNationId, rankings);
    if (!alreadyEmbargoing && !embargoCap.allowed) {
      return { toast: embargoCap.reason };
    }
    const nextEmbargoingNationIds = alreadyEmbargoing
      ? embargoingNationIds.filter((nationId) => nationId !== playerNationId)
      : [...embargoingNationIds, playerNationId];
    const spent = alreadyEmbargoing
      ? { nation: playerNation }
      : spendDiplomacyPoints(playerNation, DIPLOMACY_POINT_COSTS.EMBARGO || 0);
    if ('error' in spent) return { toast: spent.error };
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
      soundCue: 'click',
      toast: alreadyEmbargoing
        ? `${target.name} üzerindeki ticaret ambargosu kaldırıldı (+10 İlişki).`
        : `${target.name} ekonomisine ${embargoCap.tierLabel} uygulandı (-20 İlişki, +%${embargoCap.importSurchargePct} Karaborsa İthalat Darbesi)!`,
    };
  }

  return null;
}
