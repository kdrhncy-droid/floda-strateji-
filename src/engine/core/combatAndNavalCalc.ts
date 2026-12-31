import {
  COMMANDERS,
  IDEOLOGIES,
  getArmyGenerationInfo,
  getNationModernizedTier,
} from "../../data/world2026Data";
import { getScenarioStartYear } from "../../data/scenarioRegistry";
import {
  ActiveWar,
  GameModeId,
  Nation,
  SeaArmy,
  Territory,
  UnitComposition,
} from "../../types/game";
import { isTerritoryCoastal } from "../worldBuilder";
import { TERRAIN_INFO } from "./terrainAndRulerHelpers";
import { getProvinceWeather } from "../seasonalWeatherEngine";
import { getRulerModifiers } from "../dynastyAndSuccessionEngine";
import { computeTechAdvantageModifiers } from "../researchAndAdvantagesEngine";
import { computeCivilizationLegacyModifiers } from "../civilizationLegacyEngine";
import { isAtWar } from "./diplomacyHelpers";
import { computeCompletedRiseEraBonuses } from "./riseAndAssimilationHelpers";
import { getUnitCompositionTotal } from "./unitHelpers";
import { computeWeightedProvinceTechMultiplier } from "./separateArmiesHelpers";
import { computeAdvancedBuildingsCombatDelta } from "./techBuildingsCalc";
import { computeExtendedLegacyBonuses } from "../civilizationLegacyExtended";
import { computeCapitalDefenseBonuses } from "../capitalRelocationEngine";
import { UNIT_EQUIPMENT_MODULE_BY_ID } from "../../data/unitEquipmentCatalog";

export function resolveSeaRegionName(coords: [number, number]): string {
  const [lon, lat] = coords;
  if (lon >= 27 && lon <= 42 && lat >= 40.5 && lat <= 47.5) return 'Karadeniz Filosu';
  if (lon >= 23 && lon <= 28.5 && lat >= 35.5 && lat <= 41) return 'Ege Filosu';
  if (lon >= -6 && lon <= 36.5 && lat >= 30 && lat <= 46) return 'Akdeniz Donanması';
  if (lon >= 32 && lon <= 44 && lat >= 12 && lat <= 30) return 'Kızıldeniz Filosu';
  if (lon >= 47 && lon <= 57 && lat >= 23 && lat <= 30.5) return 'Basra Körfezi Filosu';
  if (lon >= 9 && lon <= 31 && lat >= 53.5 && lat <= 66) return 'Baltık Donanması';
  if (lon >= -5 && lon <= 10 && lat >= 50 && lat <= 62) return 'Kuzey Denizi Filosu';
  if (lon >= -80 && lon <= 15 && lat >= -55 && lat <= 68) return 'Atlas Okyanusu Filosu';
  if (lon >= 35 && lon <= 118 && lat >= -45 && lat <= 26) return 'Hint Okyanusu Filosu';
  if (lon >= 118 || lon <= -80) return 'Pasifik Donanması';
  return 'Açık Deniz Filosu';
}

/**
 * Returns the set of coastal territory IDs currently under hostile naval blockade
 * by an enemy SeaArmy (>= 2,000 troops) anchored within 4.5 degrees of the port.
 */
export function computeNavalBlockadedTerritoryIds(
  territories: Record<string, Territory>,
  wars: ActiveWar[],
  seaArmies: SeaArmy[] = []
): Set<string> {
  const blockaded = new Set<string>();
  if (!seaArmies || seaArmies.length === 0 || !wars || wars.length === 0) {
    return blockaded;
  }

  for (const fleet of seaArmies) {
    if (!fleet || fleet.troops < 2000 || !fleet.coords) continue;
    for (const terr of Object.values(territories)) {
      if (!terr || terr.ownerId === fleet.ownerId) continue;
      if (!isTerritoryCoastal(terr) || !terr.centroid) continue;
      if (!isAtWar(wars, fleet.ownerId, terr.ownerId)) continue;
      const dist = Math.hypot(
        fleet.coords[0] - terr.centroid[0],
        fleet.coords[1] - terr.centroid[1]
      );
      if (dist <= 4.5) {
        blockaded.add(terr.id);
      }
    }
  }
  return blockaded;
}

/**
 * Shipyard & naval-tech driven naval combat multiplier (+8% per coastal shipyard level capped at +40%,
 * plus mil_1b +15%, mil_3b +20%, sci_3b +15%).
 */
export function computeNationNavalBonus(
  nationId: string,
  territories: Record<string, Territory>,
  nation?: Pick<Nation, 'unlockedTechs'> | null
): number {
  let totalShipyards = 0;
  for (const t of Object.values(territories)) {
    if (t && t.ownerId === nationId && isTerritoryCoastal(t)) {
      totalShipyards += t.buildings?.shipyard || 0;
    }
  }
  let bonus = 1 + Math.min(0.4, totalShipyards * 0.08);
  const unlocked = nation?.unlockedTechs || [];
  if (unlocked.includes('mil_1b')) bonus += 0.15;
  if (unlocked.includes('mil_3b')) bonus += 0.2;
  if (unlocked.includes('mil_6b')) bonus += 0.25;
  if (unlocked.includes('mil_7b')) bonus += 0.25;
  if (unlocked.includes('mil_8b')) bonus += 0.25;
  if (unlocked.includes('sci_3b')) bonus += 0.15;
  return Number(bonus.toFixed(2));
}

export function computeCombatStrength(
  nation: Nation,
  territory: Territory,
  isDefender: boolean,
  unitComp?: UnitComposition,
  tick?: number,
  gameMode?: GameModeId,
  techMultiplierOverride?: number
): number {
  const ideology = IDEOLOGIES[nation?.ideology] || IDEOLOGIES.MONARCHY;
  const rulerMods = getRulerModifiers(nation);
  const riseBonuses = computeCompletedRiseEraBonuses(nation);
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const siegeLegacyBonus =
    !isDefender && (territory?.buildings?.fortress || 0) > 0
      ? (legMods.siegeSpeedMult - 1) * 0.5
      : 0;
  let mult =
    1 +
    ideology.militaryAttackBonus / 100 +
    riseBonuses.militaryPct / 100 +
    advMods.combatDisciplineDelta +
    legMods.disciplineDelta +
    (isDefender ? legMods.combatDefenseDelta : legMods.combatAttackDelta) +
    siegeLegacyBonus +
    (isDefender ? rulerMods.combatDefenseDelta : rulerMods.combatAttackDelta);

  // Budget effect
  mult += ((nation?.budget?.military ?? 25) - 25) * 0.006;

  // Tech bonuses
  const unlockedTechs = nation?.unlockedTechs || [];
  const enactedReforms = nation?.enactedReforms || [];
  let ownTechDelta = 0;
  if (unlockedTechs.includes('mil_1')) ownTechDelta += 0.12;
  if (unlockedTechs.includes('mil_2')) ownTechDelta += 0.18;
  if (unlockedTechs.includes('mil_3')) ownTechDelta += 0.25;
  if (unlockedTechs.includes('mil_5')) ownTechDelta += 0.2;
  if (unlockedTechs.includes('mil_6')) ownTechDelta += 0.25;
  if (unlockedTechs.includes('mil_7')) ownTechDelta += 0.25;
  if (unlockedTechs.includes('mil_8')) ownTechDelta += 0.3;
  if (unlockedTechs.includes('mil_9')) ownTechDelta += 0.3;
  if (unlockedTechs.includes('mil_10')) ownTechDelta += 0.4;
  if (unlockedTechs.includes('mil_11')) ownTechDelta += 0.22;
  if (unlockedTechs.includes('mil_12')) ownTechDelta += 0.28;
  if (unlockedTechs.includes('sci_5b')) ownTechDelta += 0.15;
  if (!isDefender && unlockedTechs.includes('mil_5b')) ownTechDelta += 0.2;
  if (isDefender && unlockedTechs.includes('mil_10b')) ownTechDelta += 0.3;
  if (isDefender && unlockedTechs.includes('sci_11b')) ownTechDelta += 0.15;
  if (isDefender && unlockedTechs.includes('mil_12b')) ownTechDelta += 0.25;

  // National Army Modernization Generation Bonus (applied once standing armies are modernized to unlocked tech!)
  const modernizedTier = getNationModernizedTier(nation);
  if (modernizedTier > 0) {
    ownTechDelta += getArmyGenerationInfo(undefined, modernizedTier).combatBonusPct / 100;
  }

  const baseTechMult = 1 + ownTechDelta;
  let effectiveTechMult = baseTechMult;
  if (typeof techMultiplierOverride === 'number' && techMultiplierOverride > effectiveTechMult) {
    effectiveTechMult = techMultiplierOverride;
  } else if (isDefender && territory?.ownArmies && territory.ownArmies.length > 0) {
    effectiveTechMult = computeWeightedProvinceTechMultiplier(territory, baseTechMult);
  }
  mult += Math.max(ownTechDelta, effectiveTechMult - 1);

  if (enactedReforms.includes('ref_professional_army')) mult += 0.15;
  if (territory?.buildings?.artilleryFoundry) {
    mult += Math.min(0.35, (territory.buildings.artilleryFoundry || 0) * 0.07);
  }
  mult += computeAdvancedBuildingsCombatDelta(territory, isDefender).combatDelta;

  // Active Commander (General) bonus
  if (nation?.activeGeneralId) {
    const cmd = COMMANDERS.find((c) => c.id === nation.activeGeneralId);
    if (cmd) {
      mult += (isDefender ? cmd.defenseBonus : cmd.attackBonus) / 100;
    }
  }

  // Bannerlord Summoned Lords (Sancak Ordusu) Attack Bonus
  if (!isDefender && nation?.bannerCalledLordIds?.length) {
    mult += nation.bannerCalledLordIds.length * 0.12;
  }

  const terrainMeta =
    TERRAIN_INFO[territory?.terrain || 'OVA'] || TERRAIN_INFO.OVA;

  // Unit composition bonuses across all 9 land unit classes
  const comp = unitComp || territory?.units;
  if (comp) {
    const total = Math.max(1, getUnitCompositionTotal(comp));
    const armorShare = (comp.armor || 0) / total;
    const airShare = (comp.airDrone || 0) / total;
    const pikeShare = (comp.pikeGuard || 0) / total;
    const skirmShare = (comp.skirmisher || 0) / total;
    const lightCavShare = (comp.lightCavalry || 0) / total;
    const heavyCavShare = (comp.heavyCavalry || 0) / total;
    const siegeShare = (comp.siegeEngine || 0) / total;
    const medicShare = (comp.fieldMedic || 0) / total;
    const commandoShare = (comp.commando || 0) / total;
    const airDefShare = (comp.airDefenseUnit || 0) / total;

    const terrainKey = territory?.terrain || 'OVA';
    const isRoughTerrain =
      terrainKey === 'DAGLIK' || terrainKey === 'ORMAN';
    const isCommandoTerrain = isRoughTerrain || terrainKey === 'METROPOL';
    const hasFortress = (territory?.buildings?.fortress || 0) > 0;
    const terrainArmorMod = !isDefender
      ? terrainMeta.armorAttackBonusPct / 100
      : 0;

    mult +=
      armorShare * (0.4 + terrainArmorMod) +
      airShare * 0.35 +
      pikeShare * (isDefender ? 0.34 : 0.14) +
      skirmShare * (isRoughTerrain ? 0.35 : 0.16) +
      lightCavShare * (!isDefender ? 0.32 : 0.14) +
      heavyCavShare * (0.58 + terrainArmorMod) +
      siegeShare * (!isDefender && hasFortress ? 0.82 : 0.45) +
      medicShare * (isDefender ? 0.2 : 0.12) +
      commandoShare * (isCommandoTerrain ? 0.48 : !isDefender ? 0.36 : 0.24) +
      airDefShare * (isDefender ? 0.54 : 0.26);

    // Custom Unit Designer equipment quality modifier (+0%..+32%) weighted by Infantry vs Tank/Armor share
    const templates = nation?.unitTemplates;
    if (Array.isArray(templates) && templates.length > 0) {
      const pickTemplateScore = (cat: 'infantry' | 'tank'): number => {
        const tpl =
          templates.find((t) => t.category === cat && t.isDefault) ||
          templates.find((t) => t.category === cat);
        if (!tpl) return 0;
        let statDelta = 0;
        for (const modId of Object.values(tpl.slots || {})) {
          const mod = UNIT_EQUIPMENT_MODULE_BY_ID[modId];
          if (!mod) continue;
          statDelta += isDefender
            ? (mod.statMods.defense || 0) + (mod.statMods.armor || 0) * 0.4
            : (mod.statMods.attack || 0) + (mod.statMods.armor || 0) * 0.25;
        }
        const denom = cat === 'tank' ? 32 : 16;
        return Math.max(0, Math.min(0.32, (statDelta / denom) * 0.16));
      };
      const infScore = pickTemplateScore('infantry');
      const tankScore = pickTemplateScore('tank');
      const tankWeight = Math.min(1, armorShare + heavyCavShare * 0.5);
      mult += infScore * (1 - tankWeight) + tankScore * tankWeight;
    }
  }

  if (isDefender) {
    // Terrain defense bonus (e.g. Dağlık +30%, Metropol +22%, Orman +16%)
    mult += terrainMeta.defenseBonusPct / 100;

    // Castle Wall HP scales fortress effectiveness during sieges
    const wallIntegrity = (territory?.castleWallHp ?? 100) / 100;
    mult += (territory?.buildings?.fortress || 0) * 0.24 * wallIntegrity;

    if (unlockedTechs.includes('mil_2b')) mult += 0.15;
    if (unlockedTechs.includes('mil_4')) mult += 0.3;
    if (unlockedTechs.includes('mil_6')) mult += 0.15;
    if (isTerritoryCoastal(territory)) {
      mult += (territory?.buildings?.shipyard || 0) * 0.08;
    }
    const capDefense = computeCapitalDefenseBonuses(nation, territory, tick ?? 0);
    if (capDefense.isActiveCapital) {
      mult += capDefense.defenseBonusDelta;
    }
  }

  // War Exhaustion combat morale penalty (up to -42% at 100% exhaustion)
  const warEx = Math.max(0, Math.min(100, nation?.warExhaustion || 0));
  if (warEx > 0) {
    mult *= Math.max(0.58, 1 - (warEx / 100) * 0.42);
  }

  // Seasonal weather troop efficiency (winter blizzards, monsoon rains, heatwaves)
  if (typeof tick === 'number' && territory) {
    const weather = getProvinceWeather(territory, tick, gameMode);
    mult *= isDefender
      ? weather.defenderEfficiencyMultiplier
      : weather.attackerEfficiencyMultiplier;
  }

  return Math.max(0.4, mult);
}

export interface ArmyCombatQualityProfile {
  /** Combined military technology & army modernization multiplier (1.0 base, up to ~3.5x) */
  techMultiplier: number;
  /** Army modernization tier (0..4) */
  modernizedTier: number;
  /** Number of unlocked military/combat technologies */
  militaryTechCount: number;
  /** Combined discipline multiplier (1.0 = 100% base, up to ~2.1x) */
  disciplineMultiplier: number;
  /** Display discipline percentage (e.g. 100, 125, 148) */
  disciplinePct: number;
  /** Tactical combat power multiplier (commanders, ruler, legacies, academy, ideology, unit composition, war exhaustion) */
  combatPowerMultiplier: number;
  /** Effective morale multiplier (0.35 at 0 morale -> 1.0 at 100 morale, up to 1.15 with high stability/discipline) */
  moraleMultiplier: number;
  /** Commander casualty reduction fraction (0..0.35) */
  casualtyReduction: number;
  /** Total per-soldier combat quality multiplier (tech * discipline * combatPower * morale) */
  totalQualityMultiplier: number;
}

const MILITARY_TECH_BONUSES: Record<string, number> = {
  mil_1: 0.12,
  mil_2: 0.18,
  mil_3: 0.25,
  mil_5: 0.2,
  mil_6: 0.25,
  mil_7: 0.25,
  mil_8: 0.3,
  mil_9: 0.3,
  mil_10: 0.4,
  mil_11: 0.22,
  mil_12: 0.28,
  sci_5b: 0.15,
};

/**
 * Computes a comprehensive breakdown of an army's quality:
 * - Technology (`techMultiplier`: unlocked military techs + modernized army generation)
 * - Discipline (`disciplineMultiplier`: tech advantages, imperial doctrine legacy, professional army reform, military academy, budget)
 * - Combat Power (`combatPowerMultiplier`: general, ruler, ideology, unit composition, court advisors, war exhaustion)
 * - Morale (`moraleMultiplier`: current battle morale & national stability)
 */
export function computeArmyCombatQualityProfile(params: {
  nation: Nation | undefined;
  units?: UnitComposition;
  territory?: Territory;
  isDefender?: boolean;
  morale?: number;
  techMultiplierOverride?: number;
  tick?: number;
}): ArmyCombatQualityProfile {
  const {
    nation,
    units,
    territory,
    isDefender = false,
    morale = 100,
    techMultiplierOverride,
    tick = 0,
  } = params;

  if (!nation) {
    const clampedM = Math.max(0, Math.min(100, morale));
    const moraleMult = 0.38 + 0.62 * (clampedM / 100);
    return {
      techMultiplier: 1,
      modernizedTier: 0,
      militaryTechCount: 0,
      disciplineMultiplier: 1,
      disciplinePct: 100,
      combatPowerMultiplier: 1,
      moraleMultiplier: Number(moraleMult.toFixed(3)),
      casualtyReduction: 0,
      totalQualityMultiplier: Number(moraleMult.toFixed(3)),
    };
  }

  // 1. Technology & Modernization
  const unlockedTechs = nation.unlockedTechs || [];
  let techBonus = 0;
  let militaryTechCount = 0;
  for (const tId of unlockedTechs) {
    if (MILITARY_TECH_BONUSES[tId]) {
      techBonus += MILITARY_TECH_BONUSES[tId];
      militaryTechCount += 1;
    } else if (tId.startsWith('mil_')) {
      militaryTechCount += 1;
    }
  }
  if (!isDefender && unlockedTechs.includes('mil_5b')) techBonus += 0.2;
  if (isDefender) {
    if (unlockedTechs.includes('mil_2b')) techBonus += 0.15;
    if (unlockedTechs.includes('mil_4')) techBonus += 0.28;
    if (unlockedTechs.includes('mil_10b')) techBonus += 0.28;
    if (unlockedTechs.includes('sci_11b')) techBonus += 0.15;
    if (unlockedTechs.includes('mil_12b')) techBonus += 0.25;
  }

  const modernizedTier = getNationModernizedTier(nation);
  if (modernizedTier > 0) {
    const genInfo = getArmyGenerationInfo(undefined, modernizedTier);
    techBonus += genInfo.combatBonusPct / 100 + modernizedTier * 0.12;
  }
  const rawTechMultiplier = Math.max(0.85, 1 + techBonus);
  let effectiveTechMultiplier = rawTechMultiplier;
  if (
    typeof techMultiplierOverride === 'number' &&
    techMultiplierOverride > effectiveTechMultiplier
  ) {
    effectiveTechMultiplier = techMultiplierOverride;
  } else if (
    isDefender &&
    territory?.ownArmies &&
    territory.ownArmies.length > 0 &&
    territory.ownerId === nation.id
  ) {
    effectiveTechMultiplier = computeWeightedProvinceTechMultiplier(
      territory,
      rawTechMultiplier
    );
  }
  const techMultiplier = Number(effectiveTechMultiplier.toFixed(3));

  // 2. Discipline
  const advMods = computeTechAdvantageModifiers(nation);
  const legMods = computeCivilizationLegacyModifiers(nation);
  const enactedReforms = nation.enactedReforms || [];
  const milBudgetDelta = ((nation.budget?.military ?? 25) - 25) * 0.004;
  const milAcademyDisc = Math.min(0.25, (nation.militaryAcademyTier || 0) * 0.015);
  const reformDisc = enactedReforms.includes('ref_professional_army') ? 0.15 : 0;
  const tacticDisc =
    nation.battleTacticId === 'IRON_DEFENSE' && isDefender
      ? 0.08
      : nation.battleTacticId === 'SHOCK_ASSAULT' && !isDefender
      ? 0.08
      : nation.battleTacticId === 'CAREFUL_ADVANCE'
      ? 0.06
      : 0;

  const disciplineMultiplier = Number(
    Math.max(
      0.8,
      Math.min(
        2.35,
        1 +
          advMods.combatDisciplineDelta +
          legMods.disciplineDelta +
          reformDisc +
          milAcademyDisc +
          tacticDisc +
          milBudgetDelta
      )
    ).toFixed(3)
  );
  const disciplinePct = Math.round(disciplineMultiplier * 100);

  // 3. Tactical Combat Power (Commanders, Ruler, Ideology, Legacies, Unit Composition, Exhaustion)
  const ideology = IDEOLOGIES[nation.ideology] || IDEOLOGIES.MONARCHY;
  const rulerMods = getRulerModifiers(nation);
  const riseBonuses = computeCompletedRiseEraBonuses(nation);

  let powerBonus =
    ideology.militaryAttackBonus / 100 +
    riseBonuses.militaryPct / 100 +
    (isDefender ? legMods.combatDefenseDelta : legMods.combatAttackDelta) +
    (isDefender ? rulerMods.combatDefenseDelta : rulerMods.combatAttackDelta);

  if (territory?.buildings?.artilleryFoundry) {
    powerBonus += Math.min(0.35, (territory.buildings.artilleryFoundry || 0) * 0.07);
  }

  let casualtyReduction = 0;
  if (nation.activeGeneralId) {
    const cmd = COMMANDERS.find((c) => c.id === nation.activeGeneralId);
    if (cmd) {
      powerBonus += (isDefender ? cmd.defenseBonus : cmd.attackBonus) / 100;
      casualtyReduction = Math.min(0.35, Math.max(0, (cmd.casualtyReduction || 0) / 100));
    }
  }

  if (!isDefender && nation.bannerCalledLordIds?.length) {
    powerBonus += nation.bannerCalledLordIds.length * 0.12;
  }

  const terrainMeta =
    TERRAIN_INFO[territory?.terrain || 'OVA'] || TERRAIN_INFO.OVA;
  const comp = units || territory?.units;
  if (comp) {
    const total = Math.max(1, getUnitCompositionTotal(comp));
    const armorShare = (comp.armor || 0) / total;
    const airShare = (comp.airDrone || 0) / total;
    const pikeShare = (comp.pikeGuard || 0) / total;
    const skirmShare = (comp.skirmisher || 0) / total;
    const lightCavShare = (comp.lightCavalry || 0) / total;
    const heavyCavShare = (comp.heavyCavalry || 0) / total;
    const siegeShare = (comp.siegeEngine || 0) / total;
    const medicShare = (comp.fieldMedic || 0) / total;
    const commandoShare = (comp.commando || 0) / total;
    const airDefShare = (comp.airDefenseUnit || 0) / total;

    const terrainKey = territory?.terrain || 'OVA';
    const isRoughTerrain =
      terrainKey === 'DAGLIK' || terrainKey === 'ORMAN';
    const isCommandoTerrain = isRoughTerrain || terrainKey === 'METROPOL';
    const hasFortress = (territory?.buildings?.fortress || 0) > 0;
    const terrainArmorMod = !isDefender
      ? terrainMeta.armorAttackBonusPct / 100
      : 0;
    powerBonus +=
      armorShare * (0.45 + terrainArmorMod) +
      airShare * 0.55 +
      pikeShare * (isDefender ? 0.36 : 0.15) +
      skirmShare * (isRoughTerrain ? 0.36 : 0.18) +
      lightCavShare * (!isDefender ? 0.34 : 0.15) +
      heavyCavShare * (0.62 + terrainArmorMod) +
      siegeShare * (!isDefender && hasFortress ? 0.85 : 0.48) +
      medicShare * 0.16 +
      commandoShare * (isCommandoTerrain ? 0.48 : !isDefender ? 0.36 : 0.24) +
      airDefShare * (isDefender ? 0.54 : 0.28);

    // Field Medics, Air Defense Units, Air Defense Complex, and Elite Corps Legacy reduce casualties (capped at 50%)
    if (medicShare > 0) {
      casualtyReduction = Math.min(0.45, casualtyReduction + Math.min(0.18, medicShare * 0.6));
    }
    if (airDefShare > 0) {
      casualtyReduction = Math.min(0.48, casualtyReduction + Math.min(0.22, airDefShare * 0.65));
    }
  }
  const advBldCombat = computeAdvancedBuildingsCombatDelta(territory, isDefender);
  const capDefense = isDefender
    ? computeCapitalDefenseBonuses(nation, territory, tick)
    : null;
  powerBonus += advBldCombat.combatDelta + (capDefense?.defenseBonusDelta || 0);
  casualtyReduction = Math.min(
    0.5,
    casualtyReduction +
      advBldCombat.defenderCasualtyReduction +
      (capDefense?.defenderCasualtyReduction || 0) +
      computeExtendedLegacyBonuses(nation).casualtyReduction
  );

  let combatPowerMultiplier = Math.max(0.55, 1 + powerBonus);
  const warEx = Math.max(0, Math.min(100, nation.warExhaustion || 0));
  if (warEx > 0) {
    combatPowerMultiplier *= Math.max(0.58, 1 - (warEx / 100) * 0.42);
  }
  combatPowerMultiplier = Number(combatPowerMultiplier.toFixed(3));

  // 4. Battle Morale & Stability Cohesion
  const clampedMorale = Math.max(0, Math.min(100, morale));
  const stabilityDelta = ((nation.stability ?? 70) - 70) * 0.002;
  const moraleMultiplier = Number(
    Math.max(
      0.32,
      Math.min(1.2, 0.35 + 0.65 * (clampedMorale / 100) + stabilityDelta)
    ).toFixed(3)
  );

  const totalQualityMultiplier = Number(
    Math.max(
      0.35,
      techMultiplier *
        disciplineMultiplier *
        combatPowerMultiplier *
        moraleMultiplier
    ).toFixed(3)
  );

  return {
    techMultiplier,
    modernizedTier,
    militaryTechCount,
    disciplineMultiplier,
    disciplinePct,
    combatPowerMultiplier,
    moraleMultiplier,
    casualtyReduction,
    totalQualityMultiplier,
  };
}

export function formatGameDate(
  tick: number,
  modeId?: string,
  hour?: number
): string {
  const startYear = modeId ? getScenarioStartYear(modeId) : 2026;
  const safeTick = Number.isFinite(tick) ? Math.max(0, Math.floor(tick)) : 0;
  const start = new Date(Date.UTC(startYear, 0, 1));
  start.setUTCDate(start.getUTCDate() + safeTick);
  const months = [
    'Oca',
    'Şub',
    'Mar',
    'Nis',
    'May',
    'Haz',
    'Tem',
    'Ağu',
    'Eyl',
    'Eki',
    'Kas',
    'Ara',
  ];
  const baseDate = `${start.getUTCDate()} ${months[start.getUTCMonth()]} ${start.getUTCFullYear()}`;
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    const clampedHour = ((Math.floor(hour) % 24) + 24) % 24;
    const hh = String(clampedHour).padStart(2, '0');
    return `${baseDate} · ${hh}:00`;
  }
  return baseDate;
}

