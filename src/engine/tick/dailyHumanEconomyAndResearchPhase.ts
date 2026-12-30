import type { ActiveResearchProject } from '../../types/game';
import { getTechTreeForMode } from '../../data/world2026Data';
import {
  calculateNationEconomy,
  computeNationManpowerCap,
  formatGameDate,
} from '../simulationEngine';
import { getNavalFleetBlockadedTerritoryIds } from '../navalBlockadeMemo';
import { serviceLoans } from '../loanEngine';
import { pickNextAutoResearchTech } from '../actions/techAndReformActions';
import { getRulerModifiers } from '../dynastyAndSuccessionEngine';
import {
  computeCivilizationLegacyModifiers,
  getAffordableCivilizationLegacies,
  getNationLegacyPoints,
} from '../civilizationLegacyEngine';
import {
  computeTechAdvantageModifiers,
  computeTechResearchCost,
  getTechCompletionAdvantageReward,
  areTechPrerequisitesMet,
} from '../researchAndAdvantagesEngine';
import { computeNationHospitalWarExhaustionFactor } from '../energyAndConstructionEngine';
import { clampInflation, computeDailyInflationDrift } from '../core/snowballBalance';
import type { TickContext } from './tickContext';

/**
 * Daily naval blockade unrest pressure plus per-human-nation daily economy,
 * active/queued/auto research progression, manpower, war exhaustion, AE decay,
 * diplomacy points, and civilization legacy readiness checks.
 */
export function runDailyHumanEconomyAndResearchPhase(ctx: TickContext): void {
  const { nextTick, gameMode, playerNationId } = ctx;

  // Apply daily naval blockade unrest pressure on hostile coastal provinces blockaded by real NavalFleets
  if (ctx.nextNavalFleets.length > 0 && ctx.nextWars.length > 0) {
    const blockadedPorts = getNavalFleetBlockadedTerritoryIds(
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

    // Inflation drift is computed via shared snowballBalance rules below once war/territory stats are gathered.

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
          !areTechPrerequisitesMet(queuedDef, unlockedTechs)
        ) {
          // Prereq not met -> drop broken/stale queue head and check next
          nextResearchQueue = nextResearchQueue.slice(1);
          continue;
        }
        nextResearchQueue = nextResearchQueue.slice(1);
        const aot = computeTechResearchCost({
          tech: queuedDef,
          tick: nextTick,
          gameMode,
          unlockedTechs,
          techTree: modeTechTree,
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
        const aot = computeTechResearchCost({
          tech: autoNext,
          tick: nextTick,
          gameMode,
          unlockedTechs,
          techTree: modeTechTree,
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
        // v1.7.0: live re-check — the tek-dal surcharge can only raise the cost, so we take the min
        // (same as the old live-AoT behaviour: never punish an already-started project).
        const liveAot = computeTechResearchCost({
          tech: activeTechDef,
          tick: nextTick,
          gameMode,
          unlockedTechs,
          techTree: modeTechTree,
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
        const isRepeatableResearch = techDef?.repeatable === true;
        if (!isRepeatableResearch) unlockedTechs.push(activeProj.techId);
        nextResearchQueue = nextResearchQueue.filter(
          (id) => id !== activeProj!.techId
        );
        delete researchProgressByTech[activeProj.techId];
        activeProj = null;
        const advantageReward = getTechCompletionAdvantageReward(
          unlockedTechs.length + (isRepeatableResearch ? 1 : 0)
        );
        nextTechAdvantagePoints += advantageReward;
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
            const nextAot = computeTechResearchCost({
              tech: nextTech,
              tick: nextTick,
              gameMode,
              unlockedTechs,
              techTree: modeTechTree,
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

        const completionMsg = isRepeatableResearch
          ? `Sonsuz Araştırma tamamlandı! +${advantageReward} Teknoloji Avantaj Puanı kazandınız.${autoChainedName ? ` Yeni araştırma otomatik başladı: ${autoChainedName}.` : ' Yeniden araştırmaya hazır.'}`
          : routeChainedName
          ? `Araştırma Tamamlandı: ${techName}! +${advantageReward} Teknoloji Avantaj Puanı. Rota devam ediyor → Sıradaki: ${routeChainedName}.`
          : techDef?.branch === 'MILITARY'
          ? autoChainedName
            ? `Araştırma Tamamlandı: ${techName}! +${advantageReward} Teknoloji Avantaj Puanı kazandınız. Sıradaki proje otomatik başladı: ${autoChainedName}.`
            : `Araştırma Tamamlandı: ${techName}! +${advantageReward} Teknoloji Avantaj Puanı kazandınız ve yeni askeri birlikler açıldı.`
          : autoChainedName
          ? `Araştırma Tamamlandı: ${techName}! +${advantageReward} Teknoloji Avantaj Puanı kazandınız. Sıradaki proje otomatik başladı: ${autoChainedName}.`
          : `Araştırma Tamamlandı: ${techName}! +${advantageReward} Teknoloji Avantaj Puanı kazandınız.`;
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
            description: isRepeatableResearch
              ? `${pNation.name}, sonsuz araştırmayı tamamladı ve +${advantageReward} Teknoloji Avantaj Puanı kazandı. Bu araştırma yeniden başlatılabilir.`
              : `${pNation.name}, "${techName}" araştırmasını tamamladı ve +${advantageReward} Teknoloji Avantaj Puanı kazandı.`,
          },
          ...ctx.nextNewsEvents,
        ].slice(0, 60);
      }
    }

    const playerMpCap = computeNationManpowerCap(pNation, ctx.nextTerritories, ctx.gameMode);
    const nextPlayerManpower =
      pNation.manpower >= playerMpCap
        ? pNation.manpower
        : Math.min(playerMpCap, pNation.manpower + econ.dailyManpower);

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
    const humanOwnedForHospital = Object.values(ctx.nextTerritories).filter(
      (t) => t && t.ownerId === humanId && !t.isOccupied && !t.rebelHeld
    );
    const humanEffectiveProvs = Math.max(
      1,
      humanOwnedForHospital.reduce((sum, t) => sum + (t.isDenseSubDistrict ? 0.12 : 1), 0)
    );
    const dailyInflationDelta = computeDailyInflationDrift({
      treasury: pNation.treasury,
      netDailyGold: econ.netDailyGold,
      taxRate: pNation.taxRate || 25,
      effectiveProvinces: humanEffectiveProvs,
      inflationRelief: econ.inflationRelief,
      hasCentralBankReform: pNation.enactedReforms.includes('ref_central_bank'),
      activeWarCount: playerActiveWarCount,
      warExhaustion: pNation.warExhaustion || 0,
    });
    const hospitalWe = computeNationHospitalWarExhaustionFactor(humanOwnedForHospital);
    const nextPlayerWarExhaustion =
      playerActiveWarCount > 0
        ? Math.min(
            100,
            Number(
              (
                (pNation.warExhaustion || 0) +
                playerActiveWarCount * 1.15 * weTechFactor * hospitalWe.buildupMult
              ).toFixed(2)
            )
          )
        : Math.max(
            0,
            Number(
              ((pNation.warExhaustion || 0) - (0.85 + hospitalWe.dailyDecayBonus)).toFixed(2)
            )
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

    // v1.7.18 — günlük kredi servisi: faiz işler, taksitler hazineden kesilir.
    const treasuryAfterIncome = pNation.treasury + econ.netDailyGold;
    const loanService =
      (pNation.loans?.length ?? 0) > 0
        ? serviceLoans({ ...pNation, treasury: treasuryAfterIncome }, nextTick)
        : null;

    if (loanService?.defaulted) {
      ctx.toasts.push(
        `⚠️ Kredi Temerrüdü: ${pNation.name} borcunu ödeyemedi — ${Math.round(loanService.restructured)} Altın yeniden yapılandırıldı, kredi notu düştü.`
      );
      ctx.sounds.push('DEFEAT');
    }

    ctx.writeNation(humanId, {
      ...pNation,
      treasury: loanService ? loanService.nation.treasury : treasuryAfterIncome,
      ...(loanService
        ? { loans: loanService.nation.loans, creditScore: loanService.nation.creditScore }
        : {}),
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
      inflation: clampInflation((pNation.inflation || 0) + dailyInflationDelta),
      warExhaustion: nextPlayerWarExhaustion,
      aggressiveExpansion: Math.max(
        0,
        Number((pNation.aggressiveExpansion - dailyAeDecay).toFixed(2))
      ),
    });
  }
}
