import {
  SPY_DAILY_UPKEEP_GOLD,
  SPY_DEPLOY_DP_COST,
  SPY_DEPLOY_GOLD_COST,
} from '../../espionageIntelEngine';
import {
  INCITE_REBEL_DP_COST,
  INCITE_REBEL_EXPOSED_SCORE_PENALTY,
  INCITE_REBEL_GOLD_COST,
  evaluateInciteRebellionReadiness,
  resolveInciteRebellionOutcome,
} from '../../espionageRebellionEngine';
import {
  DIPLOMACY_POINT_COSTS,
  DomainActionPatch,
  prependNews,
  spendDiplomacyPoints,
} from '../diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacyActionContext';

export function handleEspionageAction(
  ctx: DiplomaticActionContext
): DomainActionPatch | null {
  const {
    targetNationId,
    action,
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
    newsEvents,
  } = ctx;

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

  if (action === 'INCITE_REBELLION') {
    const readiness = evaluateInciteRebellionReadiness({
      actor: playerNation,
      target,
      rel: currentRel,
      territories,
      tick,
    });
    if (!readiness.ready || !readiness.target) {
      return {
        toast: readiness.reason || 'İsyan kışkırtma koşulları sağlanmıyor.',
        diplomacyWarning: readiness.reason || undefined,
      };
    }

    const spent = spendDiplomacyPoints(
      playerNation,
      DIPLOMACY_POINT_COSTS.INCITE_REBELLION || INCITE_REBEL_DP_COST
    );
    if ('error' in spent) return { toast: spent.error };

    const outcome = resolveInciteRebellionOutcome({
      actor: spent.nation,
      targetNationId,
      preview: readiness.target,
      tick,
    });

    const spy = spent.nation.spyNetworks?.[targetNationId];
    const nextSpyNetworks = spy
      ? {
          ...(spent.nation.spyNetworks || {}),
          [targetNationId]: {
            ...spy,
            progress: outcome.nextSpyProgress,
          },
        }
      : spent.nation.spyNetworks;

    const nextNations = {
      ...nations,
      [playerNationId]: {
        ...spent.nation,
        treasury: Number((spent.nation.treasury - INCITE_REBEL_GOLD_COST).toFixed(2)),
        spyNetworks: nextSpyNetworks,
      },
    };
    const nextTerritories = {
      ...territories,
      [outcome.province.id]: outcome.province,
    };

    const provName = outcome.province.name;
    const exposedSuffix = outcome.exposed
      ? ` Casus ağımız ifşa oldu (${-INCITE_REBEL_EXPOSED_SCORE_PENALTY} İlişki)!`
      : ' Operasyon gizli tutuldu.';

    const nextRelations = outcome.exposed
      ? {
          ...relations,
          [key]: {
            ...currentRel,
            score: Math.max(-100, currentRel.score - INCITE_REBEL_EXPOSED_SCORE_PENALTY),
          },
        }
      : relations;

    const headline =
      outcome.mode === 'UPRISING'
        ? `${provName} İsyanı Patlak Verdi!`
        : `${provName} Eyaletinde Huzursuzluk Tırmandı`;
    const body =
      outcome.mode === 'UPRISING'
        ? `${target.name} topraklarındaki ${provName} eyaletinde silahlı ayaklanma başladı.${exposedSuffix}`
        : `${target.name} topraklarındaki ${provName} eyaletinde huzursuzluk %${outcome.nextUnrest} seviyesine yükseldi.${exposedSuffix}`;

    const nextNewsEvents =
      outcome.mode === 'UPRISING' || outcome.exposed
        ? prependNews(
            newsEvents,
            tick,
            gameMode,
            headline,
            body,
            outcome.mode === 'UPRISING' ? 'WAR' : 'REFORM'
          )
        : newsEvents;

    return {
      nations: nextNations,
      territories: nextTerritories,
      ...(outcome.exposed ? { relations: nextRelations } : {}),
      newsEvents: nextNewsEvents,
      soundCue: outcome.mode === 'UPRISING' ? 'warDrum' : 'click',
      toast: body,
    };
  }

  return null;
}
