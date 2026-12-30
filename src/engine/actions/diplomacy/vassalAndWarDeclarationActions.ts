import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../../../types/game';
import { applyAbsurdCasusBelliDiplomaticFallout } from '../../warJustificationEngine';
import {
  applyConquestDiplomaticPenalty,
  evaluateWorldCoalitionAt100AE,
  isAtWar,
  purgeEliminatedNationDiplomacy,
  WAR_DECLARATION_BASE_AE,
} from '../../core/diplomacyHelpers';
import { clearOpposingWarPacts } from '../../core/warPactCleanup';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  adjustAggressiveExpansionGain,
  resolveWarParticipants,
} from '../../simulationEngine';
import { evaluateWartimeAiOperations } from '../../aiAndRebellionEngine';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../../seasonSupplyAndAiProfile';
import { evaluateDiplomaticProposal } from '../../diplomaticProposalEngine';
import {
  applyRealisticWarDeclarationFallout,
  getRealisticGeopoliticsModifiers,
} from '../../realisticGeopolitics';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  prependNews,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';
import {
  computeVassalLibertyProfile,
  VASSAL_ANNEX_MAX_LIBERTY_DESIRE,
} from '../../vassalGovernanceEngine';

export function calculateVassalAnnexCost(
  vassalNationId: string,
  territories: Record<string, Territory>
): number {
  const provCount = Object.values(territories).filter(
    (t) => t && t.ownerId === vassalNationId
  ).length;
  return Math.min(1200, 350 + Math.max(1, provCount) * 150);
}

export function handleVassalAndWarDeclarationAction(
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
    movements,
    newsEvents,
    calledAllyIds,
    casusBelli,
  } = ctx;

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
        soundCue: 'treaty',
        toast: `${target.name} askeri gücümüz karşısında ültimatomu kabul etti ve Vasal Devlet oldu!`,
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
      toast: `${target.name} (${meta.shortLabel}) ültimatomu reddetti! (-25 İlişki; en az ${requiredRatio}x ordu üstünlüğü gerekir)`,
    };
  }

  if (action === 'ANNEX_VASSAL') {
    if (target.vassalOf !== playerNationId) return {};
    const libertyProf = computeVassalLibertyProfile({
      vassal: target,
      overlord: playerNation,
      territories,
      relations,
      wars,
      currentTick: tick,
    });
    if (!libertyProf.canAnnexByLiberty) {
      return {
        toast: `${target.name} ilhak edilemiyor: Bağımsızlık isteği %${libertyProf.libertyDesire} (ilhak için <%${VASSAL_ANNEX_MAX_LIBERTY_DESIRE} olmalı; haracı düşürün veya yatıştırın).`,
      };
    }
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
      soundCue: 'treaty',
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
    const nextRelations: Record<string, DiplomaticRelation> = clearOpposingWarPacts(
      {
        ...falloutRes.updatedRelations,
        [key]: {
          ...currentRel,
          isAllied: false,
          allianceType: null,
          allianceExpiresAtTick: undefined,
          hasTradeAgreement: false,
          hasNonAggression: false,
          hasMilitaryAccess: false,
          militaryAccessExpiresAtTick: undefined,
          hasMilitaryBase: false,
          militaryBaseHolderId: undefined,
          militaryBaseExpiresAtTick: undefined,
          militaryBaseTerritoryId: undefined,
          truceUntilTick: 0,
          score: -85,
        },
      },
      resolution.attackers,
      resolution.defenders
    );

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

    const realisticMods = getRealisticGeopoliticsModifiers(
      ctx.campaignDifficulty,
      ctx.aiAggressiveness
    );
    const baseAeBeforeMod = Math.max(
      2,
      Math.round(
        (WAR_DECLARATION_BASE_AE + (casusBelli?.aeDelta ?? 0)) *
          realisticMods.aeGainMultiplier
      )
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

    const realisticFallout = applyRealisticWarDeclarationFallout({
      attackerId: playerNationId,
      defenderId: targetNationId,
      nations,
      territories: aiCounter?.updatedTerritories || territories,
      relations: aiCounter?.updatedRelations || nextRelations,
      tick,
      mods: realisticMods,
    });

    const realisticToastSuffix =
      realisticFallout.alarmedNationNames.length > 0
        ? ` · Gerçekçi Tepki: ${realisticFallout.alarmedNationNames.length} komşu ülke alarma geçti${
            realisticFallout.cancelledTradeCount > 0
              ? ` (${realisticFallout.cancelledTradeCount} ticaret iptal)`
              : ''
          }`
        : '';

    const falloutToastSuffix =
      falloutRes.affectedNationNames.length > 0 && casusBelli
        ? ` · Mantıksız bahane: ${falloutRes.affectedNationNames.length} ülke ile ilişki ${casusBelli.thirdPartyRelationPenalty} düştü`
        : '';
    const baseToast =
      defAllyNames.length > 0
        ? `${target.name} ile savaş başladı (+${warAeGain} Agresiflik, Savunma İttifakı: ${defAllyNames.join(', ')})${falloutToastSuffix}${realisticToastSuffix}`
        : attAllyNames.length > 0
        ? `${target.name} ile savaş başladı (+${warAeGain} Agresiflik, Müttefik: ${attAllyNames.join(', ')})${falloutToastSuffix}${realisticToastSuffix}`
        : `${target.name} devletine savaş ilan edildi (+${warAeGain} Agresiflik)${falloutToastSuffix}${realisticToastSuffix}!`;
    const nextNations = {
      ...(aiCounter?.updatedNations || nations),
      [playerNationId]: playerAfterWarAe,
    };

    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: playerNationId,
      nations: nextNations,
      territories: aiCounter?.updatedTerritories || territories,
      relations: realisticFallout.relations,
      wars: nextWars,
      tick,
      gameMode,
      newsEvents: updatedNews,
      playerNationId,
      coalitionAeThreshold: realisticMods.coalitionAeThreshold,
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
      soundCue: 'warDrum',
      toast: coalitionRes.triggered && coalitionRes.toast ? coalitionRes.toast : baseToast,
    };
  }

  return null;
}
