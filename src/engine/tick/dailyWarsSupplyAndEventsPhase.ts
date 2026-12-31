import { repairOrphanedOccupations } from '../core/orphanedOccupation';
import { restoreOccupiedTerritoryToOwner } from '../actions/peaceSettlementHelpers';
import { createNavalExpeditionSupplyChecker } from './navalExpeditionSupply';
import type { ActiveWar } from '../../types/game';
import { evaluateWorldCoalitionAt100AE, formatGameDate, isAtWar } from '../simulationEngine';
import { buildEnemyPeaceDictateOffer } from '../ai/aiPeaceSettlements';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import { getGameSeason } from '../seasonSupplyAndAiProfile';
import { evaluateMonthlyDynastySuccession } from '../dynastyAndSuccessionEngine';
import {
  advanceDailySupplyLineCounters,
  detectThreatenedPlayerSupplyChokepoint,
} from '../supplyLineEngine';
import {
  generateAnnualNewspaperEdition,
  isNewYearDayTick,
} from '../annualNewspaperEngine';
import { getRealisticGeopoliticsModifiers } from '../realisticGeopolitics';
import { pickEligibleCrisisEvent, TickContext } from './tickContext';
import {
  applyEpidemicMonthlyImpact,
  buildEpidemicCrisis,
  chooseAiEpidemicPolicy,
  createActiveEpidemic,
  selectHistoricalEpidemic,
} from '../epidemicEngine';
import { pruneExpiredAndWarTradeConcessions } from '../economy/tradeConcessionEngine';

/**
 * End-of-day world integrity & narrative events phase:
 * - Regional coalition checks (100 AE default, 65 AE in Realistic)
 * - Zombie war pruning, 100% occupation warscore clamp, and Enemy Peace Dictate trigger
 * - Stranded stationed army evacuation & daily supply-line connectivity counters
 * - January 1 Annual Newspaper, Monthly Dynasty Succession, and Periodic Cabinet Crisis events
 */
export function runDailyWarsSupplyAndEventsPhase(ctx: TickContext): void {
  const { input, nextTick, gameMode, playerNationId, settings, campaignDifficulty } = ctx;
  const realisticMods = getRealisticGeopoliticsModifiers(campaignDifficulty, settings.aiAggressiveness);

  // Daily coalition check: eligible nearby nations may oppose any living nation at coalition threshold
  // (Automatic annexation / capitulation has been intentionally removed — all conquests are decided at the Peace Table.)
  for (const n of Object.values(ctx.nextNations)) {
    if (!n || n.isEliminated || (n.aggressiveExpansion || 0) < realisticMods.coalitionAeThreshold) continue;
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
      coalitionAeThreshold: realisticMods.coalitionAeThreshold,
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
        if (coalitionRes.warAnnouncement.isPlayerDefender) {
          ctx.sounds.push('WAR_DRUM');
          ctx.shouldPause = true;
        }
      }
    }
  }

  // Prune Zombie Wars only where an entire side is truly eliminated (preserve 100%-occupied nations until Peace Treaty!)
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

    // Check for 100/100 Enemy Victory against the Player -> Trigger AoH3 Enemy Peace Dictate Modal!
    // Covers BOTH wars where the player is the primary war leader AND coalition wars where the player has lost all homeland provinces!
    if (ctx.nextNations[playerNationId] && !input.activeEnemyPeaceDictate && !ctx.triggeredEnemyPeaceDictate) {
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
          gameMode,
        });
        if (dictateOffer) {
          ctx.triggeredEnemyPeaceDictate = dictateOffer;
          ctx.shouldPause = true;
          ctx.sounds.push('DEFEAT');
        }
      }
    }
  }

  // Expire finished 5–10 year trade concessions or void concessions broken by war (zero-alloc when none active)
  const concessionPrune = pruneExpiredAndWarTradeConcessions(
    ctx.nextNations,
    ctx.nextWars,
    nextTick,
    playerNationId
  );
  if (concessionPrune.changedNations.length > 0) {
    for (const item of concessionPrune.changedNations) {
      const target = ctx.nextNations[item.nationId];
      if (target) {
        ctx.writeNation(item.nationId, {
          ...target,
          tradeConcessions: item.nextConcessions,
        });
      }
    }
    for (const msg of concessionPrune.playerToasts) {
      ctx.toasts.push(msg);
    }
  }

  // Recover legacy orphaned occupations after war pruning without touching
  // territories whose original owner is alive or whose occupier is still at war.
  const occupationRepair = repairOrphanedOccupations({ territories: ctx.nextTerritories, nations: ctx.nextNations, wars: ctx.nextWars });
  if (occupationRepair.repairedIds.length) {
    ctx.nextTerritories = occupationRepair.territories;
    ctx.territoriesCloned = true;
    const playerRepairs = occupationRepair.repairedIds.filter((id) => ctx.nextTerritories[id].ownerId === playerNationId);
    if (playerRepairs.length) ctx.toasts.push(`Barış sonrası kalmış ${playerRepairs.length} geçici işgal düzeltildi: ${playerRepairs.map((id) => ctx.nextTerritories[id].name).join(', ')} artık kalıcı toprağınız.`);
  }

  // Also restore any wartime occupation over a living nation's territory (e.g. player territory held by a former enemy ally) when those two nations are no longer at war!
  // Track stationed armies in the same pass to avoid rescanning all 4,017 territories.
  let hasAnyStationed = false;
  for (const t of Object.values(ctx.nextTerritories)) {
    if (!t) continue;
    if (!hasAnyStationed && t.stationedArmies && t.stationedArmies.length > 0) {
      hasAnyStationed = true;
    }
    if (!t.isOccupied) continue;
    const rightfulOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (!rightfulOwner || rightfulOwner === t.ownerId) continue;
    if (ctx.nextNations[rightfulOwner]?.isEliminated) continue;
    if (isAtWar(ctx.nextWars, t.ownerId, rightfulOwner)) continue;
    if (!ctx.territoriesCloned) {
      ctx.nextTerritories = { ...ctx.nextTerritories };
      ctx.territoriesCloned = true;
    }
    if (!ctx.nationsCloned) {
      ctx.nextNations = { ...ctx.nextNations };
      ctx.nationsCloned = true;
    }
    restoreOccupiedTerritoryToOwner(ctx.nextTerritories, ctx.nextNations, ctx.nextTerritories[t.id], rightfulOwner);
  }

  // Safely evacuate any stranded stationed armies whose host province no longer grants access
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

  // Daily Supply-Line Connectivity & 5-Day Grace / Starvation Morale Progression
  const supplyAdvance = advanceDailySupplyLineCounters({
    territories: ctx.nextTerritories,
    nations: ctx.nextNations,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
    seaArmies: ctx.nextSeaArmies,
    playerNationId,
    isNavalExpeditionSupplied: createNavalExpeditionSupplyChecker({ territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars, navalFleets: ctx.nextNavalFleets, seaArmies: ctx.nextSeaArmies }),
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
  } else if (ctx.nextWars.length > 0 && nextTick % 5 === 0) {
    const supplyThreat = detectThreatenedPlayerSupplyChokepoint({
      playerNationId,
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      movements: ctx.nextMovements,
      battles: ctx.nextBattles,
      seaArmies: ctx.nextSeaArmies,
    });
    if (
      supplyThreat &&
      !ctx.toasts.some((msg) => msg.includes('İkmal Hattı Tehlikede'))
    ) {
      ctx.toasts.push(`⚠️ ${supplyThreat.warningText}`);
    }
  }

  // January 1 Annual World & Local Newspaper Edition (Conquerors 3.1 New Year Press)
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

  // Monthly Dynamic Ruler Mortality & Election Succession Check (Every 30 days — zero FPS overhead)
  if (nextTick > 0 && nextTick % 30 === 0) {
    const epidemicImpact = applyEpidemicMonthlyImpact({
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      tick: nextTick,
      dateStr: formatGameDate(nextTick, gameMode),
    });
    if (epidemicImpact.nations !== ctx.nextNations) {
      ctx.nextNations = epidemicImpact.nations;
      ctx.nationsCloned = true;
    }
    if (epidemicImpact.territories !== ctx.nextTerritories) {
      ctx.nextTerritories = epidemicImpact.territories;
      ctx.territoriesCloned = true;
    }
    for (const event of epidemicImpact.newsEvents) {
      ctx.appendNews(event.title, event.description, event.type);
    }

    // Five-year cadence: a deterministic historical pathogen enters the world;
    // AI chooses immediately, while the player receives the two-option bulletin.
    const hasActiveEpidemic = Object.values(ctx.nextNations).some((nation) => nation.activeEpidemic);
    const epidemicEnabledScenario = gameMode === 'WW2_1934' || gameMode === 'STANDARD_2026';
    if (epidemicEnabledScenario && nextTick % 1800 === 0 && !hasActiveEpidemic) {
      const template = selectHistoricalEpidemic(gameMode, nextTick, input.worldSeed ?? 1440);
      const epidemic = createActiveEpidemic(template, nextTick);
      const epidemicNations = { ...ctx.nextNations };
      for (const nation of Object.values(ctx.nextNations)) {
        if (nation.isEliminated) continue;
        epidemicNations[nation.id] = {
          ...nation,
          activeEpidemic: {
            ...epidemic,
            policy: nation.id === playerNationId ? undefined : chooseAiEpidemicPolicy(nation),
          },
        };
      }
      ctx.nextNations = epidemicNations;
      ctx.nationsCloned = true;
      ctx.appendNews(
        `Dünya Sağlık Bülteni: ${epidemic.name}`,
        `${epidemic.pathogen} kaynaklı salgın ülkeler arasında yayılmaya başladı. Hastane yatırımları ve sağlık politikaları ölüm oranını azaltır.`,
        'REFORM'
      );
      const playerEpidemic = ctx.nextNations[playerNationId]?.activeEpidemic;
      if (playerEpidemic) {
        ctx.triggeredCrisis = buildEpidemicCrisis(playerEpidemic, template);
        ctx.shouldPause = true;
      }
    }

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
    }
  }

  // Periodic Interactive Cabinet Crisis / Opportunity Event
  const latestPlayer = ctx.nextNations[playerNationId];
  const hasChallenges =
    latestPlayer &&
    (latestPlayer.treasury < 2500 ||
      latestPlayer.inflation > 12 ||
      ctx.nextWars.length > 0 ||
      latestPlayer.stability < 80);

  if (
    Boolean(latestPlayer) &&
    !ctx.triggeredSuccession &&
    !ctx.triggeredCrisis &&
    settings.crisisFrequencyDays > 0 &&
    nextTick > 0 &&
    nextTick % settings.crisisFrequencyDays === 0 &&
    (hasChallenges || Math.random() < 0.4)
  ) {
    ctx.triggeredCrisis = pickEligibleCrisisEvent(gameMode);
    ctx.shouldPause = true;
  }
}
