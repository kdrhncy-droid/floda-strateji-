import type { ActiveWar, Nation, RefugeePolicy, Territory } from '../types/game';
import { isAtWar } from './core/diplomacyHelpers';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';

export interface RefugeeWaveEvent {
  fromTerritoryId: string;
  toTerritoryId: string;
  receiverNationId: string;
  displacedCount: number;
  admittedCount: number;
  manpowerGained: number;
  policy: RefugeePolicy;
}

export interface WeeklyRefugeeFlowResult {
  changedTerritories: Record<string, Territory>;
  changedNations: Record<string, Nation>;
  waves: RefugeeWaveEvent[];
  newsItems: Array<{ title: string; description: string; type: 'WAR' | 'ECONOMY' | 'REFORM' }>;
  playerToasts: string[];
}

export const REFUGEE_POLICY_META: Record<
  RefugeePolicy,
  {
    label: string;
    shortSummary: string;
    admitRatio: number;
    manpowerPerPop: number;
    stabilityDeltaPerWave: number;
  }
> = {
  OPEN_DOORS: {
    label: 'Açık Kapı Politikası',
    shortSummary: 'Mültecilerin tamamı kabul edilir; nüfus ve insan gücü artar, hafif istikrar yükü oluşur.',
    admitRatio: 1.0,
    manpowerPerPop: 3.2,
    stabilityDeltaPerWave: -0.15,
  },
  BORDER_CONTROL: {
    label: 'Sınır Kontrolü',
    shortSummary: 'Kabul %35 ile sınırlanır; iç istikrar ve hazine dengesi korunur, insan gücü artışı kısıtlıdır.',
    admitRatio: 0.35,
    manpowerPerPop: 1.0,
    stabilityDeltaPerWave: 0,
  },
};

export function getNationRefugeePolicy(nation: Pick<Nation, 'refugeePolicy'> | undefined | null): RefugeePolicy {
  return nation?.refugeePolicy === 'BORDER_CONTROL' ? 'BORDER_CONTROL' : 'OPEN_DOORS';
}

/**
 * Weekly Wartime Refugee Flow Simulation:
 * Scans provinces under active siege or wartime occupation and displaces a bounded
 * civilian wave to the safest neighboring peaceful province.
 */
export function evaluateWeeklyRefugeeFlows(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  tick: number;
  playerNationId: string;
}): WeeklyRefugeeFlowResult {
  const { territories, nations, wars, playerNationId } = params;
  const changedTerritories: Record<string, Territory> = {};
  const changedNations: Record<string, Nation> = {};
  const waves: RefugeeWaveEvent[] = [];
  const newsItems: Array<{ title: string; description: string; type: 'WAR' | 'ECONOMY' | 'REFORM' }> = [];
  const playerToasts: string[] = [];

  if (!wars || wars.length === 0) {
    return { changedTerritories, changedNations, waves, newsItems, playerToasts };
  }

  // Cap weekly waves so large world wars stay readable & O(war_provinces) fast
  const MAX_WAVES_PER_WEEK = 10;

  for (const terr of Object.values(territories)) {
    if (waves.length >= MAX_WAVES_PER_WEEK) break;
    if (!terr || !terr.ownerId) continue;
    const isWarTorn = Boolean(terr.siege || terr.isOccupied);
    if (!isWarTorn) continue;
    if ((terr.population || 0) <= 220) continue;

    // Find safest peaceful adjacent province (prefer neutral/allied/safe neighbor)
    let bestTarget: Territory | null = null;
    let bestTargetScore = -Infinity;

    for (const nbId of terr.neighbors || []) {
      const nb = changedTerritories[nbId] || territories[nbId];
      if (!nb || !nb.ownerId || nb.siege || nb.isOccupied) continue;
      const nbNation = nations[nb.ownerId];
      if (!nbNation || nbNation.isEliminated) continue;
      // Civilians flee away from active war opponents
      if (nb.ownerId !== terr.ownerId && isAtWar(wars, terr.ownerId, nb.ownerId)) continue;

      const receiverAtWar = wars.some(
        (w) => w.attackers.includes(nb.ownerId) || w.defenders.includes(nb.ownerId)
      );
      const score =
        (receiverAtWar ? 0 : 120) +
        (nb.ownerId === playerNationId ? 25 : 0) +
        (nbNation.stability || 50) * 0.6;

      if (score > bestTargetScore) {
        bestTargetScore = score;
        bestTarget = nb;
      }
    }

    if (!bestTarget) continue;

    const currentSrc = changedTerritories[terr.id] || terr;
    const currentDst = changedTerritories[bestTarget.id] || bestTarget;
    const receiverNation = changedNations[currentDst.ownerId] || nations[currentDst.ownerId];
    if (!receiverNation) continue;

    const rawDisplaced = Math.round((currentSrc.population || 0) * 0.015);
    const displacedCount = Math.max(10, Math.min(140, rawDisplaced));
    if (currentSrc.population - displacedCount < 150) continue;

    const policy = getNationRefugeePolicy(receiverNation);
    const policyMeta = REFUGEE_POLICY_META[policy];
    const admittedCount = Math.max(4, Math.round(displacedCount * policyMeta.admitRatio));
    const manpowerGained = Math.round(admittedCount * policyMeta.manpowerPerPop);

    changedTerritories[currentSrc.id] = {
      ...currentSrc,
      population: Math.max(150, Math.round(currentSrc.population - displacedCount)),
    };
    changedTerritories[currentDst.id] = {
      ...currentDst,
      population: Math.round((currentDst.population || 0) + admittedCount),
    };

    const nextStability = Math.max(
      15,
      Math.min(100, Number(((receiverNation.stability ?? 70) + policyMeta.stabilityDeltaPerWave).toFixed(2)))
    );

    changedNations[receiverNation.id] = {
      ...receiverNation,
      manpower: Math.round((receiverNation.manpower || 0) + manpowerGained),
      stability: nextStability,
      recentRefugeesReceived: (receiverNation.recentRefugeesReceived || 0) + admittedCount,
    };

    waves.push({
      fromTerritoryId: currentSrc.id,
      toTerritoryId: currentDst.id,
      receiverNationId: receiverNation.id,
      displacedCount,
      admittedCount,
      manpowerGained,
      policy,
    });
  }

  // Emit concise narrative update if player received refugees or major wave occurred
  const playerWaves = waves.filter((w) => w.receiverNationId === playerNationId);
  if (playerWaves.length > 0) {
    const totalAdmitted = playerWaves.reduce((s, w) => s + w.admittedCount, 0);
    const totalMp = playerWaves.reduce((s, w) => s + w.manpowerGained, 0);
    const first = playerWaves[0];
    const fromName = cleanProvinceName(territories[first.fromTerritoryId]?.name || first.fromTerritoryId);
    const toName = cleanProvinceName(territories[first.toTerritoryId]?.name || first.toTerritoryId);
    const policyName = REFUGEE_POLICY_META[first.policy].label;
    playerToasts.push(
      `Savaş Mülteci Akışı (${policyName}): ${fromName} → ${toName} (+${totalAdmitted} nüfus, +${totalMp} insan gücü)`
    );
    newsItems.push({
      title: `Mülteci Akışı: ${fromName} → ${toName}`,
      description: `Çatışma bölgelerinden kaçan siviller ${toName} vilayetine sığındı. ${policyName} kapsamında +${totalAdmitted} nüfus ve +${totalMp} insan gücü eklendi.`,
      type: 'REFORM',
    });
  } else if (waves.length >= 3) {
    const sample = waves[0];
    const recvName = cleanNationName(nations[sample.receiverNationId]?.name || sample.receiverNationId);
    const fromName = cleanProvinceName(territories[sample.fromTerritoryId]?.name || sample.fromTerritoryId);
    newsItems.push({
      title: `Savaş Göçü: ${fromName} Çevresinde Mülteci Dalgası`,
      description: `Süren kuşatmalar nedeniyle sınır bölgelerinden ${recvName} ve komşu güvenli vilayetlere sivil göç yaşanıyor.`,
      type: 'WAR',
    });
  }

  return {
    changedTerritories,
    changedNations,
    waves,
    newsItems,
    playerToasts,
  };
}
