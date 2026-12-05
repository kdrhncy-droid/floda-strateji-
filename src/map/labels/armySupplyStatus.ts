export interface ArmySupplyBarStatus {
  /** 0..1 gauge fill fraction (1 = fully supplied, drains day by day when cut off) */
  fraction: number;
  /** Fill color matching supply health: yellow -> amber -> critical red */
  color: string;
  /** True once supply enters starvation/critical levels */
  isCritical: boolean;
}

export const SUPPLY_STARVATION_DRAIN_DAYS = 5;

/**
 * Computes a gradual supply bar level for on-map army counters so the player can
 * see supply slowly draining over grace days and starvation days after a cutoff.
 */
export function computeArmySupplyBarStatus(
  unsuppliedDays: number,
  graceDays: number
): ArmySupplyBarStatus {
  const safeDays = Math.max(0, Number.isFinite(unsuppliedDays) ? unsuppliedDays : 0);
  if (safeDays <= 0) {
    return { fraction: 1, color: '#d5ba42', isCritical: false };
  }

  const safeGrace = Math.max(1, Number.isFinite(graceDays) ? graceDays : 5);
  if (safeDays <= safeGrace) {
    const progress = safeDays / safeGrace;
    const fraction = Number(Math.max(0.35, 1 - progress * 0.65).toFixed(4));
    const color = fraction > 0.65 ? '#e0b842' : '#F59E0B';
    return { fraction, color, isCritical: false };
  }

  const overGrace = safeDays - safeGrace;
  const starveProgress = Math.min(1, overGrace / SUPPLY_STARVATION_DRAIN_DAYS);
  const fraction = Number(Math.max(0, 0.35 * (1 - starveProgress)).toFixed(4));
  return { fraction, color: '#EF4444', isCritical: true };
}
