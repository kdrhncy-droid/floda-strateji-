import type {
  StraitNationAccessRule,
  StraitPolicyMode,
  VassalAutonomyLevel,
  VassalTributeRate,
} from '../../types/economy';
import type { RefugeePolicy, UnitTemplateCategory } from '../../types/game';
import {
  createCustomUnitTemplate,
  deleteUnitTemplateSafe,
  setDefaultUnitTemplate,
  upgradeUnitTemplateInPlace,
} from '../../engine/unitTemplates';
import { relocateCapitalDomain } from '../../engine/capitalRelocationEngine';
import {
  pacifyVassalDomain,
  releaseVassalDomain,
  setVassalPolicyDomain,
} from '../../engine/vassalGovernanceEngine';
import {
  requestStraitPassageDomain,
  setStraitNationAccessDomain,
  setStraitPolicyDomain,
} from '../../engine/straitPolicyEngine';
import { retaliateStraitBlockDomain } from '../../engine/straitDiplomacyActions';
import { orderNavalFleetMoveDomain } from '../../engine/actions/navalFleetActions';
import {
  cancelTradeConcessionDomain,
  executeTradeConcessionOfferDomain,
} from '../../engine/economy/tradeConcessionEngine';
import { deployOneClickFrontlineDomain } from '../../engine/frontlineAssignmentEngine';
import {
  assignAdmiralToFleetDomain,
  hireNavalAdmiralDomain,
} from '../../engine/admiralEngine';
import { REFUGEE_POLICY_META } from '../../engine/refugeeFlowEngine';
import { formatGameDate } from '../../engine/simulationEngine';
import { playEmpireSoundCue } from '../playDomainSoundCue';
import { sound } from '../../utils/soundEngine';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import type { GameStoreSlice, GameStoreState } from '../storeTypes';

type StrategySystemsSliceKeys =
  | 'pendingStraitTransit'
  | 'showFocusTreeModal'
  | 'setShowFocusTreeModal'
  | 'showUnitDesignerModal'
  | 'unitDesignerInitialCategory'
  | 'openUnitDesignerModal'
  | 'closeUnitDesignerModal'
  | 'createPlayerUnitTemplate'
  | 'upgradePlayerUnitTemplate'
  | 'setDefaultPlayerUnitTemplate'
  | 'deletePlayerUnitTemplate'
  | 'relocateCapital'
  | 'setVassalPolicy'
  | 'pacifyVassal'
  | 'releaseVassal'
  | 'setStraitPolicy'
  | 'setStraitNationAccess'
  | 'requestStraitPassage'
  | 'retaliateStraitBlock'
  | 'confirmPendingStraitTransit'
  | 'dismissPendingStraitTransit'
  | 'proposeTradeConcession'
  | 'cancelTradeConcession'
  | 'deployOneClickFrontline'
  | 'hireNavalAdmiral'
  | 'assignAdmiralToFleet'
  | 'setRefugeePolicy';

export const createStrategySystemsSlice: GameStoreSlice<
  Pick<GameStoreState, StrategySystemsSliceKeys>
> = (set) => ({
  pendingStraitTransit: null,
  showFocusTreeModal: false,
  setShowFocusTreeModal: (open) => set({ showFocusTreeModal: open }),
  showUnitDesignerModal: false,
  unitDesignerInitialCategory: 'infantry',
  openUnitDesignerModal: (category?: UnitTemplateCategory) =>
    set((s) => ({
      showUnitDesignerModal: true,
      unitDesignerInitialCategory: category ?? s.unitDesignerInitialCategory ?? 'infantry',
    })),
  closeUnitDesignerModal: () => set({ showUnitDesignerModal: false }),

  createPlayerUnitTemplate: (params) => {
    let outcome: { ok: boolean; errorMessage?: string; templateId?: string } = {
      ok: false,
      errorMessage: 'Aktif devlet bulunamadı.',
    };
    set((s) => {
      const player = s.nations[s.playerNationId];
      if (!player) return {};
      const res = createCustomUnitTemplate({
        nation: player,
        category: params.category,
        name: params.name,
        slots: params.slots,
        iconKey: params.iconKey,
        setAsDefault: params.setAsDefault,
        gameMode: s.gameMode,
        tick: s.tick,
      });
      if (!res.ok || !res.template) {
        sound.playDeny();
        outcome = { ok: false, errorMessage: res.errorMessage };
        return res.errorMessage ? { toastMessage: res.errorMessage } : {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'CREATE_UNIT_TEMPLATE',
          category: params.category,
          name: params.name,
          slots: params.slots,
          iconKey: params.iconKey,
          setAsDefault: params.setAsDefault,
        })
      ) {
        playEmpireSoundCue('build');
        outcome = { ok: true, templateId: res.template.id };
        return {};
      }
      playEmpireSoundCue('build');
      outcome = { ok: true, templateId: res.template.id };
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Yeni birim tasarımı oluşturuldu: ${res.template.name}`,
      };
    });
    return outcome;
  },

  upgradePlayerUnitTemplate: (params) => {
    let outcome: { ok: boolean; errorMessage?: string } = {
      ok: false,
      errorMessage: 'Aktif devlet bulunamadı.',
    };
    set((s) => {
      const player = s.nations[s.playerNationId];
      if (!player) return {};
      const res = upgradeUnitTemplateInPlace({
        nation: player,
        templateId: params.templateId,
        name: params.name,
        slots: params.slots,
        iconKey: params.iconKey,
        setAsDefault: params.setAsDefault,
        gameMode: s.gameMode,
        tick: s.tick,
      });
      if (!res.ok || !res.template) {
        sound.playDeny();
        outcome = { ok: false, errorMessage: res.errorMessage };
        return res.errorMessage ? { toastMessage: res.errorMessage } : {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'UPGRADE_UNIT_TEMPLATE',
          templateId: params.templateId,
          name: params.name,
          slots: params.slots,
          iconKey: params.iconKey,
          setAsDefault: params.setAsDefault,
        })
      ) {
        playEmpireSoundCue('build');
        outcome = { ok: true };
        return {};
      }
      playEmpireSoundCue('build');
      outcome = { ok: true };
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Birim tasarımı güncellendi: ${res.template.name} (v${res.template.version})`,
      };
    });
    return outcome;
  },

  setDefaultPlayerUnitTemplate: (templateId) => {
    let outcome: { ok: boolean; errorMessage?: string } = {
      ok: false,
      errorMessage: 'Aktif devlet bulunamadı.',
    };
    set((s) => {
      const player = s.nations[s.playerNationId];
      if (!player) return {};
      const res = setDefaultUnitTemplate({
        nation: player,
        templateId,
        gameMode: s.gameMode,
      });
      if (!res.ok || !res.template) {
        sound.playDeny();
        outcome = { ok: false, errorMessage: res.errorMessage };
        return res.errorMessage ? { toastMessage: res.errorMessage } : {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'SET_DEFAULT_UNIT_TEMPLATE',
          templateId,
        })
      ) {
        sound.playClick();
        outcome = { ok: true };
        return {};
      }
      sound.playClick();
      outcome = { ok: true };
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: `Varsayılan birim güncellendi: ${res.template.name}`,
      };
    });
    return outcome;
  },

  deletePlayerUnitTemplate: (templateId) => {
    let outcome: { ok: boolean; errorMessage?: string } = {
      ok: false,
      errorMessage: 'Aktif devlet bulunamadı.',
    };
    set((s) => {
      const player = s.nations[s.playerNationId];
      if (!player) return {};
      const res = deleteUnitTemplateSafe({
        nation: player,
        templateId,
        gameMode: s.gameMode,
      });
      if (!res.ok) {
        sound.playDeny();
        outcome = { ok: false, errorMessage: res.errorMessage };
        return res.errorMessage ? { toastMessage: res.errorMessage } : {};
      }
      if (
        tryDispatchOnlineAction({
          type: 'DELETE_UNIT_TEMPLATE',
          templateId,
        })
      ) {
        sound.playClick();
        outcome = { ok: true };
        return {};
      }
      sound.playClick();
      outcome = { ok: true };
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...player,
            unitTemplates: res.templates,
          },
        },
        toastMessage: 'Birim tasarımı güvenli şekilde silindi.',
      };
    });
    return outcome;
  },
  relocateCapital: (territoryId) =>
    set((s) => {
      const res = relocateCapitalDomain({
        nationId: s.playerNationId,
        targetTerritoryId: territoryId,
        nations: s.nations,
        territories: s.territories,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.territories ? { territories: res.territories } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setVassalPolicy: (
    vassalId: string,
    policy: { tributeRate?: VassalTributeRate; autonomy?: VassalAutonomyLevel }
  ) =>
    set((s) => {
      const res = setVassalPolicyDomain({
        overlordId: s.playerNationId,
        vassalId,
        tributeRate: policy.tributeRate,
        autonomy: policy.autonomy,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        currentTick: s.tick,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        toastMessage: res.toast,
      };
    }),

  pacifyVassal: (vassalId) =>
    set((s) => {
      const res = pacifyVassalDomain({
        overlordId: s.playerNationId,
        vassalId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        currentTick: s.tick,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  releaseVassal: (vassalId) =>
    set((s) => {
      const res = releaseVassalDomain({
        overlordId: s.playerNationId,
        vassalId,
        nations: s.nations,
        relations: s.relations,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setStraitPolicy: (straitId: string, policy: StraitPolicyMode) =>
    set((s) => {
      const res = setStraitPolicyDomain({
        nationId: s.playerNationId,
        straitId,
        policy,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  setStraitNationAccess: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) =>
    set((s) => {
      const res = setStraitNationAccessDomain({
        nationId: s.playerNationId,
        straitId,
        targetNationId,
        decision,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  requestStraitPassage: (straitId: string) =>
    set((s) => {
      const res = requestStraitPassageDomain({
        requesterId: s.playerNationId,
        straitId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  retaliateStraitBlock: (straitId: string) =>
    set((s) => {
      const res = retaliateStraitBlockDomain({
        nationId: s.playerNationId,
        straitId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        warJustifications: s.warJustifications,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        gameMode: s.gameMode,
      });
      if (res.soundCue === 'error') sound.playClick();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.warJustifications ? { warJustifications: res.warJustifications } : {}),
        ...(res.activeCasusBelliJustificationId
          ? { activeCasusBelliJustificationId: res.activeCasusBelliJustificationId }
          : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    }),

  confirmPendingStraitTransit: () =>
    set((s) => {
      const pending = s.pendingStraitTransit;
      if (!pending) return {};
      const patch = orderNavalFleetMoveDomain({
        fleetId: pending.fleetId,
        targetCoords: pending.targetCoords,
        isTargetLand: pending.isTargetLand,
        targetTerritoryId: pending.targetTerritoryId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        navalFleets: s.navalFleets,
        navalBattles: s.navalBattles,
        tick: s.tick,
        playerNationId: s.playerNationId,
        speed: s.speed,
        requireTransitConfirmation: false,
      });
      if (patch.navalFleets) {
        sound.playNavalHorn();
      } else {
        sound.playClick();
      }
      return {
        ...patch,
        pendingStraitTransit: null,
      };
    }),

  dismissPendingStraitTransit: () => set({ pendingStraitTransit: null }),

  proposeTradeConcession: (params) => {
    let accepted = false;
    set((s) => {
      const res = executeTradeConcessionOfferDomain({
        ...params,
        playerNationId: s.playerNationId,
        nations: s.nations,
        territories: s.territories,
        relations: s.relations,
        wars: s.wars,
        newsEvents: s.newsEvents,
        currentTick: s.tick,
        dateStr: formatGameDate(s.tick, s.gameMode),
      });
      accepted = res.accepted;
      if (res.soundCue === 'error') sound.playDeny();
      else playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
        toastMessage: res.toast,
      };
    });
    return accepted;
  },

  cancelTradeConcession: (concessionId) =>
    set((s) => {
      const res = cancelTradeConcessionDomain({
        concessionId,
        playerNationId: s.playerNationId,
        nations: s.nations,
        relations: s.relations,
      });
      if (res.soundCue === 'error') sound.playDeny();
      else playEmpireSoundCue(res.soundCue);
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        ...(res.relations ? { relations: res.relations } : {}),
        toastMessage: res.toast,
      };
    }),

  deployOneClickFrontline: (targetEnemyNationId = null) =>
    set((s) => {
      const res = deployOneClickFrontlineDomain({
        playerNationId: s.playerNationId,
        targetEnemyNationId,
        territories: s.territories,
        nations: s.nations,
        relations: s.relations,
        wars: s.wars,
        battles: s.battles,
        movements: s.movements,
        navalFleets: s.navalFleets,
        speed: s.speed,
      });
      if (res.dispatchedMovements > 0) {
        playEmpireSoundCue('march');
      } else {
        sound.playClick();
      }
      const nextNews =
        res.dispatchedMovements > 0
          ? [
              {
                id: `news_frontline_${s.tick}_${Date.now()}`,
                tick: s.tick,
                dateStr: formatGameDate(s.tick, s.gameMode),
                title: `Cephe Hattı Kuruldu: ${res.targetLabel}`,
                description: `${res.dispatchedMovements} kolordu (${res.dispatchedTroops.toLocaleString('tr-TR')} asker) ${res.borderProvinceCount} sınır vilayetine sevk edildi.`,
                type: 'WAR' as const,
              },
              ...s.newsEvents,
            ].slice(0, 80)
          : s.newsEvents;
      return {
        ...(res.patch.territories ? { territories: res.patch.territories } : {}),
        ...(res.patch.movements ? { movements: res.patch.movements } : {}),
        newsEvents: nextNews,
        toastMessage: res.patch.toastMessage ?? null,
      };
    }),

  hireNavalAdmiral: (admiralId) =>
    set((s) => {
      const res = hireNavalAdmiralDomain({
        nationId: s.playerNationId,
        admiralId,
        nations: s.nations,
        gameMode: s.gameMode,
        currentTick: s.tick,
      });
      if (res.soundCue === 'deny') sound.playDeny();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      const nextNews = res.hiredAdmiral
        ? [
            {
              id: `news_admiral_${res.hiredAdmiral.id}_${s.tick}`,
              tick: s.tick,
              dateStr: formatGameDate(s.tick, s.gameMode),
              title: `Yeni Amiral Atandı: ${res.hiredAdmiral.name}`,
              description: `${res.hiredAdmiral.name} (${res.hiredAdmiral.title}) donanma komuta kadrosuna katıldı (+%${res.hiredAdmiral.attackBonusPct} Saldırı, +%${res.hiredAdmiral.speedBonusPct} Hız).`,
              type: 'REFORM' as const,
            },
            ...s.newsEvents,
          ].slice(0, 80)
        : s.newsEvents;
      return {
        ...(res.nations ? { nations: res.nations } : {}),
        newsEvents: nextNews,
        toastMessage: res.toast,
      };
    }),

  assignAdmiralToFleet: (fleetId, admiralId) =>
    set((s) => {
      const res = assignAdmiralToFleetDomain({
        nationId: s.playerNationId,
        fleetId,
        admiralId,
        nations: s.nations,
        navalFleets: s.navalFleets,
      });
      if (res.soundCue === 'deny') sound.playDeny();
      else if (res.soundCue) playEmpireSoundCue(res.soundCue);
      return {
        ...(res.navalFleets ? { navalFleets: res.navalFleets } : {}),
        toastMessage: res.toast,
      };
    }),

  setRefugeePolicy: (policy: RefugeePolicy) =>
    set((s) => {
      const player = s.nations[s.playerNationId];
      if (!player) return {};
      sound.playClick();
      const meta = REFUGEE_POLICY_META[policy];
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...player,
            refugeePolicy: policy,
          },
        },
        toastMessage: `Mülteci Politikası Güncellendi: ${meta.label}`,
      };
    }),
});
