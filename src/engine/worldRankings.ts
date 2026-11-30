import { ArmyMovement, GameModeId, Nation, Territory } from '../types/game';
import { computeNationTechMetrics } from '../data/world2026Data';
import { computeNationEconomySummary } from './simulationEngine';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import {
  computeCivilizationLegacyModifiers,
  computeNationLegacyBreakdown,
} from './civilizationLegacyEngine';

export interface NationPowerRankingEntry {
  nation: Nation;
  ownedCount: number;
  army: number;
  gdp: number;
  totalEconomy: number;
  techLevel: number;
  maxTechLevel: number;
  capitalLevel: number;
  prestige: number;
  score: number;
}

export type PowerRankingSortKey =
  | 'SCORE'
  | 'GDP'
  | 'ARMY'
  | 'TECH'
  | 'PRESTIGE'
  | 'CAPITAL';

/**
 * Single source of truth for Global Power Rankings used by both the
 * top-left flag star badge and the World Power Rankings screen.
 */
export function computeWorldPowerRankings(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  movements: ArmyMovement[],
  gameMode: GameModeId,
  sortBy: PowerRankingSortKey = 'SCORE'
): NationPowerRankingEntry[] {
  const statsByNation = new Map<
    string,
    { ownedCount: number; effectiveProvs: number; army: number; gdp: number }
  >();
  const ownedTerrsByNation = new Map<string, Record<string, Territory>>();

  for (const t of Object.values(territories)) {
    if (!t) continue;
    const prev = statsByNation.get(t.ownerId) || {
      ownedCount: 0,
      effectiveProvs: 0,
      army: 0,
      gdp: 0,
    };
    prev.ownedCount += 1;
    prev.effectiveProvs += t.isDenseSubDistrict ? 0.15 : 1;
    prev.army += t.garrison || 0;
    prev.gdp +=
      t.baseGdp *
      (1 +
        (t.buildings.factory || 0) * 0.16 +
        (t.buildings.capitalPalace || 0) * 0.15 +
        (t.buildings.nationalMuseum || 0) * 0.1);
    statsByNation.set(t.ownerId, prev);

    let bucket = ownedTerrsByNation.get(t.ownerId);
    if (!bucket) {
      bucket = {};
      ownedTerrsByNation.set(t.ownerId, bucket);
    }
    bucket[t.id] = t;
  }

  for (const mv of movements) {
    if (!mv) continue;
    const prev = statsByNation.get(mv.ownerId) || {
      ownedCount: 0,
      effectiveProvs: 0,
      army: 0,
      gdp: 0,
    };
    prev.army += mv.troops || 0;
    statsByNation.set(mv.ownerId, prev);
  }

  const emptyTerritories: Record<string, Territory> = {};

  return Object.values(nations)
    .filter((n) => !n.isEliminated)
    .map((n) => {
      const st = statsByNation.get(n.id) || {
        ownedCount: 0,
        effectiveProvs: 0,
        army: 0,
        gdp: 0,
      };
      const nationTerrs = ownedTerrsByNation.get(n.id) || emptyTerritories;
      const metrics = computeNationTechMetrics(n, nationTerrs, gameMode);
      const econSum = computeNationEconomySummary(n, nationTerrs);
      const advMods = computeTechAdvantageModifiers(n);
      const legMods = computeCivilizationLegacyModifiers(n);
      const legBreak = computeNationLegacyBreakdown(n, nationTerrs);
      // Pure industrial & trade output (no idle treasury inflation!)
      const economyScore = Math.round(econSum.totalEconomy * 2.15);
      const armyScore = Math.round(st.army / 155 + (n.manpower || 0) / 1600);
      const techScore = Math.round(
        metrics.techLevel * 145 +
          advMods.totalSpentTiers * 48 +
          Math.max(0, n.startingResearchCapBonus ?? 0) * 4.5
      );
      const legacyScore = Math.round(
        legMods.totalUnlockedLegacyTiers * 65 +
          legBreak.monthlyLegacyGain * 45 +
          (n.economyInvestmentTier || 0) * 35 +
          (n.researchInvestmentTier || 0) * 35
      );
      const prestigeScore = Math.round(metrics.prestige * 1.1);
      // Dampen sprawling empty colonial province counts above 24 provinces
      const dampedTerritoryScore =
        Math.min(24, st.effectiveProvs) * 34 +
        Math.sqrt(Math.max(0, st.effectiveProvs - 24)) * 90;
      const capitalTerritoryScore = Math.round(
        metrics.capitalLevel * 105 + dampedTerritoryScore
      );
      const score =
        economyScore +
        armyScore +
        techScore +
        legacyScore +
        prestigeScore +
        capitalTerritoryScore;
      return {
        nation: n,
        ownedCount: st.ownedCount,
        army: st.army,
        gdp: st.gdp,
        totalEconomy: econSum.totalEconomy,
        techLevel: metrics.techLevel,
        maxTechLevel: metrics.maxTechLevel,
        capitalLevel: metrics.capitalLevel,
        prestige: metrics.prestige,
        score,
      };
    })
    .sort((a, b) => {
      if (sortBy === 'GDP')
        return b.totalEconomy - a.totalEconomy || b.score - a.score;
      if (sortBy === 'ARMY') return b.army - a.army;
      if (sortBy === 'TECH')
        return b.techLevel - a.techLevel || b.score - a.score;
      if (sortBy === 'PRESTIGE')
        return b.prestige - a.prestige || b.score - a.score;
      if (sortBy === 'CAPITAL')
        return (
          b.capitalLevel * 10 +
            b.ownedCount -
            (a.capitalLevel * 10 + a.ownedCount) || b.score - a.score
        );
      return b.score - a.score;
    });
}
