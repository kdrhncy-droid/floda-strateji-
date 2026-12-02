import {
  ActiveResearchProject,
  ActiveWar,
  DiplomaticEnvoy,
  Territory,
} from '../../types/game';
import { BUILDINGS, getTechTreeForMode } from '../../data/world2026Data';
import { RELIGIONS } from '../../data/religionAndCultureData';
import {
  ensureRebellionWarAndClearTruce,
} from '../core/diplomacyHelpers';
import {
  calculateNationEconomy,
  computeCompletedRiseEraBonuses,
  computeNationManpowerCap,
  evaluateWorldCoalitionAt100AE,
  formatGameDate,
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../simulationEngine';
import { computeNavalFleetBlockadedTerritoryIds } from '../navalFleetEngine';
import {
  evaluateMultiProvinceAiTurn,
  evaluateWeeklyUnrestAndRebellions,
} from '../aiAndRebellionEngine';
import { buildEnemyPeaceDictateOffer } from '../ai/aiPeaceSettlements';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import {
  evaluateAntiHegemonCoalitions,
  evaluateWeeklySupplyAndSeasonAttrition,
  getGameSeason,
  pruneDeadAlliances,
} from '../seasonSupplyAndAiProfile';
import { evaluateActiveStraits } from '../straitsAndTradeEngine';
import { pickNextAutoResearchTech } from '../actions/techAndReformActions';
import {
  evaluateDailyAllianceExpirations,
  evaluateDailyMilitaryAccessExpirations,
} from '../diplomaticRealismEngine';
import {
  evaluateMonthlyDynastySuccession,
  getRulerModifiers,
} from '../dynastyAndSuccessionEngine';
import {
  applyAiNationalInvestments,
  computeCivilizationLegacyModifiers,
  computeNationCrimeProfile,
  computeNationLegacyBreakdown,
  getAffordableCivilizationLegacies,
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
import { pickEligibleCrisisEvent, TickContext } from './tickContext';
import { advanceWarJustificationsOnTick } from '../warJustificationEngine';
import { advanceDailySupplyLineCounters } from '../supplyLineEngine';
import {
  generateAnnualNewspaperEdition,
  isNewYearDayTick,
} from '../annualNewspaperEngine';

/**
 * Phases 2, 3, and 4 (runs once per completed 24-hour game day):
 * - Daily naval blockade unrest, player economy/research/war exhaustion/AE decay, construction & recruitment queues, assimilation, and missionaries.
 * - Weekly AI growth, rebellions, bannerlord/pasha loyalty, supply/season attrition, and bi-weekly coalition/alliance maintenance.
 * - Daily diplomatic envoys, multi-province strategic AI, 100-AE World Coalition checks, zombie-war pruning, and periodic crisis events.
 */
export function runDailyEconomyAndDiplomacyPhase(ctx: TickContext): void {
  if (!ctx.dayWrapped) return;

  const { input, nextTick, gameMode, playerNationId, settings } = ctx;

  // Apply daily naval blockade unrest pressure on hostile coastal provinces blockaded by real NavalFleets
  if (ctx.nextNavalFleets.length > 0 && ctx.nextWars.length > 0) {
    const blockadedPorts = computeNavalFleetBlockadedTerritoryIds(
      ctx.nextTerritories,
      ctx.nextWars,
      ctx.nextNavalFleets
    );
    blockadedPorts.forEach((tId) => {
      const t = ctx.nextTerritories[tId];
      if (!t) return;
      ctx.writeTerritory(tId, {
        ...t,
        unrest: Math.min(100, Number((t.unrest + 1.5).toFixed(1))),
      });
    });
  }

  for (const humanId of ctx.humanNationIds) {
    const pNation = ctx.nextNations[humanId];
    if (!pNation || pNation.isEliminated) continue;
    const econ = calculateNationEconomy(
      pNation,
      ctx.nextTerritories,
      ctx.nextNations,
      ctx.nextRelations,
      ctx.nextMovements,
      ctx.nextWars,
      gameMode,
      ctx.nextSeaArmies,
      {
        tick: nextTick,
        campaignDifficulty: ctx.campaignDifficulty,
        isPlayer: true,
        navalFleets: ctx.nextNavalFleets,
      }
    );

    // Do NOT passively drop inflation when the player takes no monetary action!
    // Inflation only decreases when Mints, Trade Hubs, Central Bank, or monetary techs actively relieve it.
    let infDelta = (pNation.taxRate > 38 ? 0.03 : 0) - econ.inflationRelief;
    if (pNation.enactedReforms.includes('ref_central_bank')) {
      infDelta -= 0.025;
    }

    let activeProj: ActiveResearchProject | null = pNation.activeResearch
      ? { ...pNation.activeResearch }
      : null;
    const unlockedTechs = [...pNation.unlockedTechs];
    const researchProgressByTech = { ...(pNation.researchProgressByTech ?? {}) };
    let nextTechAdvantagePoints = pNation.techAdvantagePoints ?? 0;
    const modeTechTree = getTechTreeForMode(gameMode);
    let nextResearchQueue: string[] = Array.from(
      new Set(
        (pNation.researchQueue ?? []).filter(
          (id) => !unlockedTechs.includes(id)
        )
      )
    );

    const launchQueuedResearchIfEligible = (): {
      proj: ActiveResearchProject | null;
      techName: string | null;
    } => {
      while (nextResearchQueue.length > 0) {
        const queuedId = nextResearchQueue[0];
        if (unlockedTechs.includes(queuedId)) {
          nextResearchQueue = nextResearchQueue.slice(1);
          continue;
        }
        const queuedDef = modeTechTree.find((t) => t.id === queuedId);
        if (!queuedDef) {
          nextResearchQueue = nextResearchQueue.slice(1);
          continue;
        }
        if (
          queuedDef.prerequisite &&
          !unlockedTechs.includes(queuedDef.prerequisite)
        ) {
          // Prereq not met -> drop broken/stale queue head and check next
          nextResearchQueue = nextResearchQueue.slice(1);
          continue;
        }
        nextResearchQueue = nextResearchQueue.slice(1);
        const aot = calculateAheadOfTimePenalty({
          tech: queuedDef,
          tick: nextTick,
          gameMode,
        });
        const saved = Math.max(
          0,
          Math.min(
            aot.effectiveCost,
            Number(researchProgressByTech[queuedDef.id] ?? 0)
          )
        );
        researchProgressByTech[queuedDef.id] = saved;
        return {
          proj: {
            techId: queuedDef.id,
            progress: saved,
            totalCost: aot.effectiveCost,
            startedTick: nextTick,
          },
          techName: queuedDef.name,
        };
      }
      return { proj: null, techName: null };
    };

    // Start next project from explicit researchQueue first, else fall back to autoResearch if enabled
    if (!activeProj && nextResearchQueue.length > 0) {
      const queuedNext = launchQueuedResearchIfEligible();
      if (queuedNext.proj) {
        activeProj = queuedNext.proj;
      }
    }

    if (!activeProj && pNation.autoResearch === true) {
      const autoNext = pickNextAutoResearchTech(
        {
          ...pNation,
          unlockedTechs,
          researchProgressByTech,
        },
        gameMode
      );
      if (autoNext) {
        const aot = calculateAheadOfTimePenalty({
          tech: autoNext,
          tick: nextTick,
          gameMode,
        });
        const saved = Math.max(
          0,
          Math.min(
            aot.effectiveCost,
            Number(researchProgressByTech[autoNext.id] ?? 0)
          )
        );
        activeProj = {
          techId: autoNext.id,
          progress: saved,
          totalCost: aot.effectiveCost,
          startedTick: nextTick,
        };
        researchProgressByTech[autoNext.id] = saved;
      }
    }

    if (activeProj) {
      const activeTechDef = modeTechTree.find(
        (t) => t.id === activeProj!.techId
      );
      if (activeTechDef) {
        const liveAot = calculateAheadOfTimePenalty({
          tech: activeTechDef,
          tick: nextTick,
          gameMode,
        });
        activeProj.totalCost = Math.min(
          activeProj.totalCost,
          liveAot.effectiveCost
        );
      }
      const dailyInvest = Math.max(0.25, econ.dailyResearch);
      activeProj.progress = Number(
        (activeProj.progress + dailyInvest).toFixed(2)
      );
      researchProgressByTech[activeProj.techId] = activeProj.progress;
      if (activeProj.progress >= activeProj.totalCost) {
        const techDef = activeTechDef;
        const techName = techDef?.name || activeProj.techId;
        unlockedTechs.push(activeProj.techId);
        nextResearchQueue = nextResearchQueue.filter(
          (id) => id !== activeProj!.techId
        );
        delete researchProgressByTech[activeProj.techId];
        activeProj = null;
        nextTechAdvantagePoints += 1;
        if (humanId === playerNationId) {
          ctx.sounds.push('TREATY');
        }

        let routeChainedName: string | null = null;
        let autoChainedName: string | null = null;

        if (nextResearchQueue.length > 0) {
          const queuedNext = launchQueuedResearchIfEligible();
          if (queuedNext.proj) {
            activeProj = queuedNext.proj;
            routeChainedName = queuedNext.techName;
          }
        }

        if (!activeProj && pNation.autoResearch === true) {
          const nextTech = pickNextAutoResearchTech(
            {
              ...pNation,
              unlockedTechs,
              researchProgressByTech,
            },
            gameMode
          );
          if (nextTech) {
            const nextAot = calculateAheadOfTimePenalty({
              tech: nextTech,
              tick: nextTick,
              gameMode,
            });
            const saved = Math.max(
              0,
              Math.min(
                nextAot.effectiveCost,
                Number(researchProgressByTech[nextTech.id] ?? 0)
              )
            );
            activeProj = {
              techId: nextTech.id,
              progress: saved,
              totalCost: nextAot.effectiveCost,
              startedTick: nextTick,
            };
            researchProgressByTech[nextTech.id] = saved;
            autoChainedName = nextTech.name;
          }
        }

        const completionMsg = routeChainedName
          ? `Araştırma Tamamlandı: ${techName}! Rota devam ediyor → Sıradaki: ${routeChainedName}.`
          : techDef?.branch === 'MILITARY'
          ? autoChainedName
            ? `Araştırma Tamamlandı: ${techName}! +1 Teknoloji Avantaj Puanı kazandınız. Sıradaki proje otomatik başladı: ${autoChainedName}.`
            : `Araştırma Tamamlandı: ${techName}! +1 Teknoloji Avantaj Puanı kazandınız ve yeni askeri birlikler açıldı.`
          : autoChainedName
          ? `Araştırma Tamamlandı: ${techName}! +1 Teknoloji Avantaj Puanı kazandınız. Sıradaki proje otomatik başladı: ${autoChainedName}.`
          : `Araştırma Tamamlandı: ${techName}! +1 Teknoloji Avantaj Puanı kazandınız.`;
        if (humanId === playerNationId) {
          ctx.toasts.push(completionMsg);
        }
        ctx.nextNewsEvents = [
          {
            id: `tech-adv-${nextTick}-${humanId}-${techDef?.id || 'done'}`,
            tick: nextTick,
            dateStr: formatGameDate(nextTick, gameMode),
            type: 'REFORM' as const,
            title: `Bilimsel Atılım: ${techName}`,
            description: `${pNation.name}, "${techName}" araştırmasını tamamladı ve +1 Teknoloji Avantaj Puanı kazandı.`,
          },
          ...ctx.nextNewsEvents,
        ].slice(0, 60);
      }
    }

    const playerMpCap = computeNationManpowerCap(pNation, ctx.nextTerritories);
    const nextPlayerManpower =
      pNation.manpower >= playerMpCap
        ? pNation.manpower
        : Math.min(playerMpCap, pNation.manpower + econ.dailyManpower);
    const hoardingInf =
      pNation.treasury > 40_000 && econ.netDailyGold > 0 ? 0.04 : 0;

    const playerActiveWarCount = ctx.nextWars.filter(
      (w) =>
        w.attackerId === humanId ||
        w.defenderId === humanId ||
        w.attackers.includes(humanId) ||
        w.defenders.includes(humanId)
    ).length;
    const weTechFactor =
      (unlockedTechs.includes('adm_8') ? 0.8 : 1.0) *
      (unlockedTechs.includes('adm_9b') ? 0.8 : 1.0) *
      (unlockedTechs.includes('adm_12b') ? 0.75 : 1.0);
    const nextPlayerWarExhaustion =
      playerActiveWarCount > 0
        ? Math.min(
            100,
            Number(
              (
                (pNation.warExhaustion || 0) +
                playerActiveWarCount * 1.15 * weTechFactor
              ).toFixed(2)
            )
          )
        : Math.max(
            0,
            Number(((pNation.warExhaustion || 0) - 0.85).toFixed(2))
          );

    const playerRulerMods = getRulerModifiers(pNation);
    const playerAdvMods = computeTechAdvantageModifiers(pNation);
    const playerLegMods = computeCivilizationLegacyModifiers(pNation);
    const extraDipPt =
      (playerRulerMods.extraDiplomacyPoint && nextTick % 2 === 0 ? 1 : 0) +
      (unlockedTechs.includes('adm_10b') ? 1 : 0) +
      (unlockedTechs.includes('adm_12b') ? 1 : 0) +
      playerAdvMods.dailyDiplomacyPointsBonus +
      playerLegMods.dailyDiplomacyBonus;
    const totalStabilityRec =
      playerRulerMods.stabilityRecoveryBonus +
      playerLegMods.stabilityRecoveryBonus;
    const nextStabilityWithRuler =
      totalStabilityRec > 0 && pNation.stability < 95
        ? Math.min(
            95,
            Number((pNation.stability + totalStabilityRec).toFixed(2))
          )
        : pNation.stability;
    const aeDecayTechMult =
      (unlockedTechs.includes('adm_11b') ? 1.25 : 1.0) *
      playerAdvMods.aeDecayMult *
      playerLegMods.aeDecayMult;
    const dailyAeDecay =
      Math.max(0.04, 0.08 + playerRulerMods.aeDecayBonus) * aeDecayTechMult;

    // Only bank unallocated research points into `researchPoints` (for State Reforms) when NO tech project is actively consuming daily research!
    const bankedResearchDelta = activeProj ? 0 : econ.dailyResearch;
    const prevPlayerLegacyPoints = getNationLegacyPoints(pNation);
    const nextPlayerLegacyPoints = Math.min(
      5000,
      Number((prevPlayerLegacyPoints + econ.dailyLegacyGain).toFixed(2))
    );

    if (
      humanId === playerNationId &&
      nextPlayerLegacyPoints > prevPlayerLegacyPoints
    ) {
      const prevAffordable = getAffordableCivilizationLegacies(pNation);
      const nextAffordable = getAffordableCivilizationLegacies({
        ...pNation,
        legacyPoints: nextPlayerLegacyPoints,
      });
      if (nextAffordable.length > prevAffordable.length) {
        const prevIds = new Set(prevAffordable.map((a) => `${a.id}:${a.nextTier}`));
        const newlyReady =
          nextAffordable.find((a) => !prevIds.has(`${a.id}:${a.nextTier}`)) ||
          nextAffordable[0];
        if (newlyReady) {
          ctx.toasts.push(
            `🏛️ Medeniyet Mirası Hazır: "${newlyReady.name}" (Kademe ${newlyReady.nextTier} · ${newlyReady.cost} Miras) açılabilir!`
          );
          ctx.sounds.push('TREATY');
        }
      }
    }

    ctx.writeNation(humanId, {
      ...pNation,
      treasury: Math.max(0, pNation.treasury + econ.netDailyGold),
      legacyPoints: nextPlayerLegacyPoints,
      stability: nextStabilityWithRuler,
      diplomacyPoints: Math.min(
        100,
        Number(
          (
            (pNation.diplomacyPoints ?? 100) +
            1 +
            (unlockedTechs.includes('adm_2b') ? 1 : 0) +
            extraDipPt
          ).toFixed(2)
        )
      ),
      manpower: nextPlayerManpower,
      researchPoints: Number(
        (pNation.researchPoints + bankedResearchDelta).toFixed(1)
      ),
      activeResearch: activeProj,
      researchQueue: nextResearchQueue,
      researchProgressByTech,
      unlockedTechs,
      techAdvantagePoints: nextTechAdvantagePoints,
      inflation: Math.max(
        0.5,
        Math.min(
          65,
          Number((pNation.inflation + infDelta + hoardingInf).toFixed(2))
        )
      ),
      warExhaustion: nextPlayerWarExhaustion,
      aggressiveExpansion: Math.max(
        0,
        Number((pNation.aggressiveExpansion - dailyAeDecay).toFixed(2))
      ),
    });
  }

  if (ctx.humanNationIds.some((id) => Boolean(ctx.nextNations[id]))) {
    // 2A-1. Daily Construction Queues, Recruitment Queues, Gradual Assimilation & Missionary Conversion
    for (const t of Object.values(ctx.nextTerritories)) {
      if (!t) continue;
      let tModified = false;
      let nextQueue = t.constructionQueue;
      let nextRecruitQueue = t.recruitmentQueue;
      let nextGarrison = t.garrison;
      let nextUnits = t.units;
      let nextBuildings = t.buildings;
      let nextBaseGdp = t.baseGdp;
      let nextAssim = t.assimilation;
      let nextIsAssimilating = t.isAssimilating;
      let nextCoreOwner = t.coreOwnerId;
      let nextUnrest = t.unrest;
      let nextReligion = t.religion;
      let nextMissionary = t.missionary;
      const buildings = t.buildings || {
        factory: 0,
        barracks: 0,
        armyHearth: 0,
        fortress: 0,
        university: 0,
        tradeHub: 0,
        supplyDepot: 0,
        shipyard: 0,
        mint: 0,
        granary: 0,
      };

      const ownerNation = ctx.nextNations[t.ownerId];
      const ownerTechs = ownerNation?.unlockedTechs ?? [];
      const ownerLegMods = ownerNation
        ? computeCivilizationLegacyModifiers(ownerNation)
        : null;
      const activePopGrowthRate =
        (!t.isOccupied
          ? (buildings.supplyDepot || 0) * 0.00008 +
            (buildings.granary || 0) * 0.00018 +
            (ownerTechs.includes('eco_1b') ? 0.00012 : 0) +
            (ownerTechs.includes('sci_1b') ? 0.00015 : 0)
          : 0) * (ownerLegMods?.popGrowthMult ?? 1);

      const unrestGrowthFactor = Math.max(0.25, 1 - (t.unrest || 0) / 140);
      const dailyPopulationGrowth =
        (t.population || 0) * activePopGrowthRate * unrestGrowthFactor;
      const nextPopulation = Number(
        Math.max(0, (t.population || 0) + dailyPopulationGrowth).toFixed(2)
      );
      if (nextPopulation !== (t.population || 0)) {
        tModified = true;
      }

      if (
        !t.isOccupied &&
        ((buildings.supplyDepot || 0) > 0 ||
          (buildings.capitalPalace || 0) > 0 ||
          (buildings.courthouse || 0) > 0)
      ) {
        const bldCalm =
          (buildings.supplyDepot || 0) * 0.12 +
          (buildings.capitalPalace || 0) * 0.15 +
          (buildings.courthouse || 0) * 0.2;
        nextUnrest = Math.max(0, Number((nextUnrest - bldCalm).toFixed(2)));
        tModified = true;
      }

      // High war exhaustion triggers gradual domestic unrest across owned provinces
      const ownerWarEx = ownerNation?.warExhaustion || 0;
      if (ownerWarEx >= 45 && !t.isOccupied) {
        const weUnrest = Number(
          (0.15 + ((ownerWarEx - 45) / 55) * 0.3).toFixed(2)
        );
        nextUnrest = Math.min(100, Number((nextUnrest + weUnrest).toFixed(2)));
        tModified = true;
      }

      const ownerHasAdm5 = ownerTechs.includes('adm_5');
      const ownerHasAdm6 = ownerTechs.includes('adm_6');
      const ownerHasAdm1b = ownerTechs.includes('adm_1b');
      const ownerHasAdm5b = ownerTechs.includes('adm_5b');
      const techUnrestCalm =
        (ownerHasAdm5 ? 0.35 : 0) +
        (ownerHasAdm6 ? 0.2 : 0) +
        (ownerHasAdm1b ? 0.2 : 0) +
        (ownerHasAdm5b ? 0.25 : 0) +
        (ownerTechs.includes('adm_10b') ? 0.3 : 0) +
        (ownerTechs.includes('adm_12') ? 0.35 : 0);
      if (techUnrestCalm > 0 && nextUnrest > 0) {
        nextUnrest = Math.max(
          0,
          Number((nextUnrest - techUnrestCalm).toFixed(2))
        );
        tModified = true;
      }

      if (t.constructionQueue && t.constructionQueue.length > 0) {
        // Strict sequential FIFO queue: only head item [0] advances each day; queued items [1..n] wait in order.
        const [activeItem, ...waitingQueue] = t.constructionQueue;
        const nextDays = activeItem.progressDays + 1;
        if (nextDays >= activeItem.totalDays) {
          const bDef = BUILDINGS.find((b) => b.id === activeItem.building);
          const maxLvl = bDef?.maxLevel ?? 5;
          const cappedLevel = Math.min(maxLvl, activeItem.targetLevel);
          nextBuildings = {
            ...nextBuildings,
            [activeItem.building]: Math.max(
              nextBuildings[activeItem.building] || 0,
              cappedLevel
            ),
          };
          if (activeItem.gdpBonus && activeItem.gdpBonus > 0) {
            nextBaseGdp = Math.round((nextBaseGdp || 40) + activeItem.gdpBonus);
          }
          nextQueue = waitingQueue;
          tModified = true;
          if (t.ownerId === playerNationId) {
            ctx.sounds.push('BUILD');
            const facilityLabel = activeItem.specialtyName
              ? `${activeItem.specialtyName} (${bDef?.name || activeItem.building})`
              : bDef?.name || activeItem.building;
            ctx.toasts.push(
              `${t.name}: ${facilityLabel} (Sv. ${cappedLevel}/${maxLvl}) inşası tamamlandı!`
            );
          }
        } else {
          nextQueue = [{ ...activeItem, progressDays: nextDays }, ...waitingQueue];
          tModified = true;
        }
      }

      // Daily Army Recruitment Queue Training (strict sequential FIFO queue per province)
      if (t.recruitmentQueue && t.recruitmentQueue.length > 0) {
        const [activeRecruit, ...waitingRecruit] = t.recruitmentQueue;
        let curUnits = nextUnits || {
          infantry: nextGarrison,
          armor: 0,
          airDrone: 0,
        };
        const nextDays = activeRecruit.progressDays + 1;
        if (nextDays >= activeRecruit.totalDays) {
          nextGarrison += activeRecruit.troops;
          curUnits = {
            infantry: (curUnits.infantry || 0) + (activeRecruit.units?.infantry || 0),
            armor: (curUnits.armor || 0) + (activeRecruit.units?.armor || 0),
            airDrone: (curUnits.airDrone || 0) + (activeRecruit.units?.airDrone || 0),
          };
          nextUnits = curUnits;
          nextRecruitQueue = waitingRecruit;
          tModified = true;
          if (t.ownerId === playerNationId) {
            ctx.sounds.push('RECRUIT');
            ctx.toasts.push(
              `${t.name}: +${activeRecruit.troops.toLocaleString('tr-TR')} ${activeRecruit.label} eğitimini tamamlayıp garnizona katıldı!`
            );
          }
        } else {
          nextRecruitQueue = [
            { ...activeRecruit, progressDays: nextDays },
            ...waitingRecruit,
          ];
          tModified = true;
        }
      }

      if (t.isAssimilating && !t.isOccupied) {
        const currentVal = t.assimilation ?? 30;
        const baseAssimStep = ownerHasAdm5 ? 1.45 : 1.05;
        const ownerRiseBonuses = computeCompletedRiseEraBonuses(ownerNation);
        const ownerAdvMods = computeTechAdvantageModifiers(ownerNation);
        let assimMult = 1.0 + ownerRiseBonuses.assimilationPct / 100;
        if (ownerTechs.includes('adm_2b')) assimMult += 0.2;
        if (ownerTechs.includes('adm_4b')) assimMult += 0.2;
        if (ownerHasAdm6) assimMult += 0.3;
        if (ownerTechs.includes('adm_10')) assimMult += 0.25;
        if (ownerTechs.includes('adm_11')) assimMult += 0.25;
        if (ownerTechs.includes('adm_12')) assimMult += 0.3;
        assimMult += (buildings.school || 0) * 0.1;
        assimMult += (buildings.courthouse || 0) * 0.22;
        assimMult *= ownerAdvMods.assimilationSpeedMult;
        if (ownerLegMods) {
          assimMult *= ownerLegMods.assimilationSpeedMult;
        }
        const assimStep = Number((baseAssimStep * assimMult).toFixed(2));
        const updatedAssim = Math.min(
          100,
          Number((currentVal + assimStep).toFixed(2))
        );
        nextUnrest = Math.max(0, Number((nextUnrest - 0.35).toFixed(2)));
        if (updatedAssim >= 100) {
          nextAssim = 100;
          nextIsAssimilating = false;
          nextCoreOwner = t.ownerId;
          nextUnrest = Math.max(0, nextUnrest - 10);
          tModified = true;
          if (t.ownerId === playerNationId) {
            ctx.sounds.push('BUILD');
            ctx.toasts.push(
              `${t.name} eyaleti tamamen asimile edildi ve Öz Vatan (Core) oldu!`
            );
          }
        } else {
          nextAssim = updatedAssim;
          tModified = true;
        }
      }

      if (t.missionary) {
        const nextDays = t.missionary.progressDays + 1;
        if (nextDays >= t.missionary.totalDays) {
          nextReligion = t.missionary.targetReligion;
          nextMissionary = null;
          nextUnrest = Math.max(0, Number((nextUnrest - 8).toFixed(2)));
          tModified = true;
          if (t.ownerId === playerNationId) {
            ctx.sounds.push('BUILD');
            const relDef = RELIGIONS[t.missionary.targetReligion];
            ctx.toasts.push(
              `${t.name} ahalisi başarıyla ${relDef?.name || 'Devlet Dini'} inancına geçti!`
            );
          }
        } else {
          nextMissionary = { ...t.missionary, progressDays: nextDays };
          tModified = true;
        }
      }

      if ((buildings.monument || 0) > 0 && nextUnrest > 0 && !t.isOccupied) {
        nextUnrest = Math.max(
          0,
          Number((nextUnrest - (buildings.monument || 0) * 0.08).toFixed(2))
        );
        tModified = true;
      }

      if (tModified) {
        ctx.writeTerritory(t.id, {
          ...t,
          garrison: nextGarrison,
          units: nextUnits,
          population: nextPopulation,
          baseGdp: nextBaseGdp,
          buildings: nextBuildings,
          constructionQueue: nextQueue,
          recruitmentQueue: nextRecruitQueue,
          assimilation: nextAssim,
          isAssimilating: nextIsAssimilating,
          coreOwnerId: nextCoreOwner,
          unrest: nextUnrest,
          religion: nextReligion,
          missionary: nextMissionary,
        });
      }
    }
  }

  if (nextTick % 7 === 0) {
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
        const aiTechDef = getTechTreeForMode(gameMode).find(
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
        const availableAiTechs = getTechTreeForMode(gameMode).filter(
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

      const aiUpdatedBase = {
        ...ai,
        treasury: nextAiTreasury,
        legacyPoints: nextAiLegacyPoints,
        manpower: nextAiManpower,
        researchPoints: Number(
          ((ai.researchPoints || 0) + (aiActiveProj ? 0 : weeklyAiResearch)).toFixed(1)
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

    // 2A-2. Weekly AI Permanent National Investments (Capital, Justice Palace, Economy, Academy, Logistics)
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

    // 2B. Weekly Unrest Drift & Provincial Rebellions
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

    // 2D. Weekly Supply Limit, Encirclement & Seasonal Weather (Winter / Monsoon / Heatwave) Attrition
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

    // 2E. Bi-Weekly Dead Alliance Pruning & Anti-Hegemon Coalition Formation (Every 14 Days)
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

  // Expire stale incoming diplomatic offer if player ignored it past expiry
  if (
    input.activeIncomingOffer &&
    nextTick >= input.activeIncomingOffer.expiresTick
  ) {
    ctx.clearIncomingOffer = true;
  }

  // 2F. Daily Diplomatic Envoys (İlişki Geliştir / İlişki Düşür gradual progression & auto-stop)
  if (ctx.nextEnvoys && ctx.nextEnvoys.length > 0) {
    let relationsClonedForEnvoys = false;
    const livingEnvoyOwners = new Set<string>();
    for (const t of Object.values(ctx.nextTerritories)) {
      if (t?.ownerId) livingEnvoyOwners.add(t.ownerId);
    }

    const remainingEnvoys: DiplomaticEnvoy[] = [];
    for (const envoy of ctx.nextEnvoys) {
      const targetNat = ctx.nextNations[envoy.targetNationId];
      if (
        !targetNat ||
        targetNat.isEliminated ||
        !livingEnvoyOwners.has(envoy.targetNationId)
      ) {
        ctx.toasts.push(
          `Elçilik görevi sona erdi (${targetNat?.name || envoy.targetNationId} haritadan silindi).`
        );
        continue;
      }
      if (
        envoy.mission === 'IMPROVE' &&
        isAtWar(ctx.nextWars, playerNationId, envoy.targetNationId)
      ) {
        ctx.toasts.push(
          `${targetNat.name} ile savaş çıktığı için ilişki geliştirme elçiliği geri çekildi.`
        );
        continue;
      }

      const rKey = relationKey(playerNationId, envoy.targetNationId);
      const curRel = getOrCreateRelation(
        ctx.nextRelations,
        playerNationId,
        envoy.targetNationId
      );
      const nextScore = Math.max(
        -100,
        Math.min(100, curRel.score + envoy.dailyDelta)
      );
      if (!relationsClonedForEnvoys) {
        ctx.nextRelations = { ...ctx.nextRelations };
        relationsClonedForEnvoys = true;
      }
      ctx.nextRelations[rKey] = {
        ...curRel,
        score: nextScore,
      };

      const nextRem = envoy.daysRemaining - 1;
      const hitCap =
        (envoy.mission === 'IMPROVE' && nextScore >= 100) ||
        (envoy.mission === 'DAMAGE' && nextScore <= -100);

      if (hitCap || nextRem <= 0) {
        const scoreTxt = nextScore > 0 ? `+${nextScore}` : `${nextScore}`;
        if (envoy.mission === 'IMPROVE') {
          ctx.toasts.push(
            `${targetNat.name} ile ilişki geliştirme görevi tamamlandı (Güncel İlişki: ${scoreTxt}).`
          );
        } else {
          ctx.toasts.push(
            `${targetNat.name} ile ilişkileri düşürme görevi tamamlandı (Güncel İlişki: ${scoreTxt}).`
          );
        }
        ctx.sounds.push('TREATY');
        continue;
      }

      remainingEnvoys.push({
        ...envoy,
        daysRemaining: nextRem,
      });
    }
    ctx.nextEnvoys = remainingEnvoys;
  }

  // 2C. Daily 5-Year Alliance Expiration & Automatic Renewal Check
  const allianceExpRes = evaluateDailyAllianceExpirations({
    nextTick,
    gameMode,
    playerNationId,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
  });
  if (allianceExpRes.changed) {
    ctx.nextRelations = allianceExpRes.relations;
    if (allianceExpRes.expiredPairs.length > 0) {
      if (!ctx.territoriesCloned) {
        ctx.nextTerritories = { ...ctx.nextTerritories };
        ctx.territoriesCloned = true;
      }
      evacuateInvalidStationedArmies({
        territories: ctx.nextTerritories,
        nations: ctx.nextNations,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
    }
    for (const renewedName of allianceExpRes.renewedPlayerAllyNames) {
      ctx.toasts.push(
        `${renewedName} ile 5 yıllık ittifak süremiz doldu ve yüksek güvenle otomatik olarak +5 Yıl yenilendi.`
      );
      ctx.appendNews(
        `İttifak Yenilendi: ${renewedName}`,
        `${renewedName} ile 5 yıllık askeri pakt karşılıklı mutabakatla 5 yıl daha uzatıldı.`,
        'PEACE'
      );
    }
    for (const expiredName of allianceExpRes.expiredPlayerAllyNames) {
      ctx.toasts.push(
        `${expiredName} ile 5 yıllık ittifak süresi sona erdi (1 yıl diplomatik ateşkes yürürlükte).`
      );
      ctx.appendNews(
        `5 Yıllık İttifak Sona Erdi: ${expiredName}`,
        `${expiredName} ile imzalanan 5 yıllık askeri ittifak antlaşmasının süresi doldu.`,
        'PEACE'
      );
    }
  }

  // 2D. Daily Temporary / Wartime Military Access Expiration Check
  const accessExpRes = evaluateDailyMilitaryAccessExpirations({
    nextTick,
    playerNationId,
    nations: ctx.nextNations,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
  });
  if (accessExpRes.changed) {
    ctx.nextRelations = accessExpRes.relations;
    if (accessExpRes.expiredPairs.length > 0) {
      if (!ctx.territoriesCloned) {
        ctx.nextTerritories = { ...ctx.nextTerritories };
        ctx.territoriesCloned = true;
      }
      evacuateInvalidStationedArmies({
        territories: ctx.nextTerritories,
        nations: ctx.nextNations,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
      });
    }
    for (const expiredAccessName of accessExpRes.expiredPlayerAccessNames) {
      ctx.toasts.push(
        `${expiredAccessName} ile geçici askerî geçiş izni sona erdi; dış birlikler kendi sınırlarına döndü.`
      );
    }
  }

  // 2E. Daily Incoming Diplomatic Offer Queue Expiry & War Pruning
  if (ctx.nextIncomingOffers.length > 0) {
    const filteredOffers = ctx.nextIncomingOffers.filter((offer) => {
      if (offer.expiresTick <= nextTick) return false;
      const sender = ctx.nextNations[offer.fromNationId];
      if (!sender || sender.isEliminated) return false;
      if (isAtWar(ctx.nextWars, playerNationId, offer.fromNationId)) return false;
      return true;
    });
    if (filteredOffers.length !== ctx.nextIncomingOffers.length) {
      ctx.nextIncomingOffers = filteredOffers;
      ctx.incomingDiplomaticOffer = filteredOffers[0] ?? null;
      if (filteredOffers.length === 0) {
        ctx.clearIncomingOffer = true;
      }
    }
  }

  // 3. Multi-Province Strategic AI Decisions (Every 3 days — 2 distinct seeded actors in live campaigns)
  if (nextTick % 3 === 0) {
    const slotPasses = input.worldSeed !== undefined ? [0, 1] : [0];
    for (const slotOffset of slotPasses) {
      const aiRes = evaluateMultiProvinceAiTurn({
        nextTick,
        gameMode,
        playerNationId,
        humanNationIds: ctx.humanNationIds,
        nations: ctx.nextNations,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
        movements: ctx.nextMovements,
        aiAggressiveness: settings.aiAggressiveness,
        worldSeed: input.worldSeed,
        actorSlotOffset: slotOffset,
        warJustifications: ctx.nextWarJustifications,
        hasActiveIncomingOffer: ctx.nextIncomingOffers.length >= 6,
      });

      if (aiRes) {
        if (aiRes.updatedNations) {
          ctx.nextNations = aiRes.updatedNations;
          ctx.nationsCloned = true;
        }
        if (aiRes.updatedTerritories) {
          ctx.nextTerritories = aiRes.updatedTerritories;
          ctx.territoriesCloned = true;
        }
        if (aiRes.updatedWars) {
          ctx.nextWars = aiRes.updatedWars;
        }
        if (aiRes.updatedRelations) {
          ctx.nextRelations = aiRes.updatedRelations;
        }
        if (aiRes.newMovement) {
          ctx.nextMovements = [...ctx.nextMovements, aiRes.newMovement];
        }
        if (aiRes.startWarJustification) {
          const just = aiRes.startWarJustification;
          const existing = ctx.nextWarJustifications || [];
          const dup = existing.some(
            (j) =>
              j.attackerId === just.attackerId &&
              j.targetNationId === just.targetNationId
          );
          if (!dup) {
            ctx.nextWarJustifications = [...existing, just];
            ctx.sounds.push('WAR_HORN');
            if (ctx.humanNationIdSet.has(just.targetNationId)) {
              ctx.shouldPause = true;
              const attNat = ctx.nextNations[just.attackerId];
              if (attNat && just.targetNationId === playerNationId) {
                ctx.enemyWarJustificationAlert = {
                  id: `enemy_wj_alert_${just.id}`,
                  justificationId: just.id,
                  attackerNationId: attNat.id,
                  attackerNationName: attNat.name,
                  attackerFlagCode: attNat.flagCode || attNat.id,
                  attackerColor: attNat.color,
                  targetNationId: just.targetNationId,
                  startedTick: just.startedTick,
                  readyTick: just.readyTick,
                  durationDays: just.durationDays,
                  createdAtMs: Date.now(),
                };
              }
            }
          }
        }
        if (aiRes.newWar) {
          ctx.nextWars = [...ctx.nextWars, aiRes.newWar];
          const involvesPlayer =
            aiRes.newWar.attackers.includes(playerNationId) ||
            aiRes.newWar.defenders.includes(playerNationId);
          if (involvesPlayer) {
            const attNat = ctx.nextNations[aiRes.newWar.attackerId];
            const defNat = ctx.nextNations[aiRes.newWar.defenderId];
            if (attNat && defNat) {
              ctx.warAnnouncements.push({
                id: `war_ann_${aiRes.newWar.id}`,
                warId: aiRes.newWar.id,
                attackerId: attNat.id,
                defenderId: defNat.id,
                attackerName: attNat.name,
                defenderName: defNat.name,
                isPlayerAttacker:
                  aiRes.newWar.attackers.includes(playerNationId),
                isPlayerDefender:
                  aiRes.newWar.defenders.includes(playerNationId),
                alliesJoinedNames: [
                  ...aiRes.newWar.attackers,
                  ...aiRes.newWar.defenders,
                ]
                  .filter((id) => id !== attNat.id && id !== defNat.id)
                  .map((id) => ctx.nextNations[id]?.name)
                  .filter((name): name is string => Boolean(name)),
                createdAtMs: Date.now(),
              });
              ctx.sounds.push('WAR_DRUM');
            }
          }
        }
        if (aiRes.newsItem) {
          ctx.appendNews(
            aiRes.newsItem.title,
            aiRes.newsItem.description,
            aiRes.newsItem.type
          );
        }
        if (aiRes.playerAlert) {
          ctx.toasts.push(aiRes.playerAlert);
        }
        if (aiRes.incomingOffer) {
          if (ctx.enqueueIncomingOffer(aiRes.incomingOffer)) {
            ctx.sounds.push('TREATY');
            if (
              aiRes.incomingOffer.kind === 'CALL_TO_ARMS_OFFENSIVE' ||
              aiRes.incomingOffer.kind === 'CALL_TO_ARMS_DEFENSIVE'
            ) {
              ctx.shouldPause = true;
            }
          }
        }
        if (aiRes.postPeaceAssimilationPrompt) {
          ctx.postPeaceAssimilationPrompt = aiRes.postPeaceAssimilationPrompt;
        }
      }
    }
  }

  // 3.5 Daily War Justification (Casus Belli) Progression & AI War Execution
  if (ctx.nextWarJustifications && ctx.nextWarJustifications.length > 0) {
    const justRes = advanceWarJustificationsOnTick({
      justifications: ctx.nextWarJustifications,
      nextTick,
      gameMode,
      playerNationId,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      worldSeed: input.worldSeed,
    });
    ctx.nextWarJustifications = justRes.justifications;
    if (justRes.newWars.length > 0) {
      ctx.nextWars = [...ctx.nextWars, ...justRes.newWars];
      ctx.sounds.push('WAR_DRUM');
    }
    if (justRes.warAnnouncements.length > 0) {
      ctx.warAnnouncements.push(...justRes.warAnnouncements);
    }
    for (const item of justRes.newsItems) {
      ctx.appendNews(item.title, item.description, item.type);
    }
    for (const msg of justRes.toasts) {
      ctx.toasts.push(msg);
    }
    if (justRes.shouldPause) {
      ctx.shouldPause = true;
    }
  }

  // 3A. Daily World Coalition Check: any living nation (player or AI) at 100 AE faces a World Coalition War
  // (Automatic annexation / capitulation has been intentionally removed — all conquests are decided at the Peace Table.)
  for (const n of Object.values(ctx.nextNations)) {
    if (!n || n.isEliminated || (n.aggressiveExpansion || 0) < 100) continue;
    const coalitionRes = evaluateWorldCoalitionAt100AE({
      targetNationId: n.id,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      tick: nextTick,
      gameMode,
      newsEvents: ctx.nextNewsEvents,
      playerNationId,
    });
    if (coalitionRes.triggered) {
      ctx.nextWars = coalitionRes.wars;
      ctx.nextRelations = coalitionRes.relations;
      ctx.nextNewsEvents = coalitionRes.newsEvents;
      if (coalitionRes.toast) {
        ctx.toasts.push(coalitionRes.toast);
      }
      if (coalitionRes.warAnnouncement) {
        ctx.warAnnouncements.push(coalitionRes.warAnnouncement);
      }
    }
  }

  // 3B. Prune Zombie Wars only where an entire side is truly eliminated (preserve 100%-occupied nations until Peace Treaty!)
  if (ctx.nextWars.length > 0) {
    const livingOwners = new Set<string>();
    const occupiedCoreOwners = new Set<string>();
    for (const t of Object.values(ctx.nextTerritories)) {
      if (t?.ownerId) livingOwners.add(t.ownerId);
      if (t?.isOccupied) {
        if (t.coreOwnerId) occupiedCoreOwners.add(t.coreOwnerId);
        if (t.occupiedFromId) occupiedCoreOwners.add(t.occupiedFromId);
      }
    }
    const isAlive = (nId: string) =>
      Boolean(
        ctx.nextNations[nId] &&
          !ctx.nextNations[nId].isEliminated &&
          (livingOwners.has(nId) || occupiedCoreOwners.has(nId))
      );

    const concludedWars: ActiveWar[] = [];
    const activeWars: ActiveWar[] = [];
    let warScoreUpdated = false;
    for (const w of ctx.nextWars) {
      const attackersList = w.attackers?.length ? w.attackers : [w.attackerId];
      const defendersList = w.defenders?.length ? w.defenders : [w.defenderId];
      const hasLivingAttacker = attackersList.some(isAlive);
      const hasLivingDefender = defendersList.some(isAlive);
      if (hasLivingAttacker && hasLivingDefender) {
        const primaryAttackerOwnsAny = w.attackerId
          ? livingOwners.has(w.attackerId)
          : attackersList.some((id) => livingOwners.has(id));
        const primaryDefenderOwnsAny = w.defenderId
          ? livingOwners.has(w.defenderId)
          : defendersList.some((id) => livingOwners.has(id));
        if (
          !primaryDefenderOwnsAny &&
          primaryAttackerOwnsAny &&
          w.attackerWarScore < 100
        ) {
          activeWars.push({ ...w, attackerWarScore: 100 });
          warScoreUpdated = true;
        } else if (
          !primaryAttackerOwnsAny &&
          primaryDefenderOwnsAny &&
          w.attackerWarScore > -100
        ) {
          activeWars.push({ ...w, attackerWarScore: -100 });
          warScoreUpdated = true;
        } else {
          activeWars.push(w);
        }
      } else {
        concludedWars.push(w);
      }
    }

    if (concludedWars.length > 0 || warScoreUpdated) {
      ctx.nextWars = activeWars;
    }
    if (concludedWars.length > 0) {
      ctx.nextBattles = ctx.nextBattles.filter(
        (b) => isAlive(b.attackerId) && isAlive(b.defenderId)
      );
      ctx.nextMovements = ctx.nextMovements.filter((m) => isAlive(m.ownerId));
      for (const cw of concludedWars) {
        const playerInConcludedWar =
          cw.attackerId === playerNationId ||
          cw.defenderId === playerNationId ||
          cw.attackers.includes(playerNationId) ||
          cw.defenders.includes(playerNationId);
        // Suppress foreign internal rebellion war conclusions from spamming the player's news feed
        if (cw.isRebellionWar && !playerInConcludedWar) {
          continue;
        }
        ctx.appendNews(
          `Savaş Sona Erdi: ${cw.name}`,
          `${cw.name}, taraflardan birinin tüm topraklarını kaybetmesiyle kesin olarak sonuçlandı.`,
          'PEACE'
        );
      }
    }

    // 3B-2. Check for 100/100 Enemy Victory against the Player -> Trigger AoH3 Enemy Peace Dictate Modal!
    // Covers BOTH wars where the player is the primary war leader AND coalition wars where the player has lost all homeland provinces!
    if (!input.activeEnemyPeaceDictate && !ctx.triggeredEnemyPeaceDictate) {
      const playerOwnsAny = livingOwners.has(playerNationId);
      const playerTotalDefeatWar = ctx.nextWars.find((w) => {
        const playerOnAttackerSide =
          w.attackerId === playerNationId || w.attackers.includes(playerNationId);
        const playerOnDefenderSide =
          w.defenderId === playerNationId || w.defenders.includes(playerNationId);
        if (!playerOnAttackerSide && !playerOnDefenderSide) return false;
        const playerIsLeader =
          w.attackerId === playerNationId || w.defenderId === playerNationId;
        const playerBalance = playerOnAttackerSide
          ? w.attackerWarScore
          : -w.attackerWarScore;
        if (!playerOwnsAny) return true;
        return playerIsLeader && playerBalance <= -100;
      });
      if (playerTotalDefeatWar) {
        const playerOnAttackerSide =
          playerTotalDefeatWar.attackerId === playerNationId ||
          playerTotalDefeatWar.attackers.includes(playerNationId);
        const winnerNationId = playerOnAttackerSide
          ? playerTotalDefeatWar.defenderId
          : playerTotalDefeatWar.attackerId;
        const dictateOffer = buildEnemyPeaceDictateOffer({
          war: playerTotalDefeatWar,
          winnerNationId,
          playerNationId,
          nextTick,
          nations: ctx.nextNations,
          territories: ctx.nextTerritories,
        });
        if (dictateOffer) {
          ctx.triggeredEnemyPeaceDictate = dictateOffer;
          ctx.shouldPause = true;
          ctx.sounds.push('DEFEAT');
        }
      }
    }
  }

  // 3B-3. Safely evacuate any stranded stationed armies whose host province no longer grants access
  const hasAnyStationed = Object.values(ctx.nextTerritories).some(
    (t) => Boolean(t?.stationedArmies && t.stationedArmies.length > 0)
  );
  if (hasAnyStationed) {
    if (!ctx.territoriesCloned) {
      ctx.nextTerritories = { ...ctx.nextTerritories };
      ctx.territoriesCloned = true;
    }
    evacuateInvalidStationedArmies({
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      playerNationId,
      activeBattleTerritoryIds: new Set(
        ctx.nextBattles.map((b) => b.territoryId)
      ),
    });
  }

  // 3B-4. Daily Supply-Line Connectivity & 5-Day Grace / Starvation Morale Progression
  const supplyAdvance = advanceDailySupplyLineCounters({
    territories: ctx.nextTerritories,
    nations: ctx.nextNations,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    seaArmies: ctx.nextSeaArmies,
    playerNationId,
  });
  if (supplyAdvance.changed) {
    ctx.nextTerritories = supplyAdvance.territories;
    ctx.territoriesCloned = true;
  }
  if (
    supplyAdvance.playerStarvingCount > 0 &&
    ctx.nextWars.length > 0 &&
    nextTick % 4 === 0
  ) {
    ctx.toasts.push(
      `⚠️ İkmal Hattı Çöktü: ${supplyAdvance.playerStarvingCount} cephe birliğimiz erzak tolerans süresini aştı (-moral / yıpranma)!`
    );
  }

  // 3B-5. January 1 Annual World & Local Newspaper Edition (Conquerors 3.1 New Year Press)
  if (isNewYearDayTick(nextTick, gameMode)) {
    const edition = generateAnnualNewspaperEdition({
      tick: nextTick,
      gameMode,
      playerNationId,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      movements: ctx.nextMovements,
      newsEvents: ctx.nextNewsEvents,
      previousEdition: input.previousAnnualNewspaper ?? null,
    });
    ctx.triggeredAnnualNewspaper = edition;
    const topLeader = edition.topPowers[0];
    ctx.appendNews(
      `${edition.year} Yılbaşı Cihan & Yerel Gazetesi Yayımlandı`,
      topLeader
        ? `Yeni yıl bülteni hazırlandı: ${topLeader.nationName} küresel güç sıralamasında 1. sırada yer alırken komşu cephe raporları güncellendi.`
        : `${edition.year} yılı Dünya ve Yerel Basın özel sayısı yayımlandı.`,
      'ECONOMY'
    );
  }

  // 3C. Monthly Dynamic Ruler Mortality & Election Succession Check (Every 30 days — zero FPS overhead)
  if (nextTick > 0 && nextTick % 30 === 0) {
    const currentSeason = getGameSeason(nextTick);
    const succRes = evaluateMonthlyDynastySuccession({
      nextTick,
      gameMode,
      playerNationId,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      wars: ctx.nextWars,
      movements: ctx.nextMovements,
      isWinter: currentSeason.id === 'WINTER',
      worldSeed: input.worldSeed ?? 1440,
      suppressPlayerModal: Boolean(ctx.triggeredCrisis),
    });

    if (succRes.updatedNations) {
      ctx.nextNations = succRes.updatedNations;
      ctx.nationsCloned = true;
    }
    for (const item of succRes.newsItems) {
      ctx.appendNews(item.title, item.description, item.type);
    }
    for (const alert of succRes.playerAlerts) {
      ctx.toasts.push(alert);
    }
    if (succRes.playerSuccessionEvent) {
      ctx.triggeredSuccession = succRes.playerSuccessionEvent;
      ctx.shouldPause = true;
      ctx.sounds.push('WAR_DRUM');
    }
  }

  // 4. Periodic Interactive Cabinet Crisis / Opportunity Event
  const latestPlayer = ctx.nextNations[playerNationId];
  const hasChallenges =
    latestPlayer &&
    (latestPlayer.treasury < 2500 ||
      latestPlayer.inflation > 12 ||
      ctx.nextWars.length > 0 ||
      latestPlayer.stability < 80);

  if (
    !ctx.triggeredSuccession &&
    settings.crisisFrequencyDays > 0 &&
    nextTick > 0 &&
    nextTick % settings.crisisFrequencyDays === 0 &&
    (hasChallenges || Math.random() < 0.4)
  ) {
    ctx.triggeredCrisis = pickEligibleCrisisEvent(gameMode);
    ctx.shouldPause = true;
    ctx.sounds.push('WAR_DRUM');
  }
}
