import {
  ActiveBattle,
  GameModeId,
  Nation,
  Territory,
  UnitComposition,
} from '../../../types/game';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../../supplyLineEngine';
import type { NationalSupplyCapacityProfile } from '../../nationalSupplyEngine';
import { scaleUnits } from '../../core/unitHelpers';
import { getProvinceWeather } from '../../seasonalWeatherEngine';
import { computeArmyCombatQualityProfile } from '../../core/combatAndNavalCalc';
import { REBEL_COMBAT_QUALITY_MULT } from '../../core/rebelHelpers';
import { computeNationEquipmentCombatMultiplier } from '../../industrialEquipmentEngine';
import { computeNationFocusModifiers } from '../../nationalFocusEngine';
import { evaluateTacticalBattleMatchup } from '../../tacticalCombatEngine';
import { computeUnitWeightedPower } from '../tickContext';

export interface SimulateBattleRoundsInput {
  btl: ActiveBattle;
  target: Territory;
  attOriginTerr?: Territory;
  attackerNation: Nation;
  defenderNation: Nation;
  isRebelBattle: boolean;
  isDefEncircled: boolean;
  attNationalSupply: NationalSupplyCapacityProfile | null;
  defNationalSupply: NationalSupplyCapacityProfile | null;
  roundsToSimulate: number;
  nextTick: number;
  gameMode: GameModeId;
}

export const MAX_LAND_BATTLE_ROUNDS = 14;

/**
 * Proportional rout floor so small skirmishes (e.g. 350 vs 54) actually fight
 * instead of instantly routing at round 0, while large armies (>= 4,000) still
 * shatter realistically at <= 400 troops.
 */
export function computeSideTroopRoutThreshold(initialTroops: number): number {
  if (initialTroops <= 0) return 0;
  if (initialTroops >= 4000) return 400;
  if (initialTroops <= 15) return 0;
  return Math.max(5, Math.floor(initialTroops * 0.1));
}

export interface SimulateBattleRoundsResult {
  attTroops: number;
  defTroops: number;
  attUnits: UnitComposition;
  defUnits: UnitComposition;
  attMorale: number;
  defMorale: number;
  attTuranPowerBonus: number;
  defTuranPowerBonus: number;
  round: number;
  wallHp: number;
  attPowerFinal: number;
  defPowerFinal: number;
  attRoutThreshold: number;
  defRoutThreshold: number;
  battleFinished: boolean;
}

/**
 * Pure simulation of 1..N on-map combat rounds (frontline vs backline, combat width,
 * morale shock, terrain, weather, fortresses, supply & encirclement penalties).
 */
export function simulateBattleRounds(
  args: SimulateBattleRoundsInput
): SimulateBattleRoundsResult {
  const {
    btl,
    target,
    attOriginTerr,
    attackerNation,
    defenderNation,
    isRebelBattle,
    isDefEncircled,
    attNationalSupply,
    defNationalSupply,
    roundsToSimulate,
    nextTick,
    gameMode,
  } = args;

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

  const attInitialRef = Math.max(btl.attackerInitialTroops || 0, btl.attackerTroops);
  const defInitialRef = Math.max(btl.defenderInitialTroops || 0, btl.defenderTroops);
  const attRoutThreshold = computeSideTroopRoutThreshold(attInitialRef);
  const defRoutThreshold = computeSideTroopRoutThreshold(defInitialRef);

  const cWidth = btl.combatWidth || 25000;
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

  const battleWeather = getProvinceWeather(target, nextTick, gameMode);

  for (let r = 0; r < roundsToSimulate; r++) {
    if (
      attTroops <= attRoutThreshold ||
      defTroops <= defRoutThreshold ||
      attMorale <= 12 ||
      defMorale <= 12 ||
      round >= MAX_LAND_BATTLE_ROUNDS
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

    const attEquipMult = computeNationEquipmentCombatMultiplier(
      attackerNation,
      attTroops
    ).combatMultiplier;
    const defEquipMult = isRebelBattle
      ? 1.0
      : computeNationEquipmentCombatMultiplier(defenderNation, defTroops)
          .combatMultiplier;

    const attFocusMult = 1 + computeNationFocusModifiers(attackerNation, gameMode).combatPowerBonus;
    const defFocusMult = isRebelBattle
      ? 1
      : 1 + computeNationFocusModifiers(defenderNation, gameMode).combatPowerBonus;

    // Tactical equipment & matchup evaluation (Armor vs Piercing, Air vs AA, Combined Arms, Combat Width)
    const tactical = evaluateTacticalBattleMatchup({
      attackerNation,
      defenderNation,
      attackerUnits: attUnits,
      defenderUnits: defUnits,
      attackerTroops: attTroops,
      defenderTroops: defTroops,
      territory: target,
      combatWidth: cWidth,
      isRebelBattle,
    });

    const attEffectiveQuality =
      attQuality.totalQualityMultiplier *
      battleWeather.attackerEfficiencyMultiplier *
      attSupplyMult *
      attEquipMult *
      attFocusMult *
      tactical.attackerPowerMult *
      (1 + attTuranPowerBonus / 100);

    const defEffectiveQuality =
      defQuality.totalQualityMultiplier *
      battleWeather.defenderEfficiencyMultiplier *
      terrainDefMult *
      fortBonus *
      encirclementDefMult *
      defEquipMult *
      defFocusMult *
      tactical.defenderPowerMult *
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

    // Firepower & Quality-driven casualties (paced for multi-round clashes)
    const attStrikeMult = Math.min(
      2.6,
      Math.max(
        0.24,
        Math.pow(powerRatioAttToDef, 0.5) *
          Math.pow(qualityRatioAttToDef, 0.6)
      )
    );
    const defStrikeMult = Math.min(
      2.6,
      Math.max(
        0.24,
        Math.pow(1 / Math.max(0.05, powerRatioAttToDef), 0.5) *
          Math.pow(1 / Math.max(0.05, qualityRatioAttToDef), 0.6)
      )
    );

    const defDamageReduction =
      Math.pow(defQuality.disciplineMultiplier, 0.55) *
      (1 + defQuality.casualtyReduction);
    const attDamageReduction =
      Math.pow(attQuality.disciplineMultiplier, 0.55) *
      (1 + attQuality.casualtyReduction);

    const rawDefLoss =
      (attFireBase * 0.072 * attStrikeMult * tactical.defenderDamageTakenMult) /
      Math.max(0.65, defDamageReduction);
    const rawAttLoss =
      (defFireBase * 0.072 * defStrikeMult * tactical.attackerDamageTakenMult) /
      Math.max(0.65, attDamageReduction);

    // Proportional cap (<= 24% per round) and >= 1 floor so small & large armies both fight multi-round battles
    const maxDefRoundLoss = Math.max(1, Math.round(defTroops * 0.24));
    const maxAttRoundLoss = Math.max(1, Math.round(attTroops * 0.24));
    const defLoss = Math.min(
      defTroops,
      Math.min(maxDefRoundLoss, Math.max(1, Math.round(rawDefLoss)))
    );
    const attLoss = Math.min(
      attTroops,
      Math.min(maxAttRoundLoss, Math.max(1, Math.round(rawAttLoss)))
    );

    const nextAtt = Math.max(0, attTroops - attLoss);
    const nextDef = Math.max(0, defTroops - defLoss);

    // Morale shock (casualty trauma + tactical air/armor shock + sustained combat fatigue, mitigated by Discipline)
    const attQualityPressure = Math.min(
      2.0,
      Math.max(0.45, Math.pow(1 / Math.max(0.1, qualityRatioAttToDef), 0.55))
    );
    const defQualityPressure = Math.min(
      2.0,
      Math.max(0.45, Math.pow(qualityRatioAttToDef, 0.55))
    );
    const attMoraleShock =
      ((attLoss / Math.max(1, attTroops)) * 78 + 2.2 + tactical.extraAttackerMoraleShock) *
      (1 / Math.max(0.75, attQuality.disciplineMultiplier)) *
      attQualityPressure;
    const defMoraleShock =
      ((defLoss / Math.max(1, defTroops)) * 78 + 2.2 + tactical.extraDefenderMoraleShock) *
      (1 / Math.max(0.75, defQuality.disciplineMultiplier)) *
      defQualityPressure;

    attMorale = Math.max(0, attMorale - attMoraleShock);
    defMorale = Math.max(0, defMorale - defMoraleShock);

    attUnits = scaleUnits(attUnits, nextAtt / Math.max(1, attTroops));
    defUnits = scaleUnits(defUnits, nextDef / Math.max(1, defTroops));
    attTroops = nextAtt;
    defTroops = nextDef;
    attTuranPowerBonus = 0;
    defTuranPowerBonus = 0;

    const siegeHit = Math.round(3 + ((attUnits.airDrone || 0) > 0 ? 5 : 0));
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
    attTroops <= attRoutThreshold ||
    defTroops <= defRoutThreshold ||
    attMorale <= 15 ||
    defMorale <= 15 ||
    round >= MAX_LAND_BATTLE_ROUNDS;

  return {
    attTroops,
    defTroops,
    attUnits,
    defUnits,
    attMorale,
    defMorale,
    attTuranPowerBonus,
    defTuranPowerBonus,
    round,
    wallHp,
    attPowerFinal,
    defPowerFinal,
    attRoutThreshold,
    defRoutThreshold,
    battleFinished,
  };
}
