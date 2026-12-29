import type { SmartCoreLoopAlert } from '../engine/gameplayFeelAndAlerts';

const ALERT_PRIORITY: Record<SmartCoreLoopAlert['kind'], number> = {
  PEACE_READY: 1,
  COALITION_THREAT: 2,
  IDLE_RESEARCH: 3,
  IDLE_CONSTRUCTION: 4,
  RIVAL_BLOC: 5,
};

/**
 * Selects the single calmest, highest-impact next action so players are never
 * overwhelmed by competing banners. Returns null when no actionable alert exists.
 */
export function pickPrimaryCoreLoopAlert(
  alerts: ReadonlyArray<SmartCoreLoopAlert>
): SmartCoreLoopAlert | null {
  if (alerts.length === 0) return null;
  let best = alerts[0];
  let bestRank = ALERT_PRIORITY[best.kind] ?? 99;
  for (let i = 1; i < alerts.length; i++) {
    const candidate = alerts[i];
    const rank = ALERT_PRIORITY[candidate.kind] ?? 99;
    if (
      rank < bestRank ||
      (rank === bestRank && candidate.severity === 'rose' && best.severity !== 'rose')
    ) {
      best = candidate;
      bestRank = rank;
    }
  }
  return best;
}

export interface RightTraySummaryText {
  primaryLabel: string;
  secondaryCountLabel: string | null;
}

/**
 * Formats the collapsed right-tray pill text:
 * - When actionable alerts exist, surfaces the single best next move directly.
 * - When only diplomatic envoys are active, keeps the quiet "X Elçi" summary.
 */
export function buildRightTraySummary(
  primaryAlert: SmartCoreLoopAlert | null,
  totalAlertCount: number,
  activeEnvoyCount: number
): RightTraySummaryText {
  if (primaryAlert) {
    const extraAlerts = Math.max(0, totalAlertCount - 1);
    const extras: string[] = [];
    if (extraAlerts > 0) extras.push(`+${extraAlerts}`);
    if (activeEnvoyCount > 0) extras.push(`${activeEnvoyCount} Elçi`);
    return {
      primaryLabel: primaryAlert.actionLabel,
      secondaryCountLabel: extras.length > 0 ? extras.join(' · ') : null,
    };
  }
  if (activeEnvoyCount > 0) {
    return {
      primaryLabel: `${activeEnvoyCount} Elçi`,
      secondaryCountLabel: null,
    };
  }
  return {
    primaryLabel: '',
    secondaryCountLabel: null,
  };
}
