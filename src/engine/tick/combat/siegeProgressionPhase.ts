import { COMMANDERS } from '../../../data/world2026Data';
import { purgeEliminatedNationDiplomacy } from '../../core/diplomacyHelpers';
import { isAtWar } from '../../simulationEngine';
import { scaleUnits } from '../../core/unitHelpers';
import { getProvinceWeather } from '../../seasonalWeatherEngine';
import { getRulerModifiers } from '../../dynastyAndSuccessionEngine';
import { computeTechAdvantageModifiers } from '../../researchAndAdvantagesEngine';
import { computeCivilizationLegacyModifiers } from '../../civilizationLegacyEngine';
import { REBEL_DEFENDER_ID, REBEL_RECAPTURE_UNREST } from '../../core/rebelHelpers';
import { computeCapitalDefenseBonuses } from '../../capitalRelocationEngine';
import { classifyTerritoryTraversal } from '../../pathfindingEngine';
import { checkStraitMilitaryBlockade } from '../../straitsAndTradeEngine';
import type { ActiveBattle, Territory } from '../../../types/game';
import type { TickContext } from '../tickContext';

/** Maximum surrounding undefended cities that automatically fall when a province is captured. */
export const MAX_CASCADE_OCCUPATION_CITIES = 4;

/** Only the immediate, undefended homeland of the siege's current defender can fall. */
export function getSiegeOccupationNeighbors(
  target: Territory,
  territories: Record<string, Territory>,
  battles: ActiveBattle[],
  defenderCapitalId?: string
): Territory[] {
  const fighting = new Set(battles.map((battle) => battle.territoryId));
  return [...new Set(target.neighbors || [])]
    .map((id) => territories[id])
    .filter((t): t is Territory => Boolean(
      t && t.id !== target.id && t.ownerId === target.ownerId &&
      t.coreOwnerId === target.ownerId && !t.isOccupied && !t.rebelHeld &&
      !t.isCapital && t.id !== defenderCapitalId &&
      (t.buildings?.fortress ?? 0) <= 0 && (t.garrison ?? 0) <= 0 &&
      !(t.ownArmies || []).some((army) => army.troops > 0) &&
      !(t.stationedArmies || []).some((army) => army.troops > 0) &&
      !t.siege && !fighting.has(t.id)
    ));
}

/**
 * Finds up to `maxCaptures` (default 4) surrounding undefended enemy cities within `maxHops`
 * (default 2, prioritizing 1-hop immediate neighbors first) that collapse automatically
 * when `target` is captured and have no defending army, fortress, capital, siege, or active battle.
 */
export function getCascadeOccupationTargets(
  target: Territory,
  territories: Record<string, Territory>,
  battles: ActiveBattle[],
  defenderCapitalId?: string,
  maxCaptures = MAX_CASCADE_OCCUPATION_CITIES,
  maxHops = 2
): Territory[] {
  if (maxCaptures <= 0 || maxHops <= 0) return [];
  const fighting = new Set(battles.map((battle) => battle.territoryId));
  const isUndefendedEnemyCity = (t: Territory | undefined): t is Territory =>
    Boolean(
      t &&
        t.id !== target.id &&
        t.ownerId === target.ownerId &&
        !t.rebelHeld &&
        !t.isCapital &&
        t.id !== defenderCapitalId &&
        (t.buildings?.fortress ?? 0) <= 0 &&
        (t.garrison ?? 0) <= 0 &&
        !(t.ownArmies || []).some((army) => army.troops > 0) &&
        !(t.stationedArmies || []).some((army) => army.troops > 0) &&
        !t.siege &&
        !fighting.has(t.id)
    );

  const visited = new Set<string>([target.id]);
  const captured: Territory[] = [];
  let frontier: Territory[] = [target];

  for (let hop = 1; hop <= maxHops && frontier.length > 0 && captured.length < maxCaptures; hop++) {
    const nextFrontier: Territory[] = [];
    for (const node of frontier) {
      for (const nbId of node.neighbors || []) {
        if (visited.has(nbId)) continue;
        visited.add(nbId);
        const cand = territories[nbId];
        if (!isUndefendedEnemyCity(cand)) continue;
        captured.push(cand);
        nextFrontier.push(cand);
        if (captured.length >= maxCaptures) break;
      }
      if (captured.length >= maxCaptures) break;
    }
    frontier = nextFrontier;
  }

  return captured;
}

/** A 35% slower siege, with the same daily rate at every simulation speed. */
export function computeSiegeStep(baseDailyAdvance: number, hoursStep: number): number {
  return Math.max(4.5, baseDailyAdvance) * 0.65 * Math.max(0, hoursStep) / 24;
}

/**
 * Phase 1B: Real-time city siege progression (0/100 -> 100/100),
 * peacetime siege lift, relief-battle trigger when garrison > 350,
 * and capitulation (capture/liberation, nearby occupation spread, capital relocation, war score).
 */
export function runSiegeProgressionPhase(ctx: TickContext): void {
  const { input, isSubDayMode, hoursStep, nextTick, playerNationId } = ctx;
  const activeBattleTerritoryIds = new Set(
    ctx.nextBattles.map((b) => b.territoryId)
  );

  const initialTerrs = Object.values(ctx.nextTerritories);
  let foundryCountByOwner: Record<string, number> | null = null;
  const getAttackerFoundries = (attackerId: string): number => {
    if (!foundryCountByOwner) {
      const counts: Record<string, number> = {};
      for (const ct of Object.values(ctx.nextTerritories)) {
        if (ct && !ct.isOccupied) {
          const lvl = ct.buildings?.artilleryFoundry || 0;
          if (lvl > 0) {
            counts[ct.ownerId] = (counts[ct.ownerId] || 0) + lvl;
          }
        }
      }
      foundryCountByOwner = counts;
    }
    return foundryCountByOwner[attackerId] || 0;
  };

  initialTerrs.forEach((terr) => {
    if (!terr || !terr.siege) return;
    if (activeBattleTerritoryIds.has(terr.id)) return; // Paused while relief battle rages
    const siege = terr.siege;

    // A depleted siege cannot capture a city or initiate a relief battle.
    if (siege.attackerTroops <= 0) {
      ctx.writeTerritory(terr.id, { ...terr, siege: null });
      return;
    }

    const attackerNation = ctx.nextNations[siege.attackerId];
    const defenderNation = ctx.nextNations[siege.defenderId];
    // v1.7.0 Ülkesiz isyan: a suppression siege is valid only while the province is insurgent-held
    // and the besieger is its legal owner — no war object, no peace, no truce involved.
    const isRebelSiege =
      Boolean(terr.rebelHeld) && siege.defenderId === REBEL_DEFENDER_ID;
    const rebelSiegeInvalid = isRebelSiege && siege.attackerId !== terr.ownerId;

    if (
      !attackerNation ||
      rebelSiegeInvalid ||
      (!isRebelSiege &&
        (!defenderNation ||
          terr.ownerId === siege.attackerId ||
          !isAtWar(ctx.nextWars, siege.attackerId, terr.ownerId)))
    ) {
      if (
        attackerNation &&
        terr.ownerId !== siege.attackerId &&
        siege.attackerTroops > 0
      ) {
        ctx.returnAttackerTroopsHome({
          attackerId: siege.attackerId,
          troops: siege.attackerTroops,
          units: siege.attackerUnits,
          fromTerritoryId: siege.fromTerritoryId,
        });
      }
      ctx.writeTerritory(terr.id, { ...terr, siege: null });
      return;
    }

    // If defending garrison somehow exceeds threshold while besieged, contest with a battle first
    if (terr.garrison > 350) {
      const attNation = ctx.nextNations[siege.attackerId];
      const defNation = isRebelSiege ? undefined : ctx.nextNations[terr.ownerId];
      const attCmd = attNation?.activeGeneralId
        ? COMMANDERS.find((c) => c.id === attNation.activeGeneralId)
        : null;
      const defCmd = defNation?.activeGeneralId
        ? COMMANDERS.find((c) => c.id === defNation.activeGeneralId)
        : null;
      const attU = siege.attackerUnits || {
        infantry: siege.attackerTroops,
        armor: 0,
        airDrone: 0,
      };
      const defU = terr.units || {
        infantry: terr.garrison,
        armor: 0,
        airDrone: 0,
      };
      const recoveringTroops = (terr.ownArmies || []).reduce(
        (sum, st) => sum + ((st.recoverTargetTroops ?? 0) > st.troops ? st.troops : 0),
        0
      );
      const defenderRecoveringFraction =
        terr.garrison > 0 ? Math.min(1, recoveringTroops / terr.garrison) : 0;
      ctx.nextBattles.push({
        id: `btl_${nextTick}_${terr.id}`,
        territoryId: terr.id,
        fromTerritoryId: siege.fromTerritoryId,
        attackerId: siege.attackerId,
        defenderId: isRebelSiege ? REBEL_DEFENDER_ID : terr.ownerId,
        attackerTroops: siege.attackerTroops,
        attackerInitialTroops: siege.attackerTroops,
        attackerUnits: attU,
        attackerFrontline: attU.infantry + attU.armor,
        attackerBackline: attU.airDrone,
        defenderTroops: terr.garrison,
        defenderInitialTroops: terr.garrison,
        defenderUnits: defU,
        defenderFrontline: defU.infantry + defU.armor,
        defenderBackline: defU.airDrone,
        round: 0,
        combatWidth: 25000,
        attackerMorale: 100,
        defenderMorale: 100,
        attackerCommanderName: attCmd?.name,
        defenderCommanderName: defCmd?.name,
        ...(defenderRecoveringFraction > 0 ? { defenderRecoveringFraction } : {}),
        ...(siege.continueRouteQueue?.length
          ? {
              continueRouteQueue: siege.continueRouteQueue,
              continueFinalDestinationId: siege.continueFinalDestinationId,
            }
          : {}),
      });
      return;
    }

    const attackerFoundries = getAttackerFoundries(siege.attackerId);
    const foundrySiegeMult =
      1 +
      Math.min(0.45, attackerFoundries * 0.08) +
      (attackerNation.unlockedTechs?.includes('mil_11') ? 0.2 : 0);
    const siegePower =
      Math.min(
        22,
        Math.sqrt(Math.max(100, siege.attackerTroops) / 1000) * 3.6
      ) * foundrySiegeMult;
    const artilleryRatio =
      (siege.attackerUnits?.airDrone || 0) / Math.max(1, siege.attackerTroops);
    const artilleryBonus = artilleryRatio * 18;
    const fortressResistance = 1 + (terr.buildings.fortress || 0) * 0.65;
    const wallBreachMult =
      siege.wallIntegrity <= 20 ? 1.35 : siege.wallIntegrity <= 50 ? 1.15 : 1.0;

    const siegeWeather = getProvinceWeather(terr, nextTick, input.gameMode);
    const attackerRulerMods = getRulerModifiers(attackerNation);
    const attackerAdvMods = computeTechAdvantageModifiers(attackerNation);
    const attackerLegMods = computeCivilizationLegacyModifiers(attackerNation);
    const capSiegeMult = !isRebelSiege
      ? computeCapitalDefenseBonuses(defenderNation, terr, nextTick).siegeSpeedMultiplier
      : 1;
    const baseDailyAdvance =
      (((18 + siegePower + artilleryBonus) * wallBreachMult) /
        fortressResistance) *
      siegeWeather.siegeProgressMultiplier *
      (1 + attackerRulerMods.siegeSpeedBonus) *
      attackerAdvMods.siegeSpeedMult *
      attackerLegMods.siegeSpeedMult *
      capSiegeMult;
    const stepAdvance = computeSiegeStep(
      baseDailyAdvance,
      isSubDayMode ? hoursStep : 24
    );

    const nextProgress = Math.min(100, siege.progress + stepAdvance);
    const nextWall = Math.max(0, siege.wallIntegrity - stepAdvance * 0.55);

    if (nextProgress < 100) {
      ctx.writeTerritory(terr.id, {
        ...terr,
        castleWallHp: Math.round(nextWall),
        siege: {
          ...siege,
          progress: Number(nextProgress.toFixed(1)),
          wallIntegrity: Math.round(nextWall),
        },
      });
      return;
    }

    // Siege 100/100 WON! City capitulates to besieger (or returns to liberated ally!)
    const previousOwnerId = terr.ownerId;
    const survivors = Math.max(0, siege.attackerTroops);
    const rawSiegeUnits = siege.attackerUnits || {
      infantry: siege.attackerTroops,
      armor: 0,
      airDrone: 0,
    };
    const siegeUnits =
      survivors !== siege.attackerTroops
        ? siege.attackerTroops > 0
          ? scaleUnits(rawSiegeUnits, survivors / siege.attackerTroops)
          : { infantry: survivors, armor: 0, airDrone: 0 }
        : rawSiegeUnits;

    const captureRes = ctx.applyTerritoryCaptureOrLiberation({
      target: terr,
      conquerorId: siege.attackerId,
      survivors,
      survivingUnits: siegeUnits,
      recoverTargetTroops: siege.attackerRecoverTargetTroops,
      techMultiplierOverride: siege.attackerTechMultiplierOverride,
      originTerritoryId: siege.fromTerritoryId,
      unrestSpike: 22,
      wallHp: Math.max(15, Math.round(nextWall)),
      clearSiege: true,
    });

    // Wartime capture cascades into up to 4 surrounding undefended enemy cities (no army/fort/capital).
    const nearbyOccupation =
      !isRebelSiege &&
      !captureRes.liberatedAllyId &&
      survivors > 0 &&
      ctx.nextTerritories[terr.id]?.ownerId === siege.attackerId
        ? getCascadeOccupationTargets(
            terr,
            ctx.nextTerritories,
            ctx.nextBattles,
            ctx.nextNations[previousOwnerId]?.capitalTerritoryId
          )
        : [];
    for (const neighbor of nearbyOccupation) {
      ctx.applyTerritoryCaptureOrLiberation({
        target: neighbor,
        conquerorId: siege.attackerId,
        survivors: 0,
        survivingUnits: { infantry: 0, armor: 0, airDrone: 0 },
        unrestSpike: 22,
      });
    }
    if (
      nearbyOccupation.length &&
      (siege.attackerId === playerNationId || previousOwnerId === playerNationId)
    ) {
      ctx.toasts.push(
        `${terr.name} düştü! Çevredeki ${nearbyOccupation.length} savunmasız komşu şehir de kontrol altına alındı: ${nearbyOccupation.map((t) => t.name).join(', ')}.`
      );
    }

    // Invalidate foundry cache after ownership changes inside this tick
    foundryCountByOwner = null;
    const allTerrsAfterSiege = Object.values(ctx.nextTerritories);
    const remainingPrevProvs = allTerrsAfterSiege.filter(
      (t) => t && t.ownerId === previousOwnerId
    );
    const prevNation = ctx.nextNations[previousOwnerId];
    const wasCapitalOfPrev = Boolean(
      terr.isCapital || prevNation?.capitalTerritoryId === terr.id
    );

    if (isRebelSiege) {
      if (siege.attackerId === playerNationId) {
        ctx.sounds.push('SIEGE_FALL');
        ctx.toasts.push(
          `İsyan Bastırıldı: ${terr.name} yeniden kontrolümüz altına alındı (huzursuzluk %${REBEL_RECAPTURE_UNREST}).`
        );
        ctx.appendNews(
          `İsyan Bastırıldı: ${terr.name}`,
          `${prevNation?.name || 'Devlet'} ordusu ${terr.name}'ndeki isyancıları yenerek eyaleti kontrol altına aldı.`,
          'WAR'
        );
      } else if (ctx.nextNations[playerNationId]?.vassalOf === previousOwnerId) {
        ctx.appendNews(
          `İsyan Bastırıldı: ${terr.name}`,
          `${prevNation?.name || 'Devlet'} ordusu ${terr.name}'ndeki isyancıları yendi.`,
          'WAR'
        );
      }
    } else if (prevNation && previousOwnerId !== siege.attackerId) {
      if (remainingPrevProvs.length === 0) {
        const matchingWars = ctx.nextWars.filter(
          (w) =>
            (w.attackers.includes(siege.attackerId) &&
              w.defenders.includes(previousOwnerId)) ||
            (w.defenders.includes(siege.attackerId) &&
              w.attackers.includes(previousOwnerId))
        );
        const hasOccupiedHomelandLeft = allTerrsAfterSiege.some(
          (t) =>
            t &&
            t.isOccupied &&
            (t.occupiedFromId ?? t.coreOwnerId) === previousOwnerId
        );
        const onlyRebellionWars =
          matchingWars.length > 0 &&
          matchingWars.every((w) => Boolean(w.isRebellionWar)) &&
          !hasOccupiedHomelandLeft;

        if (onlyRebellionWars) {
          const rebWarIds = new Set(matchingWars.map((w) => w.id));
          const remainingWars = ctx.nextWars.filter((w) => !rebWarIds.has(w.id));
          const purged = purgeEliminatedNationDiplomacy({
            eliminatedNationId: previousOwnerId,
            nations: ctx.nextNations,
            relations: ctx.nextRelations,
            wars: remainingWars,
            diplomaticEnvoys: ctx.nextEnvoys,
            incomingOffer: ctx.incomingDiplomaticOffer ?? input.activeIncomingOffer,
          });
          ctx.nextNations = purged.nations;
          ctx.nationsCloned = true;
          ctx.nextRelations = purged.relations;
          if (purged.wars) ctx.nextWars = purged.wars;
          if (purged.diplomaticEnvoys) ctx.nextEnvoys = purged.diplomaticEnvoys;
          ctx.removeIncomingOffersFromNation(previousOwnerId);
          if (siege.attackerId === playerNationId) {
            ctx.toasts.push(
              `İsyan Bastırıldı: ${terr.name} yeniden kalıcı devlet kontrolüne alındı!`
            );
          }
        } else if (matchingWars.length > 0) {
          const primaryMatchingWar = matchingWars.find(
            (w) =>
              w.defenderId === previousOwnerId ||
              w.attackerId === previousOwnerId
          );
          if (primaryMatchingWar && siege.attackerId === playerNationId) {
            ctx.toasts.push(
              `${prevNation.name} tüm şehirleri işgal edildi (%100 Savaş Skoru)! Barış Konferansından antlaşma şartlarını belirleyebilirsiniz.`
            );
          }
        } else {
          const purged = purgeEliminatedNationDiplomacy({
            eliminatedNationId: previousOwnerId,
            nations: ctx.nextNations,
            relations: ctx.nextRelations,
            wars: ctx.nextWars,
            diplomaticEnvoys: ctx.nextEnvoys,
            incomingOffer: ctx.incomingDiplomaticOffer ?? input.activeIncomingOffer,
          });
          ctx.nextNations = purged.nations;
          ctx.nationsCloned = true;
          ctx.nextRelations = purged.relations;
          if (purged.wars) ctx.nextWars = purged.wars;
          if (purged.diplomaticEnvoys) ctx.nextEnvoys = purged.diplomaticEnvoys;
          ctx.removeIncomingOffersFromNation(previousOwnerId);
        }
      } else if (prevNation.capitalTerritoryId === terr.id) {
        // Keep the nation's de-jure capital intact during wartime occupation;
        // capital only relocates if permanently annexed in a peace treaty.
        ctx.nextWars = ctx.nextWars.map((war) => {
          const involved =
            war.attackers.includes(previousOwnerId) ||
            war.defenders.includes(previousOwnerId);
          if (!involved || war.originalCapitalIds?.[previousOwnerId]) return war;
          return {
            ...war,
            originalCapitalIds: {
              ...war.originalCapitalIds,
              [previousOwnerId]: terr.id,
            },
          };
        });
      }
    }

    if (isRebelSiege) {
      // Dedicated toasts above; no conquest news / AE / war score for an internal uprising.
    } else if (siege.attackerId === playerNationId) {
      const pNat = ctx.nextNations[playerNationId];
      if (pNat) {
        ctx.writeNation(playerNationId, {
          ...pNat,
          clanInfluence: (pNat.clanInfluence ?? 120) + 15,
        });
      }
      ctx.sounds.push('SIEGE_FALL');
      if (captureRes.liberatedAllyId) {
        const allyName =
          ctx.nextNations[captureRes.liberatedAllyId]?.name || 'Müttefik';
        ctx.toasts.push(
          captureRes.returnProvName
            ? `${terr.name} kurtarılarak müttefikiniz ${allyName} devletine iade edildi; ordunuz ${captureRes.returnProvName} şehrine döndü.`
            : `${terr.name} kurtarılarak müttefikiniz ${allyName} devletine iade edildi.`
        );
        ctx.appendNews(
          `${terr.name} Kurtarıldı`,
          `${attackerNation.name}, ${terr.name} şehrini kurtararak müttefiki ${allyName} devletine iade etti.`,
          'WAR'
        );
      } else {
        ctx.toasts.push(
          `${terr.name} kuşatması (100/100) tamamlandı ve şehir ele geçirildi!`
        );
        ctx.appendNews(
          `${terr.name} Ele Geçirildi`,
          `${attackerNation.name} ordusu ${terr.name} kuşatmasını (100/100) tamamlayarak şehri fethetti.`,
          'WAR'
        );
      }
    } else if (previousOwnerId === playerNationId) {
      ctx.toasts.push(`${terr.name} düştü (${attackerNation.name})`);
      ctx.sounds.push('DEFEAT');
      ctx.appendNews(
        `${terr.name} Teslim Oldu`,
        `${attackerNation.name} ordusu ${terr.name} kuşatmasını tamamlayarak şehri ele geçirdi.`,
        'WAR'
      );
    }

    ctx.nextWars = ctx.nextWars.map((w) => {
      const involvesBoth =
        !isRebelSiege &&
        ((w.attackers.includes(siege.attackerId) &&
          w.defenders.includes(previousOwnerId)) ||
          (w.attackers.includes(previousOwnerId) &&
            w.defenders.includes(siege.attackerId)));
      if (!involvesBoth) return w;
      const isAttackerSide = w.attackers.includes(siege.attackerId);
      const isPrimaryVictim =
        previousOwnerId === w.defenderId || previousOwnerId === w.attackerId;
      const isPrimaryConqueror =
        siege.attackerId === w.defenderId || siege.attackerId === w.attackerId;

      if (isPrimaryVictim && remainingPrevProvs.length === 0) {
        return {
          ...w,
          attackerWarScore: isAttackerSide ? 100 : -100,
        };
      }

      const refNationId = isPrimaryVictim
        ? previousOwnerId
        : isPrimaryConqueror
        ? siege.attackerId
        : previousOwnerId;
      const refTotalProvs = Math.max(
        1,
        allTerrsAfterSiege.filter(
          (t) =>
            Boolean(t) &&
            (t.ownerId === refNationId ||
              (t.isOccupied &&
                (t.occupiedFromId ?? t.coreOwnerId) === refNationId))
        ).length
      );

      const siegeDelta =
        isPrimaryVictim || isPrimaryConqueror
          ? Math.max(4, Math.min(35, Math.round(78 / refTotalProvs))) +
            (wasCapitalOfPrev ? 10 : 0)
          : Math.max(2, Math.min(6, Math.round(18 / refTotalProvs)));

      return {
        ...w,
        attackerWarScore: Math.max(
          -99,
          Math.min(
            99,
            w.attackerWarScore +
              (isAttackerSide
                ? siegeDelta * (1 + nearbyOccupation.length)
                : -siegeDelta * (1 + nearbyOccupation.length))
          )
        ),
      };
    });

    if (
      siege.continueRouteQueue?.length &&
      !captureRes.liberatedAllyId &&
      survivors > 0 &&
      ctx.nextTerritories[terr.id]?.ownerId === siege.attackerId
    ) {
      const [nextHopId, ...restQueue] = siege.continueRouteQueue;
      const nextTerr = nextHopId ? ctx.nextTerritories[nextHopId] : undefined;
      const currentTerrAfterCap = ctx.nextTerritories[terr.id];
      if (nextTerr && currentTerrAfterCap && nextHopId !== terr.id) {
        const traversal = classifyTerritoryTraversal({
          terr: nextTerr,
          toId: siege.continueFinalDestinationId || nextHopId,
          moverNationId: siege.attackerId,
          nations: ctx.nextNations,
          relations: ctx.nextRelations,
          wars: ctx.nextWars,
          allowTargetWarDeclaration: false,
        });
        const strait = checkStraitMilitaryBlockade({
          fromId: terr.id,
          toId: nextHopId,
          moverNationId: siege.attackerId,
          territories: ctx.nextTerritories,
          wars: ctx.nextWars,
        });
        const canEnterHop =
          traversal === 'FRIENDLY_PASS' ||
          (traversal === 'HOSTILE_STOP' &&
            isAtWar(ctx.nextWars, siege.attackerId, nextTerr.ownerId));
        if (canEnterHop && !strait.blocked) {
          ctx.writeTerritory(terr.id, {
            ...currentTerrAfterCap,
            garrison: 0,
            ownArmies: undefined,
            units: { infantry: 0, armor: 0, airDrone: 0 },
          });
          ctx.nextMovements.push({
            id: `mv_cont_${nextTick}_${terr.id}_${nextHopId}_${Math.random().toString(36).slice(2, 6)}`,
            ownerId: siege.attackerId,
            fromTerritoryId: terr.id,
            toTerritoryId: nextHopId,
            isNaval: !(currentTerrAfterCap.neighbors || []).includes(nextHopId),
            isAttack:
              nextTerr.ownerId !== siege.attackerId &&
              Boolean(isAtWar(ctx.nextWars, siege.attackerId, nextTerr.ownerId)),
            troops: survivors,
            units: siegeUnits,
            progress: 0,
            ...(restQueue.length > 0 ? { routeQueue: restQueue } : {}),
            ...(siege.continueFinalDestinationId
              ? { finalDestinationId: siege.continueFinalDestinationId }
              : {}),
            ...(siege.attackerRecoverTargetTroops &&
            siege.attackerRecoverTargetTroops > survivors
              ? { recoverTargetTroops: siege.attackerRecoverTargetTroops }
              : {}),
            ...(siege.attackerTechMultiplierOverride
              ? { techMultiplierOverride: siege.attackerTechMultiplierOverride }
              : {}),
          });
        }
      }
    }
  });
}
