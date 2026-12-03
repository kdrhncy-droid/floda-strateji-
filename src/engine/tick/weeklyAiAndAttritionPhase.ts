import type { ActiveResearchProject, Territory } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import { ensureRebellionWarAndClearTruce } from '../core/diplomacyHelpers';
import { evaluateWeeklyUnrestAndRebellions } from '../aiAndRebellionEngine';
import {
  evaluateAntiHegemonCoalitions,
  evaluateWeeklySupplyAndSeasonAttrition,
  getGameSeason,
  pruneDeadAlliances,
} from '../seasonSupplyAndAiProfile';
import { evaluateActiveStraits } from '../straitsAndTradeEngine';
import {
  applyAiNationalInvestments,
  computeCivilizationLegacyModifiers,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
  getNationLegacyPoints,
} from '../civilizationLegacyEngine';
import {
  applyAiTechAdvantageSpending,
  calculateAheadOfTimePenalty,
  calculateNationResearchProfile,
  computeTechAdvantageModifiers,
} from '../researchAndAdvantagesEngine';
import {
  getCampaignDifficultyProfile,
  getEarlyGameDifficultyMultiplier,
} from '../campaignDifficulty';
import { applyAiAdvisorsAndReforms } from '../ai/aiDomesticAndEconomy';
import type { TickContext } from './tickContext';

/**
 * Weekly (every 7 days) macro AI & world maintenance phase:
 * - AI treasury, upkeep, strait tolls, capped research, manpower, war exhaustion & investments
 * - Provincial unrest drift & rebellions
 * - Supply limit, encirclement & seasonal weather attrition
 * - Bi-weekly (every 14 days) dead alliance pruning & anti-hegemon coalitions
 */
export function runWeeklyAiAndAttritionPhase(ctx: TickContext): void {
  const { nextTick, gameMode, playerNationId } = ctx;
  if (nextTick % 7 !== 0) return;

  const allTerrsList = Object.values(ctx.nextTerritories);
  const liveStraits = evaluateActiveStraits(ctx.nextTerritories, ctx.nextWars);
  // Precompute province counts, GDP, garrisons, strait tolls, and active war counts in single linear passes
  const aiGdpByOwner: Record<string, number> = {};
  const aiCountByOwner: Record<string, number> = {};
  const aiGarrisonByOwner: Record<string, number> = {};
  const aiOwnedByOwner: Record<string, Territory[]> = {};
  for (const t of allTerrsList) {
    if (!t) continue;
    aiGarrisonByOwner[t.ownerId] =
      (aiGarrisonByOwner[t.ownerId] || 0) + (t.garrison || 0);
    // Wartime-occupied provinces do NOT grant AI economy, province count, or manpower before peace!
    if (!t.isOccupied) {
      aiCountByOwner[t.ownerId] = (aiCountByOwner[t.ownerId] || 0) + 1;
      aiGdpByOwner[t.ownerId] =
        (aiGdpByOwner[t.ownerId] || 0) +
        t.baseGdp * (1 + (t.buildings.factory || 0) * 0.14);
      let list = aiOwnedByOwner[t.ownerId];
      if (!list) {
        list = [];
        aiOwnedByOwner[t.ownerId] = list;
      }
      list.push(t);
    }
  }

  const weeklyStraitTollsByOwner: Record<string, number> = {};
  for (const st of liveStraits) {
    for (const [ownerId, share] of Object.entries(st.ownerTollShares)) {
      weeklyStraitTollsByOwner[ownerId] =
        (weeklyStraitTollsByOwner[ownerId] || 0) + share * 4;
    }
  }

  const activeWarCountByOwner: Record<string, number> = {};
  for (const w of ctx.nextWars) {
    const participants = new Set<string>([
      w.attackerId,
      w.defenderId,
      ...w.attackers,
      ...w.defenders,
    ]);
    for (const pId of participants) {
      activeWarCountByOwner[pId] = (activeWarCountByOwner[pId] || 0) + 1;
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

  for (const nId of Object.keys(ctx.nextNations)) {
    if (ctx.humanNationIdSet.has(nId)) continue;
    const ai = ctx.nextNations[nId];
    if (!ai || ai.isEliminated) continue;
    const aiAdvMods = computeTechAdvantageModifiers(ai);
    const aiLegMods = computeCivilizationLegacyModifiers(ai);
    const aiLegacyBreakdown = computeNationLegacyBreakdown(
      ai,
      aiOwnedByOwner[nId] || []
    );
    const nextAiLegacyPoints = Math.min(
      5000,
      Number(
        (
          getNationLegacyPoints(ai) +
          aiLegacyBreakdown.dailyLegacyGain * 7
        ).toFixed(2)
      )
    );
    const provCount = aiCountByOwner[nId] || 0;
    const totalAiGdp = aiGdpByOwner[nId] || 0;
    const totalAiGarrison = aiGarrisonByOwner[nId] || 0;
    const weeklyStraitTolls = weeklyStraitTollsByOwner[nId] || 0;
    const aiCrime = computeNationCrimeProfile(ai, aiOwnedByOwner[nId] || []);
    const aiLegacyEconMult =
      (aiLegMods.taxMult + aiLegMods.productionMult) * 0.5;
    const grossWeeklyGain =
      (Math.max(60, totalAiGdp * 0.92) + weeklyStraitTolls) *
      aiAdvMods.taxProductionMult *
      aiLegacyEconMult *
      aiCrime.economyMultiplier *
      aiDiffIncomeMult;
    // Realistic military maintenance so large & wartime AI armies drain treasury instead of printing endless troops
    const aiWarCount = activeWarCountByOwner[nId] || 0;
    const weeklyUpkeepPerTroop = aiWarCount > 0 ? 0.022 : 0.016;
    const weeklyAiUpkeep = Math.round(
      totalAiGarrison * weeklyUpkeepPerTroop * aiLegMods.armyUpkeepMult
    );
    let netWeeklyGain = Math.round(grossWeeklyGain - weeklyAiUpkeep);
    if (netWeeklyGain > 0 && ai.treasury > 45_000) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.28);
    } else if (netWeeklyGain > 0 && ai.treasury > 22_000) {
      netWeeklyGain = Math.round(netWeeklyGain * 0.55);
    }
    const nextAiTreasury = Math.max(0, ai.treasury + netWeeklyGain);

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
    const weeklyAiResearch = Number(
      (aiResearchProfile.dailyResearch * 7).toFixed(2)
    );

    let aiActiveProj: ActiveResearchProject | null = ai.activeResearch
      ? { ...ai.activeResearch }
      : null;
    const aiUnlocked = [...(ai.unlockedTechs || [])];
    const aiResearchProgressByTech = { ...(ai.researchProgressByTech ?? {}) };
    let aiTechAdvantagePoints = ai.techAdvantagePoints ?? 0;

    if (aiActiveProj) {
      const aiTechDef = modeTechTree.find(
        (t) => t.id === aiActiveProj!.techId
      );
      if (aiTechDef) {
        const liveAiAot = calculateAheadOfTimePenalty({
          tech: aiTechDef,
          tick: nextTick,
          gameMode,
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
        aiUnlocked.push(aiActiveProj.techId);
        delete aiResearchProgressByTech[aiActiveProj.techId];
        aiActiveProj = null;
        aiTechAdvantagePoints += 1;
      }
    } else {
      const availableAiTechs = modeTechTree.filter(
        (t) =>
          !aiUnlocked.includes(t.id) &&
          (!t.prerequisite || aiUnlocked.includes(t.prerequisite))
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
        const aot = calculateAheadOfTimePenalty({
          tech: nextAiTech,
          tick: nextTick,
          gameMode,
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

    const aiMpCap = Math.round(
      Math.max(40_000, provCount * 11_000 + 25_000) * aiAdvMods.manpowerCapMult
    );
    const aiWeeklyManpowerGain = Math.round(
      (450 + provCount * 220) *
        aiAdvMods.manpowerGrowthMult *
        aiLegMods.manpowerRecoveryMult *
        aiDiffManpowerMult
    );
    const nextAiManpower =
      ai.manpower >= aiMpCap
        ? ai.manpower
        : Math.min(aiMpCap, ai.manpower + aiWeeklyManpowerGain);

    const nextAiWarExhaustion =
      aiWarCount > 0
        ? Math.min(
            100,
            Number(((ai.warExhaustion || 0) + aiWarCount * 6.5).toFixed(1))
          )
        : Math.max(0, Number(((ai.warExhaustion || 0) - 5.5).toFixed(1)));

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
    const aiUpdatedBase = {
      ...ai,
      treasury: nextAiTreasury,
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
          }).nation
        : aiUpdatedBase;

    ctx.writeNation(nId, aiAfterAdvantages);
  }

  // Weekly AI Permanent National Investments (Capital, Justice Palace, Economy, Academy, Logistics)
  if (
    applyAiNationalInvestments(
      ctx.nextNations,
      ctx.nextTerritories,
      playerNationId,
      aiOwnedByOwner
    )
  ) {
    ctx.nationsCloned = true;
  }

  // Weekly AI Court Advisors & State Reforms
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

  // Weekly Unrest Drift & Provincial Rebellions
  const rebResult = evaluateWeeklyUnrestAndRebellions(
    ctx.nextTerritories,
    ctx.nextNations
  );

  ctx.nextTerritories = rebResult.updatedTerritories;
  ctx.territoriesCloned = true;

  rebResult.rebellionEvents.forEach((ev) => {
    const ownerName = ctx.nextNations[ev.ownerId]?.name || 'Devlet';
    const restoredName =
      ctx.nextNations[ev.restoredOwnerId]?.name || 'Bağımsız Güçler';
    const isPlayerRelevantRebellion =
      ev.ownerId === playerNationId ||
      ev.restoredOwnerId === playerNationId ||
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
      // If rebellion revived a previously eliminated nation, mark it alive again and assign its capital
      const revivedNat = ctx.nextNations[ev.restoredOwnerId];
      if (revivedNat) {
        const capValid =
          revivedNat.capitalTerritoryId &&
          ctx.nextTerritories[revivedNat.capitalTerritoryId]?.ownerId ===
            ev.restoredOwnerId;
        const nextCapId = capValid
          ? revivedNat.capitalTerritoryId
          : ev.territoryId || revivedNat.capitalTerritoryId;
        ctx.writeNation(ev.restoredOwnerId, {
          ...revivedNat,
          isEliminated: false,
          ...(nextCapId ? { capitalTerritoryId: nextCapId } : {}),
        });
        if (!capValid && nextCapId && ctx.nextTerritories[nextCapId]) {
          ctx.writeTerritory(nextCapId, {
            ...ctx.nextTerritories[nextCapId],
            isCapital: true,
          });
        }
      }

      // Immediately clear any peace truce / NAP and open an active Rebellion Suppression War
      // so both the player and AI Commander can retake the rebelled province without a truce block!
      const rebWarPatch = ensureRebellionWarAndClearTruce({
        sovereignNationId: ev.ownerId,
        rebelNationId: ev.restoredOwnerId,
        territoryName: ev.territoryName,
        nations: ctx.nextNations,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
        tick: nextTick,
      });
      ctx.nextRelations = rebWarPatch.relations;
      ctx.nextWars = rebWarPatch.wars;

      if (isPlayerRelevantRebellion) {
        ctx.appendNews(
          `İSYAN: ${ev.territoryName} Ayrıldı!`,
          `Asimile edilmeyen ${ev.territoryName} eyaleti ayaklanarak ${restoredName} kontrolüne geçti! Derhal bastırma harekâtı başlatıldı.`,
          'WAR'
        );
      }
      if (
        ev.ownerId === playerNationId ||
        ev.restoredOwnerId === playerNationId
      ) {
        ctx.toasts.push(
          `İSYAN! ${ev.territoryName} ayaklanarak ${restoredName} eline geçti — ordularınız doğrudan geri alabilir!`
        );
      }
    }
  });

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
    const pruneRes = pruneDeadAlliances({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
    });
    if (pruneRes.prunedCount > 0) {
      ctx.nextRelations = pruneRes.updatedRelations;
    }

    const coalRes = evaluateAntiHegemonCoalitions({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      playerNationId,
    });
    if (coalRes.formedCoalitions.length > 0) {
      ctx.nextRelations = coalRes.updatedRelations;
      for (const coal of coalRes.formedCoalitions) {
        const membersStr = coal.memberNames.join(', ');
        ctx.appendNews(
          `Koalisyon Paktı: ${coal.hegemonName} Karşıtı İttifak`,
          `${membersStr} devletleri, ${coal.hegemonName} devletinin yüksek agresif genişlemesine karşı ortak savunma koalisyonu imzaladı!`,
          'COALITION'
        );
        if (coal.isAgainstPlayer) {
          ctx.toasts.push(
            `KOALİSYON PAKTI! Yüksek agresif genişlememiz nedeniyle ${membersStr} bize karşı ortak savunma koalisyonu kurdu!`
          );
        }
      }
    }
  }
}
