import type { Territory, UnitComposition } from '../../types/game';

export function scaleUnitComposition(
  units: UnitComposition | undefined,
  totalGarrison: number,
  sentTroops: number
): UnitComposition {
  if (sentTroops >= totalGarrison) {
    const inf = units?.infantry ?? totalGarrison;
    const arm = units?.armor ?? 0;
    const air = units?.airDrone ?? 0;
    const sum = inf + arm + air;
    if (sum === totalGarrison && sum > 0) {
      return { infantry: inf, armor: arm, airDrone: air };
    }
    return {
      infantry: Math.max(0, totalGarrison - arm - air),
      armor: arm,
      airDrone: air,
    };
  }
  const safeRatio = Math.max(0, Math.min(1, sentTroops / Math.max(1, totalGarrison)));
  const arm = units?.armor ?? 0;
  const air = units?.airDrone ?? 0;
  const sArm = Math.max(0, Math.round(arm * safeRatio));
  const sAir = Math.max(0, Math.round(air * safeRatio));
  const sInf = Math.max(0, sentTroops - sArm - sAir);
  return {
    infantry: sInf,
    armor: sArm,
    airDrone: sAir,
  };
}

export function subtractUnitComposition(
  totalUnits: UnitComposition | undefined,
  totalGarrison: number,
  sentTroops: number,
  sentUnits: UnitComposition
): UnitComposition {
  if (sentTroops >= totalGarrison) {
    return { infantry: 0, armor: 0, airDrone: 0 };
  }
  const inf = totalUnits?.infantry ?? totalGarrison;
  const arm = totalUnits?.armor ?? 0;
  const air = totalUnits?.airDrone ?? 0;
  return {
    infantry: Math.max(0, inf - sentUnits.infantry),
    armor: Math.max(0, arm - sentUnits.armor),
    airDrone: Math.max(0, air - sentUnits.airDrone),
  };
}

export function computeTerrainDefenseMultiplier(terr: Territory): number {
  let mult = 1.0;
  if (terr.terrain === 'DAGLIK') mult += 0.28;
  else if (terr.terrain === 'ORMAN' || terr.terrain === 'COL') mult += 0.14;
  const fortLvl = terr.buildings?.fortress || 0;
  const wallFactor = (terr.castleWallHp ?? 100) / 100;
  mult += fortLvl * 0.12 * wallFactor;
  return mult;
}

