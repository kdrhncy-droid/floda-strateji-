import {
  COMMANDERS,
  IDEOLOGIES,
  getArmyGenerationInfo,
  getNationModernizedTier,
} from "../../data/world2026Data";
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
  gameMode?: GameModeId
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
  if (unlockedTechs.includes('mil_1')) mult += 0.12;
  if (unlockedTechs.includes('mil_2')) mult += 0.18;
  if (unlockedTechs.includes('mil_3')) mult += 0.25;
  if (unlockedTechs.includes('mil_5')) mult += 0.2;
  if (unlockedTechs.includes('mil_6')) mult += 0.25;
  if (unlockedTechs.includes('mil_7')) mult += 0.25;
  if (unlockedTechs.includes('mil_8')) mult += 0.3;
  if (unlockedTechs.includes('mil_9')) mult += 0.3;
  if (unlockedTechs.includes('mil_10')) mult += 0.4;
  if (unlockedTechs.includes('mil_11')) mult += 0.22;
  if (unlockedTechs.includes('mil_12')) mult += 0.28;
  if (unlockedTechs.includes('sci_5b')) mult += 0.15;
  if (!isDefender && unlockedTechs.includes('mil_5b')) mult += 0.2;
  if (isDefender && unlockedTechs.includes('mil_10b')) mult += 0.3;
  if (isDefender && unlockedTechs.includes('sci_11b')) mult += 0.15;
  if (isDefender && unlockedTechs.includes('mil_12b')) mult += 0.25;
  if (enactedReforms.includes('ref_professional_army')) mult += 0.15;
  if (territory?.buildings?.artilleryFoundry) {
    mult += Math.min(0.35, (territory.buildings.artilleryFoundry || 0) * 0.07);
  }

  // National Army Modernization Generation Bonus (applied once standing armies are modernized to unlocked tech!)
  const modernizedTier = getNationModernizedTier(nation);
  if (modernizedTier > 0) {
    mult += getArmyGenerationInfo(undefined, modernizedTier).combatBonusPct / 100;
  }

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

  // Unit composition bonuses (Armor & Air/Drone + Terrain Armor synergy)
  const comp = unitComp || territory?.units;
  if (comp) {
    const total = Math.max(
      1,
      (comp.infantry || 0) + (comp.armor || 0) + (comp.airDrone || 0)
    );
    const armorShare = (comp.armor || 0) / total;
    const airShare = (comp.airDrone || 0) / total;
    const terrainArmorMod = !isDefender
      ? terrainMeta.armorAttackBonusPct / 100
      : 0;
    mult +=
      armorShare * (0.4 + terrainArmorMod) + airShare * 0.35;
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

export function formatGameDate(
  tick: number,
  modeId?: string,
  hour?: number
): string {
  const startYear =
    modeId === 'EMPIRES_1440' ? 1440 : modeId === 'WW2_1934' ? 1934 : 2026;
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

