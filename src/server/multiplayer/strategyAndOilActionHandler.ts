import type {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  UnitTemplateCategory,
  WorldNewsEvent,
} from '../../types/game';
import type { OnlineGameAction } from '../../multiplayer/protocol';
import {
  createCustomUnitTemplate,
  deleteUnitTemplateSafe,
  setDefaultUnitTemplate,
  upgradeUnitTemplateInPlace,
} from '../../engine/unitTemplates';
import {
  cancelQueuedArmyRecruitmentDomain,
  cancelQueuedNavalConstructionDomain,
  recruitFromTemplateDomain,
} from '../../engine/actions/recruitment/templateRecruitmentActions';
import {
  recruitBatchTemplatesDomain,
  type CustomBatchRecruitScope,
} from '../../engine/actions/recruitment/batchTemplateRecruitmentActions';
import {
  cancelMonthlyOilTradeDeal,
  createMonthlyOilTradeDeal,
  executeOneTimeOilPurchase,
  getOilRelationKey,
} from '../../engine/oilEconomyAndTrade';
import { computeNationFactoryProduction } from '../../engine/militaryFactoryEconomy';
import type { RoomRecord } from './roomTypes';

export interface OnlinePatchApplier {
  (patch: {
    nations?: Record<string, Nation>;
    territories?: Record<string, Territory>;
    relations?: Record<string, DiplomaticRelation>;
    wars?: ActiveWar[];
    battles?: ActiveBattle[];
    movements?: ArmyMovement[];
    seaArmies?: SeaArmy[];
    navalFleets?: NavalFleet[];
    newsEvents?: WorldNewsEvent[];
    toastMessage?: string;
    toast?: string;
  }): void;
}

const VALID_TEMPLATE_CATEGORIES = new Set<UnitTemplateCategory>([
  'infantry',
  'tank',
  'naval',
]);

const VALID_BATCH_SCOPES = new Set<CustomBatchRecruitScope>([
  'SINGLE_CITY',
  'BARRACKS',
  'ALL',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeId(value: unknown, maxLen = 96): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && value.length <= maxLen && !FORBIDDEN_KEYS.has(value);
}

function sanitizeSlotsRecord(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 8) return null;
  const clean: Record<string, string> = {};
  for (const [key, val] of entries) {
    if (!isSafeId(key, 32) || !isSafeId(val, 64)) return null;
    clean[key] = val;
  }
  return clean;
}

function sanitizeTemplateCounts(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 16) return null;
  const clean: Record<string, number> = {};
  for (const [tplId, rawCount] of entries) {
    if (!isSafeId(tplId, 96)) continue;
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count <= 0) continue;
    clean[tplId] = Math.max(1, Math.min(50, Math.floor(count)));
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

function computeSellerMonthlyOilProduction(
  sellerNationId: string,
  territories: Record<string, Territory>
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

/**
 * Authoritative server handler for Unit Designer, Custom Template Recruitment,
 * Queue Cancellations, and Oil Trade commands in online multiplayer rooms.
 * Returns `{ handled: false }` if the action belongs to the main dispatcher.
 */
export function handleStrategyAndOilOnlineAction(params: {
  room: RoomRecord;
  playerNationId: string;
  action: OnlineGameAction;
  applyPatch: OnlinePatchApplier;
}): { handled: boolean; error?: string } {
  const { room, playerNationId, action, applyPatch } = params;
  const w = room.world;
  if (!w) return { handled: false };

  switch (action.type) {
    case 'CREATE_UNIT_TEMPLATE': {
      const player = w.nations[playerNationId];
      if (!player) return { handled: true, error: 'Aktif devlet bulunamadı.' };
      if (!VALID_TEMPLATE_CATEGORIES.has(action.category)) {
        return { handled: true, error: 'Geçersiz birim kategorisi.' };
      }
      const cleanSlots = sanitizeSlotsRecord(action.slots);
      if (!cleanSlots) {
        return { handled: true, error: 'Geçersiz donanım seçimi.' };
      }
      const res = createCustomUnitTemplate({
        nation: player,
        category: action.category,
        name: typeof action.name === 'string' ? action.name.slice(0, 48) : '',
        slots: cleanSlots,
        iconKey: isSafeId(action.iconKey, 64) ? action.iconKey : undefined,
        setAsDefault: Boolean(action.setAsDefault),
        gameMode: room.gameMode,
        tick: w.tick,
      });
      if (!res.ok || !res.template) {
        return { handled: true, error: res.errorMessage || 'Birim tasarımı oluşturulamadı.' };
      }
      applyPatch({
        nations: {
          ...w.nations,
          [playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Yeni birim tasarımı oluşturuldu: ${res.template.name}`,
      });
      return { handled: true };
    }

    case 'UPGRADE_UNIT_TEMPLATE': {
      const player = w.nations[playerNationId];
      if (!player) return { handled: true, error: 'Aktif devlet bulunamadı.' };
      if (!isSafeId(action.templateId)) {
        return { handled: true, error: 'Geçersiz birim tasarım kimliği.' };
      }
      const cleanSlots = sanitizeSlotsRecord(action.slots);
      if (!cleanSlots) {
        return { handled: true, error: 'Geçersiz donanım seçimi.' };
      }
      const res = upgradeUnitTemplateInPlace({
        nation: player,
        templateId: action.templateId,
        name: typeof action.name === 'string' ? action.name.slice(0, 48) : undefined,
        slots: cleanSlots,
        iconKey: isSafeId(action.iconKey, 64) ? action.iconKey : undefined,
        setAsDefault:
          typeof action.setAsDefault === 'boolean' ? action.setAsDefault : undefined,
        gameMode: room.gameMode,
        tick: w.tick,
      });
      if (!res.ok || !res.template) {
        return { handled: true, error: res.errorMessage || 'Birim tasarımı güncellenemedi.' };
      }
      applyPatch({
        nations: {
          ...w.nations,
          [playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Birim tasarımı güncellendi: ${res.template.name} (v${res.template.version})`,
      });
      return { handled: true };
    }

    case 'SET_DEFAULT_UNIT_TEMPLATE': {
      const player = w.nations[playerNationId];
      if (!player) return { handled: true, error: 'Aktif devlet bulunamadı.' };
      if (!isSafeId(action.templateId)) {
        return { handled: true, error: 'Geçersiz birim tasarım kimliği.' };
      }
      const res = setDefaultUnitTemplate({
        nation: player,
        templateId: action.templateId,
        gameMode: room.gameMode,
      });
      if (!res.ok || !res.template) {
        return { handled: true, error: res.errorMessage || 'Varsayılan birim güncellenemedi.' };
      }
      applyPatch({
        nations: {
          ...w.nations,
          [playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Varsayılan birim güncellendi: ${res.template.name}`,
      });
      return { handled: true };
    }

    case 'DELETE_UNIT_TEMPLATE': {
      const player = w.nations[playerNationId];
      if (!player) return { handled: true, error: 'Aktif devlet bulunamadı.' };
      if (!isSafeId(action.templateId)) {
        return { handled: true, error: 'Geçersiz birim tasarım kimliği.' };
      }
      const res = deleteUnitTemplateSafe({
        nation: player,
        templateId: action.templateId,
        gameMode: room.gameMode,
      });
      if (!res.ok) {
        return { handled: true, error: res.errorMessage || 'Birim tasarımı silinemedi.' };
      }
      applyPatch({
        nations: {
          ...w.nations,
          [playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: 'Birim tasarımı güvenli şekilde silindi.',
      });
      return { handled: true };
    }

    case 'RECRUIT_FROM_TEMPLATE': {
      if (!isSafeId(action.territoryId) || !isSafeId(action.templateId)) {
        return { handled: true, error: 'Geçersiz asker basma isteği.' };
      }
      const safeBatches = Number.isFinite(action.batches)
        ? Math.max(1, Math.min(25, Math.floor(action.batches!)))
        : 1;
      applyPatch(
        recruitFromTemplateDomain({
          territoryId: action.territoryId,
          templateId: action.templateId,
          batches: safeBatches,
          territories: w.territories,
          nations: w.nations,
          relations: w.relations,
          wars: w.wars,
          playerNationId,
          gameMode: room.gameMode,
          tick: w.tick,
        })
      );
      return { handled: true };
    }

    case 'RECRUIT_BATCH_TEMPLATES': {
      const safeCounts = sanitizeTemplateCounts(action.templateCounts);
      if (!safeCounts) {
        return { handled: true, error: 'Geçersiz toplu seferberlik listesi.' };
      }
      const safeScope: CustomBatchRecruitScope = VALID_BATCH_SCOPES.has(action.scope)
        ? action.scope
        : 'SINGLE_CITY';
      applyPatch(
        recruitBatchTemplatesDomain({
          templateCounts: safeCounts,
          scope: safeScope,
          targetTerritoryId: isSafeId(action.targetTerritoryId)
            ? action.targetTerritoryId
            : undefined,
          spawnTerritoryId: isSafeId(action.spawnTerritoryId)
            ? action.spawnTerritoryId
            : undefined,
          capToAffordable: Boolean(action.capToAffordable),
          territories: w.territories,
          nations: w.nations,
          relations: w.relations,
          wars: w.wars,
          playerNationId,
          gameMode: room.gameMode,
          tick: w.tick,
        })
      );
      return { handled: true };
    }

    case 'CANCEL_QUEUED_ARMY_RECRUITMENT': {
      if (!isSafeId(action.territoryId) || !isSafeId(action.queueItemId)) {
        return { handled: true, error: 'Geçersiz eğitim kuyruğu iptal isteği.' };
      }
      applyPatch(
        cancelQueuedArmyRecruitmentDomain({
          territoryId: action.territoryId,
          queueItemId: action.queueItemId,
          territories: w.territories,
          nations: w.nations,
          relations: w.relations,
          wars: w.wars,
          playerNationId,
          gameMode: room.gameMode,
        })
      );
      return { handled: true };
    }

    case 'CANCEL_QUEUED_NAVAL_CONSTRUCTION': {
      if (!isSafeId(action.territoryId) || !isSafeId(action.queueItemId)) {
        return { handled: true, error: 'Geçersiz tersane iptal isteği.' };
      }
      applyPatch(
        cancelQueuedNavalConstructionDomain({
          territoryId: action.territoryId,
          queueItemId: action.queueItemId,
          territories: w.territories,
          nations: w.nations,
          relations: w.relations,
          wars: w.wars,
          playerNationId,
          gameMode: room.gameMode,
        })
      );
      return { handled: true };
    }

    case 'OIL_BULK_TRADE': {
      if (
        !isSafeId(action.sellerNationId) ||
        action.sellerNationId === playerNationId ||
        !Number.isFinite(action.requestedAmount) ||
        action.requestedAmount <= 0
      ) {
        return { handled: true, error: 'Geçersiz petrol ticaret talebi.' };
      }
      const buyer = w.nations[playerNationId];
      const seller = w.nations[action.sellerNationId];
      if (!buyer || !seller) {
        return { handled: true, error: 'Petrol ticareti için ülke bulunamadı.' };
      }
      const safeAmount = Math.max(1, Math.min(5000, Math.round(action.requestedAmount)));
      const sellerMonthlyProduction = computeSellerMonthlyOilProduction(
        seller.id,
        w.territories
      );
      const res = executeOneTimeOilPurchase({
        buyer,
        seller,
        requestedAmount: safeAmount,
        territories: w.territories,
        relations: w.relations,
        wars: w.wars,
        sellerMonthlyProduction,
      });
      if (!res.ok) {
        return { handled: true, error: res.reasonTr };
      }
      applyPatch({
        nations: {
          ...w.nations,
          [buyer.id]: res.buyerNation,
          [seller.id]: res.sellerNation,
        },
        toastMessage: res.reasonTr,
      });
      return { handled: true };
    }

    case 'OIL_MONTHLY_DEAL': {
      if (
        !isSafeId(action.sellerNationId) ||
        action.sellerNationId === playerNationId ||
        !Number.isFinite(action.monthlyAmount) ||
        action.monthlyAmount <= 0
      ) {
        return { handled: true, error: 'Geçersiz aylık petrol anlaşması.' };
      }
      const buyer = w.nations[playerNationId];
      const seller = w.nations[action.sellerNationId];
      if (!buyer || !seller) {
        return { handled: true, error: 'Petrol anlaşması için ülke bulunamadı.' };
      }
      const safeMonthly = Math.max(1, Math.min(500, Math.round(action.monthlyAmount)));
      const sellerMonthlyProduction = computeSellerMonthlyOilProduction(
        seller.id,
        w.territories
      );
      const res = createMonthlyOilTradeDeal({
        buyer,
        seller,
        monthlyAmount: safeMonthly,
        territories: w.territories,
        relations: w.relations,
        wars: w.wars,
        tick: w.tick,
        sellerMonthlyProduction,
      });
      if (!res.ok || !res.relationKey || !res.relation) {
        return { handled: true, error: res.reasonTr };
      }
      applyPatch({
        relations: {
          ...w.relations,
          [res.relationKey]: res.relation,
        },
        toastMessage: res.reasonTr,
      });
      return { handled: true };
    }

    case 'OIL_CANCEL_DEAL': {
      if (
        !isSafeId(action.counterpartyNationId) ||
        action.counterpartyNationId === playerNationId
      ) {
        return { handled: true, error: 'Geçersiz petrol anlaşması iptal isteği.' };
      }
      const key = getOilRelationKey(playerNationId, action.counterpartyNationId);
      const nextRels = cancelMonthlyOilTradeDeal(
        w.relations,
        playerNationId,
        action.counterpartyNationId
      );
      if (nextRels[key] !== w.relations[key]) {
        applyPatch({
          relations: nextRels,
          toastMessage: 'Aylık petrol ticareti anlaşması iptal edildi.',
        });
      }
      return { handled: true };
    }

    default:
      return { handled: false };
  }
}
