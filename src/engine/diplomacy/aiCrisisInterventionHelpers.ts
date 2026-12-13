import type {
  AiNegotiationResponsePayload,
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
import { getOrCreateRelation, relationKey } from '../core/diplomacyHelpers';

export interface AiCrisisActionInput {
  decision: AiNegotiationResponsePayload;
  player: Nation;
  speaker: Nation;
  cleanPlayer: string;
  cleanSpeaker: string;
  rKey: string;
  curRel: DiplomaticRelation;
  interventionNotice?: ThirdPartyInterventionNotice | null;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
}

export interface AiCrisisActionOutput {
  newsEvents: WorldNewsEvent[];
  appliedEffects: string[];
  toastMessage: string;
  soundCue: 'treaty' | 'warHorn' | 'defeat' | 'click';
  sanctionLeakAlert?: SanctionLeakAlert;
  warPromise?: WarPromiseCommitment;
}

export function applyLeakPlotAndSanction(
  input: AiCrisisActionInput
): AiCrisisActionOutput {
  const {
    decision,
    player,
    speaker,
    cleanPlayer,
    cleanSpeaker,
    rKey,
    curRel,
    tick,
    gameMode,
    nations,
    relations,
  } = input;
  let nextNews = input.newsEvents;
  const targetId = decision.targetNationId;
  const sanctioningNation =
    (targetId && nations[targetId] && !nations[targetId].isEliminated
      ? nations[targetId]
      : null) ||
    Object.values(nations).find(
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

  relations[rKey] = {
    ...curRel,
    score: Math.max(-200, curRel.score - 15),
  };
  if (sanctioningNation.id !== speaker.id) {
    const leakRewardKey = relationKey(speaker.id, sanctioningNation.id);
    const leakRel = getOrCreateRelation(
      relations,
      speaker.id,
      sanctioningNation.id
    );
    relations[leakRewardKey] = {
      ...leakRel,
      score: Math.min(200, leakRel.score + 20),
    };
  }

  const sKey = relationKey(player.id, sanctioningNation.id);
  const sRel = getOrCreateRelation(relations, player.id, sanctioningNation.id);
  relations[sKey] = {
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
  nations[player.id] = {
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

  const sanctionLeakAlert: SanctionLeakAlert = {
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

  return {
    newsEvents: nextNews,
    appliedEffects: effectsSummary,
    toastMessage: `İHBAR SKANDALI! ${cleanSpeaker} planınızı sızdırdı, ${cleanSanctioner} ağır yaptırım uyguladı!`,
    soundCue: 'defeat',
    sanctionLeakAlert,
  };
}

export function applyLimitedWarPromise(
  input: AiCrisisActionInput
): AiCrisisActionOutput {
  const {
    decision,
    speaker,
    cleanPlayer,
    cleanSpeaker,
    rKey,
    curRel,
    interventionNotice,
    tick,
    gameMode,
    nations,
    relations,
  } = input;
  const cap = Math.max(1, Math.min(4, decision.promisedProvinceCap ?? 2));
  const defId =
    interventionNotice?.defenderNationId || decision.targetNationId || '';
  const defName =
    interventionNotice?.defenderNationName ||
    (defId && nations[defId]
      ? cleanNationName(nations[defId].name)
      : 'Hedef Ülke');

  relations[rKey] = {
    ...curRel,
    score: Math.min(200, curRel.score + 10),
  };

  const warPromise: WarPromiseCommitment = {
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

  const newsEvents = prependNews(
    input.newsEvents,
    tick,
    gameMode,
    `${cleanPlayer} ve ${cleanSpeaker} Arasında ${defName} Mutabakatı`,
    `${cleanPlayer}, ${defName} harekâtının sınırlı bir operasyon olduğu konusunda ${cleanSpeaker} yönetimini ikna etti.`,
    'PEACE'
  );

  return {
    newsEvents,
    appliedEffects: [
      `${cleanSpeaker} açıklamanızı makul buldu ve savaşa müdahaleyi durdurdu`,
      `Taahhüt Kaydedildi: ${defName} savaşında en fazla ${cap} eyalet alabilirsiniz (Aşılırsa ${cleanSpeaker} savaşa girer!)`,
    ],
    toastMessage: `${cleanSpeaker} sınırlı harekât sözünüzü (en fazla ${cap} eyalet) kabul etti.`,
    soundCue: 'treaty',
    warPromise,
  };
}

export function applyInterventionMilitaryAid(
  input: AiCrisisActionInput
): AiCrisisActionOutput {
  const {
    decision,
    cleanPlayer,
    cleanSpeaker,
    rKey,
    curRel,
    interventionNotice,
    tick,
    gameMode,
    nations,
    territories,
    relations,
  } = input;
  let nextNews = input.newsEvents;
  const defId =
    interventionNotice?.defenderNationId || decision.targetNationId || '';
  const defNation = defId ? nations[defId] : null;
  relations[rKey] = {
    ...curRel,
    hasEmbargo: true,
    hasTradeAgreement: false,
    score: Math.max(-200, curRel.score - 30),
  };

  if (defNation && !defNation.isEliminated) {
    const cleanDef = cleanNationName(defNation.name);
    const defCap =
      Object.values(territories).find(
        (t) => t && t.ownerId === defNation.id && t.isCapital
      ) ||
      Object.values(territories).find((t) => t && t.ownerId === defNation.id);

    if (defCap) {
      territories[defCap.id] = {
        ...defCap,
        garrison: (defCap.garrison || 0) + 8500,
        units: {
          infantry: (defCap.units?.infantry || 0) + 6500,
          armor: (defCap.units?.armor || 0) + 1500,
          airDrone: (defCap.units?.airDrone || 0) + 500,
        },
      };
    }
    nations[defNation.id] = {
      ...defNation,
      treasury: (defNation.treasury || 0) + 600,
    };

    nextNews = prependNews(
      nextNews,
      tick,
      gameMode,
      `${cleanSpeaker}, ${cleanDef} Cephesine Askerî Sevkiyat Başlattı!`,
      `${cleanPlayer} ile yapılan kriz görüşmelerinden sonuç çıkmayınca ${cleanSpeaker}, ${cleanDef} savunmasına 8.500 seçkin asker ve 600 altın gönderdi.`,
      'WAR'
    );
    return {
      newsEvents: nextNews,
      appliedEffects: [
        `${cleanSpeaker} cevabınızı reddetti ve ${cleanDef} cephesine +8.500 Asker & +600 Altın sevkiyatı yaptı!`,
        `${cleanSpeaker} size ticaret ambargosu koydu (-30 İlişki)`,
      ],
      toastMessage: `${cleanSpeaker} ikna olmadı: ${cleanDef} ordusuna +8.500 asker takviyesi gönderdi!`,
      soundCue: 'defeat',
    };
  }

  return {
    newsEvents: nextNews,
    appliedEffects: [
      `${cleanSpeaker} cevabınızı reddetti ve yaptırım başlattı (-30 İlişki)`,
    ],
    toastMessage: `${cleanSpeaker} açıklamanızı reddetti ve ambargo uyguladı.`,
    soundCue: 'defeat',
  };
}

export function applyInterventionEnterWar(
  input: AiCrisisActionInput
): AiCrisisActionOutput {
  const {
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
    relations,
    wars,
  } = input;
  const defId =
    interventionNotice?.defenderNationId || decision.targetNationId || '';
  relations[rKey] = {
    ...curRel,
    isAllied: false,
    allianceType: null,
    hasTradeAgreement: false,
    hasNonAggression: false,
    hasMilitaryAccess: false,
    hasEmbargo: true,
    score: -100,
  };

  const targetWarIdx = wars.findIndex(
    (w) =>
      (defId &&
        ((w.attackers.includes(player.id) && w.defenders.includes(defId)) ||
          (w.defenders.includes(player.id) && w.attackers.includes(defId)))) ||
      w.attackers.includes(player.id)
  );

  if (targetWarIdx >= 0) {
    const w = wars[targetWarIdx];
    const playerIsAttacker = w.attackers.includes(player.id);
    if (playerIsAttacker && !w.defenders.includes(speaker.id)) {
      wars[targetWarIdx] = {
        ...w,
        defenders: [...w.defenders, speaker.id],
      };
    } else if (!playerIsAttacker && !w.attackers.includes(speaker.id)) {
      wars[targetWarIdx] = {
        ...w,
        attackers: [...w.attackers, speaker.id],
      };
    }
  } else {
    wars.push({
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

  const newsEvents = prependNews(
    input.newsEvents,
    tick,
    gameMode,
    `${cleanSpeaker} Savaşa Müdahale Etti!`,
    `Diplomatik krizin çözülmemesi üzerine ${cleanSpeaker}, ${cleanPlayer} ordularına karşı doğrudan savaşa girdi.`,
    'WAR'
  );

  return {
    newsEvents,
    appliedEffects: [
      `${cleanSpeaker} doğrudan SAVAŞA MÜDAHALE ETTİ ve size karşı cepheye katıldı!`,
      'Tüm diplomatik ve ticari bağlar koptu',
    ],
    toastMessage: `${cleanSpeaker} restinizi gördü ve size karşı SAVAŞA GİRDİ!`,
    soundCue: 'warHorn',
  };
}
