import type {
  AiNegotiationResponsePayload,
  ResourceDiscountContract,
  SanctionLeakAlert,
  ThirdPartyInterventionNotice,
  WarPromiseCommitment,
} from '../../types/aiDiplomacy';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { cleanNationName } from '../../utils/formatters';
import { prependNews } from '../actions/diplomacyActionHelpers';
import { getOrCreateRelation, isAtWar, relationKey } from '../core/diplomacyHelpers';
import {
  checkAllianceCapacity,
  checkNonAggressionCapacity,
  checkTradeCapacity,
} from '../actions/diplomacy/pactCapacityRules';
import {
  ALLIANCE_DURATION_TICKS,
  MILITARY_ACCESS_DURATION_TICKS,
} from '../diplomaticRealismEngine';
import {
  applyEconomicAidDecision,
  applyProvinceTransferDecision,
  applyResourceDiscountDealDecision,
} from './aiEconomicDealHelpers';
import {
  applyInterventionEnterWar,
  applyInterventionMilitaryAid,
  applyLeakPlotAndSanction,
  applyLimitedWarPromise,
} from './aiCrisisInterventionHelpers';

export interface AppliedAiStrategicDecisionResult {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  appliedEffects: string[];
  toastMessage: string;
  soundCue: 'treaty' | 'warHorn' | 'defeat' | 'click';
  sanctionLeakAlert?: SanctionLeakAlert;
  warPromise?: WarPromiseCommitment;
  resourceDiscountContract?: ResourceDiscountContract;
}

export function applyAiStrategicDecisionDomain(params: {
  decision: AiNegotiationResponsePayload;
  playerNationId: string;
  speakerNationId: string;
  interventionNotice?: ThirdPartyInterventionNotice | null;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
}): AppliedAiStrategicDecisionResult {
  const {
    decision, playerNationId, speakerNationId, interventionNotice,
    tick, gameMode, nations, territories, relations, wars, newsEvents,
  } = params;

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  const nextRelations = { ...relations };
  const nextWars = [...wars];
  let nextNews = [...newsEvents];
  const appliedEffects: string[] = [];

  const player = nextNations[playerNationId];
  const speaker = nextNations[speakerNationId];
  if (!player || !speaker) {
    return {
      nations, territories, relations, wars, newsEvents, appliedEffects: [],
      toastMessage: 'Diplomatik yanıt alındı.', soundCue: 'click',
    };
  }

  const cleanPlayer = cleanNationName(player.name);
  const cleanSpeaker = cleanNationName(speaker.name);
  const rKey = relationKey(player.id, speaker.id);
  const curRel = getOrCreateRelation(nextRelations, player.id, speaker.id);

  let toastMessage = `${cleanSpeaker}: Karar bildirildi.`;
  let soundCue: 'treaty' | 'warHorn' | 'defeat' | 'click' = 'click';
  let sanctionLeakAlert: SanctionLeakAlert | undefined;
  let warPromise: WarPromiseCommitment | undefined;

  switch (decision.decisionAction) {
    case 'SIGN_IMPERIAL_ALLIANCE': {
      const allianceActive = Boolean(curRel.isAllied || curRel.allianceType);
      const capacityChecks = [
        !allianceActive
          ? checkAllianceCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations })
          : { allowed: true },
        !curRel.hasNonAggression
          ? checkNonAggressionCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations })
          : { allowed: true },
        !curRel.hasTradeAgreement
          ? checkTradeCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations })
          : { allowed: true },
      ];
      if (isAtWar(nextWars, player.id, speaker.id) || capacityChecks.some((check) => !check.allowed)) {
        const reason = isAtWar(nextWars, player.id, speaker.id)
          ? 'Aktif savaş sürerken ittifak kurulamaz.'
          : capacityChecks.find((check) => !check.allowed)?.reason || 'Diplomatik kapasite yetersiz.';
        appliedEffects.push(reason);
        toastMessage = `${cleanSpeaker} ile ittifak kurulamadı: ${reason}`;
        soundCue = 'defeat';
        break;
      }
      nextRelations[rKey] = {
        ...curRel,
        isAllied: true,
        allianceType: 'OFFENSIVE',
        allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
        hasNonAggression: true,
        hasMilitaryAccess: true,
        militaryAccessExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
        hasTradeAgreement: true,
        hasEmbargo: false,
        score: Math.min(100, Math.max(curRel.score + 40, 75)),
      };
      appliedEffects.push(
        `${cleanSpeaker} ile Tam Askerî İttifak & İmparatorluk Paylaşım Paktı imzalandı`,
        'Karşılıklı Askerî Geçiş ve Serbest Ticaret açıldı',
        `İkili İlişki +${Math.max(curRel.score + 40, 75)} seviyesine yükseldi`
      );
      nextNews = prependNews(
        nextNews, tick, gameMode,
        `${cleanPlayer} – ${cleanSpeaker} Stratejik Çıkar Paktı`,
        `${cleanPlayer} ve ${cleanSpeaker}, tarihî imparatorluk hedeflerini karşılıklı tanıyarak tam askerî ittifak imzaladı.`,
        'PEACE'
      );
      toastMessage = `${cleanSpeaker} çıkar ortaklığını kabul etti ve Tam İttifak imzalandı!`;
      soundCue = 'treaty';
      break;
    }

    case 'SIGN_DEFENSIVE_PACT': {
      const allianceActive = Boolean(curRel.isAllied || curRel.allianceType);
      const allianceCheck = allianceActive
        ? { allowed: true }
        : checkAllianceCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations });
      const napCheck = curRel.hasNonAggression
        ? { allowed: true }
        : checkNonAggressionCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations });
      if (isAtWar(nextWars, player.id, speaker.id) || !allianceCheck.allowed || !napCheck.allowed) {
        const reason = isAtWar(nextWars, player.id, speaker.id)
          ? 'Aktif savaş sürerken savunma paktı kurulamaz.'
          : (!allianceCheck.allowed ? allianceCheck.reason : napCheck.reason) || 'Diplomatik kapasite yetersiz.';
        appliedEffects.push(reason);
        toastMessage = `${cleanSpeaker} ile savunma paktı kurulamadı: ${reason}`;
        soundCue = 'defeat';
        break;
      }
      nextRelations[rKey] = {
        ...curRel,
        isAllied: true,
        allianceType: curRel.allianceType ?? 'DEFENSIVE',
        allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
        hasNonAggression: true,
        hasMilitaryAccess: true,
        militaryAccessExpiresAtTick: tick + MILITARY_ACCESS_DURATION_TICKS,
        hasEmbargo: false,
        score: Math.min(100, Math.max(curRel.score + 25, 50)),
      };
      appliedEffects.push(
        `${cleanSpeaker} ile 5 Yıllık Savunma Paktı imzalandı`,
        'Karşılıklı Askerî Geçiş İzni açıldı'
      );
      toastMessage = `${cleanSpeaker} ile Savunma Paktı yürürlüğe girdi.`;
      soundCue = 'treaty';
      break;
    }

    case 'SIGN_TRADE_AND_CONCESSION': {
      if (!curRel.hasTradeAgreement) {
        const tradeCheck = checkTradeCapacity({ actor: player, peer: speaker, nations: nextNations, territories: nextTerritories, relations: nextRelations });
        if (isAtWar(nextWars, player.id, speaker.id) || !tradeCheck.allowed) {
          const reason = isAtWar(nextWars, player.id, speaker.id)
            ? 'Aktif savaş sürerken ticaret anlaşması kurulamaz.'
            : tradeCheck.reason || 'Ticaret kapasitesi yetersiz.';
          appliedEffects.push(reason);
          toastMessage = `${cleanSpeaker} ile ticaret kurulamadı: ${reason}`;
          soundCue = 'defeat';
          break;
        }
      }
      nextRelations[rKey] = {
        ...curRel,
        hasTradeAgreement: true,
        hasEmbargo: false,
        score: Math.min(100, curRel.score + 22),
      };
      appliedEffects.push(
        `${cleanSpeaker} ile Ticaret ve İmtiyaz Antlaşması imzalandı`,
        '+22 İlişki ve karşılıklı ticaret geliri artışı'
      );
      toastMessage = `${cleanSpeaker} ticaret ve imtiyaz teklifini kabul etti.`;
      soundCue = 'treaty';
      break;
    }

    case 'SIGN_RESOURCE_DISCOUNT_DEAL': {
      const dealOut = applyResourceDiscountDealDecision({
        decision, player, speaker, tick, gameMode,
        territories: nextTerritories, relations: nextRelations,
        wars: nextWars, nations: nextNations, newsEvents: nextNews,
      });
      return {
        nations: nextNations, territories: nextTerritories,
        relations: dealOut.relations, wars: nextWars,
        newsEvents: dealOut.newsEvents, appliedEffects: dealOut.appliedEffects,
        toastMessage: dealOut.toastMessage, soundCue: dealOut.soundCue,
        resourceDiscountContract: dealOut.resourceDiscountContract,
      };
    }

    case 'SELL_PROVINCE_TO_PLAYER':
    case 'BUY_PROVINCE_FROM_PLAYER': {
      const provOut = applyProvinceTransferDecision({
        mode: decision.decisionAction === 'SELL_PROVINCE_TO_PLAYER' ? 'SELL_TO_PLAYER' : 'BUY_FROM_PLAYER',
        decision, player, speaker, tick, gameMode,
        nations: nextNations, territories: nextTerritories,
        relations: nextRelations, newsEvents: nextNews,
      });
      return {
        nations: provOut.nations, territories: provOut.territories,
        relations: provOut.relations, wars: nextWars,
        newsEvents: provOut.newsEvents, appliedEffects: provOut.appliedEffects,
        toastMessage: provOut.toastMessage, soundCue: provOut.soundCue,
      };
    }

    case 'SEND_ECONOMIC_AID_TO_PLAYER':
    case 'RECEIVE_ECONOMIC_AID_FROM_PLAYER': {
      const aidOut = applyEconomicAidDecision({
        mode: decision.decisionAction === 'SEND_ECONOMIC_AID_TO_PLAYER' ? 'SEND_TO_PLAYER' : 'RECEIVE_FROM_PLAYER',
        decision, player, speaker, tick, gameMode,
        nations: nextNations, relations: nextRelations, newsEvents: nextNews,
      });
      return {
        nations: aidOut.nations, territories: nextTerritories,
        relations: aidOut.relations, wars: nextWars,
        newsEvents: aidOut.newsEvents, appliedEffects: aidOut.appliedEffects,
        toastMessage: aidOut.toastMessage, soundCue: aidOut.soundCue,
      };
    }

    case 'JOIN_JOINT_WAR': {
      const targetId = decision.targetNationId;
      const targetNation =
        targetId &&
        nextNations[targetId] &&
        !nextNations[targetId].isEliminated &&
        targetId !== player.id &&
        targetId !== speaker.id
          ? nextNations[targetId]
          : null;

      nextRelations[rKey] = {
        ...curRel,
        isAllied: true,
        allianceType: 'OFFENSIVE',
        allianceExpiresAtTick: tick + ALLIANCE_DURATION_TICKS,
        hasMilitaryAccess: true,
        hasEmbargo: false,
        score: Math.max(curRel.score + 35, 70),
      };

      if (targetNation) {
        const cleanTarget = cleanNationName(targetNation.name);
        const existingWarIdx = nextWars.findIndex(
          (w) =>
            (w.attackers.includes(player.id) &&
              w.defenders.includes(targetNation.id)) ||
            (w.defenders.includes(player.id) &&
              w.attackers.includes(targetNation.id))
        );

        if (existingWarIdx >= 0) {
          const w = nextWars[existingWarIdx];
          const playerIsAttacker = w.attackers.includes(player.id);
          if (playerIsAttacker && !w.attackers.includes(speaker.id)) {
            nextWars[existingWarIdx] = {
              ...w,
              attackers: [...w.attackers, speaker.id],
            };
          } else if (!playerIsAttacker && !w.defenders.includes(speaker.id)) {
            nextWars[existingWarIdx] = {
              ...w,
              defenders: [...w.defenders, speaker.id],
            };
          }
        } else {
          const newWar: ActiveWar = {
            id: `war_joint_${player.id}_${speaker.id}_${targetNation.id}_${tick}`,
            name: `${cleanPlayer}–${cleanSpeaker} Ortak ${cleanTarget} Savaşı`,
            attackerId: player.id,
            defenderId: targetNation.id,
            attackers: [player.id, speaker.id],
            defenders: [targetNation.id],
            startedTick: tick,
            attackerWarScore: 0,
            casualtiesAttacker: 0,
            casualtiesDefender: 0,
          };
          nextWars.push(newWar);
        }

        for (const allyId of [player.id, speaker.id]) {
          const k = relationKey(allyId, targetNation.id);
          const r = getOrCreateRelation(nextRelations, allyId, targetNation.id);
          nextRelations[k] = {
            ...r,
            isAllied: false,
            allianceType: null,
            hasNonAggression: false,
            hasTradeAgreement: false,
            score: Math.min(r.score, -80),
          };
        }

        appliedEffects.push(
          `${cleanSpeaker} ile ${cleanTarget} devletine karşı ORTAK SAVAŞ başladı!`,
          `${cleanSpeaker} orduları sizinle aynı cephede savaşa girdi`
        );
        nextNews = prependNews(
          nextNews,
          tick,
          gameMode,
          `${cleanPlayer} ve ${cleanSpeaker}, ${cleanTarget} Cephesine Saldırdı!`,
          `Gizli müzakereler sonucunda ${cleanPlayer} ve ${cleanSpeaker}, ortak çıkarları doğrultusunda ${cleanTarget} devletine karşı ortak taarruz başlattı.`,
          'WAR'
        );
        toastMessage = `${cleanSpeaker} teklifi kabul etti: ${cleanTarget} devletine karşı ortak savaş başladı!`;
        soundCue = 'warHorn';
      } else {
        appliedEffects.push(
          `${cleanSpeaker} ortak taarruz paktını kabul etti (Tam İttifak kuruldu)`
        );
        toastMessage = `${cleanSpeaker} ortak taarruz paktını kabul etti!`;
        soundCue = 'treaty';
      }
      break;
    }

    case 'LEAK_PLOT_AND_SANCTION':
    case 'ACCEPT_LIMITED_WAR_PROMISE':
    case 'INTERVENE_MILITARY_AID':
    case 'INTERVENE_ENTER_WAR': {
      const crisisInput = {
        decision,
        player,
        speaker,
        cleanPlayer,
        cleanSpeaker,
        rKey,
        curRel,
        interventionNotice,
        tick,
        gameMode,
        nations: nextNations,
        territories: nextTerritories,
        relations: nextRelations,
        wars: nextWars,
        newsEvents: nextNews,
      };
      const crisisOut =
        decision.decisionAction === 'LEAK_PLOT_AND_SANCTION'
          ? applyLeakPlotAndSanction(crisisInput)
          : decision.decisionAction === 'ACCEPT_LIMITED_WAR_PROMISE'
          ? applyLimitedWarPromise(crisisInput)
          : decision.decisionAction === 'INTERVENE_MILITARY_AID'
          ? applyInterventionMilitaryAid(crisisInput)
          : applyInterventionEnterWar(crisisInput);
      nextNews = crisisOut.newsEvents;
      appliedEffects.push(...crisisOut.appliedEffects);
      toastMessage = crisisOut.toastMessage;
      soundCue = crisisOut.soundCue;
      sanctionLeakAlert = crisisOut.sanctionLeakAlert;
      warPromise = crisisOut.warPromise;
      break;
    }

    case 'IMPOSE_DIRECT_SANCTIONS': {
      nextRelations[rKey] = {
        ...curRel,
        isAllied: false,
        allianceType: null,
        hasTradeAgreement: false,
        hasEmbargo: true,
        score: Math.max(-200, curRel.score - 35),
      };
      appliedEffects.push(
        `${cleanSpeaker} devletinize Ticaret Ambargosu ve Diplomatik Yaptırım uyguladı (-35 İlişki)`
      );
      toastMessage = `${cleanSpeaker} teklifinize tepki olarak ambargo ve yaptırım başlattı.`;
      soundCue = 'defeat';
      break;
    }

    case 'SHARE_BACKCHANNEL_INTEL': {
      nextRelations[rKey] = {
        ...curRel,
        score: Math.min(200, curRel.score + 8),
      };
      appliedEffects.push(
        `${cleanSpeaker} diğer devletlerle yapılan gizli kulis görüşmelerini sizinle paylaştı (+8 İlişki)`
      );
      toastMessage = `${cleanSpeaker} gizli kulis istihbaratını açıkladı.`;
      soundCue = 'treaty';
      break;
    }

    case 'DIPLOMATIC_DISCUSSION': {
      toastMessage = `${cleanSpeaker} lideri mesajınızı yanıtladı.`;
      soundCue = 'click';
      break;
    }

    case 'REJECT_WITH_REASON':
    default: {
      appliedEffects.push(
        `${cleanSpeaker} kendi ulusal çıkar hesapları nedeniyle teklifi kabul etmedi`
      );
      toastMessage = `${cleanSpeaker} teklifi mantıksal gerekçeyle reddetti.`;
      soundCue = 'click';
      break;
    }
  }

  return {
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    wars: nextWars,
    newsEvents: nextNews,
    appliedEffects,
    toastMessage,
    soundCue,
    ...(sanctionLeakAlert ? { sanctionLeakAlert } : {}),
    ...(warPromise ? { warPromise } : {}),
  };
}
