/**
 * Top-center unlock notification banner shown when unlocking a Civilization Advantage,
 * Civilization Legacy, or earning a new Technology Point.
 */
export interface UnlockBannerNotification {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  kind: 'TECH_ADVANTAGE' | 'LEGACY' | 'TECH_POINT';
  createdAtMs: number;
}

/**
 * Compact red-on-black warning shown when attempting to invest in a province
 * that has already reached its population-bound maximum economy cap.
 */
export interface EconomyCapWarningNotice {
  id: string;
  text: string;
  territoryId?: string;
  createdAtMs: number;
}
