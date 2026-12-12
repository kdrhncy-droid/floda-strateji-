import { AI_ARMY_SOFT_TARGET, countAiLandArmies } from './armyConsolidation';
import { computeAiPeacetimeMaxQueues } from './aiMobilizationScale';
import { computeAiArmySpendableTreasury } from './aiInvestmentPriority';
import {
  BUILDINGS,
  getNationModernizedTier,
  getNationUnlockedMilTier,
  getReformsForMode,
  getTechTreeForMode,
} from '../../data/world2026Data';
import {
  ADVISOR_SLOTS,
  computeAdvisorHireCost,
  computeAdvisorPromoteCost,
  generateAdvisorCandidates,
  getMaxAdvisorSkillForNation,
} from '../courtAdvisorsEngine';
import {
  ActiveWar,
  AiPersonality,
  BuildingType,
  CampaignDifficulty,
  CivilizationLegacyId,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
} from '../../types/game';
import {
  calculateRecruitGoldCost,
  calculateRecruitmentDurationDays,
} from '../actions/recruitmentActions';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeBuildingLegacyCost,
  computeCivilizationLegacyModifiers,
  computeInvestInProvinceEconomyCost,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getCivilizationLegacyTier,
  getNationLegacyPoints,
  unlockCivilizationLegacyTier,
} from '../civilizationLegacyEngine';
import {
  canAddBuildingToProvinceSlot,
  computeNationConstructionCapacity,
  computeNationEnergyProfile,
  getBuildingLevelTechRequirement,
  getEffectiveBuildingMaxLevel,
  POWER_PLANT_RESOURCE_MULT,
} from '../energyAndConstructionEngine';
import { AiAggressivenessLevel } from '../gameSettings';
import { findArmyRouteAStar } from '../pathfindingEngine';
import {
  computeTechResearchCost,
  isTechTooFarAheadForAi,
} from '../researchAndAdvantagesEngine';
import { AI_PERSONALITY_META } from '../seasonSupplyAndAiProfile';
import { computeNationalSupplyCapacity } from '../nationalSupplyEngine';
import {
  calculateProvinceDevelopment,
  getOrCreateRelation,
  isAtWar,
} from '../simulationEngine';
import { isTerritoryCoastal } from '../worldBuilder';
import {
  AiTurnResult,
  STRATEGIC_STRAIT_SHORE_SET,
  scaleUnitComp,
} from './aiSharedUtils';

const BUILDING_DEF_MAP = new Map(BUILDINGS.map((b) => [b.id, b] as const));

/**
 * Step 1: Personality-specialized AI technology progression and national army modernization.
 */
export function evaluateAiTechAndModernization(params: {
  actorId: string;
  actorNation: Nation;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  actorPersonality: AiPersonality;
  tick?: number;
}): {
  actorNation: Nation;
  updatedNations?: Record<string, Nation>;
} {
  const {
    actorId,
    nations,
    wars,
    gameMode,
    aiAggressiveness,
    campaignDifficulty,
    actorPersonality,
    tick = 0,
  } = params;

  let actorNation = params.actorNation;
  let updatedNations: Record<string, Nation> | undefined;
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  const isMasterAiDifficulty =
    aiAggressiveness === 'AGGRESSIVE' ||
    aiAggressiveness === 'CHAOS' ||
    aiAggressiveness === 'REALISTIC' ||
    campaignDifficulty === 'REALISTIC' ||
    campaignDifficulty === 'LEGENDARY';

  if (
    isMasterAiDifficulty &&
    !wars.some(
      (w) => w.attackers.includes(actorId) || w.defenders.includes(actorId)
    )
  ) {
    // Master-difficulty AI actively funds research institutes & treasury discipline during peacetime
    actorNation = {
      ...actorNation,
      researchPoints: Number((actorNation.researchPoints + 12).toFixed(1)),
    };
  }

  const activeTechTree = getTechTreeForMode(gameMode);
  const techDiscount = isMasterAiDifficulty ? 0.88 : 1.0;
  // v1.7.0 Uzun Araştırma & Tek-Dal Önlemi: the AI direct purchase pays the SAME effective cost as the
  // player (tree × lengthening × ahead-of-time × single-branch surcharge) and never deepens a
  // single-branch rush. Previously it paid the raw tree cost with no era penalty at all.
  const costByTechId = new Map<string, number>();
  const availableTechs = activeTechTree.filter((tech) => {
    if (
      actorNation.unlockedTechs.includes(tech.id) ||
      (tech.prerequisite && !actorNation.unlockedTechs.includes(tech.prerequisite)) ||
      isTechTooFarAheadForAi({ tech, unlockedTechs: actorNation.unlockedTechs, techTree: activeTechTree })
    ) {
      return false;
    }
    const effectiveCost = Math.round(
      computeTechResearchCost({
        tech,
        tick,
        gameMode,
        unlockedTechs: actorNation.unlockedTechs,
        techTree: activeTechTree,
      }).finalCost * techDiscount
    );
    costByTechId.set(tech.id, effectiveCost);
    return actorNation.researchPoints >= effectiveCost;
  });

  const nextAiTech = availableTechs.sort((a, b) => {
    const aIdx = personalityMeta.techPriority.indexOf(a.branch);
    const bIdx = personalityMeta.techPriority.indexOf(b.branch);
    const prioA = aIdx === -1 ? 4 : aIdx;
    const prioB = bIdx === -1 ? 4 : bIdx;
    return prioA - prioB || (costByTechId.get(a.id) ?? a.cost) - (costByTechId.get(b.id) ?? b.cost);
  })[0];

  if (nextAiTech) {
    const effectiveCost = costByTechId.get(nextAiTech.id) ?? Math.round(nextAiTech.cost * techDiscount);
    actorNation = {
      ...actorNation,
      researchPoints: Math.max(0, actorNation.researchPoints - effectiveCost),
      unlockedTechs: [...actorNation.unlockedTechs, nextAiTech.id],
    };
    updatedNations = {
      ...nations,
      [actorId]: actorNation,
    };
  }

  const aiUnlockedMil = getNationUnlockedMilTier(actorNation);
  const aiModernizedMil = getNationModernizedTier(actorNation);
  if (aiUnlockedMil > aiModernizedMil && actorNation.treasury >= 650) {
    actorNation = {
      ...actorNation,
      treasury: actorNation.treasury - 420,
      modernizedArmyTier: aiUnlockedMil,
    };
    updatedNations = {
      ...(updatedNations || nations),
      [actorId]: actorNation,
    };
  }

  // Smart AI Civilization Legacy unlocking: prioritize personality-aligned Legacies up to max tier (5),
  // and fall back to all 16 legacies while keeping a small working Legacy reserve for Lv.2+ buildings.
  const legacyOrderByPersonality: Partial<
    Record<AiPersonality, CivilizationLegacyId[]>
  > = {
    MERCHANT: [
      'EFFICIENT_TAXATION',
      'INNOVATION_HUBS',
      'MERCHANT_COUNCIL',
      'AGRICULTURAL_REVOLUTION',
      'ECONOMIC_BOOM',
      'EFFICIENT_INFRASTRUCTURE',
      'DIPLOMATIC_CORPS',
      'ALLIANCE_HEGEMONY',
    ],
    CONQUEROR: [
      'CENTRALIZED_COMMAND',
      'VETERAN_GENERALS',
      'ELITE_CORPS_TRADITION',
      'IMPERIAL_DOCTRINE',
      'ARMY_TRADITION',
      'EFFICIENT_INFRASTRUCTURE',
      'ENERGY_SOVEREIGNTY',
      'CONQUEST_CLAIMS',
      'EFFICIENT_TAXATION',
      'UNIFIED_BUREAUCRACY',
    ],
    REVANCHIST: [
      'IMPERIAL_DOCTRINE',
      'ELITE_CORPS_TRADITION',
      'VETERAN_GENERALS',
      'CENTRALIZED_COMMAND',
      'ARMY_TRADITION',
      'CONQUEST_CLAIMS',
      'UNIFIED_BUREAUCRACY',
      'EFFICIENT_INFRASTRUCTURE',
      'INNOVATION_HUBS',
    ],
    DEFENDER: [
      'EFFICIENT_INFRASTRUCTURE',
      'ENERGY_SOVEREIGNTY',
      'INDUSTRIAL_SYNERGY',
      'EFFICIENT_TAXATION',
      'CENTRALIZED_COMMAND',
      'ELITE_CORPS_TRADITION',
      'IMPERIAL_PROSPERITY',
      'CULTURAL_SOFT_POWER',
      'INNOVATION_HUBS',
      'DIPLOMATIC_CORPS',
      'DIPLOMATIC_DETENTE',
      'VETERAN_GENERALS',
    ],
  };

  const basePreferred =
    legacyOrderByPersonality[actorPersonality] ||
    legacyOrderByPersonality.DEFENDER!;
  const allLegacyIds = CIVILIZATION_LEGACIES.map((l) => l.id);
  const preferredLegacies: CivilizationLegacyId[] = [
    ...basePreferred,
    ...allLegacyIds.filter((id) => !basePreferred.includes(id)),
  ];

  for (let pass = 0; pass < 2; pass++) {
    const targetLegacyToUnlock = preferredLegacies
      .filter(
        (id) =>
          getCivilizationLegacyTier(actorNation, id) <
          CIVILIZATION_LEGACY_MAX_TIER
      )
      .sort(
        (a, b) =>
          getCivilizationLegacyTier(actorNation, a) -
          getCivilizationLegacyTier(actorNation, b)
      )[0];

    const targetLegacyDef = targetLegacyToUnlock
      ? CIVILIZATION_LEGACIES.find((l) => l.id === targetLegacyToUnlock)
      : null;
    const targetLegacyTier = targetLegacyToUnlock
      ? getCivilizationLegacyTier(actorNation, targetLegacyToUnlock)
      : CIVILIZATION_LEGACY_MAX_TIER;
    const targetLegacyCost =
      targetLegacyDef?.tierCosts[targetLegacyTier] ?? 9999;

    if (
      targetLegacyToUnlock &&
      getNationLegacyPoints(actorNation) >= targetLegacyCost + 10
    ) {
      const unlockRes = unlockCivilizationLegacyTier(
        actorNation,
        targetLegacyToUnlock
      );
      if (unlockRes.ok) {
        actorNation = unlockRes.nation;
        updatedNations = {
          ...(updatedNations || nations),
          [actorId]: actorNation,
        };
      } else {
        break;
      }
    } else {
      break;
    }
  }

  // Peacetime National Tax & Research Academy Investments when AI holds strong surplus Gold + Legacy
  const atPeace = !wars.some(
    (w) => w.attackers.includes(actorId) || w.defenders.includes(actorId)
  );
  if (atPeace && actorNation.treasury >= 1450 && getNationLegacyPoints(actorNation) >= 26) {
    const taxInv = computeNationalTaxInfrastructureCost(actorNation);
    const resInv = computeResearchAcademyInvestmentCost(actorNation);
    const wantResearch =
      actorPersonality === 'MERCHANT' ||
      (resInv.currentTier < taxInv.currentTier && resInv.currentTier < resInv.maxTier);

    if (
      wantResearch &&
      resInv.currentTier < resInv.maxTier &&
      actorNation.treasury >= resInv.goldCost + 600 &&
      getNationLegacyPoints(actorNation) >= resInv.legacyCost + 10
    ) {
      actorNation = {
        ...actorNation,
        treasury: actorNation.treasury - resInv.goldCost,
        legacyPoints: Number(
          (getNationLegacyPoints(actorNation) - resInv.legacyCost).toFixed(2)
        ),
        researchInvestmentTier: resInv.currentTier + 1,
      };
      updatedNations = { ...(updatedNations || nations), [actorId]: actorNation };
    } else if (
      taxInv.currentTier < taxInv.maxTier &&
      actorNation.treasury >= taxInv.goldCost + 600 &&
      getNationLegacyPoints(actorNation) >= taxInv.legacyCost + 10
    ) {
      actorNation = {
        ...actorNation,
        treasury: actorNation.treasury - taxInv.goldCost,
        legacyPoints: Number(
          (getNationLegacyPoints(actorNation) - taxInv.legacyCost).toFixed(2)
        ),
        economyInvestmentTier: taxInv.currentTier + 1,
      };
      updatedNations = { ...(updatedNations || nations), [actorId]: actorNation };
    }
  }

  return { actorNation, updatedNations };
}

/**
 * Step 2: Internal governance — assimilate unruly provinces, construct peacetime buildings,
 * or levy border garrisons when threatened.
 */
export function evaluateAiDomesticGovernanceAndBuild(params: {
  actorId: string;
  actorNation: Nation;
  ownedProvinces: Territory[];
  nations: Record<string, Nation>;
  updatedNations?: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  nextTick: number;
  stepIndex: number;
  gameMode: GameModeId;
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  actorPersonality: AiPersonality;
  actorInAnyWar: boolean;
  precomputedBlockadedIds?: Set<string>;
  precomputedTotalActiveTroops?: number;
  territoryPatchOnly?: boolean;
}): {
  actorNation: Nation;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const {
    actorId,
    ownedProvinces,
    nations,
    territories,
    relations,
    wars,
    nextTick,
    stepIndex,
    gameMode: _gameMode,
    aiAggressiveness,
    campaignDifficulty,
    actorPersonality,
    actorInAnyWar,
    precomputedBlockadedIds,
    precomputedTotalActiveTroops,
    territoryPatchOnly = false,
  } = params;

  let actorNation = params.actorNation;
  let updatedNations = params.updatedNations;
  const terrPatch: Record<string, Territory> = {};
  let hasTerrChanges = false;
  const recordTerr = (t: Territory) => { terrPatch[t.id] = t; hasTerrChanges = true; };
  const buildTerrResult = () =>
    hasTerrChanges ? (territoryPatchOnly ? terrPatch : { ...territories, ...terrPatch }) : undefined;
  const isMasterAiDifficulty =
    aiAggressiveness === 'AGGRESSIVE' ||
    aiAggressiveness === 'CHAOS' ||
    aiAggressiveness === 'REALISTIC' ||
    campaignDifficulty === 'REALISTIC' ||
    campaignDifficulty === 'LEGENDARY';

  const highUnrestProv = ownedProvinces
    .filter((p) => p.unrest >= 55 || (p.coreOwnerId !== actorId && !p.isAssimilating))
    .sort((a, b) => b.unrest - a.unrest)[0];

  if (
    highUnrestProv &&
    highUnrestProv.unrest >= 55 &&
    actorNation.treasury >= 550
  ) {
    actorNation = { ...actorNation, treasury: actorNation.treasury - 220 };
    updatedNations = { ...(updatedNations || nations), [actorId]: actorNation };
    recordTerr({
      ...highUnrestProv,
      unrest: Math.max(10, highUnrestProv.unrest - 22),
      ...(highUnrestProv.coreOwnerId !== actorId ? { isAssimilating: true } : {}),
    });
  }

  const borderProvinces = ownedProvinces.filter((p) =>
    p.neighbors.some((nId) => territories[nId]?.ownerId !== actorId)
  );
  const weakestBorder = [...borderProvinces].sort(
    (a, b) => a.garrison - b.garrison
  )[0];

  // Check if an adjacent hostile/stronger neighbor threatens the weakest border
  const hasThreatenedBorder = Boolean(
    weakestBorder &&
      weakestBorder.neighbors.some((nId) => {
        const nb = territories[nId];
        if (!nb || nb.ownerId === actorId) return false;
        const rel = getOrCreateRelation(relations, actorId, nb.ownerId);
        return (
          Boolean(isAtWar(wars, actorId, nb.ownerId)) ||
          rel.score <= -15 ||
          nb.garrison > weakestBorder.garrison * 1.35
        );
      })
  );

  // Player-parity peacetime construction cadence: AI consistently develops its economy,
  // energy grid, public services, and science using the exact same national site cap as the player.
  const preferEconByPersonality = isMasterAiDifficulty
    ? true
    : actorPersonality === 'MERCHANT' || actorPersonality === 'DEFENDER'
    ? stepIndex % 4 !== 3
    : stepIndex % 3 !== 2;
  const preferEconTurn =
    !actorInAnyWar &&
    actorNation.treasury >= (isMasterAiDifficulty ? 480 : 560) &&
    (!weakestBorder ||
      weakestBorder.garrison >= 6500 ||
      actorNation.manpower < 14000 ||
      actorNation.treasury >= 1400) &&
    (preferEconByPersonality || !hasThreatenedBorder || actorNation.treasury >= 2000);

  let cachedAiNationalSupply: ReturnType<typeof computeNationalSupplyCapacity> | null = null;
  if (preferEconTurn) {
    const straitShoreSet = STRATEGIC_STRAIT_SHORE_SET;
    const legMods = computeCivilizationLegacyModifiers(actorNation);
    const effBuildCostMult = Math.max(0.58, legMods.buildCostMult);
    const aiNationalSupply = computeNationalSupplyCapacity({
      nation: actorNation,
      territories,
      nations,
      relations,
      wars,
      totalActiveTroops: precomputedTotalActiveTroops,
      precomputedBlockadedIds,
      precomputedOwnedProvs: ownedProvinces,
    });
    cachedAiNationalSupply = aiNationalSupply;
    const capitalProv = ownedProvinces.find(
      (p) => p.isCapital || p.id === actorNation.capitalTerritoryId
    );
    const behindInTech =
      actorNation.unlockedTechs.length < (isMasterAiDifficulty ? 6 : 3);
    const highInflation = (actorNation.inflation || 0) >= 6;

    // Equal construction capacity: AI queues up to the same national concurrent site limit as the player!
    const getLiveOwned = (): Territory[] =>
      ownedProvinces.map((p) => terrPatch[p.id] || p);

    const canAiBuildOnProvince = (
      prov: Territory,
      bKey: BuildingType
    ): { ok: boolean; currentLvl: number; goldCost: number; legacyCost: number } => {
      if (prov.constructionQueue && prov.constructionQueue.length > 0) {
        return { ok: false, currentLvl: 0, goldCost: Infinity, legacyCost: Infinity };
      }
      if (bKey === 'shipyard' && !isTerritoryCoastal(prov)) {
        return { ok: false, currentLvl: 0, goldCost: Infinity, legacyCost: Infinity };
      }
      const isCapProv =
        Boolean(prov.isCapital) || prov.id === actorNation.capitalTerritoryId;
      if (bKey === 'capitalPalace' && !isCapProv) {
        return { ok: false, currentLvl: 0, goldCost: Infinity, legacyCost: Infinity };
      }
      const bDef = BUILDING_DEF_MAP.get(bKey);
      if (bDef?.requiredTechId && !actorNation.unlockedTechs.includes(bDef.requiredTechId)) {
        return { ok: false, currentLvl: 0, goldCost: Infinity, legacyCost: Infinity };
      }
      const maxLvl = getEffectiveBuildingMaxLevel(bDef || bKey, actorNation);
      const currentLvl = prov.buildings[bKey] || 0;
      const maxUniLvl =
        (prov.baseGdp || 40) >= 130 || ownedProvinces.length >= 4 ? maxLvl : 2;
      const effectiveMax = bKey === 'university' ? Math.min(maxLvl, maxUniLvl) : maxLvl;
      if (currentLvl >= effectiveMax) {
        return { ok: false, currentLvl, goldCost: Infinity, legacyCost: Infinity };
      }
      const requiredLevelTech = getBuildingLevelTechRequirement(
        bKey,
        currentLvl + 1
      );
      if (requiredLevelTech && !actorNation.unlockedTechs.includes(requiredLevelTech)) {
        return { ok: false, currentLvl, goldCost: Infinity, legacyCost: Infinity };
      }
      const slotCheck = canAddBuildingToProvinceSlot(prov, bKey, actorNation);
      if (!slotCheck.allowed) {
        return { ok: false, currentLvl, goldCost: Infinity, legacyCost: Infinity };
      }
      const legacyCost = computeBuildingLegacyCost(bKey, currentLvl);
      if (getNationLegacyPoints(actorNation) < legacyCost) {
        return { ok: false, currentLvl, goldCost: Infinity, legacyCost };
      }
      const baseCost = bDef?.baseCost ?? 380;
      const goldCost = Math.round(
        baseCost * Math.pow(1.6, currentLvl) * effBuildCostMult
      );
      const reserveFloor =
        actorNation.treasury >= 2500 ? 280 : 180;
      if (actorNation.treasury < goldCost + reserveFloor) {
        return { ok: false, currentLvl, goldCost, legacyCost };
      }
      return { ok: true, currentLvl, goldCost, legacyCost };
    };

    const initialCap = computeNationConstructionCapacity(actorNation, ownedProvinces);
    const maxBuildsThisTurn = Math.min(initialCap.remainingSlots, 6);

    for (let buildSlot = 0; buildSlot < maxBuildsThisTurn; buildSlot++) {
      const liveOwned = getLiveOwned();
      const idleProvinces = liveOwned.filter(
        (p) => !p.constructionQueue || p.constructionQueue.length === 0
      );
      if (idleProvinces.length === 0) break;

      const energyProfile = computeNationEnergyProfile(actorNation, liveOwned);
      const crimeProfile = computeNationCrimeProfile(actorNation, liveOwned);
      const legBreakdown = computeNationLegacyBreakdown(actorNation, liveOwned);
      const desiredMonthlyLegacy =
        ownedProvinces.length >= 20 ? 11.5 : ownedProvinces.length >= 8 ? 7.0 : 4.2;
      const needsMoreLegacyIncome =
        legBreakdown.monthlyLegacyGain < desiredMonthlyLegacy ||
        getNationLegacyPoints(actorNation) < 14;
      const needsEnergy =
        energyProfile.hasDeficit || energyProfile.utilizationRatio >= 0.84;
      const needsNationalSupplyExpansion =
        aiNationalSupply.utilizationRatio >= 0.88;
      const needsCrimeRelief =
        crimeProfile.crimeRatePct >= 14 ||
        idleProvinces.some((p) => p.unrest >= 30);
      const needsHealth =
        (actorNation.warExhaustion || 0) >= 18 ||
        actorNation.manpower < 22000 ||
        liveOwned.every((p) => (p.buildings.hospital || 0) === 0);

      let chosenBuilding: BuildingType | undefined;
      let econTarget: Territory | undefined;

      const tryPick = (
        provs: Territory[],
        buildings: BuildingType[]
      ): boolean => {
        for (const prov of provs) {
          for (const bKey of buildings) {
            const buildCheck = canAiBuildOnProvince(prov, bKey);
            if (buildCheck.ok) {
              econTarget = prov;
              chosenBuilding = bKey;
              return true;
            }
          }
        }
        return false;
      };

      // Priority 1: Energy Grid — prefer fusionReactor once sci_4b is unlocked, else powerPlant (fuel-rich first!)
      if (needsEnergy) {
        const fuelRanked = [...idleProvinces].sort((a, b) => {
          const bonusA = POWER_PLANT_RESOURCE_MULT[a.resource] ?? 1.0;
          const bonusB = POWER_PLANT_RESOURCE_MULT[b.resource] ?? 1.0;
          if (bonusB !== bonusA) return bonusB - bonusA;
          return (b.baseGdp || 0) - (a.baseGdp || 0);
        });
        tryPick(
          fuelRanked,
          actorNation.unlockedTechs.includes('sci_4b')
            ? ['fusionReactor', 'powerPlant']
            : ['powerPlant']
        );
      }

      // Priority 2: National Supply Expansion
      if (!econTarget && needsNationalSupplyExpansion) {
        const supplyRanked = [...idleProvinces].sort(
          (a, b) =>
            (a.buildings.supplyDepot || 0) +
            (a.buildings.granary || 0) -
            ((b.buildings.supplyDepot || 0) + (b.buildings.granary || 0))
        );
        tryPick(supplyRanked, ['supplyDepot', 'granary']);
      }

      // Priority 3: Crime & Public Order (Police Station / Courthouse)
      if (!econTarget && needsCrimeRelief) {
        const crimeRanked = [...idleProvinces].sort(
          (a, b) => b.unrest - a.unrest || (b.baseGdp || 0) - (a.baseGdp || 0)
        );
        tryPick(crimeRanked, ['policeStation', 'courthouse']);
      }

      // Priority 4: Public Health & Manpower Recovery (Hospital)
      if (!econTarget && needsHealth) {
        const popRanked = [...idleProvinces].sort(
          (a, b) => (b.population || 0) - (a.population || 0)
        );
        tryPick(popRanked, ['hospital', 'granary', 'barracks']);
      }

      // Priority 5: Civilization Legacy generators
      if (!econTarget && needsMoreLegacyIncome) {
        const liveCap = capitalProv ? terrPatch[capitalProv.id] || capitalProv : undefined;
        const legacyProvs = [
          ...(liveCap ? [liveCap] : []),
          ...[...idleProvinces]
            .filter((p) => !p.isDistrict && (!liveCap || p.id !== liveCap.id))
            .sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0)),
        ];
        tryPick(legacyProvs, ['monument', 'nationalMuseum', 'capitalPalace']);
      }

      // Priority 6: Threatened Border Fortification
      if (
        !econTarget &&
        (hasThreatenedBorder || actorPersonality === 'DEFENDER') &&
        weakestBorder
      ) {
        const liveBorder = terrPatch[weakestBorder.id] || weakestBorder;
        if ((liveBorder.buildings.fortress || 0) < 4 || (liveBorder.buildings.airDefenseComplex || 0) < 3) {
          tryPick([liveBorder], ['airDefenseComplex', 'fortress']);
        }
      }

      // Priority 7: Anti-Inflation Mint / Central Bank Branch
      if (!econTarget && highInflation) {
        const mintRanked = [...idleProvinces].sort(
          (a, b) => (b.isCapital ? 1 : 0) - (a.isCapital ? 1 : 0) || (b.baseGdp || 0) - (a.baseGdp || 0)
        );
        tryPick(mintRanked, ['centralBankBranch', 'mint']);
      }

      // Priority 8: Core Economy, Science & Infrastructure (with energy headroom awareness)
      if (!econTarget) {
        const devScoreById = new Map<string, number>();
        for (let di = 0; di < idleProvinces.length; di++) {
          const p = idleProvinces[di];
          const d = calculateProvinceDevelopment(p, actorNation);
          devScoreById.set(p.id, d.effectiveResourceValue + d.developmentScore);
        }
        const rankedByDev = [...idleProvinces].sort(
          (a, b) => (devScoreById.get(b.id) ?? 0) - (devScoreById.get(a.id) ?? 0)
        );
        const preferredFirst: Territory[] = [];
        const preferredSeen = new Set<string>();
        for (const p of rankedByDev) {
          if (straitShoreSet.has(p.id) || (actorPersonality === 'MERCHANT' && isTerritoryCoastal(p))) {
            preferredFirst.push(p);
            preferredSeen.add(p.id);
          }
        }
        for (const p of rankedByDev) {
          if (!preferredSeen.has(p.id)) preferredFirst.push(p);
        }

        const candidateBuildings: BuildingType[] =
          actorPersonality === 'MERCHANT'
            ? [
                'industrialComplex',
                'centralBankBranch',
                'tradeHub',
                'shipyard',
                'factory',
                'mint',
                'fusionReactor',
                'powerPlant',
                'researchCenter',
                'school',
                'highSchool',
                'university',
                'diplomaticEmbassy',
                'hospital',
                'policeStation',
                'granary',
                'roadNetwork',
              ]
            : actorPersonality === 'CONQUEROR' ||
              actorPersonality === 'REVANCHIST'
            ? [
                'militaryAcademy',
                'airDefenseComplex',
                'industrialComplex',
                'factory',
                'barracks',
                'fusionReactor',
                'powerPlant',
                'hospital',
                'researchCenter',
                'school',
                'highSchool',
                'university',
                'supplyDepot',
                'fortress',
                'policeStation',
                'granary',
                'shipyard',
                'mint',
              ]
            : actorPersonality === 'DEFENDER'
            ? [
                'airDefenseComplex',
                'fortress',
                'militaryAcademy',
                'industrialComplex',
                'factory',
                'fusionReactor',
                'powerPlant',
                'centralBankBranch',
                'diplomaticEmbassy',
                'hospital',
                'policeStation',
                'school',
                'highSchool',
                'granary',
                'supplyDepot',
                'mint',
                'university',
                'shipyard',
              ]
            : behindInTech
            ? [
                'researchCenter',
                'school',
                'highSchool',
                'university',
                'fusionReactor',
                'powerPlant',
                'industrialComplex',
                'factory',
                'hospital',
                'centralBankBranch',
                'mint',
                'tradeHub',
                'policeStation',
                'granary',
                'barracks',
              ]
            : [
                'industrialComplex',
                'factory',
                'centralBankBranch',
                'tradeHub',
                'fusionReactor',
                'powerPlant',
                'researchCenter',
                'school',
                'highSchool',
                'university',
                'observatory',
                'diplomaticEmbassy',
                'militaryAcademy',
                'airDefenseComplex',
                'hospital',
                'policeStation',
                'courthouse',
                'mint',
                'granary',
                'barracks',
                'armyHearth',
                'roadNetwork',
                'fortress',
              ];

        tryPick(preferredFirst.slice(0, 12), candidateBuildings);
        if (!econTarget) {
          tryPick(preferredFirst.slice(0, 8), ['diplomaticEmbassy', 'monument', 'nationalMuseum', 'fusionReactor', 'powerPlant']);
        }
      }

      if (!econTarget || !chosenBuilding) break;

      const check = canAiBuildOnProvince(econTarget, chosenBuilding);
      if (!check.ok) break;

      const availLegacy = getNationLegacyPoints(actorNation);
      actorNation = {
        ...actorNation,
        treasury: actorNation.treasury - check.goldCost,
        ...(check.legacyCost > 0
          ? { legacyPoints: Number((availLegacy - check.legacyCost).toFixed(2)) }
          : {}),
      };
      updatedNations = {
        ...(updatedNations || nations),
        [actorId]: actorNation,
      };

      const rawBuildDays = Math.max(
        95,
        (chosenBuilding === 'university' ? 195 : 135) + check.currentLvl * 58
      );
      const buildDays = Math.max(
        60,
        Math.round(rawBuildDays * legMods.buildDurationMult)
      );

      recordTerr({
        ...econTarget,
        constructionQueue: [
          {
            id: `ai_bld_${actorId}_${nextTick}_${buildSlot}_${chosenBuilding}`,
            building: chosenBuilding,
            targetLevel: check.currentLvl + 1,
            progressDays: 0,
            totalDays: buildDays,
            goldCost: check.goldCost,
            gdpBonus:
              chosenBuilding === 'factory' ||
              chosenBuilding === 'tradeHub' ||
              chosenBuilding === 'shipyard'
                ? 3
                : undefined,
          },
        ],
      });
    }

    // Surplus AoH3 Province Economy Investment ("Invest in Economy") for wealthy peacetime AI (capital first, then richest eligible provinces, up to 2 batch steps)
    if (
      ownedProvinces.length > 0 &&
      actorNation.treasury >= 1250 &&
      getNationLegacyPoints(actorNation) >= 14
    ) {
      const investCandidates: Territory[] = [];
      if (capitalProv) {
        investCandidates.push(terrPatch[capitalProv.id] || capitalProv);
      }
      const secondaryRich = [...ownedProvinces]
        .filter((p) => !capitalProv || p.id !== capitalProv.id)
        .sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0));
      for (const p of secondaryRich.slice(0, 6)) {
        investCandidates.push(terrPatch[p.id] || p);
      }

      let stepsDone = 0;
      for (const candidateProv of investCandidates) {
        if (stepsDone >= 2) break;
        const liveProv = terrPatch[candidateProv.id] || candidateProv;
        const invInfo = computeInvestInProvinceEconomyCost(liveProv, actorNation);
        if (
          invInfo.currentInvested < invInfo.maxCap &&
          actorNation.treasury >= invInfo.goldCost + 480 &&
          getNationLegacyPoints(actorNation) >= invInfo.legacyCost + 8
        ) {
          const nextInv = Math.min(invInfo.maxCap, invInfo.currentInvested + invInfo.gainGdp);
          const delta = Math.max(1, nextInv - invInfo.currentInvested);
          actorNation = {
            ...actorNation,
            treasury: actorNation.treasury - invInfo.goldCost,
            legacyPoints: Number((getNationLegacyPoints(actorNation) - invInfo.legacyCost).toFixed(2)),
          };
          updatedNations = { ...(updatedNations || nations), [actorId]: actorNation };
          recordTerr({ ...liveProv, baseGdp: (liveProv.baseGdp || 20) + delta, economyInvested: nextInv });
          stepsDone += 1;
        }
      }
    }

  }

  // Peacetime border garrison recruitment only (wartime mobilization is handled exclusively by aiWartimeOperations to prevent double-spawning)
  const aiSupplyCheck = cachedAiNationalSupply ?? computeNationalSupplyCapacity({
    nation: actorNation,
    territories,
    nations,
    relations,
    wars,
    totalActiveTroops: precomputedTotalActiveTroops,
    precomputedBlockadedIds,
    precomputedOwnedProvs: ownedProvinces,
  });
  const isAlreadyOverNationalSupply = aiSupplyCheck.utilizationRatio >= 1.0;
  const baseTargetBorderGarrison =
    actorPersonality === 'CONQUEROR' || actorPersonality === 'REVANCHIST'
      ? 22000
      : actorPersonality === 'DEFENDER'
      ? 18000
      : 15000;
  const targetStandingRatio =
    actorPersonality === 'CONQUEROR' || actorPersonality === 'REVANCHIST'
      ? 0.78
      : actorPersonality === 'DEFENDER'
      ? 0.7
      : 0.62;
  const supplyScaledTargetGarrison = Math.max(
    baseTargetBorderGarrison,
    Math.round(
      (aiSupplyCheck.totalCapacity * targetStandingRatio) /
        Math.max(1, Math.min(4, ownedProvinces.length))
    )
  );
  const needsGarrison =
    !actorInAnyWar &&
    !isAlreadyOverNationalSupply &&
    (hasThreatenedBorder ||
      !weakestBorder ||
      weakestBorder.garrison < supplyScaledTargetGarrison ||
      (actorNation.treasury >= 3200 &&
        actorNation.manpower >= 8000 &&
        aiSupplyCheck.utilizationRatio < targetStandingRatio));
  const activePeaceRecruitCount = ownedProvinces.reduce(
    (cnt, p) => cnt + ((p.recruitmentQueue?.length || 0) > 0 ? 1 : 0),
    0
  );
  const maxConcurrentPeaceQueues = computeAiPeacetimeMaxQueues(
    ownedProvinces.length,
    actorNation.treasury
  );
  const peaceMinUnitCost = calculateRecruitGoldCost('MIXED', 1000, actorNation);

  if (
    needsGarrison &&
    activePeaceRecruitCount < maxConcurrentPeaceQueues &&
    actorNation.treasury >= peaceMinUnitCost + 220 &&
    actorNation.manpower >= 2000
  ) {
    const targetProv = [weakestBorder, ...ownedProvinces]
      .filter((p): p is Territory => Boolean(p))
      .map((p) => terrPatch[p.id] || p)
      .find(
        (p) =>
          !p.siege &&
          !p.isOccupied &&
          (!p.recruitmentQueue || p.recruitmentQueue.length === 0)
      );
    if (targetProv) {
      const wealthBoost =
        actorNation.treasury >= 10000
          ? 3500
          : actorNation.treasury >= 5000
          ? 1800
          : 0;
      const empireScale = Math.min(
        3500,
        Math.max(0, ownedProvinces.length - 1) * 350
      );
      const supplyHeadroom = Math.max(
        1000,
        aiSupplyCheck.totalCapacity - aiSupplyCheck.activeTroops
      );
      const desiredTroops = Math.min(
        actorNation.manpower,
        supplyHeadroom,
        (aiAggressiveness === 'CHAOS' ? 3200 : 2500) + empireScale + wealthBoost
      );
      // Askerî harcama rezervi: AI hazinesini 220'ye kadar boşaltıp bina/bilim/nüfus
      // yatırımına para bırakmıyordu. Rezerv, kalkınma yatırımlarına yer bırakır.
      const spendableTreasury = Math.max(
        0,
        computeAiArmySpendableTreasury({
          treasury: actorNation.treasury,
          provinceCount: ownedProvinces.length,
          atWar: actorInAnyWar,
          aiPersonality: actorPersonality,
        }) - 220
      );
      const maxAffordableTroops =
        Math.floor(((spendableTreasury / Math.max(100, peaceMinUnitCost)) * 1000) / 500) *
        500;
      const addTroops = Math.min(desiredTroops, maxAffordableTroops);
      const levyCost =
        addTroops >= 1000
          ? calculateRecruitGoldCost('MIXED', addTroops, actorNation)
          : Infinity;

      if (addTroops >= 1000 && actorNation.treasury >= levyCost) {
        actorNation = {
          ...actorNation,
          treasury: Math.max(0, actorNation.treasury - levyCost),
          manpower: Math.max(0, actorNation.manpower - addTroops),
        };
        updatedNations = {
          ...(updatedNations || nations),
          [actorId]: actorNation,
        };
        const infCount = Math.round(addTroops * 0.66);
        const armCount = Math.round(addTroops * 0.23);
        const airCount = Math.max(0, addTroops - infCount - armCount);
        const totalDays = calculateRecruitmentDurationDays(
          addTroops,
          'MIXED',
          targetProv,
          actorNation
        );
        const queuedItem: QueuedArmyRecruitment = {
          id: `ai_dom_rec_${nextTick}_${targetProv.id}`,
          unitType: 'MIXED',
          label: 'Sınır Garnizonu Eğitimi',
          troops: addTroops,
          units: {
            infantry: infCount,
            armor: armCount,
            airDrone: airCount,
          },
          progressDays: 0,
          totalDays,
          goldCost: levyCost,
        };
        recordTerr({
          ...targetProv,
          recruitmentQueue: [...(targetProv.recruitmentQueue || []), queuedItem],
        });
      }
    }
  }

  return { actorNation, updatedNations, updatedTerritories: buildTerrResult() };
}

/**
 * Steps 3 & 4: Tactical border war offensives and multi-province A* reserve
 * redeployment / pre-war border staging.
 */
export function evaluateAiBorderOffensiveOrBuildup(params: {
  actorId: string;
  actorNation: Nation;
  playerNationId: string;
  ownedProvinces: Territory[];
  activeTerrs: Record<string, Territory>;
  nations: Record<string, Nation>;
  updatedNations?: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  nextTick: number;
  actorPersonality: AiPersonality;
  actorInAnyWar: boolean;
  aiAggressiveness?: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  territoryPatchOnly?: boolean;
}): AiTurnResult | null {
  const {
    actorId,
    actorNation,
    playerNationId,
    ownedProvinces,
    activeTerrs,
    nations,
    updatedNations,
    relations,
    wars,
    nextTick,
    actorPersonality,
    actorInAnyWar,
    aiAggressiveness,
    campaignDifficulty,
    territoryPatchOnly = false,
  } = params;
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  const isRealisticAi = campaignDifficulty === 'REALISTIC' || aiAggressiveness === 'REALISTIC';

  // The dedicated daily wartime controller handles siege relief first. The
  // strategic AI must not issue an independent offensive while home is besieged.
  if (actorInAnyWar && ownedProvinces.some(prov => {
    const p = activeTerrs[prov.id];
    return p?.ownerId === actorId && p.siege && p.siege.attackerTroops > 0 &&
      isAtWar(wars, actorId, p.siege.attackerId);
  })) return null;

  // 3. Tactical War Offensives — Only attack when dispatched army can realistically win
  for (const prov of ownedProvinces) {
    const currentProv = activeTerrs[prov.id];
    if (!currentProv || currentProv.garrison < 4000) continue;

    const enemyCandidates = currentProv.neighbors
      .map((nId) => activeTerrs[nId])
      .filter(
        (nTerr): nTerr is Territory =>
          Boolean(nTerr) &&
          nTerr.ownerId !== actorId &&
          Boolean(isAtWar(wars, actorId, nTerr.ownerId))
      )
      .sort((a, b) => {
        const aScore =
          (a.isCapital ? -2500 : 0) +
          a.garrison +
          (a.buildings.fortress || 0) * 1400;
        const bScore =
          (b.isCapital ? -2500 : 0) +
          b.garrison +
          (b.buildings.fortress || 0) * 1400;
        return aScore - bScore;
      });

    const viableTarget = enemyCandidates.find((enemyTerr) => {
      const dispatchable = Math.round(currentProv.garrison * 0.65);
      const isHardTarget =
        enemyTerr.terrain === 'DAGLIK' || (enemyTerr.buildings.fortress || 0) >= 2;
      const terrainPenalty = isHardTarget
        ? isRealisticAi
          ? 1.18
          : 1.12
        : isRealisticAi
        ? 1.04
        : 0.88;
      return (
        dispatchable >= Math.max(1800, enemyTerr.garrison * terrainPenalty)
      );
    });

    if (viableTarget) {
      const sendRatio = 0.65;
      const sendTroops = Math.round(currentProv.garrison * sendRatio);
      const sendUnits = scaleUnitComp(currentProv.units, sendRatio);
      const nextSrcProv: Territory = {
        ...currentProv,
        garrison: currentProv.garrison - sendTroops,
        units: scaleUnitComp(currentProv.units, 1 - sendRatio),
      };
      return {
        updatedNations,
        updatedTerritories: territoryPatchOnly
          ? { [currentProv.id]: nextSrcProv }
          : { ...activeTerrs, [currentProv.id]: nextSrcProv },
        newMovement: {
          id: `ai_mv_${nextTick}_${currentProv.id}`,
          aiConsolidateOnArrival: 'all',
          ownerId: actorId,
          fromTerritoryId: currentProv.id,
          toTerritoryId: viableTarget.id,
          troops: sendTroops,
          units: sendUnits,
          progress: 0,
          isAttack: true,
        },
      };
    }
  }

  // 4. Multi-Province A* Reserve Redeployment & Pre-War Border Buildup
  if (ownedProvinces.length > 1) {
    const minInteriorThreshold =
      actorPersonality === 'CONQUEROR' || actorPersonality === 'REVANCHIST'
        ? 7000
        : 9500;
    const scoreBorderUrgency = (p: Territory): number => {
      let urgency = -p.garrison;
      for (const nId of p.neighbors) {
        const nb = activeTerrs[nId];
        if (!nb || nb.ownerId === actorId) continue;
        const nbRel = getOrCreateRelation(relations, actorId, nb.ownerId);
        if (actorInAnyWar && isAtWar(wars, actorId, nb.ownerId)) urgency += 22000;
        if (nb.coreOwnerId === actorId) urgency += 14000;
        if (nbRel.score <= -20) urgency += 9000;
        if (nations[nb.ownerId]?.aggressiveExpansion >= 45) urgency += 7500;
      }
      return urgency;
    };

    const frontlineTargets = ownedProvinces
      .filter((p) =>
        p.neighbors.some((nId) => {
          const nb = activeTerrs[nId];
          if (!nb || nb.ownerId === actorId) return false;
          return actorInAnyWar
            ? Boolean(isAtWar(wars, actorId, nb.ownerId))
            : true;
        })
      )
      .sort((a, b) => scoreBorderUrgency(b) - scoreBorderUrgency(a));

    const destFront = frontlineTargets[0];
    const destUrgency = destFront ? scoreBorderUrgency(destFront) : -Infinity;
    const shouldStageToFront =
      Boolean(destFront) &&
      (actorInAnyWar || destUrgency > 0 || (destFront.garrison || 0) < 3500);
    const interiorRichProv =
      shouldStageToFront
        ? ownedProvinces.find(
            (p) =>
              (activeTerrs[p.id]?.garrison || 0) >= minInteriorThreshold &&
              p.neighbors.every((nId) => activeTerrs[nId]?.ownerId === actorId)
          ) ||
          (destFront && destFront.garrison < 6500
            ? ownedProvinces.find(
                (p) =>
                  p.id !== destFront.id &&
                  (activeTerrs[p.id]?.garrison || 0) >= 7500
              )
            : undefined)
        : undefined;

    if (interiorRichProv && destFront && interiorRichProv.id !== destFront.id) {
      const route = findArmyRouteAStar({
        fromId: interiorRichProv.id,
        toId: destFront.id,
        moverNationId: actorId,
        territories: activeTerrs,
        nations: updatedNations || nations,
        relations,
        wars,
      });

      if (route.reachable && route.hops.length >= 1) {
        const srcCurr = activeTerrs[interiorRichProv.id];
        const safeInterior = !srcCurr.isCapital && srcCurr.neighbors.every((id) => activeTerrs[id]?.ownerId === actorId);
        const moveRatio = safeInterior && countAiLandArmies(actorId, ownedProvinces) >= AI_ARMY_SOFT_TARGET ? 1 : 0.42;
        const moveTroops = Math.round(srcCurr.garrison * moveRatio);
        const bordersPlayerHostilely =
          !actorInAnyWar &&
          destFront.neighbors.some((nId) => {
            const nb = activeTerrs[nId];
            if (!nb || nb.ownerId !== playerNationId) return false;
            const relToPlayer = getOrCreateRelation(
              relations,
              actorId,
              playerNationId
            );
            return (
              !relToPlayer.isAllied &&
              !relToPlayer.hasNonAggression &&
              (relToPlayer.score <= -15 ||
                actorPersonality === 'REVANCHIST' ||
                (nations[playerNationId]?.aggressiveExpansion ?? 0) >= 45)
            );
          });

        const nextSrcCurr: Territory = {
          ...srcCurr,
          garrison: srcCurr.garrison - moveTroops,
          units: scaleUnitComp(srcCurr.units, 1 - moveRatio),
        };
        return {
          updatedNations,
          updatedTerritories: territoryPatchOnly
            ? { [srcCurr.id]: nextSrcCurr }
            : { ...activeTerrs, [srcCurr.id]: nextSrcCurr },
          newMovement: {
            id: `ai_buildup_${nextTick}_${srcCurr.id}`,
            ownerId: actorId,
            fromTerritoryId: interiorRichProv.id,
            toTerritoryId: route.hops[0],
            finalDestinationId: destFront.id,
            routeQueue: route.hops.slice(1),
            troops: moveTroops,
            units: scaleUnitComp(srcCurr.units, moveRatio),
            aiConsolidateOnArrival: 'all',
            progress: 0,
            isAttack: false,
          },
          ...(bordersPlayerHostilely
            ? {
                playerAlert: `SINIR YIĞINAĞI: ${actorNation.name} (${personalityMeta.shortLabel}), ${destFront.name} sınırımıza ${moveTroops.toLocaleString('tr-TR')} asker kaydırıyor!`,
                newsItem: {
                  title: `Sınır Yığınağı: ${actorNation.name}`,
                  description: `${actorNation.name} orduları sınırımızdaki ${destFront.name} hattına takviye yığıyor. Diplomasi veya sınır savunması hazırlayın.`,
                  type: 'COALITION' as const,
                },
              }
            : {}),
        };
      }
    }
  }

  return null;
}

/**
 * Weekly AI domestic Council/Divan progression:
 * Allows peacetime AI states with surplus Gold, Legacy, and Research Points to
 * hire & promote Court Advisors across all 4 slots and enact State Reforms.
 */
export function applyAiAdvisorsAndReforms(params: {
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  playerNationId: string;
  humanNationIdSet?: Set<string>;
  tick: number;
  gameMode: GameModeId;
}): boolean {
  const {
    nations,
    wars,
    playerNationId,
    humanNationIdSet,
    tick,
    gameMode,
  } = params;
  const atWarSet = new Set<string>();
  for (const w of wars) {
    atWarSet.add(w.attackerId);
    atWarSet.add(w.defenderId);
    w.attackers.forEach((id) => atWarSet.add(id));
    w.defenders.forEach((id) => atWarSet.add(id));
  }

  const modeReforms = getReformsForMode(gameMode);
  let anyChanged = false;

  for (const nId in nations) {
    const nation = nations[nId];
    if (
      !nation ||
      nation.isEliminated ||
      nId === playerNationId ||
      humanNationIdSet?.has(nId) ||
      atWarSet.has(nId)
    ) {
      continue;
    }

    let nextNation = nation;
    let changedThisNation = false;

    // 1. Court Advisors: hire into empty slots first, then promote when wealthy
    const availLegacy = getNationLegacyPoints(nextNation);
    const hireCost = computeAdvisorHireCost(nextNation);
    const emptySlot = ADVISOR_SLOTS.find((slot) => !nextNation.advisors?.[slot]);

    if (
      emptySlot &&
      nextNation.treasury >= hireCost.goldCost + 650 &&
      availLegacy >= hireCost.legacyCost + 14
    ) {
      const candidates = generateAdvisorCandidates({
        nation: nextNation,
        slot: emptySlot,
        tick,
        gameMode,
      });
      if (candidates[0]) {
        const maxSkill = getMaxAdvisorSkillForNation(nextNation);
        nextNation = {
          ...nextNation,
          treasury: Math.round(nextNation.treasury - hireCost.goldCost),
          legacyPoints: Number(
            (availLegacy - hireCost.legacyCost).toFixed(2)
          ),
          advisors: {
            ...(nextNation.advisors || {}),
            [emptySlot]: { ...candidates[0], maxSkill },
          },
        };
        changedThisNation = true;
      }
    } else {
      const maxSkill = getMaxAdvisorSkillForNation(nextNation);
      const promotableSlot = ADVISOR_SLOTS.find((slot) => {
        const adv = nextNation.advisors?.[slot];
        return adv && adv.skillLevel < maxSkill;
      });
      if (promotableSlot) {
        const curAdv = nextNation.advisors![promotableSlot]!;
        const promoCost = computeAdvisorPromoteCost(curAdv, nextNation);
        const curLegacy = getNationLegacyPoints(nextNation);
        if (
          nextNation.treasury >= promoCost.goldCost + 1100 &&
          curLegacy >= promoCost.legacyCost + 20
        ) {
          nextNation = {
            ...nextNation,
            treasury: Math.round(nextNation.treasury - promoCost.goldCost),
            legacyPoints: Number(
              (curLegacy - promoCost.legacyCost).toFixed(2)
            ),
            advisors: {
              ...(nextNation.advisors || {}),
              [promotableSlot]: {
                ...curAdv,
                skillLevel: curAdv.skillLevel + 1,
                maxSkill,
              },
            },
          };
          changedThisNation = true;
        }
      }
    }

    // 2. State Reforms: enact when surplus treasury & research points are available
    const enacted = nextNation.enactedReforms || [];
    if (enacted.length < modeReforms.length && nextNation.treasury >= 1700) {
      const reformPriority: Record<string, number> = {
        ref_imperial_diplomacy: (nextNation.aggressiveExpansion || 0) >= 28 ? 0 : 5,
        ref_welfare_state:
          (nextNation.stability || 70) < 70 ||
          nextNation.aiPersonality === 'DEFENDER'
            ? 0
            : 2,
        ref_free_trade_zones: nextNation.aiPersonality === 'MERCHANT' ? 0 : 1,
        ref_professional_army:
          nextNation.aiPersonality === 'CONQUEROR' ||
          nextNation.aiPersonality === 'REVANCHIST'
            ? 0
            : 2,
        ref_national_defense_industry:
          nextNation.aiPersonality === 'CONQUEROR' ||
          nextNation.aiPersonality === 'REVANCHIST'
            ? 1
            : 3,
        ref_central_bank: (nextNation.inflation || 0) >= 6 ? 0 : 4,
      };
      const candidateReform = [...modeReforms]
        .filter((r) => !enacted.includes(r.id))
        .sort(
          (a, b) =>
            (reformPriority[a.id] ?? 3) - (reformPriority[b.id] ?? 3) ||
            a.costResearch - b.costResearch
        )[0];

      if (
        candidateReform &&
        nextNation.treasury >= candidateReform.costGold + 700 &&
        (nextNation.researchPoints || 0) >= candidateReform.costResearch
      ) {
        nextNation = {
          ...nextNation,
          treasury: Math.round(nextNation.treasury - candidateReform.costGold),
          researchPoints: Number(
            ((nextNation.researchPoints || 0) - candidateReform.costResearch).toFixed(1)
          ),
          enactedReforms: [...enacted, candidateReform.id],
          stability:
            candidateReform.id === 'ref_welfare_state'
              ? Math.min(100, (nextNation.stability || 70) + 12)
              : nextNation.stability,
          aggressiveExpansion:
            candidateReform.id === 'ref_imperial_diplomacy'
              ? Math.max(0, (nextNation.aggressiveExpansion || 0) - 15)
              : nextNation.aggressiveExpansion,
        };
        changedThisNation = true;
      }
    }

    if (changedThisNation) {
      nations[nId] = nextNation;
      anyChanged = true;
    }
  }

  return anyChanged;
}
