import { useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/useGameStore';
import {
  calculateNationEconomy,
  computeNationManpowerCap,
} from '../engine/simulationEngine';
import { getMostRecentSaveRecord } from '../services/saveManager';
import { computeWorldPowerRankings } from '../engine/worldRankings';
import { countUnreadNewsEvents } from '../engine/newsNotifications';
import { detectThreatenedPlayerSupplyChokepoint } from '../engine/supplyLineEngine';
import { buildImperialParchmentAlerts } from '../components/hud/ImperialParchmentHub';
import { buildNotificationRelevanceContext } from '../utils/notificationFilter';

export interface UseCampaignSessionStateParams {
  idbReadyVersion: number;
  showBootSplash: boolean;
  dismissedIncidents: Record<string, number>;
}

/** Subscribes to campaign UI state from the store and computes derived economy, rank, selection, and alert summaries. */
export function useCampaignSessionState({
  idbReadyVersion,
  showBootSplash,
  dismissedIncidents,
}: UseCampaignSessionStateParams) {
  const actions = useMemo(() => useGameStore.getState(), []);

  const state = useGameStore(
    useShallow((s) => ({
      screenState: s.screenState,
      gameMode: s.gameMode,
      campaignDifficulty: s.campaignDifficulty,
      playerNationId: s.playerNationId,
      features: s.features,
      nations: s.nations,
      territories: s.territories,
      relations: s.relations,
      wars: s.wars,
      battles: s.battles,
      movements: s.movements,
      seaArmies: s.seaArmies,
      navalFleets: s.navalFleets,
      navalBattles: s.navalBattles,
      newsEvents: s.newsEvents,
      lastSeenNewsId: s.lastSeenNewsId,
      tick: s.tick,
      hour: s.hour,
      speed: s.speed,
      worldSeed: s.worldSeed,
      mapMode: s.mapMode,
      activeTab: s.activeTab,
      selectedTerritoryId: s.selectedTerritoryId,
      selectedArmyStackId: s.selectedArmyStackId,
      selectedSeaArmyId: s.selectedSeaArmyId,
      selectedNavalFleetId: s.selectedNavalFleetId,
      mapHighlightTerritoryIds: s.mapHighlightTerritoryIds,
      mapHighlightLabel: s.mapHighlightLabel,
      armyOrderSourceId: s.armyOrderSourceId,
      seaArmyOrderSourceId: s.seaArmyOrderSourceId,
      navalFleetOrderSourceId: s.navalFleetOrderSourceId,
      activeNavalBlockadeAlert: s.activeNavalBlockadeAlert,
      activeBlockadeDamageNotice: s.activeBlockadeDamageNotice,
      activeSupplyOverflowAlert: s.activeSupplyOverflowAlert,
      activeEnemyWarJustificationAlert: s.activeEnemyWarJustificationAlert,
      moveRatio: s.moveRatio,
      soundEnabled: s.soundEnabled,
      settings: s.settings,
      toastMessage: s.toastMessage,
      activeCrisis: s.activeCrisis,
      activeSuccession: s.activeSuccession,
      incomingDiplomaticOffer: s.incomingDiplomaticOffer,
      incomingDiplomaticOffers: s.incomingDiplomaticOffers,
      pendingMilitaryAidOffers: s.pendingMilitaryAidOffers,
      postPeaceAssimilationPrompt: s.postPeaceAssimilationPrompt,
      showAssimilationModal: s.showAssimilationModal,
      activeBattleOverviewTerritoryId: s.activeBattleOverviewTerritoryId,
      activeWarModalId: s.activeWarModalId,
      pendingWarMove: s.pendingWarMove,
      pendingWarDeclarationTargetId: s.pendingWarDeclarationTargetId,
      warJustifications: s.warJustifications,
      activeCasusBelliJustificationId: s.activeCasusBelliJustificationId,
      diplomaticEnvoys: s.diplomaticEnvoys,
      activeWarAnnouncement: s.activeWarAnnouncement,
      recentRecruitFeedback: s.recentRecruitFeedback,
      showNewsDrawer: s.showNewsDrawer,
      latestAnnualNewspaper: s.latestAnnualNewspaper,
      unreadAnnualNewspapers: s.unreadAnnualNewspapers,
      viewingAnnualNewspapers: s.viewingAnnualNewspapers,
      showAnnualNewspaperModal: s.showAnnualNewspaperModal,
      showSystemModal: s.showSystemModal,
      campaignOutcome: s.campaignOutcome,
      pendingEnemyPeaceDictate: s.pendingEnemyPeaceDictate,
      aiCommanderEnabled: s.aiCommanderEnabled,
      aiCommanderStance: s.aiCommanderStance,
      aiCommanderScope: s.aiCommanderScope,
    }))
  );

  const {
    screenState,
    gameMode,
    campaignDifficulty,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    seaArmies,
    navalFleets,
    navalBattles,
    newsEvents,
    lastSeenNewsId,
    tick,
    selectedTerritoryId,
    selectedSeaArmyId,
    selectedNavalFleetId,
    activeNavalBlockadeAlert,
    activeSupplyOverflowAlert,
    activeEnemyWarJustificationAlert,
    incomingDiplomaticOffer,
    incomingDiplomaticOffers,
    postPeaceAssimilationPrompt,
    warJustifications,
    showSystemModal,
  } = state;

  const mostRecentSaveMeta = useMemo(() => {
    return getMostRecentSaveRecord()?.metadata ?? null;
  }, [screenState, showSystemModal, idbReadyVersion, showBootSplash]);
  const hasSavedGame = Boolean(mostRecentSaveMeta);

  const playerNation = nations[playerNationId] || Object.values(nations)[0];
  const playerMovementCount = movements.length;
  const playerSeaArmyCount = seaArmies.length;
  const playerNavalFleetCount = navalFleets.length;
  const movementTroopSum = movements.reduce((s, m) => s + (m?.troops || 0), 0);
  const seaTroopSum = seaArmies.reduce((s, f) => s + (f?.troops || 0), 0);
  const battleTroopSum = battles.reduce(
    (s, b) => s + (b?.attackerTroops || 0) + (b?.defenderTroops || 0),
    0
  );

  const playerEconomy = useMemo(
    () =>
      calculateNationEconomy(
        playerNation,
        territories,
        nations,
        relations,
        movements,
        wars,
        gameMode,
        seaArmies,
        { tick, campaignDifficulty, isPlayer: true, navalFleets, battles }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      playerNation,
      territories,
      nations,
      relations,
      playerMovementCount,
      movementTroopSum,
      wars,
      gameMode,
      playerSeaArmyCount,
      seaTroopSum,
      battles.length,
      battleTroopSum,
      playerNavalFleetCount,
      tick,
      campaignDifficulty,
    ]
  );

  const playerManpowerCap = useMemo(
    () => computeNationManpowerCap(playerNation, territories, gameMode),
    [playerNation, territories, gameMode]
  );

  // Weekly-throttled world power rankings (shared by TopHudBar rank badge and SmartCoreLoopStrip)
  const rankWeekBucket = Math.floor(tick / 7);
  const { worldRankings, playerWorldRank } = useMemo(() => {
    const s = useGameStore.getState();
    const list = computeWorldPowerRankings(
      s.nations,
      s.territories,
      s.movements,
      gameMode,
      'SCORE'
    );
    const idx = list.findIndex((r) => r.nation.id === playerNation.id);
    return { worldRankings: list, playerWorldRank: idx >= 0 ? idx + 1 : 1 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rankWeekBucket, gameMode, playerNation.id, screenState]);

  const unreadNewsCount = useMemo(
    () => countUnreadNewsEvents(newsEvents, lastSeenNewsId),
    [newsEvents, lastSeenNewsId]
  );

  const notifWeekBucket = Math.floor(tick / 7);
  const latestNewsId = newsEvents[0]?.id ?? '';
  const notificationContext = useMemo(
    () =>
      buildNotificationRelevanceContext({
        playerNationId,
        nations,
        territories,
        wars,
        relations,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerNationId, wars, newsEvents.length, latestNewsId, notifWeekBucket]
  );

  const selectedTerritory = selectedTerritoryId
    ? territories[selectedTerritoryId] || null
    : null;

  const selectedSeaArmy = useMemo(
    () =>
      selectedSeaArmyId
        ? seaArmies.find((s) => s.id === selectedSeaArmyId) || null
        : null,
    [seaArmies, selectedSeaArmyId]
  );

  const selectedNavalFleet = useMemo(
    () =>
      selectedNavalFleetId
        ? navalFleets.find((f) => f.id === selectedNavalFleetId) || null
        : null,
    [navalFleets, selectedNavalFleetId]
  );

  const selectedNavalFleetBattle = useMemo(
    () =>
      selectedNavalFleet
        ? navalBattles.find(
            (b) =>
              b.attackerFleetId === selectedNavalFleet.id ||
              b.defenderFleetId === selectedNavalFleet.id
          ) || null
        : null,
    [navalBattles, selectedNavalFleet]
  );

  const supplyThreatCacheRef = useRef<{
    playerNationId: string;
    controlHash: number;
    warsLen: number;
    seaCount: number;
    relRef: typeof relations;
    dayBucket: number;
    result: ReturnType<typeof detectThreatenedPlayerSupplyChokepoint>;
  } | null>(null);

  const playerInWar = useMemo(
    () =>
      wars.some(
        (w) =>
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      ),
    [wars, playerNationId]
  );

  const supplyLineThreat = useMemo(() => {
    if (screenState !== 'PLAYING' || !playerInWar) {
      supplyThreatCacheRef.current = null;
      return null;
    }
    let ch = 2166136261;
    for (const id in territories) {
      const t = territories[id];
      if (
        t.ownerId === playerNationId ||
        t.occupiedById === playerNationId ||
        t.siege
      ) {
        for (let i = 0; i < id.length; i++) {
          ch = Math.imul(ch ^ id.charCodeAt(i), 16777619);
        }
        const tag = `${t.ownerId}|${t.isOccupied ? 1 : 0}|${t.occupiedById || ''}|${t.siege?.attackerId || ''}`;
        for (let i = 0; i < tag.length; i++) {
          ch = Math.imul(ch ^ tag.charCodeAt(i), 16777619);
        }
      }
    }
    const dayBucket = Math.floor(tick / 2);
    const prev = supplyThreatCacheRef.current;
    if (
      prev &&
      prev.playerNationId === playerNationId &&
      prev.controlHash === (ch >>> 0) &&
      prev.warsLen === wars.length &&
      prev.seaCount === seaArmies.length &&
      prev.relRef === relations &&
      prev.dayBucket === dayBucket
    ) {
      return prev.result;
    }
    const result = detectThreatenedPlayerSupplyChokepoint({
      playerNationId,
      territories,
      nations,
      relations,
      wars,
      movements,
      battles,
      seaArmies,
    });
    supplyThreatCacheRef.current = {
      playerNationId,
      controlHash: ch >>> 0,
      warsLen: wars.length,
      seaCount: seaArmies.length,
      relRef: relations,
      dayBucket,
      result,
    };
    return result;
  }, [
    screenState,
    playerInWar,
    playerNationId,
    territories,
    nations,
    relations,
    wars,
    movements,
    battles,
    seaArmies,
    tick,
  ]);

  const parchmentTickBucket = Math.floor(tick / 3);
  const parchmentAlertSummary = useMemo(() => {
    if (screenState !== 'PLAYING') {
      return { items: [], totalCount: 0, notificationCount: 0, urgentCount: 0, hasUrgent: false };
    }
    const mergedOffers =
      incomingDiplomaticOffers.length > 0
        ? incomingDiplomaticOffers
        : incomingDiplomaticOffer
        ? [incomingDiplomaticOffer]
        : [];
    return buildImperialParchmentAlerts({
      playerNation,
      playerNationId,
      playerEconomy,
      nations,
      territories,
      relations,
      wars,
      navalFleets,
      gameMode,
      tick,
      supplyLineThreat,
      activeNavalBlockadeAlert,
      activeSupplyOverflowAlert,
      activeEnemyWarJustificationAlert,
      incomingOffers: mergedOffers,
      warJustifications,
      postPeaceAssimilationPrompt,
      newsEvents,
      lastSeenNewsId,
      notificationContext,
      dismissedIncidents,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    screenState,
    parchmentTickBucket,
    playerNation,
    playerNationId,
    playerEconomy,
    territories,
    relations,
    wars,
    navalFleets.length,
    gameMode,
    supplyLineThreat,
    activeNavalBlockadeAlert,
    activeSupplyOverflowAlert,
    activeEnemyWarJustificationAlert,
    incomingDiplomaticOffers,
    incomingDiplomaticOffer,
    warJustifications,
    postPeaceAssimilationPrompt,
    newsEvents.length,
    lastSeenNewsId,
    notificationContext,
    dismissedIncidents,
  ]);

  return {
    actions,
    state,
    mostRecentSaveMeta,
    hasSavedGame,
    playerNation,
    playerEconomy,
    playerManpowerCap,
    worldRankings,
    playerWorldRank,
    unreadNewsCount,
    notificationContext,
    selectedTerritory,
    selectedSeaArmy,
    selectedNavalFleet,
    selectedNavalFleetBattle,
    parchmentAlertSummary,
  };
}
