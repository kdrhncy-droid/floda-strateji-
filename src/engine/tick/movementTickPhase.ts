import {
  ActiveBattle,
  ArmyMovement,
  Territory,
  UnitComposition,
} from '../../types/game';
import { COMMANDERS } from '../../data/world2026Data';
import {
  computeNationNavalBonus,
  isAtWar,
  resolveSeaRegionName,
} from '../simulationEngine';
import {
  classifyTerritoryTraversal,
  sphericalDegDist,
} from '../pathfindingEngine';
import { checkNavalStraitPassage, checkStraitMilitaryBlockade } from '../straitsAndTradeEngine';
import { addUnitCompositions, scaleUnits } from '../core/unitHelpers';
import {
  evacuateInvalidStationedArmies,
  stationArmyInTerritory,
} from '../core/stationedArmyHelpers';
import { appendOwnArmyStackToTerritory } from '../core/separateArmiesHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  computeRetreatSurvivorRatio,
  createRetreatMovement,
  findRetreatDestination,
} from '../core/armyRetreatHelpers';
import { REBEL_DEFENDER_ID, REBEL_RECAPTURE_UNREST } from '../core/rebelHelpers';
import { getProvinceWeather } from '../seasonalWeatherEngine';
import {
  computeBlockadeLandingDevastation,
  findBlockadingEnemyFleetForCoast,
  findHostileSeaControlFleet,
} from '../navalFleetEngine';
import { computeUnitWeightedPower, TickContext } from './tickContext';

/**
 * Phase 1: Advance army/naval movements (including multi-hop A* routeQueue),
 * resolve mid-march field & open-sea interceptions (Meydan / Deniz Muharebesi),
 * station or clash naval fleets, handle strait blockades, and initiate or reinforce on-map battles & sieges.
 */
export function runMovementTickPhase(ctx: TickContext): void {
  const { input, isSubDayMode, hoursStep, nextTick, playerNationId } = ctx;

  // Withdraw any idle AI ally stationed armies parked in the player's (or another ally's) provinces
  const hasIdleAiStationed = Object.values(ctx.nextTerritories).some((t) =>
    Boolean(
      t?.stationedArmies &&
        t.stationedArmies.some(
          (st) => st && st.ownerId !== playerNationId && st.ownerId !== t.ownerId
        ) &&
        !t.siege
    )
  );
  if (hasIdleAiStationed) {
    if (!ctx.territoriesCloned) {
      ctx.nextTerritories = { ...ctx.nextTerritories };
      ctx.territoriesCloned = true;
    }
    const activeBattleIds = new Set(ctx.nextBattles.map((b) => b.territoryId));
    evacuateInvalidStationedArmies({
      territories: ctx.nextTerritories,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      playerNationId,
      activeBattleTerritoryIds: activeBattleIds,
    });
  }

  if (input.movements.length === 0) return;

  const arrived: ArmyMovement[] = [];
  const baseProgressStep = isSubDayMode
    ? Math.max(4, Math.round((48 * hoursStep) / 24))
    : 25;
  const dayFraction = isSubDayMode ? hoursStep / 24 : 1;

  const steppedMovements = input.movements.map((mv) => {
    const baseUnits = mv.units || { infantry: mv.troops, armor: 0, airDrone: 0 };
    const destTerr = ctx.nextTerritories[mv.toTerritoryId];
    const originTerr = ctx.nextTerritories[mv.fromTerritoryId];
    const weatherTerr = destTerr || originTerr;
    const weather = weatherTerr
      ? getProvinceWeather(weatherTerr, nextTick, input.gameMode)
      : null;

    // Land marches scale with terrain + seasonal weather (winter snow, monsoon mud, heatwave).
    // Naval fleets only experience mild open-water drag during severe winter or monsoon storms.
    const mvNation = ctx.nextNations[mv.ownerId];
    const roadLvls = Math.max(
      originTerr?.buildings?.roadNetwork || 0,
      destTerr?.buildings?.roadNetwork || 0
    );
    const roadAndTechSpeedMult =
      !mv.isNaval
        ? 1 +
          Math.min(0.48, roadLvls * 0.12) +
          (mvNation?.unlockedTechs?.includes('mil_11b') ? 0.15 : 0)
        : 1.0;
    const speedMult =
      (mv.isNaval
        ? weather && (weather.condition === 'SEVERE_WINTER' || weather.condition === 'MONSOON')
          ? 0.88
          : 1.0
        : weather
        ? weather.movementSpeedMultiplier
        : 1.0) * roadAndTechSpeedMult;

    const segStart = mv.fromCoords || originTerr?.centroid;
    const segEnd = mv.toCoords || destTerr?.centroid;
    const segDistDeg =
      segStart && segEnd
        ? Math.max(0.85, sphericalDegDist(segStart, segEnd))
        : mv.isNaval
        ? 5.0
        : 3.6;
    const referenceDistDeg = mv.isNaval ? 5.0 : 3.6;
    const distanceScale = Math.max(
      0.28,
      Math.min(2.2, referenceDistDeg / segDistDeg)
    );

    const effectiveStep = Math.max(
      2,
      Math.min(50, Math.round(baseProgressStep * speedMult * distanceScale))
    );

    // Exposed overland armies marching through severe winter, monsoon, or desert heatwave suffer transit attrition
    // scaled by the fraction of this step actually spent in transit before arriving at the destination.
    let nextTroops = mv.troops;
    let nextUnits = baseUnits;
    const distanceTraveled = Math.max(0, Math.min(effectiveStep, 100 - mv.progress));
    const transitStepRatio = effectiveStep > 0 ? distanceTraveled / effectiveStep : 0;
    if (
      !mv.isNaval &&
      weather &&
      weather.marchAttritionRate > 0 &&
      mv.troops > 1500 &&
      transitStepRatio > 0
    ) {
      const moverAtWar = ctx.nextWars.some(
        (w) =>
          w.attackerId === mv.ownerId ||
          w.defenderId === mv.ownerId ||
          w.attackers.includes(mv.ownerId) ||
          w.defenders.includes(mv.ownerId)
      );
      const isDomesticPeaceMarch =
        !moverAtWar &&
        destTerr?.ownerId === mv.ownerId &&
        !destTerr.isOccupied;
      const domesticFactor = isDomesticPeaceMarch ? 0.25 : 1.0;
      const loss = Math.round(
        mv.troops *
          weather.marchAttritionRate *
          domesticFactor *
          dayFraction *
          transitStepRatio
      );
      if (loss > 0) {
        const survived = Math.max(1200, mv.troops - loss);
        nextUnits = scaleUnits(baseUnits, survived / Math.max(1, mv.troops));
        nextTroops = survived;
      }
    }

    return {
      ...mv,
      troops: nextTroops,
      units: nextUnits,
      progress: mv.progress + effectiveStep,
    };
  });
  const prevProgressMap = new Map<string, number>();
  input.movements.forEach((mv) => prevProgressMap.set(mv.id, mv.progress));

  const getMovementEndpoints = (
    mv: ArmyMovement
  ): { start: [number, number]; end: [number, number] } | null => {
    const start =
      mv.fromCoords || ctx.nextTerritories[mv.fromTerritoryId]?.centroid || null;
    const end =
      mv.toCoords || ctx.nextTerritories[mv.toTerritoryId]?.centroid || null;
    if (!start || !end) return null;
    return { start, end };
  };

  // 1.0 Mid-March Hostile Army Interception (Meydan Muharebesi):
  // When two warring armies cross the same road in opposite directions, converge on the same node, or pass side-by-side on the map, they clash immediately in the field!
  const retreatMovements: ArmyMovement[] = [];
  for (let i = 0; i < steppedMovements.length; i++) {
    const mvA = steppedMovements[i];
    if (!mvA || mvA.troops <= 0) continue;

    for (let j = i + 1; j < steppedMovements.length; j++) {
      const mvB = steppedMovements[j];
      if (!mvB || mvB.troops <= 0) continue;
      if (mvA.ownerId === mvB.ownerId) continue;
      if (!isAtWar(ctx.nextWars, mvA.ownerId, mvB.ownerId)) continue;

      const isNavalMove = (mv: ArmyMovement): boolean =>
        Boolean(
          mv.isNaval ||
            (mv.toCoords &&
              (!mv.toTerritoryId || !ctx.nextTerritories[mv.toTerritoryId]))
        );
      const anyNaval = isNavalMove(mvA) || isNavalMove(mvB);
      // Embarked land armies crossing open water NEVER fight each other or warships at sea!
      // Naval battles occur exclusively between dedicated NavalFleets in navalTickPhase.ts.
      if (anyNaval) continue;
      const isOppositeSameEdge =
        Boolean(mvA.fromTerritoryId && mvA.toTerritoryId) &&
        mvA.fromTerritoryId === mvB.toTerritoryId &&
        mvA.toTerritoryId === mvB.fromTerritoryId &&
        mvA.progress + mvB.progress >= 65;

      const isSameDestinationConvergence =
        Boolean(mvA.toTerritoryId) &&
        mvA.toTerritoryId === mvB.toTerritoryId &&
        mvA.progress >= (anyNaval ? 42 : 50) &&
        mvB.progress >= (anyNaval ? 42 : 50);

      const isOriginIntercept =
        (mvA.fromTerritoryId === mvB.toTerritoryId &&
          mvA.progress <= 48 &&
          mvB.progress >= 58) ||
        (mvB.fromTerritoryId === mvA.toTerritoryId &&
          mvB.progress <= 48 &&
          mvA.progress >= 58) ||
        (Boolean(mvA.fromTerritoryId) &&
          mvA.fromTerritoryId === mvB.fromTerritoryId &&
          Math.abs(mvA.progress - mvB.progress) <= 40);

      let isSideBySideProximity = false;
      const epA = getMovementEndpoints(mvA);
      const epB = getMovementEndpoints(mvB);
      if (epA && epB) {
        const pA0 = Math.max(
          0,
          Math.min(1, (prevProgressMap.get(mvA.id) ?? mvA.progress) / 100)
        );
        const pA1 = Math.max(0, Math.min(1, mvA.progress / 100));
        const pB0 = Math.max(
          0,
          Math.min(1, (prevProgressMap.get(mvB.id) ?? mvB.progress) / 100)
        );
        const pB1 = Math.max(0, Math.min(1, mvB.progress / 100));
        const proximityThreshold = anyNaval ? 5.5 : 2.65;

        for (const s of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
          const tA = pA0 + (pA1 - pA0) * s;
          const tB = pB0 + (pB1 - pB0) * s;
          const lonA = epA.start[0] + (epA.end[0] - epA.start[0]) * tA;
          const latA = epA.start[1] + (epA.end[1] - epA.start[1]) * tA;
          const lonB = epB.start[0] + (epB.end[0] - epB.start[0]) * tB;
          const latB = epB.start[1] + (epB.end[1] - epB.start[1]) * tB;
          if (Math.hypot(lonA - lonB, latA - latB) <= proximityThreshold) {
            isSideBySideProximity = true;
            break;
          }
        }
      }

      if (
        !isOppositeSameEdge &&
        !isSameDestinationConvergence &&
        !isOriginIntercept &&
        !isSideBySideProximity
      ) {
        continue;
      }

      // Resolve Field / Open-Sea Interception Battle (Meydan veya Deniz Muharebesi) between mvA and mvB!
      const natA = ctx.nextNations[mvA.ownerId];
      const natB = ctx.nextNations[mvB.ownerId];
      const navalMultA = anyNaval
        ? computeNationNavalBonus(mvA.ownerId, ctx.nextTerritories, natA)
        : 1;
      const navalMultB = anyNaval
        ? computeNationNavalBonus(mvB.ownerId, ctx.nextTerritories, natB)
        : 1;
      const powA = computeUnitWeightedPower(mvA.units, mvA.troops, natA) * navalMultA;
      const powB = computeUnitWeightedPower(mvB.units, mvB.troops, natB) * navalMultB;

      const aWins = powA >= powB;
      const winner = aWins ? mvA : mvB;
      const loser = aWins ? mvB : mvA;
      const winPow = aWins ? powA : powB;
      const losePow = aWins ? powB : powA;

      const powerRatioLoseToWin = losePow / Math.max(1, winPow);
      const winLossRatio = Math.min(
        0.58,
        Math.pow(powerRatioLoseToWin, 1.35) * 0.46
      );
      const winSurvivors = Math.max(0,
        Math.round(winner.troops * (1 - winLossRatio))
      );
      const winLosses = Math.max(0, winner.troops - winSurvivors);

      // v1.7.0 AoH3 Geri Çekilme & Alay Toparlanması:
      // A beaten LAND army keeps 20–25% of its strength and physically retreats to the nearest friendly
      // province, regrouping from national manpower up to 55–60% of its pre-battle strength on the way.
      // A retreating army caught again suffers further combat casualties, not automatic annihilation.
      const loserWasRetreating = Boolean(loser.isRetreating);
      let loserRetreatSurvivors = 0;
      let loserRetreatDestName: string | null = null;
      if (!anyNaval && !isNavalMove(loser)) {
        const survivorRatio = computeRetreatSurvivorRatio(losePow, winPow);
        const candidateSurvivors = Math.round(loser.troops * survivorRatio);
        if (candidateSurvivors >= RETREAT_MIN_SURVIVORS) {
          const retreatDest = findRetreatDestination({
            ownerId: loser.ownerId,
            territories: ctx.nextTerritories,
            nation: ctx.nextNations[loser.ownerId],
            fromTerritoryId: loser.fromTerritoryId,
            battleTerritoryId: loser.toTerritoryId,
          });
          // The field battle happens where the loser physically stands: nearer its origin (<50%)
          // or nearer its target. The remnants march home from that end of the road.
          const retreatStartId =
            loser.progress < 50
              ? loser.fromTerritoryId
              : ctx.nextTerritories[loser.toTerritoryId]
              ? loser.toTerritoryId
              : loser.fromTerritoryId;
          const retreatMv =
            retreatDest && ctx.nextTerritories[retreatStartId]
              ? createRetreatMovement({
                  beaten: {
                    ownerId: loser.ownerId,
                    troops: candidateSurvivors,
                    units: scaleUnits(
                      loser.units,
                      candidateSurvivors / Math.max(1, loser.troops)
                    ),
                    originalTroops: loser.retreatOriginalTroops ?? loser.troops,
                  },
                  destination: retreatDest,
                  fromTerritoryId: retreatStartId,
                  id: `mv_retreat_${nextTick}_${loser.id}`,
                })
              : null;
          if (retreatMv) {
            if (loser.retreatRecoverTarget !== undefined) retreatMv.retreatRecoverTarget = loser.retreatRecoverTarget;
            retreatMovements.push(retreatMv);
            loserRetreatSurvivors = retreatMv.troops;
            loserRetreatDestName = retreatDest?.name ?? null;
          }
        }
      }
      const loserLosses = Math.max(0, loser.troops - loserRetreatSurvivors);

      const prevWinnerTroops = winner.troops;
      const prevLoserTroops = loser.troops;
      winner.troops = winSurvivors;
      if (!anyNaval && winSurvivors > 0 && winSurvivors < Math.min(1000, prevWinnerTroops)) {
        winner.recoverTargetTroops = Math.max(winner.recoverTargetTroops ?? 0, Math.min(1000, prevWinnerTroops));
      }
      winner.units = scaleUnits(
        winner.units,
        winSurvivors / Math.max(1, prevWinnerTroops)
      );
      loser.troops = 0;
      loser.units = { infantry: 0, armor: 0, airDrone: 0 };

      const locA =
        winner.targetSeaName ||
        ctx.nextTerritories[winner.fromTerritoryId]?.name ||
        ctx.nextTerritories[winner.toTerritoryId]?.name ||
        (anyNaval ? 'Açık Deniz' : 'Cephe');
      const locB =
        loser.targetSeaName ||
        ctx.nextTerritories[winner.toTerritoryId]?.name ||
        ctx.nextTerritories[loser.fromTerritoryId]?.name ||
        (anyNaval ? 'Deniz Hattı' : 'Sınır');
      const fieldLabel = locA !== locB ? `${locA} - ${locB} Hattı` : locA;
      const winNationName = ctx.nextNations[winner.ownerId]?.name || winner.ownerId;
      const loseNationName = ctx.nextNations[loser.ownerId]?.name || loser.ownerId;
      const battleKindLabel = anyNaval
        ? 'Deniz Muharebesi'
        : 'Meydan Muharebesi';

      const loserCaughtRetreating =
        !anyNaval && loserWasRetreating ? ' Ricat eden ordu yeniden muharebeye girdi.' : '';
      if (winner.ownerId === playerNationId) {
        ctx.sounds.push('SELECT_TERRITORY');
        ctx.toasts.push(
          `${battleKindLabel} (${fieldLabel}): ${anyNaval ? 'Donanmamız' : 'Ordumuz'} yolda karşılaştığı ${loseNationName} ${anyNaval ? 'filosunu' : 'ordusunu'} (${prevLoserTroops.toLocaleString('tr-TR')} asker) ${anyNaval ? 'batırdı' : 'bozguna uğrattı'}${loserRetreatDestName ? `; kalıntılar ${loserRetreatDestName} yönüne ricat ediyor` : ' ve ilerlemeye devam ediyor'}!${loserCaughtRetreating}`
        );
        ctx.appendNews(
          `${anyNaval ? 'Deniz Muharebesi Zaferi' : 'Meydan Zaferi'}: ${fieldLabel}`,
          `${winNationName} ${anyNaval ? 'donanması' : 'ordusu'} seyir halinde karşılaştığı ${loseNationName} kuvvetlerini (${prevLoserTroops.toLocaleString('tr-TR')} asker) bozguna uğrattı.${loserCaughtRetreating}`,
          'WAR'
        );
      } else if (loser.ownerId === playerNationId) {
        if (loserWasRetreating && !anyNaval && loserRetreatSurvivors === 0) {
          ctx.sounds.push('DEFEAT');
          ctx.toasts.push(`${battleKindLabel} (${fieldLabel}): Ricat eden ordumuz kaçış yolu bulamadı ve imha edildi.`);
        } else {
          ctx.toasts.push(
            `${battleKindLabel} (${fieldLabel}): Seyir halindeki ${anyNaval ? 'donanmamız' : 'ordumuz'} (${prevLoserTroops.toLocaleString('tr-TR')} asker) ${winNationName} kuvvetleriyle çarpışarak bozguna uğradı!${loserRetreatDestName ? ` Kalan ${(loserRetreatSurvivors / 1000).toFixed(1)}B asker ${loserRetreatDestName} şehrine ricat ediyor (yolda yeniden saldırıya uğrayabilir).` : ''}`
          );
          ctx.appendNews(
            `${battleKindLabel} Kaybı: ${fieldLabel}`,
            `Hareket halindeki kuvvetlerimiz ${fieldLabel} üzerinde ${winNationName} ${anyNaval ? 'donanmasıyla' : 'ordusuyla'} çarpışarak durduruldu.${loserRetreatDestName ? ` Kalıntılar ${loserRetreatDestName} yönüne ricat ediyor.` : ''}`,
            'WAR'
          );
        }
      }

      // Update active war casualties and war score (+/- 12)
      const fieldScoreShift = 12;
      ctx.nextWars = ctx.nextWars.map((w) => {
        const winIsWarAtt =
          w.attackers.includes(winner.ownerId) &&
          w.defenders.includes(loser.ownerId);
        const winIsWarDef =
          w.defenders.includes(winner.ownerId) &&
          w.attackers.includes(loser.ownerId);
        if (!winIsWarAtt && !winIsWarDef) return w;
        return {
          ...w,
          attackerWarScore: Math.max(
            -100,
            Math.min(
              100,
              w.attackerWarScore +
                (winIsWarAtt ? fieldScoreShift : -fieldScoreShift)
            )
          ),
          casualtiesAttacker:
            w.casualtiesAttacker + (winIsWarAtt ? winLosses : loserLosses),
          casualtiesDefender:
            w.casualtiesDefender + (winIsWarAtt ? loserLosses : winLosses),
        };
      });

      if (mvA.troops <= 0) break;
    }
  }

  // 1.0B Embarked land armies (SeaArmy) are transport convoys, NOT warships — they NEVER battle at sea.
  // Dedicated NavalFleet vs NavalFleet combat runs in navalTickPhase.ts, and hostile blockade interception
  // happens upon attempting an amphibious landing onto a blockaded coastal province below.

  for (const mv of steppedMovements) {
    if (!mv || mv.troops <= 0) continue;
    if (mv.progress >= 100) {
      arrived.push({ ...mv, progress: 100 });
    } else {
      ctx.nextMovements.push(mv);
    }
  }
  // Beaten armies march home as visible retreating stacks (can be caught on the way).
  // When the beaten army was still next to its own province it simply regroups there at once.
  for (const retMv of retreatMovements) {
    if (retMv.fromTerritoryId === retMv.toTerritoryId) {
      arrived.push({ ...retMv, progress: 100 });
    } else {
      ctx.nextMovements.push(retMv);
    }
  }

  for (const mv of arrived) {
    if (mv.expeditionWaypoints && mv.toCoords) {
      const [nextPoint, ...remaining] = mv.expeditionWaypoints;
      if (nextPoint) {
        const blocker = findHostileSeaControlFleet({ fromCoords: mv.toCoords, toCoords: nextPoint, moverNationId: mv.ownerId, navalFleets: ctx.nextNavalFleets, wars: ctx.nextWars });
        const strait = checkNavalStraitPassage({ fromCoords: mv.toCoords, toCoords: nextPoint, moverNationId: mv.ownerId, territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars });
        if (blocker || !strait.allowed) {
          ctx.nextSeaArmies.push({ id: `sea_${mv.id}`, ownerId: mv.ownerId, name: resolveSeaRegionName(mv.toCoords), coords: mv.toCoords, troops: mv.troops, units: mv.units, anchorCoastId: mv.fromTerritoryId });
          if (mv.ownerId === playerNationId) ctx.toasts.push(`${blocker?.name || 'Boğaz kontrolü'} deniz yolunu kapattı; ordu denizde bekliyor.`);
        } else {
          ctx.nextMovements.push({ ...mv, fromCoords: mv.toCoords, toCoords: nextPoint, expeditionWaypoints: remaining, progress: 0 });
        }
        continue;
      }
      // The last open-water point is followed by the actual coastal landing.
      ctx.nextMovements.push({ ...mv, fromCoords: mv.toCoords, toCoords: undefined, expeditionWaypoints: undefined, progress: 0 });
      continue;
    }
    // Naval arrival onto open sea coordinates -> Station / merge SeaArmy or resolve naval clash!
    if (mv.toCoords) {
      const destCoords = mv.toCoords;
      const mergeTargetIdx = mv.targetSeaArmyId
        ? ctx.nextSeaArmies.findIndex(
            (s) => s.id === mv.targetSeaArmyId && s.ownerId === mv.ownerId
          )
        : ctx.nextSeaArmies.findIndex(
            (s) =>
              s.ownerId === mv.ownerId &&
              s.id !== mv.sourceSeaArmyId &&
              Math.hypot(
                s.coords[0] - destCoords[0],
                s.coords[1] - destCoords[1]
              ) <= (mv.sourceSeaArmyId ? 1.6 : 3.8)
          );

      if (mergeTargetIdx !== -1) {
        const existing = ctx.nextSeaArmies[mergeTargetIdx];
        ctx.nextSeaArmies[mergeTargetIdx] = {
          ...existing,
          troops: existing.troops + mv.troops,
          units: {
            infantry:
              (existing.units?.infantry ?? existing.troops) + (mv.units?.infantry ?? mv.troops),
            armor: (existing.units?.armor || 0) + (mv.units?.armor || 0),
            airDrone: (existing.units?.airDrone || 0) + (mv.units?.airDrone || 0),
          },
        };
        if (mv.ownerId === playerNationId) {
          ctx.toasts.push(
            `${existing.name} takviye edildi (${(ctx.nextSeaArmies[mergeTargetIdx].troops / 1000).toFixed(1)}B asker).`
          );
        }
        continue;
      }

      // Station new embarked land transport (SeaArmy) peacefully on open water — land troops do NOT fight at sea!
      const seaLabel = mv.targetSeaName || resolveSeaRegionName(destCoords);
      ctx.nextSeaArmies.push({
        id: `sea_${nextTick}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId: mv.ownerId,
        name: seaLabel,
        coords: destCoords,
        troops: mv.troops,
        units: mv.units || { infantry: mv.troops, armor: 0, airDrone: 0 },
        anchorCoastId: mv.fromTerritoryId,
      });
      if (mv.ownerId === playerNationId) {
        ctx.sounds.push('SELECT_TERRITORY');
        ctx.toasts.push(
          `${seaLabel} demir attı (${(mv.troops / 1000).toFixed(1)}B asker). Tıklayarak kıyıya çıkarma yapabilirsiniz.`
        );
      }
      continue;
    }

    const target = ctx.nextTerritories[mv.toTerritoryId];
    if (!target) continue;

    // A retreating stack regroups on friendly soil and refills from manpower.
    // If its destination fell, try a neighbouring safe province before capture.
    if (mv.isRetreating) {
      const destLost =
        target.ownerId !== mv.ownerId ||
        Boolean(target.isOccupied) ||
        Boolean(target.siege && target.siege.attackerId !== mv.ownerId);
      if (destLost) {
        // The destination may have fallen while the army was marching. Prefer a
        // neighbouring safe province instead of deleting survivors on arrival.
        const alternative = target.neighbors.map((id) => ctx.nextTerritories[id]).find(
          (t) => t && t.ownerId === mv.ownerId && !t.isOccupied && !t.siege && !t.rebelHeld
        );
        if (alternative) {
          ctx.nextMovements.push({ ...mv, fromTerritoryId: target.id, toTerritoryId: alternative.id,
            routeQueue: undefined, finalDestinationId: undefined, progress: 0 });
          if (mv.ownerId === playerNationId) ctx.toasts.push(
            `Ricat hedefi ${target.name} düştü; birlik ${alternative.name} yönüne çekiliyor.`
          );
          continue;
        }
        if (mv.ownerId === playerNationId) {
          ctx.sounds.push('DEFEAT');
          ctx.toasts.push(
            `Ricat eden ordumuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} önünde düşman hattına takıldı ve tamamen imha edildi!`
          );
          ctx.appendNews(
            `Ricat Birliği İmha Edildi: ${target.name}`,
            `Geri çekilen kuvvetlerimiz ${target.name} bölgesinde düşman kuvvetleri tarafından yakalanarak imha edildi.`,
            'WAR'
          );
        } else if (target.ownerId === playerNationId) {
          ctx.toasts.push(
            `${ctx.nextNations[mv.ownerId]?.name || 'Düşman'} ricat birliği (${(mv.troops / 1000).toFixed(1)}B) ${target.name} önünde yakalanıp imha edildi.`
          );
        }
        continue;
      }
      const recoverTarget = mv.retreatRecoverTarget ?? mv.troops;
      const regrouped = appendOwnArmyStackToTerritory(target, {
        id: `arm_retreat_${target.id}_${mv.id.slice(-6)}`,
        name: 'Ricat Alayı',
        troops: mv.troops,
        units: mv.units,
        recoverTargetTroops: recoverTarget,
      });
      ctx.writeTerritory(target.id, regrouped);
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Ricat tamamlandı: ${(mv.troops / 1000).toFixed(1)}B asker ${target.name}'nde toplandı, insan gücüyle ${(recoverTarget / 1000).toFixed(1)}B'e kadar takviye alacak.`
        );
      }
      continue;
    }

    // Coastal Blockade Landing Devastation:
    // If ANY army (player or AI) lands by sea onto a coastal province currently blockaded by a hostile NavalFleet,
    // 70%-80% of the landing army is annihilated within seconds under warship bombardment!
    if (mv.isNaval && mv.troops > 0) {
      const blockadingFleet = findBlockadingEnemyFleetForCoast({
        territory: target,
        landerNationId: mv.ownerId,
        navalFleets: ctx.nextNavalFleets,
        wars: ctx.nextWars,
      });
      if (blockadingFleet) {
        const initialLandingTroops = mv.troops;
        const dev = computeBlockadeLandingDevastation(
          initialLandingTroops,
          blockadingFleet
        );
        const enemyNation = ctx.nextNations[blockadingFleet.ownerId];
        const enemyName = enemyNation?.name || blockadingFleet.ownerId;
        const landerName = ctx.nextNations[mv.ownerId]?.name || mv.ownerId;

        mv.troops = dev.survivingTroops;
        mv.units = scaleUnits(
          mv.units || { infantry: initialLandingTroops, armor: 0, airDrone: 0 },
          dev.survivingTroops / Math.max(1, initialLandingTroops)
        );

        // Record landing massacre casualties on the active war
        ctx.nextWars = ctx.nextWars.map((w) => {
          const landerIsAtt =
            w.attackers.includes(mv.ownerId) &&
            w.defenders.includes(blockadingFleet.ownerId);
          const landerIsDef =
            w.defenders.includes(mv.ownerId) &&
            w.attackers.includes(blockadingFleet.ownerId);
          if (!landerIsAtt && !landerIsDef) return w;
          return {
            ...w,
            casualtiesAttacker:
              w.casualtiesAttacker + (landerIsAtt ? dev.troopsLost : 0),
            casualtiesDefender:
              w.casualtiesDefender + (landerIsDef ? dev.troopsLost : 0),
          };
        });

        if (mv.ownerId === playerNationId) {
          ctx.sounds.push('WAR_HORN');
          ctx.navalBlockadeDisasterAlert = {
            id: `blk_${nextTick}_${Math.random().toString(36).slice(2, 6)}`,
            territoryId: target.id,
            territoryName: target.name,
            enemyNationId: blockadingFleet.ownerId,
            enemyNationName: enemyName,
            enemyFlagCode: enemyNation?.flagCode || blockadingFleet.ownerId,
            enemyFleetName: blockadingFleet.name,
            troopsLost: dev.troopsLost,
            initialTroops: initialLandingTroops,
            survivingTroops: dev.survivingTroops,
            lossPct: dev.lossPct,
            createdAtMs: Date.now(),
          };
          ctx.toasts.push(
            `ABLUKA FELAKETİ (${target.name}): ${enemyName} savaş gemileri çıkarma yapan ordumuzun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) saniyeler içinde yok etti!`
          );
          ctx.appendNews(
            `Abluka Kıyımı: ${target.name}`,
            `${enemyName} donanması (${blockadingFleet.name}), ${target.name} kıyısına çıkarma yapmaya çalışan ${landerName} ordusunun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) batırdı!`,
            'WAR'
          );
        } else if (blockadingFleet.ownerId === playerNationId) {
          ctx.sounds.push('COMBAT_CLASH');
          ctx.toasts.push(
            `Abluka İmhası (${target.name}): Donanmamız (${blockadingFleet.name}) kıyıya çıkmaya çalışan ${landerName} ordusunun %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) yok etti!`
          );
          ctx.appendNews(
            `Kıyı Ablukası Zaferi: ${target.name}`,
            `Donanmamız ${target.name} kıyısına çıkarma yapan ${landerName} birliklerinin %${dev.lossPct}'ini (${dev.troopsLost.toLocaleString('tr-TR')} asker) saniyeler içinde imha etti.`,
            'WAR'
          );
        }

        if (mv.troops < 50) {
          continue;
        }
      }
    }

    const hasMoreHops = Boolean(mv.routeQueue && mv.routeQueue.length > 0);
    const targetAccess = classifyTerritoryTraversal({
      terr: target,
      toId: mv.finalDestinationId || mv.toTerritoryId,
      moverNationId: mv.ownerId,
      nations: ctx.nextNations,
      relations: ctx.nextRelations,
      wars: ctx.nextWars,
      allowTargetWarDeclaration: false,
    });

    // Multi-Hop Transit: If passing through a friendly/allied corridor toward a further destination, march on to next hop!
    if (hasMoreHops && targetAccess === 'FRIENDLY_PASS') {
      const [nextHopId, ...restQueue] = mv.routeQueue!;
      const nextHopTerr = ctx.nextTerritories[nextHopId];
      const straitCheck = checkStraitMilitaryBlockade({
        fromId: mv.toTerritoryId,
        toId: nextHopId,
        moverNationId: mv.ownerId,
        territories: ctx.nextTerritories,
        wars: ctx.nextWars,
      });
      if (straitCheck.blocked) {
        if (target.ownerId === mv.ownerId) {
          ctx.writeTerritory(
            target.id,
            appendOwnArmyStackToTerritory(target, {
              troops: mv.troops,
              units: mv.units,
              donorNationId: mv.donorNationId,
              techMultiplierOverride: mv.techMultiplierOverride,
              modernizedTierOverride: mv.modernizedTierOverride,
              mergeIntoExisting: false,
            })
          );
          if (mv.ownerId === playerNationId && straitCheck.reason) {
            ctx.toasts.push(straitCheck.reason);
          }
        } else {
          const retName = ctx.returnAttackerTroopsHome({
            attackerId: mv.ownerId,
            troops: mv.troops,
            units: mv.units,
            fromTerritoryId: mv.fromTerritoryId,
            nearTerritoryId: target.id,
          });
          if (mv.ownerId === playerNationId) {
            ctx.toasts.push(
              straitCheck.reason ||
                `Boğaz geçişi kapandı; ordunuz ${retName || 'merkez'} garnizonuna döndü.`
            );
          }
        }
        continue;
      }
      if (nextHopTerr) {
        const nextHopAccess = classifyTerritoryTraversal({
          terr: nextHopTerr,
          toId: mv.finalDestinationId || nextHopId,
          moverNationId: mv.ownerId,
          nations: ctx.nextNations,
          relations: ctx.nextRelations,
          wars: ctx.nextWars,
          allowTargetWarDeclaration: false,
        });
        if (nextHopAccess === 'BLOCKED') {
          if (target.ownerId === mv.ownerId) {
            ctx.writeTerritory(target.id, {
              ...target,
              garrison: target.garrison + mv.troops,
              units: {
                infantry: (target.units?.infantry ?? target.garrison) + (mv.units?.infantry ?? mv.troops),
                armor: (target.units?.armor || 0) + (mv.units?.armor || 0),
                airDrone: (target.units?.airDrone || 0) + (mv.units?.airDrone || 0),
              },
            });
            if (mv.ownerId === playerNationId) {
              ctx.toasts.push(
                `${nextHopTerr.name} sınırı kapandı; ordunuz ${target.name} garnizonunda durdu.`
              );
            }
          } else {
            const retName = ctx.returnAttackerTroopsHome({
              attackerId: mv.ownerId,
              troops: mv.troops,
              units: mv.units,
              fromTerritoryId: mv.fromTerritoryId,
              nearTerritoryId: target.id,
            });
            if (mv.ownerId === playerNationId) {
              ctx.toasts.push(
                `${nextHopTerr.name} geçişi kapandı; ordunuz ${retName || 'merkez'} garnizonuna döndü.`
              );
            }
          }
          continue;
        }
        const nextHopIsLandNeighbor = Boolean(
          (target.neighbors || []).includes(nextHopId)
        );
        ctx.nextMovements.push({
          ...mv,
          fromTerritoryId: mv.toTerritoryId,
          toTerritoryId: nextHopId,
          routeQueue: restQueue,
          progress: 0,
          isNaval: !nextHopIsLandNeighbor,
          fromCoords: undefined,
          toCoords: undefined,
          isAttack:
            nextHopTerr.ownerId !== mv.ownerId &&
            Boolean(isAtWar(ctx.nextWars, mv.ownerId, nextHopTerr.ownerId)),
        });
        continue;
      }
    }

    // Check if there is already an active battle on target territory
    const existingBattleIdx = ctx.nextBattles.findIndex(
      (b) => b.territoryId === mv.toTerritoryId
    );

    const createOnMapBattle = (args: {
      terr: Territory;
      attackerId: string;
      attackerTroops: number;
      attackerUnits: UnitComposition;
      attackerTechMultiplierOverride?: number;
      fromTerritoryId?: string;
      defenderId: string;
      defenderTroops: number;
      defenderUnits: UnitComposition;
      defenderTechMultiplierOverride?: number;
    }): ActiveBattle => {
      const attNation = ctx.nextNations[args.attackerId];
      const defNation = ctx.nextNations[args.defenderId];
      const attCmd = attNation?.activeGeneralId
        ? COMMANDERS.find((c) => c.id === attNation.activeGeneralId)
        : null;
      const defCmd = defNation?.activeGeneralId
        ? COMMANDERS.find((c) => c.id === defNation.activeGeneralId)
        : null;
      const terrWidth =
        args.terr.terrain === 'DAGLIK'
          ? 12000
          : args.terr.terrain === 'METROPOL'
          ? 18000
          : args.terr.terrain === 'ORMAN'
          ? 20000
          : args.terr.terrain === 'COL'
          ? 25000
          : 35000;
      const attU = args.attackerUnits || {
        infantry: args.attackerTroops,
        armor: 0,
        airDrone: 0,
      };
      const defU = args.defenderUnits || {
        infantry: args.defenderTroops,
        armor: 0,
        airDrone: 0,
      };

      return {
        id: `btl_${nextTick}_${args.terr.id}`,
        territoryId: args.terr.id,
        fromTerritoryId: args.fromTerritoryId,
        attackerId: args.attackerId,
        defenderId: args.defenderId,
        attackerTroops: args.attackerTroops,
        attackerInitialTroops: args.attackerTroops,
        attackerUnits: attU,
        attackerFrontline: attU.infantry + attU.armor,
        attackerBackline: attU.airDrone,
        defenderTroops: args.defenderTroops,
        defenderInitialTroops: args.defenderTroops,
        defenderUnits: defU,
        defenderFrontline: defU.infantry + defU.armor,
        defenderBackline: defU.airDrone,
        round: 0,
        combatWidth: terrWidth,
        attackerMorale: 100,
        defenderMorale: 100,
        attackerCommanderName: attCmd?.name,
        defenderCommanderName: defCmd?.name,
        ...(args.attackerTechMultiplierOverride
          ? { attackerTechMultiplierOverride: args.attackerTechMultiplierOverride }
          : {}),
        ...(args.defenderTechMultiplierOverride
          ? { defenderTechMultiplierOverride: args.defenderTechMultiplierOverride }
          : {}),
      };
    };

    // v1.7.0 Ülkesiz / Barışsız İsyan: the sovereign's army marching into its OWN rebel-held province
    // engages the insurgent militia — no war declaration, no truce, no peace conference. The province
    // simply returns to normal once the suppression siege completes.
    const rebelBattleForUs =
      existingBattleIdx !== -1 &&
      ctx.nextBattles[existingBattleIdx].attackerId === mv.ownerId;
    if (target.rebelHeld && target.ownerId === mv.ownerId && (existingBattleIdx === -1 || rebelBattleForUs)) {
      const arrivalUnits = mv.units || { infantry: mv.troops, armor: 0, airDrone: 0 };
      const backHome = () =>
        ctx.returnAttackerTroopsHome({
          attackerId: mv.ownerId,
          troops: mv.troops,
          units: arrivalUnits,
          fromTerritoryId: mv.fromTerritoryId,
          nearTerritoryId: target.id,
        });
      if (existingBattleIdx !== -1 && rebelBattleForUs) {
        // Reinforce the ongoing suppression battle
        const btl = ctx.nextBattles[existingBattleIdx];
        const mergedAttUnits = addUnitCompositions(btl.attackerUnits, arrivalUnits);
        ctx.nextBattles[existingBattleIdx] = {
          ...btl,
          attackerTroops: btl.attackerTroops + mv.troops,
          attackerInitialTroops: (btl.attackerInitialTroops || btl.attackerTroops) + mv.troops,
          attackerUnits: mergedAttUnits,
          attackerFrontline: mergedAttUnits.infantry + mergedAttUnits.armor,
          attackerBackline: mergedAttUnits.airDrone,
        };
        if (mv.ownerId === playerNationId) {
          ctx.toasts.push(
            `Takviye kuvvetler (${(mv.troops / 1000).toFixed(1)}B) ${target.name} isyan bastırma muharebesine katıldı.`
          );
        }
        continue;
      }
      if (target.siege) {
        if (target.siege.attackerId === mv.ownerId) {
          // Reinforce our own suppression siege
          const siege = target.siege;
          const mergedTroops = siege.attackerTroops + mv.troops;
          const prevUnits = siege.attackerUnits || { infantry: siege.attackerTroops, armor: 0, airDrone: 0 };
          ctx.writeTerritory(target.id, {
            ...target,
            siege: {
              ...siege,
              attackerTroops: mergedTroops,
              attackerUnits: addUnitCompositions(prevUnits, arrivalUnits),
            },
          });
          if (mv.ownerId === playerNationId) {
            ctx.toasts.push(
              `Takviye kuvvetler (${(mv.troops / 1000).toFixed(1)}B) ${target.name} bastırma kuşatmasına katıldı.`
            );
          }
          continue;
        }
        // Someone else is besieging the insurgent province — not our fight to join; stay out of it.
        backHome();
        continue;
      }
      if (target.garrison <= 350) {
        // The militia has dissolved: the province returns to normal control at once.
        const cleared: Territory = {
          ...target,
          rebelHeld: undefined,
          rebelHeldSinceTick: undefined,
          unrest: REBEL_RECAPTURE_UNREST,
          garrison: 0,
          units: { infantry: 0, armor: 0, airDrone: 0 },
          siege: null,
        };
        ctx.writeTerritory(
          target.id,
          appendOwnArmyStackToTerritory(cleared, {
            troops: mv.troops,
            units: arrivalUnits,
            donorNationId: mv.donorNationId,
            techMultiplierOverride: mv.techMultiplierOverride,
            modernizedTierOverride: mv.modernizedTierOverride,
            mergeIntoExisting: Boolean(mv.mergeOnArrival),
          })
        );
        if (mv.ownerId === playerNationId) {
          ctx.sounds.push('SIEGE_FALL');
          ctx.toasts.push(`İsyan Bastırıldı: ${target.name}'ndeki isyancılar dağıtıldı, eyalet yeniden kontrolümüz altında.`);
          ctx.appendNews(
            `İsyan Bastırıldı: ${target.name}`,
            `Ordumuz ${target.name}'ne girerek dağılmakta olan isyancıları silahsızlandırdı.`,
            'WAR'
          );
        }
        continue;
      }
      // Start the suppression siege (0/100) against the insurgent militia
      ctx.writeTerritory(target.id, {
        ...target,
        siege: {
          territoryId: target.id,
          fromTerritoryId: mv.fromTerritoryId,
          attackerId: mv.ownerId,
          defenderId: REBEL_DEFENDER_ID,
          attackerTroops: mv.troops,
          attackerUnits: arrivalUnits,
          ...(typeof mv.techMultiplierOverride === 'number' && mv.techMultiplierOverride > 0
            ? { attackerTechMultiplierOverride: mv.techMultiplierOverride }
            : {}),
          progress: 0,
          wallIntegrity: target.castleWallHp ?? 100,
          startedTick: nextTick,
        },
      });
      if (mv.ownerId === playerNationId) {
        ctx.sounds.push('MARCH');
        ctx.toasts.push(
          `${target.name}'ndeki isyancılara (${(target.garrison / 1000).toFixed(1)}B) karşı bastırma kuşatması başladı — savaş ilanı veya barış gerekmez.`
        );
      }
      continue;
    }

    // Final arrival in own territory -> Keep as a SEPARATE army stack unless mv.mergeOnArrival is explicitly true!
    if (target.ownerId === mv.ownerId) {
      const updatedTarget = appendOwnArmyStackToTerritory(target, {
        troops: mv.troops,
        units: mv.units,
        donorNationId: mv.donorNationId,
        techMultiplierOverride: mv.techMultiplierOverride,
        modernizedTierOverride: mv.modernizedTierOverride,
        recoverTargetTroops: mv.recoverTargetTroops,
        // Never collapse named, donated, specialised or recovering player stacks.
        mergeIntoExisting: (!mv.recoverTargetTroops && Boolean(mv.mergeOnArrival)) || Boolean(
          (mv.aiConsolidateOnArrival || (mv.aiConsolidateSmallOnArrival && mv.troops < 1000)) && !mv.recoverTargetTroops && target.garrison > 0 &&
          !mv.donorNationId && !mv.techMultiplierOverride && !mv.modernizedTierOverride &&
          (!target.ownArmies || ((mv.aiConsolidateOnArrival === 'all' || target.ownArmies.length === 1) && target.ownArmies.every(
            (stack) => !stack.name && !stack.donorNationId && !stack.techMultiplierOverride &&
              !stack.modernizedTierOverride && !stack.recoverTargetTroops
          )))
        ),
      });
      const nextGarrison = updatedTarget.garrison;
      const nextDefUnits = updatedTarget.units;
      ctx.writeTerritory(mv.toTerritoryId, updatedTarget);

      if (existingBattleIdx !== -1) {
        const btl = ctx.nextBattles[existingBattleIdx];
        ctx.nextBattles[existingBattleIdx] = {
          ...btl,
          defenderTroops: btl.defenderTroops + mv.troops,
          defenderInitialTroops:
            (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
          defenderUnits: addUnitCompositions(btl.defenderUnits, mv.units),
        };
      } else if (target.siege && nextGarrison > 350) {
        // Friendly relief force breaks/engages the besieger in an immediate battle!
        const siege = target.siege;
        ctx.nextBattles.push(
          createOnMapBattle({
            terr: updatedTarget,
            attackerId: siege.attackerId,
            attackerTroops: siege.attackerTroops,
            attackerUnits: siege.attackerUnits || {
              infantry: siege.attackerTroops,
              armor: 0,
              airDrone: 0,
            },
            attackerTechMultiplierOverride: siege.attackerTechMultiplierOverride,
            fromTerritoryId: siege.fromTerritoryId,
            defenderId: updatedTarget.ownerId,
            defenderTroops: nextGarrison,
            defenderUnits: nextDefUnits,
          })
        );
      }
      continue;
    }

    // Arrived in allied / military-access territory at end of route:
    // 1) If allied city has an active battle/siege against our shared enemy, join the defense!
    // 2) Otherwise station the army visibly inside `target.stationedArmies` (never teleport home or delete!).
    if (targetAccess === 'FRIENDLY_PASS') {
      const arrivalUnits = mv.units || {
        infantry: mv.troops,
        armor: 0,
        airDrone: 0,
      };
      if (
        existingBattleIdx !== -1 &&
        isAtWar(ctx.nextWars, mv.ownerId, ctx.nextBattles[existingBattleIdx].attackerId)
      ) {
        const btl = ctx.nextBattles[existingBattleIdx];
        const nextReliefOwnerId =
          btl.defenderReliefOwnerId ?? (mv.ownerId !== target.ownerId ? mv.ownerId : undefined);
        const nextReliefInitialTroops =
          nextReliefOwnerId === mv.ownerId
            ? (btl.defenderReliefInitialTroops || 0) + mv.troops
            : btl.defenderReliefInitialTroops;
        ctx.nextBattles[existingBattleIdx] = {
          ...btl,
          defenderTroops: btl.defenderTroops + mv.troops,
          defenderInitialTroops:
            (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
          defenderReliefOwnerId: nextReliefOwnerId,
          defenderReliefInitialTroops: nextReliefInitialTroops,
          defenderUnits: {
            infantry: (btl.defenderUnits?.infantry ?? btl.defenderTroops) + arrivalUnits.infantry,
            armor: (btl.defenderUnits?.armor || 0) + arrivalUnits.armor,
            airDrone: (btl.defenderUnits?.airDrone || 0) + arrivalUnits.airDrone,
          },
        };
        if (mv.ownerId === playerNationId || btl.defenderId === playerNationId) {
          const moverName = ctx.nextNations[mv.ownerId]?.name || 'Müttefik';
          ctx.toasts.push(
            `${moverName} destek kuvveti (${(mv.troops / 1000).toFixed(1)}B) ${target.name} savunmasına katıldı!`
          );
        }
        continue;
      }

      if (target.siege && isAtWar(ctx.nextWars, mv.ownerId, target.siege.attackerId)) {
        const siege = target.siege;
        ctx.nextBattles.push({
          ...createOnMapBattle({
            terr: target,
            attackerId: siege.attackerId,
            attackerTroops: siege.attackerTroops,
            attackerUnits: siege.attackerUnits || {
              infantry: siege.attackerTroops,
              armor: 0,
              airDrone: 0,
            },
            fromTerritoryId: siege.fromTerritoryId,
            defenderId: mv.ownerId,
            defenderTroops: mv.troops + target.garrison,
            defenderUnits: {
              infantry: arrivalUnits.infantry + (target.units?.infantry ?? target.garrison),
              armor: arrivalUnits.armor + (target.units?.armor || 0),
              airDrone: arrivalUnits.airDrone + (target.units?.airDrone || 0),
            },
          }),
          defenderReliefOwnerId: mv.ownerId,
          defenderReliefInitialTroops: mv.troops,
        });
        if (mv.ownerId === playerNationId || target.ownerId === playerNationId) {
          const moverName = ctx.nextNations[mv.ownerId]?.name || 'Müttefik';
          ctx.toasts.push(
            `${moverName} ordusu ${target.name} kuşatmasını kırmak için düşmanla çarpışmaya girdi!`
          );
        }
        continue;
      }

      if (mv.ownerId !== playerNationId) {
        // AI allies never stay parked in the player's (or another ally's) territory when no battle or siege is active there
        const returnedTo = ctx.returnAttackerTroopsHome({
          attackerId: mv.ownerId,
          troops: mv.troops,
          units: arrivalUnits,
          fromTerritoryId: mv.fromTerritoryId,
          nearTerritoryId: target.id,
        });
        if (target.ownerId === playerNationId && returnedTo) {
          const name = ctx.nextNations[mv.ownerId]?.name || 'Yabancı';
          ctx.toasts.push(`${name} ordusu (${(mv.troops / 1000).toFixed(1)}B), ${target.name} şehrindeki muharebe sona erdiğinden ${returnedTo} garnizonuna geri döndü.`);
        }
        continue;
      }

      const stationedTerr = stationArmyInTerritory(
        target,
        mv.ownerId,
        mv.troops,
        arrivalUnits,
        {
          mergeIntoExisting: Boolean(mv.mergeOnArrival),
          donorNationId: mv.donorNationId,
          techMultiplierOverride: mv.techMultiplierOverride,
          modernizedTierOverride: mv.modernizedTierOverride,
        }
      );
      ctx.writeTerritory(target.id, stationedTerr);
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(
          `Ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${target.name} müttefik şehrinde konuşlandı.`
        );
      }
      continue;
    }

    // Arrived in neutral/truce territory (e.g. peace signed or 3rd power captured province mid-march) -> return intact instead of creating a phantom battle/siege!
    if (
      targetAccess === 'BLOCKED' ||
      !isAtWar(ctx.nextWars, mv.ownerId, target.ownerId)
    ) {
      const retName = ctx.returnAttackerTroopsHome({
        attackerId: mv.ownerId,
        troops: mv.troops,
        units: mv.units,
        fromTerritoryId: mv.fromTerritoryId,
        nearTerritoryId: target.id,
      });
      if (mv.ownerId === playerNationId && retName) {
        ctx.toasts.push(
          `${target.name} ile aktif savaş bulunmadığından ordunuz (${(mv.troops / 1000).toFixed(1)}B) ${retName} garnizonuna döndü.`
        );
      } else if (target.ownerId === playerNationId && retName) {
        const name = ctx.nextNations[mv.ownerId]?.name || 'Yabancı';
        ctx.toasts.push(`${name} ordusu (${(mv.troops / 1000).toFixed(1)}B), ${target.name} için geçiş hakkı bulunmadığından ${retName} garnizonuna geri döndü.`);
      }
      continue;
    }

    // Hostile arrival -> Battle defenders if garrisoned, otherwise start or reinforce city siege (0 -> 100/100)!
    const incomingUnits = mv.units || {
      infantry: mv.troops,
      armor: 0,
      airDrone: 0,
    };
    if (existingBattleIdx !== -1) {
      const btl = ctx.nextBattles[existingBattleIdx];
      const sameSideAsAttacker =
        mv.ownerId === btl.attackerId ||
        ctx.nextWars.some(
          (w) =>
            (w.attackers.includes(btl.attackerId) &&
              w.attackers.includes(mv.ownerId) &&
              w.defenders.includes(btl.defenderId)) ||
            (w.defenders.includes(btl.attackerId) &&
              w.defenders.includes(mv.ownerId) &&
              w.attackers.includes(btl.defenderId))
        );
      const sameSideAsDefender =
        !sameSideAsAttacker &&
        (mv.ownerId === btl.defenderId ||
          ctx.nextWars.some(
            (w) =>
              (w.attackers.includes(btl.defenderId) &&
                w.attackers.includes(mv.ownerId) &&
                w.defenders.includes(btl.attackerId)) ||
              (w.defenders.includes(btl.defenderId) &&
                w.defenders.includes(mv.ownerId) &&
                w.attackers.includes(btl.attackerId))
          ));

      if (sameSideAsAttacker) {
        const newAttTroops = btl.attackerTroops + mv.troops;
        const newAttUnits = {
          infantry:
            (btl.attackerUnits?.infantry || 0) + (incomingUnits.infantry || 0),
          armor: (btl.attackerUnits?.armor || 0) + (incomingUnits.armor || 0),
          airDrone:
            (btl.attackerUnits?.airDrone || 0) + (incomingUnits.airDrone || 0),
        };
        ctx.nextBattles[existingBattleIdx] = {
          ...btl,
          attackerTroops: newAttTroops,
          attackerInitialTroops:
            (btl.attackerInitialTroops || btl.attackerTroops) + mv.troops,
          attackerUnits: newAttUnits,
          attackerFrontline: newAttUnits.infantry + newAttUnits.armor,
          attackerBackline: newAttUnits.airDrone,
        };
      } else if (sameSideAsDefender) {
        const newDefTroops = btl.defenderTroops + mv.troops;
        const newDefUnits = {
          infantry:
            (btl.defenderUnits?.infantry || 0) + (incomingUnits.infantry || 0),
          armor: (btl.defenderUnits?.armor || 0) + (incomingUnits.armor || 0),
          airDrone:
            (btl.defenderUnits?.airDrone || 0) + (incomingUnits.airDrone || 0),
        };
        ctx.nextBattles[existingBattleIdx] = {
          ...btl,
          defenderTroops: newDefTroops,
          defenderInitialTroops:
            (btl.defenderInitialTroops || btl.defenderTroops) + mv.troops,
          defenderUnits: newDefUnits,
          defenderFrontline: newDefUnits.infantry + newDefUnits.armor,
          defenderBackline: newDefUnits.airDrone,
        };
      } else {
        // Unrelated 3rd belligerent cannot merge into someone else's battle -> return intact
        const retName = ctx.returnAttackerTroopsHome({
          attackerId: mv.ownerId,
          troops: mv.troops,
          units: incomingUnits,
          fromTerritoryId: mv.fromTerritoryId,
          nearTerritoryId: target.id,
        });
        if (mv.ownerId === playerNationId && retName) {
          ctx.toasts.push(
            `${target.name} bölgesinde başka devletler çarpışıyor; ordunuz ${retName} garnizonuna döndü.`
          );
        }
      }
    } else if (target.siege) {
      const existingSiege = target.siege;
      const sameCoalitionAsBesieger =
        existingSiege.attackerId === mv.ownerId ||
        Boolean(
          ctx.nextWars.some(
            (w) =>
              (w.attackers.includes(existingSiege.attackerId) &&
                w.attackers.includes(mv.ownerId) &&
                w.defenders.includes(target.ownerId)) ||
              (w.defenders.includes(existingSiege.attackerId) &&
                w.defenders.includes(mv.ownerId) &&
                w.attackers.includes(target.ownerId))
          )
        );

      if (sameCoalitionAsBesieger) {
        const mergedTroops = existingSiege.attackerTroops + mv.troops;
        const prevUnits = existingSiege.attackerUnits || {
          infantry: existingSiege.attackerTroops,
          armor: 0,
          airDrone: 0,
        };
        const mergedUnits = {
          infantry: (prevUnits.infantry || 0) + (incomingUnits.infantry || 0),
          armor: (prevUnits.armor || 0) + (incomingUnits.armor || 0),
          airDrone: (prevUnits.airDrone || 0) + (incomingUnits.airDrone || 0),
        };
        if (target.garrison > 350) {
          ctx.nextBattles.push(
            createOnMapBattle({
              terr: target,
              attackerId: existingSiege.attackerId,
              attackerTroops: mergedTroops,
              attackerUnits: mergedUnits,
              fromTerritoryId:
                existingSiege.fromTerritoryId || mv.fromTerritoryId,
              defenderId: target.ownerId,
              defenderTroops: target.garrison,
              defenderUnits: target.units || {
                infantry: target.garrison,
                armor: 0,
                airDrone: 0,
              },
            })
          );
        } else {
          ctx.writeTerritory(target.id, {
            ...target,
            siege: {
              ...existingSiege,
              attackerTroops: mergedTroops,
              attackerUnits: mergedUnits,
              fromTerritoryId:
                existingSiege.fromTerritoryId || mv.fromTerritoryId,
            },
          });
          if (mv.ownerId === playerNationId) {
            ctx.toasts.push(
              `${target.name} kuşatmasına +${(mv.troops / 1000).toFixed(1)}B takviye katıldı!`
            );
            ctx.sounds.push('MARCH');
          }
        }
      } else if (target.garrison > 350) {
        ctx.nextBattles.push(
          createOnMapBattle({
            terr: target,
            attackerId: mv.ownerId,
            attackerTroops: mv.troops,
            attackerUnits: incomingUnits,
            fromTerritoryId: mv.fromTerritoryId,
            defenderId: target.ownerId,
            defenderTroops: target.garrison,
            defenderUnits: target.units || {
              infantry: target.garrison,
              armor: 0,
              airDrone: 0,
            },
          })
        );
      } else {
        // Contested siege by rival belligerent -> replace if stronger or fight besieger
        if (
          isAtWar(ctx.nextWars, mv.ownerId, existingSiege.attackerId) &&
          existingSiege.attackerTroops > 350
        ) {
          ctx.nextBattles.push(
            createOnMapBattle({
              terr: target,
              attackerId: mv.ownerId,
              attackerTroops: mv.troops,
              attackerUnits: incomingUnits,
              fromTerritoryId: mv.fromTerritoryId,
              defenderId: existingSiege.attackerId,
              defenderTroops: existingSiege.attackerTroops,
              defenderUnits: existingSiege.attackerUnits || {
                infantry: existingSiege.attackerTroops,
                armor: 0,
                airDrone: 0,
              },
            })
          );
        } else if (mv.troops > existingSiege.attackerTroops) {
          // Stronger non-warring rival takes over siege -> return previous besieger safely home (never delete!)
          ctx.returnAttackerTroopsHome({
            attackerId: existingSiege.attackerId,
            troops: existingSiege.attackerTroops,
            units: existingSiege.attackerUnits,
            fromTerritoryId: existingSiege.fromTerritoryId,
            nearTerritoryId: target.id,
          });
          ctx.writeTerritory(target.id, {
            ...target,
            siege: {
              territoryId: target.id,
              fromTerritoryId: mv.fromTerritoryId,
              attackerId: mv.ownerId,
              defenderId: target.ownerId,
              attackerTroops: mv.troops,
              attackerUnits: incomingUnits,
              progress: 0,
              wallIntegrity: target.castleWallHp ?? 100,
              startedTick: nextTick,
            },
          });
        } else {
          // Existing rival besieger is larger -> return incoming army safely home (never delete!)
          const retName = ctx.returnAttackerTroopsHome({
            attackerId: mv.ownerId,
            troops: mv.troops,
            units: incomingUnits,
            fromTerritoryId: mv.fromTerritoryId,
            nearTerritoryId: target.id,
          });
          if (mv.ownerId === playerNationId && retName) {
            ctx.toasts.push(
              `${target.name} zaten başka bir devlet tarafından kuşatılıyor; ordunuz ${retName} garnizonuna döndü.`
            );
          }
        }
      }
    } else if (target.garrison > 350) {
      // Active defending garrison -> Start AoH3 On-Map Battle (victory transitions into siege)
      ctx.nextBattles.push(
        createOnMapBattle({
          terr: target,
          attackerId: mv.ownerId,
          attackerTroops: mv.troops,
          attackerUnits: incomingUnits,
          attackerTechMultiplierOverride: mv.techMultiplierOverride,
          fromTerritoryId: mv.fromTerritoryId,
          defenderId: target.ownerId,
          defenderTroops: target.garrison,
          defenderUnits: target.units || {
            infantry: target.garrison,
            armor: 0,
            airDrone: 0,
          },
        })
      );
    } else {
      // Ungarrisoned or lightly guarded enemy city (0..350 garrison, fortified or unfortified)
      // ALWAYS starts a real city siege (0/100 -> 100/100) so empty cities can be besieged cleanly!
      ctx.writeTerritory(target.id, {
        ...target,
        garrison: 0,
        ownArmies: undefined,
        units: { infantry: 0, armor: 0, airDrone: 0 },
        siege: {
          territoryId: target.id,
          fromTerritoryId: mv.fromTerritoryId,
          attackerId: mv.ownerId,
          defenderId: target.ownerId,
          attackerTroops: mv.troops,
          attackerUnits: incomingUnits,
          ...(mv.techMultiplierOverride
            ? { attackerTechMultiplierOverride: mv.techMultiplierOverride }
            : {}),
          progress: 0,
          wallIntegrity: target.castleWallHp ?? 100,
          startedTick: nextTick,
        },
      });
      if (mv.ownerId === playerNationId) {
        ctx.toasts.push(`${target.name} kuşatması başladı! (0/100)`);
        ctx.sounds.push('MARCH');
      } else if (target.ownerId === playerNationId) {
        ctx.toasts.push(`${target.name} şehri kuşatma altına alındı!`);
      }
    }
  }
}
