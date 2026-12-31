import { BUILDINGS } from '../../data/world2026Data';
import { RELIGIONS } from '../../data/religionAndCultureData';
import { computeCompletedRiseEraBonuses } from '../simulationEngine';
import { computeCivilizationLegacyModifiers } from '../civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from '../researchAndAdvantagesEngine';
import { addUnitCompositions } from '../core/unitHelpers';
import { advanceDailyExplorationAndColonization } from '../colonizationEngine';
import { computeCivilianConstructionSpeedMult } from '../industrialEquipmentEngine';
import { computeNationFocusModifiers } from '../nationalFocusEngine';
import { getEffectiveBuildingMaxLevel } from '../energyAndConstructionEngine';
import { PROVINCE_POP_GROWTH_INVEST_DAILY_BONUS } from '../provinceInvestmentCosts';
import { computeOffshorePortAnchor } from '../navalFleetEngine';
import { resolveSeaRegionName } from '../core/combatAndNavalCalc';
import type { NavalFleet, UnitComposition } from '../../types/game';
import type { TickContext } from './tickContext';

/**
 * Daily per-province progression:
 * population growth, unrest drift (buildings/war exhaustion/techs/monuments),
 * sequential FIFO construction queues, sequential FIFO army recruitment queues,
 * gradual assimilation -> core conversion, and missionary religious conversion.
 */
export function runDailyProvinceQueuesPhase(ctx: TickContext): void {
  const isSpectator = Boolean(
    ctx.input.spectatorMode || ctx.input.playerNationId === '__SPECTATOR__'
  );
  if (
    !isSpectator &&
    !ctx.humanNationIds.some((id) => Boolean(ctx.nextNations[id]))
  ) {
    return;
  }

  const { playerNationId } = ctx;
  const dailyLegacyModsCache = new Map<
    string,
    ReturnType<typeof computeCivilizationLegacyModifiers> | null
  >();
  const civConstructionSpeedCache = new Map<string, number>();
  const pendingSpawnDeliveries: Array<{
    fromTerritoryId: string;
    fromTerritoryName: string;
    ownerId: string;
    spawnTerritoryId: string;
    spawnTerritoryName: string;
    troops: number;
    units: UnitComposition;
    label: string;
  }> = [];

  for (const t of Object.values(ctx.nextTerritories)) {
    if (!t) continue;
    // v1.7.0 Ülkesiz isyan: insurgent-held provinces are frozen (no growth, queues, assimilation or unrest drift)
    if (t.rebelHeld) continue;
    let tModified = false;
    let nextQueue = t.constructionQueue;
    let nextRecruitQueue = t.recruitmentQueue;
    let nextNavalBuildQueue = t.navalBuildQueue;
    let nextGarrison = t.garrison;
    let nextUnits = t.units;
    let nextBuildings = t.buildings;
    let nextBaseGdp = t.baseGdp;
    let nextAssim = t.assimilation;
    let nextIsAssimilating = t.isAssimilating;
    let nextCoreOwner = t.coreOwnerId;
    let nextUnrest = t.unrest;
    let nextReligion = t.religion;
    let nextMissionary = t.missionary;
    const buildings = t.buildings || {
      factory: 0,
      barracks: 0,
      armyHearth: 0,
      fortress: 0,
      university: 0,
      tradeHub: 0,
      supplyDepot: 0,
      shipyard: 0,
      mint: 0,
      granary: 0,
    };

    const ownerNation = ctx.nextNations[t.ownerId];
    const ownerTechs = ownerNation?.unlockedTechs ?? [];
    let ownerLegMods = dailyLegacyModsCache.get(t.ownerId);
    if (ownerLegMods === undefined) {
      ownerLegMods = ownerNation
        ? computeCivilizationLegacyModifiers(ownerNation)
        : null;
      dailyLegacyModsCache.set(t.ownerId, ownerLegMods);
    }

    const activePopGrowthRate =
      (!t.isOccupied
        ? (buildings.supplyDepot || 0) * 0.00008 +
          (buildings.granary || 0) * 0.00018 +
          (buildings.hospital || 0) * 0.00022 +
          (t.populationGrowthInvested || 0) * PROVINCE_POP_GROWTH_INVEST_DAILY_BONUS +
          (ownerTechs.includes('eco_1b') ? 0.00012 : 0) +
          (ownerTechs.includes('sci_1b') ? 0.00015 : 0)
        : 0) * (ownerLegMods?.popGrowthMult ?? 1);

    const unrestGrowthFactor = Math.max(0.25, 1 - (t.unrest || 0) / 140);
    const dailyPopulationGrowth =
      (t.population || 0) * activePopGrowthRate * unrestGrowthFactor;
    const nextPopulation = Number(
      Math.max(0, (t.population || 0) + dailyPopulationGrowth).toFixed(2)
    );
    if (nextPopulation !== (t.population || 0)) {
      tModified = true;
    }

    if (
      !t.isOccupied &&
      nextUnrest > 0 &&
      ((buildings.supplyDepot || 0) > 0 ||
        (buildings.capitalPalace || 0) > 0 ||
        (buildings.courthouse || 0) > 0 ||
        (buildings.policeStation || 0) > 0 ||
        (buildings.diplomaticEmbassy || 0) > 0)
    ) {
      const bldCalm =
        (buildings.supplyDepot || 0) * 0.12 +
        (buildings.capitalPalace || 0) * 0.15 +
        (buildings.courthouse || 0) * 0.2 +
        (buildings.policeStation || 0) * 0.24 +
        (buildings.diplomaticEmbassy || 0) * 0.14;
      const updatedUnrest = Math.max(0, Number((nextUnrest - bldCalm).toFixed(2)));
      if (updatedUnrest !== nextUnrest) {
        nextUnrest = updatedUnrest;
        tModified = true;
      }
    }

    // High war exhaustion triggers gradual domestic unrest across owned provinces
    const ownerWarEx = ownerNation?.warExhaustion || 0;
    if (ownerWarEx >= 45 && !t.isOccupied && nextUnrest < 100) {
      const weUnrest = Number(
        (0.15 + ((ownerWarEx - 45) / 55) * 0.3).toFixed(2)
      );
      const updatedUnrest = Math.min(100, Number((nextUnrest + weUnrest).toFixed(2)));
      if (updatedUnrest !== nextUnrest) {
        nextUnrest = updatedUnrest;
        tModified = true;
      }
    }

    const ownerHasAdm5 = ownerTechs.includes('adm_5');
    const ownerHasAdm6 = ownerTechs.includes('adm_6');
    const ownerHasAdm1b = ownerTechs.includes('adm_1b');
    const ownerHasAdm5b = ownerTechs.includes('adm_5b');
    const techUnrestCalm =
      (ownerHasAdm5 ? 0.35 : 0) +
      (ownerHasAdm6 ? 0.2 : 0) +
      (ownerHasAdm1b ? 0.2 : 0) +
      (ownerHasAdm5b ? 0.25 : 0) +
      (ownerTechs.includes('adm_10b') ? 0.3 : 0) +
      (ownerTechs.includes('adm_12') ? 0.35 : 0);
    if (techUnrestCalm > 0 && nextUnrest > 0) {
      const updatedUnrest = Math.max(
        0,
        Number((nextUnrest - techUnrestCalm).toFixed(2))
      );
      if (updatedUnrest !== nextUnrest) {
        nextUnrest = updatedUnrest;
        tModified = true;
      }
    }

    if (t.constructionQueue && t.constructionQueue.length > 0) {
      // Strict sequential FIFO queue: only head item [0] advances each day; queued items [1..n] wait in order.
      let civSpeedMult = civConstructionSpeedCache.get(t.ownerId);
      if (civSpeedMult === undefined) {
        civSpeedMult = Number(
          (
            computeCivilianConstructionSpeedMult(ownerNation?.militaryFactoryShare) *
            computeNationFocusModifiers(ownerNation, ctx.gameMode).constructionSpeedMult
          ).toFixed(2)
        );
        civConstructionSpeedCache.set(t.ownerId, civSpeedMult);
      }
      const [activeItem, ...waitingQueue] = t.constructionQueue;
      const nextDays = Number((activeItem.progressDays + civSpeedMult).toFixed(2));
      if (nextDays >= activeItem.totalDays) {
        const bDef = BUILDINGS.find((b) => b.id === activeItem.building);
        const maxLvl = getEffectiveBuildingMaxLevel(
          bDef || activeItem.building,
          ownerNation
        );
        const cappedLevel = Math.min(maxLvl, activeItem.targetLevel);
        nextBuildings = {
          ...nextBuildings,
          [activeItem.building]: Math.max(
            nextBuildings[activeItem.building] || 0,
            cappedLevel
          ),
        };
        if (activeItem.gdpBonus && activeItem.gdpBonus > 0) {
          nextBaseGdp = Math.round((nextBaseGdp || 40) + activeItem.gdpBonus);
        }
        nextQueue = waitingQueue;
        tModified = true;
        if (t.ownerId === playerNationId) {
          const facilityLabel = activeItem.specialtyName
            ? `${activeItem.specialtyName} (${bDef?.name || activeItem.building})`
            : bDef?.name || activeItem.building;
          ctx.appendNews(
            `${t.name}: ${facilityLabel} Tamamlandı`,
            `Sv. ${cappedLevel}/${maxLvl} inşası tamamlanarak hizmete girdi.`,
            'ECONOMY',
            undefined,
            {
              territoryId: t.id,
              building: activeItem.building,
              level: cappedLevel,
              nationId: t.ownerId,
              facilityLabel,
            }
          );
        }
      } else {
        nextQueue = [{ ...activeItem, progressDays: nextDays }, ...waitingQueue];
        tModified = true;
      }
    }

    // Daily Army Recruitment Queue Training (strict sequential FIFO queue per province)
    if (t.recruitmentQueue && t.recruitmentQueue.length > 0) {
      const [activeRecruit, ...waitingRecruit] = t.recruitmentQueue;
      let curUnits = nextUnits || {
        infantry: nextGarrison,
        armor: 0,
        airDrone: 0,
      };
      const nextDays = activeRecruit.progressDays + 1;
      if (nextDays >= activeRecruit.totalDays) {
        const rallyId = activeRecruit.spawnTerritoryId;
        const rallyTarget =
          rallyId && rallyId !== t.id ? ctx.nextTerritories[rallyId] : undefined;
        if (rallyId && rallyId !== t.id) {
          pendingSpawnDeliveries.push({
            fromTerritoryId: t.id,
            fromTerritoryName: t.name,
            ownerId: t.ownerId,
            spawnTerritoryId: rallyId,
            spawnTerritoryName: rallyTarget?.name || rallyId,
            troops: activeRecruit.troops,
            units: activeRecruit.units,
            label: activeRecruit.label,
          });
        } else {
          nextGarrison += activeRecruit.troops;
          curUnits = addUnitCompositions(curUnits, activeRecruit.units);
          nextUnits = curUnits;
          if (t.ownerId === playerNationId) {
            ctx.sounds.push('RECRUIT');
            ctx.toasts.push(
              `${t.name}: +${activeRecruit.troops.toLocaleString('tr-TR')} ${activeRecruit.label} eğitimini tamamlayıp garnizona katıldı!`
            );
          }
        }
        nextRecruitQueue = waitingRecruit;
        tModified = true;
      } else {
        nextRecruitQueue = [
          { ...activeRecruit, progressDays: nextDays },
          ...waitingRecruit,
        ];
        tModified = true;
      }
    }

    // Daily Naval Shipyard Build Queue (spawns/merges custom NavalFleet at offshore port anchor)
    if (t.navalBuildQueue && t.navalBuildQueue.length > 0 && !t.isOccupied) {
      const [activeNaval, ...waitingNaval] = t.navalBuildQueue;
      const nextNavalDays = activeNaval.progressDays + 1;
      if (nextNavalDays >= activeNaval.totalDays) {
        const anchorCoords = computeOffshorePortAnchor(t, ctx.nextTerritories);
        const existingIdx = ctx.nextNavalFleets.findIndex(
          (f) =>
            f.ownerId === t.ownerId &&
            !f.movingToCoords &&
            (f.homePortTerritoryId === t.id ||
              Math.hypot(f.coords[0] - anchorCoords[0], f.coords[1] - anchorCoords[1]) <= 2.4)
        );
        if (existingIdx !== -1) {
          const existing = ctx.nextNavalFleets[existingIdx];
          ctx.nextNavalFleets[existingIdx] = {
            ...existing,
            eraTier: Math.max(existing.eraTier, activeNaval.eraTier) as NavalFleet['eraTier'],
            ships: {
              heavy: (existing.ships.heavy || 0) + (activeNaval.shipClass === 'heavy' ? activeNaval.count : 0),
              ranged: (existing.ships.ranged || 0) + (activeNaval.shipClass === 'ranged' ? activeNaval.count : 0),
              fast: (existing.ships.fast || 0) + (activeNaval.shipClass === 'fast' ? activeNaval.count : 0),
            },
            morale: Math.min(100, Math.round((existing.morale + 100) / 2)),
            hpPct: Math.min(100, Math.round((existing.hpPct + 100) / 2)),
            ...(activeNaval.templateId ? { templateId: activeNaval.templateId } : {}),
            ...(activeNaval.templateVersion ? { templateVersion: activeNaval.templateVersion } : {}),
            ...(activeNaval.templateSnapshot ? { templateSnapshot: activeNaval.templateSnapshot } : {}),
          };
        } else {
          const seaLabel = resolveSeaRegionName(anchorCoords);
          ctx.nextNavalFleets.push({
            id: `fleet_${ctx.nextTick}_${t.id}_${Math.random().toString(36).slice(2, 6)}`,
            ownerId: t.ownerId,
            name: `${activeNaval.label} (${seaLabel})`,
            coords: anchorCoords,
            homePortTerritoryId: t.id,
            eraTier: activeNaval.eraTier,
            ships: {
              heavy: activeNaval.shipClass === 'heavy' ? activeNaval.count : 0,
              ranged: activeNaval.shipClass === 'ranged' ? activeNaval.count : 0,
              fast: activeNaval.shipClass === 'fast' ? activeNaval.count : 0,
            },
            morale: 100,
            hpPct: 100,
            ...(activeNaval.templateId ? { templateId: activeNaval.templateId } : {}),
            ...(activeNaval.templateVersion ? { templateVersion: activeNaval.templateVersion } : {}),
            ...(activeNaval.templateSnapshot ? { templateSnapshot: activeNaval.templateSnapshot } : {}),
          });
        }
        if (t.ownerId === playerNationId) {
          ctx.sounds.push('BUILD');
          ctx.toasts.push(
            `${t.name}: ${activeNaval.count}x ${activeNaval.label} denize indirildi ve filoya katıldı!`
          );
        }
        nextNavalBuildQueue = waitingNaval;
        tModified = true;
      } else {
        nextNavalBuildQueue = [
          { ...activeNaval, progressDays: nextNavalDays },
          ...waitingNaval,
        ];
        tModified = true;
      }
    }

    if (t.isAssimilating && !t.isOccupied) {
      const currentVal = t.assimilation ?? 30;
      const baseAssimStep = ownerHasAdm5 ? 1.45 : 1.05;
      const ownerRiseBonuses = computeCompletedRiseEraBonuses(ownerNation);
      const ownerAdvMods = computeTechAdvantageModifiers(ownerNation);
      let assimMult = 1.0 + ownerRiseBonuses.assimilationPct / 100;
      if (ownerTechs.includes('adm_2b')) assimMult += 0.2;
      if (ownerTechs.includes('adm_4b')) assimMult += 0.2;
      if (ownerHasAdm6) assimMult += 0.3;
      if (ownerTechs.includes('adm_10')) assimMult += 0.25;
      if (ownerTechs.includes('adm_11')) assimMult += 0.25;
      if (ownerTechs.includes('adm_12')) assimMult += 0.3;
      assimMult += (buildings.school || 0) * 0.1;
      assimMult += (buildings.courthouse || 0) * 0.22;
      assimMult += (buildings.policeStation || 0) * 0.08;
      assimMult += (buildings.diplomaticEmbassy || 0) * 0.1;
      assimMult *= ownerAdvMods.assimilationSpeedMult;
      if (ownerLegMods) {
        assimMult *= ownerLegMods.assimilationSpeedMult;
      }
      const assimStep = Number((baseAssimStep * assimMult).toFixed(2));
      const updatedAssim = Math.min(
        100,
        Number((currentVal + assimStep).toFixed(2))
      );
      nextUnrest = Math.max(0, Number((nextUnrest - 0.35).toFixed(2)));
      if (updatedAssim >= 100) {
        nextAssim = 100;
        nextIsAssimilating = false;
        nextCoreOwner = t.ownerId;
        nextUnrest = Math.max(0, nextUnrest - 10);
        tModified = true;
        if (t.ownerId === playerNationId) {
          ctx.sounds.push('BUILD');
          ctx.toasts.push(
            `${t.name} eyaleti tamamen asimile edildi ve Öz Vatan (Core) oldu!`
          );
        }
      } else {
        nextAssim = updatedAssim;
        tModified = true;
      }
    }

    if (t.missionary) {
      const nextDays = t.missionary.progressDays + 1;
      if (nextDays >= t.missionary.totalDays) {
        nextReligion = t.missionary.targetReligion;
        nextMissionary = null;
        nextUnrest = Math.max(0, Number((nextUnrest - 8).toFixed(2)));
        tModified = true;
        if (t.ownerId === playerNationId) {
          ctx.sounds.push('BUILD');
          const relDef = RELIGIONS[t.missionary.targetReligion];
          ctx.toasts.push(
            `${t.name} ahalisi başarıyla ${relDef?.name || 'Devlet Dini'} inancına geçti!`
          );
        }
      } else {
        nextMissionary = { ...t.missionary, progressDays: nextDays };
        tModified = true;
      }
    }

    if ((buildings.monument || 0) > 0 && nextUnrest > 0 && !t.isOccupied) {
      nextUnrest = Math.max(
        0,
        Number((nextUnrest - (buildings.monument || 0) * 0.08).toFixed(2))
      );
      tModified = true;
    }

    if (tModified) {
      ctx.writeTerritory(t.id, {
        ...t,
        garrison: nextGarrison,
        units: nextUnits,
        population: nextPopulation,
        baseGdp: nextBaseGdp,
        buildings: nextBuildings,
        constructionQueue: nextQueue,
        recruitmentQueue: nextRecruitQueue,
        navalBuildQueue: nextNavalBuildQueue,
        assimilation: nextAssim,
        isAssimilating: nextIsAssimilating,
        coreOwnerId: nextCoreOwner,
        unrest: nextUnrest,
        religion: nextReligion,
        missionary: nextMissionary,
      });
    }
  }

  for (const delivery of pendingSpawnDeliveries) {
    const isSafeDest = (cand: typeof ctx.nextTerritories[string] | undefined) =>
      Boolean(cand && cand.ownerId === delivery.ownerId && !cand.isOccupied && !cand.rebelHeld);
    const primaryRally = ctx.nextTerritories[delivery.spawnTerritoryId];
    const originFallback = ctx.nextTerritories[delivery.fromTerritoryId];
    const ownerCapId = ctx.nextNations[delivery.ownerId]?.capitalTerritoryId;
    const capitalFallback = ownerCapId ? ctx.nextTerritories[ownerCapId] : undefined;
    const dest = isSafeDest(primaryRally)
      ? primaryRally
      : isSafeDest(originFallback)
      ? originFallback
      : isSafeDest(capitalFallback)
      ? capitalFallback
      : Object.values(ctx.nextTerritories).find((cand) => isSafeDest(cand));
    if (!dest) {
      continue;
    }
    const usedFallback = dest.id !== delivery.spawnTerritoryId;
    const baseUnits: UnitComposition = dest.units || {
      infantry: dest.garrison,
      armor: 0,
      airDrone: 0,
    };
    ctx.writeTerritory(dest.id, {
      ...dest,
      garrison: dest.garrison + delivery.troops,
      units: addUnitCompositions(baseUnits, delivery.units),
    });
    if (delivery.ownerId === playerNationId) {
      ctx.sounds.push('RECRUIT');
      ctx.toasts.push(
        usedFallback
          ? `${delivery.spawnTerritoryName} düşmüş/işgalde olduğu için +${delivery.troops.toLocaleString('tr-TR')} ${delivery.label} güvenli eyalet ${dest.name} garnizonuna yönlendirildi!`
          : `${delivery.fromTerritoryName} eğitimi tamamlandı: +${delivery.troops.toLocaleString('tr-TR')} ${delivery.label} → ${dest.name} eyaletinde konuşlandı!`
      );
    }
  }

  if (!ctx.territoriesCloned) {
    ctx.nextTerritories = { ...ctx.nextTerritories };
    ctx.territoriesCloned = true;
  }
  const colRes = advanceDailyExplorationAndColonization({
    tick: ctx.nextTick,
    playerNationId,
    nations: ctx.nextNations,
    territories: ctx.nextTerritories,
    formatDate: (t) => `Gün ${t}`,
  });
  for (const alert of colRes.playerAlerts) {
    ctx.toasts.push(alert);
  }
  for (const news of colRes.newsItems) {
    ctx.appendNews(news.title, news.description, news.type);
  }
}
