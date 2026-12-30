import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  MILITARY_BASE_DAILY_RENT_GOLD,
  MILITARY_BASE_DURATION_TICKS,
  evaluateMilitaryBaseEligibility,
  hasActiveMilitaryBase,
} from '../../militaryBaseEngine';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  prependNews,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';

/** Handles establishing or cancelling a 5-year bilateral military base lease agreement. */
export function handleMilitaryBaseAction(
  ctx: DiplomaticActionContext
): DomainActionPatch | null {
  if (ctx.action !== 'MILITARY_BASE') return null;

  const {
    targetNationId,
    playerNationId,
    playerNation,
    target,
    key,
    currentRel,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    newsEvents,
  } = ctx;

  if (hasActiveMilitaryBase(currentRel, tick)) {
    const updatedRelations = {
      ...relations,
      [key]: {
        ...currentRel,
        hasMilitaryBase: false,
        militaryBaseHolderId: undefined,
        militaryBaseExpiresAtTick: undefined,
        militaryBaseTerritoryId: undefined,
        score: Math.max(-100, currentRel.score - 15),
      },
    };
    const clonedTerrs = { ...territories };
    const evac = evacuateInvalidStationedArmies({
      territories: clonedTerrs,
      nations,
      relations: updatedRelations,
      wars,
    });
    return {
      relations: updatedRelations,
      ...(evac.evacuatedCount > 0 ? { territories: clonedTerrs } : {}),
      soundCue: 'click',
      toast: `${target.name} ile askerî üs anlaşması feshedildi (-15 İlişki).`,
    };
  }

  const check = evaluateMilitaryBaseEligibility({
    holderId: playerNationId,
    hostId: targetNationId,
    nations,
    territories,
    relations,
    wars,
  });
  if (!check.allowed || !check.baseTerritory) {
    return {
      toast: check.reason || 'Askerî üs anlaşması imzalanamadı.',
      diplomacyWarning: check.reason || undefined,
    };
  }

  const spent = spendDiplomacyPoints(
    playerNation,
    DIPLOMACY_POINT_COSTS.MILITARY_BASE || 25
  );
  if ('error' in spent) return { toast: spent.error };

  const prov = check.baseTerritory;
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...spent.nation,
        treasury: Number((spent.nation.treasury - check.leaseCost).toFixed(2)),
      },
      [targetNationId]: {
        ...target,
        treasury: Number((target.treasury + check.leaseCost).toFixed(2)),
      },
    },
    relations: {
      ...relations,
      [key]: {
        ...currentRel,
        hasMilitaryBase: true,
        militaryBaseHolderId: playerNationId,
        militaryBaseExpiresAtTick: tick + MILITARY_BASE_DURATION_TICKS,
        militaryBaseTerritoryId: prov.id,
        hasMilitaryAccess: true,
        militaryAccessExpiresAtTick: Math.max(
          currentRel.militaryAccessExpiresAtTick || 0,
          tick + MILITARY_BASE_DURATION_TICKS
        ),
        score: Math.min(100, currentRel.score + 12),
      },
    },
    newsEvents: prependNews(
      newsEvents,
      tick,
      gameMode,
      `Askerî Üs Kuruldu: ${prov.name}`,
      `${playerNation.name}, ${target.name} topraklarındaki ${prov.name} eyaletinde 5 yıllık askerî üs kiraladı (${check.leaseCost} Altın peşin, günlük ${MILITARY_BASE_DAILY_RENT_GOLD} Altın kira).`,
      'PEACE'
    ),
    soundCue: 'treaty',
    toast: `${target.name} topraklarında (${prov.name}) 5 yıllık askerî üs kuruldu! (${check.leaseCost}A · +12 İlişki)`,
  };
}
