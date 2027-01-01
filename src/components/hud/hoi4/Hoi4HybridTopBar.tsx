import React from 'react';
import { Pause, Play } from 'lucide-react';
import {
  BellAlertEmblem,
  FactoryEmblem,
  LegacyStarEmblem,
  ManpowerEmblem,
  MoraleCrestEmblem,
  NewsGlobeEmblem,
  SearchSpyglassEmblem,
  SettingsCogEmblem,
  StabilityScaleEmblem,
  SupplyCrateEmblem,
  TreasuryCoinsEmblem,
  TrophyEmblem,
} from './Hoi4TacticalIcons';
import { formatGameDate, NationEconomyBreakdown } from '../../../engine/simulationEngine';
import { computeNationConstructionCapacity } from '../../../engine/energyAndConstructionEngine';
import { buildNationBudgetLedger } from '../../../engine/core/menuStatsLedger';
import { useGameStore } from '../../../store/useGameStore';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import {
  BottomDrawerTab,
  GameModeId,
  Nation,
  SpeedLevel,
} from '../../../types/game';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { OPEN_MODERN_SEARCH_EVENT } from '../ModernHudFeaturesLayer';
import { OilHudSlot } from '../OilHudSlot';

export interface Hoi4HybridTopBarProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  activeTab: BottomDrawerTab;
  tick: number;
  hour?: number;
  speed: SpeedLevel;
  gameMode: GameModeId;
  newsCount: number;
  parchmentAlertCount?: number;
  parchmentHasUrgent?: boolean;
  isParchmentOpen?: boolean;
  playerWorldRank?: number;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
  onSetSpeed: (speed: SpeedLevel) => void;
  onTogglePause: () => void;
  onOpenSystemModal: () => void;
  onOpenNewsDrawer: () => void;
  onFocusCapital?: () => void;
  onOpenLegacyModal?: () => void;
  onOpenManpowerModal?: () => void;
  onOpenWorldRankings?: () => void;
  onToggleParchment?: () => void;
}

const SPEED_OPTIONS: readonly SpeedLevel[] = [1, 2, 3, 4, 5];

function fmtCompact(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1000)}K`;
  return `${Math.round(val)}`;
}

export const Hoi4HybridTopBar: React.FC<Hoi4HybridTopBarProps> = ({
  playerNation,
  playerEconomy,
  tick,
  speed,
  gameMode,
  newsCount,
  parchmentAlertCount = 0,
  parchmentHasUrgent = false,
  isParchmentOpen = false,
  playerWorldRank = 1,
  onSetActiveTab,
  onSetSpeed,
  onTogglePause,
  onOpenSystemModal,
  onOpenNewsDrawer,
  onFocusCapital,
  onOpenLegacyModal,
  onOpenManpowerModal,
  onOpenWorldRankings,
  onToggleParchment,
}) => {
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const isPaused = speed === 0;
  const dateLabel = formatGameDate(tick, gameMode).toUpperCase();
  const nationName = cleanNationName(playerNation.name);
  const stabilityPct = Math.max(0, Math.min(100, Math.round(playerNation.stability ?? 78)));
  const happinessPct = Math.max(
    0,
    Math.min(100, Math.round(100 - (playerNation.warExhaustion ?? 0) - playerEconomy.crimeRatePct * 0.4))
  );
  const supplyRatio = playerEconomy.nationalSupply?.totalCapacity
    ? Math.min(
        100,
        Math.round(
          (1 - Math.max(0, (playerEconomy.nationalSupply.activeTroops - playerEconomy.nationalSupply.totalCapacity) / Math.max(1, playerEconomy.nationalSupply.totalCapacity))) *
            100
        )
      )
    : 100;
  const constructionCap = computeNationConstructionCapacity(
    playerNation,
    territories
  );
  const factoryCount = constructionCap.activeCount;
  const factoryCap = constructionCap.maxConcurrent;
  const budgetLedger = buildNationBudgetLedger(playerEconomy, playerNation);
  const monthlyGold = budgetLedger.monthly.netCashflow;
  const dailyManpower = playerEconomy.dailyManpower;

  return (
    <header
      data-testid="hoi4-hybrid-topbar"
      className="fixed top-0 inset-x-0 z-40 pointer-events-none px-1.5 pt-[max(0.25rem,env(safe-area-inset-top,0px))]"
    >
      <div className="flex items-start justify-between gap-2 max-w-[1920px] mx-auto">
        {/* Left: Nation Flag + 2-Row Telemetry Cluster */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-md bg-[#161b22]/96 border border-slate-700/80 px-1.5 py-1 shadow-xl">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onFocusCapital?.();
              onSetActiveTab('GOVERNMENT');
            }}
            title={`${nationName} — Hükümet ve Başkent`}
            aria-label={`${nationName} hükümet menüsü`}
            className="shrink-0 rounded border border-slate-500/70 overflow-hidden shadow hover:border-sky-400 transition-colors cursor-pointer"
          >
            <NationFlagCanvasBadge
              nationId={playerNation.id}
              flagCode={playerNation.flagCode}
              color={playerNation.color}
              className="w-11 h-7 sm:w-13 sm:h-8 block"
            />
          </button>

          <div className="flex flex-col gap-0.5 min-w-0">
            {/* Row 1: Manpower, Treasury, Legacy Points */}
            <div className="flex items-center gap-2 text-[11px] font-mono-num leading-tight">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenManpowerModal?.();
                }}
                aria-label="İnsan gücü"
                className="inline-flex items-center gap-1 text-slate-100 hover:text-sky-300 cursor-pointer"
              >
                <ManpowerEmblem className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">{fmtCompact(playerNation.manpower)}</span>
                <span className="hidden md:inline text-[10px] text-emerald-400">
                  (+{fmtCompact(dailyManpower * 30)}/ay)
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('ECONOMY');
                }}
                aria-label="Hazine ve gelir"
                className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 cursor-pointer"
              >
                <TreasuryCoinsEmblem className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">
                  {fmtCompact(playerNation.treasury)}
                </span>
                <span className="hidden sm:inline text-[10px] text-emerald-400/90">
                  ({monthlyGold >= 0 ? '+' : ''}
                  {monthlyGold}/ay)
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenLegacyModal?.();
                }}
                aria-label="Miras ve prestij puanı"
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <LegacyStarEmblem className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">
                  {Math.round(playerNation.legacyPoints ?? 0)}
                </span>
              </button>

              <OilHudSlot
                variant="hoi4-compact"
                playerNation={playerNation}
                territories={territories}
                relations={relations}
                gameMode={gameMode}
              />
            </div>

            {/* Row 2: Stability, Happiness, Cities/Production, Supply */}
            <div className="flex items-center gap-2 text-[10.5px] font-mono-num leading-tight text-slate-300">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('GOVERNMENT');
                }}
                aria-label="İstikrar"
                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <StabilityScaleEmblem className="w-3.5 h-3.5 shrink-0" />
                <span>%{stabilityPct}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('ECONOMY');
                }}
                aria-label="Halk mutluluğu"
                className="hidden sm:inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <MoraleCrestEmblem className="w-3.5 h-3.5 shrink-0" />
                <span>%{happinessPct}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('CONSTRUCTION');
                }}
                aria-label="Aktif şantiye ve inşaat kapasitesi"
                title={`Aktif İnşaatlar: ${factoryCount}/${factoryCap} Şantiye`}
                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <FactoryEmblem className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {factoryCount}/{factoryCap}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('MILITARY');
                }}
                aria-label="İkmal durumu"
                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <SupplyCrateEmblem className="w-3.5 h-3.5 shrink-0" />
                <span>%{supplyRatio}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center: Date & Pause + 1x..5x Speed Pill */}
        <div className="pointer-events-auto flex flex-col items-center rounded-md bg-[#161b22]/96 border border-slate-700/80 px-2.5 py-1 shadow-xl">
          <div className="text-[11px] sm:text-xs font-extrabold tracking-wider text-slate-100 font-mono-num">
            {dateLabel}
          </div>
          <div className="mt-0.5 flex items-center gap-1">
            <button
              type="button"
              data-testid="hoi4-speed-pause-btn"
              onClick={() => {
                sound.playClick();
                onTogglePause();
              }}
              aria-label={isPaused ? 'Oyunu devam ettir' : 'Oyunu duraklat'}
              aria-pressed={isPaused}
              className={`h-5 w-6 rounded flex items-center justify-center border text-[10px] cursor-pointer transition-colors ${
                isPaused
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-[#212834] border-slate-600/75 text-slate-200 hover:border-sky-400'
              }`}
            >
              {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>
            {SPEED_OPTIONS.map((sp) => {
              const active = speed === sp;
              return (
                <button
                  key={sp}
                  type="button"
                  data-testid={`hoi4-speed-${sp}x`}
                  onClick={() => {
                    sound.playClick();
                    onSetSpeed(sp);
                  }}
                  aria-label={`Oyun hızı ${sp}x`}
                  aria-pressed={active}
                  className={`h-5 px-1.5 rounded border text-[10px] font-bold font-mono-num cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                      : 'bg-[#212834] border-slate-600/70 text-slate-300 hover:text-white hover:border-slate-500'
                  }`}
                >
                  {sp}x
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Compact Alerts, Rankings, Search & Settings Cluster */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-md bg-[#161b22]/96 border border-slate-700/80 p-1 shadow-xl">
          <button
            type="button"
            data-testid="hud-parchment-btn"
            onClick={() => {
              sound.playClick();
              onToggleParchment?.();
            }}
            aria-label="Bildirimler"
            aria-pressed={isParchmentOpen}
            className={`relative h-7 w-7 rounded flex items-center justify-center border cursor-pointer transition-colors ${
              parchmentHasUrgent
                ? 'bg-rose-950/80 border-rose-500/80 text-rose-200'
                : 'bg-[#212834] border-slate-600/70 text-slate-200 hover:border-sky-400'
            }`}
          >
            <BellAlertEmblem className="w-4 h-4" />
            {parchmentAlertCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {parchmentAlertCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenWorldRankings?.();
            }}
            aria-label={`Dünya sıralaması (${playerWorldRank}. sıra)`}
            className="hidden sm:inline-flex h-7 px-1.5 rounded items-center gap-1 bg-[#212834] border border-slate-600/70 text-amber-300 hover:border-sky-400 text-[10px] font-bold cursor-pointer"
          >
            <TrophyEmblem className="w-4 h-4" />
            <span>#{playerWorldRank}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              window.dispatchEvent(new Event(OPEN_MODERN_SEARCH_EVENT));
            }}
            aria-label="Hızlı arama"
            className="h-7 w-7 rounded flex items-center justify-center bg-[#212834] border border-slate-600/70 text-slate-200 hover:border-sky-400 cursor-pointer"
          >
            <SearchSpyglassEmblem className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenNewsDrawer();
            }}
            aria-label="Dünya haberleri"
            className="relative hidden md:flex h-7 w-7 rounded items-center justify-center bg-[#212834] border border-slate-600/70 text-slate-200 hover:border-sky-400 cursor-pointer"
          >
            <NewsGlobeEmblem className="w-4 h-4" />
            {newsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-sky-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenSystemModal();
            }}
            aria-label="Sistem ve ayarlar"
            className="h-7 w-7 rounded flex items-center justify-center bg-[#212834] border border-slate-600/70 text-slate-200 hover:border-sky-400 cursor-pointer"
          >
            <SettingsCogEmblem className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
