import { ActiveBattle, Nation, Territory } from '../../../types/game';
import { isAtWar } from '../../simulationEngine';
import { computeEncircledProvinceIds } from '../../seasonSupplyAndAiProfile';
import {
  computeNationalSupplyCapacity,
  NationalSupplyCapacityProfile,
} from '../../nationalSupplyEngine';
import { scaleUnits } from '../../core/unitHelpers';
import {
  appendOwnArmyStackToTerritory,
  markBattleSurvivorsForRecovery,
} from '../../core/separateArmiesHelpers';
import { stationArmyInTerritory } from '../../core/stationedArmyHelpers';
import { REBEL_DEFENDER_ID } from '../../core/rebelHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  createRetreatMovement,
  findRetreatDestination,
} from '../../core/armyRetreatHelpers';
import type { TickContext } from '../tickContext';
import {
  simulateBattleRounds,
  SimulateBattleRoundsResult,
} from './battleRoundSimulation';

function resolveAttackerVictory(
  ctx: TickContext,
  btl: ActiveBattle,
  target: Territory,
  defenderNation: Nation,
  isRebelBattle: boolean,
  sim: SimulateBattleRoundsResult,
  attInitial: number,
  defInitial: number,
  attLosses: number,
  initialDefLosses: number
): void {
  const { nextTick, playerNationId } = ctx;
  const { attTroops, defTroops, attUnits, defUnits, wallHp } = sim;
  const previousOwnerId = target.ownerId;
  const survivors = Math.max(0, attTroops);
  const scaledAttUnits = scaleUnits(attUnits, survivors / Math.max(1, attTroops));
  let defLosses = initialDefLosses;

  if (!isRebelBattle && defTroops > 0) {
    const hasForeignRelief = Boolean(
      btl.defenderReliefOwnerId &&
        btl.defenderReliefOwnerId !== target.ownerId &&
        (btl.defenderReliefInitialTroops || 0) > 0
    );
    const reliefShare = hasForeignRelief
      ? Math.min(1, (btl.defenderReliefInitialTroops || 0) / Math.max(1, defInitial))
      : 0;
    const localSurvivors = Math.max(0, defTroops - Math.round(defTroops * reliefShare));
    const recoveringShare = Math.max(
      0,
      Math.min(1, btl.defenderRecoveringFraction ?? 0)
    );
    const destroyedRecovering = Math.round(localSurvivors * recoveringShare);
    const retreatEligibleSurvivors = Math.max(
      0,
      localSurvivors - destroyedRecovering
    );
    defLosses += destroyedRecovering;
    const isBesiegerDefender =
      !hasForeignRelief && btl.defenderId !== target.ownerId && target.siege?.attackerId === btl.defenderId;
    const localOwnerId = isBesiegerDefender ? btl.defenderId : target.ownerId;
    const localNation = ctx.nextNations[localOwnerId] ?? defenderNation;
    const retreatDest =
      retreatEligibleSurvivors >= RETREAT_MIN_SURVIVORS
        ? findRetreatDestination({
            ownerId: localOwnerId,
            territories: ctx.nextTerritories,
            nation: localNation,
            battleTerritoryId: target.id,
          })
        : null;
    // The battle province is being lost and must never be its own destination.
    const safeDest =
      retreatDest?.id === target.id
        ? findRetreatDestination({
            ownerId: localOwnerId,
            territories: {
              ...ctx.nextTerritories,
              [target.id]: { ...target, isOccupied: true },
            },
            nation: localNation,
            battleTerritoryId: target.id,
          })
        : retreatDest;
    const retreat =
      safeDest && retreatEligibleSurvivors >= RETREAT_MIN_SURVIVORS
        ? createRetreatMovement({
            beaten: {
              ownerId: localOwnerId,
              troops: retreatEligibleSurvivors,
              units: scaleUnits(
                defUnits,
                retreatEligibleSurvivors / Math.max(1, defTroops)
              ),
              originalTroops: Math.max(
                retreatEligibleSurvivors,
                defInitial - (hasForeignRelief ? btl.defenderReliefInitialTroops || 0 : 0)
              ),
            },
            destination: safeDest,
            fromTerritoryId: target.id,
            id: `mv_retreat_def_${nextTick}_${btl.id}`,
            territories: ctx.nextTerritories,
          })
        : null;
    if (retreat) ctx.nextMovements.push(retreat);
    else defLosses += retreatEligibleSurvivors; // below minimum retreat size (5), unrecovered, or trapped without destination

    if (destroyedRecovering > 0) {
      if (localOwnerId === playerNationId) {
        ctx.toasts.push(
          `${target.name}'da toparlanmadan yakalanan ${destroyedRecovering.toLocaleString('tr-TR')} askerimiz imha edildi!`
        );
      } else if (btl.attackerId === playerNationId) {
        ctx.toasts.push(
          `${target.name}'da toparlanamayan ${destroyedRecovering.toLocaleString('tr-TR')} düşman askeri imha edildi!`
        );
      }
    }

    const reliefSurvivors = defTroops - localSurvivors;
    if (reliefSurvivors > 0 && hasForeignRelief && btl.defenderReliefOwnerId) {
      const reliefDest =
        reliefSurvivors >= RETREAT_MIN_SURVIVORS
          ? findRetreatDestination({
              ownerId: btl.defenderReliefOwnerId,
              territories: ctx.nextTerritories,
              nation: ctx.nextNations[btl.defenderReliefOwnerId],
              battleTerritoryId: target.id,
            })
          : null;
      const relief =
        reliefDest && reliefSurvivors >= RETREAT_MIN_SURVIVORS
          ? createRetreatMovement({
              beaten: {
                ownerId: btl.defenderReliefOwnerId,
                troops: reliefSurvivors,
                units: scaleUnits(defUnits, reliefSurvivors / Math.max(1, defTroops)),
                originalTroops: Math.max(
                  reliefSurvivors,
                  btl.defenderReliefInitialTroops || 0
                ),
              },
              destination: reliefDest,
              fromTerritoryId: target.id,
              id: `mv_retreat_relief_${nextTick}_${btl.id}`,
              territories: ctx.nextTerritories,
            })
          : null;
      if (relief) ctx.nextMovements.push(relief);
      else defLosses += reliefSurvivors;
    } else if (reliefSurvivors > 0) {
      defLosses += reliefSurvivors;
    }
  }

  if (target.ownerId === btl.attackerId && !isRebelBattle) {
    // Besieger had already taken the city or same owner -> merge victorious survivors into garrison (never drop!)
    ctx.writeTerritory(
      target.id,
      appendOwnArmyStackToTerritory(
        { ...target, castleWallHp: wallHp, siege: null },
        {
          troops: survivors,
          units: scaledAttUnits,
          recoverTargetTroops: Math.min(1000, attInitial),
        }
      )
    );
  } else {
    // Garrison defeated! Transition victorious army straight into city siege (0 -> 100/100 bar)
    const existingSiege =
      target.siege && target.siege.attackerId === btl.attackerId
        ? target.siege
        : null;
    const breachMomentum = existingSiege
      ? existingSiege.progress
      : Math.min(20, Math.max(0, Math.round((100 - wallHp) * 0.2)));

    ctx.writeTerritory(target.id, {
      ...target,
      garrison: 0,
      ownArmies: undefined,
      units: { infantry: 0, armor: 0, airDrone: 0 },
      castleWallHp: wallHp,
      siege: {
        territoryId: target.id,
        fromTerritoryId: btl.fromTerritoryId || existingSiege?.fromTerritoryId,
        attackerId: btl.attackerId,
        defenderId: isRebelBattle ? REBEL_DEFENDER_ID : previousOwnerId,
        attackerTroops: survivors,
        attackerUnits: scaledAttUnits,
        attackerRecoverTargetTroops: Math.min(1000, attInitial),
        ...(btl.attackerTechMultiplierOverride
          ? { attackerTechMultiplierOverride: btl.attackerTechMultiplierOverride }
          : {}),
        progress: breachMomentum,
        wallIntegrity: wallHp,
        startedTick: existingSiege?.startedTick ?? nextTick,
        ...(btl.continueRouteQueue?.length
          ? {
              continueRouteQueue: btl.continueRouteQueue,
              continueFinalDestinationId: btl.continueFinalDestinationId,
            }
          : {}),
      },
    });

    if (btl.attackerId === playerNationId) {
      ctx.toasts.push(
        `${target.name} savunması kırıldı! Kuşatma başladı (${Math.round(breachMomentum)}/100).`
      );
    } else if (previousOwnerId === playerNationId) {
      ctx.toasts.push(
        `${target.name} meydan savunması kaybedildi; düşman kuşatmaya başladı!`
      );
    }
  }

  const battleScoreGain = Math.max(
    4,
    Math.min(16, Math.round(4 + (attLosses + defLosses) / 1100))
  );
  const warOpponentId =
    btl.defenderId !== previousOwnerId && target.siege?.attackerId === btl.defenderId
      ? btl.defenderId
      : previousOwnerId;
  ctx.nextWars = ctx.nextWars.map((w) => {
    const involvesBoth =
      (w.attackers.includes(btl.attackerId) &&
        w.defenders.includes(warOpponentId)) ||
      (w.attackers.includes(warOpponentId) &&
        w.defenders.includes(btl.attackerId));
    if (!involvesBoth) return w;
    const isAttackerSide = w.attackers.includes(btl.attackerId);
    return {
      ...w,
      attackerWarScore: Math.max(
        -99,
        Math.min(
          99,
          w.attackerWarScore + (isAttackerSide ? battleScoreGain : -battleScoreGain)
        )
      ),
      casualtiesAttacker:
        w.casualtiesAttacker + (isAttackerSide ? attLosses : defLosses),
      casualtiesDefender:
        w.casualtiesDefender + (isAttackerSide ? defLosses : attLosses),
    };
  });
}

function resolveDefenderVictory(
  ctx: TickContext,
  btl: ActiveBattle,
  target: Territory,
  sim: SimulateBattleRoundsResult,
  attInitial: number,
  defInitial: number,
  defLosses: number
): void {
  const { nextTick, playerNationId } = ctx;
  const { attTroops, defTroops, attUnits, defUnits, wallHp } = sim;

  const defSurvivors = Math.max(0, defTroops);
  const scaledDefUnits = scaleUnits(defUnits, defSurvivors / Math.max(1, defTroops));
  if (
    btl.defenderReliefOwnerId &&
    btl.defenderReliefOwnerId !== target.ownerId &&
    (btl.defenderReliefInitialTroops || 0) > 0
  ) {
    const reliefShare = Math.min(
      1,
      (btl.defenderReliefInitialTroops || 0) /
        Math.max(1, btl.defenderInitialTroops || defTroops)
    );
    const reliefSurvivors = Math.round(defSurvivors * reliefShare);
    const localSurvivors = Math.max(0, defSurvivors - reliefSurvivors);
    const reliefUnits = scaleUnits(
      scaledDefUnits,
      reliefSurvivors / Math.max(1, defSurvivors)
    );
    const localUnits = {
      infantry: Math.max(0, scaledDefUnits.infantry - reliefUnits.infantry),
      armor: Math.max(0, scaledDefUnits.armor - reliefUnits.armor),
      airDrone: Math.max(0, scaledDefUnits.airDrone - reliefUnits.airDrone),
    };
    const keepStragglersLocal = reliefSurvivors > 0 && reliefSurvivors < RETREAT_MIN_SURVIVORS;
    const baseTerr = markBattleSurvivorsForRecovery(
      {
        ...target,
        garrison: localSurvivors + (keepStragglersLocal ? reliefSurvivors : 0),
        units: keepStragglersLocal
          ? {
              infantry: localUnits.infantry + reliefUnits.infantry,
              armor: localUnits.armor + reliefUnits.armor,
              airDrone: localUnits.airDrone + reliefUnits.airDrone,
            }
          : localUnits,
        castleWallHp: wallHp,
        siege: null,
      },
      Math.max(0, defInitial - (btl.defenderReliefInitialTroops || 0))
    );
    if (
      !keepStragglersLocal &&
      reliefSurvivors >= RETREAT_MIN_SURVIVORS &&
      btl.defenderReliefOwnerId !== playerNationId &&
      btl.defenderReliefOwnerId !== baseTerr.ownerId
    ) {
      ctx.writeTerritory(target.id, baseTerr);
      ctx.returnAttackerTroopsHome({
        attackerId: btl.defenderReliefOwnerId,
        troops: reliefSurvivors,
        units: reliefUnits,
        nearTerritoryId: target.id,
      });
    } else {
      const updatedTerr =
        !keepStragglersLocal && reliefSurvivors >= RETREAT_MIN_SURVIVORS
          ? stationArmyInTerritory(
              baseTerr,
              btl.defenderReliefOwnerId,
              reliefSurvivors,
              reliefUnits
            )
          : baseTerr;
      ctx.writeTerritory(target.id, updatedTerr);
    }
  } else if (btl.defenderId !== target.ownerId && target.siege?.attackerId === btl.defenderId) {
    ctx.writeTerritory(target.id, { ...target, castleWallHp: wallHp, siege: { ...target.siege, attackerTroops: defSurvivors, attackerUnits: scaledDefUnits } });
  } else {
    ctx.writeTerritory(
      target.id,
      markBattleSurvivorsForRecovery(
        {
          ...target,
          garrison: defSurvivors,
          units: scaledDefUnits,
          castleWallHp: wallHp,
          siege: null,
        },
        defInitial
      )
    );
  }

  // Repulsed attackers retreat with the troops actually left by combat.
  let retreatProvName: string | null = null;
  let retreatSurvivors = 0;
  let retreatRecoverTarget = 0;
  if (attTroops >= RETREAT_MIN_SURVIVORS) {
    const candidateSurvivors = attTroops;
    if (candidateSurvivors >= RETREAT_MIN_SURVIVORS) {
      const retreatDest = findRetreatDestination({
        ownerId: btl.attackerId,
        territories: ctx.nextTerritories,
        nation: ctx.nextNations[btl.attackerId],
        fromTerritoryId: btl.fromTerritoryId,
        battleTerritoryId: target.id,
      });
      const retreatMv = retreatDest
        ? createRetreatMovement({
            beaten: {
              ownerId: btl.attackerId,
              troops: candidateSurvivors,
              units: scaleUnits(
                attUnits,
                candidateSurvivors / Math.max(1, attTroops)
              ),
              originalTroops: Math.max(attTroops, attInitial),
            },
            destination: retreatDest,
            fromTerritoryId: target.id,
            id: `mv_retreat_${nextTick}_${btl.id}`,
            territories: ctx.nextTerritories,
          })
        : null;
      if (retreatMv) {
        ctx.nextMovements.push(retreatMv);
        retreatSurvivors = retreatMv.troops;
        retreatRecoverTarget = retreatMv.retreatRecoverTarget ?? retreatSurvivors;
        retreatProvName = retreatDest?.name ?? null;
      }
    }
  }
  const repulseAttLosses = Math.max(0, attInitial - retreatSurvivors);

  if (btl.defenderId === playerNationId) {
    ctx.toasts.push(`${target.name} savunması başarılı`);
  } else if (btl.attackerId === playerNationId) {
    if (retreatProvName) {
      ctx.toasts.push(
        `${target.name} taarruzu püskürtüldü! Kalan ${(retreatSurvivors / 1000).toFixed(1)}B asker ${retreatProvName} şehrine ricat ediyor (insan gücüyle ${(retreatRecoverTarget / 1000).toFixed(1)}B'e kadar toparlanır; yolda yakalanırsa imha edilir).`
      );
    } else {
      ctx.toasts.push(
        `${target.name} taarruzu püskürtüldü ve saldıran birlik imha oldu.`
      );
    }
  }

  const defScoreGain = Math.max(
    4,
    Math.min(16, Math.round(5 + (repulseAttLosses + defLosses) / 1100))
  );
  ctx.nextWars = ctx.nextWars.map((w) => {
    const involvesBoth =
      (w.attackers.includes(btl.attackerId) && w.defenders.includes(btl.defenderId)) ||
      (w.attackers.includes(btl.defenderId) && w.defenders.includes(btl.attackerId));
    if (!involvesBoth) return w;
    const isAttackerSide = w.attackers.includes(btl.attackerId);
    return {
      ...w,
      attackerWarScore: Math.max(
        -99,
        Math.min(
          99,
          w.attackerWarScore + (isAttackerSide ? -defScoreGain : defScoreGain)
        )
      ),
      casualtiesAttacker:
        w.casualtiesAttacker + (isAttackerSide ? repulseAttLosses : defLosses),
      casualtiesDefender:
        w.casualtiesDefender + (isAttackerSide ? defLosses : repulseAttLosses),
    };
  });
}

/**
 * Phase 1A: Real-time on-map battle simulation, ongoing battle persistence,
 * peacetime cease-fires, and post-battle resolution (retreats, siege transition, war score).
 */
export function runOnMapBattlesPhase(ctx: TickContext): void {
  if (ctx.nextBattles.length === 0) return;

  const { input, isSubDayMode, nextTick } = ctx;
  const ongoingBattles: ActiveBattle[] = [];
  const roundsToSimulate = isSubDayMode ? 1 : 2;
  const battleDefenderOwners = new Set<string>();
  for (const btl of ctx.nextBattles) {
    const tOwner = ctx.nextTerritories[btl.territoryId]?.ownerId;
    if (tOwner) battleDefenderOwners.add(tOwner);
  }
  const encircledProvsInBattle = computeEncircledProvinceIds(
    ctx.nextTerritories,
    ctx.nextNations,
    battleDefenderOwners,
    ctx.nextWars,
    ctx.nextSeaArmies
  );
  const battleNationalSupplyCache = new Map<string, NationalSupplyCapacityProfile>();
  const getBattleNationalSupply = (
    nationId: string
  ): NationalSupplyCapacityProfile | null => {
    let cached = battleNationalSupplyCache.get(nationId);
    if (cached) return cached;
    const nat = ctx.nextNations[nationId];
    if (!nat) return null;
    cached = computeNationalSupplyCapacity({
      nation: nat,
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      seaArmies: ctx.nextSeaArmies,
      movements: ctx.nextMovements,
      gameMode: ctx.gameMode,
    });
    battleNationalSupplyCache.set(nationId, cached);
    return cached;
  };

  for (const btl of ctx.nextBattles) {
    const target = ctx.nextTerritories[btl.territoryId];
    const attackerNation = ctx.nextNations[btl.attackerId];
    // v1.7.0 Ülkesiz/Barışsız isyan: the insurgent militia of a rebel-held province defends for nobody.
    const isRebelBattle =
      Boolean(target?.rebelHeld) &&
      btl.defenderId === REBEL_DEFENDER_ID &&
      btl.attackerId === target.ownerId;
    const defenderNation = isRebelBattle
      ? attackerNation
      : ctx.nextNations[btl.defenderId];

    if (!target || !attackerNation || !defenderNation) continue;

    // Cease battle immediately if peace was signed between the two sides (never for an insurgency)
    if (!isRebelBattle && !isAtWar(ctx.nextWars, btl.attackerId, btl.defenderId)) {
      ctx.returnAttackerTroopsHome({
        attackerId: btl.attackerId,
        troops: btl.attackerTroops,
        units: btl.attackerUnits,
        fromTerritoryId: btl.fromTerritoryId,
      });
      if (
        btl.defenderReliefOwnerId &&
        btl.defenderReliefOwnerId !== target.ownerId &&
        (btl.defenderReliefInitialTroops || 0) > 0
      ) {
        const reliefShare = Math.min(
          1,
          (btl.defenderReliefInitialTroops || 0) /
            Math.max(1, btl.defenderInitialTroops || btl.defenderTroops)
        );
        const reliefTroops = Math.round(btl.defenderTroops * reliefShare);
        if (reliefTroops > 0) {
          const reliefUnits = scaleUnits(btl.defenderUnits, reliefShare);
          ctx.returnAttackerTroopsHome({
            attackerId: btl.defenderReliefOwnerId,
            troops: reliefTroops,
            units: reliefUnits,
            nearTerritoryId: target.id,
          });
        }
      }
      continue;
    }

    const sim = simulateBattleRounds({
      btl,
      target,
      attOriginTerr: btl.fromTerritoryId
        ? ctx.nextTerritories[btl.fromTerritoryId]
        : undefined,
      attackerNation,
      defenderNation,
      isRebelBattle,
      isDefEncircled: encircledProvsInBattle.has(target.id),
      attNationalSupply: getBattleNationalSupply(btl.attackerId),
      defNationalSupply: isRebelBattle
        ? null
        : getBattleNationalSupply(btl.defenderId),
      roundsToSimulate,
      nextTick,
      gameMode: input.gameMode,
    });

    if (!sim.battleFinished) {
      const hasForeignRelief = Boolean(
        btl.defenderReliefOwnerId &&
          btl.defenderReliefOwnerId !== target.ownerId &&
          (btl.defenderReliefInitialTroops || 0) > 0
      );
      if (hasForeignRelief) {
        const reliefShare = Math.min(
          1,
          (btl.defenderReliefInitialTroops || 0) /
            Math.max(1, btl.defenderInitialTroops || sim.defTroops)
        );
        const localShare = Math.max(0, 1 - reliefShare);
        const localTroops = Math.round(sim.defTroops * localShare);
        ctx.writeTerritory(target.id, {
          ...target,
          garrison: localTroops,
          units: scaleUnits(sim.defUnits, localShare),
          castleWallHp: sim.wallHp,
        });
      } else if (btl.defenderId !== target.ownerId && target.siege?.attackerId === btl.defenderId) {
        ctx.writeTerritory(target.id, { ...target, castleWallHp: sim.wallHp, siege: { ...target.siege, attackerTroops: sim.defTroops, attackerUnits: sim.defUnits } });
      } else {
        ctx.writeTerritory(target.id, {
          ...target,
          garrison: sim.defTroops,
          units: sim.defUnits,
          castleWallHp: sim.wallHp,
        });
      }
      ongoingBattles.push({
        ...btl,
        attackerTroops: sim.attTroops,
        attackerUnits: sim.attUnits,
        attackerFrontline: sim.attUnits.infantry + sim.attUnits.armor,
        attackerBackline: sim.attUnits.airDrone,
        defenderTroops: sim.defTroops,
        defenderUnits: sim.defUnits,
        defenderFrontline: sim.defUnits.infantry + sim.defUnits.armor,
        defenderBackline: sim.defUnits.airDrone,
        attackerMorale: Math.round(sim.attMorale),
        defenderMorale: Math.round(sim.defMorale),
        attackerTuranPowerBonus: sim.attTuranPowerBonus,
        defenderTuranPowerBonus: sim.defTuranPowerBonus,
        round: sim.round,
      });
      continue;
    }

    // Battle concluded on the map!
    const attackerRouted =
      sim.attTroops <= sim.attRoutThreshold ||
      (sim.attMorale <= 15 && sim.defMorale > sim.attMorale + 2);
    const defenderRouted =
      sim.defTroops <= sim.defRoutThreshold ||
      (sim.defMorale <= 15 && sim.attMorale > sim.defMorale + 2);
    const attackerWon =
      (!attackerRouted &&
        (defenderRouted ||
          (sim.attTroops > sim.attRoutThreshold &&
            sim.attPowerFinal > sim.defPowerFinal * 1.04))) ||
      (attackerRouted &&
        defenderRouted &&
        sim.attPowerFinal > sim.defPowerFinal * 1.04);

    const attInitial = btl.attackerInitialTroops || btl.attackerTroops;
    const defInitial = btl.defenderInitialTroops || btl.defenderTroops;
    const attLosses = Math.max(0, attInitial - sim.attTroops);
    const defLosses = Math.max(0, defInitial - sim.defTroops);

    if (attackerWon) {
      resolveAttackerVictory(
        ctx,
        btl,
        target,
        defenderNation,
        isRebelBattle,
        sim,
        attInitial,
        defInitial,
        attLosses,
        defLosses
      );
    } else {
      resolveDefenderVictory(
        ctx,
        btl,
        target,
        sim,
        attInitial,
        defInitial,
        defLosses
      );
    }
  }

  ctx.nextBattles = ongoingBattles;
}
