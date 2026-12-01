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
  formEmpireDomain,
  investInCapitalDevelopmentDomain,
  investInJusticePalaceDomain,
  investInLogisticsMobilizationDomain,
  investInMilitaryAcademyDomain,
  investInProvinceEconomyDomain,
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

  upgradeBuilding: (territoryId, building) =>
    set((s) =>
      upgradeBuildingDomain({
        territoryId,
        building,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      })
    ),

  investSpecialtyProduction: (territoryIds, specialtyId) =>
    set((s) =>
      investSpecialtyProductionDomain({
        territoryIds,
        specialtyId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  assimilateTerritory: (territoryId) =>
    set((s) =>
      assimilateTerritoryDomain({
        territoryId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  batchAssimilate: () =>
    set((s) =>
      batchAssimilateDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  batchStabilityFestival: () =>
    set((s) =>
      batchStabilityFestivalDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  batchUpgradeBuilding: (building, territoryIds) =>
    set((s) =>
      batchUpgradeBuildingDomain({
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
        building,
        territoryIds,
        gameMode: s.gameMode,
      })
    ),

  startMissionary: (territoryId) =>
    set((s) =>
      startMissionaryDomain({
        territoryId,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  formEmpire: (empireId) =>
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
    }),

  updateTaxRate: (newRate) =>
    set((s) => ({
      nations: {
        ...s.nations,
        [s.playerNationId]: {
          ...s.nations[s.playerNationId],
          taxRate: newRate,
        },
      },
    })),

  updateBudget: (key, value) =>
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
    })),

  centralBankIntervention: () => {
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

  changeIdeology: (newIdeology) =>
    set((s) =>
      changeIdeologyDomain({
        newIdeology,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  startResearch: (techId) =>
    set((s) =>
      startResearchDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    ),

  startResearchRoute: (techId) =>
    set((s) =>
      startResearchRouteDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    ),

  clearResearchQueue: () =>
    set((s) =>
      clearResearchQueueDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  cancelResearch: () =>
    set((s) =>
      cancelResearchDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  toggleAutoResearch: () =>
    set((s) =>
      toggleAutoResearchDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    ),

  unlockTech: (techId) =>
    set((s) =>
      unlockTechDomain({
        techId,
        nations: s.nations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
        tick: s.tick,
      })
    ),

  upgradeTechAdvantage: (advantageId) =>
    set((s) =>
      upgradeTechAdvantageDomain({
        advantageId,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  unlockCivilizationLegacy: (legacyId) =>
    set((s) =>
      unlockCivilizationLegacyDomain({
        legacyId,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  investInProvinceEconomy: (territoryId) =>
    set((s) =>
      investInProvinceEconomyDomain({
        territoryId: territoryId || s.selectedTerritoryId || undefined,
        territories: s.territories,
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  upgradeNationalTaxInfrastructure: () =>
    set((s) =>
      upgradeNationalTaxInfrastructureDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  investInResearchAcademy: () =>
    set((s) =>
      investInResearchAcademyDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  investInMilitaryAcademy: () =>
    set((s) =>
      investInMilitaryAcademyDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  investInLogisticsMobilization: () =>
    set((s) =>
      investInLogisticsMobilizationDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
      })
    ),

  investInCapitalDevelopment: () =>
    set((s) =>
      investInCapitalDevelopmentDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
      })
    ),

  investInJusticePalace: () =>
    set((s) =>
      investInJusticePalaceDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
      })
    ),

  enactReform: (reformId) =>
    set((s) =>
      enactReformDomain({
        reformId,
        nations: s.nations,
        relations: s.relations,
        playerNationId: s.playerNationId,
        gameMode: s.gameMode,
      })
    ),

  hireCourtAdvisor: (advisor) =>
    set((s) =>
      hireCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        advisor,
      })
    ),

  promoteCourtAdvisor: (slot) =>
    set((s) =>
      promoteCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        slot,
      })
    ),

  dismissCourtAdvisor: (slot) =>
    set((s) =>
      dismissCourtAdvisorDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        slot,
      })
    ),

  setBattleDoctrine: (doctrineId) =>
    set((s) =>
      setBattleDoctrineDomain({
        nations: s.nations,
        playerNationId: s.playerNationId,
        doctrineId,
      })
    ),

  changeStateReligion: (newReligion) =>
    set((s) =>
      changeStateReligionDomain({
        nations: s.nations,
        territories: s.territories,
        playerNationId: s.playerNationId,
        newReligion,
      })
    ),
});
