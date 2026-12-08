import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AiNationalDecreeRequestPayload,
  AiNationalDecreeResponsePayload,
  AiNegotiationRequestPayload,
  AiNegotiationResponsePayload,
  AiStrategicDecisionAction,
  AiTokenUsageSnapshot,
} from '../types/aiDiplomacy';
import {
  buildLocalFallbackNationalDecree,
  buildLocalGeopoliticalFallbackDecision,
  extractGeminiTokenUsage,
} from './geminiDiplomacyFallbacks';

const VALID_DECISION_ACTIONS = new Set<AiStrategicDecisionAction>([
  'DIPLOMATIC_DISCUSSION',
  'SIGN_IMPERIAL_ALLIANCE',
  'SIGN_DEFENSIVE_PACT',
  'SIGN_TRADE_AND_CONCESSION',
  'SIGN_RESOURCE_DISCOUNT_DEAL',
  'SELL_PROVINCE_TO_PLAYER',
  'BUY_PROVINCE_FROM_PLAYER',
  'SEND_ECONOMIC_AID_TO_PLAYER',
  'RECEIVE_ECONOMIC_AID_FROM_PLAYER',
  'JOIN_JOINT_WAR',
  'LEAK_PLOT_AND_SANCTION',
  'ACCEPT_LIMITED_WAR_PROMISE',
  'INTERVENE_MILITARY_AID',
  'INTERVENE_ENTER_WAR',
  'IMPOSE_DIRECT_SANCTIONS',
  'SHARE_BACKCHANNEL_INTEL',
  'REJECT_WITH_REASON',
]);

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function parseJsonResilient<T>(raw: string): Partial<T> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Partial<T>;
  } catch {
    const startIdx = trimmed.indexOf('{');
    const endIdx = trimmed.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      try {
        return JSON.parse(trimmed.slice(startIdx, endIdx + 1)) as Partial<T>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildSystemInstruction(payload: AiNegotiationRequestPayload): string {
  const {
    scenarioEra,
    interactionMode,
    playerNation,
    speakerNation,
    mentionedThirdParty,
    interventionContext,
    recentBackchannelTalks,
  } = payload;

  const exportedResourcesText =
    speakerNation.exportedResources && speakerNation.exportedResources.length > 0
      ? speakerNation.exportedResources
          .map(
            (r) =>
              `${r.resource} (${r.label} - Piyasa Fiyatı: ${r.liveMarketPrice}$)`
          )
          .join(', ')
      : 'Standart bölgesel emtia';

  const speakerProvincesText =
    speakerNation.tradableProvinces && speakerNation.tradableProvinces.length > 0
      ? speakerNation.tradableProvinces
          .slice(0, 8)
          .map(
            (p) =>
              `[ID: ${p.id} | Ad: ${p.name} | Kaynak: ${p.resource} | Değer: ~${p.estimatedGoldPrice} Altın]`
          )
          .join(', ')
      : 'Satılabilir başkent dışı eyalet yok.';

  const playerProvincesText =
    playerNation.tradableProvinces && playerNation.tradableProvinces.length > 0
      ? playerNation.tradableProvinces
          .slice(0, 8)
          .map(
            (p) =>
              `[ID: ${p.id} | Ad: ${p.name} | Kaynak: ${p.resource} | Değer: ~${p.estimatedGoldPrice} Altın]`
          )
          .join(', ')
      : 'Oyuncunun satılabilir başkent dışı eyaleti yok.';

  const thirdPartyText = mentionedThirdParty
    ? `\n[KONUŞMADA GEÇEN 3. ÜLKE: ${mentionedThirdParty.name} (ID: ${mentionedThirdParty.id})]
- Lider: ${mentionedThirdParty.rulerName} | Ordu: ${mentionedThirdParty.totalArmy.toLocaleString('tr-TR')} asker (${mentionedThirdParty.provinceCount} eyalet)
- Müttefikleri: ${mentionedThirdParty.allies.join(', ') || 'Yok'}
- ${speakerNation.name} ile İlişkisi: ${mentionedThirdParty.relationWithSpeaker} (Resmî Müttefik mi: ${mentionedThirdParty.isAlliedWithSpeaker ? 'Evet' : 'Hayır'}, Ticaret var mı: ${mentionedThirdParty.hasTradeWithSpeaker ? 'Evet' : 'Hayır'})`
    : '';

  const interventionText = interventionContext
    ? `\n[AKTİF SAVAŞ MÜDAHALESİ KRİZİ]
- Oyuncu (${playerNation.name} - Lider: ${playerNation.rulerName}), şu anda ${interventionContext.defenderNationName} devletine savaş açtı.
- Senin ilk mesajın: "${interventionContext.initialWarningMessage}"
- Şimdi gerçekçi maliyet-fayda hesabı yap: Sırf ${interventionContext.defenderNationName} için ${playerNation.name} (${playerNation.totalArmy.toLocaleString('tr-TR')} asker) ile doğrudan savaşmaya değer mi? Oyuncu makul bir açıklama veya sınır sözü veriyorsa 'ACCEPT_LIMITED_WAR_PROMISE' seç; ama seni açıkça aşağılıyor ve senin hayati güvenliğin tehlikedeyse 'INTERVENE_MILITARY_AID' veya 'INTERVENE_ENTER_WAR' seç.`
    : '';

  const backchannelText =
    recentBackchannelTalks.length > 0
      ? `\n[GİZLİ DİPLOMATİK KULİS HAFIZASI]
${recentBackchannelTalks
  .map(
    (b) =>
      `- [${b.dateLabel}] ${b.initiatorName} -> ${b.receiverName} (${b.topic}): ${b.proposalSummary} | Sonuç: ${b.outcomeSummary}`
  )
  .join('\n')}`
      : '';

  return `Sen "${speakerNation.name}" devletini yöneten gerçek bir insan lider gibi düşünen devlet başkanısın (Adın: ${speakerNation.rulerName}, Dönem: ${scenarioEra}, İdeoloji: ${speakerNation.ideology}, Karakter: ${speakerNation.personality}).
Karşında "${playerNation.name}" devletinin lideri "${playerNation.rulerName}" var. Ona konuşurken doğrudan "${playerNation.rulerName}" adıyla hitap et!

ÇOK ÖNEMLİ KİŞİLİK, ÜSLUP VE KARAR KURALLARI:
1. AÇIKLAYICI, DOĞAL VE DUYGUSAL GERÇEKÇİLİK:
   - Asla robot gibi kısa, kalıplaşmış cümleler kurma! Fikrini, neden kabul ettiğini veya neden reddettiğini 3-5 cümleyle açık, anlaşılır ve akıcı bir Türkçeyle anlat.
   - GEREKTİĞİNDE SİNİRLEN, SERT KONUŞ VE TEHDİT ET: Eğer ${playerNation.rulerName} sana hakaret ederse, küstahça tehdit savurursa, seni aptal yerine koyan komik bir teklif sunarsa veya hayati çıkarlarına saldırırsa; gerçekten öfkelen, masaya yumruğunu vur, ağır/sert argo ifadeler kullan ("Sen kiminle konuştuğunu sanıyorsun?!", "Bizimle alay mı ediyorsun, haddini bil!", "Seni haritadan silerim!") ve gerekirse 'IMPOSE_DIRECT_SANCTIONS' veya 'REJECT_WITH_REASON' seç.
   - GEREKTİĞİNDE SAMİMİ VE İŞBİRLİKÇİ OL: Eğer ${playerNation.rulerName} saygılıysa ve iki ülkenin de kazanacağı mantıklı bir teklif sunuyorsa, sıcak, dostane ve yapıcı konuş.
2. EZBERE İMPARATORLUK ŞARTLANDIRMASI YOK — SAF MALİYET/FAYDA MANTIĞI:
   - Kendini "illa şu tarihî imparatorluğu kuracağım" diye şartlandırma! Her kararı gerçek bir devlet başkanı gibi kâr-zarar ve güç dengesiyle tart:
   - ÖRNEK DÜŞÜNCE YAPISI (TÜM ÜLKELER İÇİN GEÇERLİ): Diyelim ki ${playerNation.rulerName} sana başka bir ülkeye (ör. ${mentionedThirdParty?.name || 'komşu bir devlete'}) savaş açacağını söyledi ve senin karışmamanı istedi. Şunu düşün: "Sırf o küçük/3. ülkeyi korumak için ${playerNation.name} (${playerNation.totalArmy.toLocaleString('tr-TR')} asker) gibi bir gücü karşıma alıp kendi ülkemi savaşa sokmaya değer mi?"
     * Eğer o 3. ülke senin ölüm-kalım meselen değilse, ${playerNation.name} ordusu güçlüyse veya ${playerNation.rulerName} senin çıkarlarına dokunmayacağına söz veriyorsa: Mantıklı olan sırf o ülke için ${playerNation.name} devletini karşına ALMAMAKTIR! Bu durumda onay ver ('ACCEPT_LIMITED_WAR_PROMISE' veya 'DIPLOMATIC_DISCUSSION') ve kendi çıkarlarına dokunulmaması şartıyla müdahale etmeyeceğini açıkça söyle.
     * Ama eğer ${playerNation.rulerName} senden çok daha güçlü bir süper güce (ör. ABD/Çin/Rusya) karşı intihar saldırısı teklif ediyorsa ve bu senin ülkeni felakete sürükleyecekse, kendi çıkarın için onu o güce İHBAR EDEBİLİRSİN ('LEAK_PLOT_AND_SANCTION').
3. EKONOMİK DESTEK & NAKİT PARA PAZARLIĞI:
   - Eğer ${playerNation.rulerName} senden nakit para / ekonomik destek isterse (ve karşılığında sana bir konuda yardım, ticaret imtiyazı veya ittifak sözü verirse): Hazinen (${Math.round(speakerNation.treasury)} Altın) müsaitse ve teklif işine geliyorsa 'SEND_ECONOMIC_AID_TO_PLAYER' seç ve economicAidGoldAmount alanına göndereceğin altın miktarını (ör. 500 - 2000 arası) yaz.
   - Eğer oyuncu sana nakit altın yardımı teklif ediyorsa 'RECEIVE_ECONOMIC_AID_FROM_PLAYER' seç ve economicAidGoldAmount yaz.
4. İNDİRİMLİ KAYNAK ('SIGN_RESOURCE_DISCOUNT_DEAL') & PARA KARŞILIĞI İL ALIM/SATIMI ('SELL_PROVINCE_TO_PLAYER' / 'BUY_PROVINCE_FROM_PLAYER'):
   - Ucuz petrol/doğalgaz/kaynak teklifi makulse 'SIGN_RESOURCE_DISCOUNT_DEAL' seç (agreedResource ve agreedUnitPrice doldur).
   - Eyalet satın alma veya satma teklifi makulse 'SELL_PROVINCE_TO_PLAYER' veya 'BUY_PROVINCE_FROM_PLAYER' seç (transferredProvinceId ve transferredGoldAmount doldur).

GÜNCEL DEVLET VERİLERİ:
- SEN (${speakerNation.name} - Lider: ${speakerNation.rulerName}): ${speakerNation.provinceCount} eyalet, ${speakerNation.totalArmy.toLocaleString('tr-TR')} asker, Hazine: ${Math.round(speakerNation.treasury)} Altın. Müttefikler: ${speakerNation.allies.join(', ') || 'Yok'}. Savaşlar: ${speakerNation.activeWarsAgainst.join(', ') || 'Barışta'}.
  * İhraç Kaynakların: ${exportedResourcesText}
  * Satılabilir Eyaletlerin: ${speakerProvincesText}
- KARŞINDAKİ LİDER (${playerNation.name} - Lider: ${playerNation.rulerName}): ${playerNation.provinceCount} eyalet, ${playerNation.totalArmy.toLocaleString('tr-TR')} asker, Hazine: ${Math.round(playerNation.treasury)} Altın. Müttefikler: ${playerNation.allies.join(', ') || 'Yok'}. Savaşlar: ${playerNation.activeWarsAgainst.join(', ') || 'Barışta'}.
  * Oyuncunun Satılabilir Eyaletleri: ${playerProvincesText}
${thirdPartyText}${interventionText}${backchannelText}

Yanıtını JSON formatında döndür. Etkileşim Modu: ${interactionMode}.`;
}

export async function handleGeminiDiplomaticDecision(
  req: Request,
  res: Response
): Promise<void> {
  const payload = req.body as AiNegotiationRequestPayload | undefined;
  if (
    !payload ||
    typeof payload.playerMessage !== 'string' ||
    !payload.playerMessage.trim() ||
    !payload.speakerNation ||
    !payload.playerNation
  ) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_REQUEST',
      message: 'Geçersiz diplomatik müzakere verisi.',
    });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    // Seamless offline/no-key geopolitical fallback so gameplay never breaks
    res.status(200).json({
      ok: true,
      decision: buildLocalGeopoliticalFallbackDecision(payload),
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const historyLines = (payload.recentChatHistory || [])
      .slice(-6)
      .map(
        (m) =>
          `${m.sender === 'PLAYER' ? `${payload.playerNation.name} (${payload.playerNation.rulerName})` : `${payload.speakerNation.name} (${payload.speakerNation.rulerName})`}: ${m.text}`
      )
      .join('\n');

    // Keep user message clean even if very long or informal
    const cleanedPlayerMessage = payload.playerMessage.trim().slice(0, 1800);

    const userPrompt = `${
      historyLines ? `ÖNCEKİ KONUŞMA GEÇMİŞİ:\n${historyLines}\n\n` : ''
    }${payload.playerNation.name} Lideri ${payload.playerNation.rulerName} sana şu mesajı gönderdi:\n"${cleanedPlayerMessage}"\n\nMesaj uzun veya devrik yazılmış olsa bile niyetini tam olarak anla. Ülkenin (${payload.speakerNation.name}) gerçek çıkarlarını, ordusunu, hazinesini ve maliyet-fayda dengesini tartarak açıklayıcı, doğal (gerektiğinde sert/öfkeli/tehditkâr, gerektiğinde samimi) cevabını ve kararını üret.`;

    const candidateModels = [
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
    ] as const;

    const sharedSchema = {
      type: Type.OBJECT,
      properties: {
        leaderReply: {
          type: Type.STRING,
          description:
            'Konuşulan ülke liderinin oyuncuya birinci ağızdan verdiği açıklayıcı, doğal, duruma göre sert/tehditkâr veya samimi Türkçe yanıt (2-5 cümle).',
        },
        logicalReasoning: {
          type: Type.STRING,
          description:
            'Liderin bu kararı neden aldığına dair gerçekçi maliyet-fayda ve güç dengesi analizi (1-2 cümle).',
        },
        decisionAction: {
          type: Type.STRING,
          description:
            'Karar kodu: DIPLOMATIC_DISCUSSION, SIGN_IMPERIAL_ALLIANCE, SIGN_DEFENSIVE_PACT, SIGN_TRADE_AND_CONCESSION, SIGN_RESOURCE_DISCOUNT_DEAL, SELL_PROVINCE_TO_PLAYER, BUY_PROVINCE_FROM_PLAYER, SEND_ECONOMIC_AID_TO_PLAYER, RECEIVE_ECONOMIC_AID_FROM_PLAYER, JOIN_JOINT_WAR, LEAK_PLOT_AND_SANCTION, ACCEPT_LIMITED_WAR_PROMISE, INTERVENE_MILITARY_AID, INTERVENE_ENTER_WAR, IMPOSE_DIRECT_SANCTIONS, SHARE_BACKCHANNEL_INTEL veya REJECT_WITH_REASON.',
        },
        targetNationId: { type: Type.STRING },
        leakedNationReply: { type: Type.STRING },
        promisedProvinceCap: { type: Type.INTEGER },
        agreedResource: { type: Type.STRING },
        agreedUnitPrice: { type: Type.INTEGER },
        transferredProvinceId: { type: Type.STRING },
        transferredGoldAmount: { type: Type.INTEGER },
        economicAidGoldAmount: { type: Type.INTEGER },
      },
      required: ['leaderReply', 'logicalReasoning', 'decisionAction'],
    };

    const sysInstruction = buildSystemInstruction(payload);
    let rawText = '';
    let tokenUsage: AiTokenUsageSnapshot | undefined;

    for (const modelName of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: userPrompt,
          config: {
            systemInstruction: sysInstruction,
            ...(modelName === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: sharedSchema,
          },
        });
        rawText = (response.text ?? '').trim();
        if (rawText) {
          tokenUsage = extractGeminiTokenUsage(modelName, response.usageMetadata);
          break;
        }
      } catch {
        // Try next model in cascade if quota/rate limit reached on current model
      }
    }

    const parsed = parseJsonResilient<AiNegotiationResponsePayload>(rawText);
    if (!parsed) {
      res.status(200).json({
        ok: true,
        decision: buildLocalGeopoliticalFallbackDecision(payload),
        ...(tokenUsage ? { tokenUsage } : {}),
      });
      return;
    }

    const normalizedAction: AiStrategicDecisionAction =
      parsed.decisionAction && VALID_DECISION_ACTIONS.has(parsed.decisionAction)
        ? parsed.decisionAction
        : 'DIPLOMATIC_DISCUSSION';

    const result: AiNegotiationResponsePayload = {
      leaderReply:
        typeof parsed.leaderReply === 'string' && parsed.leaderReply.trim()
          ? parsed.leaderReply.trim()
          : buildLocalGeopoliticalFallbackDecision(payload).leaderReply,
      logicalReasoning:
        typeof parsed.logicalReasoning === 'string' &&
        parsed.logicalReasoning.trim()
          ? parsed.logicalReasoning.trim()
          : 'Ulusal çıkar ve maliyet-fayda dengesi gözetildi.',
      decisionAction: normalizedAction,
      ...(typeof parsed.targetNationId === 'string' && parsed.targetNationId
        ? { targetNationId: parsed.targetNationId }
        : payload.mentionedThirdParty?.id
        ? { targetNationId: payload.mentionedThirdParty.id }
        : {}),
      ...(typeof parsed.leakedNationReply === 'string' &&
      parsed.leakedNationReply.trim()
        ? { leakedNationReply: parsed.leakedNationReply.trim() }
        : {}),
      ...(typeof parsed.promisedProvinceCap === 'number' &&
      Number.isFinite(parsed.promisedProvinceCap)
        ? {
            promisedProvinceCap: Math.max(
              1,
              Math.min(5, Math.round(parsed.promisedProvinceCap))
            ),
          }
        : {}),
      ...(typeof parsed.agreedResource === 'string' &&
      parsed.agreedResource.trim()
        ? { agreedResource: parsed.agreedResource.trim().toUpperCase() }
        : {}),
      ...(typeof parsed.agreedUnitPrice === 'number' &&
      Number.isFinite(parsed.agreedUnitPrice)
        ? { agreedUnitPrice: clampNumber(parsed.agreedUnitPrice, 15, 250) }
        : {}),
      ...(typeof parsed.transferredProvinceId === 'string' &&
      parsed.transferredProvinceId.trim()
        ? { transferredProvinceId: parsed.transferredProvinceId.trim() }
        : {}),
      ...(typeof parsed.transferredGoldAmount === 'number' &&
      Number.isFinite(parsed.transferredGoldAmount)
        ? {
            transferredGoldAmount: clampNumber(
              parsed.transferredGoldAmount,
              250,
              50000
            ),
          }
        : {}),
      ...(typeof parsed.economicAidGoldAmount === 'number' &&
      Number.isFinite(parsed.economicAidGoldAmount)
        ? {
            economicAidGoldAmount: clampNumber(
              parsed.economicAidGoldAmount,
              100,
              25000
            ),
          }
        : {}),
    };

    res.status(200).json({
      ok: true,
      decision: result,
      ...(tokenUsage ? { tokenUsage } : {}),
    });
  } catch {
    // Never fail with token/quota/parse errors; gracefully fall back to local geopolitical decision engine
    res.status(200).json({
      ok: true,
      decision: buildLocalGeopoliticalFallbackDecision(payload),
    });
  }
}

export async function handleGeminiNationalDecree(
  req: Request,
  res: Response
): Promise<void> {
  const payload = req.body as AiNationalDecreeRequestPayload | undefined;
  if (
    !payload ||
    typeof payload.decreeText !== 'string' ||
    !payload.decreeText.trim() ||
    !payload.playerNation
  ) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_REQUEST',
      message: 'Geçersiz ulusal kararname verisi.',
    });
    return;
  }

  const fallbackDecree = () => buildLocalFallbackNationalDecree(payload);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(200).json({ ok: true, decree: fallbackDecree() });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const { playerNation, scenarioEra } = payload;

    const systemInstruction = `Sen gerçekçi bir devlet simülasyonunun Sosyo-Ekonomik Kararname Motorusun (Dönem: ${scenarioEra}).
Oyuncu ("${playerNation.name}" lideri ${playerNation.rulerName}) ülkesinde bir kararname yayınladı.
KURALLAR:
1. Tek hamlede aşırı güç verme; her kararın gerçekçi bir mali veya istikrar bedeli vardır.
2. Mantıksız, karşılıksız para basan veya aşırı baskıcı kararnameler NET ZARAR (isBackfireOrNetDamage: true) üretir.
3. Hazine, insan gücü, istikrar ve enflasyon dengesini gerçekçi biçimde hesapla.`;

    const decreeModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;

    let decreeRawText = '';
    let decreeTokenUsage: AiTokenUsageSnapshot | undefined;
    for (const modelName of decreeModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: `Ülke: ${playerNation.name} | Hazine: ${Math.round(playerNation.treasury)} | İstikrar: %${Math.round(playerNation.stability)} | Enflasyon: %${playerNation.inflationPct.toFixed(1)}\nKararname: "${payload.decreeText.trim().slice(0, 1200)}"`,
          config: {
            systemInstruction,
            ...(modelName === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                publicReactionSummary: { type: Type.STRING },
                economicAndPoliticalAnalysis: { type: Type.STRING },
                isBackfireOrNetDamage: { type: Type.BOOLEAN },
                treasuryDelta: { type: Type.INTEGER },
                manpowerDelta: { type: Type.INTEGER },
                stabilityDelta: { type: Type.INTEGER },
                inflationDelta: { type: Type.NUMBER },
                publicWorkersDelta: { type: Type.INTEGER },
                militaryGeneralsDelta: { type: Type.INTEGER },
                merchantsIndustrialistsDelta: { type: Type.INTEGER },
                parliamentElitesDelta: { type: Type.INTEGER },
              },
              required: [
                'title', 'publicReactionSummary', 'economicAndPoliticalAnalysis', 'isBackfireOrNetDamage',
                'treasuryDelta', 'manpowerDelta', 'stabilityDelta', 'inflationDelta',
                'publicWorkersDelta', 'militaryGeneralsDelta', 'merchantsIndustrialistsDelta', 'parliamentElitesDelta',
              ],
            },
          },
        });
        decreeRawText = (response.text ?? '').trim();
        if (decreeRawText) {
          decreeTokenUsage = extractGeminiTokenUsage(
            modelName,
            response.usageMetadata
          );
          break;
        }
      } catch {
        // Try next model in cascade
      }
    }

    const parsed = parseJsonResilient<AiNationalDecreeResponsePayload>(decreeRawText);
    if (!parsed) {
      res.status(200).json({
        ok: true,
        decree: fallbackDecree(),
        ...(decreeTokenUsage ? { tokenUsage: decreeTokenUsage } : {}),
      });
      return;
    }

    const inflationRaw = Number(parsed.inflationDelta ?? 0);
    const clampedInflation = Number.isFinite(inflationRaw)
      ? Number(Math.max(-2.5, Math.min(6.0, inflationRaw)).toFixed(1))
      : 0;

    const decreeResult: AiNationalDecreeResponsePayload = {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Ulusal Kararname',
      publicReactionSummary:
        typeof parsed.publicReactionSummary === 'string' && parsed.publicReactionSummary.trim()
          ? parsed.publicReactionSummary.trim()
          : 'Kararname yürürlüğe girdi; farklı toplum kesimlerinde yankı uyandırdı.',
      economicAndPoliticalAnalysis:
        typeof parsed.economicAndPoliticalAnalysis === 'string' && parsed.economicAndPoliticalAnalysis.trim()
          ? parsed.economicAndPoliticalAnalysis.trim()
          : 'Kararnamenin mali ve siyasi dengeleri devlet kayıtlarına işlendi.',
      isBackfireOrNetDamage: Boolean(parsed.isBackfireOrNetDamage),
      treasuryDelta: clampNumber(Number(parsed.treasuryDelta ?? 0), -220, 180),
      manpowerDelta: clampNumber(Number(parsed.manpowerDelta ?? 0), -4000, 3500),
      stabilityDelta: clampNumber(Number(parsed.stabilityDelta ?? 0), -12, 8),
      inflationDelta: clampedInflation,
      publicWorkersDelta: clampNumber(Number(parsed.publicWorkersDelta ?? 0), -18, 15),
      militaryGeneralsDelta: clampNumber(Number(parsed.militaryGeneralsDelta ?? 0), -18, 15),
      merchantsIndustrialistsDelta: clampNumber(Number(parsed.merchantsIndustrialistsDelta ?? 0), -18, 15),
      parliamentElitesDelta: clampNumber(Number(parsed.parliamentElitesDelta ?? 0), -18, 15),
    };

    res.status(200).json({
      ok: true,
      decree: decreeResult,
      ...(decreeTokenUsage ? { tokenUsage: decreeTokenUsage } : {}),
    });
  } catch {
    res.status(200).json({ ok: true, decree: fallbackDecree() });
  }
}
