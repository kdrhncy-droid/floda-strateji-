import type { ActiveResearchProject, Territory } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import { REBEL_DISPLAY_NAME } from '../core/rebelHelpers';
import { evaluateRebelSuppressionAi } from '../ai/rebelSuppressionAi';
import { evaluateWeeklyUnrestAndRebellions } from '../aiAndRebellionEngine';
import {
  evaluateAntiHegemonCoalitions,
  evaluateWeeklySupplyAndSeasonAttrition,
  getGameSeason,
  pruneDeadAlliances,
} from '../seasonSupplyAndAiProfile';
import { evaluateActiveStraits } from '../straitsAndTradeEngine';
import { runWeeklyStrategySystemsPass } from './weeklyStrategySystemsPass';
import { applyAiNationalInvestments } from '../ai/aiNationalInvestments';
import {
  computeCivilizationLegacyModifiers,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
  getNationLegacyPoints,
} from '../civilizationLegacyEngine';
import {
  applyAiTechAdvantageSpending,
  computeTechResearchCost,
  getTechCompletionAdvantageReward,
  isTechTooFarAheadForAi,
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
} from '../researchAndAdvantagesEngine';
import {
  getCampaignDifficultyProfile,
  getEarlyGameDifficultyMultiplier,
} from '../campaignDifficulty';
import { applyAiAdvisorsAndReforms } from '../ai/aiDomesticAndEconomy';
import { areTechPrerequisitesMet } from '../techPrerequisiteUtils';
import {
  computeAiManpowerCap,
  computeAiDailyEconomyNet,
  computeAiWeeklyEconomyNet,
} from '../ai/aiEconomyBalance';
import { computeNavalBlockadedTerritoryIds } from '../core/combatAndNavalCalc';
import { computeNationalSupplyCapacity } from '../nationalSupplyEngine';
import { getRealisticGeopoliticsModifiers } from '../realisticGeopolitics';
import type { TickContext } from './tickContext';
import { mergeProvinceArmiesInPlace } from '../core/separateArmiesHelpers';
import { isSimpleAiStack } from '../ai/armyConsolidation';
import {
  applyAiPopulationInvestments,
  applyAiProvinceEconomyInvestments,
  rebalanceAiPeacetimeBudget,
} from '../ai/aiInvestmentPriority';
import { applyAiLoanDecision, decideAiLoanAction } from '../ai/aiLoanBehaviour';
import {
  computeNationEnergyProfile,
  computeNationHospitalWarExhaustionFactor,
} from '../energyAndConstructionEngine';
import { REBELLIONS_ENABLED } from '../ai/rebellionEngine';
import { clampInflation, computeAiInflationRelief, computeDailyInflationDrift } from '../core/snowballBalance';
import { runAiAutonomousUnitDesignPass } from '../ai/aiUnitDesignEngine';
function getNationWeeklyBucket(nationId: string): number {
  let hash = 0;
  for (let i = 0; i < nationId.length; i++) hash = (hash * 31 + nationId.charCodeAt(i)) >>> 0;
  return hash % 7;
}
/** Staggered 7-day macro AI & world maintenance phase (spreads AI & weekly sub-passes across dayBucket 0..6). */
export function runWeeklyAiAndAttritionPhase(ctx: TickContext): void {
  const { nextTick, gameMode, playerNationId } = ctx;
  if (nextTick <= 0) return;
  const dayBucket = ((nextTick % 7) + 7) % 7;
  const allTerrsList = Object.values(ctx.nextTerritories);
  const aiGarrisonByOwner: Record<string, number> = {};
  const aiAllHeldByOwner: Record<string, Territory[]> = {};
  const aiOwnedByOwner: Record<string, Territory[]> = {};
  const aiCourthouseDiscountByOwner: Record<string, number> = {};
  const aiPalaceLevelsByOwner: Record<string, number> = {};
  for (const t of allTerrsList) {
    if (!t) continue;
    (aiAllHeldByOwner[t.ownerId] ??= []).push(t);
    if (t.stationedArmies && t.stationedArmies.length > 0) {
      for (const st of t.stationedArmies) {
        if (st && st.ownerId && st.troops > 0) {
          aiGarrisonByOwner[st.ownerId] = (aiGarrisonByOwner[st.ownerId] || 0) + st.troops;
        }
      }
    }
    if (t.rebelHeld) continue;
    aiGarrisonByOwner[t.ownerId] = (aiGarrisonByOwner[t.ownerId] || 0) + (t.garrison || 0);
    if (!t.isOccupied) {
      (aiOwnedByOwner[t.ownerId] ??= []).push(t);
      aiCourthouseDiscountByOwner[t.ownerId] =
        (aiCourthouseDiscountByOwner[t.ownerId] || 0) + Math.min(0.6, (t.buildings?.courthouse || 0) * 0.12);
      aiPalaceLevelsByOwner[t.ownerId] =
        (aiPalaceLevelsByOwner[t.ownerId] || 0) + (t.buildings?.capitalPalace || 0);
    }
  }
  for (const mv of ctx.nextMovements) {
    if (mv && mv.ownerId && mv.troops > 0) aiGarrisonByOwner[mv.ownerId] = (aiGarrisonByOwner[mv.ownerId] || 0) + mv.troops;
  }
  for (const fleet of ctx.nextSeaArmies) {
    if (fleet && fleet.ownerId && fleet.troops > 0) aiGarrisonByOwner[fleet.ownerId] = (aiGarrisonByOwner[fleet.ownerId] || 0) + fleet.troops;
  }
  const weeklyBlockadedPortIds =
    ctx.nextWars.length > 0 && ctx.nextSeaArmies.length > 0
      ? computeNavalBlockadedTerritoryIds(ctx.nextTerritories, ctx.nextWars, ctx.nextSeaArmies)
      : new Set<string>();
  const weeklyStraitTollsByOwner: Record<string, number> = {};
  for (const st of evaluateActiveStraits(ctx.nextTerritories, ctx.nextWars)) {
    for (const [ownerId, share] of Object.entries(st.ownerTollShares)) {
      weeklyStraitTollsByOwner[ownerId] = (weeklyStraitTollsByOwner[ownerId] || 0) + share * 4;
    }
  }
  const activeWarCountByOwner: Record<string, number> = {};
  for (const w of ctx.nextWars) {
    for (const pId of new Set<string>([w.attackerId, w.defenderId, ...w.attackers, ...w.defenders])) {
      activeWarCountByOwner[pId] = (activeWarCountByOwner[pId] || 0) + 1;
    }
  }
  const vassalCountByOwner: Record<string, number> = {};
  for (const n of Object.values(ctx.nextNations)) {
    if (n && !n.isEliminated && n.vassalOf) {
      vassalCountByOwner[n.vassalOf] =
        (vassalCountByOwner[n.vassalOf] || 0) + 1;
    }
  }
  const diffProfile = getCampaignDifficultyProfile(ctx.campaignDifficulty);
  const aiDiffIncomeMult = getEarlyGameDifficultyMultiplier(
    diffProfile.aiEarlyIncomeMult,
    nextTick
  );
  const aiDiffManpowerMult = getEarlyGameDifficultyMultiplier(
    diffProfile.aiEarlyManpowerMult,
    nextTick
  );
  const modeTechTree = getTechTreeForMode(gameMode);
  // AI hazine akışı da oyuncu gibi her gün işler. Haftalık parity hesabı 7'ye
  // bölünür; küsurat alanı sayesinde 30 günlük toplam gelir yuvarlamada kaybolmaz.
  const cachedDailyProfiles = new Map<string, {
    crime: ReturnType<typeof computeNationCrimeProfile>;
    advMods: ReturnType<typeof computeTechAdvantageModifiers>;
    legMods: ReturnType<typeof computeCivilizationLegacyModifiers>;
    supply: ReturnType<typeof computeNationalSupplyCapacity>;
  }>();
  for (const nId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nId)) continue;
    const ai = ctx.nextNations[nId];
    if (!ai || ai.isEliminated) continue;
    const ownedTerrs = aiOwnedByOwner[nId] || [];
    const aiWarCount = activeWarCountByOwner[nId] || 0;
    const aiCrime = computeNationCrimeProfile(ai, ownedTerrs);
    const aiAdvMods = computeTechAdvantageModifiers(ai);
    const aiLegMods = computeCivilizationLegacyModifiers(ai);
    const aiSupplyProfile = computeNationalSupplyCapacity({
      nation: ai, territories: ctx.nextTerritories, nations: ctx.nextNations,
      relations: ctx.nextRelations, wars: ctx.nextWars, seaArmies: ctx.nextSeaArmies,
      movements: ctx.nextMovements, totalActiveTroops: aiGarrisonByOwner[nId] || 0,
      precomputedBlockadedIds: weeklyBlockadedPortIds, precomputedOwnedProvs: aiAllHeldByOwner[nId] || [],
      gameMode: ctx.gameMode,
    });
    if (getNationWeeklyBucket(nId) === dayBucket) {
      cachedDailyProfiles.set(nId, { crime: aiCrime, advMods: aiAdvMods, legMods: aiLegMods, supply: aiSupplyProfile });
    }
    const dailyNet = computeAiDailyEconomyNet({
      nation: ai, ownedTerrs, totalAiGarrison: aiGarrisonByOwner[nId] || 0,
      weeklyStraitTolls: weeklyStraitTollsByOwner[nId] || 0, activeWarCount: aiWarCount,
      vassalCount: vassalCountByOwner[nId] || 0, courthouseDiscountSum: aiCourthouseDiscountByOwner[nId] || 0,
      capitalPalaceLevels: aiPalaceLevelsByOwner[nId] || 0, crimeEconomyMultiplier: aiCrime.economyMultiplier,
      advMods: aiAdvMods, legMods: aiLegMods, aiDiffIncomeMult,
      nationalSupplyProfile: aiSupplyProfile, gameMode: ctx.gameMode,
    });
    const carried = Number(ai.treasuryIncomeRemainder || 0);
    const rawDaily = dailyNet + carried;
    const delta = rawDaily >= 0 ? Math.floor(rawDaily) : Math.ceil(rawDaily);
    ctx.writeNation(nId, {
      ...ai,
      treasury: Math.max(0, ai.treasury + delta),
      treasuryIncomeRemainder: Number((rawDaily - delta).toFixed(4)),
    });
  }
  for (const nId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nId)) continue;
    if (getNationWeeklyBucket(nId) !== dayBucket) continue;
    const ai = ctx.nextNations[nId];
    if (!ai || ai.isEliminated) continue;
    const cached = cachedDailyProfiles.get(nId);
    const ownedTerrs = aiOwnedByOwner[nId] || [];
    const totalAiGarrison = aiGarrisonByOwner[nId] || 0;
    const weeklyStraitTolls = weeklyStraitTollsByOwner[nId] || 0;
    const aiWarCount = activeWarCountByOwner[nId] || 0;
    const aiAdvMods = cached?.advMods ?? computeTechAdvantageModifiers(ai);
    const aiLegMods = cached?.legMods ?? computeCivilizationLegacyModifiers(ai);
    const aiLegacyBreakdown = computeNationLegacyBreakdown(ai, ownedTerrs);
    const nextAiLegacyPoints = Math.min(5000, Number((getNationLegacyPoints(ai) + aiLegacyBreakdown.dailyLegacyGain * 7).toFixed(2)));
    const aiCrime = cached?.crime ?? computeNationCrimeProfile(ai, ownedTerrs);
    const aiSupplyProfile = cached?.supply ?? computeNationalSupplyCapacity({
      nation: ai, territories: ctx.nextTerritories, nations: ctx.nextNations,
      relations: ctx.nextRelations, wars: ctx.nextWars, seaArmies: ctx.nextSeaArmies,
      movements: ctx.nextMovements, totalActiveTroops: totalAiGarrison,
      precomputedBlockadedIds: weeklyBlockadedPortIds, precomputedOwnedProvs: aiAllHeldByOwner[nId] || [],
      gameMode: ctx.gameMode,
    });
    const econOut = computeAiWeeklyEconomyNet({
      nation: ai,
      ownedTerrs,
      totalAiGarrison,
      weeklyStraitTolls,
      activeWarCount: aiWarCount,
      vassalCount: vassalCountByOwner[nId] || 0,
      courthouseDiscountSum: aiCourthouseDiscountByOwner[nId] || 0,
      capitalPalaceLevels: aiPalaceLevelsByOwner[nId] || 0,
      crimeEconomyMultiplier: aiCrime.economyMultiplier,
      advMods: aiAdvMods,
      legMods: aiLegMods,
      aiDiffIncomeMult,
      nationalSupplyProfile: aiSupplyProfile,
      gameMode: ctx.gameMode,
    });
    // Günlük AI ekonomi geçişi yukarıda uygulandı; burada yalnızca haftalık
    // kredi kararı için güncel hazineyi kullan, geliri ikinci kez yazma.
    const nextAiTreasury = ai.treasury;
    // v1.7.19 — YZ kredi davranışı: savaşta hazine tükeniyorsa borçlanır,
    // barışta hazine rahatsa borcunu kapatır. Karar saf ve test edilebilir.
    const aiAnnualIncome = Math.round(econOut.grossWeeklyGain * 52);
    const aiWeeklyUpkeep =
      econOut.weeklyMilitaryUpkeep + econOut.weeklyInfrastructureUpkeep + econOut.weeklyInflationPenalty;
    const aiLoanDecision = decideAiLoanAction(
      { ...ai, treasury: nextAiTreasury },
      aiAnnualIncome,
      aiWeeklyUpkeep,
      aiWarCount > 0
    );
    const aiLoanOutcome = applyAiLoanDecision(
      { ...ai, treasury: nextAiTreasury },
      aiLoanDecision,
      aiAnnualIncome
    );
    // Investment-based & capped monthly research parity for every AI nation
    const aiResearchProfile = calculateNationResearchProfile({
      nation: ai,
      territories: ctx.nextTerritories,
      pregroupedOwnedTerritories: aiOwnedByOwner[nId] || [],
      gameMode,
      tick: nextTick,
      campaignDifficulty: ctx.campaignDifficulty,
      isPlayer: false,
    });
    const aiEnergyProfile = computeNationEnergyProfile(ai, ownedTerrs);
    const weeklyAiResearch = Number(
      (aiResearchProfile.dailyResearch * aiEnergyProfile.researchMultiplier * 7).toFixed(2)
    );
    let aiActiveProj: ActiveResearchProject | null = ai.activeResearch
      ? { ...ai.activeResearch }
      : null;
    const aiUnlocked = [...(ai.unlockedTechs || [])];
    const aiResearchProgressByTech = { ...(ai.researchProgressByTech ?? {}) };
    let aiTechAdvantagePoints = ai.techAdvantagePoints ?? 0;
    let aiUnlockedNewTech = false;
    if (aiActiveProj) {
      const aiTechDef = modeTechTree.find(
        (t) => t.id === aiActiveProj!.techId
      );
      if (aiTechDef) {
        const liveAiAot = computeTechResearchCost({
          tech: aiTechDef,
          tick: nextTick,
          gameMode,
          unlockedTechs: aiUnlocked,
          techTree: modeTechTree,
        });
        aiActiveProj.totalCost = Math.min(
          aiActiveProj.totalCost,
          liveAiAot.effectiveCost
        );
      }
      aiActiveProj.progress = Number(
        (aiActiveProj.progress + weeklyAiResearch).toFixed(2)
      );
      aiResearchProgressByTech[aiActiveProj.techId] = aiActiveProj.progress;
      if (aiActiveProj.progress >= aiActiveProj.totalCost) {
        const isRepeatableResearch = aiTechDef?.repeatable === true;
        if (!isRepeatableResearch) { aiUnlocked.push(aiActiveProj.techId); aiUnlockedNewTech = true; }
        delete aiResearchProgressByTech[aiActiveProj.techId];
        aiActiveProj = null;
        aiTechAdvantagePoints += getTechCompletionAdvantageReward(aiUnlocked.length + (isRepeatableResearch ? 1 : 0));
      }
    } else {
      const availableAiTechs = modeTechTree.filter(
        (t) =>
          !aiUnlocked.includes(t.id) &&
          areTechPrerequisitesMet(t, aiUnlocked) &&
          // v1.7.0 Tek-Dal Önlemi: the AI does not rush a single branch far ahead of the others.
          !isTechTooFarAheadForAi({ tech: t, unlockedTechs: aiUnlocked, techTree: modeTechTree })
      );
      const branchPriority: Record<string, number> =
        ai.aiPersonality === 'CONQUEROR' || ai.aiPersonality === 'REVANCHIST'
          ? { MILITARY: 0, ADMINISTRATION: 1, ECONOMY: 2, SCIENCE: 3 }
          : ai.aiPersonality === 'MERCHANT'
          ? { ECONOMY: 0, SCIENCE: 1, ADMINISTRATION: 2, MILITARY: 3 }
          : { ADMINISTRATION: 0, MILITARY: 1, SCIENCE: 2, ECONOMY: 3 };
      const nextAiTech = availableAiTechs.sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        const pa = branchPriority[a.branch] ?? 2;
        const pb = branchPriority[b.branch] ?? 2;
        if (pa !== pb) return pa - pb;
        return a.cost - b.cost;
      })[0];
      if (nextAiTech) {
        const aot = computeTechResearchCost({
          tech: nextAiTech,
          tick: nextTick,
          gameMode,
          unlockedTechs: aiUnlocked,
          techTree: modeTechTree,
        });
        const savedAiProg = Math.max(
          0,
          Math.min(
            aot.effectiveCost,
            Number(aiResearchProgressByTech[nextAiTech.id] ?? 0)
          )
        );
        aiActiveProj = {
          techId: nextAiTech.id,
          progress: savedAiProg,
          totalCost: aot.effectiveCost,
          startedTick: nextTick,
        };
        aiResearchProgressByTech[nextAiTech.id] = savedAiProg;
      }
    }
    const aiMpCap = computeAiManpowerCap(ownedTerrs, aiAdvMods.manpowerCapMult);
    let effMpProvs = 0;
    for (const t of ownedTerrs) effMpProvs += t.isDenseSubDistrict ? 0.35 : 1;
    const aiWeeklyManpowerGain = Math.round(
      (420 + effMpProvs * 210) *
        aiAdvMods.manpowerGrowthMult *
        aiLegMods.manpowerRecoveryMult *
        aiDiffManpowerMult
    );
    const nextAiManpower =
      ai.manpower >= aiMpCap
        ? ai.manpower
        : Math.min(aiMpCap, ai.manpower + aiWeeklyManpowerGain);
    const aiHospitalWe = computeNationHospitalWarExhaustionFactor(ownedTerrs);
    const nextAiWarExhaustion =
      aiWarCount > 0
        ? Math.min(
            100,
            Number(
              (
                (ai.warExhaustion || 0) +
                aiWarCount * 6.5 * aiHospitalWe.buildupMult
              ).toFixed(1)
            )
          )
        : Math.max(
            0,
            Number(
              (
                (ai.warExhaustion || 0) -
                (5.5 + aiHospitalWe.dailyDecayBonus * 7)
              ).toFixed(1)
            )
          );
    const overflowWeeklyRp = aiResearchProfile.isCapped
      ? Math.min(
          14,
          Math.max(
            0,
            ((aiResearchProfile.monthlyResearchGain -
              aiResearchProfile.maxMonthlyResearchCap) *
              7) /
              30
          )
        )
      : 0;
    let aiEffProvs = 0;
    for (const t of ownedTerrs) aiEffProvs += t.isDenseSubDistrict ? 0.12 : 1;
    const nextAiInflation = clampInflation(
      (ai.inflation || 0) +
        computeDailyInflationDrift({
          treasury: aiLoanOutcome.treasury, netDailyGold: econOut.netWeeklyGain / 7,
          taxRate: ai.taxRate || 25, effectiveProvinces: Math.max(1, aiEffProvs),
          inflationRelief: computeAiInflationRelief(ownedTerrs, aiUnlocked, aiLegMods.inflationReliefBonus),
          hasCentralBankReform: (ai.enactedReforms || []).includes('ref_central_bank'),
          activeWarCount: aiWarCount, warExhaustion: ai.warExhaustion || 0,
        }) * 7
    );
    const aiUpdatedBase = {
      ...ai,
      treasury: aiLoanOutcome.treasury,
      ...(aiLoanOutcome.loans !== undefined ? { loans: aiLoanOutcome.loans } : {}),
      ...(aiLoanOutcome.creditScore !== undefined
        ? { creditScore: aiLoanOutcome.creditScore }
        : {}),
      legacyPoints: nextAiLegacyPoints,
      manpower: nextAiManpower,
      researchPoints: Number(
        (
          (ai.researchPoints || 0) +
          (aiActiveProj ? overflowWeeklyRp : weeklyAiResearch)
        ).toFixed(1)
      ),
      activeResearch: aiActiveProj,
      researchProgressByTech: aiResearchProgressByTech,
      unlockedTechs: aiUnlocked,
      techAdvantagePoints: aiTechAdvantagePoints,
      inflation: nextAiInflation,
      warExhaustion: nextAiWarExhaustion,
      aggressiveExpansion: Math.max(
        0,
        Number(
          (ai.aggressiveExpansion - 0.55 * aiAdvMods.aeDecayMult).toFixed(2)
        )
      ),
    };
    const aiAfterAdvantages =
      aiTechAdvantagePoints > 0
        ? applyAiTechAdvantageSpending(aiUpdatedBase, {
            isResearchCapped: aiResearchProfile.isCapped,
            prioritizeOilCap: (ai.oilStockpile ?? 0) >= 150 && (aiOwnedByOwner[nId]?.some((t) => t.resource === 'PETROL' || t.resource === 'DOGALGAZ' || (t.buildings?.oilRefinery ?? 0) > 0) || (ai.unitTemplates?.some((u) => u.category === 'tank' || u.category === 'naval') ?? false)),
          }).nation
        : aiUpdatedBase;
    const aiAfterDesign = runAiAutonomousUnitDesignPass({ nation: aiAfterAdvantages, gameMode, tick: nextTick, forceOnTechUnlock: aiUnlockedNewTech }).nation;
    ctx.writeNation(nId, aiAfterDesign);
  }
  // DayBucket 1: Weekly AI Permanent National Investments & Court Advisors/Reforms
  if (dayBucket === 1) {
    if (
      applyAiNationalInvestments(
        ctx.nextNations,
        ctx.nextTerritories,
        playerNationId,
        aiOwnedByOwner,
        ctx.campaignDifficulty,
        ctx.humanNationIdSet
      )
    ) {
      ctx.nationsCloned = true;
    }
    if (
      applyAiAdvisorsAndReforms({
        nations: ctx.nextNations,
        wars: ctx.nextWars,
        playerNationId,
        humanNationIdSet: ctx.humanNationIdSet,
        tick: nextTick,
        gameMode,
      })
    ) {
      ctx.nationsCloned = true;
    }
  }

  // AI Kalkınma Bütçesi (staggered with the nation's daily bucket)
  const warNationIds = new Set<string>(Object.keys(activeWarCountByOwner));
  for (const nId of Object.keys(ctx.nextNations)) {
    if (getNationWeeklyBucket(nId) !== dayBucket) continue;
    const nat = ctx.nextNations[nId];
    if (!nat || nat.isEliminated || ctx.humanNationIdSet.has(nId)) continue;
    const nextBudget = rebalanceAiPeacetimeBudget({
      nation: nat,
      atWar: warNationIds.has(nId),
      provinceCount: (aiOwnedByOwner[nId] || []).length,
      treasury: nat.treasury,
    });
    if (nextBudget) ctx.writeNation(nId, nextBudget);
  }

  // DayBucket 2: AI Nüfus (İnsan Gücü) Yatırımı
  if (dayBucket === 2) {
    const aiPopulationInvestments = applyAiPopulationInvestments({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      humanNationIds: ctx.humanNationIdSet,
      atWarByNation: warNationIds,
      ownedByOwner: aiOwnedByOwner,
      campaignDifficulty: ctx.campaignDifficulty,
    });
    if (aiPopulationInvestments.changed) {
      ctx.nextNations = aiPopulationInvestments.nations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = aiPopulationInvestments.territories;
      ctx.territoriesCloned = true;
    }
  }

  // DayBucket 4: AI Haftalık Eyalet Ekonomisi Yatırımı & AI Ordu Birleştirme
  if (dayBucket === 4) {
    const aiEconomyInvestments = applyAiProvinceEconomyInvestments({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      humanNationIds: ctx.humanNationIdSet,
      atWarByNation: warNationIds,
      ownedByOwner: aiOwnedByOwner,
      campaignDifficulty: ctx.campaignDifficulty,
    });
    if (aiEconomyInvestments.changed) {
      ctx.nextNations = aiEconomyInvestments.nations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = aiEconomyInvestments.territories;
      ctx.territoriesCloned = true;
    }

    const battleIds = new Set(ctx.nextBattles.map((battle) => battle.territoryId));
    for (const territory of Object.values(ctx.nextTerritories)) {
      if (ctx.humanNationIdSet.has(territory.ownerId) || territory.rebelHeld || territory.siege ||
          battleIds.has(territory.id) || !territory.ownArmies || territory.ownArmies.length < 2 ||
          !territory.ownArmies.every(isSimpleAiStack)) continue;
      ctx.writeTerritory(territory.id, mergeProvinceArmiesInPlace(territory).updatedTerritory);
    }
  }

  // DayBucket 0: Weekly Unrest Drift, Rebellions, Supply/Seasonal Attrition & Strategy Systems
  if (dayBucket !== 0) return;

  // Weekly Unrest Drift & Provincial Rebellions (v1.7.0 Ülkesiz / Barışsız İsyan Sistemi)
  const rebResult = evaluateWeeklyUnrestAndRebellions(
    ctx.nextTerritories,
    ctx.nextNations,
    nextTick,
    REBELLIONS_ENABLED,
    { battleTerritoryIds: new Set(ctx.nextBattles.map((battle) => battle.territoryId)) }
  );

  ctx.nextTerritories = rebResult.updatedTerritories;
  ctx.territoriesCloned = true;

  rebResult.rebellionEvents.forEach((ev) => {
    const ownerName = ctx.nextNations[ev.ownerId]?.name || 'Devlet';
    const isPlayerRelevantRebellion =
      ev.ownerId === playerNationId ||
      ctx.nextNations[ev.ownerId]?.vassalOf === playerNationId;

    if (ev.crushed) {
      if (isPlayerRelevantRebellion) {
        ctx.appendNews(
          `${ev.territoryName} İsyanı Bastırıldı`,
          `${ownerName} garnizonu ${ev.territoryName} bölgesindeki ayaklanmayı bastırdı.`,
          'WAR'
        );
      }
      if (ev.ownerId === playerNationId) {
        ctx.toasts.push(
          `${ev.territoryName} eyaletinde çıkan isyan garnizonumuz tarafından bastırıldı (-2.500 Asker).`
        );
      }
    } else {
      if (isPlayerRelevantRebellion) {
        ctx.appendNews(
          ev.spread
            ? `İSYAN YAYILIYOR: ${ev.territoryName}`
            : `İSYAN: ${ev.territoryName} Ayaklandı!`,
          `Asimile edilmeyen ${ev.territoryName} eyaleti${
            ev.spread
              ? ' de komşu eyaletlerdeki ayaklanmaya katıldı'
              : ' ayaklanarak isyancıların kontrolüne geçti'
          }. ${ownerName} toprağı hâlâ yasal olarak elinde: ordu gönderip bastırabilir — savaş ilan etmesi veya barış masasına oturması gerekmez.`,
          'WAR'
        );
      }
      if (ev.ownerId === playerNationId) {
        ctx.sounds.push('DEFEAT');
        ctx.toasts.push(
          `İSYAN! ${ev.territoryName} ${ev.spread ? 'de ayaklanma yayıldı' : 'isyancıların kontrolüne geçti'} — ordu göndererek bastırın (savaş ilanı / barış gerekmez; haritada gri, ${REBEL_DISPLAY_NAME.toLowerCase()} garnizonlu görünür).`
        );
      }
    }
  });

  // AI sovereigns immediately dispatch a garrison toward each rebel-held province
  const suppression = evaluateRebelSuppressionAi({
    nextTick,
    humanNationIds: ctx.humanNationIds,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    movements: ctx.nextMovements,
    battles: ctx.nextBattles,
  });
  if (suppression) {
    ctx.nextTerritories = suppression.updatedTerritories;
    ctx.territoriesCloned = true;
    ctx.nextMovements = [...ctx.nextMovements, ...suppression.newMovements];
  }

  // Weekly Supply Limit, Encirclement & Seasonal Weather (Winter / Monsoon / Heatwave) Attrition
  const seasonInfo = getGameSeason(nextTick, gameMode);
  const attritionRes = evaluateWeeklySupplyAndSeasonAttrition({
    territories: ctx.nextTerritories,
    nations: ctx.nextNations,
    season: seasonInfo,
    playerNationId,
    wars: ctx.nextWars,
    tick: nextTick,
    gameMode,
  });
  if (attritionRes.changed) {
    ctx.nextTerritories = attritionRes.updatedTerritories;
    ctx.territoriesCloned = true;
  }
  if (attritionRes.playerTotalLoss > 0) {
    const provLabel = attritionRes.worstPlayerProvinceName
      ? `${attritionRes.worstPlayerProvinceName} başta olmak üzere `
      : '';
    const weatherTag = attritionRes.worstPlayerWeatherLabel || seasonInfo.name;
    ctx.toasts.push(
      `${weatherTag} Yıpranması: ${provLabel}-${attritionRes.playerTotalLoss.toLocaleString('tr-TR')} asker kaybı (İkmal hattını koruyun veya İkmal Deposu/Ambar kurun).`
    );
  }

  // Bi-Weekly Dead Alliance Pruning & Anti-Hegemon Coalition Formation (Every 14 Days)
  if (nextTick % 14 === 0) {
    const pruneRes = pruneDeadAlliances({ nations: ctx.nextNations, territories: ctx.nextTerritories, relations: ctx.nextRelations, wars: ctx.nextWars });
    if (pruneRes.prunedCount > 0) ctx.nextRelations = pruneRes.updatedRelations;

    const coalRes = evaluateAntiHegemonCoalitions({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      playerNationId,
      coalitionAeThreshold: getRealisticGeopoliticsModifiers(ctx.campaignDifficulty, ctx.settings.aiAggressiveness).coalitionAeThreshold,
    });
    if (coalRes.formedCoalitions.length > 0) {
      ctx.nextRelations = coalRes.updatedRelations;
      for (const coal of coalRes.formedCoalitions) {
        if (coal.isAgainstPlayer) {
          const membersStr = coal.memberNames.join(', ');
          ctx.appendNews(`Koalisyon Paktı: ${coal.hegemonName} Karşıtı İttifak`, `${membersStr} devletleri, ${coal.hegemonName} devletinin yüksek agresif genişlemesine karşı ortak savunma koalisyonu imzaladı!`, 'COALITION');
          ctx.toasts.push(`KOALİSYON PAKTI! Yüksek agresif genişlememiz nedeniyle ${membersStr} bize karşı ortak savunma koalisyonu kurdu!`);
        }
      }
    }
  }

  runWeeklyStrategySystemsPass(ctx);
}
