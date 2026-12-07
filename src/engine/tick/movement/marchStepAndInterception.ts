import { ArmyMovement } from '../../../types/game';
import { computeNationNavalBonus, isAtWar } from '../../simulationEngine';
import { sphericalDegDist } from '../../pathfindingEngine';
import { scaleUnits } from '../../core/unitHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  computeRetreatSurvivorRatio,
  createRetreatMovement,
  findRetreatDestination,
} from '../../core/armyRetreatHelpers';
import { getProvinceWeather } from '../../seasonalWeatherEngine';
import { computeUnitWeightedPower, TickContext } from '../tickContext';

/**
 * Advances every in-flight ArmyMovement for the current tick, scaling speed by
 * road network, tech, seasonal weather, and segment distance, and applying
 * overland weather transit attrition.
 */
export function advanceMovementsByTick(ctx: TickContext): ArmyMovement[] {
  const { input, isSubDayMode, hoursStep, nextTick } = ctx;
  const baseProgressStep = isSubDayMode
    ? Math.max(4, Math.round((48 * hoursStep) / 24))
    : 25;
  const dayFraction = isSubDayMode ? hoursStep / 24 : 1;

  return input.movements.map((mv) => {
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
}

function getMovementEndpoints(
  ctx: TickContext,
  mv: ArmyMovement
): { start: [number, number]; end: [number, number] } | null {
  const start =
    mv.fromCoords || ctx.nextTerritories[mv.fromTerritoryId]?.centroid || null;
  const end =
    mv.toCoords || ctx.nextTerritories[mv.toTerritoryId]?.centroid || null;
  if (!start || !end) return null;
  return { start, end };
}

function isNavalMove(ctx: TickContext, mv: ArmyMovement): boolean {
  return Boolean(
    mv.isNaval ||
      (mv.toCoords &&
        (!mv.toTerritoryId || !ctx.nextTerritories[mv.toTerritoryId]))
  );
}

function movementsIntercept(
  ctx: TickContext,
  mvA: ArmyMovement,
  mvB: ArmyMovement,
  anyNaval: boolean,
  prevProgressMap: Map<string, number>
): boolean {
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

  if (isOppositeSameEdge || isSameDestinationConvergence || isOriginIntercept) {
    return true;
  }

  const epA = getMovementEndpoints(ctx, mvA);
  const epB = getMovementEndpoints(ctx, mvB);
  if (!epA || !epB) return false;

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
      return true;
    }
  }
  return false;
}

/**
 * Resolves mid-march hostile land interceptions (Meydan Muharebesi).
 * Mutates surviving/defeated movements in place and returns any newly spawned
 * retreating army movements.
 */
export function resolveMidMarchInterceptions(
  ctx: TickContext,
  steppedMovements: ArmyMovement[],
  prevProgressMap: Map<string, number>
): ArmyMovement[] {
  const { nextTick, playerNationId } = ctx;
  const retreatMovements: ArmyMovement[] = [];

  for (let i = 0; i < steppedMovements.length; i++) {
    const mvA = steppedMovements[i];
    if (!mvA || mvA.troops <= 0) continue;

    for (let j = i + 1; j < steppedMovements.length; j++) {
      const mvB = steppedMovements[j];
      if (!mvB || mvB.troops <= 0) continue;
      if (mvA.ownerId === mvB.ownerId) continue;
      // A routed army is protected while physically withdrawing to safe territory; it must not
      // be intercepted again or trigger a fresh battle while crossing hostile provinces.
      if (mvA.isRetreating || mvB.isRetreating) continue;
      if (!isAtWar(ctx.nextWars, mvA.ownerId, mvB.ownerId)) continue;

      const anyNaval = isNavalMove(ctx, mvA) || isNavalMove(ctx, mvB);
      // Embarked land armies crossing open water NEVER fight each other or warships at sea!
      // Naval battles occur exclusively between dedicated NavalFleets in navalTickPhase.ts.
      if (anyNaval) continue;

      if (!movementsIntercept(ctx, mvA, mvB, anyNaval, prevProgressMap)) {
        continue;
      }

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
      const winSurvivors = Math.max(
        0,
        Math.round(winner.troops * (1 - winLossRatio))
      );
      const winLosses = Math.max(0, winner.troops - winSurvivors);

      // v1.7.0 AoH3 Geri Çekilme & Alay Toparlanması:
      // A beaten LAND army keeps 20–25% of its strength and physically retreats to the nearest friendly
      // province, regrouping from national manpower up to 55–60% of its pre-battle strength on the way.
      const loserWasRetreating = Boolean(loser.isRetreating);
      let loserRetreatSurvivors = 0;
      let loserRetreatDestName: string | null = null;
      if (!anyNaval && !isNavalMove(ctx, loser)) {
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
                  territories: ctx.nextTerritories,
                })
              : null;
          if (retreatMv) {
            if (loser.retreatRecoverTarget !== undefined) {
              retreatMv.retreatRecoverTarget = loser.retreatRecoverTarget;
            }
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
        winner.recoverTargetTroops = Math.max(
          winner.recoverTargetTroops ?? 0,
          Math.min(1000, prevWinnerTroops)
        );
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
          ctx.toasts.push(
            `${battleKindLabel} (${fieldLabel}): Ricat eden ordumuz kaçış yolu bulamadı ve imha edildi.`
          );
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
            -99,
            Math.min(
              99,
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

  return retreatMovements;
}
