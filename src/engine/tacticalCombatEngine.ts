import type {
  EquipmentDoctrineId,
  GameModeId,
  Nation,
  Territory,
  UnitComposition,
} from '../types/game';
import { getUnitCompositionTotal } from './core/unitHelpers';
import { computeNationEquipmentCombatMultiplier } from './industrialEquipmentEngine';

export interface EquipmentDoctrineSpec {
  id: EquipmentDoctrineId;
  title: string;
  eraTitleHistorical: string;
  shortTag: string;
  summary: string;
  lightProdMult: number;
  heavyProdMult: number;
  armorMult: number;
  piercingMult: number;
  airArtilleryMult: number;
  airDefenseMult: number;
  infantryFireMult: number;
  combinedArmsBonus: number;
}

export const EQUIPMENT_DOCTRINES: ReadonlyArray<EquipmentDoctrineSpec> = [
  {
    id: 'BALANCED',
    title: 'Dengeli Cephane',
    eraTitleHistorical: 'Dengeli Cebehane',
    shortTag: 'Karma Ordu +%6',
    summary: 'Hafif ve ağır üretim dengede; karma ordu koordinasyonu güçlenir.',
    lightProdMult: 1.0,
    heavyProdMult: 1.0,
    armorMult: 1.0,
    piercingMult: 1.0,
    airArtilleryMult: 1.0,
    airDefenseMult: 1.0,
    infantryFireMult: 1.0,
    combinedArmsBonus: 0.06,
  },
  {
    id: 'ARMOR_SPEARHEAD',
    title: 'Zırhlı Mızrak Başı',
    eraTitleHistorical: 'Ağır Süvari & Zırhlı Hücum',
    shortTag: 'Ağır +%25 · Zırh +%24',
    summary: 'Ağır üretim ve zırhlı yarma önceliği; anti-zırhı zayıf hatları yarar.',
    lightProdMult: 0.9,
    heavyProdMult: 1.25,
    armorMult: 1.24,
    piercingMult: 1.16,
    airArtilleryMult: 1.0,
    airDefenseMult: 0.96,
    infantryFireMult: 0.98,
    combinedArmsBonus: 0.03,
  },
  {
    id: 'INFANTRY_FIREPOWER',
    title: 'Üstün Piyade Ateş Gücü',
    eraTitleHistorical: 'Nizami Tüfekli Piyade',
    shortTag: 'Hafif +%25 · Piyade +%18',
    summary: 'Hafif silah üretimi ve dağ/şehir çatışmasında üstün piyade ateş gücü.',
    lightProdMult: 1.25,
    heavyProdMult: 0.9,
    armorMult: 0.95,
    piercingMult: 1.08,
    airArtilleryMult: 0.96,
    airDefenseMult: 1.02,
    infantryFireMult: 1.18,
    combinedArmsBonus: 0.02,
  },
  {
    id: 'AIR_ARTILLERY_DOMINANCE',
    title: 'Hava & Topçu Hâkimiyeti',
    eraTitleHistorical: 'Büyük Tophane & Kuşatma',
    shortTag: 'Ağır +%25 · Ateş Desteği +%26',
    summary: 'Hava/SİHA ve topçu ateş desteğiyle düşman moralini ve surlarını parçalar.',
    lightProdMult: 0.9,
    heavyProdMult: 1.25,
    armorMult: 0.98,
    piercingMult: 1.1,
    airArtilleryMult: 1.26,
    airDefenseMult: 1.06,
    infantryFireMult: 0.98,
    combinedArmsBonus: 0.03,
  },
  {
    id: 'ANTI_ARMOR_DEFENSE',
    title: 'Anti-Zırh & Hava Savunma',
    eraTitleHistorical: 'İstihkâm & Karşı-Süvari',
    shortTag: 'Delme +%32 · Hava Sav. +%30',
    summary: 'Az askerle dev zırhlı ve hava ordularını dar cephelerde durdurur.',
    lightProdMult: 1.12,
    heavyProdMult: 1.12,
    armorMult: 0.95,
    piercingMult: 1.32,
    airArtilleryMult: 0.95,
    airDefenseMult: 1.3,
    infantryFireMult: 1.08,
    combinedArmsBonus: 0.04,
  },
];

export function getEquipmentDoctrineSpec(
  id: EquipmentDoctrineId | undefined
): EquipmentDoctrineSpec {
  return (
    EQUIPMENT_DOCTRINES.find((d) => d.id === id) ?? EQUIPMENT_DOCTRINES[0]
  );
}

export function getDoctrineDisplayTitle(
  spec: EquipmentDoctrineSpec,
  gameMode?: GameModeId
): string {
  if (
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683'
  ) {
    return spec.eraTitleHistorical;
  }
  return spec.title;
}

export type TacticalFactorAdvantage = 'ATTACKER' | 'DEFENDER' | 'EVEN';

export interface TacticalMatchupFactor {
  id:
    | 'EQUIPMENT_READINESS'
    | 'ARMOR_VS_PIERCING'
    | 'AIR_VS_AA'
    | 'COMBINED_ARMS'
    | 'COMBAT_WIDTH';
  label: string;
  advantageSide: TacticalFactorAdvantage;
  impactPct: number;
  detail: string;
}

export interface SideTacticalRatings {
  armorScore: number;
  piercingScore: number;
  airPowerScore: number;
  airDefenseScore: number;
  combinedArmsBranches: number;
  equipmentReadinessPct: number;
  overstackRatio: number;
  doctrineId: EquipmentDoctrineId;
}

export interface TacticalBattleMatchupResult {
  attackerPowerMult: number;
  defenderPowerMult: number;
  /** Incoming casualty multiplier (< 1 means fewer casualties due to armor/tactical edge) */
  attackerDamageTakenMult: number;
  defenderDamageTakenMult: number;
  /** Extra morale shock dealt to defender/attacker each round from air/armor breakthrough */
  extraDefenderMoraleShock: number;
  extraAttackerMoraleShock: number;
  attackerRatings: SideTacticalRatings;
  defenderRatings: SideTacticalRatings;
  factors: TacticalMatchupFactor[];
}

export interface EvaluateTacticalMatchupInput {
  attackerNation?: Nation;
  defenderNation?: Nation;
  attackerUnits?: UnitComposition;
  defenderUnits?: UnitComposition;
  attackerTroops: number;
  defenderTroops: number;
  territory?: Territory;
  combatWidth: number;
  isRebelBattle?: boolean;
}

function computeSideRatings(params: {
  nation?: Nation;
  units?: UnitComposition;
  troops: number;
  terrain: string;
  combatWidth: number;
  isRebel: boolean;
}): SideTacticalRatings & {
  armorShare: number;
  airShare: number;
  infantryCoreShare: number;
  doctrine: EquipmentDoctrineSpec;
} {
  const { nation, units, troops, terrain, combatWidth, isRebel } = params;
  const doctrine = getEquipmentDoctrineSpec(
    isRebel ? 'BALANCED' : nation?.equipmentDoctrine
  );
  const equipRes = isRebel
    ? { readinessPct: 80, combatMultiplier: 1.0 }
    : computeNationEquipmentCombatMultiplier(nation, Math.max(1000, troops));

  const equipFactor = Math.max(0.45, Math.min(1.25, equipRes.readinessPct / 100));
  const tier = isRebel ? 0 : Math.max(0, nation?.modernizedArmyTier ?? 0);
  const tierScale = 1 + tier * 0.28;

  const total = Math.max(1, units ? getUnitCompositionTotal(units) : troops);
  const inf = units?.infantry ?? troops;
  const armor = units?.armor ?? 0;
  const airDrone = units?.airDrone ?? 0;
  const pike = units?.pikeGuard ?? 0;
  const skirm = units?.skirmisher ?? 0;
  const lightCav = units?.lightCavalry ?? 0;
  const heavyCav = units?.heavyCavalry ?? 0;
  const siege = units?.siegeEngine ?? 0;
  const commando = units?.commando ?? 0;
  const airDef = units?.airDefenseUnit ?? 0;

  const armorShare = (armor + heavyCav * 0.85) / total;
  const airShare = (airDrone + siege * 0.45) / total;
  const infantryCoreShare = (inf + pike + skirm + commando) / total;

  const terrainArmorPenalty =
    terrain === 'DAGLIK' ? 0.55 : terrain === 'METROPOL' ? 0.68 : terrain === 'ORMAN' ? 0.78 : 1.0;

  const armorScore = Math.round(
    (armorShare * 115 + (lightCav / total) * 18) *
      tierScale *
      equipFactor *
      doctrine.armorMult *
      terrainArmorPenalty
  );

  const rawPiercingShare =
    (armor / total) * 0.92 +
    (airDrone / total) * 0.72 +
    (siege / total) * 0.88 +
    (commando / total) * 0.82 +
    (pike / total) * 0.68 +
    (airDef / total) * 0.48 +
    (inf / total) * 0.22;
  const piercingScore = Math.round(
    rawPiercingShare * 105 * tierScale * equipFactor * doctrine.piercingMult
  );

  const airPowerScore = Math.round(
    ((airDrone / total) * 125 + (siege / total) * 58) *
      tierScale *
      equipFactor *
      doctrine.airArtilleryMult
  );

  const airDefenseScore = Math.round(
    ((airDef / total) * 155 +
      (airDrone / total) * 62 +
      (skirm / total) * 28 +
      (inf / total) * 12) *
      tierScale *
      equipFactor *
      doctrine.airDefenseMult
  );

  const hasFrontline = (inf + pike + skirm + commando) / total >= 0.12;
  const hasBreakthrough = (armor + heavyCav + lightCav) / total >= 0.08;
  const hasFireSupport = (airDrone + siege + airDef) / total >= 0.08;
  const combinedArmsBranches =
    (hasFrontline ? 1 : 0) + (hasBreakthrough ? 1 : 0) + (hasFireSupport ? 1 : 0);

  const safeWidth = Math.max(5000, combatWidth || 25000);
  const overstackRatio = Number((Math.max(0, troops) / safeWidth).toFixed(2));

  return {
    armorScore,
    piercingScore,
    airPowerScore,
    airDefenseScore,
    combinedArmsBranches,
    equipmentReadinessPct: equipRes.readinessPct,
    overstackRatio,
    doctrineId: doctrine.id,
    armorShare,
    airShare,
    infantryCoreShare,
    doctrine,
  };
}

/**
 * Pure tactical matchup evaluator.
 * Translates equipment readiness, doctrine specialization, armor-vs-piercing,
 * air-vs-air-defense, combined-arms synergy, and combat-width overstacking into
 * deterministic multipliers and player-visible battle factors.
 */
export function evaluateTacticalBattleMatchup(
  input: EvaluateTacticalMatchupInput
): TacticalBattleMatchupResult {
  const terrain = input.territory?.terrain || 'OVA';
  const width = Math.max(5000, input.combatWidth || 25000);

  const att = computeSideRatings({
    nation: input.attackerNation,
    units: input.attackerUnits,
    troops: input.attackerTroops,
    terrain,
    combatWidth: width,
    isRebel: false,
  });
  const def = computeSideRatings({
    nation: input.defenderNation,
    units: input.defenderUnits,
    troops: input.defenderTroops,
    terrain,
    combatWidth: width,
    isRebel: Boolean(input.isRebelBattle),
  });

  let attMult = 1.0;
  let defMult = 1.0;
  let attDmgTaken = 1.0;
  let defDmgTaken = 1.0;
  let extraDefMoraleShock = 0;
  let extraAttMoraleShock = 0;
  const factors: TacticalMatchupFactor[] = [];

  // 1. Infantry Firepower doctrine edge (especially strong in mountains / cities)
  const roughTerrainBoost = terrain === 'DAGLIK' || terrain === 'METROPOL' ? 1.1 : 1.0;
  if (att.doctrine.infantryFireMult !== 1.0) {
    attMult *= 1 + (att.doctrine.infantryFireMult - 1) * att.infantryCoreShare * roughTerrainBoost;
  }
  if (def.doctrine.infantryFireMult !== 1.0) {
    defMult *= 1 + (def.doctrine.infantryFireMult - 1) * def.infantryCoreShare * roughTerrainBoost;
  }

  // 2. Armor vs Anti-Armor Piercing Matchup
  const attArmorEdge =
    att.armorShare >= 0.08 && att.armorScore > def.piercingScore * 1.15
      ? Math.min(0.32, ((att.armorScore - def.piercingScore) / Math.max(25, def.piercingScore)) * 0.28)
      : 0;
  const defArmorEdge =
    def.armorShare >= 0.08 && def.armorScore > att.piercingScore * 1.15
      ? Math.min(0.32, ((def.armorScore - att.piercingScore) / Math.max(25, att.piercingScore)) * 0.28)
      : 0;

  if (attArmorEdge > defArmorEdge + 0.03) {
    const net = Number((attArmorEdge - defArmorEdge).toFixed(3));
    attMult *= 1 + net;
    attDmgTaken *= Math.max(0.7, 1 - net * 0.85);
    extraDefMoraleShock += Math.min(2.5, net * 7);
    factors.push({
      id: 'ARMOR_VS_PIERCING',
      label: 'Zırh Üstünlüğü',
      advantageSide: 'ATTACKER',
      impactPct: Math.round(net * 100),
      detail: `Saldıran zırhı (${att.armorScore}) savunanın delme gücünü (${def.piercingScore}) aşıyor.`,
    });
  } else if (defArmorEdge > attArmorEdge + 0.03) {
    const net = Number((defArmorEdge - attArmorEdge).toFixed(3));
    defMult *= 1 + net;
    defDmgTaken *= Math.max(0.7, 1 - net * 0.85);
    extraAttMoraleShock += Math.min(2.5, net * 7);
    factors.push({
      id: 'ARMOR_VS_PIERCING',
      label: 'Zırh Üstünlüğü',
      advantageSide: 'DEFENDER',
      impactPct: Math.round(net * 100),
      detail: `Savunan zırhı (${def.armorScore}) saldıranın delme gücünü (${att.piercingScore}) aşıyor.`,
    });
  } else if (
    (att.armorShare >= 0.08 && def.piercingScore >= att.armorScore * 1.25) ||
    (def.armorShare >= 0.08 && att.piercingScore >= def.armorScore * 1.25)
  ) {
    const defCounters = def.piercingScore >= att.armorScore * 1.25 && att.armorShare >= 0.08;
    if (defCounters) {
      defMult *= 1.12;
      factors.push({
        id: 'ARMOR_VS_PIERCING',
        label: 'Anti-Zırh Karşılaması',
        advantageSide: 'DEFENDER',
        impactPct: 12,
        detail: `Savunanın anti-zırh delme gücü (${def.piercingScore}) zırhlı hücumu kırıyor.`,
      });
    } else {
      attMult *= 1.12;
      factors.push({
        id: 'ARMOR_VS_PIERCING',
        label: 'Anti-Zırh Karşılaması',
        advantageSide: 'ATTACKER',
        impactPct: 12,
        detail: `Saldıranın anti-zırh delme gücü (${att.piercingScore}) savunma zırhını deliyor.`,
      });
    }
  } else {
    factors.push({
      id: 'ARMOR_VS_PIERCING',
      label: 'Zırh / Delme Dengesi',
      advantageSide: 'EVEN',
      impactPct: 0,
      detail: `Zırh ve delme gücü dengeli (${att.armorScore}/${def.piercingScore}).`,
    });
  }

  // 3. Air / Artillery Support vs Air Defense
  const attAirNet =
    att.airShare >= 0.06 && att.airPowerScore > def.airDefenseScore * 1.1
      ? Math.min(0.26, ((att.airPowerScore - def.airDefenseScore) / Math.max(25, def.airDefenseScore)) * 0.24)
      : 0;
  const defAirNet =
    def.airShare >= 0.06 && def.airPowerScore > att.airDefenseScore * 1.1
      ? Math.min(0.26, ((def.airPowerScore - att.airDefenseScore) / Math.max(25, att.airDefenseScore)) * 0.24)
      : 0;

  if (attAirNet > defAirNet + 0.03) {
    const net = Number((attAirNet - defAirNet).toFixed(3));
    attMult *= 1 + net;
    extraDefMoraleShock += Math.min(3.0, net * 10);
    factors.push({
      id: 'AIR_VS_AA',
      label: 'Hava & Ateş Desteği',
      advantageSide: 'ATTACKER',
      impactPct: Math.round(net * 100),
      detail: `Saldıran ateş/hava desteği (${att.airPowerScore}) savunma hava savunmasını (${def.airDefenseScore}) bastırıyor.`,
    });
  } else if (defAirNet > attAirNet + 0.03) {
    const net = Number((defAirNet - attAirNet).toFixed(3));
    defMult *= 1 + net;
    extraAttMoraleShock += Math.min(3.0, net * 10);
    factors.push({
      id: 'AIR_VS_AA',
      label: 'Hava & Ateş Desteği',
      advantageSide: 'DEFENDER',
      impactPct: Math.round(net * 100),
      detail: `Savunan ateş/hava desteği (${def.airPowerScore}) düşman hattını yıpratıyor.`,
    });
  } else if (att.airShare >= 0.08 && def.airDefenseScore >= att.airPowerScore * 1.25) {
    defMult *= 1.12;
    factors.push({
      id: 'AIR_VS_AA',
      label: 'Hava Savunma Kalkanı',
      advantageSide: 'DEFENDER',
      impactPct: 12,
      detail: `Savunan hava savunması (${def.airDefenseScore}) düşman hava/SİHA desteğini etkisizleştirdi.`,
    });
  } else if (def.airShare >= 0.08 && att.airDefenseScore >= def.airPowerScore * 1.25) {
    attMult *= 1.12;
    factors.push({
      id: 'AIR_VS_AA',
      label: 'Hava Savunma Kalkanı',
      advantageSide: 'ATTACKER',
      impactPct: 12,
      detail: `Saldıran hava savunması (${att.airDefenseScore}) savunma ateş desteğini bastırdı.`,
    });
  }

  // 4. Combined Arms Synergy vs Mono-Infantry Horde
  const computeCombinedBonus = (branches: number, oppBranches: number, docBonus: number) => {
    if (branches >= 3) return 0.16 + docBonus;
    if (branches === 2) return 0.08 + docBonus * 0.5;
    if (branches <= 1 && oppBranches >= 2) return -0.1;
    return 0;
  };
  const attComb = computeCombinedBonus(
    att.combinedArmsBranches,
    def.combinedArmsBranches,
    att.doctrine.combinedArmsBonus
  );
  const defComb = computeCombinedBonus(
    def.combinedArmsBranches,
    att.combinedArmsBranches,
    def.doctrine.combinedArmsBonus
  );
  attMult *= 1 + attComb;
  defMult *= 1 + defComb;

  const combDiff = Math.round((attComb - defComb) * 100);
  if (Math.abs(combDiff) >= 5) {
    factors.push({
      id: 'COMBINED_ARMS',
      label: 'Karma Ordu Sinerjisi',
      advantageSide: combDiff > 0 ? 'ATTACKER' : 'DEFENDER',
      impactPct: Math.abs(combDiff),
      detail:
        combDiff > 0
          ? `Saldıran ${att.combinedArmsBranches} sınıf uyumuyla tek tip orduya üstünlük kuruyor.`
          : `Savunan ${def.combinedArmsBranches} sınıf uyumuyla tek tip kalabalığı eritiyor.`,
    });
  }

  // 5. Combat Width Overstacking Penalty (prevents mindless doomstack wins in mountains/cities)
  const computeOverstackPenalty = (ratio: number) => {
    if (ratio <= 1.75) return 0;
    return Math.min(0.24, (ratio - 1.75) * 0.085);
  };
  const attStackPen = computeOverstackPenalty(att.overstackRatio);
  const defStackPen = computeOverstackPenalty(def.overstackRatio);
  if (attStackPen > 0) attMult *= 1 - attStackPen;
  if (defStackPen > 0) defMult *= 1 - defStackPen;

  if (attStackPen >= 0.05 || defStackPen >= 0.05) {
    const penSide: TacticalFactorAdvantage =
      attStackPen > defStackPen ? 'DEFENDER' : 'ATTACKER';
    const penPct = Math.round(Math.max(attStackPen, defStackPen) * 100);
    factors.push({
      id: 'COMBAT_WIDTH',
      label: 'Cephe Sıkışması',
      advantageSide: penSide,
      impactPct: penPct,
      detail:
        penSide === 'DEFENDER'
          ? `Saldıran dar cepheye (${Math.round(width / 1000)}B) yığıldı; koordinasyon -%${penPct}.`
          : `Savunan cephe genişliğini (${Math.round(width / 1000)}B) aştı; yığılma cezası -%${penPct}.`,
    });
  }

  // 6. Equipment Readiness Differential (informational + relative morale edge)
  const equipGap = att.equipmentReadinessPct - def.equipmentReadinessPct;
  if (Math.abs(equipGap) >= 15) {
    const gapSide: TacticalFactorAdvantage = equipGap > 0 ? 'ATTACKER' : 'DEFENDER';
    const gapImpact = Math.min(45, Math.round(Math.abs(equipGap) * 0.55));
    factors.unshift({
      id: 'EQUIPMENT_READINESS',
      label: 'Teçhizat Üstünlüğü',
      advantageSide: gapSide,
      impactPct: gapImpact,
      detail: `Teçhizat hazırlığı: Saldıran %${att.equipmentReadinessPct} · Savunan %${def.equipmentReadinessPct}.`,
    });
  } else {
    factors.unshift({
      id: 'EQUIPMENT_READINESS',
      label: 'Teçhizat Hazırlığı',
      advantageSide: 'EVEN',
      impactPct: 0,
      detail: `İki taraf da benzer teçhizat seviyesinde (%${att.equipmentReadinessPct} / %${def.equipmentReadinessPct}).`,
    });
  }

  return {
    attackerPowerMult: Number(Math.max(0.55, Math.min(1.85, attMult)).toFixed(3)),
    defenderPowerMult: Number(Math.max(0.55, Math.min(1.85, defMult)).toFixed(3)),
    attackerDamageTakenMult: Number(Math.max(0.62, Math.min(1.25, attDmgTaken)).toFixed(3)),
    defenderDamageTakenMult: Number(Math.max(0.62, Math.min(1.25, defDmgTaken)).toFixed(3)),
    extraDefenderMoraleShock: Number(extraDefMoraleShock.toFixed(2)),
    extraAttackerMoraleShock: Number(extraAttMoraleShock.toFixed(2)),
    attackerRatings: {
      armorScore: att.armorScore,
      piercingScore: att.piercingScore,
      airPowerScore: att.airPowerScore,
      airDefenseScore: att.airDefenseScore,
      combinedArmsBranches: att.combinedArmsBranches,
      equipmentReadinessPct: att.equipmentReadinessPct,
      overstackRatio: att.overstackRatio,
      doctrineId: att.doctrineId,
    },
    defenderRatings: {
      armorScore: def.armorScore,
      piercingScore: def.piercingScore,
      airPowerScore: def.airPowerScore,
      airDefenseScore: def.airDefenseScore,
      combinedArmsBranches: def.combinedArmsBranches,
      equipmentReadinessPct: def.equipmentReadinessPct,
      overstackRatio: def.overstackRatio,
      doctrineId: def.doctrineId,
    },
    factors,
  };
}
