import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import type { VassalAutonomyLevel, VassalTributeRate } from '../types/economy';
import { getOrCreateRelation, isAtWar, relationKey } from './core/diplomacyHelpers';
import { formatGameDate } from './core/combatAndNavalCalc';

export const VASSAL_TRIBUTE_OPTIONS: VassalTributeRate[] = [0, 10, 20, 35];
export const VASSAL_ANNEX_MAX_LIBERTY_DESIRE = 45;
export const VASSAL_REBELLION_MIN_LIBERTY_DESIRE = 80;
export const VASSAL_PACIFY_GOLD_COST = 180;
export const VASSAL_PACIFY_DP_COST = 8;
export const VASSAL_PACIFY_COOLDOWN_TICKS = 90;

export interface VassalAutonomyMeta {
  id: VassalAutonomyLevel;
  label: string;
  shortLabel: string;
  description: string;
  tributeMult: number;
  libertyDelta: number;
  manpowerSharePct: number;
}

export const VASSAL_AUTONOMY_CONFIG: Record<VassalAutonomyLevel, VassalAutonomyMeta> = {
  AUTONOMOUS: {
    id: 'AUTONOMOUS',
    label: 'Özerk Beylik',
    shortLabel: 'Özerk',
    description: 'Bağımsızlık isteğini (-15) düşürür, sadık müttefik kalır; haraç verimi %75.',
    tributeMult: 0.75,
    libertyDelta: -15,
    manpowerSharePct: 0,
  },
  STANDARD: {
    id: 'STANDARD',
    label: 'Standart Vasal',
    shortLabel: 'Standart',
    description: 'Dengeli haraç geliri (%100) ve hafif insan gücü katkısı (+%4) sağlar.',
    tributeMult: 1.0,
    libertyDelta: 0,
    manpowerSharePct: 0.04,
  },
  STRICT: {
    id: 'STRICT',
    label: 'Sıkı Bağımlı',
    shortLabel: 'Sıkı',
    description: 'Haraç (+%25) ve insan gücü (+%10) akışını büyütür, bağımsızlık isteğini (+20) yükseltir.',
    tributeMult: 1.25,
    libertyDelta: 20,
    manpowerSharePct: 0.1,
  },
};

export interface VassalLibertyFactor {
  label: string;
  delta: number;
}

export interface VassalLibertyProfile {
  vassalId: string;
  overlordId: string;
  libertyDesire: number;
  status: 'LOYAL' | 'RESTLESS' | 'REBELLIOUS';
  statusLabel: string;
  tributeRate: VassalTributeRate;
  autonomy: VassalAutonomyLevel;
  canAnnexByLiberty: boolean;
  canRebel: boolean;
  estimatedDailyTributeGold: number;
  estimatedDailyManpower: number;
  pacifyCooldownDays: number;
  factors: VassalLibertyFactor[];
}

export interface OverlordVassalLedger {
  totalDailyTributeGold: number;
  totalDailyManpower: number;
  vassals: VassalLibertyProfile[];
}

export function normalizeVassalTributeRate(raw: unknown): VassalTributeRate {
  if (raw === 0 || raw === 10 || raw === 20 || raw === 35) return raw;
  return 10;
}

export function normalizeVassalAutonomy(raw: unknown): VassalAutonomyLevel {
  if (raw === 'AUTONOMOUS' || raw === 'STANDARD' || raw === 'STRICT') return raw;
  return 'STANDARD';
}

function sumNationTroops(nationId: string, territories: Record<string, Territory>): number {
  let total = 0;
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === nationId && !t.isOccupied) total += t.garrison || 0;
  }
  return total;
}

function estimateVassalEconomicBase(nationId: string, territories: Record<string, Territory>) {
  let gdpSum = 0;
  let popSum = 0;
  let provCount = 0;
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === nationId && !t.isOccupied && !t.rebelHeld) {
      provCount += 1;
      gdpSum +=
        (t.baseGdp || 20) *
        (1 + (t.buildings?.factory || 0) * 0.18 + (t.buildings?.tradeHub || 0) * 0.12);
      popSum += t.population || 0;
    }
  }
  return { gdpSum, popSum, provCount };
}

export function computeVassalLibertyProfile(params: {
  vassal: Nation;
  overlord: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  currentTick?: number;
}): VassalLibertyProfile {
  const { vassal, overlord, territories, relations, currentTick = 0 } = params;
  const tributeRate = normalizeVassalTributeRate(vassal.vassalTributeRate);
  const autonomy = normalizeVassalAutonomy(vassal.vassalAutonomy);
  const autoMeta = VASSAL_AUTONOMY_CONFIG[autonomy];

  const factors: VassalLibertyFactor[] = [];
  let score = 20;

  const vassalTroops = sumNationTroops(vassal.id, territories);
  const overlordTroops = Math.max(2500, sumNationTroops(overlord.id, territories));
  const powerDelta = Math.round(
    Math.min(45, Math.max(-8, (vassalTroops / overlordTroops - 0.12) * 52))
  );
  if (powerDelta !== 0) {
    score += powerDelta;
    factors.push({ label: 'Göreli Askerî Güç', delta: powerDelta });
  }

  const tributeDelta =
    tributeRate === 0 ? -10 : tributeRate === 10 ? 0 : tributeRate === 20 ? 10 : 24;
  if (tributeDelta !== 0) {
    score += tributeDelta;
    factors.push({ label: `Haraç Yükü (%${tributeRate})`, delta: tributeDelta });
  }

  if (autoMeta.libertyDelta !== 0) {
    score += autoMeta.libertyDelta;
    factors.push({ label: `Statü (${autoMeta.shortLabel})`, delta: autoMeta.libertyDelta });
  }

  const rel = getOrCreateRelation(relations, overlord.id, vassal.id);
  const relDelta = Math.round(Math.max(-22, Math.min(28, -rel.score * 0.25)));
  if (relDelta !== 0) {
    score += relDelta;
    factors.push({ label: `İkili İlişkiler (${Math.round(rel.score)})`, delta: relDelta });
  }

  const overlordFatigue = Math.round(
    (overlord.warExhaustion || 0) * 0.18 +
      Math.max(0, (overlord.aggressiveExpansion || 0) - 40) * 0.25
  );
  if (overlordFatigue > 0) {
    score += overlordFatigue;
    factors.push({ label: 'Efendi Yıpranması & AE', delta: overlordFatigue });
  }

  const pacifyBonus = Math.max(0, Math.min(25, Math.round(vassal.vassalPacifyBonus || 0)));
  if (pacifyBonus > 0) {
    score -= pacifyBonus;
    factors.push({ label: 'Yatıştırma & İmtiyaz', delta: -pacifyBonus });
  }

  const libertyDesire = Math.max(0, Math.min(100, Math.round(score)));
  const status: VassalLibertyProfile['status'] =
    libertyDesire >= VASSAL_REBELLION_MIN_LIBERTY_DESIRE
      ? 'REBELLIOUS'
      : libertyDesire >= 50
      ? 'RESTLESS'
      : 'LOYAL';
  const statusLabel =
    status === 'REBELLIOUS' ? 'İsyankâr' : status === 'RESTLESS' ? 'Huzursuz' : 'Sadık';

  const econ = estimateVassalEconomicBase(vassal.id, territories);
  const complianceMult = status === 'REBELLIOUS' ? 0.5 : 1.0;
  const estimatedDailyTributeGold =
    tributeRate === 0
      ? 0
      : econ.provCount === 0
      ? Math.round(55 * (tributeRate / 10) * autoMeta.tributeMult * complianceMult)
      : Math.max(
          2,
          Math.round(
            econ.gdpSum * 0.045 * (tributeRate / 10) * autoMeta.tributeMult * complianceMult
          )
        );
  const estimatedDailyManpower =
    autoMeta.manpowerSharePct <= 0 || econ.provCount === 0
      ? 0
      : Math.round(
          Math.min(
            350,
            Math.max(10, econ.popSum * 0.000018 * (autoMeta.manpowerSharePct / 0.04)) *
              complianceMult
          )
        );

  const lastPacified = vassal.vassalLastPacifiedTick;
  const pacifyCooldownDays =
    typeof lastPacified === 'number' &&
    Number.isFinite(lastPacified) &&
    currentTick >= lastPacified &&
    currentTick - lastPacified < VASSAL_PACIFY_COOLDOWN_TICKS
      ? Math.ceil(VASSAL_PACIFY_COOLDOWN_TICKS - (currentTick - lastPacified))
      : 0;

  return {
    vassalId: vassal.id,
    overlordId: overlord.id,
    libertyDesire,
    status,
    statusLabel,
    tributeRate,
    autonomy,
    canAnnexByLiberty: libertyDesire < VASSAL_ANNEX_MAX_LIBERTY_DESIRE,
    canRebel: libertyDesire >= VASSAL_REBELLION_MIN_LIBERTY_DESIRE,
    estimatedDailyTributeGold,
    estimatedDailyManpower,
    pacifyCooldownDays,
    factors,
  };
}

export function computeOverlordVassalLedger(params: {
  overlordId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  currentTick?: number;
}): OverlordVassalLedger {
  const { overlordId, nations, territories, relations, wars, currentTick = 0 } = params;
  const overlord = nations[overlordId];
  if (!overlord || overlord.isEliminated) {
    return { totalDailyTributeGold: 0, totalDailyManpower: 0, vassals: [] };
  }

  const vassals: VassalLibertyProfile[] = [];
  let totalDailyTributeGold = 0;
  let totalDailyManpower = 0;

  for (const n of Object.values(nations)) {
    if (!n || n.isEliminated || n.vassalOf !== overlordId) continue;
    const prof = computeVassalLibertyProfile({
      vassal: n,
      overlord,
      territories,
      relations,
      wars,
      currentTick,
    });
    vassals.push(prof);
    totalDailyTributeGold += prof.estimatedDailyTributeGold;
    totalDailyManpower += prof.estimatedDailyManpower;
  }

  vassals.sort((a, b) => b.libertyDesire - a.libertyDesire);
  return { totalDailyTributeGold, totalDailyManpower, vassals };
}

export function setVassalPolicyDomain(params: {
  overlordId: string;
  vassalId: string;
  tributeRate?: VassalTributeRate;
  autonomy?: VassalAutonomyLevel;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  currentTick: number;
}): { nations?: Record<string, Nation>; toast: string; soundCue?: 'treaty' | 'error' } {
  const { overlordId, vassalId, tributeRate, autonomy, nations, territories, relations, wars, currentTick } = params;
  const overlord = nations[overlordId];
  const vassal = nations[vassalId];
  if (!overlord || !vassal || vassal.vassalOf !== overlordId) {
    return { toast: 'Bu devlet sizin vasalınız değil.', soundCue: 'error' };
  }

  const nextTribute =
    tributeRate !== undefined
      ? normalizeVassalTributeRate(tributeRate)
      : normalizeVassalTributeRate(vassal.vassalTributeRate);
  const nextAutonomy =
    autonomy !== undefined
      ? normalizeVassalAutonomy(autonomy)
      : normalizeVassalAutonomy(vassal.vassalAutonomy);
  const updatedVassal: Nation = {
    ...vassal,
    vassalTributeRate: nextTribute,
    vassalAutonomy: nextAutonomy,
  };
  const prof = computeVassalLibertyProfile({
    vassal: updatedVassal,
    overlord,
    territories,
    relations,
    wars,
    currentTick,
  });
  updatedVassal.libertyDesire = prof.libertyDesire;

  return {
    nations: { ...nations, [vassalId]: updatedVassal },
    soundCue: 'treaty',
    toast: `${vassal.name} vasal politikası güncellendi (Haraç %${nextTribute} · ${VASSAL_AUTONOMY_CONFIG[nextAutonomy].shortLabel} · Bağımsızlık İsteği %${prof.libertyDesire}).`,
  };
}

export function pacifyVassalDomain(params: {
  overlordId: string;
  vassalId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  currentTick: number;
}): {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  toast: string;
  soundCue?: 'treaty' | 'error';
} {
  const { overlordId, vassalId, nations, territories, relations, wars, currentTick } = params;
  const overlord = nations[overlordId];
  const vassal = nations[vassalId];
  if (!overlord || !vassal || vassal.vassalOf !== overlordId) {
    return { toast: 'Bu devlet sizin vasalınız değil.', soundCue: 'error' };
  }

  const prevProf = computeVassalLibertyProfile({
    vassal,
    overlord,
    territories,
    relations,
    wars,
    currentTick,
  });
  if (prevProf.pacifyCooldownDays > 0) {
    return {
      toast: `${vassal.name} yakın zamanda yatıştırıldı (${prevProf.pacifyCooldownDays} gün bekleme).`,
      soundCue: 'error',
    };
  }
  if ((overlord.treasury ?? 0) < VASSAL_PACIFY_GOLD_COST) {
    return { toast: `Vasal yatıştırmak için ${VASSAL_PACIFY_GOLD_COST} Altın gerekli.`, soundCue: 'error' };
  }
  if ((overlord.diplomacyPoints ?? 0) < VASSAL_PACIFY_DP_COST) {
    return { toast: `Vasal yatıştırmak için ${VASSAL_PACIFY_DP_COST} Diplomasi Puanı gerekli.`, soundCue: 'error' };
  }

  const key = relationKey(overlordId, vassalId);
  const currentRel = getOrCreateRelation(relations, overlordId, vassalId);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [key]: { ...currentRel, score: Math.min(100, currentRel.score + 18) },
  };
  const nextOverlord: Nation = {
    ...overlord,
    treasury: Number((overlord.treasury - VASSAL_PACIFY_GOLD_COST).toFixed(1)),
    diplomacyPoints: Math.max(0, Number(((overlord.diplomacyPoints ?? 0) - VASSAL_PACIFY_DP_COST).toFixed(2))),
  };
  const nextVassal: Nation = {
    ...vassal,
    vassalPacifyBonus: Math.min(25, (vassal.vassalPacifyBonus || 0) + 18),
    vassalLastPacifiedTick: currentTick,
  };
  const nextProf = computeVassalLibertyProfile({
    vassal: nextVassal,
    overlord: nextOverlord,
    territories,
    relations: nextRelations,
    wars,
    currentTick,
  });
  nextVassal.libertyDesire = nextProf.libertyDesire;

  return {
    nations: { ...nations, [overlordId]: nextOverlord, [vassalId]: nextVassal },
    relations: nextRelations,
    soundCue: 'treaty',
    toast: `${vassal.name} yatıştırıldı (+18 İlişki · Bağımsızlık İsteği %${nextProf.libertyDesire}).`,
  };
}

export function releaseVassalDomain(params: {
  overlordId: string;
  vassalId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  currentTick: number;
  gameMode: GameModeId;
}): {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  newsEvents?: WorldNewsEvent[];
  toast: string;
  soundCue?: 'treaty' | 'error';
} {
  const { overlordId, vassalId, nations, relations, newsEvents, currentTick, gameMode } = params;
  const overlord = nations[overlordId];
  const vassal = nations[vassalId];
  if (!overlord || !vassal || vassal.vassalOf !== overlordId) {
    return { toast: 'Bu devlet sizin vasalınız değil.', soundCue: 'error' };
  }

  const key = relationKey(overlordId, vassalId);
  const currentRel = getOrCreateRelation(relations, overlordId, vassalId);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [key]: {
      ...currentRel,
      score: Math.min(100, currentRel.score + 35),
      truceUntilTick: Math.max(currentRel.truceUntilTick || 0, currentTick + 730),
    },
  };
  const nextVassal: Nation = {
    ...vassal,
    vassalOf: null,
    libertyDesire: 0,
    vassalPacifyBonus: 0,
  };
  const dateStr = formatGameDate(currentTick, gameMode);
  const newsEntry: WorldNewsEvent = {
    id: `vassal_release_${overlordId}_${vassalId}_${currentTick}`,
    tick: currentTick,
    dateStr,
    title: `${vassal.name} Bağımsızlığına Kavuştu`,
    description: `${overlord.name}, ${vassal.name} üzerindeki vasallık statüsünü barışçıl biçimde sonlandırdı (+35 İlişki · 2 yıl ateşkes).`,
    type: 'PEACE',
  };

  return {
    nations: { ...nations, [vassalId]: nextVassal },
    relations: nextRelations,
    newsEvents: [newsEntry, ...newsEvents].slice(0, 80),
    soundCue: 'treaty',
    toast: `${vassal.name} özgür bırakıldı (+35 İlişki · 2 yıllık ateşkes).`,
  };
}

export function evaluateWeeklyVassalGovernanceAndRebellions(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  playerNationId: string;
  currentTick: number;
  gameMode: GameModeId;
}): {
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  changed: boolean;
} {
  let nextNations = params.nations;
  let nextRelations = params.relations;
  let nextWars = params.wars;
  let nextNews = params.newsEvents;
  let changed = false;

  for (const rawVassal of Object.values(params.nations)) {
    if (!rawVassal || rawVassal.isEliminated || !rawVassal.vassalOf) continue;
    const overlord = nextNations[rawVassal.vassalOf];
    if (!overlord || overlord.isEliminated) {
      nextNations = {
        ...nextNations,
        [rawVassal.id]: { ...rawVassal, vassalOf: null, libertyDesire: 0 },
      };
      changed = true;
      continue;
    }

    let curVassal = nextNations[rawVassal.id];
    const decayedPacify =
      (curVassal.vassalPacifyBonus || 0) > 0
        ? Math.max(0, Number(((curVassal.vassalPacifyBonus || 0) - 0.5).toFixed(2)))
        : 0;

    const prof = computeVassalLibertyProfile({
      vassal: { ...curVassal, vassalPacifyBonus: decayedPacify },
      overlord,
      territories: params.territories,
      relations: nextRelations,
      wars: nextWars,
      currentTick: params.currentTick,
    });

    if (
      decayedPacify !== (curVassal.vassalPacifyBonus || 0) ||
      curVassal.libertyDesire !== prof.libertyDesire
    ) {
      curVassal = { ...curVassal, vassalPacifyBonus: decayedPacify, libertyDesire: prof.libertyDesire };
      nextNations = { ...nextNations, [curVassal.id]: curVassal };
      changed = true;
    }

    if (overlord.id !== params.playerNationId && prof.libertyDesire >= 65) {
      if (prof.tributeRate > 10 || prof.autonomy === 'STRICT') {
        const res = setVassalPolicyDomain({
          overlordId: overlord.id,
          vassalId: curVassal.id,
          tributeRate: prof.tributeRate > 10 ? 10 : prof.tributeRate,
          autonomy: prof.autonomy === 'STRICT' ? 'STANDARD' : prof.autonomy,
          nations: nextNations,
          territories: params.territories,
          relations: nextRelations,
          wars: nextWars,
          currentTick: params.currentTick,
        });
        if (res.nations) {
          nextNations = res.nations;
          changed = true;
        }
      } else if (
        prof.pacifyCooldownDays === 0 &&
        (overlord.treasury ?? 0) >= 600 &&
        (overlord.diplomacyPoints ?? 0) >= VASSAL_PACIFY_DP_COST
      ) {
        const pac = pacifyVassalDomain({
          overlordId: overlord.id,
          vassalId: curVassal.id,
          nations: nextNations,
          territories: params.territories,
          relations: nextRelations,
          wars: nextWars,
          currentTick: params.currentTick,
        });
        if (pac.nations && pac.relations) {
          nextNations = pac.nations;
          nextRelations = pac.relations;
          changed = true;
        }
      }
      continue;
    }

    if (
      curVassal.id !== params.playerNationId &&
      prof.canRebel &&
      !isAtWar(nextWars, curVassal.id, overlord.id)
    ) {
      const vassalTroops = sumNationTroops(curVassal.id, params.territories);
      const overlordTroops = Math.max(2000, sumNationTroops(overlord.id, params.territories));
      const overlordWarCount = nextWars.filter(
        (w) => w.attackers.includes(overlord.id) || w.defenders.includes(overlord.id)
      ).length;
      const credibleChance =
        vassalTroops >= overlordTroops * 0.35 || (overlordWarCount >= 2 && vassalTroops >= 2500);
      const rel = getOrCreateRelation(nextRelations, overlord.id, curVassal.id);
      if (credibleChance && (rel.truceUntilTick || 0) <= params.currentTick) {
        const relKey = relationKey(overlord.id, curVassal.id);
        nextNations = {
          ...nextNations,
          [curVassal.id]: { ...curVassal, vassalOf: null, libertyDesire: 0, vassalPacifyBonus: 0 },
        };
        nextRelations = {
          ...nextRelations,
          [relKey]: {
            ...rel,
            score: Math.max(-100, rel.score - 45),
            isAllied: false,
            allianceType: null,
            hasNonAggression: false,
          },
        };
        const warId = `indep_war_${curVassal.id}_${overlord.id}_${params.currentTick}`;
        const newWar: ActiveWar = {
          id: warId,
          name: `${curVassal.name} Bağımsızlık Savaşı`,
          attackerId: curVassal.id,
          defenderId: overlord.id,
          attackers: [curVassal.id],
          defenders: [overlord.id],
          startedTick: params.currentTick,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
          isRebellionWar: true,
        };
        nextWars = [...nextWars, newWar];
        nextNews = [
          {
            id: `news_${warId}`,
            tick: params.currentTick,
            dateStr: formatGameDate(params.currentTick, params.gameMode),
            title: `${curVassal.name} Bağımsızlık Savaşı Başlattı!`,
            description: `Bağımsızlık isteği %${prof.libertyDesire} seviyesine ulaşan ${curVassal.name}, ${overlord.name} egemenliğini reddederek bağımsızlık savaşı ilan etti.`,
            type: 'WAR' as const,
          },
          ...nextNews,
        ].slice(0, 80);
        changed = true;
      }
    }
  }

  return { nations: nextNations, relations: nextRelations, wars: nextWars, newsEvents: nextNews, changed };
}
