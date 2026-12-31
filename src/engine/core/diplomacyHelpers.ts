import {
  ActiveWar,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../../types/game';
import { getScenarioStartYear } from '../../data/scenarioRegistry';

export const WAR_DECLARATION_BASE_AE = 8;
export const COALITION_AE_THRESHOLD = 100;
// Three game years after a peace treaty, symmetric for all opposing participants.
/**
 * v1.7.14 — Barış sonrası ateşkes 3 yıldan 2 yıla indirildi: 3 yıl, barışan
 * tarafların neredeyse hiç yeniden savaşamamasına ve haritanın donmasına yol
 * açıyordu. 2 yıl, AoH3'teki kısa ateşkes hissine daha yakın ve koalisyon
 * savaşlarının ritmini koruyor.
 */
export const PEACE_TRUCE_TICKS = 365 * 2;
export const DEFENSIVE_PEACE_AE_FACTOR = 0.5;

export function isDefensivePeaceWinner(war: ActiveWar | undefined, nationId: string): boolean {
  if (!war) return false;
  const onDefenderSide = war.defenderId === nationId || war.defenders.includes(nationId);
  const onAttackerSide = war.attackerId === nationId || war.attackers.includes(nationId);
  return onDefenderSide && !onAttackerSide;
}

function getTechAeFactor(nation?: Pick<Nation, 'unlockedTechs'> | null): number {
  const techs = nation?.unlockedTechs || [];
  let factor = 1.0;
  if (techs.includes('adm_2')) factor *= 0.75;
  if (techs.includes('adm_2b')) factor *= 0.9;
  if (techs.includes('adm_6b')) factor *= 0.85;
  if (techs.includes('adm_8')) factor *= 0.85;
  return factor;
}

export interface ProjectedPeaceAEResult {
  rawGain: number;
  adjustedGain: number;
  currentAE: number;
  projectedTotal: number;
  triggersCoalition: boolean;
}

/**
 * Computes aggressive expansion gained from peace treaty demands based on province count,
 * economic value (baseGdp), full annexation, and vassalization.
 * Calibrated so annexing a small 1-3 province minor stays well below 100 AE, while
 * full-annexing a major power (e.g. Ottoman full-annexing Mamluks' 33 provinces) hits 100 AE.
 */
export function calculateProjectedPeaceAE(params: {
  territories: Record<string, Territory>;
  demandedTerritoryIds: string[];
  isFullAnnex: boolean;
  demandVassal?: boolean;
  isDefensiveWar?: boolean;
  conquerorNation?: Pick<Nation, 'aggressiveExpansion' | 'unlockedTechs'> | null;
  coalitionAeThreshold?: number;
}): ProjectedPeaceAEResult {
  const {
    territories,
    demandedTerritoryIds,
    isFullAnnex,
    demandVassal = false,
    isDefensiveWar = false,
    conquerorNation,
    coalitionAeThreshold = COALITION_AE_THRESHOLD,
  } = params;

  let totalGdp = 0;
  for (const id of demandedTerritoryIds) {
    const t = territories[id];
    if (t) {
      totalGdp += Math.max(15, t.baseGdp || 40);
    }
  }
  const count = demandedTerritoryIds.length;
  const fullAnnexBonus =
    isFullAnnex && count > 0 ? Math.min(18, 4 + count * 0.45) : 0;
  const vassalBonus = demandVassal && !isFullAnnex ? 14 : 0;
  const rawGain = Number(
    (count * 2.1 + totalGdp / 55 + fullAnnexBonus + vassalBonus).toFixed(1)
  );
  const adjustedGain = Number(
    (rawGain * getTechAeFactor(conquerorNation) * (isDefensiveWar ? DEFENSIVE_PEACE_AE_FACTOR : 1)).toFixed(1)
  );
  const currentAE = Number((conquerorNation?.aggressiveExpansion || 0).toFixed(1));
  const projectedTotal = Math.min(100, Number((currentAE + adjustedGain).toFixed(1)));

  return {
    rawGain,
    adjustedGain,
    currentAE,
    projectedTotal,
    triggersCoalition: projectedTotal >= coalitionAeThreshold,
  };
}

export interface WorldCoalitionCheckResult {
  triggered: boolean;
  wars: ActiveWar[];
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  coalitionMembers: string[];
  warAnnouncement?: WarAnnouncement;
  toast?: string;
}

/**
 * When any nation (player or AI) reaches Aggressive Expansion coalition threshold (100 default, 65 in Realistic),
 * nearby independent nations may join, provided treaties and existing wars permit it.
 */
export function evaluateWorldCoalitionAt100AE(params: {
  targetNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
  playerNationId: string;
  coalitionAeThreshold?: number;
}): WorldCoalitionCheckResult {
  const {
    targetNationId,
    nations,
    territories,
    relations,
    wars,
    tick,
    gameMode,
    newsEvents,
    playerNationId,
    coalitionAeThreshold = COALITION_AE_THRESHOLD,
  } = params;

  const target = nations[targetNationId];
  if (!target || target.isEliminated || (target.aggressiveExpansion || 0) < coalitionAeThreshold) {
    return {
      triggered: false,
      wars,
      relations,
      newsEvents,
      coalitionMembers: [],
    };
  }

  const ownedCountByNation = new Map<string, number>();
  for (const t of Object.values(territories)) {
    if (t?.ownerId) {
      ownedCountByNation.set(t.ownerId, (ownedCountByNation.get(t.ownerId) || 0) + 1);
    }
  }
  if ((ownedCountByNation.get(targetNationId) || 0) === 0) {
    return {
      triggered: false,
      wars,
      relations,
      newsEvents,
      coalitionMembers: [],
    };
  }

  // Two adjacency steps from the target's controlled land: regional, not global.
  const regionalTerritories = new Set<string>();
  const frontier: string[] = [];
  for (const t of Object.values(territories)) {
    if (t?.ownerId === targetNationId) { regionalTerritories.add(t.id); frontier.push(t.id); }
  }
  let current = frontier;
  for (let step = 0; step < 2; step++) {
    const next: string[] = [];
    for (const id of current) for (const neighbor of territories[id]?.neighbors || []) {
      if (territories[neighbor] && !regionalTerritories.has(neighbor)) {
        regionalTerritories.add(neighbor); next.push(neighbor);
      }
    }
    current = next;
  }
  const regionalNationIds = new Set([...regionalTerritories].map((id) => territories[id]?.ownerId).filter(Boolean));

  const targetDefenders = new Set<string>([targetNationId]);
  const eligibleCoalition: string[] = [];

  for (const n of Object.values(nations)) {
    if (!n || n.isEliminated || n.id === targetNationId) continue;
    if ((ownedCountByNation.get(n.id) || 0) === 0) continue;

    if (n.vassalOf === targetNationId) {
      if (!isAtWar(wars, targetNationId, n.id)) targetDefenders.add(n.id);
      continue;
    }

    const rel = getOrCreateRelation(relations, targetNationId, n.id);
    if (rel.isAllied || rel.allianceType) {
      if (!isAtWar(wars, targetNationId, n.id)) targetDefenders.add(n.id);
      continue;
    }

    // Vassals must not independently declare against their liege's interests.
    if (n.vassalOf || !regionalNationIds.has(n.id) || rel.truceUntilTick > tick) continue;
    // Never create duplicate wars or put two existing co-belligerents on opposite sides.
    if (wars.some((w) =>
      (w.attackers.includes(targetNationId) && (w.attackers.includes(n.id) || w.defenders.includes(n.id))) ||
      (w.defenders.includes(targetNationId) && (w.defenders.includes(n.id) || w.attackers.includes(n.id)))
    )) continue;
    eligibleCoalition.push(n.id);
  }

  if (eligibleCoalition.length === 0) {
    return {
      triggered: false,
      wars,
      relations,
      newsEvents,
      coalitionMembers: [],
    };
  }

  // Sort coalition leaders by province count descending so the strongest world power leads the coalition
  eligibleCoalition.sort(
    (a, b) => (ownedCountByNation.get(b) || 0) - (ownedCountByNation.get(a) || 0)
  );

  const existingCoalitionWarIdx = wars.findIndex(
    (w) =>
      w.isCoalitionWar &&
      (w.defenderId === targetNationId || w.defenders.includes(targetNationId))
  );

  let nextWars = [...wars];
  let newlyJoined: string[] = [];
  let activeCoalitionWar: ActiveWar;

  if (existingCoalitionWarIdx >= 0) {
    const existing = wars[existingCoalitionWarIdx];
    const existingAttSet = new Set(existing.attackers);
    newlyJoined = eligibleCoalition.filter((id) => !existingAttSet.has(id));
    if (newlyJoined.length === 0) {
      return {
        triggered: false,
        wars,
        relations,
        newsEvents,
        coalitionMembers: existing.attackers,
      };
    }
    activeCoalitionWar = {
      ...existing,
      attackers: Array.from(new Set([...existing.attackers, ...newlyJoined])),
      defenders: Array.from(new Set([...existing.defenders, ...targetDefenders])),
    };
    nextWars[existingCoalitionWarIdx] = activeCoalitionWar;
  } else {
    newlyJoined = eligibleCoalition;
    const leaderId = eligibleCoalition[0];
    activeCoalitionWar = {
      id: `war_coalition_${targetNationId}_${tick}`,
      name: `Bölgesel Koalisyon — ${target.name} Seferi`,
      attackerId: leaderId,
      defenderId: targetNationId,
      attackers: eligibleCoalition,
      defenders: Array.from(targetDefenders),
      startedTick: tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
      isCoalitionWar: true,
    };
    nextWars.push(activeCoalitionWar);
  }

  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  for (const memberId of newlyJoined) {
    const k = relationKey(memberId, targetNationId);
    const cur = getOrCreateRelation(nextRelations, memberId, targetNationId);
    nextRelations[k] = {
      ...cur,
      score: -100,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
    };
  }

  const leader = nations[activeCoalitionWar.attackerId];
  const startYear = gameMode ? getScenarioStartYear(gameMode) : 2026;
  const dateObj = new Date(Date.UTC(startYear, 0, 1));
  dateObj.setUTCDate(dateObj.getUTCDate() + Math.max(0, Math.floor(tick)));
  const months = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const dateStr = `${dateObj.getUTCDate()} ${months[dateObj.getUTCMonth()]} ${dateObj.getUTCFullYear()}`;

  const coalitionNews: WorldNewsEvent = {
    id: `news_coalition_${targetNationId}_${tick}_${Math.random().toString(36).slice(2, 6)}`,
    tick,
    dateStr,
    title: `BÖLGESEL KOALİSYON SAVAŞI: ${target.name} Hedef Alındı!`,
    description: `${target.name} agresifliği 100 seviyesine ulaştı! ${leader?.name || 'Büyük Güçler'} öncülüğündeki ${activeCoalitionWar.attackers.length} devlet, dünya düzenini korumak için topluca savaş ilan etti!`,
    type: 'WAR',
  };

  const nextNews = [coalitionNews, ...newsEvents.slice(0, 39)];
  const involvesPlayer =
    targetNationId === playerNationId ||
    activeCoalitionWar.attackers.includes(playerNationId) ||
    activeCoalitionWar.defenders.includes(playerNationId);

  const warAnnouncement: WarAnnouncement | undefined = involvesPlayer
    ? {
        id: activeCoalitionWar.id,
        warId: activeCoalitionWar.id,
        warName: activeCoalitionWar.name,
        attackerId: activeCoalitionWar.attackerId,
        attackerName: `Bölgesel Koalisyon (${activeCoalitionWar.attackers.length} Devlet)`,
        attackerFlagCode: leader?.flagCode || 'UN',
        attackerColor: '#DC2626',
        defenderId: targetNationId,
        defenderName: target.name,
        defenderFlagCode: target.flagCode,
        defenderColor: target.color,
        isPlayerAttacker: activeCoalitionWar.attackers.includes(playerNationId),
        isPlayerDefender:
          targetNationId === playerNationId ||
          activeCoalitionWar.defenders.includes(playerNationId),
        alliesJoinedNames: activeCoalitionWar.attackers
          .slice(0, 6)
          .map((id) => nations[id]?.name || '')
          .filter(Boolean),
        createdAtMs: Date.now(),
      }
    : undefined;

  const toast =
    targetNationId === playerNationId
      ? `AGRESİFLİK 100! ${activeCoalitionWar.attackers.length} devletten oluşan Bölgesel Koalisyon size savaş ilan etti!`
      : `${target.name} agresifliği 100'e ulaştı — ${activeCoalitionWar.attackers.length} devletlik Bölgesel Koalisyon savaş açtı!`;

  return {
    triggered: true,
    wars: nextWars,
    relations: nextRelations,
    newsEvents: nextNews,
    coalitionMembers: activeCoalitionWar.attackers,
    warAnnouncement,
    toast,
  };
}

export function relationKey(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

type EmbargoRelation = Pick<
  DiplomaticRelation,
  'nationA' | 'nationB' | 'hasEmbargo' | 'embargoingNationIds'
>;

export function getEmbargoingNationIds(
  relation: EmbargoRelation
): string[] {
  if (Array.isArray(relation.embargoingNationIds)) {
    return Array.from(
      new Set(
        relation.embargoingNationIds.filter(
          (nationId) =>
            nationId === relation.nationA || nationId === relation.nationB
        )
      )
    );
  }
  return relation.hasEmbargo ? [relation.nationA] : [];
}

export function isNationEmbargoing(
  relation: EmbargoRelation,
  nationId: string
): boolean {
  return getEmbargoingNationIds(relation).includes(nationId);
}

export function isNationEmbargoed(
  relation: EmbargoRelation,
  targetNationId: string
): boolean {
  const embargoingNationId =
    targetNationId === relation.nationA
      ? relation.nationB
      : targetNationId === relation.nationB
        ? relation.nationA
        : null;

  return embargoingNationId
    ? isNationEmbargoing(relation, embargoingNationId)
    : false;
}

export function getOrCreateRelation(
  relations: Record<string, DiplomaticRelation>,
  a: string,
  b: string
): DiplomaticRelation {
  const key = relationKey(a, b);
  if (relations[key]) {
    return relations[key];
  }
  return {
    nationA: a < b ? a : b,
    nationB: a < b ? b : a,
    score: 0,
    isAllied: false,
    allianceType: null,
    hasNonAggression: false,
    hasTradeAgreement: false,
    hasEmbargo: false,
    embargoingNationIds: [],
    hasMilitaryAccess: false,
    truceUntilTick: 0,
  };
}

export function isAtWar(
  wars: ActiveWar[],
  nationA: string,
  nationB: string
): ActiveWar | undefined {
  return wars.find(
    (w) =>
      (w.attackers.includes(nationA) && w.defenders.includes(nationB)) ||
      (w.attackers.includes(nationB) && w.defenders.includes(nationA))
  );
}

export function applyConquestDiplomaticPenalty(params: {
  conquerorId: string;
  victimId: string;
  provincesTakenCount: number;
  isFullAnnexation: boolean;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
}): {
  updatedRelations: Record<string, DiplomaticRelation>;
  affectedNames: string[];
} {
  const {
    conquerorId,
    victimId,
    provincesTakenCount,
    isFullAnnexation,
    nations,
    relations,
  } = params;
  const victim = nations[victimId];
  if (!victim) return { updatedRelations: relations, affectedNames: [] };

  const updatedRelations: Record<string, DiplomaticRelation> = { ...relations };
  const affectedNames: string[] = [];
  const scale = isFullAnnexation
    ? 1.25
    : Math.min(1.3, 0.75 + Math.max(1, provincesTakenCount) * 0.15);

  for (const third of Object.values(nations)) {
    if (
      !third ||
      third.isEliminated ||
      third.id === conquerorId ||
      third.id === victimId
    ) {
      continue;
    }

    const relWithVictim = getOrCreateRelation(updatedRelations, third.id, victimId);
    const isAllyOfVictim = Boolean(
      relWithVictim.isAllied || relWithVictim.allianceType
    );
    const isFriendOrPartner =
      relWithVictim.hasTradeAgreement ||
      relWithVictim.hasNonAggression ||
      relWithVictim.score >= 25;
    const isSameCultureOrReligion =
      Boolean(
        victim.stateReligion && third.stateReligion === victim.stateReligion
      ) ||
      Boolean(
        victim.primaryCulture && third.primaryCulture === victim.primaryCulture
      );

    let penalty = 0;
    if (isAllyOfVictim) {
      penalty = Math.round(35 * scale);
    } else if (isFriendOrPartner) {
      penalty = Math.round(20 * scale);
    } else if (isSameCultureOrReligion) {
      penalty = Math.round(12 * scale);
    }

    if (penalty <= 0) continue;

    const key = relationKey(conquerorId, third.id);
    const curRel = getOrCreateRelation(updatedRelations, conquerorId, third.id);
    updatedRelations[key] = {
      ...curRel,
      score: Math.max(-100, curRel.score - penalty),
    };
    if (isAllyOfVictim || isFriendOrPartner) {
      affectedNames.push(`${third.name} (-${penalty})`);
    }
  }

  return { updatedRelations, affectedNames };
}

/**
 * Completely purges all diplomatic agreements, alliances, defensive/offensive pacts,
 * trade agreements, non-aggression pacts, military access, embargoes, truces,
 * vassalage links, active envoys, secondary war memberships, and pending offers
 * for an eliminated nation (e.g. Byzantium after full annexation by Ottomans).
 */
export function purgeEliminatedNationDiplomacy(params: {
  eliminatedNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  incomingOffer?: IncomingDiplomaticOffer | null;
}): {
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  clearIncomingOffer: boolean;
} {
  const {
    eliminatedNationId,
    nations,
    relations,
    wars,
    diplomaticEnvoys,
    incomingOffer,
  } = params;

  const nextNations: Record<string, Nation> = { ...nations };
  const target = nextNations[eliminatedNationId];
  if (target) {
    nextNations[eliminatedNationId] = {
      ...target,
      isEliminated: true,
      manpower: 0,
      vassalOf: null,
      activeResearch: null,
      warExhaustion: 0,
    };
  }

  // Release any vassals that belonged to the eliminated nation
  for (const [id, nat] of Object.entries(nextNations)) {
    if (!nat || id === eliminatedNationId) continue;
    if (nat.vassalOf === eliminatedNationId) {
      nextNations[id] = {
        ...nat,
        vassalOf: null,
      };
    }
  }

  // Wipe every diplomatic pact/agreement involving the eliminated nation
  const nextRelations: Record<string, DiplomaticRelation> = { ...relations };
  for (const [key, rel] of Object.entries(nextRelations)) {
    if (!rel) continue;
    if (
      rel.nationA === eliminatedNationId ||
      rel.nationB === eliminatedNationId
    ) {
      nextRelations[key] = {
        ...rel,
        isAllied: false,
        allianceType: null,
        hasNonAggression: false,
        hasTradeAgreement: false,
        hasEmbargo: false,
        embargoingNationIds: [],
        hasMilitaryAccess: false,
        truceUntilTick: 0,
      };
    } else if (rel.embargoingNationIds?.includes(eliminatedNationId)) {
      const filteredEmb = rel.embargoingNationIds.filter(
        (id) => id !== eliminatedNationId
      );
      nextRelations[key] = {
        ...rel,
        embargoingNationIds: filteredEmb,
        hasEmbargo: filteredEmb.length > 0,
      };
    }
  }

  // Remove eliminated nation from any ongoing wars (promoting surviving co-belligerent if leader)
  let nextWars: ActiveWar[] | undefined = wars;
  if (wars) {
    const cleanedWars: ActiveWar[] = [];
    for (const w of wars) {
      const inAtt =
        w.attackerId === eliminatedNationId ||
        w.attackers.includes(eliminatedNationId);
      const inDef =
        w.defenderId === eliminatedNationId ||
        w.defenders.includes(eliminatedNationId);
      if (!inAtt && !inDef) {
        cleanedWars.push(w);
        continue;
      }
      const nextAttackers = w.attackers.filter(
        (id) => id !== eliminatedNationId && !nextNations[id]?.isEliminated
      );
      const nextDefenders = w.defenders.filter(
        (id) => id !== eliminatedNationId && !nextNations[id]?.isEliminated
      );
      if (nextAttackers.length === 0 || nextDefenders.length === 0) {
        continue;
      }
      cleanedWars.push({
        ...w,
        attackerId:
          w.attackerId === eliminatedNationId ? nextAttackers[0] : w.attackerId,
        defenderId:
          w.defenderId === eliminatedNationId ? nextDefenders[0] : w.defenderId,
        attackers: nextAttackers,
        defenders: nextDefenders,
      });
    }
    nextWars = cleanedWars;
  }

  const nextEnvoys = diplomaticEnvoys
    ? diplomaticEnvoys.filter((e) => e.targetNationId !== eliminatedNationId)
    : undefined;

  const clearIncomingOffer = Boolean(
    incomingOffer &&
      (incomingOffer.fromNationId === eliminatedNationId ||
        incomingOffer.targetNationId === eliminatedNationId)
  );

  return {
    nations: nextNations,
    relations: nextRelations,
    ...(nextWars !== undefined ? { wars: nextWars } : {}),
    ...(nextEnvoys !== undefined ? { diplomaticEnvoys: nextEnvoys } : {}),
    clearIncomingOffer,
  };
}

/**
 * Ensures that when a conquered/unassimilated province rebels to `rebelNationId`
 * from `sovereignNationId`, any existing truce or non-aggression pact is immediately
 * cleared and an active Rebellion Suppression War (`isRebellionWar: true`) exists so
 * both the player and AI Commander can immediately march in and retake the rebelled city.
 */
export function ensureRebellionWarAndClearTruce(params: {
  sovereignNationId: string;
  rebelNationId: string;
  territoryName: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick: number;
}): {
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
} {
  const {
    sovereignNationId,
    rebelNationId,
    territoryName,
    nations,
    relations,
    wars,
    tick,
  } = params;
  if (!sovereignNationId || !rebelNationId || sovereignNationId === rebelNationId) {
    return { relations, wars };
  }

  const key = relationKey(sovereignNationId, rebelNationId);
  const existingRel = getOrCreateRelation(relations, sovereignNationId, rebelNationId);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [key]: {
      ...existingRel,
      isAllied: false,
      allianceType: null,
      hasNonAggression: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
      truceUntilTick: 0,
      score: Math.min(existingRel.score, -65),
    },
  };

  const existingWar = isAtWar(wars, sovereignNationId, rebelNationId);
  if (existingWar) {
    return { relations: nextRelations, wars };
  }

  const sovName = nations[sovereignNationId]?.name || 'Devlet';
  const rebName = nations[rebelNationId]?.name || territoryName;
  const rebellionWar: ActiveWar = {
    id: `war_rebellion_${tick}_${sovereignNationId}_${rebelNationId}`,
    name: `${rebName} İsyan Harekâtı (${sovName})`,
    attackerId: sovereignNationId,
    defenderId: rebelNationId,
    attackers: [sovereignNationId],
    defenders: [rebelNationId],
    startedTick: tick,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
    isRebellionWar: true,
  };

  return {
    relations: nextRelations,
    wars: [...wars, rebellionWar],
  };
}

export interface TargetDefensiveAllyEntry {
  nation: Nation;
  reason: 'Savunma Paktı' | 'Tam İttifak' | 'Vasal Devlet';
  troops: number;
}

/**
 * Computes all living nations that are pledged to defend `targetNationId` against `attackerNationId`
 * via a Defense Pact (`DEFENSIVE`), Full Alliance (`OFFENSIVE` / `isAllied`), or Vassalage (`vassalOf`).
 */
export function computeTargetDefensiveCoalition(params: {
  targetNationId: string | null | undefined;
  attackerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  territories?: Record<string, Territory>;
}): TargetDefensiveAllyEntry[] {
  const {
    targetNationId,
    attackerNationId,
    nations,
    relations,
    territories,
  } = params;
  if (!targetNationId || !nations[targetNationId]) return [];

  const troopsByOwner = new Map<string, number>();
  if (territories) {
    for (const t of Object.values(territories)) {
      if (!t || !t.ownerId) continue;
      troopsByOwner.set(
        t.ownerId,
        (troopsByOwner.get(t.ownerId) || 0) + Math.max(0, t.garrison || 0)
      );
      if (t.stationedArmies) {
        for (const st of t.stationedArmies) {
          if (st && st.ownerId && st.troops > 0) {
            troopsByOwner.set(
              st.ownerId,
              (troopsByOwner.get(st.ownerId) || 0) + st.troops
            );
          }
        }
      }
    }
  }

  const seen = new Set<string>();
  const list: TargetDefensiveAllyEntry[] = [];

  for (const rel of Object.values(relations)) {
    if (!rel) continue;
    if (rel.nationA !== targetNationId && rel.nationB !== targetNationId) continue;
    const otherId: string =
      rel.nationA === targetNationId ? rel.nationB : rel.nationA;
    if (otherId === attackerNationId || otherId === targetNationId) continue;
    const other = nations[otherId];
    if (!other || other.isEliminated || seen.has(otherId)) continue;
    if (
      rel.allianceType === 'DEFENSIVE' ||
      rel.allianceType === 'OFFENSIVE' ||
      (rel.isAllied && !rel.allianceType)
    ) {
      seen.add(otherId);
      list.push({
        nation: other,
        reason:
          rel.allianceType === 'OFFENSIVE' ? 'Tam İttifak' : 'Savunma Paktı',
        troops: troopsByOwner.get(otherId) || 0,
      });
    }
  }

  for (const n of Object.values(nations)) {
    if (
      n &&
      !n.isEliminated &&
      n.vassalOf === targetNationId &&
      n.id !== attackerNationId &&
      !seen.has(n.id)
    ) {
      seen.add(n.id);
      list.push({
        nation: n,
        reason: 'Vasal Devlet',
        troops: troopsByOwner.get(n.id) || 0,
      });
    }
  }

  return list;
}

