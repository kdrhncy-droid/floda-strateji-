import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import {
  calculateWarPeaceBudget,
  type PeaceConferenceRequest,
} from './actions/peaceBudgetCalculator';
import {
  computeWorldPowerRankings,
  type NationPowerRankingEntry,
} from './worldRankings';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';

export type CoalitionRiskTier = 'SAFE' | 'WATCH' | 'WARNING' | 'CRITICAL';

export interface PeaceConquestSummary {
  id: string;
  tick: number;
  mode: PeaceConferenceRequest['mode'];
  playerNationId: string;
  playerNationName: string;
  playerFlagCode: string;
  playerColor: string;
  enemyNationId: string;
  enemyNationName: string;
  enemyFlagCode: string;
  enemyColor: string;
  provincesGained: number;
  provincesLost: number;
  gainedProvinceNames: string[];
  totalProvincesAfter: number;
  rankBefore: number;
  rankAfter: number;
  rankDelta: number;
  enemyEliminated: boolean;
  vassalized: boolean;
  tributeDemanded: boolean;
  reparationsDemanded: boolean;
  armyCapDemanded: boolean;
  aeBefore: number;
  aeAfter: number;
  coalitionRiskTier: CoalitionRiskTier;
  coalitionCandidateCount: number;
  hasUnassimilatedGains: boolean;
  nextSuggestedGoal: string;
}

export interface RivalCoalitionAssessment {
  ae: number;
  riskTier: CoalitionRiskTier;
  hostileRivals: Array<{
    nationId: string;
    name: string;
    troops: number;
    relation: number;
    worldRank: number;
  }>;
  combinedRivalTroops: number;
  topRivalBlocLeader: {
    nationId: string;
    name: string;
    worldRank: number;
    allyCount: number;
  } | null;
}

export type SmartCoreLoopAlertKind =
  | 'PEACE_READY'
  | 'COALITION_THREAT'
  | 'IDLE_RESEARCH'
  | 'IDLE_CONSTRUCTION'
  | 'RIVAL_BLOC';

export interface SmartCoreLoopAlert {
  id: string;
  kind: SmartCoreLoopAlertKind;
  severity: 'gold' | 'amber' | 'rose';
  title: string;
  detail: string;
  actionLabel: string;
  warId?: string;
  nationId?: string;
}

export function classifyCoalitionRiskTier(ae: number): CoalitionRiskTier {
  if (ae >= 75) return 'CRITICAL';
  if (ae >= 52) return 'WARNING';
  if (ae >= 30) return 'WATCH';
  return 'SAFE';
}

function getPairRelationScore(
  relations: Record<string, DiplomaticRelation>,
  a: string,
  b: string
): DiplomaticRelation | undefined {
  const k1 = a < b ? `${a}_${b}` : `${b}_${a}`;
  return relations[k1] || relations[`${a}_${b}`] || relations[`${b}_${a}`];
}

export function evaluateRivalCoalitionAssessment(params: {
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  gameMode: GameModeId;
  precomputedRankings?: NationPowerRankingEntry[];
}): RivalCoalitionAssessment {
  const { playerNationId, nations, territories, relations, gameMode, precomputedRankings } = params;
  const player = nations[playerNationId];
  const ae = Math.round(player?.aggressiveExpansion ?? 0);
  const riskTier = classifyCoalitionRiskTier(ae);

  const rankings =
    precomputedRankings && precomputedRankings.length > 0
      ? precomputedRankings
      : computeWorldPowerRankings(nations, territories, [], gameMode, 'SCORE');
  const rankMap = new Map<string, number>();
  for (let i = 0; i < rankings.length; i++) {
    rankMap.set(rankings[i].nation.id, i + 1);
  }

  const troopByNation = new Map<string, number>();
  for (const tid in territories) {
    const t = territories[tid];
    if (!t) continue;
    troopByNation.set(t.ownerId, (troopByNation.get(t.ownerId) || 0) + (t.garrison || 0));
  }

  const hostileRivals: RivalCoalitionAssessment['hostileRivals'] = [];
  let combinedRivalTroops = 0;

  for (const nId in nations) {
    const n = nations[nId];
    if (!n || n.isEliminated || n.id === playerNationId || n.vassalOf === playerNationId) continue;
    const rel = getPairRelationScore(relations, playerNationId, n.id);
    if (rel?.isAllied || rel?.allianceType === 'OFFENSIVE' || rel?.allianceType === 'DEFENSIVE') {
      continue;
    }
    const score = rel?.score ?? 0;
    const troops = troopByNation.get(n.id) || 0;
    const worldRank = rankMap.get(n.id) ?? 99;
    const isCoalitionWilling =
      (ae >= 45 && score <= -15) ||
      (ae >= 65 && score <= 10) ||
      (score <= -45 && worldRank <= 15);
    if (isCoalitionWilling && troops > 0) {
      hostileRivals.push({
        nationId: n.id,
        name: cleanNationName(n.name),
        troops,
        relation: score,
        worldRank,
      });
      combinedRivalTroops += troops;
    }
  }

  hostileRivals.sort((a, b) => a.worldRank - b.worldRank || b.troops - a.troops);

  // Detect leading top-5 rival power with allies when player is rising into top 5
  const playerRank = rankMap.get(playerNationId) ?? 99;
  let topRivalBlocLeader: RivalCoalitionAssessment['topRivalBlocLeader'] = null;
  if (playerRank <= 5) {
    const limit = Math.min(6, rankings.length);
    for (let i = 0; i < limit; i++) {
      const n = rankings[i].nation;
      if (n.id === playerNationId || n.isEliminated || n.vassalOf === playerNationId) continue;
      const rel = getPairRelationScore(relations, playerNationId, n.id);
      if (rel?.isAllied || rel?.allianceType === 'OFFENSIVE' || rel?.allianceType === 'DEFENSIVE') {
        continue;
      }
      if ((rel?.score ?? 0) > 15) continue;
      let allyCount = 0;
      for (const otherId in nations) {
        if (otherId === n.id) continue;
        const r = getPairRelationScore(relations, n.id, otherId);
        if (r && (r.isAllied || r.allianceType === 'OFFENSIVE' || r.allianceType === 'DEFENSIVE')) {
          allyCount += 1;
        }
      }
      if (allyCount >= 1 || (rel?.score ?? 0) <= -30) {
        topRivalBlocLeader = {
          nationId: n.id,
          name: cleanNationName(n.name),
          worldRank: rankMap.get(n.id) ?? 2,
          allyCount,
        };
        break;
      }
    }
  }

  return {
    ae,
    riskTier,
    hostileRivals: hostileRivals.slice(0, 6),
    combinedRivalTroops,
    topRivalBlocLeader,
  };
}

export function buildPeaceConquestSummary(params: {
  request: PeaceConferenceRequest;
  war: ActiveWar;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  beforeNations: Record<string, Nation>;
  afterNations: Record<string, Nation>;
  beforeTerritories: Record<string, Territory>;
  afterTerritories: Record<string, Territory>;
  afterRelations: Record<string, DiplomaticRelation>;
}): PeaceConquestSummary | null {
  const {
    request,
    war,
    playerNationId,
    tick,
    gameMode,
    beforeNations,
    afterNations,
    beforeTerritories,
    afterTerritories,
    afterRelations,
  } = params;

  const isAttackerSide =
    war.attackerId === playerNationId || war.attackers.includes(playerNationId);
  const enemyId = isAttackerSide ? war.defenderId : war.attackerId;
  const playerBefore = beforeNations[playerNationId];
  const playerAfter = afterNations[playerNationId] || playerBefore;
  const enemyBefore = beforeNations[enemyId];
  const enemyAfter = afterNations[enemyId] || enemyBefore;

  if (!playerAfter || !enemyBefore) return null;

  const gainedNames: string[] = [];
  let provincesGained = 0;
  let provincesLost = 0;
  let totalProvincesAfter = 0;
  let hasUnassimilatedGains = false;

  for (const tAfter of Object.values(afterTerritories)) {
    const tBefore = beforeTerritories[tAfter.id];
    if (tAfter.ownerId === playerNationId) {
      totalProvincesAfter += 1;
    }
    if (tBefore && tBefore.ownerId !== playerNationId && tAfter.ownerId === playerNationId) {
      provincesGained += 1;
      if (gainedNames.length < 6) {
        gainedNames.push(cleanProvinceName(tAfter.name));
      }
      if (tAfter.coreOwnerId !== playerNationId) {
        hasUnassimilatedGains = true;
      }
    } else if (tBefore && tBefore.ownerId === playerNationId && tAfter.ownerId !== playerNationId) {
      provincesLost += 1;
    }
  }

  const rankingsBefore = computeWorldPowerRankings(
    beforeNations,
    beforeTerritories,
    [],
    gameMode,
    'SCORE'
  );
  const rankingsAfter = computeWorldPowerRankings(
    afterNations,
    afterTerritories,
    [],
    gameMode,
    'SCORE'
  );
  const rankBeforeIdx = rankingsBefore.findIndex((r) => r.nation.id === playerNationId);
  const rankAfterIdx = rankingsAfter.findIndex((r) => r.nation.id === playerNationId);
  const rankBefore = rankBeforeIdx >= 0 ? rankBeforeIdx + 1 : rankingsBefore.length;
  const rankAfter = rankAfterIdx >= 0 ? rankAfterIdx + 1 : rankingsAfter.length;
  const rankDelta = rankBefore - rankAfter;

  const aeBefore = Math.round(playerBefore?.aggressiveExpansion ?? 0);
  const aeAfter = Math.round(playerAfter.aggressiveExpansion ?? 0);
  const coalitionEval = evaluateRivalCoalitionAssessment({
    playerNationId,
    nations: afterNations,
    territories: afterTerritories,
    relations: afterRelations,
    gameMode,
  });

  const enemyEliminated = Boolean(enemyAfter?.isEliminated);
  let nextSuggestedGoal =
    'Ateşkes süresince hazineni büyüt, ekonomiye toplu yatırım yap ve bir sonraki hamleni planla.';
  if (coalitionEval.riskTier === 'CRITICAL' || coalitionEval.riskTier === 'WARNING') {
    nextSuggestedGoal =
      'Saldırganlık yükseldi — komşu büyük devletler koalisyon kurmadan önce diplomatik ilişkileri yumuşat.';
  } else if (hasUnassimilatedGains) {
    nextSuggestedGoal =
      'Yeni fethedilen eyaletlerde asimilasyonu başlatarak isyan riskini düşür ve tam vergi geliri al.';
  } else if (request.mode === 'SURRENDER' || provincesLost > 0) {
    nextSuggestedGoal =
      'Ordunu yeniden toparla, savunma paktı kur ve ateşkes bitiminde kayıplarını telafi etmeye hazırlan.';
  }

  return {
    id: `peace-summary-${war.id}-${tick}`,
    tick,
    mode: request.mode,
    playerNationId,
    playerNationName: cleanNationName(playerAfter.name),
    playerFlagCode: playerAfter.flagCode,
    playerColor: playerAfter.color,
    enemyNationId: enemyBefore.id,
    enemyNationName: cleanNationName(enemyBefore.name),
    enemyFlagCode: enemyBefore.flagCode,
    enemyColor: enemyBefore.color,
    provincesGained,
    provincesLost,
    gainedProvinceNames: gainedNames,
    totalProvincesAfter,
    rankBefore,
    rankAfter,
    rankDelta,
    enemyEliminated,
    vassalized: Boolean(request.demandVassal && !enemyEliminated),
    tributeDemanded: Boolean(request.demandTribute),
    reparationsDemanded: Boolean(request.demandReparations),
    armyCapDemanded: Boolean(request.demandArmyCap && !enemyEliminated),
    aeBefore,
    aeAfter,
    coalitionRiskTier: coalitionEval.riskTier,
    coalitionCandidateCount: coalitionEval.hostileRivals.length,
    hasUnassimilatedGains,
    nextSuggestedGoal,
  };
}

export function computeSmartCoreLoopAlerts(params: {
  playerNation: Nation | undefined;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  dismissedIds: Record<string, number>;
  precomputedRankings?: NationPowerRankingEntry[];
}): SmartCoreLoopAlert[] {
  const {
    playerNation,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    gameMode,
    tick,
    dismissedIds,
    precomputedRankings,
  } = params;
  if (!playerNation || playerNation.isEliminated) return [];

  const alerts: SmartCoreLoopAlert[] = [];
  const isDismissed = (id: string) => {
    const dismissedAt = dismissedIds[id];
    return typeof dismissedAt === 'number' && tick - dismissedAt < 90;
  };

  let playerInWar = false;
  // 1. Peace Ready alert (strictly synced to occupation-based warBalanceScore, matching war HUD badge & peace table)
  for (const w of wars) {
    const isAttacker = w.attackerId === playerNationId || w.attackers.includes(playerNationId);
    const isDefender = w.defenderId === playerNationId || w.defenders.includes(playerNationId);
    if (!isAttacker && !isDefender) continue;
    playerInWar = true;
    const budget = calculateWarPeaceBudget(w, playerNationId, territories, undefined, {
      nations,
      gameMode,
    });
    const balanceScore = budget.warBalanceScore;
    if ((budget.canDemandTerritory || balanceScore >= 25) && alerts.length === 0) {
      const id = `peace-ready-${w.id}`;
      if (!isDismissed(id)) {
        const enemyId = budget.enemyNationId;
        const enemyName = cleanNationName(nations[enemyId]?.name || 'Düşman');
        alerts.push({
          id,
          kind: 'PEACE_READY',
          severity: 'gold',
          title: `Barışa Hazır (+%${Math.round(balanceScore)})`,
          detail: budget.canDemandTerritory
            ? `${enemyName} ile barış masasında toprak talep edebilirsin`
            : `${enemyName} ile beyaz barış imzalayabilirsin (toprak için %90+ gerekir)`,
          actionLabel: 'Barış Masası',
          warId: w.id,
        });
      }
    }
  }

  // 2. Approaching / Imminent Coalition Threat (lazy: skip heavy assessment unless AE high or top-5 at peace)
  const ae = Math.round(playerNation.aggressiveExpansion ?? 0);
  const precomputedPlayerIdx = precomputedRankings
    ? precomputedRankings.findIndex((r) => r.nation.id === playerNationId)
    : -1;
  const knownOutsideTop5 =
    precomputedRankings && precomputedRankings.length > 0 && (precomputedPlayerIdx < 0 || precomputedPlayerIdx >= 5);
  const needsCoalitionEval = ae >= 52 || (!playerInWar && !knownOutsideTop5);
  const coalition = needsCoalitionEval
    ? evaluateRivalCoalitionAssessment({
        playerNationId,
        nations,
        territories,
        relations,
        gameMode,
        precomputedRankings,
      })
    : null;
  if (
    coalition &&
    (coalition.riskTier === 'CRITICAL' || coalition.riskTier === 'WARNING') &&
    coalition.hostileRivals.length >= 1
  ) {
    const id = `coalition-${coalition.riskTier}`;
    if (!isDismissed(id)) {
      alerts.push({
        id,
        kind: 'COALITION_THREAT',
        severity: coalition.riskTier === 'CRITICAL' ? 'rose' : 'amber',
        title:
          coalition.riskTier === 'CRITICAL'
            ? `Koalisyon Tehlikesi (%${coalition.ae})`
            : `Saldırganlık Yüksek (%${coalition.ae})`,
        detail: `${coalition.hostileRivals.length} rakip devlet sana karşı bloklaşabilir`,
        actionLabel: 'Diplomasi',
        nationId: coalition.hostileRivals[0]?.nationId,
      });
    }
  }

  // 3. Idle Research alert (core loop readability)
  if (!playerNation.activeResearch && !isDismissed('idle-research')) {
    alerts.push({
      id: 'idle-research',
      kind: 'IDLE_RESEARCH',
      severity: 'gold',
      title: 'Araştırma Boşta',
      detail: 'Teknoloji seçerek üretim, ordu ve şantiye bonusu kazan',
      actionLabel: 'Teknoloji Seç',
    });
  }

  // 4. Idle Construction alert (only when treasury is healthy and nothing is building)
  if (alerts.length < 2 && playerNation.treasury >= 420 && !isDismissed('idle-construction')) {
    let activeBuilds = 0;
    for (const tid in territories) {
      const t = territories[tid];
      if (t && t.ownerId === playerNationId && t.constructionQueue && t.constructionQueue.length > 0) {
        activeBuilds += t.constructionQueue.length;
        break;
      }
    }
    if (activeBuilds === 0) {
      alerts.push({
        id: 'idle-construction',
        kind: 'IDLE_CONSTRUCTION',
        severity: 'amber',
        title: 'Şantiye Boşta',
        detail: 'Hazinen hazır · Bina inşa et veya toplu yatırım yap',
        actionLabel: 'İnşaatı Aç',
      });
    }
  }

  // 5. Top-5 Rival Power Bloc notice (late-game tension when at peace)
  if (
    alerts.length < 2 &&
    coalition?.topRivalBlocLeader &&
    !playerInWar &&
    !isDismissed(`rival-bloc-${coalition.topRivalBlocLeader.nationId}`)
  ) {
    const r = coalition.topRivalBlocLeader;
    alerts.push({
      id: `rival-bloc-${r.nationId}`,
      kind: 'RIVAL_BLOC',
      severity: 'amber',
      title: `Rakip Güç: ${r.name} (#${r.worldRank})`,
      detail:
        r.allyCount > 0
          ? `${r.allyCount} müttefikle denge bloğu kuruyor`
          : 'Sana karşı güç dengesi oluşturuyor',
      actionLabel: 'İncele',
      nationId: r.nationId,
    });
  }

  // Strictly cap to 2 compact actionable chips so HUD stays clean & uncluttered
  return alerts.slice(0, 2);
}
