export const WAR_JUSTIFICATION_RELATION_LIMIT = -30;

export function canStartWarJustification(relationScore: number): boolean {
  return relationScore < WAR_JUSTIFICATION_RELATION_LIMIT;
}

import {
  ActiveWar,
  CasusBelliOption,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WarAnnouncement,
  WarJustification,
} from '../types/game';
import {
  getOrCreateRelation,
  isAtWar,
  resolveWarParticipants,
} from './simulationEngine';
import { relationKey } from './worldBuilder';
import { COALITION_AE_THRESHOLD } from './core/diplomacyHelpers';
import { cleanNationName } from '../utils/formatters';

interface CasusBelliTemplate {
  id: string;
  title: string;
  buildDescription: (attackerName: string, targetName: string) => string;
  kind: 'LEGITIMATE' | 'ABSURD';
  thirdPartyRelationPenalty: number;
  aeDelta: number;
  dpCostOverride?: number;
  tagLabel: string;
  modes?: GameModeId[];
}

const LEGITIMATE_TEMPLATES: CasusBelliTemplate[] = [
  {
    id: 'border_violation',
    title: 'Hudut İhlali ve Sınır Güvenliği',
    buildDescription: (_a, t) =>
      `${t} devriyelerinin sınır köylerimizi taciz ettiği belgelendi. Hudut güvenliğini sağlamak için meşru askerî müdahale gerekçesi oluşturuldu.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Meşru Sebep',
  },
  {
    id: 'historical_claim',
    title: 'Tarihî Toprak ve Egemenlik İddiası',
    buildDescription: (a, t) =>
      `Arşiv kayıtları ve eski fermanlar, ${t} idaresindeki stratejik sınır eyaletlerinin tarihî olarak ${a} nüfuz alanına ait olduğunu ortaya koyuyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Tarihî Hak',
  },
  {
    id: 'trade_retaliation',
    title: 'Ticaret Yolu ve Gümrük Misillemesi',
    buildDescription: (_a, t) =>
      `${t} makamlarının tüccarlarımıza uyguladığı ağır gümrük ve geçiş engelleri ekonomimize doğrudan zarar veriyor; ticaret özgürlüğü için sefer açılıyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -1,
    tagLabel: 'Ticari Sebep',
  },
  {
    id: 'diplomatic_redress',
    title: 'Diplomatik Hakaretin Telafisi',
    buildDescription: (_a, t) =>
      `${t} sarayının elçilerimize yönelik düşmanca tutumu ve antlaşma ihlalleri devlet onurumuzu zedeledi; uluslararası teamüllere uygun karşılık veriliyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -1,
    tagLabel: 'Devlet Onuru',
  },
  {
    id: 'preventive_mobilization',
    title: 'Sınır Yığınağına Önleyici Harekât',
    buildDescription: (_a, t) =>
      `İstihbarat raporları ${t} ordusunun sınır hattında taarruz hazırlığı yaptığını doğruluyor. Beklemeden önleyici savunma harekâtı başlatılıyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Önleyici Sebep',
  },
  {
    id: 'treaty_breach',
    title: 'Eski Antlaşma İhlali ve Tazminat',
    buildDescription: (_a, t) =>
      `${t} yönetimi sınır ve gümrük anlaşmalarının temel maddelerini tek taraflı ihlal etti; antlaşma hükümlerini zorla uygulamak için sefer kararı alındı.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Hukuki Sebep',
  },
  {
    id: 'maritime_corridor',
    title: 'Deniz ve Geçit Güvenliği',
    buildDescription: (_a, t) =>
      `${t} kıyı ve geçiş hatlarında gemilerimizin seyrüsefer güvenliği tehdit altında. Ticaret koridorlarını açmak için meşru müdahale ilan ediliyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -1,
    tagLabel: 'Stratejik Sebep',
  },
  {
    id: 'dynastic_succession_1440',
    title: 'Hanedan ve Sancak Veraset İddiası',
    buildDescription: (a, t) =>
      `${a} divanı, ${t} topraklarındaki eski sancak beratlarına dayanarak meşru hâkimiyet hakkı ilan etti.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Hanedan Hakkı',
    modes: ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683', 'SICK_MAN_1876'],
  },
  {
    id: 'security_zone_1934',
    title: 'Stratejik Tampon ve Sanayi Kuşağı',
    buildDescription: (_a, t) =>
      `${t} sınırındaki silahlanma artışı ulusal güvenliğimizi tehdit ediyor; stratejik tampon bölge kurmak için seferberlik emri veriliyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -1,
    tagLabel: 'Güvenlik Doktrini',
    modes: ['SICK_MAN_1876', 'WW2_1934'],
  },
  {
    id: 'airspace_cyber_2026',
    title: 'Hava Sahası ve Siber İhlal Misillemesi',
    buildDescription: (_a, t) =>
      `${t} kaynaklı hava sahası ihlalleri ve kritik altyapı siber saldırıları tespit edildi; meşru müdafaa kapsamında askerî operasyon başlatılıyor.`,
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: 0,
    aeDelta: -2,
    tagLabel: 'Meşru Müdafaa',
    modes: ['STANDARD_2026'],
  },
];

const ABSURD_TEMPLATES: CasusBelliTemplate[] = [
  {
    id: 'cold_coffee_envoy',
    title: 'Elçiye Soğuk Kahve İkram Edildi',
    buildDescription: (_a, t) =>
      `${t} başkentinde elçimize soğuk kahve ikram edilmesi "affedilemez bir diplomatik skandal" ilan edildi. Komşu devletler bu bahaneyi gülünç ve saldırgan bulacak.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -18,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
  },
  {
    id: 'crooked_map_line',
    title: 'Haritada Sınır Çizgisi Yamuk Çizilmiş',
    buildDescription: (_a, t) =>
      `${t} matbaasının bastığı haritada sınır çizgimizin birkaç milimetre kayık çıkması savaş gerekçesi sayıldı. Uluslararası kamuoyu sert tepki gösterecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -20,
    aeDelta: 5,
    dpCostOverride: 0,
    tagLabel: 'Uydurma Bahane',
  },
  {
    id: 'rooster_noise',
    title: 'Sınır Karakolunda Horoz Ötüşü',
    buildDescription: (_a, t) =>
      `${t} tarafındaki bir çiftliğin horozu sınır komutanımızın sabah uykusunu böldü. Bu tuhaf bahane çevre ülkelerle ilişkileri ciddi biçimde zedeleyecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -16,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
  },
  {
    id: 'tree_shadow',
    title: 'Sınırdaki Çınar Ağacının Gölgesi',
    buildDescription: (_a, t) =>
      `${t} toprağındaki ulu bir çınar ağacının öğle gölgesinin bizim tarafa düşmesi "toprak ihlali" sayıldı. Dünya devletleri bu bahaneyi keyfî saldırganlık görecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -18,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Keyfî Bahane',
  },
  {
    id: 'anthem_flat_note',
    title: 'Törende Marşımız Yarım Nota Düşük Çalındı',
    buildDescription: (_a, t) =>
      `${t} bandosunun karşılama töreninde marşımızı detone çalması savaş sebebi ilan edildi. Tarafsız devletler diplomatik güvenini kaybedecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -15,
    aeDelta: 3,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
  },
  {
    id: 'small_wax_seal',
    title: 'Mektuptaki Devlet Mührü Küçük Basılmış',
    buildDescription: (_a, t) =>
      `${t} sarayından gelen resmî mektubun mühür çapının 3 milimetre küçük olması "küstahlık" sayıldı. Komşu başkentler bu bahaneyi kınayacak.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -17,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Uydurma Bahane',
  },
  {
    id: 'merchant_fabric_color',
    title: 'Tüccarımızın Kumaş Rengi Beğenilmedi',
    buildDescription: (_a, t) =>
      `${t} pazarında saray kumaşımızın rengiyle alay edilmesi üzerine topyekûn sefer kararı alındı. Diğer devletler bu bahaneye soğuk bakacak.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -16,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
  },
  {
    id: 'border_sign_wind',
    title: 'Sınır Tabelası Rüzgârda Bize Doğru Eğildi',
    buildDescription: (_a, t) =>
      `${t} hudut tabelasının sert rüzgârda topraklarımıza doğru eğilmesi "örtülü ilhak girişimi" ilan edildi. Bölge devletleriyle ilişkiler düşecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -19,
    aeDelta: 5,
    dpCostOverride: 0,
    tagLabel: 'Keyfî Bahane',
  },
  {
    id: 'hunting_hound_glare_1440',
    title: 'Hükümdarın Av Köpeğine Kem Gözle Bakıldı',
    buildDescription: (_a, t) =>
      `${t} elçisinin av şöleninde hükümdarımızın tazısına hoşnutsuz bakması savaş sebebi sayıldı. Komşu saraylar bu bahaneyi şiddetle eleştirecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -18,
    aeDelta: 4,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
    modes: ['EMPIRES_1440', 'EMPIRES_1512', 'EMPIRES_1683', 'SICK_MAN_1876'],
  },
  {
    id: 'radio_static_1934',
    title: 'Radyo Yayınında Parazit Yapıldı',
    buildDescription: (_a, t) =>
      `${t} vericilerinin ulusal radyo frekansımızda cızırtı oluşturduğu gerekçesiyle seferberlik ilan edildi. Büyük güçlerle ilişkiler sertçe düşecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -19,
    aeDelta: 5,
    dpCostOverride: 0,
    tagLabel: 'Uydurma Bahane',
    modes: ['WW2_1934'],
  },
  {
    id: 'satellite_emoji_2026',
    title: 'Resmî Sosyal Hesapta Yanlış Bayrak Paylaşıldı',
    buildDescription: (_a, t) =>
      `${t} bakanlığının paylaşımında bayrağımızın ters yüklenmesi savaş bahanesi yapıldı. Uluslararası diplomasi bu gerekçeye sert tepki verecek.`,
    kind: 'ABSURD',
    thirdPartyRelationPenalty: -20,
    aeDelta: 5,
    dpCostOverride: 0,
    tagLabel: 'Mantıksız Bahane',
    modes: ['STANDARD_2026'],
  },
];

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Computes how many days (typically 60–90 days, i.e. 2–3 months) a war justification takes.
 */
export function computeJustificationDurationDays(params: {
  attacker: Nation | undefined;
  relationScore: number;
  isAi?: boolean;
}): number {
  const { attacker, relationScore, isAi = false } = params;
  // Base 75 days (2.5 months); deep hostility speeds up slightly, high diplo tech speeds up
  let days = isAi ? 60 : 75;
  if (relationScore <= -70) days -= 12;
  else if (relationScore <= -45) days -= 6;
  else if (relationScore > -30) days += 10;

  const unlocked = attacker?.unlockedTechs || [];
  if (unlocked.includes('dip_3') || unlocked.includes('dip_6')) {
    days -= 8;
  }
  return Math.max(45, Math.min(95, Math.round(days)));
}

/**
 * Generates 2 distinct, constantly varying Casus Belli choices (1 Legitimate + 1 Irrational/Absurd)
 * for a completed war justification. Order is varied per justification so the player actively reads & picks.
 */
export function generateCasusBelliPair(params: {
  attacker: Nation;
  target: Nation;
  gameMode: GameModeId;
  tick: number;
  seed?: number;
}): [CasusBelliOption, CasusBelliOption] {
  const { attacker, target, gameMode, tick, seed = 0 } = params;
  const attackerName = cleanNationName(attacker.name);
  const targetName = cleanNationName(target.name);

  const legitPool = LEGITIMATE_TEMPLATES.filter(
    (tpl) => !tpl.modes || tpl.modes.includes(gameMode)
  );
  const absurdPool = ABSURD_TEMPLATES.filter(
    (tpl) => !tpl.modes || tpl.modes.includes(gameMode)
  );

  const hashA = deterministicHash(
    `${attacker.id}:${target.id}:${tick}:${seed}:legit`
  );
  const hashB = deterministicHash(
    `${target.id}:${attacker.id}:${tick * 7 + 13}:${seed}:absurd`
  );
  const swapOrder = (hashA ^ hashB) % 2 === 1;

  const legitTpl = legitPool[hashA % legitPool.length] || LEGITIMATE_TEMPLATES[0];
  const absurdTpl = absurdPool[hashB % absurdPool.length] || ABSURD_TEMPLATES[0];

  const legitOpt: CasusBelliOption = {
    id: `${legitTpl.id}_${tick}`,
    title: legitTpl.title,
    description: legitTpl.buildDescription(attackerName, targetName),
    kind: 'LEGITIMATE',
    thirdPartyRelationPenalty: legitTpl.thirdPartyRelationPenalty,
    aeDelta: legitTpl.aeDelta,
    dpCostOverride: legitTpl.dpCostOverride ?? 0,
    tagLabel: legitTpl.tagLabel,
  };

  const absurdOpt: CasusBelliOption = {
    id: `${absurdTpl.id}_${tick}`,
    title: absurdTpl.title,
    description: absurdTpl.buildDescription(attackerName, targetName),
    kind: 'ABSURD',
    thirdPartyRelationPenalty: absurdTpl.thirdPartyRelationPenalty,
    aeDelta: absurdTpl.aeDelta,
    dpCostOverride: absurdTpl.dpCostOverride ?? 0,
    tagLabel: absurdTpl.tagLabel,
  };

  return swapOrder ? [absurdOpt, legitOpt] : [legitOpt, absurdOpt];
}

/**
 * Applies diplomatic fallout to third-party countries (neighbors, target's friends, and regional powers)
 * when the player declares war using an irrational / fabricated pretext.
 */
export function applyAbsurdCasusBelliDiplomaticFallout(params: {
  attackerId: string;
  targetId: string;
  option: CasusBelliOption;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
}): {
  updatedRelations: Record<string, DiplomaticRelation>;
  affectedNationIds: string[];
  affectedNationNames: string[];
} {
  const { attackerId, targetId, option, nations, territories, relations } = params;
  if (option.kind !== 'ABSURD' || option.thirdPartyRelationPenalty >= 0) {
    return {
      updatedRelations: relations,
      affectedNationIds: [],
      affectedNationNames: [],
    };
  }

  // Collect neighbors of attacker and target
  const neighborIds = new Set<string>();
  const provinceCountByOwner: Record<string, number> = {};
  for (const t of Object.values(territories)) {
    if (!t || !t.ownerId) continue;
    provinceCountByOwner[t.ownerId] = (provinceCountByOwner[t.ownerId] || 0) + 1;
    if (t.ownerId === attackerId || t.ownerId === targetId) {
      for (const nbId of t.neighbors || []) {
        const nbOwner = territories[nbId]?.ownerId;
        if (nbOwner && nbOwner !== attackerId && nbOwner !== targetId) {
          neighborIds.add(nbOwner);
        }
      }
    }
  }

  // Also include target's friendly partners and top regional powers
  const scoredCandidates = new Map<string, number>();
  for (const n of Object.values(nations)) {
    if (!n || n.isEliminated || n.id === attackerId || n.id === targetId) continue;
    if (n.vassalOf === attackerId) continue;
    let weight = 0;
    if (neighborIds.has(n.id)) weight += 50;
    const relTarget = getOrCreateRelation(relations, n.id, targetId);
    if (relTarget.isAllied || relTarget.score >= 20) weight += 40;
    weight += Math.min(35, (provinceCountByOwner[n.id] || 0) * 2);
    if (weight >= 30) {
      scoredCandidates.set(n.id, weight);
    }
  }

  const affectedNationIds = [...scoredCandidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id]) => id);

  if (affectedNationIds.length === 0) {
    return {
      updatedRelations: relations,
      affectedNationIds: [],
      affectedNationNames: [],
    };
  }

  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  const affectedNationNames: string[] = [];
  for (const otherId of affectedNationIds) {
    const key = relationKey(attackerId, otherId);
    const cur = getOrCreateRelation(nextRelations, attackerId, otherId);
    const nextScore = Math.max(-100, cur.score + option.thirdPartyRelationPenalty);
    nextRelations[key] = {
      ...cur,
      score: nextScore,
    };
    const otherName = nations[otherId]?.name;
    if (otherName) affectedNationNames.push(cleanNationName(otherName));
  }

  return {
    updatedRelations: nextRelations,
    affectedNationIds,
    affectedNationNames,
  };
}

export interface AdvanceWarJustificationsResult {
  justifications: WarJustification[];
  newWars: ActiveWar[];
  warAnnouncements: WarAnnouncement[];
  newsItems: {
    title: string;
    description: string;
    type: 'WAR' | 'COALITION';
  }[];
  toasts: string[];
  shouldPause: boolean;
  playerReadyJustifiedId: string | null;
}

/**
 * Daily tick processor for active War Justifications (both Player and AI):
 * - Prunes justifications invalidated by elimination, active war, truce, alliance, or NAP.
 * - Marks player justifications as READY once readyTick arrives and generates 2 fresh Casus Belli options.
 * - Executes AI justifications targeting the player when readyTick arrives (if still hostile & valid).
 */
export function advanceWarJustificationsOnTick(params: {
  justifications: WarJustification[];
  nextTick: number;
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  worldSeed?: number;
}): AdvanceWarJustificationsResult {
  const {
    justifications,
    nextTick,
    gameMode,
    playerNationId,
    nations,
    relations,
    wars,
    worldSeed = 0,
  } = params;

  if (!justifications || justifications.length === 0) {
    return {
      justifications: [],
      newWars: [],
      warAnnouncements: [],
      newsItems: [],
      toasts: [],
      shouldPause: false,
      playerReadyJustifiedId: null,
    };
  }

  const nextList: WarJustification[] = [];
  const newWars: ActiveWar[] = [];
  const warAnnouncements: WarAnnouncement[] = [];
  const newsItems: {
    title: string;
    description: string;
    type: 'WAR' | 'COALITION';
  }[] = [];
  const toasts: string[] = [];
  let shouldPause = false;
  let playerReadyJustifiedId: string | null = null;

  for (const j of justifications) {
    const attacker = nations[j.attackerId];
    const target = nations[j.targetNationId];
    if (!attacker || !target || attacker.isEliminated || target.isEliminated) {
      continue;
    }
    // Earlier preparations in this same pass may already have pulled the
    // attacker into war as an ally. Do not open a duplicate war for the pair.
    if (
      isAtWar(wars, j.attackerId, j.targetNationId) ||
      isAtWar(newWars, j.attackerId, j.targetNationId)
    ) {
      continue;
    }
    const rel = getOrCreateRelation(relations, j.attackerId, j.targetNationId);
    if (rel.isAllied || rel.allianceType || rel.hasNonAggression || rel.truceUntilTick > nextTick) {
      if (j.attackerId === playerNationId) {
        toasts.push(
          `${cleanNationName(target.name)} üzerindeki savaş sebebi hazırlığı yeni diplomatik antlaşma nedeniyle iptal oldu.`
        );
      } else if (j.targetNationId === playerNationId) {
        toasts.push(
          `İstihbarat: ${cleanNationName(attacker.name)} ile yapılan antlaşma sonucu savaş tehdidi sona erdi.`
        );
      }
      continue;
    }

    // Player justification reached readyTick -> generate 2 dynamic Casus Belli options!
    if (j.attackerId === playerNationId) {
      if (j.status === 'PREPARING' && nextTick >= j.readyTick) {
        const options = generateCasusBelliPair({
          attacker,
          target,
          gameMode,
          tick: nextTick,
          seed: worldSeed + nextList.length * 17,
        });
        nextList.push({
          ...j,
          status: 'READY',
          options,
        });
        shouldPause = true;
        if (!playerReadyJustifiedId) playerReadyJustifiedId = j.id;
        toasts.push(
          `Savaş Sebebi Hazır: ${cleanNationName(target.name)} için 2 farklı gerekçeden birini seçip savaşı başlatabilirsiniz!`
        );
      } else {
        // Expire ignored ready justifications after 90 days so they don't linger forever
        if (j.status === 'READY' && nextTick > j.readyTick + 90) {
          toasts.push(
            `${cleanNationName(target.name)} üzerindeki savaş sebebi zaman aşımına uğradı.`
          );
          continue;
        }
        nextList.push(j);
      }
      continue;
    }

    // AI justification reached readyTick -> declare war now if still hostile enough!
    if (nextTick >= j.readyTick) {
      // If player successfully improved relations above +10 during the warning window, AI backs down!
      if (j.targetNationId === playerNationId && rel.score >= 10) {
        toasts.push(
          `Diplomatik Başarı: ${cleanNationName(attacker.name)} iyileşen ilişkiler nedeniyle savaş hazırlığını durdurdu!`
        );
        continue;
      }

      const resolution = resolveWarParticipants(
        j.attackerId,
        j.targetNationId,
        relations,
        nations,
        undefined,
        nextTick
      );
      const isCoalition = (target.aggressiveExpansion || 0) >= COALITION_AE_THRESHOLD;
      const newWar: ActiveWar = {
        id: `ai_cb_war_${nextTick}_${j.attackerId}_${j.targetNationId}`,
        name: isCoalition
          ? `${attacker.name} Koalisyon Müdahalesi (${target.name})`
          : `${attacker.name} - ${target.name} Savaşı`,
        attackerId: j.attackerId,
        defenderId: j.targetNationId,
        attackers: resolution.attackers,
        defenders: resolution.defenders,
        startedTick: nextTick,
        attackerWarScore: 0,
        casualtiesAttacker: 0,
        casualtiesDefender: 0,
      };
      newWars.push(newWar);

      const involvesPlayer =
        newWar.attackers.includes(playerNationId) ||
        newWar.defenders.includes(playerNationId);
      if (involvesPlayer) {
        warAnnouncements.push({
          id: `war_ann_${newWar.id}`,
          warId: newWar.id,
          warName: newWar.name,
          attackerId: attacker.id,
          defenderId: target.id,
          attackerName: attacker.name,
          defenderName: target.name,
          attackerFlagCode: attacker.flagCode,
          attackerColor: attacker.color,
          defenderFlagCode: target.flagCode,
          defenderColor: target.color,
          isPlayerAttacker: newWar.attackers.includes(playerNationId),
          isPlayerDefender: newWar.defenders.includes(playerNationId),
          alliesJoinedNames: [...newWar.attackers, ...newWar.defenders]
            .filter((id) => id !== attacker.id && id !== target.id)
            .map((id) => nations[id]?.name)
            .filter((name): name is string => Boolean(name)),
          createdAtMs: Date.now(),
        });
        shouldPause = true;
      }

      newsItems.push({
        title: newWar.name,
        description: `${cleanNationName(attacker.name)}, haftalarca süren savaş sebebi hazırlığını tamamlayarak ${cleanNationName(target.name)} devletine savaş ilan etti!`,
        type: isCoalition ? 'COALITION' : 'WAR',
      });
      if (j.targetNationId === playerNationId) {
        toasts.push(
          `DİKKAT: ${cleanNationName(attacker.name)} savaş sebebi hazırlığını tamamladı ve devletimize savaş ilan etti!`
        );
      }
      continue;
    }

    nextList.push(j);
  }

  return {
    justifications: nextList,
    newWars,
    warAnnouncements,
    newsItems,
    toasts,
    shouldPause,
    playerReadyJustifiedId,
  };
}
