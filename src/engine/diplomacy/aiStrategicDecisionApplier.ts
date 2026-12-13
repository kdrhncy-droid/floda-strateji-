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

    case 'LEAK_PLOT_AND_SANCTION': {
      const targetId = decision.targetNationId;
      const sanctioningNation =
        (targetId &&
        nextNations[targetId] &&
        !nextNations[targetId].isEliminated
          ? nextNations[targetId]
          : null) ||
        Object.values(nextNations).find(
          (n) =>
            n &&
            !n.isEliminated &&
            n.id !== player.id &&
            n.id !== speaker.id &&
            (n.id === '840' || n.id === '826' || n.id === '643')
        ) ||
        speaker;

      const cleanSanctioner = cleanNationName(sanctioningNation.name);
      const sanctionerRuler =
        sanctioningNation.ruler?.name || `${cleanSanctioner} Lideri`;

      nextRelations[rKey] = {
        ...curRel,
        score: Math.max(-200, curRel.score - 15),
      };
      if (sanctioningNation.id !== speaker.id) {
        const leakRewardKey = relationKey(speaker.id, sanctioningNation.id);
        const leakRel = getOrCreateRelation(
          nextRelations,
          speaker.id,
          sanctioningNation.id
        );
        nextRelations[leakRewardKey] = {
          ...leakRel,
          score: Math.min(200, leakRel.score + 20),
        };
      }

      const sKey = relationKey(player.id, sanctioningNation.id);
      const sRel = getOrCreateRelation(
        nextRelations,
        player.id,
        sanctioningNation.id
      );
      nextRelations[sKey] = {
        ...sRel,
        isAllied: false,
        allianceType: null,
        hasTradeAgreement: false,
        hasNonAggression: false,
        hasMilitaryAccess: false,
        hasEmbargo: true,
        score: Math.max(-200, Math.min(sRel.score - 60, -75)),
      };

      const goldPenalty = Math.max(
        180,
        Math.min(650, Math.round((player.treasury || 500) * 0.18))
      );
      nextNations[player.id] = {
        ...player,
        treasury: Math.max(0, (player.treasury || 0) - goldPenalty),
        aggressiveExpansion: Math.min(
          100,
          Math.round((player.aggressiveExpansion || 0) + 15)
        ),
      };

      const sanctionTelegram =
        decision.leakedNationReply ||
        `${cleanSpeaker} hükümeti, bize karşı tezgâhladığınız gizli saldırı planını tüm kanıtlarıyla tarafımıza iletti! Devletinize derhal ağır ekonomik ambargo uyguluyor, tüm ticari varlıklarınızı donduruyor ve diplomatik ilişkilerimizi askıya alıyoruz.`;

      const effectsSummary = [
        `${cleanSpeaker} gizli planınızı ${cleanSanctioner} yönetimine İHBAR ETTİ!`,
        `${cleanSanctioner} devletinden Ağır Ticaret Ambargosu ve Yaptırım (-${goldPenalty} Altın donduruldu)`,
        `${cleanSanctioner} ile İlişki -60 çöktü · +15 Agresif Genişleme (AE)`,
      ];
      appliedEffects.push(...effectsSummary);

      sanctionLeakAlert = {
        id: `leak_${speaker.id}_${sanctioningNation.id}_${tick}`,
        leakerNationId: speaker.id,
        leakerNationName: cleanSpeaker,
        sanctioningNationId: sanctioningNation.id,
        sanctioningNationName: cleanSanctioner,
        sanctioningRulerName: sanctionerRuler,
        leakerMessage: decision.leaderReply,
        sanctionTelegram,
        effectsSummary,
        createdTick: tick,
      };

      nextNews = prependNews(
        nextNews,
        tick,
        gameMode,
        `Diplomatik Skandal: ${cleanSpeaker}, ${cleanPlayer} Planını ${cleanSanctioner} Yönetimine İhbar Etti!`,
        `${cleanPlayer} tarafından ${cleanSpeaker} nezdinde yürütülen gizli saldırı girişimi sızdırıldı. ${cleanSanctioner}, ${cleanPlayer} ekonomisine ağır yaptırım ve ambargo başlattı.`,
        'COALITION'
      );
      toastMessage = `İHBAR SKANDALI! ${cleanSpeaker} planınızı sızdırdı, ${cleanSanctioner} ağır yaptırım uyguladı!`;
      soundCue = 'defeat';
      break;
    }

    case 'ACCEPT_LIMITED_WAR_PROMISE': {
      const cap = Math.max(
        1,
        Math.min(4, decision.promisedProvinceCap ?? 2)
      );
      const defId =
        interventionNotice?.defenderNationId ||
        decision.targetNationId ||
        '';
      const defName =
        interventionNotice?.defenderNationName ||
        (defId && nextNations[defId]
          ? cleanNationName(nextNations[defId].name)
          : 'Hedef Ülke');

      nextRelations[rKey] = {
        ...curRel,
        score: Math.min(200, curRel.score + 10),
      };

      warPromise = {
        id: `prom_${speaker.id}_${defId}_${tick}`,
        warId: interventionNotice?.warId || `war_${tick}`,
        watcherNationId: speaker.id,
        watcherNationName: cleanSpeaker,
        defenderNationId: defId,
        defenderNationName: defName,
        maxProvincesAllowed: cap,
        promiseSummary: `${defName} harekâtında en fazla ${cap} sınır eyaleti alınacağına dair ${cleanSpeaker} devletine diplomatik güvence verildi.`,
        createdTick: tick,
      };

      appliedEffects.push(
        `${cleanSpeaker} açıklamanızı makul buldu ve savaşa müdahaleyi durdurdu`,
        `Taahhüt Kaydedildi: ${defName} savaşında en fazla ${cap} eyalet alabilirsiniz (Aşılırsa ${cleanSpeaker} savaşa girer!)`
      );
      nextNews = prependNews(
        nextNews,
        tick,
        gameMode,
        `${cleanPlayer} ve ${cleanSpeaker} Arasında ${defName} Mutabakatı`,
        `${cleanPlayer}, ${defName} harekâtının sınırlı bir operasyon olduğu konusunda ${cleanSpeaker} yönetimini ikna etti.`,
        'PEACE'
      );
      toastMessage = `${cleanSpeaker} sınırlı harekât sözünüzü (en fazla ${cap} eyalet) kabul etti.`;
      soundCue = 'treaty';
      break;
    }

    case 'INTERVENE_MILITARY_AID': {
      const defId =
        interventionNotice?.defenderNationId ||
        decision.targetNationId ||
        '';
      const defNation = defId ? nextNations[defId] : null;
      nextRelations[rKey] = {
        ...curRel,
        hasEmbargo: true,
        hasTradeAgreement: false,
        score: Math.max(-200, curRel.score - 30),
      };

      if (defNation && !defNation.isEliminated) {
        const cleanDef = cleanNationName(defNation.name);
        const defCap =
          Object.values(nextTerritories).find(
            (t) => t && t.ownerId === defNation.id && t.isCapital
          ) ||
          Object.values(nextTerritories).find(
            (t) => t && t.ownerId === defNation.id
          );

        if (defCap) {
          nextTerritories[defCap.id] = {
            ...defCap,
            garrison: (defCap.garrison || 0) + 8500,
            units: {
              infantry: (defCap.units?.infantry || 0) + 6500,
              armor: (defCap.units?.armor || 0) + 1500,
              airDrone: (defCap.units?.airDrone || 0) + 500,
            },
          };
        }
        nextNations[defNation.id] = {
          ...defNation,
          treasury: (defNation.treasury || 0) + 600,
        };

        appliedEffects.push(
          `${cleanSpeaker} cevabınızı reddetti ve ${cleanDef} cephesine +8.500 Asker & +600 Altın sevkiyatı yaptı!`,
          `${cleanSpeaker} size ticaret ambargosu koydu (-30 İlişki)`
        );
        nextNews = prependNews(
          nextNews,
          tick,
          gameMode,
          `${cleanSpeaker}, ${cleanDef} Cephesine Askerî Sevkiyat Başlattı!`,
          `${cleanPlayer} ile yapılan kriz görüşmelerinden sonuç çıkmayınca ${cleanSpeaker}, ${cleanDef} savunmasına 8.500 seçkin asker ve 600 altın gönderdi.`,
          'WAR'
        );
        toastMessage = `${cleanSpeaker} ikna olmadı: ${cleanDef} ordusuna +8.500 asker takviyesi gönderdi!`;
      } else {
        appliedEffects.push(
          `${cleanSpeaker} cevabınızı reddetti ve yaptırım başlattı (-30 İlişki)`
        );
        toastMessage = `${cleanSpeaker} açıklamanızı reddetti ve ambargo uyguladı.`;
      }
      soundCue = 'defeat';
      break;
    }

    case 'INTERVENE_ENTER_WAR': {
      const defId =
        interventionNotice?.defenderNationId ||
        decision.targetNationId ||
        '';
      nextRelations[rKey] = {
        ...curRel,
        isAllied: false,
        allianceType: null,
        hasTradeAgreement: false,
        hasNonAggression: false,
        hasMilitaryAccess: false,
        hasEmbargo: true,
        score: -100,
      };

      const targetWarIdx = nextWars.findIndex(
        (w) =>
          (defId &&
            ((w.attackers.includes(player.id) && w.defenders.includes(defId)) ||
              (w.defenders.includes(player.id) &&
                w.attackers.includes(defId)))) ||
          w.attackers.includes(player.id)
      );

      if (targetWarIdx >= 0) {
        const w = nextWars[targetWarIdx];
        const playerIsAttacker = w.attackers.includes(player.id);
        if (playerIsAttacker && !w.defenders.includes(speaker.id)) {
          nextWars[targetWarIdx] = {
            ...w,
            defenders: [...w.defenders, speaker.id],
          };
        } else if (!playerIsAttacker && !w.attackers.includes(speaker.id)) {
          nextWars[targetWarIdx] = {
            ...w,
            attackers: [...w.attackers, speaker.id],
          };
        }
      } else {
        nextWars.push({
          id: `war_interv_${speaker.id}_${player.id}_${tick}`,
          name: `${cleanSpeaker} Müdahale Savaşı`,
          attackerId: speaker.id,
          defenderId: player.id,
          attackers: [speaker.id],
          defenders: [player.id],
          startedTick: tick,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        });
      }

      appliedEffects.push(
        `${cleanSpeaker} doğrudan SAVAŞA MÜDAHALE ETTİ ve size karşı cepheye katıldı!`,
        'Tüm diplomatik ve ticari bağlar koptu'
      );
      nextNews = prependNews(
        nextNews,
        tick,
        gameMode,
        `${cleanSpeaker} Savaşa Müdahale Etti!`,
        `Diplomatik krizin çözülmemesi üzerine ${cleanSpeaker}, ${cleanPlayer} ordularına karşı doğrudan savaşa girdi.`,
        'WAR'
      );
      toastMessage = `${cleanSpeaker} restinizi gördü ve size karşı SAVAŞA GİRDİ!`;
      soundCue = 'warHorn';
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
