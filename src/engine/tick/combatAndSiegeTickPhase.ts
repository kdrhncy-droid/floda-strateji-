import { repairAiMarchRoutes } from '../ai/repairMarchRoutes';
import { redirectAiSiegeRelief } from '../ai/redirectSiegeRelief';
import { ActiveBattle } from '../../types/game';
import { computeSiegeStep, getSiegeOccupationNeighbors } from './siegeOccupation';
import { COMMANDERS } from '../../data/world2026Data';
import { purgeEliminatedNationDiplomacy } from '../core/diplomacyHelpers';
import { isAtWar } from '../simulationEngine';
import { evaluateWartimeAiOperations } from '../aiAndRebellionEngine';
import { computeEncircledProvinceIds } from '../seasonSupplyAndAiProfile';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../supplyLineEngine';
import {
  computeNationalSupplyCapacity,
  NationalSupplyCapacityProfile,
} from '../nationalSupplyEngine';
import { evaluatePlayerAiCommander } from '../playerAiCommander';
import { scaleUnits } from '../core/unitHelpers';
import { appendOwnArmyStackToTerritory, markBattleSurvivorsForRecovery } from '../core/separateArmiesHelpers';
import { stationArmyInTerritory } from '../core/stationedArmyHelpers';
import { getProvinceWeather } from '../seasonalWeatherEngine';
import { getRulerModifiers } from '../dynastyAndSuccessionEngine';
import { computeTechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import { computeArmyCombatQualityProfile } from '../core/combatAndNavalCalc';
import { computeUnitWeightedPower, TickContext } from './tickContext';
import {
  REBEL_COMBAT_QUALITY_MULT,
  REBEL_DEFENDER_ID,
  REBEL_RECAPTURE_UNREST,
} from '../core/rebelHelpers';
import {
  RETREAT_MIN_SURVIVORS,
  createRetreatMovement,
  findRetreatDestination,
} from '../core/armyRetreatHelpers';

/**
 * Phase 1A, 1B, 1C:
 * - Real-time on-map battles (frontline vs backline, combat width, morale, encirclement supply penalty, peacetime cease-fire).
 * - Real-time city siege progression (0/100 -> 100/100 bar, peacetime lift, relief battle trigger, capture/liberation).
 * - Mid-day (14:00) and daily wartime tactical AI + Player AI Commander operations.
 */
export function runCombatAndSiegeTickPhase(ctx: TickContext): void {
  const {
    input,
    isSubDayMode,
    hoursStep,
    prevHour,
    nextHour,
    dayWrapped,
    nextTick,
    playerNationId,
    settings,
  } = ctx;

  // 1A. AoH3 Real-Time On-Map Battle Simulation (Frontline vs Backline, Combat Width, Morale, and Encirclement Supply Penalty)
  if (ctx.nextBattles.length > 0) {
    const ongoingBattles: ActiveBattle[] = [];
    const roundsToSimulate = isSubDayMode ? 1 : 4;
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
    const getBattleNationalSupply = (nationId: string): NationalSupplyCapacityProfile | null => {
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
      });
      battleNationalSupplyCache.set(nationId, cached);
      return cached;
    };

    for (const btl of ctx.nextBattles) {
      const target = ctx.nextTerritories[btl.territoryId];
      const attackerNation = ctx.nextNations[btl.attackerId];
      // v1.7.0 Ülkesiz/Barışsız isyan: the insurgent militia of a rebel-held province defends for nobody.
      // It borrows the sovereign's tech profile (irregulars) and is penalised via REBEL_COMBAT_QUALITY_MULT.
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

      let attTroops = btl.attackerTroops;
      let defTroops = btl.defenderTroops;
      let attUnits = btl.attackerUnits;
      let defUnits = btl.defenderUnits;
      let attMorale = btl.attackerMorale ?? 100;
      let defMorale = btl.defenderMorale ?? 100;
      let attTuranPowerBonus = btl.attackerTuranPowerBonus ?? 0;
      let defTuranPowerBonus = btl.defenderTuranPowerBonus ?? 0;
      let round = btl.round;
      let wallHp = target.castleWallHp ?? 100;

      const cWidth = btl.combatWidth || 25000;
      const isDefEncircled = encircledProvsInBattle.has(target.id);
      const attOriginTerr = btl.fromTerritoryId
        ? ctx.nextTerritories[btl.fromTerritoryId]
        : undefined;
      const attSupplyProfile = computeSupplyMoraleAndCombatPenalty(
        attOriginTerr?.ownerId === btl.attackerId
          ? attOriginTerr?.unsuppliedDays
          : attOriginTerr?.stationedArmies?.find(
              (sa) => sa.ownerId === btl.attackerId
            )?.unsuppliedDays,
        getTerritorySupplyGraceDays(attOriginTerr)
      );
      const defSupplyProfile = computeSupplyMoraleAndCombatPenalty(
        target.unsuppliedDays,
        getTerritorySupplyGraceDays(target)
      );

      const attNationalSupply = getBattleNationalSupply(btl.attackerId);
      const defNationalSupply = isRebelBattle
        ? null
        : getBattleNationalSupply(btl.defenderId);

      attMorale = Math.min(
        attMorale,
        attSupplyProfile.moraleCap,
        attNationalSupply?.overCapacityMoraleCap ?? 100
      );
      defMorale = Math.min(
        defMorale,
        defSupplyProfile.moraleCap,
        defNationalSupply?.overCapacityMoraleCap ?? 100
      );

      const encirclementDefMult =
        (isDefEncircled ? 0.82 : 1.0) *
        defSupplyProfile.combatMultiplier *
        (defNationalSupply?.overCapacityCombatMultiplier ?? 1.0);
      const attSupplyMult =
        attSupplyProfile.combatMultiplier *
        (attNationalSupply?.overCapacityCombatMultiplier ?? 1.0);
      const terrainDefMult =
        target.terrain === 'DAGLIK'
          ? 1.25
          : target.terrain === 'METROPOL'
          ? 1.18
          : target.terrain === 'ORMAN'
          ? 1.14
          : target.terrain === 'COL'
          ? 1.05
          : 1.0;

      const battleWeather = getProvinceWeather(target, nextTick, input.gameMode);

      for (let r = 0; r < roundsToSimulate; r++) {
        if (
          attTroops <= 350 ||
          defTroops <= 350 ||
          attMorale <= 12 ||
          defMorale <= 12 ||
          round >= 5
        ) {
          break;
        }
        round += 1;

        // Frontline engagements capped by combat width
        const attEngagedFront = Math.min(
          cWidth,
          attUnits.infantry + attUnits.armor * 1.35
        );
        const defEngagedFront = Math.min(
          cWidth,
          defUnits.infantry + defUnits.armor * 1.35
        );
        const attBacklineArtillery = attUnits.airDrone;
        const defBacklineArtillery = defUnits.airDrone;

        const fortBonus =
          1 + (target.buildings.fortress || 0) * 0.08 * (wallHp / 100);

        // Full army quality profile: Technology + Modernization + Discipline + Combat Power + Morale
        const attQuality = computeArmyCombatQualityProfile({
          nation: attackerNation,
          units: attUnits,
          territory: target,
          isDefender: false,
          morale: attMorale,
          techMultiplierOverride: btl.attackerTechMultiplierOverride,
        });
        const defQuality = computeArmyCombatQualityProfile({
          nation: defenderNation,
          units: defUnits,
          territory: target,
          isDefender: true,
          morale: defMorale,
          techMultiplierOverride: btl.defenderTechMultiplierOverride,
        });

        const attEffectiveQuality =
          attQuality.totalQualityMultiplier *
          battleWeather.attackerEfficiencyMultiplier *
          attSupplyMult *
          (1 + attTuranPowerBonus / 100);

        const defEffectiveQuality =
          defQuality.totalQualityMultiplier *
          battleWeather.defenderEfficiencyMultiplier *
          terrainDefMult *
          fortBonus *
          encirclementDefMult *
          (isRebelBattle ? REBEL_COMBAT_QUALITY_MULT : 1) *
          (1 + defTuranPowerBonus / 100);

        const attFireBase =
          attEngagedFront * 1.05 +
          attBacklineArtillery * 1.75 * battleWeather.artilleryAirEfficiencyMultiplier;
        const defFireBase =
          defEngagedFront * 1.05 +
          defBacklineArtillery * 1.75 * battleWeather.artilleryAirEfficiencyMultiplier;

        const attPower = Math.max(10, attFireBase * attEffectiveQuality);
        const defPower = Math.max(10, defFireBase * defEffectiveQuality);

        const powerRatioAttToDef = attPower / defPower;
        const qualityRatioAttToDef =
          attEffectiveQuality / Math.max(0.2, defEffectiveQuality);

        // Firepower & Quality-driven casualties:
        // Superior technology, discipline, combat power, and morale inflict decisive casualties
        // while protecting the elite army from low-tech numerical swarms.
        const attStrikeMult = Math.min(
          3.2,
          Math.max(
            0.22,
            Math.pow(powerRatioAttToDef, 0.55) *
              Math.pow(qualityRatioAttToDef, 0.65)
          )
        );
        const defStrikeMult = Math.min(
          3.2,
          Math.max(
            0.22,
            Math.pow(1 / Math.max(0.05, powerRatioAttToDef), 0.55) *
              Math.pow(1 / Math.max(0.05, qualityRatioAttToDef), 0.65)
          )
        );

        const defDamageReduction =
          Math.pow(defQuality.disciplineMultiplier, 0.55) *
          (1 + defQuality.casualtyReduction);
        const attDamageReduction =
          Math.pow(attQuality.disciplineMultiplier, 0.55) *
          (1 + attQuality.casualtyReduction);

        const rawDefLoss =
          (attFireBase * 0.165 * attStrikeMult) /
          Math.max(0.65, defDamageReduction);
        const rawAttLoss =
          (defFireBase * 0.165 * defStrikeMult) /
          Math.max(0.65, attDamageReduction);

        const defLoss = Math.min(
          Math.round(defTroops * 0.52),
          Math.max(120, Math.round(rawDefLoss))
        );
        const attLoss = Math.min(
          Math.round(attTroops * 0.52),
          Math.max(120, Math.round(rawAttLoss))
        );

        const nextAtt = Math.max(0, attTroops - attLoss);
        const nextDef = Math.max(0, defTroops - defLoss);

        // Morale shock: disciplined & high-tech armies hold cohesion under fire while inflicting heavy morale shock on lower-quality troops
        const attMoraleShock =
          (attLoss / Math.max(1, attTroops)) *
          (90 / Math.max(0.75, attQuality.disciplineMultiplier)) *
          Math.min(2.2, Math.max(0.45, Math.pow(1 / Math.max(0.1, qualityRatioAttToDef), 0.55)));
        const defMoraleShock =
          (defLoss / Math.max(1, defTroops)) *
          (90 / Math.max(0.75, defQuality.disciplineMultiplier)) *
          Math.min(2.2, Math.max(0.45, Math.pow(qualityRatioAttToDef, 0.55)));

        attMorale = Math.max(0, attMorale - attMoraleShock);
        defMorale = Math.max(0, defMorale - defMoraleShock);

        attUnits = scaleUnits(attUnits, nextAtt / Math.max(1, attTroops));
        defUnits = scaleUnits(defUnits, nextDef / Math.max(1, defTroops));
        attTroops = nextAtt;
        defTroops = nextDef;
        attTuranPowerBonus = 0;
        defTuranPowerBonus = 0;

        const siegeHit = Math.round(6 + ((attUnits.airDrone || 0) > 0 ? 9 : 0));
        wallHp = Math.max(0, wallHp - siegeHit);
      }

      const attPowerFinal =
        computeUnitWeightedPower(attUnits, attTroops, attackerNation, {
          territory: target,
          isDefender: false,
          morale: attMorale,
        }) *
        battleWeather.attackerEfficiencyMultiplier *
        attSupplyMult;
      const defPowerFinal =
        computeUnitWeightedPower(defUnits, defTroops, defenderNation, {
          territory: target,
          isDefender: true,
          morale: defMorale,
        }) *
        battleWeather.defenderEfficiencyMultiplier *
        terrainDefMult *
        encirclementDefMult;

      const battleFinished =
        attTroops <= 400 ||
        defTroops <= 400 ||
        attMorale <= 15 ||
        defMorale <= 15 ||
        round >= 5;

      if (!battleFinished) {
        const hasForeignRelief = Boolean(
          btl.defenderReliefOwnerId &&
            btl.defenderReliefOwnerId !== target.ownerId &&
            (btl.defenderReliefInitialTroops || 0) > 0
        );
        if (hasForeignRelief) {
          const reliefShare = Math.min(
            1,
            (btl.defenderReliefInitialTroops || 0) /
              Math.max(1, btl.defenderInitialTroops || defTroops)
          );
          const localShare = Math.max(0, 1 - reliefShare);
          const localTroops = Math.round(defTroops * localShare);
          ctx.writeTerritory(target.id, {
            ...target,
            garrison: localTroops,
            units: scaleUnits(defUnits, localShare),
            castleWallHp: wallHp,
          });
        } else {
          ctx.writeTerritory(target.id, {
            ...target,
            garrison: defTroops,
            units: defUnits,
            castleWallHp: wallHp,
          });
        }
        ongoingBattles.push({
          ...btl,
          attackerTroops: attTroops,
          attackerUnits: attUnits,
          attackerFrontline: attUnits.infantry + attUnits.armor,
          attackerBackline: attUnits.airDrone,
          defenderTroops: defTroops,
          defenderUnits: defUnits,
          defenderFrontline: defUnits.infantry + defUnits.armor,
          defenderBackline: defUnits.airDrone,
          attackerMorale: Math.round(attMorale),
          defenderMorale: Math.round(defMorale),
          attackerTuranPowerBonus: attTuranPowerBonus,
          defenderTuranPowerBonus: defTuranPowerBonus,
          round,
        });
        if (btl.attackerId === playerNationId || btl.defenderId === playerNationId) {
          ctx.sounds.push('COMBAT_CLASH');
        }
        continue;
      }

      // Battle concluded on the map!
      const attackerRouted =
        attTroops <= 400 || (attMorale <= 15 && defMorale > attMorale + 2);
      const defenderRouted =
        defTroops <= 400 || (defMorale <= 15 && attMorale > defMorale + 2);
      const attackerWon =
        !attackerRouted &&
        (defenderRouted ||
          (attTroops > 400 && attPowerFinal > defPowerFinal * 1.04));

      const attInitial = btl.attackerInitialTroops || btl.attackerTroops;
      const defInitial = btl.defenderInitialTroops || btl.defenderTroops;
      const attLosses = Math.max(0, attInitial - attTroops);
      let defLosses = Math.max(0, defInitial - defTroops);

      if (attackerWon) {
        const previousOwnerId = target.ownerId;
        const survivors = Math.max(0, attTroops);
        const scaledAttUnits = scaleUnits(
          attUnits,
          survivors / Math.max(1, attTroops)
        );

        if (!isRebelBattle && btl.defenderId === target.ownerId && defTroops > 0) {
          const reliefShare = btl.defenderReliefOwnerId && btl.defenderReliefOwnerId !== target.ownerId
            ? Math.min(1, (btl.defenderReliefInitialTroops || 0) / Math.max(1, defInitial)) : 0;
          const localSurvivors = Math.max(0, defTroops - Math.round(defTroops * reliefShare));
          const retreatDest = findRetreatDestination({
            ownerId: btl.defenderId, territories: ctx.nextTerritories, nation: defenderNation,
            battleTerritoryId: target.id,
          });
          // The battle province is being lost and must never be its own destination.
          const safeDest = retreatDest?.id === target.id ? findRetreatDestination({
            ownerId: btl.defenderId, territories: { ...ctx.nextTerritories, [target.id]: { ...target, isOccupied: true } },
            nation: defenderNation, battleTerritoryId: target.id,
          }) : retreatDest;
          const retreat = safeDest && localSurvivors > 0 ? createRetreatMovement({
            beaten: { ownerId: btl.defenderId, troops: localSurvivors,
              units: scaleUnits(defUnits, localSurvivors / Math.max(1, defTroops)),
              originalTroops: Math.max(localSurvivors, defInitial - (btl.defenderReliefInitialTroops || 0)) },
            destination: safeDest, fromTerritoryId: target.id, id: `mv_retreat_def_${nextTick}_${btl.id}`,
          }) : null;
          if (retreat) ctx.nextMovements.push(retreat);
          else defLosses += localSurvivors; // trapped without a safe destination
          const reliefSurvivors = defTroops - localSurvivors;
          if (reliefSurvivors > 0 && btl.defenderReliefOwnerId) {
            const reliefDest = findRetreatDestination({ ownerId: btl.defenderReliefOwnerId,
              territories: ctx.nextTerritories, nation: ctx.nextNations[btl.defenderReliefOwnerId], battleTerritoryId: target.id });
            const relief = reliefDest && createRetreatMovement({ beaten: { ownerId: btl.defenderReliefOwnerId,
              troops: reliefSurvivors, units: scaleUnits(defUnits, reliefSurvivors / Math.max(1, defTroops)),
              originalTroops: Math.max(reliefSurvivors, btl.defenderReliefInitialTroops || 0) },
              destination: reliefDest, fromTerritoryId: target.id, id: `mv_retreat_relief_${nextTick}_${btl.id}` });
            if (relief) ctx.nextMovements.push(relief);
            else defLosses += reliefSurvivors;
          }
        }

        if (target.ownerId === btl.attackerId && !isRebelBattle) {
          // Besieger had already taken the city or same owner -> merge victorious survivors into garrison (never drop!)
          ctx.writeTerritory(target.id, appendOwnArmyStackToTerritory(
            { ...target, castleWallHp: wallHp, siege: null },
            { troops: survivors, units: scaledAttUnits, recoverTargetTroops: Math.min(1000, attInitial) }
          ));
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
              fromTerritoryId:
                btl.fromTerritoryId || existingSiege?.fromTerritoryId,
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
            },
          });

          if (btl.attackerId === playerNationId) {
            ctx.sounds.push('COMBAT_CLASH');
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
        ctx.nextWars = ctx.nextWars.map((w) => {
          const involvesBoth =
            (w.attackers.includes(btl.attackerId) &&
              w.defenders.includes(previousOwnerId)) ||
            (w.attackers.includes(previousOwnerId) &&
              w.defenders.includes(btl.attackerId));
          if (!involvesBoth) return w;
          const isAttackerSide = w.attackers.includes(btl.attackerId);
          return {
            ...w,
            attackerWarScore: Math.max(
              -99,
              Math.min(
                99,
                w.attackerWarScore +
                  (isAttackerSide ? battleScoreGain : -battleScoreGain)
              )
            ),
            casualtiesAttacker:
              w.casualtiesAttacker + (isAttackerSide ? attLosses : defLosses),
            casualtiesDefender:
              w.casualtiesDefender + (isAttackerSide ? defLosses : attLosses),
          };
        });
      } else {
        // Defender repulsed the attack! Clear any active siege on target.
        const defSurvivors = Math.max(0, defTroops);
        const scaledDefUnits = scaleUnits(
          defUnits,
          defSurvivors / Math.max(1, defTroops)
        );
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
          const baseTerr = markBattleSurvivorsForRecovery({
            ...target,
            garrison: localSurvivors,
            units: localUnits,
            castleWallHp: wallHp,
            siege: null,
          }, Math.max(0, defInitial - (btl.defenderReliefInitialTroops || 0)));
          if (
            reliefSurvivors > 0 &&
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
              reliefSurvivors > 0
                ? stationArmyInTerritory(
                    baseTerr,
                    btl.defenderReliefOwnerId,
                    reliefSurvivors,
                    reliefUnits
                  )
                : baseTerr;
            ctx.writeTerritory(target.id, updatedTerr);
          }
        } else {
          ctx.writeTerritory(target.id, markBattleSurvivorsForRecovery({
            ...target,
            garrison: defSurvivors,
            units: scaledDefUnits,
            castleWallHp: wallHp,
            siege: null,
          }, defInitial));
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
        // Everything that did not make it onto the retreat column is written off as casualties.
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
            (w.attackers.includes(btl.attackerId) &&
              w.defenders.includes(btl.defenderId)) ||
            (w.attackers.includes(btl.defenderId) &&
              w.defenders.includes(btl.attackerId));
          if (!involvesBoth) return w;
          const isAttackerSide = w.attackers.includes(btl.attackerId);
          return {
            ...w,
            attackerWarScore: Math.max(
              -99,
              Math.min(
                99,
                w.attackerWarScore +
                  (isAttackerSide ? -defScoreGain : defScoreGain)
              )
            ),
            casualtiesAttacker:
              w.casualtiesAttacker +
              (isAttackerSide ? repulseAttLosses : defLosses),
            casualtiesDefender:
              w.casualtiesDefender +
              (isAttackerSide ? defLosses : repulseAttLosses),
          };
        });
      }
    }

    ctx.nextBattles = ongoingBattles;
  }

  // 1B. AoH3 Real-Time Siege Progress Simulation (0/100 -> 100/100 fills bar then captures!)
  const activeBattleTerritoryIds = new Set(
    ctx.nextBattles.map((b) => b.territoryId)
  );
  Object.values(ctx.nextTerritories).forEach((terr) => {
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
    const rebelSiegeInvalid =
      isRebelSiege && siege.attackerId !== terr.ownerId;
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
      });
      return;
    }

    const attackerFoundries = Object.values(ctx.nextTerritories).reduce(
      (sum, ct) =>
        ct && ct.ownerId === siege.attackerId && !ct.isOccupied
          ? sum + (ct.buildings?.artilleryFoundry || 0)
          : sum,
      0
    );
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
    const baseDailyAdvance =
      (((18 + siegePower + artilleryBonus) * wallBreachMult) /
        fortressResistance) *
      siegeWeather.siegeProgressMultiplier *
      (1 + attackerRulerMods.siegeSpeedBonus) *
      attackerAdvMods.siegeSpeedMult *
      attackerLegMods.siegeSpeedMult;
    const stepAdvance = computeSiegeStep(baseDailyAdvance, isSubDayMode ? hoursStep : 24);

    const nextProgress = Math.min(100, siege.progress + stepAdvance);
    const nextWall = Math.max(0, siege.wallIntegrity - stepAdvance * 0.55);

    if (nextProgress >= 100) {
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

      // Only a real wartime conquest spreads, and only one hop from this siege.
      // Zero-troop occupation records use the same capture path as a normal siege;
      // the conquering army remains intact in the original province.
      const nearbyOccupation = !isRebelSiege && !captureRes.liberatedAllyId && survivors > 0 &&
        ctx.nextTerritories[terr.id]?.isOccupied &&
        ctx.nextTerritories[terr.id]?.ownerId === siege.attackerId
        ? getSiegeOccupationNeighbors(terr, ctx.nextTerritories, ctx.nextBattles, ctx.nextNations[previousOwnerId]?.capitalTerritoryId)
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
      if (nearbyOccupation.length && (siege.attackerId === playerNationId || previousOwnerId === playerNationId)) {
        ctx.toasts.push(`${terr.name} kuşatmasının ardından ${nearbyOccupation.length} savunmasız komşu eyalet işgal edildi: ${nearbyOccupation.map((t) => t.name).join(', ')}.`);
      }

      const remainingPrevProvs = Object.values(ctx.nextTerritories).filter(
        (t) => t && t.ownerId === previousOwnerId
      );
      const prevNation = ctx.nextNations[previousOwnerId];
      const wasCapitalOfPrev = Boolean(
        terr.isCapital || prevNation?.capitalTerritoryId === terr.id
      );
      if (isRebelSiege) {
        // Ülkesiz isyan bastırıldı: the province never left the sovereign — only the insurgents leave.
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
          // Do NOT auto-annex or eliminate a nation while it is still fighting an active war!
          // Only set ±100% war score on wars where previousOwnerId is a PRIMARY war leader (attackerId / defenderId),
          // so occupying a minor 1-province ally never falsely declares 100% war victory over the main war target!
          const matchingWars = ctx.nextWars.filter(
            (w) =>
              (w.attackers.includes(siege.attackerId) &&
                w.defenders.includes(previousOwnerId)) ||
              (w.defenders.includes(siege.attackerId) &&
                w.attackers.includes(previousOwnerId))
          );
          const hasOccupiedHomelandLeft = Object.values(ctx.nextTerritories).some(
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
          const newCap = remainingPrevProvs[0];
          // Preserve the capital lost in this war before relocating it. Never replace
          // an earlier snapshot if another temporary capital subsequently falls.
          ctx.nextWars = ctx.nextWars.map((war) => {
            const involved = war.attackers.includes(previousOwnerId) || war.defenders.includes(previousOwnerId);
            if (!involved || war.originalCapitalIds?.[previousOwnerId]) return war;
            return { ...war, originalCapitalIds: { ...war.originalCapitalIds, [previousOwnerId]: terr.id } };
          });
          ctx.writeNation(previousOwnerId, {
            ...prevNation,
            capitalTerritoryId: newCap.id,
          });
          ctx.writeTerritory(newCap.id, {
            ...newCap,
            isCapital: true,
          });
        }
      }

      if (isRebelSiege) {
        // Ülkesiz isyan bastırıldı — dedicated toasts above; no conquest news / AE / war score for an internal uprising.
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

      const allTerrsAfterSiege = Object.values(ctx.nextTerritories);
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
          siege.attackerId === w.defenderId ||
          siege.attackerId === w.attackerId;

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
              w.attackerWarScore + (isAttackerSide ? siegeDelta * (1 + nearbyOccupation.length) : -siegeDelta * (1 + nearbyOccupation.length))
            )
          ),
        };
      });
    } else {
      ctx.writeTerritory(terr.id, {
        ...terr,
        castleWallHp: Math.round(nextWall),
        siege: {
          ...siege,
          progress: Number(nextProgress.toFixed(1)),
          wallIntegrity: Math.round(nextWall),
        },
      });
    }
  });

  // 1C. Mid-Day Wartime Tactical AI Check (14:00) so enemy nations react swiftly during active wars
  // At 5x speed (+12h/tick), run enemy wartime AI once per full day (5 passes/sec) with bounded actor scan budget to prevent late-game world-war stutter.
  const crossedMidDay = !dayWrapped && prevHour < 14 && nextHour >= 14;
  const isMaxSpeed = input.speed === 5;
  const shouldRunWartimeAi = dayWrapped || (crossedMidDay && !isMaxSpeed);
  if ((dayWrapped || crossedMidDay) && ctx.nextWars.length > 0) {
    if (shouldRunWartimeAi) {
      ctx.nextMovements = redirectAiSiegeRelief({ movements: ctx.nextMovements, territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars, navalFleets: ctx.nextNavalFleets, humanNationIds: [playerNationId, ...(ctx.humanNationIds || [])] });
      ctx.nextMovements = repairAiMarchRoutes({ movements: ctx.nextMovements, territories: ctx.nextTerritories, nations: ctx.nextNations, relations: ctx.nextRelations, wars: ctx.nextWars, navalFleets: ctx.nextNavalFleets, humanNationIds: [playerNationId, ...(ctx.humanNationIds || [])] });
      const wartimeAi = evaluateWartimeAiOperations({
        nextTick,
        playerNationId,
        humanNationIds: ctx.humanNationIds,
        nations: ctx.nextNations,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
        battles: ctx.nextBattles,
        movements: ctx.nextMovements,
        seaArmies: ctx.nextSeaArmies,
        navalFleets: ctx.nextNavalFleets,
        aiAggressiveness: settings.aiAggressiveness,
        maxActionsPerPass: isMaxSpeed ? 4 : dayWrapped ? 6 : 4,
        maxActorsScanned: isMaxSpeed ? 10 : undefined,
        hasActiveIncomingOffer: ctx.nextIncomingOffers.length >= 6,
      });

      if (wartimeAi) {
        ctx.nextNations = wartimeAi.updatedNations;
        ctx.nationsCloned = true;
        ctx.nextTerritories = wartimeAi.updatedTerritories;
        ctx.territoriesCloned = true;
        if (wartimeAi.updatedRelations) {
          ctx.nextRelations = wartimeAi.updatedRelations;
        }
        if (wartimeAi.incomingOffer) {
          if (ctx.enqueueIncomingOffer(wartimeAi.incomingOffer)) {
            ctx.sounds.push('TREATY');
          }
        }
        if (wartimeAi.newMovements.length > 0) {
          ctx.nextMovements = [...ctx.nextMovements, ...wartimeAi.newMovements];
        }
        for (const item of wartimeAi.newsItems) {
          ctx.appendNews(item.title, item.description, item.type);
        }
        if (wartimeAi.playerAlerts.length > 0) {
          ctx.sounds.push('MARCH');
          ctx.toasts.push(...wartimeAi.playerAlerts);
        }
      }
    }

    // Run Player AI Commander on both full day transition and mid-day (14:00) so wars finish without pauses
    if ((dayWrapped || crossedMidDay) && input.aiCommanderEnabled) {
      const playerAiRes = evaluatePlayerAiCommander({
        tick: nextTick,
        playerNationId,
        nations: ctx.nextNations,
        territories: ctx.nextTerritories,
        relations: ctx.nextRelations,
        wars: ctx.nextWars,
        battles: ctx.nextBattles,
        navalBattles: ctx.nextNavalBattles,
        movements: ctx.nextMovements,
        seaArmies: ctx.nextSeaArmies,
        navalFleets: ctx.nextNavalFleets,
        stance: input.aiCommanderStance || 'BALANCED',
        scope: input.aiCommanderScope || 'BOTH',
      });
      if (playerAiRes) {
        if (playerAiRes.newMovements.length > 0) {
          ctx.nextTerritories = playerAiRes.updatedTerritories;
          ctx.territoriesCloned = true;
          if (playerAiRes.updatedSeaArmies) {
            ctx.nextSeaArmies = playerAiRes.updatedSeaArmies;
          }
          ctx.nextMovements = [...ctx.nextMovements, ...playerAiRes.newMovements];
        }
        if (playerAiRes.updatedNavalFleets) {
          ctx.nextNavalFleets = playerAiRes.updatedNavalFleets;
        }
      }
    }
  }
}
