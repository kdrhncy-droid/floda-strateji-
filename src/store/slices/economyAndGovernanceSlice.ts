import { formatGameDate } from '../../engine/simulationEngine';
import { pickEligibleCrisisEvent } from '../../engine/tickEngine';
import {
  assimilateTerritoryDomain,
  batchAssimilateDomain,
  batchStabilityFestivalDomain,
  batchUpgradeBuildingDomain,
  cancelResearchDomain,
  changeIdeologyDomain,
  clearResearchQueueDomain,
  enactReformDomain,
  formCivilizationDomain,
  formEmpireDomain,
  investInCapitalDevelopmentDomain,
  investInJusticePalaceDomain,
  investInLogisticsMobilizationDomain,
  investInMilitaryAcademyDomain,
  investInProvinceEconomyDomain,
  investInProvinceManpowerDomain,
  investInResearchAcademyDomain,
  investSpecialtyProductionDomain,
  resolveCrisisDomain,
  startMissionaryDomain,
  startResearchDomain,
  startResearchRouteDomain,
  toggleAutoResearchDomain,
  unlockCivilizationLegacyDomain,
  unlockTechDomain,
  upgradeBuildingDomain,
  upgradeNationalTaxInfrastructureDomain,
  upgradeTechAdvantageDomain,
} from '../../engine/empireAndArmyActions';
import { resolveSuccessionChoiceDomain } from '../../engine/dynastyAndSuccessionEngine';
import {
  changeStateReligionDomain,
  dismissCourtAdvisorDomain,
  hireCourtAdvisorDomain,
  promoteCourtAdvisorDomain,
  setBattleDoctrineDomain,
} from '../../engine/courtAdvisorsEngine';
import { recordTimelapseProgress } from '../../engine/timelapseEngine';
import { sound } from '../../utils/soundEngine';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import { GameStoreSlice, GameStoreState } from '../storeTypes';

type EconomyAndGovernanceSliceKeys =
  | 'activeCrisis'
  | 'activeSuccession'
  | 'resolveCrisis'
  | 'resolveSuccessionChoice'
  | 'triggerManualCabinetDecision'
  | 'upgradeBuilding'
  | 'investSpecialtyProduction'
  | 'assimilateTerritory'
  | 'batchAssimilate'
  | 'batchStabilityFestival'
  | 'batchUpgradeBuilding'
  | 'startMissionary'
  | 'formEmpire'
  | 'formCivilization'
  | 'updateTaxRate'
  | 'updateBudget'
  | 'centralBankIntervention'
  | 'issueWarBonds'
  | 'changeIdeology'
  | 'startResearch'
  | 'startResearchRoute'
  | 'clearResearchQueue'
  | 'cancelResearch'
  | 'toggleAutoResearch'
  | 'unlockTech'
  | 'upgradeTechAdvantage'
  | 'unlockCivilizationLegacy'
  | 'investInProvinceEconomy'
  | 'investInProvinceManpower'
  | 'upgradeNationalTaxInfrastructure'
  | 'investInResearchAcademy'
  | 'investInMilitaryAcademy'
  | 'investInLogisticsMobilization'
  | 'investInCapitalDevelopment'
  | 'investInJusticePalace'
  | 'enactReform'
  | 'hireCourtAdvisor'
  | 'promoteCourtAdvisor'
  | 'dismissCourtAdvisor'
  | 'setBattleDoctrine'
  | 'changeStateReligion';

export const createEconomyAndGovernanceSlice: GameStoreSlice<
  Pick<GameStoreState, EconomyAndGovernanceSliceKeys>
> = (set, get) => ({
  activeCrisis: null,
  activeSuccession: null,

  resolveCrisis: (option) => set((s) => resolveCrisisDomain({ ...s, option })),

  resolveSuccessionChoice: (option) =>
    set((s) =>
      resolveSuccessionChoiceDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        activeSuccession: s.activeSuccession,
        option,
        tick: s.tick,
        gameMode: s.gameMode,
        newsEvents: s.newsEvents,
        dateStr: formatGameDate(s.tick, s.gameMode),
      })
    ),

  triggerManualCabinetDecision: () =>
    set((s) => ({
      activeCrisis: pickEligibleCrisisEvent(s.gameMode),
      speed: 0,
    })),

  upgradeBuilding: (territoryId, building) => {
    if (
      tryDispatchOnlineAction({
        type: 'UPGRADE_BUILDING',
        territoryId,
        building,
      })
    ) {
      sound.playBuild();
      return;
    }
    set((s) =>
      upgradeBuildingDomain({
        territoryId,
        building,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      })
    );
  },

  investSpecialtyProduction: (territoryIds, specialtyId) => {
    if (
      tryDispatchOnlineAction({
        type: 'INVEST_SPECIALTY',
        territoryIds,
        specialtyId,
      })
    ) {
      sound.playBuild();
      return;
    }
    set((s) =>
      investSpecialtyProductionDomain({
        territoryIds,
        specialtyId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  assimilateTerritory: (territoryId) => {
    if (
      tryDispatchOnlineAction({
        type: 'ASSIMILATE_TERRITORY',
        territoryId,
      })
    ) {
      return;
    }
    set((s) =>
      assimilateTerritoryDomain({
        territoryId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  batchAssimilate: () => {
    if (tryDispatchOnlineAction({ type: 'BATCH_ASSIMILATE' })) return;
    set((s) =>
      batchAssimilateDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  batchStabilityFestival: () => {
    if (tryDispatchOnlineAction({ type: 'BATCH_STABILITY_FESTIVAL' })) return;
    set((s) =>
      batchStabilityFestivalDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  batchUpgradeBuilding: (building, territoryIds) => {
    if (
      tryDispatchOnlineAction({
        type: 'BATCH_UPGRADE_BUILDING',
        building,
        territoryIds,
      })
    ) {
      sound.playBuild();
      return;
    }
    set((s) =>
      batchUpgradeBuildingDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
        building,
        territoryIds,
        gameMode: s.gameMode,
      })
    );
  },

  startMissionary: (territoryId) => {
    if (tryDispatchOnlineAction({ type: 'START_MISSIONARY', territoryId })) {
      return;
    }
    set((s) =>
      startMissionaryDomain({
        territoryId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  formEmpire: (empireId) => {
    if (tryDispatchOnlineAction({ type: 'FORM_EMPIRE', empireId })) return;
    set((s) => {
      const patch = formEmpireDomain({
        empireId,
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
        tick: s.tick,
        gameMode: s.gameMode,
        newsEvents: s.newsEvents,
      });
      const nextNations = patch.nations || s.nations;
      const nextNews = patch.newsEvents || s.newsEvents;
      const nextTimelapse =
        patch.nations || patch.newsEvents
          ? recordTimelapseProgress(s.timelapse, {
              nextTick: s.tick,
              gameMode: s.gameMode,
              playerNationId: s.playerNationId,
              nations: nextNations,
              territories: s.territories,
              newsEvents: nextNews,
            })
          : s.timelapse;
      return {
        ...patch,
        timelapse: nextTimelapse,
      };
    });
  },

  formCivilization: (civId) => {
    set((s) => {
      const patch = formCivilizationDomain({
        civId,
        nations: s.nations,
        territories: s.territories,
        wars: s.wars,
        playerNationId: s.playerNationId,
        tick: s.tick,
        gameMode: s.gameMode,
        newsEvents: s.newsEvents,
      });
      const nextNations = patch.nations || s.nations;
      const nextTerritories = patch.territories || s.territories;
      const nextNews = patch.newsEvents || s.newsEvents;
      const nextTimelapse =
        patch.nations || patch.newsEvents
          ? recordTimelapseProgress(s.timelapse, {
              nextTick: s.tick,
              gameMode: s.gameMode,
              playerNationId: s.playerNationId,
              nations: nextNations,
              territories: nextTerritories,
              newsEvents: nextNews,
            })
          : s.timelapse;
      return {
        ...patch,
        mapHighlightTerritoryIds: patch.nations ? [] : s.mapHighlightTerritoryIds,
        mapHighlightLabel: patch.nations ? null : s.mapHighlightLabel,
        timelapse: nextTimelapse,
      };
    });
  },

  updateTaxRate: (newRate) => {
    if (tryDispatchOnlineAction({ type: 'UPDATE_TAX_RATE', rate: newRate })) {
      return;
    }
    set((s) => ({
      nations: {
        ...s.nations,
        [s.playerNationId]: {
          ...s.nations[s.playerNationId],
          taxRate: newRate,
        },
      },
    }));
  },

  updateBudget: (key, value) => {
    if (tryDispatchOnlineAction({ type: 'UPDATE_BUDGET', key, value })) {
      return;
    }
    set((s) => ({
      nations: {
        ...s.nations,
        [s.playerNationId]: {
          ...s.nations[s.playerNationId],
          budget: {
            ...s.nations[s.playerNationId].budget,
            [key]: value,
          },
        },
      },
    }));
  },

  centralBankIntervention: () => {
    if (tryDispatchOnlineAction({ type: 'CENTRAL_BANK_INTERVENTION' })) return;
    const { nations, playerNationId } = get();
    const p = nations[playerNationId];
    if (!p) return;
    if (p.inflation < 3.5) {
      set({
        toastMessage:
          'Enflasyon zaten kontrol altında (%3.5 altı)! Ek müdahaleye gerek yok.',
      });
      return;
    }
    if (p.treasury < 800) {
      set({ toastMessage: 'Enflasyon müdahalesi için 800 Altın gerekli.' });
      return;
    }
    sound.playCoin();
    set({
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          treasury: p.treasury - 800,
          inflation: Math.max(0.5, Number((p.inflation - 2.5).toFixed(2))),
          stability: Math.min(100, p.stability + 2),
        },
      },
      toastMessage:
        'Para Reformu & Sikke Tashihi uygulandı: Enflasyon -%2.5 düşürüldü (+2 İstikrar).',
    });
  },

  issueWarBonds: () => {
    if (tryDispatchOnlineAction({ type: 'ISSUE_WAR_BONDS' })) return;
    const { nations, playerNationId } = get();
    const p = nations[playerNationId];
    if (!p) return;
    if (p.inflation >= 24) {
      set({
        toastMessage:
          'Yüksek enflasyon (%24+) nedeniyle yeni borç tahvili ihraç edilemez! Önce enflasyonu düşürün.',
      });
      return;
    }
    if (p.stability < 35) {
      set({
        toastMessage:
          'Düşük devlet istikrarı (%35 altı) nedeniyle borçlanma yapılamaz!',
      });
      return;
    }
    sound.playCoin();
    set({
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          treasury: p.treasury + 850,
          inflation: Math.min(60, Number((p.inflation + 4.5).toFixed(2))),
          stability: Math.max(0, p.stability - 6),
        },
      },
      toastMessage:
        'Sefer Akçesi / Tahvil ihraç edildi: +850 Altın hazineye eklendi (+%4.5 Enflasyon, -6 İstikrar).',
    });
  },

  changeIdeology: (newIdeology) => {
    if (
      tryDispatchOnlineAction({
        type: 'CHANGE_IDEOLOGY',
        ideologyId: newIdeology,
      })
    ) {
      return;
    }
    set((s) =>
      changeIdeologyDomain({
        newIdeology,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  startResearch: (techId) => {
    if (tryDispatchOnlineAction({ type: 'START_RESEARCH', techId })) return;
    set((s) =>
      startResearchDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    );
  },

  startResearchRoute: (techId) => {
    if (tryDispatchOnlineAction({ type: 'START_RESEARCH_ROUTE', techId })) {
      return;
    }
    set((s) =>
      startResearchRouteDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    );
  },

  clearResearchQueue: () => {
    if (tryDispatchOnlineAction({ type: 'CLEAR_RESEARCH_QUEUE' })) return;
    set((s) =>
      clearResearchQueueDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  cancelResearch: () => {
    if (tryDispatchOnlineAction({ type: 'CANCEL_RESEARCH' })) return;
    set((s) =>
      cancelResearchDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  toggleAutoResearch: () => {
    if (tryDispatchOnlineAction({ type: 'TOGGLE_AUTO_RESEARCH' })) return;
    set((s) =>
      toggleAutoResearchDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    );
  },

  unlockTech: (techId) => {
    if (tryDispatchOnlineAction({ type: 'UNLOCK_TECH', techId })) return;
    set((s) =>
      unlockTechDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    );
  },

  upgradeTechAdvantage: (advantageId) => {
    if (
      tryDispatchOnlineAction({
        type: 'UPGRADE_TECH_ADVANTAGE',
        advantageId,
      })
    ) {
      return;
    }
    set((s) =>
      upgradeTechAdvantageDomain({
        advantageId,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  unlockCivilizationLegacy: (legacyId) => {
    if (tryDispatchOnlineAction({ type: 'UNLOCK_LEGACY', legacyId })) return;
    set((s) =>
      unlockCivilizationLegacyDomain({
        legacyId,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInProvinceEconomy: (territoryId) => {
    const cur = get();
    if (
      tryDispatchOnlineAction({
        type: 'INVEST_PROVINCE_ECONOMY',
        territoryId: territoryId || cur.selectedTerritoryId || undefined,
      })
    ) {
      sound.playCoin();
      return;
    }
    set((s) =>
      investInProvinceEconomyDomain({
        territoryId: territoryId || s.selectedTerritoryId || undefined,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInProvinceManpower: (territoryId) => {
    const cur = get();
    if (
      tryDispatchOnlineAction({
        type: 'INVEST_PROVINCE_MANPOWER',
        territoryId: territoryId || cur.selectedTerritoryId || undefined,
      })
    ) {
      sound.playCoin();
      return;
    }
    set((s) =>
      investInProvinceManpowerDomain({
        territoryId: territoryId || s.selectedTerritoryId || undefined,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  upgradeNationalTaxInfrastructure: () => {
    if (tryDispatchOnlineAction({ type: 'UPGRADE_TAX_INFRA' })) return;
    set((s) =>
      upgradeNationalTaxInfrastructureDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInResearchAcademy: () => {
    if (tryDispatchOnlineAction({ type: 'INVEST_RESEARCH_ACADEMY' })) return;
    set((s) =>
      investInResearchAcademyDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInMilitaryAcademy: () => {
    if (tryDispatchOnlineAction({ type: 'INVEST_MILITARY_ACADEMY' })) return;
    set((s) =>
      investInMilitaryAcademyDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInLogisticsMobilization: () => {
    if (tryDispatchOnlineAction({ type: 'INVEST_LOGISTICS' })) return;
    set((s) =>
      investInLogisticsMobilizationDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInCapitalDevelopment: () => {
    if (tryDispatchOnlineAction({ type: 'INVEST_CAPITAL' })) return;
    set((s) =>
      investInCapitalDevelopmentDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
      })
    );
  },

  investInJusticePalace: () => {
    if (tryDispatchOnlineAction({ type: 'INVEST_JUSTICE' })) return;
    set((s) =>
      investInJusticePalaceDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
      })
    );
  },

  enactReform: (reformId) => {
    if (tryDispatchOnlineAction({ type: 'ENACT_REFORM', reformId })) return;
    set((s) =>
      enactReformDomain({
        reformId,
        nations: s.nations,
        relations: s.relations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      })
    );
  },

  hireCourtAdvisor: (advisor) =>
    set((s) =>
      hireCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        advisor,
      })
    ),

  promoteCourtAdvisor: (slot) => {
    if (tryDispatchOnlineAction({ type: 'PROMOTE_ADVISOR', slot })) return;
    set((s) =>
      promoteCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        slot,
      })
    );
  },

  dismissCourtAdvisor: (slot) => {
    if (tryDispatchOnlineAction({ type: 'DISMISS_ADVISOR', slot })) return;
    set((s) =>
      dismissCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        slot,
      })
    );
  },

  setBattleDoctrine: (doctrineId) => {
    if (tryDispatchOnlineAction({ type: 'SET_BATTLE_DOCTRINE', doctrineId })) {
      return;
    }
    set((s) =>
      setBattleDoctrineDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        doctrineId,
      })
    );
  },

  changeStateReligion: (newReligion) => {
    if (
      tryDispatchOnlineAction({
        type: 'CHANGE_STATE_RELIGION',
        religionId: newReligion,
      })
    ) {
      return;
    }
    set((s) =>
      changeStateReligionDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
        newReligion,
      })
    );
  },
});
