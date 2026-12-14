import crypto from 'node:crypto';
import {
  ActiveBattle,
  ActiveNavalBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticEnvoy,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../../types/game';
import { isValidGameMode } from '../../multiplayer/protocol';
import { initializeWorld2026 } from '../../engine/worldBuilder';
import { generateStartingNavalFleets } from '../../engine/navalFleetEngine';
import { ensureAllNationsHaveRulers } from '../../engine/dynastyAndSuccessionEngine';
import { formatGameDate } from '../../engine/simulationEngine';
import { PreparedSaveSummary, PreparedSaveWorld } from './roomTypes';

export type PreparedSaveValidationResult =
  | {
      ok: true;
      saveId: string;
      data: PreparedSaveWorld;
      summary: PreparedSaveSummary;
    }
  | { ok: false; error: string };

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(min, Math.min(max, val))
    : fallback;
}

function safeObjectArray<T>(val: unknown, maxLen: number): T[] {
  return Array.isArray(val)
    ? val
        .filter((x): x is T => Boolean(x && typeof x === 'object'))
        .slice(0, maxLen)
    : [];
}

/**
 * Validates, clamps, and hydrates an uploaded online campaign save payload against
 * the authoritative scenario baseline so corrupted or tampered saves cannot enter a room.
 */
export function validateAndPrepareOnlineSave(
  rawBody: unknown
): PreparedSaveValidationResult {
  if (!rawBody || typeof rawBody !== 'object') {
    return { ok: false, error: 'Geçersiz kayıt verisi gönderildi.' };
  }
  const obj = rawBody as Record<string, unknown>;
  if (obj.version !== 1) {
    return { ok: false, error: 'Desteklenmeyen kayıt dosyası sürümü.' };
  }
  if (!isValidGameMode(obj.gameMode)) {
    return { ok: false, error: 'Kayıtta geçersiz senaryo modu belirtilmiş.' };
  }
  const gameMode = obj.gameMode;
  const tick =
    typeof obj.tick === 'number' && Number.isFinite(obj.tick)
      ? Math.max(0, Math.min(2_000_000, Math.floor(obj.tick)))
      : -1;
  const hour =
    typeof obj.hour === 'number' && Number.isFinite(obj.hour)
      ? Math.max(0, Math.min(23, Math.floor(obj.hour)))
      : -1;
  const worldSeed =
    typeof obj.worldSeed === 'number' && Number.isFinite(obj.worldSeed)
      ? Math.max(1, Math.floor(obj.worldSeed))
      : 0;
  if (tick < 0 || hour < 0 || worldSeed <= 0) {
    return { ok: false, error: 'Kayıt tarih veya tohum bilgileri geçersiz.' };
  }

  const hostNationId =
    typeof obj.hostNationId === 'string' ? obj.hostNationId : '';
  const guestNationId =
    typeof obj.guestNationId === 'string' ? obj.guestNationId : '';
  if (!hostNationId || !guestNationId || hostNationId === guestNationId) {
    return {
      ok: false,
      error: 'Kayıt dosyasında iki farklı oyuncu ülkesi bulunmalıdır.',
    };
  }

  const baseline = initializeWorld2026(gameMode);
  const baselineNations = ensureAllNationsHaveRulers(
    baseline.nations,
    gameMode,
    tick,
    worldSeed
  );
  if (!baselineNations[hostNationId] || !baselineNations[guestNationId]) {
    return {
      ok: false,
      error: 'Kayıtlı ülkeler seçilen senaryo haritasında bulunamadı.',
    };
  }

  const rawNations =
    obj.nations && typeof obj.nations === 'object'
      ? (obj.nations as Record<string, unknown>)
      : null;
  const rawTerritories =
    obj.territories && typeof obj.territories === 'object'
      ? (obj.territories as Record<string, unknown>)
      : null;
  const rawRelations =
    obj.relations && typeof obj.relations === 'object'
      ? (obj.relations as Record<string, unknown>)
      : null;

  if (!rawNations || !rawTerritories || !rawRelations) {
    return { ok: false, error: 'Kayıt dosyasındaki dünya verileri eksik.' };
  }

  const territories: Record<string, Territory> = {};
  for (const [tid, baseTerr] of Object.entries(baseline.territories)) {
    const candidate = rawTerritories[tid];
    if (!candidate || typeof candidate !== 'object') {
      territories[tid] = baseTerr;
      continue;
    }
    const c = candidate as Record<string, unknown>;
    const ownerId =
      typeof c.ownerId === 'string' && baselineNations[c.ownerId]
        ? c.ownerId
        : baseTerr.ownerId;
    const garrison = Math.round(
      clampNum(c.garrison, baseTerr.garrison, 0, 50_000_000)
    );
    const rawUnits =
      c.units && typeof c.units === 'object'
        ? (c.units as Record<string, unknown>)
        : null;
    const units = rawUnits
      ? {
          infantry: Math.round(
            clampNum(rawUnits.infantry, garrison, 0, 50_000_000)
          ),
          armor: Math.round(clampNum(rawUnits.armor, 0, 0, 50_000_000)),
          airDrone: Math.round(clampNum(rawUnits.airDrone, 0, 0, 50_000_000)),
          ...(typeof rawUnits.pikeGuard === 'number' && rawUnits.pikeGuard > 0
            ? { pikeGuard: Math.round(clampNum(rawUnits.pikeGuard, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.skirmisher === 'number' && rawUnits.skirmisher > 0
            ? { skirmisher: Math.round(clampNum(rawUnits.skirmisher, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.lightCavalry === 'number' && rawUnits.lightCavalry > 0
            ? { lightCavalry: Math.round(clampNum(rawUnits.lightCavalry, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.heavyCavalry === 'number' && rawUnits.heavyCavalry > 0
            ? { heavyCavalry: Math.round(clampNum(rawUnits.heavyCavalry, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.siegeEngine === 'number' && rawUnits.siegeEngine > 0
            ? { siegeEngine: Math.round(clampNum(rawUnits.siegeEngine, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.fieldMedic === 'number' && rawUnits.fieldMedic > 0
            ? { fieldMedic: Math.round(clampNum(rawUnits.fieldMedic, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.commando === 'number' && rawUnits.commando > 0
            ? { commando: Math.round(clampNum(rawUnits.commando, 0, 0, 50_000_000)) }
            : {}),
          ...(typeof rawUnits.airDefenseUnit === 'number' && rawUnits.airDefenseUnit > 0
            ? { airDefenseUnit: Math.round(clampNum(rawUnits.airDefenseUnit, 0, 0, 50_000_000)) }
            : {}),
        }
      : baseTerr.units;

    const mergedBuildings = { ...baseTerr.buildings };
    if (c.buildings && typeof c.buildings === 'object') {
      for (const [bKey, bVal] of Object.entries(
        c.buildings as Record<string, unknown>
      )) {
        if (
          bKey in mergedBuildings &&
          typeof bVal === 'number' &&
          Number.isFinite(bVal)
        ) {
          (mergedBuildings as Record<string, number>)[bKey] = Math.max(
            0,
            Math.min(50, Math.floor(bVal))
          );
        }
      }
    }

    territories[tid] = {
      ...baseTerr,
      ownerId,
      garrison,
      units,
      population: clampNum(c.population, baseTerr.population, 1, 2_000_000),
      baseGdp: clampNum(c.baseGdp, baseTerr.baseGdp, 0.1, 1_000_000),
      economyInvested:
        typeof c.economyInvested === 'number'
          ? clampNum(c.economyInvested, 0, 0, 1_000_000)
          : baseTerr.economyInvested,
      manpowerInvested:
        typeof c.manpowerInvested === 'number'
          ? clampNum(c.manpowerInvested, 0, 0, 100)
          : baseTerr.manpowerInvested,
      populationGrowthInvested:
        typeof c.populationGrowthInvested === 'number'
          ? clampNum(c.populationGrowthInvested, 0, 0, 100)
          : baseTerr.populationGrowthInvested,
      taxEfficiencyInvested:
        typeof c.taxEfficiencyInvested === 'number'
          ? clampNum(c.taxEfficiencyInvested, 0, 0, 100)
          : baseTerr.taxEfficiencyInvested,
      unrest: clampNum(c.unrest, baseTerr.unrest, 0, 100),
      assimilation:
        typeof c.assimilation === 'number'
          ? clampNum(c.assimilation, baseTerr.assimilation ?? 100, 0, 100)
          : baseTerr.assimilation,
      isAssimilating:
        typeof c.isAssimilating === 'boolean'
          ? c.isAssimilating
          : baseTerr.isAssimilating,
      castleWallHp:
        typeof c.castleWallHp === 'number'
          ? clampNum(c.castleWallHp, baseTerr.castleWallHp ?? 100, 0, 100)
          : baseTerr.castleWallHp,
      isCapital:
        typeof c.isCapital === 'boolean' ? c.isCapital : baseTerr.isCapital,
      isOccupied:
        typeof c.isOccupied === 'boolean' ? c.isOccupied : baseTerr.isOccupied,
      occupiedById:
        typeof c.occupiedById === 'string' && baselineNations[c.occupiedById]
          ? c.occupiedById
          : undefined,
      occupiedFromId:
        typeof c.occupiedFromId === 'string' && baselineNations[c.occupiedFromId]
          ? c.occupiedFromId
          : undefined,
      rebelledFromOwnerId:
        typeof c.rebelledFromOwnerId === 'string' &&
        baselineNations[c.rebelledFromOwnerId]
          ? c.rebelledFromOwnerId
          : undefined,
      // v1.7.0 Ülkesiz isyan: insurgent-held flag must survive prepared-save hydration
      rebelHeld:
        typeof c.rebelHeld === 'boolean' ? c.rebelHeld : baseTerr.rebelHeld,
      rebelHeldSinceTick:
        typeof c.rebelHeldSinceTick === 'number'
          ? clampNum(c.rebelHeldSinceTick, baseTerr.rebelHeldSinceTick ?? 0, 0, 10_000_000)
          : baseTerr.rebelHeldSinceTick,
      fiefLordId:
        typeof c.fiefLordId === 'string' || c.fiefLordId === null
          ? (c.fiefLordId as string | null)
          : baseTerr.fiefLordId,
      fiefRetinueGranted:
        typeof c.fiefRetinueGranted === 'boolean'
          ? c.fiefRetinueGranted
          : baseTerr.fiefRetinueGranted,
      unsuppliedDays:
        typeof c.unsuppliedDays === 'number'
          ? clampNum(c.unsuppliedDays, 0, 0, 3650)
          : baseTerr.unsuppliedDays,
      buildings: mergedBuildings,
      constructionQueue: Array.isArray(c.constructionQueue)
        ? (c.constructionQueue as Territory['constructionQueue'])
        : baseTerr.constructionQueue,
      recruitmentQueue: Array.isArray(c.recruitmentQueue)
        ? (c.recruitmentQueue as Territory['recruitmentQueue'])
        : baseTerr.recruitmentQueue,
      navalBuildQueue: Array.isArray(c.navalBuildQueue)
        ? (c.navalBuildQueue as Territory['navalBuildQueue'])
        : baseTerr.navalBuildQueue,
      siege:
        c.siege && typeof c.siege === 'object'
          ? (c.siege as Territory['siege'])
          : undefined,
      ownArmies: Array.isArray(c.ownArmies)
        ? (c.ownArmies as Territory['ownArmies'])
        : baseTerr.ownArmies,
      stationedArmies: Array.isArray(c.stationedArmies)
        ? (c.stationedArmies as Territory['stationedArmies'])
        : baseTerr.stationedArmies,
      missionary:
        c.missionary && typeof c.missionary === 'object'
          ? (c.missionary as Territory['missionary'])
          : undefined,
      religion:
        typeof c.religion === 'string'
          ? (c.religion as Territory['religion'])
          : baseTerr.religion,
      culture:
        typeof c.culture === 'string'
          ? (c.culture as Territory['culture'])
          : baseTerr.culture,
    };
  }

  const nations: Record<string, Nation> = {};
  for (const [nid, baseNat] of Object.entries(baselineNations)) {
    const candidate = rawNations[nid];
    if (!candidate || typeof candidate !== 'object') {
      nations[nid] = baseNat;
      continue;
    }
    const c = candidate as Record<string, unknown>;
    nations[nid] = {
      ...baseNat,
      name:
        typeof c.name === 'string' && c.name.trim().length > 0
          ? c.name.trim().slice(0, 64)
          : baseNat.name,
      flagCode:
        typeof c.flagCode === 'string' && c.flagCode.trim().length > 0
          ? c.flagCode.trim().slice(0, 6)
          : baseNat.flagCode,
      color:
        typeof c.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.color.trim())
          ? c.color.trim()
          : baseNat.color,
      formedCivilizationId:
        typeof c.formedCivilizationId === 'string' && c.formedCivilizationId.trim().length > 0
          ? c.formedCivilizationId.trim().slice(0, 48)
          : baseNat.formedCivilizationId,
      completedCivilizationIds: Array.isArray(c.completedCivilizationIds)
        ? c.completedCivilizationIds.filter((x): x is string => typeof x === 'string')
        : baseNat.completedCivilizationIds,
      treasury: clampNum(c.treasury, baseNat.treasury, 0, 1_000_000_000),
      manpower: Math.round(
        clampNum(c.manpower, baseNat.manpower, 0, 1_000_000_000)
      ),
      stability: clampNum(c.stability, baseNat.stability, 0, 100),
      taxRate: Math.round(clampNum(c.taxRate, baseNat.taxRate, 5, 65)),
      inflation: clampNum(c.inflation, baseNat.inflation, 0, 100),
      warExhaustion: clampNum(
        c.warExhaustion ?? 0,
        baseNat.warExhaustion ?? 0,
        0,
        100
      ),
      aggressiveExpansion: clampNum(
        c.aggressiveExpansion ?? 0,
        baseNat.aggressiveExpansion ?? 0,
        0,
        300
      ),
      diplomacyPoints: clampNum(
        c.diplomacyPoints ?? 100,
        baseNat.diplomacyPoints ?? 100,
        0,
        10_000
      ),
      clanInfluence: clampNum(
        c.clanInfluence ?? 100,
        baseNat.clanInfluence ?? 100,
        0,
        10_000
      ),
      researchPoints: clampNum(
        c.researchPoints ?? 0,
        baseNat.researchPoints ?? 0,
        0,
        1_000_000
      ),
      isEliminated:
        typeof c.isEliminated === 'boolean'
          ? c.isEliminated
          : baseNat.isEliminated,
      capitalTerritoryId:
        typeof c.capitalTerritoryId === 'string' &&
        territories[c.capitalTerritoryId]
          ? c.capitalTerritoryId
          : baseNat.capitalTerritoryId,
      ideology:
        typeof c.ideology === 'string'
          ? (c.ideology as Nation['ideology'])
          : baseNat.ideology,
      stateReligion:
        typeof c.stateReligion === 'string'
          ? (c.stateReligion as Nation['stateReligion'])
          : baseNat.stateReligion,
      budget:
        c.budget && typeof c.budget === 'object'
          ? ({ ...baseNat.budget, ...(c.budget as object) } as Nation['budget'])
          : baseNat.budget,
      unlockedTechs: Array.isArray(c.unlockedTechs)
        ? c.unlockedTechs.filter((x): x is string => typeof x === 'string')
        : baseNat.unlockedTechs,
      activeResearch:
        c.activeResearch && typeof c.activeResearch === 'object'
          ? (c.activeResearch as Nation['activeResearch'])
          : baseNat.activeResearch,
      researchQueue: Array.isArray(c.researchQueue)
        ? c.researchQueue.filter((x): x is string => typeof x === 'string')
        : baseNat.researchQueue,
      autoResearch:
        typeof c.autoResearch === 'boolean'
          ? c.autoResearch
          : baseNat.autoResearch,
      techAdvantages:
        c.techAdvantages && typeof c.techAdvantages === 'object'
          ? (c.techAdvantages as Nation['techAdvantages'])
          : baseNat.techAdvantages,
      civilizationLegacies:
        c.civilizationLegacies && typeof c.civilizationLegacies === 'object'
          ? (c.civilizationLegacies as Nation['civilizationLegacies'])
          : baseNat.civilizationLegacies,
      enactedReforms: Array.isArray(c.enactedReforms)
        ? c.enactedReforms.filter((x): x is string => typeof x === 'string')
        : baseNat.enactedReforms,
      vassalOf:
        typeof c.vassalOf === 'string' && baselineNations[c.vassalOf]
          ? c.vassalOf
          : undefined,
      battleTacticId:
        typeof c.battleTacticId === 'string'
          ? (c.battleTacticId as Nation['battleTacticId'])
          : baseNat.battleTacticId,
      advisors:
        c.advisors && typeof c.advisors === 'object'
          ? (c.advisors as Nation['advisors'])
          : baseNat.advisors,
      economyInvestmentTier: clampNum(
        c.economyInvestmentTier ?? baseNat.economyInvestmentTier ?? 0,
        baseNat.economyInvestmentTier ?? 0,
        0,
        10
      ),
      researchInvestmentTier: clampNum(
        c.researchInvestmentTier ?? baseNat.researchInvestmentTier ?? 0,
        baseNat.researchInvestmentTier ?? 0,
        0,
        10
      ),
      militaryAcademyTier: clampNum(
        c.militaryAcademyTier ?? baseNat.militaryAcademyTier ?? 0,
        baseNat.militaryAcademyTier ?? 0,
        0,
        20
      ),
      logisticsInvestmentTier: clampNum(
        c.logisticsInvestmentTier ?? baseNat.logisticsInvestmentTier ?? 0,
        baseNat.logisticsInvestmentTier ?? 0,
        0,
        20
      ),
      capitalInvestmentTier: clampNum(
        c.capitalInvestmentTier ?? baseNat.capitalInvestmentTier ?? 0,
        baseNat.capitalInvestmentTier ?? 0,
        0,
        20
      ),
      justicePalaceTier: clampNum(
        c.justicePalaceTier ?? baseNat.justicePalaceTier ?? 0,
        baseNat.justicePalaceTier ?? 0,
        0,
        20
      ),
      constructionOfficeTier: clampNum(
        c.constructionOfficeTier ?? baseNat.constructionOfficeTier ?? 0,
        baseNat.constructionOfficeTier ?? 0,
        0,
        20
      ),
      lastNuclearStrikeTick:
        typeof c.lastNuclearStrikeTick === 'number' &&
        Number.isFinite(c.lastNuclearStrikeTick)
          ? c.lastNuclearStrikeTick
          : baseNat.lastNuclearStrikeTick,
      modernizedArmyTier:
        typeof c.modernizedArmyTier === 'number' &&
        Number.isInteger(c.modernizedArmyTier) &&
        c.modernizedArmyTier >= 0 &&
        c.modernizedArmyTier <= 7
          ? c.modernizedArmyTier
          : baseNat.modernizedArmyTier,
      modernizedNavalTier:
        typeof c.modernizedNavalTier === 'number' &&
        [0, 1, 2, 3].includes(c.modernizedNavalTier)
          ? (c.modernizedNavalTier as Nation['modernizedNavalTier'])
          : baseNat.modernizedNavalTier,
      ruler:
        c.ruler && typeof c.ruler === 'object'
          ? (c.ruler as Nation['ruler'])
          : baseNat.ruler,
      heir:
        c.heir && typeof c.heir === 'object'
          ? (c.heir as Nation['heir'])
          : baseNat.heir,
      dynastyHistory: Array.isArray(c.dynastyHistory)
        ? (c.dynastyHistory as Nation['dynastyHistory'])
        : baseNat.dynastyHistory,
      dynastyQueueIndex:
        typeof c.dynastyQueueIndex === 'number' &&
        Number.isFinite(c.dynastyQueueIndex)
          ? c.dynastyQueueIndex
          : baseNat.dynastyQueueIndex,
      legacyPoints: clampNum(
        c.legacyPoints ?? baseNat.legacyPoints ?? 0,
        baseNat.legacyPoints ?? 0,
        0,
        1_000_000
      ),
      techAdvantagePoints: clampNum(
        c.techAdvantagePoints ?? baseNat.techAdvantagePoints ?? 0,
        baseNat.techAdvantagePoints ?? 0,
        0,
        1000
      ),
    };
  }

  const relations: Record<string, DiplomaticRelation> = { ...baseline.relations };
  for (const [rKey, rVal] of Object.entries(rawRelations)) {
    if (!rVal || typeof rVal !== 'object') continue;
    const rv = rVal as Record<string, unknown>;
    if (
      typeof rv.nationA === 'string' &&
      typeof rv.nationB === 'string' &&
      nations[rv.nationA] &&
      nations[rv.nationB]
    ) {
      relations[rKey] = rVal as DiplomaticRelation;
    }
  }

  const navalFleets = Array.isArray(obj.navalFleets)
    ? safeObjectArray<NavalFleet>(obj.navalFleets, 1000)
    : generateStartingNavalFleets(nations, territories, gameMode);

  const saveId = `mpsav_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const label =
    typeof obj.label === 'string' && obj.label.trim()
      ? obj.label.trim().slice(0, 80)
      : `Kayıtlı Online Sefer · ${formatGameDate(tick, gameMode)}`;

  const data: PreparedSaveWorld = {
    label,
    gameMode,
    worldSeed,
    tick,
    hour,
    coopAlliedStart: Boolean(obj.coopAlliedStart),
    hostOnlySpeedControl: Boolean(obj.hostOnlySpeedControl),
    hostNationId,
    guestNationId,
    nations,
    territories,
    relations,
    wars: safeObjectArray<ActiveWar>(obj.wars, 500),
    battles: safeObjectArray<ActiveBattle>(obj.battles, 500),
    movements: safeObjectArray<ArmyMovement>(obj.movements, 1000),
    seaArmies: safeObjectArray<SeaArmy>(obj.seaArmies, 1000),
    navalFleets,
    navalBattles: safeObjectArray<ActiveNavalBattle>(obj.navalBattles, 500),
    newsEvents: safeObjectArray<WorldNewsEvent>(obj.newsEvents, 40),
    diplomaticEnvoys: safeObjectArray<DiplomaticEnvoy>(
      obj.diplomaticEnvoys,
      500
    ),
    warJustifications: safeObjectArray<WarJustification>(
      obj.warJustifications,
      500
    ),
  };

  return {
    ok: true,
    saveId,
    data,
    summary: {
      label,
      gameMode,
      tick,
      hostNationId,
      guestNationId,
      coopAlliedStart: data.coopAlliedStart,
      hostOnlySpeedControl: data.hostOnlySpeedControl,
    },
  };
}
