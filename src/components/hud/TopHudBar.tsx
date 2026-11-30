import React, { useEffect, useState } from 'react';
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
import { getGlobalSeasonalWeatherHeadline } from '../../engine/seasonalWeatherEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../utils/formatters';
import { getTechTreeForMode } from '../../data/world2026Data';
import { sound } from '../../utils/soundEngine';
import { AoH3TopMenu } from './AoH3TopMenu';
import { AOH3_EMBLEM_URLS } from '../common/AoH3PaintedEmblem';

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
  onOpenPlayerInvestments?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenTechTree?: () => void;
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

const signed = (value: number, digits = 0) => {
  const rounded =
    digits > 0 ? Number(value.toFixed(digits)) : Math.round(value);
  return `${rounded >= 0 ? '+' : ''}${rounded.toLocaleString('tr-TR')}`;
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
  onOpenPlayerInvestments,
  onOpenLegacyModal,
  onOpenTechTree,
  playerWorldRank,
  onOpenWorldRankings,
}) => {
  const [visibleRecruitBadge, setVisibleRecruitBadge] =
    useState<RecruitFeedbackEvent | null>(null);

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
  const researchDays = playerNation.activeResearch
    ? Math.max(
        1,
        Math.ceil(
          (playerNation.activeResearch.totalCost -
            playerNation.activeResearch.progress) /
            Math.max(0.1, playerEconomy.dailyResearch)
        )
      )
    : 0;
  const activeTechNode = playerNation.activeResearch
    ? getTechTreeForMode(gameMode).find(
        (t) => t.id === playerNation.activeResearch?.techId
      ) ?? null
    : null;
  const activeTechShortLabel =
    activeTechNode?.shortTitle || activeTechNode?.name || null;
  const unspentAdvPoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );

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
                if (onOpenPlayerInvestments) {
                  onOpenPlayerInvestments();
                } else if (onInspectNation) {
                  onInspectNation(playerNation.id);
                } else {
                  onSetActiveTab(
                    activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT'
                  );
                }
              }}
              aria-label="Kalıcı yatırımlar ve ülke özetini aç"
              title={`${nationTitle} · Kalıcı Yatırımlar & Devlet Özeti · İstikrar %${Math.round(
                playerNation.stability
              )} · ${playerEconomy.territoryCount} eyalet`}
              className="aoh3-crest block rounded-[3px] transition-colors hover:brightness-110 cursor-pointer"
            >
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={38}
                height={26}
              />
            </button>
            <span className="aoh3-crest-ribbon">
              <button
                type="button"
                data-testid="hud-world-rank-btn"
                onClick={handleOpenRankings}
                aria-label={`En güçlü ülkeler sıralamasını aç (Sıra #${rankDisplay})`}
                title={`Dünya Güç Sıralaması: #${rankDisplay} — Açmak için dokun`}
                className="inline-flex items-center gap-0.5 text-[#f3ead7] hover:text-[#e0b86e] transition-colors cursor-pointer"
              >
                <Star className="h-2.5 w-2.5 fill-[#e0b86e] text-[#e0b86e] shrink-0" />
                <span>{rankDisplay}</span>
              </button>
              <span className="aoh3-crest-ribbon-sep" />
              <span
                title={`${playerEconomy.territoryCount} eyalet`}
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
            aria-label={`En güçlü ülkeler sıralamasını aç (Sıra #${rankDisplay})`}
            title={`Dünya Güç Sıralaması: #${rankDisplay}`}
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
            title={`${speed === 0 ? 'Devam et' : 'Duraklat'} (Boşluk) · ${hourLabel}`}
            aria-label={speed === 0 ? 'Oyunu devam ettir' : 'Oyunu duraklat'}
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
              aria-label="Harita yakınlaştırma"
            >
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onZoomOut?.();
                }}
                title="Haritayı uzaklaştır"
                aria-label="Haritayı uzaklaştır"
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
                title="Haritayı yakınlaştır"
                aria-label="Haritayı yakınlaştır"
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
          title={`Hazine: ${playerNation.treasury.toLocaleString(
            'tr-TR'
          )} altın · Günlük net ${signed(playerEconomy.netDailyGold, 1)}`}
          className={cellClass('ECONOMY')}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.gold}
            fallback={<Coins className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">
              {playerNation.treasury.toLocaleString('tr-TR')}
            </span>
            <span
              className={`aoh3-stat-sub ${
                playerEconomy.netDailyGold >= 0 ? 'is-up' : 'is-down'
              }`}
            >
              {signed(playerEconomy.netDailyGold, 1)}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onSetActiveTab(activeTab === 'ECONOMY' ? 'NONE' : 'ECONOMY');
          }}
          title={`Nüfus: ${Math.round(
            playerEconomy.totalPopulation
          ).toLocaleString('tr-TR')} bin · Günlük vergi ${signed(
            playerEconomy.taxIncome,
            1
          )}`}
          className={cellClass('ECONOMY')}
        >
          <HudResourceEmblem
            src={HUD_EMBLEM_URLS.population}
            fallback={<Users className="aoh3-stat-icon" />}
          />
          <span className="aoh3-stat-body">
            <span className="aoh3-stat-value">{populationLabel}</span>
            <span className="aoh3-stat-sub is-up">
              {signed(playerEconomy.taxIncome, 1)}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="hud-research-btn"
          onClick={() => {
            sound.playClick();
            if (onOpenTechTree) {
              onOpenTechTree();
            } else {
              onSetActiveTab(activeTab === 'GOVERNMENT' ? 'NONE' : 'GOVERNMENT');
            }
          }}
          title={
            `${
              playerNation.activeResearch
                ? `${
                    activeTechShortLabel ? `${activeTechShortLabel} · ` : ''
                  }Araştırma %${researchPct} · ${researchDays} gün kaldı`
                : 'Bilim boşta · Araştırma başlatmak için dokun'
            } · Aylık +${playerEconomy.effectiveMonthlyResearch.toFixed(
              1
            )} / Maks. ${playerEconomy.maxMonthlyResearchCap.toFixed(1)}${
              unspentAdvPoints > 0
                ? ` · ${unspentAdvPoints} Harcanmamış Avantaj Puanı!`
                : ''
            }`
          }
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
              +{playerEconomy.effectiveMonthlyResearch.toFixed(1)}/ay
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
          title={`Medeniyet Mirası: ${getNationLegacyPoints(playerNation).toFixed(
            1
          )} Puan · Aylık +${(playerEconomy.monthlyLegacyGain ?? 1.5).toFixed(
            2
          )} · Tam Ekran Miras Salonunu açmak için dokun`}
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
              +{(playerEconomy.monthlyLegacyGain ?? 1.5).toFixed(1)}/ay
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
          title={`Ordu: ${Math.round(
            playerEconomy.totalGarrison
          ).toLocaleString('tr-TR')} asker · Günlük bakım ${signed(
            -playerEconomy.militaryUpkeep,
            1
          )} · Ordularım ve Birlik Ağacı için dokun`}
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
              {signed(-playerEconomy.militaryUpkeep, 1)}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onSetActiveTab(activeTab === 'MILITARY' ? 'NONE' : 'MILITARY');
          }}
          title={
            typeof playerManpowerCap === 'number'
              ? `İnsan Gücü: ${Math.round(
                  playerNation.manpower
                ).toLocaleString('tr-TR')} / ${playerManpowerCap.toLocaleString(
                  'tr-TR'
                )}`
              : `İnsan Gücü: ${Math.round(playerNation.manpower).toLocaleString(
                  'tr-TR'
                )}`
          }
          className={cellClass('MILITARY')}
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
              {isManpowerFull ? 'MAX' : `+${manpowerGrowthLabel}`}
            </span>
          </span>
        </button>
      </div>
    </header>
  );
};

export const TopHudBar = React.memo(TopHudBarInner);
