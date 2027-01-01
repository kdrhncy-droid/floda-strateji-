import { OTTOMAN_FORMED_COLOR, OTTOMAN_FORMED_FLAG } from '../data/formableCivilizationsData';
import { getNationTagForMode } from '../data/nationTagRegistry';
import {
  CivilizationLegacyId,
  DiplomaticRelation,
  Nation,
  NavalEraTier,
  TechAdvantageId,
  Territory,
} from '../types/game';
import { hydrateNationStrategyFields } from './hydrateStrategyFields';
import { normalizeCampaignDifficulty } from './campaignDifficulty';
import {
  CIVILIZATION_LEGACIES,
  CIVILIZATION_LEGACY_MAX_TIER,
  computeProvinceMaxEconomyInvestment,
  computeProvinceMaxManpowerInvestment,
  getNationInvestmentMaxTier,
  MAX_NATIONAL_INVESTMENT_TIER,
} from './civilizationLegacyEngine';
import {
  computeProvinceMaxPopGrowthInvestment,
  computeProvinceMaxTaxEfficiencyInvestment,
} from './provinceInvestmentCosts';
import { repairOrphanedOccupations } from './core/orphanedOccupation';
import { evacuateInvalidStationedArmies } from './core/stationedArmyHelpers';
import { generateStartingNavalFleets } from './navalFleetEngine';
import { TECH_ADVANTAGES } from './researchAndAdvantagesEngine';
import type { SaveGamePayload } from './saveRecordCodec';
import { assignStartingMilitaryFactories } from './militaryFactoryEconomy';
import { validateCampaignTimelapse } from './timelapseEngine';
// Safely merges a saved payload with the current world baseline so new cities/provinces or corrupted fields never break older saves
export function hydrateSavedPayload(
  rawPayload: SaveGamePayload,
  baselineNations: Record<string, Nation>,
  baselineTerritories: Record<string, Territory>
): SaveGamePayload {
  const mergedNations: Record<string, Nation> = { ...baselineNations };
  Object.entries(rawPayload.nations || {}).forEach(([nId, savedN]) => {
    if (!savedN) return;
    const baseN = baselineNations[nId];
    if (!baseN && Object.keys(baselineNations).length > 0) {
      // Do not import nations from a different scenario that don't belong to this scenario's baseline
      return;
    }
    const merged = baseN ? { ...baseN, ...savedN } : savedN;
    const researchProgressByTech: Record<string, number> = {};
    const savedResearchProgress = merged.researchProgressByTech;
    if (savedResearchProgress && typeof savedResearchProgress === 'object' && !Array.isArray(savedResearchProgress)) {
      Object.entries(savedResearchProgress).forEach(([techId, progress]) => {
        if (Number.isFinite(progress) && progress >= 0) {
          researchProgressByTech[techId] = progress;
        }
      });
    }
    const activeResearch = merged.activeResearch;
    if (
      activeResearch &&
      typeof activeResearch.techId === 'string' &&
      Number.isFinite(activeResearch.progress)
    ) {
      researchProgressByTech[activeResearch.techId] = Math.max(0, activeResearch.progress);
    }
    const validAdvantageIds = new Set<string>(
      TECH_ADVANTAGES.map((a) => a.id)
    );
    const sanitizedAdvantages: Partial<Record<TechAdvantageId, number>> = {};
    if (
      merged.techAdvantages &&
      typeof merged.techAdvantages === 'object' &&
      !Array.isArray(merged.techAdvantages)
    ) {
      Object.entries(merged.techAdvantages).forEach(([advKey, rawTier]) => {
        if (
          validAdvantageIds.has(advKey) &&
          typeof rawTier === 'number' &&
          Number.isFinite(rawTier)
        ) {
          const clampedTier = Math.max(0, Math.min(5, Math.floor(rawTier)));
          if (clampedTier > 0) {
            sanitizedAdvantages[advKey as TechAdvantageId] = clampedTier;
          }
        }
      });
    }

    const validLegacyIds = new Set<string>(
      CIVILIZATION_LEGACIES.map((l) => l.id)
    );
    const sanitizedLegacies: Partial<Record<CivilizationLegacyId, number>> = {};
    if (
      merged.civilizationLegacies &&
      typeof merged.civilizationLegacies === 'object' &&
      !Array.isArray(merged.civilizationLegacies)
    ) {
      Object.entries(merged.civilizationLegacies).forEach(([legKey, rawTier]) => {
        if (
          validLegacyIds.has(legKey) &&
          typeof rawTier === 'number' &&
          Number.isFinite(rawTier)
        ) {
          const clamped = Math.max(
            0,
            Math.min(CIVILIZATION_LEGACY_MAX_TIER, Math.floor(rawTier))
          );
          if (clamped > 0) {
            sanitizedLegacies[legKey as CivilizationLegacyId] = clamped;
          }
        }
      });
    }

    const unlockedSet = new Set(
      Array.isArray(merged.unlockedTechs) ? merged.unlockedTechs : []
    );
    const sanitizedResearchQueue = Array.isArray(merged.researchQueue)
      ? Array.from(
          new Set(
            merged.researchQueue.filter(
              (id): id is string =>
                typeof id === 'string' && !unlockedSet.has(id)
            )
          )
        )
      : [];

    // Migrate only the old formed-Ottoman identity. Preserve explicitly chosen map colors.
    const oldFormedOttoman = merged.formedCivilizationId === 'civ_ottoman_empire' && merged.flagCode === 'OSM';
    const oldDefaultColor = '#065F46';
    mergedNations[nId] = {
      ...merged,
      ...(oldFormedOttoman ? {
        flagCode: OTTOMAN_FORMED_FLAG,
        color: !merged.defaultMapColor && merged.color?.toUpperCase() === oldDefaultColor ? OTTOMAN_FORMED_COLOR : merged.color,
        defaultMapColor: merged.defaultMapColor?.toUpperCase() === oldDefaultColor ? OTTOMAN_FORMED_COLOR : merged.defaultMapColor,
      } : {}),
      tag: merged.tag || getNationTagForMode(nId, rawPayload.gameMode || 'EMPIRES_1440'),
      treasury: Number.isFinite(merged.treasury) ? merged.treasury : 1200,
      manpower: Number.isFinite(merged.manpower) ? merged.manpower : 50000,
      stability: Number.isFinite(merged.stability) ? merged.stability : 75,
      inflation: Number.isFinite(merged.inflation) ? merged.inflation : 2.5,
      researchPoints: Number.isFinite(merged.researchPoints)
        ? merged.researchPoints
        : 60,
      researchProgressByTech,
      researchQueue: sanitizedResearchQueue,
      techAdvantagePoints:
        typeof merged.techAdvantagePoints === 'number' &&
        Number.isFinite(merged.techAdvantagePoints)
          ? Math.max(0, Math.floor(merged.techAdvantagePoints))
          : 0,
      techAdvantages: sanitizedAdvantages,
      legacyPoints:
        typeof merged.legacyPoints === 'number' &&
        Number.isFinite(merged.legacyPoints)
          ? Math.max(0, Number(merged.legacyPoints.toFixed(2)))
          : baseN?.legacyPoints ?? 24,
      civilizationLegacies: sanitizedLegacies,
      economyInvestmentTier:
        typeof merged.economyInvestmentTier === 'number' &&
        Number.isFinite(merged.economyInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                MAX_NATIONAL_INVESTMENT_TIER,
                Math.floor(merged.economyInvestmentTier)
              )
            )
          : baseN?.economyInvestmentTier ?? 0,
      researchInvestmentTier:
        typeof merged.researchInvestmentTier === 'number' &&
        Number.isFinite(merged.researchInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                MAX_NATIONAL_INVESTMENT_TIER,
                Math.floor(merged.researchInvestmentTier)
              )
            )
          : baseN?.researchInvestmentTier ?? 0,
      militaryAcademyTier:
        typeof merged.militaryAcademyTier === 'number' &&
        Number.isFinite(merged.militaryAcademyTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'military'
                ),
                Math.floor(merged.militaryAcademyTier)
              )
            )
          : baseN?.militaryAcademyTier ?? 0,
      logisticsInvestmentTier:
        typeof merged.logisticsInvestmentTier === 'number' &&
        Number.isFinite(merged.logisticsInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'logistics'
                ),
                Math.floor(merged.logisticsInvestmentTier)
              )
            )
          : baseN?.logisticsInvestmentTier ?? 0,
      constructionOfficeTier:
        typeof merged.constructionOfficeTier === 'number' &&
        Number.isFinite(merged.constructionOfficeTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'construction'
                ),
                Math.floor(merged.constructionOfficeTier)
              )
            )
          : baseN?.constructionOfficeTier ?? 0,
      capitalInvestmentTier:
        typeof merged.capitalInvestmentTier === 'number' &&
        Number.isFinite(merged.capitalInvestmentTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'capital'
                ),
                Math.floor(merged.capitalInvestmentTier)
              )
            )
          : baseN?.capitalInvestmentTier ?? 0,
      justicePalaceTier:
        typeof merged.justicePalaceTier === 'number' &&
        Number.isFinite(merged.justicePalaceTier)
          ? Math.max(
              0,
              Math.min(
                getNationInvestmentMaxTier(
                  { techAdvantages: sanitizedAdvantages },
                  'justice'
                ),
                Math.floor(merged.justicePalaceTier)
              )
            )
          : baseN?.justicePalaceTier ?? 0,
      startingResearchCapBonus:
        typeof merged.startingResearchCapBonus === 'number' &&
        Number.isFinite(merged.startingResearchCapBonus)
          ? merged.startingResearchCapBonus
          : baseN?.startingResearchCapBonus ?? 0,
      taxRate: Number.isFinite(merged.taxRate) ? merged.taxRate : 25,
      aggressiveExpansion: Number.isFinite(merged.aggressiveExpansion)
        ? Math.max(0, Math.min(100, merged.aggressiveExpansion))
        : 0,
      warExhaustion:
        typeof merged.warExhaustion === 'number' && Number.isFinite(merged.warExhaustion)
          ? Math.max(0, Math.min(100, merged.warExhaustion))
          : 0,
      unlockedTechs: Array.isArray(merged.unlockedTechs)
        ? merged.unlockedTechs
        : ['eco_1'],
      enactedReforms: Array.isArray(merged.enactedReforms)
        ? merged.enactedReforms
        : [],
      recruitedGeneralIds: Array.isArray(merged.recruitedGeneralIds)
        ? merged.recruitedGeneralIds
        : [],
      bannerCalledLordIds: Array.isArray(merged.bannerCalledLordIds)
        ? merged.bannerCalledLordIds
        : [],
      modernizedNavalTier:
        typeof merged.modernizedNavalTier === 'number' &&
        Number.isFinite(merged.modernizedNavalTier)
          ? (Math.max(0, Math.min(3, Math.floor(merged.modernizedNavalTier))) as NavalEraTier)
          : baseN?.modernizedNavalTier,
      ...hydrateNationStrategyFields(merged, rawPayload.gameMode),
    };
  });

  const fallbackNationId =
    mergedNations[rawPayload.playerNationId]?.id ||
    Object.keys(mergedNations)[0] ||
    '792';
  const mergedTerritories: Record<string, Territory> = {
    ...baselineTerritories,
  };
  Object.entries(rawPayload.territories || {}).forEach(([tId, savedT]) => {
    if (!savedT) return;
    const baseT = baselineTerritories[tId];
    if (!baseT && Object.keys(baselineTerritories).length > 0) {
      return;
    }
    const rawOwner = savedT.ownerId;
    const safeOwnerId = mergedNations[rawOwner]
      ? rawOwner
      : baseT?.ownerId && mergedNations[baseT.ownerId]
      ? baseT.ownerId
      : fallbackNationId;
    const rawCore = savedT.coreOwnerId;
    const safeCoreId = mergedNations[rawCore] ? rawCore : safeOwnerId;
    const rawStationed = Array.isArray(savedT.stationedArmies)
      ? savedT.stationedArmies
      : [];
    const safeStationed = rawStationed
      .filter(
        (st) =>
          st &&
          typeof st.ownerId === 'string' &&
          Boolean(mergedNations[st.ownerId]) &&
          !mergedNations[st.ownerId].isEliminated &&
          Number.isFinite(st.troops) &&
          st.troops > 0
      )
      .map((st) => ({
        ...st,
        troops: Math.round(st.troops),
        units: st.units
          ? {
              infantry: Math.max(0, Math.round(st.units.infantry || 0)),
              armor: Math.max(0, Math.round(st.units.armor || 0)),
              airDrone: Math.max(0, Math.round(st.units.airDrone || 0)),
              ...(st.units.pikeGuard ? { pikeGuard: Math.max(0, Math.round(st.units.pikeGuard)) } : {}),
              ...(st.units.skirmisher ? { skirmisher: Math.max(0, Math.round(st.units.skirmisher)) } : {}),
              ...(st.units.lightCavalry ? { lightCavalry: Math.max(0, Math.round(st.units.lightCavalry)) } : {}),
              ...(st.units.heavyCavalry ? { heavyCavalry: Math.max(0, Math.round(st.units.heavyCavalry)) } : {}),
              ...(st.units.siegeEngine ? { siegeEngine: Math.max(0, Math.round(st.units.siegeEngine)) } : {}),
              ...(st.units.fieldMedic ? { fieldMedic: Math.max(0, Math.round(st.units.fieldMedic)) } : {}),
              ...(st.units.commando ? { commando: Math.max(0, Math.round(st.units.commando)) } : {}),
              ...(st.units.airDefenseUnit ? { airDefenseUnit: Math.max(0, Math.round(st.units.airDefenseUnit)) } : {}),
            }
          : { infantry: Math.round(st.troops), armor: 0, airDrone: 0 },
      }));

    const rawOwnArmies = Array.isArray(savedT.ownArmies) ? savedT.ownArmies : [];
    const safeOwnArmies = rawOwnArmies
      .filter((st) => st && Number.isFinite(st.troops) && st.troops > 0)
      .map((st, idx) => ({
        ...st,
        id: typeof st.id === 'string' && st.id ? st.id : `arm_${tId}_${idx + 1}`,
        troops: Math.round(st.troops),
        units: st.units
          ? {
              infantry: Math.max(0, Math.round(st.units.infantry || 0)),
              armor: Math.max(0, Math.round(st.units.armor || 0)),
              airDrone: Math.max(0, Math.round(st.units.airDrone || 0)),
              ...(st.units.pikeGuard ? { pikeGuard: Math.max(0, Math.round(st.units.pikeGuard)) } : {}),
              ...(st.units.skirmisher ? { skirmisher: Math.max(0, Math.round(st.units.skirmisher)) } : {}),
              ...(st.units.lightCavalry ? { lightCavalry: Math.max(0, Math.round(st.units.lightCavalry)) } : {}),
              ...(st.units.heavyCavalry ? { heavyCavalry: Math.max(0, Math.round(st.units.heavyCavalry)) } : {}),
              ...(st.units.siegeEngine ? { siegeEngine: Math.max(0, Math.round(st.units.siegeEngine)) } : {}),
              ...(st.units.fieldMedic ? { fieldMedic: Math.max(0, Math.round(st.units.fieldMedic)) } : {}),
              ...(st.units.commando ? { commando: Math.max(0, Math.round(st.units.commando)) } : {}),
              ...(st.units.airDefenseUnit ? { airDefenseUnit: Math.max(0, Math.round(st.units.airDefenseUnit)) } : {}),
            }
          : { infantry: Math.round(st.troops), armor: 0, airDrone: 0 },
      }));

    if (baseT) {
      mergedTerritories[tId] = {
        ...baseT,
        ...savedT,
        ownerId: safeOwnerId,
        coreOwnerId: safeCoreId,
        isCoastal: baseT.isCoastal ?? savedT.isCoastal,
        portAnchor: baseT.portAnchor ?? savedT.portAnchor,
        garrison: Number.isFinite(savedT.garrison)
          ? Math.max(0, savedT.garrison)
          : baseT.garrison,
        unrest: Number.isFinite(savedT.unrest)
          ? Math.max(0, Math.min(100, savedT.unrest))
          : 5,
        economyInvested:
          typeof savedT.economyInvested === 'number' &&
          Number.isFinite(savedT.economyInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxEconomyInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                    baseGdp: savedT.baseGdp ?? baseT.baseGdp,
                  }),
                  Math.round(savedT.economyInvested)
                )
              )
            : baseT.economyInvested ?? 0,
        manpowerInvested:
          typeof savedT.manpowerInvested === 'number' &&
          Number.isFinite(savedT.manpowerInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxManpowerInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                  }),
                  Math.round(savedT.manpowerInvested)
                )
              )
            : baseT.manpowerInvested ?? 0,
        populationGrowthInvested:
          typeof savedT.populationGrowthInvested === 'number' &&
          Number.isFinite(savedT.populationGrowthInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxPopGrowthInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                  }),
                  Math.round(savedT.populationGrowthInvested)
                )
              )
            : baseT.populationGrowthInvested ?? 0,
        taxEfficiencyInvested:
          typeof savedT.taxEfficiencyInvested === 'number' &&
          Number.isFinite(savedT.taxEfficiencyInvested)
            ? Math.max(
                0,
                Math.min(
                  computeProvinceMaxTaxEfficiencyInvestment({
                    population: savedT.population ?? baseT.population,
                    isCapital: savedT.isCapital ?? baseT.isCapital,
                    baseGdp: savedT.baseGdp ?? baseT.baseGdp,
                  }),
                  Math.round(savedT.taxEfficiencyInvested)
                )
              )
            : baseT.taxEfficiencyInvested ?? 0,
        buildings: {
          ...baseT.buildings,
          ...(savedT.buildings || {}),
          armyHearth: savedT.buildings?.armyHearth ?? baseT.buildings?.armyHearth ?? 0,
          monument: savedT.buildings?.monument ?? baseT.buildings?.monument ?? 0,
          nationalMuseum:
            savedT.buildings?.nationalMuseum ?? baseT.buildings?.nationalMuseum ?? 0,
        },
        recruitmentQueue: Array.isArray(savedT.recruitmentQueue)
          ? savedT.recruitmentQueue
          : [],
        navalBuildQueue: Array.isArray(savedT.navalBuildQueue)
          ? savedT.navalBuildQueue
          : [],
        ownArmies: safeOwnArmies.length > 0 ? safeOwnArmies : undefined,
        stationedArmies: safeStationed.length > 0 ? safeStationed : undefined,
        units: {
          ...baseT.units,
          ...(savedT.units || {}),
        },
        centroid: baseT.centroid,
        neighbors: baseT.neighbors,
      };
    } else {
      mergedTerritories[tId] = {
        ...savedT,
        ownerId: safeOwnerId,
        coreOwnerId: safeCoreId,
        ownArmies: safeOwnArmies.length > 0 ? safeOwnArmies : undefined,
        stationedArmies: safeStationed.length > 0 ? safeStationed : undefined,
      };
    }
  });

  Object.keys(mergedTerritories).forEach((tId) => {
    const t = mergedTerritories[tId];
    if (!rawPayload.territories?.[tId] && tId.includes('_')) {
      const parentCountryId = tId.split('_')[0];
      const savedParent = rawPayload.territories?.[parentCountryId];
      if (savedParent && mergedNations[savedParent.ownerId]) {
        mergedTerritories[tId] = {
          ...t,
          ownerId: savedParent.ownerId,
        };
      }
    }
    if (!mergedNations[mergedTerritories[tId].ownerId]) {
      mergedTerritories[tId] = {
        ...mergedTerritories[tId],
        ownerId: fallbackNationId,
      };
    }
  });
  assignStartingMilitaryFactories(mergedNations, mergedTerritories, rawPayload.gameMode);

  const safeTick =
    typeof rawPayload.tick === 'number' && Number.isFinite(rawPayload.tick)
      ? Math.max(0, Math.round(rawPayload.tick))
      : 0;
  const sanitizedRelations: Record<string, DiplomaticRelation> = {};
  for (const [rKey, rel] of Object.entries(rawPayload.relations || {})) {
    if (!rel || !mergedNations[rel.nationA] || !mergedNations[rel.nationB]) {
      continue;
    }
    const isAllied = Boolean(rel.isAllied || rel.allianceType);
    sanitizedRelations[rKey] = {
      ...rel,
      isAllied,
      allianceType: isAllied ? rel.allianceType ?? 'DEFENSIVE' : null,
      allianceExpiresAtTick: isAllied
        ? typeof rel.allianceExpiresAtTick === 'number' &&
          Number.isFinite(rel.allianceExpiresAtTick)
          ? Math.round(rel.allianceExpiresAtTick)
          : safeTick + 1825
        : undefined,
      truceUntilTick:
        typeof rel.truceUntilTick === 'number' &&
        Number.isFinite(rel.truceUntilTick)
          ? Math.max(0, Math.round(rel.truceUntilTick))
          : 0,
    };
  }

  const sanitizedWars = (rawPayload.wars || []).filter(
    (w) => w && mergedNations[w.attackerId] && mergedNations[w.defenderId]
  );
  const occupationRepair = repairOrphanedOccupations({ territories: mergedTerritories, nations: mergedNations, wars: sanitizedWars });
  if (occupationRepair.repairedIds.length) Object.assign(mergedTerritories, occupationRepair.territories);

  const sanitizedBattles = (rawPayload.battles || []).filter(
    (b) =>
      b &&
      mergedTerritories[b.territoryId] &&
      mergedNations[b.attackerId] &&
      mergedNations[b.defenderId]
  );
  const activeBattleTerritoryIds = new Set<string>(
    sanitizedBattles.map((b) => b.territoryId)
  );
  evacuateInvalidStationedArmies({
    territories: mergedTerritories,
    nations: mergedNations,
    relations: sanitizedRelations,
    wars: sanitizedWars,
    playerNationId: fallbackNationId,
    activeBattleTerritoryIds,
  });
  return {
    gameMode: rawPayload.gameMode || 'EMPIRES_1440',
    playerNationId: fallbackNationId,
    nations: mergedNations,
    territories: mergedTerritories,
    relations: sanitizedRelations,
    wars: sanitizedWars,
    battles: sanitizedBattles,
    movements: (rawPayload.movements || []).filter(
      (mv) =>
        mv &&
        mergedNations[mv.ownerId] &&
        (Boolean(mv.toCoords) ||
          (mergedTerritories[mv.fromTerritoryId] &&
            mergedTerritories[mv.toTerritoryId]))
    ),
    seaArmies: (rawPayload.seaArmies || []).filter(
      (s) =>
        s &&
        mergedNations[s.ownerId] &&
        Array.isArray(s.coords) &&
        s.coords.length === 2 &&
        Number.isFinite(s.troops) &&
        s.troops > 0
    ),
    navalFleets: (() => {
      const coastalNationIds = new Set<string>();
      for (const t of Object.values(mergedTerritories)) {
        if (t && t.ownerId && t.isCoastal) {
          coastalNationIds.add(t.ownerId);
        }
      }
      if (!Array.isArray(rawPayload.navalFleets)) {
        return generateStartingNavalFleets(
          mergedNations,
          mergedTerritories,
          rawPayload.gameMode || 'EMPIRES_1440'
        );
      }
      return rawPayload.navalFleets
        .filter(
          (f) =>
            f &&
            mergedNations[f.ownerId] &&
            !mergedNations[f.ownerId].isEliminated &&
            coastalNationIds.has(f.ownerId) &&
            Array.isArray(f.coords) &&
            f.coords.length === 2 &&
            f.ships &&
            (f.ships.heavy || 0) + (f.ships.ranged || 0) + (f.ships.fast || 0) > 0
        )
        .map((f) => {
          const homePort = f.homePortTerritoryId
            ? mergedTerritories[f.homePortTerritoryId]
            : undefined;
          if (
            !f.movingToCoords &&
            homePort?.isCoastal &&
            homePort.portAnchor
          ) {
            return {
              ...f,
              coords: [homePort.portAnchor[0], homePort.portAnchor[1]] as [number, number],
            };
          }
          return f;
        });
    })(),
    navalBattles: (rawPayload.navalBattles || []).filter(
      (nb) =>
        nb &&
        mergedNations[nb.attackerId] &&
        mergedNations[nb.defenderId] &&
        Array.isArray(nb.coords) &&
        nb.coords.length === 2
    ),
    diplomaticEnvoys: (rawPayload.diplomaticEnvoys || []).filter(
      (env) =>
        env &&
        (env.mission === 'IMPROVE' || env.mission === 'DAMAGE') &&
        Number.isFinite(env.daysRemaining) &&
        env.daysRemaining > 0 &&
        Number.isFinite(env.dailyDelta) &&
        mergedNations[env.targetNationId] &&
        !mergedNations[env.targetNationId].isEliminated
    ),
    warJustifications: (rawPayload.warJustifications || []).filter(
      (j) =>
        j &&
        typeof j.id === 'string' &&
        (j.status === 'PREPARING' || j.status === 'READY') &&
        Number.isFinite(j.readyTick) &&
        mergedNations[j.attackerId] &&
        !mergedNations[j.attackerId].isEliminated &&
        mergedNations[j.targetNationId] &&
        !mergedNations[j.targetNationId].isEliminated
    ),
    newsEvents: rawPayload.newsEvents || [],
    tick: Number.isFinite(rawPayload.tick) ? rawPayload.tick : 0,
    hour: Number.isFinite(rawPayload.hour) ? rawPayload.hour : 8,
    worldSeed: Number.isFinite(rawPayload.worldSeed)
      ? rawPayload.worldSeed
      : undefined,
    campaignDifficulty: normalizeCampaignDifficulty(
      rawPayload.campaignDifficulty
    ),
    timelapse: validateCampaignTimelapse(rawPayload.timelapse) ?? undefined,
  };
}