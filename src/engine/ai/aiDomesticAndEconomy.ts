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
  computeNationLegacyBreakdown,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getCivilizationLegacyTier,
  getNationLegacyPoints,
  unlockCivilizationLegacyTier,
} from '../civilizationLegacyEngine';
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
    actorPersonality,
    tick = 0,
  } = params;

  let actorNation = params.actorNation;
  let updatedNations: Record<string, Nation> | undefined;
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  const isMasterAiDifficulty =
    aiAggressiveness === 'AGGRESSIVE' || aiAggressiveness === 'CHAOS';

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
      'IMPERIAL_DOCTRINE',
      'ARMY_TRADITION',
      'EFFICIENT_INFRASTRUCTURE',
      'CONQUEST_CLAIMS',
      'EFFICIENT_TAXATION',
      'UNIFIED_BUREAUCRACY',
    ],
    REVANCHIST: [
      'IMPERIAL_DOCTRINE',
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
      'EFFICIENT_TAXATION',
      'CENTRALIZED_COMMAND',
      'IMPERIAL_PROSPERITY',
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
  actorPersonality: AiPersonality;
  actorInAnyWar: boolean;
  precomputedBlockadedIds?: Set<string>;
  precomputedTotalActiveTroops?: number;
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
    actorPersonality,
    actorInAnyWar,
    precomputedBlockadedIds,
    precomputedTotalActiveTroops,
  } = params;

  let actorNation = params.actorNation;
  let updatedNations = params.updatedNations;
  let updatedTerritories: Record<string, Territory> | undefined;
  const isMasterAiDifficulty =
    aiAggressiveness === 'AGGRESSIVE' || aiAggressiveness === 'CHAOS';

  const highUnrestProv = ownedProvinces
    .filter((p) => p.unrest >= 55 || p.coreOwnerId !== actorId)
    .sort((a, b) => b.unrest - a.unrest)[0];

  if (
    highUnrestProv &&
    highUnrestProv.unrest >= 55 &&
    actorNation.treasury >= 550
  ) {
    actorNation = {
      ...actorNation,
      treasury: actorNation.treasury - 350,
    };
    updatedNations = {
      ...(updatedNations || nations),
      [actorId]: actorNation,
    };
    updatedTerritories = {
      ...territories,
      [highUnrestProv.id]: {
        ...highUnrestProv,
        coreOwnerId: actorId,
        unrest: Math.max(5, highUnrestProv.unrest - 26),
      },
    };
    return { actorNation, updatedNations, updatedTerritories };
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

  // Personality-calibrated balance between peacetime economy/development and military buildup
  const preferEconByPersonality = isMasterAiDifficulty
    ? stepIndex % 3 !== 2
    : actorPersonality === 'MERCHANT'
    ? stepIndex % 3 !== 2
    : actorPersonality === 'DEFENDER'
    ? stepIndex % 2 === 0
    : stepIndex % 3 === 0;
  const preferEconTurn =
    !actorInAnyWar &&
    actorNation.treasury >= (isMasterAiDifficulty ? 620 : 760) &&
    (!weakestBorder ||
      weakestBorder.garrison >= 8500 ||
      actorNation.manpower < 14000) &&
    (preferEconByPersonality || !hasThreatenedBorder);

  if (preferEconTurn) {
    const straitShoreSet = STRATEGIC_STRAIT_SHORE_SET;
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
    const needsNationalSupplyExpansion =
      aiNationalSupply.utilizationRatio >= 0.88;
    const supplyBuildCandidate = needsNationalSupplyExpansion
      ? ownedProvinces.find(
          (p) =>
            (!p.constructionQueue || p.constructionQueue.length === 0) &&
            ((p.buildings.supplyDepot || 0) < 4 || (p.buildings.granary || 0) < 4)
        )
      : undefined;
    const lowManpower = actorNation.manpower < 18000;
    const behindInTech =
      actorNation.unlockedTechs.length < (isMasterAiDifficulty ? 6 : 3);
    const highInflation = (actorNation.inflation || 0) >= 6;
    const hasSci1 = actorNation.unlockedTechs.includes('sci_1');
    const hasSci2 = actorNation.unlockedTechs.includes('sci_2');
    const hasSci3 = actorNation.unlockedTechs.includes('sci_3');
    const hasAdm1 = actorNation.unlockedTechs.includes('adm_1');

    let chosenBuilding: BuildingType | undefined;
    let econTarget: Territory | undefined;

    const capitalProv = ownedProvinces.find(
      (p) => p.isCapital || p.id === actorNation.capitalTerritoryId
    );
    const idleProvinces = ownedProvinces.filter(
      (p) => !p.constructionQueue || p.constructionQueue.length === 0
    );
    const legBreakdown = computeNationLegacyBreakdown(actorNation, ownedProvinces);
    const desiredMonthlyLegacy =
      ownedProvinces.length >= 20 ? 11.5 : ownedProvinces.length >= 8 ? 7.0 : 4.2;
    const needsMoreLegacyIncome =
      legBreakdown.monthlyLegacyGain < desiredMonthlyLegacy ||
      getNationLegacyPoints(actorNation) < 14;

    if (
      supplyBuildCandidate &&
      (!supplyBuildCandidate.constructionQueue ||
        supplyBuildCandidate.constructionQueue.length === 0)
    ) {
      econTarget = supplyBuildCandidate;
      chosenBuilding =
        (supplyBuildCandidate.buildings.supplyDepot || 0) <=
        (supplyBuildCandidate.buildings.granary || 0)
          ? 'supplyDepot'
          : 'granary';
    } else if (
      needsMoreLegacyIncome &&
      capitalProv &&
      (!capitalProv.constructionQueue ||
        capitalProv.constructionQueue.length === 0) &&
      ((hasSci1 && (capitalProv.buildings.nationalMuseum || 0) < 2) ||
        (hasAdm1 && (capitalProv.buildings.capitalPalace || 0) < 3) ||
        (capitalProv.buildings.monument || 0) < 2)
    ) {
      econTarget = capitalProv;
      if ((capitalProv.buildings.monument || 0) < 1) {
        chosenBuilding = 'monument';
      } else if (
        hasSci1 &&
        (capitalProv.buildings.nationalMuseum || 0) < 2 &&
        actorNation.treasury >= 760
      ) {
        chosenBuilding = 'nationalMuseum';
      } else if (hasAdm1 && (capitalProv.buildings.capitalPalace || 0) < 3) {
        chosenBuilding = 'capitalPalace';
      } else {
        chosenBuilding = 'monument';
      }
    } else if (
      needsMoreLegacyIncome &&
      idleProvinces.some((p) => !p.isDistrict && (p.buildings.monument || 0) < 2)
    ) {
      econTarget = idleProvinces
        .filter((p) => !p.isDistrict && (p.buildings.monument || 0) < 2)
        .sort((a, b) => b.baseGdp - a.baseGdp)[0];
      chosenBuilding =
        econTarget &&
        hasSci1 &&
        econTarget.baseGdp >= 75 &&
        (econTarget.buildings.nationalMuseum || 0) < 1 &&
        actorNation.treasury >= 840
          ? 'nationalMuseum'
          : 'monument';
    } else if (
      capitalProv &&
      (!capitalProv.constructionQueue ||
        capitalProv.constructionQueue.length === 0) &&
      hasAdm1 &&
      (capitalProv.buildings.capitalPalace || 0) < 3 &&
      stepIndex % 2 === 0
    ) {
      econTarget = capitalProv;
      chosenBuilding = 'capitalPalace';
    } else if (
      (hasThreatenedBorder || actorPersonality === 'DEFENDER') &&
      weakestBorder &&
      (!weakestBorder.constructionQueue ||
        weakestBorder.constructionQueue.length === 0) &&
      (weakestBorder.buildings.fortress || 0) < 4
    ) {
      econTarget = weakestBorder;
      chosenBuilding = 'fortress';
    } else if (lowManpower && idleProvinces.length > 0) {
      econTarget =
        idleProvinces.find(
          (p) =>
            (p.buildings.barracks || 0) < 4 || (p.buildings.granary || 0) < 3
        ) || idleProvinces[0];
      chosenBuilding =
        econTarget &&
        (econTarget.buildings.granary || 0) <
          (econTarget.buildings.barracks || 0)
          ? 'granary'
          : 'barracks';
    } else if (highInflation && idleProvinces.length > 0) {
      econTarget =
        idleProvinces.find(
          (p) => p.isCapital && (p.buildings.mint || 0) < 4
        ) || [...idleProvinces].sort((a, b) => b.baseGdp - a.baseGdp)[0];
      chosenBuilding = 'mint';
    } else if (idleProvinces.length > 0) {
      const rankedByDev = [...idleProvinces].sort((a, b) => {
        const devA = calculateProvinceDevelopment(a, actorNation);
        const devB = calculateProvinceDevelopment(b, actorNation);
        return (
          devB.effectiveResourceValue +
          devB.developmentScore -
          (devA.effectiveResourceValue + devA.developmentScore)
        );
      });
      econTarget =
        (actorPersonality === 'MERCHANT'
          ? idleProvinces.find(
              (p) =>
                isTerritoryCoastal(p) &&
                ((p.buildings.shipyard || 0) < 4 ||
                  (p.buildings.tradeHub || 0) < 4)
            )
          : undefined) ||
        idleProvinces.find(
          (p) =>
            straitShoreSet.has(p.id) &&
            ((p.buildings.tradeHub || 0) < 4 ||
              (p.buildings.shipyard || 0) < 3)
        ) ||
        rankedByDev[0];

      if (econTarget) {
        const isStraitProv = straitShoreSet.has(econTarget.id);
        const isCoastalProv = isTerritoryCoastal(econTarget);
        const isCapProv =
          Boolean(econTarget.isCapital) ||
          econTarget.id === actorNation.capitalTerritoryId;
        const candidateBuildings: BuildingType[] =
          actorPersonality === 'MERCHANT'
            ? isCoastalProv
              ? [
                  'shipyard',
                  'tradeHub',
                  'mint',
                  'factory',
                  'highSchool',
                  'school',
                  'university',
                  'granary',
                ]
              : [
                  'tradeHub',
                  'factory',
                  'mint',
                  'highSchool',
                  'school',
                  'university',
                  'granary',
                  'supplyDepot',
                ]
            : actorPersonality === 'CONQUEROR' ||
              actorPersonality === 'REVANCHIST'
            ? [
                'factory',
                'barracks',
                'school',
                'highSchool',
                'university',
                'supplyDepot',
                'fortress',
                'granary',
                'shipyard',
                'mint',
              ]
            : actorPersonality === 'DEFENDER'
            ? [
                'fortress',
                'factory',
                'school',
                'highSchool',
                'granary',
                'supplyDepot',
                'mint',
                'university',
                'shipyard',
              ]
            : isStraitProv
            ? [
                'shipyard',
                'tradeHub',
                'fortress',
                'factory',
                'mint',
                'highSchool',
                'university',
              ]
            : behindInTech
            ? [
                'school',
                'highSchool',
                'university',
                'factory',
                'mint',
                'tradeHub',
                'granary',
                'barracks',
              ]
            : [
                'factory',
                'tradeHub',
                'school',
                'highSchool',
                'university',
                'observatory',
                'courthouse',
                'mint',
                'granary',
                'barracks',
                'armyHearth',
                'roadNetwork',
                'fortress',
              ];
        const maxUniLvl =
          (econTarget.baseGdp || 40) >= 130 || ownedProvinces.length >= 4
            ? 5
            : 2;
        chosenBuilding = candidateBuildings.find(
          (bKey) =>
            (econTarget!.buildings[bKey] || 0) <
              (bKey === 'university' ? maxUniLvl : 5) &&
            computeBuildingLegacyCost(
              bKey,
              econTarget!.buildings[bKey] || 0
            ) <= getNationLegacyPoints(actorNation) &&
            (bKey !== 'shipyard' || isCoastalProv) &&
            (bKey !== 'capitalPalace' || (isCapProv && hasAdm1)) &&
            (bKey !== 'school' || hasSci1) &&
            (bKey !== 'highSchool' || hasSci2) &&
            (bKey !== 'university' || hasSci3) &&
            (bKey !== 'observatory' || hasSci3)
        );
        // If Legacy points are currently insufficient for Lv.2+ buildings, build a Monument/Museum first!
        if (!chosenBuilding) {
          if ((econTarget.buildings.monument || 0) < 3) {
            chosenBuilding = 'monument';
          } else if (
            hasSci1 &&
            econTarget.baseGdp >= 70 &&
            (econTarget.buildings.nationalMuseum || 0) < 2
          ) {
            chosenBuilding = 'nationalMuseum';
          }
        }
      }
    }

    const legMods = computeCivilizationLegacyModifiers(actorNation);

    if (
      econTarget &&
      chosenBuilding &&
      (!econTarget.constructionQueue || econTarget.constructionQueue.length === 0) &&
      (chosenBuilding !== 'shipyard' || isTerritoryCoastal(econTarget))
    ) {
      const bDef = BUILDINGS.find((b) => b.id === chosenBuilding);
      const maxLvl = bDef?.maxLevel ?? 5;
      const currentLvl = econTarget.buildings[chosenBuilding] || 0;
      const legacyCost = computeBuildingLegacyCost(chosenBuilding, currentLvl);
      const availLegacy = getNationLegacyPoints(actorNation);
      const baseCost = bDef?.baseCost ?? 380;
      const upgradeCost = Math.round(
        baseCost * Math.pow(1.35, currentLvl) * legMods.buildCostMult
      );
      const totalBuiltInTarget = Object.values(econTarget.buildings || {}).reduce(
        (sum, v) => sum + (v || 0),
        0
      );
      if (
        currentLvl < maxLvl &&
        actorNation.treasury >= upgradeCost + 220 &&
        availLegacy >= legacyCost
      ) {
        actorNation = {
          ...actorNation,
          treasury: actorNation.treasury - upgradeCost,
          ...(legacyCost > 0
            ? { legacyPoints: Number((availLegacy - legacyCost).toFixed(2)) }
            : {}),
        };
        updatedNations = {
          ...(updatedNations || nations),
          [actorId]: actorNation,
        };
        const isScienceBuilding =
          chosenBuilding === 'school' ||
          chosenBuilding === 'highSchool' ||
          chosenBuilding === 'university' ||
          chosenBuilding === 'observatory';
        // Starter economic/defense Level-1 building on an undeveloped province finishes immediately;
        // all higher tiers and all science buildings enter the multi-month constructionQueue just like the player!
        if (!isScienceBuilding && currentLvl === 0 && totalBuiltInTarget === 0) {
          updatedTerritories = {
            ...territories,
            [econTarget.id]: {
              ...econTarget,
              baseGdp:
                chosenBuilding === 'factory' ||
                chosenBuilding === 'tradeHub' ||
                chosenBuilding === 'shipyard'
                  ? econTarget.baseGdp + 5
                  : econTarget.baseGdp,
              buildings: {
                ...econTarget.buildings,
                [chosenBuilding]: currentLvl + 1,
              },
            },
          };
        } else {
          const rawBuildDays = Math.max(
            110,
            (chosenBuilding === 'university' ? 205 : 145) + currentLvl * 60
          );
          const buildDays = Math.max(
            65,
            Math.round(rawBuildDays * legMods.buildDurationMult)
          );
          updatedTerritories = {
            ...territories,
            [econTarget.id]: {
              ...econTarget,
              constructionQueue: [
                {
                  id: `ai_bld_${actorId}_${nextTick}_${chosenBuilding}`,
                  building: chosenBuilding,
                  targetLevel: currentLvl + 1,
                  progressDays: 0,
                  totalDays: buildDays,
                  goldCost: upgradeCost,
                  gdpBonus:
                    chosenBuilding === 'factory' ||
                    chosenBuilding === 'tradeHub' ||
                    chosenBuilding === 'shipyard'
                      ? 4
                      : undefined,
                },
              ],
            },
          };
        }

        // Major powers (>= 16 provinces) with rich treasuries & Legacy infrastructure can run a 2nd concurrent construction project!
        if (
          ownedProvinces.length >= 16 &&
          actorNation.treasury >= 1500 &&
          idleProvinces.length >= 2
        ) {
          const secondTarget = idleProvinces
            .filter((p) => p.id !== econTarget!.id && !p.isDistrict)
            .sort((a, b) => b.baseGdp - a.baseGdp)[0];
          if (secondTarget) {
            const secBld: BuildingType =
              (secondTarget.buildings.monument || 0) < 1 &&
              needsMoreLegacyIncome
                ? 'monument'
                : (secondTarget.buildings.factory || 0) < 3 &&
                  computeBuildingLegacyCost(
                    'factory',
                    secondTarget.buildings.factory || 0
                  ) <= getNationLegacyPoints(actorNation)
                ? 'factory'
                : 'monument';
            const secBDef = BUILDINGS.find((b) => b.id === secBld);
            const secMaxLvl = secBDef?.maxLevel ?? 5;
            const secCurLvl = secondTarget.buildings[secBld] || 0;
            const secLegCost = computeBuildingLegacyCost(secBld, secCurLvl);
            const secGoldCost = Math.round(
              (secBDef?.baseCost ?? 380) *
                Math.pow(1.35, secCurLvl) *
                legMods.buildCostMult
            );
            if (
              secCurLvl < secMaxLvl &&
              actorNation.treasury >= secGoldCost + 500 &&
              getNationLegacyPoints(actorNation) >= secLegCost
            ) {
              const secDays = Math.max(
                65,
                Math.round((135 + secCurLvl * 55) * legMods.buildDurationMult)
              );
              actorNation = {
                ...actorNation,
                treasury: actorNation.treasury - secGoldCost,
                ...(secLegCost > 0
                  ? {
                      legacyPoints: Number(
                        (getNationLegacyPoints(actorNation) - secLegCost).toFixed(2)
                      ),
                    }
                  : {}),
              };
              updatedNations = {
                ...(updatedNations || nations),
                [actorId]: actorNation,
              };
              const baseTerrMap = updatedTerritories || territories;
              updatedTerritories = {
                ...baseTerrMap,
                [secondTarget.id]: {
                  ...secondTarget,
                  constructionQueue: [
                    {
                      id: `ai_bld2_${actorId}_${nextTick}_${secBld}`,
                      building: secBld,
                      targetLevel: secCurLvl + 1,
                      progressDays: 0,
                      totalDays: secDays,
                      goldCost: secGoldCost,
                      gdpBonus: secBld === 'factory' ? 4 : undefined,
                    },
                  ],
                },
              };
            }
          }
        }
      }
    }

    // Surplus AoH3 Province Economy Investment ("Invest in Economy") for wealthy peacetime AI (capital first, then richest eligible province)
    if (
      ownedProvinces.length > 0 &&
      actorNation.treasury >= 1750 &&
      getNationLegacyPoints(actorNation) >= 20
    ) {
      const baseTerrMap = updatedTerritories || territories;
      const investCandidates: Territory[] = [];
      if (capitalProv) {
        investCandidates.push(baseTerrMap[capitalProv.id] || capitalProv);
      }
      const secondaryRich = [...ownedProvinces]
        .filter((p) => !capitalProv || p.id !== capitalProv.id)
        .sort((a, b) => (b.baseGdp || 0) - (a.baseGdp || 0));
      for (const p of secondaryRich.slice(0, 6)) {
        investCandidates.push(baseTerrMap[p.id] || p);
      }

      for (const candidateProv of investCandidates) {
        const invInfo = computeInvestInProvinceEconomyCost(
          candidateProv,
          actorNation
        );
        if (
          invInfo.currentInvested < invInfo.maxCap &&
          actorNation.treasury >= invInfo.goldCost + 650 &&
          getNationLegacyPoints(actorNation) >= invInfo.legacyCost + 10
        ) {
          const nextInv = Math.min(
            invInfo.maxCap,
            invInfo.currentInvested + invInfo.gainGdp
          );
          const delta = Math.max(1, nextInv - invInfo.currentInvested);
          actorNation = {
            ...actorNation,
            treasury: actorNation.treasury - invInfo.goldCost,
            legacyPoints: Number(
              (getNationLegacyPoints(actorNation) - invInfo.legacyCost).toFixed(2)
            ),
          };
          updatedNations = { ...(updatedNations || nations), [actorId]: actorNation };
          updatedTerritories = {
            ...baseTerrMap,
            [candidateProv.id]: {
              ...candidateProv,
              baseGdp: (candidateProv.baseGdp || 20) + delta,
              economyInvested: nextInv,
            },
          };
          break;
        }
      }
    }

    return { actorNation, updatedNations, updatedTerritories };
  }

  // Peacetime border garrison recruitment only (wartime mobilization is handled exclusively by aiWartimeOperations to prevent double-spawning)
  const aiSupplyCheck = computeNationalSupplyCapacity({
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
    const targetProv = [weakestBorder, ...ownedProvinces].find(
      (p) =>
        p &&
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
        updatedTerritories = {
          ...(updatedTerritories || territories),
          [targetProv.id]: {
            ...targetProv,
            recruitmentQueue: [
              ...(targetProv.recruitmentQueue || []),
              queuedItem,
            ],
          },
        };
      }
    }
  }

  return { actorNation, updatedNations, updatedTerritories };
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
  } = params;
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];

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
      const terrainPenalty =
        enemyTerr.terrain === 'DAGLIK' || (enemyTerr.buildings.fortress || 0) >= 2
          ? 1.12
          : 0.88;
      return (
        dispatchable >= Math.max(1800, enemyTerr.garrison * terrainPenalty)
      );
    });

    if (viableTarget) {
      const sendRatio = 0.65;
      const sendTroops = Math.round(currentProv.garrison * sendRatio);
      const sendUnits = scaleUnitComp(currentProv.units, sendRatio);
      return {
        updatedNations,
        updatedTerritories: {
          ...activeTerrs,
          [currentProv.id]: {
            ...currentProv,
            garrison: currentProv.garrison - sendTroops,
            units: scaleUnitComp(currentProv.units, 1 - sendRatio),
          },
        },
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
        const moveRatio = safeInterior && countAiLandArmies(actorId, Object.values(activeTerrs)) >= AI_ARMY_SOFT_TARGET ? 1 : 0.42;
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

        return {
          updatedNations,
          updatedTerritories: {
            ...activeTerrs,
            [srcCurr.id]: {
              ...srcCurr,
              garrison: srcCurr.garrison - moveTroops,
              units: scaleUnitComp(srcCurr.units, 1 - moveRatio),
            },
          },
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
