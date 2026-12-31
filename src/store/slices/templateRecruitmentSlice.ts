import {
  cancelQueuedArmyRecruitmentDomain,
  cancelQueuedNavalConstructionDomain,
  recruitFromTemplateDomain,
} from '../../engine/actions/recruitment/templateRecruitmentActions';
import { recruitBatchTemplatesDomain } from '../../engine/actions/recruitment/batchTemplateRecruitmentActions';
import {
  cancelMonthlyOilTradeDeal,
  createMonthlyOilTradeDeal,
  executeOneTimeOilPurchase,
  getOilRelationKey,
} from '../../engine/oilEconomyAndTrade';
import { computeNationFactoryProduction } from '../../engine/militaryFactoryEconomy';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import { withSoundCue } from '../playDomainSoundCue';
import { sound } from '../../utils/soundEngine';
import { GameStoreSlice, GameStoreState } from '../storeTypes';

type TemplateRecruitmentSliceKeys =
  | 'recruitFromTemplate'
  | 'recruitBatchTemplates'
  | 'cancelQueuedArmyRecruitment'
  | 'cancelQueuedNavalConstruction'
  | 'buyOilBulkFromNation'
  | 'createMonthlyOilDealWithNation'
  | 'cancelMonthlyOilDealWithNation';

function computeSellerMonthlyOil(
  sellerNationId: string,
  territories: GameStoreState['territories']
): number {
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === sellerNationId && !t.rebelHeld && !t.isOccupied
  );
  const factory = computeNationFactoryProduction(sellerNationId, owned);
  const oilProvs = owned.filter(
    (t) => t.resource === 'PETROL' || t.resource === 'DOGALGAZ'
  ).length;
  return Math.max(1, Math.round(factory.oilMonthly + 2 + oilProvs * 4));
}

export const createTemplateRecruitmentSlice: GameStoreSlice<
  Pick<GameStoreState, TemplateRecruitmentSliceKeys>
> = (set, get) => ({
  recruitFromTemplate: (territoryId, templateId, batches = 1) => {
    if (
      tryDispatchOnlineAction({
        type: 'RECRUIT_FROM_TEMPLATE',
        territoryId,
        templateId,
        batches,
      })
    ) {
      sound.playClick();
      return;
    }
    set((s) => {
      const patch = withSoundCue(
        recruitFromTemplateDomain({
          territoryId,
          templateId,
          batches,
          territories: s.territories,
          nations: s.nations,
          relations: s.relations,
          wars: s.wars,
          playerNationId: s.playerNationId,
          gameMode: s.gameMode,
          tick: s.tick,
        })
      );
      return {
        ...patch,
        ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}),
      };
    });
  },

  recruitBatchTemplates: (params) => {
    const targetTerritoryId =
      params.targetTerritoryId || get().selectedTerritoryId || undefined;
    if (
      tryDispatchOnlineAction({
        type: 'RECRUIT_BATCH_TEMPLATES',
        templateCounts: params.templateCounts,
        scope: params.scope,
        targetTerritoryId,
        spawnTerritoryId: params.spawnTerritoryId,
        capToAffordable: params.capToAffordable,
      })
    ) {
      sound.playClick();
      return;
    }
    set((s) => {
      const patch = withSoundCue(
        recruitBatchTemplatesDomain({
          ...params,
          targetTerritoryId,
          territories: s.territories,
          nations: s.nations,
          relations: s.relations,
          wars: s.wars,
          playerNationId: s.playerNationId,
          gameMode: s.gameMode,
          tick: s.tick,
        })
      );
      return {
        ...patch,
        ...(patch.recruitFeedback ? { recentRecruitFeedback: patch.recruitFeedback } : {}),
      };
    });
  },

  cancelQueuedArmyRecruitment: (territoryId, queueItemId) => {
    if (
      tryDispatchOnlineAction({
        type: 'CANCEL_QUEUED_ARMY_RECRUITMENT',
        territoryId,
        queueItemId,
      })
    ) {
      sound.playClick();
      return;
    }
    set((s) =>
      withSoundCue(
        cancelQueuedArmyRecruitmentDomain({
          territoryId,
          queueItemId,
          territories: s.territories,
          nations: s.nations,
          relations: s.relations,
          wars: s.wars,
          playerNationId: s.playerNationId,
          gameMode: s.gameMode,
        })
      )
    );
  },

  cancelQueuedNavalConstruction: (territoryId, queueItemId) => {
    if (
      tryDispatchOnlineAction({
        type: 'CANCEL_QUEUED_NAVAL_CONSTRUCTION',
        territoryId,
        queueItemId,
      })
    ) {
      sound.playClick();
      return;
    }
    set((s) =>
      withSoundCue(
        cancelQueuedNavalConstructionDomain({
          territoryId,
          queueItemId,
          territories: s.territories,
          nations: s.nations,
          relations: s.relations,
          wars: s.wars,
          playerNationId: s.playerNationId,
          gameMode: s.gameMode,
        })
      )
    );
  },

  buyOilBulkFromNation: (sellerNationId, requestedAmount) => {
    let result = { ok: false, reasonTr: 'Petrol ticareti için ülke bulunamadı.' };
    set((s) => {
      const buyer = s.nations[s.playerNationId];
      const seller = s.nations[sellerNationId];
      if (!buyer || !seller) return {};
      const sellerMonthlyProduction = computeSellerMonthlyOil(seller.id, s.territories);
      const res = executeOneTimeOilPurchase({
        buyer,
        seller,
        requestedAmount,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        sellerMonthlyProduction,
      });
      result = { ok: res.ok, reasonTr: res.reasonTr };
      if (!res.ok) {
        sound.playDeny();
        return {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'OIL_BULK_TRADE',
          sellerNationId,
          requestedAmount,
        })
      ) {
        sound.playClick();
        return {};
      }
      sound.playClick();
      return {
        nations: {
          ...s.nations,
          [buyer.id]: res.buyerNation,
          [seller.id]: res.sellerNation,
        },
        toastMessage: res.reasonTr,
      };
    });
    return result;
  },

  createMonthlyOilDealWithNation: (sellerNationId, monthlyAmount) => {
    let result = { ok: false, reasonTr: 'Petrol anlaşması için ülke bulunamadı.' };
    set((s) => {
      const buyer = s.nations[s.playerNationId];
      const seller = s.nations[sellerNationId];
      if (!buyer || !seller) return {};
      const sellerMonthlyProduction = computeSellerMonthlyOil(seller.id, s.territories);
      const res = createMonthlyOilTradeDeal({
        buyer,
        seller,
        monthlyAmount,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        tick: s.tick,
        sellerMonthlyProduction,
      });
      result = { ok: res.ok, reasonTr: res.reasonTr };
      if (!res.ok || !res.relationKey || !res.relation) {
        sound.playDeny();
        return {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'OIL_MONTHLY_DEAL',
          sellerNationId,
          monthlyAmount,
        })
      ) {
        sound.playClick();
        return {};
      }
      sound.playClick();
      return {
        relations: {
          ...s.relations,
          [res.relationKey]: res.relation,
        },
        toastMessage: res.reasonTr,
      };
    });
    return result;
  },

  cancelMonthlyOilDealWithNation: (counterpartyNationId) => {
    let result = { ok: false, reasonTr: 'Aktif petrol anlaşması bulunamadı.' };
    set((s) => {
      const key = getOilRelationKey(s.playerNationId, counterpartyNationId);
      const nextRels = cancelMonthlyOilTradeDeal(
        s.relations,
        s.playerNationId,
        counterpartyNationId
      );
      if (nextRels[key] === s.relations[key]) {
        return {};
      }
      result = {
        ok: true,
        reasonTr: 'Aylık petrol ticareti anlaşması iptal edildi.',
      };
      if (
        tryDispatchOnlineAction({
          type: 'OIL_CANCEL_DEAL',
          counterpartyNationId,
        })
      ) {
        sound.playClick();
        return {};
      }
      sound.playClick();
      return {
        relations: nextRels,
        toastMessage: result.reasonTr,
      };
    });
    return result;
  },
});
