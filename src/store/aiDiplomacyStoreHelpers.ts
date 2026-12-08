import { prependNews } from '../engine/actions/diplomacyActionHelpers';
import {
  getOrCreateRelation,
  relationKey,
} from '../engine/core/diplomacyHelpers';
import type {
  AiNationalDecreeRequestPayload,
  AiNationalDecreeResponsePayload,
  NationalDecreeHistoryRecord,
  SocialFactionApprovalState,
  WarPromiseCommitment,
} from '../types/aiDiplomacy';
import type { ActiveWar } from '../types/game';
import { cleanNationName } from '../utils/formatters';
import { playEmpireSoundCue } from './playDomainSoundCue';
import { useGameStore } from './useGameStore';

function clampApproval(val: number): number {
  return Math.max(5, Math.min(100, Math.round(val)));
}

export function enforceWarPromiseBreachHelper(
  matchingPromise: WarPromiseCommitment,
  annexedProvinceCount: number
): void {
  const gs = useGameStore.getState();
  const watcher = gs.nations[matchingPromise.watcherNationId];
  const player = gs.nations[gs.playerNationId];
  if (!watcher || watcher.isEliminated || !player) return;

  const cleanWatcher = cleanNationName(watcher.name);
  const cleanPlayer = cleanNationName(player.name);
  const rKey = relationKey(player.id, watcher.id);
  const curRel = getOrCreateRelation(gs.relations, player.id, watcher.id);

  const nextRelations = {
    ...gs.relations,
    [rKey]: {
      ...curRel,
      isAllied: false,
      allianceType: null,
      hasTradeAgreement: false,
      hasNonAggression: false,
      hasMilitaryAccess: false,
      hasEmbargo: true,
      score: -100,
    },
  };

  const nextWars: ActiveWar[] = [
    ...gs.wars,
    {
      id: `war_promise_breach_${watcher.id}_${player.id}_${gs.tick}`,
      name: `${cleanWatcher} Söz İhlali Müdahalesi`,
      attackerId: watcher.id,
      defenderId: player.id,
      attackers: [watcher.id],
      defenders: [player.id],
      startedTick: gs.tick,
      attackerWarScore: 0,
      casualtiesAttacker: 0,
      casualtiesDefender: 0,
    },
  ];

  const nextNews = prependNews(
    gs.newsEvents,
    gs.tick,
    gs.gameMode,
    `Söz İhlali Cezası: ${cleanWatcher}, ${cleanPlayer} Devletine Savaş Açtı!`,
    `${cleanPlayer}, ${matchingPromise.defenderNationName} savaşında verdiği "en fazla ${matchingPromise.maxProvincesAllowed} eyalet" sözünü çiğneyerek ${annexedProvinceCount} eyalet ilhak etti. ${cleanWatcher} derhal askeri müdahale başlattı!`,
    'WAR'
  );

  playEmpireSoundCue('warHorn');
  useGameStore.setState({
    relations: nextRelations,
    wars: nextWars,
    newsEvents: nextNews,
    toastMessage: `SÖZ İHLALİ! ${cleanWatcher} verdiğiniz ${matchingPromise.maxProvincesAllowed} eyalet sözünü aştığınız için size SAVAŞ AÇTI!`,
  });
}

export function buildNationalDecreeRequestHelper(
  trimmedDecreeText: string,
  customPlayerRulerName: string,
  socialApprovals: SocialFactionApprovalState
): AiNationalDecreeRequestPayload | null {
  const gs = useGameStore.getState();
  const player = gs.nations[gs.playerNationId];
  if (!player) return null;

  let totalArmy = 0;
  for (const t of Object.values(gs.territories)) {
    if (t && t.ownerId === player.id) totalArmy += t.garrison || 0;
  }
  const activeWarsCount = gs.wars.filter(
    (w) => w.attackers.includes(player.id) || w.defenders.includes(player.id)
  ).length;

  let embargoedByCount = 0;
  for (const rel of Object.values(gs.relations)) {
    if (
      rel?.hasEmbargo &&
      rel.embargoingNationIds?.some((id) => id !== player.id)
    ) {
      embargoedByCount += 1;
    }
  }

  return {
    scenarioEra: gs.gameMode,
    decreeText: trimmedDecreeText,
    playerNation: {
      id: player.id,
      name: cleanNationName(player.name),
      rulerName:
        customPlayerRulerName ||
        player.ruler?.name ||
        `${cleanNationName(player.name)} Lideri`,
      ideology: player.ideology,
      treasury: player.treasury || 0,
      manpower: player.manpower || 0,
      totalArmy,
      stability: player.stability ?? 72,
      inflationPct: player.inflation ?? 8.5,
      activeWarsCount,
      embargoedByCount,
    },
    socialApprovals,
  };
}

export function applyNationalDecreeOutcomeHelper(
  trimmedDecreeText: string,
  d: AiNationalDecreeResponsePayload,
  curSocial: SocialFactionApprovalState
): {
  nextSocial: SocialFactionApprovalState;
  record: NationalDecreeHistoryRecord;
} | null {
  const latestGs = useGameStore.getState();
  const latestPlayer = latestGs.nations[latestGs.playerNationId];
  if (!latestPlayer) return null;

  const nextTreasury = Math.max(
    0,
    Math.round((latestPlayer.treasury || 0) + d.treasuryDelta)
  );
  const nextManpower = Math.max(
    0,
    Math.round((latestPlayer.manpower || 0) + d.manpowerDelta)
  );
  const nextStability = Math.max(
    10,
    Math.min(100, Math.round((latestPlayer.stability ?? 72) + d.stabilityDelta))
  );
  const nextInflation = Math.max(
    0,
    Math.min(
      85,
      Number(((latestPlayer.inflation ?? 8.5) + d.inflationDelta).toFixed(1))
    )
  );

  const effectsSummary: string[] = [];
  if (d.treasuryDelta !== 0)
    effectsSummary.push(
      `Hazine: ${d.treasuryDelta > 0 ? '+' : ''}${d.treasuryDelta} Altın`
    );
  if (d.manpowerDelta !== 0)
    effectsSummary.push(
      `İhtiyat: ${d.manpowerDelta > 0 ? '+' : ''}${d.manpowerDelta.toLocaleString('tr-TR')}`
    );
  if (d.stabilityDelta !== 0)
    effectsSummary.push(
      `İstikrar: ${d.stabilityDelta > 0 ? '+' : ''}${d.stabilityDelta}`
    );
  if (d.inflationDelta !== 0)
    effectsSummary.push(
      `Enflasyon: ${d.inflationDelta > 0 ? '+' : ''}%${d.inflationDelta}`
    );

  const nextSocial: SocialFactionApprovalState = {
    publicWorkers: clampApproval(
      curSocial.publicWorkers + d.publicWorkersDelta
    ),
    militaryGenerals: clampApproval(
      curSocial.militaryGenerals + d.militaryGeneralsDelta
    ),
    merchantsIndustrialists: clampApproval(
      curSocial.merchantsIndustrialists + d.merchantsIndustrialistsDelta
    ),
    parliamentElites: clampApproval(
      curSocial.parliamentElites + d.parliamentElitesDelta
    ),
  };

  const record: NationalDecreeHistoryRecord = {
    id: `decree_${Date.now()}`,
    tick: latestGs.tick,
    decreeText: trimmedDecreeText,
    title: d.title,
    publicReactionSummary: d.publicReactionSummary,
    economicAndPoliticalAnalysis: d.economicAndPoliticalAnalysis,
    isBackfireOrNetDamage: d.isBackfireOrNetDamage,
    appliedEffectsSummary: effectsSummary,
  };

  const nextNews = prependNews(
    latestGs.newsEvents,
    latestGs.tick,
    latestGs.gameMode,
    `Ulusal Kararname: ${d.title}`,
    `${cleanNationName(latestPlayer.name)} yönetimi yeni bir kararname yayınladı: "${d.publicReactionSummary}"`,
    d.isBackfireOrNetDamage ? 'COALITION' : 'PEACE'
  );

  playEmpireSoundCue(d.isBackfireOrNetDamage ? 'defeat' : 'treaty');
  useGameStore.setState({
    nations: {
      ...latestGs.nations,
      [latestPlayer.id]: {
        ...latestPlayer,
        treasury: nextTreasury,
        manpower: nextManpower,
        stability: nextStability,
        inflation: nextInflation,
      },
    },
    newsEvents: nextNews,
    toastMessage: d.isBackfireOrNetDamage
      ? `KARARNAME GERİ TEPTİ! ${d.title}: ${effectsSummary.join(' · ')}`
      : `KARARNAME YÜRÜRLÜKTE: ${d.title} (${effectsSummary.join(' · ')})`,
  });

  return { nextSocial, record };
}

export function accumulateTokenUsageHelper(
  current: import('../types/aiDiplomacy').AdminLabTokenStats,
  usage?: import('../types/aiDiplomacy').AiTokenUsageSnapshot | null
): import('../types/aiDiplomacy').AdminLabTokenStats {
  if (!usage) return current;
  return {
    calls: current.calls + 1,
    promptTokens: current.promptTokens + (usage.promptTokens || 0),
    outputTokens: current.outputTokens + (usage.outputTokens || 0),
    totalTokens: current.totalTokens + (usage.totalTokens || 0),
    lastModel: usage.model || current.lastModel,
    lastCallTokens: usage.totalTokens || 0,
  };
}

export async function revokeAdminLabSessionOnServer(
  token: string | null
): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/admin-lab/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Client session is already cleared in memory
  }
}

export async function postAuthenticatedAiJson<TResponse>(
  url: string,
  authToken: string,
  payload: unknown
): Promise<{ status: number; ok: boolean; data: TResponse }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as TResponse;
  return { status: response.status, ok: response.ok, data };
}
