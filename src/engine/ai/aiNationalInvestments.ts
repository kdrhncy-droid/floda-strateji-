import { CampaignDifficulty, Nation, Territory } from '../../types/game';
import {
  computeCivilizationLegacyModifiers,
  computeNationCrimeProfile,
  computeSteepInvestmentCost,
  getNationInvestmentMaxTier,
  getNationLegacyPoints,
  type NationalInvestmentKind,
} from '../civilizationLegacyEngine';

/**
 * Weekly AI permanent national investment pass:
 * Allows AI countries with surplus treasury and Civilization Legacy Points to upgrade
 * Capital, Justice Palace, Economy, Research, Military Academy, Logistics, and Construction Office so that
 * players inspecting foreign countries see living, competing state investments.
 */
export function applyAiNationalInvestments(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  playerNationId: string,
  pregroupedOwnedTerritories?: Record<string, Territory[]>,
  campaignDifficulty?: CampaignDifficulty,
  humanNationIds?: ReadonlySet<string>
): boolean {
  let anyChanged = false;
  let ownedByOwner = pregroupedOwnedTerritories;

  for (const nId in nations) {
    let nation = nations[nId];
    if (
      !nation ||
      nation.isEliminated ||
      nation.id === playerNationId ||
      humanNationIds?.has(nation.id)
    ) {
      continue;
    }
    if (nation.treasury < 1500 || getNationLegacyPoints(nation) < 20) continue;

    if (!ownedByOwner) {
      ownedByOwner = {};
      for (const tId in territories) {
        const t = territories[tId];
        if (!t || t.isOccupied) continue;
        let list = ownedByOwner[t.ownerId];
        if (!list) {
          list = [];
          ownedByOwner[t.ownerId] = list;
        }
        list.push(t);
      }
    }

    const ownedProvs = ownedByOwner[nation.id] || [];
    const maxUpgradesThisWeek =
      campaignDifficulty === 'LEGENDARY' ||
      campaignDifficulty === 'HARD' ||
      nation.treasury >= 6000
        ? 2
        : 1;
    const treasuryBufferMult =
      campaignDifficulty === 'LEGENDARY' ||
      campaignDifficulty === 'HARD' ||
      nation.treasury >= 5000
        ? 1.08
        : 1.15;

    for (let step = 0; step < maxUpgradesThisWeek; step++) {
      const availableLegacy = getNationLegacyPoints(nation);
      if (nation.treasury < 1500 || availableLegacy < 20) break;

      const crime = computeNationCrimeProfile(nation, ownedProvs);
      const personality = nation.aiPersonality || 'DEFENDER';
      const costMult = computeCivilizationLegacyModifiers(nation).investEconomyCostMult;

      type Candidate = {
        kind: NationalInvestmentKind;
        field:
          | 'capitalInvestmentTier'
          | 'justicePalaceTier'
          | 'economyInvestmentTier'
          | 'researchInvestmentTier'
          | 'militaryAcademyTier'
          | 'logisticsInvestmentTier'
          | 'constructionOfficeTier';
        cost: {
          currentTier: number;
          maxTier: number;
          goldCost: number;
          legacyCost: number;
        };
        priority: number;
      };

      const makeCost = (
        kind: NationalInvestmentKind,
        rawTier: number | undefined
      ) => {
        const maxTier = getNationInvestmentMaxTier(nation, kind);
        const currentTier = Math.max(0, Math.min(maxTier, Math.floor(rawTier ?? 0)));
        const [baseGold, stepGold, baseLegacy, mult] =
          kind === 'justice'
            ? [1200, 340, 19, costMult]
            : kind === 'capital'
            ? [1400, 410, 22, costMult]
            : kind === 'economy'
            ? [1650, 480, 24, costMult]
            : kind === 'military'
            ? [1350, 380, 20, 1]
            : kind === 'logistics'
            ? [1100, 310, 18, costMult]
            : kind === 'construction'
            ? [1300, 420, 20, costMult]
            : [1250, 340, 20, 1];
        const { goldCost, legacyCost } = computeSteepInvestmentCost(
          baseGold,
          stepGold,
          baseLegacy,
          currentTier,
          mult
        );
        return { currentTier, maxTier, goldCost, legacyCost };
      };

      const wideEmpireConstructionBonus = ownedProvs.length >= 25 ? 16 : 0;
      const candidates: Candidate[] = [
        {
          kind: 'justice',
          field: 'justicePalaceTier',
          cost: makeCost('justice', nation.justicePalaceTier),
          priority:
            crime.crimeRatePct >= 14
              ? 110 + crime.crimeRatePct
              : crime.crimeRatePct >= 8
              ? 75
              : 30,
        },
        {
          kind: 'capital',
          field: 'capitalInvestmentTier',
          cost: makeCost('capital', nation.capitalInvestmentTier),
          priority: personality === 'MERCHANT' ? 92 : 78,
        },
        {
          kind: 'economy',
          field: 'economyInvestmentTier',
          cost: makeCost('economy', nation.economyInvestmentTier),
          priority: personality === 'MERCHANT' ? 96 : 74,
        },
        {
          kind: 'military',
          field: 'militaryAcademyTier',
          cost: makeCost('military', nation.militaryAcademyTier),
          priority:
            personality === 'CONQUEROR' || personality === 'REVANCHIST' ? 95 : 64,
        },
        {
          kind: 'logistics',
          field: 'logisticsInvestmentTier',
          cost: makeCost('logistics', nation.logisticsInvestmentTier),
          priority:
            personality === 'CONQUEROR' || personality === 'DEFENDER' ? 80 : 62,
        },
        {
          kind: 'research',
          field: 'researchInvestmentTier',
          cost: makeCost('research', nation.researchInvestmentTier),
          priority: personality === 'MERCHANT' ? 84 : 66,
        },
        {
          kind: 'construction',
          field: 'constructionOfficeTier',
          cost: makeCost('construction', nation.constructionOfficeTier),
          priority: (personality === 'MERCHANT' ? 82 : 68) + wideEmpireConstructionBonus,
        },
      ];

      // Prefer balanced growth: lower tiers receive a diversity boost
      let best: Candidate | null = null;
      let bestScore = -Infinity;
      for (const c of candidates) {
        if (c.cost.currentTier >= c.cost.maxTier) continue;
        // Keep a treasury buffer so AI never bankrupts itself for wars/recruitment
        if (nation.treasury < c.cost.goldCost * treasuryBufferMult) continue;
        if (availableLegacy < c.cost.legacyCost) continue;
        const score = c.priority - c.cost.currentTier * 9;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }

      if (!best) break;
      const nextTier = best.cost.currentTier + 1;
      nation = {
        ...nation,
        treasury: Math.round(nation.treasury - best.cost.goldCost),
        legacyPoints: Number((availableLegacy - best.cost.legacyCost).toFixed(2)),
        [best.field]: nextTier,
        stability:
          best.kind === 'justice'
            ? Math.min(100, Number(((nation.stability ?? 70) + 1.5).toFixed(1)))
            : nation.stability,
      };
      nations[nation.id] = nation;
      anyChanged = true;
    }
  }

  return anyChanged;
}
