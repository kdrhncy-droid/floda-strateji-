import {
  SPY_DAILY_UPKEEP_GOLD,
  SPY_DEPLOY_DP_COST,
  SPY_DEPLOY_GOLD_COST,
} from '../../espionageIntelEngine';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';

export function handleEspionageAction(
  ctx: DiplomaticActionContext
): DomainActionPatch | null {
  const { targetNationId, action, playerNationId, playerNation, target, tick, nations } =
    ctx;

  if (action === 'SEND_SPY') {
    const existing = playerNation.spyNetworks?.[targetNationId];
    if (existing) {
      return {
        toast: `${target.name} içerisinde zaten aktif bir istihbarat casusunuz görev yapıyor (%${Math.round(existing.progress)}).`,
      };
    }

    if (playerNation.treasury < SPY_DEPLOY_GOLD_COST) {
      return {
        toast: `Casus yerleştirmek için ${SPY_DEPLOY_GOLD_COST} Altın gerekli (Mevcut: ${Math.floor(playerNation.treasury)}).`,
      };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.SEND_SPY || SPY_DEPLOY_DP_COST
    );
    if ('error' in spent) return { toast: spent.error };

    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...spent.nation,
          treasury: spent.nation.treasury - SPY_DEPLOY_GOLD_COST,
          spyNetworks: {
            ...(spent.nation.spyNetworks || {}),
            [targetNationId]: {
              targetNationId,
              startedTick: tick,
              progress: 10,
              dailyUpkeepGold: SPY_DAILY_UPKEEP_GOLD,
            },
          },
        },
      },
      soundCue: 'click',
      toast: `${target.name} başkentine casus ağı kuruldu! İstihbarat her gün otomatik toplanacak.`,
    };
  }

  if (action === 'RECALL_SPY') {
    const networks = playerNation.spyNetworks;
    if (!networks || !networks[targetNationId]) {
      return {
        toast: `${target.name} içerisinde aktif casusunuz bulunmuyor.`,
      };
    }

    const nextNetworks = { ...networks };
    delete nextNetworks[targetNationId];

    return {
      nations: {
        ...nations,
        [playerNationId]: {
          ...playerNation,
          spyNetworks: nextNetworks,
        },
      },
      soundCue: 'click',
      toast: `${target.name} içindeki casus ağı geri çekildi.`,
    };
  }

  return null;
}
