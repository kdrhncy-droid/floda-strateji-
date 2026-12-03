import type { DiplomaticEnvoy } from '../../types/game';
import {
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../simulationEngine';
import { evaluateMultiProvinceAiTurn } from '../aiAndRebellionEngine';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import {
  evaluateDailyAllianceExpirations,
  evaluateDailyMilitaryAccessExpirations,
} from '../diplomaticRealismEngine';
import { advanceWarJustificationsOnTick } from '../warJustificationEngine';
import { evaluateAiMilitaryAidOnTick } from '../actions/militaryAidActions';
import type { TickContext } from './tickContext';

/**
 * Daily diplomacy maintenance, strategic multi-province AI decisions (every 3 days),
 * and War Justification (Casus Belli) progression & AI war execution.
 */
export function runDailyDiplomacyAndAiTurnsPhase(ctx: TickContext): void {
  const { input, nextTick, gameMode, playerNationId, settings } = ctx;

  // Expire stale incoming diplomatic offer if player ignored it past expiry
  if (
    input.activeIncomingOffer &&
    nextTick >= input.activeIncomingOffer.expiresTick
  ) {
    ctx.clearIncomingOffer = true;
  }

  // Daily Diplomatic Envoys (İlişki Geliştir / İlişki Düşür gradual progression & auto-stop)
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

  // Daily 5-Year Alliance Expiration & Automatic Renewal Check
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

  // Periodic AI Military Aid dispatch (every 5 days during active wars)
  if (nextTick > 0 && nextTick % 5 === 0 && ctx.nextWars.length > 0) {
    const aiAidRes = evaluateAiMilitaryAidOnTick({
      nextTick,
      gameMode,
      playerNationId,
      nations: ctx.nextNations,
      territories: ctx.nextTerritories,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      battles: ctx.nextBattles,
      newsEvents: ctx.nextNewsEvents,
    });
    if (aiAidRes.changed) {
      ctx.nextNations = aiAidRes.nations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = aiAidRes.territories;
      ctx.territoriesCloned = true;
      ctx.nextRelations = aiAidRes.relations;
      ctx.nextNewsEvents = aiAidRes.newsEvents;
      for (const msg of aiAidRes.playerToasts) {
        ctx.toasts.push(msg);
        ctx.sounds.push('TREATY');
      }
    }
  }

  // Daily Temporary / Wartime Military Access Expiration Check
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

  // Daily Incoming Diplomatic Offer Queue Expiry & War Pruning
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

  // Multi-Province Strategic AI Decisions (Every 3 days — 2 distinct seeded actors in live campaigns)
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

  // Daily War Justification (Casus Belli) Progression & AI War Execution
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
}
