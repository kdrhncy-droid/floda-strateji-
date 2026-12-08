import { FORMABLE_CIVILIZATIONS } from '../../data/formableCivilizationsData';
import { IDEOLOGIES } from '../../data/world2026Data';
import type {
  AiBackchannelTalk,
  AiNationSnapshot,
  AiNegotiationRequestPayload,
  AiThirdPartySnapshot,
  ThirdPartyInterventionNotice,
} from '../../types/aiDiplomacy';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import { cleanNationName } from '../../utils/formatters';
import { getOrCreateRelation, isAtWar } from '../core/diplomacyHelpers';
import { computeDiplomaticProximity } from '../diplomaticRealismEngine';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../seasonSupplyAndAiProfile';
import { listNationTradableProvinces } from '../economy/liveCommodityMarketEngine';
import { buildNationExportedResourcesSnapshot } from './aiEconomicDealHelpers';

export {
  applyAiStrategicDecisionDomain,
  type AppliedAiStrategicDecisionResult,
} from './aiStrategicDecisionApplier';

function formatCampaignTickLabel(tick: number, gameMode: GameModeId): string {
  const baseYear =
    gameMode === 'EMPIRES_1440'
      ? 1440
      : gameMode === 'EMPIRES_1512'
        ? 1512
        : gameMode === 'EMPIRES_1683'
          ? 1683
          : gameMode === 'SICK_MAN_1876'
            ? 1876
            : gameMode === 'WW2_1934'
              ? 1934
              : 2026;
  const yearOffset = Math.floor(Math.max(0, tick) / 365);
  const dayOfYear = (Math.max(0, tick) % 365) + 1;
  return `Yıl ${baseYear + yearOffset} · Gün ${dayOfYear}`;
}

function getNationTotalArmy(
  nationId: string,
  territories: Record<string, Territory>
): number {
  let total = 0;
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (t.ownerId === nationId) {
      total += t.garrison || 0;
    }
    if (t.stationedArmies) {
      for (const st of t.stationedArmies) {
        if (st?.ownerId === nationId) total += st.troops || 0;
      }
    }
  }
  return total;
}

function getNationProvinceCount(
  nationId: string,
  territories: Record<string, Territory>
): number {
  let count = 0;
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === nationId) count += 1;
  }
  return count;
}

function getNationAllyNames(
  nationId: string,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>
): string[] {
  const names: string[] = [];
  for (const other of Object.values(nations)) {
    if (!other || other.id === nationId || other.isEliminated) continue;
    const rel = getOrCreateRelation(relations, nationId, other.id);
    if (rel.isAllied || Boolean(rel.allianceType)) {
      names.push(cleanNationName(other.name));
    }
  }
  return names;
}

function getNationWarEnemyNames(
  nationId: string,
  nations: Record<string, Nation>,
  wars: ActiveWar[]
): string[] {
  const enemies = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(nationId)) {
      for (const dId of w.defenders) {
        if (nations[dId]) enemies.add(cleanNationName(nations[dId].name));
      }
    } else if (w.defenders.includes(nationId)) {
      for (const aId of w.attackers) {
        if (nations[aId]) enemies.add(cleanNationName(nations[aId].name));
      }
    }
  }
  return [...enemies];
}

function resolveHistoricalEmpireGoal(nationId: string) {
  return FORMABLE_CIVILIZATIONS.find((c) =>
    (c.allowedNationIds ?? []).includes(nationId)
  );
}

const COMMON_COUNTRY_ALIASES: Array<{ keywords: string[]; nationIds: string[] }> =
  [
    {
      keywords: ['amerika', 'abd', 'usa', 'birleşik devletler', 'washington'],
      nationIds: ['840'],
    },
    {
      keywords: ['rusya', 'rus', 'sovyet', 'moskova', 'çarlık'],
      nationIds: ['643'],
    },
    {
      keywords: ['suriye', 'şam'],
      nationIds: ['760'],
    },
    {
      keywords: ['almanya', 'alman', 'berlin', 'nazi', 'prunya', 'prusya'],
      nationIds: ['276'],
    },
    {
      keywords: ['ingiltere', 'britanya', 'birleşik krallık', 'londra'],
      nationIds: ['826'],
    },
    {
      keywords: ['fransa', 'fransız', 'paris'],
      nationIds: ['250'],
    },
    {
      keywords: ['italya', 'roma', 'venedik'],
      nationIds: ['380'],
    },
    {
      keywords: ['yunanistan', 'yunan', 'bizans', 'atina'],
      nationIds: ['300'],
    },
    {
      keywords: ['iran', 'acem', 'pers', 'tahran', 'safevi'],
      nationIds: ['364'],
    },
    {
      keywords: ['çin', 'pekin', 'ming', 'çing'],
      nationIds: ['156'],
    },
    {
      keywords: ['mısır', 'memlük', 'kahire'],
      nationIds: ['818'],
    },
    {
      keywords: ['ırak', 'bağdat'],
      nationIds: ['368'],
    },
    {
      keywords: ['israil', 'kudüs'],
      nationIds: ['376'],
    },
  ];

export function detectMentionedThirdPartyNation(params: {
  playerMessage: string;
  explicitTargetNationId?: string | null;
  playerNationId: string;
  speakerNationId: string;
  nations: Record<string, Nation>;
}): Nation | null {
  const {
    playerMessage,
    explicitTargetNationId,
    playerNationId,
    speakerNationId,
    nations,
  } = params;

  if (
    explicitTargetNationId &&
    explicitTargetNationId !== playerNationId &&
    explicitTargetNationId !== speakerNationId &&
    nations[explicitTargetNationId] &&
    !nations[explicitTargetNationId].isEliminated
  ) {
    return nations[explicitTargetNationId];
  }

  const lower = (playerMessage || '').toLocaleLowerCase('tr-TR');

  for (const entry of COMMON_COUNTRY_ALIASES) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      for (const id of entry.nationIds) {
        const candidate = nations[id];
        if (
          candidate &&
          !candidate.isEliminated &&
          candidate.id !== playerNationId &&
          candidate.id !== speakerNationId
        ) {
          return candidate;
        }
      }
    }
  }

  for (const n of Object.values(nations)) {
    if (
      !n ||
      n.isEliminated ||
      n.id === playerNationId ||
      n.id === speakerNationId
    ) {
      continue;
    }
    const clean = cleanNationName(n.name).toLocaleLowerCase('tr-TR');
    if (clean.length >= 3 && lower.includes(clean)) {
      return n;
    }
  }

  return null;
}

export function generateAiBackchannelTalks(params: {
  tick: number;
  gameMode: GameModeId;
  playerNationId: string;
  speakerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): AiBackchannelTalk[] {
  const {
    tick,
    gameMode,
    playerNationId,
    speakerNationId,
    nations,
    territories,
    relations,
  } = params;

  const speaker = nations[speakerNationId];
  const player = nations[playerNationId];
  if (!speaker || !player) return [];

  const livingOthers = Object.values(nations)
    .filter(
      (n) =>
        n &&
        !n.isEliminated &&
        n.id !== playerNationId &&
        n.id !== speakerNationId &&
        getNationProvinceCount(n.id, territories) > 0
    )
    .map((n) => ({
      nation: n,
      army: getNationTotalArmy(n.id, territories),
      relWithSpeaker: getOrCreateRelation(relations, speakerNationId, n.id).score,
      relWithPlayer: getOrCreateRelation(relations, playerNationId, n.id).score,
    }))
    .sort((a, b) => b.army - a.army);

  const talks: AiBackchannelTalk[] = [];
  const cleanPlayer = cleanNationName(player.name);
  const cleanSpeaker = cleanNationName(speaker.name);

  const topPower = livingOthers[0];
  if (topPower) {
    const cleanTop = cleanNationName(topPower.nation.name);
    const speakerLikesPlayer =
      getOrCreateRelation(relations, speakerNationId, playerNationId).score >= 15;
    talks.push({
      id: `bc_1_${speakerNationId}_${topPower.nation.id}`,
      tick: Math.max(1, tick - 12),
      dateLabel: formatCampaignTickLabel(Math.max(1, tick - 12), gameMode),
      initiatorId: topPower.nation.id,
      initiatorName: cleanTop,
      receiverId: speaker.id,
      receiverName: cleanSpeaker,
      subjectNationId: player.id,
      subjectNationName: cleanPlayer,
      topic: `${cleanPlayer} devletinin bölgesel yükselişi ve sınır hamleleri`,
      proposalSummary: `${cleanTop} elçisi, ${cleanPlayer} devletinin genişlemesini sınırlamak için gizli bir çevreleme ve ambargo paktı önerdi.`,
      outcomeSummary: speakerLikesPlayer
        ? `${cleanSpeaker}, ${cleanPlayer} ile stratejik çıkarlarını bozmamak için teklifi reddetti.`
        : `${cleanSpeaker}, ${cleanPlayer} sınır aşımı yaparsa ${cleanTop} ile ortak hareket etmeyi prensipte kabul etti.`,
      agreedAction: speakerLikesPlayer ? 'REJECTED_PLOT' : 'JOINT_CONTAINMENT',
    });
  }

  const secondPower = livingOthers[1];
  if (secondPower) {
    const cleanSecond = cleanNationName(secondPower.nation.name);
    const speakerEmpire = resolveHistoricalEmpireGoal(speaker.id);
    talks.push({
      id: `bc_2_${speakerNationId}_${secondPower.nation.id}`,
      tick: Math.max(1, tick - 25),
      dateLabel: formatCampaignTickLabel(Math.max(1, tick - 25), gameMode),
      initiatorId: speaker.id,
      initiatorName: cleanSpeaker,
      receiverId: secondPower.nation.id,
      receiverName: cleanSecond,
      topic: speakerEmpire
        ? `${speakerEmpire.name} nüfuz alanı ve ticaret koridoru paylaşımı`
        : `Karşılıklı nüfuz alanı ve askeri tedarik anlaşması`,
      proposalSummary: `${cleanSpeaker}, ${
        speakerEmpire?.regionLabel || 'komşu havza'
      } üzerindeki hak iddialarının tanınması karşılığında ${cleanSecond} ile gizli saldırmazlık ve ticaret imtiyazı görüştü.`,
      outcomeSummary: `${cleanSecond} kendi sınırlarına dokunulmaması şartıyla nüfuz paylaşımına sıcak baktı.`,
      agreedAction: 'SPHERE_DIVISION',
    });
  }

  return talks;
}

export function buildAiNegotiationPayload(params: {
  playerMessage: string;
  interactionMode: 'DIRECT_DIPLOMACY' | 'WAR_INTERVENTION_REPLY';
  playerNationId: string;
  speakerNationId: string;
  explicitTargetNationId?: string | null;
  interventionNotice?: ThirdPartyInterventionNotice | null;
  recentChatHistory: Array<{ sender: 'PLAYER' | 'LEADER'; text: string }>;
  recentBackchannelTalks: AiBackchannelTalk[];
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): AiNegotiationRequestPayload | null {
  const {
    playerMessage,
    interactionMode,
    playerNationId,
    speakerNationId,
    explicitTargetNationId,
    interventionNotice,
    recentChatHistory,
    recentBackchannelTalks,
    gameMode,
    nations,
    territories,
    relations,
    wars,
  } = params;

  const player = nations[playerNationId];
  const speaker = nations[speakerNationId];
  if (!player || !speaker) return null;

  const playerEmpire = resolveHistoricalEmpireGoal(player.id);
  const speakerEmpire = resolveHistoricalEmpireGoal(speaker.id);

  let conflictsWithPlayerEmpireGoal = false;
  const overlapTerritoryNames: string[] = [];

  if (playerEmpire && speakerEmpire) {
    const playerPrefixes = new Set(playerEmpire.requiredCountryPrefixes ?? []);
    const playerTerrIds = new Set(playerEmpire.requiredTerritoryIds ?? []);
    const speakerPrefixes = speakerEmpire.requiredCountryPrefixes ?? [];
    const speakerTerrIds = speakerEmpire.requiredTerritoryIds ?? [];
    const speakerTerrNames = speakerEmpire.requiredTerritoryNames ?? [];
    const playerTerrNames = playerEmpire.requiredTerritoryNames ?? [];

    const hasPrefixOverlap = speakerPrefixes.some((p) => playerPrefixes.has(p));
    const overlappingIds = speakerTerrIds.filter((id) => playerTerrIds.has(id));
    if (hasPrefixOverlap || overlappingIds.length > 0) {
      conflictsWithPlayerEmpireGoal = true;
      for (const tName of speakerTerrNames) {
        if (playerTerrNames.includes(tName)) {
          overlapTerritoryNames.push(tName);
        }
      }
      if (overlapTerritoryNames.length === 0) {
        overlapTerritoryNames.push(speakerEmpire.regionLabel || 'Ortak Havza');
      }
    }
  }

  const prox = computeDiplomaticProximity(player.id, speaker.id, territories);
  const rel = getOrCreateRelation(relations, player.id, speaker.id);
  const speakerPersonality =
    AI_PERSONALITY_META[resolveNationAiPersonality(speaker, territories)];

  const speakerSnapshot: AiNationSnapshot = {
    id: speaker.id,
    name: cleanNationName(speaker.name),
    rulerName: speaker.ruler?.name || `${cleanNationName(speaker.name)} Lideri`,
    ideology: IDEOLOGIES[speaker.ideology]?.name || speaker.ideology,
    personality: `${speakerPersonality.name} (${speakerPersonality.description})`,
    provinceCount: getNationProvinceCount(speaker.id, territories),
    totalArmy: getNationTotalArmy(speaker.id, territories),
    treasury: speaker.treasury || 0,
    aggressiveExpansion: Math.round(speaker.aggressiveExpansion || 0),
    isNeighborWithPlayer: prox.tier === 'LAND_NEIGHBOR',
    distanceLabel: prox.label,
    ...(speakerEmpire
      ? {
          historicalEmpireGoal: {
            empireName: speakerEmpire.name,
            regionLabel: speakerEmpire.regionLabel || 'Tarihî Havza',
            requiredTerritoryNames: speakerEmpire.requiredTerritoryNames ?? [],
            conflictsWithPlayerEmpireGoal,
            overlapTerritoryNames,
          },
        }
      : {}),
    allies: getNationAllyNames(speaker.id, nations, relations),
    activeWarsAgainst: getNationWarEnemyNames(speaker.id, nations, wars),
    hasTradeWithPlayer: Boolean(rel.hasTradeAgreement),
    isAlliedWithPlayer: Boolean(rel.isAllied || rel.allianceType),
    hasEmbargoWithPlayer: Boolean(rel.hasEmbargo),
    relationScoreWithPlayer: rel.score,
    exportedResources: buildNationExportedResourcesSnapshot(speaker.id, territories, wars, nations),
    tradableProvinces: listNationTradableProvinces(speaker.id, player.id, nations, territories),
  };

  const mentionedNation = detectMentionedThirdPartyNation({
    playerMessage,
    explicitTargetNationId:
      explicitTargetNationId || interventionNotice?.defenderNationId || null,
    playerNationId,
    speakerNationId,
    nations,
  });

  let mentionedThirdParty: AiThirdPartySnapshot | null = null;
  if (mentionedNation) {
    const relSpeakerThird = getOrCreateRelation(
      relations,
      speaker.id,
      mentionedNation.id
    );
    mentionedThirdParty = {
      id: mentionedNation.id,
      name: cleanNationName(mentionedNation.name),
      rulerName:
        mentionedNation.ruler?.name ||
        `${cleanNationName(mentionedNation.name)} Lideri`,
      provinceCount: getNationProvinceCount(mentionedNation.id, territories),
      totalArmy: getNationTotalArmy(mentionedNation.id, territories),
      allies: getNationAllyNames(mentionedNation.id, nations, relations),
      isAlliedWithSpeaker: Boolean(
        relSpeakerThird.isAllied || relSpeakerThird.allianceType
      ),
      hasTradeWithSpeaker: Boolean(relSpeakerThird.hasTradeAgreement),
      relationWithSpeaker: relSpeakerThird.score,
      isAtWarWithPlayer: Boolean(
        isAtWar(wars, player.id, mentionedNation.id)
      ),
    };
  }

  return {
    scenarioEra: gameMode,
    playerMessage,
    interactionMode,
    playerNation: {
      id: player.id,
      name: cleanNationName(player.name),
      rulerName: player.ruler?.name || `${cleanNationName(player.name)} Lideri`,
      ideology: IDEOLOGIES[player.ideology]?.name || player.ideology,
      provinceCount: getNationProvinceCount(player.id, territories),
      totalArmy: getNationTotalArmy(player.id, territories),
      treasury: player.treasury || 0,
      aggressiveExpansion: Math.round(player.aggressiveExpansion || 0),
      ...(playerEmpire
        ? {
            historicalEmpireGoal: {
              empireName: playerEmpire.name,
              regionLabel: playerEmpire.regionLabel || 'Tarihî Havza',
              requiredTerritoryNames: playerEmpire.requiredTerritoryNames ?? [],
            },
          }
        : {}),
      allies: getNationAllyNames(player.id, nations, relations),
      activeWarsAgainst: getNationWarEnemyNames(player.id, nations, wars),
      tradableProvinces: listNationTradableProvinces(player.id, speaker.id, nations, territories),
    },
    speakerNation: speakerSnapshot,
    mentionedThirdParty,
    interventionContext: interventionNotice
      ? {
          warId: interventionNotice.warId,
          defenderNationId: interventionNotice.defenderNationId,
          defenderNationName: interventionNotice.defenderNationName,
          initialWarningMessage: interventionNotice.initialMessage,
          geopoliticalReason: interventionNotice.geopoliticalReason,
        }
      : null,
    recentBackchannelTalks,
    recentChatHistory,
  };
}

export function detectThirdPartyWarIntervention(params: {
  playerNationId: string;
  defenderNationId: string;
  warId: string;
  tick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): ThirdPartyInterventionNotice | null {
  const {
    playerNationId,
    defenderNationId,
    warId,
    tick,
    nations,
    territories,
    relations,
    wars,
  } = params;

  const player = nations[playerNationId];
  const defender = nations[defenderNationId];
  if (!player || !defender) return null;

  const defenderArmy = Math.max(
    1000,
    getNationTotalArmy(defender.id, territories)
  );
  const cleanDefender = cleanNationName(defender.name);
  const cleanPlayer = cleanNationName(player.name);

  let bestCandidate: {
    nation: Nation;
    interestScore: number;
    reason: string;
  } | null = null;

  for (const cand of Object.values(nations)) {
    if (
      !cand ||
      cand.isEliminated ||
      cand.id === playerNationId ||
      cand.id === defenderNationId
    ) {
      continue;
    }
    if (isAtWar(wars, cand.id, playerNationId)) continue;
    if (isAtWar(wars, cand.id, defenderNationId)) continue;

    const candArmy = getNationTotalArmy(cand.id, territories);
    const candProvs = getNationProvinceCount(cand.id, territories);
    if (candProvs < 1 || candArmy < defenderArmy * 0.9) continue;

    const relWithDef = getOrCreateRelation(relations, cand.id, defender.id);
    const proxToDef = computeDiplomaticProximity(
      cand.id,
      defender.id,
      territories
    );

    const isSuperpowerId =
      cand.id === '643' ||
      cand.id === '840' ||
      cand.id === '826' ||
      cand.id === '250' ||
      cand.id === '276' ||
      cand.id === '156';

    let score = 0;
    const reasons: string[] = [];

    if (relWithDef.isAllied || relWithDef.allianceType) {
      score += 55;
      reasons.push(`${cleanDefender} ile stratejik koruma bağı`);
    }
    if (relWithDef.hasTradeAgreement) {
      score += 25;
      reasons.push(`${cleanDefender} ile aktif ticaret koridoru`);
    }
    if (relWithDef.score >= 20) {
      score += Math.round(relWithDef.score * 0.6);
      reasons.push(`${cleanDefender} ile yakın diplomatik çıkar`);
    }
    if (
      proxToDef.tier === 'LAND_NEIGHBOR' ||
      proxToDef.tier === 'REGIONAL_SEA_OR_NEAR'
    ) {
      score += 30;
      reasons.push('bölgesel sınır ve nüfuz alanı güvenliği');
    }
    if (isSuperpowerId && candProvs >= 1) {
      score += 28;
      reasons.push('küresel güç dengesi ve bölgesel üslerin korunması');
    }

    if (
      cand.id === '643' &&
      ['760', '364', '031', '268', '804', '100', '642', '688'].includes(
        defender.id
      )
    ) {
      score += 45;
      reasons.push(`${cleanDefender} üzerindeki geleneksel Rus jeopolitik garantisi`);
    }

    if (score >= 42 && (!bestCandidate || score > bestCandidate.interestScore)) {
      bestCandidate = {
        nation: cand,
        interestScore: score,
        reason: reasons.slice(0, 2).join(' ve '),
      };
    }
  }

  if (!bestCandidate) return null;

  const cleanWatcher = cleanNationName(bestCandidate.nation.name);
  const rulerName =
    bestCandidate.nation.ruler?.name || `${cleanWatcher} Lideri`;

  return {
    id: `interv_${warId}_${bestCandidate.nation.id}_${tick}`,
    warId,
    interveningNationId: bestCandidate.nation.id,
    interveningNationName: cleanWatcher,
    interveningRulerName: rulerName,
    defenderNationId: defender.id,
    defenderNationName: cleanDefender,
    geopoliticalReason: bestCandidate.reason,
    initialMessage: `${cleanPlayer} ordularının ${cleanDefender} topraklarına girdiğini tespit ettik! ${cleanDefender} bizim ${bestCandidate.reason} kapsamımızdadır. Orada ne arıyorsunuz? Derhal geri çekilecek misiniz yoksa sınırlı bir güvenlik harekâtı mı yürütüyorsunuz?`,
    createdTick: tick,
    resolved: false,
  };
}
