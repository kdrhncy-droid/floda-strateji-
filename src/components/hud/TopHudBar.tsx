import React, { useEffect, useState } from 'react';
import {
  CloudRain,
  CloudSun,
  Snowflake,
  Wind,
} from 'lucide-react';
import {
  BottomDrawerTab,
  GameModeId,
  Nation,
  RecruitFeedbackEvent,
  SpeedLevel,
} from '../../types/game';
import { formatGameDate, NationEconomyBreakdown } from '../../engine/simulationEngine';
import {
  buildNationBudgetLedger,
  formatMonthlyManpowerGrowthLabel,
} from '../../engine/core/menuStatsLedger';
import { ADVISOR_SLOTS } from '../../engine/courtAdvisorsEngine';
import { getGlobalSeasonalWeatherHeadline } from '../../engine/seasonalWeatherEngine';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { useTranslation } from '../../i18n/useTranslation';
import { HOI4_HYBRID_PROFILE_ID, MODERN_UI_PROFILE_ID } from '../../data/modProfiles';
import { useModProfiles } from '../../hooks/useModProfiles';
import { ModernTopHudBar } from './ModernTopHudBar';
import { Hoi4HybridTopBar } from './hoi4/Hoi4HybridTopBar';
import { useGameStore } from '../../store/useGameStore';

interface TopHudBarProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  playerManpowerCap?: number;
  recentRecruitFeedback?: RecruitFeedbackEvent | null;
  activeTab: BottomDrawerTab;
  tick: number;
  hour?: number;
  speed: SpeedLevel;
  gameMode: GameModeId;
  newsCount: number;
  isMusicPlaying: boolean;
  showZoomControls?: boolean;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onSetSpeed: (speed: SpeedLevel) => void;
  onTogglePause: () => void;
  onOpenSystemModal: () => void;
  onOpenNewsDrawer: () => void;
  onFocusCapital?: () => void;
  onInspectNation?: (nationId: string) => void;
  onOpenCouncil?: () => void;
  onOpenPlayerInvestments?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenTechTree?: () => void;
  onOpenManpowerModal?: () => void;
  playerWorldRank?: number;
  onOpenWorldRankings?: () => void;
  parchmentAlertCount?: number;
  parchmentHasUrgent?: boolean;
  isParchmentOpen?: boolean;
  onToggleParchment?: () => void;
  onOpenSandbox?: () => void;
  isSandboxActive?: boolean;
}

const signed = (value: number, digits = 0, locale = 'tr-TR') => {
  const effectiveDigits = Math.abs(value) >= 100 ? 0 : digits;
  const rounded =
    effectiveDigits > 0 ? Number(value.toFixed(effectiveDigits)) : Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString(locale)}`;
};

const compactHudAmount = (value: number, locale = 'tr-TR'): string => {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 100_000) return `${sign}${Math.round(abs / 1000)}B`;
  if (abs >= 10_000) return `${sign}${(abs / 1000).toFixed(1)}B`;
  return Math.round(value).toLocaleString(locale);
};

const TopHudBarInner: React.FC<TopHudBarProps> = ({
  playerNation,
  playerEconomy,
  playerManpowerCap,
  recentRecruitFeedback,
  activeTab,
  tick,
  hour = 8,
  speed,
  gameMode,
  newsCount,
  showZoomControls = false,
  onZoomIn,
  onZoomOut,
  onSetActiveTab,
  onSetSpeed,
  onTogglePause,
  onOpenSystemModal,
  onOpenNewsDrawer,
  onFocusCapital,
  onInspectNation,
  onOpenCouncil,
  onOpenPlayerInvestments,
  onOpenLegacyModal,
  onOpenTechTree,
  onOpenManpowerModal,
  playerWorldRank,
  onOpenWorldRankings,
  parchmentAlertCount = 0,
  parchmentHasUrgent = false,
  isParchmentOpen = false,
  onToggleParchment,
  onOpenSandbox,
  isSandboxActive = false,
}) => {
  const { t, intlLocale } = useTranslation();
  const { activeProfile } = useModProfiles();
  const sandboxEnabled = useGameStore((s) => s.sandboxEnabled);
  const isSpectatorMode = useGameStore((s) => s.isSpectatorMode);
  const storeSandboxActive = useGameStore(
    (s) => Boolean(s.showSandboxModal || (s.sandboxPaintMode && s.sandboxPaintMode !== 'NONE'))
  );
  const effectiveSandboxActive = isSandboxActive || storeSandboxActive;
  const handleOpenSandbox = () => {
    if (onOpenSandbox) onOpenSandbox();
    else useGameStore.getState().setShowSandboxModal?.(true);
  };

  const [visibleRecruitBadge, setVisibleRecruitBadge] =
    useState<RecruitFeedbackEvent | null>(null);

  useEffect(() => {
    if (!recentRecruitFeedback) return;
    setVisibleRecruitBadge(recentRecruitFeedback);
    const timer = window.setTimeout(() => setVisibleRecruitBadge(null), 2400);
    return () => window.clearTimeout(timer);
  }, [recentRecruitFeedback?.id]);

  const nationTitle = cleanNationName(playerNation.name);
  const dateLabel = formatGameDate(tick, gameMode);
  const hourLabel = `${String(hour % 24).padStart(2, '0')}:00`;
  const seasonHeadline = getGlobalSeasonalWeatherHeadline(tick, gameMode);
  const SeasonIcon =
    seasonHeadline.seasonId === 'WINTER'
      ? Snowflake
      : seasonHeadline.seasonId === 'SUMMER'
      ? CloudRain
      : seasonHeadline.seasonId === 'AUTUMN'
      ? Wind
      : CloudSun;
  const seasonIconTone =
    seasonHeadline.seasonId === 'WINTER'
      ? 'text-sky-300'
      : seasonHeadline.seasonId === 'SUMMER'
      ? 'text-teal-300'
      : seasonHeadline.seasonId === 'AUTUMN'
      ? 'text-amber-300'
      : 'text-emerald-300';
  const isManpowerFull =
    typeof playerManpowerCap === 'number' &&
    playerNation.manpower >= playerManpowerCap;

  const researchPct = playerNation.activeResearch
    ? Math.min(
        100,
        Math.round(
          (playerNation.activeResearch.progress /
            playerNation.activeResearch.totalCost) *
            100
        )
      )
    : 0;
  const missingAdvisorCount = ADVISOR_SLOTS.filter(
    (slot) => !playerNation.advisors?.[slot]
  ).length;

  const nationalSupply = playerEconomy.nationalSupply;
  const supplyStatus = nationalSupply?.status ?? 'HEALTHY';
  const activeTroopsCount = nationalSupply?.activeTroops ?? playerEconomy.totalGarrison;
  const supplyCapK = nationalSupply
    ? Math.max(1, Math.round(nationalSupply.totalCapacity / 1000))
    : null;
  const activeTroopsK = Math.round(activeTroopsCount / 1000);
  const treasuryLabel = compactHudAmount(playerNation.treasury, intlLocale);
  const populationLabel =
    playerEconomy.totalPopulation >= 100_000
      ? `${Math.round(playerEconomy.totalPopulation / 1000)}M`
      : playerEconomy.totalPopulation >= 1000
      ? `${(playerEconomy.totalPopulation / 1000).toFixed(1)}M`
      : `${Math.round(playerEconomy.totalPopulation)}B`;
  const armyLabel =
    supplyCapK !== null
      ? `${activeTroopsK}B/${supplyCapK}B`
      : (playerEconomy.totalGarrison / 1000).toFixed(0);
  const manpowerLabel =
    playerNation.manpower >= 100_000
      ? `${Math.round(playerNation.manpower / 1000)}B`
      : `${(playerNation.manpower / 1000).toFixed(1)}B`;
  const manpowerGrowthLabel = formatMonthlyManpowerGrowthLabel(
    playerEconomy.dailyManpower
  );
  const researchMonthlyLabel =
    playerEconomy.effectiveMonthlyResearch >= 10
      ? `+${Math.round(playerEconomy.effectiveMonthlyResearch)}/${t('common.monthShort')}`
      : `+${playerEconomy.effectiveMonthlyResearch.toFixed(1)}/${t('common.monthShort')}`;
  const legacyMonthlyVal = playerEconomy.monthlyLegacyGain ?? 1.5;
  const legacyMonthlyLabel =
    legacyMonthlyVal >= 10
      ? `+${Math.round(legacyMonthlyVal)}/${t('common.monthShort')}`
      : `+${legacyMonthlyVal.toFixed(1)}/${t('common.monthShort')}`;
  const budgetLedger = buildNationBudgetLedger(playerEconomy, playerNation);
  const monthlyNetGold = budgetLedger.monthly.netCashflow;
  const monthlyGoldSigned = signed(monthlyNetGold, 0, intlLocale);

  const rankDisplay = playerWorldRank ?? 1;

  const handleOpenRankings = () => {
    sound.playClick();
    if (onOpenWorldRankings) {
      onOpenWorldRankings();
    } else {
      onSetActiveTab('MILITARY');
    }
  };

  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return (
      <Hoi4HybridTopBar
        playerNation={playerNation}
        playerEconomy={playerEconomy}
        activeTab={activeTab}
        tick={tick}
        hour={hour}
        speed={speed}
        gameMode={gameMode}
        newsCount={newsCount}
        parchmentAlertCount={parchmentAlertCount}
        parchmentHasUrgent={parchmentHasUrgent}
        isParchmentOpen={isParchmentOpen}
        playerWorldRank={rankDisplay}
        onSetActiveTab={onSetActiveTab}
        onSetSpeed={onSetSpeed}
        onTogglePause={onTogglePause}
        onOpenSystemModal={onOpenSystemModal}
        onOpenNewsDrawer={onOpenNewsDrawer}
        onFocusCapital={onFocusCapital}
        onOpenLegacyModal={onOpenLegacyModal}
        onOpenManpowerModal={onOpenManpowerModal}
        onOpenWorldRankings={handleOpenRankings}
        onToggleParchment={onToggleParchment}
      />
    );
  }

  const visualStyle =
    activeProfile.id === MODERN_UI_PROFILE_ID ? 'modern' : 'original';

  return (
    <ModernTopHudBar
      visualStyle={visualStyle}
      playerNation={playerNation}
      gameMode={gameMode}
      nationTitle={nationTitle}
      playerEconomy={playerEconomy}
      playerManpowerCap={playerManpowerCap}
      intlLocale={intlLocale}
      recentRecruitFeedback={visibleRecruitBadge}
      activeTab={activeTab}
      speed={speed}
      dateLabel={dateLabel}
      hourLabel={hourLabel}
      seasonName={seasonHeadline.seasonName}
      seasonTooltip={seasonHeadline.tooltip}
      SeasonIcon={SeasonIcon}
      seasonIconTone={seasonIconTone}
      rankDisplay={rankDisplay}
      treasuryLabel={treasuryLabel}
        dailyGoldSigned={monthlyGoldSigned}
      populationLabel={populationLabel}
      researchPct={researchPct}
      researchMonthlyLabel={researchMonthlyLabel}
      legacyMonthlyLabel={legacyMonthlyLabel}
      armyLabel={armyLabel}
      supplyStatus={supplyStatus}
      manpowerLabel={manpowerLabel}
      manpowerGrowthLabel={manpowerGrowthLabel}
      isManpowerFull={isManpowerFull}
      missingAdvisorCount={missingAdvisorCount}
      parchmentAlertCount={parchmentAlertCount}
      parchmentHasUrgent={parchmentHasUrgent}
      isParchmentOpen={isParchmentOpen}
      newsCount={newsCount}
      isSpectatorMode={isSpectatorMode}
      sandboxEnabled={sandboxEnabled}
      effectiveSandboxActive={effectiveSandboxActive}
      showZoomControls={showZoomControls}
      onSetActiveTab={onSetActiveTab}
      onSetSpeed={onSetSpeed}
      onTogglePause={onTogglePause}
      onOpenSystemModal={onOpenSystemModal}
      onOpenNewsDrawer={onOpenNewsDrawer}
      onFocusCapital={onFocusCapital}
      onInspectNation={onInspectNation}
      onOpenCouncil={onOpenCouncil}
      onOpenPlayerInvestments={onOpenPlayerInvestments}
      onOpenLegacyModal={onOpenLegacyModal}
      onOpenTechTree={onOpenTechTree}
      onOpenManpowerModal={onOpenManpowerModal}
      onOpenRankings={handleOpenRankings}
      onToggleParchment={onToggleParchment}
      onOpenSandbox={handleOpenSandbox}
      onZoomIn={onZoomIn}
      onZoomOut={onZoomOut}
    />
  );
};

export const TopHudBar = React.memo(TopHudBarInner);
