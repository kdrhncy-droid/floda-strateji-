import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  QueuedNavalShipConstruction,
  ResourceBundle,
  Territory,
} from '../../../types/game';
import { createSingleUnitComposition } from '../../core/unitHelpers';
import { isTerritoryCoastal } from '../../worldBuilder';
import {
  applyResourceRefund,
  computeProportionalRefund,
  deductResourcesAtomic,
  normalizeResourceBundle,
} from '../../strategicEquipmentEconomy';
import {
  createUnitTemplateSnapshot,
  ensureNationUnitTemplates,
  resolveUnitTemplateStats,
} from '../../unitTemplates';
import { getNationModernizedNavalTier } from '../../navalFleetEngine';
import type { EmpireActionPatch } from '../empireActionTypes';
import { getTreatyArmyCapViolation } from './unitRecruitmentActions';

function scaleResourceBundle(
  unitCost: ResourceBundle,
  multiplier: number
): ResourceBundle {
  const safeMult = Math.max(0, Number.isFinite(multiplier) ? multiplier : 0);
  return normalizeResourceBundle({
    gold: Math.round(unitCost.gold * safeMult),
    manpower: Math.round(unitCost.manpower * safeMult),
    weapons: Math.round(unitCost.weapons * safeMult),
    oil: Math.round(unitCost.oil * safeMult),
    tankParts: Math.round(unitCost.tankParts * safeMult),
    navalParts: Math.round(unitCost.navalParts * safeMult),
  });
}

/**
 * Strictly atomic recruitment from any modular UnitTemplate (infantry, tank, naval).
 * Validates tech unlocks and ALL required resources before mutating state.
 * Embeds `paidResources` and an immutable `templateSnapshot` so canceling gives an exact
 * proportional refund and later template upgrades/deletions never break queued orders.
 */
export function recruitFromTemplateDomain(params: {
  territoryId: string;
  templateId: string;
  /** Number of batches: 1,000-troop battalions for land, or warships for naval */
  batches?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const {
    territoryId,
    templateId,
    batches = 1,
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;

  const nation = nations[playerNationId];
  const terr = territories[territoryId];
  if (!nation || !terr || terr.ownerId !== playerNationId) return {};
  if (terr.isOccupied) {
    return {
      toastMessage: `${terr.name} geçici savaş işgalinde! Barış antlaşması imzalanmadan üretim başlatılamaz.`,
    };
  }

  const safeBatches = Math.max(1, Math.min(20, Math.floor(Number.isFinite(batches) ? batches : 1)));
  const templates = ensureNationUnitTemplates(nation, gameMode);
  const template = templates.find((t) => t.id === templateId);
  if (!template) {
    return { toastMessage: 'Seçilen birlik şablonu bulunamadı.' };
  }

  const stats = resolveUnitTemplateStats(template, nation, gameMode, terr);
  if (!stats.isFullyUnlocked) {
    return {
      toastMessage: `${template.name} şablonundaki bazı ekipmanlar henüz araştırılmamış!`,
    };
  }

  if (template.category === 'naval') {
    if (!isTerritoryCoastal(terr)) {
      return {
        toastMessage: `${terr.name} kara içi bir şehirdir; donanma inşası için kıyı limanı seçin.`,
      };
    }
    if ((terr.buildings?.shipyard || 0) < 1) {
      return {
        toastMessage: `${terr.name} şehrinde Tersane olmadan gemi inşa edilemez.`,
      };
    }

    const totalCost = scaleResourceBundle(stats.unitCost, safeBatches);
    const deduction = deductResourcesAtomic({
      nation,
      cost: totalCost,
      territories,
      relations,
      wars,
      gameMode,
    });
    if (!deduction.ok || !deduction.nextNation) {
      return { toastMessage: deduction.errorMessage || 'Yetersiz kaynak.' };
    }

    const snapshot = createUnitTemplateSnapshot(template, stats);
    const queuedNaval: QueuedNavalShipConstruction = {
      id: `navq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      shipClass: template.navalShipClass || 'ranged',
      eraTier: getNationModernizedNavalTier(nation, gameMode),
      count: safeBatches,
      progressDays: 0,
      totalDays: Math.max(1, stats.buildDays),
      goldCost: deduction.deducted.gold,
      label: template.name,
      paidResources: deduction.deducted,
      templateId: template.id,
      templateVersion: template.version,
      templateSnapshot: snapshot,
    };

    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...deduction.nextNation,
          unitTemplates: templates,
        },
      },
      territories: {
        ...territories,
        [territoryId]: {
          ...terr,
          navalBuildQueue: [...(terr.navalBuildQueue || []), queuedNaval],
        },
      },
      soundCue: 'build',
      toastMessage: `${terr.name}: ${safeBatches}x ${template.name} tersane sırasına alındı (${queuedNaval.totalDays} gün).`,
    };
  }

  // Land template (infantry / tank)
  const troops = safeBatches * 1000;
  const capError = getTreatyArmyCapViolation(nation, territories, troops, tick);
  if (capError) return { toastMessage: capError };

  const totalCost = scaleResourceBundle(stats.unitCost, safeBatches);
  const deduction = deductResourcesAtomic({
    nation,
    cost: totalCost,
    territories,
    relations,
    wars,
    gameMode,
  });
  if (!deduction.ok || !deduction.nextNation) {
    return { toastMessage: deduction.errorMessage || 'Yetersiz kaynak.' };
  }

  const legacyType = template.legacyUnitType || (template.category === 'tank' ? 'armor' : 'infantry');
  const snapshot = createUnitTemplateSnapshot(template, stats);
  const queuedItem: QueuedArmyRecruitment = {
    id: `tplq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    unitType: legacyType,
    unitMode: legacyType,
    troops,
    units: createSingleUnitComposition(legacyType, troops),
    progressDays: 0,
    totalDays: Math.max(1, stats.buildDays * (safeBatches > 1 ? Math.ceil(Math.sqrt(safeBatches)) : 1)),
    startedTick: tick,
    goldCost: deduction.deducted.gold,
    label: template.name,
    paidResources: deduction.deducted,
    templateId: template.id,
    templateVersion: template.version,
    templateSnapshot: snapshot,
  };

  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...deduction.nextNation,
        unitTemplates: templates,
      },
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...terr,
        recruitmentQueue: [...(terr.recruitmentQueue || []), queuedItem],
      },
    },
    recruitFeedback: {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      troopsAdded: troops,
      goldSpent: deduction.deducted.gold,
      label: `${terr.name}: +${troops.toLocaleString('tr-TR')} ${template.name} (${queuedItem.totalDays}g)`,
      timestamp: Date.now(),
    },
    soundCue: 'recruit',
    toastMessage: `${terr.name}: +${troops.toLocaleString('tr-TR')} ${template.name} eğitime alındı (${queuedItem.totalDays} gün).`,
  };
}

/**
 * Cancels a queued army recruitment order and refunds resources proportionally
 * based on remaining training progress. Zero negative or NaN values.
 */
export function cancelQueuedArmyRecruitmentDomain(params: {
  territoryId: string;
  queueItemId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode?: GameModeId;
}): EmpireActionPatch {
  const { territoryId, queueItemId, territories, nations, relations, wars, playerNationId, gameMode } = params;
  const terr = territories[territoryId];
  const nation = nations[playerNationId];
  if (!terr || !nation || terr.ownerId !== playerNationId) return {};
  const queue = terr.recruitmentQueue || [];
  const idx = queue.findIndex((q) => q.id === queueItemId);
  if (idx === -1) return { toastMessage: 'İptal edilecek eğitim emri bulunamadı.' };

  const item = queue[idx];
  const paid = item.paidResources ?? {
    gold: item.goldCost ?? 0,
    manpower: item.troops ?? 0,
    weapons: 0,
    oil: 0,
    tankParts: 0,
    navalParts: 0,
  };
  const refund = computeProportionalRefund(paid, item.progressDays, item.totalDays);
  const refundedNation = applyResourceRefund({
    nation,
    refund,
    territories,
    relations,
    wars,
    gameMode,
  });

  return {
    nations: {
      ...nations,
      [playerNationId]: refundedNation,
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...terr,
        recruitmentQueue: queue.filter((q) => q.id !== queueItemId),
      },
    },
    soundCue: 'click',
    toastMessage: `${terr.name}: ${item.label} eğitimi iptal edildi (+${refund.gold.toLocaleString('tr-TR')} Altın, +${refund.manpower.toLocaleString('tr-TR')} İG iade).`,
  };
}

/**
 * Cancels a queued naval construction order and refunds resources proportionally.
 */
export function cancelQueuedNavalConstructionDomain(params: {
  territoryId: string;
  queueItemId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode?: GameModeId;
}): EmpireActionPatch {
  const { territoryId, queueItemId, territories, nations, relations, wars, playerNationId, gameMode } = params;
  const terr = territories[territoryId];
  const nation = nations[playerNationId];
  if (!terr || !nation || terr.ownerId !== playerNationId) return {};
  const queue = terr.navalBuildQueue || [];
  const idx = queue.findIndex((q) => q.id === queueItemId);
  if (idx === -1) return { toastMessage: 'İptal edilecek gemi inşası bulunamadı.' };

  const item = queue[idx];
  const paid = item.paidResources ?? {
    gold: item.goldCost ?? 0,
    manpower: 0,
    weapons: 0,
    oil: 0,
    tankParts: 0,
    navalParts: 0,
  };
  const refund = computeProportionalRefund(paid, item.progressDays, item.totalDays);
  const refundedNation = applyResourceRefund({
    nation,
    refund,
    territories,
    relations,
    wars,
    gameMode,
  });

  return {
    nations: {
      ...nations,
      [playerNationId]: refundedNation,
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...terr,
        navalBuildQueue: queue.filter((q) => q.id !== queueItemId),
      },
    },
    soundCue: 'click',
    toastMessage: `${terr.name}: ${item.label} gemi inşası iptal edildi (+${refund.gold.toLocaleString('tr-TR')} Altın iade).`,
  };
}
