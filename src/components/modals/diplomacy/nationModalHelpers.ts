import { Nation, Territory } from '../../../types/game';

export function computeMonthlyPopGrowthPct(
  nation: Nation,
  territories: Record<string, Territory>
): number {
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id
  );
  if (owned.length === 0) return 0;

  const unlocked = nation.unlockedTechs || [];
  const popTechMult =
    1 +
    (unlocked.includes('eco_1b') ? 0.25 : 0) +
    (unlocked.includes('sci_1b') ? 0.3 : 0);

  let totalPop = 0;
  let totalDailyGrowth = 0;

  for (const t of owned) {
    const pop = Math.max(0, t.population || 0);
    const buildings = t.buildings || {};
    const unrestFactor = Math.max(0.25, 1 - (t.unrest || 0) / 140);
    const dailyRate =
      (0.00035 * unrestFactor +
        (buildings.supplyDepot || 0) * 0.00008 +
        (buildings.granary || 0) * 0.00018) *
      popTechMult;
    totalPop += pop;
    totalDailyGrowth += pop * dailyRate;
  }

  if (totalPop <= 0) return 0;
  return Number((((totalDailyGrowth / totalPop) * 30) * 100).toFixed(2));
}
