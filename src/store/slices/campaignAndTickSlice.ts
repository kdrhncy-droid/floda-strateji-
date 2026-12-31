import {
  AnnualNewspaperEdition,
  BottomDrawerTab,
  DiplomaticRelation,
  GameModeId,
  GameScreenState,
  Nation,
  SpeedLevel,
} from '../../types/game';
import { generateAnnualNewspaperEdition } from '../../engine/annualNewspaperEngine';
import { getCommandersForMode } from '../../data/world2026Data';
import { initializeWorld2026 } from '../../engine/worldBuilder';
import { formatGameDate } from '../../engine/simulationEngine';
import {
  getMostRecentSaveRecord,
  hydrateSavedPayload,
  saveGameToSlot,
} from '../../services/saveManager';
import { loadGameSettings, saveGameSettings } from '../../services/settingsStorage';
import {
  computeGameTick,
  GameTickOutput,
} from '../../engine/tickEngine';
import {
  buildWorldBundleAsync,
  getOrBuildWorldBundleSync,
  hasCachedWorldBundle,
  seedWorldBundleCache,
} from '../../workers/worldWorkerClient';
import {
  computeGameTickInWorker,
  resetSimulationWorker,
} from '../../workers/simulationWorkerClient';
import { getClockSpeedProfile } from '../../engine/gameSettings';
import { getTechTreeForMode } from '../../data/world2026Data';
import { pickNextAutoResearchTech } from '../../engine/empireAndArmyActions';
import { seededHash } from '../../engine/aiAndRebellionEngine';
import {
  applyCampaignDifficultyToWorld,
  getCampaignDifficultyProfile,
  normalizeCampaignDifficulty,
} from '../../engine/campaignDifficulty';
import { computeTechResearchCost } from '../../engine/researchAndAdvantagesEngine';
import { music, resolveDynamicMoodTrack } from '../../services/musicEngine';
import { ensureAllNationsHaveRulers } from '../../engine/dynastyAndSuccessionEngine';
import { buildNotificationRelevanceContext, selectImportantTickToast } from '../../utils/notificationFilter';
import {
  buildLivePlaybackTimelapse,
  createInitialTimelapse,
  recordTimelapseProgress,
} from '../../engine/timelapseEngine';
import { sound } from '../../utils/soundEngine';
import { generateStartingNavalFleets } from '../../engine/navalFleetEngine';
import { tryDispatchOnlineAction } from '../../multiplayer/multiplayerBridge';
import {
  evaluateCampaignOutcome,
  GameStoreSlice,
  GameStoreState,
  generateWorldSeed,
} from '../storeTypes';
import {
  buildAnnualNewspaperTickPatch,
  buildScenarioIntroDescription,
  buildTickInputFromStoreState,
  canAdvanceSimulationState,
  hasStoreMutatedDuringWorkerTick,
} from './campaignTickHelpers';
import { applyCustomNationToWorldBundle } from '../../engine/world/customNationBuilder';
import { applyCommunityScenarioToBundle } from '../../engine/customScenarioEditorEngine';

const initialSettings = loadGameSettings();

const initialBundle = initializeWorld2026('EMPIRES_1440');
seedWorldBundleCache('EMPIRES_1440', initialBundle);
const initialNavalFleets = generateStartingNavalFleets(
  initialBundle.nations,
  initialBundle.territories,
  'EMPIRES_1440'
);
let scenarioSelectRequestSeq = 0;
let pendingScenarioMode: GameModeId | null = null;

type CampaignAndTickSliceKeys =
  | 'screenState'
  | 'gameMode'
  | 'campaignDifficulty'
  | 'playerNationId'
  | 'features'
  | 'nations'
  | 'territories'
  | 'relations'
  | 'wars'
  | 'worldSeed'
  | 'battles'
  | 'movements'
  | 'seaArmies'
  | 'navalFleets'
  | 'navalBattles'
  | 'newsEvents'
  | 'lastSeenNewsId'
  | 'tick'
  | 'hour'
  | 'speed'
  | 'mapMode'
  | 'activeTab'
  | 'selectedTerritoryId'
  | 'selectedArmyStackId'
  | 'selectedSeaArmyId'
  | 'selectedNavalFleetId'
  | 'mapHighlightTerritoryIds'
  | 'mapHighlightLabel'
  | 'armyOrderSourceId'
  | 'seaArmyOrderSourceId'
  | 'navalFleetOrderSourceId'
  | 'activeNavalBlockadeAlert'
  | 'activeBlockadeDamageNotice'
  | 'activeSupplyOverflowAlert'
  | 'activeEnemyWarJustificationAlert'
  | 'moveRatio'
  | 'soundEnabled'
  | 'settings'
  | 'toastMessage'
  | 'activeUnlockBanner'
  | 'economyCapWarning'
  | 'activeBattleOverviewTerritoryId'
  | 'activeWarModalId'
  | 'showNewsDrawer'
  | 'latestAnnualNewspaper'
  | 'unreadAnnualNewspapers'
  | 'viewingAnnualNewspapers'
  | 'showAnnualNewspaperModal'
  | 'showSystemModal'
  | 'campaignOutcome'
  | 'dismissedVictoryBanner'
  | 'timelapse'
  | 'setScreenState'
  | 'continueAfterVictory'
  | 'setSpeed'
  | 'togglePause'
  | 'setMapMode'
  | 'setActiveTab'
  | 'setSelectedTerritoryId'
  | 'setSelectedArmyStackId'
  | 'setSelectedSeaArmyId'
  | 'setSelectedNavalFleetId'
  | 'setArmyOrderSourceId'
  | 'setSeaArmyOrderSourceId'
  | 'setNavalFleetOrderSourceId'
  | 'dismissNavalBlockadeAlert'
  | 'dismissBlockadeDamageNotice'
  | 'dismissSupplyOverflowAlert'
  | 'dismissEnemyWarJustificationAlert'
  | 'setMoveRatio'
  | 'toggleSound'
  | 'updateSettings'
  | 'showToast'
  | 'dismissUnlockBanner'
  | 'dismissEconomyCapWarning'
  | 'setShowNewsDrawer'
  | 'openAnnualNewspaperModal'
  | 'closeAnnualNewspaperModal'
  | 'markNewsAsRead'
  | 'setShowSystemModal'
  | 'setActiveBattleOverviewTerritoryId'
  | 'setActiveWarModalId'
  | 'selectScenarioMode'
  | 'selectScenarioModeAsync'
  | 'setCampaignDifficulty'
  | 'selectPlayerNation'
  | 'startNewGame'
  | 'getLiveTimelapseSnapshot'
  | 'saveToSlot'
  | 'loadRecord'
  | 'loadMostRecentSave'
  | 'advanceGameTick'
  | 'advanceGameTickAsync'
  | 'selectTerritory'
  | 'selectTerritoryOnMap'
  | 'setMapHighlightTerritoryIds';



function commitTickOutputToStore(
  s: GameStoreState,
  out: GameTickOutput,
  set: (partial: Partial<GameStoreState>) => void
): void {
  sound.playTickCues(out.sounds, s.speed);
  // Foreign nation notifications (diplomatic offers, war justifications, crises,
  // successions, dictates, announcements) are intentionally silent on mobile/AoH3 parity.

  const hasPendingDictate = Boolean(
    out.triggeredEnemyPeaceDictate || s.pendingEnemyPeaceDictate
  );
  // Zafer/yenilgi kontrolü her tick yapılır. Eski kısa devre (territories/wars
  // referansı değişmediyse atla) yüzünden, fetih günün son saatinde tamamlanıp
  // sonraki tick'ler "sessiz" geçtiğinde zafer ekranı hiç açılmıyordu.
  // evaluateCampaignOutcome 3.153 eyaleti tarar (~0,1 ms), bu yüzden atlamaya gerek yok.
  const outcome =
    hasPendingDictate || s.isSpectatorMode
      ? null
      : evaluateCampaignOutcome(
          out.territories,
          s.playerNationId,
          s.dismissedVictoryBanner,
          {
            hasPendingEnemyPeaceDictate: hasPendingDictate,
            activeWars: out.wars,
          }
        );

  const stillSelectedSea =
    s.selectedSeaArmyId &&
    out.seaArmies.some((sa) => sa.id === s.selectedSeaArmyId)
      ? s.selectedSeaArmyId
      : null;
  const stillSelectedNavalFleet =
    s.selectedNavalFleetId &&
    out.navalFleets.some((nf) => nf.id === s.selectedNavalFleetId)
      ? s.selectedNavalFleetId
      : null;

  const nextTimelapse = out.dayWrapped
    ? recordTimelapseProgress(s.timelapse, {
        nextTick: out.nextTick,
        gameMode: s.gameMode,
        playerNationId: s.playerNationId,
        nations: out.nations,
        territories: out.territories,
        newsEvents: out.newsEvents,
      })
    : s.timelapse;

  set({
    tick: out.nextTick,
    hour: out.nextHour,
    nations: out.nations,
    territories: out.territories,
    relations: out.relations,
    wars: out.wars,
    battles: out.battles,
    movements: out.movements,
    seaArmies: out.seaArmies,
    navalFleets: out.navalFleets,
    navalBattles: out.navalBattles,
    selectedSeaArmyId: stillSelectedSea,
    selectedNavalFleetId: stillSelectedNavalFleet,
    ...(out.navalBlockadeDisasterAlert
      ? { activeNavalBlockadeAlert: out.navalBlockadeDisasterAlert }
      : {}),
    ...(out.blockadeDamageNotice
      ? { activeBlockadeDamageNotice: out.blockadeDamageNotice }
      : {}),
    ...(out.supplyOverflowAlert
      ? { activeSupplyOverflowAlert: out.supplyOverflowAlert }
      : {}),
    ...(out.enemyWarJustificationAlert
      ? { activeEnemyWarJustificationAlert: out.enemyWarJustificationAlert }
      : {}),
    newsEvents: out.newsEvents,
    ...(s.showNewsDrawer && out.newsEvents[0]?.id
      ? { lastSeenNewsId: out.newsEvents[0].id }
      : {}),
    timelapse: nextTimelapse,
    ...(out.diplomaticEnvoys !== undefined
      ? { diplomaticEnvoys: out.diplomaticEnvoys }
      : {}),
    ...(out.warJustifications !== undefined
      ? {
          warJustifications: out.warJustifications,
          ...(() => {
            const newlyReady = out.warJustifications.find(
              (j) =>
                j.attackerId === s.playerNationId &&
                j.status === 'READY' &&
                !s.warJustifications.some(
                  (prev) => prev.id === j.id && prev.status === 'READY'
                )
            );
            return newlyReady
              ? { activeCasusBelliJustificationId: newlyReady.id }
              : {};
          })(),
        }
      : {}),
    ...(!s.isSpectatorMode && out.warAnnouncements && out.warAnnouncements.length > 0 ? { activeWarAnnouncement: out.warAnnouncements[0] } : {}),
    ...((!s.isSpectatorMode && (out.shouldPause || out.warAnnouncements?.some((announcement) => announcement.isPlayerDefender))) || outcome
      ? { speed: 0 as SpeedLevel }
      : {}),
    ...(outcome ? { campaignOutcome: outcome, screenState: 'VICTORY_SUMMARY' as GameScreenState } : {}),
    ...(!s.isSpectatorMode && out.triggeredTacticalBattle ? { activeTacticalBattle: out.triggeredTacticalBattle } : {}),
    ...(!s.isSpectatorMode && out.triggeredCrisis ? { activeCrisis: out.triggeredCrisis } : {}),
    ...(!s.isSpectatorMode && out.triggeredSuccession ? { activeSuccession: out.triggeredSuccession } : {}),
    ...buildAnnualNewspaperTickPatch(s, out, () => {}),
    ...(out.triggeredEnemyPeaceDictate
      ? { pendingEnemyPeaceDictate: out.triggeredEnemyPeaceDictate }
      : {}),
    ...(out.incomingDiplomaticOffers !== undefined
      ? {
          incomingDiplomaticOffers: out.incomingDiplomaticOffers,
          incomingDiplomaticOffer: out.incomingDiplomaticOffers[0] ?? null,
        }
      : out.incomingDiplomaticOffer !== undefined
      ? { incomingDiplomaticOffer: out.incomingDiplomaticOffer }
      : out.clearIncomingOffer
      ? { incomingDiplomaticOffer: null, incomingDiplomaticOffers: [] }
      : {}),
    ...(!s.isSpectatorMode && out.pendingMilitaryAidOffers && out.pendingMilitaryAidOffers.length > 0
      ? (() => {
          const existingIds = new Set(s.pendingMilitaryAidOffers.map((o) => o.id));
          const merged = [
            ...s.pendingMilitaryAidOffers,
            ...out.pendingMilitaryAidOffers.filter((o) => !existingIds.has(o.id)),
          ].slice(0, 5);
          return {
            pendingMilitaryAidOffers: merged,
            speed: 0 as SpeedLevel,
          };
        })()
      : {}),
    ...(out.postPeaceAssimilationPrompt
      ? { postPeaceAssimilationPrompt: out.postPeaceAssimilationPrompt }
      : {}),
    ...(() => {
      const prevTechPts = Math.floor(s.nations[s.playerNationId]?.techAdvantagePoints ?? 0);
      const nextTechPts = Math.floor(out.nations[s.playerNationId]?.techAdvantagePoints ?? 0);
      const techPointGained = !s.isSpectatorMode && nextTechPts > prevTechPts;
      if (techPointGained) {
        sound.playResearch();
      }
      const picked =
        out.toasts && out.toasts.length > 0
          ? selectImportantTickToast({
              toasts: out.toasts,
              currentToast: s.toastMessage,
              context: buildNotificationRelevanceContext({ playerNationId: s.playerNationId, nations: out.nations, territories: out.territories, wars: out.wars, relations: out.relations }),
              prefs: {
                war: s.settings?.notifWarEnabled ?? true,
                diplomacy: s.settings?.notifDiplomacyEnabled ?? true,
                construction: s.settings?.notifConstructionEnabled ?? true,
                succession: s.settings?.notifSuccessionEnabled ?? true,
              },
            })
          : null;
      const gainedPts = Math.max(0, nextTechPts - prevTechPts);
      const unlockBannerPatch = techPointGained
        ? {
            activeUnlockBanner: {
              id: `techpt_${s.tick + 1}_${nextTechPts}_${Date.now()}`,
              category: 'Teknoloji Puanı',
              title: `+${gainedPts} Teknoloji Puanı Kazanıldı`,
              subtitle: `TOPLAM ${nextTechPts} PUAN HAZIR · AVANTAJ AÇABİLİRSİNİZ`,
              kind: 'TECH_POINT' as const,
              createdAtMs: Date.now(),
            },
          }
        : {};
      if (picked) return { toastMessage: picked, ...unlockBannerPatch };
      if (techPointGained) {
        return {
          toastMessage: `Yeni Teknoloji Avantaj Puanı Kazanıldı! (+${nextTechPts} puan hazır — Yönetim > Avantaj)`,
          ...unlockBannerPatch,
        };
      }
      return {};
    })(),
  });
}

export const createCampaignAndTickSlice: GameStoreSlice<
  Pick<GameStoreState, CampaignAndTickSliceKeys>
> = (set, get) => ({
  screenState: 'TITLE_MENU',
  gameMode: 'EMPIRES_1440',
  campaignDifficulty: 'NORMAL',
  playerNationId: '792',
  features: initialBundle.features,
  nations: initialBundle.nations,
  territories: initialBundle.territories,
  relations: initialBundle.relations,
  wars: [],
  worldSeed: generateWorldSeed(),
  battles: [],
  movements: [],
  seaArmies: [],
  navalFleets: initialNavalFleets,
  navalBattles: [],
  newsEvents: [],
  lastSeenNewsId: null,
  tick: 0,
  hour: 8,
  speed: 0,

  mapMode: 'POLITICAL',
  activeTab: 'NONE',
  selectedTerritoryId: null,
  selectedArmyStackId: null,
  selectedSeaArmyId: null,
  selectedNavalFleetId: null,
  mapHighlightTerritoryIds: [],
  mapHighlightLabel: null,
  armyOrderSourceId: null,
  seaArmyOrderSourceId: null,
  navalFleetOrderSourceId: null,
  activeNavalBlockadeAlert: null,
  activeBlockadeDamageNotice: null,
  activeSupplyOverflowAlert: null,
  activeEnemyWarJustificationAlert: null,
  moveRatio: 1,
  soundEnabled: initialSettings.soundEnabled,
  settings: initialSettings,
  toastMessage: null,
  activeUnlockBanner: null,
  economyCapWarning: null,
  activeBattleOverviewTerritoryId: null,
  activeWarModalId: null,
  showNewsDrawer: false,
  latestAnnualNewspaper: null,
  unreadAnnualNewspapers: [],
  viewingAnnualNewspapers: [],
  showAnnualNewspaperModal: false,
  showSystemModal: false,
  campaignOutcome: null,
  dismissedVictoryBanner: false,
  timelapse: null,

  setScreenState: (screenState) =>
    set((s) =>
      screenState === 'TITLE_MENU'
        ? {
            screenState,
            activeTab: 'NONE',
            selectedTerritoryId: null,
            selectedSeaArmyId: null,
            selectedNavalFleetId: null,
            mapHighlightTerritoryIds: [],
            mapHighlightLabel: null,
            armyOrderSourceId: null,
            seaArmyOrderSourceId: null,
            navalFleetOrderSourceId: null,
            activeNavalBlockadeAlert: null,
            activeBlockadeDamageNotice: null,
            activeSupplyOverflowAlert: null,
            activeEnemyWarJustificationAlert: null,
            pendingWarMove: null,
            pendingWarDeclarationTargetId: null,
            activeWarAnnouncement: null,
            pendingEnemyPeaceDictate: null,
            activeCrisis: null,
            activeSuccession: null,
            incomingDiplomaticOffer: null,
            incomingDiplomaticOffers: [],
            pendingMilitaryAidOffers: [],
            postPeaceAssimilationPrompt: null,
            showAssimilationModal: false,
            campaignOutcome: null,
            dismissedVictoryBanner: false,
            activeBattleOverviewTerritoryId: null,
            activeWarModalId: null,
            showNewsDrawer: false,
            latestAnnualNewspaper: null,
            unreadAnnualNewspapers: [],
            viewingAnnualNewspapers: [],
            showAnnualNewspaperModal: false,
            lastSeenNewsId: null,
            showSystemModal: false,
            activeUnlockBanner: null,
            economyCapWarning: null,
          }
        : { ...s, screenState }
    ),
  continueAfterVictory: () =>
    set({
      dismissedVictoryBanner: true,
      campaignOutcome: null,
      screenState: 'PLAYING',
    }),
  setSpeed: (speed) => {
    if (tryDispatchOnlineAction({ type: 'SET_SPEED', speed })) return;
    set({ speed });
  },
  togglePause: () => {
    if (tryDispatchOnlineAction({ type: 'TOGGLE_PAUSE' })) return;
    set((s) => ({ speed: (s.speed === 0 ? 1 : 0) as SpeedLevel }));
  },
  setMapMode: (mapMode) => set({ mapMode }),
  setMapHighlightTerritoryIds: (ids, label = null) =>
    set({
      mapHighlightTerritoryIds: ids,
      mapHighlightLabel: ids.length > 0 ? label : null,
    }),
  setActiveTab: (activeTab) =>
    set((s) => {
      if (activeTab === 'TERRITORY' && !s.selectedTerritoryId) {
        const capId =
          s.nations[s.playerNationId]?.capitalTerritoryId || s.playerNationId;
        return { activeTab, selectedTerritoryId: capId };
      }
      return { activeTab };
    }),
  setSelectedTerritoryId: (selectedTerritoryId) =>
    set((s) => ({
      selectedTerritoryId,
      selectedArmyStackId:
        selectedTerritoryId === s.selectedTerritoryId ? s.selectedArmyStackId : null,
      ...(selectedTerritoryId
        ? {
            selectedSeaArmyId: null,
            selectedNavalFleetId: null,
            navalFleetOrderSourceId: null,
          }
        : {}),
    })),
  setSelectedArmyStackId: (selectedArmyStackId) => set({ selectedArmyStackId }),
  setSelectedSeaArmyId: (selectedSeaArmyId) =>
    set({
      selectedSeaArmyId,
      ...(selectedSeaArmyId
        ? {
            selectedTerritoryId: null,
            selectedNavalFleetId: null,
            armyOrderSourceId: null,
            navalFleetOrderSourceId: null,
            activeTab: 'NONE' as BottomDrawerTab,
          }
        : { seaArmyOrderSourceId: null }),
    }),
  setSelectedNavalFleetId: (selectedNavalFleetId) =>
    set({
      selectedNavalFleetId,
      ...(selectedNavalFleetId
        ? {
            selectedTerritoryId: null,
            selectedSeaArmyId: null,
            armyOrderSourceId: null,
            seaArmyOrderSourceId: null,
          }
        : { navalFleetOrderSourceId: null }),
    }),
  setArmyOrderSourceId: (armyOrderSourceId) =>
    set({
      armyOrderSourceId,
      ...(armyOrderSourceId
        ? { seaArmyOrderSourceId: null, navalFleetOrderSourceId: null }
        : {}),
    }),
  setSeaArmyOrderSourceId: (seaArmyOrderSourceId) =>
    set({
      seaArmyOrderSourceId,
      ...(seaArmyOrderSourceId
        ? { armyOrderSourceId: null, navalFleetOrderSourceId: null }
        : {}),
    }),
  setNavalFleetOrderSourceId: (navalFleetOrderSourceId) =>
    set({
      navalFleetOrderSourceId,
      ...(navalFleetOrderSourceId
        ? { armyOrderSourceId: null, seaArmyOrderSourceId: null }
        : {}),
    }),
  dismissNavalBlockadeAlert: () => set({ activeNavalBlockadeAlert: null }),
  dismissBlockadeDamageNotice: () => set({ activeBlockadeDamageNotice: null }),
  dismissSupplyOverflowAlert: () => set({ activeSupplyOverflowAlert: null }),
  dismissEnemyWarJustificationAlert: () =>
    set({ activeEnemyWarJustificationAlert: null }),
  setMoveRatio: (moveRatio) => set({ moveRatio }),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      sound.enabled = next;
      const nextSettings = { ...s.settings, soundEnabled: next };
      saveGameSettings(nextSettings);
      return { soundEnabled: next, settings: nextSettings };
    }),
  updateSettings: (partial) =>
    set((s) => {
      const next = { ...s.settings, ...partial };
      if (partial.soundEnabled !== undefined) sound.enabled = partial.soundEnabled;
      saveGameSettings(next);
      return {
        settings: next,
        ...(partial.soundEnabled !== undefined
          ? { soundEnabled: partial.soundEnabled }
          : {}),
      };
    }),
  showToast: (toastMessage) => set({ toastMessage }),
  dismissUnlockBanner: () => set({ activeUnlockBanner: null }),
  dismissEconomyCapWarning: () => set({ economyCapWarning: null }),
  setShowNewsDrawer: (showNewsDrawer) =>
    set((s) => ({
      showNewsDrawer,
      lastSeenNewsId:
        showNewsDrawer || s.showNewsDrawer
          ? (s.newsEvents[0]?.id ?? s.lastSeenNewsId)
          : s.lastSeenNewsId,
    })),
  openAnnualNewspaperModal: () =>
    set((s) => {
      sound.playNewspaper();
      const fallbackEdition: AnnualNewspaperEdition =
        s.latestAnnualNewspaper ||
        generateAnnualNewspaperEdition({
          tick: s.tick,
          gameMode: s.gameMode,
          playerNationId: s.playerNationId,
          nations: s.nations,
          territories: s.territories,
          relations: s.relations,
          wars: s.wars,
          movements: s.movements,
          newsEvents: s.newsEvents,
          previousEdition: null,
        });
      const editionsToRead =
        s.unreadAnnualNewspapers.length > 0
          ? [...s.unreadAnnualNewspapers]
          : [fallbackEdition];
      const latest = editionsToRead[editionsToRead.length - 1] || fallbackEdition;
      return {
        latestAnnualNewspaper: latest,
        viewingAnnualNewspapers: editionsToRead,
        unreadAnnualNewspapers: [],
        showAnnualNewspaperModal: true,
        showNewsDrawer: false,
      };
    }),
  closeAnnualNewspaperModal: () => set({ showAnnualNewspaperModal: false }),
  markNewsAsRead: () =>
    set((s) => ({
      lastSeenNewsId: s.newsEvents[0]?.id ?? s.lastSeenNewsId,
    })),
  setShowSystemModal: (showSystemModal) => set({ showSystemModal }),
  setActiveBattleOverviewTerritoryId: (activeBattleOverviewTerritoryId) =>
    set({ activeBattleOverviewTerritoryId }),
  setActiveWarModalId: (activeWarModalId) => set({ activeWarModalId }),

  selectScenarioMode: (nextMode) => {
    scenarioSelectRequestSeq += 1;
    pendingScenarioMode = null;
    resetSimulationWorker();
    const bundle = getOrBuildWorldBundleSync(nextMode);
    const { playerNationId, isCustomNationPickerActive, customNationDraft } = get();
    const nextNationId = bundle.nations[playerNationId] ? playerNationId : (bundle.nations['792'] ? '792' : Object.keys(bundle.nations)[0]);
    const validCustomProvs = customNationDraft.provinceIds.filter((id) => Boolean(bundle.territories[id]));
    const nextCustomCap =
      customNationDraft.capitalTerritoryId && validCustomProvs.includes(customNationDraft.capitalTerritoryId)
        ? customNationDraft.capitalTerritoryId
        : validCustomProvs[0] ?? null;
    set({
      activeCommunityScenario: null,
      gameMode: nextMode, features: bundle.features, nations: bundle.nations,
      territories: bundle.territories, relations: bundle.relations,
      playerNationId: nextNationId, selectedTerritoryId: nextNationId,
      seaArmies: [], navalFleets: generateStartingNavalFleets(bundle.nations, bundle.territories, nextMode),
      navalBattles: [], selectedSeaArmyId: null, selectedNavalFleetId: null,
      customNationDraft: {
        ...customNationDraft,
        provinceIds: validCustomProvs,
        capitalTerritoryId: nextCustomCap,
      },
      mapHighlightTerritoryIds: isCustomNationPickerActive ? validCustomProvs : [],
      mapHighlightLabel: isCustomNationPickerActive
        ? (validCustomProvs.length > 0
            ? `${customNationDraft.countryName || 'Özel Ülke'} (${validCustomProvs.length} il)`
            : 'Haritadan eyalet seçin')
        : null,
      armyOrderSourceId: null, seaArmyOrderSourceId: null, navalFleetOrderSourceId: null,
      activeNavalBlockadeAlert: null, activeBlockadeDamageNotice: null, activeSupplyOverflowAlert: null,
      activeEnemyWarJustificationAlert: null, pendingMilitaryAidOffers: [], campaignOutcome: null, dismissedVictoryBanner: false,
    });
  },

  selectScenarioModeAsync: async (nextMode) => {
    const reqSeq = ++scenarioSelectRequestSeq;
    pendingScenarioMode = nextMode;
    let bundle;
    try { bundle = await buildWorldBundleAsync(nextMode); } catch { bundle = getOrBuildWorldBundleSync(nextMode); }
    if (reqSeq !== scenarioSelectRequestSeq || get().screenState !== 'TITLE_MENU') return;
    pendingScenarioMode = null;
    resetSimulationWorker();
    const { playerNationId, isCustomNationPickerActive, customNationDraft } = get();
    const nextNationId = bundle.nations[playerNationId] ? playerNationId : (bundle.nations['792'] ? '792' : Object.keys(bundle.nations)[0]);
    const validCustomProvs = customNationDraft.provinceIds.filter((id) => Boolean(bundle.territories[id]));
    const nextCustomCap =
      customNationDraft.capitalTerritoryId && validCustomProvs.includes(customNationDraft.capitalTerritoryId)
        ? customNationDraft.capitalTerritoryId
        : validCustomProvs[0] ?? null;
    set({
      activeCommunityScenario: null,
      gameMode: nextMode, features: bundle.features, nations: bundle.nations,
      territories: bundle.territories, relations: bundle.relations,
      playerNationId: nextNationId, selectedTerritoryId: nextNationId,
      seaArmies: [], navalFleets: generateStartingNavalFleets(bundle.nations, bundle.territories, nextMode),
      navalBattles: [], selectedSeaArmyId: null, selectedNavalFleetId: null,
      customNationDraft: {
        ...customNationDraft,
        provinceIds: validCustomProvs,
        capitalTerritoryId: nextCustomCap,
      },
      mapHighlightTerritoryIds: isCustomNationPickerActive ? validCustomProvs : [],
      mapHighlightLabel: isCustomNationPickerActive
        ? (validCustomProvs.length > 0
            ? `${customNationDraft.countryName || 'Özel Ülke'} (${validCustomProvs.length} il)`
            : 'Haritadan eyalet seçin')
        : null,
      seaArmyOrderSourceId: null, navalFleetOrderSourceId: null,
      activeNavalBlockadeAlert: null, activeBlockadeDamageNotice: null, activeSupplyOverflowAlert: null,
      activeEnemyWarJustificationAlert: null, pendingMilitaryAidOffers: [], campaignOutcome: null, dismissedVictoryBanner: false,
    });
  },

  setCampaignDifficulty: (difficulty) =>
    set({ campaignDifficulty: normalizeCampaignDifficulty(difficulty) }),

  selectPlayerNation: (nationId) =>
    set({ playerNationId: nationId, selectedTerritoryId: nationId }),

  startNewGame: () => {
    const startReqSeq = ++scenarioSelectRequestSeq;
    const { gameMode: storeMode, playerNationId, campaignDifficulty } = get();
    const gameMode = pendingScenarioMode ?? storeMode;
    pendingScenarioMode = null;
    const resolvedDifficulty = normalizeCampaignDifficulty(campaignDifficulty);
    resetSimulationWorker();

    const commitBundleToNewCampaign = (
      rawBundle: ReturnType<typeof getOrBuildWorldBundleSync>
    ) => {
      if (startReqSeq !== scenarioSelectRequestSeq) return;
      const { isCustomNationPickerActive, customNationDraft, activeCommunityScenario, playerNationId: storeLatestPlayerId } = get();
      const communityApplied = activeCommunityScenario ? applyCommunityScenarioToBundle(rawBundle, activeCommunityScenario) : null;
      let bundle = communityApplied ? communityApplied.bundle : rawBundle;
      const communityStartingWars = communityApplied ? communityApplied.startingWars : [];
      let resolvedPlayerTarget = storeLatestPlayerId || playerNationId;
      if (isCustomNationPickerActive && customNationDraft.provinceIds.length > 0) {
        const applied = applyCustomNationToWorldBundle({ bundle, draft: customNationDraft, gameMode });
        bundle = applied.bundle;
        resolvedPlayerTarget = applied.customNationId;
      }
      const freshSeed = generateWorldSeed();
      const validPlayerId = bundle.nations[resolvedPlayerTarget]
        ? resolvedPlayerTarget
        : bundle.nations['792']
        ? '792'
        : Object.keys(bundle.nations)[0];
      const { nations: difficultyAdjustedNations } = applyCampaignDifficultyToWorld({
        nations: bundle.nations,
        territories: bundle.territories,
        playerNationId: validPlayerId,
        gameMode,
        difficulty: resolvedDifficulty,
      });
      const starterCmds = getCommandersForMode(gameMode)
        .slice(0, 2)
        .map((c) => c.id);
      const currentPlayerNation = difficultyAdjustedNations[validPlayerId];
    const finalGeneralIds =
      currentPlayerNation.recruitedGeneralIds &&
      currentPlayerNation.recruitedGeneralIds.length > 0
        ? currentPlayerNation.recruitedGeneralIds
        : starterCmds;

    const starterTech = pickNextAutoResearchTech(currentPlayerNation, gameMode);
    const starterAot = starterTech
      ? computeTechResearchCost({
          tech: starterTech,
          tick: 0,
          gameMode,
          unlockedTechs: currentPlayerNation.unlockedTechs,
          techTree: getTechTreeForMode(gameMode),
        })
      : null;
    const starterActiveResearch =
      starterTech && starterAot
        ? {
            techId: starterTech.id,
            progress: 0,
            totalCost: starterAot.effectiveCost,
            startedTick: 0,
          }
        : null;

    const nextNations: Record<string, Nation> = {
      ...difficultyAdjustedNations,
      [validPlayerId]: {
        ...currentPlayerNation,
        recruitedGeneralIds: finalGeneralIds,
        activeGeneralId:
          currentPlayerNation.activeGeneralId || finalGeneralIds[0] || null,
        autoResearch: true,
        activeResearch: starterActiveResearch,
        researchProgressByTech: starterTech
          ? {
              ...(currentPlayerNation.researchProgressByTech ?? {}),
              [starterTech.id]: 0,
            }
          : currentPlayerNation.researchProgressByTech,
      },
    };

    const seededRelations: Record<string, DiplomaticRelation> = {};
    for (const [rKey, rel] of Object.entries(bundle.relations)) {
      if (rel.isAllied || rel.allianceType || rel.score <= -75) {
        seededRelations[rKey] = rel;
      } else {
        const delta = Math.round(
          (seededHash(freshSeed, `init_rel_${rKey}`) - 0.5) * 20
        );
        seededRelations[rKey] = {
          ...rel,
          score: Math.max(-85, Math.min(85, rel.score + delta)),
        };
      }
    }

    const eraTrack = resolveDynamicMoodTrack({
      isAtWar: communityStartingWars.length > 0,
      gameMode,
      screenState: 'PLAYING',
      currentTrackId: music.activeTrackId,
      dynamicEnabled: get().settings?.dynamicWarMusic ?? true,
      manualOverrideMood: null,
    });
    if (eraTrack !== music.activeTrackId && music.activeTrackId !== 'CUSTOM_MP3') {
      music.setTrack(eraTrack, false);
    }
    if (!music.isPlaying) {
      music.play();
    }

    set({
      gameMode,
      features: bundle.features,
      nations: nextNations,
      territories: bundle.territories,
      relations: seededRelations,
      campaignDifficulty: resolvedDifficulty,
      playerNationId: validPlayerId,
      worldSeed: freshSeed,
      wars: communityStartingWars,
      battles: [],
      movements: [],
      seaArmies: [],
      navalFleets: generateStartingNavalFleets(
        nextNations,
        bundle.territories,
        gameMode
      ),
      navalBattles: [],
      tick: 0,
      hour: 8,
      speed: 1,
      selectedTerritoryId: null,
      selectedSeaArmyId: null,
      selectedNavalFleetId: null,
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: null,
      isCustomNationPickerActive: false,
      armyOrderSourceId: null,
      seaArmyOrderSourceId: null,
      navalFleetOrderSourceId: null,
      activeNavalBlockadeAlert: null,
      activeBlockadeDamageNotice: null,
      activeSupplyOverflowAlert: null,
      activeEnemyWarJustificationAlert: null,
      pendingWarMove: null,
      moveRatio: 1,
      aiCommanderEnabled: false,
      activeTab: 'NONE',
      activeCrisis: null,
      activeSuccession: null,
      incomingDiplomaticOffer: null,
      incomingDiplomaticOffers: [],
      pendingMilitaryAidOffers: [],
      pendingEnemyPeaceDictate: null,
      postPeaceAssimilationPrompt: null,
      showAssimilationModal: false,
      activeTacticalBattle: null,
      pendingWarDeclarationTargetId: null,
      diplomaticEnvoys: [],
      warJustifications: [],
      activeCasusBelliJustificationId: null,
      activeWarAnnouncement: null,
      recentRecruitFeedback: null,
      campaignOutcome: null,
      dismissedVictoryBanner: false,
      timelapse: createInitialTimelapse({
        gameMode,
        playerNationId: validPlayerId,
        nations: nextNations,
        territories: bundle.territories,
        tick: 0,
      }),
      screenState: 'PLAYING',
      showNewsDrawer: false,
      latestAnnualNewspaper: null,
      unreadAnnualNewspapers: [],
      viewingAnnualNewspapers: [],
      showAnnualNewspaperModal: false,
      lastSeenNewsId: null,
      newsEvents: [
        {
          id: 'init_1',
          tick: 0,
          dateStr: formatGameDate(0, gameMode, 8),
          title: `${nextNations[validPlayerId]?.name} Yönetimi Başladı (${getCampaignDifficultyProfile(resolvedDifficulty).label})`,
          description: buildScenarioIntroDescription(gameMode, resolvedDifficulty),
          type: 'ECONOMY',
        },
      ],
    });
    };

    if (!hasCachedWorldBundle(gameMode) && typeof Worker !== 'undefined') {
      set({ toastMessage: 'Senaryo haritası hazırlanıyor...' });
      void buildWorldBundleAsync(gameMode)
        .then((asyncBundle) => {
          commitBundleToNewCampaign(asyncBundle);
        })
        .catch(() => {
          commitBundleToNewCampaign(getOrBuildWorldBundleSync(gameMode));
        });
      return;
    }

    commitBundleToNewCampaign(getOrBuildWorldBundleSync(gameMode));
  },

  getLiveTimelapseSnapshot: () => {
    const s = get();
    return buildLivePlaybackTimelapse(s.timelapse, {
      tick: s.tick,
      gameMode: s.gameMode,
      playerNationId: s.playerNationId,
      nations: s.nations,
      territories: s.territories,
      newsEvents: s.newsEvents,
    });
  },

  saveToSlot: (slotId) => {
    const s = get();
    const embeddedTimelapse = buildLivePlaybackTimelapse(s.timelapse, {
      tick: s.tick,
      gameMode: s.gameMode,
      playerNationId: s.playerNationId,
      nations: s.nations,
      territories: s.territories,
      newsEvents: s.newsEvents,
    });
    return saveGameToSlot(slotId, {
      gameMode: s.gameMode,
      playerNationId: s.playerNationId,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      movements: s.movements,
      seaArmies: s.seaArmies,
      navalFleets: s.navalFleets,
      navalBattles: s.navalBattles,
      diplomaticEnvoys: s.diplomaticEnvoys,
      warJustifications: s.warJustifications,
      newsEvents: s.newsEvents,
      tick: s.tick,
      hour: s.hour,
      worldSeed: s.worldSeed,
      campaignDifficulty: s.campaignDifficulty,
      timelapse: embeddedTimelapse,
    });
  },

  loadRecord: (record) => {
    resetSimulationWorker();
    const targetMode = record.payload.gameMode || 'EMPIRES_1440';
    const modeBundle = getOrBuildWorldBundleSync(targetMode);
    const hydrated = hydrateSavedPayload(
      record.payload,
      modeBundle.nations,
      modeBundle.territories
    );
    const playerCapId = hydrated.nations[hydrated.playerNationId]?.capitalTerritoryId;
    const validSelectedTerritoryId =
      playerCapId && hydrated.territories[playerCapId]
        ? playerCapId
        : Object.values(hydrated.territories).find(
            (t) => t.ownerId === hydrated.playerNationId
          )?.id ?? null;

    const hydratedNationsWithRulers = ensureAllNationsHaveRulers(
      hydrated.nations,
      hydrated.gameMode,
      hydrated.tick,
      hydrated.worldSeed ?? 1440
    );

    set({
      features: modeBundle.features,
      gameMode: hydrated.gameMode,
      campaignDifficulty: normalizeCampaignDifficulty(hydrated.campaignDifficulty),
      playerNationId: hydrated.playerNationId,
      nations: hydratedNationsWithRulers,
      territories: hydrated.territories,
      relations: hydrated.relations,
      wars: hydrated.wars,
      battles: hydrated.battles,
      movements: hydrated.movements,
      seaArmies: hydrated.seaArmies || [],
      navalFleets: hydrated.navalFleets || [],
      navalBattles: hydrated.navalBattles || [],
      diplomaticEnvoys: hydrated.diplomaticEnvoys || [],
      warJustifications: hydrated.warJustifications || [],
      activeCasusBelliJustificationId: null,
      newsEvents: hydrated.newsEvents,
      showNewsDrawer: false,
      latestAnnualNewspaper: null,
      unreadAnnualNewspapers: [],
      viewingAnnualNewspapers: [],
      showAnnualNewspaperModal: false,
      lastSeenNewsId: hydrated.newsEvents[0]?.id ?? null,
      tick: hydrated.tick,
      hour: hydrated.hour ?? 8,
      worldSeed: hydrated.worldSeed ?? generateWorldSeed(),
      selectedTerritoryId: validSelectedTerritoryId,
      selectedSeaArmyId: null,
      selectedNavalFleetId: null,
      mapHighlightTerritoryIds: [],
      mapHighlightLabel: null,
      isCustomNationPickerActive: false,
      armyOrderSourceId: null,
      seaArmyOrderSourceId: null,
      navalFleetOrderSourceId: null,
      activeNavalBlockadeAlert: null,
      activeBlockadeDamageNotice: null,
      activeSupplyOverflowAlert: null,
      activeEnemyWarJustificationAlert: null,
      pendingWarMove: null,
      pendingWarDeclarationTargetId: null,
      activeWarAnnouncement: null,
      recentRecruitFeedback: null,
      activeCrisis: null,
      activeSuccession: null,
      activeTacticalBattle: null,
      activeWarModalId: null,
      moveRatio: 1,
      aiCommanderEnabled: false,
      activeTab: 'NONE',
      incomingDiplomaticOffer: null,
      incomingDiplomaticOffers: [],
      pendingMilitaryAidOffers: [],
      pendingEnemyPeaceDictate: null,
      postPeaceAssimilationPrompt: null,
      showAssimilationModal: false,
      speed: 0,
      campaignOutcome: null,
      dismissedVictoryBanner: false,
      timelapse:
        hydrated.timelapse ||
        createInitialTimelapse({
          gameMode: hydrated.gameMode,
          playerNationId: hydrated.playerNationId,
          nations: hydratedNationsWithRulers,
          territories: hydrated.territories,
          tick: hydrated.tick,
        }),
      screenState: 'PLAYING',
      toastMessage: `${record.metadata.nationName} (${record.metadata.gameDateStr}) kaydı yüklendi.`,
    });
  },

  loadMostRecentSave: () => {
    const latest = getMostRecentSaveRecord();
    if (!latest) {
      set({ toastMessage: 'Kayıtlı sefer bulunamadı.' });
      return;
    }
    get().loadRecord(latest);
  },

  advanceGameTick: () => {
    const s = get();
    if (!canAdvanceSimulationState(s)) {
      return;
    }

    const { hoursStep } = getClockSpeedProfile(s.speed);
    if (hoursStep <= 0) return;

    const out = computeGameTick(buildTickInputFromStoreState(s, hoursStep));
    commitTickOutputToStore(s, out, set);
  },

  advanceGameTickAsync: async () => {
    const s = get();
    if (!canAdvanceSimulationState(s)) {
      return 'SKIPPED';
    }

    const { hoursStep } = getClockSpeedProfile(s.speed);
    if (hoursStep <= 0) return 'SKIPPED';

    const tickInput = buildTickInputFromStoreState(s, hoursStep);
    const out = await computeGameTickInWorker(tickInput);

    // Re-read latest store state to guarantee player actions taken during the worker tick are never overwritten
    const latest = get();
    if (!canAdvanceSimulationState(latest)) {
      return 'SKIPPED';
    }

    if (hasStoreMutatedDuringWorkerTick(s, latest)) {
      return 'STALE';
    }

    commitTickOutputToStore(latest, out, set);
    return 'APPLIED';
  },

  selectTerritory: (territoryId) => {
    sound.playSelectTerritory();
    set((s) => ({
      selectedTerritoryId: territoryId,
      selectedArmyStackId:
        territoryId === s.selectedTerritoryId ? s.selectedArmyStackId : null,
      selectedSeaArmyId: null,
      selectedNavalFleetId: null,
      seaArmyOrderSourceId: null,
      navalFleetOrderSourceId: null,
      activeTab: 'TERRITORY',
    }));
  },

  selectTerritoryOnMap: (territoryId) => {
    const emptySel = {
      selectedArmyStackId: null, selectedSeaArmyId: null, selectedNavalFleetId: null,
      armyOrderSourceId: null, seaArmyOrderSourceId: null, navalFleetOrderSourceId: null,
    };
    if (!territoryId) {
      set({ ...emptySel, selectedTerritoryId: null, armyOrderSourceId: null, activeTab: 'NONE' });
      return;
    }
    if (get().screenState === 'PLAYING' && get().sandboxPaintTerritory(territoryId)) return;
    if (get().screenState === 'TITLE_MENU' && get().isCustomNationPickerActive) {
      sound.playSelectTerritory();
      get().toggleCustomNationProvince(territoryId);
      return;
    }
    sound.playSelectTerritory();
    set((s) => {
      const clickedTerr = s.territories[territoryId];
      if ((s.screenState === 'TITLE_MENU' || s.isSpectatorMode) && clickedTerr?.ownerId && s.nations[clickedTerr.ownerId]) {
        return { ...emptySel, playerNationId: clickedTerr.ownerId, sandboxTargetNationId: clickedTerr.ownerId, selectedTerritoryId: territoryId, activeTab: 'NONE' };
      }
      const isOwnedByPlayer = Boolean(clickedTerr && clickedTerr.ownerId === s.playerNationId && !clickedTerr.isOccupied);
      const keepActiveTab =
        s.activeTab === 'TERRITORY' ||
        s.activeTab === 'ECONOMY_INVEST' ||
        s.activeTab === 'POPULATION_GROWTH' ||
        s.activeTab === 'TAX_EFFICIENCY' ||
        s.activeTab === 'MANPOWER_INVEST' ||
        ((s.activeTab === 'MILITARY' || s.activeTab === 'ECONOMY') && isOwnedByPlayer);
      return {
        ...emptySel,
        selectedTerritoryId: territoryId,
        selectedArmyStackId: territoryId === s.selectedTerritoryId ? s.selectedArmyStackId : null,
        activeTab: keepActiveTab ? s.activeTab : 'NONE',
      };
    });
  },
});
