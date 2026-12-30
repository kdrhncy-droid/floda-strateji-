import { captureAnnexedPortFleets } from '../annexedNavalSpoils';
import type { ActiveWar, DiplomaticEnvoy, DiplomaticRelation, Nation } from '../../types/game';
import {
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../simulationEngine';
import { evaluateSimultaneousAiTurnBatch } from '../aiAndRebellionEngine';
import { evacuateInvalidStationedArmies } from '../core/stationedArmyHelpers';
import {
  evaluateDailyAllianceExpirations,
  evaluateDailyMilitaryAccessExpirations,
} from '../diplomaticRealismEngine';
import { advanceWarJustificationsOnTick } from '../warJustificationEngine';
import { evaluateAiMilitaryAidOnTick } from '../actions/militaryAidAiDispatcher';
import { advanceNationSpyNetworksDaily } from '../espionageIntelEngine';
import { advanceDailyMilitaryBases } from '../militaryBaseEngine';
import { runArmyConsolidationPhase } from './armyConsolidationPhase';
import type { TickContext } from './tickContext';

/**
 * Pure daily progression for ongoing AI Damage Relations campaigns (AoH3-aligned):
 * Drops relation score by -1 every 2 days while active, and auto-clears when expired,
 * at war, allied, or when either nation is eliminated. Never locks player IMPROVE.
 */
export function advanceAiDamageRelationsDaily(params: {
  nextTick: number;
  relations: Record<string, DiplomaticRelation>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
}): { changed: boolean; relations: Record<string, DiplomaticRelation> } {
  const { nextTick, relations, nations, wars } = params;
  let changed = false;
  let nextRelations = relations;

  for (const [rKey, rel] of Object.entries(relations)) {
    if (!rel || typeof rel.aiDamageRelationsUntilTick !== 'number') continue;
    const natA = nations[rel.nationA];
    const natB = nations[rel.nationB];
    const shouldStop =
      nextTick >= rel.aiDamageRelationsUntilTick ||
      !natA ||
      !natB ||
      natA.isEliminated ||
      natB.isEliminated ||
      rel.isAllied ||
      Boolean(rel.allianceType) ||
      Boolean(isAtWar(wars, rel.nationA, rel.nationB)) ||
      rel.score <= -100;

    if (shouldStop) {
      if (!changed) {
        nextRelations = { ...relations };
        changed = true;
      }
      const cleaned = { ...rel };
      delete cleaned.aiDamageRelationsUntilTick;
      delete cleaned.aiDamageRelationsActorId;
      nextRelations[rKey] = cleaned;
      continue;
    }

    if (nextTick % 2 === 0) {
      if (!changed) {
        nextRelations = { ...relations };
        changed = true;
      }
      nextRelations[rKey] = {
        ...rel,
        score: Math.max(-100, rel.score - 1),
      };
    }
  }

  return { changed, relations: nextRelations };
}

/**
 * AI turu kovalama eşikleri (v1.7.10).
 * - 60+ yaşayan AI ülkesi varsa tur 3 kovaya bölünür (her ülke 3 günde bir tur alır).
 * - Daha küçük dünyalarda tek kova: eski davranış korunur.
 */
export const AI_TURN_BUCKET_NATION_THRESHOLD = 60;
export const AI_TURN_BUCKET_COUNT = 3;

/** Yaşayan (elenmemiş, insan olmayan) AI ülke sayısı — kova kararı için. */
export function countLivingAiNations(ctx: TickContext): number {
  let count = 0;
  for (const nation of Object.values(ctx.nextNations)) {
    if (!nation || nation.isEliminated) continue;
    if (ctx.humanNationIdSet.has(nation.id)) continue;
    count += 1;
  }
  return count;
}

/**
 * Daily diplomacy maintenance, strategic multi-province AI decisions (every 3 days),
 * and War Justification (Casus Belli) progression & AI war execution.
 */
export function runDailyDiplomacyAndAiTurnsPhase(ctx: TickContext): void {
  const { input, nextTick, gameMode, playerNationId, settings } = ctx;

  // 0. AoH3 Ana Ordu / Otomatik Birleşme: AI turunun en başında dağınık ordular toplanır,
  //    böylece aşağıdaki tüm stratejik ve savaş kararları bütünleşmiş ordular üzerinden verilir.
  runArmyConsolidationPhase(ctx);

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
        continue;
      }

      remainingEnvoys.push({
        ...envoy,
        daysRemaining: nextRem,
      });
    }
    ctx.nextEnvoys = remainingEnvoys;
  }

  // Daily continuous AI Damage Relations progression (-1 every 2 days; auto-clears on expiry/war/alliance)
  const aiDmgRes = advanceAiDamageRelationsDaily({
    nextTick,
    relations: ctx.nextRelations,
    nations: ctx.nextNations,
    wars: ctx.nextWars,
  });
  if (aiDmgRes.changed) {
    ctx.nextRelations = aiDmgRes.relations;
  }

  // Daily Intelligence Spy Networks progression & upkeep
  const spyTickRes = advanceNationSpyNetworksDaily({
    nextTick,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
  });
  if (spyTickRes.changed) {
    ctx.nextNations = spyTickRes.nations;
    ctx.nationsCloned = true;
    for (const msg of spyTickRes.playerToasts) {
      ctx.toasts.push(msg);
    }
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
      movements: ctx.nextMovements,
      seaArmies: ctx.nextSeaArmies,
      newsEvents: ctx.nextNewsEvents,
    });
    if (aiAidRes.changed) {
      ctx.nextNations = aiAidRes.nations;
      ctx.nationsCloned = true;
      ctx.nextTerritories = aiAidRes.territories;
      ctx.territoriesCloned = true;
      ctx.nextRelations = aiAidRes.relations;
      ctx.nextNewsEvents = aiAidRes.newsEvents;
      if (aiAidRes.pendingPlayerOffers.length > 0) {
        ctx.pendingMilitaryAidOffers.push(...aiAidRes.pendingPlayerOffers);
        ctx.shouldPause = true;
      }
      for (const msg of aiAidRes.playerToasts) {
        ctx.toasts.push(msg);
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

  // Daily 5-Year Military Base rent transfers, expiry & war cleanup
  const baseTickRes = advanceDailyMilitaryBases({
    nextTick,
    playerNationId,
    nations: ctx.nextNations,
    relations: ctx.nextRelations,
    wars: ctx.nextWars,
  });
  if (baseTickRes.nationsChanged) {
    ctx.nextNations = baseTickRes.nations;
    ctx.nationsCloned = true;
  }
  if (baseTickRes.changed) {
    ctx.nextRelations = baseTickRes.relations;
    if (baseTickRes.expiredPairs.length > 0) {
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
    for (const msg of baseTickRes.playerToasts) {
      ctx.toasts.push(msg);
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

  // Simultaneous Multi-Nation Strategic AI Decisions (her 3 günde bir, ülke başına).
  //
  // v1.7.10 — AI turu günlere yayılıyor: 182 ülkelik 2026 dünyasında tek tick'te
  // tüm ülkeleri değerlendirmek 700 ms'ye varan kare takılmasına yol açıyordu.
  // Ülke sayısı eşiğin üzerindeyken her gün yalnızca bir kova (1/3) çalışır ve
  // her ülke yine tam olarak 3 günde bir tur alır (kimlik bazlı sabit kova).
  // Küçük dünyalarda (testler, mini senaryolar) davranış birebir eskisi gibi.
  const livingAiCount = countLivingAiNations(ctx);
  const aiBucketCount =
    livingAiCount >= AI_TURN_BUCKET_NATION_THRESHOLD ? AI_TURN_BUCKET_COUNT : 1;
  const shouldRunAiTurns =
    aiBucketCount === 1 ? nextTick % 3 === 0 : true;
  if (shouldRunAiTurns) {
    const batchRes = evaluateSimultaneousAiTurnBatch({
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
      campaignDifficulty: ctx.campaignDifficulty,
      worldSeed: input.worldSeed,
      warJustifications: ctx.nextWarJustifications,
      hasActiveIncomingOffer: ctx.nextIncomingOffers.length >= 6,
      ...(aiBucketCount > 1
        ? { nationBucketIndex: nextTick % aiBucketCount, nationBucketCount: aiBucketCount }
        : {}),
    });

    if (batchRes.updatedNations && batchRes.updatedTerritories) {
      ctx.nextNavalFleets = captureAnnexedPortFleets({ beforeNations: ctx.nextNations, afterNations: batchRes.updatedNations, beforeTerritories: ctx.nextTerritories, afterTerritories: batchRes.updatedTerritories, fleets: ctx.nextNavalFleets, battles: ctx.nextNavalBattles });
    }
    if (batchRes.updatedNations) {
      ctx.nextNations = batchRes.updatedNations;
      ctx.nationsCloned = true;
    }
    if (batchRes.updatedTerritories) {
      ctx.nextTerritories = batchRes.updatedTerritories;
      ctx.territoriesCloned = true;
    }
    if (batchRes.updatedWars) {
      ctx.nextWars = batchRes.updatedWars;
    }
    if (batchRes.updatedRelations) {
      ctx.nextRelations = batchRes.updatedRelations;
    }
    if (batchRes.newMovements.length > 0) {
      ctx.nextMovements = [...ctx.nextMovements, ...batchRes.newMovements];
    }
    if (batchRes.newWarJustifications.length > 0) {
      const existing = ctx.nextWarJustifications || [];
      const merged = [...existing];
      let addedAny = false;
      for (const just of batchRes.newWarJustifications) {
        const dup = merged.some(
          (j) =>
            j.attackerId === just.attackerId &&
            j.targetNationId === just.targetNationId
        );
        if (!dup) {
          merged.push(just);
          addedAny = true;
          if (ctx.humanNationIdSet.has(just.targetNationId)) {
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
      if (addedAny) {
        ctx.nextWarJustifications = merged;
      }
    }
    for (const newWar of batchRes.newWars) {
      const involvesPlayer =
        newWar.attackers.includes(playerNationId) ||
        newWar.defenders.includes(playerNationId);
      if (involvesPlayer) {
        const attNat = ctx.nextNations[newWar.attackerId];
        const defNat = ctx.nextNations[newWar.defenderId];
        if (attNat && defNat) {
          ctx.warAnnouncements.push({
            id: `war_ann_${newWar.id}`,
            warId: newWar.id,
            attackerId: attNat.id,
            defenderId: defNat.id,
            attackerName: attNat.name,
            defenderName: defNat.name,
            isPlayerAttacker: newWar.attackers.includes(playerNationId),
            isPlayerDefender: newWar.defenders.includes(playerNationId),
            alliesJoinedNames: [...newWar.attackers, ...newWar.defenders]
              .filter((id) => id !== attNat.id && id !== defNat.id)
              .map((id) => ctx.nextNations[id]?.name)
              .filter((name): name is string => Boolean(name)),
            createdAtMs: Date.now(),
          });
          ctx.sounds.push('WAR_DRUM');
        }
      }
    }
    for (const item of batchRes.newsItems) {
      ctx.appendNews(item.title, item.description, item.type, item.diplomaticIncident);
    }
    for (const msg of batchRes.playerAlerts) {
      ctx.toasts.push(msg);
    }
    for (const offer of batchRes.incomingOffers) {
      ctx.enqueueIncomingOffer(offer);
    }
    if (batchRes.postPeaceAssimilationPrompt) {
      ctx.postPeaceAssimilationPrompt = batchRes.postPeaceAssimilationPrompt;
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
