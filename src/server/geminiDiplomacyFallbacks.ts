import type {
  AiNationalDecreeRequestPayload,
  AiNationalDecreeResponsePayload,
  AiNegotiationRequestPayload,
  AiNegotiationResponsePayload,
  AiTokenUsageSnapshot,
} from '../types/aiDiplomacy';

export function extractGeminiTokenUsage(
  model: string,
  meta?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  } | null
): AiTokenUsageSnapshot | undefined {
  if (!meta) return undefined;
  const promptTokens = Number(meta.promptTokenCount ?? 0);
  const outputTokens = Number(meta.candidatesTokenCount ?? 0);
  const totalTokens = Number(
    meta.totalTokenCount ?? promptTokens + outputTokens
  );
  return {
    model,
    promptTokens,
    outputTokens,
    totalTokens,
  };
}

export function buildLocalGeopoliticalFallbackDecision(
  payload: AiNegotiationRequestPayload
): AiNegotiationResponsePayload {
  const { playerMessage, playerNation, speakerNation, mentionedThirdParty } =
    payload;
  const lower = playerMessage.toLocaleLowerCase('tr-TR');
  const pRuler = playerNation.rulerName;
  const sName = speakerNation.name;

  if (
    lower.includes('aptal') ||
    lower.includes('ezik') ||
    lower.includes('teslim ol') ||
    lower.includes('yok edeceğim') ||
    lower.includes('köpek')
  ) {
    return {
      leaderReply: `Bana bak ${pRuler}, haddini bil! Sen kiminle konuştuğunu sanıyorsun da ${sName} devletini tehdit etmeye cüret ediyorsun?! Bu küstahlığının bedelini ağır ödetirim, derhal sana ambargo koyuyorum ve ordularımı sınıra yığıyorum!`,
      logicalReasoning: `${playerNation.name} lideri açıkça hakaret ve tehdit savurduğu için devlet onuru ve caydırıcılık gereği sert yaptırım uygulandı.`,
      decisionAction: 'IMPOSE_DIRECT_SANCTIONS',
    };
  }

  if (
    lower === 'merhaba' ||
    lower === 'merhabalar' ||
    lower === 'selam' ||
    lower === 'selamlar' ||
    lower.includes('nasılsın') ||
    lower.includes('iyi günler')
  ) {
    return {
      leaderReply: `Merhaba ${pRuler}, hoş geldin! ${sName} adına seni selamlıyorum, bizde işler yolunda. Sende durumlar nasıl, hangi konuyu görüşmek için aradın?`,
      logicalReasoning: `${playerNation.name} lideri ${pRuler} samimi bir selam verdi; diplomatik diyalog sıcak şekilde başlatıldı.`,
      decisionAction: 'DIPLOMATIC_DISCUSSION',
    };
  }

  if (
    lower.includes('borç') ||
    lower.includes('ekonomik destek') ||
    lower.includes('para ver') ||
    lower.includes('altın ver') ||
    lower.includes('mali yardım')
  ) {
    const canAfford = speakerNation.treasury >= 600;
    const aidGold = Math.max(
      200,
      Math.min(1500, Math.round(speakerNation.treasury * 0.2))
    );
    if (canAfford) {
      return {
        leaderReply: `Sayın ${pRuler}, sunduğunuz stratejik işbirliği ve taahhütler ${sName} çıkarları açısından makul görünüyor. Hazinemizden devletinize ${aidGold} Altın ekonomik destek paketini onaylıyorum; bu desteğin karşılığında bölgede ortak çıkarlarımıza sadık kalmanızı bekliyorum.`,
        logicalReasoning: `${sName} hazinesi (${Math.round(speakerNation.treasury)} Altın) müsait olduğu için ${playerNation.name} ile stratejik bağ kurmak adına mali destek sağlandı.`,
        decisionAction: 'SEND_ECONOMIC_AID_TO_PLAYER',
        economicAidGoldAmount: aidGold,
      };
    }
    return {
      leaderReply: `Bak ${pRuler}, teklifin güzel ama şu an kendi hazinemizde sadece ${Math.round(speakerNation.treasury)} Altın var ve kendi ordumuzun masraflarını zor karşılıyoruz. Sana şu aşamada nakit para göndermemiz imkânsız.`,
      logicalReasoning: `${sName} hazinesi yetersiz olduğu için mali yardım talebi reddedildi.`,
      decisionAction: 'REJECT_WITH_REASON',
    };
  }

  if (
    (lower.includes('petrol') ||
      lower.includes('doğalgaz') ||
      lower.includes('ucuz') ||
      lower.includes('indirim')) &&
    (lower.includes('almak') || lower.includes('fiyat') || lower.includes('dolar'))
  ) {
    return {
      leaderReply: `Sayın ${pRuler}, enerji ve hammadde ticaretinde uzun vadeli ve güvenli bir alıcı bizim de işimize gelir. Küresel piyasa dalgalanmalarına karşı size birim başına 55$ indirimli kontrat açmayı kabul ediyorum.`,
      logicalReasoning: `Sürekli ihracat geliri ve ${playerNation.name} ile ticari ortaklık ${sName} ekonomisinin çıkarınadır.`,
      decisionAction: 'SIGN_RESOURCE_DISCOUNT_DEAL',
      agreedResource: 'PETROL',
      agreedUnitPrice: 55,
    };
  }

  if (
    mentionedThirdParty &&
    (lower.includes('saldır') ||
      lower.includes('girece') ||
      lower.includes('savaş') ||
      lower.includes('harekat') ||
      lower.includes('alacağ'))
  ) {
    const playerStronger =
      playerNation.totalArmy >= mentionedThirdParty.totalArmy * 1.1;
    return {
      leaderReply: `Bak ${pRuler}, ${mentionedThirdParty.name} üzerindeki harekât planını dikkatle tarttım. Açık konuşayım; sırf ${mentionedThirdParty.name} için ${playerNation.name} gibi güçlü bir orduyu doğrudan karşıma alıp kendi ülkemi büyük bir savaşa sokmak benim için mantıklı değil. Bizim sınırlarımıza ve hayati çıkarlarımıza dokunmadığın sürece bu harekâtına müdahale etmeyeceğiz.`,
      logicalReasoning: `Sırf ${mentionedThirdParty.name} için ${playerNation.name} (${playerNation.totalArmy.toLocaleString('tr-TR')} asker) ile savaşa girmek maliyet-fayda açısından mantıksız bulundu; sınırlı harekât onaylandı.`,
      decisionAction: playerStronger
        ? 'ACCEPT_LIMITED_WAR_PROMISE'
        : 'DIPLOMATIC_DISCUSSION',
      targetNationId: mentionedThirdParty.id,
      promisedProvinceCap: 3,
    };
  }

  return {
    leaderReply: `Sayın ${pRuler}, mesajınızı ve değerlendirmelerinizi dikkatle inceledim. ${sName} olarak önceliğimiz kendi sınır güvenliğimiz, ekonomik istikrarımız ve bölgedeki güç dengesidir. Somut bir ticaret, sınır mutabakatı veya ittifak adımınız varsa şartları açıkça konuşmaya hazırız.`,
    logicalReasoning: `${sName} kendi ulusal çıkarlarını ve bölgesel güç dengesini gözeterek müzakereyi sürdürdü.`,
    decisionAction: 'DIPLOMATIC_DISCUSSION',
  };
}

export function buildLocalFallbackNationalDecree(
  payload: AiNationalDecreeRequestPayload
): AiNationalDecreeResponsePayload {
  const lower = payload.decreeText.toLocaleLowerCase('tr-TR');
  const isReckless =
    lower.includes('karşılıksız') ||
    lower.includes('sınırsız para') ||
    lower.includes('el koy') ||
    lower.includes('%300');
  return isReckless
    ? {
        title: 'Olağanüstü Mali Müdahale Kararnamesi',
        publicReactionSummary:
          'Piyasalarda sert panik yaşandı; tüccarlar sermaye kaçırırken enflasyon sıçradı.',
        economicAndPoliticalAnalysis:
          'Aşırı ve karşılıksız müdahale kısa vadeli likidite sağlasa da istikrar ve enflasyonda net hasar doğurdu.',
        isBackfireOrNetDamage: true,
        treasuryDelta: -90,
        manpowerDelta: 0,
        stabilityDelta: -8,
        inflationDelta: 4.2,
        publicWorkersDelta: -10,
        militaryGeneralsDelta: -4,
        merchantsIndustrialistsDelta: -15,
        parliamentElitesDelta: -8,
      }
    : {
        title: 'Ulusal Kalkınma ve Seferberlik Kararnamesi',
        publicReactionSummary:
          'Üretim ve savunma çevreleri kararı olumlu karşılarken vergi yükü nedeniyle bazı kesimler temkinli yaklaştı.',
        economicAndPoliticalAnalysis:
          'Kararname dengeli bir maliyet-fayda etkisiyle devlet kapasitesini destekledi.',
        isBackfireOrNetDamage: false,
        treasuryDelta: 65,
        manpowerDelta: 1200,
        stabilityDelta: 3,
        inflationDelta: 0.6,
        publicWorkersDelta: 5,
        militaryGeneralsDelta: 8,
        merchantsIndustrialistsDelta: -4,
        parliamentElitesDelta: 4,
      };
}
