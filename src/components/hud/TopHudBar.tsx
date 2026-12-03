import React, { useEffect, useRef, useState } from 'react';
import {
  CloudRain,
  CloudSun,
  Coins,
  Flag,
  FlaskConical,
  Landmark,
  Minus,
  Pause,
  Play,
  Plus,
  Shield,
  Snowflake,
  Star,
  UserRound,
  Users,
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
import { getNationLegacyPoints } from '../../engine/civilizationLegacyEngine';
import { ADVISOR_SLOTS } from '../../engine/courtAdvisorsEngine';
import { getGlobalSeasonalWeatherHeadline } from '../../engine/seasonalWeatherEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { useTranslation } from '../../i18n/useTranslation';
import { AoH3TopMenu } from './AoH3TopMenu';
import { AOH3_EMBLEM_URLS } from '../common/AoH3PaintedEmblem';

type HoldStatPopoverId = 'POPULATION' | 'RESEARCH' | 'MANPOWER';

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
  /** AoH3 top-right zoom plaque. */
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
}

const HUD_EMBLEM_URLS = AOH3_EMBLEM_URLS;

const HudResourceEmblem: React.FC<{
  src: string;
  fallback: React.ReactNode;
}> = ({ src, fallback }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
      className="aoh3-stat-emblem"
    />
  );
};

const signed = (value: number, digits = 0, locale = 'tr-TR') => {
  const rounded =
    digits > 0 ? Number(value.toFixed(digits)) : Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString(locale)}`;
};

/**
 * AoH3-style top chrome.
 *
 * The reference bar carries no labels: an imperial flag plate with two tiny
 * counters underneath, a continuous strip of icon + value + sub-value cells,
 * and — on the right — the hamburger, the zoom plaque and a bold date.
 * Everything that used to need explanatory text lives in the Divan menu.
 */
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
  isMusicPlaying,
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
}) => {
  const { t, intlLocale } = useTranslation();
  const [visibleRecruitBadge, setVisibleRecruitBadge] =
    useState<RecruitFeedbackEvent | null>(null);
  const [activeHoldStat, setActiveHoldStat] =
    useState<HoldStatPopoverId | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => () => clearHoldTimer(), []);

  const makeHoldHandlers = (statId: HoldStatPopoverId) => ({
    onMouseEnter: () => setActiveHoldStat(statId),
    onMouseLeave: () => {
      clearHoldTimer();
      setActiveHoldStat((cur) => (cur === statId ? null : cur));
    },
    onPointerDown: () => {
      clearHoldTimer();
      didHoldRef.current = false;
      holdTimerRef.current = window.setTimeout(() => {
        didHoldRef.current = true;
        setActiveHoldStat(statId);
      }, 220);
    },
    onPointerUp: () => {
      clearHoldTimer();
      if (didHoldRef.current) {
        window.setTimeout(() => {
          setActiveHoldStat((cur) => (cur === statId ? null : cur));
          didHoldRef.current = false;
        }, 1600);
      }
    },
    onPointerCancel: () => {
      clearHoldTimer();
      setActiveHoldStat((cur) => (cur === statId ? null : cur));
    },
  });

  useEffect(() => {
    if (!recentRecruitFeedback) return;
    setVisibleRecruitBadge(recentRecruitFeedback);
    const t = window.setTimeout(() => setVisibleRecruitBadge(null), 2400);
    return () => window.clearTimeout(t);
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
  const unspentAdvPoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );
  const missingAdvisorCount = ADVISOR_SLOTS.filter(
    (slot) => !playerNation.advisors?.[slot]
  ).length;
  const monthlyManpowerTotal = Math.round(playerEconomy.dailyManpower * 30);

  const populationLabel =
    playerEconomy.totalPopulation >= 1000
      ? `${(playerEconomy.totalPopulation / 1000).toFixed(1)}M`
      : `${Math.round(playerEconomy.totalPopulation)}B`;
  const armyLabel = (playerEconomy.totalGarrison / 1000).toFixed(0);
  const manpowerLabel = (playerNation.manpower / 1000).toFixed(1);
  const manpowerGrowthLabel =
    playerEconomy.dailyManpower >= 1000
      ? `${(playerEconomy.dailyManpower / 1000).toFixed(1)}B`
      : `${Math.round(playerEconomy.dailyManpower)}`;

  const rankDisplay = playerWorldRank ?? 1;

  const handleOpenRankings = () => {
    sound.playClick();
    if (onOpenWorldRankings) {
      onOpenWorldRankings();
    } else {
      onSetActiveTab('MILITARY');
    }
  };

  const cellClass = (tab: BottomDrawerTab) =>
    `aoh3-stat ${activeTab === tab ? 'is-active' : ''}`;

  return (
    <header className="hud-header aoh3-topbar hud-surface px-2 sm:px-3 py-1.5 sm:py-0 sm:h-14 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 z-30 shrink-0">
      <div className="flex items-center justify-between gap-2 w-full sm:contents">
        {/* Imperial flag plate + clickable star rank & territory counter */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 order-1">
          <div className="flex flex-col items-center shrink-0">
            <button
              type="button"
              data-testid="hud-player-flag-btn"
              onClick={() => {
                sound.playClick();
                if (onOpenCouncil) {
                  onOpenCouncil();
                } else if (onOpenPlayerInvestments) {
                  onOpenPlayerInvestments();
                } else if (onInspectNation) {
                  onInspectNation(playerNation.id);
                } else {
                  onSetActiveTab(
                    activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT'
                  );
                }
              }}
              aria-label={t('hud.flagAria')}
              title={`${nationTitle} · Konsey & Danışmanlar (F1)${
                missingAdvisorCount > 0
                  ? ` · ${missingAdvisorCount} Danışman Koltuğu Boş!`
                  : ''
              }`}
              className="aoh3-crest relative block rounded-[3px] transition-colors hover:brightness-110 cursor-pointer"
            >
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={38}
                height={26}
              />
              {missingAdvisorCount > 0 && (
                <span
                  data-testid="hud-missing-advisor-dot"
                  className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-400 text-[#14100b] border border-[#14100b] text-[8px] font-mono-num font-extrabold flex items-center justify-center shadow"
                >
                  !
                </span>
              )}
            </button>
            <span className="aoh3-crest-ribbon">
              <button
                type="button"
                data-testid="hud-world-rank-btn"
                onClick={handleOpenRankings}
                aria-label={t('hud.rankAria', { rank: rankDisplay })}
                title={t('hud.rankAria', { rank: rankDisplay })}
                className="inline-flex items-center gap-0.5 text-[#f3ead7] hover:text-[#e0b86e] transition-colors cursor-pointer"
              >
                <Star className="h-2.5 w-2.5 fill-[#e0b86e] text-[#e0b86e] shrink-0" />
                <span>{rankDisplay}</span>
              </button>
              <span className="aoh3-crest-ribbon-sep" />
              <span
                title={`${playerEconomy.territoryCount} ${t('common.provinces')}`}
                className="inline-flex items-center gap-0.5"
              >
                <Flag className="h-2 w-2 text-[#d8b471] shrink-0" />
                <span>{playerEconomy.territoryCount}</span>
              </span>
            </span>
          </div>

          {/* Short-landscape fallback star rank button (ribbon below flag is hidden under 540px height) */}
          <button
            type="button"
            data-testid="hud-world-rank-landscape-btn"
            onClick={handleOpenRankings}
            aria-label={t('hud.rankAria', { rank: rankDisplay })}
            title={t('hud.rankAria', { rank: rankDisplay })}
            className="hidden [@media(max-height:540px)_and_(orientation:landscape)]:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#14100c] border border-[#caa15a]/45 text-[10px] font-mono-num font-bold text-[#e0b86e] hover:border-[#e0b86e] cursor-pointer shrink-0"
          >
            <Star className="h-2.5 w-2.5 fill-[#e0b86e] text-[#e0b86e] shrink-0" />
            <span>{rankDisplay}</span>
          </button>
        </div>

        {/* Right cluster: quiet pause, Divan menu, zoom plaque, bold date */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 order-3 sm:ml-auto">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onTogglePause();
            }}
            title={`${speed === 0 ? t('hud.resume') : t('hud.pause')} · ${hourLabel}`}
            aria-label={speed === 0 ? t('hud.resumeAria') : t('hud.pauseAria')}
            className={`aoh3-topbtn ${speed === 0 ? 'is-paused' : ''}`}
          >
            {speed === 0 ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
          </button>

          <AoH3TopMenu
            speed={speed}
            isMusicPlaying={isMusicPlaying}
            newsCount={newsCount}
            onSetSpeed={onSetSpeed}
            onTogglePause={onTogglePause}
            onOpenNewsDrawer={onOpenNewsDrawer}
            onOpenSystemModal={onOpenSystemModal}
            onFocusCapital={onFocusCapital}
          />

          {showZoomControls && (
            <div
              className="hidden sm:flex items-center gap-0.5 shrink-0"
              aria-label={t('hud.zoomAria')}
            >
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onZoomOut?.();
                }}
                title={t('hud.zoomOut')}
                aria-label={t('hud.zoomOut')}
                className="aoh3-topbtn"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onZoomIn?.();
                }}
                title={t('hud.zoomIn')}
                aria-label={t('hud.zoomIn')}
                className="aoh3-topbtn"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <span
            data-testid="hud-season-weather"
            className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#14100c]/90 border border-[#caa15a]/30 text-[10px] font-semibold text-[#e6dac4] shrink-0"
            title={`${seasonHeadline.seasonName} · ${seasonHeadline.activePhenomenon} — ${seasonHeadline.tooltip}`}
          >
            <SeasonIcon className={`w-3 h-3 shrink-0 ${seasonIconTone}`} />
            <span>{seasonHeadline.seasonName}</span>
          </span>

          <span
            className="aoh3-datenow"
            title={`${dateLabel} · ${hourLabel} · ${seasonHeadline.seasonName} (${seasonHeadline.activePhenomenon})`}
          >
            {dateLabel}
          </span>
        </div>
      </div>

      {/* Continuous brass stat strip: AoH3 illustrated emblem + value + sub-value, no labels */}
      <div className="aoh3-stat-strip order-2 w-full sm:w-auto min-w-0">
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={`${playerNation.treasury.toLocaleString(intlLocale)} ${t('common.gold')} · ${signed(playerEconomy.netDailyGold, 1, intlLocale)}`}
          className={cellClass('ECONOMY')}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.gold}
            fallback={<Coins className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">
              {playerNation.treasury.toLocaleString(intlLocale)}
            </span>
            <span
              className={`aoh3-stat-sub ${
                playerEconomy.netDailyGold >= 0 ? 'is-up' : 'is-down'
              }`}
            >
              {signed(playerEconomy.netDailyGold, 1, intlLocale)}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-population-btn"
          {...makeHoldHandlers('POPULATION')}
          onClick={() => {
            if (didHoldRef.current) {
              didHoldRef.current = false;
              return;
            }
            sound.playClick();
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={`Toplam Nüfus: ${Math.round(
            playerEconomy.totalPopulation
          ).toLocaleString(intlLocale)} Bin (${
            playerEconomy.territoryCount
          } Vilayet) · Vergi Geliri: ${signed(
            playerEconomy.taxIncome,
            1,
            intlLocale
          )}/gün`}
          className={cellClass('ECONOMY')}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.population}
            fallback={<Users className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">{populationLabel}</span>
            <span className="aoh3-stat-sub is-up">
              {signed(playerEconomy.taxIncome, 1, intlLocale)}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-research-btn"
          {...makeHoldHandlers('RESEARCH')}
          onClick={() => {
            if (didHoldRef.current) {
              didHoldRef.current = false;
              return;
            }
            sound.playClick();
            if (onOpenTechTree) {
              onOpenTechTree();
            } else {
              onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
            }
          }}
          title={`Aylık Araştırma: +${playerEconomy.effectiveMonthlyResearch.toFixed(
            1
          )}/${t(
            'common.monthShort'
          )} · Maksimum Araştırma Dengesi: ${playerEconomy.maxMonthlyResearchCap.toFixed(
            1
          )}/${t('common.monthShort')}`}
          className={`${cellClass('GOVERNMENT')} ${
            unspentAdvPoints > 0 ? 'ring-1 ring-amber-400/60 bg-amber-500/10' : ''
          }`}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.tech}
            fallback={<FlaskConical className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value inline-flex items-center gap-1">
              <span>{playerNation.activeResearch ? `%${researchPct}` : '%0'}</span>
              {unspentAdvPoints > 0 && (
                <span
                  data-testid="hud-research-advantage-badge"
                  className="px-1 py-0 rounded bg-amber-400 text-[#14100c] text-[9px] font-mono-num font-extrabold leading-tight shrink-0"
                >
                  +{unspentAdvPoints}
                </span>
              )}
            </span>
            <span
              data-testid="hud-research-monthly-rate"
              className={`aoh3-stat-sub ${
                playerNation.activeResearch ? 'is-up' : 'is-muted'
              }`}
            >
              +{playerEconomy.effectiveMonthlyResearch.toFixed(1)}/{t('common.monthShort')}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-legacy-btn"
          onClick={() => {
            sound.playClick();
            if (onOpenLegacyModal) {
              onOpenLegacyModal();
            } else {
              onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
            }
          }}
          title={`${getNationLegacyPoints(playerNation).toFixed(1)} · +${(
            playerEconomy.monthlyLegacyGain ?? 1.5
          ).toFixed(2)}/${t('common.monthShort')}`}
          className="aoh3-stat"
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.legacy}
            fallback={<Landmark className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">
              {Math.floor(getNationLegacyPoints(playerNation))}
            </span>
            <span className="aoh3-stat-sub is-up">
              +{(playerEconomy.monthlyLegacyGain ?? 1.5).toFixed(1)}/{t('common.monthShort')}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-military-btn"
          onClick={() => {
            sound.playClick();
            onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title={`${Math.round(playerEconomy.totalGarrison).toLocaleString(
            intlLocale
          )} ${t('common.soldiers')} · ${signed(-playerEconomy.militaryUpkeep, 1, intlLocale)}`}
          className={`${cellClass('MILITARY')} aoh3-stat-army ${
            visibleRecruitBadge
              ? 'ring-1 ring-emerald-400/70 bg-emerald-500/15 animate-pulse'
              : ''
          }`}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.army}
            fallback={<Shield className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value inline-flex items-center gap-1">
              <span>{armyLabel}</span>
              {visibleRecruitBadge && (
                <span
                  data-testid="recruit-feedback-badge"
                  className="px-1 py-0 rounded bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 text-[9px] font-mono-num font-extrabold"
                >
                  +{formatTroopsShort(visibleRecruitBadge.troopsAdded, 1)}
                </span>
              )}
            </span>
            <span className="aoh3-stat-sub is-down">
              {signed(-playerEconomy.militaryUpkeep, 1, intlLocale)}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-manpower-btn"
          {...makeHoldHandlers('MANPOWER')}
          onClick={() => {
            if (didHoldRef.current) {
              didHoldRef.current = false;
              return;
            }
            sound.playClick();
            if (onOpenManpowerModal) {
              onOpenManpowerModal();
            }
          }}
          title={
            typeof playerManpowerCap === 'number'
              ? `İnsan Gücü: ${Math.round(playerNation.manpower).toLocaleString(
                  intlLocale
                )} / ${playerManpowerCap.toLocaleString(
                  intlLocale
                )} · Aylık Artış: +${monthlyManpowerTotal.toLocaleString(
                  intlLocale
                )}/ay (Şehir yatırımı için dokunun)`
              : `İnsan Gücü: ${Math.round(playerNation.manpower).toLocaleString(
                  intlLocale
                )} · Aylık Artış: +${monthlyManpowerTotal.toLocaleString(
                  intlLocale
                )}/ay`
          }
          className="aoh3-stat"
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.manpower}
            fallback={<UserRound className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">{manpowerLabel}</span>
            <span
              className={`aoh3-stat-sub ${
                isManpowerFull ? 'text-[#d8b471]' : 'is-up'
              }`}
            >
              {isManpowerFull ? t('common.max') : `+${manpowerGrowthLabel}`}
            </span>
          </span>
        </button>
      </div>

      {/* Hold / Hover Explanatory Stat Card (Mobile Touch + Desktop Hover) */}
      {activeHoldStat && (
        <div
          data-testid={`hud-hold-tooltip-${activeHoldStat.toLowerCase()}`}
          role="tooltip"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-[95] w-[min(92vw,340px)] rounded-xl bg-[#15110c]/96 border border-[#d4aa60]/60 shadow-[0_16px_40px_rgba(0,0,0,0.88)] px-3.5 py-2.5 text-xs text-[#f2e7d3] pointer-events-none"
        >
          {activeHoldStat === 'RESEARCH' && (
            <div className="space-y-1">
              <div className="font-display font-bold text-[#f3d47c] text-xs">
                Teknoloji & Araştırma Dengesi
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Aylık Etkin Araştırma:</span>
                <span className="font-bold text-emerald-300">
                  +{playerEconomy.effectiveMonthlyResearch.toFixed(1)} / ay
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Maksimum Araştırma Dengesi:</span>
                <span className="font-bold text-[#f0cb75]">
                  {playerEconomy.maxMonthlyResearchCap.toFixed(1)} / ay
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-num text-[11px]">
                <span className="text-[#a8997f]">Ham Araştırma Üretimi:</span>
                <span className="text-[#dfd2bc]">
                  +{playerEconomy.monthlyResearchGain.toFixed(1)} / ay
                </span>
              </div>
            </div>
          )}

          {activeHoldStat === 'POPULATION' && (
            <div className="space-y-1">
              <div className="font-display font-bold text-[#f3d47c] text-xs">
                Ülke Nüfusu ({playerEconomy.territoryCount} Vilayet)
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Toplam Halk:</span>
                <span className="font-bold text-[#f5ecd8]">
                  {Math.round(playerEconomy.totalPopulation).toLocaleString(intlLocale)} Bin
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Günlük Vergi Katkısı:</span>
                <span className="font-bold text-emerald-300">
                  {signed(playerEconomy.taxIncome, 1, intlLocale)} Altın/gün
                </span>
              </div>
              <p className="text-[11px] text-[#b9aa90] leading-snug pt-0.5 border-t border-[#2e251b]">
                Şehirlerinizde yaşayan toplam nüfustur; vergi gelirini, şehir yatırım tavanını ve askerlik havuzunu büyütür.
              </p>
            </div>
          )}

          {activeHoldStat === 'MANPOWER' && (
            <div className="space-y-1">
              <div className="font-display font-bold text-[#f3d47c] text-xs">
                İnsan Gücü (Askerlik Havuzu)
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Mevcut / Azami Havuz:</span>
                <span className="font-bold text-[#f5ecd8]">
                  {Math.round(playerNation.manpower).toLocaleString(intlLocale)}
                  {typeof playerManpowerCap === 'number'
                    ? ` / ${playerManpowerCap.toLocaleString(intlLocale)}`
                    : ''}
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-num">
                <span className="text-[#c4b49a]">Aylık İnsan Gücü Artışı:</span>
                <span className="font-bold text-emerald-300">
                  +{monthlyManpowerTotal.toLocaleString(intlLocale)} / ay
                </span>
              </div>
              <p className="text-[11px] text-[#b9aa90] leading-snug pt-0.5 border-t border-[#2e251b]">
                Yeni ordu kurmak ve muharebe kayıplarını yenilemek için gereken asker adaylarıdır. Dokunarak şehirlere yatırım yapabilirsiniz.
              </p>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export const TopHudBar = React.memo(TopHudBarInner);
