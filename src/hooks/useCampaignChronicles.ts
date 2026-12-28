import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  NavalFleet,
  Territory,
} from '../types/game';
import {
  formatGameDate,
  type NationEconomyBreakdown,
} from '../engine/simulationEngine';
import { getUnifiedActiveTroops } from '../engine/core/menuStatsLedger';
import { computeNationTotalEconomyFast } from '../engine/core/economySourcesSummary';
import {
  recordCampaignHistoryPoint,
  type CampaignHistoryPoint,
} from '../engine/campaignHistoryTracker';
import {
  evaluateCampaignAchievements,
  type AchievementEvaluationResult,
  type EvaluatedAchievement,
} from '../engine/campaignAchievements';
import {
  loadUnlockedAchievements,
  mergeUnlockedAchievements,
  type UnlockedAchievementsMap,
} from '../services/achievementsStorage';
import { sound } from '../utils/soundEngine';

export interface UseCampaignChroniclesParams {
  active: boolean;
  gameMode: GameModeId;
  tick: number;
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
}

export interface CampaignChroniclesState {
  history: CampaignHistoryPoint[];
  achievementResult: AchievementEvaluationResult | null;
  recentUnlocked: EvaluatedAchievement | null;
  dismissRecentUnlocked: () => void;
}

export function useCampaignChronicles({
  active,
  gameMode,
  tick,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  territories,
  nations,
  relations,
  wars,
  navalFleets,
}: UseCampaignChroniclesParams): CampaignChroniclesState {
  const [history, setHistory] = useState<CampaignHistoryPoint[]>([]);
  const [unlockedMap, setUnlockedMap] = useState<UnlockedAchievementsMap>(() =>
    loadUnlockedAchievements()
  );
  const [recentUnlocked, setRecentUnlocked] =
    useState<EvaluatedAchievement | null>(null);

  const campaignKey = `${gameMode}::${playerNationId}`;
  const prevCampaignKeyRef = useRef<string>(campaignKey);
  const startingProvincesRef = useRef<number>(
    Math.max(1, playerEconomy.territoryCount || 1)
  );
  const hydratedCampaignRef = useRef<boolean>(false);
  const bannerTimerRef = useRef<number | null>(null);

  // Reset time-series & starting province baseline when starting a new campaign / nation
  useEffect(() => {
    if (prevCampaignKeyRef.current !== campaignKey) {
      prevCampaignKeyRef.current = campaignKey;
      startingProvincesRef.current = Math.max(
        1,
        playerEconomy.territoryCount || 1
      );
      hydratedCampaignRef.current = false;
      setHistory([]);
      setRecentUnlocked(null);
    }
  }, [campaignKey, playerEconomy.territoryCount]);

  // Record campaign time-series snapshot cleanly (baseline immediately, then every 15 ticks)
  useEffect(() => {
    if (!active || !playerNation) return;
    const activeArmy = getUnifiedActiveTroops(playerEconomy);
    const ownedTerritories = Object.values(territories).filter(
      (t) => t && t.ownerId === playerNation.id
    );
    const totalEconomyGdp = computeNationTotalEconomyFast(
      playerNation,
      ownedTerritories
    );
    const sample: CampaignHistoryPoint = {
      tick,
      dateLabel: formatGameDate(tick, gameMode),
      treasury: Math.round(playerNation.treasury || 0),
      monthlyIncome: Math.round((playerEconomy.netDailyGold || 0) * 30),
      gdp: Math.round(totalEconomyGdp),
      activeArmy: Math.round(activeArmy),
      territories: Math.max(0, playerEconomy.territoryCount || 0),
      population: Math.max(0, Math.round(playerEconomy.totalPopulation || 0)),
      worldRank: Math.max(1, playerWorldRank || 1),
    };
    setHistory((prev) => recordCampaignHistoryPoint(prev, sample));
  }, [
    active,
    tick,
    gameMode,
    playerNation,
    playerEconomy,
    playerWorldRank,
  ]);

  const achievementResult = useMemo(() => {
    if (!active || !playerNation) return null;
    return evaluateCampaignAchievements(
      {
        playerNation,
        playerEconomy,
        playerWorldRank,
        startingProvinceCount: startingProvincesRef.current,
        territories,
        nations,
        relations,
        wars,
        navalFleets,
      },
      unlockedMap
    );
  }, [
    active,
    playerNation,
    playerEconomy,
    playerWorldRank,
    territories,
    nations,
    relations,
    wars,
    navalFleets,
    unlockedMap,
  ]);

  // Persist newly unlocked achievements and trigger tasteful fanfare after initial hydration
  useEffect(() => {
    if (!active || !achievementResult) return;
    const isInitialPass = !hydratedCampaignRef.current;
    hydratedCampaignRef.current = true;

    if (achievementResult.newlyUnlocked.length === 0) return;

    setUnlockedMap((prev) =>
      mergeUnlockedAchievements(prev, achievementResult.newlyUnlocked)
    );

    // Avoid spamming unlock banners on the very first frame of a fresh campaign start
    if (isInitialPass && tick === 0) return;

    const featured = achievementResult.newlyUnlocked[0];
    setRecentUnlocked(featured);
    sound.playAchievement();

    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setRecentUnlocked(null);
      bannerTimerRef.current = null;
    }, 4800);
  }, [active, achievementResult, tick]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const dismissRecentUnlocked = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    setRecentUnlocked(null);
  }, []);

  return {
    history,
    achievementResult,
    recentUnlocked,
    dismissRecentUnlocked,
  };
}
