import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
} from '../../../types/game';
import { createSingleUnitComposition } from '../../core/unitHelpers';
import { deductResourcesAtomic } from '../../strategicEquipmentEconomy';
import {
  createUnitTemplateSnapshot,
  ensureNationUnitTemplates,
  resolveUnitTemplateStats,
} from '../../unitTemplates';
import { getTreatyArmyCapViolation } from './unitRecruitmentActions';
import type { EmpireActionPatch } from '../empireActionTypes';
import {
  computeBatchTemplatePlan,
  type CustomBatchRecruitScope,
} from '../../customRecruitmentEngine';

export type { CustomBatchRecruitScope };

/**
 * Strictly atomic multi-template bulk / army-composition recruitment domain action.
 * Validates tech unlocks + ALL multi-resource costs, deducts atomically via `deductResourcesAtomic`,
 * and queues custom template training jobs across target cities (with optional rally point).
 */
export function recruitBatchTemplatesDomain(params: {
  templateCounts: Record<string, number>;
  scope: CustomBatchRecruitScope;
  targetTerritoryId?: string;
  spawnTerritoryId?: string;
  /** If true, automatically caps the batch to what the player can afford instead of rejecting */
  capToAffordable?: boolean;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const {
    templateCounts,
    scope,
    targetTerritoryId,
    spawnTerritoryId,
    capToAffordable = false,
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;

  const nation = nations[playerNationId];
  if (!nation) return {};

  const ownedCities = Object.values(territories).filter(
    (t) => t && t.ownerId === playerNationId && !t.isOccupied && !t.rebelHeld
  );
  if (ownedCities.length === 0) {
    return { toastMessage: 'Asker basılabilecek uygun şehriniz yok.' };
  }

  let trainingCities: Territory[] = [];
  if (scope === 'SINGLE_CITY') {
    const city =
      (targetTerritoryId && territories[targetTerritoryId]) || ownedCities[0];
    if (!city || city.ownerId !== playerNationId || city.isOccupied) {
      return { toastMessage: 'Seçili şehir asker basmaya uygun değil.' };
    }
    trainingCities = [city];
  } else if (scope === 'BORDER') {
    const borderCities = ownedCities.filter((c) =>
      (c.neighbors || []).some((nId) => {
        const nb = territories[nId];
        return nb && nb.ownerId !== playerNationId;
      })
    );
    trainingCities = borderCities.length > 0 ? borderCities : ownedCities;
  } else if (scope === 'BARRACKS') {
    const barracksCities = ownedCities
      .filter(
        (c) =>
          Boolean(c.isCapital) ||
          (c.buildings?.barracks || 0) > 0 ||
          (c.buildings?.armyHearth || 0) > 0
      )
      .sort(
        (a, b) =>
          Number(Boolean(b.isCapital)) - Number(Boolean(a.isCapital)) ||
          (b.buildings?.barracks || 0) +
            (b.buildings?.armyHearth || 0) -
            ((a.buildings?.barracks || 0) + (a.buildings?.armyHearth || 0))
      );
    trainingCities = barracksCities.length > 0 ? barracksCities : ownedCities;
  } else {
    trainingCities = ownedCities;
  }

  const validRallyId =
    spawnTerritoryId &&
    territories[spawnTerritoryId]?.ownerId === playerNationId &&
    !territories[spawnTerritoryId]?.isOccupied
      ? spawnTerritoryId
      : undefined;

  const refCity =
    (targetTerritoryId && territories[targetTerritoryId]) || trainingCities[0];

  const initialPlan = computeBatchTemplatePlan({
    templateCounts,
    nation,
    territory: refCity,
    territories,
    relations,
    wars,
    gameMode,
  });

  if (initialPlan.entries.length === 0) {
    return { toastMessage: 'Önce en az bir birlik şablonu seçin.' };
  }
  if (initialPlan.hasLockedTemplates) {
    return {
      toastMessage: 'Seçili şablonlardan bazıları henüz araştırılmamış ekipman içeriyor.',
    };
  }

  const effectiveCounts =
    !initialPlan.canAffordAll && capToAffordable && initialPlan.bottleneck
      ? initialPlan.bottleneck.cappedTemplateCounts
      : templateCounts;

  const activePlan =
    effectiveCounts === templateCounts
      ? initialPlan
      : computeBatchTemplatePlan({
          templateCounts: effectiveCounts,
          nation,
          territory: refCity,
          territories,
          relations,
          wars,
          gameMode,
        });

  if (activePlan.totalBatches <= 0 || activePlan.entries.length === 0) {
    return {
      toastMessage:
        initialPlan.bottleneck?.noteTr || 'Yetersiz kaynak nedeniyle birlik basılamadı.',
    };
  }

  const capError = getTreatyArmyCapViolation(
    nation,
    territories,
    activePlan.totalTroops,
    tick
  );
  if (capError) return { toastMessage: capError };

  const deduction = deductResourcesAtomic({
    nation,
    cost: activePlan.totalCost,
    territories,
    relations,
    wars,
    gameMode,
  });
  if (!deduction.ok || !deduction.nextNation) {
    return {
      toastMessage:
        deduction.errorMessage ||
        activePlan.bottleneck?.noteTr ||
        'Yetersiz kaynak.',
    };
  }

  const sortedCities = [...trainingCities].sort(
    (a, b) =>
      (a.recruitmentQueue?.length || 0) - (b.recruitmentQueue?.length || 0) ||
      (b.buildings?.barracks || 0) - (a.buildings?.barracks || 0)
  );

  const nextTerritories: Record<string, Territory> = { ...territories };
  let cityCursor = 0;
  let seq = 0;
  const labelSummary: string[] = [];

  for (const entry of activePlan.entries) {
    const legacyType =
      entry.template.legacyUnitType ||
      (entry.template.category === 'tank' ? 'armor' : 'infantry');
    const snapshot = createUnitTemplateSnapshot(entry.template, entry.stats);
    labelSummary.push(`${entry.batches}x ${entry.template.name}`);

    if (sortedCities.length === 1) {
      const city = nextTerritories[sortedCities[0].id] || sortedCities[0];
      const queuedItem: QueuedArmyRecruitment = {
        id: `btpl_${Date.now()}_${seq++}_${Math.random().toString(36).slice(2, 5)}`,
        unitType: legacyType,
        unitMode: legacyType,
        troops: entry.troops,
        units: createSingleUnitComposition(legacyType, entry.troops),
        progressDays: 0,
        totalDays: entry.days,
        startedTick: tick,
        goldCost: entry.cost.gold,
        label: entry.template.name,
        paidResources: entry.cost,
        templateId: entry.template.id,
        templateVersion: entry.template.version,
        templateSnapshot: snapshot,
        ...(validRallyId && validRallyId !== city.id
          ? { spawnTerritoryId: validRallyId }
          : {}),
      };
      nextTerritories[city.id] = {
        ...city,
        recruitmentQueue: [...(city.recruitmentQueue || []), queuedItem],
      };
    } else {
      const perBatchCost = entry.stats.unitCost;
      for (let i = 0; i < entry.batches; i++) {
        const baseCity = sortedCities[cityCursor % sortedCities.length];
        cityCursor += 1;
        const city = nextTerritories[baseCity.id] || baseCity;
        const cityStats = resolveUnitTemplateStats(
          entry.template,
          nation,
          gameMode,
          city
        );
        const queuedItem: QueuedArmyRecruitment = {
          id: `btpl_${Date.now()}_${seq++}_${Math.random().toString(36).slice(2, 5)}`,
          unitType: legacyType,
          unitMode: legacyType,
          troops: 1000,
          units: createSingleUnitComposition(legacyType, 1000),
          progressDays: 0,
          totalDays: Math.max(1, cityStats.buildDays),
          startedTick: tick,
          goldCost: perBatchCost.gold,
          label: entry.template.name,
          paidResources: perBatchCost,
          templateId: entry.template.id,
          templateVersion: entry.template.version,
          templateSnapshot: snapshot,
          ...(validRallyId && validRallyId !== city.id
            ? { spawnTerritoryId: validRallyId }
            : {}),
        };
        nextTerritories[city.id] = {
          ...city,
          recruitmentQueue: [...(city.recruitmentQueue || []), queuedItem],
        };
      }
    }
  }

  const rallyName = validRallyId
    ? territories[validRallyId]?.name?.replace(/^★\s*/, '')
    : refCity.name.replace(/^★\s*/, '');
  const summaryText = labelSummary.slice(0, 3).join(' + ');
  const capSuffix =
    capToAffordable && activePlan.totalBatches < initialPlan.totalBatches
      ? ` (${initialPlan.bottleneck?.limitingResourceLabel || 'kaynak'} sınırı uygulandı)`
      : '';

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...deduction.nextNation,
        unitTemplates: ensureNationUnitTemplates(nation, gameMode),
      },
    },
    territories: nextTerritories,
    recruitFeedback: {
      id: `brec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      troopsAdded: activePlan.totalTroops,
      goldSpent: deduction.deducted.gold,
      label: `${rallyName}: +${activePlan.totalTroops.toLocaleString('tr-TR')} (${summaryText})`,
      timestamp: Date.now(),
    },
    soundCue: 'recruit',
    toastMessage: `${rallyName}: ${summaryText} (+${activePlan.totalTroops.toLocaleString('tr-TR')} asker) eğitime alındı${capSuffix}.`,
  };
}
